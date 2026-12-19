# Set up Orbit from the enterprise-only1 ZIP

Start here for **real local chat with Tachyon**. Work through sections 1 to 7 in order on a trusted Windows machine. You can run this without Git, the Excel application, portal sign-in, MongoDB, a cluster or a second ZIP. The first chat needs only Tachyon. The included discovery profile also enables one local Neo4j MCP server for knowledge questions.

Keep credentials, CA files, working configuration and conversations private. Use only an approved gateway for the included internal terminology and retrieved records.

## 1. Extract the branch and install Node packages

1. On GitHub select `enterprise-only1`, then **Code** and **Download ZIP**. Extract the whole folder to a short writable location. The examples use `D:\Orbit` for the folder containing `package.json`, `pnpm-lock.yaml`, `.env.local.example`, `workspace` and `packages`.
2. Install Node.js **24.22.3** with npm. Configure your approved npm registry and authentication in your user settings. Connect to the required internal network.
3. Open PowerShell in that folder. Skip the global install if pnpm **11.28.4** is already available.

```powershell
Set-Location D:\Orbit
node --version
npm config get registry
npm install --global pnpm@11.28.4
pnpm --version
pnpm install --frozen-lockfile
```

Keep build dependencies installed. The ZIP includes local packages under `packages/`. If Artifactory returns a required package error, record the package name and exact version and check the registry with your administrator. Keep the lockfile intact.

On Linux or macOS use a C compiler and the Node development headers for the native build. Linux with musl also needs `musl-gcc`.

## 2. Prepare access for the native Tachyon plugin

Orbit includes `@orbit/llm-tachyon` in the Node workspace. The application loads it automatically for local and portal chat. No Python installation, external Tachyon library, separate service or extra package download is required for this plugin.

Before editing settings, have the two approved HTTPS endpoints, application consumer key and secret, gateway API key, use case ID and CA bundle (Base64 or a PEM file) ready. Confirm the account's model permissions. Section 4 lists the exact variable names. You can use the same approved values as the Excel project without running Excel.

**Upgrading an existing download** — use a fresh directory, keep your working credentials private and remove the old `TACHYON_TRANSPORT`, `TACHYON_TOKEN_AUTH` and `ORBIT_TACHYON_PYTHON` settings. Existing model and MCP JSON files still work. Review the profile and model limits if you bring over an older file.

## 3. Create the working settings

```powershell
pnpm setup:local
pnpm check:knowledge
```

The setup command preserves existing files. A fresh download should report **neo4j**, **33 labels** and **61 directed paths**. This is an offline configuration check. It says nothing about whether a record exists in the graph.

| File created | What to do before testing |
| --- | --- |
| `.env.local` | Enter the Tachyon settings in section 4. Keep `ORBIT_PORT=8090` and `ORBIT_CONFIG_DIR=config/local`. |
| `config/local/models.json` | Check the supplied model IDs against your use case in section 5. |
| `config/local/mcp.json` | Verify the Neo4j URL and allowed tools. For chat alone set `mcpServers.neo4j.enabled` to `false`. |
| `config/local/knowledge.json` | Review the glossary and evidence rules that may accompany model requests. |

For an older download, start in a fresh directory and selectively transfer your working settings. Re-running setup keeps older files, including any placeholder models. Process variables override the file. Check for a previously set `ORBIT_CONFIG_DIR` or `ORBIT_LOCAL_ENV_FILE` before troubleshooting.

## 4. Supply the same approved Tachyon inputs as Excel

Keep `TACHYON_USE_API_GATEWAY=true`. Orbit sends the consumer pair to Apigee using HTTP Basic authentication and a `grant_type=client_credentials` form. It keeps the resulting access token in the worker's memory and sends a bearer token, API key and use case ID to the model endpoint. You do not need to supply an access token.

Use the values already approved for your use case. Enter each value once in `.env.local` or inject it through the process environment. The Excel names in the second column also work. Use one naming convention per setting. Quote values containing spaces or a `#`.

