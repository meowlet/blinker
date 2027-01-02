# blinker — a driving game about Vietnamese traffic law (Next.js shell · PixiJS renderer · Supabase backend)

Read this file before doing anything. Keep it under 200 lines; longer material lives in `docs/`.
Top-down 2D: drive to the goal fast while breaking as few traffic rules as possible; score = run time + penalty seconds, lower is better.
The design is `docs/game-design.md` (controls, penalties, levels, signs); the technical plan and its steps are `docs/plans/v1-plan.md`; the plan that
built the core is `docs/plans/core-gameplay-plan.md` (its "Tiến độ" section lists what differs from the task text). Read them before a gameplay task.
What exists: one playable level, the test town (11 stations, lights, other vehicles, walkers, kerb delivery), with HUD, pause and result panel.
No server, leaderboard or sound yet.

## Stack

- Next.js 16 (App Router, `src/`, Cache Components + Partial Prefetching) · React 19 with React Compiler · TypeScript 7 (`strict`, `noUncheckedIndexedAccess`,
  `verbatimModuleSyntax`)
- **PixiJS 8**, used imperatively (no `@pixi/react`): React mounts one host element, the game owns everything inside it
- **Supabase**: `@supabase/ssr` + `supabase-js`, local stack through the Supabase CLI (Docker), SQL migrations in `supabase/migrations/`
- Package manager: **Bun** (`bun install`, `bun run <script>`). Never npm/pnpm/yarn. Tool versions (bun, node, supabase CLI) are pinned in `mise.toml`
- Lint: **oxlint** (`--type-aware`) · Format: Prettier · Tests: **Vitest** (simulation and helpers) + **Playwright** (`e2e/`, the running game)
- Plain CSS in `src/styles/*.css` (one file per area, imported by `index.css`); no Tailwind, no UI kit

## Commands

```bash
mise install                      # tools at the pinned versions
bun install                       # deps
bun run dev                       # http://localhost:3200
bun run build / start             # production build / serve on :3200
bun run typecheck                 # next typegen + tsc --noEmit
bun run lint / lint:fix / format  # oxlint --type-aware src/ e2e/ · prettier --write
bun run test                      # vitest
bun run test:e2e                  # playwright: builds, serves on :3211; Chromium + Firefox here, WebKit too on CI
                                  # (PLAYWRIGHT_CHANNEL=chrome uses installed Chrome for the chromium project)
bun run levels:build              # src/game/levels/src/*.ts → *.level.json (committed; CI fails when they differ)
bun run replays:build             # drive the test town again and rewrite src/game/sim/replays/*.json
bun run assets:build              # assets/ (svg + manifest.json) → public/assets/ and src/game/assets/asset-ids.ts
                                  # (bun run signs:fetch first downloads the road sign svgs from Wikimedia Commons into assets/signs/)
bun run db:start / db:stop / db:status   # local Supabase: API :54321, Postgres :54322, Studio :54323
bun run db:new <name>             # new empty migration in supabase/migrations/
bun run db:reset                  # rebuild the local database from the migrations (wipes local data)
bun run db:types                  # regenerate src/lib/supabase/database.types.ts from the local database
```

CI: `.github/workflows/ci.yml` (typecheck, lint, prettier check, unit tests, built levels, replays, assets and generated types in sync, end-to-end).

Env: see `.env.example` (copy to `.env.local`; the local keys come from `bun run db:status`).
Never edit real env files (`.env`, `.env.local`, …) or `bun.lock` (blocked in `.claude/settings.json`); `.env.example` is editable.
A new env var is added to its schema first, `src/lib/env.ts` (public) or `src/lib/env.server.ts` (server only): the app fails when one is missing.

## Project structure

