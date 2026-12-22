import { cp, readdir, rm } from 'node:fs/promises'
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

const pdfjs = resolve(root, 'node_modules/pdfjs-dist')
const pdfjsOut = resolve(root, 'web/pdfjs')
await rm(pdfjsOut, { recursive: true, force: true })
await build({
  entryPoints: { viewer: resolve(root, 'scripts/pdfjs-entry.js'), worker: resolve(pdfjs, 'legacy/build/pdf.worker.mjs') },
  outdir: pdfjsOut,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
  logLevel: 'warning',
})
await build({
  entryPoints: { viewer: resolve(pdfjs, 'legacy/web/pdf_viewer.css') },
  outdir: pdfjsOut,
  bundle: true,
  minify: true,
  loader: { '.svg': 'dataurl', '.gif': 'dataurl' },
  logLevel: 'warning',
})
await cp(resolve(pdfjs, 'LICENSE'), resolve(pdfjsOut, 'LICENSE'))
for (const folder of ['cmaps', 'standard_fonts']) await cp(resolve(pdfjs, folder), resolve(pdfjsOut, folder), { recursive: true })
for (const name of (await readdir(resolve(pdfjs, 'wasm'))).filter(n => /^LICENSE_.*(JBIG2|OPENJPEG)$|_nowasm_fallback\.js$/.test(n))) await cp(resolve(pdfjs, 'wasm', name), resolve(pdfjsOut, 'wasm', name))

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
