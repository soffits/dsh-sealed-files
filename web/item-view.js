import { streamUrl } from './device.js'
import { saveRoute, showsPdf } from './platform.js'
import { showPdf } from './pdf.js'
import { typeOf } from './types.js'
import { bytes, dateTime, t, when } from './i18n.js'
import { ask, confirmed, copyText, el, icon, sheet, toast } from './ui.js'

const SHARE_LIMIT = 50 * 1024 * 1024

export function openItem(app, item) {
  const life = new AbortController()
  const s = sheet({ title: item.name, onClose: () => { life.abort(); app.closedItem() } })
  const view = el('div', { class: 'view' })
  const facts = el('div', { class: 'facts' })
  const actions = el('div', { class: 'actions' })
  s.body.append(view, facts, actions)

  const route = saveRoute()
  const opened = app.prepare(item.id)
  let fetched = null
  const contents = (current) => {
    if (fetched?.id === current.id) return fetched
    const entry = { id: current.id, blob: null }
    const decrypted = current.id === item.id ? opened : app.prepare(current.id)
    entry.promise = decrypted.then(() => checked(streamUrl(current.id))).then(r => r.blob()).then((blob) => { entry.blob = blob })
    entry.promise.catch(() => { if (fetched === entry) fetched = null })
    fetched = entry
    return entry
  }
  if (route.share && item.size <= SHARE_LIMIT) contents(item)

  const render = (current) => {
    facts.replaceChildren(
      el('span', { text: bytes(current.size) }),
      el('span', { text: `${t('from', { name: app.senderName(current) })} · ${dateTime(current.created)}` }),
      el('span', { text: current.pinned ? t('kept') : t('expires', { when: when(current.expires) }) }))
    actions.replaceChildren(...[
      el('button', { class: 'btn primary', onclick: () => save(current) }, icon('download'), t(route.label)),
      current.kind === 'text' && el('button', { class: 'btn', onclick: () => copy(current) }, icon('copy'), t('copy')),
      el('button', { class: 'btn', onclick: () => app.op('pin', { id: current.id, pinned: !current.pinned }).then(render) }, icon('pin'), current.pinned ? t('unpin') : t('pin')),
      el('button', { class: 'btn', onclick: () => rename(current) }, icon('edit'), t('rename')),
      el('button', { class: 'btn', onclick: () => app.moveItem(current).then(next => next && render(next)) }, icon('move'), t('move')),
      el('button', { class: 'btn danger', onclick: () => remove(current) }, icon('trash'), t('delete')),
    ].filter(Boolean))
  }

  async function save(current) {
    if (route.share && (route.fallback === 'none' || current.size <= SHARE_LIMIT)) {
      if (await share(current)) return
    }
    if (route.fallback === 'none') {
      toast(t('save.unsupported'))
      return
    }
    try {
      await opened
    } catch (error) {
      toast(t('error', { error: error.message }))
      return
    }
    if (route.fallback === 'navigate') {
      location.assign(streamUrl(current.id, true))
      return
    }
    const frame = el('iframe', { src: streamUrl(current.id, true), hidden: true, title: current.name })
    document.body.append(frame)
    setTimeout(() => frame.remove(), 120_000)
  }

  async function share(current) {
    const entry = contents(current)
    if (entry.blob === null) {
      toast(t('save.preparing'))
      try {
        await entry.promise
      } catch (error) {
        toast(t('error', { error: error.message }))
        return true
      }
    }
    const file = new File([entry.blob], current.name, { type: typeOf(current.name, current.type) })
    if (!navigator.canShare({ files: [file] })) return false
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error.name === 'NotAllowedError') toast(t('save.again'))
      else if (error.name !== 'AbortError') toast(t('error', { error: error.message }))
    }
    return true
  }

  function copy(current) {
    const text = opened.then(() => checked(streamUrl(current.id))).then(r => r.text())
    copyText(text).then(() => toast(t('copied')), () => toast(t('clip.copyFailed')))
  }

  async function rename(current) {
    const name = await ask({ title: t('rename'), label: t('name'), value: current.name })
    if (name === null || name === current.name) return
    const next = await app.op('rename', { id: current.id, name })
    s.setTitle(next.name)
    render(next)
  }

  async function remove(current) {
    if (!(await confirmed(t('confirmDelete', { name: current.name })))) return
    await app.op('remove', { id: current.id })
    s.close()
  }

  function pdf(url) {
    const pages = el('div', { class: 'pages' })
    view.replaceChildren(pages, el('div', { class: 'actions' }, el('button', { class: 'btn', onclick: () => s.setFull(true) }, icon('full'), t('openFull'))))
    if (showsPdf()) {
      pages.append(el('iframe', { src: url, title: 'PDF' }))
      return
    }
    pages.append(el('div', { class: 'hint', text: t('opening') }))
    showPdf(pages, url, life.signal).catch((error) => {
      if (!life.signal.aborted) pages.replaceChildren(el('div', { class: 'hint', text: t('error', { error: error.message }) }))
    })
  }

  render(item)
  opened.then(() => preview(app, item, view, pdf), error => view.replaceChildren(el('div', { class: 'hint', text: t('error', { error: error.message }) })))
  return s
}

async function checked(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error((await response.text().catch(() => '')) || `HTTP ${response.status}`)
  return response
}

const OFFICE = /\.(docx?|xlsx?|pptx?)$/i

function preview(app, item, view, pdf) {
  const url = streamUrl(item.id)
  const type = typeOf(item.name, item.type)
  if (item.kind === 'text' || type === 'text/plain' || type === 'text/markdown' || type === 'application/json' || type === 'text/csv') {
    const pre = el('pre', { text: item.preview ?? t('opening') })
    view.replaceChildren(pre)
    if (item.size < 5 * 1024 * 1024) checked(url).then(r => r.text()).then(text => { pre.textContent = text }, (error) => { pre.textContent = t('error', { error: error.message }) })
  } else if (/^image\/(png|jpeg|gif|webp|avif|heic|heif|bmp)$/.test(type)) {
    view.replaceChildren(el('img', { src: url, alt: item.name }))
  } else if (type.startsWith('video/')) {
    view.replaceChildren(el('video', { src: url, controls: true, playsinline: true, preload: 'metadata' }))
  } else if (type.startsWith('audio/')) {
    view.replaceChildren(el('audio', { src: url, controls: true, preload: 'metadata' }))
  } else if (type === 'application/pdf') {
    pdf(url)
  } else if (OFFICE.test(item.name) && app.previews.length > 0) {
    const button = el('button', { class: 'btn', onclick: async () => {
      button.disabled = true
      button.textContent = t('preview.making')
      try {
        const { id } = await app.op('preview', { id: item.id })
        await app.remember({ ...item, id, name: item.name.replace(/\.[^.]+$/, '.pdf'), type: 'application/pdf' })
        await app.prepare(id)
        pdf(streamUrl(id))
      } catch (error) {
        view.replaceChildren(el('div', { class: 'hint', text: t('error', { error: error.message }) }))
      }
    } }, t('preview.office'))
    view.replaceChildren(el('div', { class: 'hint' }, button))
  } else {
    view.replaceChildren(el('div', { class: 'hint', text: t('preview.none') }))
  }
}
