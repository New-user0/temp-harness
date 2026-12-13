---
description: "Identity verification and employee conversation isolation for the enterprise application."
kind: "package-bundle"
---

# @orbit/portal-auth

## Summary

An authenticated portal connection obtains a dedicated assistant process and storage namespace. The identity service supplies the account. Browser-supplied account names have no authority. Only the public status endpoint accepts anonymous reads. Session activity stays on the authenticated connection.

## Table of Contents

- [Connection lifecycle](#connection-lifecycle)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="connection-lifecycle"></a>
## Connection lifecycle

Demo connections use loopback and synthetic principals. The portal keeps the browser access token out of the assistant worker. The server closes the worker on disconnect, inactivity or authorization expiry.

<a id="model-experience"></a>
## Model Experience

### Authenticated requests

#### What the model sees

After authentication the portal starts the `enterprise-session` profile. It passes user messages to that worker and keeps the browser access token in the authentication process.

#### Token effect

The identity check adds no request tokens. The [enterprise assistant](../enterprise-app/README.md) owns conversation content.

#### KV Cache effect

Each authenticated connection has a separate worker. Reconnecting starts another worker for the verified account, which can reload saved history.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Production requires an explicit HTTPS origin and identity endpoint. Loopback demo identities cannot establish production access.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
