---
description: "The React route for authenticated Orbit conversations, streamed answers and sources."
kind: "package-reference"
---

# @orbit/client-portal

## Summary

`OrbitPortal` displays an authenticated conversation in a host React application. The private package exports TypeScript source and a separate `style.css` stylesheet. The host owns React, sign-in, the trusted WebSocket endpoint and the route height.

## Connection

`endpoint` accepts a secure WebSocket URL or a local development socket. The first frame carries `accessToken`. A token or endpoint change closes the previous connection and clears the transcript and draft. Clearing the token shows a signed-out notice. Reconnecting reloads the conversation list without resending pending questions.

## Conversation

The route lists sessions, loads history and streams one answer at a time. Sources show the title, origin and optional update time. Only absolute HTTPS links without embedded credentials are clickable.

The interface uses English. The optional `locale` accepts only `en`. Hosts can customize individual labels through `OrbitPortalMessages`. Messages and source titles keep their original language.
