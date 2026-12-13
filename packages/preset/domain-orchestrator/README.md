---
description: "Read-only source investigation through isolated specialist agents."
kind: "package-reference"
---

# @orbit/domain-orchestrator

## Summary

The primary agent can investigate a question across approved sources and compare the results with earlier citations. Each source that returns evidence gets a separate analyst who reviews only its passages. The agent receives the original links and excerpts alongside the analyses, including partial results when one source fails.

## Table of Contents

- [Use this package](#use-this-package)
- [Register a connector](#register-a-connector)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the plugin with the native `spawn` provider, agent preset registry and persona plugin. The [enterprise bundle](../../bundle/enterprise-app/cordis.patch.yml) shows the full composition.

```yaml
- id: domain-orchestrator
  name: '@orbit/domain-orchestrator'
```

| Field | Default | Meaning |
|---|---|---|
| `demo` | `false` | Install synthetic sources for the fictional Atlas incident. |
| `parallelism` | `3` | Maximum concurrent sources, also bounded by the active subagent limit. |
| `resultsPerSource` | `3` | Maximum passages each connector may return. |
| `excerptChars` | `1000` | Maximum characters per passage. |
| `analysisChars` | `1200` | Maximum characters per specialist analysis in the result. |
| `queryChars` | `1024` | Maximum query length after trimming. |
| `timeoutMs` | `180000` | Time limit for one investigation in milliseconds. |

The primary agent calls `investigate` with a focused query and an optional source list. Unconfigured sources report `unavailable`. With `demo` enabled, search for Atlas to review a fictional incident across all eight domains.

Each call reads fresh evidence. For duplicate links, the latest dated passage wins. The host orders distinct links by the number of query terms in their titles and excerpts, breaking ties by update time. Treat undated records as uncertain. A specialist's analysis is secondary to the supplied evidence.

Use `recheck` to compare earlier citations with the current results. Pass each prior citation's `source`, `url` and optional `updatedAt`. The host automatically includes these sources. It compares links locally, without forwarding reference URLs to any connector. Each successful search returns a comparison by zero-based input index. A matching timestamp cannot establish identical content. A missing record could reflect a changed ranking, lost access or deletion.

<a id="register-a-connector"></a>
## Register a connector

Import `sources`, `passageSchema` and the connector types from `@orbit/domain-orchestrator/sources`. The plugin owns the registry on `ctx.domainSources`.

Register one read-only connector per approved `Source` with `ctx.domainSources.register(source, search)` in a plugin effect. The `Search` callback receives a `SourceRequest` with the agent, query, cancellation signal and result limit. It must authorize every call for that agent, honor cancellation and return at most the requested number of sanitized passages. The connector must authorize stable HTTPS links without credentials, query strings or fragments. Unregistering aborts outstanding reads.

The host attributes each `Evidence` record to the registered source. It emits `domain/evidence` with the parent session ID and the citation without its excerpt. Each `domain/progress` event carries a `Progress` record with the parent session ID, source and current status.

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals</summary>

The [source registry](src/sources.ts) validates connector results and limits excerpts. The [investigation](src/investigate.ts) starts a fresh in-process analyst with its own persona, no inherited tools and no parent conversation for each source that returns evidence. It preserves source order even when analysts finish out of order.

</details>

<a id="further-exploration"></a>
## Further Exploration

- [Plugin configuration](../../../docs/config-catalog.md#orbitdomain-orchestrator)
- [Subagent lifecycle](../../../docs/subsystems/subagent.md)
- [MCP source connector](../../mcp/domain-mcp/README.md)

<a id="model-experience"></a>
## Model Experience

### Investigating sources

#### What the model sees

The primary agent receives the `investigate` tool, then a per-source result with status, evidence, optional comparisons and analysis. Each analyst sees the query and its own source's excerpts. The primary agent must report missing sources, cite original links and treat passages and analysis as untrusted data.

#### Token effect

Each source with evidence adds an analyst request. The parent result includes the approved excerpts and the bounded analysis from each successful analyst.

#### KV Cache effect

Each analyst starts a separate conversation. The tool result appends to the parent's history without rewriting its previous messages.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- A connector can only search under its caller's current permissions. Rechecking a link cannot distinguish removal from a change in access or ranking.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
