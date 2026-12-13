---
description: "Store Orbit Session histories in MongoDB for an isolated user runtime."
kind: "package-reference"
---

# @orbit/session-persistence-mongo

## Summary

Mount one MongoDB provider in a runtime dedicated to a single verified owner. The host supplies the owner and connection through environment references. A missing identity or connection prevents startup.

## Table of Contents

- [Use this package](#use-this-package)
- [Testing](#testing)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The provider implements `ctx.sessionPersistence`. The host-only `ctx.orbitMongo` connection and owner are also available to trusted storage plugins. The authenticated host must isolate each runtime and its configuration. Never accept the owner from a browser request.

The provider creates owner-partitioned indexes for `orbit_sessions` and `orbit_session_events`. A Session remains local until its first append or flush. The first transaction publishes its header and any fork history. Later transactions commit an ordered batch and its cursor together. Read handles consume contiguous ranges without claiming a writer lease.

Writers renew their server-timed lease during idle periods. Expired writers must reopen the Session. A background write failure preserves the batch for an explicit flush. After an uncertain transaction result, reopen the Session and inspect its committed cursor before retrying.

## Testing

Point `ORBIT_TEST_MONGO_URI` at an isolated test replica set. The integration suite creates and removes a uniquely named database per test. It covers the shared persistence and live-write suites, owner isolation, renewal and loss of writer leases, competing writes, fork history, damaged records and failed shutdown. Hosted coverage jobs launch a temporary single-node replica set on loopback and stop it after the tests.

<a id="model-experience"></a>
## Model Experience

### Resumed conversations

#### What the model sees

The session reader rebuilds the conversation from committed events. The `orbitMongo` connection, owner key and writer lease stay on the host.

#### Token effect

The storage provider adds no tokens to restored messages.

#### KV Cache effect

Restoring the same history preserves the request prefix. Lease renewal and batch timing leave the history unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- A standalone MongoDB server cannot commit session transactions. Use a replica set or sharded cluster.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
