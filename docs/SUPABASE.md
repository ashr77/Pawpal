# PawPal × Supabase — Setup, Switch-over & Rollback Guide

PawPal can use three Supabase services while **Express stays the API and business-logic layer**:

| Service | What PawPal uses it for | Selected by |
|---|---|---|
| Supabase PostgreSQL | Hosted database (same schema & migrations as local Docker) | `DATABASE_URL` (+ `DATABASE_SSL`) |
| Supabase Auth | Stores and checks passwords | `AUTH_PROVIDER=local \| supabase` |
| Supabase Storage | Private bucket for pet / rescue-report images | `STORAGE_DRIVER=local \| supabase` |

Every service has a **local fallback**. With the defaults (`local`, local `DATABASE_URL`) PawPal behaves exactly as before. The frontend never talks to Supabase and contains no Supabase keys.

---

## 1. How it works

```
React (Vite) ── /api/* (unchanged API, pawpal.sid session cookie) ──► Express
                                                                        │
   pg over SSL (session pooler :5432, CA-verified) ─────────────────────┼──► Supabase Postgres (RLS on, no API access)
   supabase-js, anon key (server only): password checks ────────────────┼──► Supabase Auth
   supabase-js, service-role key (server only): admin + storage ────────┘──► Supabase Auth admin / private Storage bucket

<img src="/api/images/<owner>/<file>"> ──► Express permission check ──► 302 to a 5-minute signed URL
```

* **Sessions:** always PawPal's own `express-session` cookie (`pawpal.sid`, HttpOnly, SameSite=Lax, Secure in production). A new session id is issued on every login/registration.
* **User ids & roles:** the same UUID in `public.users` and `auth.users`; roles (`USER`/`ADMIN`) come only from `public.users.role`, never from Supabase metadata.
* **Passwords during the transition:** in `supabase` mode, registration and password changes also keep `public.users.password_hash` up to date, so switching back to `local` keeps every password working.
* **Not-yet-imported users:** on their first correct login (in `supabase` mode) they are imported automatically with the same id and the same bcrypt hash.
* **Supabase outage:** auth fails closed with `503` (no silent fallback). Switch `AUTH_PROVIDER=local` if an outage lasts.

---

## 2. Configuration (`backend/.env`)

| Variable | Example / default | Notes |
|---|---|---|
| `DATABASE_URL` | local Docker URL | The database the app uses. |
| `DATABASE_SSL` | `false` | Must be `true` when `DATABASE_URL` points to Supabase (the app refuses otherwise). |
| `DATABASE_SSL_CA` | `certs/supabase-ca.crt` | Verifies the Supabase server certificate (public CA cert, committed in `backend/certs/`). |
| `SUPABASE_DATABASE_URL` | session pooler URL, port **5432** | Used by the `db:*:supabase` scripts. **Secret** (contains the DB password). |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | |
| `SUPABASE_ANON_KEY` | publishable key | Used server-side only, for password checks. |
| `SUPABASE_SERVICE_ROLE_KEY` | secret key | **Secret. Server only. Never in frontend code.** |
| `SUPABASE_STORAGE_BUCKET` | `pawpal-images` | Private bucket. |
| `AUTH_PROVIDER` | `local` | `local` or `supabase`. Anything else is rejected. |
| `STORAGE_DRIVER` | `local` | `local` or `supabase`. Anything else is rejected. |
| `SESSION_SECRET` | random ≥ 32 chars | In production the app refuses to start with a missing, placeholder or short value. |

`backend/.env` and the root `.env` are git-ignored. Never paste their values into chat, tickets or commits.

---

## 3. Scripts (run from `backend/`)

| Command | What it does | Safety |
|---|---|---|
| `npm run db:migrate:supabase` | Applies `database/migrations` to Supabase over CA-verified SSL | Only applies new migrations; refuses local DBs |
| `npm run db:copy:supabase -- --dry-run` / without flag | Copies all app data local → Supabase in one transaction, verifies counts, ids, full-row checksums and FKs **before** commit | Target must be empty; never writes to a local DB; skips `session` |
| `npm run db:copy:supabase -- --replace --expect=users:N,clinics:N,rescue_reports:N,rescue_updates:N,help_offers:N,pets:N,pet_health_records:N,session:N` (+ `--dry-run`) | Final re-sync: in **one transaction** locks the 8 tables, checks their row counts equal `--expect`, empties them (`TRUNCATE users, clinics, session CASCADE`), copies, verifies, commits | All 8 counts required; any mismatch, error or failed check rolls back and Supabase keeps its previous data; never a local target |
| `npm run db:verify:supabase` | Read-only comparison local vs Supabase + RLS/permission checks | Read-only |
| `npm run db:migrate-uploads:supabase -- --dry-run` / without flag / `--rollback` | Uploads `backend/uploads` into the private bucket (hash-verified) and points Supabase rows to `/api/images/...` | Repeatable; never overwrites or deletes objects or local files |
| `npm run db:import-users:supabase -- --email=<x>` / `--all`, add `--apply` to write; `--db=DATABASE_URL` to check the local database | Imports missing users into Supabase Auth with the same id + bcrypt hash; compares every existing user's hash byte-for-byte | Dry run by default; never updates/deletes existing auth users; **stops without importing anyone** if any password hash mismatch, email conflict or invalid hash exists; prints user ids only |

