---
description: "Read-only source investigation through isolated specialist agents."
kind: "package-reference"
---

# @orbit/domain-orchestrator

The primary agent calls `investigate` with a focused query and optional source list. The host queries each selected connector under the caller's identity. Each source that returns evidence receives a fresh in-process analyst with its own persona, no inherited tools and no parent conversation. Analysts review only their assigned passages. The parent tool result retains the approved excerpts, citations and analysis, including partial results when a source fails. The model must report missing sources and cite original links.

Each call reads fresh evidence. For duplicate links, the latest dated passage wins. The host orders distinct links by the number of query terms in their titles and excerpts, breaking ties by update time. Treat undated records as uncertain. A specialist's analysis is secondary to the supplied evidence.

Use `recheck` to compare earlier citations with the current results. Pass each prior citation's `source`, `url` and optional `updatedAt`. The host automatically includes these sources. It compares links locally, without forwarding reference URLs to any connector. Each successful search returns a comparison by zero-based input index. A matching timestamp cannot establish identical content. A missing record could reflect a changed ranking, lost access or deletion.

Register a read-only connector with `ctx.domainSources.register(source, search)` in a plugin effect. The search callback must authorize every call for the supplied agent, honor cancellation and return at most the requested number of safe passages. The callback owns content sanitization and link authorization. Links must be stable HTTPS URLs without credentials, query strings or fragments. The source ID comes from the registration. Unregistering aborts outstanding reads. The host emits `domain/progress` and `domain/evidence` for the parent session.

The plugin expects the native `spawn` provider, agent preset registry and persona plugin. The smaller of `parallelism` and the subagent limit bounds concurrent work. Configure `resultsPerSource`, `excerptChars`, `analysisChars`, `queryChars` and `timeoutMs` to fit the model and source budgets. Unconfigured sources report `unavailable`. Only explicit `demo` mode installs synthetic sources. Search for Atlas to review a fictional incident across all eight domains.
