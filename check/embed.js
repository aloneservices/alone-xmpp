// Ledger embed (?embed=ledger), reuses check() and pageScripts() from check.js
;(() => {
  const params = new URLSearchParams(location.search)
  if (params.get('embed') !== 'ledger') return
  document.documentElement.classList.add('embed')

  const SVG = 'http://www.w3.org/2000/svg'
  const TICKS = 72
  const GLYPHS = '0123456789abcdef'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG, tag)
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
    return node
  }

  // Only ever posts to a dashboard domain, never *
  function parentOrigin() {
    const ancestor = location.ancestorOrigins && location.ancestorOrigins[0]
    const hosts = [URL.canParse(ancestor) ? new URL(ancestor).hostname : null, params.get('host')]
    const host = hosts.find(h => h && DASHBOARD_DOMAINS.includes(h))
    return host ? `https://${host}` : null
  }

  function build() {
    const root = el('div', { id: 'embed' })
    root.setAttribute('role', 'status')
    root.setAttribute('aria-live', 'polite')

    const ring = el('div', { className: 'ring' })
    const s = svg('svg', { viewBox: '-60 -60 120 120', 'aria-hidden': 'true' })
    const ticks = []
    for (let i = 0; i < TICKS; i++) {
      const long = i % 6 === 0
      const t = svg('line', { x1: 0, y1: -56, x2: 0, y2: long ? -48 : -51, class: long ? 'tick long' : 'tick', transform: `rotate(${i * 5})` })
      ticks.push(t)
      s.append(t)
    }
    s.append(svg('circle', { r: 52, class: 'solid' }))
    const count = svg('text', { class: 'count', 'text-anchor': 'middle', y: 2 })
    const hash = svg('text', { class: 'hash', 'text-anchor': 'middle', y: 15 })
    s.append(count, hash)
    ring.append(s)

    const text = el('div', { className: 'text' })
    const title = el('p', { className: 'title', textContent: 'Checking signed code' })
    const sub = el('p', { className: 'sub', textContent: 'Comparing what this site serves with the signed release on GitHub' })
    const note = el('p', { className: 'note', hidden: true })
    const details = el('details', { hidden: true })
    const summary = el('summary', { textContent: 'Show the files' })
    const list = el('ul')
    details.append(summary, list)
    const retry = el('button', { className: 'retry', type: 'button', textContent: 'Retry', hidden: true })
    text.append(title, sub, note, details, retry)

    root.append(ring, text, route())
    document.body.append(root)
    return { root, ticks, count, hash, title, sub, note, details, list, retry }
  }

  function route() {
    const wrap = el('div', { className: 'route' })
    wrap.setAttribute('aria-hidden', 'true')
    const s = svg('svg', { viewBox: '0 0 520 132' })
    const node = (x, y, w, label, cls = 'node') => {
      s.append(svg('rect', { x, y, width: w, height: 28, rx: 8, class: cls }))
      const t = svg('text', { x: x + w / 2, y: y + 18, 'text-anchor': 'middle' })
      t.textContent = label
      s.append(t)
    }
    const label = (x, y, text) => {
      const t = svg('text', { x, y, 'text-anchor': 'middle', class: 'small' })
      t.textContent = text
      s.append(t)
    }
    s.append(svg('path', { d: 'M108 66 C 200 66, 220 22, 300 22', class: 'path', pathLength: 1 }))
    s.append(svg('path', { d: 'M108 66 L 300 66', class: 'path two', pathLength: 1 }))
    s.append(svg('path', { d: 'M108 66 C 140 66, 150 114, 180 114', class: 'path three', pathLength: 1 }))
    s.append(svg('path', { d: 'M276 114 L 330 114', class: 'path three', pathLength: 1 }))
    node(8, 52, 100, 'This browser')
    node(300, 8, 120, 'check.alo.ne')
    node(300, 52, 180, 'Signed list on GitHub')
    node(180, 100, 96, 'Cloudflare', 'node cf')
    node(330, 100, 110, 'alo.ne files')
    label(214, 30, 'direct')
    label(490, 118, 'as served')
    wrap.append(s)
    return wrap
  }

  function start() {
    const ui = build()
    const origin = parentOrigin()
    const source = SOURCES.find(src => src.domains)
    const site = origin || 'https://alo.ne'
    let state = 'running'
    let checked = 0
    let total = 0
    let target = ''
    let changedAt = 0

    const post = () => {
      if (!origin || window.parent === window) return
      window.parent.postMessage({ type: 'alone-check', state, checked, total, height: Math.ceil(ui.root.getBoundingClientRect().height) }, origin)
    }
    new ResizeObserver(post).observe(ui.root)

    const scramble = () => {
      if (!target) return
      const t = reduced || state !== 'running' ? 1 : Math.min(1, (performance.now() - changedAt) / 320)
      const fixed = Math.floor(t * target.length)
      ui.hash.textContent = target.split('').map((ch, i) => (i < fixed ? ch : GLYPHS[Math.floor(Math.random() * 16)])).join('')
    }
    setInterval(() => state === 'running' && scramble(), 45)

    const finish = (next, bad) => {
      state = next
      ui.root.dataset.state = next
      ui.count.textContent = total ? `${checked} / ${total}` : ''
      scramble()
      if (next === 'ok') {
        ui.title.textContent = 'Signed code matches'
        ui.sub.textContent = `${total} files · signed release`
      } else if (next === 'changed') {
        ui.title.textContent = `${bad.length} ${bad.length === 1 ? 'file differs' : 'files differ'}`
        ui.sub.textContent = 'Some of what this site serves doesn\'t match the signed release'
        Object.assign(ui.note, { hidden: false, textContent: 'Hashes can lag a release by a minute, try again shortly' })
        ui.list.replaceChildren(...bad.map(label => el('li', { textContent: label })))
        ui.details.hidden = false
        ui.retry.hidden = false
      } else {
        ui.title.textContent = bad === 'files' ? 'Couldn\'t reach this site\'s files' : 'Couldn\'t reach the signed list'
        ui.sub.textContent = 'The check didn\'t run, nothing was compared'
        ui.retry.hidden = false
      }
      post()
    }

    async function run() {
      state = 'running'
      checked = 0
      total = 0
      target = ''
      ui.root.dataset.state = 'running'
      ui.ticks.forEach(t => t.classList.remove('lit', 'gap'))
      ui.title.textContent = 'Checking signed code'
      ui.sub.textContent = 'Comparing what this site serves with the signed release on GitHub'
      ui.note.hidden = ui.details.hidden = ui.retry.hidden = true
      ui.count.textContent = ''
      ui.hash.textContent = ''
      post()

      const text = await fetch(source.list, { cache: 'no-store' }).then(r => r.ok ? r.text() : null).catch(() => null)
      if (text === null) return finish('error', [])
      const entries = [...text.matchAll(LINE)].map(([, hash, path]) => ({ hash, path }))
      if (!entries.length) return finish('error', [])
      const signed = new Map(entries.map(e => [e.path, e.hash]))

      const extra = [...await pageScripts(site, source.pages)].flatMap(url => {
        if (url.startsWith('unreadable:')) return [`${url.slice(11)} (page could not be read)`]
        const { origin: from, pathname } = new URL(url)
        return from === site && signed.has(pathname) ? [] : [`${url} (not signed)`]
      })

      total = entries.length + extra.length
      const bad = [...extra]
      let errors = 0
      const mark = ok => {
        const tick = ui.ticks[Math.min(TICKS - 1, Math.floor((checked * TICKS) / total))]
        checked++
        if (!ok) tick.classList.add('gap')
        else if (!tick.classList.contains('gap')) tick.classList.add('lit')
        ui.count.textContent = `${checked} / ${total}`
        if (checked % 8 === 0 || checked === total) post()
      }
      extra.forEach(() => mark(false))

      const jobs = [...entries]
      await Promise.all(Array.from({ length: 6 }, async () => {
        for (let job; (job = jobs.shift());) {
          const result = await check(site + job.path, job.hash)
          if (result === 'error') errors++
          if (result !== 'ok') bad.push(`${job.path} (${RESULTS[result][0].toLowerCase()})`)
          target = job.hash.slice(0, 12)
          changedAt = performance.now()
          mark(result === 'ok')
        }
      }))

      if (errors === entries.length) return finish('error', 'files')
      finish(bad.length ? 'changed' : 'ok', bad)
    }

    ui.retry.addEventListener('click', run)
    run()
  }

  document.addEventListener('DOMContentLoaded', start)
})()
