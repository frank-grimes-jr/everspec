// Navigation and preferences are local to the launcher. Leave native map hashes intact.
const architecturePage = Symbol('architecture');
const workspace = (() => {
  const prefs = { release:'', expanded:[], views:[] };
  const positions = new Map();
  const pages = { architecture:architecturePage, intelligence:intelligencePage, agents:agentsPage, quality:qualityPage };
  let initialized = false, changed = [], restoring = false, pending = Promise.resolve();
  function sync(data) {
    if (!initialized) {
      if (data.workspace) Object.assign(prefs,data.workspace);
      initialized = true;
    }
    prefs.expanded = prefs.expanded.filter(v=>product.releases.some(r=>r.id===v?.id));
    if (!product.releases.some(r=>r.id===prefs.release)) prefs.release = product.releases[0].id;
    changed = data.changedShipments || [];
  }
  function save() {
    const snapshot = structuredClone(prefs);
    const task = pending.then(()=>api('workspace',{workspace:snapshot}));
    pending = task.catch(err=>map.toast(err.message));
    return task;
  }
  function capture() {
    const node = document.activeElement;
    const focus = productView.contains(node) ? node : null;
    return { scroll:productView.scrollTop, inspector:find('rm-inspector')?.scrollTop,
      matrix:find('ax-matrix-wrap')?.scrollLeft, id:focus?.id, start:focus?.selectionStart,end:focus?.selectionEnd,
      attrs:focus?.matches('button') ? Array.from(focus.attributes).filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value]) : [] };
  }
  function restore(saved) {
    const node = saved.id ? find(saved.id) : saved.attrs?.length && [...productView.querySelectorAll('button')]
      .find(b=>saved.attrs.every(([key,value])=>b.getAttribute(key)===value));
    if (node) {
      node.focus({preventScroll:true});
      if (saved.start!=null) node.setSelectionRange(saved.start,saved.end);
    }
    if (find('rm-inspector')) find('rm-inspector').scrollTop = saved.inspector || 0;
    if (find('ax-matrix-wrap')) find('ax-matrix-wrap').scrollLeft = saved.matrix || 0;
    productView.scrollTop = saved.scroll;
  }
  const pageName = id => typeof id==='symbol' ? {page:id.description} : {id};
  function remember() {
    if (restoring || productView.hidden || selected===undefined) return;
    positions.set(selected,productView.scrollTop);
    try {
      history.replaceState({ es:true,...pageName(selected),road:roadmap.state(),arch:components.state(),
        top:productView.scrollTop, quality:qualitySelection },'');
    } catch {}
  }
  function visit(id) {
    if (restoring) return;
    remember();
    if (selected===id && !productView.hidden) return;
    try {
      const method = history.state?.es || (!productView.hidden || id==='graph' || server.demo || location.hash) ? 'pushState':'replaceState';
      history[method](id==='graph' ? null : {es:true,...pageName(id)},'',id==='graph' ? location.href : location.pathname+location.search);
    } catch {}
  }
  window.addEventListener('popstate',e=>{
    const entry = e.state;
    restoring = true;
    try {
      if (!entry?.es) return architecture();
      const id = entry.page ? pages[entry.page] : entry.id;
      if (entry.road) roadmap.restore(entry.road);
      if (entry.arch) components.restore(entry.arch);
      if (id===qualityPage) openQuality(entry.quality);
      else showProduct(id);
      productView.scrollTop = entry.top || 0;
    } finally { restoring = false; }
  });
  document.addEventListener('keydown',event=>{
    if (productView.hidden || document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key==='Escape' && (find('rm-inspector') || find('ax-inspector'))) {
      event.stopPropagation(); event.preventDefault();
      if (find('rm-inspector')) roadmap.close();
      else components.close();
      return;
    }
    if (event.target.closest('input,textarea,select,[contenteditable]') || event.key!=='/') return;
    if (selected===agentsPage && find('af-workspace')) {
      event.preventDefault();
      event.stopPropagation();
      return agentCenter.search();
    }
    if (!find('rm-query') && selected!==architecturePage) return;
    event.preventDefault();
    event.stopPropagation();
    if (find('rm-query')) find('rm-query').focus();
    else { architecture(); find('search-btn').click(); }
  },true);
  return { prefs,sync,save,capture,restore,visit,position:id=>positions.get(id)||0,changed:id=>changed.includes(id) };
})();

if (!server.demo && !location.hash && !document.querySelector('dialog[open]')) showProduct();