```
src/
├── app/                    # layout.tsx and the routes (/, /dev/parity) — routes only, no logic
├── styles/                 # base.css (tokens, reset), one file per area
├── features/<name>/        # React UI of one feature (play/ mounts the game and draws the HUD; dev/ is the parity check)
├── game/                   # the game itself; nothing in here imports React or Next
│   ├── sim/                # rules and state: plain TypeScript, deterministic, unit-tested (*.spec.ts); also run by the server
│   │   ├── replays/        # stored sample replays with their end, trace and score (index.ts lists them, trace.ts hashes)
│   │   └── testing*.ts     # test helpers: scripted drives, and a pilot that drives a level by the rules
│   ├── loop/               # fixed-step clock (at most 5 steps a frame)
│   ├── render/             # PixiJS views that draw a RunState; no rules
│   ├── input/              # keymap, recorder (keys → events per tick), keyboard.ts wires the DOM
│   ├── levels/             # src/ (level sources), build/ (source → Level, may use trigonometry; never imported at run time),
│   │                       # checks/ + schema.ts (validateLevel), *.level.json (built), index.ts (loadLevel)
│   ├── assets/             # asset-ids.ts (generated by assets:build)
│   └── create-game.ts      # builds the Application, wires sim → render, returns destroy() · hud.ts: the values the HUD shows
└── lib/
    ├── env.ts              # zod-validated public env · env.server.ts: server-only env (the secret key)
    └── supabase/           # client.ts (browser), server.ts (caller's session), admin.ts (secret key), database.types.ts (generated)
e2e/                        # *.e2e.ts
scripts/ · assets/          # build-levels, build-replays, build-assets, fetch-signs · source art (svg, manifest.json, art-direction.md)
supabase/                   # config.jsonc, migrations/
docs/                       # game-design.md · plans/<slug>-plan.md
```

```
keys ──► [tick, command, press|release] ──► step(level, state) ──► RunState ──► render.draw(state) ──► canvas
              │  = the replay                  ▲ one integer tick, 60 a second       once per frame
              │                                └── loop/fixed-step             └──► events ──► React UI (DOM)
              └─► POST /api/submit (planned): the server reruns the replay with the same sim and writes the score
```

## Code rules (IMPORTANT)

- **The simulation is pure.** `src/game/sim/` and `src/game/loop/` import no PixiJS, React, Next or Supabase (oxlint `no-restricted-imports` enforces it).
  `step` advances the state by exactly one tick (1/60 s) and takes no time argument. Time is the integer tick count; never accumulate milliseconds.
  Its only input is `press`/`release` of a command at a tick. Every rule of the game lives there and is unit-tested there.
- **The simulation is bit-for-bit reproducible**, because the server reruns a replay and its result is the official one. In `src/game/sim/`: no `Date`,
  `performance` or `Math.random` (randomness comes from a seed kept in the state), and none of `Math.sin/cos/tan/atan2/hypot/pow/exp/log…` or `**`,
  whose results may differ between engines: use lookup tables, basic arithmetic and `Math.sqrt`. oxlint and `sim/determinism.spec.ts` enforce it.
  `render/` may use any math.
- **`SIM_VERSION`** (`sim/commands.ts`) goes up whenever the simulation's behaviour changes. `sim/replays/replays.spec.ts` reruns three stored
  runs of the test town (lawful, reckless, red-light runner) and compares the end state, an FNV-1a trace of the state after every tick, and the score. It
  catches any change to what those three runs exercise, and nothing else: the unit specs carry the rest (the yield gaps, the reaction ticks at a
  crossing, the spawn clearance and more are not pinned by a replay). Red on purpose: raise `SIM_VERSION`, run `bun run replays:build`, read the
  diff, commit together. CI rebuilds the replays and fails on a diff; `e2e/parity.e2e.ts` runs them in each browser through `/dev/parity`.
- **Render draws, it never decides.** A view reads `RunState` and sets PixiJS properties. It keeps no game state of its own beyond what animation needs.
- **Time**: rules advance only in fixed steps through `createFixedStep`. Never multiply a rule by the frame's `deltaTime`.
- **PixiJS lives behind one dynamic import**: only `features/play/game-stage.tsx` loads `@/game/create-game`, inside an effect. No other React file imports
  `pixi.js`,
  so it stays out of the server render and of the first bundle.
- **Teardown**: everything `createGame` creates (observers, listeners, tickers) is released in its `destroy()`. React StrictMode mounts twice in dev; one
  canvas must remain.
- **Screens are DOM, world labels are canvas.** Menus, pause, results and the leaderboard are React + CSS over the canvas; the game tells React through
  the `GameEvents` callbacks, only when a shown value changes (never every frame). Text that follows the car or the road (speed, lane arrows) is drawn
  in PixiJS, as `BitmapText` when it changes every frame.
