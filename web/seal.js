import { base32nopad, base64urlnopad, sha256 } from './vendor.js'

const subtle = globalThis.crypto.subtle
const encoder = new TextEncoder()
const decoder = new TextDecoder()

export const VERSION = 'sealed-files/v1'
export const b64 = { encode: bytes => base64urlnopad.encode(bytes), decode: text => base64urlnopad.decode(text) }

const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

export async function derivePairKey(shared, devicePub, assistantPub) {
  const ikm = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey'])
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: join(devicePub, assistantPub), info: encoder.encode(`${VERSION}/pair`) },
    ikm, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export const deviceIdOf = pub => base32nopad.encode(sha256(join(encoder.encode(`${VERSION}/device\n`), pub)).subarray(0, 10)).toLowerCase()

export function pairingCode(devicePub, assistantPub) {
  const text = base32nopad.encode(sha256(join(encoder.encode(`${VERSION}/code\n`), devicePub, assistantPub)).subarray(0, 8)).slice(0, 12)
  return `${text.slice(0, 4)}-${text.slice(4, 8)}-${text.slice(8, 12)}`
}

export async function sealBytes(key, aad, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(aad) }, key, bytes))
  return join(iv, ct)
}

export async function openBytes(key, aad, sealed) {
  if (sealed.length < 28) throw new Error('sealed data too short')
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: sealed.subarray(0, 12), additionalData: encoder.encode(aad) }, key, sealed.subarray(12)))
}

const requestAad = (device, time, nonce) => `${VERSION}/request\n${device}\n${time}\n${nonce}`
const responseAad = (device, nonce) => `${VERSION}/response\n${device}\n${nonce}`

export async function sealRequest(key, device, body, now = Date.now()) {
  const n = b64.encode(crypto.getRandomValues(new Uint8Array(16)))
  const c = b64.encode(await sealBytes(key, requestAad(device, now, n), encoder.encode(JSON.stringify(body))))
  return { d: device, t: now, n, c }
}

export async function openRequest(key, envelope) {
  const plain = await openBytes(key, requestAad(envelope.d, envelope.t, envelope.n), b64.decode(envelope.c))
  return JSON.parse(decoder.decode(plain))
}

export async function sealResponse(key, device, n, body) {
  return { c: b64.encode(await sealBytes(key, responseAad(device, n), encoder.encode(JSON.stringify(body)))) }
}

export async function openResponse(key, device, n, envelope) {
  const plain = await openBytes(key, responseAad(device, n), b64.decode(envelope.c))
  return JSON.parse(decoder.decode(plain))
}
