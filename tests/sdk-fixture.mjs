import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { rootCertificates } from 'node:tls'

export async function installFixture(home, env) {
  const venv = join(home, 'test python')
  const python = process.env.ORBIT_TEST_PYTHON || process.env.ORBIT_TACHYON_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
  function run(executable, args) {
    const result = spawnSync(executable, args, { env, encoding: 'utf8', timeout: 30_000 })
    assert.equal(result.status, 0, result.stderr || 'Use Python 3.12+ for the SDK integration test')
    return result.stdout.trim()
  }
  run(python, ['-I', '-c', 'import sys; assert sys.version_info >= (3,12), "Use Python 3.12+ for the SDK integration test"'])
  run(python, ['-I', '-m', 'venv', '--without-pip', venv])
  env.ORBIT_TACHYON_PYTHON = join(venv, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
  const site = run(env.ORBIT_TACHYON_PYTHON, ['-I', '-c', 'import sysconfig;print(sysconfig.get_path("purelib"))'])
  assert.ok(site.startsWith(venv))
  const target = join(site, 'tachyon_sdk/adapters/langchain')
  await mkdir(target, { recursive: true })
  await copyFile('tests/tachyon-client.py', join(target, 'langchain_client.py'))
  const settings = [
    'TACHYON_TRANSPORT=sdk',
    'DDA_TACHYON__USE_API_GATEWAY=true',
    'DDA_TACHYON__CERT_B64=' + Buffer.from(rootCertificates[0]).toString('base64'),
    'DDA_TACHYON__APIGEE_URL=https://gateway.example.test/token',
    'DDA_TACHYON__CHAT_COMPLETION_BASE_URL=https://gateway.example.test/openai/v1',
    'DDA_TACHYON__CONSUMER_KEY=fixture-key', 'DDA_TACHYON__CONSUMER_SECRET=fixture-secret',
    'DDA_TACHYON__API_KEY=fixture-key', 'DDA_TACHYON__USECASE_ID=fixture-case',
    'NEO4J_MCP_TOKEN=fixture-graph',
  ].join('\n')
  await writeFile(env.ORBIT_LOCAL_ENV_FILE, settings)
  await copyFile('config/models.example.json', join(home, 'models.json'))
  const probe = run(process.execPath, ['check-tachyon.mjs', '--local', '--all'])
  assert.equal(probe.match(/returned a completion/g)?.length, 5)
  assert.doesNotMatch(probe, /fixture-secret|fixture-graph/)
  function rejected(extra, args = ['check-env.mjs', '--local']) {
    const result = spawnSync(process.execPath, args, { env: { ...env, ...extra }, encoding: 'utf8', timeout: 30_000 })
    assert.equal(result.status, 1, result.stderr)
    assert.doesNotMatch(result.stdout + result.stderr, /fixture-secret|fixture-graph|TAC006/)
    return result.stderr
  }
  assert.match(rejected({ TACHYON_USE_API_GATEWAY: 'false' }), /TACHYON_USE_API_GATEWAY=true/)
  assert.match(rejected({ TACHYON_CERT_B64: 'invalid!' }), /CA bundle/)
  for (const key of ['rejected', 'missing-token']) {
    const denied = rejected({ TACHYON_CONSUMER_KEY: key }, ['check-tachyon.mjs', '--local', '--all'])
    assert.match(denied, /failed \(AUTH\)/)
    assert.equal(denied.match(/failed/g)?.length, 1)
  }
  const path = join(home, 'test ca.pem')
  await writeFile(path, rootCertificates[0])
  await writeFile(env.ORBIT_LOCAL_ENV_FILE, settings.replace(/^DDA_TACHYON__CERT_B64=.*$/m, 'TACHYON_CERT_PATH=' + path))
}