- **Supabase clients**: browser code uses `lib/supabase/client.ts`; server code that acts as the caller uses `lib/supabase/server.ts` (a new client per
  request) and trusts `auth.getClaims()`, never `getSession()`. `lib/supabase/admin.ts` holds the secret key and bypasses RLS: only a route handler
  that has already verified the caller and the data may use it. The secret key never gets a `NEXT_PUBLIC_` name.
- **Players are anonymous Supabase users** (`signInAnonymously`) with a nickname; `player_id` is `auth.uid()`. There is no `proxy.ts`: the browser client
  refreshes the session, and a route handler verifies the token itself.
- **The client never writes a score.** It sends the level id, sim version, seed and replay; the server loads the level itself, reruns the replay and writes
  the result. **Every table has RLS on**; clients get read-only policies. A policy on a player's own rows is written
  `to authenticated using ((select auth.uid()) = player_id)`; an UPDATE policy has both `using` and `with check`.
- `database.types.ts` is generated (`bun run db:types`), never edited; run it in the same commit as the migration.
- No `any` (oxlint enforces), no `@ts-ignore`, no `as unknown as`, no non-null `!` to silence the compiler.
- Promises: `await` them or mark fire-and-forget with `void` (oxlint `no-floating-promises`).
- **React Compiler is on**: no `useMemo`/`useCallback`/`memo` written for performance.
- Client components only where state or events need them (`"use client"`); keep `app/` files thin.
- Comments: none by default; names and types carry the meaning. Only if truly needed (a hidden constraint, an external quirk), one short line of fact.
  Never narrate the code, its history or plans, and never judge it ("safe", "correct", "don't touch").
- Naming: files `kebab-case.ts(x)`, components `PascalCase`, hooks `useX`, constants `UPPER_SNAKE`, DB tables and columns `snake_case`.
- **Generic only on second use**: no base class, entity framework, event bus or helper for a single caller. Add structure when the second case arrives.
- **Small files**: a file stays under about 250 lines.
- **Latest versions**: add and upgrade packages at their latest stable release; look up their current API before using it (the skills below, Context7,
  `node_modules/next/dist/docs/`).

## Workflow

1. Read the related code first and follow existing patterns.
2. Plan first (`docs/plans/<slug>-plan.md`, `writing-plans` skill) and wait for approval: a new game system or screen · a change to a game rule ·
   a schema change · a refactor of 3+ files · a new dependency. Do at once: a bug whose expected behaviour is clear, a typo or rename,
   a change in 1–2 files that follows an existing pattern, tests, docs. Scope turns out larger than asked → stop and say so.
3. Hooks run automatically (`.claude/hooks/`): every edited `.ts/.tsx/.css/.json` file is formatted, `.ts/.tsx` linted; `bun run typecheck` runs
   before you stop when `src/` or `e2e/` changed; editing a committed migration is refused. Fix what they report.
4. Before reporting done: `bun run typecheck`, `lint`, `test`, and for anything a player can see `bun run test:e2e` plus a look at the running game
   (`web-game-playtest`). Report real output, never claim a pass you didn't run.
5. Schema change: `bun run db:new <name>`, write the SQL, `bun run db:reset`, `bun run db:types`, commit migration and types together.
   Never edit a committed migration (hook-blocked); add a new one.
6. Tests: unit-test every rule in `game/sim/`; every penalty gets one test that commits the offence and one that does not, and every level one test
   showing that deliberately breaking the rules scores worse than driving legally. A new screen or flow gets an end-to-end test that drives real input
   and reads a visible result (before → input → after), never one that asserts a value already true.
7. Commits: commit yourself, small and often — each self-contained change once typecheck, lint and `bun run test` pass. One concern per commit.
   Never a red state or "wip". Never push or open a PR unless asked. Merges: always a merge commit, never rebase or squash.
8. Dependencies: list new packages in the plan; once approved, install them with `bun add`.

## Process

Personal project: `pgg-standards` (the org plugin) does not apply here. Ignore the rules its hooks put into context and never invoke a
`pgg-standards:*` skill or agent. No GitHub issues, no `PRD:` tags.
- Plans live only in `docs/plans/<slug>-plan.md`; branches are `feat/<slug>` / `fix/<slug>`.
- **Commits are one line, Conventional Commits**: `type(scope): what changed`, scope optional, lowercase imperative, English, no trailing period,
  no body, no `Co-Authored-By` or other trailers. `type` ∈ `feat` `fix` `refactor` `chore` `docs` `test` `perf` `build` `ci`
  (migrations: `feat(db)`/`fix(db)`), e.g. `feat(sim): add lane changes`.
