/** Shared by offline setup validation and the native gateway's private TLS pool. */
import { X509Certificate } from 'node:crypto'
import { readFileSync } from 'node:fs'

export function readGatewayCA(path?: string, inline?: string): string | undefined {
  const encoded = inline?.trim()
  if (!encoded && !path) return
  try {
    let pem: string
    if (!encoded) pem = readFileSync(path!, 'utf8')
    else if (encoded.startsWith('-----BEGIN CERTIFICATE-----')) pem = encoded
    else {
      const base64 = encoded.replace(/\s/g, '')
      if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) throw new Error()
      pem = Buffer.from(base64, 'base64').toString('utf8')
    }
    const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)
    if (!blocks || blocks.length !== pem.split('-----BEGIN CERTIFICATE-----').length - 1) throw new Error()
    for (const block of blocks) new X509Certificate(block)
    return blocks.join('\n') + '\n'
  } catch {
    throw new Error('Check TACHYON_CERT_PATH or TACHYON_CERT_B64. Supply a readable PEM CA bundle.')
  }
}
