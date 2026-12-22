import { t } from './i18n.js'
import { ask, el } from './ui.js'

const kit = path => new URL(`./pdfjs/${path}`, import.meta.url).href
const FITTED = 'auto'
const REDRAW_DELAY = 400
const DOUBLE_TAP = 2
const NEARLY = 1.02

let styled = null
function styles() {
  styled ??= new Promise((done, fail) => {
    const link = el('link', { rel: 'stylesheet', href: kit('viewer.css'), onload: done, onerror: () => { link.remove(); styled = null; fail(new Error('pdfjs/viewer.css')) } })
    document.head.append(link)
  })
  return styled
}

export async function showPdf(view, url, signal) {
  const [pdfjs] = await Promise.all([import(kit('viewer.js')), styles()])
  if (signal.aborted) return
  pdfjs.GlobalWorkerOptions.workerSrc = kit('worker.js')

  const container = el('div', { class: 'pdf-scroll', tabindex: '0' }, el('div', { class: 'pdfViewer' }))
  const count = el('div', { class: 'pdf-count', hidden: true })
  view.replaceChildren(el('div', { class: 'pdf' }, container, count))

  const eventBus = new pdfjs.EventBus()
  const linkService = new pdfjs.PDFLinkService({ eventBus, externalLinkTarget: pdfjs.LinkTarget.BLANK })
  const viewer = new pdfjs.PDFViewer({ container, eventBus, linkService, annotationMode: pdfjs.AnnotationMode.ENABLE, removePageBorders: true, abortSignal: signal })
  linkService.setViewer(viewer)

  const loading = pdfjs.getDocument({
    url,
    cMapUrl: kit('cmaps/'),
    standardFontDataUrl: kit('standard_fonts/'),
    wasmUrl: kit('wasm/'),
    useWasm: false,
    disableAutoFetch: true,
    disableStream: true,
  })
  loading.onPassword = async (answer, reason) => {
    const again = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD
    answer(await ask({ title: t(again ? 'pdf.passwordAgain' : 'pdf.password'), label: t('pdf.passwordLabel') }) ?? new Error(t('pdf.locked')))
  }

  let fitted = 0
  const fit = () => {
    viewer.currentScaleValue = FITTED
    fitted = viewer.currentScale
  }
  const zoom = (scaleFactor, origin) => viewer.updateScale({ scaleFactor, origin, drawingDelay: REDRAW_DELAY })
  const showCount = () => {
    count.textContent = `${viewer.currentPageNumber} / ${viewer.pagesCount}`
    count.hidden = viewer.pagesCount < 2
  }
  eventBus.on('pagesinit', () => { fit(); showCount() }, { signal })
  eventBus.on('pagechanging', showCount, { signal })

  const refit = new ResizeObserver(() => {
    if (viewer.currentScaleValue === FITTED) fit()
    viewer.update()
  })
  refit.observe(container)
  new pdfjs.TouchManager({
    container,
    signal,
    onPinching: (origin, before, now) => zoom(Math.max(now / before, fitted / viewer.currentScale), origin),
    onPinchEnd: () => { if (viewer.currentScale < fitted * NEARLY) fit() },
  })
  container.addEventListener('dblclick', (event) => {
    if (viewer.currentScaleValue === FITTED) zoom(DOUBLE_TAP, [event.clientX, event.clientY])
    else fit()
  }, { signal })
  signal.addEventListener('abort', () => { refit.disconnect(); loading.destroy() }, { once: true })

  const pdf = await loading.promise
  if (signal.aborted) return
  viewer.setDocument(pdf)
  linkService.setDocument(pdf)
}
