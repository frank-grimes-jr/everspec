// Local checkout updates. CSS can change in place. Everything else is opt-in.
(() => {
  const manual = el('button',undefined,'btn');
  manual.id = 'ec-refresh-viewer';
  manual.innerHTML = '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg>';
  manual.append(el('span','Refresh Everspec'));
  menu.append(manual);

  const notice = el('aside');
  notice.id = 'ec-update';
  notice.hidden = true;
  notice.setAttribute('aria-label','Everspec update');
  notice.innerHTML = '<div role="status"><strong>An Everspec update is available</strong><p></p></div>'+
    '<div><button class="btn" id="ec-apply">Refresh now</button><button class="btn" id="ec-later">Later</button></div>';
  document.body.append(notice);
  const apply = find('ec-apply');
  let checking, refreshing = false, style = installed.style, dismissed, offered, legacyDraft = false;
  // Previously generated maps do not expose the shared draft checks.
  document.addEventListener('input',e=>{
    if (!map.reloadStatus && e.target.closest('#rq-decision,#everspec-build')) legacyDraft = true;
  },true);

  function blocked() {
    if (active) return 'Wait for validation to finish before refreshing.';
    const run = find('es-build-run');
    if (map.reloadStatus?.().busy || (run && !run.hidden && !find('es-build-stop')?.hidden)) return 'Wait for Build to finish before refreshing.';
    if (gitBusy || document.querySelector('dialog[open],#modal.open')) return 'Finish the open task before refreshing.';
  }
  function drafts() {
    const spec = find('es-build-spec');
    return planChanged || !!find('ec-repo').value || map.reloadStatus?.().defer || legacyDraft ||
      (!map.reloadStatus && spec && (spec.value!==server.spec || !find('es-build-handoff')?.hidden));
  }
  map.on('beforeReload',e=>{ if (legacyDraft || (refreshing && !e.manual) || find('ec-repo').value) e.defer = true; });
  map.on('reloading',()=>workspace.checkpoint());

  async function check() {
    if (checking) return checking;
    checking = api('updates',{style}).then(update=>{
      const {version,css,busy,restart} = update;
      if (css!==undefined) {
        viewerStyle.textContent = css;
        style = version.style;
      }
      offered = version.ui+'-'+version.service;
      notice.hidden = dismissed===offered || (version.ui===installed.ui && version.service===installed.service);
      apply.disabled = !!(busy || active);
      notice.querySelector('p').textContent = apply.disabled ? 'Refresh after validation finishes.' :
        restart ? (server.demo?'Refreshing restarts this temporary demo.':'Only this project viewer will restart.') :
        'Refresh this tab when you’re ready.';
      return update;
    }).finally(()=>{ checking = null; });
    return checking;
  }
  async function refresh() {
    if (refreshing) return;
    const wait = blocked();
    if (wait) return map.toast(wait);
    refreshing = true;
    try {
      await workspace.settled();
      const update = await check();
      const reason = blocked();
      if (reason || update.busy) return map.toast(reason || 'Wait for validation to finish before refreshing.');
      if (drafts() && !confirm('Refreshing will discard unsaved work in this tab. Cancel to keep editing, or select OK to discard it and refresh.')) return;
      if (update.restart && server.demo && !confirm('Restart the demo viewer? Temporary demo activity and settings will be reset.')) return;
      document.body.inert = true;
      notice.hidden = true;
      await api('refreshViewer',{service:update.version.service});
      workspace.checkpoint();
      location.reload();
    } catch (err) {
      map.toast(err.message || 'Could not refresh Everspec. Try again.');
    } finally {
      document.body.inert = false;
      refreshing = false;
    }
  }
  function poll() {
    if (!document.hidden && !refreshing) check().catch(()=>{ /* Retry after the next save. */ });
  }
  manual.onclick = apply.onclick = refresh;
  find('ec-later').onclick = ()=>{ dismissed = offered; notice.hidden = true; };
  setInterval(poll,4000);
  document.addEventListener('visibilitychange',poll);
  poll();
})();
