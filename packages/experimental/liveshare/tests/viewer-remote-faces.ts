/** Generate the assembled viewer's Remote contributions without a workspace build. @module */

import { writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { FaceModelEmitter, WorkspaceAnalyzer } from '../../../typert/generator/src/index.ts'

/**
 * Write the requested Host packages' generated Remote faces into `dir`.
 * @param workspaceRoot - Repository root the generator discovers packages under.
 * @param dir - Staging directory the face modules are written to.
 * @param packages - Host packages imported by the viewer's Client plugins.
 * @returns Face module paths by package name.
 */
export function generateViewerRemoteFaces(workspaceRoot: string, dir: string, packages: string[]): ReadonlyMap<string, string> {
  const [host] = new WorkspaceAnalyzer({
    root: workspaceRoot, packages, faces: ['host'], checkDiagnostics: false, rejectBuildOutputs: true,
  }).analyze().faces
  if (!host) throw new Error('viewer page: no Host packages contributed Remote faces')
  const emitter = new FaceModelEmitter(host)
  const faces = new Map<string, string>()
  // Generated faces use the current source factory without requiring built workspace artifacts.
  const factoryPath = relative(dir, join(workspaceRoot, 'packages/typert/protocol/src/remote-info.ts')).split(sep).join('/')
  const factorySpecifier = factoryPath.startsWith('.') ? factoryPath : `./${factoryPath}`
  for (const name of packages) {
    const artifact = emitter.emit(name)
    if (artifact.remote === undefined) continue
    const file = join(dir, `${artifact.package.replaceAll('/', '__')}.js`)
    const source = artifact.remote.js.replace(
      /from (['"])@orbit\/typert-protocol\/remote-info\1/g,
      `from ${JSON.stringify(factorySpecifier)}`,
    )
    writeFileSync(file, source)
    faces.set(artifact.package, file)
  }
  return faces
}
