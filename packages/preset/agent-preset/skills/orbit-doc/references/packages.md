# Loadable Harness plugin packages

This file is GENERATED from workspace manifests (`scripts/gen-plugin-packages.ts`) and verified fresh by `pnpm run verify-plugin-packages` (part of `doc-sync`); do not edit it by hand.

Every package below exports a Cordis plugin that a bundle patch can name in a Loader row. `Config` marks packages whose row accepts a `config` mapping; read the mounted schema from `Config.listConfigs` through `cordis_inspect` (filter by `name`, then query the `entry` id) when available, otherwise from the package README. Packages under `experimental` are pre-stable.

## account

| Package | Config | Description |
|---|---|---|
| `@orbit/hosted-account` | yes | Sign in to Hosted and manage account credentials and notifications |
| `@orbit/hosted-auth` | no | Hosted request authentication (ctx.hostedAuth): choose between the API key and the account sign-in for one Hosted API request and release its headers |
| `@orbit/hosted-chat-import` | yes | Import Hosted chat exports as stored Sessions in a chosen Workspace |

## acp

| Package | Config | Description |
|---|---|---|
| `@orbit/acp` | yes | Automation-only Agent Client Protocol server for driving Orbit agents over JSON-RPC stdio |

## api

| Package | Config | Description |
|---|---|---|
| `@orbit/api-gateway` | yes | Typert Remote Host dispatcher and Client API endpoint |
| `@orbit/api-job-controller` | yes | Job Remote observation stream and the reference-counted client job-output service |
| `@orbit/api-remote-access` | no | Method-level Remote access control for non-owner Peers and the per-Peer access snapshot |
| `@orbit/api-remotes` | no | Remote BFF assembly for application-selected Host capabilities |
| `@orbit/api-session-controller` | yes | Session Remote commands, cold reads, and live control transport |
| `@orbit/api-settings-controller` | yes | Remote owner for the configuration surfaces over the settings-domain seams |
| `@orbit/api-terminal-controller` | yes | Session-owned interactive terminals with shell discovery, screen recovery and typed Remote control |
| `@orbit/api-workspace-controller` | yes | Workspace Remote commands and reconnect-safe state transport |
| `@orbit/api-workspace-files` | yes | Workspace file service and Client resource provider: bounded reads, directory listing, and live metadata over the workspaceFiles Remote namespace, plus verified native desktop opening over desktopFiles |

## attachment

| Package | Config | Description |
|---|---|---|
| `@orbit/attachment-local` | yes | Private content-addressed ORBIT_HARNESS_HOME attachment storage |
| `@orbit/blob-mongo` | yes | Owner-scoped GridFS attachments and text spill retrieval for Orbit |

## boot

| Package | Config | Description |
|---|---|---|
| `@orbit/config-editor` | no | Persist plugin configuration through profile patches and Loader reconciliation |
| `@orbit/hmr` | yes | Coordinated module and profile configuration hot reload |
| `@orbit/plugin-manager` | yes | Current-profile plugin and bundle management shared by orbit CLI, Web and agent tools |
| `@orbit/plugin-market` | yes | Configured plugin market indexes for the Web Discover page and the plugin_market agent tool |
| `@orbit/remote-config` | yes | Periodic remote configuration retrieval with persistent validated snapshots |

## browser-use

| Package | Config | Description |
|---|---|---|
| `@orbit/browser-use` | no | Exclusive named browser-use provider registration |

## bundle

| Package | Config | Description |
|---|---|---|
| `@orbit/acp-app` | no | The orbit ACP profile bundle: automation-only JSON-RPC stdio and process lifecycle over orbit-base |
| `@orbit/enterprise-app` | no | Restricted Orbit enterprise assistant with deployment-selected services |
| `@orbit/headless` | yes | The orbit one-shot bundle: a direct core Agent/Session runner over orbit-base with no Host, HTTP, or browser layer |
| `@orbit/portal-auth` | no | Portal identity verification and bounded employee session processes |
| `@orbit/sdk-app` | yes | The orbit SDK profile bundle: stdio JSON-RPC serving and process lifecycle over orbit-base |
| `@orbit/web-app` | yes | The orbit browser-surface bundle: the web patch layer over orbit-base plus the runtime glue plugin (frontend dist serving, bash runtime variables, URL line) |

## client

