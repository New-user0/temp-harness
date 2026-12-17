# Orbit Enterprise

Run real chat locally with Tachyon or serve multiple users behind an existing SSO portal. The ZIP contains the portal server, the React route, isolated session workers, Tachyon routing, MongoDB persistence, conversation compaction and read-only MCP tools. You can install and run it from an extracted ZIP without Git.

## Install from GitHub

Select the `enterprise-only1` branch, then **Code** and **Download ZIP**. Use the files from that branch together.

1. Extract the entire ZIP to a short, writable path. On Windows, use **Extract All** and rename the folder containing `package.json` to `D:\Orbit`, or choose another location. Keep the hidden files, especially `.env.example` and `.env.local.example`. Leave `workspace` and `packages` together with the root lockfile.
2. Install **Node.js 24.22.3** including npm. Linux and macOS builds need a C compiler and Node development headers alongside the Node installation. Linux with musl needs `musl-gcc`. Windows skips the POSIX addon.
3. If you use Artifactory, configure the npm registry and authentication in your user settings. Confirm that `npm config get registry` points to your approved registry. Keep credentials outside the extracted project.
4. Open PowerShell in the extracted project folder. The example below assumes `D:\Orbit`. Skip the global install if you already have **pnpm 11.28.4**.

```powershell
Set-Location D:\Orbit
node --version
npm install --global pnpm@11.28.4
pnpm --version
pnpm install --frozen-lockfile
```

On Linux or macOS, change into the extracted project directory with `cd` and run the same Node, npm and pnpm commands.

The root lockfile covers the enterprise workspace. Keep the build dependencies installed. The local packages under [packages](packages) include Panzoom, Lexical, Lefthook, yao-pkg, tsrs and their supporting libraries. Platform warnings for other operating systems can appear during installation. An error for a required package still needs investigation.

## Bundled discovery profile

[Setup](profiles/local/Setup.md) covers the included source connections and local configuration. [Review](profiles/local/Review.md) documents evidence and remaining assumptions. [Acceptance](profiles/local/Acceptance.md) contains the test questions. Treat the profile and extracted working settings as internal material. Use `pnpm setup:local` to create editable copies of the bundled JSON files.

## Run real chat on your own machine

Use `pnpm local` on a trusted single-user machine. It serves the React chat page on loopback, calls Tachyon and saves conversations under `.runtime/local`. It skips portal sign-in and the MongoDB conversation store. Anyone able to access this local listener can use the configured services. Keep it on loopback and do not forward the port.

After installing, initialize your working settings from the extracted directory.

```powershell
pnpm setup:local
```

This creates `.env.local` and three editable files under `config/local/`. It copies the profile from `profiles/local/config/`. Review the local settings before use. The command preserves existing files. When bringing forward older settings, check the active `ORBIT_CONFIG_DIR` and port.

1. In `.env.local`, fill in the two Tachyon URLs, consumer key, consumer secret, API key and use case ID. Set the token authentication method and CA file if required. The variable table below covers both modes.
2. In `config/local/models.json`, replace the sample models and limits with your approved values. For one model, keep just one entry and remove the `routes` property or update every route. Use a tool-capable primary model. Set `streaming` to match the gateway.
3. Review `config/local/mcp.json` and `config/local/knowledge.json`. Start only the approved servers you need. Set `enabled` to `false` for any unused connection.
4. Run the checks and start the app. The first two checks are offline. Skip `pnpm check:mcp` for chat without connected sources.

```powershell
pnpm check:knowledge
pnpm check:local
pnpm build
pnpm check:mcp
pnpm local
```

