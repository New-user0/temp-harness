import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { rootCertificates } from 'node:tls'
import { prepareGatewayCA } from '../workspace/packages/llm/llm-tachyon/src/certificate.ts'

function destination(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-cert-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  return join(dir, 'private', 'certs', 'gateway.pem')
}

const encode = pem => Buffer.from(pem).toString('base64')
const bundle = rootCertificates.slice(0, 2).join('\r\n') + '\r\n'

test('Base64 creates a private PEM file, preserves its bytes and rotates only changed content', t => {
  const file = destination(t)
  const ca = prepareGatewayCA(file, encode(bundle))
  assert.equal(readFileSync(file, 'utf8'), bundle)
  assert.equal(prepareGatewayCA(file), ca)
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
  const stamp = new Date(2000, 0, 1)
  utimesSync(file, stamp, stamp)
  const original = statSync(file).mtimeMs
  assert.equal(prepareGatewayCA(file, encode(bundle)), ca)
  assert.equal(statSync(file).mtimeMs, original)
  prepareGatewayCA(file, encode(rootCertificates[2]))
  assert.equal(readFileSync(file, 'utf8'), rootCertificates[2])
  assert.deepEqual(readdirSync(dirname(file)), ['gateway.pem'])
})

test('raw PEM gains a final newline and a mount without inline content stays unchanged', t => {
  const file = destination(t)
  const raw = rootCertificates[0].trimEnd()
  prepareGatewayCA(file, raw)
  assert.equal(readFileSync(file, 'utf8'), raw + '\n')
  writeFileSync(file, raw)
  assert.equal(prepareGatewayCA(file, '   '), raw + '\n')
  assert.equal(readFileSync(file, 'utf8'), raw)
  const missing = destination(t)
  assert.throws(() => prepareGatewayCA(missing), /CERT_PATH/)
  assert.equal(existsSync(dirname(missing)), false)
})

test('invalid inline input never overwrites a working CA or appears in errors', t => {
  const file = destination(t)
  const valid = encode(bundle)
  assert.throws(() => prepareGatewayCA('', valid), /CERT_PATH/)
  assert.throws(() => prepareGatewayCA(file, 'bad!'), /CERT_B64/)
  assert.equal(existsSync(dirname(file)), false)
  prepareGatewayCA(file, valid)
  for (const value of ['bad!', encode('unusable'), encode(bundle + '-----BEGIN PRIVATE KEY-----\n')]) {
    assert.throws(() => prepareGatewayCA(file, value), error => {
      assert.match(error.message, /CERT_B64/)
      assert.ok(!error.message.includes(value))
      assert.doesNotMatch(error.message, /-----BEGIN|unusable/)
      return true
    })
    assert.equal(readFileSync(file, 'utf8'), bundle)
  }
  writeFileSync(file, 'unrelated')
  assert.throws(() => prepareGatewayCA(file, valid), /cannot write/i)
  assert.equal(readFileSync(file, 'utf8'), 'unrelated')
})
