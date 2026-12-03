# AGENTS.md — GuessHive

Instructions for AI coding agents (Claude Code, Codex, Cursor, …) working in this repository.
Read this file fully before starting any task. `PLAN.md` holds the work to be done.

## 1. What we are building

**GuessHive** is a social platform where people give their opinion and make predictions, without money.

- **Opinions**: "Who is the best footballer?", "What is your favourite dinner?"
- **Predictions**: "Will Ajax win the Eredivisie?", "Will it snow at Christmas?", scored on accuracy with points instead of money.
- **Local per country**: every country can get its own questions and its own results ("What does the Netherlands think?"), and global questions can be compared country by country, for example on a world map. At launch local content exists for NL and BE; other countries unlock when `localEnabled` is switched on.
- **Fun and social**: follow people, compare with friends ("you agree 72% with Sam"), comments, streaks, badges, leaderboards, and share cards.

Product principles. Use them to decide when something is unclear:

1. **Vote first, then see results.** Results and comments stay hidden until the user has voted, forecast, or explicitly skipped. Skipping reveals results but locks out voting on that question. (Exceptions: share cards show results, and once a question has closed everyone sees its results, including guests and search engines; see PLAN.md "UX-beslissingen".) Guests can browse all public questions (never the Dark Corner or private groups), and their first tap opens the sign-up sheet, after which the vote is submitted for them.
2. **Fast and fun beats complete.** Voting must take one tap. Every extra step costs users. The tone is playful and warm (honey yellow, rounded shapes, a bee mascot). See "UX-beslissingen", "Extra functies" and "Verdienmodel" in PLAN.md, which are binding for UI work.
3. **Local feels local.** Country questions are in the local language and about local topics.
4. **Trustworthy numbers.** One person gets one vote, there are no fake accounts, and small demographic groups (fewer than 10 voters) are never exposed (see privacy rules).
5. **No real money in the game, ever.** Points, rankings, streaks and freezes are never for sale, and there is no crypto or money flowing between users through GuessHive. Friends may "bet" with group points and optionally write a stake note between themselves, but GuessHive never handles or settles money between users. A premium subscription for comfort (plus its own badges; bee parts and colours are unlocked by playing, never bought), media insights/embeds and labelled sponsored questions are the only revenue (see PLAN.md "Verdienmodel").

