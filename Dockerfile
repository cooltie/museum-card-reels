FROM node:22-slim AS base

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV STORAGE_DIR=/data/storage

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 3000
# Force the port we EXPOSE, regardless of any PORT the platform injects —
# Railway's proxy targets the EXPOSEd port for a Dockerfile service with no
# explicit target-port override, so an inherited PORT env var pointing
# elsewhere causes the app to bind somewhere the proxy never forwards to.
#
# Also force HOSTNAME=0.0.0.0: Docker always injects HOSTNAME=<container-id>
# into every container, and Next's standalone server.js does
# `hostname = process.env.HOSTNAME || '0.0.0.0'` — so without this override
# it binds to that container-id string (resolves to one specific internal
# address) instead of the wildcard interface, making it unreachable both
# externally and even from localhost inside the same container.
CMD ["sh", "-c", "PORT=3000 HOSTNAME=0.0.0.0 node server.js"]
