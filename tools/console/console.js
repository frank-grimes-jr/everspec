// Injected only by the local project launcher.
const map = window.Everspec, server = window.EVERSPEC_SERVER;
if (!map || map.exported || !server?.home) return;
const requirements = map.graph.requirements?.items || [];
const find = id => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const viewerStyle = el('style', css);
document.head.append(viewerStyle);
const headers = { 'Content-Type':'application/json', 'x-everspec-token':server.token };
async function api(action, data = {}, signal) {
  const response = await fetch('/api/console', { method:'POST', headers, body:JSON.stringify({ action, ...data }), signal });
  if (response.ok && action === 'validate') return response;
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Refresh the project and try again.');
  return result;
}

const dialog = el('dialog');
dialog.id = 'es-console';
dialog.setAttribute('aria-labelledby', 'ec-title');
dialog.innerHTML = `
  <div class="ec-row ec-top">
    <div><small id="ec-project"></small><h2 id="ec-title"></h2></div>
    <button id="ec-close">Close</button>
  </div>
  <div id="ec-error" role="alert" hidden></div>
  <section id="ec-git" hidden>
    <form id="ec-link">
      <label>GitHub repository<input id="ec-repo" placeholder="owner/repository or GitHub URL" autocomplete="off" spellcheck="false" required maxlength="180"></label>
      <button class="primary">Link repository</button>
    </form>
    <p id="ec-help">View the latest 20 commits on the default branch. Everspec only reads from GitHub.</p>
    <details id="ec-private"><summary>Connecting a private repository</summary><p>Set EVERSPEC_GITHUB_TOKEN in the launcher's environment with read access to repository contents. Restart Everspec. Never paste a token here.</p></details>
    <div id="ec-linked" hidden>
      <div class="ec-row"><strong id="ec-name"></strong><button id="ec-refresh">Refresh</button><button id="ec-unlink">Disconnect</button></div>
      <p>Default branch · Select a commit to inspect its changes.</p>
      <div id="ec-history"><div id="ec-list"></div><div id="ec-diff" tabindex="0"></div></div>
    </div>
    <p id="ec-status" role="status"></p>
  </section>
  <section id="ec-test" hidden>
    <div class="ec-row" id="ec-controls">
      <strong id="ec-target"></strong>
      <button id="ec-edit">Edit checks</button><button id="ec-run" class="primary">Validate</button>
    </div>
    <div id="ec-setup" hidden>
      <label>Running app<input id="ec-url" type="url" placeholder="http://localhost:3000" autocomplete="off"></label>
      <p>Choose a check for each requirement. Use a local test environment and synthetic data. Actions can change app data. Settings are saved in plain text on this computer.</p>
      <div id="ec-fields"></div>
    </div>
    <div id="ec-results">
      <button id="ec-watch">View product map</button>
      <p id="ec-summary" role="status"></p>
      <div id="ec-track" aria-hidden="true"></div>
      <div id="ec-cards"></div>
    </div>
  </section>`;
