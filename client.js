window.__ModuleLoader__.load({
  id: '@soffits/dsh-sealed-files',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-sealed-files'
    const PANEL = 'dsh-sealed-files'
    const LINK_PARAM = 'sealed-files'
    const app = new URL('sealed-files/app/', document.baseURI).href
    const api = path => new URL(`api/sealed-files/${path}`, document.baseURI).href
    const STYLE_ID = 'dsh-sealed-files-style'
    const CSS = '.sealed-files-icon{position:relative;display:inline-flex}.sealed-files-ring{position:absolute;left:-3.5px;top:-3.5px;pointer-events:none}.sealed-files-badge{position:absolute;top:-5px;right:-8px;min-width:14px;height:14px;padding:0 3px;box-sizing:border-box;border-radius:7px;background:var(--dsw-alias-state-error-primary);color:#fff;font-size:9px;font-weight:600;line-height:14px;text-align:center;pointer-events:none}'

    const waiting = { count: 0, listeners: new Set() }
    const setWaiting = (count) => {
      if (count === waiting.count) return
      waiting.count = count
      for (const listener of waiting.listeners) listener()
    }
    const subscribeWaiting = (listener) => { waiting.listeners.add(listener); return () => waiting.listeners.delete(listener) }

    const moving = { active: false, fraction: 0 }
    const setMoving = (next) => {
      if (next.active === moving.active && Math.abs(next.fraction - moving.fraction) < 0.01) return
      Object.assign(moving, next)
      for (const listener of waiting.listeners) listener()
    }

    function SidebarIcon({ size }) {
      const count = React.useSyncExternalStore(subscribeWaiting, () => waiting.count)
      const fraction = React.useSyncExternalStore(subscribeWaiting, () => (moving.active ? moving.fraction : -1))
      const r = size / 2 + 2.5
      const ring = fraction >= 0 && h('svg', { className: 'sealed-files-ring', width: size + 7, height: size + 7, viewBox: `0 0 ${size + 7} ${size + 7}`, 'aria-hidden': true },
        h('circle', { cx: (size + 7) / 2, cy: (size + 7) / 2, r, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.18, strokeWidth: 1.6 }),
        h('circle', { cx: (size + 7) / 2, cy: (size + 7) / 2, r, fill: 'none', stroke: 'var(--dsw-alias-state-business-primary, #4d6bfe)', strokeWidth: 1.6, strokeLinecap: 'round',
          strokeDasharray: `${Math.max(0.02, fraction) * 2 * Math.PI * r} ${2 * Math.PI * r}`, transform: `rotate(-90 ${(size + 7) / 2} ${(size + 7) / 2})` }))
      return h('span', { className: 'sealed-files-icon' }, h(FolderGlyph, { size }), ring,
        count > 0 && h('span', { className: 'sealed-files-badge', 'aria-label': String(count) }, count > 9 ? '9+' : String(count)))
    }

    function FolderGlyph({ size }) {
      const stroke = { stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, focusable: 'false' },
        h('path', { d: 'M1.75 4.25c0-.69.56-1.25 1.25-1.25h3l1.3 1.5H13c.69 0 1.25.56 1.25 1.25v6.5c0 .69-.56 1.25-1.25 1.25H3c-.69 0-1.25-.56-1.25-1.25v-8Z', ...stroke }),
        h('rect', { x: 6.2, y: 8.1, width: 3.6, height: 2.9, rx: 0.6, ...stroke }),
        h('path', { d: 'M6.9 8.1V7.3a1.1 1.1 0 0 1 2.2 0v.8', ...stroke }))
    }

    let linked = null
    function takeLink() {
      const params = new URLSearchParams(location.search)
      const id = params.get(LINK_PARAM)
      if (id === null) return
      linked = /^[a-z2-7]{16,32}$/.test(id) ? id : null
      params.delete(LINK_PARAM)
      const query = params.toString()
      history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`)
    }

    function SealedFilesPage() {
      const [src] = React.useState(() => {
        const id = linked
        linked = null
        return `${app}#embedded${id ? `&item=${id}` : ''}`
      })
      return h('div', { style: { display: 'flex', width: '100%', height: '100%', minWidth: 0, minHeight: 0 } },
        h('iframe', { src, title: 'Sealed Files', allow: 'clipboard-write; fullscreen', style: { flex: 1, border: 0, margin: 0, padding: 0, width: '100%', height: '100%', background: 'transparent' } }))
    }

    const STATUS = { sending: 'running' }
    const pick = (job, link) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.addEventListener('change', () => {
        if (input.files.length > 0) link.send({ type: 'enqueue', files: [...input.files], space: job.space, folder: job.folder, kind: job.kind })
      }, { once: true })
      input.click()
    }

    function createTransfers() {
      let uploads = []
      const downloads = new Map()
      const listeners = new Set()
      const publish = () => {
        const sending = [...uploads, ...downloads.values()].filter(job => job.status === 'sending')
        const total = sending.reduce((sum, job) => sum + job.size, 0)
        setMoving({
          active: sending.length > 0 || uploads.some(job => job.status === 'queued'),
          fraction: total === 0 ? 0 : sending.reduce((sum, job) => sum + job.sent, 0) / total,
        })
        for (const listener of listeners) listener()
      }

      const transferOf = (job, { link, continueUpload }, t) => {
        const up = job.kind !== 'download'
        return {
          key: job.key, name: job.name, direction: up ? 'up' : 'down', status: STATUS[job.status] ?? job.status,
          loaded: job.sent, total: job.size, lostOnLeave: up && !job.resumable,
          note: job.status === 'failed' ? t('card.rowFailed').replace('{error}', () => job.error ?? '') : undefined,
          actions: up
            ? {
                cancel: () => link.send({ type: 'cancel', key: job.key }),
                retry: () => link.send({ type: 'resume', key: job.key }),
                resume: job.resumable ? () => continueUpload(link, job) : undefined,
                pick: () => pick(job, link),
              }
            : { dismiss: () => { downloads.delete(job.key); publish() } },
        }
      }

      let engine = null
      return {
        listen() {
          let live = true
          import(`${app}bus.js`).then((bus) => {
            if (!live) return
            bus.startEngine(app)
            const link = bus.engineLink()
            engine = { link, continueUpload: bus.continueUpload }
            link.channel.addEventListener('message', ({ data }) => {
              if (data?.type === 'state') uploads = data.jobs
              else if (data?.type === 'download') downloads.set(data.job.key, data.job)
              else return
              publish()
              if (data.job?.status === 'done') downloads.delete(data.job.key)
            })
          }, error => console.warn('[sealed-files] transfers: %s', error.message))
          return () => {
            live = false
            engine?.link.close()
            engine = null
          }
        },
        show(feed, t) {
          const draw = () => { if (engine !== null) feed.set([...uploads, ...downloads.values()].map(job => transferOf(job, engine, t))) }
          draw()
          listeners.add(draw)
          return () => {
            listeners.delete(draw)
            feed.dispose()
          }
        },
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        const transfers = createTransfers()
        ctx.effect(() => transfers.listen(), 'sealed-files: transfers')
        ctx.inject(['transfers'], (scope) => { scope.effect(() => transfers.show(scope.transfers.feed(), t), 'sealed-files: transfers card') })
        ctx.effect(() => {
          let live = true
          const disposers = []
          fetch(`${app}locales.json`, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then((words) => {
            if (!live) return
            disposers.push(ctx.locale.register(NS, words))
            disposers.push(ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL, locale: NS }, SealedFilesPage)))
            disposers.push(ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL, order: 13, locale: NS, label: () => t('panel') }, SidebarIcon)))
          }).catch(error => console.warn('[sealed-files] words: %s', error.message))
          return () => {
            live = false
            for (const dispose of disposers.reverse()) dispose()
          }
        }, 'sealed-files: entries')

        ctx.effect(() => {
          if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return () => {}
          const tag = document.createElement('style')
          tag.id = STYLE_ID
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, 'sealed-files: styles')

        ctx.effect(() => {
          if (typeof EventSource !== 'function') return () => {}
          const read = () => fetch(api('waiting'), { cache: 'no-store', credentials: 'same-origin' }).then(r => (r.ok ? r.json() : { count: 0 })).then(body => setWaiting(body.count ?? 0), () => {})
          const relay = typeof BroadcastChannel === 'function' ? new BroadcastChannel('sealed-files') : null
          const source = new EventSource(api('events'), { withCredentials: true })
          source.onopen = () => { read(); relay?.postMessage({ type: 'changed', open: true }) }
          source.onmessage = (event) => {
            let notice = {}
            try { notice = JSON.parse(event.data) } catch { return }
            relay?.postMessage({ type: 'changed', ...notice })
            if (notice.devices) read()
          }
          return () => { source.close(); relay?.close() }
        }, 'sealed-files: change stream')

        ctx.effect(() => {
          takeLink()
          if (linked === null) return () => {}
          let tries = 0
          const timer = setInterval(() => {
            const layout = ctx.get('layout')
            try {
              layout?.selectPanel(PANEL)
              if (layout) clearInterval(timer)
            } catch {
            }
            if (++tries > 50) clearInterval(timer)
          }, 100)
          return () => clearInterval(timer)
        }, 'sealed-files: link')
      },
    }
  },
})
