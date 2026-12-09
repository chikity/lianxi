# 练习 Lianxi

A gamified, guided Chinese-study app — "renshuu, but for Chinese."

Planning docs live in `docs/`: the renshuu feature-parity checklist, the P0
MVP spec, and the audio spike plan.

## Status

M1 walking skeleton **complete**: email login → HSK 1 content (505 words /
300 hanzi, 21 hand-checked homograph corrections) → seeded schedules →
mastery-SRS quiz loop, verified end to end by `npm run smoke` (80 engine
unit tests + API/UI smoke against a running server).

## Stack

Next.js 15 (App Router, TypeScript) · Tailwind CSS v4 · Postgres 17 (Docker)
· Drizzle ORM · vitest

## Quickstart

```bash
docker compose up -d          # Postgres on :5432 (user/db/pass: lianxi)
npm install
npm run db:migrate             # apply committed migrations in ./drizzle
npm run content:fetch          # download CC-CEDICT (needs network, once)
npm run content:build          # derive HSK1 word + hanzi JSON
npm run content:import         # load into Postgres
npm run dev                    # http://localhost:3100
```

Useful checks:

```bash
npm run typecheck
npm test                       # SRS engine unit tests
npm run smoke                  # end-to-end quiz flow against the running stack
```

The dev server pins port **3100** because 3000 was already occupied on the
dev machine by an unrelated service. Override with `SMOKE_BASE_URL` if you
run the app elsewhere.

## Dev notes

- Auth is a **dev-only placeholder** (email, no password, signed session
  cookie). Replace with Auth.js/OAuth before anything public.
- `hanzi-writer-data` and `hsk30` are devDependencies used as offline data
  sources by the content pipeline; generated data is committed under
  `src/content/` so the repo is self-contained.
- Data attributions: see `docs/licenses.md`.
