// This app has no database and no business logic - Postgres, where Role x
// Application access actually lives, belongs entirely to the portal. So
// every access decision here is delegated to the portal's policy-decision
// endpoint, live, rather than inferred from anything in this app's own
// session token. See app/api/authz/check/route.ts in the portal.
//
// The call is authenticated with this app's own Keycloak service-account
// token (client-credentials grant, same client as the login: finance-app).
// The portal verifies it and derives which application is asking from the
// token itself, so there is no shared secret and no self-reported origin.
const PORTAL_URL = process.env.PORTAL_URL ?? "http://localhost:3000";

export type AccessDecision = { allow: boolean; reason: string };

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getServiceToken(): Promise<string | null> {
  // Reuse until 30s before expiry so the common path costs no Keycloak call.
  if (cachedToken && cachedToken.expiresAt - 30_000 > Date.now()) {
    return cachedToken.value;
  }

  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  const id = process.env.AUTH_KEYCLOAK_ID;
  const secret = process.env.AUTH_KEYCLOAK_SECRET;
  if (!issuer || !id || !secret) return null;

  const res = await fetch(`${issuer}/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: id,
      client_secret: secret,
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;

  const data = await res.json();
  if (typeof data.access_token !== "string") return null;
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 60) * 1000,
  };
  return cachedToken.value;
}

export async function checkAccess(
  keycloakId: string,
  trigger: "signIn" | "revalidate"
): Promise<AccessDecision> {
  try {
    const token = await getServiceToken();
    if (!token) return { allow: false, reason: "portal_unreachable" };

    const res = await fetch(`${PORTAL_URL}/api/authz/check`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ keycloakId, trigger }),
      cache: "no-store",
    });

    if (!res.ok) {
      // A rejected token may just be stale (secret rotated, realm re-imported).
      if (res.status === 401) cachedToken = null;
      return { allow: false, reason: "portal_unreachable" };
    }

    const data = await res.json();
    return {
      allow: data.allow === true,
      reason: typeof data.reason === "string" ? data.reason : "unknown",
    };
  } catch {
    // A network blip or the portal being down must never look like a grant.
    return { allow: false, reason: "portal_unreachable" };
  }
}