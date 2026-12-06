# Identity & Access Management Portal

[![CI](https://github.com/dev-ayush-prajapati/identity-access-management/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dev-ayush-prajapati/identity-access-management/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Prisma 7](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Keycloak 26](https://img.shields.io/badge/Keycloak-26-4D4D4D?logo=keycloak&logoColor=white)

Enterprise IAM demo (MCA Semester 3 project): single-sign-on across two apps via Keycloak, role-based access control via a Role × Application Access Matrix. Single organization — no multi-tenancy.

**Stack**: Next.js 16 (App Router) + TypeScript, Tailwind CSS + shadcn/ui, PostgreSQL + Prisma, Keycloak + Auth.js (NextAuth).

## What it demonstrates

- **Single sign-on.** Two separate Next.js apps share one Keycloak session. Sign in once, open the second app with no prompt.
- **Role-based access.** The account type (SuperAdmin, Admin, Employee) decides what someone can manage. An Employee's Role decides which apps they can reach, through the Access Matrix.
- **Live revocation.** Untick a Role's access to an app and the other app locks that user out on the next request. No logout and no waiting for a token to expire. Disabling or deleting a user takes effect the same way.
- **MFA for privileged accounts.** SuperAdmins and Admins must use a TOTP authenticator app. Employees can opt in.
- **Audit trail.** Every change is written in the same database transaction as the change itself, with a searchable log and a CSV export that neutralises spreadsheet formulas.
- **Service-to-service auth.** The finance app asks the portal for access decisions using its own Keycloak service-account token. There is no shared secret and no self-reported URL.

```mermaid
flowchart LR
    U[User] -->|sign in| P[Portal :3000]
    U -->|same session| F[Finance app :3001]
    P <-->|OIDC| K[(Keycloak :8080)]
    F <-->|OIDC| K
    F -->|"/api/authz/check<br/>service-account token"| P
    P -->|verify token| K
    P --> D[(PostgreSQL)]
```

Walk through it step by step in [`docs/demo-script.md`](docs/demo-script.md). Build history and phase status are in [`docs/rebuild-plan.md`](docs/rebuild-plan.md).
## Structure

- `apps/portal` — main app: SuperAdmin/Admin/Employee dashboards, all RBAC management (Applications, Roles, Users, Access Matrix, Audit Log).
- `apps/finance-app` — second app that proves SSO and enforces access: every request is checked live against the portal's policy endpoint (`/api/authz/check`) using its own Keycloak service-account token.
- `keycloak/realm-export.json` — realm config (`iam-portal`), auto-imported by Docker Compose.
- `docs/planning-notes.md` — locked design decisions, data model, and the full build history (every real bug hit and how it was fixed).
- `docs/plan.md` — forward-looking task list: what's left for Sem3, optional Sem3 polish, Sem4 backlog.
- `docs/rebuild-plan.md` — phase-by-phase status of the security rebuild (what is done and verified).
- `docs/demo-script.md` — the click-through for showing the project.

## Setup

Prereqs: Docker + Docker Compose, Node 20+, npm.

**1. Copy env files** and fill in real values (don't commit them):

```bash
cp .env.example .env
cp apps/portal/.env.example apps/portal/.env
cp apps/finance-app/.env.example apps/finance-app/.env
```

In `apps/portal/.env`, set `SUPERADMIN_NAME` / `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` to real values (the password needs 12+ characters and can't be the email — the realm's password policy), and generate a real `AUTH_SECRET` for each app (`openssl rand -base64 32`) — the checked-in `.env.example` values are placeholders only.

**2. Start Postgres + Keycloak:**

```bash
docker compose up -d
```

Postgres (`127.0.0.1:5432`) and Keycloak (`127.0.0.1:8080`) are both bound to loopback only — not reachable from the network. Default credentials in `.env.example` are dev-only; change them before running this anywhere beyond your own machine.

**3. Set up the portal:**

```bash
cd apps/portal
npm install
npx prisma generate       # produces lib/generated/prisma — no postinstall hook wires this up automatically
npx prisma migrate deploy
node --env-file=../../.env --env-file=.env scripts/sync-keycloak-realm.ts
node scripts/bootstrap-superadmin.ts
```

The sync script adds what `--import-realm` can't: the `mfa-required` realm role and the `browser-mfa` login flow. Run it before the bootstrap, which gives the SuperAdmin that role.

The bootstrap script creates the first SuperAdmin (Keycloak login + matching Postgres row) — nobody exists yet to create one through the app UI. It's idempotent; safe to re-run.

**Already had Keycloak running before a change to `keycloak/realm-export.json` or `keycloak/mfa-flow.json`?** Docker Compose's `--import-realm` only imports a realm that doesn't exist yet, and never builds the MFA flow. Apply both to your running Keycloak with the same sync command (idempotent; uses the master admin login from the root `.env`):

```bash
cd apps/portal
node --env-file=../../.env --env-file=.env scripts/sync-keycloak-realm.ts
```

**MFA.** SuperAdmins and Admins must sign in with a TOTP authenticator app, and Keycloak asks them to enroll one at their first sign-in. Employees can opt in from Keycloak's account console (`http://localhost:8080/realms/iam-portal/account`, under Signing in). Accounts created before MFA existed don't have the `mfa-required` role yet. After the sync, give it to them once; they then enroll at their next sign-in:

```bash
cd apps/portal
node scripts/backfill-mfa-role.ts
```

**3b. (Optional but recommended) Seed demo data:**

```bash
node scripts/seed-demo.ts
```

A fresh database means every screen is an empty state, which demos badly. This fills in four Roles, a five-app catalog, a deliberately lopsided Access Matrix, one Admin, six Employees, and a backdated audit trail so the activity chart has a shape. It prints the temporary password for every account it creates — Keycloak forces a reset on first sign-in, so they're one-use.

Also idempotent: re-running skips everything that already exists rather than duplicating it.

**4. Set up finance-app** (no database, no Prisma). Its `AUTH_KEYCLOAK_ID`/`AUTH_KEYCLOAK_SECRET` double as the credentials for its service-account token, so the realm sync in step 3 must have run. Set `PORTAL_URL` if the portal is not on `http://localhost:3000`:

```bash
cd apps/finance-app
npm install
```

**5. Run both apps** (separate terminals):

```bash
cd apps/portal && npm run dev        # http://localhost:3000
cd apps/finance-app && npm run dev   # http://localhost:3001
```

**6. Log in** at `http://localhost:3000` with the SuperAdmin account. Keycloak forces a password change on first login (the bootstrap script sets a temporary one). Once logged in, open `http://localhost:3001` — that's the actual SSO proof: no second login prompt, because both apps share one Keycloak session.

## Commands

Run from `apps/portal` or `apps/finance-app`:

```bash
npm run dev      # start dev server
npm run build    # production build
npm run start    # run production build
npm run lint     # eslint
npm test         # vitest run (apps/portal only — see docs/plan.md)
```

## Docs

- `docs/planning-notes.md` — read before making any architectural change.
- `docs/plan.md` — what to build next.
