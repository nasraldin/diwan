# Run as an administrator on a dedicated, drained Windows CI guest.
[CmdletBinding(SupportsShouldProcess)]
param()
$ErrorActionPreference = 'Stop'
$consumerApps = @(
  'Clipchamp.Clipchamp',
  'Microsoft.BingNews',
  'Microsoft.BingWeather',
  'Microsoft.GamingApp',
  'Microsoft.GetHelp',
  'Microsoft.Getstarted',
  'Microsoft.MicrosoftSolitaireCollection',
  'Microsoft.People',
  'Microsoft.WindowsFeedbackHub',
  'Microsoft.XboxGamingOverlay',
  'Microsoft.XboxIdentityProvider'
)

foreach ($app in Get-AppxPackage -AllUsers) {
  if ($app.Name -in $consumerApps -and !$app.NonRemovable -and
      $PSCmdlet.ShouldProcess($app.Name, 'Remove consumer app for existing users')) {
    Remove-AppxPackage -AllUsers -Package $app.PackageFullName
  }
}
foreach ($app in Get-AppxProvisionedPackage -Online) {
  if ($app.DisplayName -in $consumerApps -and
      $PSCmdlet.ShouldProcess($app.DisplayName, 'Remove provisioning for new users')) {
    Remove-AppxProvisionedPackage -Online -PackageName $app.PackageName | Out-Null
  }
}
