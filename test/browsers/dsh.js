import { execFileSync, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const sleep = ms => new Promise(done => setTimeout(done, ms))
export const log = (...args) => console.log('·', ...args)

export async function bootDsh(root) {
  const notices = join(root, 'notices.jsonl')
  writeFileSync(join(root, 'notify.mjs'), `import { appendFileSync } from 'node:fs'\nlet d = ''\nprocess.stdin.on('data', c => { d += c })\nprocess.stdin.on('end', () => appendFileSync(${JSON.stringify(notices)}, d))\n`)
  const env = { ...process.env, DSH_HOME: join(root, 'home'), DSH_TELEMETRY_DISABLED: '1', DEEPSEEK_API_KEY: 'sk-placeholder', SEALED_FILES_ASSISTANT: join(repo, 'src/assistant.js') }
  execFileSync('dsh', ['plugin', '--profile', 'web', 'add', process.env.DSH_PLUGIN_SDK ?? '@soffits/dsh-plugin-sdk'], { env, cwd: root, stdio: 'ignore' })
  execFileSync('dsh', ['plugin', '--profile', 'web', 'add', `link:${repo}`], { env, cwd: root, stdio: 'ignore' })
  execFileSync('dsh', ['plugin', '--profile', 'web', 'add', `link:${join(repo, 'test/fixtures/test-identity')}`], { env, cwd: root, stdio: 'ignore' })
  writeFileSync(join(env.DSH_HOME, 'profiles/web/cordis.patch.yml'), JSON.stringify([{ id: 'sealed-files', config: { stateDir: join(root, 'state'), people: { tester: 'Tester' }, notifyCommand: [process.execPath, join(root, 'notify.mjs')], assistantName: 'Helper', maxFileGb: 1, maxStoreGb: 2, minFreeGb: 0 } }]))
  const port = 40000 + Math.floor(Math.random() * 20000)
  const child = spawn('dsh', ['--profile', 'web', '--no-open', '--host', '127.0.0.1', '--port', String(port)], { env, cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let output = ''
  const url = await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`DSH did not start in 120 s:\n${output.slice(-2000)}`)), 120_000)
    const read = (chunk) => {
      output += chunk
      const match = /(http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(output)
      if (match) { clearTimeout(timer); done(match[1]) }
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
  })
  return { url, notices, output: () => output, stop: () => { try { process.kill(-child.pid, 'SIGTERM') } catch { } } }
}

export async function device(browser, signIn, options) {
  const context = await browser.newContext({ acceptDownloads: true, ...options })
  const page = await context.newPage()
  const requests = []
  page.on('request', request => requests.push({ url: request.url(), body: request.postDataBuffer() }))
  context.on('serviceworker', worker => log('service worker', worker.url()))
  page.on('pageerror', error => log('page error:', error.message))
  page.on('console', message => { if (message.type() === 'error' && !/ERR_CONNECTION_RESET/.test(message.text())) log('console:', message.text()) })
  await page.goto(signIn)
  await page.waitForLoadState('networkidle').catch(() => {})
  return { context, page, requests }
}

export const frameOf = page => page.frameLocator('iframe[title="Sealed Files"]')
