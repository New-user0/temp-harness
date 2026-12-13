---
description: "Use an application-scoped OAuth grant to stream text and tool calls from a compatible Tachyon gateway."
kind: "package-reference"
---

# @orbit/llm-tachyon

Mount the plugin only in a trusted profile. It registers the `tachyon` provider through `@orbit/llm`. The profile supplies the HTTPS token URL, chat base URL, use case and approved model capabilities. The adapter sends the conversation and tool definitions to that configured gateway. It accepts text and tools. Direct file and image blocks require a text projection.

## Configuration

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

The application resolves `consumerKeyEnv`, `consumerSecretEnv` and `apiKeyEnv` from the process environment. Their defaults are `TACHYON_CONSUMER_KEY`, `TACHYON_CONSUMER_SECRET` and `TACHYON_API_KEY`. Keep secrets out of profile files. An optional `certPath` supplies a PEM trust bundle for both connections. The token endpoint must implement the OAuth client credentials grant. Set `tokenAuth` to `basic` for HTTP Basic or `body` for form credentials. The grant cache is shared by this application mount. A missing expiry disables reuse. An HTTP 401 causes a single renewal before any output reaches the caller.

The adapter posts to `baseURL/chat/completions`. Configure `apiKeyHeader` and `usecaseHeader` to match the gateway. They default to `x-api-key` and `x-usecase-id`. The model can request `max_tokens` instead of `max_completion_tokens`. A streaming model must return server-sent events with an explicit finish reason. Set `streaming: false` for JSON responses. Check these behaviors against your approved gateway before rollout.

## Model routing

Select `auto` to run conversation turns on `primary`, compaction on `summary` and other auxiliary requests on `fast`. Select `review` explicitly for verification or `long` for synchronous requests with a separate timeout and concurrency budget. The adapter supports chat completions only. Async job submission needs a separate verified endpoint. Each route lists approved IDs in priority order. Unspecified routes use `primary`, which defaults to catalog order. An explicit upstream ID pins the call to that model.

Each route advertises the smallest eligible context and output limits before Orbit compacts history. Only models supporting the request's tool history and output size are considered. The adapter allows up to `maxAttempts` destinations (default 3), with `cooldownMs` (default 30000) per model and tier. It switches before output on transient transport errors, gateway timeouts, rate limiting, unavailable models and TAC006. Authentication, policy refusals and failures after partial output stop the request. The final replay metadata records the actual destination. Orbit's outer retry budget is zero for this provider.

Set `summaryTokens` to the compactor's output budget to validate every summary destination at startup. The shared window must also accommodate a regular completion and input.
