import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAppHandler } from '../src/app.js'

async function get(handler, peer, path = '', headers = {}) {
  const res = {
    writeHead(code, sent) { this.status = code; this.headers = sent; return this },
    end(body) { this.body = body; return this },
  }
  await handler({ url: `/sealed-files/app/${path}`, method: 'GET', headers }, res, peer)
  return res
}
const status = async (...args) => (await get(...args)).status

const owner = { principal: { kind: 'owner' } }
const guest = { principal: { kind: 'api' } }

test('on DSH 0.2 the connection admits the owner and refuses the rest', async () => {
  const connection = peer => ({ requestRejection() {}, admit: () => (peer ? { peer } : { rejection: 401 }) })
  assert.equal(await status(createAppHandler({ connection: connection(owner) })), 200)
  assert.equal(await status(createAppHandler({ connection: connection(guest) })), 403)
  assert.equal(await status(createAppHandler({ connection: connection() })), 401)
})

test('on DSH 0.3 the Peer DSH hands over decides, and the connection is not asked', async () => {
  const handler = createAppHandler({ connection: { admit() { throw new Error('admit needs connection.authentication') } } })
  assert.equal(await status(handler, owner), 200)
  assert.equal(await status(handler, guest), 403)
  assert.equal(await status(handler), 401)
})

test('the PDF viewer and its data are served from the package, and nothing outside it', async () => {
  const handler = createAppHandler({ connection: {} })
  for (const path of ['pdfjs/viewer.js', 'pdfjs/viewer.css', 'pdfjs/worker.js', 'pdfjs/cmaps/UniGB-UTF16-H.bcmap', 'pdfjs/standard_fonts/LiberationSans-Regular.ttf', 'pdfjs/wasm/jbig2_nowasm_fallback.js']) assert.equal(await status(handler, owner, path), 200, path)
  for (const path of ['pdfjs/LICENSE', 'pdfjs/%2e%2e/%2e%2e/package.json', 'pdfjs/cmaps/..%2fviewer.js']) assert.equal(await status(handler, owner, path), 404, path)
})

test('an unchanged file is not sent again', async () => {
  const handler = createAppHandler({ connection: {} })
  const first = await get(handler, owner, 'app.js')
  const again = await get(handler, owner, 'app.js', { 'if-none-match': first.headers.etag })
  assert.equal(again.status, 304)
  assert.equal(again.body, undefined)
})
