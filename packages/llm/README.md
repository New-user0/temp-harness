---
description: "The LLM capability group: a provider-neutral model-call service, the Hosted and pi-ai provider adapters, request-retry execution, and replay-aware token measurement."
kind: "package-group"
---

# llm/ — LLM capability family

## Summary

The llm group provides the harness's model-call capability: one provider-neutral service through which any composition streams requests to a model provider, plus adapters, provider-specific request metadata, retry execution, and measurement. The core `llm` package defines the message, content-block, and stream-chunk vocabulary every plugin and the session log use; provider adapters translate a provider's wire format into that vocabulary; Hosted request-extension plugins contribute lifecycle-owned metadata outside model input; `llm-retry` re-runs failed requests at durable agent-step boundaries; and `token-meter` measures request and context pressure from the durable log. This page maps the group; each package README owns its per-package contract.

## Table of Contents

- [Packages](#packages)
- [Related documentation](#related-documentation)
- [Dev Note](#dev-note)

-----

<a id="packages"></a>
## Packages

| Package | Role | ctx key |
|---|---|---|
| [`llm/`](llm/README.md) | Streams one model call through a registered provider adapter and shares the harness message, block, and chunk vocabulary | `ctx.llm` |
| [`llm-hosted/`](llm-hosted/README.md) | Shared Messages protocol, request configuration, and model capabilities | — |
| [`llm-hosted-api-key/`](llm-hosted-api-key/README.md) | API-key authentication and discovery for the official route | `ctx.llm` |
| [`llm-hosted-account/`](llm-hosted-account/README.md) | Account-token authentication, invalidation, and discovery | `ctx.llm` |
| [`llm-mock/`](llm-mock/README.md) | Provides fixed replies for offline demos and previews | Registers an adapter on `ctx.llm` |
| [`llm-pi-ai/`](llm-pi-ai/README.md) | Serves configured provider routes through pi-ai catalogs and wire protocols, including hand-declared gateways | registers on `ctx.llm` |
| [`hosted-llm-api-extensions/`](hosted-llm-api-extensions/README.md) | Registers lifecycle-owned top-level fields and `x-orbit-harness-` headers on official Hosted requests | `ctx.hostedLlmApiExtensions` |
| [`plugin-package-inventory-hosted/`](plugin-package-inventory-hosted/README.md) | Contributes the active Loader package inventory to official Hosted requests | contributes `orbit_plugin_packages` |
| [`llm-retry/`](llm-retry/README.md) | Retries failed model requests under each provider's policy at durable agent-step boundaries | listens to `agent/request-error` |
| [`token-meter/`](token-meter/README.md) | Measures request and context pressure from the durable session log with a fixed heuristic | `ctx.tokenMeter` |

-----

<a id="related-documentation"></a>
## Related documentation

- [LLM streaming subsystem](../../docs/subsystems/llm-streaming.md) — the message and block types, the assembled model request, the `StreamChunk` protocol, and the adapter contract.
- [Token meter subsystem](../../docs/subsystems/token-meter.md) — the measurement semantics behind `ctx.tokenMeter`.
- [Twin LLM adapters](../../.agents/notes/implemented/architecture/2026-06-13-twin-llm-adapters.md) — why the Hosted route ships two structurally different adapters.
- [Routed model context](../../.agents/notes/implemented/architecture/2026-07-20-routed-model-context-and-compaction-policy.md) — how the loop routes model requests and compacts context.

<a id="dev-note"></a>
## Dev Note

None.
