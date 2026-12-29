// The check inside the dashboard (?embed=ledger), it talks to CodeCheck.tsx
;(() => {
  const params = new URLSearchParams(location.search)
  if (params.get('embed') !== 'ledger') return
  document.documentElement.classList.add('embed')

  function parentDomain() {
    const ancestor = location.ancestorOrigins && location.ancestorOrigins[0]
    const hosts = [URL.canParse(ancestor) ? new URL(ancestor).hostname : null, params.get('host')]
    return hosts.find(host => DASHBOARD_DOMAINS.includes(host))
  }

  function start() {
    const parent = parentDomain()
    const domain = parent || 'alo.ne'
    const widget = createWidget()
    const note = el('p', { className: 'note', textContent: 'GitHub can take 5 minutes to show a new release, try again shortly' })
    const list = el('ul')
    const details = el('details', {}, el('summary', { textContent: 'Show the files' }), list)
    const retry = el('button', { className: 'retry', type: 'button', textContent: 'Retry' })
    widget.text.append(note, details, retry)
    document.body.append(widget.root)

    const post = () => {
      if (!parent || window.parent === window) return
      const { checked, total, root } = widget
      window.parent.postMessage({ type: 'alone-check', state: root.dataset.state, checked, total, height: Math.ceil(root.getBoundingClientRect().height) }, `https://${parent}`)
    }
    new ResizeObserver(post).observe(widget.root)

    const finish = (state, heading, detail) => {
      widget.finish(state, heading, detail)
      note.hidden = details.hidden = state !== 'changed'
      retry.hidden = state === 'ok'
      post()
    }

    async function run() {
      widget.start()
      note.hidden = details.hidden = retry.hidden = true
      post()

      const files = await signedFiles(DASHBOARD.list)
      if (!files) return finish('error', "Couldn't reach the signed list", "The check didn't run, nothing was compared")

      const scripts = await scriptJobs(domain, files)
      const jobs = [...scripts.filter(job => job.result), ...fileJobs(domain, `https://${domain}`, files)]
      const bad = []
      let errors = 0
      widget.expect(jobs.length)
      await runJobs(jobs, (job, result) => {
        if (job.hash && result === 'error') errors++
        if (result !== 'ok') bad.push(`${job.label} (${RESULTS[result]})`)
        widget.mark(result === 'ok', job.hash)
        if (widget.checked % 8 === 0) post()
      })

      if (errors === files.size) return finish('error', "Couldn't reach this site's files", "The check didn't run, nothing was compared")
      if (!bad.length) return finish('ok', 'Signed code matches', `${jobs.length} files · signed release`)
      list.replaceChildren(...bad.map(textContent => el('li', { textContent })))
      finish('changed', `${bad.length} ${bad.length === 1 ? 'file differs' : 'files differ'}`, "Some of what this site serves doesn't match the signed release")
    }

    retry.addEventListener('click', run)
    run()
  }

  document.addEventListener('DOMContentLoaded', start)
})()
