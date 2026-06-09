#!/usr/bin/env bash
set -euo pipefail

# Local change watcher for a tmux-based dev host.
# Usage: ./scripts/auto-update.sh [interval_seconds]
# Defaults: interval=10

INTERVAL="${1:-10}"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMUX_WINDOW_NAME="dev"

cd "$REPO_ROOT"
echo "auto-update: watching local changes every ${INTERVAL}s in $REPO_ROOT"

start_dev() {
  echo "starting dev window"
  if [ -n "${TMUX:-}" ]; then
    if tmux list-windows -F '#W' 2>/dev/null | grep -qx "$TMUX_WINDOW_NAME"; then
      tmux kill-window -t "$TMUX_WINDOW_NAME" || true
    fi
    tmux new-window -n "$TMUX_WINDOW_NAME" "cd '$REPO_ROOT' && pnpm dev"
    echo "started pnpm dev in tmux window '$TMUX_WINDOW_NAME'"
  else
    nohup bash -lc "cd '$REPO_ROOT' && pnpm dev" >/tmp/tim-dev.log 2>&1 &
    echo "started pnpm dev in background (logs -> /tmp/tim-dev.log)"
  fi
}

stop_dev() {
  echo "stopping dev"
  if [ -n "${TMUX:-}" ]; then
    if tmux list-windows -F '#W' 2>/dev/null | grep -qx "$TMUX_WINDOW_NAME"; then
      # send Ctrl-C then kill the window
      tmux send-keys -t "$TMUX_WINDOW_NAME" C-c
      sleep 1
      tmux kill-window -t "$TMUX_WINDOW_NAME" || true
    fi
  else
    pkill -f "pnpm dev" || true
  fi
}

cleanup() {
  stop_dev
  exit 130
}

trap cleanup INT TERM

repo_state() {
  local git_state env_state
  git_state="$(git status --porcelain=v1 --untracked-files=normal 2>/dev/null || echo "")"
  if [ -f "$REPO_ROOT/.env" ]; then
    env_state="$(cksum "$REPO_ROOT/.env" 2>/dev/null || echo "")"
  else
    env_state="missing"
  fi
  printf '%s\n%s\n' "$git_state" "$env_state"
}

pull_remote() {
  # return 0 if we pulled new commits, 1 otherwise
  # if there's no upstream configured, skip
  if ! git rev-parse --abbrev-ref --symbolic-full-name @{u} >/dev/null 2>&1; then
    return 1
  fi

  # fetch remote refs first
  git fetch --all --prune >/dev/null 2>&1 || true

  local LOCAL REMOTE
  LOCAL="$(git rev-parse @ 2>/dev/null || echo "")"
  REMOTE="$(git rev-parse @{u} 2>/dev/null || echo "")"
  if [ -z "$LOCAL" ] || [ -z "$REMOTE" ]; then
    return 1
  fi

  if [ "$LOCAL" != "$REMOTE" ]; then
    echo "remote has updates — pulling"
    # try fast-forward first, fall back to normal pull if needed
    git pull --ff-only || git pull || true
    return 0
  fi
  return 1
}

# initial start from a clean slate
stop_dev
start_dev
LAST_STATE="$(repo_state)"

while true; do
  # check remote and pull if there are updates
  if pull_remote; then
    echo "pulled remote updates"
    echo "restarting dev server"
    stop_dev
    start_dev
    LAST_STATE="$(repo_state)"
    echo "restart complete"
    sleep "$INTERVAL"
    continue
  fi

  CURRENT_STATE="$(repo_state)"

  if [ "$CURRENT_STATE" != "$LAST_STATE" ]; then
    echo "detected local repository change"
    echo "restarting dev server"
    stop_dev
    start_dev
    LAST_STATE="$CURRENT_STATE"
    echo "restart complete"
  fi

  sleep "$INTERVAL"
done
