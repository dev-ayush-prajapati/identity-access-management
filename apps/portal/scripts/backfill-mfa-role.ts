// One-off backfill: gives every existing Admin and SuperAdmin Keycloak account
// the mfa-required realm role, and takes it off Employees, so the browser-mfa
// login flow starts requiring TOTP for them. New accounts get the role when
// they are created; this covers the ones that predate it. Idempotent.
//
// Run scripts/sync-keycloak-realm.ts first (it creates the role and the flow).
// Each Admin and SuperAdmin is then asked to enroll an authenticator at their
// next sign-in.
//
// Acts as the realm's portal-admin service account, like the app itself.
//
// Run with: node scripts/backfill-mfa-role.ts   (from apps/portal)

import "dotenv/config";
import { prisma } from "../lib/prisma.ts";
import { setKeycloakUserMfaRequired } from "../lib/keycloak-admin.ts";

async function main() {
  try {
    const users = await prisma.user.findMany({ where: { archivedAt: null } });
    for (const user of users) {
      const required = user.userType !== "EMPLOYEE";
      await setKeycloakUserMfaRequired(user.keycloakId, required);
      console.log(`${required ? "+" : "-"} ${user.email} (${user.userType}): mfa-required ${required ? "set" : "cleared"}`);
    }
    console.log(`\nDone. ${users.length} account(s) processed.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});