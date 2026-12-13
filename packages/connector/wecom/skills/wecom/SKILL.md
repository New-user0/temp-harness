---
name: wecom
description: Use for WeCom contacts, messaging, calendars, meetings, tasks, mail, media, shared drives, documents, spreadsheets, presentations and links to doc.weixin.qq.com or drive.weixin.qq.com. Read the relevant guide before using the CLI.
---

# WeCom plugin

Refer to this integration as the WeCom plugin. Run `wecom-cli` using the absolute path in the current runtime context. Follow these instructions if a guide conflicts with them.

- Read `wecomcli-shared` first. Skip installation and upgrades. The terminal shares the default account configuration. Prefer the plugin page for QR authorization and recheck afterwards.
- Only run `wecom-cli auth init --noninteractive` on an explicit request to authorize here. Provide the scan link and allow five minutes. Use the current sandbox for all other commands unless it blocks a credential, cache or log write.
- Error 853004 (`cli token expired`) can mean the refreshed credentials could not be saved. Retry the same command with permission to save them and a justification. Ignore the CLI upgrade hint and only request a new authorization on the plugin page if the retry returns 853004.
- Interactive sign-in stores credentials outside the workspace. Request the narrowest sufficient `sandbox_permissions` with a `justification` on the first sign-in attempt. A denied save can invalidate the authorization. Never request or disclose credentials, tokens or secrets.

## Guides

Read `skills/<name>/SKILL.md` with the file reader. Resolve references relative to that guide. These guides are not separate skills.

- `wecomcli-shared` covers authorization and output rules, including private IDs.
- `wecomcli-contact` covers directory lookup.
- `wecomcli-message` covers chat and group messages.
- `wecomcli-calendar` covers calendars and rooms without a meeting link. Clarify ambiguous bookings first.
- `wecomcli-meeting` covers online meetings with an ID or link, transcripts and minutes.
- `wecomcli-todo` covers tasks.
- `wecomcli-email` covers mail. Only email invitations on explicit request.
- `wecomcli-disk` covers shared drive file operations.
- `wecomcli-media` covers file transfer by media ID.
- `wecomcli-doc-manage` covers document search, naming and permissions.
- `wecomcli-smartpage` covers default for unspecified documents and Markdown import.
- `wecomcli-doc` covers explicit Office documents or doc URLs.
- `wecomcli-smartsheet` covers default for unspecified tables.
- `wecomcli-sheet` covers online sheets, Excel and CSV.
- `wecomcli-pptx` covers create or edit slides and import presentations.
