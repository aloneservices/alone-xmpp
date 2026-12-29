;(() => {
  if (document.documentElement.classList.contains('embed')) return

  const STATUS = {
    running: ['Checking', 'This takes a few seconds.'],
    ok: ['Everything matches', 'Every address serves the code we signed.'],
    changed: ['Action needed', "Some of the code doesn't match our signed release. Don't enter your password on the addresses marked below. If we just released an update, wait 5 minutes and check again."],
    error: ["Couldn't check everything", "Some files didn't load, so this isn't a pass. Check your connection and try again."],
  }
  const WEBCHAT_SITE = 'chat.alo.ne'

  const byId = id => document.getElementById(id)
  const status = byId('status')
  const again = byId('again')
  const help = byId('help')
  const widget = createWidget()
  byId('widget').append(widget.root)

  const sites = new Map([...DASHBOARD_DOMAINS, WEBCHAT_SITE].map(site => {
    const row = el('li')
    byId('sites').append(row)
    return [site, row]
  }))

  const setStatus = state => {
    status.dataset.state = state
    const [title, text] = STATUS[state]
    byId('status-title').textContent = title
    byId('status-text').textContent = text
    again.disabled = state === 'running'
  }

  const setSite = (site, state, text, files = []) => {
    const row = sites.get(site)
    const line = [el('span', { textContent: site }), el('span', { className: 'site-state', textContent: text })]
    row.dataset.state = state
    if (!files.length) return row.replaceChildren(...line)
    row.replaceChildren(el('details', {}, el('summary', {}, ...line), el('ul', {}, ...files.map(({ label, result }) => el('li', { textContent: `${label} (${RESULTS[result]})` })))))
  }

  const worst = results => results.some(result => result !== 'error') ? 'changed' : 'error'

  async function run() {
    setStatus('running')
    widget.start()
    help.hidden = true
    for (const site of sites.keys()) setSite(site, 'running', '…')

    const [dashboard, webchat] = await Promise.all([signedFiles(DASHBOARD.list), signedFiles(WEBCHAT.list)])
    if (!dashboard || !webchat) {
      for (const site of sites.keys()) setSite(site, 'error', 'Not checked')
      setStatus('error')
      return widget.finish('error', "Couldn't reach the signed list", "GitHub didn't answer, so nothing was compared")
    }

    const scripts = await Promise.all(DASHBOARD_DOMAINS.map(domain => scriptJobs(domain, dashboard)))
    const jobs = [...fileJobs('alo.ne', DASHBOARD.base, dashboard), ...fileJobs(WEBCHAT_SITE, WEBCHAT.base, webchat), ...scripts.flat()]
    const left = new Map([...sites.keys()].map(site => [site, jobs.filter(job => job.site === site).length]))
    const bad = new Map()

    const finishSite = site => {
      const found = bad.get(site)
      if (!found) return setSite(site, 'ok', 'OK')
      const state = worst(found.map(({ result }) => result))
      setSite(site, state, state === 'changed' ? `${found.length} ${found.length === 1 ? 'differs' : 'differ'}` : 'Not checked', found)
    }

    widget.expect(jobs.length)
    await runJobs(jobs, (job, result) => {
      if (result !== 'ok') bad.set(job.site, [...(bad.get(job.site) ?? []), { label: job.label, result }])
      widget.mark(result === 'ok', job.hash)
      left.set(job.site, left.get(job.site) - 1)
      if (!left.get(job.site)) finishSite(job.site)
    })
    // A page without any scripts has nothing to compare, so it isn't a pass
    for (const [site, row] of sites) if (row.dataset.state === 'running') {
      bad.set(site, [{ label: 'No scripts found on its pages', result: 'error' }])
      finishSite(site)
    }

    const found = [...bad.values()].flat()
    if (!found.length) {
      setStatus('ok')
      return widget.finish('ok', 'Signed code matches', `${jobs.length} files on ${sites.size} addresses`)
    }
    const state = worst(found.map(({ result }) => result))
    setStatus(state)
    widget.finish(state, `${found.length} ${found.length === 1 ? 'file' : 'files'} ${state === 'changed' ? "didn't match" : "didn't load"}`, `Out of ${jobs.length} on ${sites.size} addresses`)
    help.hidden = false
  }

  again.addEventListener('click', run)
  run()
})()