Open [http://127.0.0.1:8090/](http://127.0.0.1:8090/) using that exact host. Send a general question, reopen the chat and check the history. Use `pnpm local --port 8091` to change the port. Stop with Ctrl+C. Use `ORBIT_LOCAL_HOME` for a private writable directory outside the extracted folder to keep history across upgrades. Local history can contain retrieved data. Protect the directory and exclude it from shared archives.

Local mode reads `.env.local`. Enterprise mode reads `.env`. Process variables take precedence. Both modes support `models.json`, `mcp.json` and `knowledge.json` inside `ORBIT_CONFIG_DIR`. The generated local environment selects `config/local`. Enterprise mode defaults to `config`. Explicit `ORBIT_TACHYON_MODELS` and `ORBIT_TACHYON_ROUTES` override their corresponding JSON fields. Remove those two variables when moving model configuration entirely to JSON. Restart after changes.

## Run with enterprise services

1. Copy [.env.example](.env.example) to `.env` in the same folder as the root `package.json`. In PowerShell run `Copy-Item .env.example .env`. On Linux or macOS run `cp .env.example .env`.
2. Replace the sample endpoints, credentials, model IDs and limits using the table below. Keep the JSON values on single lines. Quote values containing spaces or a `#`. For shared environments, inject these settings directly into the server process. Environment variables take precedence over the file.
3. Run the commands below. The MongoDB probe is optional. Keep the default loopback address for local testing.

```sh
pnpm check:env
pnpm check:mongo
pnpm start
```

Check [http://127.0.0.1:8080/healthz](http://127.0.0.1:8080/healthz) for `ok`. This checks the HTTP listener. A successful sign-in, reply and reopened conversation verify the actual service connections. The enterprise server exposes `/healthz` and WebSocket `/socket`. The existing portal serves the page, so a request to `/` returns 404.

`pnpm check:env` checks local settings without contacting services. `pnpm check:mongo` also sends MongoDB hello and ping commands and checks for a writable transaction-capable topology. It does not test writes, indexes or credentials for the other services. Startup runs the local check and never falls back to demo mode.

### Required configuration

| Variables | What to provide |
| --- | --- |
| `ORBIT_PORTAL_ORIGIN` | The exact HTTPS browser origin, including a non-default port if needed. Omit paths and the trailing slash. |
| `ORBIT_PING_USERINFO_URL`, `ORBIT_PING_SCOPE` | The existing identity service's HTTPS userinfo endpoint and scope (default `openid`). It must accept a POST with a bearer token and a form field named `scope`. The response needs a stable `cssamaccountname` and can include `csdisplayname`. |
| `ORBIT_MONGO_URI`, `ORBIT_MONGO_DATABASE` | A replica set or sharded MongoDB cluster supporting transactions. Use a dedicated database with read, write and index creation permissions. The example uses `orbit_dev`. The default without a database setting is `orbit`. This stores Orbit conversations and associated data. |
| `TACHYON_APIGEE_URL`, `TACHYON_CHAT_COMPLETION_BASE_URL` | Full HTTPS OAuth token endpoint and the HTTPS model gateway base URL. Orbit appends `/chat/completions` to the base URL. |
| `TACHYON_CONSUMER_KEY`, `TACHYON_CONSUMER_SECRET`, `TACHYON_TOKEN_AUTH` | Server credentials for the client credentials grant. Choose `basic` (default) or `body` as required by the gateway. Orbit obtains the token. |
| `TACHYON_API_KEY`, `TACHYON_USECASE_ID` | Gateway values sent as `x-api-key` and `x-usecase-id`. Keep these on the server. |
| `ORBIT_TACHYON_MODELS` | Approved models with actual context windows, output limits, tool and streaming capabilities, and the supported output token field. Replace both sample IDs. Include a tool-capable primary model for investigations. |
| `ORBIT_TACHYON_ROUTES` | Optional ordered model IDs for `primary`, `summary`, `fast`, `review` and `long`. For one model, remove the other model and all references to it. For failover, put additional approved models after the preferred one. |

The assistant selects Tachyon automatically. End users sign in through the portal and do not enter model credentials. Eligible failures can move a request to another model before a reply has streamed.

### Optional settings

| Variables | Purpose and defaults |
| --- | --- |
| `ORBIT_HOST`, `ORBIT_PORT` | Listener address and port. Defaults are `127.0.0.1` and `8080`. CLI options take precedence, for example `pnpm start --host 0.0.0.0 --port 8080` behind your trusted proxy. |
| `TACHYON_CERT_PATH` | Path to a readable PEM CA file for the Tachyon gateway. For additional Node trust roots set `NODE_EXTRA_CA_CERTS` in the process environment before launching Node. |
| `ORBIT_HARNESS_HOME` | Set in the process environment before launch to select a dedicated writable directory for profiles and per-account runtime files. Defaults to `~/.orbit-harness`. Use a separate home for each environment. |
| `ORBIT_DOMAIN_PARALLELISM` | Concurrent domain specialists, default 3 and maximum 8. |
| `ORBIT_SUMMARY_TOKENS`, `ORBIT_COMPACT_THRESHOLD`, `ORBIT_COMPACT_RETAIN` | Long conversations compact automatically. Defaults are a 2048-token summary, threshold 0.8 and retention ratio 0.16. Make sure the summary route supports the budget. |
| `ORBIT_MAX_CONNECTIONS`, `ORBIT_MAX_FRAME_BYTES` | Concurrent portal connections and maximum incoming frame size, default 16 and 131072 bytes. |
| `ORBIT_AUTH_TIMEOUT_MS`, `ORBIT_AUTH_REFRESH_MS`, `ORBIT_IDLE_MS` | Authentication timeout, identity revalidation interval and idle timeout in milliseconds. Defaults are 10000, 60000 and 900000. |

Leave `ORBIT_ENTERPRISE_DEMO` and `ORBIT_ENTERPRISE_USER_KEY` unset. The launcher and authenticated worker manage those values. Never commit `.env`, gateway secrets, portal tokens, database credentials or private certificates.

## Connect the existing portal

Add [workspace/packages/client/portal](workspace/packages/client/portal) to your portal build as the local `@orbit/client-portal` package. The host bundler must transpile its TypeScript and TSX source and load CSS. Use the host's React instance and supply the existing access token from the current login.

```tsx
import { OrbitPortal } from '@orbit/client-portal'
import '@orbit/client-portal/style.css'

export function AssistantPage({ accessToken }: { accessToken: string | null }) {
  return (
    <div style={{ height: '100dvh' }}>
      <OrbitPortal endpoint="wss://orbit.example.invalid/socket" accessToken={accessToken} />
    </div>
  )
}
```

Replace the example WebSocket URL. Forward WebSocket upgrades to the Orbit listener at `/socket`, preserve the browser Origin header and terminate TLS at your proxy. Update the prop when the access token changes and pass `null` on logout. Each authenticated connection starts a worker with a server-derived account key.

## Enable read-only domain agents

General chat runs with zero MCP servers. Start one existing Streamable HTTP server at a time. Store its upstream credentials on that server. Orbit uses one bearer credential reference per configured domain when needed. All agents share the same connection policy. Keep actual tokens out of JSON and prompts.

For local mode, edit `config/local/mcp.json` after `pnpm setup:local`. For portal mode, copy `config/mcp.example.json` to `config/mcp.json` and configure the permissions below.

The [example](config/mcp.example.json) has six disabled entries with illustrative ports. Set the actual endpoint, review the allowed tools and enable only your chosen entries. The server name selects the adapter. For an unauthenticated local loopback server, remove the entire `headers` field from that entry. For example, a local graph entry could be

```json
{
  "mcpServers": {
    "neo4j": {
      "type": "http",
      "url": "http://127.0.0.1:8001/mcp",
      "allowTools": ["search", "get_schema", "get_neighbors"],
      "searchTool": "search"
    }
  }
}
```

For a protected endpoint add `"headers": {"Authorization": "Bearer ${credential:NEO4J_MCP_TOKEN}"}` inside the Neo4j entry and supply the raw token in the server environment or your private environment file. Each domain uses its own uppercase name with hyphens replaced by underscores followed by `_MCP_TOKEN`. No literal tokens, query strings, redirects or caller-supplied hosts are accepted. HTTP is limited to local loopback. For other hosts use HTTPS and a token.

| Source | Default investigation | Settings and permissions |
| --- | --- | --- |
| `neo4j` | Search graph knowledge by term | Use a read-only database role and enable the server's `NEO4J_MCP_READ_ONLY` setting. Enable schema and neighbor lookups only where permitted. |
| `confluence` | Search and fetch pages | Restrict page visibility on the server. |
| `github` | Search code | Restrict the server to approved repositories. The repository search tool is optional. |
| `jira` | Search within a project | Replace `projectKey`. Orbit builds the search and checks issue prefixes. |
| `erwin` | Find systems | Provide an accepted bearer token when the server requires one. Enable additional lineage tools only as needed. |
| `mongodb` | Exact match on one field | Replace `collection` and `matchField`. Use a read-only database identity and enable `MDB_MCP_READ_ONLY` on the server. This source is separate from `mongodb-dda` and Orbit history. |

For local diagnostics run `pnpm build` once, then `pnpm check:mcp`. The probe uses local settings and lists approved tools without invoking them or calling Tachyon. Remove unavailable tools from `allowTools` or correct the server configuration. `searchTool` must be allowed. Omit it for lookup-only access. Run `pnpm check:local` and restart `pnpm local`. Ask about a known record and check the evidence against the original source.

The orchestrator can investigate multiple sources in parallel. Specialists may discover and call approved reads on their own source. Native access requires both a built-in allowed name and local approval, even when the server omits read-only annotations. Explicit destructive declarations are rejected. Arbitrary Cypher, writes, direct MongoDB filters and direct Jira search queries are excluded. Enforce data visibility and read permissions at each server.

### Enterprise permissions and existing endpoints

For `pnpm start`, each enabled server needs HTTPS, a bearer reference and a `users` array of authorized account keys. Run `pnpm user-key` with the configured identity endpoint and enter the verified case-sensitive account name. Test both an authorized and an unauthorized user. Local mode rejects entries with portal user restrictions. Use separate configuration directories if you test both modes. A shared server credential can expose the same records to every allowed user. Keep a source disabled when it needs user-specific permissions until delegated access is configured.

Existing enterprise `ORBIT_MCP_<NAME>_URL`, `_TOOL`, `_TOKEN` and `_USERS` groups remain supported when that source has no JSON entry. A disabled JSON entry also takes precedence. For equivalent JSON use `"adapter": "evidence"`, one approved `searchTool` and its name in `allowTools`. This also covers AutoSys, GCP and MongoDB DDA evidence endpoints. The tool must advertise `readOnlyHint: true`, accept `{query, limit}` and return `items` containing title, HTTPS URL, excerpt and optional ISO `updatedAt`.

### Optional terminology and graph context

Review `config/local/knowledge.json` for local mode. For portal mode start with [knowledge.example.json](config/knowledge.example.json) in `config/knowledge.json`. Use short text entries for terms and aliases, entity identifiers, directed relationships and which source can confirm a claim. Limit each entry to 512 characters and the compact JSON to 8,000 characters. This guidance is shared with the model and all users of this configuration. Exclude credentials, restricted records and unverified assumptions.

Neo4j is optional read-only knowledge. Missing results do not prove absence. Orbit can compare other sources and retain older evidence without a freshness cutoff. For records without a usable HTTPS link, the UI shows the source and title. No graph writes, schema import or freshness file is needed.

### Limit graph responses to reviewed metadata

A native Neo4j entry can set `graph` to keep only selected scalar fields and directed paths. For example, include these fields inside the server entry along with its URL and authentication settings.

```json
{
  "allowTools": ["search", "get_neighbors"],
  "searchTool": "search",
  "graph": {
    "fields": {
      "Product": ["id", "name"],
      "Store": ["id"]
    },
    "paths": [["Product", "USES", "Store"]]
  }
}
```

For each path, list the source label, edge type and destination label in stored order. Orbit checks both outgoing and incoming reads against that direction. The filter accepts single-label nodes, exact property names and scalar values. Records with missing or multiple labels and unlisted relationships are omitted. The two supported graph tools are `search` and `get_neighbors`. A neighbor call must use a temporary handle issued from a filtered result in this worker. Repeat the search after reconnecting. A limited search or filtered result can hide relevant records. Treat missing results as inconclusive.

Use a dedicated read-only account and enforce label, field and search permissions on the server. Orbit filters responses after retrieval. Search could still match hidden fields on the server. Do not approve identifiers or text fields containing protected values.

Use `pnpm check:knowledge` after installing to validate the local configuration offline, without starting a model or contacting an MCP. It reports only counts and enabled server names. Review the source mappings separately against a current schema. Keep privately populated JSON files outside the distribution or in the ignored configuration paths.

## Optional local demo

```sh
pnpm demo
```

The first launch builds the server automatically. Open [http://127.0.0.1:8080](http://127.0.0.1:8080) and send a message. Switch between `demo-one` and `demo-two` to try separate histories. Use `pnpm demo --port 8090` if 8080 is busy. Stop with Ctrl+C.

This uses the real React route, simulated identities, fixed model replies and local files in `.runtime/demo`. It ignores the enterprise settings, binds only to 127.0.0.1 and does not call SSO, MongoDB, Tachyon or MCP servers. Use test data only.

## Rebuild and test

For an updated ZIP, extract into a fresh folder, review the new `.env.example`, transfer your local settings securely and run `pnpm install --frozen-lockfile` again. Run `pnpm build` after source updates and restart the process. First launch builds only if the server entry is absent. For an explicit build and local test run use the following commands.

```sh
pnpm build
pnpm test
```

The tests cover local package resolution, the editor, startup checks, separation of production and demo routes, streamed replies, cross-account session isolation, MCP permissions and an end-to-end chat with test Tachyon and graph services. They use no live enterprise credentials.
