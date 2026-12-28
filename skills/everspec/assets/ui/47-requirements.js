// Project records stay local. A reported check is never a verifier result.
(() => {
  'use strict';
  const map = window.Everspec;
  if (!map || map.exported || map.graph.meta.artifact) return;
  const { graph, h } = map;
  const report = graph.requirements;
  const run = report?.verification;
  const updates = report?.skillUpdates || { mode: 'Recommend', skills: [], items: [] };
  const server = window.EVERSPEC_SERVER;
  let followUp = report?.followUp, caseKey;
  const drafts = new Map();
  const items = report?.items || [];
  const cards = new Map(graph.nodes.map(n => ['n:' + n.id, n.label]));
  for (const r of graph.infrastructure?.resources || []) cards.set(r.id, r.name);
  // Roll requirements up to their enclosing stages without double-counting shared children.
  const byCard = new Map();
  function indexItems() {
    byCard.clear();
    for (const row of items) {
      const owners = new Set();
      for (const id of row.targets) {
        for (let p = id; cards.has(p) && !owners.has(p); p = map.parentOf(p)) owners.add(p);
      }
      for (const id of owners) {
        if (!byCard.has(id)) byCard.set(id, []);
        byCard.get(id).push(row);
      }
    }
  }
  indexItems();
  if (server?.home) window.addEventListener('everspec-criteria', indexItems);
  const listed = id => id ? byCard.get(id) || [] : items;
  const done = r => r.status === 'Recorded' && (!run || r.execution?.status === 'Passed') &&
    !followUp?.items.some(i => i.requirement === r.id && !i.closed);
  const state = r => r.execution?.status || r.status;
  const badge = status => {
    const tone = ['Passed', 'Improved', 'Approved', 'Higher pass rate'].includes(status) ? 'pass' : ['Failed', 'Reopened', 'Still failing', 'Changes requested', 'Missing files', 'Lower pass rate', 'Review recurrence', 'Evidence unavailable'].includes(status) ? 'bad'
      : ['Recorded', 'Reported pass'].includes(status) ? 'linked' : status === 'Planned' ? 'plan' : 'gap';
    return `<span class="rq-status" data-tone="${tone}">${h(status)}</span>`;
  };
  const style = document.createElement('style');
  style.textContent = `
  .rq-status{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:550;color:var(--sev-medium);line-height:18px}
  .rq-status:before{content:"";flex:none;width:7px;height:7px;background:currentColor;border-radius:50%}
  .rq-status[data-tone="bad"]{color:var(--sev-high)}
  .rq-status[data-tone="linked"]{color:var(--n-ui)}
  .rq-status[data-tone="pass"]{color:var(--ok)}
  #rq #rq-cases[data-open=true],#rq #rq-case-link{color:var(--sev-medium)}
  #rq .rq-decision{display:grid;gap:10px;margin:14px 0}
  #rq .rq-decision label{display:grid;gap:4px;font-size:13px;font-weight:500}
  #rq .rq-decision input{width:100%}
  #rq .rq-decision textarea{min-height:65px;font:14px/1.4 var(--sans);margin:0}
  #rq .rq-proof{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}
  #rq .rq-proof>div{padding:12px;background:var(--raise);border:1px solid var(--hair-2);border-radius:12px}
  #rq .rq-proof b{display:block;margin-bottom:6px}
  #rq .rq-proof code{display:block;font-size:11px;margin-top:6px}
  #rq .rq-patch{font:13px/1.55 var(--mono,monospace);border-left:3px solid var(--ok);padding:10px 14px;white-space:pre-wrap;background:var(--raise);border-radius:0 10px 10px 0}
  #rq .rq-rate{display:block;height:6px;accent-color:var(--ok);width:100%;margin:7px 0}
  #rq .rq-skill{padding:12px 0}
  #rq .rq-skill .rq-row{justify-content:space-between}
  #rq .rq-skill .rq-proof{margin:8px 0}
  #rq .rq-skill b{font-size:14px}
  #rq .rq-trail{margin:10px 0}
  #rq .rq-trail code{display:inline;padding:0}
  #rq .rq-lesson{display:flex;align-items:start;gap:10px;font-size:13px;margin:14px 0}
  #rq .rq-lesson input{margin:2px 0;min-height:0;width:16px;height:16px;flex:none}
  #rq .rq-filter[hidden]{display:none}
  #rq-list button small{display:block;margin-top:6px}
  #rq .rq-log{padding:10px 0;border-top:1px solid var(--hair-2)}
  #rq .rq-log code{padding:3px 0}
  #rq .rq-run{border:1px solid var(--hair-2);background:var(--raise);border-radius:12px;margin:14px 0;padding:12px 14px}
  #rq .rq-run>.rq-row{justify-content:space-between}
  #rq .rq-run p{margin:4px 0}
  #rq .rq-run details{margin:8px 0 0}
  #rq .rq-run details code{margin:0;padding:4px 0}
  #rq .rq-run summary{padding:8px 0 0}
  #rq .rq-run .rq-check{margin-top:10px}
  #rq .rq-run .rq-check+.rq-check{border-top:1px solid var(--hair-2);padding-top:8px}
  .rq-status[data-tone="plan"]{color:var(--text-2)}
  .rq-card{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;border:0;background:var(--raise);color:var(--text);font:500 13px var(--sans);width:100%;border-radius:12px;padding:12px;text-align:left;cursor:pointer}
  .rq-card:hover{background:var(--raise-2)}
  @media(min-width:1280px) and (max-width:1640px){
    #btn-coverage .bl{display:inline}
    header:has(#btn-coverage) #search-btn{width:44px;padding:0;justify-content:center;gap:0}
    header:has(#btn-coverage) #search-btn .st,header:has(#btn-coverage) #search-btn .kbd{display:none}
  }
  #rq{box-sizing:border-box;width:min(980px,96vw);height:min(800px,92vh);height:min(800px,92dvh);padding:0;overflow:hidden;background:var(--surface);color:var(--text);box-shadow:var(--shadow-deep);border:1px solid var(--hair-2);border-radius:20px;font:14px/1.5 var(--sans);user-select:text}
  #rq[open]{display:flex;flex-direction:column}
  #rq::backdrop{background:#0009}
  #rq *{box-sizing:border-box;overflow-wrap:anywhere}
  #rq h2,#rq h3,#rq p{margin:0}
  #rq h2,#rq h3{font-size:21px;font-weight:600;letter-spacing:-.5px;line-height:1.28}
  #rq h3{margin:8px 0 12px}
  #rq button,#rq select,#rq input{color:var(--text);background:var(--raise);border-radius:9px;border:1px solid var(--hair-2);font:500 13px var(--sans);min-height:36px;padding:7px 11px;cursor:pointer}
  #rq input{cursor:text;font-weight:400}
  #rq button:hover{background:var(--raise-2)}
  #rq :focus-visible{outline:2px solid var(--ring);outline-offset:-2px}
  #rq .rq-primary{background:var(--on);color:var(--on-text)}
  #rq .rq-primary:hover{background:var(--on-hover)}
  #rq .rq-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #rq .rq-head{padding:18px 22px 14px;border-bottom:1px solid var(--hair-2)}
  #rq .rq-head>.rq-row{justify-content:space-between}
  #rq .rq-head p{margin-top:5px}
  #rq p,#rq small{font-size:13px;color:var(--text-2)}
  #rq .rq-grid{display:grid;grid-template-columns:310px minmax(0,1fr);min-height:0;flex:1}
  #rq .rq-side{display:flex;flex-direction:column;min-height:0;padding:16px 12px 0;gap:10px;background:var(--hair);border-right:1px solid var(--hair-2)}
  #rq .rq-filter{display:flex;gap:6px}
  #rq-search{flex:1;min-width:0;width:100%}
  #rq-list,#rq-read{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
  #rq-list{padding:1px 2px 14px}
  #rq-list button{display:block;background:none;border:1px solid transparent;text-align:left;width:100%;margin:0 0 5px;padding:12px;font-size:14px;line-height:1.4;font-weight:450}
  #rq-list button:hover{background:var(--raise)}
  #rq-list button[aria-current=true]{background:var(--surface);border-color:var(--hair-2);box-shadow:0 2px 6px #0001}
  #rq-list .rq-row{justify-content:space-between;margin-bottom:5px}
  #rq-read{padding:22px 26px}
  #rq b{font-weight:600}
  #rq .rq-id,#rq code{font:12px/1.5 var(--mono,monospace);color:var(--text-2)}
  #rq .rq-id{font-weight:600;letter-spacing:.4px}
  #rq .rq-targets{gap:6px;margin-bottom:16px}
  #rq .rq-targets button{font-size:12px;min-height:28px;padding:4px 9px;border-radius:22px}
  #rq .rq-entry{display:grid;grid-template-columns:108px minmax(0,1fr);gap:10px;padding:14px 0;border-top:1px solid var(--hair-2)}
  #rq .rq-label{font-size:13px;font-weight:500;color:var(--text-2)}
  #rq .rq-entry p,#rq .rq-entry code{display:block;margin-top:4px}
  #rq .rq-check+.rq-check{margin-top:12px}
  #rq .rq-note{background:var(--raise);padding:12px 14px;margin:0 0 14px;border-radius:12px;font-size:13px}
  #rq .rq-note p{margin-top:4px}
  #rq .rq-error{color:var(--sev-high)}
  #rq .rq-issue{margin:8px 0 0;font-size:13px}
  #rq .rq-actions{margin:14px 0}
  #rq summary{cursor:pointer;font-weight:500;font-size:13px;padding:10px 0}
  #rq details{border-top:1px solid var(--hair-2);margin-top:14px}
  #rq details code{display:block;padding:8px 0}
  #rq .rq-check details{margin:0;border:0}
  #rq .rq-check summary{padding:6px 0;color:var(--n-ui)}
  #rq .rq-check pre{white-space:pre-wrap;font:13px/1.5 var(--sans);margin:4px 0;padding:12px;border-radius:10px;background:var(--raise)}
  #rq textarea{font:12px/1.5 var(--mono,monospace);resize:vertical;width:100%;min-height:180px;padding:12px;color:var(--text);background:var(--raise);border:1px solid var(--hair-2);border-radius:10px;margin:12px 0}
  @media(max-width:720px){
    #rq{height:96dvh}
    #rq .rq-grid{display:flex;flex-direction:column}
    #rq .rq-head{padding:12px 14px}
    #rq .rq-head h2{font-size:18px}
    #rq .rq-head .rq-row{gap:4px}
    #rq .rq-side{padding:8px;gap:6px;border:0;border-bottom:1px solid var(--hair-2);flex:none}
    #rq-list{display:flex;gap:6px;padding:0}
    #rq-list button{min-width:225px;width:225px;margin:0;padding:8px;font-size:13px}
    #rq-list button>span:last-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    #rq-read{padding:16px;flex:1}
    #rq .rq-entry{grid-template-columns:minmax(0,1fr);gap:4px}
    #rq button,#rq input,#rq select,#rq .rq-targets button{min-height:42px}
    #rq input{font-size:16px}
  }
  `;
  document.head.appendChild(style);
  let dialog, scope, selected;
  const get = id => dialog.querySelector('#rq-' + id);
  function init() {
    dialog = document.createElement('dialog');
    dialog.id = 'rq';
    dialog.setAttribute('aria-labelledby', 'rq-title');
    dialog.innerHTML = `<div class="rq-head"><div class="rq-row">
      <h2 id="rq-title">Requirement coverage</h2>
      <div class="rq-row"><button id="rq-cases" hidden></button><button id="rq-skills">Skills</button><button id="rq-add">Set up</button><button id="rq-close">Close</button></div>
      </div><p id="rq-summary"></p></div>
      <div class="rq-grid"><div class="rq-side">
        <button id="rq-scope" hidden></button>
        <div class="rq-filter"><input type="search" id="rq-search" aria-label="Search requirements" title="Search by ID, card, participant or check" placeholder="Search">
        <select id="rq-filter" aria-label="Filter requirements"><option value="all">All</option><option value="gaps">Needs work</option><option value="done">Recorded</option></select></div>
        <div id="rq-list" aria-label="Requirements"></div>
      </div><div id="rq-read" tabindex="0" role="region" aria-label="Requirement details"></div></div>`;
    document.body.appendChild(dialog);
    if (run) for (const status of ['Passed', 'Failed', 'Blocked', 'Stale']) get('filter').add(new Option(status, status));
    dialog.addEventListener('keydown', e => e.stopPropagation());
    get('close').onclick = () => dialog.close();
    get('scope').onclick = () => { scope = null; render(); };
    get('filter').onchange = get('search').oninput = render;
    get('add').onclick = setup;
    get('cases').onclick = () => caseKey ? render() : showCases();
    get('skills').onclick = () => showSkills();
  }

  function setup() {
    const target = scope || cards.keys().next().value;
    const row = { id: 'REQ-1', title: 'Restore the saved text after reload.', targets: target ? [target] : [],
      checks: [{ name: 'Reload the editor', result: 'not-run' }] };
    const reader = get('read');
    reader.innerHTML = `<h3>Map a requirement</h3>
      <p>${report ? 'Add an entry to the requirements array in' : 'Create'} <code>.everspec/requirements.json</code> in your project. Replace the example with a unique ID, expected behavior and the cards it applies to. Rebuild the map to see changes.</p>
      <textarea readonly aria-label="Requirement template" spellcheck="false"></textarea>
      <div class="rq-row"><button id="rq-copy">Copy template</button><button id="rq-back">Back</button></div>
      <details><summary>Map IDs (${cards.size})</summary>${[...cards].map(([id,label]) => `<p>${h(label)} · <code>${h(id)}</code></p>`).join('')}</details>
      <details><summary>Record implementation, review and checks</summary>
      <p>Add these fields to a requirement when you have supporting files. Use paths relative to the project root. Rebuild, inspect the evidence and record the digest shown under Record details.</p>
      <textarea readonly aria-label="Example review fields" spellcheck="false"></textarea></details>`;
    const [input, fields] = reader.querySelectorAll('textarea');
    input.value = JSON.stringify(report ? row : { version: 1, requirements: [row] }, null, 2);
    fields.value = JSON.stringify({ implementation: { by: 'builder', files: ['src/editor.js'] },
      review: { by: 'reviewer', outcome: 'changes-requested', note: 'Concurrent edits overwrite the original.' },
      checks: [{ name: 'Two writers', result: 'failed', evidence: 'reports/two-writers.md' }] }, null, 2);
    get('back').onclick = render;
    get('back').hidden = !report;
    get('copy').onclick = async e => {
      e.currentTarget.textContent = await map.copy(input.value, { select: input }) ? 'Copied' : 'Copy selected text';
    };
    reader.scrollTop = 0;
  }
  const headers = () => ({ 'x-everspec-token': server.token, 'Content-Type': 'application/json' });
  const when = at => new Date(at).toLocaleString();
  const decisionFields = [
    ['by', 'Decision owner', 'Person or team accountable for the change'],
    ['cause', 'What caused the failure?', 'Describe the observed behavior and its cause.'],
    ['change', 'What will change?', 'Name the specific fix or process change.'],
    ['why', 'Why this change?', 'Explain how the evidence supports this choice.'],
    ['prevent', 'How will we prevent a repeat?', 'Describe the regression check or review step to reuse.'],
  ];
  function showSkills(id) {
    const entries = updates.items;
    get('title').textContent = 'Skill updates';
    get('summary').textContent = updates.mode + ' · ' + updates.skills.length + ' registered · ' +
      entries.filter(r => r.status === 'Awaiting owner').length + ' awaiting owner review' +
      (updates.checked ? ' · Last synced ' + when(updates.checked) : '');
    get('scope').hidden = get('skills').hidden = get('add').hidden = dialog.querySelector('.rq-filter').hidden = true;
    get('cases').hidden = false;
    get('cases').textContent = '← Coverage';
    get('cases').dataset.open = 'false';
    const list = get('list'), reader = get('read');
    list.innerHTML = entries.map(r => `<button><span class="rq-row"><span class="rq-id">${h(r.proposal.requirement)}</span>${badge(r.status)}</span>
      <b>${h(r.proposal.skill.name)}</b><small>${h(r.proposal.name)}</small></button>`).join('') +
      '<button><b>Skill registry</b><small>Owners, checks and setup</small></button>';
    const buttons = list.querySelectorAll('button');
    const choose = n => {
      const r = entries[n];
      caseKey = 'skills:' + (r?.id || 'registry');
      buttons.forEach((b,j) => b.setAttribute('aria-current', String(n === j)));
      buttons[n].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (r) showProposal(r);
      else {
        reader.innerHTML = `<h3>Skill registry</h3>
          ${attribution()}
          ${updates.incomplete ? '<div class="rq-note rq-error">Incomplete history. Check the local registry and receipts before trusting these results.</div>' : ''}
          <div class="rq-note"><b>${h(updates.mode)} mode</b>
          <p>${updates.mode === 'Observe' ? 'Skill use is recorded. New proposals and approval are paused.' :
            'After a verified fix, Everspec suggests a prevention step for each linked skill. Only its owner can approve it.'}</p></div>
          ${updates.skills.map(s => `<div class="rq-log"><b>${h(s.name)}</b> · ${h(s.owner)} <code>${h(s.version.slice(0,12))}</code>
            ${s.checks.map(c => `<p>${h(c.id)} · ${h(c.check)}</p>`).join('')}</div>`).join('')}
          <h3>Connect a skill</h3>
          <p>Register a SKILL.md file, the owner’s public key and the checks it supports in an external registry. Use <code>--registry PATH</code> with the verifier to refresh recommendations.</p>
          <div class="rq-log"><b>Detect skill use automatically</b><p>Generate local hooks once for Codex, Claude Code or GitHub Copilot CLI. Use the same registry and plan for verification. Everspec compares completed turns with the exact files tested.</p>
            <details><summary>Set up a harness</summary>
            <p>Replace PROJECT, PLAN.json and REGISTRY.json. Choose the harness below. Review the generated settings before merging them into the harness configuration.</p>
            <select id="rq-harness" aria-label="Harness"><option value="codex">Codex</option><option value="claude-code">Claude Code</option><option value="copilot">GitHub Copilot CLI</option></select>
            <code id="rq-command"></code><button id="rq-command-copy">Copy setup command</button>
            <p>See <code>docs/skill-attribution.md</code> for name mapping and evidence limits. No hooks are installed by this page.</p></details></div>
          <p>See <code>docs/skill-updates.md</code> for the setup, review and rollback commands. Keep private keys outside the project and viewer.</p>`;
        const command = get('command'), copy = get('command-copy'), harness = get('harness');
        harness.onchange = () => {
          command.textContent = 'node skills/everspec/scripts/skill-events.mjs config PROJECT --harness ' +
            harness.value + ' --registry REGISTRY.json --plan PLAN.json';
          copy.textContent = 'Copy setup command';
        };
        harness.onchange();
        copy.onclick = async () => { if (await map.copy(command.textContent)) copy.textContent = 'Copied'; };
      }
      reader.scrollTop = 0;
    };
    buttons.forEach((b,n) => b.onclick = () => choose(n));
    choose(id === 'registry' ? entries.length : Math.max(0, entries.findIndex(r => r.id === id)));
  }
  function showProposal(r) {
    const { skill, requirement, name, proof, addition, next, key } = r.proposal;
    const d = proof.decision;
    const actions = r.status === 'Awaiting owner' ? ['approve', 'reject'] : r.status === 'Approved' ? ['apply'] :
      r.applied && !r.rollback && !r.drift ? ['rollback'] : [];
    const command = action => 'node skills/everspec/scripts/skill-updates.mjs ' + action +
      ' PROJECT --registry REGISTRY.json --proposal ' + r.id + (action === 'apply' ? '' : ' --key OWNER.pem --reason "REVIEW_NOTE"');
    const rate = (title, sample) => `<div><p>${title}</p><b>${sample.total ? Math.round(100 * sample.passed / sample.total) + '% passed' : 'No runs yet'}</b>
      <progress class="rq-rate" value="${sample.passed}" max="${sample.total || 1}"></progress>
      <p>${sample.passed} of ${sample.total} passed</p></div>`;
    const evidence = (label, e) => `<div class="rq-trail">${badge(e.status)} · ${label} · ${h(when(e.at))}
      ${e.source ? `<p>Skill evidence · ${h(e.source)}</p>` : ''}
      <p><code>Run ${h(e.run)}<br>Build ${h(e.build)}</code></p></div>`;
    const instruction = {
      'Awaiting owner': 'Review the proposed addition and evidence. The registered owner signs approval or rejection outside the viewer.',
      Approved: 'Approval recorded. A separate apply command checks the current version and evidence before editing.',
      Monitoring: 'Compare future executions with the previous version. Only explicitly attributed builds count.',
      'Review recurrence': 'The problem returned. Review the new evidence and consider an owner-authorized rollback.',
      'Version changed': 'The registry or file changed. Sync and review the latest version before taking action.',
      'Evidence changed': 'The original decision no longer applies. Review the current failure.',
      'Evidence unavailable': 'Inspect the local history. Missing evidence prevents a reliable comparison.',
      'On hold': 'Observe mode pauses approval and application.',
      Rejected: 'The owner declined this change. The skill was left untouched.',
      'Rolled back': 'The owner restored the previous version. The measurement window is closed.',
    };
    const review = (label,v) => v ? `<p><b>${label}</b> · ${h(when(v.at))} · ${h(v.reason)}</p>` : '';
    get('read').innerHTML = `<div class="rq-row"><span class="rq-id">${h(requirement)}</span>${badge(r.status)}</div>
      <h3>${h(skill.name)} <span class="rq-id">/ SKILL.md</span></h3>
      <div class="rq-note"><b>Owner · ${h(skill.owner)}</b><p>${h(instruction[r.status])}</p>
      ${review(r.review?.action === 'approve' ? 'Approved' : 'Rejected',r.review)}
      ${r.applied ? `<p><b>Applied</b> · ${h(when(r.applied))}</p>` : ''}${review('Rolled back',r.rollback)}</div>
      <div class="rq-row"><b>${r.applied ? 'Applied addition' : 'Proposed addition'}</b>
        <code>${h(skill.version.slice(0,10))} → ${h(next.slice(0,10))}</code></div>
      <pre class="rq-patch">${h(addition.trim().split(/\r?\n/).map(l => '+ ' + l).join('\n'))}</pre>
      <b>${h(name)}</b><p>${h(d.cause)} ${h(d.why)}</p>
      <div class="rq-row rq-trail">${badge(proof.before.status)} → ${badge(proof.firstPass.status)} → ${badge(proof.after.status)}</div>
      <details><summary>Supporting evidence and decision</summary>
        <p>${h(r.proposal.title)}</p><p>${h(d.by)} · ${h(d.change)}</p>
        ${evidence('Failure',proof.before)}${evidence('First confirmation',proof.firstPass)}${evidence('Second confirmation',proof.after)}
        <code>Test ${h(proof.before.test)}</code></details>
      <div class="rq-skill"><b>First-pass results by agent</b>
        ${r.agents.map(a => `<div class="rq-skill"><div class="rq-row"><span>${h(a.agent)}</span>${badge(a.result)}</div>
        <div class="rq-proof">${rate('Previous skill',a.before)}${rate('After application',a.after)}</div>
        ${a.delta != null ? `<p><b>${a.delta > 0 ? '+' : ''}${a.delta} percentage points</b> · Observed difference. Other changes may have contributed.</p>` : ''}
        <details><summary>Compared builds</summary>${a.before.runs.map(e => evidence('Before',e)).join('')}${a.after.runs.map(e => evidence('After',e)).join('')}</details></div>`).join('')}
        ${!r.agents.length ? '<p>No comparable executions yet.</p>' : ''}
        <p>At least two distinct sets of tested files per version are needed for a comparison. ${r.excluded} repeated, incomplete, unlinked or mismatched runs excluded.</p>
      </div>
      <div class="rq-row"><button id="rq-proposal" class="rq-primary">Save proposal and evidence</button><button id="rq-proposal-id">Copy ID</button>
        ${followUp?.items.some(i => i.key === key) ? '<button id="rq-source">View follow-up</button>' : ''}</div>
      <details><summary>Version details and owner commands</summary><code>Proposal ${h(r.id)}<br>Original ${h(skill.version)}<br>Candidate ${h(next)}</code>
        <p>Review the local evidence. Use <code>skill-updates.mjs</code> with the full proposal ID and trusted registry. Approve, reject or roll back with the owner key. Apply an approved change separately. Rebuild to refresh this view. See <code>docs/skill-updates.md</code>.</p>
        ${actions.length ? `<p>Replace the capitalized placeholders in your terminal. Never paste a private key into the viewer.</p>
          ${actions.map(a => `<code>${h(command(a))}</code><button data-owner-command="${a}">Copy ${a} command</button>`).join('')}` : ''}
        <p>Saved evidence contains private notes. Keep it local.</p></details>`;
    for (const button of get('read').querySelectorAll('[data-owner-command]')) button.onclick = async () => {
      if (await map.copy(command(button.dataset.ownerCommand))) button.textContent = 'Copied';
    };
    if (get('source')) get('source').onclick = () => showCases(key);
    get('proposal-id').onclick = async () => {
      if (await map.copy(r.id) && get('proposal-id')) get('proposal-id').textContent = 'Copied';
    };
    get('proposal').onclick = () => download(r, 'skill-' + r.id.slice(0,12));
  }
  function download(object, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' }));
    a.download = 'everspec-' + name + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function showCases(key) {
    get('skills').hidden = false;
    get('cases').hidden = false;
    caseKey = key || followUp.items[0]?.key || 'empty';
    get('title').textContent = 'Failure follow-up';
    get('summary').textContent = followUp.open + ' open · ' + followUp.improved + ' improved · ' + followUp.restored + ' restored';
    get('cases').textContent = '← Coverage';
    get('cases').dataset.open = 'false';
    get('scope').hidden = get('add').hidden = dialog.querySelector('.rq-filter').hidden = true;
    const list = get('list');
    list.innerHTML = followUp.items.map(i => `<button>
      <span class="rq-row"><span class="rq-id">${h(i.requirement)}</span>${badge(i.phase)}</span>
      <span>${h(i.name)}</span><small>${i.closed ? 'Confirmed' : 'L' + i.level + ' · ' + h(i.route)}</small></button>`).join('');
    const buttons = list.querySelectorAll('button');
    const choose = n => {
      const item = followUp.items[n];
      if (!item) { get('read').textContent = 'History unavailable. Check the local verification and decision folders.'; return; }
      caseKey = item.key;
      buttons.forEach((b, j) => b.setAttribute('aria-current', String(j === n)));
      buttons[n].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      showCase(item);
    };
    buttons.forEach((b,n) => b.onclick = () => choose(n));
    choose(Math.max(0, followUp.items.findIndex(i => i.key === key)));
  }
  function showCase(item) {
    const reader = get('read');
    const card = (label, e) => `<div><b>${label}</b>${badge(e.status)}
      <p>${h(when(e.at))}</p>${e.failed != null ? `<p>${e.failed} failed · ${e.passed} passed</p>` : ''}
      <code>Run ${h(e.run.slice(0,8))}${e.build ? ' · Build ' + h(e.build.slice(0,8)) : ''}</code></div>`;
    const choice = d => `<div class="rq-log"><b>${h(d.by)}</b> · ${h(when(d.finished))}
      <p><b>Cause</b> · ${h(d.cause)}</p><p><b>Decision</b> · ${h(d.change)}</p>
      <p><b>Rationale</b> · ${h(d.why)}</p><p><b>Prevention</b> · ${h(d.prevent)}</p>
      <code>Based on ${h(d.baseline)}</code></div>`;
    const editable = !item.closed && !followUp.incomplete;
    const confirmed = item.closed && item.proof;
    reader.innerHTML = `<div class="rq-row"><span class="rq-id">${h(item.requirement)}</span>${badge(item.phase)}
      <small>${item.occurrences} unsuccessful ${item.occurrences === 1 ? 'run' : 'runs'}${item.repeats ? ' · Reopened ' + item.repeats + '×' : ''}</small></div>
      <h3>${h(item.name)}</h3>
      <div class="rq-note"><b>${item.closed ? 'Outcome' : 'Level ' + item.level + ' · ' + h(item.route)}</b>
      <p>${h(item.next)}</p>${item.closed ? '' : '<p>Local queue only. No message sent.</p>'}</div>
      ${item.kind === 'check' ? `<p>${h(item.title)}</p>` : ''}
      <div class="rq-proof">${card('Baseline', item.baseline)}${card(confirmed ? 'Confirmed' : 'Latest', confirmed ? item.proof.after : item.latest)}</div>
      <p>Baseline · ${h(item.baseline.reason)}</p>
      ${confirmed && item.phase === 'Improved' ? `<p><b>${item.proof.before.failed} → 0 failed tests.</b> The same check passed on the changed build in two consecutive complete runs.</p>` : ''}
      ${item.decision ? choice(item.decision) : ''}
      ${!confirmed && item.proof ? `<details><summary>Previous outcome · ${h(item.proof.phase)}</summary>${choice(item.proof.decision)}</details>` : ''}
      ${editable && server ? `<form id="rq-decision" class="rq-decision">
        <b>${item.decision ? 'Update the decision' : 'Record a decision'}</b>
        ${decisionFields.map(([name,label,hint],i) => `<label>${label}${i ?
          `<textarea rows="2" name="${name}" required maxlength="500" placeholder="${hint}"></textarea>` :
          `<input name="by" required maxlength="100" placeholder="${hint}">`}</label>`).join('')}
        <p>Keep secrets out. The decision stays with this local map. Saving starts a new comparison and cannot change test results.</p>
        <button class="rq-primary">Save decision</button><p role="alert" class="rq-error" id="rq-decision-error"></p></form>` : ''}
      ${editable && !server ? '<div class="rq-note">Open the map through its local server to record a decision. For the example, run npm start and choose Explore demo.</div>' : ''}
      <details><summary>Recent evidence · ${item.recent.length} runs</summary>
      ${item.recent.map(e => `<div class="rq-log">${badge(e.status)} · ${h(when(e.at))}<p>${h(e.reason)}</p>
        <code>Run ${h(e.run)}</code>${e.build ? `<code>Build ${h(e.build)}</code>` : ''}
        ${e.test ? `<code>Test ${h(e.test)}</code>` : ''}</div>`).join('')}
      <p>Original events are in the map’s .cache/verification/ and .cache/build-events/ folders.</p></details>
      ${item.decisions.length ? `<details><summary>Recent decisions</summary>${item.decisions.map(choice).join('')}</details>` : ''}
      <div class="rq-row rq-actions"><button id="rq-export-case">Save case evidence</button>
      ${item.proof?.phase === 'Improved' ? '<button id="rq-skill-case">Skill updates</button>' : ''}</div>`;
    if (get('skill-case')) get('skill-case').onclick = () => showSkills(updates.items.find(r => r.proposal.key === item.key)?.id);
    reader.scrollTop = 0;
    get('export-case').onclick = () => download(item, 'follow-up-' + item.key.slice(0,12));
    const form = get('decision');
    if (!form) return;
    const draft = drafts.get(item.key);
    for (const [name] of decisionFields) form.elements.namedItem(name).value = draft?.[name] || '';
    const values = () => Object.fromEntries([...new FormData(form)].map(([k,v]) => [k,v.trim().replace(/[\r\n]+/g, ' ')]));
    form.oninput = () => drafts.set(item.key, values());
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('button');
      submit.disabled = true;
      try {
        const reply = await fetch('/api/improvements', { method: 'POST', headers: headers(),
          body: JSON.stringify({ key: item.key, version: item.version, ...values() }) });
        if (!reply.ok) throw Error();
        followUp = await reply.json();
        drafts.delete(item.key);
        if (caseKey === item.key) showCases(item.key);
      } catch {
        form.querySelector('[role=alert]').textContent = 'Could not save. Check the fields and reopen follow-up to review the latest run.';
      } finally { submit.disabled = false; }
    };
  }
  map.on('beforeReload', update => { if (drafts.size) update.defer = true; });
  function show(id) {
    window.EverspecTour?.end();
    map.closeMenus();
    if (!dialog) init();
    scope = id;
    const rows = listed(id);
    selected = rows.find(r => state(r) === 'Failed') || rows.find(r => !done(r)) || rows[0];
    get('search').value = '';
    get('filter').value = 'all';
    dialog.showModal();
    render();
    if (server) fetch('/api/improvements', { headers: headers() }).then(r => r.ok ? r.json() : null).then(data => {
      if ((data?.items?.length || data?.incomplete) && !caseKey && dialog.open) { followUp = data; render(); }
    }).catch(() => {});
  }
  function render() {
    caseKey = null;
    get('title').textContent = 'Requirement coverage';
    get('skills').hidden = false;
    const waiting = updates.items.filter(r => r.status === 'Awaiting owner').length;
    get('skills').textContent = waiting ? 'Skills · ' + waiting : 'Skills';
    get('cases').hidden = !followUp;
    get('cases').textContent = followUp?.open ? 'Follow-up · ' + followUp.open : 'Follow-up';
    get('cases').dataset.open = String(!!followUp?.open);
    get('add').hidden = false;
    dialog.querySelector('.rq-filter').hidden = false;
    const needle = get('search').value.trim().toLowerCase(), filter = get('filter').value;
    const source = listed(scope);
    const rows = source.filter(r => {
      if (filter === 'gaps' && done(r)) return false;
      if (filter === 'done' && r.status !== 'Recorded') return false;
      if (!['all', 'gaps', 'done'].includes(filter) && state(r) !== filter) return false;
      return !needle || [r.id, r.title, r.implementation?.by, r.review?.by, ...r.targets,
        ...r.targets.map(id => cards.get(id)), ...r.checks.map(c => c.name)].some(v => v?.toLowerCase().includes(needle));
    });
    const summary = run ? source.filter(r => state(r) === 'Passed').length + ' of ' + source.length + ' passed' +
      ['Failed', 'Blocked', 'Stale'].map(s => source.some(r => state(r) === s) ? ' · ' + source.filter(r => state(r) === s).length + ' ' + s.toLowerCase() : '').join('')
      : source.filter(done).length + ' of ' + source.length + ' recorded';
    get('summary').textContent = (report?.sample ? (run ? 'Example build · ' : 'Simulated example · ') : '') +
      summary + ' · ' + (scope ? cards.get(scope) + ' and its contents' : 'All cards') +
      (report?.errors.length ? ' · ' + report.errors.length + ' setup errors' : '');
    get('scope').hidden = !scope;
    get('scope').textContent = 'Show all cards';
    const list = get('list'), reader = get('read');
    list.innerHTML = rows.map(r => `<button><span class="rq-row"><span class="rq-id">${h(r.id)}</span>${badge(state(r))}</span><span>${h(r.title)}</span></button>`).join('');
    if (!rows.length) {
      reader.innerHTML = `<h3>${!items.length ? 'No requirements loaded' : source.length ? 'No matching requirements' : 'No requirements linked'}</h3>
        <p>${source.length ? 'Try another search or filter.' : 'Use Set up to map acceptance criteria to this project.'}</p>`;
      if (!report) setup();
      else reader.insertAdjacentHTML('afterbegin', errors());
      return;
    }
    const buttons = list.querySelectorAll('button');
    const choose = index => {
      selected = rows[index];
      buttons.forEach((b, i) => b.setAttribute('aria-current', String(i === index)));
      buttons[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      details(selected);
    };
    buttons.forEach((button, i) => button.onclick = () => choose(i));
    choose(Math.max(0, rows.indexOf(selected)));
  }
  function errors() {
    const messages = [...(report?.errors || []), ...(run?.errors || [])];
    return messages.length ? `<div class="rq-note">${messages.map(error => `<p class="rq-error">${h(error)}</p>`).join('')}</div>` : '';
  }
  function attribution() {
    if (!run || (!run.skills && !run.attribution)) return '';
    const a = run.attribution;
    return `<div class="rq-note"><b>Build skill evidence · ${h(a?.status || 'Declared')}</b>
      ${(run.skills || []).map(s => `<p><b>${h(s.name)}</b> · <code>${h(s.version.slice(0,12))}</code></p>
        <p>${h(s.agent)} · ${h(s.source || 'Declared')}</p>`).join('')}
      ${a?.finished ? `<p>Turn ended ${h(when(a.finished))}</p>` : ''}
      ${a?.prior ? `<p>This retest gets no additional credit. Check the original receipt in <code>.cache/verification/${h(a.prior)}.json</code>.</p>` : ''}
      ${run.skills?.some(s => s.source === 'Mapped invocation') ? '<p>The version comes from the registered name mapping. The harness did not return the full skill file.</p>' : ''}
      ${run.skills?.some(s => s.source === 'Full file read') ? '<p>A complete file read shows access. It cannot establish that the instructions were followed.</p>' : ''}</div>`;
  }
  function execution(row) {
    if (!run) return '';
    if (!row.execution) return '<p>No independent run for this criterion yet.</p>';
    const { checks, reason, stale } = row.execution;
    const date = new Date(run.finished).toLocaleString();
    return `<div class="rq-run">
      <div class="rq-row"><b>Independent tests</b><small>${h(date)}</small></div>
        ${attribution()}
      ${stale ? '<p class="rq-error">Inputs changed. These results belong to an earlier snapshot.</p>' : ''}
      ${!checks.length ? `<p>${h(reason)}</p>` : ''}
      ${checks.map(c => `<div class="rq-check">
        <div class="rq-row">${badge(c.status)}${h(c.name)}</div>
        <p>${h(c.reason)}${c.test ? ' · ' + h(c.test) + ' · ' + c.durationMs + ' ms' : ''}</p>
      </div>`).join('')}
      <details><summary>Run evidence</summary>
        <p>${h(run.runner)} · ${h(run.node)} · ${h(run.platform)}</p>
        <code>Build ${h(run.buildDigest || 'unavailable')}</code>
        <code>Run ${h(run.id)}</code>
          ${run.attribution?.id ? `<code>Skill event ${h(run.attribution.id)}</code>` : ''}
          ${(run.skills || []).map(s => `<code>${h(s.name)} · ${h(s.version)}</code>`).join('')}
        ${checks.map(c => c.test ? `<p><b>${h(c.name)}</b></p>
          <code>${h(c.test)} · exit ${c.exitCode ?? 'interrupted'} · ${h(c.started)}</code>
          ${c.counts ? `<p>${c.counts.passed} passed · ${c.counts.failed} failed · ${c.counts.skipped} skipped · ${c.counts.todo} pending</p>` : ''}
          <code>Test ${h(c.testDigest)}</code>
          ${c.inputs.map(([file,hash]) => `<code>${h(file)} · ${h(hash)}</code>`).join('')}` : '').join('')}
        <button id="rq-save">Save evidence</button>
      </details></div>`;
  }
  function details(row) {
    const { id, title, targets, implementation, review, checks, digest, recorded } = row;
    const related = followUp?.items.filter(i => i.requirement === id) || [];
    const lessons = related.filter(i => i.closed && i.proof?.phase === 'Improved' && i.title === title);
    const reader = get('read');
    const path = file => `<code>${h(file)}${row.unavailable.includes(file) ? ' · unavailable' : ''}</code>`;
    const entry = (label, body) => `<div class="rq-entry"><span class="rq-label">${label}</span><div>${body}</div></div>`;
    const results = { passed: 'Reported pass', failed: 'Failed', 'not-run': 'Not run' };
    reader.innerHTML = errors() + `<div class="rq-row"><span class="rq-id">${h(id)}</span>${badge(state(row))}${!run && row.stale && row.status !== 'Stale' ? badge('Stale') : ''}</div>
      <h3>${h(title)}</h3>
      <div class="rq-row rq-targets">${targets.map((t,i) => cards.has(t) ?
        `<button data-card="${i}" title="${h(t)}">${h(cards.get(t))} ↗</button>` : `<small>${h(t)} · unmapped</small>`).join('')}</div>
      ${related.length ? `<button id="rq-case-link">${h(related[0].phase)} · ${h(related[0].route)} · View follow-up →</button>` : ''}
      ${execution(row)}
      ${run ? entry('Project record', badge(row.status) + (row.stale && row.status !== 'Stale' ? ' ' + badge('Stale') : '')) : ''}
      ${entry('Built by', implementation ? `<b>${h(implementation.by)}</b>${implementation.files.map(path).join('')}` : 'No implementation recorded')}
      ${entry('Reviewed by', review ? `<b>${h(review.by)}</b>${review.outcome === 'changes-requested' ? ' · Changes requested' : ''}<p>${h(review.note)}</p>` : 'No review recorded')}
      ${entry(run ? 'Reported checks' : 'Checks', checks.map((c, i) => `<div class="rq-check"><div class="rq-row"><b>${h(c.name)}</b>${badge(results[c.result])}</div>${c.evidence ? path(c.evidence) : '<p>No evidence file</p>'}
        ${Object.hasOwn(report.bodies, c.evidence) ? `<details data-check="${i}"><summary>Read evidence</summary><pre></pre></details>` : ''}</div>`).join('') || 'No checks listed')}
      ${row.issues.length ? `<div class="rq-note"><b>Next steps</b>${row.issues.map(s => `<p>${h(s)}</p>`).join('')}</div>` : ''}
      <p>${run ? (report.sample ? 'Agents and project records are simulated. The tests ran against the example build.' : 'The project record is separate from the test run.') : report.sample ? 'Sample agents and results. Use npm run verify from the Everspec checkout to test the example.' : 'Project records only. Use verify.mjs with a trusted plan to run independent tests.'} Only the requirement ID and text go into a new handoff.</p>
      ${lessons.length ? `<label class="rq-lesson"><input id="rq-include" type="checkbox"><span>Include confirmed prevention steps in this request<br>${lessons.map(i => h(i.proof.decision.prevent)).join('<br>')}</span></label>` : ''}
      <div class="rq-row rq-actions"><button id="rq-qa" class="rq-primary">Prepare QA handoff</button><button id="rq-build">Prepare build handoff</button></div>
      <p id="rq-message" role="status"></p>
      <details><summary>Record details</summary>
      <p>Recorded means the requirement, named files, review and check records match the saved digest. Open the files in your checkout to inspect the evidence.</p>
      ${recorded ? `<p>Saved digest</p><code>${h(recorded)}</code>` : '<p>No digest saved.</p>'}
      ${digest ? `<p>Current digest</p><code>${h(digest)}</code>
      <p>After reviewing these inputs and rechecking changes, set <code>digest</code> on this entry in .everspec/requirements.json and rebuild.</p>` : ''}
      </details>`;
    if (run && row.execution) get('save').onclick = () => {
      const evidence = { run, requirement: { id, title, ...row.execution } };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(evidence, null, 2)], { type: 'application/json' }));
      a.download = 'everspec-' + id + '-' + run.id + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    reader.querySelectorAll('[data-check]').forEach(el => el.ontoggle = () => {
      el.querySelector('pre').textContent = el.open ? report.bodies[checks[el.dataset.check].evidence] : '';
    });
    reader.querySelectorAll('[data-card]').forEach(button => button.onclick = () => {
      const target = targets[button.dataset.card];
      dialog.close();
      map.reveal(target);
      map.select(target);
    });
    if (related.length) get('case-link').onclick = () => showCases(related[0].key);
    for (const role of ['qa', 'build']) get(role).onclick = () => {
      const advice = get('include')?.checked ? '\n\nRecheck these previous failures:\n' +
        lessons.map(i => '- ' + i.name + ' — ' + i.proof.decision.prevent).join('\n') : '';
      map.prepareHandoff('- ' + id + ' ' + title + advice, role, message => { get('message').textContent = message; });
    };
    reader.scrollTop = 0;
  }
  function section(id) {
    const scope = id === 'root' || id === 'infra' ? null : id;
    if (scope && !cards.has(scope)) return;
    const rows = listed(scope);
    const count = rows.filter(r => !done(r)).length;
    const label = !report ? 'Map requirements' : rows.length ? rows.length + (rows.length === 1 ? ' requirement' : ' requirements') : 'No requirements linked';
    const failures = rows.filter(r => state(r) === 'Failed').length;
    const status = report?.errors.length || run?.errors.length ? 'Setup errors' : failures ? 'Failed' :
      count ? count + ' need' + (count === 1 ? 's' : '') + ' work' : rows.length ? (run ? 'Passed' : 'Recorded') : '';
    return { top: true, html: `<div class="sec"><h3>Requirement coverage</h3><button class="rq-card">${h(label)}${status ? badge(status) : '→'}</button></div>`,
      bind: el => { el.querySelector('button').onclick = () => show(scope); } };
  }
  for (const where of ['overview', 'item', 'infrastructure']) map.addPanelSection(where, section);
  map.on('followUp', data => { if (data.items?.length || data.incomplete) followUp = data; });
  // Restore just the open card and criterion after a server-driven refresh.
  map.on('reloading', () => {
    if (dialog?.open) try {
      sessionStorage.setItem('everspec-coverage-reload', JSON.stringify([scope, selected?.id, caseKey]));
    } catch {}
  });
  map.on('ready', () => {
    try {
      const saved = sessionStorage.getItem('everspec-coverage-reload');
      if (!saved) return;
      sessionStorage.removeItem('everspec-coverage-reload');
      const [card, id, key] = JSON.parse(saved);
      show(cards.has(card) ? card : null);
      selected = listed(scope).find(r => r.id === id) || selected;
      render();
      if (key?.startsWith('skills:')) showSkills(key.slice(7));
      else if (key && followUp) showCases(key);
    } catch {}
  });
  if (report || server) map.addHeaderButton({ id: 'btn-coverage', label: 'Coverage', title: 'Requirement coverage',
    svg: '<path d="m3 6 2 2 4-4M12 6h9M3 13l2 2 4-4m3 2h9M4 20h4m4 0h9"/>', onClick: () => show(null) });
})();
