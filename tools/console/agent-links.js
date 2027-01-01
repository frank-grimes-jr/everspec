// Outside Agents, fetch only the fields used for counts and attention cues.
let fleetSummary, fleetIndex, fleetProduct, explicitFleetReads=0;
const fleetPrefs = ()=> workspace.prefs.agents ||= {views:[],minutes:30,archived:[]};
function summarizeFleet(snapshot) {
  return fleetModel(snapshot.activities,delivery.scopes(),fleetPrefs());
}
function agentCounts(rows) {
  const active = new Set(rows.filter(r=>r.a.state==='running').map(r=>r.key)).size;
  const flags = rows.filter(r=>r.issues.length && !r.archived).length;
  return {active,flags};
}
function phaseAgents(release,phase) {
  const rows=fleetIndex?.rows.filter(r=>r.releaseId===release && r.phase===phase) || [];
  const {active,flags}=agentCounts(rows);
  return {active,flags,total:rows.length,summary:(active?active+' active':'')+
    (flags?(active?' · ':'')+flags+' flagged':'')};
}
function agentLabel(kind,key) {
  return `<small data-agent-count="${kind}" data-key="${esc(key)}" hidden></small>`;
}
function paintAgentCounts() {
  const badge=find('af-count');
  const n=fleetIndex?.alerts.length || 0;
  badge.hidden=!n;
  badge.textContent=n;
  find('pm-agents').title=fleetIndex ? 'Agents · '+n+' assignments need attention' : 'Agents';
  for (const label of productView.querySelectorAll('[data-agent-count]')) {
    const {agentCount:kind,key}=label.dataset;
    const rows=fleetIndex?.rows.filter(r=>kind==='component' ? r.scope?.targets.includes(key) :
      kind==='release' ? r.releaseId===key : r.scope?.id===key) || [];
    const {active,flags}=agentCounts(rows);
    label.textContent=active ? active+(active===1?' agent':' agents') : '';
    label.hidden=!active;
    label.title=active+' active agents · '+flags+' assignments need attention';
  }
}
function acceptFleet(data,summary=false) {
  fleetSummary=data;
  if (!summary) fleetData=data;
  fleetProduct=product;
  fleetIndex=data && product ? summarizeFleet(data) : null;
  paintAgentCounts();
  lifecycle.render();
  if (find('af-workspace')) drawFleet();
}
async function pollFleet(force=false) {
  if (!product || (!force && (document.hidden || explicitFleetReads))) return;
  const summary=selected!==agentsPage && !force;
  const prior=summary?fleetSummary:fleetData;
  if (force) explicitFleetReads++;
  const ticket=++fleetVersion;
  try {
    const result=await api('fleet',force?{}:{summary,head:prior?.head,runner:prior?.runner});
    if (ticket!==fleetVersion) return;
    if (!result.unchanged) {
      acceptFleet(result,summary);
      if (!result.runner && (Object.values(releaseQuality).includes('Unavailable') ||
          prior && result.activities.some(a=>a.quality))) {
        const next=await api('product');
        if (ticket===fleetVersion && next.revision===revision) {
          releaseQuality=next.qualityByRelease || {};
          lifecycle.render();
        }
      }
      if (prior && !editor.open && !active && !result.runner) {
        if (selected===qualityPage) openQuality(qualitySelection,qualityRelease);
        if (selected===intelligencePage) refreshIntelligence();
      }
    }
    else if (prior && (fleetProduct!==product || fleetIndex?.rows.some(r=>r.a.state==='running' &&
      !r.stale && fleetPrefs().minutes && Date.now()-r.a.at>=fleetPrefs().minutes*60000))) acceptFleet(prior,summary);
    return true;
  } catch (err) {
    if (ticket!==fleetVersion) return;
    releaseQuality=Object.fromEntries(product.releases.map(r=>[r.id,'Unavailable']));
    fleetData=fleetSummary=fleetIndex=null;
    paintAgentCounts();
    lifecycle.render();
    if (find('af-workspace')) {
      find('af-body').hidden=true;
      find('af-audit').disabled=find('af-add').disabled=true;
      find('af-caption').textContent='History unavailable';
      find('af-error').textContent=err.message;
    }
  } finally { if (force) explicitFleetReads--; }
}
setInterval(()=>pollFleet(),4000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) pollFleet();});
productReady.then(()=>pollFleet());
