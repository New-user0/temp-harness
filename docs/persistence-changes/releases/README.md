---
description: "Compare Session headers and event types at two documented prerelease tags."
---

# Session persistence at prerelease tags

## Summary

Compare the Session types recorded at two tagged checkpoints. The [format references](../historical-formats/README.md) include the complete schemas and intermediate formats. For current compatibility decisions, use the [persistence change records](../README.md).

## Table of Contents

- [Tagged checkpoints](#checkpoints)
- [Evidence and limits](#limits)
- [Dev Note](#dev-note)

-----

<a id="checkpoints"></a>
## Tagged checkpoints

<!-- persistence-release-index:start -->

| Tag | Source date (UTC) | Session version | Roots / types | Changed roots |
|---|---|---|---|---|
| [orbit-v0.1.2-rc.1](orbit-v0.1.2-rc.1.md) | Not recorded | 0 | 54 / 415 | 54 |
| [orbit-v0.1.3-alpha.2](orbit-v0.1.3-alpha.2.md) | Not recorded | 2 | 56 / 435 | 19 |

<!-- persistence-release-index:end -->

<a id="limits"></a>
## Evidence and limits

The [manifest](manifest.json) pins each tag to a Session version and the SHA-256 of its complete format inventory. Each page compares the root names and digests listed in the corresponding format reference. The first page records the starting inventory. The second compares it with the next available tagged checkpoint. The [V1 reference](../historical-formats/v1.md) identifies an intermediate source tree. This collection covers only the two tags with complete local format references and does not establish publication dates or the order of intervening releases.

<a id="dev-note"></a>
## Dev Note

None.
