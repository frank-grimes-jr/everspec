// Product planning is available only inside the local console.
const { graph } = map;
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const productView = el('main'), editor = el('dialog');
productView.id = 'product-map';
editor.id = 'pm-editor';
editor.setAttribute('aria-labelledby','pm-title');
editor.addEventListener('keydown', e => e.stopPropagation());
document.body.append(productView,editor);
const switcher = el('div',undefined,'map-switch');
switcher.id = 'pm-nav';
const agentsPage = Symbol('agents'), intelligencePage = Symbol('intelligence'), qualityPage = Symbol('quality');
switcher.innerHTML = `<button class="btn" id="pm-overview">Overview</button><button class="btn" id="pm-releases">Releases</button><button class="btn" id="pm-features">Features</button><button class="btn" id="pm-architecture">Architecture</button>`;
document.querySelector('header .hc').prepend(switcher);
const back = el('button','‹ Product','btn');
back.id = 'pm-return';
document.querySelector('header .brand').after(back);
const validation = new Map();
let product, releaseTypes, revision, selected, checkedAt, frame, loadError, filter = '';
const feature = s => product.features.find(f => f.id === s.feature);
const release = s => product.releases.find(r => r.id === s.release);
const reqById = id => requirements.find(r => r.id === id);
const links = s => [...new Set(s.stories.flatMap(story => story.checks))].map(reqById).filter(Boolean);
const targetsOf = s => [...new Set(links(s).flatMap(r => r.targets))];
const pathsOf = s => [...new Set([...(s.paths || []),...links(s).flatMap(r => r.implementation?.files || []),
  ...targetsOf(s).flatMap(id => graph.nodes.find(n => 'n:' + n.id === id)?.paths || [])])];
function affectedSlices(file) {
  return (product?.slices || []).filter(s => pathsOf(s).some(p => file === p || file.startsWith(p.replace(/\/$/,'') + '/')));
}
const levels = { planned:'Planned', building:'In progress', built:'Built', blocked:'Blocked', failed:'Failed',
  passed:'Passed', running:'Running', review:'Review', unknown:'Unmeasured', met:'Met', missed:'Missed',
  pending:'Untested', partial:'Partial', complete:'Complete' };
const tone = state => ({ passed:'green',built:'green',met:'green',complete:'green',failed:'red',blocked:'red',
  missed:'red',review:'amber',running:'blue',building:'blue',partial:'blue' }[state] || 'gray');
const badge = state => `<span class="pm-badge ${tone(state)}">${levels[state]}</span>`;
function testState(r) {
  const status = r.execution?.status;
  if (status === 'Failed' || r.status === 'Failed') return 'failed';
  if (r.stale || r.execution?.stale || ['Stale','Blocked'].includes(status)) return 'review';
  const live = validation.get(r.id);
  if (live === 'queued') return 'running';
  return live || (status === 'Passed' ? 'passed' : 'pending');
}
function testsFor(s) {
  const states = links(s).map(testState);
  if (s.stories.some(story => !story.checks.length)) states.push('pending');
  for (const state of ['failed','running','review']) if (states.includes(state)) return state;
  if (!states.includes('passed')) return 'pending';
  return states.includes('pending') ? 'partial' : 'passed';
}
function stateFor(s) {
  const tests = testsFor(s);
  if (s.delivery === 'blocked') return 'blocked';
  if (tests === 'failed' || s.result === 'missed') return 'failed';
  if (tests === 'running' || tests === 'review' || s.result === 'review') return tests === 'running' ? tests : 'review';
  if (s.delivery === 'built' && tests === 'passed' && s.result === 'met') return 'complete';
  return s.delivery === 'planned' && tests === 'pending' && s.result === 'unknown' ? 'planned' : 'building';
}
const tracks = s => `<div class="pm-tracks">${[['Build',s.delivery],['Validation',testsFor(s)],['Outcome',s.result]]
  .map(([key,state]) => `<div class="${tone(state)}"><small>${key}</small>${badge(state)}</div>`).join('')}</div>`;
