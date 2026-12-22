import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appleTouch, saveRoute, showsPdf } from '../web/platform.js'

const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const iPadDesktopClass = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const canShare = () => true

test('an iPad asking for desktop sites is still an iPad', () => {
  assert.equal(appleTouch({ userAgent: iPadDesktopClass, maxTouchPoints: 5 }), true)
  assert.equal(appleTouch({ userAgent: iPadDesktopClass, maxTouchPoints: 0 }), false)
  assert.equal(appleTouch({ userAgent: iPhone, maxTouchPoints: 5 }), true)
})

test('on iPhone and iPad saving only ever goes to the share sheet, never away from the app', () => {
  for (const userAgent of [iPhone, iPadDesktopClass]) {
    assert.deepEqual(saveRoute({ userAgent, maxTouchPoints: 5, canShare }), { share: true, fallback: 'none', label: 'save' })
    assert.deepEqual(saveRoute({ userAgent, maxTouchPoints: 5 }), { share: false, fallback: 'none', label: 'save' })
  }
})

test('Android shares and falls back to a download, a desktop downloads in place', () => {
  assert.deepEqual(saveRoute({ userAgent: android, maxTouchPoints: 5, canShare }), { share: true, fallback: 'navigate', label: 'save' })
  assert.deepEqual(saveRoute({ userAgent: windows, maxTouchPoints: 0, canShare }), { share: false, fallback: 'frame', label: 'download' })
  assert.deepEqual(saveRoute({ userAgent: iPadDesktopClass, maxTouchPoints: 0, canShare }), { share: false, fallback: 'frame', label: 'download' })
})

test('the browser shows a PDF itself only where its own viewer shows every page', () => {
  assert.equal(showsPdf({ userAgent: windows, maxTouchPoints: 0, pdfViewerEnabled: true }), true)
  assert.equal(showsPdf({ userAgent: iPadDesktopClass, maxTouchPoints: 0, pdfViewerEnabled: true }), true)
  assert.equal(showsPdf({ userAgent: iPadDesktopClass, maxTouchPoints: 5, pdfViewerEnabled: true }), false)
  assert.equal(showsPdf({ userAgent: iPhone, maxTouchPoints: 5, pdfViewerEnabled: true }), false)
  assert.equal(showsPdf({ userAgent: android, maxTouchPoints: 5, pdfViewerEnabled: false }), false)
})
