const SVG = 'http://www.w3.org/2000/svg'
const TICKS = 72
const GLYPHS = '0123456789abcdef'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value)
  return node
}

function route() {
  const wrap = el('div', { className: 'route' })
  wrap.setAttribute('aria-hidden', 'true')
  const s = svg('svg', { viewBox: '0 0 520 132' })
  const node = (x, y, w, label, cls = 'node') => {
    const t = svg('text', { x: x + w / 2, y: y + 18, 'text-anchor': 'middle' })
    t.textContent = label
    s.append(svg('rect', { x, y, width: w, height: 28, rx: 8, class: cls }), t)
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

function createWidget() {
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const long = i % 6 === 0
    return svg('line', { x1: 0, y1: -56, x2: 0, y2: long ? -48 : -51, class: long ? 'tick long' : 'tick', transform: `rotate(${i * 5})` })
  })
  const count = svg('text', { class: 'count', 'text-anchor': 'middle', y: 2 })
  const hash = svg('text', { class: 'hash', 'text-anchor': 'middle', y: 15 })
  const dial = svg('svg', { viewBox: '-60 -60 120 120', 'aria-hidden': 'true' })
  dial.append(...ticks, svg('circle', { r: 52, class: 'solid' }), count, hash)

  const title = el('p', { className: 'title' })
  const sub = el('p', { className: 'sub' })
  const text = el('div', { className: 'text' }, title, sub)
  const root = el('div', { className: 'widget' }, el('div', { className: 'ring' }, dial), text, route())
  root.setAttribute('role', 'status')

  let checked = 0
  let total = 0
  let target = ''
  let changedAt = 0

  const isRunning = () => root.dataset.state === 'running'
  const drawHash = () => {
    const progress = reducedMotion || !isRunning() ? 1 : Math.min(1, (performance.now() - changedAt) / 320)
    const fixed = Math.floor(progress * target.length)
    hash.textContent = [...target].map((ch, i) => i < fixed ? ch : GLYPHS[Math.floor(Math.random() * 16)]).join('')
  }
  setInterval(() => isRunning() && drawHash(), 45)

  const say = (heading, detail) => {
    title.textContent = heading
    sub.textContent = detail
  }

  return {
    root,
    text,
    get checked() { return checked },
    get total() { return total },
    start() {
      checked = total = 0
      count.textContent = hash.textContent = target = ''
      root.dataset.state = 'running'
      ticks.forEach(tick => tick.classList.remove('lit', 'gap'))
      say('Checking signed code', 'Comparing what we serve with the signed release on GitHub')
    },
    expect(files) { total = files },
    mark(ok, fileHash) {
      const tick = ticks[Math.min(TICKS - 1, Math.floor((checked * TICKS) / total))]
      checked++
      tick.classList.toggle('gap', !ok || tick.classList.contains('gap'))
      tick.classList.toggle('lit', !tick.classList.contains('gap'))
      count.textContent = `${checked} / ${total}`
      if (fileHash) {
        target = fileHash.slice(0, 12)
        changedAt = performance.now()
      }
    },
    finish(state, heading, detail) {
      root.dataset.state = state
      drawHash()
      say(heading, detail)
    },
  }
}