| Package | Config | Description |
|---|---|---|
| `@orbit/client-config` | no | Types of browser-synced plugin configuration |
| `@orbit/client-connection` | yes | Authenticated RPC transport and generation lifecycle |
| `@orbit/client-file-upload` | no | Agent-scoped browser file upload, streaming intake, and staged receipt service |
| `@orbit/client-hmr` | yes | Web client graph and rebuilt-bundle delivery over an authenticated Remote stream |
| `@orbit/client-locale` | no | English client dictionaries and typed translation functions |
| `@orbit/client-modules` | no | Client module system, dual-face: node half composes the __ORBIT_HARNESS_BOOT__ entry graph (incremental orbit.client scan, bundle route, index tap, webPlugins service); browser half is the lazy-CJS module table the vendored cordis Loader consumes as its internal seam |
| `@orbit/client-product-analytics` | yes | Desktop product event collection and authenticated Host reporting |
| `@orbit/client-remote-connection` | yes | QR login, private login links, and owner-approved browser pairing |
| `@orbit/client-resources` | no | Unified client resource model: protocol-registered providers turn URL addresses into live values, consumed through the useResource global standard hook |
| `@orbit/client-script-realm` | no | Direct-reference script environments and Cordis-owned provider registration |
| `@orbit/client-script-realm-iframe` | no | Optional iframe ScriptRealm provider |
| `@orbit/client-shortcuts` | yes | Application keyboard command registry and physical-key routing |
| `@orbit/client-ui-account-notifications` | yes | Display account notifications and refresh localized content |
| `@orbit/client-ui-action-cards` | no | Action cards below completed answers: the shared card frame, kind bodies and the layer that hides the answer blocks offering them |
| `@orbit/client-ui-agent-preset` | no | Agent-preset surfaces: the default for later sessions, this session's seat, and the composition editor |
| `@orbit/client-ui-agent-team` | no | Web shared task board for a subagent tree |
| `@orbit/client-ui-approval` | no | Approval composer takeover over the scoped Remote Event waterfall |
| `@orbit/client-ui-attachment` | no | Dynamic attachment presentation plugin for conversation input, message-image, and trajectory image slots |
| `@orbit/client-ui-brand-official` | no | Official Orbit brand artwork and click-triggered home background |
| `@orbit/client-ui-chat` | no | Chat Conversation target, node definitions, renderers, and details surface |
| `@orbit/client-ui-commands` | no | Client command surface: global directory cache, '/' source, three command UI kinds, popupSelect registry |
| `@orbit/client-ui-connector-account` | no | Connector account surfaces: the Host registry CLI app plugins and MCP connectors register their accounts with, and the Plugins page section, title tag, activation prompt, and notices it serves over one Remote |
| `@orbit/client-ui-context-menu` | yes | Typed, plugin-extensible context menus with captured targets and shared Web presentation |
| `@orbit/client-ui-conversation` | no | Target-neutral Conversation assembly, shell, composer, queue, and view navigation |
| `@orbit/client-ui-creation-recommendations` | no | Body of the personalized page card: location choice, creation progress, Undo and Restore |
| `@orbit/client-ui-deliverables` | no | Changed-files card with per-file comparison tabs, delivery cards, and clickable final-response file references for Web |
| `@orbit/client-ui-device-info` | no | On-demand browser device information from User-Agent and browser APIs |
| `@orbit/client-ui-directory-picker-browse` | no | In-app directory browsing surface: provider of the `directory.browser.web` Component Factory, rendering the host's listing and creation primitives |
| `@orbit/client-ui-directory-picker-native` | no | Native directory-picker surface: provider of the `directory.browser.native` Component Factory, a renderless driver of the local Desktop or Host OS chooser |
| `@orbit/client-ui-dockkit` | no | Docking layout kit: split-tree engine with invertible operations, and the React components that render and drive it (zero cordis) |
| `@orbit/client-ui-entry-customization` | no | Customize plugin entries in the left sidebar, conversation views, and right sidebar, and quickly create new plugins. |
| `@orbit/client-ui-file-actions` | no | Original-file saving and image clipboard actions for Web and Desktop |
| `@orbit/client-ui-file-drag` | no | Application-owned file drag transfers and localized failure feedback |
| `@orbit/client-ui-goal` | no | Session goal surface: GoalBar docked above the composer, read from the goal session projection |
| `@orbit/client-ui-input-trigger` | no | Input trigger pipeline: '/' and '@' detection, candidate menu, pick routing to registered sources |
| `@orbit/client-ui-jobs` | no | Session panel background-job list with on-demand streaming record panels |
| `@orbit/client-ui-layout` | no | Shell plugin: three-column AppFrame with drag handles, ctx.layout viewing-state service (navigation + panels) |
| `@orbit/client-ui-message-feedback` | no | The Web feedback surface: per-message Like/Dislike in the assistant-message action strip and the feedback dialog behind both ratings and /feedback, backed by the messageFeedback and sessionFeedback Host Remotes |
| `@orbit/client-ui-model-selection` | no | Model selection over the shared model catalog, Session projection, and session.selectModel |
| `@orbit/client-ui-open-in-app` | no | Session application submenus and native opening controls for directories and previewed files |
| `@orbit/client-ui-permission-presets` | no | Permission surfaces: a new-session default in General settings and a current-session /permission popup over the permissions projection |
| `@orbit/client-ui-plan` | no | Plan mode controls, persistent transcript plan cards, and sidebar Markdown previews |
| `@orbit/client-ui-plugin-manager` | yes | Plugin management for the orbit-harness web client: the sidebar Plugins panel installs, enables, disables, retries, and composes installed plugin packages |
| `@orbit/client-ui-plugin-market` | no | Discover tab of the orbit-harness web Plugins page: browse configured plugin market indexes and install their bundles |
| `@orbit/client-ui-plugin-recommendations` | no | Official plugin card body with catalog text and enabling |
| `@orbit/client-ui-primitives` | no | Pure React atoms for the orbit-harness web UI: controls, icons, markdown, and JSON inspectors (zero cordis) |
| `@orbit/client-ui-react` | no | React, React DOM, and TanStack Virtual, provided to the browser module table by one replaceable row |
| `@orbit/client-ui-reference` | no | Unified Web @file and @session reference source |
| `@orbit/client-ui-renderer` | no | Browser UI renderer: React slot bindings, ctx.uiRenderer, and the assembled application root |
| `@orbit/client-ui-responsive` | no | Window media-query answers and mobile-device detection for every Web Client Slot component |
| `@orbit/client-ui-schedule` | no | Host task management page and Session reminder catalog |
| `@orbit/client-ui-secret-mask` | no | Web display masking for recognized credentials in sent user text |
| `@orbit/client-ui-session` | no | Session Controller adapter for React and session-scoped slots |
| `@orbit/client-ui-session-panel` | no | Floating Session panel opened from the Session header, composed of sections that plugins register |
| `@orbit/client-ui-session-status` | no | Client Session status table over Host reading records: running state, the effective pending interaction, and read or unread reminders shared by clients of one Host |
| `@orbit/client-ui-settings` | no | Settings domain base plugin: shared configuration forms and the canonical settings slot-type contract |
| `@orbit/client-ui-settings-account` | yes | Manage Hosted login and open Platform billing pages |
| `@orbit/client-ui-settings-agent-loop` | no | Settings page of the agent loop on the orbit-harness web client's Plugins page: the parallel tool-call cap of the agent-loop namespace |
| `@orbit/client-ui-settings-general` | no | Settings ownerless-copy and product onboarding plugin: the General section, shell trigger/header chrome content, settings dictionaries, and the versioned welcome notice |
| `@orbit/client-ui-settings-models` | yes | Models settings and shared product-onboarding dialogs over existing settings and credential joins |
| `@orbit/client-ui-settings-session-log` | no | General settings control for Session-log upload with Hosted API requests |
| `@orbit/client-ui-settings-shell` | no | Settings page of the shell executor on the orbit-harness web client's Plugins page: the command timeout and the per-stream output cap of the shell namespace |
| `@orbit/client-ui-settings-subagent` | no | Settings page of Subagent delegation on the orbit-harness web client's Plugins page: recursion depth, parallel capacity, the default Subagent model, and the models agents may choose for subagents |
| `@orbit/client-ui-settings-web-search` | no | Settings page for web search and fetch on the orbit-harness web client's Plugins page: the Search and Fetch provider menus, the Hosted Search API result count, Hosted Search and Fetch API billing, and legacy Messages search settings |
| `@orbit/client-ui-shortcuts` | no | Keyboard shortcut reference, recording, and local preference editing |
| `@orbit/client-ui-sidebar` | no | Sidebar plugin: session multi-level tree, search, grouping, state dots |
| `@orbit/client-ui-sidebar-browser` | no | Sandboxed Web browser tabs for the right Sidebar |
| `@orbit/client-ui-sidebar-documentpreview` | yes | Extensible Sidebar previews for Office documents, spreadsheets, Markdown, code, images, PDF, HTML, and plain text |
| `@orbit/client-ui-sidebar-files` | no | The workspace files page and one workspace directory tree per pane beside docked and floating file previews, listed lazily over the workspaceFiles Remote namespace |
| `@orbit/client-ui-sidebar-right` | no | Right Sidebar: the docking surface's session-bound state, its panel and header expand control, and the navigation service over it |
| `@orbit/client-ui-sidebar-terminal` | no | Interactive shell tabs for the right Sidebar |
| `@orbit/client-ui-skill` | no | Web skill references and the dedicated skill tool row |
| `@orbit/client-ui-slots` | no | Slot registry pure core: typed ordinary Slots and reusable Component Factories, derived props, Store seats, and renderer installation |
| `@orbit/client-ui-subagent` | no | Subagent conversation catalog, continuation routing UI, and '@' reference source |
| `@orbit/client-ui-theme` | yes | Theme plugin: Host bootstrap for the pre-plugin palette; ThemeRuntime for light/dark/system state and icon replacements; --dsw-* token styles and Appearance settings row |
| `@orbit/client-ui-tool` | no | Client Tool call-tree renderer and keyed per-tool presentation slot |
| `@orbit/client-ui-trajectory` | yes | Trajectory event ledger and timing overview with live tool-result inspection |
| `@orbit/client-ui-user-questions` | no | Web ask_user_question composer takeover and plan-review presentation UI |
| `@orbit/client-ui-workflow-run` | no | Durable workflow-run Conversation Node and nested member disclosure for orbit-harness web |
| `@orbit/client-ui-workspace` | no | Workspace picker plugin: one WorkspacePicker registered into the sidebar and empty-state workspace slots |

