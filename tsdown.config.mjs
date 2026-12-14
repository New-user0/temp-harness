import { serverPackages } from './server-packages.mjs'
import { defineConfig } from 'tsdown'

export default defineConfig({
  workspace: serverPackages,
  entry: ['lib/types/{index,startup,bin}.js'],
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
})
