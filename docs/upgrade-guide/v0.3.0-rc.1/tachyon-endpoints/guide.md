---
kind: upgrade-guide
description: "Enterprise profiles that used a project .env file for Tachyon endpoints now require operator-supplied URLs."
---

# Configure Tachyon endpoints outside the project

## Change

The enterprise profile previously read both Tachyon endpoints from the combined process and file environment. The adapter now accepts endpoint URLs from explicit profile configuration, the launching process or `$ORBIT_HARNESS_HOME/.env`. Applications that relied on a project `.env` file for either destination now fail at startup. The demo profile uses the mock provider and requires no change.

## Migration

1. Move `TACHYON_APIGEE_URL` and `TACHYON_CHAT_COMPLETION_BASE_URL` to the launching process environment or `$ORBIT_HARNESS_HOME/.env`. Alternatively, set `tokenURL` and `baseURL` in the [Tachyon plugin configuration](../../../../packages/llm/llm-tachyon/README.md#configuration).
2. Restart the enterprise profile. Confirm that both HTTPS URLs pass startup validation and that a test message reaches the intended gateway.