## compaction

| Package | Config | Description |
|---|---|---|
| `@orbit/command-compact` | no | Human-facing slash command for explicit session compaction |
| `@orbit/compaction-basic` | yes | Token-meter-driven compaction policy and LLM summarization backend for the Orbit |
| `@orbit/compaction-image-offload` | no | Durable image offload for image-capable routes: replace over-budget request images with placeholders and retry |
| `@orbit/compaction-tool-result-pruner` | yes | Replay-safe model-free head/middle/tail pruning for tool-result surface nodes |

## computer-use

| Package | Config | Description |
|---|---|---|
| `@orbit/computer-use` | no | Exclusive named computer-use provider registration |

## connector

| Package | Config | Description |
|---|---|---|
| `@orbit/cli-account` | yes | Host Service of CLI app plugins: each plugin registers its third-party CLI and account, and the Service gives the model the CLI's absolute path, runs one account operation at a time, and shows the account on the Plugins page |
| `@orbit/dingtalk` | yes | DingTalk plugin: the official dws CLI with its skills, and sign-in from the Plugins page |
| `@orbit/feishu` | yes | Feishu plugin: the official lark-cli with its embedded skills, and account connection from the Plugins page |
| `@orbit/linear` | yes | Linear plugin: Linear's hosted MCP server, authorized through the shared MCP manager |
| `@orbit/notion` | yes | Notion plugin: Notion's hosted MCP server, authorized through the shared MCP manager |
| `@orbit/tencent-docs` | yes | Tencent Docs plugin: Tencent Docs' hosted MCP server, authorized through the shared MCP manager |
| `@orbit/tencent-meeting` | yes | Tencent Meeting plugin: the official tmeet with its skill, and account connection from the Plugins page |
| `@orbit/upstream-skills` | yes | Host Service of CLI app plugins: each plugin registers its entry skill and a pinned directory of the vendor's GitHub repository, and the Service downloads that directory into the ORBIT_HARNESS cache and lists the entry skill over it |
| `@orbit/wecom` | yes | WeCom plugin: the official wecom-cli with its skills, and authorization from the Plugins page |

## context

| Package | Config | Description |
|---|---|---|
| `@orbit/agent-instructions` | yes | Workspace context loader for AGENTS.md/CLAUDE.md instruction files |
| `@orbit/file-reference-local` | yes | Local-filesystem ctx.fileReferences provider with bounded fuzzy indexes |
| `@orbit/harness-dev-context` | no | Model context naming the Orbit checkout and Web GUI URL without letting either change the system prompt |
| `@orbit/latest-reminder` | yes | Durable per-turn user metadata in the Hosted chat application's reminder format |
| `@orbit/session-reference` | yes | Cross-session snapshot references and durable untrusted model context (ctx.sessionReferenceResolver) |
| `@orbit/time-context` | yes | Durable per-step context with the current time and elapsed time |
| `@orbit/tmux-context` | yes | Opt-in durable per-step context with this agent's tmux pane and window location |
| `@orbit/working-directory-context` | no | Required runtime context naming the Session's current working directory |

## core

