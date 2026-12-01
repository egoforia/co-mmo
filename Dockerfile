# One container runs the game server and serves the built client on one port.
# How to host it: docs/hosting.md.
#
#   docker build -t co-mmo .
#   docker run -d --init --name co-mmo -p 127.0.0.1:8080:8080 \
#     --env-file .env -e PUBLIC_URL=https://your-domain \
#     -v /srv/co-mmo/data:/data co-mmo

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
# ffmpeg finishes every made sound and cuts walk clips into frames.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /app /app
# Everything the game saves lives in /data: the built-in Postgres (db/),
# painted art (art/) and older backups. DATA_FILE only names that folder now;
# the game no longer writes world.json. Mount a lasting folder or volume here.
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production PORT=8080 DATA_FILE=/data/world.json
VOLUME /data
USER node
EXPOSE 8080
CMD ["node_modules/.bin/tsx", "packages/server/src/main.ts"]
