import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

await build({
  entryPoints: [resolve(root, 'scripts/vendor-entry.js')],
  outfile: resolve(root, 'web/vendor.js'),
  bundle: true,
  platform: 'neutral',
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
  logLevel: 'warning',
})

await build({
  entryPoints: [resolve(root, 'web/sw-main.js')],
  outfile: resolve(root, 'web/sw.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  legalComments: 'eof',
  logLevel: 'warning',
})

await build({
  entryPoints: [resolve(root, 'index.js'), resolve(root, 'tools.js')],
  outdir: resolve(root, 'dist'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  plugins: [{ name: 'web-external', setup(b) { b.onResolve({ filter: /\/web\/[a-z-]+\.js$/ }, args => ({ path: `../web/${args.path.split('/web/')[1]}`, external: true })) } }],
  legalComments: 'none',
  logLevel: 'warning',
})
