// Verifies the bearer token a calling application (e.g. finance-app) presents
// to /api/authz/check. The caller gets it from Keycloak with the
// client-credentials grant, so the token proves WHICH Keycloak client is
// calling - no shared secret, no self-reported origin.
//
// Verification is token introspection against Keycloak, using the portal's
// own confidential client. Keycloak answers `active: false` for expired,
// revoked, or forged tokens, so a disabled client stops working immediately.

export type ServiceCaller =
  | { ok: true; clientId: string }
  | { ok: false; status: 401 | 500 };

export async function verifyServiceToken(token: string | null): Promise<ServiceCaller> {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  const id = process.env.AUTH_KEYCLOAK_ID;
  const secret = process.env.AUTH_KEYCLOAK_SECRET;
  if (!issuer || !id || !secret) {
    // Misconfiguration must read as a hard failure, never as an open gate.
    return { ok: false, status: 500 };
  }
  if (!token) return { ok: false, status: 401 };

  let res: Response;
  try {
    res = await fetch(`${issuer}/protocol/openid-connect/token/introspect`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      },
      body: new URLSearchParams({ token }),
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 500 };
  }
  if (!res.ok) return { ok: false, status: 500 };

  const data = await res.json().catch(() => null);
  if (!data || data.active !== true) return { ok: false, status: 401 };

  // Only client-credentials tokens identify an application. A user's access
  // token (which also carries azp) must not be able to call the PDP.
  const clientId = typeof data.client_id === "string" ? data.client_id : "";
  const isServiceAccount =
    typeof data.preferred_username === "string" &&
    data.preferred_username.startsWith("service-account-");
  if (!clientId || !isServiceAccount) return { ok: false, status: 401 };

  return { ok: true, clientId };
}
