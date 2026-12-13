---
description: "The restricted enterprise assistant profile and its model-facing capabilities."
kind: "package-bundle"
---

# @orbit/enterprise-app

The enterprise assistant loads a dedicated set of plugins. It exposes no shell, local file tools, arbitrary code execution, or runtime plugin installation. The model has no ambient workspace context. The explicit demo mode uses a fixed response and makes no inference request.

The profile keeps recent messages and summarizes earlier conversation history. Its tool-result pruner reduces large responses before summarization.
