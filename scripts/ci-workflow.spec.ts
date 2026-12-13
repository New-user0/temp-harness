/** Triggers, permissions, build dependencies and verification steps of the shipped GitHub workflows. */

import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import * as yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const workflowFiles = readdirSync(resolve(root, '.github/workflows')).filter(file => /\.ya?ml$/.test(file)).sort()
const runnerPrivatePnpmDestination = /^\$\{\{ runner\.temp \}\}\/setup-pnpm-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}$/
const nativeWindowsPnpmDestination = '${{ runner.temp }}/setup-pnpm-js-${{ github.run_id }}-${{ github.run_attempt }}-${{ github.job }}'

/** Assert one coverage shard restores platform-scoped timings and never saves them. */
function expectCoverageShardTimingRestore(lanes: Record<string, unknown>[], prefix: string): string {
  const key = prefix + '${{ github.run_id }}-${{ github.run_attempt }}'
  const restore = lanes.findIndex(step => step.name === 'Restore coverage duration history')
  expect(restore).toBeGreaterThan(lanes.findIndex(step => step.uses === 'actions/checkout@v7.0.1'))
  expect(lanes.findIndex(step => step.run === 'pnpm run check:ci:coverage-shard')).toBeGreaterThan(restore)
  expect(lanes[restore]).toMatchObject({
    uses: 'actions/cache/restore@v6.1.0',
    with: { path: '.coverage-times.json', key, 'restore-keys': `${prefix}\n` },
  })
  expect(lanes.filter(step => isRecord(step.with) && step.with.path === '.coverage-times.json' && step.uses === 'actions/cache/save@v6.1.0')).toEqual([])
  return key
}

