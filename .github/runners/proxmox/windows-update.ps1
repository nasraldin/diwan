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
$downloaded = New-Object -ComObject Microsoft.Update.UpdateColl
for ($i = 0; $i -lt $selected.Count; $i++) {
  $update = $selected.Item($i)
  if ($update.IsDownloaded) {
    [void]$downloaded.Add($update)
  } else {
    "Download failed for $($update.Title): $($downloadResult.GetUpdateResult($i).HResult)"
  }
}
if ($downloaded.Count -eq 0) { throw "Windows Update downloaded no updates (result $($downloadResult.ResultCode))" }
$installer = $session.CreateUpdateInstaller()
$installer.Updates = $downloaded
$installer.AllowSourcePrompts = $false
$result = $installer.Install()
"Restart required: $($result.RebootRequired)"
if ($result.ResultCode -ne 2) {
  for ($i = 0; $i -lt $downloaded.Count; $i++) {
    "$($downloaded.Item($i).Title): $($result.GetUpdateResult($i).HResult)"
  }
  throw "Windows Update install result $($result.ResultCode)"
}

if ($downloaded.Count -lt $selected.Count) { throw "Some Windows updates still need to download" }
