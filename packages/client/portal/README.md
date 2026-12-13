---
description: "The React route for authenticated Orbit conversations, streamed answers and sources."
kind: "package-reference"
---

# @orbit/client-portal

English | [中文](README.zh.md)

## Summary

`OrbitPortal` displays an authenticated conversation in a host React application. The private package exports TypeScript source and a separate `style.css` stylesheet. The host owns React, sign-in, the trusted WebSocket endpoint and the route height.

## Connection

`endpoint` accepts an absolute secure WebSocket URL or a local development socket. The first frame carries `accessToken`. A token or endpoint change discards the previous connection, transcript and draft. Clearing the token shows a signed-out notice. Reconnecting reloads the conversation list without resending pending questions.

## Conversation

The route lists sessions, loads history and supports one active answer at a time. Progress and partial replies appear while the answer streams. Sources show the reported title, origin and optional update time. Only absolute HTTPS links without embedded credentials are clickable. The optional `locale` selects English or Chinese. `labels` overrides individual strings from `OrbitPortalMessages`.
