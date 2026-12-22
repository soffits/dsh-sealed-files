import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as playwright from 'playwright-core'
import { bootDsh, device, frameOf, log, sleep } from './dsh.js'

const shots = process.env.SCREENSHOT_DIR
const engine = process.env.BROWSER_ENGINE ?? 'chromium'
const PAGES = 40
const iPad = {
  viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US',
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
}

function longPdf(pages) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  for (let page = 1; page <= pages; page++) {
    const lines = Array.from({ length: 40 }, (_, i) => `(Page ${page}, line ${i + 1}: the quick brown fox jumps over the lazy dog.) Tj T*`).join('\n')
    const content = `BT /F1 28 Tf 60 740 Td (Handbook, page ${page}) Tj /F1 12 Tf 16 TL 0 -30 Td ${lines} ET`
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  }
  let out = '%PDF-1.7\n'
  const offsets = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return out
}

async function pinch(page, from, to) {
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap === null ? [] : [{ x: 410 - gap, y: 600, id: 1 }, { x: 410 + gap, y: 600, id: 2 }] })
  await touch('touchStart', from)
  for (let step = 1; step <= 10; step++) { await touch('touchMove', from + (to - from) * step / 10); await sleep(16) }
  await touch('touchEnd', null)
}

async function openPanel(page, origin) {
  await page.goto(`${origin}/`)
  await page.getByRole('button', { name: 'Continue' }).click({ timeout: 5000 }).catch(() => {})
  await page.keyboard.press('Escape')
  const entry = page.getByText('Sealed Files').first()
  if (!(await entry.isVisible())) await page.locator('button[aria-label*="sidebar" i]').first().click()
  await entry.click()
  return frameOf(page)
}

async function main() {
  const root = mkdtempSync(join(tmpdir(), 'sealed-dsh-'))
  mkdirSync(join(root, 'files'))
  const handbook = join(root, 'files', 'handbook.pdf')
  writeFileSync(handbook, longPdf(PAGES))
  const browser = await playwright[engine].launch({ executablePath: engine === 'chromium' ? process.env.CHROME_PATH ?? 'chromium' : undefined, headless: true })
  const dsh = await bootDsh(root)
  const origin = new URL(dsh.url).origin
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, `${engine}-${name}.png`) }) }
  try {
    const enter = async (options, prepare = () => {}) => {
      const one = await device(browser, dsh.url, options)
      await prepare(one.context)
      const frame = await openPanel(one.page, origin)
      await frame.getByRole('button', { name: 'Add this device' }).click()
      const code = (await frame.locator('.code').textContent()).trim()
      let notice
      do { await sleep(200); notice = readFileSync(dsh.notices, 'utf8').trim().split('\n').map(JSON.parse).at(-1) } while (notice.code !== code)
      await one.page.evaluate(id => fetch('/api/sealed-files-test/approve', { method: 'POST', body: JSON.stringify({ id }) }), notice.device.id)
      await frame.getByRole('button', { name: 'New' }).waitFor()
      return { ...one, frame }
    }

    const { page, frame, context } = await enter(iPad, context => context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 })
    }))
    assert.equal(await frame.getByRole('link', { name: 'Open in a new tab' }).count(), 0, 'a home-screen app offers no new tab')
    await page.evaluate(path => fetch('/api/sealed-files-test/put', { method: 'POST', body: JSON.stringify({ path, space: 'tester' }) }), handbook)
    await frame.locator('.row', { hasText: 'handbook.pdf' }).click()
    await frame.locator('.pdf .page[data-page-number="1"] .textLayer', { hasText: 'Handbook, page 1' }).waitFor()
    await frame.locator('.pdf-count', { hasText: `1 / ${PAGES}` }).waitFor()
    await shot(page, 'ipad-sheet')
    assert.equal(await frame.locator('a[target=_blank]').count(), 0, 'nothing here leaves the app')

    const box = () => page.locator('iframe[title="Sealed Files"]').boundingBox()
    const docked = await box()
    await frame.getByRole('button', { name: 'Open full screen' }).click()
    assert.deepEqual(await box(), { x: 0, y: 0, width: 820, height: 1180 }, 'the panel covers the whole window')
    const scroller = frame.locator('.pdf-scroll')
    await scroller.evaluate((node) => { node.scrollTop = node.scrollHeight })
    await frame.locator(`.pdf .page[data-page-number="${PAGES}"] .textLayer`, { hasText: `Handbook, page ${PAGES}` }).waitFor()
    await frame.locator('.pdf-count', { hasText: `${PAGES} / ${PAGES}` }).waitFor()
    await shot(page, 'ipad-full-last-page')
    if (engine === 'chromium') {
      const width = () => frame.locator(`.pdf .page[data-page-number="${PAGES}"]`).evaluate(node => node.offsetWidth)
      const before = await width()
      const fits = async () => Math.abs(await width() - before) < 10
      await pinch(page, 60, 150)
      await sleep(900)
      assert.ok(await width() > before * 1.8, `pinching zooms the page: ${before} to ${await width()}`)
      assert.equal(await page.evaluate(() => visualViewport.scale), 1, 'the way back stays in place')
      await shot(page, 'ipad-full-zoomed')
      await pinch(page, 200, 30)
      await sleep(900)
      assert.ok(await fits(), 'pinching all the way out ends at the fitted page')
      await scroller.dblclick()
      assert.ok(await width() > before * 1.8, 'a double tap zooms in')
      await sleep(600)
      await scroller.dblclick()
      assert.ok(await fits(), 'and out again')
    }
    await frame.getByRole('button', { name: 'Back' }).click()
    assert.deepEqual(await box(), docked, 'the panel is back where it was')
    await frame.locator('.pdf-count', { hasText: `${PAGES} / ${PAGES}` }).waitFor()
    await sleep(500)
    assert.equal(await frame.locator('.pdf-count').textContent(), `${PAGES} / ${PAGES}`, 'the place in the file is kept')
    await shot(page, 'ipad-back')
    await frame.getByRole('button', { name: 'Open full screen' }).click()
    await page.setViewportSize({ width: 1180, height: 820 })
    await sleep(800)
    await shot(page, 'ipad-full-landscape')
    await page.setViewportSize({ width: 390, height: 844 })
    await sleep(800)
    await shot(page, 'phone-full')
    await frame.getByRole('button', { name: 'Back' }).click()
    await frame.getByRole('button', { name: 'Close' }).click()
    assert.equal(await frame.locator('.sheet-wrap').count(), 0)
    assert.equal(context.pages().length, 1, 'nothing opened a second page')
    log('home-screen iPad: every page reads, full screen covers the window and Back returns to the same place')

    const desk = await enter({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
    await desk.frame.locator('.row', { hasText: 'handbook.pdf' }).click()
    await desk.frame.getByRole('button', { name: 'Open full screen' }).click()
    await sleep(1500)
    await shot(desk.page, 'desktop-full')
    assert.equal((await desk.page.locator('iframe[title="Sealed Files"]').boundingBox()).width, 1440)
    await desk.frame.getByRole('button', { name: 'Back' }).focus()
    await desk.page.keyboard.press('Escape')
    await desk.frame.getByRole('button', { name: 'Open full screen' }).waitFor()
    await desk.page.keyboard.press('Escape')
    await desk.frame.locator('.sheet-wrap').waitFor({ state: 'detached' })
    log('desktop: full screen and back, by button and by Escape')
    console.log('PASS')
  } finally {
    await browser.close()
    dsh.stop()
    await sleep(500)
    rmSync(root, { recursive: true, force: true })
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