| Orbit setting | Excel equivalent | Value |
| --- | --- | --- |
| `TACHYON_APIGEE_URL` | `DDA_TACHYON__APIGEE_URL` | Full HTTPS gateway token endpoint |
| `TACHYON_CHAT_COMPLETION_BASE_URL` | `DDA_TACHYON__CHAT_COMPLETION_BASE_URL` | HTTPS OpenAI-compatible base, for example a path ending in `/tachyon-generation/v1/openai/v1`. Omit `/chat/completions`. |
| `TACHYON_CONSUMER_KEY` | `DDA_TACHYON__CONSUMER_KEY` | Application consumer key |
| `TACHYON_CONSUMER_SECRET` | `DDA_TACHYON__CONSUMER_SECRET` | Matching consumer secret |
| `TACHYON_API_KEY` | `DDA_TACHYON__API_KEY` | Gateway API key |
| `TACHYON_USECASE_ID` | `DDA_TACHYON__USECASE_ID` | Registered use case ID |
| `TACHYON_CERT_PATH` | `DDA_TACHYON__CERT_PATH` | Path to the mounted CA bundle or the destination PEM file Orbit should create |
| `TACHYON_CERT_B64` | `DDA_TACHYON__CERT_B64` | Optional Base64 of the PEM CA bundle. Supply the path above when using this value. |

### Certificate setup

**If you receive Base64**, set both values in your private environment. Replace the placeholder with the Base64 of the complete PEM file, including its certificate markers. Do not include a private key.

```dotenv
TACHYON_CERT_PATH=.runtime/certs/tachyon-ca.pem
TACHYON_CERT_B64=<your-base64-encoded-CA-bundle>
```

The equivalent Excel variables are `DDA_TACHYON__CERT_PATH` and `DDA_TACHYON__CERT_B64`. A raw PEM bundle also works in the inline field. Use a dedicated writable destination. Relative paths resolve from the directory you run Orbit in. For portal deployments use an absolute writable path.

`pnpm check:local`, `pnpm check:env` and startup validate the bundle, create missing directories and write the PEM file before opening a gateway connection. An unchanged file keeps its timestamp. A changed CA replaces the old bundle after validation. Restart Orbit to load a rotated CA.

**If you already have a mounted PEM file**, set only `TACHYON_CERT_PATH` to that file and leave the Base64 field unset. Orbit reads the existing file without writing to it.

### Optional gateway settings

For long jobs only, `TACHYON_SUBMISSION_BASE_URL` (or `DDA_TACHYON__SUBMISSION_BASE_URL`) enables queued submissions and status polling. Use the approved HTTPS URL with its trailing slash. Leave it unset for ordinary chat.

| Variable | When to change it |
| --- | --- |
| `TACHYON_CLIENT_ID` | Use the approved Orbit client ID if the gateway requires a registered identifier. The default is `orbit-<usecase-id>_node`. The plugin reports its own client type and version. |
| `TACHYON_APIGEE_TIMEOUT` | Token request timeout in seconds, default 60. |
| `TACHYON_APIGEE_REFRESH_AHEAD` | Refresh window in seconds, default 300. Shorter grants use a smaller window. A missing or invalid lifetime defaults to 2700 seconds. |

When the optional submission URL is set, long jobs poll every five seconds for up to 800 seconds within the long request deadline. If the job state becomes unknown, check its status before submitting the work again.

Copy only the necessary values. Keep upstream source credentials on the MCP servers. Do not copy the whole Excel environment into Orbit.

## 5. Check model access and fallback order

The supplied `models.json` uses the Excel project's default primary and fast selections. Keep the defaults only if your use case permits them. The supplied file requests complete messages. Set `streaming` to `true` only for models that support server-sent events. Queued jobs always use complete messages.

| Model ID | Context limit | Output limit | Order in Orbit |
| --- | ---: | ---: | --- |
| `claude-opus-4-5@20251101` | 200000 | 64000 | Primary 1 |
| `claude-4-5-sonnet@20250929` | 200000 | 64000 | Primary 2, fast 2 |
| `grok-4.3` | 1000000 | 128000 | Primary 3, long 1 |
| `claude-haiku-4-5@20251001` | 200000 | 64000 | Fast 1 |
| `gemini-2.5-flash` | 1048576 | 65536 | Fast 3, long 2 |

