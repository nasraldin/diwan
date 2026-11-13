#!/usr/bin/env bash
# Serves macOS CI jobs one at a time, each in a fresh Tart VM cloned from the base
# (prepare-base.sh): it registers a one-job (JIT) runner, runs it in the clone, then deletes the
# clone. No job sees another's files, and no runner credential outlives its job. Run by launchd
# (com.diwan.macos-runner.plist); uses the host's `gh` login, which must be a repository admin.
# Softnet runs from a root-owned setuid copy in /usr/local/bin (README.md).
set -euo pipefail

# /usr/local/bin first: Tart must find the root-owned Softnet there, not Homebrew's (README.md).
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
REPO="${DIWAN_RUNNER_REPO:-nasraldin/diwan}"
BASE="${DIWAN_RUNNER_BASE:-diwan-macos-runner-base}"
PREFIX="diwan-macos-job-"

vm=""
runner_id=""
run_pid=""
job_pid=""

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

# Removes the job's VM and, if its runner never took a job, its registration.
finish() {
  [[ -n "$job_pid" ]] && kill "$job_pid" 2>/dev/null || true
  if [[ -n "$vm" ]]; then
    tart stop "$vm" --timeout 10 >/dev/null 2>&1 || true
    [[ -n "$run_pid" ]] && wait "$run_pid" 2>/dev/null || true
    tart delete "$vm" >/dev/null 2>&1 || true
  fi
  if [[ -n "$runner_id" ]]; then
    gh api -X DELETE "repos/$REPO/actions/runners/$runner_id" >/dev/null 2>&1 || true
  fi
  vm="" runner_id="" run_pid="" job_pid=""
}
trap 'finish; exit 0' INT TERM

# Clones a crash or a restart left behind.
for old in $(tart list --quiet | grep "^$PREFIX" || true); do
  log "removing leftover $old"
  tart stop "$old" --timeout 10 >/dev/null 2>&1 || true
  tart delete "$old" >/dev/null 2>&1 || true
done

while true; do
  vm="$PREFIX$(date +%s)"
  if ! config=$(gh api -X POST "repos/$REPO/actions/runners/generate-jitconfig" \
    -f name="$vm" -F runner_group_id=1 -f work_folder=_work \
    -f 'labels[]=self-hosted' -f 'labels[]=macOS' -f 'labels[]=ARM64'); then
    log "could not register a runner; retrying in 60 s"
    vm=""
    sleep 60
    continue
  fi
  runner_id=$(jq -r '.runner.id' <<<"$config")

  log "starting $vm (runner $runner_id)"
  tart clone "$BASE" "$vm"
  # Softnet: the VM reaches the internet (GitHub, SwiftPM) but not this Mac or the local network.
  tart run --no-graphics --net-softnet "$vm" &
  run_pid=$!
  ready=false
  for _ in $(seq 1 60); do
    if tart exec "$vm" true >/dev/null 2>&1; then
      ready=true
      break
    fi
    sleep 3
  done

  if [[ "$ready" == true ]]; then
    # The config goes in on stdin, so it never appears in the host's process list; `$jit` is
    # expanded by the guest's shell. In the background, so a stop signal is handled at once.
    jq -r '.encoded_jit_config' <<<"$config" |
      tart exec -i "$vm" bash -c "read -r jit; cd ~/actions-runner && exec ./run.sh --jitconfig \"\$jit\"" &
    job_pid=$!
    if wait "$job_pid"; then
      log "$vm finished its job"
      runner_id="" # A JIT runner removes itself once its job is done.
    else
      log "$vm's runner exited with an error"
    fi
  else
    log "$vm did not boot in 180 s"
  fi
  config=""
  finish
done
