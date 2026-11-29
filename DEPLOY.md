# Deploying to aaPanel

Everyday deploys are one command on the server:

```bash
bash /www/wwwroot/astrotalk-platform-srijan/deploy.sh
```

Or from your laptop, without logging in:

```bash
ssh root@YOUR_SERVER_IP 'bash /www/wwwroot/astrotalk-platform-srijan/deploy.sh'
```

The one-time setup below is what makes that possible. Do it once; after that
only `deploy.sh` matters.

---

## One-time setup

### 1. Install the pieces (aaPanel → App Store)

- **Nginx** — serves the frontend and proxies the API
- **PM2 Manager** (or `npm i -g pm2`) — keeps the Node API running
- **PostgreSQL** — create a database + user, note the connection string
- **Redis** — defaults are fine
- **Node.js 20+** — via the Node Version Manager plugin

### 2. Clone the repo

```bash
mkdir -p /www/wwwroot && cd /www/wwwroot
git clone https://github.com/srijan-99/astrotalk-platform.git astrotalk-platform-srijan
cd astrotalk-platform-srijan && chmod +x deploy.sh
```

For a private repo, use a deploy key (`ssh-keygen -t ed25519`, then add the
public key under the repo's *Settings → Deploy keys*) so `git pull` never
prompts for a password.

### 3. Create `backend/.env` on the server

This file is gitignored and never deployed — it lives only on the server.
Copy your local one and change these:

```ini
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/creator_platform
REDIS_URL=redis://127.0.0.1:6379
JWT_SECRET=<a long random string>

# MUST be your real site origin — it drives CORS, socket auth, share links
# and the payment gateway's return URL.
CLIENT_URL=https://yourdomain.com
```

Keep the Agora, Jetpe and AWS values from your local `.env`.

The frontend needs **no** env vars: its API and socket clients default to the
same origin, and Nginx (step 4) proxies both. Leave `VITE_API_URL` unset.

### 4. Nginx site config

Create the site in aaPanel for your domain, then replace its config with this
(aaPanel: *Website → Settings → Config File*):

```nginx
server {
  listen 80;
  server_name yourdomain.com;

  root /www/wwwroot/astrotalk-platform-srijan/frontend/dist;
  index index.html;

  # Image uploads are up to ~2MB; the 1MB default would reject them.
  client_max_body_size 10m;

  # SPA routes (/fan/feed, /posts/:id, …) must fall back to index.html.
  location / {
    try_files $uri $uri/ /index.html;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  # Socket.io needs the WebSocket upgrade headers and a long read timeout.
  location /socket.io/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
  }
}
```

**Then enable HTTPS** (aaPanel → *SSL → Let's Encrypt*, with "Force HTTPS").
This is not optional: browsers block camera/microphone on insecure origins, so
calls and livestreams will hang on "Connecting…" over plain http.

### 5. First deploy

```bash
bash /www/wwwroot/astrotalk-platform-srijan/deploy.sh
pm2 startup   # print the boot command, then run what it tells you
```

Seed the admin account once: `cd backend && npm run seed:admin`.

---

## Making it automatic on `git push`

Pick one — both end up running the same `deploy.sh`.

### Option A — aaPanel Webhook (simplest, nothing to configure on GitHub's side but a URL)

1. aaPanel → *App Store → Webhook* → **Add hook**, name it `deploy`.
2. Paste the script body:
   ```bash
   bash /www/wwwroot/astrotalk-platform-srijan/deploy.sh >> /www/wwwlogs/deploy.log 2>&1
   ```
3. Copy the generated URL (it includes a secret token).
4. GitHub → repo *Settings → Webhooks → Add webhook* → paste the URL, content
   type `application/json`, event: **Just the push event**.

Every push to `srijan` (the repo's only branch) now deploys. Watch it with `tail -f /www/wwwlogs/deploy.log`.

### Option B — GitHub Actions over SSH

Add the repo secrets `SSH_HOST`, `SSH_USER`, `SSH_KEY` (a private key whose
public half is in the server's `~/.ssh/authorized_keys`), then commit
`.github/workflows/deploy.yml`:

```yaml
name: Deploy
on:
  push:
    branches: [srijan]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.SSH_HOST }}
          username: ${{ secrets.SSH_USER }}
          key: ${{ secrets.SSH_KEY }}
          script: bash /www/wwwroot/astrotalk-platform-srijan/deploy.sh
```

Use this one if you want the deploy log in GitHub's UI, or a manual
"Run workflow" button.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| API 502s | Node isn't up — `pm2 logs creator-api` |
| Login works, sockets don't | `/socket.io/` proxy block missing the upgrade headers |
| CORS errors in console | `CLIENT_URL` doesn't exactly match the browser's origin |
| Calls stuck "Connecting…" | Site isn't on HTTPS |
| Deploy stops at `git pull` | Tracked files were edited on the server — `git status` |
| `db push` refuses to run | It would drop data; review the printed diff before forcing |
