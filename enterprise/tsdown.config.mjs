import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

export default defineConfig({
  workspace: JSON.parse(readFileSync(new URL('./packages.json', import.meta.url))),
  entry: ['lib/types/{index,startup,bin}.js'],
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
})
