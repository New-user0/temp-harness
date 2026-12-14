# Orbit

Orbit is a plugin-based coding agent for the browser, desktop, and command line. Run it locally and connect it to a model provider or a self-hosted API.

<a id="run-from-source"></a>

## Run

Use Node.js `^24.22.3 || >=26.13.1` and pnpm `11.28.4` from the root of this checkout. Review the [safety notice](SAFETY.md) before giving an agent access to your workspace.

```sh
pnpm install
pnpm run build
pnpm orbit-harness web
```

### Enterprise workspace

For the portal service, start from a fresh checkout with the Node and pnpm versions above.
Configure your approved npm registry in your user settings. Run these commands instead of the full checkout install.

```sh
node enterprise/prepare.mjs
cd enterprise
pnpm install --frozen-lockfile
pnpm run build
pnpm test
```

Run `pnpm start` in that directory with the portal environment configured. On Linux and macOS the native build needs a C compiler and Node headers. Rerun preparation from the repository root after changing Orbit source. The generated workspace selects the portal gateway, session worker, React route and their dependencies. The other profiles remain in the main source tree.

The private packages in `enterprise/packages` use Orbit names and workspace aliases for upstream imports. Each manifest records the original package, version and npm integrity value under `orbitUpstream`. The original licenses remain with the libraries. The local Lexical and executable packager include Orbit's existing patches. The native loader uses the upstream product identity and resolves platform bindings from the package that declares them.

Panzoom and Lexical are available to frontend builds. Lefthook, the executable packager and tsrs are available through `pnpm exec`. Installing the enterprise service leaves Git hooks unchanged.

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