| Package | Config | Description |
|---|---|---|
| `@orbit/agent` | no | Agent interface, registry, initiator scope, and event vocabulary for the Orbit |
| `@orbit/agent-default-model` | yes | Default model selection shared by Agent entry points |
| `@orbit/agent-loop` | yes | The concrete agent loop plugin for the Orbit |
| `@orbit/agent-tool-presentation` | yes | Deprecated tool presentation selector; use orbit-tool-registry-native or orbit-tool-registry-ptc directly |
| `@orbit/session-store` | no | Event-sourced session store for the Orbit: the plugin that provides ctx.sessions |
| `@orbit/system-prompt` | yes | System prompt assembly registry for the Orbit |
| `@orbit/tool-registry-native` | no | Native tool registry plugin |
| `@orbit/tool-registry-ptc` | yes | PTC program execution, tool bindings, and generated SDK prompts |
| `@orbit/tools` | no | Tool registry and execution pipeline for the Orbit |

## credentials

| Package | Config | Description |
|---|---|---|
| `@orbit/authorization` | no | Authorization seam (ctx.authorization): plugin-owned flows that obtain a credential through a conversation with the human |
| `@orbit/credentials-local` | yes | File-backed credentials provider ($ORBIT_HARNESS_HOME/.env under the live process environment) for the Orbit |

## deliverables

| Package | Config | Description |
|---|---|---|
| `@orbit/deliverable-file-references` | no | Shared model guidance for file links and deliverables across Orbit hosts |
| `@orbit/tool-present` | yes | Explicit workspace file delivery declarations for the Orbit |
| `@orbit/workspace-changes` | yes | Per-turn workspace file changes recorded from git working-tree snapshots and whole-file captures, with per-file comparisons, for the Orbit |

## document

| Package | Config | Description |
|---|---|---|
| `@orbit/office-kit` | yes | Shared Office rendering, conversion, and recalculation with bounded queues and caching |
| `@orbit/tool-document` | yes | Model-facing Office tools for rendering, converting, and recalculating documents |

## experimental

| Package | Config | Description |
|---|---|---|
| `@orbit/app-cast` | yes | Experimental Agent application casting through Desktop shared textures |
| `@orbit/client-ui-connectors` | no | Plugins page tab that lists, installs, and opens the official connectors and manages custom MCP servers |
| `@orbit/client-ui-exec-host` | no | New Session option that chooses the execution host and directory the Session's tool calls run on |
| `@orbit/client-ui-im-connector` | no | IM bots page in the sidebar: add Feishu/Lark or QQ bots by QR code or credentials in a dialog, edit access and dispatch, check readiness |
| `@orbit/client-ui-office-frame-forwarding` | yes | Experimental Desktop Office native read-only preview |
| `@orbit/client-ui-read-aloud` | no | Read assistant replies aloud from the message action row |
| `@orbit/client-ui-sidechat` | no | Branch the conversation at its current point into a side conversation that opens in the right Sidebar |
| `@orbit/client-ui-slot-inspector` | no | Experimental Slot and Factory tree inspector tab in the Developer tools bottom panel |
| `@orbit/cua` | yes | Shared Computer Use application objects, authorization, and logged tool execution |
| `@orbit/cua-animations` | yes | Experimental border and pointer animations on the windows that Computer Use operates |
| `@orbit/cua-macos` | yes | macOS native provider for shared Computer Use application and window objects |
| `@orbit/cua-mcp` | yes | Computer Use as an MCP stdio server: a orbit profile bundle that exposes cua_run_code to external agent harnesses |
| `@orbit/cua-windows` | yes | Windows C# computer use through shared application and window objects |
| `@orbit/exec-host` | yes | Runs tool-owned functions in provider-managed execution processes, with calls back to host handlers |
| `@orbit/exec-host-local` | yes | Local execution host provider using a managed Node process |
| `@orbit/exec-host-ssh` | yes | OpenSSH transport for the execution host, with strict host-key checking |
| `@orbit/exec-host-ssh-config` | yes | Execution hosts contributed from OpenSSH configuration aliases |
| `@orbit/experimental-api-speech-to-text` | yes | Authenticated experimental speech transcription for browser clients |
| `@orbit/experimental-auto-review` | no | Per-tool LLM authorization review for the Orbit Auto permission preset |
| `@orbit/experimental-browser-use-chrome-devtools-mcp` | yes | Experimental per-Session Chromium browser tools through chrome-devtools-mcp |
| `@orbit/experimental-browser-use-playwright-mcp` | yes | Experimental per-Session Chromium browser tools through @playwright/mcp |
| `@orbit/experimental-browser-use-stagehand-native` | yes | Experimental Stagehand browser tools with separately configured native models |
| `@orbit/experimental-claude-code-mods` | yes | Experimental bridge: load Claude Code mods (hooks modules) and run their hook chains on Orbit extension points |
| `@orbit/experimental-client-ui-claude-code-mods` | no | Web band above the prompt for Claude Code mods: draws each session's mod tree and sends button presses back to the bridge |
| `@orbit/experimental-client-ui-cot-translation` | yes | Optional machine translation of expanded reasoning, preserving original Session text |
| `@orbit/experimental-client-ui-forge` | yes | Session panel entries for a Session's change requests, with a worktree option for new Sessions and its Host Remote |
| `@orbit/experimental-client-ui-stats` | no | Per-turn and per-step context, timing, cache, and tool-cost table contributed as an experimental conversation View |
| `@orbit/experimental-client-ui-voice-input` | no | Record speech and insert editable text into the conversation draft |
| `@orbit/experimental-computer-use-cua-driver-mcp` | yes | Experimental computer use through an installed Cua Driver MCP executable |
| `@orbit/experimental-computer-use-cua-driver-native` | no | Experimental computer-use provider embedding the Cua Driver native npm SDK |
| `@orbit/experimental-forge` | yes | Provider-neutral change request registry with shared status polling |
| `@orbit/experimental-forge-github` | yes | GitHub provider for the experimental forge registry, read through the GitHub CLI on the host |
| `@orbit/experimental-forge-session` | yes | Binds change requests to the Session that created, pushed, or tracked them |
| `@orbit/experimental-inspector` | yes | Experimental cross-realm CDP hub for Host debugging and Client Runtime inspection |
| `@orbit/experimental-session-inspector` | no | Experimental virtualized Session log and live Chat group/node inspectors |
| `@orbit/experimental-speech-to-text` | yes | Experimental speech recognition with independently selectable providers |
| `@orbit/experimental-speech-to-text-sensevoice` | yes | Local SenseVoice ONNX transcription with a managed sherpa-onnx process |
| `@orbit/experimental-subagent-oar` | yes | Experimental one-shot subagents through OAR runtimes |
| `@orbit/experimental-tool-subagent-oar` | yes | Delegate standalone tasks to configured external subagent providers |
| `@orbit/experimental-tool-worktree` | no | Model tool that creates and enters a new Git worktree |
| `@orbit/experimental-translator` | yes | Machine translation with reusable Session results |
| `@orbit/experimental-worktree` | yes | Creates a named Git worktree and changes the calling Session working directory |
| `@orbit/forge-gitlab` | yes | GitLab provider for the experimental forge registry, read and written through the GitLab CLI on the host |
| `@orbit/frame-forwarding` | yes | Experimental native frame forwarding: transferable channels whose producer processes present frames through Desktop shared textures |
| `@orbit/hooks-claude-code` | yes | Bridge plugin: run a Claude Code hooks.json / settings hook config on the Orbit interception seams |
| `@orbit/hooks-codex` | yes | Bridge plugin: run a Codex hooks.json hook config on the Orbit interception seams |
| `@orbit/im` | yes | Platform-neutral IM host: intake, message store, im/message waterfall, hosted sessions, send funnel and output renderers |
| `@orbit/im-connector` | no | IM bots created at run time: platform registration, bot records and secrets, adapter lifecycle and admission rules |
| `@orbit/im-connector-lark` | no | Feishu / Lark bots for the IM connector: the lark platform, QR-code app registration and readiness checks |
| `@orbit/im-connector-qq` | no | QQ official bots for the IM connector: the qq platform, QR-code bot binding and credential checks |
| `@orbit/im-session-commands` | yes | Slash-command handling at the head of the orbit-im message waterfall |
| `@orbit/im-telegram-store` | no | Durable session storage of the Telegram IM adapter: authorization keys as credential records, update cursors and caches in a storage domain |
| `@orbit/read-aloud` | yes | Experimental paced read-aloud of assistant replies for browser clients |
| `@orbit/sandbox-policy-git` | no | Grants a Session that works in a linked Git worktree write access to its repository's Git directory |
| `@orbit/session-auto-resume` | yes | Resume the Sessions a Host restart interrupted, asking first when the previous Host process stopped soon after starting |
| `@orbit/session-title-all-prompts-llm` | yes | All-user-messages LLM provider plugin for Orbit session titles |
| `@orbit/skill-badge` | no | Bundled orbit badge skill provider for Orbit |
| `@orbit/speech-to-text-hosted` | yes | Hosted speech recognition through the /v1/tools/asr API, authenticated by the Hosted account or API key |
| `@orbit/terminal-panel` | yes | Persistent Agent terminals shown in the Web sidebar, plus read-only access to the user's terminals |
| `@orbit/text-to-speech` | yes | Experimental speech synthesis with independently registered providers |
| `@orbit/text-to-speech-hosted` | yes | Hosted speech synthesis through the /v1/tools/tts API, authenticated by the Hosted account or API key |
| `@orbit/timeline` | yes | Replace Todo in long-running sessions with task trees, a live progress bar, and timed reports |
| `@orbit/tool-exec-host` | yes | Lets the model switch the host that tool calls run on among registered execution hosts |
| `@orbit/tool-ralph` | yes | Model-facing fresh-agent Ralph loop over the workflow and subagent seams |
| `@orbit/tool-session-query` | yes | Workspace-authorized model-facing session history search, trace, and event read tools |
| `@orbit/tool-terminal` | yes | Six model-facing persistent PTY tools with owner isolation and generic background-job integration |
| `@orbit/webhook` | no | Fire-and-forget webhook rule runtime that creates Workspace-backed Orbit Sessions |
| `@orbit/webhook-github` | yes | Signed GitHub HTTP webhook adapter for the Orbit webhook runtime |

