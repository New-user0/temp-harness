---
description: "Store Orbit Session histories in MongoDB for an isolated user runtime."
kind: "package-reference"
---

# @orbit/session-persistence-mongo

## Summary

Mount one MongoDB provider in a runtime dedicated to a single verified owner. The host supplies the owner and connection through environment references. A missing identity or connection prevents startup. A replica set or sharded cluster is required.

## Use this package

The provider implements `ctx.sessionPersistence`. The host-only `ctx.orbitMongo` connection and owner are also available to trusted storage plugins. The authenticated host must isolate each runtime and its configuration. Never accept the owner from a browser request.

The provider creates owner-partitioned indexes for `orbit_sessions` and `orbit_session_events`. A Session remains local until its first append or flush. The first transaction publishes its header and any fork history. Later transactions commit an ordered batch and its cursor together. Read handles consume contiguous ranges without claiming a writer lease.

Writers renew their server-timed lease during idle periods. Expired writers must reopen the Session. A background write failure preserves the batch for an explicit flush. After an uncertain transaction result, reopen the Session and inspect its committed cursor before retrying.

## Testing

Point `ORBIT_TEST_MONGO_URI` at an isolated test replica set. The integration suite creates and removes a uniquely named database per test. It covers the shared persistence and live-write suites, separate owners and stale writers.
