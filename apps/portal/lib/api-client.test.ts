import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK_ERROR, apiRequest } from "./api-client";

const fetchMock = vi.fn();

function respond(status: number, body: unknown, jsonThrows = false) {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    json: jsonThrows ? async () => Promise.reject(new SyntaxError("bad json")) : async () => body,
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("returns the parsed body on success", async () => {
    respond(200, { id: "1" });

    expect(await apiRequest("/api/x")).toEqual({ ok: true, data: { id: "1" } });
  });

  it("sends a JSON body with a content-type header when `json` is given", async () => {
    respond(200, {});

    await apiRequest("/api/x", { method: "PATCH", json: { a: 1 } });

    expect(fetchMock).toHaveBeenCalledWith("/api/x", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ a: 1 }),
    });
  });

  it("surfaces the server's error message on a non-2xx response", async () => {
    respond(409, { error: "Name taken" });

    expect(await apiRequest("/api/x")).toEqual({ ok: false, error: "Name taken" });
  });

  it("falls back to the given message when the error body has none", async () => {
    respond(500, {});

    expect(await apiRequest("/api/x", {}, "Failed to delete")).toEqual({
      ok: false,
      error: "Failed to delete",
    });
  });

  it("does not throw on a non-JSON error response", async () => {
    respond(502, null, true);

    expect(await apiRequest("/api/x", {}, "Failed")).toEqual({ ok: false, error: "Failed" });
  });

  it("turns a network failure into ok:false instead of rejecting", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    expect(await apiRequest("/api/x")).toEqual({ ok: false, error: NETWORK_ERROR });
  });
});
