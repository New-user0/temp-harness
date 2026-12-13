import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { BUILD_BACKED_NODE_COMPAT_VERSION } from './run-gates.ts'

interface Step {
  name?: string
  uses?: string
  if?: string
  run?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
}

interface CompatibilityJob {
  'runs-on': string
  if: string
  env: Record<string, string>
  strategy: {
    'fail-fast': boolean
    'max-parallel': number
    matrix: { include: Array<{ node: string | number; name: string; runner: string; gate_concurrency: string; build: string }> }
  }
  steps: Step[]
}

const workflow = yaml.load(readFileSync(resolve(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8')) as {
  jobs: { 'node-compat': CompatibilityJob }
}
// Python keeps its own required verdict in ci-python.yml.
const pythonWorkflow = yaml.load(readFileSync(resolve(import.meta.dirname, '../.github/workflows/ci-python.yml'), 'utf8')) as {
  jobs: { 'python-sdk': { 'runs-on': string } }
}
const job = workflow.jobs['node-compat']

describe('Node compatibility on GitHub-hosted runners', () => {
  it('runs the build-backed compatibility floor release and declares it for installed CLI users', () => {
    expect(job.strategy.matrix.include.filter(entry => String(entry.node) === BUILD_BACKED_NODE_COMPAT_VERSION)).toHaveLength(1)
    expect(job.strategy.matrix.include.filter(entry => entry.build === '1').map(entry => String(entry.node))).toEqual([BUILD_BACKED_NODE_COMPAT_VERSION])
    expect(job.env.ORBIT_HARNESS_NODE_COMPAT_BUILD).toBe('${{ matrix.build }}')
    for (const manifest of ['package.json', 'apps/cli/package.json']) {
      const pkg = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', manifest), 'utf8')) as { engines: { node: string } }
      expect(pkg.engines.node).toBe(`^${BUILD_BACKED_NODE_COMPAT_VERSION} || >=26.13.1`)
    }
  })

  it('preserves the supported version jobs and their concurrency', () => {
    expect(job.if).toBe("github.event_name == 'pull_request'")
    expect(job.strategy['fail-fast']).toBe(false)
    expect(job.strategy['max-parallel']).toBe(2)
    expect(job.strategy.matrix.include).toEqual([
      { node: '24.22.3', name: 'node 24.22.3', runner: 'ubuntu-latest', gate_concurrency: '1', build: '1' },
      { node: 26, name: 'node 26', runner: 'ubuntu-latest', gate_concurrency: '1', build: '' },
    ])
    expect(job.env.ORBIT_HARNESS_GATE_CONCURRENCY).toBe('${{ matrix.gate_concurrency }}')
    expect(job.steps.map(step => step.run)).toContain('pnpm run check:node-compat')
    expect(job.steps.map(step => step.run)).toContain('pnpm exec vitest run packages/boot/app-boot/tests/loader-shape.compat.spec.ts')
    expect(pythonWorkflow.jobs['python-sdk']['runs-on']).toBe('ubuntu-latest')
  })

  it('uses the version matrix with the hosted pnpm cache', () => {
    expect(job['runs-on']).toBe('${{ matrix.runner }}')
    const setup = job.steps.find(step => step.uses?.startsWith('actions/setup-node@'))
    expect(setup?.with).toMatchObject({ 'node-version': '${{ matrix.node }}', 'cache': 'pnpm' })
    expect(setup?.env).toBeUndefined()
  })
})
