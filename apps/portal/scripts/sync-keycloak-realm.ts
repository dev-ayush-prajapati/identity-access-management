// Applies keycloak/realm-export.json to an already-running Keycloak.
//
// docker-compose.yml starts Keycloak with --import-realm, which only imports a
// realm that doesn't exist yet — so edits to the export never reach an
// existing install. This closes that gap, idempotently (safe to re-run):
//   1. realm settings (everything in the export except clients/users/components/roles)
//   2. user profile (the one component the export carries)
//   3. clients — created if missing, updated if present (export wins)
//   4. service-account role grants (users[] entries with serviceAccountClientId)
//   5. realm roles (roles.realm), created if missing, updated if present
//   6. the browser login flow from keycloak/mfa-flow.json, rebuilt from scratch
//   7. binding the realm's browserFlow to that flow
//
// Operator-only. It signs in as Keycloak's master admin from the ROOT .env —
// the one place outside the container that login is used. The portal app
// itself acts as the realm-scoped portal-admin service account instead.
//
// Run (from apps/portal):
//   node --env-file=../../.env --env-file=.env scripts/sync-keycloak-realm.ts

import { readFileSync } from "node:fs";

type ClientRep = { clientId: string; id?: string; attributes?: Record<string, string> } & Record<string, unknown>;
type UserRep = { username: string; serviceAccountClientId?: string; clientRoles?: Record<string, string[]> };
type ComponentRep = { config?: Record<string, string[]> };
type RealmExport = {
  realm: string;
  clients?: ClientRep[];
  users?: UserRep[];
  components?: Record<string, ComponentRep[]>;
  roles?: { realm?: ({ name: string } & Record<string, unknown>)[] };
} & Record<string, unknown>;
type FlowNode = {
  provider?: string; // an authenticator, when this node is an execution
  flow?: string; // a subflow alias, when this node is a subflow
  description?: string;
  requirement: string;
  config?: { alias: string; config: Record<string, string> };
  executions?: FlowNode[];
};
type FlowDef = { alias: string; description?: string; executions: FlowNode[] };
type ExecutionRep = { id: string; requirement: string } & Record<string, unknown>;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

const baseUrl = requireEnv("KEYCLOAK_BASE_URL");
const realm = requireEnv("KEYCLOAK_REALM");
const adminUser = requireEnv("KEYCLOAK_ADMIN_USER");
const adminPassword = requireEnv("KEYCLOAK_ADMIN_PASSWORD");

const exported = JSON.parse(
  readFileSync(new URL("../../../keycloak/realm-export.json", import.meta.url), "utf8")
) as RealmExport;

const mfaFlow = JSON.parse(
  readFileSync(new URL("../../../keycloak/mfa-flow.json", import.meta.url), "utf8")
) as FlowDef;

if (exported.realm !== realm) {
  throw new Error(`realm-export.json is for "${exported.realm}", but KEYCLOAK_REALM is "${realm}"`);
}

