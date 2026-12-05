import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyServiceToken } from "./service-token";

const fetchMock = vi.fn();

function introspection(body: unknown, ok = true) {
  fetchMock.mockResolvedValue({ ok, json: async () => body });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  process.env.AUTH_KEYCLOAK_ISSUER = "http://kc/realms/r";
  process.env.AUTH_KEYCLOAK_ID = "portal";
  process.env.AUTH_KEYCLOAK_SECRET = "s";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("verifyServiceToken", () => {
  it("500s when Keycloak settings are missing, without calling out", async () => {
    delete process.env.AUTH_KEYCLOAK_SECRET;

    expect(await verifyServiceToken("t")).toEqual({ ok: false, status: 500 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("401s without a token, without calling out", async () => {
    expect(await verifyServiceToken(null)).toEqual({ ok: false, status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("introspects with the portal's client credentials", async () => {
    introspection({ active: true, client_id: "finance-app", preferred_username: "service-account-finance-app" });

    await verifyServiceToken("tok");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://kc/realms/r/protocol/openid-connect/token/introspect");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("portal:s").toString("base64")}`);
    expect(String(init.body)).toBe("token=tok");
  });

  it("returns the client id for an active service-account token", async () => {
    introspection({ active: true, client_id: "finance-app", preferred_username: "service-account-finance-app" });

    expect(await verifyServiceToken("tok")).toEqual({ ok: true, clientId: "finance-app" });
  });

  it("401s for an inactive token", async () => {
    introspection({ active: false });

    expect(await verifyServiceToken("tok")).toEqual({ ok: false, status: 401 });
  });

  it("401s for an active user token, which is not a service account", async () => {
    introspection({ active: true, client_id: "finance-app", preferred_username: "alice" });

    expect(await verifyServiceToken("tok")).toEqual({ ok: false, status: 401 });
  });

  it("500s when Keycloak errors or is unreachable", async () => {
    introspection({}, false);
    expect(await verifyServiceToken("tok")).toEqual({ ok: false, status: 500 });

    fetchMock.mockRejectedValue(new Error("down"));
    expect(await verifyServiceToken("tok")).toEqual({ ok: false, status: 500 });
  });
});
