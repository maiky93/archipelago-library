# Deploying Archipelago Library

Everything runs in Docker on the Linux games server. Every push to `main` on GitHub builds a new image, `ghcr.io/maiky93/archipelago-library:latest`. The server just pulls it.

```mermaid
flowchart LR
  A["Push to main on GitHub"] --> B["GitHub Actions: typecheck, build, Docker image"]
  B --> C["ghcr.io/maiky93/archipelago-library:latest"]
  C -->|"./update.sh"| D["Linux server: docker compose"]
  D --> E["cloudflared"] --> F["https://archipelago.maikyy.org"]
```

## 1. One-time: GitHub

1. Create a GitHub repository (e.g. `maiky93/archipelago-library`) and push this project:
   ```bash
   git remote add origin https://github.com/maiky93/archipelago-library.git
   git push -u origin main
   ```
2. Wait for the **Build & publish Docker image** workflow (Actions tab) to finish.
3. Make the image public, so the server can pull it without logging in: GitHub, then your profile, then **Packages**, then `archipelago-library`, then **Package settings**, then **Change visibility**, then **Public**.
   *(If you'd rather keep it private, run `docker login ghcr.io` on the server with a token that has `read:packages`.)*

> If your GitHub username or repo name is different, change `GHCR_OWNER` in `.env` on the server.

## 2. One-time: Linux server

Install Docker Engine and the Compose plugin. On Linux Mint / Ubuntu-based distros:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # log out and back in afterwards
```

Create the app folder and fetch the deploy files:

```bash
mkdir -p ~/archipelago-library && cd ~/archipelago-library
BASE=https://raw.githubusercontent.com/maiky93/archipelago-library/main/deploy
curl -fsSLO $BASE/docker-compose.yml
curl -fsSLO $BASE/update.sh && chmod +x update.sh
curl -fsSL  $BASE/.env.example -o .env
nano .env            # check PUID/PGID (`id`), Twitch keys, tunnel token
docker compose up -d
```

The app is now at `http://<server-ip>:3000`. All data is in `~/archipelago-library/data`. That folder is the only thing you need to back up.

**Optional: keep your existing snapshot history.** Copy `data/catalog-history.json` (and `metadata-cache.json` if you have it) from your PC into `~/archipelago-library/data/` before the first start.

## 3. Cloudflare Tunnel (archipelago.maikyy.org)

Option A: run cloudflared from the same compose file (recommended).

1. In Cloudflare Zero Trust, go to **Networks**, then **Tunnels**, then **Create a tunnel** (type *Cloudflared*), and copy the **token**.
2. Under **Public hostname**, add `archipelago.maikyy.org`, then **Service**, then `HTTP` → `archipelago-library:3000`.
3. In `.env`, uncomment `COMPOSE_PROFILES=tunnel` and set `CLOUDFLARE_TUNNEL_TOKEN=...`.
4. Run `docker compose up -d`.

Option B: if cloudflared is already installed on the host, point the hostname to `http://localhost:3000` instead.

> [!NOTE]
> Until user accounts are added (next phase), the site is public to anyone with the URL. You can add a **Cloudflare Access** policy (Zero Trust, then Access, then Applications) to allow only your friends' emails in the meantime.

## 4. Updating

From now on, updating the live site works like this:

1. Push your changes to `main` (or merge a PR).
2. Wait for the GitHub Action to go green (about 2 to 4 minutes).
3. On the server, run:
   ```bash
   cd ~/archipelago-library && ./update.sh
   ```

`update.sh` pulls the new image, recreates the container, prunes old images, and prints `/api/health`, including the running `version` (the git commit).

**Optional: fully automatic updates.** Add a nightly cron job: `crontab -e`, then
`0 5 * * * cd ~/archipelago-library && ./update.sh >> update.log 2>&1`

**Pinning or rolling back:** set `IMAGE_TAG` in `.env` to a release tag (e.g. `0.2.0`, created by pushing a git tag `v0.2.0`) or a commit tag (`sha-abc1234`), then run `./update.sh`.

## 5. Optional: Portainer (manage containers from a web page)

Install it once (paste in a terminal):

```bash
docker volume create portainer_data
docker run -d --name portainer --restart=always -p 9443:9443 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v portainer_data:/data \
  portainer/portainer-ce:lts
```

Then open `https://localhost:9443`, accept the certificate warning, and create the admin user **within 5 minutes**. If you miss that window, run `docker restart portainer` and try again. Next, choose **Get Started**, then **local**, then **Containers**.

- **Start, stop or restart:** tick the `archipelago-library` container and use the buttons at the top.
- **Logs:** click the container, then **Logs**.
- **Update without the terminal:** click the container, then **Recreate**, turn on **Re-pull image**, then **Recreate**.

> [!WARNING]
> Never expose Portainer (port 9443) through the Cloudflare tunnel. It has full control over the machine. Only use it on your home network.

## Local development (Windows/PC)

```bash
npm install
npm run dev          # http://localhost:3000 with Vite hot reload
npm run lint         # typecheck
npm run build        # production build (dist/ + dist-server/)
npm start            # run the production build
docker compose up -d --build   # build & run the image locally (needs Docker Desktop)
```