async function masterToken(): Promise<string> {
  const res = await fetch(`${baseUrl}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: "admin-cli",
      username: adminUser,
      password: adminPassword,
      grant_type: "password",
    }),
  });
  if (!res.ok) {
    throw new Error(`Master admin sign-in failed: ${res.status} ${await res.text()}`);
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

const token = await masterToken();

// Admin REST call scoped to this realm; JSON in, JSON (or nothing) out.
async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${baseUrl}/admin/realms/${realm}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`${method} ${path} failed: ${res.status} ${await res.text()}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function findClient(clientId: string): Promise<ClientRep | undefined> {
  const [client] = await api<ClientRep[]>("GET", `/clients?clientId=${encodeURIComponent(clientId)}`);
  return client;
}

const { clients = [], users = [], components = {}, roles = {}, ...settings } = exported;

console.log(`Syncing keycloak/realm-export.json → ${baseUrl} (realm ${realm})\n`);

// 1. Realm settings. Keycloak applies only the fields present.
await api("PUT", "", settings);
console.log(`  = realm settings (${Object.keys(settings).join(", ")})`);

// 2. User profile. An import reads it from this component, but the realm PUT
// above ignores components — it has its own endpoint, taking the same JSON.
const userProfile =
  components["org.keycloak.userprofile.UserProfileProvider"]?.[0]?.config?.["kc.user.profile.config"]?.[0];
if (userProfile) {
  await api("PUT", "/users/profile", JSON.parse(userProfile));
  console.log("  = user profile");
}

// 3. Clients.
for (const client of clients) {
  const existing = await findClient(client.clientId);
  if (!existing) {
    await api("POST", "/clients", client);
    console.log(`  + created client ${client.clientId}`);
  } else {
    await api("PUT", `/clients/${existing.id}`, {
      ...existing,
      ...client,
      attributes: { ...existing.attributes, ...client.attributes },
    });
    console.log(`  = updated client ${client.clientId}`);
  }
}

// 4. Service-account role grants. Re-granting a role it already holds is a no-op.
for (const user of users) {
  if (!user.serviceAccountClientId || !user.clientRoles) continue;

  const owner = await findClient(user.serviceAccountClientId);
  if (!owner) throw new Error(`No client ${user.serviceAccountClientId} for ${user.username}`);
  const serviceAccount = await api<{ id: string }>("GET", `/clients/${owner.id}/service-account-user`);

  for (const [roleClientId, roleNames] of Object.entries(user.clientRoles)) {
    const roleClient = await findClient(roleClientId);
    if (!roleClient) throw new Error(`No client ${roleClientId}`);
    const roles = await Promise.all(
      roleNames.map((name) =>
        api("GET", `/clients/${roleClient.id}/roles/${encodeURIComponent(name)}`)
      )
    );
    await api("POST", `/users/${serviceAccount.id}/role-mappings/clients/${roleClient.id}`, roles);
    console.log(`  = ${user.username}: ${roleClientId} → ${roleNames.join(", ")}`);
  }
}

// 5. Realm roles. Keycloak answers 404 for a role that doesn't exist yet.
for (const role of roles.realm ?? []) {
  const path = `/roles/${encodeURIComponent(role.name)}`;
  try {
    await api("GET", path);
    await api("PUT", path, role);
    console.log(`  = updated realm role ${role.name}`);
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes(" failed: 404 ")) throw err;
    await api("POST", "/roles", role);
    console.log(`  + created realm role ${role.name}`);
  }
}

// 6. Browser login flow. Replaced wholesale so a re-run always matches the file.
// A flow can't be deleted while the realm uses it, so the realm is pointed at
// the built-in "browser" flow first. Until step 7 finishes, sign-in has no MFA
// step, so run this when nobody is mid-login.
async function listExecutions(alias: string): Promise<ExecutionRep[]> {
  return api<ExecutionRep[]>("GET", `/authentication/flows/${encodeURIComponent(alias)}/executions`);
}

async function addNodes(rootAlias: string, parentAlias: string, nodes: FlowNode[]): Promise<void> {
  for (const node of nodes) {
    const before = new Set((await listExecutions(rootAlias)).map((e) => e.id));
    const parent = encodeURIComponent(parentAlias);
    if (node.flow) {
      await api("POST", `/authentication/flows/${parent}/executions/flow`, {
        alias: node.flow,
        description: node.description ?? "",
        type: "basic-flow",
        provider: "registration-page-form",
      });
    } else {
      await api("POST", `/authentication/flows/${parent}/executions/execution`, { provider: node.provider });
    }
    // The create calls don't return the execution, so find it by what's new.
    const created = (await listExecutions(rootAlias)).filter((e) => !before.has(e.id));
    if (created.length !== 1) {
      throw new Error(`Expected one new execution under ${parentAlias}, got ${created.length}`);
    }
    const [execution] = created;

    await api("PUT", `/authentication/flows/${encodeURIComponent(rootAlias)}/executions`, {
      ...execution,
      requirement: node.requirement,
    });
    if (node.config) {
      await api("POST", `/authentication/executions/${execution.id}/config`, node.config);
    }
    if (node.flow && node.executions) await addNodes(rootAlias, node.flow, node.executions);
  }
}

const flows = await api<{ id: string; alias: string }[]>("GET", "/authentication/flows");
const staleFlow = flows.find((f) => f.alias === mfaFlow.alias);
if (staleFlow) {
  await api("PUT", "", { browserFlow: "browser" });
  await api("DELETE", `/authentication/flows/${staleFlow.id}`);
}
await api("POST", "/authentication/flows", {
  alias: mfaFlow.alias,
  description: mfaFlow.description ?? "",
  providerId: "basic-flow",
  topLevel: true,
  builtIn: false,
});
await addNodes(mfaFlow.alias, mfaFlow.alias, mfaFlow.executions);
console.log(`  ${staleFlow ? "=" : "+"} browser flow ${mfaFlow.alias}`);

// 7. Bind. Last, so the realm never points at a half-built flow. Not in
// realm-export.json: a fresh import naming a flow that doesn't exist yet
// stops Keycloak from starting (checked on 26.0).
await api("PUT", "", { browserFlow: mfaFlow.alias });
console.log(`  = realm browserFlow -> ${mfaFlow.alias}`);

console.log("\nDone.");
