; Inno Setup 6 Script for EPS QRCode Printer Plugin (Windows x86)
; Bundles the standalone EpsQRCodePrinterPlugin.exe and optionally installs
; Brother b-PAC Client 32-bit silently when redist\bPAC3Client32.msi is present.

#define AppName "EPS QRCode Printer Plugin"
#define AppVersion "1.0.4"
#define AppPublisher "EPS"
#define AppExeName "EpsQRCodePrinterPlugin.exe"
#define PublishExe "..\bin\Release\net9.0-windows\win-x86\publish\EpsQRCodePrinterPlugin.exe"
#define BpacMsiPath "redist\bPAC3Client32.msi"
#define HasBpacMsi FileExists(BpacMsiPath)

[Setup]
AppId={{8F5E3A21-7C9D-4F12-A3B4-91D5E6F20A11}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf32}\{#AppName}
DefaultGroupName={#AppName}
DisableWelcomePage=no
DisableProgramGroupPage=yes
OutputDir=output
OutputBaseFilename=Setup_EpsQRCodePrinterPlugin
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x86compatible x64compatible
#if HasBpacMsi
; Installing Brother b-PAC MSI requires elevation
PrivilegesRequired=admin
#else
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
#endif
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "autostart"; Description: "Tự khởi động EPS QRCode Printer Plugin cùng Windows"; GroupDescription: "Tùy chọn khởi động:"; Flags: checkedonce

[Files]
Source: "{#PublishExe}"; DestDir: "{app}"; Flags: ignoreversion
#if HasBpacMsi
Source: "{#BpacMsiPath}"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: NeedsBpacClient
#endif

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExeName}"
Name: "{group}\Gỡ cài đặt {#AppName}"; Filename: "{uninstallexe}"

[Registry]
; Custom URL Protocol eps-print:// for launching plugin from the Web App
Root: HKA; Subkey: "Software\Classes\eps-print"; ValueType: string; ValueName: ""; ValueData: "URL:EPS QRCode Printer Plugin Protocol"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\eps-print"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\eps-print\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExeName}"" ""%1"""
; Optional Auto-Start with Windows
Root: HKA; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "EpsQRCodePrinterPlugin"; ValueData: """{app}\{#AppExeName}"""; Tasks: autostart; Flags: uninsdeletevalue

[Run]
#if HasBpacMsi
Filename: "msiexec.exe"; Parameters: "/i ""{tmp}\bPAC3Client32.msi"" /qn /norestart"; StatusMsg: "Đang cài đặt Brother b-PAC Client (32-bit)..."; Flags: runhidden waituntilterminated; Check: NeedsBpacClient
#endif
Filename: "{app}\{#AppExeName}"; Description: "Khởi chạy {#AppName} ngay bây giờ"; Flags: nowait postinstall skipifsilent

[Code]
function NeedsBpacClient(): Boolean;
begin
  Result := not RegKeyExists(HKCR, 'bpac.Document');
end;
