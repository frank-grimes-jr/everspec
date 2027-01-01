// Launcher chrome. Keep the viewer's map toolbar and its search scoped to Architecture.
const projectNav = (() => {
  const header = document.querySelector('header');
  const brand = header.querySelector('.brand');
  const projects = brand.querySelector('a');
  const title = find('proj-name');
  const icon = path => '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
  projects.title = 'Switch project · ' + title.textContent;
  projects.setAttribute('aria-label', projects.title);
  projects.querySelector('.bl').replaceWith(title);
  projects.insertAdjacentHTML('beforeend',icon('M6 9l6 6 6-6'));

  const bar = el('div');
  bar.id = 'ec-bar';
  const toggle = el('button', undefined, 'btn icon');
  toggle.id = 'ec-toggle';
  toggle.setAttribute('aria-controls','pm-nav');
  toggle.innerHTML = icon('M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2z M9 3v18');
  const search = el('button', undefined, 'btn');
  search.id = 'ec-search';
  search.setAttribute('aria-label','Search project');
  search.setAttribute('aria-haspopup','dialog');
  search.setAttribute('aria-keyshortcuts','Control+k Meta+k');
  search.innerHTML = icon('M10 2a8 8 0 1 0 .01 0 M16 16l6 6') + '<span>Search project</span>';
  search.append(el('kbd', /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K','kbd'));
  bar.append(brand,toggle,search,find('hdr-ext'));
  header.prepend(bar);

  const nav = el('nav'), drawer = el('dialog');
  nav.id = 'pm-nav';
  nav.setAttribute('aria-label','Project navigation');
  drawer.id = 'ec-drawer';
  drawer.setAttribute('aria-label','Project navigation');
  drawer.innerHTML = '<div class="ec-drawer-top"><strong></strong><button class="btn icon" aria-label="Close navigation">'+icon('M6 6l12 12 M18 6L6 18')+'</button></div>';
  drawer.querySelector('strong').textContent = title.textContent;
  drawer.querySelector('button').onclick = () => drawer.close();
  document.body.append(drawer);
  const links = [];
  function group(name,items) {
    const section = el('div',undefined,'ec-group');
    section.append(el('h2',name));
    for (const [id,label,path] of items) {
      const b = path ? el('button',undefined,'btn') : find(id);
      if (path) {
        b.id = 'pm-'+id;
        b.innerHTML = icon(path);
        b.append(el('span',label,'bl'));
        b.title = label;
        b.setAttribute('aria-label',label);
      }
      section.append(b);
      links.push({label,kind:name,run:()=>b.click()});
    }
    nav.append(section);
  }
  group('Product',[
    ['overview','Overview','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
    ['releases','Releases','M5 22V3c5-5 9 5 15 0v11c-6 5-10-5-15 0'],
    ['features','Features','M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5'],
  ]);
  group('Engineering',[
    ['architecture','Architecture','M9 2h6v6H9z M2 16h6v6H2z M16 16h6v6h-6z M12 8v4 M5 16v-4h14v4'],
    ['agents','Agents','M12 3v4 M9 3h3 M6 7h12q2 0 2 2v9q0 2-2 2H6q-2 0-2-2V9q0-2 2-2z M1 12v4 M23 12v4 M9 12v3 M15 12v3'],
    ['intelligence','Intelligence','M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9z M19 2v6 M16 5h6'],
  ]);
  group('Tools',[['btn-coverage','Coverage'],['btn-github','GitHub']]);
  const count = el('span');
  count.id = 'ec-count';
  count.hidden = true;
  nav.querySelector('#pm-intelligence').append(count);
  const flags = el('span');
  flags.id = 'af-count';
  flags.hidden = true;
  nav.querySelector('#pm-agents').append(flags);
  function select(id) {
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    nav.querySelector('#pm-'+id).setAttribute('aria-current','page');
  }
  select('architecture');

  const small = matchMedia('(max-width: 900px)');
  let folded = map.store.get('sidebarCollapsed',false);
  function updateToggle() {
    const expanded = small.matches ? drawer.open : !folded;
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.title = small.matches ? 'Open navigation' : folded ? 'Expand sidebar' : 'Collapse sidebar';
    toggle.setAttribute('aria-label',toggle.title);
  }
  function layout() {
    if (drawer.open) drawer.close();
    if (small.matches) drawer.append(nav);
    else header.after(nav);
    document.body.classList.toggle('ec-folded',!small.matches && folded);
    updateToggle();
  }
  toggle.onclick = () => {
    if (small.matches) {
      map.closeMenus();
      drawer.showModal();
      updateToggle();
      return;
    }
    folded = !folded;
    map.store.set('sidebarCollapsed',folded);
    layout();
    if (!productView.hidden) return;
    map.fit(false);
  };
  small.addEventListener('change',layout);
  layout();
  drawer.onclose = updateToggle;
  drawer.onkeydown = e => e.stopPropagation();
  drawer.onclick = e => { if (e.target === drawer && e.clientX >= drawer.getBoundingClientRect().right) drawer.close(); };
  // Close before a tool opens a second dialog. The browser restores focus to the toggle.
  nav.addEventListener('click',e => { if (drawer.open && e.target.closest('button')) drawer.close(); },true);

  const palette = el('dialog');
  palette.id = 'ec-palette';
  palette.setAttribute('aria-label','Search project');
  palette.innerHTML = '<div class="ec-input">'+icon('M10 2a8 8 0 1 0 .01 0 M16 16l6 6')+
    '<input id="ec-query" role="combobox" aria-label="Search project" aria-autocomplete="list" aria-controls="ec-options" aria-expanded="true" autocomplete="off" placeholder="Find a feature, release, page or action…" autofocus>'+
    '<button class="btn icon" aria-label="Close search">'+icon('M6 6l12 12 M18 6L6 18')+'</button></div>'+
    '<div id="ec-options" role="listbox" aria-label="Search results"></div><p role="status"></p>';
  document.body.append(palette);
  const input = find('ec-query'), results = find('ec-options');
  const shortcuts = [...links,{label:'Quality Engineer',kind:'Intelligence',run:()=>openQuality()}];
  for (const [id,label] of [['view-components','Components'],['view-infrastructure','Infrastructure'],['search-btn','Search map']]) {
    shortcuts.push({label,kind:'Architecture',run:()=>{
      if (id!=='search-btn') return components.open(id==='view-components'?'Layers':'Infrastructure');
      architecture(); find(id).click();
    }});
  }
  for (const [id,label] of [['btn-build','Build'],['btn-validate','Validate'],['btn-docs','Documentation'],
    ['btn-health','Health'],['btn-recent','Recent changes'],['btn-export','Export'],['theme-toggle','Toggle theme']]) {
    if (find(id)) shortcuts.push({label,kind:'Action',run:()=>find(id).click()});
  }
  function entries() {
    const all = shortcuts.slice();
    if (product && !server.demo) {
      all.push({label:'Add release',kind:'Action',run:()=>editRelease('')},
        {label:'Add feature',kind:'Action',run:()=>editFeature('')});
    }
    for (const r of product?.releases || []) {
      all.push({label:r.name,kind:'Release',run:()=>roadmap.focus(r.id)});
    }
    for (const s of product?.slices || []) {
      all.push({label:feature(s).name,kind:'Feature · '+release(s).name,run:()=>showProduct(s.id)});
    }
    return all;
  }
  let matches = [], index = -1;
  function highlight(i) {
    if (!matches.length) return;
    results.children[index]?.setAttribute('aria-selected','false');
    index = (i+matches.length)%matches.length;
    const item = results.children[index];
    item.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',item.id);
    item.scrollIntoView({block:'nearest'});
  }
  function refresh() {
    if (!palette.open) return;
    const term = input.value.trim().toLowerCase();
    const rank = item => item.label.toLowerCase() === term ? 0 : item.label.toLowerCase().startsWith(term) ? 1 : 2;
    matches = entries().filter(item=>(item.label+' '+item.kind).toLowerCase().includes(term))
      .sort((a,b)=>rank(a)-rank(b));
    results.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    index = -1;
    for (const [i,item] of matches.entries()) {
      const row = el('div');
      row.id = 'ec-option-'+i;
      row.setAttribute('role','option');
      row.setAttribute('aria-selected','false');
      row.append(el('span',item.label),el('small',item.kind));
      row.onclick = () => choose(item);
      results.append(row);
    }
    palette.querySelector('p').textContent = matches.length ? '↑ ↓ Navigate   ·   Enter Open   ·   Esc Close' : 'No matching pages, actions, releases or features.';
    highlight(0);
  }
  function choose(item) {
    palette.close();
    item.run();
  }
  search.onclick = () => {
    map.closeMenus();
    input.value = '';
    palette.showModal();
    refresh();
  };
  palette.querySelector('button').onclick = () => palette.close();
  palette.onclick = e => { if (e.target === palette) palette.close(); };
  input.oninput = refresh;
  palette.onkeydown = e => {
    e.stopPropagation();
    if (e.isComposing || e.target !== input) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      highlight(index+(e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && matches[index]) {
      e.preventDefault();
      choose(matches[index]);
    }
  };
  // Capture before the standalone viewer handles Ctrl+K. Its / shortcut stays map-local.
  window.addEventListener('keydown',e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.altKey || e.isComposing) return;
    if (document.querySelector('dialog[open],#palette.open,#modal.open')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    search.click();
  },true);
  return {select,refresh};
})();
