---
description: "Persist user-scoped domain records in MongoDB."
kind: "package-reference"
---

# @orbit/storage-mongo

## Summary

The `mongo` storage backend stores domain records and global values in `orbit_kv` on the MongoDB connection from [session-persistence-mongo](../../session/session-persistence-mongo/README.md). The verified user key partitions every unit. Load the storage hub and MongoDB Session provider before this plugin, then select `mongo` in the domain provider.

## Use this package

Both layout options use per-record rows with a unit-wide version. Each mutation commits the affected rows, version and revision together. The revision prevents concurrent writes from bypassing a version upgrade. Each encoded record must fit in one MongoDB document. After an unconfirmed commit, reopen the unit to inspect its durable state before retrying.

## Testing

Set `ORBIT_TEST_MONGO_URI` to run the storage conformance suite against a disposable replica set. Each test drops only its own generated database.
