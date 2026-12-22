using System.Drawing.Printing;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace EpsQRCodePrinterPlugin;

public sealed class BpacEngine
{
    // Official Brother b-PAC PrintOptionConstants flags
    private const int BpoAutoCut = 0x00000001;
    private const int BpoNoCut = 0x00000002;
    private const int BpoHalfCut = 0x00000200;
    private const int BpoChainPrint = 0x00000400;
    private const int BpoHighResolution = 0x02000000;

    // ExportType.bexBMP = 4
    private const int ExportTypeBmp = 4;

    private readonly bool _forceMock;

    public BpacEngine(bool forceMock = false)
    {
        _forceMock = forceMock;
    }

    public bool IsBpacInstalled
    {
        get
        {
            if (_forceMock) return false;
            return Type.GetTypeFromProgID("bpac.Document") is not null;
        }
    }

    public string EngineName => IsBpacInstalled ? "bpac" : _forceMock ? "mock" : "bpac-missing";

    public Task<List<PrinterInfo>> ListPrintersAsync()
    {
        return RunOnStaThreadAsync(ListPrintersCore);
    }

    public Task<PreviewResponse> RenderPreviewAsync(string localLbxPath, PreviewRequest request)
    {
        return RunOnStaThreadAsync(() => RenderPreviewCore(localLbxPath, request));
    }

    public Task ExecuteBatchAsync(
        string localLbxPath,
        BatchPrintRequest request,
        Action<string, string, string?> onItemStatusChanged)
    {
        return RunOnStaThreadAsync(() =>
        {
            ExecuteBatchCore(localLbxPath, request, onItemStatusChanged);
            return true;
        });
    }