## 2. Tech stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| Runtime | Node.js LTS (26.x, owner decision 2026-11-19), TypeScript 6.0 `strict` everywhere (TS 7 once svelte-check and typescript-eslint support it) |
| Frontend | SvelteKit 3 + **Svelte 5 (runes)**, SSR on, `adapter-vercel` on Vercel, region `fra1` (owner decision 2026-11-20; task 1.13). The api, Postgres and Redis run on an EU host, not on Vercel |
| UI | Tailwind CSS v4 + shadcn-svelte (Bits UI), lucide-svelte icons, self-hosted fonts (Fredoka + Nunito via @fontsource, never a font CDN) |
| i18n | Paraglide JS (via `sv add paraglide`), locale-prefixed routes `/nl/...`, `/en/...` |
| Backend | NestJS (latest major), REST, OpenAPI via `@nestjs/swagger` |
| Validation | zod schemas in `packages/shared`, used by both web and api (in the api through NestJS 12's built-in Standard Schema validation, ADR 0003) |
| Database | PostgreSQL 18+ (ids default to its built-in `uuidv7()`) with Prisma ORM and Prisma Migrate |
| Cache/jobs | Redis + BullMQ (rate limits, leaderboards, scheduled jobs, notifications) |
| Auth | Better Auth in the api: Google, Apple, email magic link, email + password |
| Email | Resend (prod), Mailpit (local) |
| Files | S3-compatible storage (Cloudflare R2), SeaweedFS locally (MinIO no longer ships Docker images) |
| Bot protection | Cloudflare Turnstile on sign-up and sensitive actions |
| Tests | Vitest everywhere (web, shared, api), Playwright (e2e). The api is ESM-only, like NestJS 12 itself (ADR 0002) |
| Quality | ESLint + Prettier, husky + lint-staged, GitHub Actions CI |
| Observability | Sentry (errors), Vercel Web Analytics (cookieless, only after opt-in consent, never on private pages; owner decisions 2026-11-20 and 2026-11-24) |

Do **not** introduce React, Next.js, or another UI framework. Do not swap a core choice above without asking the owner first and recording the decision in `docs/decisions/`.

Library APIs change quickly (Svelte 5, Tailwind 4, Prisma, NestJS, Better Auth). **Look up current docs (context7 MCP or official docs) before using an API you are not certain about.** Do not write Svelte 4 syntax (`export let`, `$:`, `on:click`, stores for local state). Use runes (`$state`, `$derived`, `$effect`, `$props`) and `onclick`.

## 3. Repository layout

```
GuessHive/
├─ apps/
│  ├─ web/                 SvelteKit app (pages, UI, server load functions, /api proxy)
│  └─ api/                 NestJS app (business logic, auth, database, jobs)
├─ packages/
│  ├─ shared/              zod schemas, shared types, enums, constants (countries, locales)
│  └─ config/              shared eslint / tsconfig / prettier config
├─ docs/
│  └─ decisions/           ADRs: NNNN-short-title.md
├─ .claude/
│  └─ agents/              specialised subagents (see §6)
├─ docker-compose.yml      postgres, postgres-test, redis, mailpit, seaweedfs for local dev
├─ AGENTS.md               this file
├─ CLAUDE.md               points to this file
└─ PLAN.md                 the roadmap and task checklist
```

### Request flow

The browser only talks to the SvelteKit origin (e.g. `guesshive.com`):

- Pages are rendered server-side. `+page.server.ts` load functions and form actions call the NestJS api over HTTP, forwarding the session cookie.
- Client-side calls go to `/api/*` on the SvelteKit origin, and `hooks.server.ts` proxies them to NestJS. This avoids CORS and keeps auth cookies first-party.
- NestJS owns **all** business rules, authorization and database access. SvelteKit never talks to Postgres directly.

### NestJS module layout

Use one module per domain: `auth`, `users`, `questions`, `votes`, `forecasts`, `results`, `scoring`, `social` (follows, comments, reactions), `groups`, `notifications`, `gamification`, `personalization` (own bee, seasonal mascots, display settings), `moderation`, `ambassadors`, `media` (uploads + image moderation), `flags`/`entitlements`, `billing` (phase 13), `admin`, `health`.

Infrastructure modules (phase 1) already exist; reuse them instead of adding parallel ones: `config` (parsed env as `API_ENV`), `logging`, `prisma`, `redis` (shared ioredis connection, `redis-errors.ts` helpers), `queue` (BullMQ; register queues with `registerQueue()`, processors extend `SwitchableWorkerHost`), `rate-limit` (`@RateLimit()`), `settings` (`AppSetting` register) and `flags`.

- Controllers stay thin: parse and validate input, call a service, map the output.
- Services hold the logic. Prisma is accessed only through services (or repositories inside a module).
- Use guards for auth and roles (`@Roles('ADMIN')`). Never check roles ad hoc inside controllers.

## 4. Commands

Keep this section up to date when scripts change. Package filters accept the short names `web`, `api` and `shared`.

```bash
pnpm install              # install everything (also sets up the husky git hooks)
docker compose up -d      # start postgres (:5440), postgres-test (:5441), redis, mailpit, seaweedfs
pnpm dev                  # run shared (watch) + web (:5173) + api (:3000) via turbo
pnpm format:check         # prettier --check over the whole repo (root files included; CI runs it)
pnpm lint                 # prettier --check + eslint in every package
pnpm typecheck            # tsc / svelte-check in every package
pnpm test                 # Vitest in every package (web component tests run in Chromium)
pnpm test:e2e             # Playwright (web) + supertest HTTP tests (api)
pnpm test:integration     # api integration tests against postgres-test (:5441) + redis (needs docker compose up)
pnpm build                # production build
pnpm format               # prettier --write over the whole repo
pnpm --filter web exec playwright install chromium   # one-time: browser for web tests
```

Database (Prisma 7, `apps/api`): `pnpm --filter api db:generate` (regenerate the client into `src/generated`, gitignored; turbo runs it before build/lint/typecheck/test), `pnpm --filter api db:migrate` (create/apply a migration; needs `apps/api/.env` with `DATABASE_URL`). Added in task 1.4: `pnpm --filter api db:seed` (local database only). Deployments: `pnpm --filter api db:deploy` (`prisma migrate deploy`, applies committed migrations only). API docs (task 1.6, only with `NODE_ENV=development`): http://localhost:3000/docs, JSON at `/docs-json`.

On Windows, Turborepo needs `pnpm` resolvable on `PATH` without hitting a malformed entry first (see README "Troubleshooting").

## 5. How to work

1. **Follow `PLAN.md` in order.** Pick the first unchecked task unless the owner says otherwise, and never while PLAN.md "Laatste stand" says building is OFF (see "Master switch" below). Read the whole phase before starting it.
2. **One task at a time.** Finish it, verify it, tick the box `[x]` in PLAN.md, then move on.
3. **Definition of done** for every task:
   - Code compiles: `pnpm typecheck`, `pnpm lint` and `pnpm format:check` pass.
   - Tests are written or updated, and `pnpm test` passes.
   - The review gate from §6 has passed, with no open 🔴 findings.
   - UI changes are checked in a browser (desktop and mobile width, light and dark).
   - User-facing strings exist in both `nl` and `en`.
   - PLAN.md is updated (box ticked, notes added if something changed).
4. **Git**: follow the branch model in "Git workflow" below. You may commit, merge and push on your own, within the rules below.
5. **Ask, don't guess.** The owner makes every real decision. See "Decisions: always consult the owner" below.
6. **Keep the owner's Google Drive copy current.** The owner reads the plan and mockups in Google Drive (folder "GuessHive"; on this PC `G:\Mijn Drive\Administratie\T&M Labs\GuessHive`, synced by Drive for desktop).
   - **PLAN.md** is copied there by a local post-commit hook (later a husky hook, see PLAN.md 0.9). So **commit PLAN.md changes promptly**: an uncommitted change never reaches Drive. If the hook is missing, copy the file by hand and restore the hook.
   - **Mockups**: the Google Doc "GuessHive – Mockups" in that folder links to the design canvas, which is updated in place, so normal canvas edits need no Drive action. If the canvas gets a new URL or new sections, update that Doc. That needs the Google Docs connector; without it, tell the owner instead of creating a second file.
   - **Mockups PDF**: "GuessHive – Mockups.pdf" in that folder is a PDF export of the canvas. After changing the canvas, re-export it: open the canvas in the built-in browser (the owner must be signed in to claude.ai there), then Deel › Exporteren › PDF › all artboards. Downloading needs the owner's OK. Then copy the file from `Downloads` over the existing PDF (same name, so Drive keeps the same link).
   - Never trash or replace files in the owner's Drive, other than overwriting these mirrored copies.
7. **Record decisions.** Any significant technical choice (new dependency of consequence, architectural change) gets a short ADR in `docs/decisions/`.
8. **Do not add dependencies casually.** Prefer the platform and existing deps. When adding one, say why in the commit message.
9. **Leave the repo runnable.** Never leave `main` broken, and never commit commented-out code or stray debug logs.

### Decisions: always consult the owner

The owner wants to be consulted on every real choice. This applies to the main agent **and** to every subagent. Never pick an option silently because it seems reasonable.

**Needs the owner** (ask first):

- Anything user-visible that PLAN.md does not already specify: flows, copy tone, layout, which data is shown, defaults, limits, notification behaviour.
- The data model differing from the "Datamodel" section in PLAN.md (new tables, removed fields, changed relations).
- A new runtime dependency, a new external service, or anything that costs money or needs an account. A dependency named in a PLAN.md task counts as approved. Where a task offers alternatives ("X of Y"), propose one to the owner.
- Deviating from PLAN.md or AGENTS.md: skipping, merging or reordering tasks, or changing the stack.
- Security or privacy trade-offs, such as relaxing a rule, a weaker but simpler option, or accepting a 🟡 finding instead of fixing it.
- Reviewer findings where several fixes are reasonable and they differ in behaviour.

**Does not need the owner** (decide yourself, within the conventions):

- Internal naming, file structure inside a module, refactors without behaviour change.
- Choosing between equivalent implementations with identical behaviour.
- Fixing a clear bug or a 🔴 finding with one obvious fix.
- Test structure and test data.

**Subagents never ask the owner directly.** When a subagent hits a decision, it stops on that point and includes a block in its output:

```
DECISION NEEDED: <question>
Options: A) … B) … C) …
Recommendation: <option> because <reason>
Blocks: <what cannot continue until answered>
```

The main agent collects these and asks the owner.

**How to ask:**

1. Write the question in PLAN.md under "Open vragen": the context in 1–2 sentences, 2–4 options with trade-offs, your recommendation, and the task it blocks.
2. Ask with `AskUserQuestion`: up to 4 questions per call, recommended option first and marked "(Recommended)", in Dutch, and with a `preview` mockup for UI choices. Remote Control is on, so the owner can answer from the Claude mobile app.
3. Send one `PushNotification` (Dutch, under 200 characters, for example "GuessHive: 2 vragen over de feed-layout wachten op je antwoord"), so the question reaches the owner's phone.
4. **Keep working while you wait, if you can.**
   - If other unblocked tasks exist, park the question (steps 1 and 3 only) and continue with them. Ask the parked questions in one batch when you reach a natural stop: end of a task, or before pausing.
   - If nothing unblocked remains, ask right away. Set `.agent-state.json` to `waiting_for_owner` and wait for the answer. Waiting does not use up quota.
5. After the answer: record it under "Vastgelegde beslissingen" in PLAN.md, in the matching table (the main table, "UX-beslissingen", "Lancering & landen", "Extra functies" or "Verdienmodel"), or in an ADR for technical choices. Remove it from "Open vragen", and continue.

### Git workflow

```
main ─────────────●─────────────────────────●──────────   stable, finished phases only (tag phase-N-done)
                   \                       /
phase/1-database    ●───────●───────●─────●                one branch per phase, from main
                     \     / \     /
task/1.3-schema       ●─●─●   \   /                        one branch per PLAN.md task, from the phase branch
task/1.4-seed                  ●─●
```

| Branch | Created from | Merged into | When |
|---|---|---|---|
| `main` | — | — | Always runnable. Only receives finished phases. |
| `phase/<N>-<slug>` (e.g. `phase/0-foundation`) | `main` | `main`, with `--no-ff` | After the phase gate (§6) passes and all acceptance criteria are met. Tag it `phase-<N>-done`. |
| `task/<N.M>-<slug>` (e.g. `task/1.3-schema`) | its phase branch | phase branch, with `--no-ff` | After the task's review gate passes. Delete the task branch after merging. |

Rules:

- **Every PLAN.md task gets its own `task/` branch.** Exception: trivial changes (a one-line config tweak, a docs-only update, ticking boxes in PLAN.md) may go straight onto the phase branch.
- Commit often on task branches: each commit is one logical step and should compile.
- Commit messages follow Conventional Commits (`feat(votes): cast single-choice vote`, `fix(web): ...`, `test(api): ...`, `chore: ...`, `docs: ...`) and end with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before every merge, `pnpm lint`, `pnpm typecheck` and `pnpm test` must pass on the source branch.
- Never force-push, never rewrite history that has been pushed, and never commit secrets or `.env` files.
- **Interim merges**: only when the owner asks in chat, reviewed work that is already merged into a phase branch may go to `main` before the phase gate (`--no-ff`, no `phase-N-done` tag), after `pnpm lint`, `pnpm typecheck` and `pnpm test` pass. Unreviewed task branches never go to `main`.
- **Pushing** to GitHub (`origin`) is approved by the owner. Push task and phase branches after each merge into them, and push `main` plus the `phase-N-done` tag right after a phase merge. Never push `main` at any other time.
- **Planning-phase exception**: before phase 0 starts, and while building is off, planning-document changes (PLAN.md, AGENTS.md, `.claude/agents/`) made at the owner's request may be committed and pushed directly to `main`.

### Usage limits: pause cleanly, resume automatically

The owner is on a Claude **Pro** subscription, which has a 5-hour usage window and a weekly limit. Subagents count toward the same limits, and all of them run on Opus, so the review gate is expensive. Never let a limit cut you off in the middle of an edit.

**Check usage** with the `get_usage` tool (`mcp__ccd_session_mgmt__get_usage`, Claude desktop app) at these moments:

- before starting a new task,
- before launching the review gate,
- every ~30 minutes of continuous work.

If the tool is not available (e.g. plain CLI), work in small steps and keep the handoff note current after every task, so a hard stop never loses work.

**Thresholds**, based on the higher of the 5-hour and weekly percentages:

| Usage | Action |
|---|---|
| < 75% | Work normally. |
| 75–89% | Do not start a new task. Finish the current one if it is small, or bring it to a stable point (compiles, tests green or the failing test noted). Then pause. |
| ≥ 90% | Stop at the next stable point, even mid-task. Do not launch subagents. Pause. |

**Pausing** means:

1. Make sure the working tree is in a stable state: it compiles, with no half-written files.
2. Update the **"Laatste stand" (handoff)** section at the top of PLAN.md: current task id, what is done, what is left (including whether the review gate still has to run), uncommitted files, and any open questions.
3. Mark the current task `[~]` in PLAN.md.
4. Schedule the resume. Using the desktop app's scheduled-tasks tool (`create_scheduled_task` with `fireAt`), create a **one-time** task 5 minutes after the relevant `resetsAt`: the 5-hour reset normally, or the weekly reset if the weekly limit is the one that is full. Use the task id `guesshive-resume`, replacing any existing one. Its prompt must be self-contained:

   > Continue the GuessHive project in `<absolute repo path>`. Read AGENTS.md and the "Laatste stand" section of PLAN.md, then resume work from there following AGENTS.md. Check usage first.

5. Tell the owner, in Dutch, where you stopped and when work resumes.

**Resuming**: read "Laatste stand" first, verify the working tree matches it (`git status`, current branch), finish the `[~]` task (including its review gate), clear the handoff note, then continue with PLAN.md as usual.

The owner has authorised this pause-and-resume scheduling as standing policy for this project. Scheduled tasks only run while the Claude desktop app is open. If the computer is off, the task runs at the next launch.

### Autonomous runs and the session lock

The owner leaves the PC on so work continues on its own across 5-hour windows. Two scheduled tasks drive this:

- `guesshive-resume`: one-time, set by the agent when pausing (see above). This is the main driver.
- `guesshive-watchdog`: recurring every 3 hours. It is a safety net in case the chain breaks (crash, error, missed schedule).

To make sure **only one session works on the repo at a time**, every session uses the state file `.agent-state.json` in the repo root (gitignored):

```json
{
  "status": "working | waiting_for_owner | paused | blocked | off | done",
  "since": "2026-10-11T21:00:00+02:00",
  "resumeAt": "2026-10-12T01:35:00+02:00 or null",
  "task": "1.3",
  "note": "short human-readable reason"
}
```

**Master switch.** Before anything else, autonomous or interactive, read the Status line of PLAN.md "Laatste stand". If it says building is OFF ("Bouwen staat UIT"), do not start or resume any PLAN.md task, do not write `working`, and do not schedule `guesshive-resume`. Autonomous runs exit immediately. Only the owner turns building on, by saying so in chat. The session that receives that message updates the Status line and writes the state file. While building is off, interactive sessions may still edit planning documents (PLAN.md, AGENTS.md, `.claude/agents/`) when the owner asks. Write status `off` for this switch, and `blocked` only for "no unblocked task left". `waiting_for_owner`, `blocked` and `off` are cleared only by a session that receives the owner's answer or go-ahead in chat.

**At the start of every autonomous run** (resume or watchdog), after the master switch, check the state file before doing anything else:

| State file says | Action |
|---|---|
| `working` and `since` less than 6 hours ago | Another session is active. **Exit immediately** without touching anything. |
| `paused` and `resumeAt` still in the future | **Exit immediately.** The resume task will handle it. |
| `waiting_for_owner`, `blocked`, `off` or `done` | **Exit immediately**, regardless of age. Another session is waiting for an answer, or only the owner can unblock. |
| Missing (and PLAN.md says building is ON), `paused` with `resumeAt` in the past, or a stale `working` (6 hours or older) | Check usage. If it is below 75%, write `working` with `since` = now and the task id, then resume. Otherwise schedule `guesshive-resume` at the reset and exit. |

**While working**: keep `task` up to date. **On pause**: write `paused` with `resumeAt`. **On finishing everything that can be done unattended**: write `done`.

**Interactive sessions** (the owner chatting with you) also read the file. If an autonomous session is `working`, do not edit the repo. Tell the owner and let them decide. When the owner asks you to do PLAN.md work interactively, you become the working session: write `working` yourself.

**What autonomous runs may and may not do:**

- **May**: everything in PLAN.md phases 0–11 (including 7b and 9b), branches, local commits and merges, `pnpm install`, `docker compose up` / `down`, running tests, and the subagents.
- **Must not**:
  - force-push, or push `main` outside a phase merge;
  - create external accounts or enter credentials;
  - register domains or buy anything;
  - deploy to production (the Vercel Git integration deploying `main` after a phase merge is approved by the owner, 2026-11-27; agents never trigger a deployment themselves);
  - delete anything outside the repo;
  - change global system settings.
- **Tasks that need the owner** (OAuth app credentials, hosting choice, legal texts, domains): build everything possible with env-var placeholders and mocks, add the required owner action to "Open vragen" in PLAN.md, and continue with the next task. Only if **no** unblocked task remains: write `blocked`, notify the owner, and do not schedule a resume.
- **Phase 12 (launch) and phase 13 tasks 13.4–13.9** are never done unattended.

## 6. Subagents and the review gate

Specialised subagents live in `.claude/agents/`. Claude Code loads them automatically. Other tools can read the same files as checklists. The main agent **implements**, and subagents **research, test and review**. This keeps the main context small and gives every change a second pair of eyes that did not write the code.

### Roster

| Agent | Role | Writes code? |
|---|---|---|
| `docs-researcher` | Looks up current library docs (Svelte 5, NestJS, Prisma, Better Auth, Tailwind 4, …) and returns a short, version-correct summary with examples | No |
| `test-writer` | Writes unit, integration and e2e tests for a finished feature, runs them, reports failures | Tests only |
| `code-reviewer` | Correctness, edge cases, and compliance with this file (conventions, layering, i18n, pagination) | No |
| `security-reviewer` | Defensive review against §8 and §9: authZ, input validation, injection, XSS/CSRF, secrets, rate limits, privacy rules, dependency audit | No |
| `db-reviewer` | Prisma schema and migration review: constraints, indexes, migration safety, query performance | No |
| `ux-reviewer` | **Mandatory for every UX/GUI change.** Reviews with the `frontend-design` skill, plus accessibility, mobile-first layout, i18n completeness, light and dark mode, and SEO tags on new pages | No |

All subagents run on **Opus**. The owner chose quality over cost, so do not downgrade them. Because they are expensive, follow the usage rules in §5.

Reviewers are **read-only**. They report findings and the main agent fixes them. Findings use this format, ranked most severe first:

```
🔴 blocker | 🟡 should fix | 🔵 nit — path:line — problem — suggested fix
```

### When to delegate

- **Before** using an API you are not sure about, ask `docs-researcher`. Never code from memory against fast-moving libraries.
- **Broad searches** across the codebase ("where is X used", "map this module") go to a subagent (`Explore`), so file dumps stay out of the main context.
- **Independent work runs in parallel.** Launch reviewers together in one message, not one after another.
- **Do not delegate** small, obvious edits, or work that needs the conversation's full context to get right. The briefing costs more than doing it.
- Brief every subagent with: the task id from PLAN.md, the changed files (or `git diff main...HEAD`), what to focus on, and what output you expect. Subagents start without your context.

### The review gate (per task)

1. Implement the task (main agent).
2. `test-writer` adds or extends tests until `pnpm test` is green.
3. Run the reviewers **in parallel**, choosing them by what changed:

   | Change touches | Reviewers |
   |---|---|
   | Any code | `code-reviewer` |
   | Endpoints, auth, sessions, user input, uploads, comments, env/config, new dependencies | `security-reviewer` |
   | `schema.prisma` or migrations | `db-reviewer` |
   | **Anything a user can see**: Svelte components, styles, routes, messages, icons, copy, design mockups or canvases | `ux-reviewer` (**always**, see the UI rule below) |

4. Fix every 🔴 and 🟡. Deferring a 🟡 needs the owner (§5 "Decisions"): park it as an open question and record the approved deferral under the task in PLAN.md. Re-run a reviewer only on the fixed areas.
5. Tick the task.

### UI rule (owner requirement)

**Every change to UX or GUI is checked by the `ux-reviewer` subagent using the `frontend-design` skill**: Svelte code, CSS, copy, icons, and also design mockups and canvases (such as task 3.0). This applies to small tweaks and to fixes made after an earlier review: after fixing UI findings, run `ux-reviewer` again on the changed parts. A UI change is not done until `ux-reviewer` returns `Verdict: PASS`.

- The `frontend-design` skill comes from the `frontend-design` plugin (claude-plugins-official). If it is not available, `ux-reviewer` falls back to the checklist in its own file and says so. In that case, tell the owner.
- `ux-reviewer` cannot see a rendered page. If a change is hard to judge from code alone, also check it in the browser (desktop and mobile width, light and dark) as the definition of done requires.

### Phase gate

At the end of every phase, before ticking its acceptance criteria:

- Run `security-reviewer` over the full phase diff (`git diff <phase-start>...HEAD`) plus `pnpm audit`.
- Run `code-reviewer` over the full phase diff, looking for cross-task inconsistencies.
- Record the outcome in PLAN.md under the phase ("Phase review: 0 blockers, 2 deferred — see notes").

Security reviews in this project are **defensive** and limited to GuessHive's own code, its own local or staging environments, and its dependencies.

## 7. Code conventions

### General
- Code, identifiers, comments, commit messages and docs: **English**. Talk to the owner in **Dutch**.
- TypeScript `strict`. No `any` (use `unknown` and narrow). No non-null `!` unless truly proven.
- Validate every external input (HTTP body and params, query, env vars, webhook payloads) with zod at the boundary.
- Env vars are parsed once at startup with a zod schema. Fail fast on missing config. Keep `.env.example` up to date and never commit `.env`.
- Dates are stored as UTC `timestamptz`. Display them in the user's locale and timezone.
- Countries use ISO 3166-1 alpha-2 (`NL`, `BE`, `DE`). Regions use ISO 3166-2 (`NL-UT`). Locales use BCP 47 (`nl`, `en`).
- IDs are UUIDv7 (native Postgres `uuid`, generated by the database with `uuidv7()`, owner decision), plus a short public id for URLs. Never expose auto-increment ids.
- Public URLs use slugs plus a short id: `/nl/q/beste-voetballer-ooit-k3x9ma`.

### Svelte / SvelteKit
- Svelte 5 runes only. Components are `PascalCase.svelte`.
- SvelteKit 3 specifics: import shared code from `#lib/...` with the file extension (`#lib/foo.js`; `$lib` no longer exists). Declare env vars in `apps/web/src/env.ts` (`defineEnvVars` with zod schemas) and read them from `$app/env/private` or `$app/env/public`. Hook types come from `@sveltejs/kit/hooks`. Look up the Kit 3 docs before using any other `$app/*` or `@sveltejs/kit/*` API.
- Data loading happens in `+page.server.ts` / `+layout.server.ts`. Use form actions with progressive enhancement (`use:enhance`) for mutations where possible.
- Put shared UI in `apps/web/src/lib/components/`, with shadcn-svelte primitives under `lib/components/ui/`.
- Every public page sets `<title>`, a meta description, canonical, hreflang alternates and OG tags. Private pages (Dark Corner, groups, settings, notifications, admin) set `noindex`, stay out of the sitemap, and use a generic OG image without question text or results.
- Accessibility: semantic HTML, labelled controls, keyboard usable, contrast AA, respects `prefers-reduced-motion`.
- Mobile-first. Most users vote on a phone.

### NestJS / Prisma
- Request bodies, params and queries are validated with zod schemas from `packages/shared` through NestJS 12's built-in Standard Schema validation (`@Body({ schema })`, `StandardSchemaValidationPipe`; ADR 0003). Do not define types twice. A validation error returns `{ code: "VALIDATION_FAILED", message, issues: [{ location, path, code }] }`: request part (`body`, `query`, `params`), field path and error kind only, never the submitted value.
- Errors use Nest HTTP exceptions with a stable machine-readable `code` (e.g. `VOTE_ALREADY_CAST`) that the web app maps to translated messages.
- Prisma migrations are generated with `prisma migrate dev`. **Never edit a migration that has been merged to `main`.** Add a new one instead.
- Every query that lists data is paginated (cursor-based for feeds).
- Use transactions for multi-step writes, such as casting a vote and updating aggregates.
- Add indexes for every foreign key and for every column used in feed filters or sorting.

## 8. Security rules (non-negotiable)

- The server enforces **one vote/forecast per user per question**, with a DB unique constraint plus a service check. The client is never trusted for counts, country, scores or roles.
- Every endpoint has explicit authorization. Default deny: guards on by default, with `@Public()` to opt out.
- Rate-limit voting, forecasting, commenting, reporting, uploads, group invites, sign-up, login, magic-link requests and question submission (Redis-backed).
- Hash passwords with argon2 or scrypt (Better Auth default). Never log passwords, tokens, magic links or full emails.
- Session cookies are `HttpOnly`, `Secure`, `SameSite=Lax`. Protect state-changing requests against CSRF (same-origin proxy plus origin check).
- Sanitize user-generated content. Render comments as plain text (or a safe markdown subset), and never use `{@html}` with user input.
- Set security headers: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- Keep secrets only in env vars or the secret store. If you find a secret in code, stop and tell the owner.
- Admin settings (`AppSetting`) are validated in the api against hard bounds from the registry in `packages/shared` (for example the password minimum length: default 12, allowed 8–64). Legal and privacy rules (minimum age 16, Dark Corner 18+, k = 10, retention periods) are constants in code, never admin settings.

## 9. Privacy rules (AVG/GDPR and other privacy laws, EU-first)

### Legal compliance (hard requirement)

GuessHive must comply with these laws. They are requirements, not nice-to-haves:

- the **AVG/GDPR**, including the Dutch implementing act (UAVG);
- the **ePrivacy/cookie rules** (Telecommunicatiewet);
- the **Digital Services Act (DSA)** for platform moderation;
- the privacy law of **every country where we offer local content** (Belgium now; check others before switching `localEnabled` on, including non-EU laws such as UK GDPR).

Agents are not lawyers. When a feature processes personal data in a new way, flag it to the owner for a legal check under "Open vragen". Never guess that something is allowed.

- **Privacy by design and by default (art. 25)**:
  - collect the minimum;
  - default to the most private setting;
  - use data only for its stated purpose;
  - give every table with personal data a documented retention period, and delete or anonymise after it.
- **Lawful basis and processing register (art. 30)**: every processing purpose has a documented legal basis, recorded in `docs/privacy/processing-register.md` (verwerkingsregister):
  - **agreement** for the account, voting and forecasting;
  - **consent** for optional demographics, push, the Dark Corner and special categories;
  - **legitimate interest** for fraud prevention and security.
- **Special categories (art. 9)**: political questions, and Dark Corner questions about sex life, sexual orientation, health or drugs, can reveal special-category data through votes, forecasts and comments. Process them only with **explicit consent**:
  - a clear one-time consent screen per category before the first vote, withdrawable in settings;
  - store them with stricter access;
  - never use them for profiling, ads, sponsors, embeds or partner insights, except as aggregates of 10 or more voters;
  - cover them in the DPIA.
- **DPIA (art. 35)** before building high-risk features: special categories, the Dark Corner, minors (16–17), demographic breakdowns, fraud signals and AI moderation. Keep it in `docs/privacy/dpia.md`, and the owner has it checked.
- **Data subject rights**: users can exercise access/export, rectification, erasure, restriction, objection and portability in the app or through a documented support route. Requests are answered within one month.
- **Processors and transfers**: every external service that touches personal data needs a processing agreement (verwerkersovereenkomst) and EU data residency where possible. Today that means hosting, Resend, Cloudflare/R2, Sentry, analytics, Mollie, the Anthropic API and, if the owner enables it, a moderation API for the AI check.
  - Transfers outside the EU only with a valid mechanism (adequacy decision / EU-US Data Privacy Framework, or SCCs).
  - Never send personal data to a new service without the owner's approval.
- **Data breaches**: follow the documented procedure.
  - The owner notifies the Autoriteit Persoonsgegevens within 72 hours when required, and the affected users when the risk is high.
  - Agents report any suspected leak to the owner immediately.
- **DSA**: provide notice-and-action for illegal content, a statement of reasons when content is removed or an account is restricted, an appeal route and a point of contact. Moderation and sponsored content ("Gesponsord door …") are transparent. No targeted ads, and no profiling of minors or of special-category data.
- **AI (AI Act transparency)**: tell users when AI moderates or suggests content. AI alone never bans or suspends an account, and never removes content for good: content it flags waits for a human.

### Product rules

- **Individual votes are private by default.** Others only see aggregates and agreement percentages, unless the user explicitly makes a vote public.
- **k-anonymity threshold**: never show a demographic or geographic breakdown for a group smaller than **10 voters**. Show "not enough votes yet" instead. Enforce this in the api, not only in the UI.
- **Private groups are the one exception**: inside a private group, members see each other's votes and forecasts, because they explicitly consented when joining (`GroupMember.consentAt`). Nothing from a group may leak to public feeds, search, SEO or share cards.
- Demographic fields (birth date, gender, region) are **optional** and used only for aggregate breakdowns. Birth date is also used for the 18+ check. Never expose it, only the age bucket.
- Minimum age is 16. The **Dark Corner is 18+**: invisible to guests, minors and anyone who has not opted in, never indexed, never in share cards or push.
- Uploaded images are only shown after moderation: every image, including admin uploads, gets an automated scan plus a CSAM hash check. Clean user images are auto-approved, and flagged ones go to a human. Dark Corner images always get human review. Strip EXIF metadata.
- Fraud signals store only a salted IP hash, a coarse device hint and the IP country per day, kept for 30 days. Never store raw IP addresses.
- Users can export all their data and delete their account. The account is hidden immediately, there is a disclosed 14-day grace period (logging in again restores it), and after that personal data is hard-deleted and votes are kept anonymised for aggregates.
- Community moderators ("Wachtbijen") are 18+, see only public reported questions (never politics, the Dark Corner or groups), never see who asked or who reported, and only advise: admins make the final decision.
- Comments never reveal the commenter's choice unless they opt in for that comment. Public profiles identify the user by username only: never a real name (displayName) or city.
- No third-party tracking cookies, so no cookie wall is needed. Use cookieless analytics only.
- Store user data in the EU (EU hosting region for DB and api).

## 10. i18n rules

- No hard-coded user-facing strings in components or api error messages. Use Paraglide message keys.
- Exception: email texts (and later notification texts) are built in the api, which has no Paraglide. They live in a typed nl/en catalog in `apps/api/src/mail/templates.ts`, where the compiler enforces both languages (owner decision, 2026-12-03).
- Every new key is added to **both** `nl` and `en` in the same change.
- **UI language** (interface) and **content language** (question text) are separate concepts. Questions have translations (`QuestionTranslation`) and a `defaultLocale`. Fall back to `defaultLocale` when a translation is missing.
- Format numbers, percentages and dates with `Intl` and the active locale.

## 11. Testing rules

- **Unit tests** cover pure logic: scoring (Brier and points), aggregation, k-anonymity filtering, slug generation, permission helpers.
- **Integration tests (api)** run against a real Postgres (docker compose test DB) and cover voting, forecasting, resolution and auth flows.
- **E2E (Playwright)** covers critical journeys: sign up → onboarding → vote → see results; forecast → admin resolves → points awarded.
- Any bug fix starts with a failing test that reproduces it.

## 12. Out of scope (unless PLAN.md says otherwise)

- Real money between users, crypto, betting odds. Payments exist only for premium and partners (PLAN.md phase 13, behind flags, switched on by the owner).
- Native iOS/Android apps (we ship a PWA first).
- Languages other than `nl` and `en` at launch. Keep everything ready for more.