describe('CI workflow', () => {
  it.each([
    ['ci', 'node-24-coverage'], ['ci-windows', 'windows-coverage'],
    ['ci-master', 'serial-linux'], ['ci-master', 'serial-macos'], ['ci-master', 'serial-windows'],
  ] as const)('runs %s %s with an isolated replica set and cleanup after failures', (workflow, job) => {
    const steps = workflowStepsForTest(loadWorkflow('.github/workflows/' + workflow + '.yml'), job)
    const script = 'node packages/session/session-persistence-mongo/tests/ci-replica.mjs '
    const start = steps.findIndex(step => step.id === 'mongo' && step.run === script + 'start')
    const coverage = steps.findIndex(step => typeof step.run === 'string' && step.run.startsWith('pnpm run check:ci'))
    const install = steps.findIndex(step => typeof step.run === 'string' && step.run.includes('pnpm install --frozen-lockfile'))
    expect(install).toBeGreaterThanOrEqual(0)
    expect(start).toBeGreaterThan(install)
    expect(coverage).toBe(start + 1)
    expect(steps[coverage + 1]).toMatchObject({ run: script + 'stop', if: "always() && steps.mongo.outcome == 'success'" })
  })

  it('keeps at most twenty-one worker jobs active across PR workflows while Python runtime targets follow the SDK suite', () => {
    const ci = loadWorkflow('.github/workflows/ci.yml')
    const ciWindows = loadWorkflow('.github/workflows/ci-windows.yml')
    const ciPython = loadWorkflow('.github/workflows/ci-python.yml')
    const compatibility = workflowJob(ci, 'node-compat')
    const runtime = workflowJob(ciPython, 'python-runtime')
    if (!isRecord(ci.jobs)
      || !isRecord(ciWindows.jobs)
      || !isRecord(ciPython.jobs)
      || !isRecord(compatibility.strategy)
      || !isRecord(runtime.with)) {
      throw new TypeError('CI, CI Windows, and CI Python must define jobs, compatibility scheduling, and runtime inputs')
    }
    const compatibilityLimit = compatibility.strategy['max-parallel']
    const targets = runtime.with.targets
    if (typeof compatibilityLimit !== 'number' || typeof targets !== 'string') {
      throw new TypeError('CI requires a numeric compatibility limit and explicit runtime targets')
    }
    expect(Number.isInteger(compatibilityLimit)).toBe(true)
    expect(compatibilityLimit).toBeGreaterThan(0)
    expect(compatibilityLimit).toBe(2)
    expect(compatibility.strategy).toMatchObject({
      'fail-fast': false,
      matrix: { include: [{ node: '24.22.3' }, { node: 26 }] },
    })
    expect(workflowJob(ci, 'all-checks-passed').needs).toContain('node-compat')
    // The web snapshot shards are the only other matrix: one job, one runner per shard.
    const webSnapshot = workflowJob(ci, 'node-24-web-snapshot')
    expect(webSnapshot.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2] } })
    const webSnapshotShards = isRecord(webSnapshot.strategy) && isRecord(webSnapshot.strategy.matrix)
      && Array.isArray(webSnapshot.strategy.matrix.shard) ? webSnapshot.strategy.matrix.shard.length : 0
    // Coverage runs two instrumented file shards as one matrix; its report job
    // starts only after both finish.
    const coverage = workflowJob(ci, 'node-24-coverage')
    expect(coverage.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2] } })
    expect(coverage.name).toBe('node 24 / coverage ${{ matrix.shard }}/2')
    const coverageLanes = isRecord(coverage.strategy) && isRecord(coverage.strategy.matrix)
      && Array.isArray(coverage.strategy.matrix.shard) ? coverage.strategy.matrix.shard.length : 0
    expect(coverageLanes).toBe(2)
    expect(workflowJob(ci, 'node-24-coverage-report').needs).toBe('node-24-coverage')
    expect(workflowJob(ci, 'node-24-coverage-report')['runs-on']).toBe('ubuntu-24.04')
    // Windows coverage has the same two-shard fan-out and merged report.
    const windowsCoverage = workflowJob(ciWindows, 'windows-coverage')
    expect(windowsCoverage.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2] } })
    expect(windowsCoverage.name).toBe('windows node 24 / coverage ${{ matrix.shard }}/2')
    const windowsCoverageLanes = isRecord(windowsCoverage.strategy) && isRecord(windowsCoverage.strategy.matrix)
      && Array.isArray(windowsCoverage.strategy.matrix.shard) ? windowsCoverage.strategy.matrix.shard.length : 0
    expect(windowsCoverageLanes).toBe(2)
    expect(workflowJob(ciWindows, 'windows-coverage-report').needs).toBe('windows-coverage')
    expect(workflowJob(ciWindows, 'windows-coverage-report')['runs-on']).toBe('windows-2025')
    // The two benchmark phases run as one matrix; their report job renders after them.
    const bench = workflowJob(ci, 'node-24-bench')
    expect(bench.strategy).toEqual({
      'fail-fast': false,
      matrix: { include: [{ shard: 1, phase: 'first' }, { shard: 2, phase: 'last' }] },
    })
    const benchPhases = isRecord(bench.strategy) && isRecord(bench.strategy.matrix)
      && Array.isArray(bench.strategy.matrix.include) ? bench.strategy.matrix.include.length : 0
    expect(workflowJob(ci, 'node-24-bench-report').needs).toBe('node-24-bench')
    const ordinaryJobs = Object.entries(ci.jobs)
      .filter(([name]) => !['node-compat', 'all-checks-passed', 'publisher-isolated', 'node-24-web-snapshot', 'node-24-coverage', 'node-24-coverage-report', 'node-24-bench', 'node-24-bench-report'].includes(name))
    for (const [name, job] of ordinaryJobs) {
      if (!isRecord(job)) throw new TypeError(`${name} must define a job`)
      expect(job).not.toHaveProperty('strategy')
      expect(job).not.toHaveProperty('uses')
    }
    // Publisher smokes, compatibility legs, and the Windows build start
    // independently of one another; the verdicts still require all of them.
    expect(compatibility.needs).toBeUndefined()
    const publisherStrategy = workflowJob(ci, 'publisher-isolated').strategy
    if (!isRecord(publisherStrategy) || !isRecord(publisherStrategy.matrix)
      || !Array.isArray(publisherStrategy.matrix.os) || typeof publisherStrategy['max-parallel'] !== 'number') {
      throw new TypeError('publisher-isolated must define an os matrix and max-parallel')
    }
    const publisherLanes = publisherStrategy.matrix.os.length
    expect(publisherStrategy['max-parallel']).toBe(publisherLanes)
    expect(publisherStrategy.matrix.os).toEqual(['linux', 'macos'])
    expect(workflowJob(ciWindows, 'windows-build').needs).toBeUndefined()
    expect(workflowJob(ciWindows, 'windows-publisher').defaults).toEqual({ run: { shell: 'pwsh' } })
    // Python reports its own required verdict, so neither its jobs nor a
    // reusable workflow caller remain in the Linux or Windows workflow.
    expect(Object.keys(ci.jobs).filter(name => name.startsWith('python'))).toEqual([])
    expect(Object.keys(ciWindows.jobs)).not.toContain('python-runtime')

    const pythonSdk = workflowJob(ciPython, 'python-sdk')
    expect(pythonSdk).not.toHaveProperty('strategy')
    expect(pythonSdk).not.toHaveProperty('uses')
    expect(runtime.needs).toBe('python-sdk')
    expect(runtime.strategy).toBeUndefined()
    expect(runtime.with).toMatchObject({ targets: 'node24-linux-x64,node24-win-x64' })
    expect(runtime.uses).toBe('./.github/workflows/build-exe-for-python-sdk.yml')
    const windowsJobs = Object.entries(ciWindows.jobs)
      .filter(([name]) => !['windows-checks-passed', 'windows-publisher', 'windows-coverage', 'windows-coverage-report'].includes(name))
    for (const [name, job] of windowsJobs) {
      if (!isRecord(job)) throw new TypeError(`${name} must define a job`)
      expect(job).not.toHaveProperty('strategy')
      expect(job).not.toHaveProperty('uses')
    }

    const builder = loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml')
    if (!isRecord(builder.jobs)) throw new TypeError('Python runtime builder must define jobs')
    expect(Object.keys(builder.jobs).sort()).toEqual(['build', 'plan', 'sdk-wheel'])
    const plan = workflowJob(builder, 'plan')
    const wheel = workflowJob(builder, 'sdk-wheel')
    const build = workflowJob(builder, 'build')
    expect(plan.needs).toBeUndefined()
    expect(plan.strategy).toBeUndefined()
    expect(plan.uses).toBeUndefined()
    expect(wheel.needs).toBe('plan')
    expect(wheel.strategy).toBeUndefined()
    expect(wheel.uses).toBeUndefined()
    expect(build.needs).toEqual(['plan', 'sdk-wheel'])
    expect(build.uses).toBeUndefined()
    if (!isRecord(build.strategy)) throw new TypeError('Python runtime build must define its target matrix')
    expect(build.strategy.matrix).toEqual({ include: '${{ fromJSON(needs.plan.outputs.matrix) }}' })

    // Python's runtime targets start only after the SDK suite; Windows starts
    // immediately. Plan and wheel stages precede the two-target matrix.
    // Windows coverage counts its two shards, and the publisher smoke now
    // overlaps the build; the report job starts after the shards and is not
    // counted.
    const windowsActive = windowsJobs.length + windowsCoverageLanes + 1
    // The build job and the jobs that need it never run together, so the
    // Linux peak is the larger of two phases: the build beside the jobs that
    // do not need it, or its downstream jobs beside them. Coverage counts its
    // two shards and the benchmarks their two phases; the coverage and
    // benchmark report jobs start after them and are not counted.
    const needsBuild = (job: unknown): boolean => isRecord(job) && [job.needs].flat().includes('node-24-build')
    expect(ordinaryJobs.map(([name]) => name)).toContain('node-24-build')
    expect(needsBuild(webSnapshot)).toBe(true)
    expect(needsBuild(bench)).toBe(true)
    expect(needsBuild(coverage)).toBe(false)
    const afterBuild = ordinaryJobs.filter(([, job]) => needsBuild(job)).length
    const besideBuild = ordinaryJobs.length - afterBuild - 1
    const whileBuilding = besideBuild + 1 + coverageLanes + publisherLanes
    const onBuildOutput = besideBuild + afterBuild + webSnapshotShards + coverageLanes + benchPhases + publisherLanes
    const linuxActive = Math.max(whileBuilding, onBuildOutput)
    const beforeSdk = linuxActive + compatibilityLimit + windowsActive + 1
    const afterSdk = linuxActive + compatibilityLimit + windowsActive + Math.max(1, targets.split(',').length)
    expect(beforeSdk).toBeLessThanOrEqual(21)
    expect(afterSdk).toBeLessThanOrEqual(21)
  })

  it('keeps required PR verdicts covering runtime and publisher jobs', () => {
    const verdicts = [
      ['ci.yml', 'all-checks-passed'],
      ['ci-windows.yml', 'windows-checks-passed'],
      ['ci-python.yml', 'python-checks-passed'],
    ] as const
    const blocking: string[] = []
    for (const [file, name] of verdicts) {
      const workflow = loadWorkflow('.github/workflows/' + file)
      const verdict = workflowJob(workflow, name)
      if (!isRecord(workflow.jobs) || !Array.isArray(verdict.needs)) {
        throw new TypeError(`${file} must define jobs and the ${name} verdict needs`)
      }
      const jobs = workflow.jobs
      expect(verdict.needs.every(id => typeof id === 'string' && id in jobs)).toBe(true)
      blocking.push(...(verdict.needs as string[]))
    }
    // A job the verdict does not list must be needed by one it lists: a failed
    // coverage shard skips its report job, and the verdict fails on a skip.
    const ci = loadWorkflow('.github/workflows/ci.yml')
    if (!isRecord(ci.jobs)) throw new TypeError('ci.yml must define jobs')
    const covered = new Set<string>()
    const visit = (id: string): void => {
      if (covered.has(id)) return
      covered.add(id)
      const needs = workflowJob(ci, id).needs
      for (const need of Array.isArray(needs) ? needs : typeof needs === 'string' ? [needs] : []) {
        if (typeof need === 'string') visit(need)
      }
    }
    for (const id of workflowJob(ci, 'all-checks-passed').needs as string[]) visit(id)
    // The benchmark report only renders results; node-24-bench owns the verdict.
    const bookkeeping = ['all-checks-passed', 'node-24-bench-report']
    expect(Object.keys(ci.jobs).filter(id => !bookkeeping.includes(id) && !covered.has(id))).toEqual([])
    expect(blocking).not.toContain('node-24-bench-report')
    expect(blocking).not.toContain('node-24-coverage')
    // Every blocking lane must contribute to a branch-protection verdict.
    expect(blocking.sort()).toEqual([
      'node-24',
      'node-24-bench',
      'node-24-build',
      'node-24-consumers',
      'node-24-coverage-report',
      'node-24-lint',
      'node-24-typecheck-cross-check',
      'node-24-web-snapshot',
      'node-compat',
      'publisher-isolated',
      'python-runtime',
      'python-sdk',
      'windows-build',
      'windows-coverage',
      'windows-coverage-report',
      'windows-native-tests',
      'windows-publisher',
    ])
  })

  it('type-checks pull requests a second time with the other TypeScript major, after the build', () => {
    const ci = loadWorkflow('.github/workflows/ci.yml')
    const crossCheck = workflowJob(ci, 'node-24-typecheck-cross-check')
    const lint = workflowJob(ci, 'node-24-lint')
    if (!Array.isArray(crossCheck.steps) || !Array.isArray(lint.steps)) {
      throw new TypeError('The cross-check and lint jobs must define steps')
    }
    expect(crossCheck.name).toBe('node 24 / typecheck (other TypeScript major)')
    expect(crossCheck.needs).toBe('node-24-build')
    expect(crossCheck.if).toBe("github.event_name == 'pull_request'")
    expect(crossCheck['runs-on']).toBe(lint['runs-on'])
    // Serial steps keep the two faces' compilations apart; a required check must not fail intermittently.
    expect(crossCheck.env).toEqual({ ORBIT_HARNESS_GATE_CONCURRENCY: '1' })
    // It compiles a clean checkout: every step before the type check is a step of the lint lane, and none
    // restores the build output, whose incremental state the other major does not accept.
    expect(crossCheck.steps.slice(0, -1)).toEqual(lint.steps.slice(0, -2))
    expect(crossCheck.steps.at(-1)).toEqual({ name: 'Type-check with the other TypeScript major', run: 'pnpm run typecheck:cross-check' })
    expect(JSON.stringify(crossCheck.steps)).not.toContain('build-output')
    // The job names no compiler: the compiler that builds on the runner decides which one checks.
    expect(JSON.stringify(crossCheck)).not.toMatch(/typescript[67]|tsrs|ORBIT_HARNESS_TYPESCRIPT_COMPILER/)
    const scripts = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(scripts.scripts['typecheck:cross-check']).toBe('tsx scripts/build.ts --scope typecheck --cross-check')
  })

  it('passes the experimental compiler switch to every workflow from one repository variable', () => {
    expect(workflowFiles).toEqual(expect.arrayContaining(['ci.yml', 'ci-windows.yml', 'ci-master.yml', 'ci-python.yml']))
    for (const file of workflowFiles) {
      const workflow = loadWorkflow(`.github/workflows/${file}`)
      // Every file carries the line, whether or not its jobs compile: a reusable workflow does not inherit the
      // env of its caller. An unset repository variable expands to the empty string, which leaves the switch off.
      expect(
        isRecord(workflow.env) ? workflow.env.ORBIT_HARNESS_EXPERIMENTAL_TYPESCRIPT_COMPILER : undefined,
        `${file} must pass the experimental compiler switch in its top-level env`,
      ).toBe('${{ vars.ORBIT_HARNESS_EXPERIMENTAL_TYPESCRIPT_COMPILER }}')
      // No job or step sets the switch or names a compiler, so the variable alone decides for every workflow.
      expect(JSON.stringify(workflow.jobs), `${file} must not set the switch or name a compiler in a job`)
        .not.toMatch(/ORBIT_HARNESS_(?:EXPERIMENTAL_)?TYPESCRIPT_COMPILER|\btypescript[67]\b|\btsrs\b/)
    }
  })

  it('retains aggregate diagnostics in required builds', () => {
    for (const [file, name, command] of [
      ['ci.yml', 'node-24-build', 'pnpm run check:ci:build'],
      ['ci.yml', 'node-24-consumers', 'pnpm run check:ci:consumers-prebuilt'],
      ['ci.yml', 'node-24-web-snapshot', 'pnpm run check:ci:web-snapshot-prebuilt'],
      ['ci-windows.yml', 'windows-build', 'pnpm run check:ci:windows-blocking'],
    ] as const) {
      const job = workflowJob(loadWorkflow('.github/workflows/' + file), name)
      expect(job.steps).toContainEqual(expect.objectContaining({ run: command }))
    }
    const scripts = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    const hostSteps = scripts.scripts['build:lib:host']!.split(' && ')
    expect(hostSteps[0]).toBe('tsx scripts/compile-referenced-projects.ts host-libraries')
    expect(hostSteps).toContain('tsc-compat -p tsconfig.host.json')
    expect(hostSteps.at(-1)).toBe('pnpm --filter @orbit/desktop run bundle')
    expect(scripts.scripts['build:lib:client']).toContain('tsc-compat -b tsconfig.client.json')
    expect(scripts.scripts.typecheck).toBe('tsx scripts/build.ts --scope typecheck')
  })

  it('node-24-web-snapshot installs browsers over HTTPS archives while the build output downloads', () => {
    const jobName = 'node-24-web-snapshot'
    const job = workflowJob(loadWorkflow('.github/workflows/ci.yml'), jobName)
    if (!Array.isArray(job.steps)) throw new TypeError(`${jobName} must define steps`)
    const names = job.steps.map(step => isRecord(step) ? step.name : undefined)
    const order = ['Install dependencies and prepare bubblewrap', 'Use HTTPS for Ubuntu archives',
      'Start Playwright browser install', 'Download build output', 'Unpack build output',
      'Wait for Playwright browsers', 'Run web browser snapshot shard'].map(name => names.indexOf(name))
    expect(order).not.toContain(-1)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(isRecord(job.env) && 'ORBIT_HARNESS_CI_PLAYWRIGHT_INSTALL' in job.env).toBe(false)
    const start: unknown = job.steps.find(step => isRecord(step) && step.name === 'Start Playwright browser install')
    if (!isRecord(start)) throw new TypeError('the Playwright install step must exist')
    expect(String(start.run)).toContain('exec playwright install --with-deps chromium webkit')
  })

  it('writes the web snapshot shard shares once for every shard', () => {
    const job = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-24-web-snapshot')
    expect(job.name).toBe('node 24 / web snapshots ${{ matrix.shard }}/2')
    expect(job.env).toMatchObject({ ORBIT_HARNESS_WEB_SNAPSHOT_SHARD: '${{ matrix.shard }}/2', ORBIT_HARNESS_WEB_SNAPSHOT_SHARD_SHARES: '0.54,0.46' })
  })

  it('prepares the standalone Linux authoring runtime before running consumer checks', () => {
    const steps = workflowStepsForTest(loadWorkflow('.github/workflows/ci.yml'), 'node-24-consumers')
    expect(steps.at(-2)?.run).toContain('pnpm run prepare:primary-runtime --target linux-x64')
    expect(steps.at(-1)?.run).toBe('pnpm run check:ci:consumers-prebuilt')
  })

  it('checks the CLI, Web and build profile files before sharing the PR build with downstream jobs', () => {
    const workflow = loadWorkflow('.github/workflows/ci.yml')
    const steps = workflowStepsForTest(workflow, 'node-24-build')
    const build = steps.findIndex(step => step.run === 'pnpm run check:ci:build')
    const pack = steps.findIndex(step => step.name === 'Pack build output')
    const upload = steps.findIndex(step => step.name === 'Upload build output')
    expect(build).toBeGreaterThanOrEqual(0)
    expect(pack).toBeGreaterThan(build)
    expect(upload).toBeGreaterThan(pack)
    expect(steps[pack]?.run).toContain('apps/cli/lib/bin.js apps/web/dist/index.html .orbit-harness-build/client-build-environment.json')
    expect(steps[pack]?.run).toContain('build output is missing $required"; exit 1')
    expect(steps[upload]).toMatchObject({
      uses: 'actions/upload-artifact@v7.0.1',
      with: { name: 'build-output', 'retention-days': 30 },
    })
    for (const name of ['node-24-consumers', 'node-24-web-snapshot', 'node-24-bench']) {
      expect(workflowJob(workflow, name).needs).toBe('node-24-build')
      const consumers = workflowStepsForTest(workflow, name)
      expect(consumers).toContainEqual(expect.objectContaining({
        uses: 'actions/download-artifact@v8.0.1',
        with: { name: 'build-output', path: '${{ runner.temp }}/build-output' },
      }))
      const unpack = consumers.find(step => step.name === 'Unpack build output')
      expect(unpack?.run).toContain('test -f apps/cli/lib/bin.js && test -f apps/web/dist/index.html && test -f .orbit-harness-build/client-build-environment.json')
    }
  })

  it('rehearses a native pack and verifies the installed package before testing the same binaries across Node releases', () => {
    const workflow = loadWorkflow('.github/workflows/node-addon-system.yml')
    expect(workflow.defaults).toEqual({ run: { 'working-directory': 'native/system' } })
    expect(workflowJob(workflow, 'native')).toMatchObject({ needs: 'matrix', 'runs-on': '${{ matrix.runner }}' })
    const steps = workflowStepsForTest(workflow, 'native')
    const build = steps.findIndex(step => step.run === 'pnpm build:native')
    const pack = steps.findIndex(step => String(step.run).includes('scripts/pack-release.mjs'))
    expect(build).toBeGreaterThanOrEqual(0)
    expect(pack).toBeGreaterThan(build)
    expect(steps[pack]).toMatchObject({
      run: 'node ./scripts/pack-release.mjs .release/npm --current-platform-only\n'
        + 'node ./scripts/verify-packed-install.mjs .release/npm --current-platform-only\n',
      env: { NALR_REQUIRE_LANDLOCK: "${{ runner.os == 'Linux' && '1' || '0' }}" },
    })
    expect(steps[pack]).not.toHaveProperty('continue-on-error', true)
    const afterPack = steps.slice(pack + 1)
    expect(afterPack.some(step => step.run === 'pnpm build:native')).toBe(false)
    expect(afterPack.filter(step => step.run === 'node --test ./test/flock.test.js ./test/package-matrix.test.js')
      .map(step => step.name)).toEqual([20, 22, 26].map(major => `Test the same binaries on Node ${major}`))
  })

  it('selects PR artifact compilation and serial Linux full builds', () => {
    const job = workflowJob(loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml'), 'build')
    if (!Array.isArray(job.steps)) throw new TypeError('Python runtime builder must define steps')
    const steps = job.steps.filter(isRecord)
    const execute = steps.find(step => step.name === 'Build single-exe')
    expect(steps.some(step => step.run === 'pnpm run build:artifacts')).toBe(false)
    expect(execute).toMatchObject({
      env: { ORBIT_HARNESS_BUILD_CLIENT_PROFILE: 'official' },
    })
    if (typeof execute?.run !== 'string') throw new TypeError('Python executable builder must define a command')
    const expression = [...execute.run.matchAll(/\$\{\{ ([^{}]+) \}\}/g)]
      .map(match => match[1]).find(value => value?.startsWith('inputs.ci'))
    if (expression === undefined) throw new TypeError('Python executable builder must select its build mode')
    for (const ci of [false, true]) {
      for (const event of ['pull_request', 'push', 'workflow_dispatch']) {
        const prArtifacts = ci && event === 'pull_request'
        for (const [os, fullBuildFlag] of [['Linux', '--serial-build'], ['macOS', ''], ['Windows', '']]) {
          const context = { inputs: { ci }, github: { event_name: event }, runner: { os } }
          const selected: unknown = runInNewContext(expression, context, { timeout: 1000 })
          expect(selected).toBe(prArtifacts ? '--build-artifacts' : fullBuildFlag)
        }
      }
    }
  })

  it('prepares confinement before Node compatibility smokes', () => {
    const job = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-compat')
    if (!Array.isArray(job.steps)) throw new TypeError('Node compatibility job must define steps')
    const steps = job.steps.filter(isRecord)
    const preparation = steps.findIndex(step => step.run === 'bash scripts/prepare-ci-bubblewrap.sh')
    const smoke = steps.findIndex(step => step.run === 'pnpm run check:node-compat')
    expect(preparation).toBeGreaterThanOrEqual(0)
    expect(smoke).toBeGreaterThan(preparation)
    expect(steps[preparation]).not.toHaveProperty('continue-on-error', true)
  })

  it.each(['ci.yml', 'ci-windows.yml', 'ci-python.yml', 'node-addon-system.yml', 'sandbox.yml'])(
    '%s cancels superseded validation runs without crossing workflow or ref boundaries', (name) => {
      const workflow = loadWorkflow('.github/workflows/' + name)
      expect(workflow.concurrency).toEqual({
        group: '${{ github.workflow }}-${{ github.ref }}',
        'cancel-in-progress': true,
      })
    },
  )

  it('cancels reusable CI builds without cancelling release-owned builds', () => {
    const workflow = loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml')
    expect(workflow.concurrency).toEqual({
      group: 'build-single-exe-${{ github.workflow }}-${{ github.ref }}',
      'cancel-in-progress': '${{ !inputs.release }}',
    })
  })

  it.each(['linux-package.yml', 'macos-package.yml', 'macos-intel-package.yml', 'windows-package.yml'])(
    '%s accepts only manual requests and retains the running desktop package job', (name) => {
      const workflow = loadWorkflow('.github/workflows/' + name)
      if (!isRecord(workflow.on)) throw new TypeError('Desktop packaging requires a trigger')
      expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
      const job = workflowJob(workflow, 'package')
      expect(workflow.concurrency ?? job.concurrency).toMatchObject({ 'cancel-in-progress': false })
    },
  )

  it('skips coverage-history uploads on cancellation but retains Wine cleanup', () => {
    const coverage = workflowJob(loadWorkflow('.github/workflows/ci-windows.yml'), 'windows-coverage-report')
    const wine = workflowJob(loadWorkflow('.github/workflows/ci-master.yml'), 'windows')
    expect(coverage.steps).toContainEqual(expect.objectContaining({
      name: 'Save coverage duration history', if: '${{ !cancelled() }}',
    }))
    expect(wine.steps).toContainEqual(expect.objectContaining({ name: 'Shut down wineserver', if: 'always()' }))
  })

  it('restores Linux coverage timings on the shards and saves the merged timings only from the report job', () => {
    const ci = loadWorkflow('.github/workflows/ci.yml')
    const prefix = 'coverage-times-Linux-ubuntu-24.04-'
    const stepsOf = (jobName: string): Record<string, unknown>[] => {
      const job = workflowJob(ci, jobName)
      if (!Array.isArray(job.steps)) throw new TypeError(`${jobName} must define steps`)
      return job.steps.filter(isRecord)
    }
    const lanes = stepsOf('node-24-coverage')
    const key = expectCoverageShardTimingRestore(lanes, prefix)
    const report = stepsOf('node-24-coverage-report')
    const merge = report.findIndex(step => step.run === 'pnpm run test:coverage:merge-shards "$RUNNER_TEMP/coverage-shards"')
    expect(report[merge]).toMatchObject({ env: { NODE_OPTIONS: '--max-old-space-size=4096' } })
    expect(lanes.find(step => step.name === 'Upload coverage shard blobs')).toMatchObject({ with: { overwrite: true } })
    const save = report.findIndex(step => step.name === 'Save coverage duration history')
    expect(merge).toBeGreaterThan(report.findIndex(step => step.uses === 'actions/download-artifact@v8.0.1'))
    expect(save).toBeGreaterThan(merge)
    expect(report[save]).toMatchObject({
      uses: 'actions/cache/save@v6.1.0',
      if: '${{ !cancelled() }}',
      with: { path: '.coverage-times.json', key },
    })
  })

  it('restores Windows coverage timings on the shards and saves the merged timings only from the report job', () => {
    const windows = loadWorkflow('.github/workflows/ci-windows.yml')
    const prefix = 'coverage-times-Windows-windows-2025-'
    const stepsOf = (jobName: string): Record<string, unknown>[] => {
      const job = workflowJob(windows, jobName)
      if (!Array.isArray(job.steps)) throw new TypeError(`${jobName} must define steps`)
      return job.steps.filter(isRecord)
    }
    const lanes = stepsOf('windows-coverage')
    const key = expectCoverageShardTimingRestore(lanes, prefix)
    expect(lanes.find(step => step.name === 'Upload coverage shard blobs')).toMatchObject({
      uses: 'actions/upload-artifact@v7.0.1',
      with: {
        name: 'coverage-blobs-${{ matrix.shard }}',
        path: 'coverage/shard/',
        overwrite: true,
      },
    })
    const report = stepsOf('windows-coverage-report')
    expect(report.filter(step => step.name === 'Restore coverage duration history')).toEqual([])
    const download = report.findIndex(step => step.name === 'Download coverage shard blobs')
    expect(report[download]).toMatchObject({
      uses: 'actions/download-artifact@v8.0.1',
      with: { pattern: 'coverage-blobs-*', path: '${{ runner.temp }}/coverage-shards' },
    })
    const merge = report.findIndex(step => step.run === 'pnpm run test:coverage:merge-shards "$env:RUNNER_TEMP/coverage-shards"')
    expect(report[merge]).toMatchObject({
      shell: 'pwsh',
      env: { NODE_OPTIONS: '--max-old-space-size=4096' },
    })
    expect(merge).toBeGreaterThan(download)
    const save = report.findIndex(step => step.name === 'Save coverage duration history')
    expect(save).toBeGreaterThan(merge)
    expect(report[save]).toMatchObject({
      uses: 'actions/cache/save@v6.1.0',
      if: '${{ !cancelled() }}',
      with: { path: '.coverage-times.json', key },
    })
  })

  it('isolates every pnpm action setup destination per runner', () => {
    const files = ['.github/workflows/ci.yml', '.github/workflows/ci-windows.yml', '.github/workflows/ci-master.yml']
    const setups: Array<{ jobName: string; step: unknown }> = []
    for (const file of files) {
      const workflow: unknown = yaml.load(readFileSync(resolve(root, file), 'utf8'))
      if (!isRecord(workflow) || !isRecord(workflow.jobs)) throw new TypeError(`${file} must define jobs`)
      for (const [jobName, job] of Object.entries(workflow.jobs)) {
        if (!isRecord(job) || !Array.isArray(job.steps)) continue
        for (const step of job.steps) {
          if (!isRecord(step) || typeof step.uses !== 'string' || !step.uses.startsWith('pnpm/action-setup@')) continue
          setups.push({ jobName, step })
        }
      }
    }

    expect(setups.length).toBeGreaterThan(0)
    for (const { jobName, step } of setups) {
      const stepDest = (step as { with?: { dest?: unknown } }).with?.dest
      if (jobName.startsWith('windows-')) {
        expect(stepDest, `${jobName} must use the native Windows pnpm destination`).toBe(nativeWindowsPnpmDestination)
        expect(step).not.toMatchObject({ with: { standalone: true } })
      } else {
        expect(typeof stepDest, `${jobName} must use a runner-and-run-private pnpm destination`).toBe('string')
        expect(stepDest as string).toMatch(runnerPrivatePnpmDestination)
      }
    }
  })

  it.each(['node-24', 'node-24-coverage', 'node-24-coverage-report', 'node-24-build', 'node-24-typecheck-cross-check', 'node-24-consumers', 'node-24-web-snapshot'])(
    '%s keeps tool and fixture temporary files under runner cleanup',
    (jobName) => {
      const job = workflowJob(loadWorkflow('.github/workflows/ci.yml'), jobName)
      if (!Array.isArray(job.steps)) throw new TypeError(`${jobName} must define steps`)
      expect(job.steps[0]).toEqual({
        name: 'Use runner-owned temporary storage',
        run: [
          'echo "TMPDIR=${{ runner.temp }}" >> "$GITHUB_ENV"',
          ...(jobName === 'node-24-web-snapshot'
            ? ['echo "PLAYWRIGHT_BROWSERS_PATH=${RUNNER_TEMP%/*}/ms-playwright" >> "$GITHUB_ENV"']
            : []),
          '',
        ].join('\n'),
      })
      if (jobName === 'node-24-web-snapshot') {
        const browserCache: unknown = job.steps.find(step => isRecord(step) && isRecord(step.with)
          && step.with.path === '${{ env.PLAYWRIGHT_BROWSERS_PATH }}')
        expect(browserCache).toMatchObject({ uses: 'actions/cache/restore@v6.1.0' })
      }
      const store: unknown = job.steps.find(step => isRecord(step) && step.name === 'Configure pnpm store path')
      expect(store).toMatchObject({
        run: [
          'store_root="$HOME/.local/share/pnpm/store"',
          'echo "PNPM_CONFIG_STORE_DIR=$store_root" >> "$GITHUB_ENV"',
          'store_path=$(PNPM_CONFIG_STORE_DIR="$store_root" pnpm store path --silent)',
          'echo "path=$store_path" >> "$GITHUB_OUTPUT"',
          '',
        ].join('\n'),
      })
      for (const step of job.steps) {
        if (isRecord(step) && isRecord(step.env)) {
          expect(step.env.TMPDIR).toBeUndefined()
          expect(step.env.npm_config_cache).toBeUndefined()
        }
      }
    },
  )

  it('isolates the python SDK exe pnpm setup destination per job', () => {
    const workflow: unknown = yaml.load(readFileSync(resolve(root, '.github/workflows/build-exe-for-python-sdk.yml'), 'utf8'))
    if (!isRecord(workflow) || !isRecord(workflow.jobs)) throw new TypeError('build-exe-for-python-sdk.yml must define jobs')
    const setups: Array<{ step: unknown }> = []
    for (const job of Object.values(workflow.jobs)) {
      if (!isRecord(job) || !Array.isArray(job.steps)) continue
      for (const step of job.steps) {
        if (!isRecord(step) || typeof step.uses !== 'string' || !step.uses.startsWith('pnpm/action-setup@')) continue
        setups.push({ step })
      }
    }
    expect(setups.length).toBeGreaterThan(0)
    for (const { step } of setups) {
      expect(step).toMatchObject({
        with: { dest: nativeWindowsPnpmDestination },
      })
    }
  })

  it('runs native Windows PR checks independently from the main branch checks', () => {
    const workflow = loadWorkflow('.github/workflows/ci.yml')
    const windowsWorkflow = loadWorkflow('.github/workflows/ci-windows.yml')
    const masterWorkflow = loadWorkflow('.github/workflows/ci-master.yml')
    if (!isRecord(workflow.jobs)
      || !isRecord(windowsWorkflow.jobs)
      || !isRecord(windowsWorkflow.jobs['windows-build'])
      || !isRecord(windowsWorkflow.jobs['windows-coverage'])
      || !isRecord(windowsWorkflow.jobs['windows-coverage-report'])
      || !isRecord(windowsWorkflow.jobs['windows-native-tests'])
      || !isRecord(windowsWorkflow.jobs['windows-checks-passed'])
      || !isRecord(workflow.jobs['node-24'])
      || !isRecord(workflow.jobs['node-24-coverage'])
      || !isRecord(workflow.jobs['node-24-lint'])
      || !isRecord(workflow.jobs['node-24-bench'])
      || !isRecord(workflow.jobs['node-24-consumers'])
      || !isRecord(workflow.jobs['node-compat'])
      || !isRecord(workflow.jobs['all-checks-passed'])
      || !isRecord(masterWorkflow.jobs)
      || !isRecord(masterWorkflow.jobs['serial-windows'])) {
      throw new TypeError('CI workflow must define node-24, node-24-coverage, node-24-lint, node-24-bench, node-24-consumers, node-compat, and all-checks-passed; CI Windows must define windows-build, windows-coverage, windows-coverage-report, windows-native-tests, and windows-checks-passed; ci-master must define serial-windows')
    }

    const windowsBuild = windowsWorkflow.jobs['windows-build']
    const windowsCoverage = windowsWorkflow.jobs['windows-coverage']
    const windowsCoverageReport = windowsWorkflow.jobs['windows-coverage-report']
    const windowsNativeTests = windowsWorkflow.jobs['windows-native-tests']
    const windowsAggregate = windowsWorkflow.jobs['windows-checks-passed']
    const serialWindows = masterWorkflow.jobs['serial-windows']
    const node24 = workflow.jobs['node-24']
    const node24Coverage = workflow.jobs['node-24-coverage']
    const node24Bench = workflow.jobs['node-24-bench']
    const node24Consumers = workflow.jobs['node-24-consumers']
    const nodeCompat = workflow.jobs['node-compat']
    const aggregate = workflow.jobs['all-checks-passed']
    if (!Array.isArray(aggregate.needs) || !Array.isArray(windowsAggregate.needs)) {
      throw new TypeError('CI and CI Windows aggregates must define needs')
    }
    expect(Object.keys(workflow.jobs).filter(name => name.startsWith('windows'))).toEqual([])
    for (const job of [windowsBuild, windowsCoverage, windowsCoverageReport, windowsNativeTests]) {
      expect(job['runs-on']).toBe('windows-2025')
      expect(job.if).toBe("github.event_name == 'pull_request'")
    }

    // windows-build runs the blocking build/site pair.
    expect(windowsBuild.name).toBe('windows node 24 / build & observational')
    const buildSteps = windowsBuild.steps as unknown[]
    const buildCommands = buildSteps.filter((step): step is Record<string, unknown> & { run: string } => (
      isRecord(step) && typeof step.run === 'string'
    ))
    expect(buildCommands.map(step => step.run)).toContain('pnpm run check:ci:windows-blocking')

    for (const job of [windowsBuild, windowsCoverage, windowsCoverageReport, windowsNativeTests]) {
      if (!Array.isArray(job.steps)) throw new TypeError('Windows job must define steps')
      const steps = job.steps.filter(isRecord)
      const setup = steps.findIndex(step => String(step.uses).startsWith('pnpm/action-setup@'))
      const install = steps.findIndex(step => step.name === 'Install (immutable)')
      expect(setup).toBeGreaterThanOrEqual(0)
      expect(install).toBeGreaterThan(setup)
      expect(steps[install]).toMatchObject({ shell: 'pwsh', run: 'pnpm install --frozen-lockfile' })
    }

    expect(windowsCoverage.name).toBe('windows node 24 / coverage ${{ matrix.shard }}/2')
    expect(windowsCoverage.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2] } })
    expect(windowsCoverage.env).toMatchObject({
      ORBIT_HARNESS_COVERAGE_SHARD: '${{ matrix.shard }}/2',
    })
    const coverageSteps = windowsCoverage.steps as unknown[]
    const coverageCommands = coverageSteps.filter((step): step is Record<string, unknown> & { run: string } => (
      isRecord(step) && typeof step.run === 'string'
    ))
    expect(coverageCommands.map(step => step.run)).toContain('pnpm run check:ci:coverage-shard')
    expect(windowsCoverageReport.name).toBe('windows node 24 / coverage report')
    expect(windowsCoverageReport.needs).toBe('windows-coverage')
    expect(windowsCoverageReport['timeout-minutes']).toBe(30)
    const coverageReportSteps = windowsCoverageReport.steps as unknown[]
    const coverageReportCommands = coverageReportSteps.filter((step): step is Record<string, unknown> & { run: string } => (
      isRecord(step) && typeof step.run === 'string'
    ))
    expect(coverageReportCommands.map(step => step.run))
      .toContain('pnpm run test:coverage:merge-shards "$env:RUNNER_TEMP/coverage-shards"')
    // Windows coverage runs zero-build like the Linux lane: workspace imports
    // resolve to src through the tsconfig paths map, and the lib-consuming
    // suites (webworker-packer image-loadable, webworker-runtime
    // transform-corpus, client ui-trajectory client-bundle) self-skip on
    // unbuilt checkouts. The regex catches a regression spelled as
    // 'corepack pnpm run build' or folded into a multi-line run block, which
    // an exact string match would miss.
    for (const commands of [coverageCommands, coverageReportCommands]) {
      expect(commands.every(step => !/\bpnpm\s+run\s+build(?:\s|$)/.test(step.run))).toBe(true)
    }

    // windows-native-tests runs the Windows-specific specs.
    expect(windowsNativeTests.name).toBe('windows node 24 / native tests')
    const nativeTestSteps = windowsNativeTests.steps as unknown[]
    const nativeTestCommands = nativeTestSteps.filter((step): step is Record<string, unknown> & { run: string } => (
      isRecord(step) && typeof step.run === 'string'
    ))
    const nativeTestCommand = nativeTestCommands.map(step => step.run).join('\n')
    expect(nativeTestCommand).toContain('--no-file-parallelism')
    expect(nativeTestCommand).toContain('--testTimeout 90000')
    expect(nativeTestCommand).toContain('tool-pwsh/tests/loader.spec.ts')
    expect(nativeTestCommand).toContain('workflow-ptc.spec.ts')

    expect(windowsWorkflow.jobs['windows-observational']).toBeUndefined()
    expect(windowsBuild['continue-on-error']).not.toBe(true)
    const channelCheck = buildCommands.find(step => step.name === 'Verify Desktop updater dependency versions')
    expect(channelCheck).toMatchObject({ shell: 'pwsh' })
    expect(channelCheck?.['continue-on-error']).not.toBe(true)
    expect(channelCheck?.run).toContain('node apps/desktop/tests/updates/electron-updater/check-versions.mjs')
    expect(buildCommands.indexOf(channelCheck!))
      .toBeGreaterThan(buildCommands.findIndex(step => step.run === 'pnpm run check:ci:windows-blocking'))
    const observational = buildCommands.find(step => step.id === 'observational')
    expect(observational).toMatchObject({
      run: 'pnpm run check:ci:windows-observational-ready',
      shell: 'pwsh',
      'continue-on-error': true,
      'timeout-minutes': 15,
      env: {
        ORBIT_HARNESS_GATE_FAIL_FAST: '',
      },
    })
    expect(observational?.if).toBeUndefined()
    expect(buildCommands.findIndex(step => step.id === 'observational'))
      .toBeGreaterThan(buildCommands.findIndex(step => step.run === 'pnpm run check:ci:windows-blocking'))
    const report = buildCommands.find(step => step.name === 'Report Windows observational failures')
    expect(report).toMatchObject({
      'continue-on-error': true,
      if: "steps.observational.outcome == 'failure'",
      shell: 'pwsh',
    })
    expect(report?.run).toContain('::warning::')
    expect(report?.run).toContain('Out-File -FilePath $env:GITHUB_STEP_SUMMARY -Encoding utf8 -Append')

    expect(serialWindows).toMatchObject({ name: 'serial / windows', 'runs-on': 'windows-latest' })
    if (!Array.isArray(serialWindows.steps)) throw new TypeError('serial-windows must define steps')
    const serialSteps = serialWindows.steps.filter(isRecord).filter(step => typeof step.run === 'string')
    for (const step of serialSteps) expect(step.shell).toBe('pwsh')
    expect(serialSteps[0]?.run).toContain('AllowDevelopmentWithoutDevLicense')
    expect(serialSteps.slice(1)).toMatchObject([
      { run: 'pnpm install --frozen-lockfile' },
      { id: 'mongo', run: 'node packages/session/session-persistence-mongo/tests/ci-replica.mjs start' },
      {
        run: 'pnpm run check:ci:windows-complete',
        env: { ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS: '90000', ORBIT_HARNESS_GATE_CONCURRENCY: '1' },
      },
      { run: 'node packages/session/session-persistence-mongo/tests/ci-replica.mjs stop' },
    ])

    expect(aggregate.needs).not.toContain('windows')
    expect(windowsAggregate.needs).toEqual(['windows-publisher', 'windows-build', 'windows-coverage', 'windows-coverage-report', 'windows-native-tests'])
    expect(windowsAggregate.name).toBe('windows checks passed')
    expect(windowsAggregate['runs-on']).toBe(aggregate['runs-on'])
    expect(windowsAggregate.if).toBe(aggregate.if)
    // The benchmark lane is a required verdict input and runs alone so its
    // wall-clock budgets never share a runner with a concurrent aggregate.
    expect(aggregate.needs).toContain('node-24-bench')
    expect(node24Bench.name).toBe('node 24 / benchmarks ${{ matrix.shard }}/2')
    expect(node24Bench.env).toEqual({ ORBIT_HARNESS_BENCH_PHASE: '${{ matrix.phase }}' })
    // Browser cases are serial files of phase `last`, so the CPU phase runner
    // skips the install; the browser phase rewrites APT to HTTPS first.
    expect(node24Bench.steps).toContainEqual({
      name: 'Use HTTPS for Ubuntu archives',
      if: "matrix.phase == 'last'",
      run: 'bash scripts/prepare-ci-apt-https.sh',
    })
    expect(node24Bench.steps).toContainEqual({
      name: 'Install benchmark browser and hosted dependencies',
      if: "matrix.phase == 'last'",
      run: 'pnpm --filter @orbit/benchmarks exec playwright install --with-deps chromium',
    })
    expect(node24Bench.steps).toContainEqual({
      name: 'Run performance benchmarks',
      env: { ORBIT_HARNESS_GATE_VERBOSE: '1' },
      run: 'pnpm run check:ci:bench-prebuilt',
    })
    expect(windowsAggregate.needs).not.toContain('serial-windows')

    for (const job of [node24, node24Coverage, node24Consumers, aggregate, windowsAggregate]) {
      expect(job['runs-on']).toBe('ubuntu-24.04')
    }

    // The run-gates aggregate lanes stop at the first blocking gate failure so
    // a red aggregate does not keep burning runner time on the remaining
    // gates. Removing the flag silently reverts to running every independent
    // gate to completion.
    for (const [jobName, job] of [['node-24', node24], ['node-24-coverage', node24Coverage], ['node-24-consumers', node24Consumers], ['node-compat', nodeCompat]] as const) {
      expect(job.env, `${jobName} must enable fail-fast`).toMatchObject({ ORBIT_HARNESS_GATE_FAIL_FAST: '1' })
    }

    // The native Windows lanes with run-gates aggregates fail fast for the
    // same reason: a failing gate aborts the sibling gate instead of waiting
    // out the multi-minute instrumented coverage run.
    expect(windowsBuild.env, 'windows-build must enable fail-fast').toMatchObject({ ORBIT_HARNESS_GATE_FAIL_FAST: '1' })
    expect(windowsCoverage.env, 'windows-coverage must enable fail-fast').toMatchObject({ ORBIT_HARNESS_GATE_FAIL_FAST: '1' })

    // The observational lane stays complete: it is continue-on-error by design
    // and exists to collect as much Windows-native evidence per run as
    // possible, so the first failure must not truncate the rest.
    expect(observational?.env).toMatchObject({ ORBIT_HARNESS_GATE_FAIL_FAST: '' })
  })

  it('runs the darwin unit parity inventory at the coverage lanes\' test budget', () => {
    const coverage = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-24-coverage')
    if (!isRecord(coverage.env) || typeof coverage.env.ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS !== 'string') {
      throw new TypeError('node-24-coverage must grant ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS')
    }
    const unitDarwin = workflowJob(loadWorkflow('.github/workflows/sandbox.yml'), 'unit-darwin')
    if (!Array.isArray(unitDarwin.steps)) throw new TypeError('unit-darwin job must define steps')
    const unit = unitDarwin.steps.filter(isRecord).find(step => step.name === 'Unit tests (darwin parity)')
    // The whole unit inventory on a shared macos-latest runner pays the same
    // scheduling delay the coverage lanes absorb; the ci-unit aggregate is the
    // `pnpm run test` path that consumes the variable, and the value is the
    // coverage lane's so the two budget classes cannot drift apart.
    expect(unit).toMatchObject({
      run: 'pnpm run check:ci:unit',
      env: { ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS: coverage.env.ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS },
    })
  })

  it('runs standalone checks on GitHub-hosted images', () => {
    const expectedFilenames = workflowJob(loadWorkflow('.github/workflows/expected-filenames.yml'), 'expected-filenames')
    const sandbox = workflowJob(loadWorkflow('.github/workflows/sandbox.yml'), 'sandbox-e2e')
    expect(expectedFilenames['runs-on']).toBe('ubuntu-24.04')
    expect(sandbox['runs-on']).toBe('${{ matrix.os }}')
  })

  it('runs required benchmarks on GitHub-hosted Linux', () => {
    const workflow = loadWorkflow('.github/workflows/ci.yml')
    const benchmark = workflowJob(workflow, 'node-24-bench')
    const aggregate = workflowJob(workflow, 'all-checks-passed')

    expect(benchmark['runs-on']).toBe('ubuntu-24.04')
    expect(benchmark.if).toBe("github.event_name == 'pull_request'")
    expect(benchmark.needs).toBe('node-24-build')
    expect(benchmark['continue-on-error']).toBeUndefined()
    expect(aggregate.needs).toContain('node-24-bench')

    const report = workflowJob(workflow, 'node-24-bench-report')
    expect(report['runs-on']).toBe('ubuntu-24.04')
    expect(report.if).toBe("${{ !cancelled() && github.event_name == 'pull_request' }}")
    expect(JSON.stringify(report.steps)).not.toContain('pnpm install')
  })

  it('always restores the hosted benchmark pnpm cache', () => {
    const benchmark = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-24-bench')
    if (!Array.isArray(benchmark.steps)) throw new TypeError('benchmark job must define steps')
    const caches = benchmark.steps.filter(step => isRecord(step) && step.uses === 'actions/cache/restore@v6.1.0')

    expect(caches).toHaveLength(1)
    expect(caches[0]).not.toHaveProperty('if')
    expect(caches[0]).toMatchObject({
      with: {
        path: '${{ steps.pnpm-store.outputs.path }}',
        key: "${{ runner.os }}-node-${{ env.PRIMARY_NODE_VERSION }}-pnpm-${{ hashFiles('pnpm-lock.yaml') }}",
      },
    })
  })

  it('bounds each benchmark phase job to twenty minutes and runs it on the restored shared build', () => {
    const benchmark = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-24-bench')
    if (!Array.isArray(benchmark.steps)) throw new TypeError('benchmark job must define steps')
    const steps = benchmark.steps.filter(isRecord)
    const index = (name: string): number => steps.findIndex(step => step.name === name)

    expect(benchmark['timeout-minutes']).toBe(20)
    expect(benchmark.steps).toContainEqual({
      name: 'Run performance benchmarks',
      env: { ORBIT_HARNESS_GATE_VERBOSE: '1' },
      run: 'pnpm run check:ci:bench-prebuilt',
    })
    expect(steps[index('Download build output')]).toMatchObject({ uses: 'actions/download-artifact@v8.0.1', with: { name: 'build-output' } })
    expect(index('Download build output')).toBeGreaterThan(index('Install (immutable)'))
    expect(index('Unpack build output')).toBeGreaterThan(index('Download build output'))
    // A restored addon from another runner pool that does not load is rebuilt here.
    const addon = index('Rebuild the native addon if the restored one does not load')
    expect(addon).toBeGreaterThan(index('Unpack build output'))
    expect(index('Run performance benchmarks')).toBeGreaterThan(addon)
    expect(String(steps[addon]?.run)).toContain('process.dlopen({ exports: {} }, process.argv[1])')
    expect(String(steps[addon]?.run)).toContain('pnpm run build:native-system')
    expect(String(steps[index('Unpack build output')]?.run)).toContain('tar -xmf -')
  })

  it('uploads the results of each phase and publishes one scaled report even when a budget fails', () => {
    const workflow = loadWorkflow('.github/workflows/ci.yml')
    const benchmark = workflowJob(workflow, 'node-24-bench')
    const report = workflowJob(workflow, 'node-24-bench-report')
    if (!Array.isArray(benchmark.steps) || !Array.isArray(report.steps)) throw new TypeError('benchmark jobs must define steps')

    expect(benchmark.steps).toContainEqual({
      name: 'Upload benchmark results',
      if: '${{ !cancelled() }}',
      uses: 'actions/upload-artifact@v7.0.1',
      with: {
        name: 'benchmark-results-${{ matrix.shard }}',
        path: 'benchmarks/.orbit-harness-report/',
        'include-hidden-files': true,
        'if-no-files-found': 'warn',
        'retention-days': 7,
        overwrite: true,
      },
    })
    const uploadIndex = benchmark.steps.findIndex(step => isRecord(step) && step.name === 'Upload benchmark results')
    const benchmarkIndex = benchmark.steps.findIndex(step => isRecord(step) && step.name === 'Run performance benchmarks')
    expect(uploadIndex).toBeGreaterThan(benchmarkIndex)

    const steps = report.steps.filter(isRecord)
    const download = steps.findIndex(step => step.name === 'Download benchmark results')
    const render = steps.findIndex(step => step.name === 'Render scaled benchmark report')
    const publish = steps.findIndex(step => step.name === 'Upload scaled benchmark report')
    expect(steps[download]).toMatchObject({ with: { pattern: 'benchmark-results-*' } })
    expect(String(steps[render]?.run)).toContain('node scripts/render-benchmark-report.ts benchmarks/.orbit-harness-report')
    expect(render).toBeGreaterThan(download)
    expect(publish).toBeGreaterThan(render)
    expect(steps[publish]).toEqual({
      name: 'Upload scaled benchmark report',
      if: '${{ !cancelled() }}',
      uses: 'actions/upload-artifact@v7.0.1',
      with: {
        name: 'benchmark-report',
        path: 'benchmarks/.orbit-harness-report/',
        'include-hidden-files': true,
        'if-no-files-found': 'warn',
        'retention-days': 7,
      },
    })
  })

  it('splits both Wine TypeScript faces and retains their aggregate heap budgets', () => {
    const wineGates = readFileSync(resolve(root, 'scripts/wine-windows-gates.sh'), 'utf8')

    const references = wineGates.indexOf(
      'wine_node "$scratch/logs/host-references.log" --import tsx/esm scripts/compile-referenced-projects.ts host',
    )
    const aggregate = wineGates.indexOf(
      'wine_node "$scratch/logs/host-tsc.log" --max-old-space-size=8192 "$tsc_js" -p tsconfig.host.json --pretty false',
    )
    const metadata = wineGates.indexOf('wine_node "$scratch/logs/host-typert.log" --import tsx/esm scripts/generate-typert.ts')
    expect(metadata).toBeGreaterThan(-1)
    expect(references).toBeGreaterThan(metadata)
    expect(aggregate).toBeGreaterThan(references)
    expect(wineGates).not.toContain('-b tsconfig.host.json')
    const clientReferences = wineGates.indexOf('wine_node "$scratch/logs/client-references.log" --import tsx/esm scripts/compile-referenced-projects.ts client')
    const clientAggregate = wineGates.indexOf('wine_node "$scratch/logs/client-tsc.log" --max-old-space-size=8192 "$tsc_js" -p tsconfig.client.json --pretty false')
    expect(clientReferences).toBeGreaterThan(aggregate)
    expect(clientAggregate).toBeGreaterThan(clientReferences)
    expect(wineGates).not.toContain('-b tsconfig.client.json')
    expect(wineGates).toContain('  "$scratch/logs/client-references.log" \\')
  })

  it('compiles the Wine gate with TypeScript 6 whatever compiler the caller selects', () => {
    const wineGates = readFileSync(resolve(root, 'scripts/wine-windows-gates.sh'), 'utf8')
    // The aggregate checks start the TypeScript 6 launcher by path; the package compilations read this variable.
    const selection = wineGates.indexOf('\nexport ORBIT_HARNESS_TYPESCRIPT_COMPILER=typescript6\n')
    expect(selection).toBeGreaterThan(-1)
    expect(selection).toBeLessThan(wineGates.indexOf('scripts/compile-referenced-projects.ts host'))
  })

  it('runs each manual suite independently of main push checks', () => {
    const workflow = loadWorkflow('.github/workflows/ci-master.yml')
    if (!isRecord(workflow.on) || !isRecord(workflow.jobs)) throw new TypeError('CI master must define triggers and jobs')
    const suites = { linux: 'serial-linux', windows: 'serial-windows', macos: 'serial-macos', 'ssh-helper': 'ssh-helper', wine: 'windows' }
    expect(Object.keys(workflow.on).sort()).toEqual(['push', 'workflow_dispatch'])
    expect(workflow.on).toMatchObject({
      push: { branches: ['main'] },
      workflow_dispatch: { inputs: { suite: { type: 'choice', required: true, default: 'linux', options: Object.keys(suites) } } },
    })

    const jobs = Object.entries(workflow.jobs)
    function enabled(event: string, ref: string, suite = ''): string[] {
      const context = { github: { event_name: event, ref }, inputs: { suite } }
      return jobs.filter(([name, job]) => {
        if (!isRecord(job) || typeof job.if !== 'string') throw new TypeError(`${name} must define a trigger condition`)
        return runInNewContext(job.if, context, { timeout: 1000 }) === true
      }).map(([name]) => name).sort()
    }

    expect(enabled('push', 'refs/heads/main')).toEqual(['python-runtime', 'serial-linux', 'serial-windows', 'windows'])
    expect(enabled('push', 'refs/heads/topic')).toEqual([])
    expect(enabled('pull_request', 'refs/pull/42/merge', 'wine')).toEqual([])
    for (const [suite, name] of Object.entries(suites)) {
      expect(enabled('workflow_dispatch', 'refs/heads/topic', suite)).toEqual([name])
    }
    expect(enabled('workflow_dispatch', 'refs/tags/orbit-v0.2.2-alpha.2', 'wine')).toEqual(['windows'])
  })

  it('cancels superseded runs separately for main pushes, manual suites, and pull requests', () => {
    const workflow = loadWorkflow('.github/workflows/ci-master.yml')
    expect(workflow.concurrency).toEqual({
      group: "${{ github.workflow }}-${{ github.ref }}-${{ inputs.suite || 'push' }}",
      'cancel-in-progress': true,
    })
    for (const name of ['serial-linux', 'serial-macos', 'serial-windows']) {
      expect(workflowJob(workflow, name).concurrency).toBeUndefined()
    }

    for (const file of ['ci.yml', 'ci-windows.yml', 'ci-python.yml']) {
      const pr = loadWorkflow('.github/workflows/' + file)
      if (!isRecord(pr.on)) throw new TypeError(`${file} must define triggers`)
      expect(Object.keys(pr.on)).toEqual(['pull_request'])
      expect(pr.concurrency).toEqual({ group: '${{ github.workflow }}-${{ github.ref }}', 'cancel-in-progress': true })
      expect(pr.env).toEqual(workflow.env)
    }
  })

  it('redirects the Node compile cache to the data-volume runner temp before the first pnpm call', () => {
    const prWorkflow = loadWorkflow('.github/workflows/ci.yml')
    const masterWorkflow = loadWorkflow('.github/workflows/ci-master.yml')
    const redirectLanes = [
      [prWorkflow, 'node-24'],
      [prWorkflow, 'node-24-coverage'],
      [prWorkflow, 'node-24-coverage-report'],
      [prWorkflow, 'node-24-build'],
      [prWorkflow, 'node-24-typecheck-cross-check'],
      [prWorkflow, 'node-24-consumers'],
      [prWorkflow, 'node-24-web-snapshot'],
      [masterWorkflow, 'serial-linux'],
    ] as const
    for (const [workflow, jobKey] of redirectLanes) {
      const job = workflowJob(workflow, jobKey)
      if (!Array.isArray(job.steps)) throw new TypeError(`${jobKey} must define steps`)
      const redirectStepIndex = job.steps.findIndex((step): step is Record<string, unknown> & { run: string } => (
        isRecord(step) && typeof step.run === 'string'
          && step.run.includes('NODE_COMPILE_CACHE=${{ runner.temp }}/node-compile-cache')
          && step.run.includes('"$GITHUB_ENV"')
      ))
      // Removing this injection would send every pnpm call in the lane (setup,
      // store-path probe, install, and the gate) back to the root partition's
      // /tmp; rationale in
      // .github/workflows/ci.yml.
      expect(redirectStepIndex, `${jobKey} must inject NODE_COMPILE_CACHE into GITHUB_ENV`).toBeGreaterThan(-1)
      const pnpmSetupIndex = job.steps.findIndex((step): step is Record<string, unknown> & { uses: string } => (
        isRecord(step) && typeof step.uses === 'string' && step.uses.includes('pnpm/action-setup')
      ))
      expect(pnpmSetupIndex, `${jobKey} must run pnpm/action-setup`).toBeGreaterThan(-1)
      expect(redirectStepIndex, `${jobKey} must redirect before pnpm/action-setup runs pnpm`).toBeLessThan(pnpmSetupIndex)
    }
  })

  it('keeps supported LSP source under native Windows coverage', () => {
    const config = readFileSync(resolve(root, 'vitest.config.ts'), 'utf8')

    expect(config).not.toContain('packages/lsp/lsp-stdio/src/connection.ts')
    expect(config).not.toContain('packages/lsp/lsp-stdio/src/index.ts')
    expect(config).not.toContain('packages/lsp/lsp-stdio/src/instance.ts')
  })

  it('requires release-shaped Python runtime validation on Linux and Windows x64 in CI Python', () => {
    const workflow = loadWorkflow('.github/workflows/ci-python.yml')
    const pythonRuntime = workflowJob(workflow, 'python-runtime')
    const aggregate = workflowJob(workflow, 'python-checks-passed')
    if (!Array.isArray(aggregate.needs)) {
      throw new TypeError('CI Python aggregate must define required job dependencies')
    }

    expect(pythonRuntime).toMatchObject({
      if: "github.event_name == 'pull_request'",
      name: 'python runtime / release-shaped matrix',
      uses: './.github/workflows/build-exe-for-python-sdk.yml',
      with: { targets: 'node24-linux-x64,node24-win-x64', ci: true },
    })
    expect(pythonRuntime.secrets).toBeUndefined()
    expect(aggregate.needs).toEqual(['python-sdk', 'python-runtime'])
    for (const file of ['ci.yml', 'ci-windows.yml']) {
      const other = loadWorkflow('.github/workflows/' + file)
      if (!isRecord(other.jobs)) throw new TypeError(`${file} must define jobs`)
      expect(other.jobs).not.toHaveProperty('python-runtime')
    }
  })

  it('builds SSH executables only for explicit manual or release requests', () => {
    const ci = loadWorkflow('.github/workflows/ci.yml')
    if (!isRecord(ci.jobs)) throw new Error('PR CI must define jobs')
    expect(Object.values(ci.jobs)).not.toContainEqual(expect.objectContaining({ uses: './.github/workflows/build-exe-for-ssh-helper.yml' }))
    expect(workflowJob(ci, 'all-checks-passed').needs).not.toContain('ssh-helper')
    const master = workflowJob(loadWorkflow('.github/workflows/ci-master.yml'), 'ssh-helper')
    if (typeof master.if !== 'string') throw new Error('SSH manual caller must define its trigger condition')
    for (const [event, suite, expected] of [
      ['push', 'ssh-helper', false], ['pull_request', 'ssh-helper', false],
      ['workflow_dispatch', 'linux', false], ['workflow_dispatch', 'ssh-helper', true],
    ] as const) {
      expect(runInNewContext(master.if, { github: { event_name: event, ref: 'refs/heads/main' }, inputs: { suite } }, { timeout: 1000 })).toBe(expected)
    }
    expect(master.with).toEqual({ targets: 'node24-linux-x64,node24-linux-arm64,node24-macos-arm64,node24-macos-x64' })
    const workflow = loadWorkflow('.github/workflows/build-exe-for-ssh-helper.yml')
    if (!isRecord(workflow.on)) throw new Error('SSH builder must define triggers')
    expect(Object.keys(workflow.on).sort()).toEqual(['workflow_call', 'workflow_dispatch'])
  })

  it('requires SSH helper acceptance before uploading artifacts', () => {
    const workflow = loadWorkflow('.github/workflows/build-exe-for-ssh-helper.yml')
    const build = workflowJob(workflow, 'build')
    if (!Array.isArray(build.steps)) throw new Error('SSH build must define its verification steps')
    const steps = build.steps.filter(isRecord)
    const artifact = steps.findIndex(step => String(step.run).includes('scripts/verify-ssh-helper-artifact.ts'))
    const transport = steps.findIndex(step => String(step.run).includes('scripts/verify-ssh-helper-ssh.ts'))
    const landlock = steps.findIndex(step => String(step.run).includes('--backend=landlock-run'))
    const upload = steps.findIndex(step => String(step.uses).startsWith('actions/upload-artifact@'))
    expect(artifact).toBeGreaterThan(-1)
    expect(landlock).toBeGreaterThan(artifact)
    expect(transport).toBeGreaterThan(artifact)
    expect(upload).toBeGreaterThan(transport)
    for (const index of [artifact, transport, landlock, upload]) expect(steps[index]).not.toHaveProperty('continue-on-error', true)
    expect(upload).toBeGreaterThan(landlock)
    expect(steps[landlock]?.if).toBe("runner.os == 'Linux'")
    expect(steps[transport]?.if).toBe("runner.os == 'Linux'")
    expect(steps[upload]).toMatchObject({
      with: { name: 'ssh-helper-${{ matrix.target }}', path: 'dist-exe/ssh-helper/*', 'if-no-files-found': 'error' },
    })
  })

  it('reserves SSH release retention for an explicit reusable caller', () => {
    const workflow = loadWorkflow('.github/workflows/build-exe-for-ssh-helper.yml')
    expect(workflow.permissions).toEqual({ contents: 'read' })
    expect(workflowEvent(workflow, 'workflow_call').inputs).toMatchObject({
      release: { type: 'boolean', default: false },
    })
    expect(workflowEvent(workflow, 'workflow_dispatch').inputs).not.toHaveProperty('release')
    expect(workflow.concurrency).toEqual({
      group: 'ssh-helper-${{ github.workflow }}-${{ github.ref }}',
      'cancel-in-progress': '${{ !inputs.release }}',
    })
    expect(workflowJob(workflow, 'build')).toMatchObject({
      needs: 'plan',
      'runs-on': '${{ matrix.runner }}',
      strategy: { matrix: { include: '${{ fromJSON(needs.plan.outputs.matrix) }}' } },
    })
  })

  it('validates the SSH native matrix before allocating runners', () => {
    const plan = workflowJob(loadWorkflow('.github/workflows/build-exe-for-ssh-helper.yml'), 'plan')
    const source = nodeStepSource(plan, 'targets')
    const evaluate = (requested: string): unknown => {
      let output = ''
      runInNewContext(source, {
        process: { env: { REQUESTED_TARGETS: requested, GITHUB_OUTPUT: 'output' } },
        appendFileSync: (_path: string, text: string) => { output += text },
      }, { timeout: 1000 })
      return JSON.parse(output.slice('matrix='.length))
    }
    expect(evaluate('')).toHaveLength(4)
    expect(evaluate('node24-linux-arm64')).toEqual([{ target: 'node24-linux-arm64', runner: 'ubuntu-24.04-arm' }])
    for (const invalid of ['node24-linux-arm64,node24-linux-arm64', 'node24-win-x64', 'node24-linux-x64,', ' ']) {
      expect(() => evaluate(invalid)).toThrow('Invalid or duplicate')
    }
  })

  it('keeps every Vitest project process-isolated on native Windows', () => {
    const config = readFileSync(resolve(root, 'vitest.config.ts'), 'utf8')

    expect(config).not.toContain("pool: process.platform === 'win32' ? 'threads' : 'forks'")
    expect(config.match(/pool: 'forks'/g)).toHaveLength(2)
  })

  it('applies the lane test budget inside every Vitest project', () => {
    // Each inline project spreads coverageTestTimeoutOptions, the only route
    // for ORBIT_HARNESS_COVERAGE_TEST_TIMEOUT_MS into projects; the behavior itself is
    // pinned by scripts/lane-test-budget.spec.ts.
    const config = readFileSync(resolve(root, 'vitest.config.ts'), 'utf8')

    expect(config).toContain('const laneTestBudget = coverageTestTimeoutOptions(process.env[COVERAGE_TEST_TIMEOUT_ENV])')
    expect(config.match(/^ {10}\.\.\.laneTestBudget,$/gm)).toHaveLength(2)
  })
})

