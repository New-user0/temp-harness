---
description: "Persist user-scoped domain records in MongoDB."
kind: "package-reference"
---

# @orbit/storage-mongo

## Summary

The `mongo` storage backend stores domain records and global values in `orbit_kv` on the MongoDB connection from [session-persistence-mongo](../../session/session-persistence-mongo/README.md). The verified user key partitions every unit. Load the storage hub and MongoDB Session provider before this plugin, then select `mongo` in the domain provider.

## Table of Contents

- [Use this package](#use-this-package)
- [Testing](#testing)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Both layout options use per-record rows with a unit-wide version. Each mutation commits the affected rows, version and revision together. The revision prevents concurrent writes from bypassing a version upgrade. After an unconfirmed commit, reopen the unit to inspect its durable state before retrying.

## Testing

Set `ORBIT_TEST_MONGO_URI` to run the storage conformance suite against a disposable replica set. Each test drops only its own generated database. The suite checks malformed rows, concurrent shutdown and reopening after an unconfirmed commit.

<a id="model-experience"></a>
## Model Experience

### Domain records

#### What the model sees

The `mongo` backend stores values for other plugins. Each consumer decides which values enter a request.

#### Token effect

Reading or writing an `orbit_kv` record adds no tokens on its own.

#### KV Cache effect

Database revisions and transaction metadata stay outside the request. A consumer can change the prompt when it reads a new value.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Each encoded record must fit in one MongoDB document, even when a domain requests a single-file layout.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
