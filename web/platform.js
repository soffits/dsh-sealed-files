export const appleTouch = (nav = navigator) =>
  /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)

export function saveRoute(nav = navigator) {
  const sharesFiles = typeof nav.canShare === 'function'
  if (appleTouch(nav)) return { share: sharesFiles, fallback: 'none', label: 'save' }
  if (/Android/.test(nav.userAgent)) return { share: sharesFiles, fallback: 'navigate', label: 'save' }
  return { share: false, fallback: 'frame', label: 'download' }
}
