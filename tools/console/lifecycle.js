// Roll up each phase independently. In particular, a passing run is never proof of shipment.
const lifecycle = (() => {
  const bar = el('nav'), detail = el('dialog');
  bar.id = 'sd-track';
  bar.setAttribute('aria-label','Release lifecycle');
  detail.id = 'sd-detail';
  detail.setAttribute('aria-labelledby','sd-title');
  detail.onkeydown = e=>e.stopPropagation();
  find('ec-bar').after(bar);
  document.body.append(detail);
  const phases = {
    Plan:['M6 4H4v18h16V4h-2 M9 2h6v5H9z M8 12h8 M8 16h6','Define scope, stories and criteria','View features'],
    Design:['M9 2h6v6H9z M2 16h6v6H2z M16 16h6v6h-6z M12 8v4 M5 16v-4h14v4','Map criteria to components or link implementation paths','Trace architecture'],
    Build:['M7 6l-6 6 6 6 M17 6l6 6-6 6 M14 3l-4 18','Implementation progress recorded for each feature','Review build'],
    Validate:['M8 2h8 M10 2v7L3 20q0 2 2 2h14q2 0 2-2L14 9V2 M7 14h10','Current evidence from linked acceptance checks','Open validation'],
    Release:['M12 15V2 M6 8l6-6 6 6 M3 14v7h18v-7','A recorded shipment is separate from validation and quality advice','Quality review'],
    Observe:['M1 12h5l4-9 4 18 4-9h5','Progress against each success measure and its observation','Open Intelligence']
  };
  const labels = {complete:'Complete',active:'In progress',pending:'Pending',review:'Review',blocked:'Blocked',failed:'Failed'};
  const marks = {complete:'✓',active:'◷',pending:'–',review:'!',blocked:'⊘',failed:'×'};
  let phase, releaseId, rows, signature;
  function aggregate(states) {
    for (const state of ['failed','blocked','review']) if (states.includes(state)) return state;
    if (states.length && states.every(x=>x==='complete')) return 'complete';
    return states.some(x=>x!=='pending')?'active':'pending';
  }
  function evidence(s) {
    const criteria = links(s);
    const coverage = s.stories.length && s.stories.every(story=>story.checks.length);
    const traced = criteria.filter(r=>r.targets.length || r.implementation?.files?.length).length;
    const passed = criteria.filter(r=>testState(r)==='passed').length;
    const tests = testsFor(s);
    return {
      Plan:[coverage?'complete':'active',s.stories.length+' stories · '+criteria.length+' criteria'+(coverage?'':' · Needs criteria')],
      Design:[s.paths?.length || (coverage && traced===criteria.length)?'complete':traced?'active':'pending',
        s.paths?.length?s.paths.length+' linked paths':traced+'/'+criteria.length+' criteria mapped'],
      Build:[{built:'complete',blocked:'blocked',building:'active',planned:'pending'}[s.delivery],levels[s.delivery]],
      Validate:[{passed:'complete',running:'active',partial:'active'}[tests] || tests,
        passed+'/'+criteria.length+' passed · '+levels[tests]],
      Observe:[{met:'complete',missed:'failed',review:'review',unknown:s.evidence?'active':'pending'}[s.result],
        levels[s.result]+(s.evidence?' · '+s.evidence:s.metric?' · '+s.metric:' · No measure')]
    };
  }
  function render() {
    if (!product) {
      bar.textContent = loadError || 'Opening release lifecycle…';
      return;
    }
    releaseId = workspace.prefs.release;
    const r = product.releases.find(r=>r.id===releaseId);
    rows = product.slices.filter(s=>s.release===releaseId).map(s=>({s,...evidence(s)}));
    const states = {};
    for (const key of Object.keys(phases)) {
      if (key!=='Release') states[key] = aggregate(rows.map(row=>row[key][0]));
    }
    const ready = states.Build==='complete' && states.Validate==='complete';
    const changed = workspace.changed(releaseId);
    states.Release = r.shipment ? changed || !ready?'review':'complete' : ready?'review':'pending';
    const shipment = r.shipment ? (changed?'Scope changed · ':!ready?'Recheck current evidence · ':'Recorded · ')+r.shipment.evidence :
      ready?'Ready for human review. No shipment recorded.':'No shipment recorded.';
    for (const row of rows) row.Release = [states.Release,levels[row.s.delivery]+' · '+levels[testsFor(row.s)]];
    const focus = document.activeElement?.dataset.phase;
    const html = `<select aria-label="Tracked release" title="Tracked release · ${esc(r.name)}">${options(product.releases,releaseId)}</select>
      ${Object.entries(phases).map(([key,[path]])=>{
        const agents = phaseAgents(releaseId,key);
        const state = states[key], desc = key+' · '+labels[state]+(agents.summary?' · Agents · '+agents.summary:'');
        return `<button data-phase="${key}" data-state="${state}" title="${desc}" aria-label="${desc}" aria-haspopup="dialog">
          <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg><i>${marks[state]}</i>
          ${agents.active || agents.flags?`<em class="sd-agents">${agents.flags?'!':agents.active}</em>`:''}</span>
          <b>${key}</b><small>${labels[state]}</small></button>`;
      }).join('')}`;
    if (signature!==html) {
      bar.innerHTML = html;
      signature = html;
      if (focus) bar.querySelector('[data-phase="'+focus+'"]')?.focus({preventScroll:true});
    }
    if (!phase) return;
    const previous = detail.scrollTop;
    const agents = phaseAgents(releaseId,phase);
    const count = rows.filter(row=>row[phase][0]==='complete').length;
    detail.innerHTML = `<div class="pm-row"><small>${esc(r.name)} · ${labels[states[phase]]}</small>
      <button data-action="close" aria-label="Close phase">✕</button></div>
      <h2 id="sd-title">${phase}</h2><p>${phases[phase][1]}.</p>
      <button data-action="agents">Agents · ${agents.summary || (agents.total?agents.total+' assignments':'Track work')} ↗</button>
      <p>${phase==='Release'?esc(shipment):rows.length?count+' of '+rows.length+(rows.length===1?' feature':' features')+' complete.':'Add a feature to start tracking this release.'}</p>
      ${rows.map(row=>`<button data-slice="${row.s.id}" data-state="${row[phase][0]}"><b>${esc(feature(row.s).name)}</b>
      <span>${marks[row[phase][0]]} ${esc(row[phase][1])}</span></button>`).join('')}
      <div class="pm-row"><button data-action="go">${phases[phase][2]}</button>
      ${phase==='Release' && rows.length && !server.demo ? '<button data-action="record">'+(r.shipment?'Edit shipment':'Record shipment')+'</button>':''}</div>`;
    detail.scrollTop = previous;
  }
  bar.onchange = e=>{
    workspace.prefs.release = e.target.value;
    workspace.save();
    render();
    bar.querySelector('select').focus();
  };
  bar.onclick = e=>{
    const b = e.target.closest('[data-phase]');
    if (!b) return;
    phase = b.dataset.phase;
    render();
    detail.showModal();
    detail.scrollTop = 0;
  };
  detail.onclose = ()=>{ phase = ''; };
  detail.onclick = e=>{
    const b = e.target.closest('button');
    if (!b) return;
    const r = product.releases.find(r=>r.id===releaseId);
    detail.close();
    if (b.dataset.slice) return showProduct(b.dataset.slice);
    if (b.dataset.action==='agents') return agentCenter.open({release:releaseId,phase,range:'all'});
    if (b.dataset.action==='record') {
      return form('Record shipment',`<p>${esc(r.name)} · Record a deployment that already happened. This does not deploy anything. Clear the field to remove the record.</p>`+
        field('Shipment evidence','evidence',r.shipment?.evidence,'Date, version and deployment reference',!r.shipment,true),
        'Save record',get=>persist(product,selected,[],{release:releaseId,evidence:get('evidence')}));
    }
    if (b.dataset.action!=='go') return;
    switch (phase) {
      case 'Plan': return roadmap.focus(releaseId);
      case 'Design': return components.forRelease(releaseId);
      case 'Build': return rows.length ? reviewBuildScope(e,releaseId) : roadmap.focus(releaseId);
      case 'Validate': return open(false);
      case 'Release': return openQuality('',releaseId);
      case 'Observe': return openIntelligence();
    }
  };
  return { render };
})();
