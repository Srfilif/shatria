# Production image: builds the Vite client and the NestJS API, serves both from one origin.
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/chess-core/package.json packages/chess-core/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @chess-ai-lab/web build \
 && pnpm --filter @chess-ai-lab/api build

FROM node:22-alpine
RUN corepack enable
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build /app /app
RUN pnpm install --frozen-lockfile --prod --filter @chess-ai-lab/api... \
 && pnpm --filter @chess-ai-lab/api exec prisma generate \
 && rm -rf apps/web/node_modules apps/web/src
USER node
EXPOSE 4000
WORKDIR /app/apps/api
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["pnpm", "start"]
