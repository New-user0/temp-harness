import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { parseEnv } from 'node:util'

async function download(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'orbit download '))
  t.after(() => rm(cwd, { recursive: true, force: true, maxRetries: 5 }))
  await mkdir(join(cwd, 'config'))
  for (const path of ['.env.local.example', 'config/models.example.json', 'config/knowledge.example.json', 'config/mcp.example.json']) {
    await copyFile(path, join(cwd, path))
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('ORBIT_')))
  const run = (file = 'setup-local.mjs', ...args) => spawnSync(process.execPath, [resolve(file), ...args],
    { cwd, env, encoding: 'utf8', timeout: 15000 })
  return { cwd, run, read: path => readFile(join(cwd, path), 'utf8') }
}

test('local setup works from a clean download and preserves operator edits', async t => {
  const { cwd, run, read } = await download(t)
  const first = run()
  assert.equal(first.status, 0, first.stderr)
  const settings = parseEnv(await read('.env.local'))
  assert.equal(settings.ORBIT_PORT, '8090')
  assert.equal(settings.ORBIT_CONFIG_DIR, 'config/local')
  assert.ok(JSON.parse(await read('config/local/models.json')).models.length)
  const check = run('check-mcp.mjs', '--offline')
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stdout, /Enabled sources none/)
  await assert.rejects(read('config/mcp.json'), { code: 'ENOENT' })
  const paths = ['.env.local', 'config/local/mcp.json', 'config/local/knowledge.json', 'config/local/models.json']
  for (const name of paths) await writeFile(join(cwd, name), 'KEEP=operator-value')
  const again = run()
  assert.equal(again.status, 0, again.stderr)
  for (const name of paths) assert.equal(await read(name), 'KEEP=operator-value')
})

test('a complete bundled profile takes precedence and an incomplete one fails before any writes', async t => {
  const { cwd, run, read } = await download(t)
  const config = join(cwd, 'profiles/local/config')
  await mkdir(config, { recursive: true })
  const knowledge = { glossary: ['Example controlled term'] }
  await writeFile(join(config, 'knowledge.json'), JSON.stringify(knowledge))
  assert.equal(run().status, 1)
  await assert.rejects(read('.env.local'), { code: 'ENOENT' })
  await assert.rejects(read('config/local/models.json'), { code: 'ENOENT' })
  const mcp = { mcpServers: { neo4j: {
    url: 'http://127.0.0.1:9010/mcp', allowTools: ['search'], searchTool: 'search',
    graph: { fields: { Product: ['id', 'name'] }, paths: [] },
  } } }
  await writeFile(join(config, 'mcp.json'), JSON.stringify(mcp))
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(await read('config/local/knowledge.json')), knowledge)
  assert.deepEqual(JSON.parse(await read('config/local/mcp.json')), mcp)
  const check = run('check-mcp.mjs', '--offline')
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stdout, /Enabled sources neo4j/)
  assert.match(check.stdout, /Labels 1. Directed paths 0/)
  assert.doesNotMatch(check.stdout, /controlled term/)
})

test('the shipped profile includes the setup, mappings and review cases and passes offline checks', async t => {
  const { cwd, run, read } = await download(t)
  await cp('profiles/local', join(cwd, 'profiles/local'), { recursive: true })
  const guide = await readFile('SETUP.md', 'utf8')
  for (const cmd of ['setup:local', 'check:knowledge', 'check:local', 'build', 'test', 'check:tachyon', 'check:mcp', 'local']) {
    assert.ok(guide.includes('pnpm ' + cmd), 'Include ' + cmd + ' in the single setup guide')
  }
  for (const name of ['Review.md', 'Acceptance.md']) {
    assert.ok((await read('profiles/local/' + name)).trim().length > 0)
  }
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Using the bundled local profile/)
  for (const name of ['knowledge.json', 'mcp.json']) {
    const generated = JSON.parse(await read('config/local/' + name))
    const shipped = JSON.parse(await read('profiles/local/config/' + name))
    assert.deepEqual(generated, shipped)
  }
  const check = run('check-mcp.mjs', '--offline')
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stdout, /Context characters [1-9][0-9]*\. Enabled sources neo4j\./)
  assert.match(check.stdout, /Graph projection enabled\. Labels [1-9][0-9]*\. Directed paths [1-9][0-9]*\./)
})
