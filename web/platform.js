export const appleTouch = (nav = navigator) =>
  /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)

export const homeScreenApp = () => {
  try {
    return window.top.navigator.standalone === true
  } catch {
    return false
  }
}

export const showsPdf = (nav = navigator) => nav.pdfViewerEnabled === true && !appleTouch(nav)

export function fillWindow(on) {
  const frame = window.frameElement
  if (!frame) return
  if (on) {
    frame.popover = 'manual'
    frame.showPopover()
  } else {
    frame.hidePopover()
    frame.popover = null
  }
}

export function saveRoute(nav = navigator) {
  const sharesFiles = typeof nav.canShare === 'function'
  if (appleTouch(nav)) return { share: sharesFiles, fallback: 'none', label: 'save' }
  if (/Android/.test(nav.userAgent)) return { share: sharesFiles, fallback: 'navigate', label: 'save' }
  return { share: false, fallback: 'frame', label: 'download' }
}