## extensions

| Package | Config | Description |
|---|---|---|
| `@orbit/client-ui-cordis` | no | Cordis dynamic-plugin definition card: the keyed cordis_define tool row with its run/stop switch |
| `@orbit/cordis-client-runner` | no | Browser half of dynamic dual-half plugin packages: event subscription, closure evaluation, guard facade, and loader entries |
| `@orbit/cordis-host-runner` | yes | Dynamic package definition registry, host-half sandbox lifecycle, and invoke handler table for model-mounted dual-half packages |
| `@orbit/creation-recommendations` | no | Create persistent removable interface plugins from explicit conversation needs |
| `@orbit/plugin-recommendations` | no | Official plugin suggestions with explicit user activation and persistent conversation decisions |
| `@orbit/tool-cordis` | no | Read-only runtime API inspection for Harness plugin development |

## feedback

| Package | Config | Description |
|---|---|---|
| `@orbit/command-feedback` | no | Log-only session feedback: the record event, the sessionFeedback Host Remote, and the human-facing slash command |
| `@orbit/message-feedback` | yes | Canonical Session-log ratings and notes for finalized assistant messages |

## fs

| Package | Config | Description |
|---|---|---|
| `@orbit/fs-local` | yes | Local-filesystem implementation of the Orbit filesystem seam (ctx.fs) |
| `@orbit/fs-observation-policy` | no | File-context policy plugin for the Orbit — observed-state, read-before-edit, and version-guarded write/edit added over the ctx.fs provider seam through the fs/* event gate (no service API) |
| `@orbit/fs-sandbox` | yes | Sandbox-enforcing implementation of the Orbit filesystem seam: fences write/edit by the per-call sandbox mode (read-only denies mutation, workspace-write contains it to the workspace + temp roots) while reads pass through |
| `@orbit/tool-fs` | yes | Model-facing filesystem tools (read, write, edit) over the Orbit filesystem seam (ctx.fs) |
| `@orbit/tool-fs-search` | yes | Model-facing filesystem discovery tools (glob, grep) backed by the packaged ripgrep binary (@vscode/ripgrep) |
| `@orbit/tool-str-replace-editor` | yes | Model-facing view, create, literal replace, and line insert tool over the Harness filesystem service |

## goal

| Package | Config | Description |
|---|---|---|
| `@orbit/command-goal` | no | Human-facing slash command for persisted same-session goals |
| `@orbit/goal` | yes | Event-sourced same-session goal state and lifecycle service for the Orbit |
| `@orbit/goal-round-driver` | no | Race-fenced same-session goal-round driver |
| `@orbit/tool-goal` | yes | Model-facing same-session goal tools with execution-time authority checks |

## guard

| Package | Config | Description |
|---|---|---|
| `@orbit/repeat-tool-reminder` | yes | Repeat-tool-call guard plugin: advisory reminders when an agent loops on identical tool calls |
| `@orbit/tool-call-timeout-policy` | no | Tool-call timeout policy: a tools/execute wrapper that arms a per-tool deadline on exec.signal and returns TOOL_TIMEOUT when it wins |

## host

| Package | Config | Description |
|---|---|---|
| `@orbit/device-hub` | yes | Host device identities, authenticated presence, and the device directory |
| `@orbit/host-authentication-desktop` | yes | Desktop private-channel authentication provider |
| `@orbit/host-authentication-token` | yes | Default token authentication provider and HTTP cookie exchange |
| `@orbit/host-directory-picker-auto` | no | Adaptive directory picker: resolves the host situation at boot, mounts the native or browse backend, and advertises that choice to its browser half, which fills ui-workspace's directory flows with the matching surface Factory |
| `@orbit/host-directory-picker-browse` | yes | In-app browsing backend of the directory-picker seam (listing/creation primitives over the host filesystem) |
| `@orbit/host-directory-picker-native` | no | Native-OS-chooser backend of the directory-picker seam for the Orbit web GUI host |
| `@orbit/host-frontend-static` | yes | SPA dist server for the Web shell: owns the webserver fallback seat, serving explicit index entries and static assets with traversal rejection and 404 misses |
| `@orbit/host-open-in-app` | yes | Host half of open-in-app: resolved application catalog, icons, and the launch endpoint as three webServer routes |
| `@orbit/host-plugin-inventory` | no | Read-only Remote projection of current Cordis Loader plugin state |
| `@orbit/host-product-telemetry-otel` | yes | Explicit product usage events exported through OpenTelemetry HTTP logs |
| `@orbit/host-webserver` | yes | Web route-registration plugin: HTTP and upgrade routes, per-Peer index transform taps, and static dist fallback |

## interaction

| Package | Config | Description |
|---|---|---|
| `@orbit/action-cards` | yes | Optional action cards below answers: card state, user actions and status notices |
| `@orbit/commands` | no | Plugin-owned human command registry for Orbit UIs |
| `@orbit/permission-presets` | yes | User-facing permission presets (ctx.permissionPresets) for the Orbit: one product-level Permissions select bundling the sandbox-mode and approval-policy knobs, written through to their own session events |
| `@orbit/tool-ask-user` | yes | Model-facing ask_user_question tool over the ctx.userQuestions seam |
| `@orbit/user-approval` | yes | User-approval seam (ctx.approval) for the Orbit: one-shot permission decisions dispatched to composed answerers over the approval/request waterfall, fail-closed by default |
| `@orbit/user-questions` | no | Abstract user-questions seam (ctx.userQuestions) for asking the human during agent runs |

## jobs

| Package | Config | Description |
|---|---|---|
| `@orbit/jobs-local` | yes | Process-local implementation of the Orbit background job registry seam |
| `@orbit/tool-jobs` | yes | Model-facing background job control tools (job_output, job_list, job_kill) over the ctx.jobs registry |

## llm

| Package | Config | Description |
|---|---|---|
| `@orbit/hosted-llm-api-extensions` | no | Additive request-field registry for the official Hosted LLM API adapter |
| `@orbit/llm` | no | Provider-neutral LLM service interface for the Orbit |
| `@orbit/llm-hosted-account` | yes | Hosted account provider authentication and discovery |
| `@orbit/llm-hosted-api-key` | yes | Hosted api-key provider authentication and discovery |
| `@orbit/llm-mock` | yes | Keyless mock model route that answers every call with fixed text |
| `@orbit/llm-pi-ai` | yes | pi-ai-backed Hosted adapter for the Orbit LLM seam (design-verification twin of orbit-llm-hosted) |
| `@orbit/llm-retry` | yes | Provider-routed LLM request retry policy for the Orbit |
| `@orbit/llm-tachyon` | yes | Tachyon chat completions through an authenticated enterprise gateway |
| `@orbit/plugin-package-inventory-hosted` | yes | Active Loader-backed plugin package inventory for official Hosted LLM API requests |
| `@orbit/token-meter` | yes | Replay-aware token measurement service (ctx.tokenMeter) for the Orbit |

## lsp

| Package | Config | Description |
|---|---|---|
| `@orbit/lsp` | no | Abstract LSP capability seam (ctx.lsp) for the Orbit — language-server provider registry keyed by branded id and extension mapping, order-independent per-query selection, normalized definition/references/implementation/hover requests and results, and the LspError taxonomy |
| `@orbit/lsp-stdio` | yes | Generic stdio language-server provider for the Orbit LSP capability seam (ctx.lsp) — spawns configured servers, translates JSON-RPC, and serves transient-open goToDefinition/findReferences/goToImplementation/hover queries in the host filesystem namespace |
| `@orbit/tool-lsp` | yes | Model-facing lsp tool over the Orbit LSP capability seam (ctx.lsp) — one read-only tool with goToDefinition/findReferences/goToImplementation/hover operations, one-based UTF-16 cursor coordinates, bounded location rendering, and hover normalization |

## mcp

| Package | Config | Description |
|---|---|---|
| `@orbit/domain-mcp` | yes | Read-only domain evidence from an approved HTTPS MCP tool |
| `@orbit/mcp-account` | no | MCP connector accounts on the Plugins page: each connector's OAuth server in the connector account registry, authorized through the MCP manager |
| `@orbit/mcp-client` | yes | MCP client bridge: connects to MCP servers and registers their tools on ctx.tools |
| `@orbit/mcp-manager` | yes | MCP server manager: a settings-driven fleet of mcp-client instances with runtime status, restart, and probe |
| `@orbit/mcp-resources` | no | Scoped MCP resource discovery and reading through shared model tools |

## plan

| Package | Config | Description |
|---|---|---|
| `@orbit/plan-mode` | yes | Logged per-agent plan mode with deployment guidance, a direct slash command, and a user-reviewed exit |

## preset

| Package | Config | Description |
|---|---|---|
| `@orbit/agent-preset` | yes | Declare an Agent capability composition in Cordis YAML |
| `@orbit/agent-preset-registry` | yes | Declarative Agent preset registry and profile-backed editing |
| `@orbit/domain-orchestrator` | yes | Read-only source investigation through independent Orbit subagents |
| `@orbit/persona` | yes | Composition-authored deployment persona section for the Orbit |

## ptc-runtime

| Package | Config | Description |
|---|---|---|
| `@orbit/ptc-runtime-node` | yes | Node PTC execution with async function, REPL, scoped REPL and VM Script evaluators and optional retained state |

## sandbox

| Package | Config | Description |
|---|---|---|
| `@orbit/sandbox-local` | yes | Local process-sandbox backends for the Orbit sandbox seam: bwrap, the npm-distributed landlock-run launcher, macOS Seatbelt, or the Windows ACL restricted-token runner — functionally probed, fail-closed |
| `@orbit/sandbox-policy` | yes | Per-call sandbox policy resolver and current model context: deployment fallbacks plus each session's mode and workspace root, shared by every enforcing capability family |

## schedule

| Package | Config | Description |
|---|---|---|
| `@orbit/schedule` | yes | Host-wide durable reminders with shared management and delivery to existing or new Sessions |
| `@orbit/tool-schedule` | no | Model-facing scheduled task tools (schedule_create, schedule_list, schedule_view, schedule_edit) over the Host ctx.schedule service |

## sdk

| Package | Config | Description |
|---|---|---|
| `@orbit/sdk-jsonrpc-server` | yes | Stdio JSON-RPC server plugin for out-of-process Orbit SDK clients |

## session

| Package | Config | Description |
|---|---|---|
| `@orbit/message-quotes` | no | Selected-text quotation and Markdown blockquote presentation |
| `@orbit/session-checkpoint-policy` | no | Semantic session durability checkpoints before model requests and tool side effects |
| `@orbit/session-data-persisted` | no | Persisted SessionData service (ctx.sessionData): in-memory Session logs stored through the mounted session persistence backend |
| `@orbit/session-log-hosted` | yes | Incremental lossless session-log request extension for the official Hosted LLM API |
| `@orbit/session-persistence-jsonl` | yes | JSONL durable session persistence backend for the Orbit |
| `@orbit/session-persistence-mongo` | yes | Owner-scoped MongoDB Session event persistence for Orbit |
| `@orbit/session-persistence-sqlite` | yes | SQLite Session event storage backend for the Orbit |
| `@orbit/session-projection` | no | Session-projection seam: the merge-extensible projection type table, the provider contract, and the ctx.sessionProjections registry serving whole current values of log-derived per-session state |
| `@orbit/session-projection-cache` | yes | Persisted projection cache (ctx.sessionProjectionCache): durable per-session checkpoint records on the session_projcache storage domain (per-record layout), throttled write-behind, and the cached listing read |
| `@orbit/session-stats` | no | Whole-log conversation counts and wall times projection (sessionStats) for the Orbit |
| `@orbit/session-telemetry-otel` | yes | Feedback-authorized Session logs over byte-bounded OpenTelemetry HTTP requests |
| `@orbit/session-title` | yes | Log-backed session title service and provider registry for the Orbit |
| `@orbit/session-title-first-prompt-llm` | yes | First-message LLM provider plugin for Orbit session titles |
| `@orbit/session-turn-outline` | no | Whole-log turn outline projection (turnOutline) for the Orbit |
| `@orbit/tool-session-control` | no | Send model-authored messages to ordinary Web Sessions with acceptance receipts |
| `@orbit/working-directory` | yes | Session working directories with durable changes and change notices |

## session-query

| Package | Config | Description |
|---|---|---|
| `@orbit/session-log-export` | yes | Web Session-log ZIP export and Session Markdown copy |
| `@orbit/session-query-sqlite` | yes | Concrete ctx.sessionQuery backend with SQLite FTS5 search |
| `@orbit/tool-session-list` | no | Read-only paginated Workspace and Session metadata tools |

## settings

| Package | Config | Description |
|---|---|---|
| `@orbit/settings` | no | Abstract user-settings seam (ctx.settings) for the Orbit |

## shared-texture

| Package | Config | Description |
|---|---|---|
| `@orbit/shared-texture` | no | Host and Client shared-texture Cordis services (ctx.sharedTexture) and renderer bridge types |

## shell

| Package | Config | Description |
|---|---|---|
| `@orbit/bash-local` | yes | Local-subprocess implementation of the Orbit bash executor seam |
| `@orbit/bash-sandbox` | yes | Sandbox-consuming implementation of the Orbit bash executor seam (confines every command via ctx.sandbox, reports denial/enforcement result facts) |
| `@orbit/pwsh-local` | yes | Local PowerShell implementation of the Orbit bash executor seam |
| `@orbit/pwsh-sandbox` | yes | Sandbox-consuming implementation of the Orbit PowerShell executor seam (confines every command via ctx.sandbox, reports denial/enforcement result facts) |
| `@orbit/shell-env` | yes | Tool-independent managed ORBIT_HARNESS_* shell environment registry |
| `@orbit/tool-bash` | yes | Model-facing bash tool with optional generic background-job and sandbox-escalation support |
| `@orbit/tool-bash-persistent` | yes | Model-facing owner-scoped persistent Bash tool backed by the Harness PTY service |
| `@orbit/tool-pwsh` | yes | Model-facing pwsh tool over the bash executor seam |
| `@orbit/tool-pwsh-persistent` | yes | Model-facing owner-scoped persistent PowerShell tool backed by the Harness PTY service |

## skill

| Package | Config | Description |
|---|---|---|
| `@orbit/skill` | yes | Agent skill provider registry for the Orbit |
| `@orbit/skill-filesystem` | yes | Local filesystem skill provider for the Orbit |
| `@orbit/skill-office` | yes | Bundled Word, PowerPoint, and Excel workflows and Office operation guidance |
| `@orbit/tool-skill` | yes | Model-facing skill loading tool for the Orbit |
| `@orbit/tool-workspace-dependencies` | yes | The load_workspace_dependencies tool: absolute paths into a bundled Python, Node.js, and pnpm payload |

## spill

| Package | Config | Description |
|---|---|---|
| `@orbit/spill-local` | yes | Local-filesystem implementation of the Orbit spill storage seam (private session-scoped files) |
| `@orbit/spill-policy` | yes | Token-budgeted tool-result retention with recoverable text and image paths |

## ssh

| Package | Config | Description |
|---|---|---|
| `@orbit/fs-ssh` | no | Filesystem provider over the shared POSIX SSH helper |
| `@orbit/sandbox-ssh` | no | Remote POSIX sandbox argv provider over the shared SSH helper |
| `@orbit/ssh` | yes | Shared OpenSSH connection and versioned POSIX remote helper |
| `@orbit/subprocess-ssh` | no | Subprocess and terminal provider over the shared POSIX SSH helper |

## storage

| Package | Config | Description |
|---|---|---|
| `@orbit/storage` | no | Storage hub (ctx.storage): named backend registry plus mounted data-form facilities for the Orbit |
| `@orbit/storage-domain` | yes | Domain data form (ctx.storage.domain): schema-validated, event-emitting KV domains over storage backends for the Orbit |
| `@orbit/storage-json` | yes | JSON file KV storage backend for the Orbit storage hub |
| `@orbit/storage-mongo` | no | MongoDB key-value storage for Orbit domains |
| `@orbit/storage-sqlite` | yes | SQLite storage backend (kv facet) for the Orbit storage hub |

## subagent

| Package | Config | Description |
|---|---|---|
| `@orbit/subagent` | yes | Abstract subagent seam (ctx.subagents): named-provider registry for delegating to child agents |
| `@orbit/subagent-acp` | yes | Out-of-process ACP subagent backend: drives a child agent in a spawned subprocess over the Agent Client Protocol |
| `@orbit/subagent-claude-code` | yes | One-shot Claude Code subagent provider over the official Agent SDK |
| `@orbit/subagent-codex` | yes | One-shot Codex subagent provider over the official app-server protocol |
| `@orbit/subagent-fork-in-process` | yes | In-process fork subagent backend: runs a child agent seeded with a prefix of the parent's log |
| `@orbit/subagent-orbit-sdk` | yes | Out-of-process SDK subagent backend: drives a child Orbit runtime subprocess over stdio JSON-RPC through the TypeScript SDK client |
| `@orbit/subagent-spawn-in-process` | yes | In-process spawn subagent backend: runs a fresh child agent on ctx.agents |
| `@orbit/tool-subagent` | yes | Model-facing subagent delegation tool over the ctx.subagents seam |
| `@orbit/tool-subagent-control` | yes | Shared messaging, interruption, and child discovery tools for subagents |

## subprocess

| Package | Config | Description |
|---|---|---|
| `@orbit/subprocess-local` | no | Local-subprocess implementation of the Orbit subprocess seam |

## team

| Package | Config | Description |
|---|---|---|
| `@orbit/agent-team` | yes | Shared task DAG and change waits for subagent trees |
| `@orbit/tool-agent-team` | yes | Scoped model-facing Agent Teams tools over ctx.agentTeams |

## telemetry

| Package | Config | Description |
|---|---|---|
| `@orbit/otel` | yes | Cordis service for independent ordinary-event and byte-bounded Session-log OTLP channels |

## terminal

| Package | Config | Description |
|---|---|---|
| `@orbit/terminal` | no | Persistent PTY session seam for the Orbit — owner-scoped ids, backend registry, interactive sends, reads, signals, and awaited cleanup |
| `@orbit/terminal-bash` | yes | Persistent shell PTY backend over the Orbit subprocess terminal primitive |

## test-support

| Package | Config | Description |
|---|---|---|
| `@orbit/llm-replay` | yes | Replay LLM plugin: short-circuits llm/stream with model chunks reconstructed from a recorded session JSONL (keyless snapshot tests) |

## todo

| Package | Config | Description |
|---|---|---|
| `@orbit/tool-todo` | yes | Model-facing todo_write tool over the Orbit event-sourced session log |

## typert

| Package | Config | Description |
|---|---|---|
| `@orbit/typert-loader` | yes | Loader integration for generated Typert package contributions |

## web

| Package | Config | Description |
|---|---|---|
| `@orbit/tool-web` | yes | Model-facing web tools (web_search, web_fetch) over the Orbit web capability seam (ctx.web) |
| `@orbit/web` | yes | Abstract web access capability seam (ctx.web) for the Orbit — search/fetch provider registry, registration-order-independent selection, request/result vocabulary, and the WebError taxonomy |
| `@orbit/web-fetch-http` | yes | Anonymous HTTP(S) fetch provider for the Orbit web capability seam (ctx.web) |
| `@orbit/web-hosted-api` | yes | Hosted Search and Fetch API providers for the Orbit web capability seam (ctx.web) |
| `@orbit/web-search-hosted` | yes | Hosted-backed search provider (native web_search via the Anthropic-compatible API) for the Orbit web capability seam (ctx.web) |

## workflow

| Package | Config | Description |
|---|---|---|
| `@orbit/tool-workflow` | yes | Model-facing workflow tool: run a JavaScript orchestration script over ctx.workflowEngine |
| `@orbit/workflow-ptc` | yes | Workflow orchestration in the shared sandboxed Node PTC runtime |

## workspace

| Package | Config | Description |
|---|---|---|
| `@orbit/workspace` | yes | Workspace entity registry (ctx.workspaceRegistry): durable workspace records with validated session attachment over the domain data form for the Orbit |
