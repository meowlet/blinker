# Blinker

A browser game: Next.js (App Router) for the shell, PixiJS for rendering, Supabase for accounts and data. TypeScript throughout, Bun as the package manager.

## Run it

```bash
mise install            # bun, node and the supabase CLI at the pinned versions
bun install
bun run db:start        # local Supabase in Docker; prints the URL and keys
cp .env.example .env.local   # then fill in the publishable key from `bun run db:status`
bun run dev             # http://localhost:3200
```

`CLAUDE.md` holds the commands, the structure and the rules of the codebase.
