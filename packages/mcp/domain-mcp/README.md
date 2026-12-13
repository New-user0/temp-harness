---
description: "Read-only domain searches through an approved HTTPS MCP tool."
kind: "package-reference"
---

# @orbit/domain-mcp

## Summary

Each plugin instance registers one source with `@orbit/domain-orchestrator` in a worker dedicated to one authenticated user. No source connects by default. The connector exposes no MCP tools or instructions directly to agents.

## Table of Contents

- [Access](#access)
- [Evidence](#evidence)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="access"></a>
## Access

`source` selects an orchestrator domain. `endpoint` is a fixed HTTPS URL without credentials, query or fragment. Redirects are disabled. `tool` names one reviewed search tool. The server must mark it read-only without declaring destructive behavior. The service account must have read-only access to data approved for every allowed user.

`tokenEnv` and `allowedUsersEnv` name environment variables containing a bearer token and a comma-separated list of lowercase SHA-256 worker keys. `userKeyEnv` defaults to `ORBIT_ENTERPRISE_USER_KEY` and identifies the trusted worker identity variable. Each search checks the current key against the allowlist and rejects child agents. Missing or malformed credentials and policy deny access.

## Evidence

The tool accepts `query` and `limit` and returns `structuredContent.items`. Each passage has a title, a stable HTTPS URL, an excerpt and an optional ISO timestamp with offset in `updatedAt`. Invalid or excessive results fail the entire search. `maxResponseBytes` limits each decoded response to 1 MiB by default. Cancellation or plugin disposal interrupts active reads.

The connector sends the bearer token only to the configured endpoint and refuses redirects. When the server opens an MCP session, the connector requests its termination after the search, including after a server refusal. Cancellation stops further HTTP requests. The local client closes in either case.

<a id="model-experience"></a>
## Model Experience

### Search evidence

#### What the model sees

The [investigation tool](../../preset/domain-orchestrator/README.md#model-experience) passes approved excerpts and citations to the model. The connector keeps the MCP server’s tool definitions, instructions and `tokenEnv` value out of the request.

#### Token effect

Only selected passages enter the analysis. The `maxResponseBytes` limit applies to transport data before the orchestrator limits passage length.

#### KV Cache effect

A new search can produce different evidence. It adds a new result and leaves earlier messages intact.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Read-only annotations describe the tool. The service account must independently restrict access to approved data.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
