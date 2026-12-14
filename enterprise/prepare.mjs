// Bootstrap with plain Node, before dependencies exist. Only the generated
// directory contains copies. The full development checkout stays untouched.
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
const repo = resolve(here, '..')
const workspace = join(here, 'workspace')
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, obj) => writeFileSync(file, JSON.stringify(obj, null, 2) + '\n')

const sources = new Map()
const patterns = ['packages/*/*', 'native/system/packages/*', 'vendor/*']
for (const path of globSync(patterns.map(dir => dir + '/package.json'), { cwd: repo })) {
  const manifest = read(join(repo, path))
  const dir = path.replaceAll('\\', '/').slice(0, -'/package.json'.length)
  sources.set(manifest.name, { dir, manifest })
}

// Only the two enterprise profiles are launchable here. The full CLI also
// declares dependencies on every other profile and its tools.
const cli = read(join(repo, 'apps/cli/package.json'))
const runtime = [
  '@orbit/portal-auth', '@orbit/enterprise-app', '@orbit/app-boot',
  '@orbit/cordis', '@orbit/official-bundles', '@orbit/home-paths',
  '@orbit/http-proxy', '@orbit/launch-environment', '@orbit/cmdline',
  '@orbit/cordis-plugin-loader', '@orbit/cordis-plugin-include', '@orbit/cordis-plugin-timer',
  'node-addon-require-builtin',
]
const selected = new Set(['@orbit/client-portal'])
const launcher = { name: cli.name, version: cli.version, type: 'module', private: true, dependencies: {} }
for (const name of runtime) {
  if (!cli.dependencies[name]) throw new Error('Missing CLI dependency ' + name)
  launcher.dependencies[name] = cli.dependencies[name]
  if (sources.has(name)) selected.add(name)
}

function copy(dir, file) {
  const src = join(repo, dir, file)
  if (existsSync(src)) cpSync(src, join(workspace, dir, file), { recursive: true })
}
const host = []
for (const name of selected) {
  const source = sources.get(name)
  if (!source) throw new Error('Missing workspace package ' + name)
  const { dir, manifest } = source
  const dest = join(workspace, dir)
  mkdirSync(dest, { recursive: true })
  // Peer implementations are installed explicitly in the development tree.
  // Preserve them without introducing a package's unrelated tests or demos.
  const peers = {}
  for (const [key, spec] of Object.entries(manifest.peerDependencies ?? {})) {
    if (manifest.devDependencies?.[key] || spec.startsWith('workspace:')) {
      peers[key] = manifest.devDependencies?.[key] ?? spec
    }
  }
  manifest.devDependencies = peers
  for (const section of ['dependencies', 'optionalDependencies', 'devDependencies']) {
    for (const [key, spec] of Object.entries(manifest[section] ?? {})) {
      if (spec.startsWith('workspace:')) selected.add(key)
    }
  }
  write(join(dest, 'package.json'), manifest)
  for (const file of ['src', 'locale', 'cordis.patch.yml', 'tsdown.config.ts', 'prebuilds.json', 'bin.js']) copy(dir, file)
  if (!dir.startsWith('native/') && name !== '@orbit/client-portal') host.push('workspace/' + dir)
}
copy('native/system', 'scripts/build.ts')
// Resolve bundled workspace imports against this install, including the
// dependencies of the YAML plugin and the JSONL session worker.
cpSync(join(repo, 'tsconfig.base.json'), join(workspace, 'tsconfig.json'))
const bin = join(workspace, 'apps/cli')
mkdirSync(join(bin, 'src'), { recursive: true })
write(join(bin, 'package.json'), launcher)
for (const file of ['profile-boot.ts', 'process-shutdown.ts']) copy('apps/cli', 'src/' + file)
cpSync(join(here, 'launcher.ts'), join(bin, 'src/bin.ts'))
host.push('workspace/apps/cli')
write(join(here, 'packages.json'), host.sort())
console.log('Prepared ' + selected.size + ' enterprise packages.')
