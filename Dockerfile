# syntax=docker/dockerfile:1

# Node 24 matches the version this project is developed on (>=22.23 required).
ARG NODE_VERSION=24
ARG PNPM_VERSION=12.16.1

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
RUN npm install --global pnpm@${PNPM_VERSION}
WORKDIR /app

# pnpm copies file: dependencies into its store at install time, so the whole
# plugin directory (not just package.json) must be present here.
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY plugins/piano-inquiries ./plugins/piano-inquiries
RUN pnpm install --frozen-lockfile

# Local development: source is bind-mounted by docker-compose over /app.
FROM deps AS dev
ENV NODE_ENV=development
COPY . .
EXPOSE 4321
CMD ["pnpm", "dev", "--host", "0.0.0.0", "--port", "4321"]

# Production build.
FROM deps AS build
# EmDash serializes the database descriptor into the server bundle at build
# time, so the production image must know its database URL up front.
ARG DATABASE_URL
ENV DATABASE_URL=${DATABASE_URL}
COPY . .
RUN test -n "$DATABASE_URL" || (echo "ERROR: pass --build-arg DATABASE_URL=... when building the prod target" >&2; exit 1)
RUN pnpm build

FROM build AS prod
ENV NODE_ENV=production
# The Node adapter binds localhost unless HOST is set, which breaks port mapping.
ENV HOST=0.0.0.0
RUN pnpm prune --prod
EXPOSE 4321
CMD ["node", "./dist/server/entry.mjs"]
