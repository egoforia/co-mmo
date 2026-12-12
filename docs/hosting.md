# Putting the game online

How to let friends play co-MMO from their own homes. For a few players at
once, one game server is enough: the built-in Postgres (no `DATABASE_URL`),
no Redis and no region servers (`docs/scale.md`). Combat is the part that
feels lag, so put the server near the players.

| Way | Cost a month | Good for |
| --- | --- | --- |
| Your laptop + a Cloudflare quick tunnel | $0 | Trying it with friends tonight |
| A small VPS near the players, with Docker | ~$9-30 | Playing every day, with the laptop off |

## What the server needs

Measured on 2026-12-01: an idle game server uses about 550 MB of memory; the
Owner's laptop holds about 2.1 GB of painted art in `data/art/` and the repo
carries 1.1 GB in `assets/`.

- Minimum: 2 CPU cores, 4 GB memory, 40 GB disk.
- Recommended: 2 cores, 8 GB memory, 80-100 GB NVMe disk (room for art and backups).
- Node 24 and ffmpeg (sounds and walk clips), or just Docker, which has both.
- The keys in `.env` stay on the server; players never see them. Every wish,
  picture and God reply is paid for from them, so keep the budget limits in
  God's View on.

## Try it from your laptop (Cloudflare quick tunnel)

A quick tunnel gives your laptop a public `https://<words>.trycloudflare.com`
address with no account and no domain. Players reach the game through
Cloudflare's servers in São Paulo, so the extra delay is small. The address
changes every time the tunnel restarts, and the game is only up while the
laptop is on.

1. Install `cloudflared` once (no sudo needed):

   ```sh
   mkdir -p ~/.local/bin
   curl -L -o ~/.local/bin/cloudflared \
     https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
   chmod +x ~/.local/bin/cloudflared
   ```

2. Build the client so the game server serves it on its own port (3001):

   ```sh
   npm run build
   ```

   Start the game as usual (`npm run dev`). The game server serves the built
   client itself, so friends never go through Vite. Run `npm run build`
   again after pulling new code, or friends get the old client.

3. Open the tunnel to the game server:

   ```sh
   nohup cloudflared tunnel --no-autoupdate --url http://localhost:3001 > ~/cloudflared-co-mmo.log 2>&1 &
   grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' ~/cloudflared-co-mmo.log
   ```

4. Invite friends: make an invite in the game as usual and send it with the
   tunnel address in front, `https://<words>.trycloudflare.com/?invite=<code>`.
   Invite links show `PUBLIC_URL` (`http://localhost:5173` by default), so
   either swap the start of the link by hand, or put
   `PUBLIC_URL=https://<words>.trycloudflare.com` in `.env` and restart the game.

5. Stop sharing: `pkill -f "cloudflared tunnel"`.

Anyone with the address can open the page, but playing needs an invite and
God's View needs a Steward or Owner sign-in. Google and GitHub sign-in need a
fixed address, so they wait for a domain (`docs/sign-in.md`).

**A fixed address.** With a domain on a free Cloudflare account, a named
tunnel (`cloudflared tunnel login`, `cloudflared tunnel create co-mmo`, then a
DNS route to it) keeps the same address across restarts; set `PUBLIC_URL` to
it once.

The Owner's named tunnel is `hush` (`https://hush.egoforia.com.br`). Its run
token lives at `~/.config/cloudflared/hush.token` (from Cloudflare > Zero
Trust > Networks > Tunnels > hush). From the repo folder:

```sh
npm run tunnel          # on (runs in the background, log ~/cloudflared-hush.log)
npm run tunnel:status   # is it on?
npm run tunnel:stop     # off
```

`TUNNEL_TOKEN_FILE` and `TUNNEL_LOG` point it at another tunnel or log. The
tunnel does not come back after a reboot; run `npm run tunnel` again.

## A small VPS (Docker)

Pick a provider with a data centre near the players (São Paulo for Brazil),
2 cores and 4-8 GB memory. Point a domain's DNS `A` record at the server.

1. Install Docker and Caddy (Caddy gets the HTTPS certificate by itself).
2. Get the code and build the image:

   ```sh
   git clone https://github.com/egoforia/co-mmo.git && cd co-mmo
   docker build -t co-mmo .
   ```

3. Bring your world and art: stop the game on the laptop, then copy its
   `data/` folder to the server as `/srv/co-mmo/data` (the built-in Postgres
   is `data/db/`, the art is `data/art/`). If the laptop runs Scale mode
   (`DATABASE_URL` in `.env`), dump that database instead and use Postgres on
   the server too. Give the folder to the container's user:
   `sudo chown -R 1000:1000 /srv/co-mmo/data`.
4. Copy `.env` to the server (never into git), leave out `DATABASE_URL`,
   `REDIS_URL` and `REGION_SERVERS` unless you run those there, and start it:

   ```sh
   docker run -d --init --restart unless-stopped --name co-mmo \
     -p 127.0.0.1:8080:8080 --env-file .env \
     -e PUBLIC_URL=https://play.your-domain.com \
     -v /srv/co-mmo/data:/data co-mmo
   docker logs -f co-mmo
   ```

   On an empty world the log prints the link that makes the Owner account.

5. `/etc/caddy/Caddyfile`, then `sudo systemctl reload caddy`:

   ```
   play.your-domain.com {
     reverse_proxy 127.0.0.1:8080
   }
   ```

6. Update: `git pull && docker build -t co-mmo . && docker rm -f co-mmo`,
   then the `docker run` line again. God's View's Updates button only works
   under `npm run dev`, not in a container.
7. Back up `/srv/co-mmo/data` every night (stop the container, or copy
   `db/` while it is stopped; `docs/scale.md`).

The container stores everything under `/data`: the built-in Postgres
(`db/`), painted art (`art/`) and any old files the game moved into the
database.
