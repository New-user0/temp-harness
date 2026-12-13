---
description: "Store Orbit attachments and oversized text in GridFS for one authenticated user."
kind: "package-reference"
---

# @orbit/blob-mongo

## Summary

Store images, files and text spills on the [MongoDB Session provider](../../session/session-persistence-mongo/README.md) connection. Each lookup checks the authenticated owner and artifact kind. A fork can keep reading inherited spill locators within that owner's runtime.

## Table of Contents

- [Use this package](#use-this-package)
- [Testing](#testing)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount this plugin with the tools registry and the MongoDB provider. It supplies `ctx.attachments`, `ctx.spillStore` and the `read_spill` tool. Leave the local attachment and spill stores unmounted. Include `read_spill` in any restricted tool list that needs saved results.

The `orbit_blobs` GridFS bucket streams files and deduplicates attachments by owner, kind and SHA-256 digest. Image admission, normalization and request projection share [the local provider's image settings](../attachment-local/README.md). Request images are transformed in memory. The backend exposes no host paths.

`read_spill` accepts the exact opaque locator and an optional byte offset. It returns a UTF-8 page and the next offset or an end marker. The `spillPageBytes` setting defaults to 8,192 bytes. Keep it below the inline result limit to avoid spilling a retrieved page.

## Testing

Set `ORBIT_TEST_MONGO_URI` to use a disposable replica set. Tests cover native tool dispatch, owner isolation, UTF-8 paging, image projection and streamed files. They also check cancelled transfers, damaged chunks and publication failures in an isolated database per test.

<a id="model-experience"></a>
## Model Experience

### Stored attachments and tool output

#### What the model sees

The model can use `read_spill` with the saved locator. A page contains the text and either the next byte offset or `End of saved output.` The image settings determine how images enter a request.

#### Token effect

Each page adds its returned text and status. `spillPageBytes` limits the text in bytes, so token counts vary with the content.

#### KV Cache effect

Reading a page adds a tool result to the conversation. Saving the file alone leaves earlier messages unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- GridFS keeps uploaded files until an operator removes them. Plan retention for the `orbit_blobs` bucket.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
