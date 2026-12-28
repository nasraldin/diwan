//go:build windows

package main

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"golang.org/x/sys/windows"

	"node/internal/local"
	"node/internal/supervisor/service"
)

// The service's virtual account cannot use the owner's CLI sessions. Run the agent with the
// owner's interactive token, immediately and at subsequent logons, even after Electron quits.
func checkRunnerRegistration(ctx context.Context, paths service.Paths, dir string) error {
	if windows.GetCurrentProcessToken().IsElevated() {
		return errors.New("start the desktop as a standard user to enable its runner")
	}
	return scheduledDesktopRunner(ctx, paths, dir, true)
}

func registerDesktopRunner(ctx context.Context, paths service.Paths, dir string) error {
	return scheduledDesktopRunner(ctx, paths, dir, false)
}

func scheduledDesktopRunner(ctx context.Context, paths service.Paths, dir string, checkOnly bool) error {
	sid, err := local.CurrentUserSID()
	if err != nil {
		return err
	}
	sys, err := windows.GetSystemDirectory()
	if err != nil {
		return err
	}
	const script = `$ErrorActionPreference = 'Stop'
$name = $env:DIWAN_NODE_RUNNER_TASK
$task = Get-ScheduledTask -TaskPath '\' -TaskName $name -ErrorAction SilentlyContinue
if ($null -ne $task -and ($task.Actions.Count -ne 1 -or $task.Actions[0].Execute -ne $env:DIWAN_NODE_RUNNER_EXE -or $task.Actions[0].Arguments -ne $env:DIWAN_NODE_RUNNER_ARGS)) {
  throw 'Another runner home is already registered.'
}
if ($env:DIWAN_NODE_RUNNER_CHECK -eq 'true') { exit 0 }
if ($null -eq $task) {
  $action = New-ScheduledTaskAction -Execute $env:DIWAN_NODE_RUNNER_EXE -Argument $env:DIWAN_NODE_RUNNER_ARGS
  $principal = New-ScheduledTaskPrincipal -UserId $env:DIWAN_NODE_RUNNER_SID -LogonType Interactive -RunLevel Limited
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:DIWAN_NODE_RUNNER_SID
  $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null
}
Start-ScheduledTask -TaskPath '\' -TaskName $name`
	cmd := exec.CommandContext(ctx, filepath.Join(sys, "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoProfile", "-NonInteractive", "-Command", script)
	name := fmt.Sprintf(service.Name+"-runner-%x", sha256.Sum256([]byte(sid+"|"+paths.Program)))
	cmd.Env = append(os.Environ(), fmt.Sprintf("DIWAN_NODE_RUNNER_CHECK=%t", checkOnly), "DIWAN_NODE_RUNNER_TASK="+name, "DIWAN_NODE_RUNNER_SID="+sid, "DIWAN_NODE_RUNNER_EXE="+paths.Executable(), "DIWAN_NODE_RUNNER_ARGS="+windows.ComposeCommandLine([]string{"runner", "start", "--local-node", "--home", dir}))
	cmd.Stderr = os.Stderr
	return cmd.Run()
}
