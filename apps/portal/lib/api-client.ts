// One way for the admin screens to call this app's own API without ever
// throwing. A network failure (offline, server down) makes fetch() reject, and
// a non-JSON error page makes res.json() reject; callers that only handled
// `!res.ok` let both escape, so an optimistic change stayed on screen as if it
// had been saved and no toast fired. Every failure here becomes `ok: false`
// with a message the caller can show and revert on.

export const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function apiRequest<T = Record<string, unknown>>(
  url: string,
  init: RequestInit & { json?: unknown } = {},
  fallbackError = "Something went wrong"
): Promise<ApiResult<T>> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: json === undefined ? headers : { "Content-Type": "application/json", ...headers },
      body: json === undefined ? rest.body : JSON.stringify(json),
    });
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : fallbackError;
    return { ok: false, error: message };
  }
  return { ok: true, data: (data ?? {}) as T };
}