describe('GitHub-hosted CI', () => {
  it.each([
    'ci.yml', 'ci-windows.yml', 'ci-python.yml', 'ci-master.yml', 'build-exe-for-python-sdk.yml',
    'build-exe-for-ssh-helper.yml', 'expected-filenames.yml', 'plugin-compat.yml', 'sandbox.yml', 'node-addon-system.yml',
  ])('uses standard runner images in %s', (file) => {
    const { jobs } = loadWorkflow('.github/workflows/' + file)
    if (!isRecord(jobs)) throw new TypeError('Workflow must define jobs')
    for (const [name, job] of Object.entries(jobs)) {
      if (!isRecord(job)) throw new TypeError('Workflow job must be a mapping')
      if (job.uses) continue
      expect([
        'ubuntu-24.04', 'ubuntu-latest', 'windows-2025', 'windows-latest', 'macos-latest',
        "${{ matrix.os == 'macos' && 'macos-latest' || 'ubuntu-24.04' }}",
        '${{ matrix.runner }}', '${{ matrix.os }}',
      ], name).toContain(job['runs-on'])
    }
  })

  it('uses the native image selected for each Python target', () => {
    const builder = loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml')
    const plan = workflowStepsForTest(builder, 'plan').map(step => step.run).join('\n')
    for (const [target, image] of [
      ['linux-x64', 'ubuntu-latest'], ['win-x64', 'windows-2025'], ['linux-arm64', 'ubuntu-24.04-arm'],
      ['macos-arm64', 'macos-latest'], ['macos-x64', 'macos-15-intel'],
    ] as const) {
      expect(plan.replace(/ +/g, ' ')).toContain('node24-' + target + ') runner=' + image + ' ;;')
    }
    expect(workflowJob(builder, 'build')['runs-on']).toBe('${{ matrix.runner }}')
  })
})

