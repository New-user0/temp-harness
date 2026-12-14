import { globSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

// Match the host build's lib/types layout, including subpath exports used
// directly by other packages. Do not compile the desktop and website projects.
const packages = JSON.parse(readFileSync(new URL('./packages.json', import.meta.url)))
const native = 'workspace/native/system/packages/entry'
const roots = [...packages, native].map(dir => dir + '/src')
const files = globSync(roots.map(dir => dir + '/**/*.ts'))
const config = ts.readConfigFile('workspace/tsconfig.json', ts.sys.readFile)
const options = {
  paths: config.config.compilerOptions.paths,
  pathsBasePath: join(process.cwd(), 'workspace'),
  target: ts.ScriptTarget.ES2024,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  rewriteRelativeImportExtensions: true,
  skipLibCheck: true,
  types: [],
}
// Host packages are checked by their individual development projects. This
// smaller workspace emits them together and checks the React route separately.
const portal = ts.createProgram(['workspace/packages/client/portal/src/index.ts'], {
  ...options, strict: true, noEmit: true, allowImportingTsExtensions: true, jsx: ts.JsxEmit.ReactJSX,
})
const program = ts.createProgram(files, { ...options, noCheck: true })
const result = program.emit(undefined, (filename, contents) => {
  filename = relative(process.cwd(), filename).replaceAll('\\', '/')
  const split = filename.indexOf('/src/')
  if (!filename.startsWith('workspace/') || split < 0) throw new Error('Unexpected output ' + filename)
  const dir = filename.slice(0, split)
  ts.sys.writeFile(join(dir, dir === native ? 'lib' : 'lib/types', filename.slice(split + 5)), contents)
})
const diagnostics = [...ts.getPreEmitDiagnostics(portal), ...program.getSyntacticDiagnostics(), ...result.diagnostics]
if (result.emitSkipped || diagnostics.length) {
  throw new Error(ts.formatDiagnostics(diagnostics, {
    getCurrentDirectory: process.cwd, getCanonicalFileName: path => path, getNewLine: () => '\n',
  }))
}
