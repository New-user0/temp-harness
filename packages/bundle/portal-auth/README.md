---
description: "Identity verification and employee conversation isolation for the enterprise application."
kind: "package-bundle"
---

# @orbit/portal-auth

An authenticated portal connection obtains a dedicated assistant process and storage namespace. The identity service supplies the account. Browser-supplied account names have no authority. Only the public status endpoint accepts anonymous reads. Session activity stays on the authenticated connection.

Demo connections use loopback and synthetic principals. Production requires an explicit HTTPS origin and identity endpoint. Credentials never travel to the assistant worker. The server closes the worker on disconnect, inactivity or authorization expiry.
