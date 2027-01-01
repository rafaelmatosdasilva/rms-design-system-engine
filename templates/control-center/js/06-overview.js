  // The page's search and clear marks, one drawing for the page's search and every column's (a column drawn before the page's
  // search, as the token map opened at its address is, has it too: the owner's, 7 December 2026).
  var SEARCH_MARK = '<svg class="cc-search-mark" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M7 11.33a4.33 4.33 0 1 0 0-8.66 4.33 4.33 0 0 0 0 8.66Zm3.07-1.26L13.5 13.5"/></svg>';
  var CLEAR_MARK = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"><circle cx="8" cy="8" r="6.5"/><path d="M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2"/></svg>';
  // Every search on the page is this field (the owner's rule, 26 December 2026): its mark, its box and its clear button,
  // told apart only by what they are for (test/one-implementation.test.mjs holds every search to it).
  // say: its placeholder, and its name unless `name` gives a fuller one · cls: a class of its own on the field · input and
  // clear: attributes on its box and its button · hidden: drawn closed (a column's, until its mark is pressed).
  function searchField(o) {
    return '<span class="cc-search-field' + (o.cls ? ' ' + o.cls : '') + '" role="search"' + (o.hidden ? ' hidden' : '') + '>' + searchParts(o) + '</span>';
  }
  // What the field holds, for the page's own search, whose field (#cc-search) is in the page before its script runs.
  function searchParts(o) {
    return SEARCH_MARK + '<input type="search" class="cc-input" placeholder="' + esc(o.say) + '" aria-label="' + esc(o.name || o.say) + '" autocomplete="off" spellcheck="false"' + (o.input ? ' ' + o.input : '') + '>'
      + '<button type="button" class="cc-btn cc-search-clear" aria-label="Clear the search"' + (o.clear ? ' ' + o.clear : '') + ' hidden>' + CLEAR_MARK + '</button>';
  }
  // The search at the top of a filter's list: the field is the combobox, the values under it its listbox.
  function ddFind(id, name) { return searchField({ say: 'Find in ' + name, cls: 'cc-dd-find', input: 'role="combobox" aria-expanded="true" aria-controls="' + esc(id) + '-list" aria-autocomplete="list" data-dd-find' }); }
  /* ── Overview ─────────────────────────────────────────────────────────────────────────────────────────────── */
  // The menu's first group under its own label, as Foundations and Components are under theirs.
  (function () { var lab = document.createElement('div'); lab.className = 'cc-nav-label'; lab.textContent = 'Audit'; nav.appendChild(lab); })();
  navLink('index');   // the index stays built, off the menu: the page opens on Status
  var ov = document.getElementById('index');
  if (START && START !== 'index') ov.hidden = true;   // built hidden, as the other pages (section)
  document.getElementById('cc-hero-title').textContent = DATA.title || 'Design system';
  // Its links (the Figma file, the code) at the right of its title, with their marks, as a component's are: they stick
  // with the title as the page scrolls.
  if ((DATA.links || []).length) {
    var ovTitle = document.getElementById('cc-hero-title'), ovActs = document.createElement('div'); ovActs.className = 'cc-section-actions';
    ovActs.innerHTML = headLinksHTML(DATA.links.map(sourceLink));
    ovTitle.appendChild(ovActs);
  }
  // A page for some components only (--component X --control-center): which ones, what they nest, and where the rest is.
  if (DATA.scope) { var sc = DATA.scope, sp = document.createElement('div'); sp.className = 'cc-pending cc-scope'; sp.innerHTML = '<b>This page shows ' + namePills(sc.asked) + (sc.nested.length ? ' and the components ' + (sc.asked.length > 1 ? 'they nest' : 'it nests') + ': ' + namePills(sc.nested) : '') + '.</b> The whole system\'s control center: <code>rms-design-system-engine --control-center</code>'; ov.appendChild(sp); }
  // Two groups, as the page has them: the foundations, then every component in the order of its sections. Each card
  // is a thumbnail (a few of the real tokens, or the component itself, drawn when its section is built) and its name.
  // Each group says what it holds (controlCenter.groups in ds-config.json words it your way).
  function group(title, desc, n) { var g = document.createElement('div'); g.className = 'cc-overview-group'; g.innerHTML = '<h3>' + esc(title) + (n != null ? countHTML(n) : '') + '</h3>';   /* the group's name only: the cards say the rest */ var grid = document.createElement('div'); grid.className = 'cc-card-grid'; g.appendChild(grid); ov.appendChild(g); return grid; }
  var GROUPS = DATA.groups || {};
  // The components the index page shows, one card each, and the number its group says: decided once, here. The
  // code's own components, each one that is not a part of a bigger one; one the code has only as a CSS class is not
  // a component of the code yet, and is on Status alone, where its Code cell says what to do about it.
  var SHOWN = COMPONENTS.filter(function (c) { return !cssOnly(c) && !partOfAnother(c); }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  window.CC_SHOWN_COMPONENTS = SHOWN.map(function (c) { return c.name; });   // the ones the menu counts, for Ask to count the same (42-ask.js)
  // How ready it is, as a small label: only what the team said, never a guess.
  function statusPill(st) { return st ? '<span class="cc-status cc-status--' + esc(st.kind) + '">' + esc(st.status) + '</span>' : ''; }
  // What a component's header and its card say at a glance, from what the page already holds: the release its last
  // change shipped in and that change's date (its changelog), how it stands with Figma (Parity: what differs, what the
  // code does not build) and with accessibility (the last browser check), and how many products use it.
  // → { version, changed, parity: { say, todo }, a11y: { say, todo }, used }
  function factsOf(c) {
    var log = c.changelog || [], rel = log.find(function (r) { return r.release; });
    // Parity counts what its table marks too (a row that differs, one only in Figma or only in code), what differs
    // counted once whether the audit or the table says so.
    var p = c.parity && c.parity.counts, rows = (c.parity && c.parity.rows) || [], st = { differs: 0, figma: 0, code: 0 };
    rows.forEach(function (r) { if (r.status in st) st[r.status]++; });
    var differ = Math.max(p ? p.differ : (c.differences || []).length, st.differs), unbuilt = p ? p.notBuilt : (c.unbuilt || []).length;
    var parity = differ || unbuilt || st.figma || st.code ? { say: [differ ? (differ === 1 ? '1 difference' : differ + ' differences') : '', st.figma ? st.figma + ' only in Figma' : '', st.code ? st.code + ' only in code' : '', unbuilt ? unbuilt + ' not built' : ''].filter(Boolean).join(', '), todo: true }
      : { say: p && p.notCompared ? 'Agrees, ' + p.notCompared + ' not compared' : 'Agrees', todo: false };
    var ch = c.a11y && c.a11y.checked, n = ch && !ch.notRead ? ch.issues.reduce(function (s, i) { return s + ((i.details || []).length || 1); }, 0) : 0;
    n += findingsOf(c).length;   // what the audit found (a text's contrast) counts too, in the theme chosen
    var a11y = n ? { say: n === 1 ? '1 problem' : n + ' problems', todo: true } : !ch || ch.notRead ? { say: 'Not checked in a browser yet', todo: false } : { say: 'No problem found', todo: false };
    var used = (c.usage || []).length;
    return { version: rel ? rel.release : log.length ? 'Merged, no release tag yet' : null, changed: log.length ? String(log[0].date).slice(0, 10) : null, changedAt: log.length ? log[0].date : null, parity: parity, a11y: a11y, used: used };
  }
  function factsHTML(c) {
    var f = factsOf(c), item = function (k, v, todo) { return '<div><dt>' + esc(k) + '</dt><dd' + (todo ? ' class="cc-fact-todo"' : '') + '>' + esc(v) + '</dd></div>'; };
    // Under its name, only its version and when it last changed (date and time); how it stands with Figma and with
    // accessibility is on its areas (their alert icons) and its overview card.
    return (f.version || f.changedAt) ? '<dl class="pg-facts">' + (f.version ? item('Version', f.version) : '') + (f.changedAt ? item('Updated', when(f.changedAt)) : '') + '</dl>' : '';
  }
  var THUMBS = {};
  // Its drawing is made the first time it is needed (its page shown, a copy asked for), never as the page opens: a large
  // library's were most of the page's elements, there before anyone looked and slowing every other page.
  var THUMB_DUE = {};
  function thumbNow(id) { var c = THUMB_DUE[id]; if (!c) return; delete THUMB_DUE[id]; try { thumbOf(c, baseElement(c)); } catch (e) { /* no drawing of it */ } }
  // Every card's picture, as its page opens: drawn if it was still due, else fitted again. Some at a time, each lot drawn
  // together and then measured (thumbsTogether), with the page free to answer between two lots: a large library's in one
  // go kept it silent for half a minute on a slow computer. Opened again meanwhile, it starts over, and it stops once the
  // cards are hidden.
  var thumbsTurn = 0;
  function thumbsAll() {
    var turn = ++thumbsTurn, ids = Object.keys(THUMBS), LOT = 24;
    (function some(from) {
      if (turn !== thumbsTurn || !thumbsShown()) return;
      thumbsTogether(function () { ids.slice(from, from + LOT).forEach(function (id) { if (THUMB_DUE[id]) thumbNow(id); else fitThumb(THUMBS[id]); }); });
      var more = from + LOT < ids.length, sec = document.getElementById('components'); if (sec) sec.toggleAttribute('data-thumbs-due', more);   // the build's check of the grid never calls one still due empty (grid-pictures.mjs)
      if (more) setTimeout(function () { some(from + LOT); }, 0);
    })(0);
  }
  // A thumbnail is fitted again whenever its box changes size (a grid's card, a list's row, a narrower window), so its
  // component always shows whole, never cut at an edge (the owner's, 3 December 2026)
  var THUMB_RO = typeof ResizeObserver === 'function' ? new ResizeObserver(function (es) { es.forEach(function (e) { var at = e.target, k = at.__cgridK; if (e.contentRect.width && !(k && k.parentNode === at && at.__cgridSize && at.__cgridSize === cgridSize(at, k))) fitThumb(at); }); }) : null;
  function card(grid, id, label, title, sub, thumb, status, facts, cells) {
    // On the Components page a card is a tile of the component grid (cgridItemHTML), as a token's Edit value shows them.
    if (grid.classList.contains('cc-cgrid')) {
      grid.insertAdjacentHTML('beforeend', cgridItemHTML({ href: '#' + esc(id), cls: 'cc-card', attrs: ' data-name="' + esc(title.toLowerCase()) + '"', stageCls: 'cc-thumb', stageAttrs: ' aria-hidden="true"', stage: thumb || '', name: esc(title) + (status ? ' ' + statusPill(status) : ''), after: (facts || '') + (cells || '') }));
      var t = grid.lastElementChild; THUMBS[id] = t.querySelector('.cc-thumb'); if (THUMB_RO) THUMB_RO.observe(THUMBS[id]); return t;
    }
    var a = document.createElement('a'); a.className = 'cc-card' + (DATA.ui && DATA.ui.card ? ' ' + DATA.ui.card.cls : ' cc-card--own'); a.href = '#' + id; a.dataset.name = title.toLowerCase();
    // The thumbnail and the name, with how ready it is when the team said so: the group heading says what it is.
    a.innerHTML = '<div class="cc-thumb" aria-hidden="true">' + (thumb || '') + '</div><h3>' + esc(title) + (status ? ' ' + statusPill(status) : '') + '</h3>' + (facts || '') + (cells || '');
    grid.appendChild(a); THUMBS[id] = a.querySelector('.cc-thumb'); if (THUMB_RO) THUMB_RO.observe(THUMBS[id]); return a;
  }
  var fGrid = group('Foundations', GROUPS.foundations || 'The values every component is made of: colours, type, spacing, radii and icons, each the token itself, in every mode.');
  var ramp = ((TOKENS.colors || [])[0] || { items: [] }).items, step = Math.max(1, Math.floor(ramp.length / 5));
  if (FLAT.length) card(fGrid, 'colors', 'Foundations', 'colors', FLAT.length + ' colour tokens, in every mode.', ramp.filter(function (t, i) { return i % step === 0; }).slice(0, 5).map(function (t) { return '<span class="cc-thumb-dot" style="background:var(' + esc(t.var) + ')"></span>'; }).join(''));
  if ((TOKENS.typography || []).length) card(fGrid, 'typography', 'Foundations', 'typography', TOKENS.typography.length + ' text styles.', TOKENS.typography.map(function (t) { return '<span style="' + (t.size ? 'font-size:var(' + esc(t.size.var) + ');' : '') + (t.weight ? 'font-weight:var(' + esc(t.weight.var) + ')' : '') + '">Aa</span>'; }).join(''));
  if ((TOKENS.spacing || []).length) card(fGrid, 'spacing', 'Foundations', 'spacing', TOKENS.spacing.length + ' gap and padding tokens.', '<div class="cc-thumb-col">' + TOKENS.spacing.slice().sort(function (a, b) { return parseFloat(a.value) - parseFloat(b.value); }).filter(function (t, i, all) { return i % Math.max(1, Math.floor(all.length / 4)) === 0; }).slice(0, 4).map(function (t) { return '<span class="cc-thumb-bar" style="width:calc(var(' + esc(t.var) + ') * 4)"></span>'; }).join('') + '</div>');
  if ((TOKENS.radii || []).length) card(fGrid, 'radii', 'Foundations', 'radii', TOKENS.radii.length + ' radius tokens.', TOKENS.radii.slice(0, 4).map(function (t) { return '<span class="cc-thumb-box" style="border-radius:var(' + esc(t.var) + ')"></span>'; }).join(''));
  // An easing's curve, time across and progress up, drawn in the text colour: on the motion page and its card.
  function motionCurve(b) {
    if (!b) return '';
    var x = function (v) { return (2 + v * 36).toFixed(1); }, y = function (v) { return (38 - v * 36).toFixed(1); };
    return '<svg class="cc-motion-curve" viewBox="0 0 40 40" aria-hidden="true"><path class="cc-motion-axis" d="M2 2V38H38"/><path d="M' + x(0) + ' ' + y(0) + 'C' + x(b[0]) + ' ' + y(b[1]) + ' ' + x(b[2]) + ' ' + y(b[3]) + ' ' + x(1) + ' ' + y(1) + '"/></svg>';
  }
  var MOT = DATA.motion || null, motN = MOT ? (MOT.durations || []).length + (MOT.easings || []).length : 0;
  var motTimings = MOT ? (MOT.overview || []).filter(function (r) { return !r.unused && !r.elsewhere; }).length : 0;
  // A text style's sample: a line in small letters and capitals with figures and signs, told with the system's own
  // counts (never a project's name), then its capitals and figures.
  var SPECIMEN = (function () {
    var n = function (v) { return Number(v || 0).toLocaleString('en'); }, comps = SHOWN.length, styles = (TOKENS.typography || []).length, icons = (DATA.icons || []).length;
    return comps && styles ? 'Quick fox: ' + n(comps) + ' components, ' + n(styles) + ' text styles' + (icons ? ' & ' + n(icons) + ' icons' : '') + '. Zero lazy dogs, 100% system!' : 'Jackdaws love my big sphinx of quartz: 1,234,567,890 times!';
  })();
  // An easing as its curve's four numbers: the browser's named ones, or the cubic-bezier the code writes.
  function bezierOf(e) {
    var named = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
    var k = String(e || 'ease').trim().toLowerCase(), m = k.match(/^cubic-bezier\(([^)]+)\)$/);
    if (named[k]) return named[k];
    if (m) { var n = m[1].split(',').map(parseFloat); return n.length === 4 && n.every(function (v) { return isFinite(v); }) ? n : null; }
    return null;
  }
  // The card's preview: the timings the components move with most, each its curve and a dot crossing in its own
  // duration and easing (then resting), from the code's own values; the system's easing tokens when it has no timings.
  function motionThumb() {
    // The curve the components move with most (else the system's first easing), large, and a dot travelling along it:
    // time across, progress up. Nothing to read: the picture is the motion. Still when less motion is asked for.
    var top = (MOT.overview || []).filter(function (r) { return !r.unused && !r.elsewhere && r.ms && r.ms <= 10000; }).slice().sort(function (a, b) { return (b.uses || []).length - (a.uses || []).length; })[0];
    var b = top ? bezierOf(top.easing) : ((MOT.easings || [])[0] || {}).bezier;
    b = b || [0.25, 0.1, 0.25, 1];
    var X = function (v) { return (12 + v * 176).toFixed(1); }, Y = function (v) { return (108 - v * 96).toFixed(1); };
    var d = 'M' + X(0) + ' ' + Y(0) + ' C' + X(b[0]) + ' ' + Y(b[1]) + ' ' + X(b[2]) + ' ' + Y(b[3]) + ' ' + X(1) + ' ' + Y(1);
    return '<div class="cc-thumb-spline"><svg viewBox="0 0 200 120" aria-hidden="true"><path class="cc-thumb-spline-axis" d="M12 12V108H188"/><path class="cc-thumb-spline-curve" d="' + d + '"/></svg><span class="cc-thumb-spline-dot" style="offset-path: path(\'' + d + '\')"></span></div>';
  }
  if (MOT && (MOT.overview || []).length) card(fGrid, 'motion', 'Foundations', 'motion', motTimings ? motTimings + (motTimings === 1 ? ' timing' : ' timings') + ' the components move with.' : motN + ' duration and easing tokens.', motionThumb());
  if ((DATA.icons || []).length) card(fGrid, 'iconography', 'Foundations', 'iconography', DATA.icons.length + ' icons from the system\'s sheet.', DATA.icons.slice(0, 5).map(function (id) { return '<svg width="24" height="24" fill="currentColor" aria-hidden="true"><use href="#' + esc(id) + '"/></svg>'; }).join(''));
  var cGrid = SHOWN.length ? group('Components', GROUPS.components || 'Each one drawn from the code itself, with what Figma and the code agree on. Open one to try it, read how to use it and see where it is used.', SHOWN.length) : null;
  if (cGrid) cGrid.classList.add('cc-cgrid');   // the component grid, as a token's Edit value shows components
  // Its Figma description, else its note, else the props it offers.
  var about = function (c) {
    var d = (c.description || '').replace(/@\w+/g, '').trim() || (c.note || '').trim(); if (d) return d;
    var ps = (c.controls || []).map(function (p) { return p.label; });
    return ps.length ? ps.slice(0, 3).join(', ') + (ps.length > 3 ? ' and ' + (ps.length - 3) + ' more' : '') + '.' : c.role ? 'A ' + c.role + '.' : 'No props yet.';
  };
  // A card for each component the menu listed: a family with no component of its own is one card, named for the
  // family and opening its first member in Figma's order, as its one Status row does (the owner's, 3 December 2026).
  // As a table (the owner's, 3 December 2026), each row says more than its card: the release its last
  // change shipped in and when that was. Shown in the list alone; the grid's cards stay the picture and the name.
  var rowCells = function (c) {
    var f = factsOf(c), v = f.version && /^Merged/.test(f.version) ? 'Not released' : f.version;
    return '<span class="cc-card-cell cc-card-ver">' + (releaseTag(v, true) || esc(v || '—')) + '</span><span class="cc-card-cell cc-card-upd">' + esc(f.changed ? whenDay(f.changedAt) : '—') + '</span>';
  };
  var whenDay = function (iso) { return String(when(iso)).replace(/, \d\d:\d\d$/, ''); };
  var famSeen = {}, famFirst = {};
  COMPONENTS.forEach(function (c) { var f = menuFamily(c); if (f && !famFirst[f]) famFirst[f] = c; });
  if (cGrid) COMPONENTS.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (c) {
    if (inMenu(c)) { card(cGrid, cid(c.name), 'Components', c.name, about(c), '', c.status, '', rowCells(c)); return; }   // its card: the thumbnail and the name only
    var f = menuFamily(c); if (!f || famSeen[f]) return; famSeen[f] = 1;
    var first = famFirst[f] || c; card(cGrid, cid(first.name), 'Components', f, about(first), '', first.status, '', rowCells(first));
  });
  // Components is a page of Foundations (the owner's, 9 December 2026): the components' cards, each opening its page.
  // The same cards as the index's, moved, never a second copy.
  var CSEC = null;
  if (cGrid) { hr(); navLink('components'); navCount('components', cGrid.querySelectorAll(':scope > .cc-card').length); CSEC = section('components', 'Foundations', 'Components', ''); var cGroup = cGrid.parentElement, cHead = cGroup.querySelector(':scope > h3'); if (cHead) cHead.remove(); CSEC.appendChild(cGroup); }
  // Components and Templates show their cards in a grid or as a list (the owner's, 3 December 2026): the page's one
  // switch beside the title, as Prototypes has, kept in the address and on this device.
  function cardsView(sec, grid, key, cols) {
    var what0 = function () { return key === 'templates' ? 'template' : 'component'; };
    var h2 = sec.querySelector(':scope > h2'), bar = document.createElement('div'); bar.className = 'cc-cards-view';
    // Grid or list as two icon buttons in the page's own look, the menu's chosen fill on the one shown (the owner's,
    // 3 December 2026: icons alone, not the system's switch)
    var VIEW_IC = { grid: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/></svg>', list: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 4h7.5M6 8h7.5M6 12h7.5"/><path d="M2.75 4h.01M2.75 8h.01M2.75 12h.01" stroke-width="2"/></svg>' };
    bar.innerHTML = '<span class="cc-view-icons" role="group" aria-label="View">' + ['grid', 'list'].map(function (v) { return '<button type="button" class="cc-view-ic" data-v="' + v + '" aria-pressed="false" aria-label="' + (v === 'grid' ? 'Grid' : 'Table') + '" title="' + (v === 'grid' ? 'Grid' : 'Table') + '"><span class="cc-view-ic-in">' + VIEW_IC[v] + '</span></button>'; }).join('') + '</span>';
    var listOnly = key === 'components';   // Components has its Status column, from the Status table
    // Components shows a list or a bento (the owner's, 6 December 2026): the page's view switch (viewSwitchHTML), where a page's
    // filter chips sit (as on Tokens), and in the bento a search field of its own beside it, the list keeping the search
    // in its Name column.
    var other = 'grid', dflt = listOnly ? 'list' : 'grid';
    if (listOnly) {
      bar = document.createElement('div'); bar.className = 'cc-todo-head cc-cards-head';
      bar.innerHTML = '<div class="cc-cards-filter">' + viewSwitchHTML([{ v: 'list', label: 'Table', mark: 'table' }, { v: 'grid', label: 'Grid', mark: 'bento' }].concat(DATA.componentLinks ? [{ v: 'map', label: 'Map', mark: 'map' }] : []), 'View')   // Grid, never bento (the owner's, 9 December 2026)
        + '</div>';   // no search of its own in the grid (the owner's, 9 December 2026): the list finds in its Name column
      grid.classList.add('cc-bento');
    }
    if (h2) h2.insertAdjacentElement('afterend', bar); else sec.prepend(bar);
    // A component (or a template) is found from the list's own Name column (the owner's, 3 December 2026: in the
    // column, not beside the switch): a search mark beside the column's name opens the head into the page's search
    // field; Escape, or leaving it empty, gives the name back.
    var what = what0();
    var none = null, q = null, clr = null;
    var filter = function () {
      if (!box || !q) return;
      var w = q.value.trim().toLowerCase(), n = 0; clr.hidden = !w;
      Array.prototype.forEach.call(box.querySelectorAll('tbody tr'), function (tr) { var nm = (tr.querySelector('strong') || tr).textContent.toLowerCase(), on = findsIn(nm, w); tr.hidden = !on; if (on) n++; });
      none.hidden = n > 0;
    };
    var findIn = function (th) {
      none = document.createElement('div'); none.className = 'cc-cards-none'; none.hidden = true; none.innerHTML = searchEmptyHTML(what); box.appendChild(none);
      // While it finds, the columns keep the widths they had (the owner's, 3 December 2026: the table never jumps as rows go)
      var hold = function (on) { Array.prototype.forEach.call(th.parentNode.cells, function (c) { c.style.width = on ? c.getBoundingClientRect().width + 'px' : ''; }); };
      var f = columnFind(th, 'Find a ' + what, { input: filter, hold: hold, keep: function (t) { return t.closest && t.closest('tr[data-href]') && box.contains(t); } });
      q = f.q; clr = f.clr;
    };
    // The list is the page's one table style (the owner's, 3 December 2026), never a second look: a row per card, its
    // name alone (no picture, no line under it: the owner's, 3 December 2026), and the columns asked for,
    // from the cells the card holds. A row opens what its card does.
    cols = cols || [key === 'templates' ? 'Template' : 'Name'];
    var box = null;
    // The tile's name without the grid's arrow: the row has its own at its end.
    var nameOnly = function (h) { var c = h.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('.cc-cell-acts'), function (x) { x.remove(); }); return c.innerHTML; };
    var tableOf = function () {
      if (box) return box;
      box = document.createElement('div'); box.className = 'pg-par-card cc-cards-table'; box.hidden = true;
      var body = Array.prototype.map.call(grid.querySelectorAll(':scope > .cc-card'), function (a) {
        var cell = function (c) { var x = a.querySelector('.' + c); return x ? x.innerHTML : ''; }, h = a.querySelector('.cc-cgrid-name, h3');
        return '<tr class="cc-row-open" tabindex="0" data-href="' + esc(a.getAttribute('href')) + '"><td data-sort-value="' + esc(h ? h.textContent.trim() : '') + '"><span class="cc-row-name"><strong>' + (h ? nameOnly(h) : '') + '</strong></span></td>'
          + cols.slice(1).map(function (k, i) { return k === 'Status' ? '<td class="cc-row-status" data-sort-value="9">\u2014</td>' : '<td>' + (cell(({ Version: 'cc-card-ver', Updated: 'cc-card-upd' })[k] || ['cc-card-ver', 'cc-card-upd'][i]) || '—') + '</td>'; }).join('') + '<td class="cc-row-go">' + rowMark() + '</td></tr>';   // each cell where its column's name is
      }).join('');
      box.innerHTML = '<div class="pg-par-scroll"><table class="pg-par-table cc-issues"><thead><tr>' + cols.map(function (k, i) { return '<th' + (i ? '' : ' data-sort-default') + '>' + esc(k) + '</th>'; }).join('') + '<th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + body + '</tbody></table></div>';
      grid.insertAdjacentElement('afterend', box);
      if (listOnly) setTimeout(function () { rowStatus(box); }, 0);   // once the Status table has counted each component's tasks
      setTimeout(function () { findIn(box.querySelector('thead th')); }, 0);   // once the page's sorter has made its name a button (35), the search mark beside it
      var go = function (tr) { if (tr) location.hash = tr.getAttribute('data-href'); };
      box.addEventListener('click', function (e) { if (!e.target.closest('a, button')) go(e.target.closest('tr[data-href]')); });
      box.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-href]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); go(tr); } });
      return box;
    };
    var KEY = 'cc-view-' + key, cur = null, mapOf = null, mapIn = false;   // mapOf: the Components page's Map view (12-c), made when first shown, once its part is in
    var set = function (v, kept) {
      Array.prototype.forEach.call(bar.querySelectorAll('[data-v]'), function (b) { var on = b.getAttribute('data-v') === v; sayChoice(b, on); b.classList.toggle('is-on', on); });
      var list = v === 'list', onMap = v === 'map';
      grid.classList.toggle('cc-card-grid--list', list || onMap);   // the grid away, whichever of the two others is shown
      if (list || box) tableOf().hidden = !list;
      if (onMap && mapIn && !mapOf) mapOf = compsMapHost(sec);
      if (list && box) requestAnimationFrame(function () { Array.prototype.forEach.call(box.querySelectorAll('.cc-row-thumb'), fitThumb); });
      if (!kept) { var shown = onMap ? null : list ? box : grid; if (shown) { shown.classList.remove('cc-view-in'); void shown.offsetWidth; shown.classList.add('cc-view-in'); } }   // the new view eases in, never a jump
      cur = v;
      // Components (the owner's, 6 December 2026): every view has its own link (#components?view=table, ?view=grid; an old ?view=list or ?view=bento link opens its view) and the page opens in the list unless a link names another, so nothing is remembered between visits
      if (!kept) { try { if (listOnly || v === dflt) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) {} if (!sec.hidden) setHashQuery({ view: (listOnly || v !== dflt) ? (v === 'list' ? 'table' : v) : null }); if (mapOf && !onMap && !sec.hidden) mapOf.off(); }   // Table in its link as on its switch, the Tokens page's word for the same view (the owner's, 9 December 2026)
      if (!sec.hidden) Array.prototype.forEach.call(sec.querySelectorAll('.cc-thumb'), function (t) { if (t.querySelector('.cc-thumb-live')) fitThumb(t); });
      if (mapOf) mapOf.show(onMap);
    };
    bar.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) set(b.getAttribute('data-v')); });
    var asked = (function () { try { return new URLSearchParams((location.hash.split('?')[1] || '')).get('view'); } catch (e) { return null; } })(), kept = null;
    if (asked === 'bento') asked = 'grid'; if (asked === 'table') asked = 'list';   // the link says table (an old one list or bento)
    if (!listOnly) { try { kept = localStorage.getItem(KEY); } catch (e) {} }
    var ok = function (v) { return v === 'list' || v === other || (v === 'map' && listOnly && !!DATA.componentLinks); };
    sec._mapReady = function () { mapIn = true; if (cur === 'map' || (listOnly && /^#components\?(.*&)?view=map(&|$)/.test(location.hash))) set('map', true); };   // an old address of the tokens' map on a component is turned to this one only after the page first read it
    set(ok(asked) ? asked : ok(kept) ? kept : dflt, true);
    if (listOnly) window.addEventListener('hashchange', function () {   // a link to a view opens it, even from the page itself; a bare link opens the list
      var h = location.hash.slice(1).split('?'); if (h[0] !== sec.id) return;
      var a = null; try { a = new URLSearchParams(h[1] || '').get('view'); } catch (e) {} if (a === 'bento') a = 'grid'; if (a === 'table') a = 'list';
      var v = ok(a) ? a : dflt; if (v !== cur || v === 'map') set(v, true);
    });
  }
  // A component's status, from everything it still has to do (the owner's, 3 December 2026): the Status table's own
  // count of its tasks, in its words. Ready to fix while one is, Needs a decision while one waits, else Done.
  function rowStatus(box) {
    var by = {}; Array.prototype.forEach.call(document.querySelectorAll('#status tr.cc-mx-row[data-name]'), function (tr) { by[tr.getAttribute('data-name')] = tr; });
    Array.prototype.forEach.call(box.querySelectorAll('tr[data-href]'), function (tr) {
      var td = tr.querySelector('.cc-row-status'), nm = (tr.querySelector('strong') || tr).textContent.trim(), m = by[nm]; if (!td || !m) return;
      var fix = +m.getAttribute('data-fix') || 0, dec = +m.getAttribute('data-dec') || 0, st = fix ? 'todo' : dec ? 'check' : 'done';
      td.setAttribute('data-sort-value', String({ todo: 0, check: 1, done: 2 }[st]) + String(1000 - fix - dec).padStart(4, '0'));
      td.innerHTML = statusHTML(st) + (fix + dec ? ' ' + countHTML(fix + dec) : '');
    });
  }
  if (CSEC) cardsView(CSEC, cGrid, 'components', ['Component', 'Version', 'Status', 'Updated']);   // Status just before Updated (the owner's, 9 December 2026)
  var thumbsShown = function () { return !ov.hidden || !!(CSEC && !CSEC.hidden); };
  // A component's thumbnail is its own preview, drawn small and inert, once its section has drawn it. Never with ?all:
  // the engine measures that page, and a shrunken copy would be read as the component.
  // A row or a cell alone is no table: drawn in one, with the class the system's own table has, so its cells stand apart.
  var TABLE_CLASS = null;
  function inTable(e) {
    if (!/^(TR|TD|TH|THEAD|TBODY)$/.test(e.tagName)) return e;
    if (TABLE_CLASS === null) { TABLE_CLASS = ''; (DATA.components || []).some(function (x) { var m = /<table\b[^>]*\bclass="([^"]+)"/.exec((x.renders && x.renders[0] && x.renders[0].markup) || x.markup || ''); if (m) TABLE_CLASS = m[1]; return !!m; }); }
    var t = document.createElement('table'), at = t; if (TABLE_CLASS) t.className = TABLE_CLASS; t.style.width = 'auto';
    var into = function (tag) { var n = document.createElement(tag); at.appendChild(n); at = n; };
    if (!/^(THEAD|TBODY)$/.test(e.tagName)) into(e.tagName === 'TH' || (e.tagName === 'TR' && !e.querySelector('td')) ? 'thead' : 'tbody');
    if (/^T[DH]$/.test(e.tagName)) into('tr');
    at.appendChild(e); return t;
  }
  function thumbOf(c, src) {
    var at = THUMBS[cid(c.name)]; if (!at || !src || ALL) return; delete THUMB_DUE[cid(c.name)];
    // Its ids made its own: a copy sharing the preview's ids takes the preview's labels (a checkbox's label ticks the
    // thumbnail's box, the one that comes first on the page).
    at.innerHTML = ''; at.__cgridSize = null; var k = inTable(src.cloneNode(true)); uniqueIds(k); k.classList.add('cc-thumb-live'); k.setAttribute('inert', ''); at.appendChild(k);
    rowThumb(cid(c.name), k);
    // Nothing to see as it opens (a bar shown once rows are picked): the first of its cases that paints is its picture,
    // and one that never paints says so rather than leaving its tile empty.
    var cases = (c.renders || []).slice(1).map(function (r) { return r.markup; }).concat(Object.keys(c.slotWords || {}).map(function (n) { return c.slotWords[n]; })).filter(function (m, i, l) { return m && m !== ((c.renders || [])[0] || {}).markup && l.indexOf(m) === i; }).slice(0, 12);
    at.__cgridNext = function () {
      at.__cgridSize = null;   // not fitted until the next one is
      var m = cases.shift(), e = null; if (m) { try { e = inTable(baseElement(c, m)); } catch (x) {} if (!e) return at.__cgridNext(); }
      at.innerHTML = ''; if (!e) { at.__cgridNext = null; at.innerHTML = '<span class="cc-thumb-none">Nothing to see on its own</span>'; rowThumb(cid(c.name), at.firstChild); return; }
      e.classList.add('cc-thumb-live'); e.setAttribute('inert', ''); at.appendChild(e); rowThumb(cid(c.name), e); fitThumb(at);
    };
    if (THUMB_WAIT || thumbsShown()) fitThumb(at);   // the cards hidden: fitted when their page opens (route), nothing to measure before
  }
  // Scaled to fit its card once the overview is on screen (a hidden card has no size to fit). What it draws is measured,
  // not only its own box: a part may reach past it (a modal's buttons wider than its panel, a row wider than its cell),
  // and what a part clips (a list that scrolls) is not drawn. The drawing is then centred in the picture.
  // The list's row picture of a card (Components as a list): a copy of the card's drawing, fitted to the row.
  function rowThumb(id, live) {
    var at = document.querySelector('.cc-cards-table tr[data-href="#' + id + '"] .cc-row-thumb'); if (!at || !live) return;
    var k = live.cloneNode(true); uniqueIds(k); k.style.transform = ''; at.innerHTML = ''; at.appendChild(k);
    if (THUMB_RO) THUMB_RO.observe(at); if (THUMB_WAIT || at.clientWidth) fitThumb(at);
  }
  // A component's picture put anywhere else on the page (an answer that offers a few): a copy of its card's drawing, fitted
  // to the box given. false when nothing is drawn for it yet.
  window.CC_PICTURE = function (at, name) {
    thumbNow(cid(name));
    var from = THUMBS[cid(name)], live = from && from.querySelector('.cc-thumb-live'); if (!live || !live.childElementCount && !live.textContent.trim() && !live.offsetHeight) return false;
    var k = live.cloneNode(true); uniqueIds(k); k.style.transform = ''; at.innerHTML = ''; at.appendChild(k); if (THUMB_RO) THUMB_RO.observe(at); if (at.clientWidth) fitThumb(at); return true;
  };
  // While many are drawn at once (the Components page opening), none is measured until all are in: each one put in the page
  // and measured in turn laid the whole page out again, seconds for a large library.
  var THUMB_WAIT = null;
  function thumbsTogether(draw) {
    var mine = THUMB_WAIT = []; try { draw(); } finally { THUMB_WAIT = null; }
    mine.filter(function (at, i) { return mine.indexOf(at) === i; }).forEach(fitThumb);
  }
  function fitThumb(at) {
    if (THUMB_WAIT) { THUMB_WAIT.push(at); return; }
    var k = at.querySelector('.cc-thumb-live'); if (!k || !at.clientWidth) return;
    // One with no box of its own (display: contents, as a table's row or cell written as an element often is) cannot be
    // measured, moved or scaled: drawn in a box that can.
    if (getComputedStyle(k).display === 'contents') { var bx = document.createElement('div'); bx.className = 'cc-thumb-live'; bx.setAttribute('inert', ''); k.classList.remove('cc-thumb-live'); k.style.transform = ''; k.parentNode.insertBefore(bx, k); bx.appendChild(k); k = bx; }
    stageMode(at);
    // A still picture: a component's own animation (a modal that scales in) would hold its transform over the fit.
    k.style.animation = 'none'; k.style.transition = 'none'; k.style.transform = '';
    // A tile of the component grid (the Components page) is fitted as every grid's tiles are, its size following its
    // component (cgridFit): measured again from the grid's own size each time.
    if (at.classList.contains('cc-cgrid-stage')) { var tl = at.closest('.cc-cgrid-item'); if (tl) tl.classList.remove('is-wide'); at.style.height = ''; cgridFit(at, k); return; }
    // Squeezed to the card, a component can spill out of its own box (a modal's buttons past its panel): it is drawn
    // as wide as its content needs, then scaled down with the rest.
    k.style.width = ''; k.style.maxWidth = '';
    var fill = '';
    var over = k.scrollWidth - k.clientWidth; if (over > 1) { k.style.maxWidth = 'none'; k.style.width = (k.offsetWidth + over) + 'px'; }
    // Nor squeezed so its parts run into each other (a bar's label under its search, the owner's, 3 December 2026): when
    // it needs more room than the card gives, it is drawn at the width its content asks for, then scaled down whole.
    else { var was = k.offsetWidth; k.style.maxWidth = 'none'; k.style.width = 'max-content'; var need = k.offsetWidth; if (need > was + 1) k.style.width = need + 'px'; else { k.style.width = fill || ''; k.style.maxWidth = fill ? 'none' : ''; } }
    // and a part whose words still run past its own box (a label squeezed beside a search) widens it the rest
    for (var tries = 0; tries < 3; tries++) {
      var extra = 0; Array.prototype.forEach.call(k.querySelectorAll('*'), function (e) { var cs = getComputedStyle(e); if (cs.overflowX !== 'visible' || !e.clientWidth) return; var d = e.scrollWidth - e.clientWidth; if (d > extra) extra = d; });
      if (extra <= 1) break; k.style.maxWidth = 'none'; k.style.width = (k.offsetWidth + extra) + 'px';
    }
    var L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
    (function drawn(e) {
      var s = getComputedStyle(e); if (s.display === 'none') return;
      var b = e.getBoundingClientRect();
      if (s.visibility !== 'hidden' && b.width * b.height >= 1) { L = Math.min(L, b.left); T = Math.min(T, b.top); R = Math.max(R, b.right); B = Math.max(B, b.bottom); }
      if (e !== k && s.overflowX !== 'visible' && s.overflowY !== 'visible') return;
      for (var i = 0; i < e.children.length; i++) drawn(e.children[i]);
    })(k);
    if (!(R > L && B > T)) return;
    var a = at.getBoundingClientRect(), kb = k.getBoundingClientRect();
    var pad = at.clientHeight < 100 ? 8 : 24, f = Math.min(1, (at.clientWidth - pad) / (R - L), (at.clientHeight - pad) / (B - T));   // a row's small picture keeps a smaller margin
    var cx = (kb.left + kb.right) / 2, cy = (kb.top + kb.bottom) / 2;
    var tx = (a.left + a.right) / 2 - cx - f * ((L + R) / 2 - cx), ty = (a.top + a.bottom) / 2 - cy - f * ((T + B) / 2 - cy);
    if (f < 1 || Math.abs(tx) > 0.5 || Math.abs(ty) > 0.5) k.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + f.toFixed(3) + ')';
  }
  // Health: the system as a dashboard, how far each area has come weighted into one number, and the
  // components with the most left (fillHealth, from the rows the Status page lists). No task is listed here: they are
  // on the Status page.
  // Prototypes from Figma: whole screens the design team drew in Figma, written with the system's own components
  // (DATA.showroom, each a showroom/<Screen>.vue the project's build draws), shown in the brand and mode chosen. There
  // is no page of their own (the owner's, 23 November 2026: the Showroom left the menu, since no part of the features
  // page names it): each is a prototype whose source is Figma, a row of the Prototypes page that opens its screen on a
  // page of its own (#prototypes/<Screen>), beside what the code still lacks for it (its stand-ins) and where the
  // code's component differs from Figma's. The section built here is the Prototypes page's own (PROTO_HOST), put in
  // its place by the Prototypes page, which adds its list to it.
  var SHOWROOM_CARD = null;   // a Figma prototype's card, for the Prototypes page's grid and a component's Used in
  var PROTO_HOST = null, SCREEN_STATE = null;
  if ((DATA.showroom || []).length) {
    var sr = section('prototypes', 'Prototypes', 'Prototypes', ''); sr.remove();
    PROTO_HOST = sr;
    var brandNameOf = function (k) { var b = ((DATA.brands && DATA.brands.list) || []).filter(function (x) { return x.key === k; })[0]; return b ? b.name : k; };
    var srLead = sr.querySelector(':scope > p');
    var srGrid = document.createElement('div'); srGrid.className = 'cc-card-grid cc-showroom-grid'; sr.appendChild(srGrid);
    var srDetail = document.createElement('div'); srDetail.className = 'cc-showroom-detail'; srDetail.hidden = true; sr.appendChild(srDetail);
    var SCREENS = {}, fits = [], detailFit = null, srMeasured = null;
    var metaOf = function (s) { return [s.brand ? 'Designed in ' + brandNameOf(s.brand) : '', s.modes ? Object.keys(s.modes).map(function (k) { return s.modes[k]; }).join(' · ') : ''].filter(Boolean).join(' · '); };
    // A screen drawn at Figma's size, at the breakpoint Figma's screen is designed at (its Laptop sizes) whatever the
    // window, its colour mode following the page's switch; scaled to the room its box has, never wider.
    // The system's breakpoint switch (its axis with Laptop and Desktop), and a screen's frame at each: the screen is
    // laid out to the frame's width (it is liquid), as tall as Figma's screen in proportion. Auto takes the room there
    // is (Desktop from 1440px, never under Laptop's 1024px); only Laptop and Desktop, the breakpoints these screens hold.
    var BP_AXIS = AXES.filter(function (a) { return !a.colour && a.attr && a.values.some(function (x) { return /^laptop$/i.test(x.label); }); })[0] || null;
    var BP_LABEL = { laptop: 'Laptop', desktop: 'Desktop' };
    var frameOf = function (s, choice, room) {
      var fw = (s.size && s.size[0]) || 1280, fh = (s.size && s.size[1]) || 800, w = choice === 'desktop' ? 1440 : choice === 'laptop' ? fw : Math.max(1024, Math.round(room));
      return { w: w, h: Math.round(w * fh / fw), bp: choice === 'auto' ? (w >= 1440 ? 'desktop' : 'laptop') : choice };
    };
    var setBreakpoint = function (screen, bp) {
      if (!BP_AXIS) return;
      var v = BP_AXIS.values.filter(function (x) { return String(x.label).toLowerCase() === bp; })[0];
      if (v && v.value) screen.setAttribute(BP_AXIS.attr, v.value); else screen.removeAttribute(BP_AXIS.attr);
    };
    // Each screen in a frame of its own, as wide as the screen: its @media rules, its vw and its fixed parts read the
    // screen's width, never the control center's window. The frame carries the page's stylesheets and the page's own
    // attributes (its colour mode, its brand), kept in step as the page switches them; the screen is drawn inside it.
    var SR_FRAMES = [], SR_WAITING = [];
    var srMirror = function (d) {
      var html = d.documentElement;
      Array.prototype.forEach.call(html.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style' && !document.documentElement.hasAttribute(a.name)) html.removeAttribute(a.name); });
      Array.prototype.forEach.call(document.documentElement.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style') html.setAttribute(a.name, a.value); });
    };
    // A frame has a document only once it is in the page, and one moved loads again, empty: each is filled (or filled
    // again, with the same screen) whenever it is in the page with a document that does not hold its screen.
    var srFill = function (fr) {
      var d = fr.contentDocument; if (!d || fr._sgDoc === d) return;
      d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); d.close();
      srMirror(d);
      Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { d.head.appendChild(d.importNode(n, true)); });
      d.documentElement.style.background = 'transparent'; d.body.style.margin = '0'; d.body.style.background = 'transparent'; d.body.style.overflow = 'hidden';
      d.body.appendChild(d.adoptNode(fr._sgScreen));
      fr._sgDoc = d; SR_FRAMES.push(d);
    };
    var srCheck = function () {
      SR_WAITING.forEach(function (fr) { if (fr.isConnected) srFill(fr); });
      SR_WAITING = SR_WAITING.filter(function (fr) { return fr.isConnected || !fr._sgDoc; });   // a drawn frame taken off the page is let go
      SR_FRAMES = SR_FRAMES.filter(function (d) { var fr = d.defaultView && d.defaultView.frameElement; return fr && fr.isConnected && fr._sgDoc === d; });
    };
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () { srCheck(); SR_FRAMES.forEach(srMirror); }).observe(document.documentElement, { attributes: true });
      new MutationObserver(srCheck).observe(document.documentElement, { childList: true, subtree: true });
    }
    // Put in its place before it is drawn when it can be: the screen is its own element from the start, so the page can
    // size it, find its parts and run it, and it is moved into the frame the moment the frame has a document.
    var screenFrame = function (box, markup, key, before) {
      var fr = document.createElement('iframe'); fr.className = 'cc-showroom-frame'; fr.setAttribute('title', 'Screen' + (key ? ': ' + key : ''));
      if (key) fr.dataset.screen = key;
      var screen = document.createElement('div'); screen.className = 'cc-showroom cc-showroom-screen'; if (key) screen.dataset.screen = key;
      screen.innerHTML = markup || '';
      fr._sgScreen = screen; SR_WAITING.push(fr);
      box.insertBefore(fr, before || null);
      if (fr.isConnected) srFill(fr);
      return screen;
    };
    // The frame a screen is drawn in, from the screen (in the frame, or still waiting for it).
    var srOuter = function (screen) {
      var w = screen.ownerDocument.defaultView; if (w && w !== window && w.frameElement) return w.frameElement;
      return SR_WAITING.filter(function (fr) { return fr._sgScreen === screen; })[0] || screen;
    };
    // A box inside a screen in the page's own coordinates: its frame's place, and the frame's scale.
    var srRect = function (el) {
      var r = el.getBoundingClientRect(), w = el.ownerDocument.defaultView, fr = w && w !== window && w.frameElement;
      if (!fr) return r;
      var f = fr.getBoundingClientRect(), k = fr.offsetWidth ? f.width / fr.offsetWidth : 1;
      var left = f.left + r.left * k, top = f.top + r.top * k;
      return { left: left, top: top, width: r.width * k, height: r.height * k, right: left + r.width * k, bottom: top + r.height * k };
    };
    // A screen in its box: its frame (pick, from the room the box has; else Figma's own size), its breakpoint, scaled
    // down only when the frame is wider than the box.
    var drawAt = function (s, screen, box, pick) {
      // On a screen's page the room is its column's (the stage's holder), and the stage hugs the screen drawn in it:
      // a frame narrower than the column leaves no empty band beside the screen.
      var room = function () { return pick && box.parentElement && box.parentElement.classList.contains('cc-showroom-room') ? box.parentElement.clientWidth : box.clientWidth; };
      var named = Object.keys(s.modes || {}).map(function (k) { return String(s.modes[k]).toLowerCase(); });
      AXES.forEach(function (a) { if (a.colour || !a.attr) return; var v = a.values.filter(function (x) { return named.indexOf(String(x.label).toLowerCase()) >= 0; })[0]; if (v && v.value) screen.setAttribute(a.attr, v.value); });
      // Its frame from the start, before the system's components measure the room they have (a table drops its
      // fixed column widths when it thinks it overflows).
      var first = pick ? pick(room() || 1280) : frameOf(s, 'laptop', 0), outer = srOuter(screen);
      var size = function (f) { screen.style.width = f.w + 'px'; screen.style.height = f.h + 'px'; if (outer !== screen) { outer.style.width = f.w + 'px'; outer.style.height = f.h + 'px'; } };
      size(first);
      if (pick) setBreakpoint(screen, first.bp);
      return function () {
        if (box.hasAttribute('data-measuring')) return;   // held still while the build measures it at Figma's size
        if (screen.closest('.cc-showroom-full')) return;   // full browser: the window sizes it, not its place on the page
        var r = room(); if (!r) return;
        var f = pick ? pick(r) : frameOf(s, 'laptop', 0);
        size(f);
        if (pick) setBreakpoint(screen, f.bp);
        var k = Math.min(1, r / f.w); outer.style.transform = 'scale(' + k + ')'; box.style.height = Math.ceil(f.h * k) + 'px';
        if (pick) box.style.width = Math.floor(f.w * k) + 'px';
        screen.dataset.frame = f.bp;
      };
    };
    // The breakpoint: the screen fills the room it has (never under its least), unless the build's measurement asks for
    // Laptop (Figma's).
    var frameChoice = function () { return window.__dseShowroomFrame || 'auto'; };
    // The grid: one card a screen, the screen itself in small (its drawing, nothing in it to reach or read twice).
    // A screen's card: its name and the screen in small; its fit (drawn again to the card's width) on a._fit.
    // The screens' drawings are in a later file (control-center-files.mjs): a card made before it is here gets its screen once
    // it is; the grid's cards wait for the Showroom to open, a card shown elsewhere (a component's Used in) asks for it.
    var srPending = function (s) { return s.markup === '' && !laterHere('showroom'); }, srWaiting = [];
    var srLoad = function () {
      needLater('showroom', function (ok) {
        if (!ok) { openAgain(LATER.showroom); return; }
        srWaiting.splice(0).forEach(function (w) { w(); });
        var at = srDetail.dataset.at; if (at && !srDetail.hidden) { delete srDetail.dataset.at; sr._screen(at); }
        if (typeof refit === 'function') refit();
      });
    };
    var screenCard = function (s, wait) {
      var a = document.createElement('a'); a.className = 'cc-card' + (DATA.ui && DATA.ui.card ? ' ' + DATA.ui.card.cls : ' cc-card--own'); a.href = '#prototypes/' + encodeURIComponent(s.key); a.dataset.screenKey = s.key;
      a.innerHTML = '<h3>' + esc(s.title || s.key) + '</h3>';   // the screen's name alone
      var thumb = document.createElement('div'); thumb.className = 'cc-thumb cc-showroom-thumb'; thumb.setAttribute('aria-hidden', 'true');
      var draw = function () {
        if (!s.markup) return;
        var small = screenFrame(thumb, s.markup); small.setAttribute('inert', ''); srOuter(small).setAttribute('inert', ''); srOuter(small).setAttribute('tabindex', '-1');
        Array.prototype.forEach.call(small.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
        Array.prototype.forEach.call(small.querySelectorAll('a, button, input, select, textarea, [tabindex]'), function (e) { e.setAttribute('tabindex', '-1'); });
        a._draw = drawAt(s, small, thumb); a._draw();
      };
      // Its fit, whenever its screen is drawn: until then, nothing to size.
      if (s.markup || srPending(s)) a._fit = function () { if (a._draw) a._draw(); };
      if (srPending(s)) { srWaiting.push(draw); if (!wait) srLoad(); } else draw();
      a.insertBefore(thumb, a.firstChild);
      return a;
    };
    SHOWROOM_CARD = screenCard;
    // The screens by key. The Prototypes page lists them (its grid takes each card from SHOWROOM_CARD), so the grid
    // here is never shown, and its product filter is the Prototypes page's Product.
    DATA.showroom.forEach(function (s) { SCREENS[s.key] = s; });
    srGrid.hidden = true;
    var refit = function () { fits.forEach(function (f) { f(); }); if (detailFit) detailFit(); };
    // The Prototypes page's cards of these screens, fitted with the rest (sr._fit), and again when its grid is shown.
    sr._fit = function (f) { fits.push(f); }; sr._refit = function () { refit(); };
    var sro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refit) : null; if (sro) sro.observe(sr);
    document.addEventListener('cc-brand', refit);
    // How a screen measured against Figma when the page was built (the build writes it in): how many texts and parts
    // are off, each with how far, as an accordion of its own.
    var fillMeasure = function (box) {
      var r = srMeasured && srMeasured[box.getAttribute('data-measure-for')]; if (!r) return;
      var ok = !r.off;
      box.innerHTML = '<h4>Measured against Figma</h4><p class="cc-showroom-kind">' + (ok ? 'Every text and part within ' + r.tol + 'px of Figma.' : r.off + ' texts or parts more than ' + r.tol + 'px off, the furthest first.') + '</p>' +
        (ok ? '' : '<ul>' + r.lines.slice(0, 30).map(function (l) { var at = l.indexOf(': '); return '<li><details class="cc-acc"><summary><span class="cc-acc-title"><b>' + esc(at > 0 ? l.slice(0, at) : l) + '</b></span><span class="cc-acc-mark" aria-hidden="true"></span></summary><p>' + esc(at > 0 ? l.slice(at + 2) : '') + '</p></details></li>'; }).join('') + '</ul>');
      box.hidden = false;
    };
    window.__dseShowroomMeasure = function (m) { srMeasured = m; Array.prototype.forEach.call(srDetail.querySelectorAll('[data-measure-for]'), fillMeasure); };
    if (window.__dseShowroomMeasured) srMeasured = window.__dseShowroomMeasured;
    window.__dseShowroomKeys = Object.keys(SCREENS);
    // The screens built to run (DATA.showroomLive): loaded once, each mounted where its drawing is when its page opens,
    // so a person uses it as the product does; the drawing stays when it cannot run.
    if (DATA.showroomLive && DATA.showroomLive.js) {
      try {
        var lst = document.createElement('style'); lst.id = 'cc-showroom-css'; lst.textContent = DATA.showroomLive.css || ''; document.head.appendChild(lst);
        var lsc = document.createElement('script'); lsc.textContent = DATA.showroomLive.js; document.head.appendChild(lsc);
      } catch (e) { /* the drawings stay */ }
    }
    // A screen's own page: the screen as wide as the page lets it, what it lacks and where it differs beside it (under
    // it on a narrower window). Drawn when it is first opened, so the grid's page carries one screen at a time.
    // A screen's notes, numbered as their pins on the screen: what the code lacks (a stand-in for now), what this screen
    // corrects, and what it draws as the code has it.
    var NOTE_KIND = { missing: 'Missing in the code', fixed: 'Fixed in this screen', code: 'As the code has it' };
    // A Figma prototype's status, in the Prototypes page's words: Not checked until its screen is drawn, Fix while the
    // code lacks a part of it or draws a part as Figma does not, else Done.
    SCREEN_STATE = function (s) { if (!s.markup && s.markup !== '') return 'not checked'; return (s.missing || []).length || (s.differs || []).some(function (x) { return x.fixedHere === false; }) ? 'fix' : 'done'; };
    var notesOf = function (s) {
      return (s.missing || []).map(function (x) { return { n: x, kind: 'missing', sub: x.kind + (x.standIn ? ', a stand-in for now' : '') }; })
        .concat((s.differs || []).map(function (x) { return { n: x, kind: x.fixedHere === false ? 'code' : 'fixed', sub: x.fixedHere === false ? 'drawn as the code has it' : 'corrected in this screen' }; }))
        .map(function (x, i) { x.no = i + 1; return x; });
    };
    // Where a note's part is on the screen: the element its note points at (at, a selector in the screen's own list),
    // else the one named for it (data-figma, or a stand-in's data-stand-in); a note naming several parts is pinned on
    // the first found, the words in brackets left out.
    var partOf = function (screen, n) {
      if (n.at) { try { var hit = screen.querySelector(n.at); if (hit) return hit; } catch (e) { /* not a selector */ } }
      var names = String(n.name || '').split(/,/).map(function (x) { return x.replace(/\(.*?\)/g, '').trim(); }).filter(Boolean);
      for (var i = 0; i < names.length; i++) {
        var nm = names[i], all = screen.querySelectorAll('[data-figma], [data-stand-in]');
        var el = Array.prototype.find.call(all, function (e) { return e.getAttribute('data-figma') === nm || e.getAttribute('data-stand-in') === nm; });
        if (el) return el;
      }
      return null;
    };
    var noteItem = function (x) {
      // Its part and what differs in a line (say); the whole of it under it, opened.
      return '<li class="cc-note" data-note="' + x.no + '" data-kind="' + x.kind + '"><details class="cc-acc"><summary><span class="cc-note-no cc-pin--' + x.kind + '" aria-hidden="true">' + x.no + '</span><span class="cc-acc-title"><b>' + esc(x.n.name) + '</b><span class="cc-showroom-kind">' + esc(x.n.say || x.sub) + '</span></span><span class="cc-acc-mark" aria-hidden="true"></span></summary><p>' + esc(x.n.what || '') + '</p></details></li>';
    };
    // A screen's page review, under it: the review read from its code (one main action, nothing destructive in front,
    // no card in a card, headings in order), its score and each finding with its line; then, when a model judged it on
    // its screenshot (--judge-pages), each decision named with its verdict, what it saw and the sentence to check,
    // said plainly to be a model's judgment and advisory. The build writes the last judgment in (srJudged).
    var srJudged = window.__dseShowroomJudged || null;
    var VERDICT = { holds: 'Holds', breaks: 'Breaks', unclear: 'Unclear' };
    var reviewHTML = function (s) {
      var rv = s.review, j = (srJudged && srJudged[s.key]) || s.judged;
      if (!rv && !j) return '';
      var acc = function (title, kind, body) { return '<li><details class="cc-acc"><summary><span class="cc-acc-title"><b>' + esc(title) + '</b>' + (kind ? '<span class="cc-showroom-kind">' + esc(kind) + '</span>' : '') + '</span><span class="cc-acc-mark" aria-hidden="true"></span></summary>' + body + '</details></li>'; };
      var out = '<section class="cc-showroom-gaps cc-showroom-review" aria-label="Page review" data-review-for="' + esc(s.key) + '">';
      if (rv) {
        var fs = rv.findings || [];
        out += '<h3>Page review</h3><p class="cc-showroom-kind">Read from its code: ' + esc(String(rv.score)) + '/10. ' + (fs.length ? fs.length + ' thing' + (fs.length === 1 ? '' : 's') + ' a page should not do.' : 'Nothing a page should not do.') + ' Advisory.</p>' +
          (fs.length ? '<ul>' + fs.map(function (f) { return '<li class="cc-showroom-review-row"><span class="cc-acc-title"><b>' + esc(f.message) + '</b>' + (f.line != null ? '<span class="cc-showroom-kind">Line ' + esc(String(f.line)) + '</span>' : '') + '</span></li>'; }).join('') + '</ul>' : '');
      }
      if (j) {
        var jf = j.findings || [], un = j.unjudged || [], when = j.at ? atOf(j.at) : null;
        out += '<h3>Judged by a model</h3><p class="cc-showroom-kind">A model read its screenshot and its code against ' + jf.length + ' named decision' + (jf.length === 1 ? '' : 's') + (when && !isNaN(when) ? ' on ' + dayShort(j.at) : '') + '. Advisory: a person checks each one.</p>' +
          '<ul>' + jf.map(function (f) { return acc(f.label || f.decision, (VERDICT[f.verdict] || f.verdict) + (f.verdict === 'holds' ? '' : ' · ' + f.severity), (f.evidence ? '<p>' + esc(f.evidence) + '</p>' : '') + (f.check ? '<p>Check: ' + esc(f.check) + '</p>' : '')); }).join('') + '</ul>' +
          (un.length ? '<p class="cc-showroom-kind">Not judged: ' + un.map(function (u) { return esc((u.label || u.decision) + ' (' + u.why + ')'); }).join(', ') + '.</p>' : '');
      }
      return out + '</section>';
    };
    window.__dseShowroomJudge = function (j) {
      srJudged = j;
      var box = srDetail.querySelector('[data-review-for]'), s = box && SCREENS[box.getAttribute('data-review-for')];
      if (s) box.outerHTML = reviewHTML(s);
    };
    // A screen's page heads the section as a component's does: the group's tag with Showroom beside it (back to the
    // grid), a back button and the screen's name as the title, its actions at the right level with it.
    var srTitle = sr.querySelector(':scope > h2'), srBadge = sr.querySelector(':scope > .cc-section-badge'), srName = null;
    var srCrumb = document.createElement('a'); srCrumb.className = 'cc-crumb'; srCrumb.href = '#prototypes'; srCrumb.textContent = 'Prototypes'; srCrumb.hidden = true;
    if (srBadge) srBadge.insertAdjacentElement('afterend', srCrumb);
    var srActions = document.createElement('div'); srActions.className = 'cc-section-actions'; srActions.hidden = true; (srTitle || sr).appendChild(srActions);
    // The screen's buttons under the title (Full browser, Differences): on a screen's page only, never on the grid.
    var srSwitch = document.createElement('div'); srSwitch.className = 'cc-size-switch cc-showroom-frames'; srSwitch.hidden = true;
    srSwitch.innerHTML = '<span class="cc-showroom-tools"></span>';   // beside it, the screen's Full browser and Differences
    if (srTitle) srTitle.insertAdjacentElement('afterend', srSwitch);
    // What a screen's page is made of, kept while the Prototypes page's list is hidden around it (cc-at-screen).
    [srBadge, srCrumb, srTitle, srSwitch, srDetail].forEach(function (e) { if (e) e.setAttribute('data-screen-part', ''); });
    var BACK_SVG = BACK_MARK.replace('<svg ', '<svg class="cc-showroom-back-mark" ');
    var headFor = function (s) {
      if (srName == null && srTitle) srName = titleText(srTitle);
      srCrumb.hidden = !s; srActions.hidden = !s; srSwitch.hidden = !s;
      if (srTitle) {
        if (s) { srTitle.classList.add('cc-screen-title'); srTitle.innerHTML = sysButton('a', '', ' href="#prototypes" aria-label="All prototypes"', '', null, BACK_SVG) + '<span>' + esc(s.title || s.key) + '</span>'; }
        else { srTitle.classList.remove('cc-screen-title'); srTitle.textContent = srName; }
        srTitle.appendChild(srActions);
      }
    };
    sr._screen = function (key) {
      var s = SCREENS[key] || null;
      // The Showroom shown: its drawings asked for (each card, and this screen, drawn once they are here).
      if (DATA.showroom.some(srPending)) srLoad();
      // A screen's page, or the Prototypes page's list: the list is hidden while a screen is open (cc-at-screen), never
      // shown again by hand, so what the list hid itself (a view, a filtered row) stays as it was.
      if (srLead) srLead.hidden = !!s; srDetail.hidden = !s; sr._title = s ? (s.title || s.key) : null;
      sr.classList.toggle('cc-at-screen', !!s);
      headFor(s);
      if (!s) { detailFit = null; refit(); return null; }   // its cards sized at once, not a frame later
      // Opened again: the same page, back in its default view (the screen alone, no differences shown).
      if (srDetail.dataset.at === key) { if (srDetail._closeNotes) srDetail._closeNotes(); requestAnimationFrame(refit); return s; }
      srDetail.dataset.at = key;
      var meta = metaOf(s), notes = notesOf(s);
      var count = function (k) { return notes.filter(function (x) { return x.kind === k; }).length; };
      // The filter in a few words, so its choices sit on one line beside the screen.
      var SHORT = { missing: 'Not in code', fixed: 'Fixed', code: 'As code' };
      var kinds = [].concat(['missing', 'fixed', 'code'].filter(count).map(function (k) { return { v: k, label: SHORT[k], count: count(k), say: NOTE_KIND[k] }; }));
      srSwitch.querySelector('.cc-showroom-tools').innerHTML = (s.markup ? sysButton('button', 'Full browser', ' data-full', '', null, FULL_SVG) : '') +
        (notes.length ? sysButton('button', 'Differences', ' data-differences aria-pressed="false" aria-expanded="false" aria-controls="cc-notes-' + esc(s.key) + '"') : '');
      var dBtn = srSwitch.querySelector('[data-differences]'); if (dBtn) dBtn.insertAdjacentHTML('beforeend', countHTML(notes.length));
      srActions.innerHTML = (s.figma ? sysButton('a', 'Figma', ' href="' + esc(s.figma) + '" target="_blank" rel="noopener"', '', null, FIGMA_SVG) : '');
      srDetail.innerHTML = '<div class="cc-showroom-body">' +
          '<div class="cc-showroom-room">' + (s.markup ? '<div class="cc-showroom-stage"><div class="cc-pins" aria-hidden="true" hidden></div></div>' : '<p class="cc-info"><span class="cc-mx-why">' + esc('It could not be drawn: ' + plainWhy(s.why) + '.') + whyTip(s.why) + '</span></p>') + reviewHTML(s) + '</div>' +
          '<div class="cc-showroom-notes" id="cc-notes-' + esc(s.key) + '" hidden>' +
            '<section class="cc-showroom-gaps" aria-label="Where this screen differs from Figma">' +
              (notes.length ? '<div class="cc-notes-top"><div class="cc-showroom-filter"><span class="cc-chips" role="group" aria-label="Show">' + kinds.map(function (k) {
                // Each kind a chip in its pins' colour (the dot is the legend), its count in the badge.
                return '<button type="button" class="cc-chip" data-v="' + esc(k.v) + '" aria-pressed="' + (k.v === 'all') + '"' + (k.say ? ' title="' + esc(k.say) + '"' : '') + '>' + (k.v === 'all' ? '' : '<span class="cc-chip-dot cc-pin--' + esc(k.v) + '" aria-hidden="true"></span>') + esc(k.label) + countHTML(k.count) + '</button>';
              }).join('') + '<button type="button" class="cc-mx-clear" data-v-clear hidden>Clear filters</button></span></div></div>' : '') +   // no All chip (the owner's, 3 December 2026)
              (notes.length ? '<ol class="cc-notes">' + notes.map(noteItem).join('') + '</ol>' : '<p>Nothing: every part is the system\'s own, as Figma draws it.</p>') +
            '</section>' +
          '</div>' +
        '</div>';
      var stage = srDetail.querySelector('.cc-showroom-stage'), screen = null;
      if (stage) screen = screenFrame(stage, s.markup, s.key, stage.firstChild);
      // The breakpoint chosen; while its differences are shown, Figma's own frame (Laptop) fitted to the room left, so the
      // pins sit where Figma drew those parts, and the switch is off.
      var choice = frameChoice(), diffOn = false;
      var fit = stage && screen ? drawAt(s, screen, stage, function (room) { return frameOf(s, diffOn ? 'laptop' : choice, room); }) : null;
      // Full browser: the product alone, filling the browser's window as it will in use (never the display's full
      // screen: a product always runs in a browser); its breakpoint from the window's width. Esc, or the button, brings it back.
      var fullBtn = srSwitch.querySelector('[data-full]');
      if (fullBtn && screen) fullBtn.addEventListener('click', function () {
        var ov = document.createElement('div'); ov.className = 'cc-showroom-full cc-showroom'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', (s.title || s.key) + ', full browser');
        ov.insertAdjacentHTML('beforeend', '<div class="cc-showroom-full-exit">' + sysButton('button', 'Exit full browser', ' data-exit') + '</div>');
        document.body.appendChild(ov);
        // The screen drawn again in a frame of the window's size (a frame moved would load again, empty), in the modes
        // its page draws it in, and run by the system's own code as there.
        var full = screenFrame(ov, s.markup, s.key, ov.firstChild), outer = srOuter(full);
        Array.prototype.forEach.call(screen.attributes, function (a) { if (!/^(class|style|data-screen)$/.test(a.name)) full.setAttribute(a.name, a.value); });
        if (window.__dseShowroom) { try { window.__dseShowroom.mount(full, s.key); } catch (e) { /* the drawing stays */ } }
        var size = function () { full.style.width = outer.style.width = innerWidth + 'px'; full.style.height = outer.style.height = innerHeight + 'px'; setBreakpoint(full, innerWidth >= 1440 ? 'desktop' : 'laptop'); };
        var done = false, back = function () {
          if (done) return; done = true;
          removeEventListener('resize', size); document.removeEventListener('keydown', esc);
          ov.remove();
          refit(); fullBtn.focus();
        };
        var esc = function (e) { if (e.key === 'Escape') back(); };
        size(); addEventListener('resize', size); document.addEventListener('keydown', esc);
        full.ownerDocument.addEventListener('keydown', esc);
        ov.querySelector('[data-exit]').addEventListener('click', back);
        ov.querySelector('[data-exit]').focus({ preventScroll: true });
      });
      // Each note's pin over its part of the screen, placed again whenever the screen is (its size, the brand, the mode).
      var pins = stage && stage.querySelector('.cc-pins'), shown = 'all';
      var item = function (no) { return srDetail.querySelector('.cc-note[data-note="' + no + '"]'); };
      var placePins = function () {
        if (!pins || pins.hidden) return;
        var o = stage.getBoundingClientRect(), taken = {};
        Array.prototype.forEach.call(pins.querySelectorAll('.cc-pin'), function (p) { p.remove(); });
        notes.forEach(function (x) {
          var el = partOf(screen, x.n), li = item(x.no);
          if (li) li.classList.toggle('cc-note--away', !el);
          if (!el || (shown !== 'all' && shown !== x.kind)) return;
          var r = srRect(el), key = Math.round(r.left) + ',' + Math.round(r.top), k = taken[key] = (taken[key] || 0) + 1;
          var pin = document.createElement('span'); pin.className = 'cc-pin cc-pin--' + x.kind; pin.textContent = x.no; pin.dataset.note = x.no;
          pin.style.left = Math.min(o.width - 12, Math.max(12, r.left - o.left + 12 + (k - 1) * 24)) + 'px';
          pin.style.top = Math.min(o.height - 12, Math.max(12, r.top - o.top + 12)) + 'px';
          pin.title = x.n.name;
          pins.appendChild(pin);
        });
      };
      // A note lit on the screen and in the list together: its part outlined, its pin raised, its row marked.
      var light = function (no) {
        Array.prototype.forEach.call(srDetail.querySelectorAll('.cc-pin, .cc-note'), function (e) { e.classList.toggle('is-on', e.dataset.note === String(no)); });
        var old = pins && pins.querySelector('.cc-pin-box'); if (old) old.remove();
        var x = notes[no - 1], el = x && partOf(screen, x.n);
        if (!el || !pins) return;
        var o = stage.getBoundingClientRect(), r = srRect(el), box = document.createElement('span');
        box.className = 'cc-pin-box cc-pin-box--' + x.kind;
        box.style.left = (r.left - o.left) + 'px'; box.style.top = (r.top - o.top) + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
        pins.insertBefore(box, pins.firstChild);
      };
      // A pin clicked: its note in a card beside it on the screen (its line, its kind), and opened in the panel.
      var card = null;
      var closeCard = function () { if (card) { card.remove(); card = null; } };
      var openNote = function (no, pin) {
        closeCard(); light(no);
        var x = notes[no - 1], li = item(no), d = li && li.querySelector('details'); if (!x) return;
        if (d) { d.open = true; li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        if (!pin) return;
        card = document.createElement('div'); card.className = 'cc-pin-card'; card.setAttribute('role', 'note');
        card.innerHTML = '<b>' + no + ' · ' + esc(x.n.name) + '</b><span class="cc-pin-card-kind">' + esc(NOTE_KIND[x.kind]) + '</span><p>' + esc(x.n.say || x.n.what || '') + '</p>';
        pins.appendChild(card);
        var o = stage.getBoundingClientRect(), r = pin.getBoundingClientRect(), right = r.right - o.left + 8 + card.offsetWidth <= o.width;
        card.style.left = Math.max(8, right ? r.right - o.left + 8 : r.left - o.left - 8 - card.offsetWidth) + 'px';
        card.style.top = Math.max(8, Math.min(o.height - card.offsetHeight - 8, r.top - o.top - 8)) + 'px';
      };
      if (pins) {
        pins.addEventListener('mouseover', function (e) { var p = e.target.closest('.cc-pin'); if (p) light(+p.dataset.note); });
        pins.addEventListener('click', function (e) { var p = e.target.closest('.cc-pin'); if (p) { e.stopPropagation(); openNote(+p.dataset.note, p); } });
        stage.addEventListener('click', function (e) { if (card && !e.target.closest('.cc-pin-card')) { closeCard(); light(0); } });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && card) { closeCard(); light(0); } });
      }
      // The screen alone until the person asks for its differences: then the panel beside it and the pins over it.
      var body = srDetail.querySelector('.cc-showroom-body'), panel = srDetail.querySelector('.cc-showroom-notes'), toggle = srSwitch.querySelector('[data-differences]');
      var showNotes = function (on) {
        if (!panel) return;
        panel.hidden = !on; if (pins) pins.hidden = !on; body.classList.toggle('is-open', on);
        diffOn = on;
        if (toggle) { toggle.setAttribute('aria-pressed', on ? 'true' : 'false'); toggle.setAttribute('aria-expanded', on ? 'true' : 'false'); }
        if (!on) { light(0); closeCard(); }
        refit();
      };
      // The panel as tall as the window leaves it: from where it stands (stuck under the title and switch, or lower
      // before the page scrolls) to the window's foot, so the page never scrolls for it.
      var fitQueued = false, fitNotes = function () {
        fitQueued = false;
        if (!panel || panel.hidden) return;
        var t = srTitle, w = srSwitch;
        sr.style.setProperty('--sr-head-h', Math.max(0, (t ? t.getBoundingClientRect().height : 0) + (w && !w.hidden ? w.getBoundingClientRect().height : 0) - 1) + 'px');
        if (window.innerWidth < 901) { panel.style.height = ''; return; }
        // down to where the page's own room under the screen begins, so panel and page end together at the window's foot
        var under = Math.max(0, document.documentElement.scrollHeight - (body.getBoundingClientRect().bottom + window.scrollY));
        panel.style.height = Math.max(0, window.innerHeight - panel.getBoundingClientRect().top - under) + 'px';
      };
      var queueFit = function () { if (!fitQueued) { fitQueued = true; requestAnimationFrame(fitNotes); } };
      window.addEventListener('scroll', queueFit, { passive: true }); window.addEventListener('resize', queueFit); window.addEventListener('cc:bars', queueFit);
      var showNotesFirst = showNotes; showNotes = function (on) { showNotesFirst(on); fitNotes(); };
      if (toggle) toggle.addEventListener('click', function () { showNotes(panel.hidden); });
      showNotes(false);
      srDetail._closeNotes = function () { if (panel && !panel.hidden) showNotes(false); };
      Array.prototype.forEach.call(srDetail.querySelectorAll('.cc-note'), function (li) {
        li.addEventListener('mouseenter', function () { light(+li.dataset.note); });
        li.querySelector('summary').addEventListener('focus', function () { light(+li.dataset.note); });
      });
      // The filter: one kind of note at a time, on the screen and in the list.
      var filter = srDetail.querySelector('.cc-showroom-filter');
      if (filter) Array.prototype.forEach.call(filter.querySelectorAll('.cc-chip'), function (b) {
        b.setAttribute('aria-pressed', b.dataset.v === shown ? 'true' : 'false');
        b.addEventListener('click', function () {
          shown = b.getAttribute('aria-pressed') === 'true' ? 'all' : b.dataset.v; Array.prototype.forEach.call(filter.querySelectorAll('.cc-chip'), function (x) { x.setAttribute('aria-pressed', x.dataset.v === shown ? 'true' : 'false'); });
          filter.querySelector('[data-v-clear]').hidden = shown === 'all';
          setHashQuery({ kind: shown });
          Array.prototype.forEach.call(srDetail.querySelectorAll('.cc-note'), function (li) { li.hidden = shown !== 'all' && li.dataset.kind !== shown; });
          closeCard(); placePins();
        });
      });
      var vClear = filter && filter.querySelector('[data-v-clear]');
      if (vClear) { vClear.hidden = shown === 'all'; vClear.addEventListener('click', function () { var on = filter.querySelector('.cc-chip[aria-pressed="true"]'); if (on) on.click(); }); }
      detailFit = fit ? function () { fit(); placePins(); } : null;   // the screen's size is set at once, so its parts can be found at once
      // Drawn again whenever its own column changes (the differences beside it growing, a window resized): the screen
      // shrinks to the room, never cut.
      var roomEl = srDetail.querySelector('.cc-showroom-room'); if (roomEl && sro) sro.observe(roomEl);
      Array.prototype.forEach.call(srDetail.querySelectorAll('[data-measure-for]'), fillMeasure);
      if (screen && window.__dseShowroom) { try { window.__dseShowroom.mount(screen, s.key); } catch (e) { /* the drawing stays */ } }
      refit(); requestAnimationFrame(refit);
      return s;
    };
  }
  // Status: how the system stands, its four numbers at the top (fillHealth), then everything still open by kind, each
  // with who does it (fillTodo, its lists once the accessibility checks below are defined). Once two pages, Health and
  // Tasks: their addresses open it.
  hr(); navLink('status');

  // A column's own search (the owner's, 3 December 2026): a search mark beside the column's name opens the head into the
  // page's search field. Escape, or leaving it empty, gives the name back, and a press anywhere outside the head closes it,
  // what was typed with it, unless o.keep says the press is on a result. One implementation, every column that finds.
  // Whether a name holds what was typed, word by word: spaces, dashes, slashes, dots and underscores alike, each word
  // anywhere in it, in any order ("neutral 300" finds primitives/Neutral 300 and --primitives-neutral-300; the owner's,
  // 8 December 2026). Every column's search matches with it.
  function findsIn(text, w) {
    var t = String(text || '').toLowerCase(), joined = t.replace(/[\s\-_\/.]+/g, '');
    return String(w || '').toLowerCase().split(/[\s\-_\/.]+/).filter(Boolean).every(function (p) { return t.indexOf(p) >= 0 || joined.indexOf(p) >= 0; });
  }
  function columnFind(th, say, o) {
    th.insertAdjacentHTML('beforeend', '<button type="button" class="cc-btn cc-btn--icon cc-col-find-btn" aria-label="' + esc(say) + '" title="' + esc(say) + '">' + SEARCH_MARK.replace('cc-search-mark', 'cc-col-find-mark') + '</button>'
      + searchField({ say: say, cls: 'cc-col-find', hidden: true }));
    var open = th.querySelector('.cc-col-find-btn'), field = th.querySelector('.cc-col-find'), q = field.querySelector('input'), clr = field.querySelector('.cc-search-clear');
    var hold = o.hold || function () {}, input = function () { clr.hidden = !q.value.trim(); o.input(q.value.trim().toLowerCase()); };
    // One magnifier, carried across (the owner's, 8 December 2026): opening, the field's box fades in as the mark beside the
    // label glides to the field's start, never faded itself; shutting, it glides back and the label fades in. On the page's quick ease (--cc-move-quick), never when
    // motion is turned down.
    var markIn = field.querySelector('.cc-search-mark'), markOut = open.querySelector('.cc-col-find-mark');
    var glide = function (from, to, fade) {
      if (!from || !to || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !to.animate) return;
      var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!a.width || !b.width) return;
      var mv = (getComputedStyle(document.documentElement).getPropertyValue('--cc-move-quick') || '0.2s ease').trim(), ms = parseFloat(mv) * (/ms/.test(mv.split(' ')[0]) ? 1 : 1000) || 200, ease = mv.replace(/^\S+\s*/, '') || 'ease';
      to.animate([{ translate: (a.left - b.left) + 'px ' + (a.top - b.top) + 'px' }, { translate: '0 0' }], { duration: ms, easing: ease });   // translate, not transform: the field's mark keeps its own centring (translateY) as it moves
      // The fade on an even ease and the page's full move (--cc-move), so it reads as a fade, not a cut: the quick ease
      // is nearly there in its first frames (the owner's, 8 December 2026).
      var mf = (getComputedStyle(document.documentElement).getPropertyValue('--cc-move') || '0.3s').trim(), fms = parseFloat(mf) * (/ms/.test(mf.split(' ')[0]) ? 1 : 1000) || 300;
      if (fade) Array.prototype.forEach.call(fade, function (el) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fms, easing: 'ease-in-out' }); });
    };
    var shut = function (back) {
      var at = !field.hidden && markIn ? markIn.getBoundingClientRect() : null;   // where it sits, measured before the field goes
      q.value = ''; input(); th.classList.remove('is-finding'); field.hidden = true; field.style.width = ''; hold(false); if (back) { open.classList.add('is-quiet'); open.focus(); }
      if (at) glide({ getBoundingClientRect: function () { return at; } }, markOut, th.querySelectorAll(':scope > :not(.cc-col-find):not(.cc-col-find-btn)'));
    };   // back on its mark, unringed until a key moves on (the owner's, 3 December 2026)
    open.addEventListener('blur', function () { open.classList.remove('is-quiet'); });
    open.addEventListener('keydown', function () { open.classList.remove('is-quiet'); });
    // o.fixed: the field keeps the width it opened at, whatever its column does as rows come and go (a table drawn
    // again as it narrows, the Tokens page's: the owner's, 10 December 2026). A list that only hides rows holds its
    // columns instead (its hold).
    open.addEventListener('click', function () { var from = markOut && markOut.getBoundingClientRect(); hold(true); th.classList.add('is-finding'); field.hidden = false; if (o.fixed) field.style.width = Math.round(field.getBoundingClientRect().width) + 'px'; q.focus(); glide({ getBoundingClientRect: function () { return from; } }, markIn, [q]); });   // the input fades, the mark (beside it, not in it) does not
    q.addEventListener('input', input);
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); shut(true); } if (e.key === 'Enter' && o.enter) { e.preventDefault(); o.enter(); } });
    q.addEventListener('blur', function () { setTimeout(function () { if (!q.value.trim() && !field.contains(document.activeElement)) shut(false); }, 0); });
    clr.addEventListener('click', function () { q.value = ''; input(); q.focus(); });
    // A head drawn again (its table redrawn as it narrows) is gone from the page: its old search no longer listens.
    document.addEventListener('pointerdown', function (e) { if (th.isConnected && th.classList.contains('is-finding') && !th.contains(e.target) && !(o.keep && o.keep(e.target))) shut(false); });
    // Carried into a head drawn again in its place, open as it was, with what was typed and where the caret was: never
    // built and opened again, which replayed its opening on every key (the owner's, 10 December 2026).
    // Its colours held while its table is drawn again and it moves into the new head: it lost its focus there and eased
    // from its unfocused look back to its focused one on every key, a blink (the owner's, 10 December 2026). Held from
    // before the old head goes until two frames after it is back.
    var hush = function () { if (field.classList.contains('cc-no-ease')) return; field.classList.add('cc-no-ease'); requestAnimationFrame(function () { requestAnimationFrame(function () { field.classList.remove('cc-no-ease'); }); }); };
    var move = function (to, typing) {
      var on = th.classList.contains('is-finding'), a = q.selectionStart, b = q.selectionEnd;
      hush();
      to.appendChild(open); to.appendChild(field); to.classList.toggle('is-finding', on); th = to;
      if (on && typing) { q.focus({ preventScroll: true }); try { q.setSelectionRange(a, b); } catch (e) {} }   // the caret back only while typing, never taken from a panel the press opened
    };
    return { q: q, clr: clr, shut: shut, move: move, hush: hush };
  }
