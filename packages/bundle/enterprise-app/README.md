---
description: "The restricted enterprise assistant profile and its model-facing capabilities."
kind: "package-bundle"
---

# @orbit/enterprise-app

## Summary

The enterprise assistant loads a dedicated set of plugins. It exposes no shell, local file tools, arbitrary code execution, or runtime plugin installation. The model has no ambient workspace context. The explicit demo mode uses a fixed response and makes no inference request.

## Table of Contents

- [Conversation history](#conversation-history)
- [Investigations](#investigations)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="conversation-history"></a>
## Conversation history

The profile keeps recent messages and summarizes earlier conversation history. Its tool-result pruner reduces large responses before summarization.

The worker processes one request at a time. A cancellation can interrupt the current turn, including while the worker is waiting for the agent to become idle.

Employee sessions, domain records and saved tool output share a MongoDB connection scoped to the verified account. Only the loopback demo uses local JSONL storage.

Automatic compaction uses the summary route. The threshold and recent-history retention ratios default to 0.8 and 0.16. The summary and its reserved space default to 2,048 tokens. Full messages remain available in stored history.

## Investigations

The primary assistant can investigate selected internal sources. Source specialists receive only approved excerpts. The portal receives progress and source links, and inline evidence in saved tool results restores links on reopen.

Each HTTPS source requires an explicit endpoint, reviewed read tool, credential and user allowlist. Disabled or inaccessible sources cannot supply evidence. Neo4j provides existing knowledge through the same read-only search interface.

<a id="model-experience"></a>
## Model Experience

### Conversation and evidence

#### What the model sees

The assistant can call `investigate` to compare internal evidence, cite original sources and report uncertainty. The [domain orchestrator](../../preset/domain-orchestrator/README.md#model-experience) controls what each source specialist receives.

#### Token effect

Each question and retrieved excerpt contributes tokens. Pruning bounds long tool results and compaction replaces older messages with a summary in subsequent requests.

#### KV Cache effect

Compaction changes the history sent to the model. A provider may need to recompute the cached prefix from the first changed message.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Searches are restricted to configured read-only sources available to the verified employee. The demo uses synthetic results.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
