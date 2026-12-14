import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAppHandler } from '../src/app.js'

async function status(handler, peer) {
  const res = {
    writeHead(code) { this.status = code; return this },
    end() { return this },
  }
  await handler({ url: '/sealed-files/app/', method: 'GET', headers: {} }, res, peer)
  return res.status
}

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
