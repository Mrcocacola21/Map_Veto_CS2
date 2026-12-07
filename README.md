# CS2 Map Veto

Frontend foundation for a professional CS2 map veto tool.

## Development

```bash
npm run dev
```

Create a local `.env.local` from `.env.example` and provide the Supabase project URL
and publishable key. Anonymous Sign-Ins must be enabled in the Supabase Dashboard
before the session bootstrap can create users.

## Quality checks

```bash
npm run lint
npm run format:check
npm run build
```

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase SSR/Auth