    private List<PrinterInfo> ListPrintersCore()
    {
        var printers = new List<PrinterInfo>();

        if (_forceMock)
        {
            printers.Add(new PrinterInfo(
                Name: "Brother PT-E560BT (Mô phỏng)",
                Model: "PT-E560BT",
                IsOnline: true,
                IsDefault: true,
                IsBrother: true,
                MediaWidthMm: 24,
                MediaName: "TZe 24mm",
                SupportsHalfCut: true,
                SupportsChainPrint: true
            ));
            return printers;
        }

        string defaultPrinterName = string.Empty;
        try
        {
            defaultPrinterName = new PrinterSettings().PrinterName ?? string.Empty;
        }
        catch
        {
            // Ignore when no default printer is configured.
        }

        var bpacDocType = Type.GetTypeFromProgID("bpac.Document");
        dynamic? doc = null;

        try
        {
            var candidateNames = new List<string>();
            var usedBpacPrinterApi = false;

            if (bpacDocType is not null)
            {
                doc = Activator.CreateInstance(bpacDocType);
                try
                {
                    // Official b-PAC API returns ONLY supported Brother P-touch / QL / TD / RJ label printers.
                    var installedObj = doc?.Printer?.GetInstalledPrinters();
                    if (installedObj is System.Collections.IEnumerable installedList)
                    {
                        foreach (var entry in installedList)
                        {
                            var printerName = Convert.ToString(entry);
                            if (!string.IsNullOrWhiteSpace(printerName))
                            {
                                candidateNames.Add(printerName);
                            }
                        }
                        usedBpacPrinterApi = true;
                    }
                }
                catch
                {
                    // Fallback to filtered Windows printer enumeration if COM call fails.
                }
            }

            if (!usedBpacPrinterApi)
            {
                foreach (string name in PrinterSettings.InstalledPrinters)
                {
                    if (IsBrotherLabelPrinterName(name))
                    {
                        candidateNames.Add(name);
                    }
                }
            }

            foreach (var name in candidateNames.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                var isOnline = true;
                double? mediaWidthMm = null;
                string? mediaName = null;

                if (doc is not null)
                {
                    try
                    {
                        var printerObj = doc.Printer;
                        if (printerObj is not null)
                        {
                            isOnline = (bool)printerObj.IsPrinterOnline(name);
                            if (isOnline && doc.SetPrinter(name, false))
                            {
                                string rawMedia = Convert.ToString(doc.GetMediaName()) ?? string.Empty;
                                if (!string.IsNullOrWhiteSpace(rawMedia))
                                {
                                    mediaName = rawMedia;
                                    mediaWidthMm = ParseTapeWidthFromMediaName(rawMedia);
                                }
                            }
                        }
                    }
                    catch
                    {
                        // Some drivers only report media after opening a template.
                    }
                }

                printers.Add(new PrinterInfo(
                    Name: name,
                    Model: name,
                    IsOnline: isOnline,
                    IsDefault: string.Equals(name, defaultPrinterName, StringComparison.OrdinalIgnoreCase),
                    IsBrother: true,
                    MediaWidthMm: mediaWidthMm,
                    MediaName: mediaName,
                    SupportsHalfCut: true,
                    SupportsChainPrint: true
                ));
            }
        }
        finally
        {
            ReleaseCom(doc);
        }

        return printers
            .OrderByDescending(p => p.IsOnline)
            .ThenByDescending(p => p.IsDefault)
            .ThenBy(p => p.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static bool IsBrotherLabelPrinterName(string name)
    {
        return name.Contains("Brother", StringComparison.OrdinalIgnoreCase)
            && (name.Contains("PT-", StringComparison.OrdinalIgnoreCase)
                || name.Contains("P-touch", StringComparison.OrdinalIgnoreCase)
                || name.Contains("QL-", StringComparison.OrdinalIgnoreCase)
                || name.Contains("TD-", StringComparison.OrdinalIgnoreCase)
                || name.Contains("RJ-", StringComparison.OrdinalIgnoreCase)
                || name.Contains("TJ-", StringComparison.OrdinalIgnoreCase));
    }

    private PreviewResponse RenderPreviewCore(string localLbxPath, PreviewRequest request)
    {
        if (!IsBpacInstalled)
        {
            throw new InvalidOperationException(
                "Brother b-PAC Client (32-bit) chưa được cài đặt trên máy tính này.");
        }

        var bpacDocType = Type.GetTypeFromProgID("bpac.Document")!;
        dynamic doc = Activator.CreateInstance(bpacDocType)!;
        var tempExportPath = Path.Combine(
            Path.GetTempPath(),
            $"eps-lbx-preview-{Guid.NewGuid():N}.bmp");

        try
        {
            if (!(bool)doc.Open(localLbxPath))
            {
                throw new InvalidOperationException(
                    $"b-PAC không thể mở tệp mẫu '{Path.GetFileName(localLbxPath)}' (ErrorCode: {doc.ErrorCode}).");
            }

            if (!string.IsNullOrWhiteSpace(request.PrinterName))
            {
                doc.SetPrinter(request.PrinterName, true);
            }

            ApplyFields(doc, request.TextFields, request.BarcodeFields);

            bool exported = (bool)doc.Export(ExportTypeBmp, tempExportPath, 180);
            if (!exported || !File.Exists(tempExportPath))
            {
                throw new InvalidOperationException(
                    $"b-PAC không thể xuất ảnh xem trước (ErrorCode: {doc.ErrorCode}).");
            }

            var bytes = File.ReadAllBytes(tempExportPath);
            var base64 = Convert.ToBase64String(bytes);
            return new PreviewResponse($"data:image/bmp;base64,{base64}");
        }
        finally
        {
            try { doc.Close(); } catch { }
            ReleaseCom(doc);
            try { if (File.Exists(tempExportPath)) File.Delete(tempExportPath); } catch { }
        }
    }

    private void ExecuteBatchCore(
        string localLbxPath,
        BatchPrintRequest request,
        Action<string, string, string?> onItemStatusChanged)
    {
        if (_forceMock)
        {
            foreach (var item in request.Items)
            {
                onItemStatusChanged(item.ItemId, "printing", null);
                Thread.Sleep(220);
                onItemStatusChanged(item.ItemId, "printed", null);
            }
            return;
        }

        var bpacDocType = Type.GetTypeFromProgID("bpac.Document");
        if (bpacDocType is null)
        {
            throw new InvalidOperationException(
                "Chưa cài đặt Brother b-PAC Client (32-bit). Vui lòng chạy lại bộ cài EPS QRCode Printer Plugin.");
        }

        dynamic doc = Activator.CreateInstance(bpacDocType)!;
        bool opened = false;
        bool printStarted = false;

        try
        {
            opened = (bool)doc.Open(localLbxPath);
            if (!opened)
            {
                throw new InvalidOperationException(
                    $"Không thể mở tệp mẫu '{Path.GetFileName(localLbxPath)}' (b-PAC ErrorCode: {doc.ErrorCode}).");
            }

            if (!string.IsNullOrWhiteSpace(request.PrinterName))
            {
                doc.SetPrinter(request.PrinterName, true);
            }

            var normalizedMode = request.CutMode?.Trim().ToLowerInvariant() ?? "half-cut-chain";
            var startOptions = ResolveStartPrintOptions(normalizedMode, request.CutAtEnd) | BpoHighResolution;
            printStarted = (bool)doc.StartPrint($"EPS-Batch-{DateTime.Now:HHmmss}", startOptions);
            if (!printStarted)
            {
                throw new InvalidOperationException(
                    $"Không thể khởi tạo phiên in trên máy '{request.PrinterName}' (b-PAC ErrorCode: {doc.ErrorCode}).");
            }

            for (int i = 0; i < request.Items.Count; i++)
            {
                var item = request.Items[i];
                onItemStatusChanged(item.ItemId, "printing", null);

                try
                {
                    ApplyFields(doc, item.TextFields, item.BarcodeFields);

                    var copies = Math.Clamp(item.Copies, 1, 99);
                    bool printed = (bool)doc.PrintOut(copies, 0);
                    if (!printed)
                    {
                        throw new InvalidOperationException(
                            $"b-PAC PrintOut thất bại (ErrorCode: {doc.ErrorCode}).");
                    }

                    onItemStatusChanged(item.ItemId, "printed", null);
                }
                catch (Exception ex)
                {
                    onItemStatusChanged(item.ItemId, "failed", ex.Message);
                }
            }
        }
        finally
        {
            if (printStarted)
            {
                try { doc.EndPrint(); } catch { }
            }
            if (opened)
            {
                try { doc.Close(); } catch { }
            }
            ReleaseCom(doc);
        }
    }

    private static void ApplyFields(
        dynamic doc,
        Dictionary<string, string> textFields,
        Dictionary<string, string> barcodeFields)
    {
        foreach (var (objectName, value) in textFields)
        {
            if (string.IsNullOrWhiteSpace(objectName)) continue;
            dynamic? obj = doc.GetObject(objectName);
            if (obj is not null)
            {
                obj.Text = value ?? string.Empty;
                ReleaseCom(obj);
            }
        }

        foreach (var (objectName, value) in barcodeFields)
        {
            if (string.IsNullOrWhiteSpace(objectName)) continue;
            int barcodeIndex = (int)doc.GetBarcodeIndex(objectName);
            if (barcodeIndex < 0)
            {
                // P-touch Editor 6 creates unnamed QR/Barcode objects (objectName="").
                // Map fallback names ("QRCode1" -> 0, "Barcode2" -> 1) to 0-based barcode index.
                var fallbackMatch = Regex.Match(
                    objectName,
                    @"^(?:QRCode|Barcode)(\d+)$",
                    RegexOptions.IgnoreCase);
                if (fallbackMatch.Success && int.TryParse(fallbackMatch.Groups[1].Value, out var oneBasedIndex) && oneBasedIndex >= 1)
                {
                    barcodeIndex = oneBasedIndex - 1;
                }
                else
                {
                    barcodeIndex = (int)doc.GetBarcodeIndex(string.Empty);
                }
            }

            if (barcodeIndex >= 0)
            {
                doc.SetBarcodeData(barcodeIndex, value ?? string.Empty);
            }
            else
            {
                dynamic? obj = doc.GetObject(objectName);
                if (obj is not null)
                {
                    obj.Text = value ?? string.Empty;
                    ReleaseCom(obj);
                }
            }
        }
    }

    private static int ResolveStartPrintOptions(string cutMode, bool cutAtEnd)
    {
        return cutMode switch
        {
            // Full cut after every label ([x] Auto Cut)
            "auto-cut" => BpoAutoCut,
            // No cut between labels; cut at end when cutAtEnd is true, otherwise keep end uncut for chaining
            "chain-only" => cutAtEnd
                ? BpoNoCut
                : (BpoNoCut | BpoChainPrint),
            // Exact match to Brother PT-E560BT P-touch Editor / Printing Preferences:
            // [ ] Auto Cut, [x] Half Cut, [ ] Chain Printing -> half-cut between labels + full cut at the end.
            // Unchecking cutAtEnd adds BpoChainPrint to keep the trailing end uncut for chaining.
            _ => cutAtEnd
                ? BpoHalfCut
                : (BpoHalfCut | BpoChainPrint)
        };
    }

    private static double? ParseTapeWidthFromMediaName(string mediaName)
    {
        var match = Regex.Match(mediaName, @"(\d+(?:\.\d+)?)\s*mm", RegexOptions.IgnoreCase);
        if (match.Success && double.TryParse(
            match.Groups[1].Value,
            System.Globalization.CultureInfo.InvariantCulture,
            out var mm))
        {
            return mm;
        }
        return null;
    }

    private static Task<T> RunOnStaThreadAsync<T>(Func<T> action)
    {
        var tcs = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                tcs.SetResult(action());
            }
            catch (Exception ex)
            {
                tcs.SetException(ex);
            }
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.IsBackground = true;
        thread.Start();
        return tcs.Task;
    }

    private static void ReleaseCom(object? comObject)
    {
        if (comObject is not null && Marshal.IsComObject(comObject))
        {
            try
            {
                Marshal.FinalReleaseComObject(comObject);
            }
            catch
            {
                // Ignore COM cleanup errors.
            }
        }
    }
}
