#!/bin/bash
# One-step deploy for the aaPanel server.
#
#   bash /www/wwwroot/creator-platform/deploy.sh
#
# Pulls the latest code, installs, syncs the database schema, rebuilds the
# frontend bundle Nginx serves, and restarts the API under pm2. Safe to re-run;
# it is the ONLY command needed for a normal deploy.
#
# Override the defaults with env vars if your paths differ, e.g.
#   APP_DIR=/www/wwwroot/myapp BRANCH=production bash deploy.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/www/wwwroot/creator-platform}"
BRANCH="${BRANCH:-main}"
PM2_NAME="${PM2_NAME:-creator-api}"

step() { echo ""; echo "==> $1"; }

step "Updating code ($BRANCH)"
cd "$APP_DIR"
# --ff-only fails loudly instead of creating a merge commit if someone edited
# tracked files on the server. If it stops you: `git status`, then either commit
# or `git checkout -- <file>` before re-running.
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"

step "Backend dependencies"
cd "$APP_DIR/backend"
# Plain `npm ci` — NOT --omit=dev: the prisma CLI is a devDependency and the
# postinstall hook (`prisma generate`) needs it.
npm ci

step "Database schema"
# Matches the local workflow (no migrations directory). db push refuses to run
# destructive changes without --accept-data-loss, so it can't silently drop a
# column in production; if it stops here, review the diff it printed.
npx prisma db push

step "Frontend build"
cd "$APP_DIR/frontend"
npm ci
npm run build   # → frontend/dist, served directly by Nginx

step "Restarting API"
cd "$APP_DIR/backend"
if pm2 describe "$PM2_NAME" > /dev/null 2>&1; then
  pm2 restart "$PM2_NAME" --update-env
else
  pm2 start src/server.js --name "$PM2_NAME"
fi
pm2 save

echo ""
echo "Deploy complete. Recent logs:"
pm2 logs "$PM2_NAME" --lines 15 --nostream
