# Demo Script

For showing this to professors/evaluators. The point: this isn't "a login screen". It's SSO + RBAC + an audit trail, and the strongest proof is the moment in step 7: **take access away in one window and watch the other app lock the user out, live.** Everything before it sets that moment up. Say the bracketed lines out loud; a screen alone doesn't communicate them.

## Before you start

- `docker compose up -d` (Postgres + Keycloak). Confirm with `docker ps`.
- Apply the latest setup if you pulled new code: `cd apps/portal && npx prisma migrate deploy`, then `node --env-file=../../.env --env-file=.env scripts/sync-keycloak-realm.ts`.
- **Seed demo data if the database is empty**: `cd apps/portal && node scripts/seed-demo.ts`. Empty screens demo badly. It fills in roles, applications, a matrix, an admin and six employees, and backdates the audit trail so the activity chart has a shape. It also sets the Finance App's Keycloak client id (`finance-app`), which the policy check needs. It prints the logins; keep that output. It is safe to re-run.
- Start both apps: `cd apps/portal && npm run dev` (port 3000) and `cd apps/finance-app && npm run dev` (port 3001).
- Use **two browser windows side by side**: window A for the Admin, window B (private) for the Employee. Step 7 depends on seeing both at once.
- **Admins and the SuperAdmin must use TOTP.** Sign in as each one *before* the demo and enroll an authenticator app, or you will spend the demo on the setup page. Employees are not asked for a code.
- Seeded accounts have one-use temporary passwords. Sign in once as the seeded Admin and Employee beforehand and set real passwords.
- Pick the light or dark theme (top-right icon) that reads better on the projector.

## The walkthrough

**1. Sign in as SuperAdmin.**
Click Sign in. You land on the portal's own sign-in page, then Keycloak's hosted login, then a TOTP prompt.
> "The login form and the second factor both belong to Keycloak, a real identity provider. This app never sees the password or the code. Admin-level accounts are required to use a second factor."

**2. SuperAdmin dashboard.**
Point at the stat row, then the Application Catalog.
> "SuperAdmin manages the app catalog and creates Admin accounts. It does not touch Roles or Employees; that is the next tier down."

**3. Show an Application.** Use "Finance App" at `http://localhost:3001`, or create it.
> "Each app is registered with its own Keycloak client. When it asks this portal for a decision, it proves who it is with its own token. There is no shared secret and no self-reported URL to forge."

**4. Sign out, then sign in as an Admin (window A).**
Sign-out takes two clicks: your app's "Sign out", then the blue **Logout** button on Keycloak's own page.
> "Different account, different permissions, same portal."

**5. Admin: Roles, then Employees, then Access Matrix.**
- Make sure there is a Role (for example "Finance").
- Make sure an Employee has that Role.
- In the Access Matrix, grant that Role access to Finance App.
> "Two separate ideas. The account type decides what someone can *manage*. The Role decides what an Employee can *reach*. The Access Matrix is the only place they connect."

**6. Employee opens the other app (window B).**
Sign in as that Employee. The dashboard shows only the Finance App tile. Click it. It opens on port 3001 with no login prompt.
> "Two independent Next.js apps, one shared Keycloak session. Logged in once."

**7. The moment: revoke it live.**
Leave window B open on the Finance App. In window A, untick that Role's Finance App box in the Access Matrix. Switch to window B and reload the Finance App.
> "I changed one checkbox in the portal. The other app asked the portal again on this request, was told no, and locked the user out. No logout, no waiting for a token to expire."
Tick the box again and reload to show access returning. The same lockout happens if you disable or delete the user.

**8. Open the Audit Log.**
Search, then use a filter chip. Find the access-matrix change you made in step 7.
> "The grant and the revoke are already here: who, what, when, from where. Each change is written in the same database transaction as the change itself, so a change cannot happen without its record."
Then click **Download CSV**.
> "It exports, and the export is itself logged. Spreadsheet formulas in the data are neutralised so a malicious name can't run when someone opens the file."

**9. Optional: Ctrl+K and `/profile`.**
> "The command palette only lists screens this account can reach."

## If they ask

- **"Isn't this just a login page?"** No. It is a shared identity provider (Keycloak) across two apps, a three-tier permission model enforced in every API route and page, a Role-to-app access matrix that the second app enforces live, MFA for privileged accounts, and an audit trail.
- **"What's actually hard?"** SSO across two apps (shared session, distinct cookies, federated logout), and making sure authorization cannot be bypassed. The portal re-reads the user from Postgres on every request, so demotion, disabling and deletion take effect immediately rather than at the next login.
- **"How does the second app know what to allow?"** It asks the portal on each request. The call is authenticated with the app's own Keycloak service-account token, and the portal identifies the application from that verified token.
- **"Is it tested?"** Over 200 automated tests across the API routes and the security-relevant logic (`npm test` in `apps/portal`), plus the live walkthrough above.
- **"Does anyone pay for this?"** Yes. WorkOS is built entirely on enterprise identity, with customers such as OpenAI, Cursor and Perplexity, and enterprises pay roughly $125/month per SSO connection. The distinction is the sharper answer: *"WorkOS helps a SaaS product accept an enterprise's identity system. We built the enterprise side: one organization governing which employees reach which internal apps. Same domain, opposite direction, closer to identity governance than to B2B auth infrastructure."*
- **"What's missing?"** Name the real gaps unprompted. Keycloak still stores its data in an embedded database rather than Postgres (planned, behind a backup). Catalog entries need their Keycloak client id set through the API or seed, not the UI yet. SCIM / directory sync is not built. Full list in `docs/rebuild-plan.md`.

## If something breaks mid-demo

- Blank or error page: check both dev servers are running and `docker ps` shows both containers up.
- Finance App says access denied for everyone: check the Finance App catalog entry has client id `finance-app` (re-run `seed-demo.ts`), and that the realm sync has been run so the finance-app client has its service account.
- Stuck on a Keycloak "Do you want to log out?" page: click its blue **Logout** button. It is a second click, not a failure.
- Wrong dashboard after login: the post-login redirect routes by account tier. It is not a glitch.
