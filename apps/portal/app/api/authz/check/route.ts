import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requestMeta } from "@/lib/audit";
import { verifyServiceToken } from "@/lib/service-token";

// The policy decision point: any application that shares Keycloak identity
// with this portal (currently just finance-app) calls this to ask "does
// this Keycloak identity's Role grant it access to me?" instead of trusting
// its own session — the Access Matrix lives in this portal's Postgres, not
// in any token, so the decision has to be asked for live, on every request
// that matters, not just once at that app's own login.
//
// This is a service-to-service call, not a browser session: there is no
// Auth.js session here to check via requireUserType, so the caller
// authenticates with its own Keycloak service-account token (client-credentials
// grant), and the Application is identified by that token's client id.
export type AuthzReason =
  | "allow"
  | "no_account"
  | "disabled"
  | "wrong_user_type"
  | "no_role"
  | "no_grant"
  | "unknown_application";

async function decide(
  keycloakId: string,
  clientId: string
): Promise<{ allow: boolean; reason: AuthzReason; userId: string | null }> {
  // Matched by the verified Keycloak client id, which is unique per
  // Application - not by a URL the caller reports about itself.
  const application = await prisma.application.findUnique({ where: { clientId } });
  if (!application) {
    return { allow: false, reason: "unknown_application", userId: null };
  }

  const user = await prisma.user.findUnique({ where: { keycloakId } });
  if (!user) {
    return { allow: false, reason: "no_account", userId: null };
  }
  if (user.status !== "ACTIVE") {
    return { allow: false, reason: "disabled", userId: user.id };
  }
  // Only Employees carry a Role, and only a Role's grants in the Access
  // Matrix decide which Applications open — this mirrors exactly what
  // /dashboard already shows an Employee, just enforced for another app.
  if (user.userType !== "EMPLOYEE") {
    return { allow: false, reason: "wrong_user_type", userId: user.id };
  }
  if (!user.roleId) {
    return { allow: false, reason: "no_role", userId: user.id };
  }

  const grant = await prisma.roleAccess.findFirst({
    where: { roleId: user.roleId, applicationId: application.id },
  });

  return grant
    ? { allow: true, reason: "allow", userId: user.id }
    : { allow: false, reason: "no_grant", userId: user.id };
}

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization");
  const caller = await verifyServiceToken(header?.startsWith("Bearer ") ? header.slice(7) : null);
  if (!caller.ok) {
    return NextResponse.json(
      { error: caller.status === 401 ? "Unauthorized" : "Service not configured" },
      { status: caller.status }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "JSON body required" }, { status: 400 });
  }
  const keycloakId = typeof body.keycloakId === "string" ? body.keycloakId : "";
  // Distinguishes a one-time login attempt (worth an audit row) from this
  // same app re-checking on every subsequent request to catch a revoke
  // (not worth one per page view — see docs/plan.md, Phase 2).
  const trigger = body.trigger === "signIn" ? "signIn" : "revalidate";

  if (!keycloakId) {
    return NextResponse.json({ error: "keycloakId is required" }, { status: 400 });
  }

  const { clientId } = caller;
  const decision = await decide(keycloakId, clientId);

  if (trigger === "signIn" && !decision.allow) {
    await logAudit({
      actorId: decision.userId,
      action: "AUTHZ_DENIED",
      details: `Denied sign-in to application with client "${clientId}" — ${decision.reason}`,
      metadata: { clientId, reason: decision.reason },
      outcome: "DENIED",
      ...requestMeta(req),
    });
  }

  return NextResponse.json({ allow: decision.allow, reason: decision.reason });
}