Interactive chat normally uses primary. Review mirrors primary. Compaction uses the summary route, which mirrors fast. Long orders candidates by output limit. All five defaults use `max_tokens`. These limits describe a model's capacity. The route uses the smallest safe budget across its eligible models.

- Orbit tries **at most two models per call**, including the first. A third candidate can be used when another model is cooling down or ineligible. Eligible timeouts, rate limits, connection failures and temporary gateway errors such as `TAC006` can trigger fallback before any output. Authentication failures and refusals stop the call.
- For restricted access, remove unavailable entries from both `models` and every affected route. With just one approved tool-capable model, keep its one entry and remove the entire `routes` property. Restart after changes.
- To reuse Excel model overrides, set `DDA_LLM__PRIMARY_MODEL` and `DDA_LLM__FAST_MODEL` with optional `DDA_LLM__PRIMARY_FALLBACK_MODELS` and `DDA_LLM__FAST_FALLBACK_MODELS` as JSON arrays. For example, use `DDA_LLM__PRIMARY_FALLBACK_MODELS='["claude-4-5-sonnet@20250929"]'`. The same pattern supports `REVIEW`. A supplied model without a fallback array has no fallbacks. Orbit checks `models.json` first for limits, then `config/model-capabilities.json`. The catalog does not grant access.
- Explicit `ORBIT_TACHYON_MODELS` or `ORBIT_TACHYON_ROUTES` JSON values switch off Excel model selection and override their corresponding file fields. Leave both unset when using the supplied routes.
- Defaults are 120 seconds for primary, 30 for fast and summary, 900 for long, temperature 0.3 and four concurrent ordinary requests per worker. Long requests have a separate limit of two. Optional Excel overrides include `DDA_LLM__PRIMARY_TIMEOUT_S`, `DDA_LLM__FAST_TIMEOUT_S`, `DDA_LLM__TEMPERATURE`, `DDA_LLM__MAX_CONCURRENT` and `DDA_LLM__MAX_MODELS_PER_CALL`.

## 6. Verify each layer before testing

**Offline checks** use local files and test doubles. Run from the root and stop on the first failure.

```powershell
pnpm check:local
pnpm build
pnpm test
```

Expect the local settings check to pass with five models and `neo4j` for the unchanged configuration. It validates the CA bundle, endpoints, model limits and routes. The tests use a simulated HTTP gateway and graph service. A passing test suite cannot confirm live gateway access.

**Live model check** sends a short synthetic prompt to the first primary model. It uses your application credentials and can consume quota. It sends no graph data or tools.

```powershell
pnpm check:tachyon
```

Expect the model ID and `returned a completion`. If needed, run `pnpm check:tachyon --all` for one request per configured model. It stops on authentication failure. Success verifies text generation. Check tool calling separately during the graph test.

**Live MCP discovery** is optional for general chat. For knowledge testing start your existing Neo4j MCP separately with a read-only database role, `NEO4J_MCP_READ_ONLY=true` and server-side label and field restrictions. Verify the Streamable HTTP path in `config/local/mcp.json`. The profile uses `http://127.0.0.1:8101/mcp`.

```powershell
pnpm check:mcp
```

Expect only `search` and `get_neighbors` for Neo4j. This lists approved tools without invoking them. If your server needs a token, put `"headers": {"Authorization": "Bearer ${credential:NEO4J_MCP_TOKEN}"}` inside its entry and set `NEO4J_MCP_TOKEN` in `.env.local`. Keep the existing graph field and path restrictions.

## 7. Start the app and run the first checks

```powershell
pnpm local
```

Open **http://127.0.0.1:8090/**. Keep the listener on loopback. Use `pnpm local --port 8091` if needed. Stop with Ctrl+C. Local mode uses the real model and saves conversations under `.runtime/local`. Use `ORBIT_LOCAL_HOME` to keep history in a separate private folder across upgrades. The optional `pnpm demo` command uses simulated replies.

