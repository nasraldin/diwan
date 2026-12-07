// The Windows Setup answer file for the e2e image (autounattend.xml): a hands-off install of
// Windows 11 Pro for Arm in a QEMU VM, with a local `tester` account that logs on by itself and
// OpenSSH Server holding the image's key, then a shutdown that tells the builder it is done.
// DIW-891. Reference: learn.microsoft.com/windows-hardware/customize/desktop/unattend/.

/**
 * Microsoft's published generic install key for Windows 11 Pro: it selects the edition and
 * installs, but does not activate (an unactivated Windows works for testing). The owner's own
 * key can be given at build time instead (E2E_WINDOWS_PRODUCT_KEY); it is never stored.
 */
export const GENERIC_PRO_KEY = "VK7JG-NPHTM-C97JM-9MPGT-3V66T";
export const WINDOWS_USER = "tester";

const xml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** A component for Windows on `arch` (`arm64` or `amd64`). */
const componentFor = (arch) => (name, body) =>
  `<component name="${name}" processorArchitecture="${arch}" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${body}</component>`;

/** Runs `command` in windowsPE before setup checks the machine. */
const peCommand = (order, command) =>
  `<RunSynchronousCommand wcm:action="add"><Order>${String(order)}</Order><Path>${xml(command)}</Path></RunSynchronousCommand>`;

/** Runs `command` at the first logon, in order. */
const logonCommand = (order, command) =>
  `<SynchronousCommand wcm:action="add"><Order>${String(order)}</Order><CommandLine>${xml(command)}</CommandLine></SynchronousCommand>`;