> ⚠️ **`npm test` writes test data into whatever `DATABASE_URL` points to.** After the switch-over, run tests only against local Docker or a throwaway database, for example in PowerShell:
> `$env:DATABASE_URL='postgresql://pawpal:<local password>@localhost:5433/pawpal_dev'; npm test`

---

## 4. Security model

* **Database:** RLS is enabled on every PawPal table with **no policies**, and the API roles `anon`/`authenticated` have no table privileges, so Supabase's auto-generated REST API cannot read or write anything. Express connects as the table owner and is unaffected. **Any new table needs RLS enabled in its migration.**
* **Storage:** the `pawpal-images` bucket is private (5 MB, JPEG/PNG/WEBP/GIF only) with no storage policies; only the server (service role) can read/write. Images are reached through `/api/images/...`, which checks permissions and issues 5-minute signed URLs.
* **Uploads:** file content is validated by its real bytes; the extension and content type come from the detected format. `/uploads` serves only image files, with `nosniff` and a sandboxing CSP.
* **Auth:** public sign-ups are disabled in the Supabase dashboard; accounts are created only by the backend (admin API). Supabase sessions created during password checks are revoked immediately.
* **Transport:** the app refuses unencrypted connections to Supabase; certificates are verified with `DATABASE_SSL_CA`.

---

## 5. Switch-over runbook (local → Supabase)

Do this in one sitting. Nobody should use the local app from step 1 until step 11.

**Before you start (dashboard / one-time):**
- [x] Project Settings → Database → SSL Configuration → **Enforce SSL on incoming connections: ON**
- [x] Authentication → Sign In / Providers → **Allow new users to sign up: OFF**
- [ ] Generate a production session secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- [ ] Until the switch-over: **no password changes** in the local app, and **do not run `npm run db:seed` or `npm test` against local Docker** (both re-hash the demo/admin passwords, which counts as a mismatch; use a throwaway database for tests). See §6.

All commands below run in `backend/` unless noted.

1. **Stop the app** (`Ctrl + C` in the `npm run dev` terminal).
2. **Fresh backups** (from the project root):
   ```powershell
   docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner' > ..\pawpal-backups\pre-switchover.dump
   Copy-Item -Recurse backend\uploads ..\pawpal-backups\pre-switchover-uploads
   ```
   Test-restore the dump into a throwaway container and compare row counts before continuing.
3. **Password pre-check (read-only, mandatory):** `npm run db:import-users:supabase -- --all --db=DATABASE_URL`
   It must show `Password hash mismatches: 0`, `Email conflicts: 0`, `Invalid PawPal hashes: 0`.
   **If not: STOP here** and follow §6. Nothing has been changed yet.
4. **Schema up to date:** `npm run db:migrate:supabase` → "No new migrations" (or the new ones applied).
5. **Re-read the current Supabase row counts** (read-only, SQL editor or `db:verify:supabase` output) and put them into `--expect`.
6. **Rehearse the replace:** `npm run db:copy:supabase -- --replace --expect=<counts> --dry-run` → "DRY RUN complete … ROLLED BACK".
7. **Replace the Supabase app data (destructive, needs explicit approval):** the same command without `--dry-run`.
   It empties and refills `users, clinics, rescue_reports, rescue_updates, help_offers, pets, pet_health_records, session` in **one transaction**; `pgmigrations`, `auth.*` and `storage.*` are not touched. On any problem it rolls back and Supabase keeps its previous data.
8. **Images:** `npm run db:migrate-uploads:supabase -- --dry-run`, then `npm run db:migrate-uploads:supabase` (existing objects are reused after a SHA-256 check; only new local images are uploaded; nothing is deleted).
9. **Users:** `npm run db:import-users:supabase -- --all`, then `npm run db:import-users:supabase -- --all --apply` (only missing users are created; existing ones are compared, never changed). Must end with "All N checked users are in Supabase Auth with identical password hashes."
10. **Verify:** `npm run db:verify:supabase` → must end with `All checks passed.`
11. **Edit `backend/.env`:**
   ```ini
   LOCAL_DATABASE_URL=<the current DATABASE_URL value, kept for rollback/re-sync>
   DATABASE_URL=<same value as SUPABASE_DATABASE_URL>
   DATABASE_SSL=true
   DATABASE_SSL_CA=certs/supabase-ca.crt
   AUTH_PROVIDER=supabase
   STORAGE_DRIVER=supabase
   SESSION_SECRET=<the new random secret>
   ```
