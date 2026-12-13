---
description: "The restricted enterprise assistant profile and its model-facing capabilities."
kind: "package-bundle"
---

# @orbit/enterprise-app

The enterprise assistant loads a dedicated set of plugins. It exposes no shell, local file tools, arbitrary code execution, or runtime plugin installation. The model has no ambient workspace context. The explicit demo mode uses a fixed response and makes no inference request.

The profile keeps recent messages and summarizes earlier conversation history. Its tool-result pruner reduces large responses before summarization.

Employee sessions, domain records and saved tool output share a MongoDB connection scoped to the verified account. Only the loopback demo uses local JSONL storage.

Automatic compaction uses the summary route. The threshold and recent-history retention ratios default to 0.8 and 0.16. The summary and its reserved space default to 2,048 tokens. Full messages remain available in stored history.

The primary assistant can investigate selected internal sources. Source specialists receive only approved excerpts. The portal receives progress and source links, and inline evidence in saved tool results restores links on reopen.

Each HTTPS source requires an explicit endpoint, reviewed read tool, credential and user allowlist. Disabled or inaccessible sources cannot supply evidence. Neo4j provides existing knowledge through the same read-only search interface.
