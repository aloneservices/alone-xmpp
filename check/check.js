const HASHES = 'https://raw.githubusercontent.com/aloneservices/alone-hashes/main'
const WEBCHAT = { list: `${HASHES}/webchat.txt.asc`, base: 'https://chat.alo.ne/web' }
const DASHBOARD = { list: `${HASHES}/dashboard.txt.asc`, base: 'https://alo.ne' }

// A new address also has to go in the $sites list in webchat/nginx.conf
const SERVICE_DOMAINS = ['webmail.alo.ne', 'pass.alo.ne', 'files.alo.ne', 'ledger.alo.ne']
const DASHBOARD_DOMAINS = [
  'alo.ne', ...SERVICE_DOMAINS, 'alone.services', 'afra.id', 'deni.al', 'doxi.ng', 'drugabu.se', 'e.rip',
  'excus.es', 'exitsc.am', 'karamb.it', 'larp.money', 'ra.pe', 'sexu.al', 'skid.rip', 'trapst.ar', 'trolli.ng',
]

const DASHBOARD_PAGES = ['/', '/login', '/dashboard', '/dashboard/ledger', '/dashboard/passwords']
// A service address only has its own page, everything else redirects to alo.ne
const pagesOf = domain => SERVICE_DOMAINS.includes(domain) ? ['/'] : DASHBOARD_PAGES

const LINE = /^([0-9a-f]{64}) {2}(\/\S+)$/gm
const PARALLEL = 12

const RESULTS = { changed: 'changed', missing: 'not found', error: "didn't load", unsigned: 'not signed' }

const download = url => fetch(url, { cache: 'no-store', credentials: 'omit' })
const downloadText = url => download(url).then(r => r.ok ? r.text() : null).catch(() => null)

const sha256 = async buffer => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)), b => b.toString(16).padStart(2, '0')).join('')

async function signedFiles(list) {
  const text = await downloadText(list)
  const files = new Map([...(text ?? '').matchAll(LINE)].map(([, hash, path]) => [path, hash]))
  return files.size ? files : null
}

const fileJobs = (site, base, files) => [...files].map(([path, hash]) => ({ site, label: path, url: base + path, hash }))

async function scriptJobs(domain, files) {
  const origin = `https://${domain}`
  const jobs = new Map()
  await Promise.all(pagesOf(domain).map(async page => {
    const html = await downloadText(origin + page)
    if (html === null) {
      jobs.set(page, { site: domain, label: `The page ${page}`, result: 'error' })
      return
    }
    const doc = new DOMParser().parseFromString(html, 'text/html')
    for (const node of doc.querySelectorAll('script[src], link[rel="modulepreload"][href], link[rel="preload"][as="script"][href]')) {
      const url = new URL(node.getAttribute('src') || node.getAttribute('href'), origin + page)
      const hash = url.origin === origin && files.get(url.pathname)
      jobs.set(url.href, hash ? { site: domain, label: url.pathname, url: url.href, hash } : { site: domain, label: url.href, result: 'unsigned' })
    }
  }))
  return [...jobs.values()]
}

async function compare({ url, hash }) {
  try {
    const resp = await download(url)
    if (!resp.ok) return resp.status === 404 ? 'missing' : 'error'
    return await sha256(await resp.arrayBuffer()) === hash ? 'ok' : 'changed'
  } catch {
    return 'error'
  }
}

async function runJobs(jobs, onResult) {
  const queue = [...jobs]
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let job; (job = queue.shift());) onResult(job, job.result ?? await compare(job))
  }))
}