1. Ask a general question, reopen the conversation and verify that the answer and follow-up are visible.
2. Ask for a known read-only graph fact. Check the cited identifier, relationship direction and evidence against a record you can independently verify.
3. Ask "Help me understand the business impact of a data quality control failure for a policy named Control1234." Use an approved test identifier when available. Expect a precise policy and environment match or a request for clarification. Verify any rule, table, report and responsible team cited. A possible dependency alone does not establish an incident, a Tier-1 classification or a failure count.
4. Try an unknown identifier and a record with an old timestamp. Orbit should explain missing evidence, distinguish potential impact from confirmed status and keep older evidence when it is still the latest known update. It should flag conflicting sources and avoid claiming live status from an unavailable system.

The [review notes](profiles/local/Review.md) and [additional test cases](profiles/local/Acceptance.md) are optional references after setup.

### If a check fails

| Symptom | Next check |
| --- | --- |
| Plugin missing | Run `pnpm install --frozen-lockfile` and `pnpm build` from the extracted root. |
| Certificate failure | When using Base64, check both variables and write access to the destination. For a read-only mount, unset both Base64 aliases and verify that the path points to the readable bundle. |
| `AUTH` | Verify the consumer pair, API key, use case ID, URLs, client registration and model access together. Do not paste credentials or gateway responses into logs. |
| `TIMEOUT` or `TRANSPORT` | Check internal network access, proxy settings and the model endpoint. |
| Missing MCP tools | Check the listener, exact path, local token and server permissions. Disable unavailable entries until they are ready. |
| Old models or settings | Check environment overrides and files kept by setup. Restart Orbit after changes. |

## Optional sources after Neo4j

| Source | Profile state | What must be checked before use |
| --- | --- | --- |
| Neo4j | Enabled locally on 8101 | Verify the server's own privileges and the exact path. Only projected search and neighbors are allowed. No Cypher or graph writes. |
| Confluence and GitHub | Disabled on 8102 and 8104 | These local servers reportedly use personal tokens. Verify caller visibility and ensure writes stay disabled. For local single-user testing, enable only the entry you have reviewed. Keep upstream tokens on that MCP. |
| Jira | Disabled on 8103 | Replace `REPLACE` with the approved project key. Verify its service identity and read scope. Search is project-constrained. |
| Erwin | Disabled on 8080 | The intake and Mongo notes differ on direct availability. Verify the listener, enabled operations and token scope. Use ERWIN_MCP_TOKEN for a caller token accepted by ERWIN_MCP_AUTH_TOKENS. Keep the upstream API key on the server. Disable the generic erwin_call operation on the server. |
| AutoSys | No connection added | Port 8105 was supplied. The exact approved status tool name and schemas were missing. Keep AUTOSYS_MCP_READ_ONLY=true and block event operations. Supply sanitized read tool schemas and no-match and error examples. No live status claim yet. |
| CAMP MongoDB | No connection added | The current Orbit adapter name would be mongodb. Confirm the HTTP endpoint, approved collection, equality field and permitted properties. The source is staging and curated metadata that feeds Neo4j. Correlated copies do not count as independent confirmation. |
| DDA MongoDB | No connection added | Separate data, server instance and scope. Keep mongodb-dda separate. The intake says both Mongo servers allow writes. Set MDB_MCP_READ_ONLY=true and use read-only database roles before testing. Exclude test, backup, user-session, audit and agent configuration collections. Require server-side field projection. |
| Acceldata, ServiceNow, Airflow, GCP Dataplex and SharePoint | No direct server supplied | Do not treat a copy as live status or as a verified violation count. |

Each server owns its underlying system credentials. Orbit resolves only the configured MCP transport credential, when needed. A shared identity does not enforce each user's upstream record permissions. Use a separate HTTPS configuration with allowed users for shared deployment. Verify every shared identity and permitted dataset before enabling it.

## Optional shared portal setup

Skip this section when testing on your machine. For a shared server complete sections 1 and 2, then use a separate environment and configuration directory. The portal handles sign-in. MongoDB stores conversations separately from any read-only knowledge sources.

Create these files once in a fresh extraction. Do not overwrite existing settings.

```powershell
Copy-Item .env.example .env
Copy-Item config/models.example.json config/models.json
```