describe('bubblewrap preparation script', () => {
  it('pins bubblewrap to a recorded Launchpad build and excludes Ubuntu pool downloads', () => {
    const script = readFileSync(resolve(root, 'scripts/prepare-ci-bubblewrap.sh'), 'utf8')
    const url = /^readonly BUBBLEWRAP_URL="([^"]+)"$/mu.exec(script)?.[1]

    expect(url).toMatch(
      /^https:\/\/launchpad\.net\/ubuntu\/\+source\/bubblewrap\/[^/]+\/\+build\/\d+\/\+files\/bubblewrap_[^/]+_amd64\.deb$/u,
    )
    // Ubuntu removes superseded versions from its live package pool.
    expect(script).not.toMatch(/https?:\/\/[^/'"\s]+\/ubuntu(?:-ports)?\/pool\//u)
  })

  it('verifies the archive against the pinned digest', () => {
    const script = readFileSync(resolve(root, 'scripts/prepare-ci-bubblewrap.sh'), 'utf8')

    expect(script).toMatch(/^readonly BUBBLEWRAP_SHA256='[0-9a-f]{64}'$/mu)
    expect(script).toContain('acquire_verified_archive "$BUBBLEWRAP_URL" "$BUBBLEWRAP_SHA256" "$archive"')
  })

  it.each(['ci.yml', 'ci-master.yml'])(
    '%s caches the verified archive for every bubblewrap installation',
    (name) => {
      const script = readFileSync(resolve(root, 'scripts/prepare-ci-bubblewrap.sh'), 'utf8')
      expect(script).toContain('readonly BUBBLEWRAP_CACHE_DIR="${HOME}/.cache/orbit-ci/bubblewrap"')
      const cache = {
        path: '~/.cache/orbit-ci/bubblewrap',
        key: "bubblewrap-${{ runner.os }}-${{ runner.arch }}-${{ hashFiles('scripts/prepare-ci-bubblewrap.sh') }}",
      }
      const workflow = loadWorkflow('.github/workflows/' + name)
      if (!isRecord(workflow.jobs)) throw new TypeError(`${name} must define jobs`)

      let preparations = 0
      for (const [jobName, job] of Object.entries(workflow.jobs)) {
        if (!isRecord(job) || !Array.isArray(job.steps)) continue
        const steps = job.steps.filter(isRecord)
        const preparation = steps.findIndex(step =>
          typeof step.run === 'string' && step.run.includes('bash scripts/prepare-ci-bubblewrap.sh'))
        if (preparation < 0) continue
        preparations += 1
        const key = `${name}:${jobName}`
        const cacheHit = "steps.bubblewrap-cache.outputs.cache-hit != 'true'"
        expect(steps[preparation - 1], key).toEqual({
          name: 'Restore verified bubblewrap archive',
          id: 'bubblewrap-cache',
          uses: 'actions/cache/restore@v6.1.0',
          with: cache,
        })
        expect(steps[preparation + 1], key).toEqual({
          name: 'Save verified bubblewrap archive',
          if: cacheHit,
          uses: 'actions/cache/save@v6.1.0',
          with: cache,
        })
      }
      expect(preparations).toBeGreaterThan(0)
    },
  )
})

