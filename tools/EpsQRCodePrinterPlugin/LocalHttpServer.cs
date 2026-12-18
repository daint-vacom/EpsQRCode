using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;

namespace EpsQRCodePrinterPlugin;

public sealed class LocalHttpServer : IDisposable
{
    public const int DefaultPort = 17890;
    public const string PluginVersion = "1.0.0";

    private readonly HttpListener _listener = new();
    private readonly BpacEngine _engine;
    private readonly LbxTemplateCache _cache;
    private readonly ConcurrentDictionary<string, PrintJobSnapshot> _jobs = new();
    private readonly CancellationTokenSource _cts = new();
    private Task? _listenLoop;

    public string BaseUrl { get; }

    public LocalHttpServer(BpacEngine engine, LbxTemplateCache cache, int port = DefaultPort)
    {
        _engine = engine;
        _cache = cache;
        BaseUrl = $"http://127.0.0.1:{port}/";
        _listener.Prefixes.Add(BaseUrl);
    }

    public void Start()
    {
        _listener.Start();
        _listenLoop = Task.Run(() => ListenLoopAsync(_cts.Token));
    }

    private async Task ListenLoopAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested && _listener.IsListening)
        {
            try
            {
                var context = await _listener.GetContextAsync();
                _ = Task.Run(() => HandleRequestAsync(context, cancellationToken), cancellationToken);
            }
            catch (HttpListenerException) when (cancellationToken.IsCancellationRequested)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch
            {
                // Keep listener alive on transient socket failures.
            }
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext context, CancellationToken cancellationToken)
    {
        var req = context.Request;
        var res = context.Response;

        ApplyCorsHeaders(req, res);

        if (string.Equals(req.HttpMethod, "OPTIONS", StringComparison.OrdinalIgnoreCase))
        {
            res.StatusCode = 204;
            res.Close();
            return;
        }

        var path = (req.Url?.AbsolutePath ?? "/").TrimEnd('/');

        try
        {
            if (req.HttpMethod == "GET" && path == "/api/v1/health")
            {
                var printers = await _engine.ListPrintersAsync();
                var payload = new PluginHealthResponse(
                    Status: "ok",
                    Version: PluginVersion,
                    Platform: "windows",
                    Engine: _engine.EngineName,
                    BpacAvailable: _engine.IsBpacInstalled,
                    PrintersCount: printers.Count
                );
                await WriteJsonAsync(res, 200, payload);
                return;
            }

            if (req.HttpMethod == "GET" && path == "/api/v1/printers")
            {
                var printers = await _engine.ListPrintersAsync();
                await WriteJsonAsync(res, 200, new PrintersResponse(printers));
                return;
            }

            if (req.HttpMethod == "POST" && path == "/api/v1/preview")
            {
                var body = await ReadJsonAsync<PreviewRequest>(req);
                if (body is null)
                {
                    await WriteErrorAsync(res, 400, "Dữ liệu xem trước không hợp lệ.");
                    return;
                }

                var localPath = await _cache.EnsureLocalTemplateAsync(body.Template, cancellationToken);
                var preview = await _engine.RenderPreviewAsync(localPath, body);
                await WriteJsonAsync(res, 200, preview);
                return;
            }

            if (req.HttpMethod == "POST" && path == "/api/v1/print-jobs")
            {
                var body = await ReadJsonAsync<BatchPrintRequest>(req);
                if (body is null || body.Items.Count == 0)
                {
                    await WriteErrorAsync(res, 400, "Danh sách nhãn in không được để trống.");
                    return;
                }

                var jobId = Guid.NewGuid().ToString("N")[..12];
                var snapshot = new PrintJobSnapshot
                {
                    JobId = jobId,
                    Status = "queued",
                    TotalItems = body.Items.Count,
                    Items = body.Items.Select(item => new JobItemState
                    {
                        ItemId = item.ItemId,
                        MaterialId = item.MaterialId,
                        Status = "pending"
                    }).ToList()
                };
                _jobs[jobId] = snapshot;

                _ = Task.Run(() => ProcessJobAsync(snapshot, body, cancellationToken), cancellationToken);
                await WriteJsonAsync(res, 202, snapshot);
                return;
            }

            if (req.HttpMethod == "GET" && path.StartsWith("/api/v1/print-jobs/", StringComparison.Ordinal))
            {
                var jobId = path["/api/v1/print-jobs/".Length..];
                if (!_jobs.TryGetValue(jobId, out var snapshot))
                {
                    await WriteErrorAsync(res, 404, "Không tìm thấy lệnh in.");
                    return;
                }

                lock (snapshot)
                {
                    var clone = new PrintJobSnapshot
                    {
                        JobId = snapshot.JobId,
                        Status = snapshot.Status,
                        TotalItems = snapshot.TotalItems,
                        PrintedItems = snapshot.PrintedItems,
                        FailedItems = snapshot.FailedItems,
                        Error = snapshot.Error,
                        Items = snapshot.Items.Select(i => new JobItemState
                        {
                            ItemId = i.ItemId,
                            MaterialId = i.MaterialId,
                            Status = i.Status,
                            Error = i.Error
                        }).ToList()
                    };
                    WriteJsonAsync(res, 200, clone).GetAwaiter().GetResult();
                }
                return;
            }

            await WriteErrorAsync(res, 404, "Endpoint không tồn tại.");
        }
        catch (Exception ex)
        {
            await WriteErrorAsync(res, 500, ex.Message);
        }
    }

    private async Task ProcessJobAsync(
        PrintJobSnapshot snapshot,
        BatchPrintRequest request,
        CancellationToken cancellationToken)
    {
        lock (snapshot)
        {
            snapshot.Status = "running";
        }

        try
        {
            var localLbxPath = _engine.EngineName == "mock"
                ? string.Empty
                : await _cache.EnsureLocalTemplateAsync(request.Template, cancellationToken);

            await _engine.ExecuteBatchAsync(localLbxPath, request, (itemId, status, error) =>
            {
                lock (snapshot)
                {
                    var item = snapshot.Items.FirstOrDefault(i => i.ItemId == itemId);
                    if (item is not null)
                    {
                        item.Status = status;
                        item.Error = error;
                    }
                    snapshot.PrintedItems = snapshot.Items.Count(i => i.Status == "printed");
                    snapshot.FailedItems = snapshot.Items.Count(i => i.Status == "failed");
                }
            });

            lock (snapshot)
            {
                snapshot.Status = snapshot.FailedItems > 0
                    ? "completed_with_errors"
                    : "completed";
            }
        }
        catch (Exception ex)
        {
            lock (snapshot)
            {
                snapshot.Status = "failed";
                snapshot.Error = ex.Message;
                foreach (var item in snapshot.Items.Where(i => i.Status is "pending" or "printing"))
                {
                    item.Status = "failed";
                    item.Error = ex.Message;
                }
                snapshot.PrintedItems = snapshot.Items.Count(i => i.Status == "printed");
                snapshot.FailedItems = snapshot.Items.Count(i => i.Status == "failed");
            }
        }
    }

    private static void ApplyCorsHeaders(HttpListenerRequest req, HttpListenerResponse res)
    {
        var origin = req.Headers["Origin"];
        res.Headers["Access-Control-Allow-Origin"] = string.IsNullOrWhiteSpace(origin) ? "*" : origin;
        res.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
        res.Headers["Access-Control-Allow-Headers"] = "Content-Type";
        res.Headers["Access-Control-Allow-Private-Network"] = "true";
        res.Headers["Vary"] = "Origin";
    }

    private static async Task<T?> ReadJsonAsync<T>(HttpListenerRequest req)
    {
        using var reader = new StreamReader(req.InputStream, req.ContentEncoding ?? Encoding.UTF8);
        var text = await reader.ReadToEndAsync();
        if (string.IsNullOrWhiteSpace(text)) return default;
        return JsonSerializer.Deserialize<T>(text, JsonDefaults.Options);
    }

    private static async Task WriteJsonAsync<T>(HttpListenerResponse res, int statusCode, T payload)
    {
        var json = JsonSerializer.Serialize(payload, JsonDefaults.Options);
        var bytes = Encoding.UTF8.GetBytes(json);
        res.StatusCode = statusCode;
        res.ContentType = "application/json; charset=utf-8";
        res.ContentLength64 = bytes.Length;
        await res.OutputStream.WriteAsync(bytes);
        res.Close();
    }

    private static Task WriteErrorAsync(HttpListenerResponse res, int statusCode, string message)
    {
        return WriteJsonAsync(res, statusCode, new { error = message, message });
    }

    public void Dispose()
    {
        _cts.Cancel();
        try { _listener.Stop(); } catch { }
        try { _listener.Close(); } catch { }
        _cts.Dispose();
    }
}
