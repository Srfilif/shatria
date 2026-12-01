# Deployment

Shatria ships as **one container**: the NestJS API also serves the built Vite client, so there is a single
origin (no CORS, no cross-site cookies). The only external dependency is PostgreSQL 14+.

## Build and run

```bash
docker build -t shatria .
docker run -p 4000:4000 \
  -e DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DB?schema=public" \
  -e COOKIE_SECURE=true \
  -e TRUST_PROXY=1 \
  shatria
```

On start the container runs `prisma migrate deploy` (applies pending migrations, never drops data) and then
the API. Health check: `GET /api/health`.

## Environment

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string. Use a managed database with a strong password. |
| `COOKIE_SECURE` | yes in production | `true` adds the `Secure` cookie flag and HSTS. Serve over HTTPS. |
| `TRUST_PROXY` | behind a proxy | Number of reverse proxies in front (usually `1`). Without it the rate limiter sees the proxy IP. |
| `PORT` | no | Defaults to `4000`. |

## Database migrations

Migrations live in `apps/api/prisma/migrations` and are the source of truth for production.

```bash
pnpm --filter @chess-ai-lab/api db:migrate   # dev: create a migration after editing schema.prisma
pnpm --filter @chess-ai-lab/api start        # prod: migrate deploy + start
```

`pnpm db:push` and `pnpm db:reset` are **development/test only**.

## Scaling note

The rate limiter and live-game subscribers are in memory, so run **one instance** until a shared store
(Redis) is added. See [ROADMAP.md](ROADMAP.md).