12. **Start and smoke-test:** `npm run dev`, then: log in as an existing user, register a new user, log out/in, upload a pet photo and a rescue-report photo, open a report logged out (image visible), open a pet as another user (403), change a password, log in as admin.

Everyone must log in once after the switch-over (sessions are not copied).

---

## 6. Password hash mismatches

**What it means.** Before the switch-over, every PawPal user in Supabase Auth must have the **byte-identical** bcrypt hash that PawPal has. A mismatch means the PawPal hash changed after the import: the password was changed in the local app, or the same password was hashed again (bcrypt uses a new random salt each time, e.g. `npm run db:seed` re-hashes demo/admin, `npm test` changes and restores the demo password). Supabase Auth still accepts only the password from the time of the import.

**How it is detected.** `db:import-users:supabase` compares every hash and, if any mismatch (or email conflict / invalid hash) exists, exits with code 1, prints the affected **user ids only**, never claims the users are synchronized, and with `--apply` imports **nobody**.

**Not used, by decision:** writing hashes into `auth.users` with SQL, deleting and recreating Supabase Auth users, or copying hashes between the systems.

**Resolution process (supported tools only):**

1. **Stop the switch-over at the pre-check** (§5 step 3). No data has been changed at that point.
2. **Identify the owners.** On the local database (operator only, nothing is sent anywhere):
   `SELECT id, name FROM users WHERE id::text LIKE '<id prefix>%';`
3. **Check for avoidable causes.** If the only mismatches are seeded demo/admin accounts re-hashed by `db:seed`/`npm test`, there is no user impact; decide with step 4 like any other account.
4. **Decide, per listed id, and record the decision.** Either
   * **Postpone** the whole switch-over (nothing to undo), or
   * **Proceed with the listed ids as known exceptions.** Then skip step 9 of §5 (`--apply` refuses while mismatches exist). Not-yet-imported users are still created automatically on their first successful login with the same id and hash. Each exception account is fixed right after `AUTH_PROVIDER=supabase` with one of these supported paths:
     * **a. Owner-driven:** the owner signs in with the password they had when the account was imported (Supabase Auth still accepts it), then sets a new one in *Profile → Change password*. PawPal updates Supabase through the supported Admin API and keeps its own hash in step.
     * **b. Admin-issued temporary password:** an admin sets a temporary password with the supported Admin API on the server, `supabase.auth.admin.updateUserById('<user id>', { password: '<temporary>' })` (service-role key, never in the browser), shares it with the owner through a private channel, and the owner changes it in *Profile → Change password*.
   Until then, those owners cannot sign in with their newest password.
5. After the switch-over, the byte comparison no longer applies: Supabase Auth hashes new passwords itself, so the hashes legitimately differ while both accept the same password (PawPal's copy is kept for rollback).

---

## 7. Rollback

| What | How | Data impact |
|---|---|---|
| Auth only | `AUTH_PROVIDER=local`, restart | None: PawPal hashes were kept in sync |
| Storage only | `STORAGE_DRIVER=local`, restart | New uploads go to `backend/uploads`; existing `/api/images/...` images keep working |
| Database | `DATABASE_URL=<LOCAL_DATABASE_URL>`, `DATABASE_SSL=false`, `AUTH_PROVIDER=local`, `STORAGE_DRIVER=local`, restart | Changes made on Supabase after the switch-over are **not** in local Docker; export them first if they matter (ask before overwriting local data) |
| Image URLs on Supabase | `npm run db:migrate-uploads:supabase -- --rollback` | Rows go back to `/uploads/...` where a local copy exists; nothing is deleted |
| RLS migration | `npx node-pg-migrate -m ../database/migrations -d SUPABASE_DATABASE_URL --no-reject-unauthorized down` | Re-opens the REST API to the anon key. Avoid unless necessary |

Local backups from the migration: `..\pawpal-backups\phase0-2026-12-08\` (database dump, uploads with checksums).

---

## 8. Before deploying to a public server (not yet configured)

* `NODE_ENV=production` and a strong `SESSION_SECRET` (enforced at startup).
* HTTPS is required for the `Secure` session cookie. Behind a reverse proxy (Render, Railway, Nginx…) Express also needs `app.set('trust proxy', 1)`.
* CORS currently allows only `http://localhost:5173` (`backend/src/app.js`); add the real frontend origin.
* The frontend must reach the backend at the same origin as `/api` (as the Vite proxy does locally), or image URLs and cookies need a cross-origin setup.
