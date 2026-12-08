import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { signOut } from "@/auth";
import { logAudit, requestMeta } from "@/lib/audit";
import { logoutKeycloakUser } from "@/lib/keycloak-admin";

// Auth.js's default /api/auth/signout only clears our own session cookie.
// Keycloak keeps its own SSO session alive, so the next sign-in would
// silently re-authenticate the same user with no login prompt. This route
// also ends the Keycloak session. Preferred path: the portal-admin service
// account ends the user's SSO sessions server-side and the browser goes
// straight to /sign-in, so nothing depends on Keycloak's logout page (which
// shows a confirm screen, or an error page when the id_token_hint is
// rejected). Fallback if that call fails: RP-initiated ("federated") logout
// through the end_session_endpoint, using the id_token captured at sign-in as
// id_token_hint.
//
// POST-only, not GET: this mutates session state (signs the user out), so
// a GET would let any cross-site <img>/<a> force it via the browser's
// top-level-navigation cookie behavior. POST is protected by the session
// cookie's default SameSite=Lax, which Chrome/Firefox withhold on
// cross-site POSTs (form auto-submit from another origin), unlike GET.
// The Keycloak user id. Newer session tokens carry it as keycloakId; tokens
// issued before that field existed still hold Keycloak's id_token, whose `sub`
// claim is the same id. Decoding without verifying is fine here: the id_token
// came out of our own encrypted session cookie, not from the request.
function keycloakIdOf(token: { keycloakId?: string; idToken?: string } | null): string | null {
  if (token?.keycloakId) return token.keycloakId;
  const payload = token?.idToken?.split(".")[1];
  if (!payload) return null;
  try {
    const sub = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).sub;
    return typeof sub === "string" && sub ? sub : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    cookieName: "portal-session-token",
  });

  if (token?.userId) {
    await logAudit({
      actorId: token.userId as string,
      action: "LOGOUT",
      details: "Signed out",
      ...requestMeta(request),
    });
  }

  await signOut({ redirect: false });

  const keycloakId = keycloakIdOf(token);
  if (keycloakId) {
    try {
      await logoutKeycloakUser(keycloakId);
      return NextResponse.redirect(new URL("/sign-in", request.url));
    } catch {
      // Fall through to the browser-based logout below.
    }
  }

  const idToken = token?.idToken;
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  if (!idToken || !issuer) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const params = new URLSearchParams({
    id_token_hint: idToken,
    // Explicit, rather than relying on Keycloak inferring it from
    // id_token_hint's aud/azp claim.
    client_id: process.env.AUTH_KEYCLOAK_ID ?? "",
    post_logout_redirect_uri: new URL("/sign-in", request.url).toString(),
  });
  return NextResponse.redirect(
    `${issuer}/protocol/openid-connect/logout?${params}`
  );
}
