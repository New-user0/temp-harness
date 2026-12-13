import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LOADER_SMOKE_TEST_TIMEOUT_MS, runLoaderSmoke } from '@orbit/loader-smoke'
const binScript = fileURLToPath(new URL('./fixtures/orbit-badge/snapshot.ts', import.meta.url))
const configPath = fileURLToPath(new URL('./fixtures/orbit-badge/cordis.yml', import.meta.url))
const defaultConfigPath = fileURLToPath(new URL('./fixtures/orbit-badge/default.cordis.yml', import.meta.url))
const tsconfigPath = fileURLToPath(new URL('../../../tsconfig.json', import.meta.url))
const badgeAssetsPath = fileURLToPath(new URL('../../../packages/experimental/skill-badge/assets/', import.meta.url))

describe('orbit badge assembled snapshot', () => {
  it('advertises and loads the opt-in bundled skill through the shipped app', async () => {
    const disabled = await runLoaderSmoke({
      label: 'disabled orbit badge skill snapshot',
      tempDirPrefix: 'headless-snapshot-orbit-badge-disabled-',
      binScript,
      libBinScript: binScript,
      configPath: defaultConfigPath,
      tsconfigPath,
    })
    const enabled = await runLoaderSmoke({
      label: 'orbit badge skill snapshot',
      tempDirPrefix: 'headless-snapshot-orbit-badge-',
      binScript,
      libBinScript: binScript,
      configPath,
      tsconfigPath,
    })
    const disabledSnapshot: unknown = JSON.parse(disabled.stdout)
    const enabledSnapshot: unknown = JSON.parse(
      enabled.stdout.replaceAll(JSON.stringify(badgeAssetsPath).slice(1, -1), '{{badgeAssetsPath}}'),
    )

    expect(disabled.stderr).toBe('')
    expect(enabled.stderr).toBe('')
    expect(disabledSnapshot).toMatchInlineSnapshot(`
      {
        "catalog": null,
        "result": {
          "content": [
            {
              "text": "Error: skill "orbit-badge" is unknown or no longer available",
              "type": "text",
            },
          ],
          "error": {
            "info": {
              "code": "SKILL_NOT_FOUND",
              "name": "SkillError",
            },
            "message": "skill "orbit-badge" is unknown or no longer available",
          },
          "isError": true,
        },
        "summary": null,
      }
    `)
    expect(enabledSnapshot).toMatchInlineSnapshot(`
      {
        "catalog": [
          {
            "text": "<system-reminder>
      A skill is a reusable set of task-specific instructions. The following skills are available in this session:

      <available_skills>
      - \`orbit-badge\`: Add the official “powered by orbit” badge to documents, pull requests, merge requests, and other content produced with Orbit. Use whenever creating a pull request or merge request. Also use when the user asks for a orbit badge, powered-by-orbit attribution, or a reusable orbit badge asset or snippet.
      </available_skills>

      If the user names a skill, or the task clearly matches a skill's description, call the \`skill\` tool with the exact skill name before taking task actions. Load all applicable skills, then follow their full instructions. This catalog contains summaries only; do not infer or follow a skill's instructions until it has been loaded.
      A user may also invoke a skill directly; its <skill_content> block then appears in this conversation. Follow it, and do not call the \`skill\` tool again for that skill.
      </system-reminder>",
            "type": "text",
          },
        ],
        "result": {
          "content": [
            {
              "text": "<skill_content name="orbit-badge">
      <skill_resources>
      Base directory for this skill: {{badgeAssetsPath}}
      Resolve relative paths mentioned by this skill against the base directory before using them. Load referenced resources only as needed.
      </skill_resources>

      <skill_instructions>
      # orbit Badge

      Add the official “powered by orbit” badge without recreating or restyling it.

      ## Assets

      - Local PNG: [\`orbit-badge.png\`](orbit-badge.png), 256×256 Orbit icon
      - Shields.io image URL: \`https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white\`
      - Project URL: \`https://github.com/New-user0/temp-harness\`

      ## Markdown

      Use this linked badge in Markdown:

      \`\`\`markdown
      [![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)](https://github.com/New-user0/temp-harness)
      \`\`\`

      If attribution should not be linked, use:

      \`\`\`markdown
      ![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)
      \`\`\`

      ## Usage rules

      - For GitHub or GitLab Markdown, use the Shields.io URL and link it to the project URL unless the user asks for an unlinked image.
      - For Feishu and other systems that import remote images unreliably, upload \`orbit-badge.png\` from this skill directory instead of generating another badge.
      - Display the local icon at 20×20 beside the text “powered by orbit”. Keep the remote badge at its original aspect ratio.
      - Place the badge at the end of the attributed document or section unless the user specifies another position.
      - Do not substitute another color, logo, label, or project URL.

      </skill_instructions>
      </skill_content>",
              "type": "text",
            },
          ],
          "isError": false,
          "value": {
            "content": "# orbit Badge

      Add the official “powered by orbit” badge without recreating or restyling it.

      ## Assets

      - Local PNG: [\`orbit-badge.png\`](orbit-badge.png), 256×256 Orbit icon
      - Shields.io image URL: \`https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white\`
      - Project URL: \`https://github.com/New-user0/temp-harness\`

      ## Markdown

      Use this linked badge in Markdown:

      \`\`\`markdown
      [![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)](https://github.com/New-user0/temp-harness)
      \`\`\`

      If attribution should not be linked, use:

      \`\`\`markdown
      ![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)
      \`\`\`

      ## Usage rules

      - For GitHub or GitLab Markdown, use the Shields.io URL and link it to the project URL unless the user asks for an unlinked image.
      - For Feishu and other systems that import remote images unreliably, upload \`orbit-badge.png\` from this skill directory instead of generating another badge.
      - Display the local icon at 20×20 beside the text “powered by orbit”. Keep the remote badge at its original aspect ratio.
      - Place the badge at the end of the attributed document or section unless the user specifies another position.
      - Do not substitute another color, logo, label, or project URL.
      ",
            "name": "orbit-badge",
            "provider": "orbit-badge",
            "resourceBase": {
              "kind": "directory",
              "path": "{{badgeAssetsPath}}",
            },
          },
        },
        "summary": {
          "description": "Add the official “powered by orbit” badge to documents, pull requests, merge requests, and other content produced with Orbit. Use whenever creating a pull request or merge request. Also use when the user asks for a orbit badge, powered-by-orbit attribution, or a reusable orbit badge asset or snippet.",
          "invocation": {
            "modelInvocable": true,
            "userInvocable": true,
          },
          "name": "orbit-badge",
          "provider": "orbit-badge",
          "resourceBase": {
            "kind": "directory",
            "path": "{{badgeAssetsPath}}",
          },
          "source": "bundled",
        },
      }
    `)
  }, LOADER_SMOKE_TEST_TIMEOUT_MS * 2)
})
