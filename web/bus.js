export const BUS = 'sealed-files'
export const ENGINE = 'transfers.js'

export function startEngine(appUrl) {
  const url = new URL(ENGINE, appUrl)
  if (typeof SharedWorker === 'function') return new SharedWorker(url, { type: 'module', name: BUS })
  if (globalThis.top === globalThis) return new Worker(url, { type: 'module', name: BUS })
  return null
}

export function engineLink() {
  const channel = new BroadcastChannel(BUS)
  let ready = false
  const waiting = []
  const hello = () => { if (!ready) channel.postMessage({ type: 'hello' }) }
  channel.addEventListener('message', ({ data }) => {
    if (ready || data?.type !== 'state') return
    ready = true
    clearInterval(timer)
    for (const message of waiting.splice(0)) channel.postMessage(message)
  })
  const timer = setInterval(hello, 300)
  hello()
  return {
    channel,
    send(message) { if (ready) channel.postMessage(message); else waiting.push(message) },
    close() { clearInterval(timer); channel.close() },
  }
}

function uploadRecord(key) {
  return new Promise((done) => {
    const request = indexedDB.open('sealed-files', 1)
    request.onerror = () => done(null)
    request.onsuccess = () => {
      const get = request.result.transaction('uploads').objectStore('uploads').get(key)
      get.onsuccess = () => done(get.result)
      get.onerror = () => done(null)
    }
  })
}

export async function continueUpload(link, job) {
  const record = await uploadRecord(job.key)
  if (record?.handle && (await record.handle.requestPermission({ mode: 'read' })) === 'granted') link.send({ type: 'resume', key: job.key })
}
