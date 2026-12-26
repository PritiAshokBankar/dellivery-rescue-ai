# Build from the repository root:  docker build -f apps/api/Dockerfile -t rescue-api .
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
RUN npm ci --workspace apps/api --include-workspace-root --ignore-scripts
COPY apps/api apps/api
RUN npm run build -w apps/api && npm prune --omit=dev --ignore-scripts

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/apps/api/dist apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/prisma apps/api/prisma
COPY --from=build --chown=node:node /app/apps/api/eval apps/api/eval
COPY --from=build --chown=node:node /app/apps/api/package.json apps/api/
USER node
WORKDIR /app/apps/api
EXPOSE 4000
# Migrations take an advisory lock, so several instances may start at once.
CMD ["sh", "-c", "node dist/scripts/migrate.js && node dist/scripts/seed.js && exec node dist/src/main.js"]
