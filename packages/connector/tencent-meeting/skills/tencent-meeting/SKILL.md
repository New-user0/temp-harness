---
name: tencent-meeting
description: Use for Tencent Meeting invitations, meeting IDs, meeting controls, recordings, transcripts, reports, minutes and event subscriptions. Read the relevant guide before using the CLI.
---

# Tencent Meeting plugin

Refer to this integration as the Tencent Meeting plugin. Run `tmeet` using the absolute path in the current runtime context. Follow these instructions if a guide conflicts with them.

- Read `tmeet-skill` before the first operation. Skip running `scripts/agent_init.py` and skip the installation check. The plugin supplies its own executable. Ignore `_notice.update` and never install or update this CLI.
- The terminal shares this account. Only run `tmeet auth logout` on request. If the CLI reports an empty user configuration, expired identity or failed token refresh, ask the user to connect on the plugin page. If it still shows a connection, ask them to sign out and reconnect.
- Only run `tmeet auth login --no-browser` for an explicit request to log in here. Provide the full authorization link and allow five minutes. Run other commands in the current sandbox and request extra access only for a denied credential, lock or log write.
- Interactive sign-in stores credentials outside the workspace. Request the narrowest sufficient `sandbox_permissions` with a `justification` on the first sign-in attempt. A denied save can invalidate the authorization. Never request or disclose credentials, tokens or secrets.

## Guides

Read `skills/<name>/SKILL.md` with the file reader. Resolve references relative to that guide. These guides are not separate skills.

- `tmeet-skill` covers CLI commands, meeting controls, recordings and events.
