export const WINDOWS_GIT = {
  aarch64: {
    url: "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.1/Git-2.56.1-arm64.exe",
    sha256: "6fe770b534a459d1158011e6ec0cd8390a3bcf44e542bee9e9a650310e111234",
  },
  x86_64: {
    url: "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.1/Git-2.56.1-64-bit.exe",
    sha256: "c330c72e10b408cc39994bfefdb63542b0d93d21699325c3e0bd874af8a5a559",
  },
};

export function installWindowsGit(gitPin) {
  return `function Fetch($url, $sha) {
  $file = Join-Path $env:TEMP ([IO.Path]::GetFileName($url))
  Invoke-WebRequest $url -OutFile $file -UseBasicParsing
  if ((Get-FileHash $file -Algorithm SHA256).Hash.ToLower() -ne $sha) { throw "$url does not match its pinned SHA-256" }
  return $file
}
$git = Fetch "${gitPin.url}" "${gitPin.sha256}"
# CmdTools: git and the Unix tools (bash among them) on PATH for every process.
$p = Start-Process $git -Wait -PassThru -ArgumentList '/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES', '/o:PathOption=CmdTools'
if ($p.ExitCode -ne 0) { throw "Git setup failed ($($p.ExitCode))" }`;
}
