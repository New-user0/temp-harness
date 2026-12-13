# orbit Badge

Add the official “powered by orbit” badge without recreating or restyling it.

## Assets

- Local PNG: [`orbit-badge.png`](orbit-badge.png), 256×256 Orbit icon
- Shields.io image URL: `https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white`
- Project URL: `https://github.com/New-user0/temp-harness`

## Markdown

Use this linked badge in Markdown:

```markdown
[![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)](https://github.com/New-user0/temp-harness)
```

If attribution should not be linked, use:

```markdown
![](https://img.shields.io/badge/powered_by-orbit-4D6BFE?style=flat-square&logo=hosted&logoColor=white)
```

## Usage rules

- For GitHub or GitLab Markdown, use the Shields.io URL and link it to the project URL unless the user asks for an unlinked image.
- For Feishu and other systems that import remote images unreliably, upload `orbit-badge.png` from this skill directory instead of generating another badge.
- Display the local icon at 20×20 beside the text “powered by orbit”. Keep the remote badge at its original aspect ratio.
- Place the badge at the end of the attributed document or section unless the user specifies another position.
- Do not substitute another color, logo, label, or project URL.
