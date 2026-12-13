---
kind: upgrade-guide
description: Orbit uses new package names, an isolated application directory, and a fresh session store.
---

# Set up Orbit

English | [中文](guide.zh.md)

## Change

Orbit uses the `orbit-harness` executable, the `@orbit` package scope, and the `orbit_harness` Python module. The high-level TypeScript and Python client is `Orbit`. Orbit stores its data in `~/.orbit-harness` and recognizes session files named `orbit-session.v4.jsonl`. Existing installations and their sessions remain separate. Orbit has no preselected model or bundled account login.

Orbit uses English for the interface, installer, sign-in, and plugin catalog. Saved language preferences no longer change the interface. Existing conversations and multilingual source content are unchanged.

## Migration

1. Keep earlier data directories intact. Choose an empty directory for `ORBIT_HARNESS_HOME` if the default location is already in use.
2. Update scripts to call `orbit-harness`, replace package imports with their `@orbit` names, and use `ORBIT_HARNESS_*` for application environment variables. Reinstall plugins built for Orbit.
3. Run `pnpm orbit-harness web` from a built checkout. Open **Settings → Models → Add model provider**, configure a provider, and select a model.
4. Provide an English dictionary under `en` for any custom UI plugin. Open Settings and confirm that its labels appear in English. No preference or session migration is required.
5. Start a new session and confirm that you can reopen it after restarting Orbit.