describe('Python wheel workflows', () => {
  it('shares the versioned SDK wheel with every selected runtime and uploads only the tested wheel', () => {
    const workflow = loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml')
    const sdk = workflowStepsForTest(workflow, 'sdk-wheel')
    const sdkWheel = 'orbit_harness_sdk-${{ needs.plan.outputs.version }}-py3-none-any.whl'
    const runtimeWheel = '${{ steps.runtime-posix.outputs.wheel || steps.runtime-windows.outputs.wheel }}'
    expect(sdk.at(-1)).toMatchObject({
      uses: 'actions/upload-artifact@v7.0.1',
      with: { name: sdkWheel, path: 'dist-python/' + sdkWheel, 'if-no-files-found': 'error' },
    })
    const steps = workflowStepsForTest(workflow, 'build')
    const download = steps.findIndex(step => String(step.uses).startsWith('actions/download-artifact@'))
    expect(steps[download]).toMatchObject({ with: { name: sdkWheel, path: 'dist-python' } })
    const uploads = steps.filter(step => String(step.uses).startsWith('actions/upload-artifact@'))
    expect(uploads).toEqual([steps.at(-1)])
    expect(uploads[0]).toMatchObject({
      with: { name: runtimeWheel, path: 'dist-python/' + runtimeWheel, 'if-no-files-found': 'error' },
    })
    expect(uploads[0]).not.toHaveProperty('if')
    for (const check of [
      'Run installed-wheel keyless black-box tests (POSIX)', 'Run installed-wheel keyless black-box tests (Windows)',
      'Check Linux GLIBC requirements', 'Check macOS payload architecture and deployment target',
      'Run wheel in a manylinux 2.28 container',
    ]) {
      const index = steps.findIndex(step => step.name === check)
      expect(index, check).toBeGreaterThan(download)
      expect(steps[index]).not.toHaveProperty('continue-on-error', true)
    }
  })

  it('exposes the native wheel builder to the release caller with normalized versions', () => {
    const workflow = loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml')
    expect(Object.keys(workflow.on as Record<string, unknown>).sort()).toEqual(['workflow_call', 'workflow_dispatch'])
    const call = workflowEvent(workflow, 'workflow_call')
    const plan = workflowJob(workflow, 'plan')
    const build = workflowJob(workflow, 'build')
    if (!isRecord(call.inputs) || !Array.isArray(plan.steps) || !Array.isArray(build.steps)) {
      throw new TypeError('Python wheel builder must define workflow_call inputs and plan steps')
    }

    const buildSteps: unknown[] = build.steps
    const manylinuxAddon = buildSteps.find(step => isRecord(step) && step.name === 'Rebuild Linux node-pty against manylinux 2.28')
    const macosCheck = buildSteps.find(step => isRecord(step) && step.name === 'Check macOS payload architecture and deployment target')
    const manylinuxSmoke = buildSteps.find(step => isRecord(step) && step.name === 'Run wheel in a manylinux 2.28 container')
    const cleanVenvPosix = buildSteps.find(step => isRecord(step) && step.name === 'Install local SDK and runtime wheels into a clean venv (POSIX)')
    const cleanVenvWindows = buildSteps.find(step => isRecord(step) && step.name === 'Install local SDK and runtime wheels into a clean venv (Windows)')
    const installedKeylessPosix = buildSteps.find(step => isRecord(step) && step.name === 'Run installed-wheel keyless black-box tests (POSIX)')
    const installedKeylessWindows = buildSteps.find(step => isRecord(step) && step.name === 'Run installed-wheel keyless black-box tests (Windows)')
    if (!isRecord(macosCheck) || typeof macosCheck.run !== 'string'
      || !isRecord(cleanVenvPosix) || !isRecord(cleanVenvWindows)
      || !isRecord(installedKeylessPosix) || !isRecord(installedKeylessWindows)) {
      throw new TypeError('Python wheel builder must define native POSIX and Windows installed-wheel steps')
    }
    expect(call.inputs).toHaveProperty('targets')
    expect(call.inputs).toMatchObject({
      ci: { type: 'boolean', default: false },
      release: { type: 'boolean', default: false },
    })
    expect(call.secrets).toBeUndefined()
    expect(workflow.concurrency).toMatchObject({
      group: 'build-single-exe-${{ github.workflow }}-${{ github.ref }}',
    })
    expect(build.defaults).toBeUndefined()
    expect(plan.if).toContain('inputs.ci')
    expect(plan.if).toContain('inputs.release')
    expect(JSON.stringify(plan.steps)).toContain('pep440_version')
    const workflowJson = JSON.stringify(workflow)
    expect(workflowJson).toContain('macosx_14_0_arm64')
    expect(workflowJson).toContain('macosx_14_0_x86_64')
    expect(workflowJson).toContain('node24-macos-x64')
    expect(workflowJson).toContain('macos-15-intel')
    expect(workflowJson).toContain('win_amd64')
    expect(workflowJson).toContain('node24-win-x64')
    expect(workflowJson).toContain('windows-2025')
    expect(workflowJson).toContain('dist-python/$SDK_WHEEL')
    expect(workflowJson).toContain('dist-python/$RUNTIME_WHEEL')
    expect(workflowJson).toContain('/work/dist-python/$SDK_WHEEL')
    expect(workflowJson).toContain('/work/dist-python/$RUNTIME_WHEEL')
    expect(workflowJson).not.toContain('--find-links dist-python')
    expect(workflowJson).not.toContain('--find-links /work/dist-python')
    expect(workflowJson).not.toContain('cygpath')
    expect(manylinuxAddon).toMatchObject({ if: "runner.os == 'Linux'" })
    expect(JSON.stringify(manylinuxAddon)).toContain('manylinux_2_28_x86_64')
    expect(JSON.stringify(manylinuxAddon)).toContain('manylinux_2_28_aarch64')
    expect(JSON.stringify(manylinuxAddon)).toContain('npm_config_build_from_source=true pnpm --config.verifyDepsBeforeRun=false run install')
    expect(JSON.stringify(manylinuxAddon)).toContain('pnpm_setup_root')
    expect(JSON.stringify(manylinuxAddon)).toContain('$pnpm_setup_root:$pnpm_setup_root:ro')
    expect(JSON.stringify(manylinuxAddon)).toContain('node-pty-glibc-versions.txt')
    expect(JSON.stringify(manylinuxAddon)).toContain('le 2.28')
    expect(macosCheck).toMatchObject({ if: "runner.os == 'macOS'" })
    expect(macosCheck.run).toContain('scripts/check-macos-deployment-target.py')
    expect(macosCheck.run).toContain('lipo "$payload" -verify_arch')
    expect(macosCheck.run).toContain('$EXE-rg')
    expect(macosCheck.run).toContain('$EXE-spawn-helper')
    expect(JSON.stringify(installedKeylessPosix)).toContain('--scenario sdk-loopback')
    expect(JSON.stringify(installedKeylessPosix)).toContain('env -u PYTHONPATH')
    expect(JSON.stringify(installedKeylessWindows)).toContain('--scenario sdk-loopback --installed-wheel')
    expect(installedKeylessWindows).toMatchObject({ if: "runner.os == 'Windows'", shell: 'pwsh' })
    expect(cleanVenvWindows).toMatchObject({ if: "runner.os == 'Windows'", shell: 'pwsh' })
    expect(JSON.stringify(cleanVenvWindows)).toContain('Scripts\\\\python.exe')
    expect(manylinuxSmoke).toMatchObject({ if: "runner.os == 'Linux'" })
    expect(JSON.stringify(manylinuxSmoke)).toContain('-e ORBIT_HARNESS_TELEMETRY_DISABLED')
  })

  it.each([
    ['POSIX', 'posix', "runner.os != 'Windows'"],
    ['Windows', 'windows', "runner.os == 'Windows'"],
  ])('runs native command regressions through the installed %s wheels', (platform, suffix, condition) => {
    const build = workflowJob(loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml'), 'build')
    if (!Array.isArray(build.steps)) throw new TypeError('Python wheel builder must define steps')
    const steps = build.steps.filter(isRecord)
    const installIndex = steps.findIndex(step => step.id === `smoke-venv-${suffix}`)
    const testIndex = steps.findIndex(step => step.name === `Run installed-wheel native command tests (${platform})`)
    expect(installIndex).toBeGreaterThanOrEqual(0)
    expect(testIndex).toBeGreaterThan(installIndex)
    const install = steps[installIndex]
    const test = steps[testIndex]
    expect(install?.run).toContain('pytest>=8.0')
    expect(test).toMatchObject({ if: condition })
    expect(test).not.toHaveProperty('continue-on-error')
    expect(test?.run).toContain(`"\${{ steps.smoke-venv-${suffix}.outputs.python }}" -I`)
    expect(test?.run).toContain('run_installed_commands.py')
    if (platform === 'Windows') {
      expect(test).toHaveProperty('shell', 'pwsh')
      expect(test?.run).toContain('if ($LASTEXITCODE -ne 0) { throw')
    }
  })

  it.each([
    ['macos-arm64', 'macosx_14_0_arm64', 'arm64'],
    ['macos-x64', 'macosx_14_0_x86_64', 'x86_64'],
  ])('matches the %s wheel tag to the architecture checked on each payload', (platform, tag, architecture) => {
    const steps = workflowStepsForTest(loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml'), 'build')
    const names = steps.find(step => step.id === 'runtime-posix')
    const check = steps.find(step => step.name === 'Check macOS payload architecture and deployment target')
    expect(names?.run).toContain(platform + ') wheel=orbit_harness_runtime_bin-$VERSION-py3-none-' + tag + '.whl')
    expect(check?.run).toContain(platform + ') macho_arch=' + architecture)
    expect(check?.run).toContain('lipo "$payload" -verify_arch "$macho_arch"')
    expect(check?.run).toContain('--platform "$PLATFORM" "$EXE" "$EXE-rg" "$EXE-spawn-helper"')
  })

  it('uses the installed Windows x64 wheel in a clean Python environment', () => {
    const steps = workflowStepsForTest(loadWorkflow('.github/workflows/build-exe-for-python-sdk.yml'), 'build')
    const runtime = steps.find(step => step.id === 'runtime-windows')
    const install = steps.find(step => step.id === 'smoke-venv-windows')
    const check = steps.find(step => step.name === 'Run installed-wheel keyless black-box tests (Windows)')
    expect(runtime?.run).toContain('orbit_harness_runtime_bin-$env:VERSION-py3-none-win_amd64.whl')
    expect(install?.env).toMatchObject({ RUNTIME_WHEEL: '${{ steps.runtime-windows.outputs.wheel }}' })
    expect(install?.run).toContain('"dist-python/$env:SDK_WHEEL" "dist-python/$env:RUNTIME_WHEEL"')
    expect(check?.run).toContain('Remove-Item Env:PYTHONPATH')
    expect(check?.run).toContain('Remove-Item Env:ORBIT_HARNESS_RUNTIME_MODE')
    expect(check?.run).toContain('"${{ steps.smoke-venv-windows.outputs.python }}"')
    expect(check?.run).toContain('if ($LASTEXITCODE -ne 0) { throw')
  })
})

function workflowStepsForTest(workflow: Record<string, unknown>, jobName: string): Record<string, unknown>[] {
  const job = workflowJob(workflow, jobName)
  if (!Array.isArray(job.steps)) throw new TypeError(`${jobName} must define steps`)
  if (!job.steps.every(isRecord)) throw new TypeError(`${jobName} steps must be records`)
  return job.steps
}

describe('Workflow permissions and triggers', () => {
  it.each(workflowFiles)('%s limits repository permissions and keeps secrets out of automatic jobs', (file) => {
    const workflow = loadWorkflow('.github/workflows/' + file)
    if (!isRecord(workflow.on) || !isRecord(workflow.jobs) || !isRecord(workflow.permissions)) {
      throw new TypeError(file + ' must define triggers, permissions and jobs')
    }
    const permissions = [workflow.permissions]
    for (const job of Object.values(workflow.jobs)) {
      if (!isRecord(job)) throw new TypeError('Expected a job mapping')
      if (job.permissions !== undefined) {
        if (!isRecord(job.permissions)) throw new TypeError('Expected explicit job permissions')
        permissions.push(job.permissions)
      }
    }
    for (const grants of permissions) {
      for (const [key, access] of Object.entries(grants)) {
        expect(['contents', 'actions']).toContain(key)
        expect(access).toBe('read')
      }
    }
    const serialized = JSON.stringify(workflow)
    expect(serialized).not.toMatch(/actions\/create-github-app-token@|NODE_AUTH_TOKEN|pypa\/gh-action-pypi-publish@|actions\/deploy-pages@/)
    if (serialized.includes('secrets.')) expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
  })

  it('runs only validation workflows on pull requests and main pushes', () => {
    const pullRequests: string[] = []
    const pushes: string[] = []
    for (const file of workflowFiles) {
      const workflow = loadWorkflow('.github/workflows/' + file)
      if (!isRecord(workflow.on)) throw new TypeError(file + ' must declare triggers')
      for (const trigger of Object.keys(workflow.on)) {
        expect(['pull_request', 'push', 'workflow_call', 'workflow_dispatch'], file).toContain(trigger)
      }
      if ('pull_request' in workflow.on) pullRequests.push(file)
      if ('push' in workflow.on) {
        pushes.push(file)
        expect(workflowEvent(workflow, 'push').branches).toEqual(['main'])
      }
    }
    expect(pullRequests).toEqual([
      'ci-python.yml', 'ci-windows.yml', 'ci.yml', 'expected-filenames.yml', 'node-addon-system.yml', 'plugin-compat.yml',
    ])
    expect(pushes).toEqual(['ci-master.yml', 'node-addon-system.yml', 'sandbox.yml'])
  })

  it('limits the ARM packaging service token to retrieving the build inputs', () => {
    const workflow = loadWorkflow('.github/workflows/orbit-linux-arm-runtime.yml')
    const steps = workflowStepsForTest(workflow, 'input')
    expect(steps.filter(step => JSON.stringify(step).includes('secrets.'))).toEqual([expect.objectContaining({
      env: { ORBIT_HARNESS_PACKAGE_API_TOKEN: '${{ secrets.ORBIT_HARNESS_PACKAGE_API_TOKEN }}' },
      run: 'python3 scripts/internal-linux-arm-runtime.py',
    })])
    const upload = steps.find(step => String(step.uses).startsWith('actions/upload-artifact@'))
    expect(upload?.with).toMatchObject({ 'if-no-files-found': 'error', 'retention-days': 1 })
    const build = workflowJob(workflow, 'build')
    expect(build).toMatchObject({ needs: 'input', 'runs-on': 'ubuntu-24.04-arm' })
    expect(JSON.stringify(build)).not.toContain('secrets.')
    expect(JSON.stringify(workflow.env)).not.toContain('secrets.')
  })

  it('requires both external provider keys before the manually requested API tests', () => {
    const workflow = loadWorkflow('.github/workflows/pi-ai-provider-e2e.yml')
    const steps = workflowStepsForTest(workflow, 'e2e')
    const keyed = steps.filter(step => JSON.stringify(step).includes('secrets.'))
    const env = {
      AZURE_OPENAI_API_KEY: '${{ secrets.AZURE_OPENAI_API_KEY_EXTERNAL }}',
      ANTHROPIC_API_KEY: '${{ secrets.ANTHROPIC_API_KEY_EXTERNAL }}',
    }
    expect(keyed).toHaveLength(2)
    expect(keyed[0]?.env).toEqual(env)
    expect(keyed[0]?.run).toContain('for name in AZURE_OPENAI_API_KEY ANTHROPIC_API_KEY')
    expect(keyed[0]?.run).toContain('exit "$missing"')
    expect(keyed[0]).not.toHaveProperty('continue-on-error')
    expect(keyed[1]?.env).toMatchObject(env)
    expect(keyed[1]?.run).toContain('packages/llm/llm-pi-ai/tests/provider-apis.e2e.ts')
  })

  it.each([
    ['ci.yml', 'all-checks-passed'],
    ['ci-windows.yml', 'windows-checks-passed'],
    ['ci-python.yml', 'python-checks-passed'],
  ])('%s rejects failed, cancelled and skipped dependencies in its required verdict', (file, name) => {
    const workflow = loadWorkflow('.github/workflows/' + file)
    const verdict = workflowJob(workflow, name)
    expect(verdict.if).toBe("${{ !cancelled() && github.event_name == 'pull_request' }}")
    const [guard] = workflowStepsForTest(workflow, name)
    expect(guard?.if).toBe("contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') || contains(needs.*.result, 'skipped')")
    expect(guard?.run).toContain('exit 1')
    expect(guard).not.toHaveProperty('continue-on-error', true)
    expect(verdict).not.toHaveProperty('continue-on-error', true)
  })
})

describe('Plugin compatibility workflows', () => {
  const CHECK_ACTION = 'New-user0/temp-harness-check/plugin-compat@master'
  const NODE_VERSION = '${{ env.PRIMARY_NODE_VERSION }}'

  /** The one step of a plugin-compat job, which calls the check action with a job command. */
  function onlyStep(workflow: Record<string, unknown>, name: string): unknown {
    const steps = workflowJob(workflow, name).steps
    if (!Array.isArray(steps)) throw new TypeError(`plugin-compat job ${name} must define steps`)
    expect(steps, `${name} must be one call of the check action`).toHaveLength(1)
    return steps[0]
  }

  it('emits declarations from the pull request commits and analyzes them with the check action, read-only and without secrets', () => {
    const analysis = loadWorkflow('.github/workflows/plugin-compat.yml')
    if (!isRecord(analysis.on)) throw new TypeError('plugin-compat workflow must define events')
    expect(analysis.name).toBe('plugin-compat')
    expect(analysis['run-name']).toBe('plugin-compat:${{ github.event.pull_request.number }}')
    expect(Object.keys(analysis.on)).toEqual(['pull_request'])
    expect(workflowEvent(analysis, 'pull_request').types).toEqual(['opened', 'synchronize', 'reopened', 'edited', 'ready_for_review'])
    expect(analysis.permissions).toEqual({ contents: 'read' })
    // A no-op edit (title or body) gets a group of its own, so it never cancels a running analysis.
    expect(analysis.concurrency).toEqual({
      'group': "plugin-compat-${{ github.event.pull_request.number }}${{ github.event.action == 'edited' && github.event.changes.base.ref.from == null && format('-edit-{0}', github.run_id) || '' }}",
      'cancel-in-progress': true,
    })
    expect(JSON.stringify(analysis)).not.toContain('secrets.')

    const local = workflowJob(analysis, 'local')
    expect(local['runs-on']).toBe('ubuntu-24.04')
    const commands = workflowStepsForTest(analysis, 'local').map(step => step.run)
    expect(commands).toContain('pnpm exec vitest run packages/boot/app-boot/tests/loader-shape.compat.spec.ts '
      + 'packages/boot/app-boot/tests/compatibility-preflight.spec.ts packages/boot/app-boot/tests/profile-compatibility.spec.ts')
    const types = workflowJob(analysis, 'types')
    expect(types).toMatchObject({
      'name': 'declarations',
      'if': "vars.ORBIT_COMMUNITY_PLUGIN_CHECK == 'true' && !github.event.pull_request.draft && (github.event.action != 'edited' || github.event.changes.base.ref.from != null)",
      'timeout-minutes': 30,
      'strategy': { 'fail-fast': false, 'matrix': { side: ['before', 'after'] } },
    })
    expect(types['runs-on']).toBe('ubuntu-24.04')
    expect(onlyStep(analysis, 'types')).toEqual({ uses: CHECK_ACTION, with: { 'command': 'declarations', 'side': '${{ matrix.side }}', 'node-version': NODE_VERSION } })

    const analyze = workflowJob(analysis, 'analyze')
    expect(analyze).toMatchObject({ 'needs': 'types', 'if': "${{ !cancelled() && needs.types.result != 'skipped' }}", 'timeout-minutes': 45 })
    expect(analyze['runs-on']).toBe('ubuntu-24.04')
    expect(onlyStep(analysis, 'analyze')).toEqual({ uses: CHECK_ACTION, with: { 'command': 'community', 'node-version': NODE_VERSION } })
  })

  it.each([
    ['opened', false, false, true],
    ['synchronize', true, false, false],
    ['ready_for_review', false, false, true],
    ['edited', false, false, false],
    ['edited', false, true, true],
  ] as const)('checks %s events with draft=%s and retargeted=%s', (action, draft, retargeted, eligible) => {
    const workflow = loadWorkflow('.github/workflows/plugin-compat.yml')
    const local = workflowJob(workflow, 'local')
    const types = workflowJob(workflow, 'types')
    if (typeof local.if !== 'string' || typeof types.if !== 'string') throw new TypeError('Expected plugin check predicates')
    const from = retargeted ? 'other' : null
    const github = { event: { action, pull_request: { draft }, changes: { base: { ref: { from } } } } }
    expect(runInNewContext(local.if, { github }, { timeout: 1000 })).toBe(eligible)
    for (const enabled of ['', 'false', 'true']) {
      const vars = { ORBIT_COMMUNITY_PLUGIN_CHECK: enabled }
      expect(runInNewContext(types.if, { github, vars }, { timeout: 1000 })).toBe(eligible && enabled === 'true')
    }
  })
})

describe('Git hooks', () => {
  it('leaves frozen Agent Note sidecars to the archive verifier', () => {
    const lefthook = loadWorkflow('lefthook.yml')

    for (const hookName of ['pre-commit', 'pre-merge-commit']) {
      const hook = lefthook[hookName]
      if (!isRecord(hook) || !Array.isArray(hook.jobs)) {
        throw new TypeError(`lefthook must define ${hookName} jobs`)
      }
      const pairing: unknown = hook.jobs.find(
        (job: unknown) => isRecord(job) && job.name === 'translation pairing (staged records)',
      )

      expect(pairing).toMatchObject({ exclude: ['.agents/notes/archived/**'] })
    }
  })

  it('repeats the pre-commit whitespace check in CI over the pull request range, with the history that range needs', () => {
    const preCommit = loadWorkflow('lefthook.yml')['pre-commit']
    if (!isRecord(preCommit) || !Array.isArray(preCommit.jobs)) throw new TypeError('lefthook must define pre-commit jobs')
    expect(preCommit.jobs).toContainEqual({ name: 'whitespace (staged)', run: 'git diff --cached --check' })

    const { steps } = workflowJob(loadWorkflow('.github/workflows/ci.yml'), 'node-24')
    if (!Array.isArray(steps)) throw new TypeError('node-24 must define steps')
    const names = steps.map((step: unknown) => isRecord(step) ? step.name ?? step.uses : undefined)
    const whitespace = names.indexOf('Check whitespace in the pull request\'s changes')
    expect(steps[whitespace]).toEqual({
      name: 'Check whitespace in the pull request\'s changes',
      env: {
        BASE_SHA: '${{ github.event.pull_request.base.sha }}',
        HEAD_SHA: '${{ github.event.pull_request.head.sha }}',
      },
      run: 'git diff --check "$BASE_SHA...$HEAD_SHA"',
    })
    // The merge base can be any number of commits behind either tip, and the check needs no installed dependency.
    expect(names[whitespace - 1]).toMatch(/^actions\/checkout@/)
    expect(steps[whitespace - 1]).toMatchObject({ with: { 'fetch-depth': 0 } })
    expect(whitespace).toBeLessThan(names.indexOf('Install (immutable)'))
  })
})

function loadWorkflow(path: string): Record<string, unknown> {
  const workflow: unknown = yaml.load(readFileSync(resolve(root, path), 'utf8'))
  if (!isRecord(workflow)) throw new TypeError(`${path} must define a workflow`)
  return workflow
}

function nodeStepSource(job: Record<string, unknown>, id: string): string {
  if (!Array.isArray(job.steps)) throw new Error('Node workflow job must define steps')
  const step: unknown = job.steps.find(value => isRecord(value) && value.id === id)
  if (!isRecord(step) || typeof step.run !== 'string') throw new Error(`Missing Node workflow step: ${id}`)
  const source = step.run.split("<<'JS'\n")[1]?.split('\nJS')[0]?.replace(/^import .*;\n/gm, '')
  if (source === undefined) throw new Error(`Workflow step ${id} must contain an executable Node script`)
  return source
}

function workflowEvent(workflow: Record<string, unknown>, event: string): Record<string, unknown> {
  if (!isRecord(workflow.on) || !isRecord(workflow.on[event])) {
    throw new TypeError(`workflow must define the ${event} event`)
  }
  return workflow.on[event]
}

function workflowJob(workflow: Record<string, unknown>, job: string): Record<string, unknown> {
  if (!isRecord(workflow.jobs) || !isRecord(workflow.jobs[job])) {
    throw new TypeError(`workflow must define the ${job} job`)
  }
  return workflow.jobs[job]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

describe('Validation workflow shells', () => {
  it.each(['ci-python.yml', 'build-exe-for-ssh-helper.yml', 'pi-ai-provider-e2e.yml'])(
    '%s runs shell blocks that parse', (file) => {
      let bash = 'bash'
      if (process.platform === 'win32') {
        // Windows' system bash.exe starts WSL. Git for Windows supplies the runner's Bash.
        const git = spawnSync('git', ['--exec-path'], { encoding: 'utf8' })
        expect(git.status, git.stderr).toBe(0)
        bash = resolve(git.stdout.trim(), '../../../bin/bash.exe')
      }
      const workflow = loadWorkflow('.github/workflows/' + file)
      if (!isRecord(workflow.jobs)) throw new TypeError(file + ' must define jobs')
      const scripts = Object.values(workflow.jobs).flatMap((job) => {
        if (!isRecord(job) || !Array.isArray(job.steps)) return []
        return job.steps.filter(isRecord).flatMap(step => typeof step.run === 'string' ? [step.run] : [])
      })
      expect(scripts.length).toBeGreaterThan(0)
      const parsed = spawnSync(bash, ['-n'], { input: scripts.join('\n'), encoding: 'utf8' })
      expect(parsed.status, parsed.stderr).toBe(0)
    },
  )
})
