// Components and resources share an impact index. Keep explicit links separate
// from nearby components so a dependency never becomes acceptance evidence.
const components = (() => {
  const resources = graph.infrastructure?.resources || [];
  const files = new Map(graph.files.map(f=>[f.p,'n:'+f.n]));
  const layers = {ui:'Entry points',client:'Entry points',cli:'Entry points',api:'Entry points',frontend:'Entry points',
    feature:'Features',service:'Services',worker:'Services',backend:'Services',queue:'Services',app:'Services',
    data:'Data',database:'Data',storage:'Data',integration:'Integrations',external:'Integrations',infra:'Infrastructure',
    test:'Quality',config:'Configuration',lib:'Libraries',library:'Libraries',shared:'Libraries'};
  const items = graph.nodes.map(n=>{
    const stage = graph.meta.workflow && graph.nodes.find(p=>p.id===(n.parent || n.id));
    return {...n,id:'n:'+n.id,group:stage?.label || layers[n.kind] || 'Other components'};
  });
  const inventory = resources.map(r=>({...r,label:r.name,group:r.type,kind:r.tool,resource:true,
    paths:[r.path+(r.line?':'+r.line:'')],summary:r.type+' · '+r.tool+(r.documented?' · Documented':'')}));
  const index = new Map([...items,...inventory].map(n=>[n.id,n]));
  // A linked folder may span many components. Index it once instead of scanning
  // the entire repository for each path on every filter change.
  const owners = new Map();
  function register(path,id) {
    if (!index.has(id)) return;
    if (!owners.has(path)) owners.set(path,new Set());
    owners.get(path).add(id);
  }
  for (const [path,id] of files) {
    register(path,id);
    for (let slash=path.indexOf('/');slash>=0;slash=path.indexOf('/',slash+1)) register(path.slice(0,slash),id);
  }
  for (const n of items) for (const path of n.paths || []) register(path.replace(/\/$/,''),n.id);
  const neighbors = new Map([...index.keys()].map(id=>[id,new Map()]));
  const owner = id=>id.startsWith('f:') ? files.get(id.slice(2)) : id;
  for (const link of [...graph.links,...(graph.infrastructure?.links || [])]) {
    const a = owner(link.a), b = owner(link.b);
    if (a===b || !index.has(a) || !index.has(b)) continue;
    const kind = link.k || 'declared dependency';
    const add = (source,target,direction)=>{
      const connections = neighbors.get(source);
      if (!connections.has(target)) connections.set(target,new Set());
      connections.get(target).add(direction+' '+kind);
    };
    add(a,b,'→'); add(b,a,'←');
  }
  let view = 'Layers', releaseId = '', sliceId = '', node = '', tab = 'Overview', query = '', offset = 0;
  let observer;
  const state = ()=>({view,releaseId,sliceId,node,tab,query,offset});
  function restore(entry) { ({view,releaseId,sliceId,node,tab,query,offset} = entry); }
  const projectRows = ()=>product.slices.filter(s=>!releaseId || s.release===releaseId);
  function impact(s) {
    const mapped = new Set(targetsOf(s).filter(id=>index.has(id)));
    for (const path of [...(s.paths || []),...links(s).flatMap(r=>r.implementation?.files || [])]) {
      for (const id of owners.get(path.replace(/\/$/,'')) || []) mapped.add(id);
    }
    const adjacent = new Set();
    for (const id of mapped) for (const key of neighbors.get(id).keys()) if (!mapped.has(key)) adjacent.add(key);
    return {mapped,adjacent};
  }
  function open(next) {
    if (next==='Graph') {
      const infra = view==='Infrastructure';
      architecture();
      find(infra?'view-infrastructure':'view-components').click();
      return;
    }
    if (next==='Flows') {
      architecture();
      find('view-components').click();
      find('flows-btn').click();
      return;
    }
    if ((next==='Infrastructure') !== (view==='Infrastructure')) { node = ''; tab = 'Overview'; }
    view = next;
    showProduct(architecturePage);
  }
  function trace(id) {
    const s = product.slices.find(t=>t.id===id);
    releaseId = s.release;
    sliceId = id;
    query = node = '';
    tab = 'Overview'; offset = 0;
    const direct = [...impact(s).mapped];
    open(direct.length && direct.every(id=>index.get(id).resource)?'Infrastructure':'Layers');
  }
  function forRelease(id) {
    sliceId = node = query = '';
    releaseId = id;
    offset = 0;
    open('Layers');
  }
  const symbol = kind=>`<span class="ax-mark ${kind}" aria-hidden="true"></span>`;
  const stateLabel = kind=>kind==='mapped'?'Mapped':kind==='near'?'Dependency':'No link';
  const relation = (id,data)=>data.mapped.has(id)?'mapped':data.adjacent.has(id)?'near':'';
  const pick = (id,title)=>`<button class="pm-link" data-node="${esc(id)}">${esc(title)}</button>`;
  function inspector(item,scopes,lookup) {
    const connected = scopes.filter(s=>lookup.get(s).mapped.has(item.id));
    const adjacent = scopes.filter(s=>lookup.get(s).adjacent.has(item.id));
    const linked = requirements.filter(r=>r.targets.includes(item.id));
    const related = [...neighbors.get(item.id)].map(([id,kinds])=>[id,[...kinds].join(' · ')]);
    const rows = list=>list.map(s=>`<article>${button('feature',feature(s).name,s.id,'pm-link')}
      <p>${esc(release(s).name)} · ${badge(stateFor(s))}</p><p>${esc(feature(s).outcome)}</p>${tracks(s)}</article>`).join('');
    let content;
    if (tab==='Features') content = (rows(connected) || '<p>No directly linked features in this release selection.</p>')+
      (adjacent.length?'<h3>Through dependencies</h3>'+rows(adjacent):'');
    else if (tab==='Dependencies') content = related.map(([id,kind])=>`<article>${pick(id,index.get(id).label)} <small>${esc(kind)}</small></article>`).join('') || '<p>No mapped dependencies.</p>';
    else if (tab==='Quality') content = `<h3>Acceptance criteria</h3>${linked.map(r=>
      `<article>${button('criterion',r.title,r.id,'pm-link')} ${badge(testState(r))}</article>`).join('') || '<p>No criteria target this component.</p>'}
      <h3>Quality Engineer</h3><div id="ax-quality">${connected.length?'Checking linked features…':'No linked features in this scope.'}</div>`;
    else content = `<p>${esc(item.summary || 'No component description yet.')}</p>
      <article>${connected.length} mapped · ${adjacent.length} through dependencies
      ${connected.length?`<p><button class="pm-link" data-ax="agents">Agent activity ${agentLabel('component',item.id)}</button></p>`:''}
      ${connected.slice(0,4).map(s=>`<p>${button('feature',feature(s).name,s.id,'pm-link')} ${badge(s.result)}</p>`).join('')}</article>
      ${item.paths?.length?`<article><h3>${item.resource?'Declaration':'Paths'}</h3>${item.paths.map(path=>`<code>${esc(path)}</code>`).join('')}</article>`:''}
      ${related.length?`<article><h3>Dependencies</h3>${related.slice(0,6).map(([id,kind])=>`<p>${pick(id,index.get(id).label)} <small>${esc(kind)}</small></p>`).join('')}</article>`:''}`;
    return `<aside id="ax-inspector" aria-label="Component details"><div class="pm-row">${eyebrow(item.kind)}
      <button data-ax="close" aria-label="Close component details">✕</button></div><h2>${esc(item.label)}</h2>
      <div class="ws-modes">${['Overview','Features','Dependencies','Quality'].map(t=>`<button data-ax-tab="${t}" aria-pressed="${tab===t}">${t}</button>`).join('')}</div>
      ${content}${button('target','Open in graph ↗',item.id,'pm-link')}</aside>`;
  }
  async function quality(area) {
    const rows = projectRows().filter(s=>impact(s).mapped.has(node));
    // Fetch once per relevant release, only when the Quality tab is open.
    if (!rows.length) return;
    area.replaceChildren();
    for (const release of new Set(rows.map(s=>s.release))) {
      if (!area.isConnected) return;
      try {
        const data = await api('quality',{release});
        if (data.revision!==revision) throw Error('Reload to review the current product plan.');
        for (const {plan,report} of data.rows) {
          if (!rows.some(s=>s.id===plan.slice)) continue;
          area.insertAdjacentHTML('beforeend',`<article>${button('quality',plan.feature,plan.slice,'pm-link')} ${qualityBadge(report.status)}
          ${[...report.blockers,...report.gaps].map(text=>`<p>${esc(text)}</p>`).join('')}</article>`);
        }
      } catch (err) { area.append(el('p',err.message)); }
    }
  }
  function matrix(nodes,scopes,lookup) {
    const page = scopes.slice(offset,offset+12);
    if (!page.length) return '<p>Add a feature to compare impact across components.</p>';
    return `<div class="pm-row"><small>Features ${offset+1}–${offset+page.length} of ${scopes.length}</small><div>
      ${offset?'<button data-ax="previous">Previous</button>':''}${offset+12<scopes.length?'<button data-ax="next">Next</button>':''}</div></div>
      <div id="ax-matrix-wrap"><table class="ax-matrix"><thead><tr><th>Component</th>${page.map(s=>`<th>${esc(feature(s).name)}<br><small>${esc(release(s).name)}</small></th>`).join('')}</tr></thead>
      <tbody>${nodes.map(n=>`<tr><th>${pick(n.id,n.label)}</th>${page.map(s=>{
        const kind = relation(n.id,lookup.get(s));
        const title = n.label+' · '+feature(s).name+' · '+stateLabel(kind);
        return `<td>${kind?`<button title="${esc(title)}" aria-label="${esc(title)}" data-node="${esc(n.id)}" data-cell="${s.id}">${symbol(kind)}</button>`:'–'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function html() {
    const scopes = projectRows();
    if (!scopes.some(s=>s.id===sliceId)) sliceId = '';
    if (offset>=scopes.length) offset = 0;
    const filtered = scopes.filter(s=>!sliceId || s.id===sliceId);
    const lookup = new Map(scopes.map(s=>[s,impact(s)]));
    const mapped = new Set(filtered.flatMap(s=>[...lookup.get(s).mapped]));
    const adjacent = new Set(filtered.flatMap(s=>[...lookup.get(s).adjacent]));
    const infra = view==='Infrastructure';
    const nodes = (infra?inventory:items).filter(n=>(n.label+' '+n.group+' '+n.kind).toLowerCase().includes(query.trim().toLowerCase()));
    const groups = [...new Set(nodes.map(n=>n.group))];
    if (!graph.meta.workflow && !infra) {
      const order = [...new Set(Object.values(layers)),'Other components'];
      groups.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
    }
    const layersView = groups.map(group=>`<section class="ax-band"><b>${esc(group)}</b><div>${nodes.filter(n=>n.group===group).map(n=>{
      const kind = relation(n.id,{mapped,adjacent});
      const count = scopes.filter(s=>lookup.get(s).mapped.has(n.id)).length;
      return `<button data-node="${esc(n.id)}" aria-pressed="${node===n.id}" class="ax-node ${kind} ${(sliceId||releaseId)&&!kind?'ax-muted':''}">
        <span class="pm-row"><small>${esc(n.kind)}${count?' · '+count+' linked':''}</small>${symbol(kind)}</span>
        <b>${esc(n.label)}</b>${agentLabel('component',n.id)}${infra?`<small>${esc(n.paths[0])}</small>`:''}</button>`;
    }).join('')}</div></section>`).join('');
    const modes = ['Layers','Impact','Infrastructure',...(graph.flows?.length?['Flows']:[]),'Graph'];
    return `<div id="ax-root"><div class="pm-row"><h1>Architecture</h1><div class="ws-modes">${modes.map(m=>
      `<button data-view="${m}" aria-pressed="${view===m}">${m}</button>`).join('')}</div></div>
      <p>${infra?'Local declarations and declared dependencies. This inventory cannot confirm running resources.':
        graph.meta.blueprint?'Blueprint · Planned components and paths.':view==='Impact'?'Compare feature coverage across components.':'Select a component to explore its dependencies and linked work.'}</p>
      <div class="ws-filters"><input type="search" id="ax-query" aria-label="Find components" value="${esc(query)}" placeholder="Find ${infra?'resources':'components'}">
      <select id="ax-release" aria-label="Architecture release"><option value="">All releases</option>${options(product.releases,releaseId)}</select>
      <select id="ax-feature" aria-label="Trace feature"><option value="">All features</option>${options(scopes.map(s=>({id:s.id,name:feature(s).name+(!releaseId?' · '+release(s).name:'')})),sliceId)}</select></div>
      <div class="pm-row ax-key"><small>${nodes.filter(n=>mapped.has(n.id)).length} of ${nodes.length} ${infra?'resources':'components'} mapped</small>
      <span>${symbol('mapped')} Mapped　 ${symbol('near')} One-hop dependency</span></div>
      <div class="ax-layout ${index.has(node)?'ax-open':''}"><div class="ax-stage">${!nodes.length?'<p>No matching '+(infra?'declarations':'components')+'.</p>':
        view==='Impact'?matrix(nodes,filtered,lookup):`<div id="ax-bands"><svg aria-hidden="true"></svg>${layersView}</div>`}</div>
      ${index.has(node)?inspector(index.get(node),scopes,lookup):''}</div></div>`;
  }
  function draw(stage) {
    const svg = stage.querySelector('svg'), origin = stage.getBoundingClientRect();
    const cards = new Map([...stage.querySelectorAll('[data-node]')].map(b=>[b.dataset.node,b]));
    const paths = [];
    const seen = new Set();
    for (const [id,b] of cards) {
      if (node ? id!==node : !b.classList.contains('mapped')) continue;
      seen.add(id);
      const a = b.getBoundingClientRect();
      for (const other of neighbors.get(id).keys()) {
        if (!cards.has(other) || seen.has(other) || paths.length>=60) continue;
        const c = cards.get(other).getBoundingClientRect();
        const x = a.left-origin.left+a.width/2, y = a.top-origin.top+a.height/2;
        const u = c.left-origin.left+c.width/2, v = c.top-origin.top+c.height/2;
        const mid = (y+v)/2;
        paths.push(`<path d="M${x} ${y} C${x} ${mid} ${u} ${mid} ${u} ${v}" ${cards.get(other).classList.contains('mapped')?'':'stroke-dasharray="4 4"'}/>`);
      }
    }
    svg.innerHTML = paths.join('');
  }
  function bind() {
    const root = find('ax-root'), bands = find('ax-bands');
    observer?.disconnect();
    if (bands) {
      observer = new ResizeObserver(()=>draw(bands));
      observer.observe(bands);
    }
    find('ax-query').oninput = e=>{ query = e.target.value; renderProduct(); };
    find('ax-release').onchange = e=>{releaseId = e.target.value; sliceId = ''; offset = 0; renderProduct();};
    find('ax-feature').onchange = e=>{sliceId = e.target.value; offset = 0; node = ''; renderProduct();};
    if (find('ax-quality')) quality(find('ax-quality'));
    root.onclick = e=>{
      const b = e.target.closest('button');
      if (!b) return;
      const {view:next,node:key,ax,axTab,cell} = b.dataset;
      if (next) return open(next);
      if (ax==='agents') return agentCenter.open({component:node,release:releaseId,range:'all'});
      if (key) {
        node = key;
        tab = cell?'Features':'Overview';
        if (cell) { sliceId = cell; view = 'Layers'; offset = 0; }
      } else if (axTab) tab = axTab;
      else if (ax==='close') node = '';
      else if (ax==='next' || ax==='previous') offset += ax==='next'?12:-12;
      else return;
      renderProduct();
      if (key) {
        const inspector = find('ax-inspector');
        if (productView.clientWidth<=830) inspector.scrollIntoView({block:'start'});
        inspector.querySelector('button').focus({preventScroll:true});
      }
    };
  }
  function close() {
    const prior = node;
    node = '';
    renderProduct();
    productView.querySelector('[data-node="'+CSS.escape(prior)+'"]')?.focus({preventScroll:true});
  }
  return {html,bind,open,trace,forRelease,state,restore,close,impact};
})();
