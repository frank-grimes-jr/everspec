// A feature can ship more than once. Every selection and row refers to its release slice.
const roadmap = (() => {
  const defaults = { query:'', status:'', attention:false, sort:'priority', reverse:false };
  const statuses = { High:'High priority',failed:'Failed validation',blocked:'Blocked',unknown:'Unmeasured',
    dependencies:'Incomplete dependencies',review:'Needs review' };
  let filters = {...defaults}, inspected = '', tracing = false;
  const temporary = new Map();
  const list = () => selected==='list' || selected===mapListPage;
  const current = () => !productView.hidden && find('rm-inspector') && product.slices.find(s=>s.id===inspected);
  const state = () => ({...filters,release:filter,mode:list()?'list':'map'});
  function restore(view) {
    temporary.clear();
    const {query,status,attention,sort,reverse} = view;
    filters = {query,status,attention,sort,reverse};
    filter = product?.releases.some(r=>r.id===view.release) ? view.release : '';
  }
  function focus(id,attention=false) {
    temporary.clear();
    filters = {...defaults,attention};
    filter = id;
    tracing = false;
    inspected = '';
    showProduct('list');
    productView.scrollTop = 0;
  }
  function close() {
    const old = inspected;
    inspected = '';
    tracing = false;
    renderProduct();
    productView.querySelector('[data-inspect="'+old+'"]')?.focus({preventScroll:true});
  }
  function inspect(id) {
    inspected = id;
    renderProduct();
    find('rm-inspector').scrollTop = 0;
    find('rm-close').focus({preventScroll:true});
  }
  function upstream(s) {
    return s.dependencies.flatMap(id=>{
      const candidates = product.slices.filter(t=>t.feature===id);
      const same = candidates.find(t=>t.release===s.release);
      return same ? [same] : candidates;
    });
  }
  const downstream = s => product.slices.filter(t=>t.dependencies.includes(s.feature) && upstream(t).includes(s));
  function inspector(s) {
    const related = (title,rows) => !rows.length ? '' : `<section><b>${title}</b>${rows.map(t=>
      `<button data-inspect="${t.id}">${esc(feature(t).name)} · ${esc(release(t).name)} ${badge(stateFor(t))}</button>`).join('')}</section>`;
    return `<aside id="rm-inspector" aria-label="Feature details">
      <div class="rm-head pm-row"><button id="rm-close" aria-label="Close feature details">✕</button>
      <button data-rm="trace" aria-pressed="${tracing}">Dependencies</button>${button('feature','Full page ↗',s.id,'pm-link')}</div>
      <div id="rm-grip" role="separator" tabindex="0" aria-label="Resize feature details" aria-orientation="vertical"></div>
      ${tracing ? `<article class="rm-related">${related('Depends on',upstream(s)) || '<small>No upstream dependencies</small>'}
        ${related('Required by',downstream(s)) || '<small>No downstream dependencies</small>'}</article>` : ''}
      ${detail(s)}</aside>`;
  }
  function html() {
    const {releases,slices} = product;
    const used = new Set(slices.flatMap(s=>links(s).map(r=>r.id)));
    const remaining = requirements.filter(r=>!used.has(r.id)).length;
    const tree = selected===mapTreePage;
    const mode = tree ? 'Tree' : list() ? 'List' : 'Map';
    const first=!slices.length && !server.demo && !tree && releases.length===1;
    return `<div id="rm-root">
      <div class="pm-row rm-title"><h1>${selected==='list'?'Features':'Product map'}</h1>
        <div class="ws-modes" role="group" aria-label="Product map view">${['Map','List','Tree'].map(m=>
          `<button data-rm="${m}" aria-pressed="${mode===m}">${m}</button>`).join('')}</div></div>
      <div class="pm-row rm-meta"><details class="pm-root"><summary>${releases.length} ${releases.length===1?'release':'releases'} · ${slices.length} ${slices.length===1?'feature':'features'} · Product vision</summary>
      <p>${esc(product.vision || 'Describe the change you want to make for your users.')}</p>${editAction('vision','Edit vision','','pm-link')}</details>
      <div class="pm-row">${editAction('release','+ Add release')}${first?'':editAction('add','+ Add feature',tree?'':filter,'pm-primary')}</div></div>
      ${first?`<section class="rm-start pm-branch"><div class="pm-release">
        <small>${esc(releases[0].name)} · ${esc(releases[0].type)} · No features yet</small>
        <h2>Plan your first feature</h2>
        ${product.vision?'<p>'+esc(product.vision)+'</p>':''}
        <p>${remaining?('Choose from '+remaining+(remaining===1?' imported check':' imported checks')+' to describe one feature.'):
        'Describe one thing someone should be able to do and how you will check it.'} Review the draft before saving.</p>
        ${editAction(remaining?'suggest':'add',remaining?'Choose checks and draft feature':'Draft first feature',releases[0].id,'pm-primary')}
      </div></section>`:remaining?editAction('suggest',remaining+(remaining===1?' unassigned criterion':' unassigned criteria'),'','pm-link'):''}
      <div class="oi-context" data-insight="" hidden></div>
      ${first?'':tree ? productTree() : filteredViews()}
      ${first?'':`<p class="pm-foot">Complete means built, validated and outcome met.${checkedAt?' Last local validation '+esc(new Date(checkedAt).toLocaleString())+'.':''}</p>`}
    </div>`;
  }
  function filteredViews() {
    const {releases,slices} = product;
    const chosen = slices.find(s=>s.id===inspected);
    const issues = new Set(pendingIdeas().map(c=>c.slice));
    const states = new Map(slices.map(s=>[s,stateFor(s)]));
    const risk = s=>needsAttention(states.get(s));
    const query = filters.query.trim().toLowerCase();
    const matches = s=>!query || [feature(s).name,release(s).name].some(t=>t.toLowerCase().includes(query));
    const eligible = s=>!filter || s.release===filter;
    const status = s=>{
      switch (filters.status) {
        case 'High': return s.priority==='High';
        case 'failed': return testsFor(s)==='failed';
        case 'blocked': return s.delivery==='blocked';
        case 'review': return stateFor(s)==='review' || issues.has(s.id);
        case 'unknown': return s.result==='unknown';
        case 'dependencies': return upstream(s).some(t=>states.get(t)!=='complete');
        default: return true;
      }
    };
    const candidates = slices.filter(s=>eligible(s) && matches(s) && status(s));
    const flagged = candidates.filter(risk);
    const visible = filters.attention ? flagged : candidates;
    const focused = releases.find(r=>r.id===filter);
    const narrow = query || filters.attention || filters.status;
    const all = new Map(releases.map(r=>[r.id,slices.filter(s=>s.release===r.id)]));
    const done = rows=>rows.filter(s=>states.get(s)==='complete').length;
    const automatic = releases.find(r=>all.get(r.id).length===0 || done(all.get(r.id))<all.get(r.id).length);
    const before = tracing && chosen ? upstream(chosen) : [];
    const after = tracing && chosen ? downstream(chosen) : [];
    const isOpen = r=>{
      if (narrow || filter || tracing) return temporary.get(r.id) ??
        (!!narrow || !!filter || [...before,...after,chosen].some(s=>s?.release===r.id));
      return workspace.prefs.expanded.find(v=>v.id===r.id)?.open ?? (releases.length===1 || automatic===r);
    };
    const row = s=>{
      const side = before.includes(s) ? '← Depends on' : after.includes(s) ? 'Required by →' : '';
      const name = feature(s).name;
      return `<button data-inspect="${s.id}" aria-pressed="${chosen===s}" class="pm-card rm-item ${tone(states.get(s))} ${tracing && chosen && chosen!==s && !side?'rm-dim':''}">
        <span><b>${esc(name)}</b> ${agentLabel('scope',s.id)} ${s.priority==='High'?'<small>↑ High</small>':''}
        ${issues.has(s.id)?'<small class="rm-idea">Suggestion</small>':''}${side?`<small class="rm-side">${side}</small>`:''}</span>
        ${list()?`<small>${esc(release(s).name)}</small>`:''}
        <span class="rm-evidence">${badge(s.delivery)}${badge(testsFor(s))}${badge(s.result)}</span>
        ${badge(states.get(s))}<span aria-hidden="true">›</span></button>`;
    };
    const group = (r,index)=>{
      const rows = all.get(r.id);
      const shown = visible.filter(s=>s.release===r.id).sort((a,b)=>Number(risk(b))-Number(risk(a)) || byPriority(a,b));
      if ((filter && r.id!==filter) || (!shown.length && narrow && (filters.status || filters.attention || !r.name.toLowerCase().includes(query)))) return '';
      const count = done(rows), risks = rows.filter(risk).length;
      const open = isOpen(r);
      return `<section class="rm-release pm-branch"><div class="pm-release">
        <button class="rm-toggle" data-expand="${r.id}" aria-expanded="${open}">
          <span aria-hidden="true">${open?'⌄':'›'}</span><small>R${String(index+1).padStart(2,'0')}</small>
          <b>${esc(r.name)} ${agentLabel('release',r.id)}</b><small class="rm-type">${esc(r.type)}</small>
          <small>${rows.length?count+'/'+rows.length+' complete':'No features yet'}</small><progress value="${count}" max="${rows.length||1}"></progress>
          ${risks?`<span class="rm-risk" title="Needs attention">! ${risks}</span>`:''}</button>
        </div><div class="rm-children" ${open?'':'hidden'}>
        ${r.goal?`<p>${esc(r.goal)}</p>`:''}${shown.map(row).join('')}
        <div class="pm-row">${editAction('add','+ Add feature',r.id,'pm-link')}
        ${button('focus','Release details',r.id,'pm-link')}${button('release-agents','Agents',r.id,'pm-link')}${editAction('release','Edit release',r.id,'pm-link')}</div></div></section>`;
    };
    const {sort,reverse} = filters;
    const compare = (a,b)=>({priority:()=>byPriority(a,b),name:()=>feature(a).name.localeCompare(feature(b).name),
      state:()=>levels[states.get(a)].localeCompare(levels[states.get(b)]),release:()=>release(a).name.localeCompare(release(b).name)})[sort]() * (reverse?-1:1);
    const groups = list() ? visible.sort(compare).map(row).join('') : releases.map(group).join('');
    return `<div class="${chosen?'rm-split':''}"><div class="rm-main">
      <div class="ws-filters">
        <input id="rm-query" type="search" maxlength="100" placeholder="Filter releases or features  /" aria-label="Filter releases or features" value="${esc(filters.query)}">
        <select id="pm-filter" aria-label="Filter by release"><option value="">All releases</option>${options(releases,filter)}</select>
        <select id="rm-status" aria-label="Filter features"><option value="">All features</option>${options(Object.entries(statuses).map(([id,name])=>({id,name})),filters.status)}</select>
        <button data-rm="attention" aria-pressed="${filters.attention}">Needs attention <b>${flagged.length}</b></button></div>
      <div class="pm-row rm-views"><div class="pm-row">
        ${workspace.prefs.views.length?`<select id="rm-views" aria-label="Saved views"><option value="">Saved views</option>${options(workspace.prefs.views.map((v,i)=>({id:String(i),name:v.name})))}</select>`:''}
        <button class="pm-link" data-rm="save">Save view</button>
        ${workspace.prefs.views.length?'<button class="pm-link" data-rm="manage">Manage</button>':''}
        ${filter||narrow?'<button class="pm-link" data-rm="reset">Clear filters</button>':''}</div>
        ${list()?`<div class="pm-row"><select id="rm-sort" aria-label="Sort features">${options(['priority','name','release','state'].map(id=>({id,name:'Sort by '+id})),sort)}</select>
        <button data-rm="reverse" aria-label="Reverse sort">${reverse?'↓':'↑'}</button></div>`:
        `<button class="pm-link" data-rm="fold">${releases.some(r=>(!filter || r.id===filter) && isOpen(r))?'Collapse all':'Expand all'}</button>`}</div>
      ${list() && focused?`<article class="pm-entry">${eyebrow(focused.type)}<h2>${esc(focused.name)}</h2><p>${esc(focused.goal)}</p>${rollup(all.get(filter))}</article>`:''}
      <div class="${list()?'rm-list':'rm-map'}">${groups || '<p>No matching features. Try clearing the filters.</p>'}</div>
      </div>${chosen ? inspector(chosen) : ''}</div>`;
  }
  function bind() {
    const root = find('rm-root');
    const update = () => { temporary.clear(); inspected = ''; tracing = false; renderProduct(); productView.scrollTop = 0; };
    const expand = (releases,open)=>{
      if (filter || filters.query.trim() || filters.attention || filters.status || tracing) {
        for (const id of releases) temporary.set(id,open);
      } else {
        workspace.prefs.expanded = workspace.prefs.expanded.filter(v=>!releases.includes(v.id)).concat(releases.map(id=>({id,open})));
        workspace.save();
      }
      renderProduct();
    };
    root.oninput = e=>{
      if (e.target.id==='rm-query') { filters.query = e.target.value; update(); }
    };
    root.onchange = e=>{
      const value = e.target.value;
      switch (e.target.id) {
        case 'rm-views':
          if (!value) return;
          const view = workspace.prefs.views[Number(value)];
          restore(view); inspected = ''; tracing = false;
          showProduct(view.mode==='list'?(selected==='list'?'list':mapListPage):''); break;
        case 'pm-filter': filter = value; update(); break;
        case 'rm-status': filters.status = value; update(); break;
        case 'rm-sort': filters.sort = value; update(); break;
      }
    };
    root.onclick = event=>{
      const b = event.target.closest('button');
      if (!b) return;
      if (b.dataset.inspect) return inspect(b.dataset.inspect);
      if (b.id==='rm-close') return close();
      if (b.dataset.expand) {
        const id = b.dataset.expand;
        const open = b.getAttribute('aria-expanded')!=='true';
        return expand([id],open);
      }
      switch (b.dataset.rm) {
        case 'Map': case 'List': case 'Tree':
          if (b.getAttribute('aria-pressed')==='true') return;
          showProduct({Map:'', List:mapListPage, Tree:mapTreePage}[b.dataset.rm]);
          productView.scrollTop = 0;
          break;
        case 'attention': filters.attention = !filters.attention; update(); break;
        case 'trace': temporary.clear(); tracing = !tracing; renderProduct(); break;
        case 'reverse': filters.reverse = !filters.reverse; renderProduct(); break;
        case 'reset': filters = {...defaults}; filter = ''; update(); break;
        case 'fold':
          return expand(product.releases.map(r=>r.id),b.textContent==='Expand all');
        case 'save': case 'manage': editViews(b.dataset.rm==='save'); break;
      }
    };
    const grip = find('rm-grip');
    if (!grip) return;
    const resize = width=>{
      const size = Math.round(Math.max(340, Math.min(width,root.clientWidth*.62)));
      productView.style.setProperty('--rm-width',size+'px');
      grip.setAttribute('aria-valuenow',size);
    };
    grip.onpointerdown = e=>{ grip.setPointerCapture(e.pointerId); e.preventDefault(); };
    grip.onpointermove = e=>{ if (grip.hasPointerCapture(e.pointerId)) resize(root.getBoundingClientRect().right-e.clientX); };
    grip.onkeydown = e=>{
      if (['ArrowLeft','ArrowRight'].includes(e.key)) resize(find('rm-inspector').clientWidth+(e.key==='ArrowLeft'?24:-24));
    };
  }
  function editViews(create) {
    const {views} = workspace.prefs;
    form(create?'Save current view':'Remove saved view',create ? field('View name','name') :
      `<label>Saved view<select name="index">${options(views.map((v,i)=>({id:String(i),name:v.name})))}</select></label>`,
      create?'Save':'Remove',async get=>{
        const name = get('name');
        if (create && views.some(v=>v.name===name)) throw Error('Choose a different view name.');
        workspace.prefs.views = create ? [...views,{name,...state()}] : views.filter((_,i)=>i!==Number(get('index')));
        try { await workspace.save(); }
        catch (err) { workspace.prefs.views = views; throw err; }
        editor.close(); renderProduct();
      });
  }
  function snapshot() {
    return {...state(),inspected,tracing,expanded:[...temporary]};
  }
  function resume(saved) {
    restore(saved);
    inspected=product.slices.some(s=>s.id===saved.inspected)?saved.inspected:'';
    tracing=!!inspected && saved.tracing;
    for (const [id,open] of saved.expanded) temporary.set(id,open);
  }
  return {html,bind,focus,close,current,state,restore,snapshot,resume};
})();
