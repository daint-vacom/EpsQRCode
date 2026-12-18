using System.Diagnostics;

namespace EpsQRCodePrinterPlugin;

internal static class Program
{
    private const string SingleInstanceMutexName = @"Local\EpsQRCodePrinterPlugin.SingleInstance";

    [STAThread]
    private static void Main(string[] args)
    {
        using var mutex = new Mutex(true, SingleInstanceMutexName, out bool isNewInstance);
        if (!isNewInstance)
        {
            // Already running in System Tray (e.g., invoked via eps-print://start).
            return;
        }

        ApplicationConfiguration.Initialize();

        var forceMock = args.Any(arg =>
            string.Equals(arg, "--mock", StringComparison.OrdinalIgnoreCase));

        try
        {
            WindowsIntegration.RegisterCustomUrlProtocol();
        }
        catch
        {
            // Non-fatal if registry is restricted.
        }

        Application.Run(new TrayApplicationContext(forceMock));
    }
}

internal sealed class TrayApplicationContext : ApplicationContext
{
    private readonly NotifyIcon _trayIcon;
    private readonly LocalHttpServer _server;
    private readonly LbxTemplateCache _cache;
    private readonly BpacEngine _engine;

    public TrayApplicationContext(bool forceMock)
    {
        _cache = new LbxTemplateCache();
        _engine = new BpacEngine(forceMock);
        _server = new LocalHttpServer(_engine, _cache);

        var statusLabel = _engine.IsBpacInstalled
            ? "Engine: Brother b-PAC (Sẵn sàng)"
            : forceMock
                ? "Engine: Chế độ mô phỏng (--mock)"
                : "Engine: Chưa phát hiện Brother b-PAC 32-bit";

        var autoStartItem = new ToolStripMenuItem("Tự khởi động cùng Windows")
        {
            CheckOnClick = true,
            Checked = WindowsIntegration.IsAutoStartEnabled()
        };
        autoStartItem.Click += (_, _) =>
        {
            try
            {
                WindowsIntegration.SetAutoStart(autoStartItem.Checked);
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "EPS QRCode Printer Plugin", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        };

        var menu = new ContextMenuStrip();
        menu.Items.Add(new ToolStripMenuItem($"EPS QRCode Printer Plugin v{LocalHttpServer.PluginVersion}") { Enabled = false });
        menu.Items.Add(new ToolStripMenuItem(statusLabel) { Enabled = false });
        menu.Items.Add(new ToolStripMenuItem($"API: {_server.BaseUrl}") { Enabled = false });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(autoStartItem);
        menu.Items.Add("Mở thư mục cache mẫu .lbx", null, (_, _) =>
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = _cache.CacheDirectory,
                UseShellExecute = true
            });
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Thoát", null, (_, _) => ExitThread());

        _trayIcon = new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = "EPS QRCode Printer Plugin",
            ContextMenuStrip = menu,
            Visible = true
        };

        try
        {
            _server.Start();
            _trayIcon.ShowBalloonTip(
                2500,
                "EPS QRCode Printer Plugin đã sẵn sàng",
                $"{statusLabel}\nLắng nghe tại {_server.BaseUrl}",
                ToolTipIcon.Info);
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"Không thể khởi động cổng {_server.BaseUrl}: {ex.Message}",
                "EPS QRCode Printer Plugin",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            ExitThread();
        }
    }

    protected override void ExitThreadCore()
    {
        _trayIcon.Visible = false;
        _trayIcon.Dispose();
        _server.Dispose();
        base.ExitThreadCore();
    }
}
