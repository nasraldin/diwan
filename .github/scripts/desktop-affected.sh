#!/usr/bin/env bash
# Prints run=true when the desktop jobs (desktop e2e, desktop build) need to run: on every task
# (main, or when the changes job failed) and when the pull request reaches @diwan/desktop's tests
# by the same Turborepo --affected selection as verify (docs/16 §8). Needs the install.
#
#   desktop-affected.sh <changes-job-result> <scope>
set -euo pipefail

changes=${1:?usage: desktop-affected.sh <changes-job-result> <scope>}
scope=${2-}

run=true
if [ "$changes" = success ] && [ "$scope" = affected ]; then
  tasks=$(TURBO_SCM_BASE=$(git rev-parse 'HEAD^1') TURBO_SCM_HEAD=$(git rev-parse HEAD) \
    pnpm -s turbo run test --affected --filter=@diwan/desktop --dry=json |
    node -e 'let s="";process.stdin.on("data",(d)=>{s+=d}).on("end",()=>{console.log(JSON.parse(s).tasks.filter((t)=>t.taskId==="@diwan/desktop#test").length)})')
  [ "$tasks" -gt 0 ] || run=false
fi
echo "run=$run"
