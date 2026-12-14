import { build } from 'tsdown'

// Bundle the same source component the SSO portal imports. No network assets.
await build({
  config: false,
  entry: { portal: 'demo/portal.tsx' },
  tsconfig: 'workspace/tsconfig.json',
  platform: 'browser',
  outDir: '.runtime/browser',
  format: 'esm',
  fixedExtension: false,
  target: 'es2022',
  minify: true,
  dts: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  deps: { alwaysBundle: [/.*/], onlyBundle: ['react', 'react-dom', 'scheduler', 'zod'] },
})