document.body.append(dialog);
find('ec-project').textContent = map.graph.project.name + (server.demo ? ' · Demo' : '');
dialog.addEventListener('keydown', e => e.stopPropagation());
find('ec-close').onclick = () => dialog.close();
const error = message => {
  find('ec-error').textContent = message;
  find('ec-error').hidden = !message;
};
let repo, plan, active, editing, prepared, gitBusy, stale;
const ready = api('settings').then(data => ({ data }), () => ({ failed:true }));
let initialized = false;
async function open(git) {
  window.EverspecTour?.end();
  map.closeMenus();
  const settings = await ready;
  await productReady;
  if (!git && !requirements.length) return map.toast('Add a feature with acceptance criteria first.');
  if (settings.failed) return map.toast('Could not load project settings. Check .everspec/console.json and refresh.');
  if (!initialized) {
    ({ repo, plan, stale } = settings.data);
    initialized = true;
  }
  if (git) find('ec-error').hidden = true;
  else find('ec-error').hidden = !find('ec-error').textContent;
  find('ec-title').textContent = git ? 'Repository' : 'Validation';
  find('ec-git').hidden = !git;
  find('ec-test').hidden = git;
  dialog.showModal();
  dialog.scrollTop = 0;
  if (git) {
    linked();
    if (repo && !find('ec-list').childElementCount && !gitBusy) historyForRepo();
    if (!repo) find('ec-repo').focus();
  } else if (!prepared) {
    prepared = true;
    if (stale) error('The saved checks no longer match this project. Review the plan before running.');
    if (!server.demo && !plan) edit();
    else { view(); showChecks(); }
  }
}
let planChanged = false;
find('ec-setup').addEventListener('input',()=>{ planChanged = true; });
map.on('beforeReload', event => { if (active || planChanged || dialog.open) event.defer = true; });
const validateButton = map.addHeaderButton({ id:'btn-validate', label:'Validate', title:'Validate application behavior',
  svg:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', onClick:() => open(false) });
const gitButton = map.addHeaderButton({ id:'btn-github', label:'GitHub', title:'GitHub commits and diffs',
  svg:'<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 8v8m12-8c0 6-9 3-11 9"/>', onClick:() => open(true) });
const more = map.addHeaderButton({ id:'btn-more', label:'More', title:'More project tools',
  svg:'<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="4"/>', onClick:() => map.closeMenus() });
const menu = el('div');
menu.id = 'ec-menu';
menu.setAttribute('popover', 'auto');
more.popoverTargetElement = menu;
more.setAttribute('aria-controls', menu.id);
menu.ontoggle = () => more.setAttribute('aria-expanded', menu.matches(':popover-open'));
document.body.append(menu);
for (const id of ['btn-docs','btn-recent','btn-health','screens-btn','btn-export','tour-btn','theme-toggle']) {
  const btn = find(id);
  if (!btn) continue;
  if (id === 'theme-toggle') btn.append(el('span','Theme'));
  menu.append(btn);
}
menu.addEventListener('click', () => menu.hidePopover(), { capture:true });
menu.addEventListener('keydown', e => e.stopPropagation());
find('hdr-ext').append(find('btn-build'), validateButton, more);
// Keep the original handlers and menu anchors, even when the tools move into More.
const narrow = matchMedia('(max-width: 480px)');
for (const id of ['flows-btn','filters-btn']) {
  const btn = find(id), slot = btn.parentElement;
  if (id === 'filters-btn') btn.append(el('span','Connection types','ec-mobile'));
  const move = () => narrow.matches ? menu.append(btn) : slot.prepend(btn);
  narrow.addEventListener('change', move);
  move();
}

// GitHub responses are text only, including filenames, authors and patch lines.
function linked() {
  find('ec-linked').hidden = !repo;
  find('ec-link').hidden = find('ec-help').hidden = find('ec-private').hidden = !!repo;
  find('ec-name').textContent = repo || '';
  gitButton.title = repo || 'Link a GitHub repository';
}
async function working(label, fn) {
  if (gitBusy) return;
  gitBusy = true;
  const status = find('ec-status');
  status.textContent = label;
  const controls = find('ec-git').querySelectorAll('button,input');
  controls.forEach(b => b.disabled = true);
  try { await fn(); status.textContent = ''; }
  catch (err) { status.textContent = err.message; }
  finally { controls.forEach(b => b.disabled = false); gitBusy = false; }
}
function historyForRepo(input) {
  return working('Loading commits…', async () => {
    const data = input ? await api('link',{ repo:input }) : await api('history',{ repo });
    repo = data.repo || repo;
    linked();
    find('ec-repo').value = '';
    const list = find('ec-list'), diff = find('ec-diff');
    list.replaceChildren();
    diff.replaceChildren(el('p', data.commits.length ? 'Select a commit to view its diff.' : 'No commits yet.'));
    for (const c of data.commits) {
      const b = el('button');
      b.append(el('strong', c.subject), el('small', c.sha.slice(0,7) + ' · ' + c.author + ' · ' + new Date(c.date).toLocaleDateString()));
      b.onclick = () => working('Loading changes…', async () => {
        for (const item of list.children) item.setAttribute('aria-pressed', item === b);
        diff.replaceChildren(el('p','Loading changes…'));
        try {
          const { files, partial } = await api('diff', { repo, sha:c.sha });
          const link = el('a', 'Open ' + c.sha.slice(0,7) + ' on GitHub ↗');
          link.href = 'https://github.com/' + repo + '/commit/' + c.sha;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          diff.replaceChildren(link);
          diff.append(el('p', (partial ? 'Showing the first ' : '') + files.length + (files.length === 1 ? ' file' : ' files') + ' · Sensitive values may be masked.'));
          for (const file of files) {
            const box = el('details');
            const heading = el('summary', file.path + ' · ' + file.status + '  +' + file.added + ' −' + file.removed);
            box.append(heading);
            for (const s of affectedSlices(file.path)) {
              const impact = el('button', 'View feature · ' + feature(s).name + ' / ' + release(s).name);
              impact.onclick = () => { dialog.close(); showProduct(s.id); };
              box.append(impact);
            }
            box.open = files.length === 1 || file === files[0];
            if (file.patch) {
              const pre = el('pre');
              for (const line of file.patch.split('\n')) pre.append(el('span', line + '\n',
                line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : line.startsWith('@@') ? 'hunk' : ''));
              box.append(pre);
            }
            if (!file.patch || file.clipped) box.append(el('p', file.clipped ? 'Preview truncated. Open the full diff on GitHub.' : 'No text diff available.'));
            diff.append(box);
          }
          diff.scrollTop = 0;
        } catch (err) { diff.replaceChildren(el('p', err.message)); }
      });
      list.append(b);
    }
  });
}
find('ec-link').onsubmit = e => { e.preventDefault(); historyForRepo(find('ec-repo').value.trim()); };
find('ec-refresh').onclick = () => historyForRepo();
find('ec-unlink').onclick = () => working('Disconnecting…', async () => {
  await api('unlink', { repo });
  repo = undefined;
  find('ec-list').replaceChildren();
  find('ec-diff').replaceChildren();
  linked();
});

// One independent assertion per requirement. Unconfigured items always need review.
const runButton = find('ec-run'), editButton = find('ec-edit'), target = find('ec-target');
const fields = find('ec-fields'), url = find('ec-url');
const names = { queued:'Queued', running:'Running', passed:'Passed', failed:'Failed', review:'Needs review', ready:'Ready', manual:'Manual review' };
const rows = new Map();
find('ec-watch').onclick = () => { dialog.close(); showProduct(); };
function view() {
  planChanged = false;
  editing = false;
  find('ec-setup').hidden = true;
  find('ec-results').hidden = false;
  editButton.hidden = server.demo;
  editButton.textContent = 'Edit checks';
  runButton.textContent = 'Validate';
  target.textContent = server.demo ? 'Demo editor · Local HTTP checks' : plan.url;
}
function edit() {
  editing = true;
  find('ec-setup').hidden = false;
  find('ec-results').hidden = true;
  editButton.hidden = !plan;
  editButton.textContent = 'Cancel';
  runButton.textContent = 'Save and validate';
  target.textContent = 'Set up checks';
  url.value = plan?.url || '';
  fields.replaceChildren();
  for (const req of requirements) {
    const check = plan?.checks.find(c => c.id === req.id);
    const row = el('div', undefined, 'ec-field');
    const group = el('div', undefined, 'ec-row');
    const select = el('select');
    select.setAttribute('aria-label', req.id + ' check type');
    select.add(new Option('Manual review','manual'));
    select.add(new Option('HTTP response','http'));
    select.add(new Option('JSON record','json'));
    select.add(new Option('Browser journey','browser'));
    select.value = check?.kind || 'manual';
    group.append(el('strong', req.id + ' · ' + req.title), select);
    const inputs = el('div', undefined, 'ec-inputs');
    for (const [key, name, hint] of [
      ['path','Path','/'], ['label','Field label (optional)','Book title'], ['value','Test value','The Odyssey'],
      ['click','Button (optional)','Save'], ['pointer','JSON pointer (blank for root)','/requests'], ['expect','Expected text','Book saved'],
    ]) {
      const label = el('label', name);
      const input = el('input');
      input.name = key;
      input.maxLength = 500;
      input.placeholder = hint;
      input.autocomplete = 'off';
      input.value = check?.[key] ?? (key === 'path' ? '/' : '');
      label.append(input);
      inputs.append(label);
    }
    const note = el('small');
    select.onchange = () => {
      inputs.hidden = note.hidden = select.value === 'manual';
      for (const input of inputs.querySelectorAll('input')) {
        input.parentNode.hidden = !['path','expect'].includes(input.name) &&
          (input.name==='pointer' ? select.value!=='json' : select.value!=='browser');
        if (input.name==='expect') {
          input.parentNode.firstChild.textContent = select.value==='json'?'Expected JSON fields':'Expected text';
          input.placeholder = select.value==='json'?'{"id":"new","owner":"Service desk"}':'Book saved';
        }
      }
      note.textContent = select.value==='json' ? 'Check fields on one record. For an array, include id and at least one more field. Values and types must match.' :
        select.value === 'browser' ? 'Match labels, button name and visible text exactly. Requires playwright-core and a local Chromium browser.' :
        'Checks for a 2xx response containing this text in the raw body.';
    };
    select.onchange();
    row.append(group, inputs, note);
    fields.append(row);
  }
}
editButton.onclick = () => {
  error('');
  if (!editing) return edit();
  if (plan) view();
  else { planChanged=false; prepared=false; dialog.close(); }
  syncChanges();
};
function readPlan() {
  const checks = [];
  [...fields.children].forEach((row, i) => {
    const kind = row.querySelector('select').value;
    if (kind === 'manual') return;
    const { id, title } = requirements[i];
    const check = { id, title, kind };
    for (const input of row.querySelectorAll('input')) if (!input.parentNode.hidden) check[input.name] = input.value.trim();
    checks.push(check);
  });
  return { url:url.value.trim(), checks };
}
function cards(running = false) {
  const grid = find('ec-cards'), track = find('ec-track');
  rows.clear();
  grid.replaceChildren();
  track.replaceChildren();
  for (const r of requirements) {
    const check = plan?.checks.find(c => c.id === r.id);
    const card = el('article');
    const head = el('div', undefined, 'ec-row');
    const state = el('b'), detail = el('small'), duration = el('span', '', 'ec-duration');
    const bar = el('span');
    head.append(el('code', r.id), duration, state);
    card.append(head, el('strong',r.title), detail);
    grid.append(card);
    track.append(bar);
    rows.set(r.id, { card, state, detail, bar, duration });
    update({ id:r.id, state:running ? 'queued' : check || server.demo ? 'ready' : 'manual',
      detail:check ? (check.kind === 'browser' ? 'Browser' : check.kind==='json'?'JSON '+check.pointer:'HTTP') + ' · ' + check.path + ' · "' + check.expect + '"' : '' });
  }
  find('ec-summary').textContent = running ? 'Starting validation…' : 'Run the checks to see results for each requirement.';
}
function showChecks() {
  if (!freshness.hidden) {
    cards();
    return;
  }
  const running=!!lastLive?.active;
  cards(running);
  if (running) {
    for (const event of lastLive.events) update(event,true);
    summary(false);
    runButton.textContent='Running in another session';
  } else if (checkedAt) {
    for (const [id,state] of validation) update({id,state,detail:reqById(id)?.digest ?
      'Recorded check result' : 'Map this criterion to a component and validate it again.'});
    summary(true);
  }
  editButton.disabled=runButton.disabled=running;
}
function update(event,streaming=false) {
  const row = rows.get(event.id);
  if (!row) return;
  row.card.dataset.state = row.bar.dataset.state = event.state;
  row.state.textContent = names[event.state];
  row.detail.textContent = event.detail || '';
  if (['queued','running','passed','failed','review'].includes(event.state)) {
    validation.set(event.id,streaming ? provisional(event.state) : event.state);
    refreshProgress();
  }
  if (event.ms != null) row.duration.textContent = event.ms < 1000 ? event.ms + ' ms' : (event.ms / 1000).toFixed(1) + ' s';
}
function summary(done) {
  if (done && !freshness.hidden) {
    cards();
    validateButton.dataset.state='review';
    validateButton.title='Waiting for current evidence';
    return;
  }
  const counts = { passed:0, failed:0, review:0 };
  for (const { card } of rows.values()) if (Object.hasOwn(counts, card.dataset.state)) counts[card.dataset.state]++;
  const text = counts.passed + ' passed · ' + counts.failed + ' failed · ' + counts.review + (counts.review === 1 ? ' needs review' : ' need review');
  find('ec-summary').textContent = (done ? 'Last run at ' + new Date(checkedAt || Date.now()).toLocaleTimeString() : 'Running') + ' · ' + text;
  validateButton.dataset.state = !done ? 'running' : counts.failed ? 'failed' : counts.review ? 'review' : 'passed';
  validateButton.title = text;
}
runButton.onclick = async () => {
  if (active) { active.abort(); return; }
  const input = editing ? readPlan() : plan;
  error('');
  runButton.disabled = true;
  editButton.disabled = true;
  let started = false, completed = false;
  active = new AbortController();
  try {
    const response = await api('validate', { plan:input, revision }, active.signal);
    plan = input;
    started = true;
    view();
    cards(true);
    summary(false);
    runButton.textContent = 'Stop';
    runButton.disabled = false;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (buffer + value).split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.complete) completed = true;
        else { update(event,true); summary(false); }
      }
    }
  } catch (err) {
    if (!active.signal.aborted) error(err.message);
  } finally {
    if (started) {
      checkedAt = completed ? Date.now() : null;
      if (completed) {
        try {
          const current=await api('product');
          if (!inDraft()) {
            syncProduct(current);
            for (const [id,row] of rows) {
              if (row.card.dataset.state==='passed' && validation.get(id)!=='passed')
                update({id,state:'review',detail:'Check the current evidence and rerun this criterion before relying on this pass.'});
            }
          }
          else warnEvidence('Finish or cancel your draft to refresh validation evidence.');
        } catch { warnEvidence('Validation finished. Refresh to confirm the recorded results.'); }
      } else validation.clear();
      refreshProgress();
      for (const [id, row] of rows) if (['queued','running'].includes(row.card.dataset.state))
        update({ id, state:'review', detail:'Interrupted before a result was recorded.' });
      summary(true);
      if (!completed) {
        find('ec-summary').prepend('Incomplete · ');
        if (validateButton.dataset.state === 'passed') validateButton.dataset.state = 'review';
      }
      runButton.textContent = 'Validate again';
    }
    active = null;
    if (completed && !dialog.open) refreshIntelligence(true);
    if (selected===qualityPage && !dialog.open) openQuality(qualitySelection);
    runButton.disabled = editButton.disabled = false;
  }
};
