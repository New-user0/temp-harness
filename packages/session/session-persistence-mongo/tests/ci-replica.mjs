/** One disposable loopback replica set per hosted coverage runner. */
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { appendFile, mkdir, mkdtemp, unlink } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { MongoClient, MongoNetworkError } from 'mongodb'

const archives = new Map([
  ['linux-x64', ['linux/mongodb-linux-x86_64-ubuntu2404-8.0.17.tgz', 'fe7bccea2ac1eed16867e9ae5a60481455ee30796f285fe67d0d02a6c2abbdda']],
  ['win32-x64', ['windows/mongodb-windows-x86_64-8.0.17.zip', '39f0b72797f73e0909da3b454739d0f86bfcd5df436509f43d3df1aeeafc30e3']],
  ['darwin-arm64', ['osx/mongodb-macos-arm64-8.0.17.tgz', 'e1ec5131b8d65f06d3a1a9f1a4bfe6f08a7d2f9c876436d33ab483d2e26840cb']],
  ['darwin-x64', ['osx/mongodb-macos-x86_64-8.0.17.tgz', 'daca542b413f4322cef3199bdceed9c06e0b9999a246f6d72c42afb463349805']],
])

async function install(dir) {
  const release = archives.get(process.platform + '-' + process.arch)
  if (!release) throw new Error('No pinned MongoDB test build for this runner')
  const [path, expected] = release
  const archive = join(dir, path.split('/').at(-1))
  execFileSync('curl', ['-fsSL', '--retry', '2', '--max-time', '300', '-o', archive, 'https://fastdl.mongodb.org/' + path])
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(archive)) hash.update(bytes)
  if (hash.digest('hex') !== expected) throw new Error('MongoDB test archive checksum mismatch')
  const executable = process.platform === 'win32' ? 'mongod.exe' : 'mongod'
  const members = execFileSync('tar', ['tf', archive], { encoding: 'utf8' }).split(/\r?\n/u)
  const entry = members.find(item => item.endsWith('/bin/' + executable))
  if (!entry) throw new Error('MongoDB test archive lacks the server')
  execFileSync('tar', ['xf', archive, '-C', dir, '--strip-components', '2', entry])
  await unlink(archive)
  return join(dir, executable)
}

async function allocatePort() {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  return port
}

async function start() {
  const dir = await mkdtemp(join(process.env.RUNNER_TEMP, 'orbit-mongo-'))
  const bin = await install(dir)
  const port = await allocatePort()
  const host = '127.0.0.1:' + port
  const name = 'orbit-' + randomUUID()
  const data = join(dir, 'data')
  await mkdir(data)
  const child = spawn(bin, ['--dbpath', data, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--replSet', name, '--wiredTigerCacheSizeGB', '0.4', '--logpath', join(dir, 'mongod.log')],
  { detached: true, stdio: 'ignore', windowsHide: true })
  const client = new MongoClient('mongodb://' + host + '/?directConnection=true', { serverSelectionTimeoutMS: 30000 })
  try {
    await new Promise((resolve, reject) => child.once('error', reject).once('spawn', resolve))
    const admin = client.db('admin')
    const info = await admin.command({ serverStatus: 1 })
    if (info.pid !== child.pid) throw new Error('Unexpected MongoDB process on the test port')
    await admin.command({ replSetInitiate: { _id: name, members: [{ _id: 0, host }] } })
    for (let attempt = 0; attempt < 120; attempt++) {
      const hello = await admin.command({ hello: 1 })
      if (hello.isWritablePrimary && hello.setName === name) {
        await appendFile(process.env.GITHUB_ENV, 'ORBIT_TEST_MONGO_URI=mongodb://' + host + '/?replicaSet=' + name + '\n')
        child.unref()
        return
      }
      await delay(250)
    }
    throw new Error('MongoDB test replica set did not elect a primary')
  } catch (error) {
    child.kill()
    throw error
  } finally {
    await client.close()
  }
}

async function stop() {
  const uri = process.env.ORBIT_TEST_MONGO_URI
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/\?replicaSet=orbit-[a-f0-9-]{36}$/u.test(uri)) throw new Error('Expected an isolated CI replica set')
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })
  try {
    await client.db('admin').command({ shutdown: 1, force: true })
  } catch (error) {
    // A successful shutdown closes the socket before the server can reply.
    if (!(error instanceof MongoNetworkError)) throw error
  } finally {
    await client.close()
  }
}

if (process.argv[2] === 'start') await start()
else if (process.argv[2] === 'stop') await stop()
else throw new Error('Specify start or stop')
