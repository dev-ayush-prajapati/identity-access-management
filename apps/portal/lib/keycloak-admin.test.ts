import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MFA_REQUIRED_ROLE,
  createKeycloakUser,
  findKeycloakUserIdByEmail,
  generateTempPassword,
  setKeycloakUserEnabled,
  setKeycloakUserMfaRequired,
  setKeycloakUserName,
} from "./keycloak-admin";

// The one thing this wrapper must get right beyond the REST shapes: which
// identity it acts as. It used to be Keycloak's master `admin` (power over the
// whole installation); it must now be this realm's `portal-admin` service
// account, which can only manage this realm's users.

const fetchMock = vi.fn();

function tokenResponse() {
  return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("KEYCLOAK_BASE_URL", "http://kc:8080");
  vi.stubEnv("KEYCLOAK_REALM", "iam-portal");
  vi.stubEnv("KEYCLOAK_ADMIN_CLIENT_ID", "portal-admin");
  vi.stubEnv("KEYCLOAK_ADMIN_CLIENT_SECRET", "s3cret");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("keycloak-admin authentication", () => {
  it("signs in as the realm's portal-admin service account, never the master admin", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await setKeycloakUserEnabled("kc-1", false);

    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("http://kc:8080/realms/iam-portal/protocol/openid-connect/token");
    expect(Object.fromEntries(new URLSearchParams(tokenInit.body))).toEqual({
      grant_type: "client_credentials",
      client_id: "portal-admin",
      client_secret: "s3cret",
    });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/realms/master"))).toBe(false);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer tok");
  });

  it("fails before calling Keycloak when the service-account secret is missing", async () => {
    vi.stubEnv("KEYCLOAK_ADMIN_CLIENT_SECRET", "");

    await expect(setKeycloakUserEnabled("kc-1", false)).rejects.toThrow("KEYCLOAK_ADMIN_CLIENT_SECRET");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("findKeycloakUserIdByEmail", () => {
  // By email, not username — the first SuperAdmin's Keycloak username predates
  // usernames being set to the email, and a username lookup missed it.
  it("returns the id of an exact email match", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "kc-9" }]), { status: 200 }));

    await expect(findKeycloakUserIdByEmail("a@b.com")).resolves.toBe("kc-9");
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://kc:8080/admin/realms/iam-portal/users?email=a%40b.com&exact=true"
    );
  });

  it("returns null when there's no such user", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response("[]", { status: 200 }));

    await expect(findKeycloakUserIdByEmail("x@y.com")).resolves.toBeNull();
  });
});

describe("setKeycloakUserName", () => {
  // finance-app shows Keycloak's firstName + lastName; the portal has one name.
  it("puts the whole name in firstName and clears lastName", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await setKeycloakUserName("kc-1", "Rohan Mehta");

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("http://kc:8080/admin/realms/iam-portal/users/kc-1");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ firstName: "Rohan Mehta", lastName: "" });
  });

  it("throws when Keycloak rejects the rename", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response("bad name", { status: 400 }));

    await expect(setKeycloakUserName("kc-1", "x")).rejects.toThrow("Failed to rename the Keycloak account");
  });
});

function roleLookupResponse() {
  return new Response(JSON.stringify([{ id: "role-1", name: "mfa-required" }]), { status: 200 });
}

function createdResponse() {
  return new Response(null, { status: 201, headers: { Location: "http://kc/users/kc-1" } });
}

