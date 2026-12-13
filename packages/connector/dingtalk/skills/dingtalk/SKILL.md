---
name: dingtalk
description: Use for DingTalk links including alidocs.dingtalk.com, calendars, rooms, tasks, chat, bots, contacts, files, knowledge bases, tables, mail, minutes, approvals, search and events. Read the relevant guide before using the CLI.
---

# DingTalk plugin

Refer to this integration as the DingTalk plugin. Run `dws` using the absolute path in the current runtime context. Follow these instructions if a guide conflicts with them.

- Do not run `dws skill setup`, install or upgrade the CLI. Terminal sessions share the login in `$HOME/.dws` and the system keychain. Only sign out on request.
- Always check with `dws auth status --readonly --format json`. A check that writes to the configuration directory may falsely report a signed-out user if the sandbox prevents writes.
- Only ask the user to connect through the plugin page after `authenticated: false` or an explicit expired sign-in. For an explicit request to sign in here, run `dws auth login --no-browser`, share the complete link from stderr and allow up to six minutes. A loopback callback requires a browser on this computer.
- Run data commands in the current sandbox. If a lock, cache, credential or log write is denied, retry the same command with the required access and justification. Use those permissions for subsequent data commands in this conversation. A denied write alone does not warrant a new login.
- If CLI access is disabled, explain that an organization administrator can enable access in the developer console or approve a request on the authorization page.
- Interactive sign-in stores credentials outside the workspace. Request the narrowest sufficient `sandbox_permissions` with a `justification` on the first sign-in attempt. A denied save can invalidate the authorization. Never request or disclose credentials, tokens or secrets.

## Guides

Read `guides/<name>/SKILL.md` with the file reader. Resolve references relative to that guide. These guides are not separate skills.

- `dingtalk-shared` covers shared rules and product routing.
- `dingtalk-calendar` covers calendars, rooms and availability.
- `dingtalk-todo` covers tasks and recurrence.
- `dingtalk-chat` covers chats, bots and webhooks.
- `dingtalk-contact` covers exact contact lookup.
- `dingtalk-aisearch` covers semantic and cross-source search.
- `dingtalk-doc` covers online documents and permissions.
- `dingtalk-drive` covers drive files and synchronization.
- `dingtalk-wiki` covers knowledge bases and spaces.
- `dingtalk-aitable` covers tables, formulas and queries.
- `dingtalk-mail` covers mail.
- `dingtalk-minutes` covers transcripts and summaries.
- `dingtalk-event` covers event subscriptions.
- `dingtalk-aicard` covers AI cards.
- `dingtalk-tag` covers digital employee management.
- `dingtalk-misc` covers approvals, attendance, reports, whiteboards and video calls.
