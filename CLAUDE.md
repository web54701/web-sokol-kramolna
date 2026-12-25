# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Dev server with HMR — includes the API (Worker runs in miniflare)
npm run build     # Type-check then build for production (output: dist/)
npm run lint      # Run ESLint across the codebase
npm test          # Whole Playwright suite: builds the site, creates a test DB, starts web + fake mail
npx playwright test tests/rezervace.spec.ts   # One file; add -g "A04" for one action
npm run preview   # Build, then serve via `wrangler pages dev` (real Pages behaviour)
npm run deploy:cron  # Deploy the standalone cron Worker
```

## Deployment

Every push runs [.github/workflows/kontrola-a-nasazeni.yml](.github/workflows/kontrola-a-nasazeni.yml):
lint, build and the whole test suite (4 parallel shards, made-up keys only). Only if all of it passes does
the `nasazeni` job deploy the checked `dist` to Cloudflare Pages via `wrangler pages deploy`
(`main` = production, other branches = preview at `<branch>.web-sokol-kramolna.pages.dev`).

- Cloudflare's own automatic Git deployments are switched off for production and preview and must stay off —
  they do not wait for tests. Never deploy the site with `wrangler pages deploy` by hand.
- The job needs the GitHub secrets `CLOUDFLARE_API_TOKEN` (permission Cloudflare Pages: Edit only) and
  `CLOUDFLARE_ACCOUNT_ID`. A run whose commit is no longer the branch head does not deploy.
- On failure the Playwright report with screenshots is attached to the run (`zprava-playwright-N`).
- The cron Worker is separate: `npm run deploy:cron`, by hand.

Commit messages are written in Czech, as is all user-facing copy.

## Stack

- **React 19** + **TypeScript 6** + **Vite 8**
- `@vitejs/plugin-react` with Oxc transform (not Babel)
- **Cloudflare Pages** (static assets + Pages Functions), **D1** (SQLite), **R2** (media)
- ESLint flat config (`eslint.config.js`) with `typescript-eslint`, `react-hooks`, and `react-refresh` plugins
- TypeScript strict mode: `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` are all enabled

## Architecture

A single-page React app with a CMS admin at `/admin` and a reservation system, backed by
an API that runs on Cloudflare's edge.

**Frontend** — no router library; view selection is local state. Calls the API with
relative paths (`/api/...`, `/media/...`) and `credentials: 'same-origin'`.

- [src/main.tsx](src/main.tsx) — entry point, mounts `<Root />`; [src/Root.tsx](src/Root.tsx) picks the view by pathname: `/admin/canvas` → `AdminCanvas`, `/admin` → `AdminApp` (both lazy), otherwise `<App />` inside `ContentProvider`
- [src/admin/](src/admin/) — CMS admin (live editing, media picker, revisions)
- [src/content/ContentProvider.tsx](src/content/ContentProvider.tsx) — loads `/api/content`
- [src/features/reservation/](src/features/reservation/) — reservation flow and admin view

**Backend** — one shared router, two entry points:

- [src/server/router.ts](src/server/router.ts) — `routeRequest()` dispatches every `/api/*`
  and `/media/*` route and returns `null` when nothing matches (caller serves static assets).
  Also holds the reservation, settings and blocked-slot handlers.
- [functions/[[path]].ts](functions/) — **production**: Pages Function calling `routeRequest`
- [src/worker.ts](src/worker.ts) — **dev only**: thin Worker doing the same, run by
  `@cloudflare/vite-plugin` so HMR and the API work together
- [src/server/](src/server/) — `auth.ts` (cookie sessions in D1), `users.ts`, `content.ts`,
  `media.ts` (R2), `email.ts` (Gmail API for reservation mails, Resend for alerts),
  `password.ts` (PBKDF2 via WebCrypto)
- [cron-worker/](cron-worker/) — separate Worker for the monthly Gmail-token check;
  Pages Functions do not support cron triggers

Server code uses web-standard APIs only (no `node:` imports).

**Routing on Pages**: `public/_routes.json` lists the paths that invoke the Function
(`/api/*`, `/media/*`); everything else is served straight from static assets. Unmatched
paths fall back to `index.html`, which is what makes SPA deep links work — so never add a
`404.html` to the build output.

**Config**: `wrangler.jsonc` is the Pages config and the source of truth for bindings
(production at top level, preview under `env.preview`) — these cannot be edited in the
dashboard while the file exists. `wrangler.dev.jsonc` is used only by the dev plugin.
Secrets live in `.dev.vars` locally and in the Pages dashboard in production.

TypeScript is split into three configs: `tsconfig.app.json` (frontend), `tsconfig.node.json`
(vite config), and `tsconfig.worker.json` (server code — `src/worker.ts`, `src/server`,
`functions`, `cron-worker/src`). The root `tsconfig.json` references all three, so
`tsc -b` type-checks everything.

## Tests

**Rule: every new feature or behaviour change must add or update tests in the same change. Report work
as done only after the whole suite (`npm test`), `npm run lint` and `npm run build` pass.** If something
could not be run, say so instead of reporting it as done.

- Tests live in [tests/](tests/) and are named after actions `A01`–`A35` from `docs/soupis-webu.md`.
  [docs/pokryti-testy.md](docs/pokryti-testy.md) maps actions to tests — update it when tests change.
- Tests assert the *correct* behaviour, not the current one. Never weaken or skip a test to make it pass.
- A known bug is written as a normal test that calls `knownDefect('popis')` right before the failing
  assertion (it wraps `test.fail`). Fixing the bug makes the test report "Expected to fail, but passed" —
  then delete the `knownDefect` line. Known layout bugs are the `DEFECTS` list in `tests/zobrazeni.spec.ts`;
  delete the row there. New screens go into `SCREENS` in the same file (checked at 390, 768 and 1440 px).
- `tests/support/server.mjs` builds a copy of the site in the system temp folder with its own D1/R2 and
  made-up keys, one web + mail server per Playwright worker (`TEST_WORKERS`, default 3). It must stay
  outside the repo: inside it, wrangler would load the real keys from `.dev.vars`. `MAIL_API_BASE`
  redirects mail to the fake server and must never be set in production.
- The browser clock is fixed to Wednesday of next week, 10:30 Europe/Prague (`NOW`). Requests to outside
  hosts are blocked and fail the test.

## Styling

Colors are CSS custom properties prefixed `--sk-` (`--sk-green-*`, `--sk-cream-*`, `--sk-rust`, `--sk-gold`, `--sk-ink`, `--sk-mute`, `--sk-line`, `--sk-status-*`), defined in [src/styles/tokens.css](src/styles/tokens.css) and imported by `src/index.css`. New UI should consume these tokens rather than hardcoding colors. There are no tokens for fonts or sizes, and the site has no dark mode.

Icons are inline SVG components in the `Icon` registry in [src/components/Icon.tsx](src/components/Icon.tsx): use `<Icon.pin size={22} />`, or `<IconByName name="pin" />` when the name comes from CMS content. Add new icons to that registry.
