# Lenlis

Offline-first, real-time shared lists. Next.js (App Router) · Replicache · Supabase · Resend · dnd-kit · shadcn-style components (neutral).

## Run it locally

Requires Node 20+ and Docker (for Supabase).

```bash
npm install
npx supabase start          # applies supabase/migrations + supabase/seed.sql
cp .env.example .env.local  # paste the URL / publishable key / secret key printed by `supabase start`
npm run dev                 # http://localhost:3000
```

- **Email sign-in** works out of the box: with `RESEND_API_KEY` empty, the sign-in link is printed in the `npm run dev` console. Seed users: `alice@example.com`, `bob@example.com` (Bob can edit Alice's "Groceries").
- **Google sign-in**: create an OAuth client (redirect URI `http://127.0.0.1:54321/auth/v1/callback`), set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` in your shell or `supabase/.env`, then `npx supabase stop && npx supabase start`.
- **Resend**: set `RESEND_API_KEY` and `EMAIL_FROM` (verified domain) to send real sign-in and "list shared with you" emails.
- **PWA / offline**: the service worker only registers in production. `npm run build && npm start`, open the app once while online, then go offline.
- Reset local data: `npm run db:reset`.

## How sync works

```
UI ──mutate──▶ Replicache (IndexedDB, instant, works offline)
                 │ push (queued while offline)          ▲ pull (diff patch)
                 ▼                                      │
        /api/replicache/push ── Postgres (Supabase) ── /api/replicache/pull
                 │
                 └─ after commit: POST Supabase Realtime broadcast `poke:<userId>` ─▶ clients call rep.pull()
```

- `lib/replicache/mutators.ts` – optimistic client mutators. `lib/server/mutators.ts` – the authoritative versions (permission checks live here). Both validate args with `lib/replicache/schema.ts`.
- **Pull** uses Replicache's *row version* strategy: every synced table has a `version` column bumped by a trigger from one global sequence. The server stores a Client View Record per pull (`replicache_cvr`) and sends only what changed or disappeared (including lists you were removed from).
- **Visibility** is computed server-side (`visible_list_ids()`): you receive lists you own or were added to, plus their items and members. Only owners see member/invite emails.
- All data access goes through the Next.js server with a direct Postgres connection; RLS is enabled with no policies, so the Supabase Data API can't read these tables.
- Folders, list order and items use fractional-index sort keys, so drag-and-drop is a single-row write.

## Product behaviour

- Lists are public by default; owners can switch to private and toggle checkboxes in list settings.
- Share link: `/l/<id>`. Public lists render read-only for anyone and can be copied by any signed-in user; private lists open only for owner/collaborators (who are redirected to the editor) and can be copied by them. Copies of private lists stay private; copies reset checkmarks.
- Adding someone by email (online-only, sends a Resend email): existing users become members immediately; others get an invite that converts to membership when they sign up with that email.

## Known gaps / next steps

- Public (non-member) viewers get a server-rendered snapshot, not a live view.
- Copying a list and adding collaborators need a connection; everything else works offline.
- Soft-deleted rows (`deleted = true`) are never purged; add a periodic cleanup job for production.
- Realtime pokes use public broadcast channels named `poke:<userId>` with empty payloads. For stricter privacy use private channels with RLS on `realtime.messages`.
- UI primitives in `components/ui` are hand-written in the shadcn pattern on Base UI (the shadcn CLI registry wasn't reachable here). `components.json` is set to `base-rhea` / `neutral`; run `npx shadcn@latest add <component> --overwrite` to swap in the official versions.
- The service worker is hand-rolled; swap in Serwist if you want a build-time precache manifest.
