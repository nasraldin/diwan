# Run locally as SYSTEM on a drained Windows CI guest. The Windows Update Agent validates the updates.
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$session = New-Object -ComObject Microsoft.Update.Session
$pending = $session.CreateUpdateSearcher().Search("IsInstalled=0 and Type='Software' and IsHidden=0")
$selected = New-Object -ComObject Microsoft.Update.UpdateColl
for ($i = 0; $i -lt $pending.Updates.Count; $i++) {
  $update = $pending.Updates.Item($i)
  if ($update.BrowseOnly -and $update.Title -notmatch 'Windows 11, version 26H2') { continue }
  $update.Title
  if ($Install) {
    if (!$update.EulaAccepted) { $update.AcceptEula() }
    [void]$selected.Add($update)
  }
}
if (!$Install -or $selected.Count -eq 0) { exit 0 }

$download = $session.CreateUpdateDownloader()
$download.Updates = $selected
$downloadResult = $download.Download()
if ($downloadResult.ResultCode -ne 2) { throw "Windows Update download result $($downloadResult.ResultCode)" }
$installer = $session.CreateUpdateInstaller()
$installer.Updates = $selected
$installer.AllowSourcePrompts = $false
$result = $installer.Install()
"Restart required: $($result.RebootRequired)"
if ($result.ResultCode -ne 2) {
  for ($i = 0; $i -lt $selected.Count; $i++) {
    "$($selected.Item($i).Title): $($result.GetUpdateResult($i).HResult)"
  }
  throw "Windows Update install result $($result.ResultCode)"
}
