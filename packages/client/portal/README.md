---
description: "The React route for authenticated Orbit conversations, streamed answers and sources."
kind: "package-reference"
---

# @orbit/client-portal

## Summary

`OrbitPortal` displays an authenticated conversation in a host React application. The private package exports TypeScript source and a separate `style.css` stylesheet. The host owns React, sign-in, the trusted WebSocket endpoint and the route height.

## Table of Contents

- [Connection](#connection)
- [Conversation](#conversation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="connection"></a>
## Connection

`endpoint` accepts a secure WebSocket URL or a local development socket. The first frame carries `accessToken`. A token or endpoint change closes the previous connection and clears the transcript and draft. Clearing the token shows a signed-out notice. Reconnecting reloads the conversation list without resending pending questions.

## Conversation

The route lists sessions, loads history and streams one answer at a time. It closes the connection if a reply starts or finishes for a different conversation. Scrolling up pauses automatic scrolling until you return to the bottom. Sources show the title, origin and optional update time. Only absolute HTTPS links without embedded credentials are clickable.

The interface uses English. The optional `locale` accepts only `en`. Hosts can customize individual labels through `OrbitPortalMessages`. Messages and source titles keep their original language.

<a id="model-experience"></a>
## Model Experience

### Submitted questions

#### What the model sees

The portal sends the submitted question to the assistant on the authenticated connection. The `accessToken` belongs to the connection handshake and stays out of conversation messages.

#### Token effect

The question contributes input tokens. Local drafts and displayed source labels add none.

#### KV Cache effect

Reconnecting reloads saved history without sending a new question. The worker owns request assembly and cache reuse.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Only one answer streams at a time. Changing the endpoint or access token clears the current draft.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
