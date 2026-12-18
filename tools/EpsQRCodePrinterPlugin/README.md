# EPS QRCode Printer Plugin (Windows Brother PT-E560BT Bridge)

Ứng dụng chạy ngầm trên System Tray của Windows làm cầu nối giữa **Web App EpsQRCode** và **Brother b-PAC SDK** để in hàng loạt mẫu `.lbx` trên máy in **Brother PT-E560BT / PT-E560BTVP**.

## Yêu cầu máy trạm Windows

1. **Driver Brother PT-E560BT** (cài đặt từ trang hỗ trợ Brother, kết nối USB-C hoặc Bluetooth).
2. **Brother b-PAC Client Component (32-bit / x86)** — cung cấp COM `bpac.Document` (có thể đóng gói tự cài ngầm trong bộ cài 1-click bên dưới).
3. Không cần cài thêm .NET Runtime khi dùng bản đóng gói độc lập (`--self-contained true`).

## Build & Chạy thử trên máy dev

```powershell
# Chạy thử chế độ mô phỏng trên máy dev
dotnet run --project tools/EpsQRCodePrinterPlugin/EpsQRCodePrinterPlugin.csproj -- --mock

# Đóng gói 1 file .exe độc lập (win-x86)
dotnet publish tools/EpsQRCodePrinterPlugin/EpsQRCodePrinterPlugin.csproj -c Release -r win-x86 --self-contained true
```

File đầu ra nằm tại:
`tools/EpsQRCodePrinterPlugin/bin/Release/net9.0-windows/win-x86/publish/EpsQRCodePrinterPlugin.exe`

## Đóng gói 1-click Installer (`Setup_EpsQRCodePrinterPlugin.exe`) kèm b-PAC

Để người dùng cuối chỉ cần tải và bấm cài **1 file duy nhất** (tự kiểm tra và cài ngầm Brother b-PAC Client 32-bit nếu máy chưa có):

1. Cài **Inno Setup 6** (trên máy build).
2. Tải **Brother b-PAC Client Component (32-bit)** từ Brother Developer Portal và đặt vào:
   `tools/EpsQRCodePrinterPlugin/installer/redist/bPAC3Client32.msi`
3. Chạy lệnh:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools/EpsQRCodePrinterPlugin/installer/build-installer.ps1
   ```
4. File bộ cài đầu ra nằm tại:
   `tools/EpsQRCodePrinterPlugin/installer/output/Setup_EpsQRCodePrinterPlugin.exe`
5. Tải file lên máy chủ lưu trữ / Release / Storage và cấu hình biến môi trường trên Web App:
   ```env
   VITE_PRINT_AGENT_DOWNLOAD_URL=https://<host>/Setup_EpsQRCodePrinterPlugin.exe
   ```

## Cơ chế hoạt động

- Lắng nghe cục bộ duy nhất tại `http://127.0.0.1:17890` (hỗ trợ CORS + `Access-Control-Allow-Private-Network: true` cho Chrome/Edge).
- Tự đăng ký giao thức `eps-print://start` dưới `HKCU\Software\Classes\eps-print` để Web App có thể bật plugin khi đang tắt.
- Tự tải và lưu đệm file `.lbx` theo mã SHA-256 tại `%LOCALAPPDATA%\EpsQRCodePrinterPlugin\templates\`.
- In hàng loạt tối ưu bằng b-PAC trên STA Thread: `Open` 1 lần → `StartPrint` → lặp `GetObject().Text` / `GetBarcodeIndex()` + `SetBarcodeData()` + `PrintOut()` (mặc định bật `bpoHalfCut | bpoChainPrint` để tiết kiệm băng TZe) → `EndPrint` → `Close`.

## API cục bộ (`http://127.0.0.1:17890`)

- `GET /api/v1/health` — Kiểm tra trạng thái plugin và engine (`bpac` / `mock`).
- `GET /api/v1/printers` — Danh sách máy in Windows & khổ băng đang lắp (nếu driver Brother hỗ trợ).
- `POST /api/v1/preview` — Dựng ảnh xem trước chuẩn 100% từ b-PAC (`Export` BMP → Base64).
- `POST /api/v1/print-jobs` — Khởi chạy lô in hàng loạt (trả về `jobId`).
- `GET /api/v1/print-jobs/{jobId}` — Theo dõi tiến độ từng vật tư (`pending` / `printing` / `printed` / `failed`).
