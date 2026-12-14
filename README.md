# Orbit Enterprise

Run the multi-user assistant behind an existing SSO portal. The ZIP contains the portal server, the React route, isolated session workers, Tachyon routing, MongoDB persistence, conversation compaction and read-only MCP tools. You can install and run it from an extracted ZIP without Git.

## Install from the ZIP

1. Extract the entire ZIP to a short, writable path. On Windows, use **Extract All** and rename the folder containing `package.json` to `D:\Orbit`, or choose another location. Keep the hidden files, especially `.env.example`. Leave `workspace` and `packages` together with the root lockfile.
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

The [worker configuration](workspace/packages/bundle/enterprise-app/cordis.patch.yml) loads the orchestrator and specialists. General chat works with all MCP blocks commented out. Neo4j supplies read-only internal knowledge. MongoDB DDA is a separate read-only source from Orbit's conversation database.

1. Start with one block in `.env.example`. Supported names are `NEO4J`, `CONFLUENCE`, `GITHUB`, `AUTOSYS`, `JIRA`, `ERWIN`, `GCP` and `MONGODB_DDA`.
2. For each source set `ORBIT_MCP_<NAME>_URL` to the HTTPS Streamable HTTP endpoint, `_TOOL` to the exact read tool, and `_TOKEN` to a raw bearer token with read-only permissions. Expose only content authorized for all accounts in that block.
3. Run `pnpm user-key` with the configured identity endpoint. Enter the verified case-sensitive `cssamaccountname`. Put the resulting keys in `ORBIT_MCP_<NAME>_USERS` as a comma-separated list. Changing the identity endpoint or account spelling changes the key.
4. Run `pnpm check:env` and restart. Test one authorized account and one account without access.

The tool must advertise `readOnlyHint: true`, accept `{ query, limit }` and return `structuredContent.items`. Each item needs a title, an HTTPS URL without credentials, query or fragment, and an excerpt. Include an ISO timestamp with time zone in `updatedAt` when available.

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

The tests cover local package resolution, the editor, startup checks, separation of production and demo routes, streamed replies and cross-account session isolation. They use no live enterprise credentials.
