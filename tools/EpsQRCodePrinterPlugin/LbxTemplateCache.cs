using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace EpsQRCodePrinterPlugin;

public sealed class LbxTemplateCache
{
    private static readonly HttpClient Http = new()
    {
        Timeout = TimeSpan.FromSeconds(30)
    };

    public string CacheDirectory { get; }

    public LbxTemplateCache()
    {
        var baseDir = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        CacheDirectory = Path.Combine(baseDir, "EpsQRCodePrinterPlugin", "templates");
        Directory.CreateDirectory(CacheDirectory);
    }

    public async Task<string> EnsureLocalTemplateAsync(
        TemplatePayload template,
        CancellationToken cancellationToken = default)
    {
        var safeId = Regex.Replace(template.Id ?? "template", @"[^a-zA-Z0-9_-]", "_");
        var safeHash = Regex.Replace(template.FileHash ?? "latest", @"[^a-zA-Z0-9_-]", "_");
        if (safeHash.Length > 24) safeHash = safeHash[..24];

        var targetPath = Path.Combine(CacheDirectory, $"{safeId}_{safeHash}.lbx");
        if (File.Exists(targetPath) && new FileInfo(targetPath).Length > 0)
        {
            return targetPath;
        }

        if (string.IsNullOrWhiteSpace(template.DownloadUrl))
        {
            throw new InvalidOperationException(
                $"Không tìm thấy tệp mẫu '{template.FileName}' trong bộ nhớ đệm và không có đường dẫn tải xuống.");
        }

        var bytes = await Http.GetByteArrayAsync(template.DownloadUrl, cancellationToken);
        if (bytes.Length == 0)
        {
            throw new InvalidOperationException("Tệp .lbx tải về bị rỗng.");
        }

        if (!string.IsNullOrWhiteSpace(template.FileHash) && template.FileHash.Length == 64)
        {
            var actualHash = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
            if (!string.Equals(actualHash, template.FileHash, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException(
                    "Mã kiểm tra SHA-256 của tệp .lbx không khớp. Vui lòng thử lại.");
            }
        }

        var tempPath = $"{targetPath}.{Guid.NewGuid():N}.tmp";
        await File.WriteAllBytesAsync(tempPath, bytes, cancellationToken);
        File.Move(tempPath, targetPath, overwrite: true);
        return targetPath;
    }
}
