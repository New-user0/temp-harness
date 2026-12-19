// Explicit live requests. Print only configured model IDs and safe status codes.
import { existsSync } from 'node:fs'
import { settings } from './check-env.mjs'

if (process.exitCode) process.exit(process.exitCode)
const entry = new URL('./workspace/packages/llm/llm-tachyon/lib/index.js', import.meta.url)
if (!existsSync(entry)) {
  console.error('Run pnpm build before checking Tachyon.')
  process.exitCode = 1
} else {
  try {
    const { probeTachyon } = await import(entry)
    for await (const { id, status } of probeTachyon(settings, process.argv.includes('--all'))) {
      if (status === 'OK') console.log(id + ' returned a completion.')
      else {
        console.error(id + ' failed (' + status + ').')
        process.exitCode = 1
      }
    }
  } catch {
    console.error('Cannot start the Tachyon plugin. Check local settings and run pnpm build.')
    process.exitCode = 1
  }
}
