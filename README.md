# Orbit Enterprise

Run real chat locally with Tachyon or serve multiple users behind an existing SSO portal. The ZIP contains the portal server, the React route, isolated session workers, Tachyon routing, MongoDB persistence, conversation compaction and read-only MCP tools. You can install and run it from an extracted ZIP without Git.

**[Start with SETUP.md](SETUP.md)** for the complete ZIP installation, native Tachyon plugin and model settings, read-only knowledge sources, ordered checks and first questions. The same guide includes the optional shared portal setup.

Use `pnpm local` for real single-user chat, `pnpm start` for the portal service and `pnpm demo` for simulated replies. Keep the discovery profile and your working settings private.

The [profile review](profiles/local/Review.md) records the evidence behind the mappings. The [acceptance cases](profiles/local/Acceptance.md) cover additional questions for testing.