Use section 4 for the native plugin settings, replacing example URLs in `.env`, and section 5 for model access in `config/models.json`. Keep `ORBIT_CONFIG_DIR` set to `config` or unset. Inject managed settings into the server process when available. Supply the portal and MongoDB values below. The MongoDB probe is optional.

```powershell
pnpm build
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
| Tachyon plugin and routes | Use the settings in sections 4 and 5. Keep the gateway credentials in the service environment. |

The assistant selects Tachyon automatically. End users sign in through the portal and do not enter model credentials. Eligible failures can move a request to another model before a reply has streamed.

### Optional settings

| Variables | Purpose and defaults |
| --- | --- |
| `ORBIT_HOST`, `ORBIT_PORT` | Listener address and port. Defaults are `127.0.0.1` and `8080`. CLI options take precedence, for example `pnpm start --host 0.0.0.0 --port 8080` behind your trusted proxy. |
| `NODE_EXTRA_CA_CERTS` | Optional additional Node trust roots. Set in the process environment before launching Node. |
| `ORBIT_HARNESS_HOME` | Set in the process environment before launch to select a dedicated writable directory for profiles and per-account runtime files. Defaults to `~/.orbit-harness`. Use a separate home for each environment. |
| `ORBIT_DOMAIN_PARALLELISM` | Concurrent domain specialists, default 3 and maximum 8. |
| `ORBIT_SUMMARY_TOKENS`, `ORBIT_COMPACT_THRESHOLD`, `ORBIT_COMPACT_RETAIN` | Long conversations compact automatically. Defaults are a 2048-token summary, threshold 0.8 and retention ratio 0.16. Make sure the summary route supports the budget. |
| `ORBIT_MAX_CONNECTIONS`, `ORBIT_MAX_FRAME_BYTES` | Concurrent portal connections and maximum incoming frame size, default 16 and 131072 bytes. |
| `ORBIT_AUTH_TIMEOUT_MS`, `ORBIT_AUTH_REFRESH_MS`, `ORBIT_IDLE_MS` | Authentication timeout, identity revalidation interval and idle timeout in milliseconds. Defaults are 10000, 60000 and 900000. |

Leave `ORBIT_ENTERPRISE_DEMO` and `ORBIT_ENTERPRISE_USER_KEY` unset. The launcher and authenticated worker manage those values. Never commit `.env`, gateway secrets, portal tokens, database credentials or private certificates.

### Connect the existing portal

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

### Enable read-only domain agents

General chat runs with zero MCP servers. Start one existing Streamable HTTP server at a time. Store its upstream credentials on that server. Orbit uses one bearer credential reference per configured domain when needed. All agents share the same connection policy. Keep actual tokens out of JSON and prompts.

For portal mode, copy `config/mcp.example.json` to `config/mcp.json`, then configure the approved endpoints, permissions and allowed tools. Keep the bundled loopback profile separate from the portal.

For a protected endpoint add `"headers": {"Authorization": "Bearer ${credential:NEO4J_MCP_TOKEN}"}` inside the Neo4j entry and supply the raw token in the server environment or your private environment file. Each domain uses its own uppercase name with hyphens replaced by underscores followed by `_MCP_TOKEN`. No literal tokens, query strings, redirects or caller-supplied hosts are accepted. HTTP is limited to local loopback. For other hosts use HTTPS and a token.

| Source | Default investigation | Settings and permissions |
| --- | --- | --- |
| `neo4j` | Search graph knowledge by term | Use a read-only database role and enable the server's `NEO4J_MCP_READ_ONLY` setting. Enable schema and neighbor lookups only where permitted. |
| `confluence` | Search and fetch pages | Restrict page visibility on the server. |
| `github` | Search code | Restrict the server to approved repositories. The repository search tool is optional. |
| `jira` | Search within a project | Replace `projectKey`. Orbit builds the search and checks issue prefixes. |
| `erwin` | Find systems | Provide an accepted bearer token when the server requires one. Enable additional lineage tools only as needed. |
| `mongodb` | Exact match on one field | Replace `collection` and `matchField`. Use a read-only database identity and enable `MDB_MCP_READ_ONLY` on the server. This source is separate from `mongodb-dda` and Orbit history. |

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
