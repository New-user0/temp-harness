/** The publisher verifies its entry points in CI without a full workspace installation. */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { load } from 'js-yaml'
import { z } from 'zod'
import { expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '../../..')
const step = z.object({
  uses: z.string().optional(), run: z.string().optional(),
  'working-directory': z.string().optional(),
  with: z.object({ path: z.string().optional() }).loose().optional(),
}).loose()
const workflowSchema = z.object({ jobs: z.record(z.string(), z.object({ steps: z.array(step).optional() }).loose()) })

it.each([
  ['ci.yml', 'publisher-isolated'],
  ['ci-windows.yml', 'windows-publisher'],
] as const)('%s runs preflights before installing only the publisher in its own checkout', (file, job) => {
  const workflow = workflowSchema.parse(load(readFileSync(resolve(root, '.github/workflows', file), 'utf8')))
  const steps = workflow.jobs[job]!.steps!
  const checkout = steps.findIndex(entry => entry.uses?.startsWith('actions/checkout@'))
  const preflight = steps.findIndex(entry => entry.run === 'node apps/desktop-publisher/tests/preinstall.mjs')
  const install = steps.findIndex(entry => entry.run === 'pnpm --filter @orbit/desktop-publisher --fail-if-no-match install --prod --frozen-lockfile --ignore-scripts')
  const smoke = steps.findIndex(entry => entry.run === 'node --import tsx tests/isolated-install.mjs')

  expect(checkout).toBeGreaterThanOrEqual(0)
  expect(steps[checkout]?.with).toMatchObject({ path: 'publisher-isolated', 'persist-credentials': false })
  expect(preflight).toBeGreaterThan(checkout)
  expect(install).toBeGreaterThan(preflight)
  expect(smoke).toBeGreaterThan(install)
  expect(steps.filter(entry => /\b(?:pnpm|npm|yarn)\b[^\n]*\b(?:install|i|ci)\b/.test(entry.run ?? ''))).toEqual([steps[install]])
  expect(steps[preflight]?.['working-directory']).toBe('publisher-isolated')
  expect(steps[install]?.['working-directory']).toBe('publisher-isolated')
  expect(steps[smoke]?.['working-directory']).toBe('publisher-isolated/apps/desktop-publisher')
  for (const file of ['preinstall.mjs', 'isolated-install.mjs']) expect(existsSync(resolve(import.meta.dirname, file))).toBe(true)
})
