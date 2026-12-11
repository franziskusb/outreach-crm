# AGENTS.md

Local cold-call CRM: Next.js App Router, React 19, Drizzle + better-sqlite3, shadcn/ui, Twilio Voice SDK, pnpm. See README.md for architecture and setup.

## Rules

- Never place a real call and never run `pnpm deploy:twilio` unless the user asks; it changes live Twilio config.
- Never read or print the Twilio env files or `.env*` (except `.env.example`). Secrets are parsed server-side only (`src/server/secrets.ts`).
- Tests never touch real data: unit tests use temp DBs, e2e runs on port 4610 against `.e2e/data` with Twilio stubbed.
- Migrations are additive only (`pnpm db:generate`, data fixes via `drizzle-kit generate --custom`); they run at startup.
- Code, comments and docs in English; data keys (stage ids, dispositions) and the seed playbook texts stay German.
- No em dashes in UI text or docs.

## Where things go

- Shared, client-safe code and zod schemas: `src/lib/`. Server-only code: `src/server/`. Route handlers validate input and output with the shared schemas (`src/lib/api.ts`, `src/lib/settings.ts`).
- UI strings: add the key to `src/lib/i18n/de.ts` and `en.ts`, then `const { t } = useI18n()`. No hardcoded UI text.
- Non-secret settings: add the field to `settingsSchema` (`src/lib/settings.ts`), its env var in `src/server/settings.ts` and `.env.example`, and a field on the settings page. Read it with `getSettings(db)`, not `config`.

## Sales funnel

The Analytics funnel (`salesFunnel` in `src/server/stats.ts`) follows the course: cold call, first meeting (appointment kind `setting`), consultation (`closing`), sale (stage change to `verkauft`). Show rate needs appointment outcomes (`appointments.outcome`, set from the timeline); rates are `null` when their denominator is 0 and the UI shows "–". README "Domain" has the exact formulas.

## Checks

```sh
pnpm check       # typecheck, lint (typescript-eslint strictTypeChecked), unit tests with coverage thresholds, audit
pnpm check:all   # plus build and e2e
```

- The pre-push hook runs `pnpm check`; CI (`.github/workflows/ci.yml`) runs `pnpm check`, build and e2e on every push and PR.
- Lint findings get a real fix, no `eslint-disable` without a one-line reason.
- Coverage thresholds in `vitest.config.ts` only go up. New logic in `src/lib` or `src/server` comes with unit tests.
- Audit must stay clean. Prefer an update or an override in `pnpm-workspace.yaml`; an exception goes to `audit.ignore` there with a reason comment and a line in README "Checks".
- In-place builds while the dev server runs: `NEXT_DIST_DIR=.next-buildcheck pnpm build`, so `.next` of the server on :4600 stays untouched.

UI changes: check 390 and 1280 px in both languages (`tests/e2e/settings.spec.ts` covers the overflow check).

README images: `pnpm screenshots:readme` rebuilds `docs/images/` from the fictitious demo data in `tests/fixtures/demo/` (own port 4620 and `.e2e/readme-data`, Twilio stubbed, demo website served from `tests/fixtures/demo/site/`). Never put real leads or names into it.