describe("createKeycloakUser", () => {
  const person = { name: "Ann", email: "ann@x.com", password: "pw" };

  it("maps no role for a plain account", async () => {
    fetchMock.mockResolvedValueOnce(tokenResponse()).mockResolvedValueOnce(createdResponse());

    await expect(createKeycloakUser(person)).resolves.toBe("kc-1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // Keycloak ignores realmRoles on create, so the role is mapped afterwards.
  it("maps mfa-required after the create when mfaRequired is set", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(createdResponse())
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(roleLookupResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(createKeycloakUser({ ...person, mfaRequired: true })).resolves.toBe("kc-1");

    const [url, init] = fetchMock.mock.calls[4];
    expect(url).toBe("http://kc:8080/admin/realms/iam-portal/users/kc-1/role-mappings/realm");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual([{ id: "role-1", name: "mfa-required" }]);
  });

  // An Admin without the role could sign in without TOTP, so no account is kept.
  it("deletes the new account when the role can't be mapped", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(createdResponse())
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response("nope", { status: 500 }))
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(createKeycloakUser({ ...person, mfaRequired: true })).rejects.toThrow("MFA role");

    const [url, init] = fetchMock.mock.calls[5];
    expect(url).toBe("http://kc:8080/admin/realms/iam-portal/users/kc-1");
    expect(init.method).toBe("DELETE");
  });
});

describe("setKeycloakUserMfaRequired", () => {
  it("removes the role mapping when not required", async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(roleLookupResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await setKeycloakUserMfaRequired("kc-1", false);

    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://kc:8080/admin/realms/iam-portal/roles?search=mfa-required&exact=true"
    );
    expect(fetchMock.mock.calls[2][1].method).toBe("DELETE");
  });

  it("fails clearly when the realm has no mfa-required role yet", async () => {
    fetchMock.mockResolvedValueOnce(tokenResponse()).mockResolvedValueOnce(new Response("[]", { status: 200 }));

    await expect(setKeycloakUserMfaRequired("kc-1", true)).rejects.toThrow("sync-keycloak-realm");
  });
});

// The role name, the realm export and the flow definition live in three
// places; a rename in one would silently stop MFA from being enforced.
describe("MFA realm config", () => {
  type FlowNode = { provider?: string; config?: { config: Record<string, string> }; executions?: FlowNode[] };
  const read = (name: string) =>
    JSON.parse(readFileSync(new URL(`../../../keycloak/${name}`, import.meta.url), "utf8"));

  function roleConditions(nodes: FlowNode[]): FlowNode[] {
    return nodes.flatMap((n) => [
      ...(n.provider === "conditional-user-role" ? [n] : []),
      ...roleConditions(n.executions ?? []),
    ]);
  }

  it("defines the role in the realm export", () => {
    const realm = read("realm-export.json") as { roles: { realm: { name: string }[] } };
    expect(realm.roles.realm.map((r) => r.name)).toContain(MFA_REQUIRED_ROLE);
  });

  it("has the browser flow check that role, once as a requirement and once negated", () => {
    const flow = read("mfa-flow.json") as { executions: FlowNode[] };
    const configs = roleConditions(flow.executions).map((c) => c.config?.config);

    expect(configs.map((c) => c?.condUserRole)).toEqual([MFA_REQUIRED_ROLE, MFA_REQUIRED_ROLE]);
    expect(configs.map((c) => c?.negate)).toEqual(["false", "true"]);
  });

  // A fresh import naming a flow that doesn't exist yet stops Keycloak from
  // starting (checked on 26.0), so the sync script binds it instead.
  it("leaves browserFlow out of the export", () => {
    expect(read("realm-export.json")).not.toHaveProperty("browserFlow");
  });
});

describe("generateTempPassword", () => {
  // Keycloak rejects a password that breaks the realm's policy, so a temp
  // password shorter than its length(N) would fail every user create/reset.
  it("meets the realm password policy's minimum length", () => {
    const realm = JSON.parse(
      readFileSync(new URL("../../../keycloak/realm-export.json", import.meta.url), "utf8")
    ) as { passwordPolicy: string };
    const minLength = Number(/length\((\d+)\)/.exec(realm.passwordPolicy)?.[1]);

    expect(minLength).toBeGreaterThan(0);
    expect(generateTempPassword().length).toBeGreaterThanOrEqual(minLength);
  });
});
