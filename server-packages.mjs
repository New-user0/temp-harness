import { globSync } from 'node:fs'
import { dirname } from 'node:path'

// The React portal is imported by the host, and native modules build separately.
export const serverPackages = globSync([
  'workspace/apps/cli/package.json',
  'workspace/packages/*/*/package.json',
  'workspace/vendor/*/package.json',
]).map(file => dirname(file).replaceAll('\\', '/'))
  .filter(dir => dir !== 'workspace/packages/client/portal')
  .sort()
