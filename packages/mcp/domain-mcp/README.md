---
description: "Read-only domain searches through an approved HTTPS MCP tool."
kind: "package-reference"
---

# @orbit/domain-mcp

English | [中文](README.zh.md)

## Summary

Each plugin instance registers one source with `@orbit/domain-orchestrator` in a worker dedicated to one authenticated user. No source connects by default. The connector exposes no MCP tools or instructions directly to agents.

## Access

`source` selects an orchestrator domain. `endpoint` is a fixed HTTPS URL without credentials, query or fragment. Redirects are disabled. `tool` names one reviewed search tool. The server must mark it read-only without declaring destructive behavior. The service account must have read-only access to data approved for every allowed user. Server annotations alone cannot enforce permissions.

`tokenEnv` and `allowedUsersEnv` name environment variables containing a bearer token and a comma-separated list of lowercase SHA-256 worker keys. `userKeyEnv` defaults to `ORBIT_ENTERPRISE_USER_KEY` and identifies the trusted worker identity variable. Each search checks the current key against the allowlist and rejects child agents. Missing or malformed credentials and policy deny access.

## Evidence

The tool accepts `query` and `limit` and returns `structuredContent.items`. Each passage has a title, a stable HTTPS URL, an excerpt and an optional ISO timestamp with offset in `updatedAt`. Invalid or excessive results fail the entire search. `maxResponseBytes` limits each decoded response to 1 MiB by default. Cancellation or plugin disposal interrupts active reads.
