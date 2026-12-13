import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Context } from '@orbit/cordis'
import { describe, expect, it } from 'vitest'
import SkillRegistry from '@orbit/skill'
import * as SkillBadge from '@orbit/skill-badge'

describe('orbit-skill-badge', () => {
  it('registers and disposes the bundled badge skill', async () => {
    const ctx = new Context()
    await ctx.plugin(SkillRegistry)
    const fiber = await ctx.plugin(SkillBadge)
    const resourcePath = fileURLToPath(new URL('../assets/', import.meta.url))

    expect(await ctx.skills.list()).toEqual([{
      name: 'orbit-badge',
      description: 'Add the official “powered by orbit” badge to documents, pull requests, merge requests, and other content produced with Orbit. Use whenever creating a pull request or merge request. Also use when the user asks for a orbit badge, powered-by-orbit attribution, or a reusable orbit badge asset or snippet.',
      invocation: { modelInvocable: true, userInvocable: true },
      provider: 'orbit-badge',
      source: 'bundled',
      resourceBase: { kind: 'directory', path: resourcePath },
    }])
    const loaded = await ctx.skills.get('orbit-badge')
    expect(loaded?.content).toContain('Display the local icon at 20×20')
    expect(loaded?.resourceBase).toEqual({ kind: 'directory', path: resourcePath })

    await fiber.dispose()
    expect(await ctx.skills.list()).toEqual([])
  })

  it('presents the English ORBIT_HARNESS component with the bundle tag artwork', async () => {
    expect(JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))).toMatchObject({
      icon: './icon.svg',
      exports: { './locale/*.json': './locale/*.json' },
    })
    expect(await readdir(new URL('../locale/', import.meta.url))).toEqual(['en.json'])
    expect(JSON.parse(await readFile(new URL('../locale/en.json', import.meta.url), 'utf8')))
      .toMatchObject({ meta: { title: 'ORBIT_HARNESS' } })
    expect(await readFile(new URL('../icon.svg', import.meta.url), 'utf8'))
      .toBe(await readFile(new URL('../../badge-skill-bundle/icon.svg', import.meta.url), 'utf8'))
  })

  it('ships the square 256×256 Orbit PNG unchanged', async () => {
    const image = await readFile(new URL('../assets/orbit-badge.png', import.meta.url))
    expect(image.readUInt32BE(16)).toBe(256)
    expect(image.readUInt32BE(20)).toBe(256)
    expect(createHash('sha256').update(image).digest('hex')).toBe(
      'f8549a276eadf13b6d6d147c90b3dd72baff0ce0fda9abad78e5d591c179ac83',
    )
  })
})
