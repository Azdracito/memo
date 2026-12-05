# syntax=docker/dockerfile:1
# bun.lock n'a pas encore été régénéré avec Svelte et Vite : remettre --frozen-lockfile
# sur les deux « bun install » une fois `bun install` lancé et bun.lock commité.

# Interface : web/ → dist/
FROM oven/bun:1.4-alpine AS web
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install
COPY vite.config.ts ./
COPY web ./web
RUN bun run build

FROM oven/bun:1.4-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production

FROM oven/bun:1.4-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY --from=web /app/dist ./dist
RUN mkdir -p /data && chown bun:bun /data
USER bun
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["bun", "src/main.ts"]
