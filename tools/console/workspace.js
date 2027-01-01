// Navigation and preferences are local to the launcher. Leave native map hashes intact.
const architecturePage = Symbol('architecture');
const mapListPage = Symbol('mapList'), mapTreePage = Symbol('mapTree');
const workspace = (() => {
  const prefs = { release:'', expanded:[], views:[] };
  let baseline;
  const positions = new Map();
  const pages = { architecture:architecturePage, intelligence:intelligencePage, agents:agentsPage, quality:qualityPage,
    mapList:mapListPage, mapTree:mapTreePage };
  let initialized = false, changed = [], restoring = false, pending = Promise.resolve();
  function sync(data) {
    if (!initialized) {
      if (data.workspace) Object.assign(prefs,data.workspace);
      initialized = true;
    }
    prefs.expanded = prefs.expanded.filter(v=>product.releases.some(r=>r.id===v?.id));
    if (!product.releases.some(r=>r.id===prefs.release)) prefs.release = product.releases[0].id;
    baseline ??= structuredClone(prefs);
    changed = data.changedShipments || [];
  }
  function save() {
    const snapshot = structuredClone(prefs);
    const task = pending.then(async()=>{
      const {workspace:merged}=await api('workspace',{workspace:snapshot,base:baseline});
      baseline=snapshot;
      if (merged && JSON.stringify(prefs)===JSON.stringify(snapshot)) {
        Object.assign(prefs,merged);
        baseline=structuredClone(prefs);
      }
    });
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
  // The current history entry belongs to this tab. Consume it once after the
  // reload. Never include form values, API tokens, reports or project content.
  function checkpoint() {
    if (!product) return;
    const screen=productView.hidden ? {page:'graph'} : pageName(selected);
    const resume={...screen,release:prefs.release,road:roadmap.snapshot(),arch:components.state(),
      top:productView.scrollTop,inspector:find('rm-inspector')?.scrollTop,
      width:productView.style.getPropertyValue('--rm-width'),
      tree:productView.querySelector('.pm-scroll')?.scrollLeft,matrix:find('ax-matrix-wrap')?.scrollLeft,
      agents:selected===agentsPage?agentCenter.snapshot():undefined,
      intelligence:{intelTab,intelKind,intelId},qualitySelection,qualityRelease};
    history.replaceState({...history.state,esResume:resume},'');
  }
  async function resume(saved) {
    const {esResume,...entry}=history.state;
    history.replaceState(Object.keys(entry).length?entry:null,'');
    await productReady;
    if (!product) { showProduct(); return; }
    restoring=true;
    try {
      if (product.releases.some(r=>r.id===saved.release)) prefs.release=saved.release;
      roadmap.resume(saved.road);
      components.restore(saved.arch);
      if (saved.width) productView.style.setProperty('--rm-width',saved.width);
      if (saved.page==='graph') { lifecycle.render(); return; }
      const id=saved.page ? pages[saved.page] : saved.id;
      if (id===agentsPage && saved.agents) agentCenter.resume(saved.agents,saved.top);
      if (id===qualityPage) await openQuality(saved.qualitySelection,saved.qualityRelease);
      else {
        if (id===intelligencePage) {
          await refreshIntelligence(true);
          ({intelTab,intelKind,intelId}=saved.intelligence);
        }
        showProduct(id);
      }
      restore({scroll:saved.top,inspector:saved.inspector,matrix:saved.matrix});
      const tree=productView.querySelector('.pm-scroll');
      if (tree) tree.scrollLeft=saved.tree || 0;
    } finally { restoring=false; }
  }
  return { prefs,sync,save,capture,restore,visit,checkpoint,resume,settled:()=>pending,
    position:id=>positions.get(id)||0,changed:id=>changed.includes(id) };
})();

if (history.state?.esResume) workspace.resume(history.state.esResume).catch(()=>showProduct());
else if (!server.demo && !location.hash && !document.querySelector('dialog[open]')) showProduct();
