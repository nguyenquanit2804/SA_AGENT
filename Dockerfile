# archi BFF + SA Workbench UI. Build: docker compose build (see docker-compose.yml).
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@9.6.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/cli/package.json packages/cli/
COPY packages/bff/package.json packages/bff/
COPY packages/web/package.json packages/web/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY packages packages
COPY architecture_ai/baseline architecture_ai/baseline
RUN pnpm build

FROM base AS runtime
# git + ssh client: discovery can clone a GitHub/GitLab repo (--depth 1) into a temp folder.
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN pnpm install --frozen-lockfile --prod && pnpm store prune
COPY architecture_ai/baseline architecture_ai/baseline
COPY packages/engine/templates packages/engine/templates
COPY packages/engine/schema packages/engine/schema
COPY --from=build /app/packages/engine/dist packages/engine/dist
COPY --from=build /app/packages/cli/dist packages/cli/dist
COPY --from=build /app/packages/bff/dist packages/bff/dist
COPY --from=build /app/packages/web/dist packages/web/dist
RUN mkdir -p /data/workspaces /sources && chown -R node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4310 \
    ARCHI_WORKSPACES_DIR=/data/workspaces ARCHI_SOURCE_ROOTS=/sources
USER node
EXPOSE 4310
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4310/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "packages/bff/dist/main.js"]
