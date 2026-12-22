using System.Text.Json.Serialization;

namespace EpsQRCodePrinterPlugin;

public sealed record PluginHealthResponse(
    string Status,
    string Version,
    string Platform,
    string Engine,
    bool BpacAvailable,
    int PrintersCount
);

public sealed record PrinterInfo(
    string Name,
    string Model,
    bool IsOnline,
    bool IsDefault,
    bool IsBrother,
    double? MediaWidthMm,
    string? MediaName,
    bool SupportsHalfCut,
    bool SupportsChainPrint
);

public sealed record PrintersResponse(List<PrinterInfo> Printers);

public sealed record TemplatePayload(
    string Id,
    string FileName,
    string FileHash,
    string? DownloadUrl
);

public sealed record BatchPrintItem(
    string ItemId,
    string MaterialId,
    string MaterialCode,
    string MaterialName,
    int Copies,
    Dictionary<string, string> TextFields,
    Dictionary<string, string> BarcodeFields
);

public sealed record BatchPrintRequest(
    string PrinterName,
    string CutMode,
    double? ExpectedTapeWidthMm,
    TemplatePayload Template,
    List<BatchPrintItem> Items,
    bool CutAtEnd = true
);

public sealed record PreviewRequest(
    string? PrinterName,
    TemplatePayload Template,
    Dictionary<string, string> TextFields,
    Dictionary<string, string> BarcodeFields
);

public sealed record PreviewResponse(
    string ImageDataUrl
);

public sealed class JobItemState
{
    public required string ItemId { get; init; }
    public required string MaterialId { get; init; }
    public string Status { get; set; } = "pending";
    public string? Error { get; set; }
}

public sealed class PrintJobSnapshot
{
    public required string JobId { get; init; }
    public string Status { get; set; } = "queued";
    public int TotalItems { get; set; }
    public int PrintedItems { get; set; }
    public int FailedItems { get; set; }
    public string? Error { get; set; }
    public List<JobItemState> Items { get; init; } = new();
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
internal static class JsonDefaults
{
    public static readonly System.Text.Json.JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };
}
