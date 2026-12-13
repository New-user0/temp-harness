# Orbit

English | [中文](README.zh.md)

Orbit is a plugin-based coding agent for the browser, desktop, and command line. Run it locally and connect it to a model provider or a self-hosted API.

<a id="run-from-source"></a>

## Run

Use Node.js `^24.22.3 || >=26.13.1` and pnpm `11.28.5` from the root of this checkout. Review the [safety notice](SAFETY.md) before giving an agent access to your workspace.

```sh
pnpm install
pnpm run build
pnpm orbit-harness web
```

Open [Orbit](http://127.0.0.1:3180) and go to **Settings → Models → Add model provider**. Choose a provider or a compatible custom API. Save the settings and select a model before sending a message. See [Configure models](docs/user/guide/providers.md) for credentials and custom endpoints.

Use `pnpm orbit-harness web --port 3181` if the default port is busy. Use `pnpm orbit-harness --help` for other profiles. The shorter `pnpm orbit` command accepts the same arguments.

Office conversion requires a [local engine](packages/document/office-kit/README.md). Set `ORBIT_HARNESS_OFFICE_ENGINE` to its absolute directory before starting Orbit.

## Local data

Orbit stores credentials, sessions, settings, and plugins under `~/.orbit-harness`. Set `ORBIT_HARNESS_HOME` to use a different directory. Keep each installation in its own directory. Earlier session files are not imported.

## Development

- [Architecture](docs/architecture.md)
- [Development](docs/development.md)
- [Python SDK](python/README.md)
- [Project repository](https://github.com/New-user0/temp-harness)
