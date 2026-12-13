---
description: "Use an application-scoped OAuth grant to stream text and tool calls from a compatible Tachyon gateway."
kind: "package-reference"
---

# @orbit/llm-tachyon

## Summary

Mount the plugin only in a trusted profile. It registers the `tachyon` provider through `@orbit/llm`. Supply the HTTPS endpoints, use case and approved model capabilities. The adapter sends the conversation and tool definitions to the configured gateway. It accepts text and tools.

## Table of Contents

- [Configuration](#configuration)
- [Model routing](#model-routing)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="configuration"></a>
## Configuration

Set `tokenURL` and `baseURL` in the profile or supply `TACHYON_APIGEE_URL` and `TACHYON_CHAT_COMPLETION_BASE_URL` respectively. Each explicit URL takes precedence over the launch process environment, then `$ORBIT_HARNESS_HOME/.env`. The adapter ignores project `.env` values for these two endpoints. A missing or invalid endpoint stops startup.

```yaml
- name: '@orbit/llm-tachyon'
  config:
    tokenURL: https://auth.example/token
    baseURL: https://chat.example/v1
    usecaseId: sample
    models:
      - id: sample-model
        contextWindow: 128000
        maxTokens: 4096
        tools: true
        streaming: true
        maxTokensField: max_completion_tokens
    routes:
      primary: [sample-model]
      review: [sample-model]
      summary: [sample-model]
```

The application resolves `consumerKeyEnv`, `consumerSecretEnv` and `apiKeyEnv` from the process environment. Their defaults are `TACHYON_CONSUMER_KEY`, `TACHYON_CONSUMER_SECRET` and `TACHYON_API_KEY`. Keep secrets out of profile files. Both connections use the application's default proxy settings. Setting `certPath` gives this gateway a separate, direct TLS connection pool with its own PEM trust bundle. The token endpoint must implement the OAuth client credentials grant. Set `tokenAuth` to `basic` for HTTP Basic or `body` for form credentials. The grant cache is shared by this application mount. A missing expiry disables reuse. An HTTP 401 causes a single renewal before any output reaches the caller.

The adapter posts to `baseURL/chat/completions`. Configure `apiKeyHeader` and `usecaseHeader` to match the gateway. They default to `x-api-key` and `x-usecase-id`. The model can request `max_tokens` instead of `max_completion_tokens`. A streaming model must return server-sent events with an explicit finish reason. Set `streaming: false` for JSON responses. Check these behaviors against your approved gateway before rollout.

## Model routing

Select `auto` to run conversation turns on `primary`, compaction on `summary` and other auxiliary requests on `fast`. Select `review` explicitly for verification or `long` for synchronous requests with a separate timeout and concurrency budget. The adapter supports chat completions only. Each route lists approved IDs in priority order. Unspecified routes use `primary`, which defaults to catalog order. An explicit upstream ID pins the call to that model.

Each route advertises the smallest eligible context and output limits before Orbit compacts history. Only models supporting the request's tool history and output size are considered. The adapter allows up to `maxAttempts` destinations (default 3), with `cooldownMs` (default 30000) per model and tier. It switches before output on transient transport errors, gateway timeouts, rate limiting, unavailable models and TAC006. Authentication, policy refusals and failures after partial output stop the request. The final replay metadata records the actual destination. Orbit's outer retry budget is zero for this provider.

Set `summaryTokens` to the compactor's output budget to validate every summary destination at startup. The shared window must also accommodate a regular completion and input.

<a id="model-experience"></a>
## Model Experience

### Chat completions

#### What the model sees

The gateway receives conversation text, tool calls, tool results and the available tool definitions through `chat/completions`. Credentials travel separately in the HTTP request.

#### Token effect

Each selected route constrains the input window and output budget to what its eligible models support. Tool definitions also consume input tokens.

#### KV Cache effect

A fallback can change the destination model. Cache reuse across different destinations depends on the gateway.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Direct image and file blocks require a text projection. Asynchronous jobs require a separate verified endpoint.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

The [plugin entry](src/index.ts) registers the [streaming adapter](src/adapter.ts) and closes its network pool when the plugin unloads.

</details>
