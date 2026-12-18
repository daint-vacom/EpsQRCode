using Microsoft.Win32;

namespace EpsQRCodePrinterPlugin;

public static class WindowsIntegration
{
    private const string ProtocolName = "eps-print";
    private const string RunRegistryPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string AppRegistryName = "EpsQRCodePrinterPlugin";

    public static void RegisterCustomUrlProtocol()
    {
        var exePath = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(exePath)) return;

        using var rootKey = Registry.CurrentUser.CreateSubKey($@"Software\Classes\{ProtocolName}");
        rootKey.SetValue(string.Empty, "URL:EPS QRCode Printer Plugin Protocol");
        rootKey.SetValue("URL Protocol", string.Empty);

        using var commandKey = rootKey.CreateSubKey(@"shell\open\command");
        commandKey.SetValue(string.Empty, $"\"{exePath}\" \"%1\"");
    }

    public static bool IsAutoStartEnabled()
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunRegistryPath, writable: false);
        var value = key?.GetValue(AppRegistryName) as string;
        return !string.IsNullOrWhiteSpace(value);
    }

    public static void SetAutoStart(bool enabled)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunRegistryPath);
        if (enabled)
        {
            var exePath = Environment.ProcessPath;
            if (!string.IsNullOrWhiteSpace(exePath))
            {
                key.SetValue(AppRegistryName, $"\"{exePath}\"");
            }
        }
        else
        {
            key.DeleteValue(AppRegistryName, throwOnMissingValue: false);
        }
    }
}
