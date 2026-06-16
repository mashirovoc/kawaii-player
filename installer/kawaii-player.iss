#define MyAppName "kawaii player"
#define MyAppVersion "1.0.1"
#define MyAppPublisher "mashiro3"
#define MyAppURL "https://mashiro3.com"
#define MyAppExeName "kawaii-player.exe"
#define MyAppExePath "..\src-tauri\target\release\kawaii-player.exe"
#define MyAppIconFile "icon.ico"

[Setup]
AppId={{B3D7E1A4-92F5-4C8B-A316-7E2D4F9C5B82}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\mashiro3\kawaii player
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
LicenseFile=license.txt
OutputDir=Output
OutputBaseFilename=kawaii-player-installer
SetupIconFile={#MyAppIconFile}
Compression=lzma2/ultra64
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=admin
WizardStyle=modern
WizardImageFile=installer_left2x.bmp
DisableWelcomePage=no
ChangesAssociations=yes

[Languages]
Name: "japanese"; MessagesFile: "compiler:Languages\Japanese.isl"

[Tasks]
Name: "desktopicon"; Description: "デスクトップにショートカットを作成する"; GroupDescription: "追加タスク:"
Name: "fileassoc";   Description: "音楽・動画ファイルをこのアプリで開く（既定のアプリに設定）"; GroupDescription: "追加タスク:"

[Files]
Source: "{#MyAppExePath}"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppIconFile}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}";                       Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\icon.ico"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}";                 Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\icon.ico"; Tasks: desktopicon

[Registry]
; ── Open With 登録（常時 — タスク不問） ──
; RegisteredApplications に登録することで「プログラムから開く」ダイアログに表示される
Root: HKLM; Subkey: "SOFTWARE\RegisteredApplications"; ValueType: string; ValueName: "{#MyAppName}"; ValueData: "SOFTWARE\mashiro3\kawaii player\Capabilities"; Flags: uninsdeletevalue
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "{#MyAppName}"; Flags: uninsdeletekey
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "音楽・動画プレイヤー"
; Capabilities → FileAssociations（「Open With」一覧に各拡張子で出現）
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".mp3";  ValueData: "kawaii-player.audio"; Flags: uninsdeletekey
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".flac"; ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".wav";  ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".ogg";  ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".m4a";  ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".aac";  ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".opus"; ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".wma";  ValueData: "kawaii-player.audio"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".mp4";  ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".mkv";  ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".avi";  ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".mov";  ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".webm"; ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".m4v";  ValueData: "kawaii-player.video"
Root: HKLM; Subkey: "SOFTWARE\mashiro3\kawaii player\Capabilities\FileAssociations"; ValueType: string; ValueName: ".wmv";  ValueData: "kawaii-player.video"

; HKCR\Applications\kawaii-player.exe（右クリック「プログラムから開く」にも表示）
Root: HKCR; Subkey: "Applications\{#MyAppExeName}"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "{#MyAppName}"; Flags: uninsdeletekey
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mp3";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".flac"; ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".wav";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".ogg";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".m4a";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".aac";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".opus"; ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".wma";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mp4";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mkv";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".avi";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".mov";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".webm"; ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".m4v";  ValueData: ""
Root: HKCR; Subkey: "Applications\{#MyAppExeName}\SupportedTypes"; ValueType: string; ValueName: ".wmv";  ValueData: ""

; ── ProgID 定義（常時） ──
Root: HKLM; Subkey: "Software\Classes\kawaii-player.audio"; ValueType: string; ValueName: ""; ValueData: "Audio File"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Classes\kawaii-player.audio\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\icon.ico"",0"
Root: HKLM; Subkey: "Software\Classes\kawaii-player.audio\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""
Root: HKLM; Subkey: "Software\Classes\kawaii-player.video"; ValueType: string; ValueName: ""; ValueData: "Video File"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Classes\kawaii-player.video\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\icon.ico"",0"
Root: HKLM; Subkey: "Software\Classes\kawaii-player.video\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""

; ── 既定のアプリ設定（fileassoc タスク選択時のみ） ──
Root: HKLM; Subkey: "Software\Classes\.mp3";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.flac"; ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.wav";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.ogg";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.m4a";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.aac";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.opus"; ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.wma";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.audio"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.mp4";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.mkv";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.avi";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.mov";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.webm"; ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.m4v";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc
Root: HKLM; Subkey: "Software\Classes\.wmv";  ValueType: string; ValueName: ""; ValueData: "kawaii-player.video"; Flags: uninsdeletevalue; Tasks: fileassoc

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "taskkill.exe"; Parameters: "/f /im {#MyAppExeName}"; Flags: runhidden; RunOnceId: "KillApp"

[Code]
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if MsgBox('アプリデータ（ライブラリ・設定等）を削除しますか？', mbConfirmation, MB_YESNO) = IDYES then
    begin
      DelTree(ExpandConstant('{localappdata}\com.kawaii.player'), True, True, True);
    end;
  end;
end;
