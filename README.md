# Outreach CRM

A small local CRM for cold calling, in the spirit of Close.com. Leads, pipeline stages, a call timeline with recordings and transcripts, appointments, call playbooks ("Leitfäden"), a sortable table and an analytics view. Calls run in the browser over Twilio; Twilio records them and a local Whisper model transcribes them. Callbacks to your number ring in the app and fall back to a voicemail after 25 s.

## Screenshots

All data in these pictures is fictitious (demo businesses, `*.example` domains, film and TV phone numbers). They are rebuilt with `pnpm screenshots:readme`.

![Lead list, lead detail and the lead's website in the preview pane](docs/images/lead-preview.png)
*Leads on the left, the selected lead in the middle, its website on the right.*

![Playbook filled in during a call](docs/images/playbook.png)
*A playbook ("Leitfaden") mid-run: branch chosen, numbers and notes filled in, autosaved.*

![Lead history with recordings, transcript, voicemail, notes and stage changes](docs/images/timeline.png)
*The history: calls with recording and transcript, playbook answers, a busy call, a voicemail, notes and stage changes.*

![Analytics view in English](docs/images/stats-en.png)
*Analytics, here in English: sales funnel, calls per day by outcome, conversation results, pipeline and decision maker rate.*

<img src="docs/images/mobile-detail.png" alt="Lead detail on a phone" width="300">

*Lead detail on a phone, with the call button pinned to the bottom.*

## Architecture

```
Browser (Next.js App Router, React 19, shadcn/ui, Twilio Voice SDK 2.x)
  │  http://127.0.0.1:4600
  ▼
Next.js route handlers (src/app/api/*)  ── zod-validated input and output (src/lib/api.ts)
  ├── SQLite via Drizzle + better-sqlite3 (WAL)    <DATA_DIR>/crm.sqlite
  ├── background jobs (src/instrumentation.ts → src/server/jobs.ts, single-interval guard)
  │     every 60 s: new recordings from IE1 + US1 → <DATA_DIR>/calls/<day>/*.mp3 + .json, transcribe.py → .md
  │     hourly: VACUUM INTO backup
  └── Twilio REST (read-only at runtime): recordings, call outcomes, balance, access tokens

Twilio
  ├── Functions service `TWILIO_SERVICE_NAME` (default "outreach-crm") (functions/*.js, deployed by scripts/deploy-twilio.ts)
  │     /call       outgoing: <Dial callerId=your number record=dual>
  │     /incoming   callback: ring the browser client 25 s, then /voicemail
  │     /voicemail  TTS greeting + <Record>
  ├── IE1 (Ireland): API key + TwiML App for OUTGOING calls
  └── US1: the phone number, inbound routing, a second API key for INCOMING calls
```

| Path | Purpose |
|---|---|
| `src/app/` | Pages (`/` CRM, `/playbooks` editor, `/settings`) and route handlers under `api/` |
| `src/components/crm/` | List, detail, timeline, result panel, table (TanStack), stats (Recharts), preview |
| `src/components/dialer/` | Root-layout provider, global call strip, incoming banner |
| `src/components/playbook/` | Leitfaden runner, panel with autosave, editor |
| `src/components/ui/` | shadcn/ui components actually in use, themed navy `#0b1b33` / cobalt `#2f62e9` |
| `src/lib/` | Shared, client-safe code: domain enums, api schemas + typed client, phone, time, playbook schema, dialer store |
| `src/server/` | Server-only: DB, importer, sync, outcomes, timeline, playbooks, backups, sheet export |
| `src/config.ts` | Env values with neutral defaults; loads `.env.local` |
| `src/lib/i18n/` | Dictionaries (`de.ts`, `en.ts`) and helpers; `src/components/i18n/` has the provider and DE/EN switch |
| `src/lib/settings.ts`, `src/server/settings.ts` | Settings schema and the DB > env > default merge |
| `drizzle/` | Generated migrations, applied at startup (additive only) |
| `scripts/` | `import`, `backup`, `export-sheet`, `deploy-twilio`, `optimize-png` (README images) |
| `examples/` | `leads.example.csv` with fictitious rows |
| `transcribe.py` | Splits a dual-channel recording and transcribes each side with mlx-whisper |
| `functions/*.js` | Twilio Functions |
| `tests/unit`, `tests/e2e` | Vitest and Playwright (Twilio stubbed) |

### Domain

- **Stages:** Opening (`recherchiert`, `geprueft`, `in_bearbeitung`, `ungeeignet`, `sperrliste`) and sales (`setting_termin`, `follow_up`, `qualifiziert`). `in_bearbeitung` needs a next contact, `ungeeignet` a reason. Every change is logged as a timeline activity. Stage ids are German data keys; their labels come from the dictionaries.
- **Dispositions** per call: not reached, gatekeeper, decision maker. **Outcomes** come from Twilio (`Calls?ParentCallSid`, cached).
- **Appointments:** setting, closing, closing 2. Each one in the timeline can be marked `stattgefunden`, `nicht_erschienen` (shown muted) or `verschoben`; clicking the active choice clears it (`PATCH /api/appointments/:id`).
- **Sales funnel** (Analytics, last 30 days): cold calls and decision makers reached (reach rate), first meetings (setting) booked and held, show rate = held / (held + no-show) with a target of 80 %, scheduling rate = consultations (closing) booked / first meetings held, close rate = sold / consultations held. Bookings count by creation date, outcomes by meeting date, sales by the stage change to `verkauft`. Rescheduled and unmarked meetings stay out of the rates, closing 2 is not a new consultation, and a rate without a denominator shows "–".
- **Playbooks:** versioned JSON definitions (steps with `say`, `check`, `choice` with `goto`, `text`, `number`, `objection`), validated by zod (`src/lib/playbook.ts`). Saving creates a new version; a run keeps the version it was filled with. Three German example playbooks (`src/server/playbooks/seed/`) are inserted at startup and refreshed only while unedited. Placeholders: `{{lead.name}}`, `{{lead.owner}}`, `{{me.name}}`. Bracketed slots such as `[Kurzes Referenzbeispiel]` are meant to be filled in.
- **Test lead:** when a test phone is set (settings page or `TEST_LEAD_PHONE`), a lead for calling yourself is pinned to the top of the list. It is never exported and never counted in the stats.

## Setup for a new machine

Requires Node 22+ and pnpm. Transcription is optional and needs a Python with `mlx-whisper` (Apple Silicon) and `ffmpeg`.

```sh
git clone <repo> dialer && cd dialer
pnpm install
cp .env.example .env.local          # optional, every value has a neutral default
pnpm run import -- --csv examples/leads.example.csv   # or your own CSV, see below
pnpm dev                            # http://127.0.0.1:4600
```

Then open `/settings` (gear icon in the top bar, or the menu on mobile) and set your name, the test lead and, if you use them, the transcription Python and the Google Sheet. Calling needs a Twilio account, see [Twilio setup](#twilio-setup). Without it the CRM works fully; only the call button stays disabled.

`pnpm import` is a pnpm built-in, so use `pnpm run import`. Production server: `pnpm build && pnpm start` (also on 127.0.0.1:4600).

Open it in Chrome; microphone access needs localhost or HTTPS. Shortcuts: `c` call, `n` next lead, `/` search.

### Importing leads

CSV is the main way in. Header row with English column names, comma or semicolon separated, UTF-8:

| Column | Required | Notes |
|---|---|---|
| `name` | yes | Business name |
| `phone` | yes | Any common German format or E.164; rows with an invalid number are skipped and listed |
| `owner`, `trade`, `city`, `website` | no | |
| `notes` | no | Stored as a note in the lead's history |

```sh
pnpm run import -- --csv leads.csv
```

The import is idempotent (leads are keyed by phone number), backs up the database first and never deletes anything. A missing required column aborts with a message. Optional extra sources are picked up when present and skipped with a one-line note otherwise: `<DATA_DIR>/leads/places.jsonl` (Google Places enrichment), `<DATA_DIR>/calls/**` (recordings) and the Google Sheet.

### Optional: Google Sheet

If your leads live in a Google Sheet, set the sheet id, range and gog account under "Google Sheet (optional)" in `/settings` (or `LEADS_SHEET_ID`, `LEADS_SHEET_RANGE`, `GOG_ACCOUNT`). `pnpm run import` then also reads the sheet via the `gog` CLI (read-only), and `pnpm export:sheet` writes Phase, Anrufdatum, Notiz and Nächster Kontakt back, matched by Place ID. The export is a dry run by default; `pnpm export:sheet -- --write` writes. Without a configured sheet the import skips it with a note and the export stops with a message. `pnpm run import -- --sheet-json file.json` imports a saved sheet dump instead.

## Settings and environment

| Where | What |
|---|---|
| `/settings` (DB table `settings`) | Your name, Twilio client identity, test lead, transcription Python, Google Sheet, default language. Validated on both sides; a saved value wins. |
| `.env.local` (gitignored, see `.env.example`) | The same values as defaults, plus `DATA_DIR`, `TWILIO_ENV_FILES`, `TWILIO_EDGE` and `DIALER_DISABLE_JOBS`. |
| Twilio env files (`TWILIO_ENV_FILES`, default `.env.twilio`) | Secrets only. Never shown in the UI; the settings page lists which key names are present or missing. |

Precedence: value saved in `/settings` > env var > neutral default. A field you never saved keeps following the env.

## Languages

The UI is German and English (`src/lib/i18n/de.ts`, `en.ts`). The server picks the first language from the `lang` cookie, then the default language setting, then the browser's `Accept-Language`, then English; the DE/EN switch in the top bar (inside the menu on mobile) sets the cookie. Dates and numbers follow the language (`de-DE`, `en-GB`). Data keys (stage ids, dispositions) and the example playbook texts stay German.

To add a string: add the key to `de.ts`, then to `en.ts` (a missing key is a type error), and use `const { t } = useI18n()` → `t('my.key', { n: 3 })` in components, or `tActive()` outside React. `tests/unit/i18n.test.ts` checks that both languages have every key with the same `{placeholders}`.

## Checks

```sh
pnpm check             # typecheck, lint, unit tests with coverage, pnpm audit (fast, no e2e)
pnpm check:all         # check, then build and e2e
pnpm test:e2e          # Playwright on port 4610 against a seeded copy in .e2e/data, Twilio stubbed
pnpm screenshots       # 390 and 1280 px screenshots into screenshots/ (gitignored)
pnpm screenshots:readme  # README images in docs/images from the fictitious demo data (port 4620, .e2e/readme-data)
```

- **Lint:** `typescript-eslint` `strictTypeChecked` on top of `eslint-config-next` (`eslint.config.mjs`). Arrow shorthand returning void is allowed (`onClick={() => setOpen(false)}`); numbers and booleans may appear in template strings.
- **Types:** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- **Coverage:** `pnpm test:coverage` measures `src/lib` and `src/server`. Thresholds in `vitest.config.ts` sit just below the measured values (lines 63, statements 60, functions 54, branches 54 %); raise them when coverage grows.
- **Audit:** `pnpm audit --audit-level=low` must pass. Fix by updating, or by an override in `pnpm-workspace.yaml` (as done for esbuild under drizzle-kit). If neither works, add the advisory to `audit.ignore` in `pnpm-workspace.yaml` with a comment saying why it does not affect this app (pnpm 12 no longer reads the `pnpm` field in `package.json`). There are no exceptions at the moment.
- **Git hook:** `pnpm install` installs a pre-push hook (simple-git-hooks, `prepare` script) that runs `pnpm check` and then prints `pnpm outdated` as a warning only. Skip once with `SKIP_SIMPLE_GIT_HOOKS=1 git push`.
- **CI:** `.github/workflows/ci.yml` runs on push and pull requests: `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm build`, Playwright e2e on Chromium. No secrets; Twilio stays stubbed. Dependabot (`.github/dependabot.yml`) opens weekly grouped minor and patch updates for npm and updates for GitHub Actions.
- **Held back majors:** TypeScript 7 (typescript-eslint supports `<6.1`), ESLint 10 (eslint-plugin-react, -import and -jsx-a11y from `eslint-config-next` declare ESLint up to 9).

## Data and backups

- `<DATA_DIR>/crm.sqlite` (default `DATA_DIR=./data`): leads, calls, recordings, activities, appointments, playbooks, playbook versions and runs. All timestamps UTC; the UI shows Germany or local time.
- `<DATA_DIR>/calls/<YYYY-MM-DD>/<HHMMSS>_<anruf|rueckruf|mailbox>_<RecordingSid>.mp3` with `.json` metadata and `.md` transcript. Outgoing calls: me left, lead right. Audio is served by `/api/audio/...` with a traversal and symlink guard.
- Backups: `VACUUM INTO` at start and hourly to `<DATA_DIR>/backups/crm-YYYYMMDD-HHMM.sqlite`; 48 hourly and 30 daily are kept. Manual: `pnpm backup`. Restore: stop the server, copy a backup over `crm.sqlite`, delete `crm.sqlite-wal` / `-shm`.
- Legacy files (`callmap.jsonl`, `outcomes.json`, `<day>/calls.jsonl`) are read by the importer only.

## Twilio setup

1. **Account and number.** A German local number needs a regulatory bundle with a local address. The account must be upgraded (trial accounts only call verified numbers).
2. **Credentials** stay outside the repo and are only parsed server-side (`src/server/secrets.ts`):
   - the first file in `TWILIO_ENV_FILES` (default `.env.twilio`, mode 600): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` (US1), `TWILIO_API_KEY`/`TWILIO_API_SECRET` (IE1, outgoing), `TWILIO_US1_API_KEY`/`TWILIO_US1_API_SECRET` (incoming), `TWILIO_TWIML_APP_SID` (IE1), `CALLER_ID`, `DIALER_SECRET`, `TWILIO_SERVICE_SID`
   - the same or a second file: `TWILIO_IE1_AUTH_TOKEN` (Console, region switch "Ireland (IE1)"). Each region has its own auth token; the wrong one gives error 20003.
3. **Deploy:** `pnpm deploy:twilio +49301234567 --yes` with your number. It deploys the Functions (US1), sets `CALLER_ID`, `DIALER_SECRET`, `CLIENT_IDENTITY` and `VOICEMAIL_GREETING` (built from your name), creates the IE1 API key and TwiML App (`<functions>/call`), a US1 API key for incoming calls, points the number at `<functions>/incoming`, keeps inbound voice region **us1** and writes new keys back to the first env file. This changes live Twilio config.

### Lessons learned

- **Two regions.** Outgoing calls run in IE1: the browser connects via edge `frankfurt` and IE1 processes the call. This avoids routing the call through the US. Inbound processing in IE1 (Routes API `VoiceRegion=ie1`) made calls to a German number fail before they reached Twilio. Inbound therefore stays in US1, and the browser registers a second `Twilio.Device` with a US1 token to receive callbacks.
- **Functions exist only in US1.** That is not a problem: the Functions only answer webhooks with TwiML, and no media passes through them.
- **Security.** With IE1 processing, the US1 request signature check for "protected" Functions cannot be used. `/call` therefore checks the account SID and a shared `DIALER_SECRET` (sent by the browser as a call parameter). It only allows German numbers and blocks premium prefixes (0900, 0137, 0118, 019, 0180, 0700, 032).
- **Recording.** At first the browser recorded with MediaRecorder on the SDK streams, but the uploads never arrived. Recording now happens on Twilio's side with `record-from-answer-dual`, and the server downloads the files. Twilio keeps its copy until it is deleted.
- **Voicemail loop.** A `<Record>` without `action` re-runs the current URL when nothing is recorded, so the greeting played three times. The fix is `action: '/voicemail?done=1'`.
- **Empty recordings.** An unanswered callback leg leaves a recording of about 0 s, and Whisper invents words on silence. Recordings shorter than 3 s are skipped.
- **Mapping calls to leads.** The browser posts the parent CallSid to `/api/callmap` on `ringing`, so busy and unanswered calls appear in the history too. For callbacks, `incoming.js` passes the parent CallSid as the client parameter `ParentSid`.
- **Calls must survive navigation.** Both devices and the live call sit in a module-level store (`src/lib/dialer-store.ts`) started once by `DialerProvider` in the root layout. Route changes, StrictMode double effects and HMR never create a second Device or destroy the running one. Tokens are refreshed with `updateToken` on `tokenWillExpire`. A `beforeunload` warning protects against reloads while a call runs.
- **Never place real calls from tests.** With `NODE_ENV=test` or `E2E=1`, `/api/token` answers 403 and an e2e build refuses to load the real SDK (`NEXT_PUBLIC_E2E=1`). E2E runs only against the fixture copy in `.e2e/data`; the seed script refuses any other `DATA_DIR`.


## Security

The server binds to 127.0.0.1 and has no authentication. Before deploying it anywhere else, add auth (at least a session login) in front of every page and route: the API exposes leads, recordings and Twilio tokens that can place calls on your bill.

## Limits

- German numbers only: `functions/call.js` allows `+49` and blocks premium prefixes. Adjust the regex for other countries.
- Server-side API error messages (validation, frame check) are German; the UI shows its own translated messages where it validates first.
- Transcription uses mlx-whisper and therefore Apple Silicon. Any other Whisper works if it writes the same `.md` next to the mp3.

## Moving to Cloudflare D1 later

The schema is plain SQLite and the Drizzle queries are dialect-compatible, so D1 can take the same migrations (`drizzle/*.sql`). What would change:

- Swap `better-sqlite3` for the D1 driver (`drizzle-orm/d1`); D1 is async, so the synchronous `db.transaction(() => …)` blocks (importer, saveResult, playbooks) become `db.batch([...])`.
- Recordings and transcripts move from the local `calls/` folder to R2; `/api/audio` then streams from R2.
- The 60 s sync and hourly backups become Cron Triggers; `VACUUM INTO` is replaced by D1 Time Travel.
- `transcribe.py` stays local (or moves to a Whisper API); it would upload the `.md` instead of writing next to the mp3.
- Add auth first (Cloudflare Access is the simplest).

## License

MIT, see [LICENSE](LICENSE).
