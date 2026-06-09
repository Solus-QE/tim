#!/usr/bin/env bash
set -euo pipefail

# Auto-update watcher for a tmux-based dev host.
# Usage: ./scripts/auto-update.sh [branch] [interval_seconds]
# Defaults: branch=main interval=10

BRANCH="${1:-main}"
INTERVAL="${2:-10}"
REMOTE="origin"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMUX_WINDOW_NAME="dev"

cd "$REPO_ROOT"
echo "auto-update: watching $REMOTE/$BRANCH every ${INTERVAL}s in $REPO_ROOT"

start_dev() {
  echo "starting dev window"
  if [ -n "${TMUX:-}" ]; then
    if tmux list-windows -F '#W' 2>/dev/null | grep -qx "$TMUX_WINDOW_NAME"; then
      tmux kill-window -t "$TMUX_WINDOW_NAME" || true
    fi
    tmux new-window -d -n "$TMUX_WINDOW_NAME" "cd '$REPO_ROOT' && pnpm dev"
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

current_rev() {
  git rev-parse --verify HEAD 2>/dev/null || echo ""
}

remote_rev() {
  git rev-parse --verify "$REMOTE/$BRANCH" 2>/dev/null || echo ""
}

# initial start if not running
start_dev

while true; do
  # fetch latest remote branch
  git fetch "$REMOTE" "$BRANCH" --quiet || true

  LOCAL=$(current_rev)
  REMOTE_REV=$(remote_rev)

  if [ -z "$LOCAL" ] || [ -z "$REMOTE_REV" ]; then
    echo "couldn't determine revisions; sleeping ${INTERVAL}s"
    sleep "$INTERVAL"
    continue
  fi

  if [ "$LOCAL" != "$REMOTE_REV" ]; then
    echo "detected remote update: $LOCAL -> $REMOTE_REV"
    echo "pulling..."
    git pull --rebase "$REMOTE" "$BRANCH" || git pull "$REMOTE" "$BRANCH" || true

    echo "installing deps (pnpm install)"
    pnpm install --silent || true

    echo "running setup (pnpm setup)"
    pnpm setup || true

    echo "restarting dev server"
    stop_dev
    start_dev
    echo "update complete"
  fi

  sleep "$INTERVAL"
done
