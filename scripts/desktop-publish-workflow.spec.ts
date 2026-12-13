/** Desktop builds retain their verified inventory on the machine that packaged it. */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

interface Job {
  permissions?: Record<string, string>
  outputs?: Record<string, string>
  needs?: string
  env: Record<string, string>
  'runs-on': string | string[]
  steps: Array<{
    id?: string
    name?: string
    uses?: string
    run?: string
    env?: Record<string, string>
    with?: Record<string, unknown>
    'working-directory'?: string
  }>
}

describe.each(['linux', 'macos', 'macos-intel', 'windows'])('%s Desktop packaging', (platform) => {
  const path = resolve(import.meta.dirname, `../.github/workflows/${platform}-package.yml`)
  const workflow = yaml.load(readFileSync(path, 'utf8')) as {
    on: { workflow_dispatch: { inputs: Record<string, unknown> } }
    permissions: Record<string, string>
    jobs: Record<string, Job>
  }
  const build = workflow.jobs.package!
  const archive = workflow.jobs['upload-artifact']!

  it('runs only on manual dispatch with read-only access and defaults to a test package', () => {
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
    for (const job of [build, archive]) {
      expect(job.permissions ?? workflow.permissions).toEqual({ contents: 'read' })
      const checkouts = job.steps.filter(step => step.uses?.startsWith('actions/checkout@'))
      expect(checkouts.length).toBeGreaterThan(0)
      for (const step of checkouts) expect(step.with?.['persist-credentials']).toBe(false)
    }
    if (platform === 'linux') {
      expect(build.env.ORBIT_HARNESS_PACKAGING_PRESET).toBe('test')
      expect(build.env.ORBIT_HARNESS_DESKTOP_UPDATE_CHANNEL).toBe('nightly')
    } else {
      expect(workflow.on.workflow_dispatch.inputs.preset).toMatchObject({ default: 'test', options: ['test', 'production'] })
      expect(build.env.ORBIT_HARNESS_PACKAGING_PRESET).toBe('${{ inputs.preset }}')
      const check = build.steps.findIndex(step => step.name === 'Validate selected source and adapter support')
      expect(check).toBeGreaterThan(0)
      expect(build.steps[check]?.run).toContain("if(preset==='production' && ref!=='master' && !tag)")
      expect(build.steps[check]?.run).toContain('Checkout does not match source tag')
      expect(check).toBeLessThan(build.steps.findIndex(step => step.run?.includes('pnpm install --frozen-lockfile')))
    }
  })

  it('binds archival to the original runner, checkout and package attempt', () => {
    const retained = build.steps.find(step => step.id === 'retained')
    expect(retained?.run).toBe('node --import tsx apps/desktop/scripts/retain-desktop-ci.ts')
    expect(retained?.env?.PACKAGE_SOURCE_SHA).toBe(platform === 'linux' ? '${{ github.sha }}' : '${{ steps.checkout.outputs.commit }}')
    expect(build.outputs).toMatchObject({
      directory: '${{ steps.retained.outputs.directory }}',
      runner: '${{ steps.retained.outputs.runner }}',
      'runner-name': '${{ steps.retained.outputs.runner-name }}',
      attempt: '${{ steps.retained.outputs.attempt }}',
    })
    expect(archive.needs).toBe('package')
    expect(archive['runs-on']).toEqual(['self-hosted', '${{ needs.package.outputs.runner }}'])
    expect(archive.env).toMatchObject({
      DESKTOP_RETAINED_DIRECTORY: '${{ needs.package.outputs.directory }}',
      DESKTOP_PACKAGE_ATTEMPT: '${{ needs.package.outputs.attempt }}',
      DESKTOP_PACKAGE_RUNNER: '${{ needs.package.outputs.runner-name }}',
    })
  })

  it('checks the retained inventory from an isolated checkout before uploading it', () => {
    const checkout = archive.steps.find(step => step.uses?.startsWith('actions/checkout@'))
    expect(checkout?.with?.path).toBe('artifact-archiver')
    const verify = archive.steps.findIndex(step => step.id === 'archive')
    expect(verify).toBeGreaterThan(0)
    expect(archive.steps[verify]?.['working-directory']).toBe('artifact-archiver')
    expect(archive.steps[verify]?.run).toContain('node --import tsx apps/desktop/scripts/archive-desktop-ci.ts')
    const uploads = archive.steps.filter(step => step.uses?.startsWith('actions/upload-artifact@'))
    expect(uploads.length).toBeGreaterThan(0)
    for (const step of uploads) {
      expect(archive.steps.indexOf(step)).toBeGreaterThan(verify)
      expect(step.with?.path).toContain('steps.archive.outputs.')
      expect(step.with?.['if-no-files-found']).toBe('error')
    }
  })
})
