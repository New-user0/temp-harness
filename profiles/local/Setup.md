# Local discovery profile

Use this profile on a trusted, single-user machine. The four local settings files are editable. Do not commit local settings, model tokens, personal records or session data. Keep this repository private while it includes these mappings.

## Run the GitHub download

Select the `enterprise-only1` branch, choose **Code** and **Download ZIP**, then extract the entire directory. No second archive or Git client is needed. Use Node.js 24.22.3 and pnpm 11.28.4 with your approved npm registry. Run the following commands from the directory containing package.json.

```powershell
pnpm install --frozen-lockfile
pnpm setup:local
pnpm check:knowledge
```

The setup command keeps existing local files. It creates these files on first run.

| File | Action |
| --- | --- |
| `.env.local` | Set the two Tachyon gateway URLs, consumer key and secret, API key, use case ID, token method and optional CA file. Keep `ORBIT_CONFIG_DIR=config/local`. Port 8090 avoids the reported Erwin default. |
| `config/local/models.json` | Replace both example IDs, limits and model capabilities with approved values. For one model, keep one entry and remove routes or update all routes. |
| `config/local/mcp.json` | Check the local Neo4j endpoint. Review server access and the selected metadata before testing. Disable any unavailable connection. |
| `config/local/knowledge.json` | Review the terminology and evidence rules. Only approved users and model endpoints should see this material. |

If you previously used a version with placeholder settings, use a fresh extraction. Copy across only your own credentials and approved model settings. Check environment variables if an edited setting appears ineffective. They take precedence over local files.

```powershell
pnpm build
pnpm check:local
pnpm check:mcp
pnpm local
```

Expect 33 graph labels, 61 directed paths and Neo4j as the only enabled server. Start the local Neo4j MCP before check:mcp. Check that the exact Streamable HTTP route is http://127.0.0.1:8101/mcp and that the approved tools are search and get_neighbors. Change the path in mcp.json if the server advertises another path. Discovery makes no tool calls. Open http://127.0.0.1:8090/ and run the acceptance cases with approved test identifiers.

Use a read-only database role, NEO4J_MCP_READ_ONLY=true, and label and property restrictions on the server. The profile permits local unauthenticated loopback per the intake. Restrict access to your machine. Do not expose this profile as a shared portal configuration. Private terms and any retrieved evidence can reach the selected Tachyon model and local chat history. Local history can persist between upgrades if ORBIT_LOCAL_HOME is set. Keep that history private.

## Source decisions

| Source | Profile state | What must be checked before use |
| --- | --- | --- |
| Neo4j | Enabled locally on 8101 | Verify the server's own privileges and the exact path. Only projected search and neighbors are allowed. No Cypher or graph writes. |
| Confluence and GitHub | Disabled on 8102 and 8104 | These local servers reportedly use personal tokens. Verify caller visibility and ensure writes stay disabled. For local single-user testing, enable only the entry you have reviewed. Keep upstream tokens on that MCP. |
| Jira | Disabled on 8103 | Replace REPLACE with the approved project key. Verify its service identity and read scope. Search is project-constrained. |
| Erwin | Disabled on 8080 | The intake and Mongo notes differ on direct availability. Verify the listener, enabled operations and token scope. Use ERWIN_MCP_TOKEN for a caller token accepted by ERWIN_MCP_AUTH_TOKENS. Keep the upstream API key on the server. Disable the generic erwin_call operation on the server. |
| AutoSys | No connection added | Port 8105 was supplied. The exact approved status tool name and schemas were missing. Keep AUTOSYS_MCP_READ_ONLY=true and block event operations. Supply sanitized read tool schemas and no-match and error examples. No live status claim yet. |
| CAMP MongoDB | No connection added | The current Orbit adapter name would be mongodb. Confirm the HTTP endpoint, approved collection, equality field and permitted properties. The source is staging and curated metadata that feeds Neo4j. Correlated copies do not count as independent confirmation. |
| DDA MongoDB | No connection added | Separate data, server instance and scope. Keep mongodb-dda separate. The intake says both Mongo servers allow writes. Set MDB_MCP_READ_ONLY=true and use read-only database roles before testing. Exclude test, backup, user-session, audit and agent configuration collections. Require server-side field projection. |
| Acceldata, ServiceNow, Airflow, GCP Dataplex and SharePoint | No direct server supplied | Do not treat a copy as live status or as a verified violation count. |

Each server owns its underlying system credentials. Orbit resolves only the configured MCP transport credential, when needed. A shared identity does not enforce each user's upstream record permissions. Use a separate HTTPS configuration with allowed users for shared deployment. Verify every shared identity and permitted dataset before enabling it.

## First question

Ask "Help me understand the business impact of a data quality control failure for a policy named Control1234."

An acceptable answer should identify the exact policy or rule match and environment first. Separate potential exposure from confirmed failure. Where a path exists, cite the rule, table, report and responsible team with the evidence for each connection. State which Tier-1 classifications and failure metrics remain unverified. If the rule cannot be resolved, ask for the policy ID, database or table. No incident or report impact is asserted by this handover.

See Review.md for the evidence and Acceptance.md for the full case set.
