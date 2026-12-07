# CS2 Map Veto

Map veto tool for competitive CS2 matches: password-protected lobbies,
captain invite links, observers, BO1 and BO3 vetoes with starting-side
selection, and live updates for everyone in the lobby.

## Veto formats

| Format | Order                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------ |
| BO3    | A ban, B ban, A pick (B picks side), B pick (A picks side), A ban, B ban; decider sides by knife round |
| BO1    | A, B, A, B, A, B ban; A picks the starting side on the remaining map                                   |

The orders live in `src/lib/veto/sequences.ts` and `private.veto_sequence()`
in the database; keep both in sync.

## Map pool

The Active Duty pool is in `src/config/maps.ts` (Ancient, Anubis, Cache,
Dust II, Inferno, Mirage, Nuke — current since July 2026). Update it when
Valve rotates the pool; existing lobbies keep the pool they were created with.

## Local development

Requires Docker Desktop.

```bash
npm install
npx supabase start            # applies migrations; prints local URL and keys
npx supabase test db          # pgTAP tests
```

Create `.env.local` from `.env.example` with the local values printed by
`npx supabase status` (`API_URL`, `PUBLISHABLE_KEY`, `SECRET_KEY`), then:

```bash
npm run dev
```

## Hosted Supabase

- Enable **Anonymous Sign-Ins** (Authentication → Providers).
- Enable **Realtime** and turn off "Allow public access" in Realtime settings,
  so lobby channels stay private.
- Apply the migrations: `npx supabase link` then `npx supabase db push`.

## Quality checks

```bash
npm run lint
npm run format:check
npm test
npm run build
```

## Stack

- Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui
- Supabase Auth (anonymous sessions), Postgres with RLS, Realtime Broadcast
