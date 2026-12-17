/** One SDK process per authenticated worker. Only structured replies cross the pipe. */
import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { Response } from 'undici'
import { LlmError } from '@orbit/llm'
import type { ResolvedConfig } from './config.ts'
import { sdkProcess } from './sdk-process.ts'

type Worker = ChildProcessByStdio<Writable, Readable, null>
type Waiter = { resolve: (value: Response) => void; reject: (error: Error) => void }

export class SdkGateway {
  private worker: Worker | undefined
  private closed = false
  private serial = 0
  private readonly pending = new Map<number, Waiter>()

  constructor(private readonly config: ResolvedConfig) {}

  private stop(worker: Worker) {
    if (worker !== this.worker) return
    this.worker = undefined
    if (worker.exitCode === null && !worker.signalCode) {
      worker.stdin.end()
      const timer = setTimeout(() => worker.kill(), 1500)
      timer.unref()
      worker.once('close', () => clearTimeout(timer))
    }
    for (const request of this.pending.values()) {
      request.reject(new LlmError('Tachyon SDK worker stopped. Run the local settings check.', 'INVALID_CONFIG'))
    }
    this.pending.clear()
  }

  private start(): Worker {
    const { executable, args, env } = sdkProcess({
      ...process.env,
      TACHYON_APIGEE_URL: this.config.tokenURL, TACHYON_CHAT_COMPLETION_BASE_URL: this.config.baseURL,
      TACHYON_USECASE_ID: this.config.usecaseId, TACHYON_CERT_PATH: this.config.certPath,
      TACHYON_CONSUMER_KEY: process.env[this.config.consumerKeyEnv],
      TACHYON_CONSUMER_SECRET: process.env[this.config.consumerSecretEnv],
      TACHYON_API_KEY: process.env[this.config.apiKeyEnv],
    })
    const worker = spawn(executable, args, { env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    this.worker = worker
    const stop = () => this.stop(worker)
    worker.on('error', stop).on('close', stop)
    worker.stdin.on('error', stop)
    worker.stdout.on('error', stop)
    createInterface({ input: worker.stdout }).on('line', line => {
      if (this.worker !== worker) return
      try {
        if (line.length > this.config.maxEventChars) return stop()
        const { id, error, result } = JSON.parse(line)
        const pending = this.pending.get(id)
        if (!pending) return
        if (error) {
          const code = ['AUTH', 'SERVER', 'TIMEOUT', 'RATE_LIMIT', 'TRANSPORT', 'CONTENT_REFUSED',
            'INVALID_TOOL_ARGUMENTS'].includes(error) ? error : 'UNKNOWN'
          pending.reject(new LlmError('Tachyon SDK request failed (' + code + ').', code))
        } else pending.resolve(Response.json(result))
      } catch { stop() }
    })
    return worker
  }

  async request(body: object, signal: AbortSignal, tier: string, timeoutMs: number) {
    signal.throwIfAborted()
    if (this.closed) throw new LlmError('Tachyon SDK is closed.', 'ABORTED')
    const worker = this.worker ?? this.start()
    const id = ++this.serial
    const cancel = () => {
      this.pending.get(id)?.reject(new LlmError('Tachyon request cancelled.', 'ABORTED'))
      if (worker.stdin.writable) worker.stdin.write(JSON.stringify({ id, cancel: true }) + '\n')
    }
    try {
      return await new Promise<Response>((resolve, reject) => {
        this.pending.set(id, { resolve, reject })
        signal.addEventListener('abort', cancel, { once: true })
        worker.stdin.write(JSON.stringify({ id, tier, timeout: timeoutMs / 1000, body }) + '\n')
      })
    } finally {
      signal.removeEventListener('abort', cancel)
      this.pending.delete(id)
    }
  }

  async close() {
    this.closed = true
    if (this.worker) this.stop(this.worker)
  }
}