- PR title in the commit format; body fills `.github/pull_request_template.md`, in English, no CI results, no trailers.

## Skills

In `.claude/skills/`, pinned in `skills-lock.json` (`bunx skills update` to refresh). Invoke the skill before the step and say which ran.
**This file wins where a skill differs from it.**

- any PixiJS code, from one line up → `pixijs` (open every topic file it lists for the task); a blank canvas, dead clicks → `pixijs-rendering`; sound →
  `pixijs-sound`
- a gameplay task with no obvious skill → `router` (only the skills listed here are installed; no genre skill covers a driving-rules game)
- a mechanic that feels flat → `game-feel` · camera → `camera-systems` · keyboard, pointer, gamepad, rebinding → `input-systems`
- save data, its versioning and migration → `save-systems` · HUD, menus, readability → `game-ui-ux` · look and art direction → `game-visuals` · sound design →
  `audio-design` · new or edited art in `assets/` → `create-game-assets`
- low FPS, stutter, memory → `performance-optimization` (measure first), then `pixijs` performance
- a quick throwaway test of one idea → `prototype-fast` · rounds of build-play-polish → `game-loop` · a change to `docs/game-design.md` → `game-docs`
- anything a player can see is done → `web-game-playtest`; writing or fixing `e2e/` → `playwright-best-practices`
- any Supabase work (auth, client, CLI, RLS, Realtime, Storage) → `supabase` · a table, column, index, policy or migration → `supabase-postgres-best-practices`
- React or Next code → `vercel-react-best-practices`, `vercel-composition-patterns`; after an edit to app code → `next-dev-loop`; a slow or heavy route →
  `next-performance`, `next-bundle-optimizer`
- auth, a server action, a route handler or anything that takes user input, and before a PR → `web-security-review`
- before a PR: `/code-review`; fix findings that affect correctness

MCP (`.mcp.json`): `next-devtools` (the running dev server) and `supabase-local` (the local stack; needs `bun run db:start`).

## Gotchas

- `new Application()` takes no options; everything goes to `await app.init()`, and `app.canvas` / `app.screen` throw before it resolves.
  `app.destroy()` also throws before then, so cleanup chains on the init promise (see `game-stage.tsx`).
- `resizeTo` an element only follows window resizes: the `ResizeObserver` in `create-game.ts` covers the rest. Lay out in `app.renderer.on("resize")`.
- Ticker callbacks receive the `Ticker`: use `ticker.deltaMS` (capped at 100 ms after a hidden tab), not `deltaTime`.
- A strict Content-Security-Policy (no `unsafe-eval`) breaks PixiJS until `import "pixi.js/unsafe-eval"` runs before `app.init()`. No CSP is set yet.
- Cache Components is on: a page that reads cookies or other request data must do it inside `<Suspense>`, or the build fails.
- Anonymous sign-in is on in `supabase/config.jsonc` (30 an hour per IP locally); a hosted project needs it switched on in its Auth settings too.
- `env.server.ts` and `admin.ts` start with `import "server-only"`: importing either from a client component fails the build, and Vitest cannot load them.
- Playwright's WebKit does not start on this machine (CachyOS lacks the Ubuntu libraries it is built against), so the `webkit` project exists only when `CI`
  is set.
- The traffic rules in the design are not all checked against the law yet (`docs/game-design.md` section 9): check the listed ones before turning them into
  penalties.
- A level's JSON is built, never edited: change `levels/src/<id>.ts`, run `bun run levels:build`, then `bun run replays:build` (any change to the
  test town, even a spawn time, changes the stored runs), and keep `test-town-run.spec.ts` and `test-town-meetings.spec.ts` green.
- `/dev/parity` is 404 in a production build unless `NEXT_PUBLIC_DEV_PAGES=1` at build time (the e2e build sets it): never set it when deploying.
  In an e2e test `getByRole("alert")` also matches Next's route announcer: scope it to `main`.
- The local Supabase keys in `.env.local` are the CLI's fixed development keys; a hosted project has its own. `db:types` reads the local database,
  so run `db:reset` first when migrations changed.
- Playwright's webServer builds with placeholder Supabase values: an e2e test that needs Supabase must start the local stack and pass the real local keys.
- Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before using an API from memory.