/** The answer file. `publicKey` is the image's SSH key; `password` the local account's. */
export function autounattend({
  publicKey,
  password,
  productKey = GENERIC_PRO_KEY,
  arch = "arm64",
}) {
  const bypassNetwork = peCommand(
    1,
    String.raw`reg add HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\OOBE /v BypassNRO /t REG_DWORD /d 1 /f`,
  );
  const component = componentFor(arch);
  const driverArch = arch === "arm64" ? "ARM64" : "amd64";
  // Windows Setup looks for drivers on every drive; the virtio-win ISO's letter is not fixed.
  const driverPaths = ["D", "E", "F", "G", "H"]
    .map(
      (letter, index) =>
        `<PathAndCredentials wcm:action="add" wcm:keyValue="${String(index + 1)}"><Path>${letter}:\\NetKVM\\w11\\${driverArch}</Path></PathAndCredentials>`,
    )
    .join("");
  const keyFile = String.raw`C:\ProgramData\ssh\administrators_authorized_keys`;
  const firstLogon = [
    // OpenSSH Server (a Windows capability), started now and at every boot.
    // The Visual C++ runtime (Turborepo needs it), then OpenSSH Server, both from the answer
    // drive (its letter is not fixed).
    `powershell -NoProfile -Command "$exe = Get-PSDrive -PSProvider FileSystem | ForEach-Object { Join-Path $_.Root 'vc_redist.exe' } | Where-Object { Test-Path $_ } | Select-Object -First 1; Start-Process $exe -Wait -ArgumentList '/install', '/quiet', '/norestart'"`,
    `powershell -NoProfile -Command "$msi = Get-PSDrive -PSProvider FileSystem | ForEach-Object { Join-Path $_.Root 'OpenSSH.msi' } | Where-Object { Test-Path $_ } | Select-Object -First 1; Start-Process msiexec.exe -Wait -ArgumentList '/i', $msi, '/qn'"`,
    `powershell -NoProfile -Command "Set-Service -Name sshd -StartupType Automatic; Start-Service sshd"`,
    // The account is an administrator: its key goes in the administrators' file, readable only
    // by Administrators and SYSTEM (sshd refuses it otherwise).
    `powershell -NoProfile -Command "Set-Content -Path '${keyFile}' -Value '${publicKey.trim()}' -Encoding ascii; icacls '${keyFile}' /inheritance:r /grant 'Administrators:F' /grant 'SYSTEM:F'"`,
    `powershell -NoProfile -Command "New-NetFirewallRule -Name sshd-e2e -DisplayName 'OpenSSH Server' -Protocol TCP -LocalPort 22 -Action Allow -ErrorAction SilentlyContinue"`,
    // Tests must not be interrupted by sleep, a locked screen or a restart for updates.
    `powercfg /change standby-timeout-ac 0`,
    `powercfg /change monitor-timeout-ac 0`,
    String.raw`reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU" /v NoAutoUpdate /t REG_DWORD /d 1 /f`,
    // Done: power off, which the builder waits for.
    `shutdown /s /t 10`,
  ];

  return `<?xml version="1.0" encoding="utf-8"?>
<unattend xmlns="urn:schemas-microsoft-com:unattend">
<settings pass="windowsPE">
${component(
  "Microsoft-Windows-International-Core-WinPE",
  "<SetupUILanguage><UILanguage>en-US</UILanguage></SetupUILanguage><InputLocale>en-US</InputLocale><SystemLocale>en-US</SystemLocale><UILanguage>en-US</UILanguage><UserLocale>en-US</UserLocale>",
)}
${component("Microsoft-Windows-PnpCustomizationsWinPE", `<DriverPaths>${driverPaths}</DriverPaths>`)}
${component(
  "Microsoft-Windows-Setup",
  `<RunSynchronous>${[
    // A VM without TPM 2.0 or Secure Boot: Microsoft's documented setup bypass.
    String.raw`reg add HKLM\SYSTEM\Setup\LabConfig /v BypassTPMCheck /t REG_DWORD /d 1 /f`,
    String.raw`reg add HKLM\SYSTEM\Setup\LabConfig /v BypassSecureBootCheck /t REG_DWORD /d 1 /f`,
    String.raw`reg add HKLM\SYSTEM\Setup\LabConfig /v BypassRAMCheck /t REG_DWORD /d 1 /f`,
  ]
    .map((command, index) => peCommand(index + 1, command))
    .join("")}</RunSynchronous>
<DiskConfiguration><Disk wcm:action="add"><DiskID>0</DiskID><WillWipeDisk>true</WillWipeDisk><CreatePartitions>
<CreatePartition wcm:action="add"><Order>1</Order><Type>EFI</Type><Size>300</Size></CreatePartition>
<CreatePartition wcm:action="add"><Order>2</Order><Type>MSR</Type><Size>16</Size></CreatePartition>
<CreatePartition wcm:action="add"><Order>3</Order><Type>Primary</Type><Extend>true</Extend></CreatePartition>
</CreatePartitions><ModifyPartitions>
<ModifyPartition wcm:action="add"><Order>1</Order><PartitionID>1</PartitionID><Format>FAT32</Format><Label>System</Label></ModifyPartition>
<ModifyPartition wcm:action="add"><Order>2</Order><PartitionID>2</PartitionID></ModifyPartition>
<ModifyPartition wcm:action="add"><Order>3</Order><PartitionID>3</PartitionID><Format>NTFS</Format><Label>Windows</Label><Letter>C</Letter></ModifyPartition>
</ModifyPartitions></Disk></DiskConfiguration>
<ImageInstall><OSImage><InstallTo><DiskID>0</DiskID><PartitionID>3</PartitionID></InstallTo>
<InstallFrom><MetaData wcm:action="add"><Key>/IMAGE/NAME</Key><Value>Windows 11 Pro</Value></MetaData></InstallFrom></OSImage></ImageInstall>
<UserData><AcceptEula>true</AcceptEula><ProductKey><Key>${xml(productKey)}</Key><WillShowUI>Never</WillShowUI></ProductKey></UserData>`,
)}
</settings>
<settings pass="specialize">
${component("Microsoft-Windows-Deployment", `<RunSynchronous>${bypassNetwork}</RunSynchronous>`)}
${component("Microsoft-Windows-Shell-Setup", "<ComputerName>e2e-guest</ComputerName><TimeZone>UTC</TimeZone>")}
</settings>
<settings pass="oobeSystem">
${component(
  "Microsoft-Windows-International-Core",
  "<InputLocale>en-US</InputLocale><SystemLocale>en-US</SystemLocale><UILanguage>en-US</UILanguage><UserLocale>en-US</UserLocale>",
)}
${component(
  "Microsoft-Windows-Shell-Setup",
  `<OOBE><HideEULAPage>true</HideEULAPage><HideOEMRegistrationScreen>true</HideOEMRegistrationScreen><HideOnlineAccountScreens>true</HideOnlineAccountScreens><HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE><ProtectYourPC>3</ProtectYourPC></OOBE>
<UserAccounts><LocalAccounts><LocalAccount wcm:action="add"><Name>${WINDOWS_USER}</Name><Group>Administrators</Group><Password><Value>${xml(password)}</Value><PlainText>true</PlainText></Password></LocalAccount></LocalAccounts></UserAccounts>
<AutoLogon><Enabled>true</Enabled><Username>${WINDOWS_USER}</Username><Password><Value>${xml(password)}</Value><PlainText>true</PlainText></Password><LogonCount>9999999</LogonCount></AutoLogon>
<FirstLogonCommands>${firstLogon.map((command, index) => logonCommand(index + 1, command)).join("")}</FirstLogonCommands>`,
)}
</settings>
</unattend>
`;
}