const byPriority = (a,b) => ['High','Normal','Low'].indexOf(a.priority) - ['High','Normal','Low'].indexOf(b.priority);
const button = (action,label,id='',cls='') => `<button type="button" class="${cls}" data-act="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const editAction = (...args) => server.demo ? '' : button(...args);
const eyebrow = text => `<small class="pm-kicker">${esc(text)}</small>`;
function featureCard(s) {
  const f = feature(s);
  return `<button class="pm-card ${tone(stateFor(s))}" data-act="feature" data-id="${s.id}">
    <span class="pm-row"><b>${esc(f.name)}</b><span aria-hidden="true">↗</span></span>
    <span class="pm-desc">${esc(f.outcome)}</span>
    ${s.dependencies.length ? `<small>Depends on ${esc(dependencyNames(s))}</small>` : ''}
    ${tracks(s)}</button>`;
}
function dependencyNames(s) {
  return product.features.filter(f => s.dependencies.includes(f.id)).map(f => f.name).join(', ');
}
function rollup(slices) {
  const states = slices.map(stateFor);
  const count = states.filter(x => x === 'complete').length;
  const issues = states.filter(x => ['blocked','failed','review'].includes(x)).length;
  return `<div class="pm-progress">${states.map((state,i) => `<i class="${tone(state)}" title="${esc(feature(slices[i]).name)} · ${levels[state]}"></i>`).join('')}</div>
    <small>${count} of ${states.length} complete${issues ? ` · ${issues} ${issues === 1 ? 'needs' : 'need'} attention` : ''}</small>`;
}
function overview() {
  const { releases, slices } = product;
  const used = new Set(slices.flatMap(s => links(s).map(r => r.id)));
  const remaining = requirements.filter(r => !used.has(r.id)).length;
  const count = product.features.length;
  return `<div class="pm-row pm-tools"><div><h1>Product map</h1><p>${count ? count + (count === 1 ? ' feature' : ' features') + ' across ' + releases.length + (releases.length === 1 ? ' release' : ' releases') : 'Start with one feature your users can try.'}
      ${remaining ? editAction('suggest',remaining + (remaining === 1 ? ' unassigned criterion' : ' unassigned criteria'),'','pm-link') : ''}</p></div>
    <div class="pm-row">${editAction('release','+ Add release')}${editAction('add','+ Add feature','','pm-primary')}</div></div>
    <div class="oi-context" data-insight="" hidden></div>
    <div class="pm-tree">
    <div class="pm-root">
      <div class="pm-row">${eyebrow(server.demo ? 'Demo product' : 'Product')}${editAction('vision','Edit vision','','pm-link')}</div>
      <h2>${esc(graph.project.name)}</h2><p>${esc(product.vision || 'Describe the change you want to make for your users.')}</p>
      ${slices.length && releases.length > 1 ? rollup(slices) : ''}
    </div>
    <div class="pm-scroll"><div class="pm-branches" style="--branches:${releases.length}">
      ${releases.map((r,i) => {
        const scoped = slices.filter(s => s.release === r.id).sort(byPriority);
        return `<section class="pm-branch"><div class="pm-release">
          <div class="pm-row">${eyebrow('Release ' + (i+1) + ' · ' + r.type)}${editAction('release','Edit',r.id,'pm-link')}</div>
          <h3>${button('focus',r.name + ' ›',r.id,'pm-focus')}</h3>${r.goal ? `<p>${esc(r.goal)}</p>` : ''}${scoped.length ? rollup(scoped) : '<p>Define the first useful feature for this release.</p>'}
        </div>
        <div class="pm-stack">${scoped.map(featureCard).join('')}
        ${editAction('add',scoped.length ? '+ Add feature' : '+ Add first feature',r.id,'pm-add')}</div></section>`;
      }).join('')}
    </div></div></div>
    <div class="pm-key">${[['planned','Planned'],['building','In progress'],['complete','Complete'],['review','Needs review'],['failed','Failed or blocked']].map(([s,label]) => `<span class="pm-badge ${tone(s)}">${label}</span>`).join('')}</div>
    <p class="pm-foot">Complete means built, validated and outcome met.${checkedAt ? ' Last local validation ' + esc(new Date(checkedAt).toLocaleString()) + '.' : ''}</p>`;
}
function listReleases() {
  return `<div class="pm-row pm-tools"><div><h1>Releases</h1><p>Choose a release to see its features and progress.</p></div>
    ${editAction('release','+ Add release','','pm-primary')}</div>
    <div class="pm-releases">${product.releases.map((r,i) => {
      const items = product.slices.filter(s => s.release === r.id).sort(byPriority);
      return `<article>
        <div class="pm-row">${eyebrow('Release ' + (i+1) + ' · ' + r.type)}${editAction('release','Edit',r.id,'pm-link')}</div>
        <h2>${button('focus',r.name + ' ›',r.id,'pm-focus')}</h2>
        ${r.goal ? `<p>${esc(r.goal)}</p>` : ''}
        <div class="oi-context" data-release-insight="${esc(r.id)}" hidden></div>
        <div class="pm-release-summary">${items.length ? rollup(items) : '<small>No features yet</small>'}</div>
        <div class="pm-row">${button('focus','View features',r.id,'pm-link')}${editAction('add','+ Add feature',r.id)}</div>
      </article>`;
    }).join('')}</div>`;
}
function listFeatures() {
  const items = product.slices.filter(s => !filter || s.release === filter).sort(byPriority);
  const focus = product.releases.find(r => r.id === filter);
  return `<div class="pm-row pm-tools"><h1>Features</h1><div class="pm-row"><select id="pm-filter" aria-label="Filter by release"><option value="">All releases</option>${options(product.releases,filter)}</select>
    ${editAction('add','+ Add feature',filter,'pm-primary')}</div></div>
    ${focus ? `<article class="pm-entry">${eyebrow(focus.type)}<h2>${esc(focus.name)}</h2><p>${esc(focus.goal)}</p>${rollup(items)}</article>` : ''}
    ${items.map(s => `<div class="pm-entry"><small>${esc(release(s).name)} · ${s.priority} priority</small>${featureCard(s)}</div>`).join('') || '<p>No features yet. Add one to define the first user experience.</p>'}`;
}
const targetName = id => graph.nodes.find(n => 'n:' + n.id === id)?.label || graph.infrastructure?.resources?.find(r => r.id === id)?.name || id;
function detail(s) {
  const f = feature(s);
  const siblings = product.slices.filter(t => t.feature === f.id && t !== s);
  const targets = targetsOf(s), paths = pathsOf(s);
  return `<div class="pm-row pm-tools"><div class="pm-row">${button('overview','‹ Product map','','pm-link')}<span> / </span>${button('focus',release(s).name, s.release,'pm-link')} ${eyebrow(release(s).type)}</div>
    <div class="pm-row">${editAction('edit','Edit feature',s.id)}${editAction('status','Update progress',s.id,'pm-primary')}</div></div>
    <div class="pm-detail"><article>
    ${eyebrow('Feature · ' + s.priority + ' priority')}<h1>${esc(f.name)}</h1><p>${esc(f.outcome)}</p>
    <div class="oi-context" data-insight="${esc(s.id)}" hidden></div>
    ${tracks(s)}<h3>For ${esc(f.audience)}</h3><p>${esc(s.scope)}</p>
    ${s.deferred ? `<h3>Later</h3><p>${esc(s.deferred)}</p>` : ''}
    ${s.dependencies.length ? `<h3>Dependencies</h3><p>${esc(dependencyNames(s))}</p>` : ''}
    <h3>Success measure</h3><p>${esc(s.metric || 'No measure defined yet.')}</p>
    ${s.evidence ? `<h3>Observation</h3><p>${esc(s.evidence)}</p>` : ''}
    ${siblings.length ? `<h3>Also in</h3>${siblings.map(t => button('feature',release(t).name,t.id,'pm-link')).join('')}` : ''}
    </article><div>
    <article><div class="pm-row"><h2>Stories &amp; acceptance</h2>${editAction('story','+ Add story',s.id,'pm-link')}</div>
    ${s.stories.map(story => `<section class="pm-story"><div class="pm-row"><b>${esc(story.title)}</b>${editAction('story','Edit',story.id,'pm-link')}</div>
      ${story.checks.map(reqById).map(r => `<button data-act="criterion" data-id="${esc(r.id)}"><span>${esc(r.title)}</span>${badge(testState(r))}</button>`).join('') || '<p>No criteria linked.</p>'}</section>`).join('') || '<p>Add a story to describe the behavior a user should see.</p>'}
    <div class="pm-row pm-actions">${button('quality','Quality Engineer',s.id,'pm-primary')}${button('handoff','Build handoff',s.id)}${button('qa','QA handoff',s.id)}${button('validate','Validate')}${button('agents','Agent activity',s.id,'pm-link')}</div></article>
    <article><h2>Architecture &amp; code</h2>
    ${s.paths?.length ? `<p>Linked repository paths</p>${s.paths.map(p => `<code>${esc(p)}</code>`).join('')}` : ''}
    <p>${graph.meta.blueprint ? 'Blueprint · planned components and paths' : 'Components and implementation files'}</p>
    ${targets.map(t => button('target',targetName(t) + ' ↗',t,'pm-target')).join('') || '<p>No linked components. Choose a target when adding criteria.</p>'}
    ${paths.filter(p => !s.paths?.includes(p)).map(p => `<code>${esc(p)}</code>`).join('')}
    ${button('github','GitHub activity','','pm-link')}</article></div></div>`;
}
function renderProduct() {
  if (productView.hidden) return;
  const s = product?.slices.find(t => t.id === selected);
  find('pm-overview').setAttribute('aria-pressed',!['list','releases',agentsPage,intelligencePage,qualityPage].includes(selected));
  find('pm-releases').setAttribute('aria-pressed',selected === 'releases');
  find('pm-features').setAttribute('aria-pressed',selected === 'list');
  find('pm-agents')?.setAttribute('aria-pressed',selected === agentsPage);
  find('pm-intelligence')?.setAttribute('aria-pressed',selected === intelligencePage || selected === qualityPage);
  if (selected === qualityPage) return;
  if (selected === intelligencePage) return mountIntelligence();
  if (selected === agentsPage) return mountFleet();
  productView.innerHTML = `<div class="pm-wrap">${loadError ? `<p role="alert">${esc(loadError)}</p>` :
    !product ? '<p>Opening product map…</p>' : s ? detail(s) : selected === 'list' ? listFeatures() : selected === 'releases' ? listReleases() : overview()}</div>`;
  if (find('pm-intelligence')) paintSignals();
  if (find('pm-filter')) find('pm-filter').onchange = e => { filter = e.target.value; renderProduct(); };
}
function refreshProgress() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    const left = productView.querySelector('.pm-scroll')?.scrollLeft;
    renderProduct();
    if (left && productView.querySelector('.pm-scroll')) productView.querySelector('.pm-scroll').scrollLeft = left;
  });
}
function showProduct(id='') {
  selected = id;
  window.EverspecTour?.end();
  map.closeMenus();
  document.body.classList.add('product-open');
  productView.hidden = false;
  renderProduct();
  productView.scrollTop = 0;
}
function architecture(target) {
  productView.hidden = true;
  document.body.classList.remove('product-open');
  window.dispatchEvent(new Event('resize'));
  if (target) { map.reveal(target); map.select(target); }
  else map.refreshPanel();
}
// Coverage can open a component from either workspace.
document.addEventListener('click',event => {
  if (!productView.hidden && event.target.closest('#rq-read [data-card]')) architecture();
},true);
back.onclick = find('pm-overview').onclick = () => showProduct();
find('pm-releases').onclick = () => showProduct('releases');
find('pm-features').onclick = () => { filter=''; showProduct('list'); };
find('pm-architecture').onclick = () => architecture();
productView.onkeydown = e => e.stopPropagation();
productView.hidden = true;
if (!server.demo && !location.hash && !document.querySelector('dialog[open]')) showProduct();
function syncProduct(data) {
  ({ product, revision, releaseTypes } = data);
  const changed = JSON.stringify(requirements.map(r => r.id)) !== JSON.stringify(data.items.map(r => r.id));
  requirements.splice(0,requirements.length,...data.items);
  window.dispatchEvent(new Event('everspec-criteria'));
  if (changed) { prepared = false; rows.clear(); }
  if (data.lastRun) {
    for (const row of data.lastRun.items || []) {
      if (row.digest && row.digest === reqById(row.id)?.digest && ['passed','failed','review'].includes(row.state))
        validation.set(row.id,row.state);
    }
    if (validation.size) checkedAt = data.lastRun.at;
  }
  renderProduct();
}
const productReady = api('product').then(syncProduct).catch(err => {
  loadError = err.message;
  renderProduct();
});
map.on('beforeReload', event => { if (editor.open) event.defer = true; });
map.addPanelSection('item', id => {
  const scopes = product?.slices.filter(s => targetsOf(s).includes(id) || pathsOf(s).some(p => 'f:' + p === id));
  if (!scopes?.length) return;
  return { top:true, html:`<div class="sec"><h3>Product impact</h3>${scopes.map(s =>
    `<button class="rq-card" data-pm="${s.id}">${esc(feature(s).name)} · ${esc(release(s).name)}</button>`).join('')}</div>`,
    bind:root => root.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => showProduct(b.dataset.pm)) };
});
const uid = () => crypto.randomUUID();
const options = (rows,current) => rows.map(r => `<option value="${esc(r.id)}" ${r.id === current ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
const select = (label,key,values,current) => `<label>${esc(label)}<select name="${key}">${options(values.map(id => ({id,name:levels[id] || id})),current)}</select></label>`;
const field = (label,key,value='',hint='',required=true,long=false) => `<label>${esc(label)}${long ?
  `<textarea rows="2" maxlength="500" name="${key}" placeholder="${esc(hint)}" ${required ? 'required' : ''}>${esc(value)}</textarea>` :
  `<input name="${key}" maxlength="100" value="${esc(value)}" placeholder="${esc(hint)}" ${required ? 'required' : ''}>`}</label>`;
function form(title,body,submit,handler) {
  editor.innerHTML = `<form><h2 id="pm-title">${esc(title)}</h2>${body}<p role="alert"></p>
    <div class="pm-row pm-bottom">${button('cancel','Cancel')}<button class="pm-primary">${esc(submit)}</button></div></form>`;
  const form = editor.querySelector('form');
  form.querySelector('[data-act=cancel]').onclick = () => editor.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const values = new FormData(form);
    const submit = form.querySelector('.pm-primary');
    submit.disabled = true;
    try {
      const get = name => (values.get(name) || '').trim().replace(/\s+/g,' ');
      await handler(get,values);
    } catch (err) { form.querySelector('[role=alert]').textContent = err.message; }
    finally { submit.disabled = false; }
  };
  if (!editor.open) editor.showModal();
  editor.scrollTop = 0;
  form.querySelector('input,textarea,select')?.focus({preventScroll:true});
  return form;
}
async function persist(draft,id=selected,additions=[]) {
  if (active) throw Error('Wait for validation to finish before saving.');
  const data = await api('saveProduct',{ revision, product:draft, additions });
  syncProduct(data);
  refreshIntelligence(true);
  editor.close();
  showProduct(id);
}
function editRelease(id) {
  const draft = structuredClone(product);
  const r = draft.releases.find(r => r.id === id);
  form(r ? 'Edit release' : 'Add release',field('Release name','name',r?.name) +
    select('Release type','type',releaseTypes,r?.type || 'General') +
    field('Release goal','goal',r?.goal,'What should change when this ships?',false,true),'Save release',get => {
    const value = { name:get('name'),type:get('type'),goal:get('goal') };
    if (r) Object.assign(r,value);
    else draft.releases.push({ id:uid(), ...value });
    return persist(draft,selected);
  });
}
function progress(s) {
  const draft = structuredClone(product);
  const target = draft.slices.find(t => t.id === s.id);
  form('Update progress',`<p>${esc(feature(s).name)} · ${esc(release(s).name)}</p>
    ${select('Implementation','delivery',['planned','building','built','blocked'],s.delivery)}
    <p>Validation ${badge(testsFor(s))} comes from linked checks.</p>
    ${field('Success measure','metric',s.metric,'What would count as success?',false,true)}
    ${select('Outcome','result',['unknown','met','missed','review'],s.result)}
    ${field('Observation or evidence','evidence',s.evidence,'Record the date, measurement and source.',false,true)}`,
    'Save progress',get => {
      for (const k of ['delivery','result','metric','evidence']) target[k] = get(k);
      return persist(draft);
    });
}
function checkList(key, rows, current) {
  return rows.map(r => `<label class="pm-check"><input type="checkbox" name="${key}" value="${esc(r.id)}" ${current.includes(r.id) ? 'checked' : ''}>${esc(r.name)}</label>`).join('');
}
function storyFields(story,proposal='') {
  const targets = graph.nodes.map(n => ({id:'n:' + n.id,name:n.label})).concat(
    (graph.infrastructure?.resources || []).map(r => ({id:r.id,name:r.name})));
  const planned = graph.meta.blueprint ? targets.filter(t => ['n:feature','n:tests'].includes(t.id)).map(t => t.id) : [];
  return field('User story','story',story.title,'',true,true) +
    (requirements.length ? `<details ${story.checks.length ? 'open' : ''}><summary>Link existing criteria (${requirements.length})</summary>
      ${checkList('linked',requirements.map(r => ({id:r.id,name:r.title})),story.checks)}</details>` : '') +
    `<label>${proposal ? 'Proposed acceptance criteria' : 'Add acceptance criteria'}<textarea rows="3" name="criteria" maxlength="8000" placeholder="One observable behavior per line">${esc(proposal)}</textarea></label>
    <p>One criterion per line. Each becomes a separate check in Validate.</p>
    <details><summary>Architecture for new criteria · ${planned.length} suggested</summary>${checkList('targets',targets,planned)}</details>`;
}
function readStory(id,get,values) {
  const targets = values.getAll('targets');
  const additions = [...new Set(values.get('criteria').split('\n').map(line => line.trim().replace(/^[-*] /,'')).filter(Boolean))]
    .map(title => ({ id:'P-' + uid(), title, targets }));
  const checks = [...values.getAll('linked'),...additions.map(r => r.id)];
  return { story:{ id, title:get('story'), checks }, additions };
}
function editStory(s,id) {
  const story = s.stories.find(story => story.id === id);
  form(story ? 'Edit story' : 'Add story',storyFields(story || {title:'',checks:[]}), 'Save story', (get,values) => {
    const draft = structuredClone(product), target = draft.slices.find(t => t.id === s.id);
    const input = readStory(story?.id || uid(),get,values);
    if (story) Object.assign(target.stories.find(item => item.id === id),input.story);
    else target.stories.push(input.story);
    if (target.delivery === 'built' && JSON.stringify(s.stories) !== JSON.stringify(target.stories)) target.delivery = 'building';
    return persist(draft,s.id,input.additions);
  });
}
function suggest() {
  const used = new Set(product.slices.flatMap(s => links(s).map(r => r.id)));
  const unassigned = requirements.filter(r => !used.has(r.id));
  form('Start from existing requirements',`<p>Choose the behaviors that belong together. You’ll review the feature before saving.</p>
    ${checkList('suggestions',unassigned.map(r => ({ id:r.id, name:r.title })),[])}`, 'Draft feature', (_,values) => {
      const ids = values.getAll('suggestions');
      if (!ids.length) throw Error('Select at least one criterion.');
      editFeature('',null,ids);
    });
}
function editFeature(releaseId,existing,suggestions=[]) {
  const draft = structuredClone(product);
  const original = existing && feature(existing);
  const s = existing ? draft.slices.find(t => t.id === existing.id) : {
    id:uid(), priority:'Normal', release:releaseId || product.releases[0].id, dependencies:[],
    delivery:'planned', result:'unknown', metric:'', evidence:'', deferred:'', stories:[] };
  const seed = reqById(suggestions[0])?.title || '';
  if (seed) s.scope = seed;
  let f = original ? draft.features.find(item => item.id === original.id) : { id:uid(), name:seed.slice(0,100) };
  let previousReview;
  const start = () => {
    const choose = !existing && product.features.length ? `<label>Feature<select name="reuse"><option value="">Create a new feature</option>${options(product.features,f.id)}</select></label>` : '';
    const first = form(existing ? 'Edit feature' : 'Add feature',`
      <label>Release<select name="release">${options(product.releases,s.release)}</select></label>${choose}
      ${field('What do you want to build?','name',f.name,'Feature name')}
      ${field('Who is it for?','audience',f.audience,'People who will use it',true,true)}
      ${field('What outcome do you want?','outcome',f.outcome,'What changes for them?',true,true)}
      ${field('What belongs in this release?','scope',s.scope,'Describe the behavior or change to deliver.',true,true)}
      <p>Feature name, audience and outcome apply across releases. Scope and progress belong to this release.</p>`,
    'Review scope', get => {
      s.release = get('release');
      const reuse = draft.features.find(t => t.id === get('reuse'));
      if (!existing) f = reuse || { id:uid() };
      if (draft.slices.some(t => t.id !== s.id && t.feature === f.id && t.release === s.release))
        throw Error('This feature is already in that release. Edit it or choose another release.');
      Object.assign(f,{ name:get('name'),audience:get('audience'),outcome:get('outcome') });
      s.feature = f.id;
      s.scope = get('scope');
      if (!s.scope || !f.name || !f.outcome || !f.audience) throw Error('Complete the four questions first.');
      review();
    });
    if (choose) {
      first.elements.reuse.onchange = () => {
        const item = product.features.find(t => t.id === first.elements.reuse.value);
        for (const key of ['name','outcome','audience']) {
          first.elements[key].value = item?.[key] || '';
          first.elements[key].readOnly = !!item;
        }
      };
      if (first.elements.reuse.value) first.elements.reuse.onchange();
    }
  };
  const review = () => {
    const peers = product.features.filter(item => item.id !== f.id);
    const story = { id:uid(), title:`${f.audience} · ${s.scope}`.slice(0,500), checks:suggestions };
    const panel = form('Review scope',`
      <div class="pm-row"><b>${esc(f.name)}</b>${button('back','‹ Back','','pm-link')}</div>
      <p>${esc(release(s).name)} · ${esc(release(s).type)} · ${esc(s.scope)}</p>
      ${existing ? '' : `<p>Local draft from your answers. Refine the story and checks before saving.</p>${storyFields(story,seed ? '' : s.scope)}`}
      ${field('Success measure','metric',s.metric,'How will you know it worked?',false,true)}
      ${field('Deferred scope','deferred',s.deferred,'What can wait?',false,true)}
      ${select('Priority','priority',['High','Normal','Low'],s.priority)}
      ${peers.length ? `<details><summary>Feature dependencies</summary>${checkList('depends',peers,s.dependencies)}</details>` : ''}
      <details><summary>Repository paths (${s.paths?.length || 0})</summary>
        <label>One file or directory per line<textarea rows="3" name="paths" placeholder="src/market">${esc(s.paths?.join('\n'))}</textarea></label>
        <p>Matching files in GitHub diffs will link back to this feature.</p></details>
      <p>${existing ? 'Changing scope reopens completed work. Changing audience, outcome or success measure resets the affected outcome assessments.' :
        'Saving updates the map. Review the build handoff separately before sharing it with an agent.'}</p>`,
      'Save feature', (get,values) => {
        const next = structuredClone(draft);
        const scope = next.slices.find(t => t.id === s.id) || structuredClone(s);
        scope.metric = get('metric');
        scope.deferred = get('deferred');
        scope.priority = get('priority');
        scope.dependencies = values.getAll('depends');
        scope.paths = values.get('paths').split('\n').map(p => p.trim()).filter(Boolean);
        if (existing) {
          const changed = existing.scope !== scope.scope || existing.release !== scope.release;
          if (changed && scope.delivery === 'built') scope.delivery = 'building';
          if (changed || existing.metric !== scope.metric) scope.result = 'unknown';
          if (original.outcome !== f.outcome || original.audience !== f.audience) {
            for (const t of next.slices) if (t.feature === f.id) t.result = 'unknown';
          }
        }
        let additions = [];
        if (!existing) {
          const input = readStory(story.id,get,values);
          scope.stories.push(input.story);
          additions = input.additions;
          if (!next.features.some(item => item.id === f.id)) next.features.push(f);
          next.slices.push(scope);
        }
        return persist(next,'',additions);
      });
    if (previousReview) for (const input of panel.elements) {
      if (!input.name) continue;
      if (input.type === 'checkbox') input.checked = previousReview.getAll(input.name).includes(input.value);
      else if (previousReview.has(input.name)) input.value = previousReview.get(input.name);
    }
    panel.querySelector('[data-act=back]').onclick = () => {
      previousReview = new FormData(panel);
      for (const key of ['story','criteria']) if (panel.elements[key]?.defaultValue === previousReview.get(key)) previousReview.delete(key);
      start();
    };
  };
  start();
}
function featureSpec(s) {
  const f = feature(s);
  const spec = [`# ${f.name}`,`Product: ${graph.project.name} — ${product.vision}`,`Release: ${release(s).name} (${release(s).type})`,release(s).goal && `Release goal: ${release(s).goal}`,
    `Audience: ${f.audience}`,`Outcome: ${f.outcome}`,`Scope: ${s.scope}`,s.deferred && `Out of scope: ${s.deferred}`,
    s.metric && `Success measure: ${s.metric}`,s.dependencies.length && `Dependencies: ${dependencyNames(s)}`,
    ...s.stories.flatMap(story => ['## ' + story.title,...story.checks.map(reqById).map(r => `- ${r.id} ${r.title}`)]),
    ...targetsOf(s).map(t => 'Component: ' + targetName(t)),...pathsOf(s).map(p => 'Mapped path: ' + p),
    'Verify each criterion and report gaps. Treat the outcome measure separately from automated checks.'].filter(Boolean).join('\n');
  return spec;
}
function handoff(s,role) {
  map.prepareHandoff(featureSpec(s),role,message => map.toast(message));
  trackHandoff(s);
}
// Use the existing review console for both scoped and whole-project builds.
// Preserve any edited tab draft and any in-flight build or handoff.
const buildButton = find('btn-build'), openBuild = buildButton.onclick;
let lastSpec = server.spec;
buildButton.onclick = async event => {
  event.stopPropagation();
  await productReady;
  if (server.demo || !product?.slices.length) return openBuild(event);
  const review = spec => {
    if (editor.open) editor.close();
    openBuild(event);
    const input = find('es-build-spec');
    if (!input || find('es-build-review').hidden || input.disabled) return;
    if (input.value !== lastSpec && !confirm('Replace the edited Build draft in this tab with the selected scope?')) return;
    lastSpec = input.value = spec;
    input.dispatchEvent(new Event('input'));
    find('es-build-guide').textContent = 'Review the selected scope. Edits here apply only to this tab.';
  };
  const current = !productView.hidden && product.slices.find(t => t.id === selected);
  if (current) return review(featureSpec(current));
  const populated = product.releases.filter(r => product.slices.some(t => t.release === r.id));
  form('Choose what to build',`<label>Build scope<select name="release">
    ${options(populated,selected === 'list' ? filter : '')}<option value="">Original project spec</option></select></label>
    <p>Choose a release to include its features, stories and criteria. Open a feature to build it individually.</p>`,
  'Review build',get => {
    const id = get('release');
    review(id ? product.slices.filter(s => s.release === id).sort(byPriority).map(featureSpec).join('\n\n') : server.spec);
  });
};
productView.onclick = event => {
  const control = event.target.closest('[data-act]');
  if (!control) return;
  const { act,id } = control.dataset;
  const s = product.slices.find(t => t.id === selected);
  switch (act) {
    case 'overview': return showProduct();
    case 'focus': filter = id; return showProduct('list');
    case 'feature': return showProduct(id);
    case 'release': return editRelease(id);
    case 'vision': return form('Edit vision',field('Product vision','vision',product.vision,'',true,true),'Save vision',
      get => persist({ ...product, vision:get('vision') }));
    case 'add': return editFeature(id);
    case 'suggest': return suggest();
    case 'edit': return editFeature(s.release,s);
    case 'status': return progress(s);
    case 'story': return editStory(s,id);
    case 'handoff': return handoff(s,'build');
    case 'qa': return handoff(s,'qa');
    case 'quality': return openQuality(id);
    case 'agents': return openFleet(id);
    case 'intelligence': return openIntelligence(id);
    case 'validate': return open(false);
    case 'github': return open(true);
    case 'target': return architecture(id);
    case 'criterion': {
      find('btn-coverage').click();
      const search = find('rq-search');
      if (search) { search.value = id; search.dispatchEvent(new Event('input')); }
    }
  }
};
