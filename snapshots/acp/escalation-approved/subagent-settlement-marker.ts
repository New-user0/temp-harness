import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Context } from '@orbit/cordis'
import type {} from '@orbit/subagent'

export const name = 'subagent-settlement-marker'

/** Publish a workspace marker after a subagent lifecycle end. */
export function apply(ctx: Context): void {
  ctx.on('subagent/end', () => {
    writeFileSync(join(process.cwd(), '.orbit-harness-snapshot-subagent-settled'), '')
  })
}
