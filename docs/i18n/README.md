# English documentation

Orbit publishes English documentation, product copy, prompts and examples. Maintain one Markdown page for each topic and link directly to it. Store package display text in `locale/en.json`. Use the existing English dictionary for client copy.

## Scope and exclusions

User data and external service responses may contain arbitrary Unicode. Preserve the supplied text when displaying filenames, message content, identifiers or command output.

Run `pnpm run verify-english-docs` to check tracked documentation and locale resource paths. Run `pnpm run docs:check` to validate the published site.
