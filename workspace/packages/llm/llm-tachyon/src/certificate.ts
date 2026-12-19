/** Prepare the Tachyon trust bundle before either Apigee or chat opens a TLS connection. */
import { randomUUID, X509Certificate } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

function decodeBundle(value: string): Buffer {
  const text = value.trimStart()
  if (text.startsWith('-----BEGIN CERTIFICATE-----')) {
    return Buffer.from(text.endsWith('\n') ? text : text + '\n')
  }
  // Buffer.from alone silently skips invalid characters. Check the encoding before writing.
  const encoded = text.replace(/\s/g, '')
  if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new Error('TACHYON_CERT_B64 must contain a Base64-encoded PEM CA bundle or raw PEM.')
  }
  return Buffer.from(encoded, 'base64')
}

function validateBundle(bytes: Buffer): string {
  const pem = bytes.toString('utf8')
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)
  try {
    // Never persist a mixed certificate and private key file supplied by mistake.
    if (!blocks || blocks.length !== pem.split('-----BEGIN ').length - 1 ||
        blocks.length !== pem.split('-----END ').length - 1) throw new Error()
    for (const block of blocks) new X509Certificate(block)
  } catch {
    throw new Error('Check TACHYON_CERT_PATH and TACHYON_CERT_B64. Supply a usable PEM CA bundle containing only certificates.')
  }
  return blocks.join('\n') + '\n'
}

function installBundle(path: string, content: Buffer): void {
  validateBundle(content)
  try {
    const previous = lstatSync(path, { throwIfNoEntry: false })
    if (previous) {
      if (!previous.isFile() && !previous.isSymbolicLink()) throw new Error()
      const current = readFileSync(path)
      if (current.equals(content)) return
      if (previous.isSymbolicLink()) throw new Error()
      // Do not overwrite an unrelated file if the destination was mistyped.
      if (current.length) validateBundle(current)
    }
    const directory = dirname(path)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    // Keep concurrent readers on the old valid file until the complete replacement is ready.
    const tmp = join(directory, '.orbit-ca-' + randomUUID() + '.pem')
    try {
      writeFileSync(tmp, content, { flag: 'wx', mode: 0o600 })
      renameSync(tmp, path)
    } finally {
      rmSync(tmp, { force: true })
    }
  } catch {
    throw new Error('Cannot write TACHYON_CERT_PATH. Choose a writable CA file or unset TACHYON_CERT_B64 for a mounted bundle.')
  }
}

export function prepareGatewayCA(path?: string, inline?: string): string | undefined {
  const supplied = Boolean(inline?.trim())
  if (!path?.trim()) {
    if (supplied) throw new Error('Set TACHYON_CERT_PATH to a writable PEM file when using TACHYON_CERT_B64.')
    return
  }
  if (inline?.trim()) installBundle(path, decodeBundle(inline))
  // Load from the configured path in both modes so preflight tests the same file as the TLS pool.
  let bytes: Buffer
  try {
    bytes = readFileSync(path)
  } catch {
    throw new Error('Cannot read TACHYON_CERT_PATH. Mount the PEM CA bundle or supply TACHYON_CERT_B64.')
  }
  return validateBundle(bytes)
}
