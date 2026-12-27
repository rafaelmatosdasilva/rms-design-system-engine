  // A component the system defines by its id (a tooltip its script fills, #tt) is one element in the page, as in a
  // product, so the system's own script finds it.
  COMPONENTS.forEach(function (c) { if (/^#[\w-]+$/.test(c.cls || '') && !document.getElementById(c.cls.slice(1))) { var one = document.createElement('div'); one.id = c.cls.slice(1); document.body.appendChild(one); } });
  var refreshers = [];
  // Everything drawn again for a brand or mode change (each page only while it shows: lazyDraw).
  // A panel's head stuck (its content scrolled under it) carries the full-width line.
  document.addEventListener('scroll', function (e) { var d = e.target; if (!d || !d.classList || !d.classList.contains('cc-tk-detail')) return; var h = d.querySelector('.cc-panel-head'); if (h) h.classList.toggle('cc-sticky-edge', d.scrollTop > 0); }, true);
  // A component's page let go: the page, the line before it and its redraw. Opened again, it is built again
  // (route builds any page not in the document), so the sweep lets go of each page it built only to try it: kept, a
  // large system's pages grew the document from 116,000 elements to 682,000, and each try cost more than the last.
  function dropBuilt(sec) {
    (sec._offs || []).splice(0).forEach(function (off) { try { off(); } catch (e) { /* gone already */ } });
    var at = refreshers.indexOf(sec._redraw); if (at >= 0) refreshers.splice(at, 1);
    if (sec._line && sec._line.parentNode) sec._line.parentNode.removeChild(sec._line);
    if (sec.parentNode) sec.parentNode.removeChild(sec);
  }
  // For the build's read of each page (control-center-render.mjs): a component's page it has moved on from is let go,
  // as the sweep lets go of what it tried, so the hundredth page is read as fast as the first.
  window.__ccLetGo = function (id) { var sec = document.getElementById(id); if (sec && BUILDERS[id] && '_line' in sec && pageNow() !== id) dropBuilt(sec); };
  function redrawAll() { refreshers.concat(DRAWERS).forEach(function (r) { try { r(); } catch (e) {} }); }
  // The components' group says how many there are: Components (117).
  if (COMPONENTS.length) { var lab = document.createElement('div'); lab.className = 'cc-nav-label'; lab.dataset.group = 'Components'; lab.innerHTML = 'Components' + countHTML(menuCount()); nav.appendChild(lab); }
  // Each component is its own view, drawn the first time it is opened (every view at once with ?all, as the engine's
  // own checks open the page). Its card's thumbnail is its markup at first, then its drawn preview.
  var ALL = /[?&]all\b/.test(location.search), BUILDERS = {};
  // With ?all&only=a,b only those components are drawn: the engine's accessibility check takes a big system in parts.
  var ONLY = (function () { var m = /[?&]only=([^&]*)/.exec(location.search); return m ? decodeURIComponent(m[1]).split(',') : null; })();
  var MENU_FAMS = {}, FAM_FIRST = {};   // the families already given their one menu entry; each family's first member in Figma's order, as Status opens it
  COMPONENTS.forEach(function (c) { var f = menuFamily(c); if (f && !FAM_FIRST[f]) FAM_FIRST[f] = c.name; });
  COMPONENTS.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (c) {
    BUILDERS[cid(c.name)] = function () {
      hr(); var line = main.lastElementChild;
      var cardEl = buildCard(c); main.appendChild(cardEl); cardEl.hidden = false; cardEl._line = line;
      if (ONLY) cardEl.classList.add('cc-only-keep');
      cardEl._refresh();   // measure after it is in the page: a detached node computes to nothing
      thumbOf(c, cardEl.querySelector('.pg-preview').firstElementChild);
      cardEl._area('play', true);   // a component opens on its Playground
      refreshers.push(cardEl._redraw = lazyDraw(cardEl, cardEl._refresh));   // redrawn on a brand or mode change while it shows, else when it is opened
      return cardEl;
    };
    BUILDERS[cid(c.name)]._c = c;   // drawn once its part is here (needPart)
    if (inMenu(c)) navLink(cid(c.name), c.name);   // a part has its page, opened from its parent's Parts; one only the CSS has, its page from Status
    else { var fam = menuFamily(c); if (fam && !MENU_FAMS[fam]) { MENU_FAMS[fam] = 1; navLink(cid(FAM_FIRST[fam] || c.name), fam); } }
    if (ALL) { if (!ONLY || ONLY.indexOf(c.name) >= 0) BUILDERS[cid(c.name)](); } else { try { thumbOf(c, baseElement(c)); } catch (e) {} }
  });
  // The page's own pages (Status, Activity, Documentation…) are not laid out for a check of some components: they hold
  // copies of every component, so each part measured them all again, and a big system's Activity alone (50,000
  // elements) made a part's every resize take seconds, until the browser stopped answering.
  if (ALL && ONLY) { document.body.classList.add('cc-only'); var onlySt = document.createElement('style'); onlySt.textContent = 'body.cc-only main > :not(.cc-only-keep) { display: none !important; }'; document.head.appendChild(onlySt); }
  if (!COMPONENTS.length && !FLAT.length) { var empty = document.createElement('div'); empty.className = 'cc-empty'; empty.setAttribute('role', 'status'); empty.innerHTML = emptyHTML('none', 'Nothing agreed yet', 'The components show here once Figma and the code agree on one.'); main.appendChild(empty); }

  // The menu. On a wide screen it is always there. On a tablet or a phone the system's own button with three lines,
  // named Menu for a screen reader, sits first in the page's top bar, beside the search and the mode, and opens the
  // sidebar as a panel over the page (the system's overlay), closed by Close menu, the overlay, a link or Escape. The
  // system's name is in the menu, never repeated over the page (the owner's, 29 November 2026).
  (function () {
    var bar = document.getElementById('cc-topbar'), side = document.getElementById('cc-sidebar'), scrim = document.getElementById('cc-scrim');
    document.getElementById('cc-topbar-title').textContent = DATA.title || 'Design system';
    var cbar0 = document.getElementById('cc-controlbar') || bar;
    cbar0.insertAdjacentHTML('afterbegin', sysButton('button', '', ' id="cc-menu" aria-label="Menu"'));
    document.getElementById('cc-menu').insertAdjacentHTML('afterbegin', '<svg class="cc-menu-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>');
    side.querySelector('.cc-sidebar-header').insertAdjacentHTML('afterbegin', sysButton('button', '', ' id="cc-nav-close" aria-label="Close menu"'));
    document.getElementById('cc-nav-close').insertAdjacentHTML('afterbegin', '<svg class="cc-menu-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>');   // its cross, the same size as the menu's three lines
    var menu = document.getElementById('cc-menu'), shut = document.getElementById('cc-nav-close');
    shut.classList.add('cc-nav-close');
    if (DATA.ui && DATA.ui.overlay) scrim.classList.add(DATA.ui.overlay);
    menu.setAttribute('aria-controls', 'cc-sidebar'); menu.setAttribute('aria-expanded', 'false');
    // What sticks to the top of a page (a component's areas) sits under the top bar when one shows.
    var cbar = document.getElementById('cc-controlbar');
    var rootSet = function (k, v) { if (rootSet[k] !== v) { rootSet[k] = v; document.documentElement.style.setProperty(k, v); } };   // the page's root changed only when a value did: each change restyles every element
    var stickTop = function () {
      var h = getComputedStyle(bar).display === 'none' ? 0 : bar.getBoundingClientRect().height;
      rootSet('--cc-topbar-h', Math.max(0, h - 1) + 'px');   // the page's top bar sticks under the menu bar, over its edge
      if (cbar && getComputedStyle(cbar).position === 'sticky') h += cbar.getBoundingClientRect().height;   // the page's top bar too
      h = Math.max(0, h - 1);   // what sticks under the bars tucks under their edge (stuckH)
      rootSet('--cc-sticky-top', h + 'px');
    };
    window.addEventListener('resize', stickTop); window.addEventListener('cc:bars', stickTop); stickTop();   // cc:bars: a bar changed height (38, 37)
    // Measured again whenever a bar changes height (its fonts arriving, a mode or a brand drawn again), so nothing scrolls
    // in a sliver between the bars and what sticks under them.
    if (typeof ResizeObserver !== 'undefined') { var stickRO = new ResizeObserver(stickTop); stickRO.observe(bar); if (cbar) stickRO.observe(cbar); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(stickTop);
    var open = function (on) {
      document.body.classList.toggle('cc-nav-open', on); menu.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) setTimeout(function () { shut.focus({ preventScroll: true }); }, 50); else menu.focus();   // never the search: no keyboard pops up
    };
    menu.addEventListener('click', function () { open(true); });
    shut.addEventListener('click', function () { open(false); });
    scrim.addEventListener('click', function () { open(false); });
    side.addEventListener('click', function (e) { if (e.target.closest('.cc-nav a') && document.body.classList.contains('cc-nav-open')) { document.body.classList.remove('cc-nav-open'); menu.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('cc-nav-open')) open(false); });
  })();

  // Search: the system's own text field in the page's top bar, over everything the page holds (components with their
  // descriptions, annotations and props, every token by its Figma name and variable, type styles, to-dos and
  // sections). While it has words, a flyout under it shows what matches, in what it is set to look in. Escape clears it.
  var sMount = document.getElementById('cc-search');
  if (sMount) {
    sMount.innerHTML = searchParts({ say: 'Search', name: 'Search the control center' });
    var q = sMount.querySelector('input'), qClear = sMount.querySelector('.cc-search-clear');   // the clear button shown while it has words
    var qClearShow = function () { qClear.hidden = !q.value; };
    q.addEventListener('input', qClearShow);
    qClear.addEventListener('mousedown', function (e) { e.preventDefault(); });
    qClear.addEventListener('click', function () { q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); qClearShow(); q.focus(); });
    // The results open in a flyout under the field, over the page: a switch of what to look in (All, Components,
    // Tokens, Icons), then what matches; the navigation stays as it is.
    // While the search is open the page holds still: its loops wait, its animations pause, nothing under it reacts to
    // the pointer, so the search has the whole attention.
    var quiet = function () {};
    var fly = document.createElement('div'); fly.className = 'cc-search-flyout'; fly.hidden = true;
    // Components and tokens, never icons: the Iconography page shows them all at once (the owner's, 1 December 2026).
    var KINDS = [['all', 'All'], ['components', 'Components'], ['tokens', 'Tokens'], ['rules', 'Rules'], ['decisions', 'Decisions']];
    // What to search in, as chips (the page's filters all are).
    fly.innerHTML = '<span class="cc-fd-seg">' + segHTML(KINDS.map(function (k) { return { v: k[0], label: k[1] }; }), 'Search in') + '</span>';
    var scope = 'all';
    var kindOf = function (r) { return /^Component/.test(r.kind) ? 'components' : /^Rule/.test(r.kind) ? 'rules' : /^Decision/.test(r.kind) ? 'decisions' : 'tokens'; };
    var kindChips = Array.prototype.slice.call(fly.querySelectorAll('.cc-fd-seg [data-v]'));
    kindChips.forEach(function (b) { segSelect(b, b.dataset.v === scope); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { scope = b.dataset.v; kindChips.forEach(function (x) { segSelect(x, x === b); }); search(); }); });
    var results = document.createElement('div'); results.className = 'cc-nav cc-results'; results.id = 'cc-results'; results.hidden = true; results.setAttribute('role', 'region'); results.setAttribute('aria-label', 'Search results');
    fly.appendChild(results); sMount.appendChild(fly);
    // Once the results scroll under the chips, the line every stuck bar has, across the flyout.
    fly.addEventListener('scroll', function () { var ch = fly.querySelector('.cc-chips'); if (ch) ch.classList.toggle('cc-sticky-edge', fly.scrollTop > 0); });
    q.setAttribute('aria-controls', 'cc-results');
    var INDEX = null;
    var index = function () {
      if (INDEX) return INDEX;
      INDEX = [];
      var add = function (kind, label, href, find, more) { INDEX.push({ kind: kind, code: more && /^--/.test(more[0] || '') ? (window.CC_TK ? CC_TK.name(more[0]) : more[0]) : '', label: label, href: href, find: find || null, hay: [label].concat(more || []).join(' ').toLowerCase() }); };   /* only components and tokens, each by its own name and values */
      var owned = {};   // tokens already listed under their component, not listed twice
      // The Tokens page's own name for each variable: a component's token list may shorten it (…/icon for …/icon/color).
      var fullName = {}; (typeof ALL_TOKENS !== 'undefined' ? ALL_TOKENS : []).forEach(function (t) { if (t.var && t.figma) fullName[t.var] = t.figma; });
      // Who holds each token: one the components share (button/min-height, held by every button) is named for none of them.
      var ownTk = function (c) { return ((c.ownTokens && c.ownTokens.colors) || []).concat((c.ownTokens && c.ownTokens.sizes) || []); };
      var holders = {}; COMPONENTS.forEach(function (c) { if (cssOnly(c)) return; ownTk(c).forEach(function (t) { var name = (t.var && fullName[t.var]) || t.figma; if (name) (holders[name] = holders[name] || []).indexOf(c.name) < 0 && holders[name].push(c.name); }); });
      var heldBy = function (name, c) { var h = holders[name] || [c.name]; return h.length > 1 ? 'Token shared by ' + h.length + ' components' : 'Token in ' + c.name; };
      COMPONENTS.forEach(function (c) {
        if (cssOnly(c)) return;   // not a component of the code yet: no page to find
        add('Component', c.name, '#' + cid(c.name), null, [c.cls]);   /* by its name and class: not its props, slots or words */
        // A component's own token opens on the Tokens page, chosen, like any other token: found as a token, it is the token
        // that is shown, not the component (the owner's, 15 December 2026). Its component stays in the label.
        ownTk(c).forEach(function (t) { var name = (t.var && fullName[t.var]) || t.figma; if (!name || owned[name]) return; owned[name] = 1; add(heldBy(name, c), name, '#tokens?token=' + encodeURIComponent(name).replace(/%2F/g, '/'), null, [t.var, t.value, t.figma]); });
      });
      // Every token the Tokens page lists, by its name and its variable; found, it opens there chosen (on the map when the
      // map is the view open), its row in view and its details open (the owner's, 6 December 2026).
      var KIND = { colour: 'Colour', color: 'Colour', spacing: 'Spacing', radius: 'Radius', sizing: 'Size', typography: 'Type', number: 'Number', string: 'Text', boolean: 'Switch' };
      (typeof ALL_TOKENS !== 'undefined' ? ALL_TOKENS : []).forEach(function (t) { var name = t.figma || t.var; if (!name || owned[name]) return; add(KIND[t.type] || 'Token', name, '#tokens?token=' + encodeURIComponent(name).replace(/%2F/g, '/'), null, [t.var, t.figma, window.CC_TK && t.var ? CC_TK.name(t.var) : '']); });   // by its code name or its Figma name alike (the owner's, 6 December 2026)
      [['durations', 'Duration'], ['easings', 'Easing']].forEach(function (k) { ((DATA.motion || {})[k[0]] || []).forEach(function (t) { add(k[1], t.figma || t.var, '#motion', t.figma, [t.var, t.value]); }); });
      (TOKENS.typography || []).forEach(function (t) { add('Type style', t.scale, '#tokens', null, ['size', 'weight', 'lh', 'family'].map(function (k) { return t[k] ? [t[k].figma, t[k].var, t[k].value].join(' ') : ''; })); });
      (TOKENS.iconStrokes || []).forEach(function (t) { add('Icon stroke', t.figma, '#iconography', t.figma, [t.var, t.value]); }); 
      // A rule and a decision are found by their words too, and open their own card.
      (RULE_ROWS ? RULE_ROWS() : []).forEach(function (r) { add('Rule', r.says, '#rules?panel=' + encodeURIComponent(r.key), null, [r.area]); }); (DATA.decisions || []).forEach(function (d) { add('Decision' + (d.component ? ' about ' + d.component : ''), d.title || d.what, '#history?panel=dec:' + encodeURIComponent(d.key), null, [d.component, d.by]); });
      return INDEX;
    };
    var pending = null;
    // A token, icon or style found: its own place on the page is brought into view and marked for a moment.
    var reveal = function () {
      if (!pending) return; var f = pending; pending = null;
      var sec = document.getElementById(f.href.slice(1)); if (!sec || !f.find) return;
      var el = Array.prototype.find.call(sec.querySelectorAll('*'), function (k) { return !k.children.length && k.textContent.trim() === f.find; });
      if (!el) return;
      var box = el.closest('.color-chip, .icon-chip, .spacing-row, .radius-chip, tr') || el;
      box.scrollIntoView({ block: 'center' }); box.classList.add('cc-found'); setTimeout(function () { box.classList.remove('cc-found'); }, 1600);
    };
    window.addEventListener('hashchange', function () { setTimeout(reveal, 0); });
    var go = function (r) {
      if (r.href.indexOf('#tokens?token=') === 0) {
        var onMap = /^#tokens\?view=map/.test(location.hash), to = onMap ? r.href.replace('#tokens?', '#tokens?view=map&') : r.href;
        if (location.hash === to) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = to;   // chosen again, even where it already is
        fly.hidden = true; quiet(false); return;
      }
      pending = r;
      if (location.hash === r.href) setTimeout(reveal, 0); else location.hash = r.href;
      if (document.body.classList.contains('cc-nav-open')) { document.body.classList.remove('cc-nav-open'); document.getElementById('cc-menu').setAttribute('aria-expanded', 'false'); }
    };
    var found = [];
    var search = function () {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      fly.hidden = !words.length; results.hidden = !words.length; quiet(!fly.hidden);
      if (!words.length) { results.innerHTML = ''; found = []; return; }
      // Every match counted by kind, each chip's count in its badge; the list shows the chosen kind.
      var hits = index().filter(function (r) { return words.every(function (w) { return r.hay.indexOf(w) >= 0; }); }), per = { all: hits.length };
      hits.forEach(function (r) { var k = kindOf(r); per[k] = (per[k] || 0) + 1; });
      kindChips.forEach(function (b) { var had = b.querySelector('.cc-count'); if (had) had.remove(); b.insertAdjacentHTML('beforeend', countHTML(per[b.dataset.v] || 0)); });
      if (scope !== 'all' && !per[scope]) { scope = 'all'; kindChips.forEach(function (x) { segSelect(x, x.dataset.v === 'all'); }); } found = hits.filter(function (r) { return scope === 'all' || kindOf(r) === scope; })
        // The closest names first; at the same closeness the components before the tokens, so a component is never
        // lost among another's tokens, then as the system lists them.
        .map(function (r, i) { var l = r.label.toLowerCase(); return { r: r, i: i, p: l === words.join(' ') ? 0 : l.indexOf(words[0]) === 0 ? 1 : l.indexOf(words[0]) >= 0 ? 2 : 3, t: ['components', 'tokens', 'rules', 'decisions'].indexOf(kindOf(r)) }; })
        .sort(function (a, b) { return a.p - b.p || a.t - b.t || a.i - b.i; }).map(function (x) { return x.r; }).slice(0, 60);
      results.innerHTML = found.length ? found.map(function (r, n) { return '<a href="' + esc(r.href) + '" data-n="' + n + '"><span class="cc-result"><span class="cc-fd-name">' + (r.code ? '<span class="cc-fd-code">' + esc(r.code) + '</span><span class="cc-fd-figma">' + esc(r.label) + '</span>' : esc(r.label)) + '</span><span class="cc-result-kind">' + esc(r.kind) + '</span></span></a>'; }).join('')
        : '<div class="cc-empty" role="status">' + emptyHTML('search', 'Nothing matches ' + q.value.trim(), 'Check the spelling, or try part of the name.') + '</div>';
    };
    results.addEventListener('click', function (e) { var a = e.target.closest('a[data-n]'); if (!a) return; e.preventDefault(); go(found[+a.dataset.n]); });
    q.addEventListener('input', search);
    // The flyout closes when the focus leaves the search (a click elsewhere, Tab past it) and opens again on its words.
    sMount.addEventListener('focusout', function () { setTimeout(function () { if (!sMount.contains(document.activeElement)) { fly.hidden = true; quiet(false); } }, 0); });
    document.addEventListener('pointerdown', function (e) { if (!sMount.contains(e.target)) { fly.hidden = true; quiet(false); } });   /* a click anywhere else closes it, and the page moves again */
    q.addEventListener('focus', function () { if (q.value.trim()) search(); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { q.value = ''; search(); qClearShow(); }
      if (e.key === 'Enter' && found.length) { e.preventDefault(); go(found[0]); }
    });
  }

  // Global mode controls: every axis on <html>; a change re-reads every card and re-syncs the per-card controls.
  var mount = document.getElementById('mode-controls');
  // The control center's own light and dark button, always there: 37 puts it in the menu's rail.
  if (mount) { var pageBtn = SGModes.pageButton(function () { redrawAll(); SGModes.syncAll(); }); mount.appendChild(pageBtn); SGModes.register(pageBtn); }
  // A change on the page applies to every component: each one's own choice of that mode is dropped, so it follows.
  if (mount && AXES.length) { var pageModes = SGModes.controls(html, function (axis) {
    if (axis && axis.attr) document.querySelectorAll('.pg-preview[' + axis.attr + '], .cc-scope[' + axis.attr + ']').forEach(function (p) { p.removeAttribute(axis.attr); if (axis.colour) p.style.colorScheme = ''; });
    redrawAll(); SGModes.syncAll();
  }, function (a) { return a.attr !== 'data-size'; }); mount.appendChild(pageModes); SGModes.register(pageModes); }   // a size (breakpoint) is switched on each component and section, not for the page
  // The system's brands (DATA.brands, Figma's extended collections): a choice beside the page's mode that puts the brand
  // chosen on everything the page shows of the system (each preview, the Showroom), and its look on the page around it. The
  // system's own values are the first choice; a brand under another is named under it. Remembered on this device only.
  // What the build's drawing could not carry in its markup, given back wherever it appears (a checkbox's indeterminate
  // state, a property set from script, written by the harness as data-dse-indeterminate).
  var domState = function (root) { if (root && root.querySelectorAll) Array.prototype.forEach.call(root.querySelectorAll('input[data-dse-indeterminate]'), function (i) { i.indeterminate = true; }); };
  domState(document);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (ms) { ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) { if (n.matches && n.matches('input[data-dse-indeterminate]')) n.indeterminate = true; else domState(n); } }); }); }).observe(document.body, { childList: true, subtree: true });
  // A select the page draws itself (the brand's): a button with the choice and a list mark, and a list under it, over a
  // select kept for the choice (its change is what acts). A list box as WAI-ARIA has it: the arrow keys, Home and End
  // move, Enter or Space picks, Escape or Tab closes, a click outside closes.
  var LIST_MARK = listMark();
  // Options in groups (an <optgroup>) are a tree: a group is a row that opens onto its own, the one holding the choice open
  // first. A choice says its group in the button (data-full). sel._swatch(value): the colour shown before an option.
  function customSelect(sel, labelId) {
    var wrap = sel.parentElement, id = sel.id + '-list';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cc-select-trigger'; btn.id = sel.id + '-trigger';
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id);
    btn.setAttribute('aria-labelledby', labelId + ' ' + btn.id);
    // Its name inside it, before the choice (Brand  Acme · Retail), when its label is said for a screen reader only.
    var named = document.getElementById(labelId) || (wrap.parentElement && wrap.parentElement.querySelector('[id="' + labelId + '"]'));   // not on the page yet when drawn
    // Open, its list says it again at its top, as a menu's does (menuButton's head), for where the button has no room for it.
    var isNamed = !!named && named.classList.contains('cc-dd-named'), head = isNamed ? '<div class="cc-menu-head" role="presentation" aria-hidden="true"><small>' + esc(named.textContent) + '</small></div>' : '';
    btn.innerHTML = (isNamed ? '<span class="cc-dd-label" aria-hidden="true">' + esc(named.textContent) + '</span>' : '') + '<span class="cc-dd-value"></span>' + listMark();   // read as it is asked for: the page's own Theme choice is drawn before the constant is set
    var list = document.createElement('div'); list.className = 'cc-select-list'; list.id = id; list.setAttribute('role', 'listbox'); list.setAttribute('aria-labelledby', labelId); list.tabIndex = -1; list.hidden = true;
    var shown = {}, swatchOf = function (v) { var c = sel._swatch && sel._swatch(v); return c ? '<span class="cc-token-swatch cc-dd-swatch" style="background:' + esc(c) + '" aria-hidden="true"></span>' : ''; };
    var fill = function () {
      var tree = !!sel.querySelector('optgroup'), role = tree ? 'treeitem' : 'option', group = null, kin = [];
      list.innerHTML = head; list.setAttribute('role', tree ? 'tree' : 'listbox'); btn.setAttribute('aria-haspopup', tree ? 'tree' : 'listbox');
      Array.prototype.forEach.call(sel.options, function (o, i) {
        var up = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;
        if (up && up !== group) {
          var g = document.createElement('div'), key = up.dataset.key; g.className = 'cc-dd-option cc-dd-group'; g.id = id + '-g-' + key; g.dataset.group = key; g.setAttribute('role', 'treeitem'); g.setAttribute('aria-level', '1');
          g.innerHTML = '<span class="cc-dd-tog" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg></span><span class="cc-dd-name">' + esc(up.label) + '</span>';
          list.appendChild(g);
        }
        group = up;
        var opt = document.createElement('div'); opt.className = 'cc-dd-option'; opt.id = id + '-' + i; opt.setAttribute('role', role); opt.dataset.v = o.value; opt.textContent = o.textContent;
        if (tree) { opt.setAttribute('aria-level', up ? '2' : '1'); opt.innerHTML = '<span class="cc-dd-tog" aria-hidden="true"></span><span class="cc-dd-name">' + esc(o.textContent) + '</span>'; if (up) { opt.classList.add('cc-dd-in'); opt.dataset.up = up.dataset.key; opt.setAttribute('aria-label', o.dataset.full || o.textContent); } }
        if (o.dataset.icon) opt.insertAdjacentHTML('afterbegin', '<svg class="cc-dd-pic" aria-hidden="true"><use href="#' + esc(o.dataset.icon) + '"/></svg>');   // an icon shown beside its name
        // An option the select has off is off here too: listed, never chosen, its reason under it when it has a short one.
        if (o.disabled) { opt.setAttribute('aria-disabled', 'true'); if (o.title) opt.title = o.title; if (o.dataset.note) { opt.textContent = ''; var nm = document.createElement('span'); nm.className = 'cc-dd-name'; nm.textContent = o.textContent; opt.appendChild(nm); var nt = document.createElement('span'); nt.className = 'cc-dd-note'; nt.textContent = o.dataset.note; opt.appendChild(nt); } }
        list.appendChild(opt);
      });
    };
    // The colours are put on the rows as they stand, since a row may hold what another part added to it (Edit, Delete).
    var swatches = function () {
      if (!sel._swatch) return;
      Array.prototype.forEach.call(list.querySelectorAll('.cc-dd-option'), function (x) {
        var was = x.querySelector('.cc-dd-swatch'), k = x.dataset.group, first = k && list.querySelector('[data-up="' + k + '"]'), html = swatchOf(k ? first && first.dataset.v : x.dataset.v), tog = x.querySelector('.cc-dd-tog');
        if (was) was.remove(); if (!html) return; if (tog) tog.insertAdjacentHTML('afterend', html); else x.insertAdjacentHTML('afterbegin', html);
      });
    };
    // The groups as they stand: the choice's own open, and each one a person opened or closed as they left it.
    var fold = function () {
      var on = sel.options[sel.selectedIndex], mine = on && on.parentElement.tagName === 'OPTGROUP' ? on.parentElement.dataset.key : null;
      Array.prototype.forEach.call(list.querySelectorAll('[data-group]'), function (g) { var k = g.dataset.group, open = k in shown ? shown[k] : k === mine; g.setAttribute('aria-expanded', open ? 'true' : 'false'); Array.prototype.forEach.call(list.querySelectorAll('[data-up="' + k + '"]'), function (x) { x.hidden = !open; }); });
    };
    fill();
    wrap.appendChild(btn); wrap.appendChild(list);
    var lab = document.getElementById(labelId); if (lab) { lab.removeAttribute('for'); lab.addEventListener('click', function () { btn.focus(); }); }
    var opts = function () { return Array.prototype.slice.call(list.querySelectorAll('.cc-dd-option:not([hidden])')); }, active = -1;   // the rows shown, a group's own among them
    var at = function () { return Math.max(0, opts().findIndex(function (x) { return x.dataset.v === sel.value; })); };
    var setActive = function (i) { var o = opts(); active = Math.max(0, Math.min(o.length - 1, i)); o.forEach(function (x, k) { x.classList.toggle('is-active', k === active); }); if (o[active]) { list.setAttribute('aria-activedescendant', o[active].id); var it = o[active], top = it.offsetTop, bot = top + it.offsetHeight; if (top < list.scrollTop) list.scrollTop = top; else if (bot > list.scrollTop + list.clientHeight) list.scrollTop = bot - list.clientHeight; } };   // the list scrolls to it, never the page
    var sync = function () { var cur = sel.value; var on = sel.options[sel.selectedIndex]; btn.querySelector('.cc-dd-value').textContent = on ? on.dataset.full || on.textContent : ''; var dot = btn.querySelector('.cc-dd-swatch'); if (dot) dot.remove(); if (on && sel._swatch) btn.querySelector('.cc-dd-value').insertAdjacentHTML('beforebegin', swatchOf(cur)); var mark = btn.querySelector('.cc-dd-pic'); if (mark) mark.remove(); if (on && on.dataset.icon) { btn.insertAdjacentHTML('afterbegin', '<svg class="cc-dd-pic" aria-hidden="true"><use href="#' + esc(on.dataset.icon) + '"/></svg>'); btn.title = on.textContent; } else btn.removeAttribute('title'); Array.prototype.forEach.call(list.querySelectorAll('.cc-dd-option[data-v]'), function (x) { x.setAttribute('aria-selected', x.dataset.v === cur ? 'true' : 'false'); }); };
    var open = function () { shown = {}; swatches(); sync(); fold(); list.hidden = false; btn.setAttribute('aria-expanded', 'true'); setActive(at()); list.focus({ preventScroll: true }); document.addEventListener('mousedown', outside, true); };
    var close = function (back) { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); if (back) btn.focus(); };
    var choose = function (i) { var o = opts()[i]; if (!o || o.getAttribute('aria-disabled') === 'true') return; if (o.dataset.group) { shown[o.dataset.group] = o.getAttribute('aria-expanded') !== 'true'; fold(); setActive(i); return; } if (sel.value !== o.dataset.v) { sel.value = o.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); } sync(); close(true); };
    var outside = function (e) { if (!wrap.contains(e.target)) close(false); };
    btn.addEventListener('click', function () { if (list.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) { if (/^(ArrowDown|ArrowUp|Enter| )$/.test(e.key)) { e.preventDefault(); open(); } });
    list.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        // As in any tree: right opens a group or steps in, left closes it or goes back up to it.
        var row = opts()[active], right = e.key === 'ArrowRight'; if (!row || !(row.dataset.group || row.dataset.up)) return; e.preventDefault();
        if (row.dataset.group && (row.getAttribute('aria-expanded') === 'true') !== right) choose(active);
        else if (row.dataset.group && right) setActive(active + 1);
        else if (row.dataset.up && !right) setActive(opts().findIndex(function (x) { return x.dataset.group === row.dataset.up; }));
      }
      else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
      else if (e.key === 'End') { e.preventDefault(); setActive(opts().length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    list.addEventListener('click', function (e) { var o = e.target.closest('.cc-dd-option'); if (o) choose(opts().indexOf(o)); });
    list.addEventListener('mousemove', function (e) { var o = e.target.closest('.cc-dd-option'); if (o) setActive(opts().indexOf(o)); });
    sel.addEventListener('change', sync);
    sync();
    return { sync: sync, refresh: function () { fill(); sync(); } };
  }
  // The system's colour modes (Light and Dark, or a set of themes): a menu in the place and on the pages its brands' Theme
  // menu has (38-b), changing what is drawn from the system and nothing of the control center (the owner's, 25 December
  // 2026). Its name is the team's own word, its collection's in Figma, but for a second Theme beside the brands' menu.
  (function () {
    var ax = AXES.filter(function (a) { return a.colour; })[0]; if (!mount || !ax || ax.values.length < 2) return;
    var brands = DATA.brands && DATA.brands.list && DATA.brands.list.length, name = brands && /^themes?$/i.test(ax.label) ? 'Mode' : ax.label;
    var tWrap = document.createElement('div'), tId = 'cc-theme-select'; tWrap.className = 'cc-brand-ctl cc-theme-ctl';
    tWrap.innerHTML = '<label class="cc-mode-label cc-dd-named" id="' + tId + '-label" for="' + tId + '">' + esc(name) + '</label><span class="cc-dd"><select id="' + tId + '" class="cc-input cc-select-native" tabindex="-1" aria-hidden="true">' +
      ax.values.map(function (v, i) { return '<option value="' + i + '"' + (v.notInCode ? ' disabled title="' + esc(v.label) + ' is in Figma, not in the code yet"' : '') + '>' + esc(v.label) + '</option>'; }).join('') + '</select></span>';
    var tSel = tWrap.querySelector('select'), tDrop = customSelect(tSel, tId + '-label');
    tWrap._sync = function () { tSel.value = String(ax.values.indexOf(SGModes.current(ax))); tDrop.sync(); };
    tSel.addEventListener('change', function () {
      var to = ax.values[+tSel.value]; if (!to) return;
      if (ax.attr) document.querySelectorAll('.pg-preview[' + ax.attr + '], .cc-scope[' + ax.attr + ']').forEach(function (p) { p.removeAttribute(ax.attr); p.style.colorScheme = ''; });
      SGModes.choose(ax, to.value); redrawAll(); SGModes.syncAll();
    });
    mount.appendChild(tWrap); SGModes.register(tWrap); tWrap._sync();
  })();
  var BRANDS = DATA.brands && DATA.brands.list && DATA.brands.list.length ? DATA.brands : null, BRAND_CTL = null;
  if (BRANDS) {
    var bst = document.createElement('style'); bst.id = 'cc-brand-css'; bst.textContent = (BRANDS.faces || '') + '\n' + (BRANDS.css || ''); document.head.appendChild(bst);
    // The brands' embedded fonts, in a later file of their own: loaded the first time a brand is chosen.
    var brandFonts = function () { needLater('fonts', function (ok) { if (ok) bst.textContent = (BRANDS.faces || '') + '\n' + (BRANDS.css || ''); }); };
    // The guide around the previews takes the brand too, its look only: its colours and its corners, read
    // from the page's own map of roles to the system (each --cc-* colour and radius role, and what is made of them, as
    // the lines and a switch's choice), declared again where the brand's values are; its sizes and spacing stay its own.
    (function () {
      // Only what is read from a variable (a fixed colour is the same in any brand); the dark scheme's own as well. Every
      // see-through fill (a1 to a5, a hover, a choice, the menu's) is made again from the brand's own text colour, so each
      // one blends with the brand, never a grey worked out before it.
      var LOOK = /^--cc-(bg|bg-2|surface|bg-2-own|surface-own|stage|text|text-2|muted|border|accent|system-accent|radius(-\w+)?)$/, MADE = /var\(--cc-/, decl = {}, dark = {};
      // Whatever the page makes from those roles that comes out a colour (a fill, a line, a tint), by what it is, never by
      // its name: so any role added later, and any brand's colours, blend the same way. A size made from them stays put.
      var rootCS = getComputedStyle(document.documentElement);
      var isColour = function (k) { var v = rootCS.getPropertyValue(k).trim(); return !!v && !/^-?[\d.]+(px|rem|em|%|s|ms)?$/.test(v) && typeof CSS !== 'undefined' && CSS.supports('color', v) || /^[\w-]+ (solid|dashed) /.test(v); };
      Array.prototype.forEach.call(document.styleSheets, function (sh) {
        var rules; try { rules = sh.cssRules; } catch (e) { return; }
        Array.prototype.forEach.call(rules || [], function (r) {
          // The root's own rules only (:root, with or without its scheme), never a rule for something inside it: the search
          // panel's ":root .cc-finder { --cc-bg: ... }" was once taken for the page's, and every theme lost its background.
          var own = (r.selectorText || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^(:root|:where\(:root\))(\[[^\]]*\])*$/.test(x); });
          if (!r.style || !own.length) return;
          var isDark = own.every(function (x) { return /data-cc-scheme="dark"/.test(x); });
          for (var i = 0; i < r.style.length; i++) { var k = r.style[i], v = r.style.getPropertyValue(k).trim(); if (/^--cc-/.test(k) && /var\(/.test(v) && (LOOK.test(k) || (MADE.test(v) && isColour(k)))) (isDark ? dark : decl)[k] = v; }
        });
      });
      // The panels made from the brand's background and text, in both schemes, as the page's own are.
      ['--cc-bg-2', '--cc-surface'].forEach(function (k) { decl[k] = 'var(' + k + '-own, color-mix(in srgb, var(--cc-text) 3%, var(--cc-bg)))'; delete dark[k]; });
      // Never the brand's font on the page: its words stay the template's own on every brand and theme (the owner's, 1 December 2026).
      var body = Object.keys(decl).map(function (k) { return k + ': ' + decl[k] + ';'; }).join(' ');
      var cst = document.createElement('style'); cst.id = 'cc-brand-chrome';
      var darkBody = Object.keys(dark).map(function (k) { return k + ': ' + dark[k] + ';'; }).join(' ');
      cst.textContent = '[data-brand] .cc-layout { ' + body + ' background: var(--cc-bg); min-height: 100vh; }' + (darkBody ? '\n[data-cc-scheme="dark"][data-brand] .cc-layout { ' + darkBody + ' }' : '');
      document.head.appendChild(cst);
    })();
    var GROUPS = brandGroups(); BRANDS.nameOf = themeName;
    var brandOf = function (k) { return BRANDS.list.filter(function (b) { return b.key === k; })[0] || null; };
    // A brand's own family is drawn when this computer has it, or Google Fonts serves it (asked for once); when neither
    // does, the switch says so: its components are then drawn in the fallback, not the brand's font.
    // Its weights asked as a list, never a range: Google refuses a range wider than the family has (Space Grotesk is
    // 300 to 700, so 100..900 was refused and the theme drew in the fallback), and serves what a list names that it has.
    var asked = {};
    var fontNote = document.createElement('p'); fontNote.className = 'cc-mode-diff'; fontNote.setAttribute('aria-live', 'polite'); fontNote.hidden = true;
    // quiet: its families asked for and nothing said, for a page that draws a brand without choosing it (Themes)
    var checkFonts = function (k, quiet) {
      var fams = (brandOf(k) || {}).fonts || [];
      if (!quiet) fontNote.hidden = true;
      if (!fams.length || !document.fonts) return;
      var has = function (f) { var t = document.createElement('span'); t.textContent = 'mmmmmmmmmmlli'; t.style.cssText = 'position:absolute;visibility:hidden;font-size:40px;font-family:monospace'; document.body.appendChild(t); var a = t.offsetWidth; t.style.fontFamily = '"' + f + '",monospace'; var b = t.offsetWidth; t.remove(); return a !== b; };
      fams.forEach(function (f) {
        if (has(f) || asked[f] || (BRANDS.embedded || []).indexOf(f) >= 0) return;
        asked[f] = true;
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@100;200;300;400;500;600;700;800;900&display=swap'; document.head.appendChild(l);
      });
      if (!quiet) setTimeout(function () {
        var missing = fams.filter(function (f) { return !has(f) && (BRANDS.embedded || []).indexOf(f) < 0; });
        if (html.getAttribute('data-brand') !== k || !missing.length) return;
        fontNote.textContent = missing.join(' and ') + (missing.length === 1 ? ' is' : ' are') + ' not on this computer or on Google Fonts: its components are drawn in the fallback font.';
        fontNote.hidden = false;
      }, 1500);
    };
    var setBrand = function (k) {
      if (k && brandOf(k)) { html.setAttribute('data-brand', k); brandFonts(); } else html.removeAttribute('data-brand');
      try { if (k) localStorage.setItem('cc-brand', k); else localStorage.removeItem('cc-brand'); } catch (e) {}
      setQuery('brand', k && brandOf(k) ? k : 'default');   // the address always names the theme, the default one too
      useA11yTheme(k);
      redrawAll();
      checkFonts(k);
      try { document.dispatchEvent(new CustomEvent('cc-brand', { detail: k })); } catch (e) {}
    };
    var bWrap = document.createElement('div'); bWrap.className = 'cc-brand-ctl';
    var bId = 'cc-brand-select';
    bWrap.innerHTML = '<label class="cc-mode-label cc-dd-named" id="' + bId + '-label" for="' + bId + '">' + (GROUPS.length ? 'Brand' : 'Theme') + '</label><span class="cc-dd"><select id="' + bId + '" class="cc-input cc-select-native" tabindex="-1" aria-hidden="true">' +
      '<option value="">' + esc(themeName('')) + '</option>' +
      // Each brand a group that opens onto its themes, its own values first as its Standard (brand-tree.mjs says which
      // theme is whose). A theme of no brand stands beside them.
      GROUPS.map(function (g) {
        return '<optgroup label="' + esc(g.name) + '" data-key="' + esc(g.key) + '">' + (g.pick ? [{ key: g.key }] : []).concat(g.themes).map(function (t) { return '<option value="' + esc(t.key) + '" data-full="' + esc(themeName(t.key)) + '">' + esc(t.name || 'Standard') + '</option>'; }).join('') + '</optgroup>';
      }).join('') + BRANDS.list.filter(function (b) { return !brandGroupOf(b.key); }).map(function (b) { return '<option value="' + esc(b.key) + '">' + esc(b.name) + '</option>'; }).join('') + '</select></span>';
    var bSel = bWrap.querySelector('select');
    // Each theme's main colour before its name, once the page can say it (36-b-themes-page.js).
    bSel._swatch = function (v) { return window.CC && CC.themeColour && v !== '__ts-new' ? CC.themeColour(v) : null; };
    bSel.addEventListener('change', function () { setBrand(bSel.value); });
    var bDrop = customSelect(bSel, bId + '-label');
    BRAND_CTL = { fonts: function (k) { brandFonts(); checkFonts(k, true); }, select: bSel, set: setBrand, refresh: bDrop.refresh, sync: bDrop.sync };
    var kept = null; try { kept = localStorage.getItem('cc-brand'); } catch (e) {}
    if (URLQ.get('brand') != null) kept = URLQ.get('brand');   // the address's brand first: a shared link opens in it
    bWrap.appendChild(fontNote);
    if (mount) mount.appendChild(bWrap);
    if (kept && brandOf(kept) && bSel.querySelector('option[value="' + kept + '"]')) { bSel.value = kept; setBrand(kept); }
    else setQuery('brand', 'default');
    bDrop.sync();
  }
  // The browser's own setting leads until someone picks a mode: when it changes (the computer goes dark at night, the
  // window narrows), the page and every component not switched by hand follow it.
  AXES.forEach(function (axis) {
    var mq = axis.media && window.matchMedia ? window.matchMedia(axis.media) : null;
    // The measuring page (?all) keeps every drawn component as it is when the colour scheme changes: the engine
    // switches the scheme while it reads them, and a redraw would replace the very elements it is reading.
    if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (!ALL) redrawAll(); SGModes.syncAll(); });
  });
  // The same for a colour mode the page follows the device on itself (the code has no media query for it).
  if (SGModes.prefers && SGModes.prefers.addEventListener) SGModes.prefers.addEventListener('change', function () { if (!ALL && SGModes.follow()) { redrawAll(); SGModes.syncAll(); } });

  // What uses a token (#uses?t=--name): the components that use it in their own rules, then those that use it through
  // another token, each linked to its page. Built the first time it is opened, written again for each token.
  BUILDERS.uses = function () {
    var s = section('uses', 'Token', 'Token', null);
    var named = function (v) {
      var hit = null;
      (TOKENS.colors || []).forEach(function (g) { g.items.forEach(function (t) { if (t.var === v) hit = t.figma; }); });
      ['spacing', 'radii', 'sizing', 'iconStrokes'].forEach(function (k) { (TOKENS[k] || []).forEach(function (t) { if (t.var === v) hit = t.figma; }); });
      (TOKENS.typography || []).forEach(function (t) { ['size', 'weight', 'lh', 'ls', 'family'].forEach(function (k) { if (t[k] && t[k].var === v) hit = t[k].figma; }); });
      return hit;
    };
    var body = document.createElement('div'); body.className = 'cc-uses pg-doc'; s.appendChild(body);
    s._link = function (q) {
      var v = (q && q.get('t')) || '', fig = named(v), u = usesOf(v, fig), val = v ? getComputedStyle(html).getPropertyValue(v).trim() : '';
      var link = function (n) { return '<a class="cc-uses-link" href="#' + esc(cid(n)) + '">' + esc(n) + '</a>'; };
      var by = function (a, b) { return (a.name || a).localeCompare(b.name || b); }, n = u.direct.length + u.via.length;
      s.querySelector('h2').textContent = v || 'Token';
      body.innerHTML = '<p>' + esc(!n ? 'No component uses it.' : (n === 1 ? 'One component uses it' : n + ' components use it') + (u.via.length ? ', ' + (u.direct.length ? u.direct.length + ' in their own rules and ' : '') + u.via.length + ' through another token.' : '.')) + '</p><dl class="pg-updated">' +
        (fig ? '<div><dt>In Figma</dt><dd><p>' + esc(fig) + '</p></dd></div>' : '') +
        (val ? '<div><dt>Its value now</dt><dd><p>' + esc(val) + '</p></dd></div>' : '') +
        '<div><dt>Used by</dt><dd>' + (u.direct.length ? u.direct.slice().sort(by).map(function (x) { return '<p>' + link(x) + '</p>'; }).join('') : '<p>No component uses it in its own rules.</p>') + '</dd></div>' +
        (u.via.length ? '<div><dt>Through another token</dt><dd>' + u.via.slice().sort(by).map(function (x) { return '<p>' + link(x.name) + ', through ' + usesLink(x.through) + '</p>'; }).join('') + '</dd></div>' : '') +
        '</dl>';
    };
    s._link(hashParts().q);
    return s;
  };

  // One view at a time: the overview, a foundation or a component, by the address (#c-badge), so each can be shared.
  // With ?all every view shows, one after another, as before.
  var links = document.querySelectorAll('.cc-nav a');
  // The page opens on Status; the index is not in the menu and its address opens Status too.
  function homeId() { return document.getElementById('status') || (typeof BUILDERS !== 'undefined' && BUILDERS.status) ? 'status' : 'index'; }
  // The component panel's page loaded once the page has settled and the browser is idle, so the first component opens at once.
  (function () { var go = function () { setTimeout(function () { (window.requestIdleCallback || setTimeout)(preloadComponentPanel); }, 1500); }; if (document.readyState === 'complete') go(); else window.addEventListener('load', go); })();
  // Where the page shown starts, from the top of the document (under the bars, past the page's own padding): its
  // sections' scroll margin, so the browser's own jump to the section the address names (#status, once the page has
  // loaded) leaves the page at its top. Measured again as the bars or the page change size; not with ?all.
  function pageTop() {
    var s = ALL ? null : main.querySelector(':scope > section:not([hidden])');
    if (s) html.style.setProperty('--cc-page-top', Math.max(0, Math.round(s.getBoundingClientRect().top + window.scrollY)) + 'px');
  }
  if (!ALL && window.ResizeObserver) new ResizeObserver(pageTop).observe(main);
  // The page shown while a component's part loads (a moment), never a blank one: its name, then that it is loading, or
  // that its part could not be read (a file missing beside the page, once the page has been opened again: openAgain).
  // The component's own page replaces it.
  function partWaitPage(c, failed) {
    var s = document.getElementById('cc-part-wait');
    if (!s) { s = document.createElement('section'); s.id = 'cc-part-wait'; s.className = 'cc-section'; main.appendChild(s); }
    s.innerHTML = '<div class="cc-section-badge">Components</div><h2>' + esc(c.name) + '</h2><p class="' + (failed ? 'pg-missing' : 'pg-dim') + '" role="status">' +
      esc(failed ? 'Its details could not be loaded: ' + PARTS[c.name] + ' is not beside the page, or the connection dropped. Open the page again.' : 'Loading its details…') + '</p>';
    Array.prototype.forEach.call(main.children, function (k) { if (k.matches('section, .cc-hr')) k.hidden = k !== s; });
    pageTop();
  }
  // Where each address was left, so Back lands where the person was reading and not at the top of the page. Taken as
  // the address changes, which is the one moment the page has not scrolled itself yet, and kept for this visit only.
  var SCROLL = {}, backTo = null;
  // Putting a scroll back needs the page to be tall enough to take it, and this page grows while it draws (Status
  // fills as each component is tried). One frame after the page is shown was a guess at when that is done, and on a
  // machine drawing slowly the scroll was clamped to the top and never tried again, so Back landed at the top, the
  // one thing this exists to stop. It is tried until it sticks, or until the page has stopped growing and plainly
  // cannot take it. Only from where the page asked for is already the one shown: tried earlier it lands on the page
  // being left, reads as done, and the router scrolls to the top after it.
  // What was being read when an address was left: the row, card or paragraph at the middle of the window, its words
  // and how far down the window it stood. The scroll's own number is not enough: on the way back the title steps to its
  // small size and the bars under it are measured again (up to 380 ms later), and the browser keeps whatever is under
  // the window still by moving the scroll a little, so the same number landed on a slow machine 16 px from what the
  // person was reading, another line of the same card.
  var READ = {};
  var READ_BOX = 'tr, .cc-health-tile, li, p, h2, h3';
  function readingNow() {
    var el = document.elementFromPoint(Math.round(window.innerWidth * 0.6), Math.round(window.innerHeight / 2));
    var box = el && el.closest(READ_BOX);
    if (!box || !main.contains(box)) return null;
    return { box: box, tag: box.tagName, words: box.textContent.replace(/\s+/g, ' ').trim().slice(0, 60), top: box.getBoundingClientRect().top };
  }
  // The same content found again: the element itself, or, drawn again since (Status fills as components are tried), the
  // one of its kind on the page shown whose words begin the same.
  function foundAgain(r) {
    if (r.box.isConnected && r.box.offsetParent !== null) return r.box;
    var shown = Array.prototype.find.call(main.children, function (e) { return e.matches('section') && !e.hidden; });
    if (!shown) return null;
    return Array.prototype.find.call(shown.querySelectorAll(r.tag), function (e) { return e.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) === r.words; }) || null;
  }
  // Holds that content where it stood while the page around it settles, then lets go: a key, a wheel, a touch or a press
  // ends it at once, so a person's own scroll is never taken back. Only a small move is made (what the title and bars
  // change), never a jump to content found far away.
  function keepReading(at) {
    var r = READ[at]; if (!r) return;
    var moved = false, frames = 0, kinds = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    var stop = function () { moved = true; };
    kinds.forEach(function (k) { window.addEventListener(k, stop, { passive: true }); });
    (function hold() {
      var el = !moved && (location.hash || '#') === at ? foundAgain(r) : null;
      if (el) { var d = Math.round(el.getBoundingClientRect().top - r.top); if (d !== 0 && Math.abs(d) <= 120) window.scrollBy(0, d); }
      if (!el || ++frames > 45) { kinds.forEach(function (k) { window.removeEventListener(k, stop, { passive: true }); }); return; }
      requestAnimationFrame(hold);
    })();
  }
  function putBack(y, at) {
    var tries = 0, lastH = -1, still = 0;
    (function go() {
      if ((location.hash || '#') !== at) return;
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) <= 2) { keepReading(at); return; }
      var h = document.documentElement.scrollHeight;
      still = h === lastH ? still + 1 : 0;
      lastH = h;
      // Gives up when the page stops growing, never on a clock: a page still drawing is worth another frame, one
      // that has finished and is still too short never will be.
      if (++tries > 600 || still > 20) return;
      requestAnimationFrame(go);
    })();
  }
  // The browser's own jump to the address's section can come after the router's scroll to the top, measured against a
  // page still settling (on macOS, two pixels down, where every page opens at its top). It lands with the navigation, in
  // the first frames: a scroll there is undone, and nothing later is, so a person's scroll or a script's is never taken
  // back. A key, a wheel, a touch or a press in those frames ends it at once.
  function holdTop(at) {
    var moved = false, kinds = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    var stop = function () { moved = true; };
    var jump = function () { if (!moved && (location.hash || '#') === at && window.scrollY !== 0) window.scrollTo(0, 0); };
    kinds.forEach(function (k) { window.addEventListener(k, stop, { passive: true }); });
    window.addEventListener('scroll', jump, { passive: true });
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      kinds.forEach(function (k) { window.removeEventListener(k, stop, { passive: true }); });
      window.removeEventListener('scroll', jump, { passive: true });
    }); });
  }
  // A page opened by a link starts at its top. A link and Back fire the same events here, so the kind of navigation is
  // kept where the browser tells it.
  var LINKED = false;
  if (window.navigation) navigation.addEventListener('navigate', function (e) { if (e.navigationType === 'push') LINKED = true; else if (e.navigationType === 'traverse') LINKED = false; });
  window.addEventListener('popstate', function () {
    var at = location.hash || '#', y = SCROLL[at];
    if (!(y > 0) || LINKED) return;
    backTo = y;
    // Browsers differ on whether popstate or hashchange comes first, so the scroll is put back from here too, once
    // the page the address asks for is the one shown.
    requestAnimationFrame(function () { requestAnimationFrame(function () { if ((location.hash || '#') === at && backTo === y) { backTo = null; if (window.CC.settleTitle) window.CC.settleTitle(y); window.scrollTo(0, y); keepReading(at); } }); });
  });
  function route(e) {
    // Kept under the address being left as it read then, from the browser's own record of it: the page rewrites its
    // address in place (an old #health made #status, a filter or a sort written in), and the address last routed was
    // then not the one Back returns to, so Back found nothing kept and landed at the top.
    var was = e && e.oldURL ? (e.oldURL.indexOf('#') >= 0 ? e.oldURL.slice(e.oldURL.indexOf('#')) : '#') : route.hash;
    if (was && was !== (location.hash || '#')) { SCROLL[was] = window.scrollY; READ[was] = window.scrollY > 0 ? readingNow() : null; }
    route.hash = location.hash || '#';
    if (!location.hash || /^#(index|overview)$/.test(location.hash)) { if (homeId() !== 'index') history.replaceState(null, '', location.search + '#' + homeId()); }
    else if (/^#(documentation|coverage|intent-layer|for-agents)$/.test(location.hash)) history.replaceState(null, '', location.search + (document.getElementById('documentation') ? '#documentation' : '#status/documentation'));   // the address says where it lives now: the Documentation page, else (no intent layer) the Status page's
    else if (/^#(changelog|whats-new|changes-in-Figma)([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#history' + location.hash.replace(/^#(changelog|whats-new|changes-in-Figma)/, ''));   // Activity was once History, before that the Changelog, and held the changes made in Figma from 23 November 2026
    else if (/^#brand-kit([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#identity' + location.hash.replace(/^#brand-kit/, ''));   // Identity was once the brand kit
    else if (/^#construction([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#rules' + location.hash.replace(/^#construction/, ''));   // Rules was once Construction
    else if (/^#(colors|spacing|radii)([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#tokens');   // their values are on Tokens, and Identity draws them (Typography is a page of its own again since 3 December 2026)
    else if (/^#in-use([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#prototypes');   // the screens built with the system are prototypes from Figma, and each component says where it is used
    else if (/^#showroom([\/?]|$)/.test(location.hash)) history.replaceState(null, '', location.search + '#prototypes' + location.hash.replace(/^#showroom/, ''));   // the Showroom's screens are prototypes from Figma now
    else if (/^#(todo|tasks|health)([\/?]|$)/.test(location.hash)) history.replaceState(null, '', '#status' + location.hash.replace(/^#(todo|tasks|health)/, ''));   // the page was once To do, then Tasks and Health
    var at = hashParts(), id = at.id || homeId(), built = !!document.getElementById(id);
    // A component whose part is not here yet: its page says so while it loads, then is drawn as the address asks.
    var partOf = !built && BUILDERS[id] && BUILDERS[id]._c;
    if (partOf && needPart(partOf, function (ok) { if ((hashParts().id || homeId()) !== id) return; if (ok) route(); else if (!openAgain(PARTS[partOf.name])) partWaitPage(partOf, true); })) { partWaitPage(partOf, false); return; }
    if (!built && BUILDERS[id]) BUILDERS[id]();
    // An area named in the address (#c-chip/accessibility) opens on it; moving to another component opens its Playground.
    // The area first, then what the address sets in it: a component already drawn writes its address from the area it
    // shows, and the one it showed before would be written over the one asked for.
    var sec0 = document.getElementById(id);
    if (sec0 && sec0._area && (at.area || (id !== route.last && built))) sec0._area(at.area || 'play', true);
    if (built && sec0 && sec0._link) sec0._link(at.q);
    // Opened on an area filtered (#c-chip/accessibility?st=todo): its chip chosen once that area has its rows.
    var stWant = at.q && at.q.get('st');
    if (sec0 && stWant) (function pick(n) { var chip = sec0.querySelector('.pg-area:not([hidden]) .cc-chip[data-st="' + stWant + '"]'); if (chip) { if (chip.getAttribute('aria-pressed') !== 'true') chip.click(); } else if (n < 40) setTimeout(function () { pick(n + 1); }, 250); })(0);
    route.last = id;
    var target = document.getElementById(id) && document.getElementById(id).matches('main > section') ? document.getElementById(id) : document.getElementById(homeId()) || document.getElementById('index');
    if (target._screen) target._screen(at.slug);   // Prototypes: its list, or the Figma prototype's page the address names (#prototypes/<Screen>)
    // The filter and the panel the address names, once they are drawn: the page bar's chip (show), a Showroom screen's
    // kind of note (kind), the side panel (panel).
    // A source Activity once had apart (the intent layer, the contracts) opens on the one it is under now.
    var qWant = function (k) { var v = at.q && at.q.get(k); return k === 'show' && (id === 'history' || at.area === 'log' || at.area === 'history') && LOG_WAS[v] || v; };
    if (qWant('show')) whenThere(function () { return target.querySelector('.pg-area:not([hidden]) .cc-todo-head .cc-chip[data-chip="' + qWant('show') + '"], .cc-todo-head .cc-chip[data-chip="' + qWant('show') + '"], .cc-todo-head .cc-dd-option[data-chip="' + qWant('show') + '"]'); }, function (c) { if (c.getAttribute('aria-pressed') !== 'true' && c.getAttribute('aria-selected') !== 'true') c.click(); });   // a chip, or an option of a bar's list (History's Source)
    if (qWant('in')) whenThere(function () { return target.querySelector('.cc-todo-head .cc-dd-option[data-pb-in="' + qWant('in') + '"], .cc-todo-head .cc-dd-option[data-uo="brand"][data-v="' + qWant('in') + '"]'); }, function (c) { if (c.getAttribute('aria-selected') !== 'true') c.click(); });   // the Brand filter
    if (qWant('kind')) whenThere(function () { return target.querySelector('.cc-showroom-filter .cc-chip[data-v="' + qWant('kind') + '"]'); }, function (c) { if (c.getAttribute('aria-pressed') !== 'true') c.click(); });
    var panelWant = qWant('panel'), openPanel = Array.prototype.find.call(document.querySelectorAll('.cc-comp-panel'), function (p) { return p._open; }) || document.querySelector('.cc-comp-panel:not([hidden])');   // the one open, of the page's panels
    // Back from a panel: the address no longer names it, so it closes, the page under it as it was.
    if (!panelWant && openPanel && openPanel._open && openPanel._key) { var x = openPanel.querySelector('.cc-comp-panel-close, .cc-panel-close, [aria-label="Close"]'); if (x) x.click(); }
    if (panelWant && !(openPanel && openPanel._open && openPanel._key === panelWant)) whenThere(function () {
      // Asked no longer (the panel was closed, or the person went elsewhere, while its row was still being drawn): it
      // stops trying, so it never opens again over the page now showing and writes itself back into the address.
      var now = hashParts(); if (!now.q || now.q.get('panel') !== panelWant) return true;
      // A rule's panel (cx:<id>) opens wherever its row is, the Rules page or a component's Rules area.
      // A documentation row's (doc:<file>) wherever its row is too, the Documentation page or a component's area, and a
      // decision's (dec:<key>) the same, the Decisions page's or a component's Decisions area.
      return /^doc:/.test(panelWant) ? ((target._openKey && target._openKey(panelWant)) || !!(DOC_PAGE && DOC_PAGE.open(panelWant))) : /^row:/.test(panelWant) ? openRowKey(panelWant) : /^cx:/.test(panelWant) ? !!(RULES_PAGE && RULES_PAGE.open(panelWant)) : /^dec:/.test(panelWant) ? !!(DEC_PAGE && DEC_PAGE.open(panelWant)) : /^tke:/.test(panelWant) ? !!(tkEditOpen && tkEditOpen(panelWant)) : /^tk:/.test(panelWant) ? !!(tkPanelOpen && tkPanelOpen(panelWant)) : !!(target._openKey && target._openKey(panelWant));   // any other page's own (req:, proto:), by the page itself
    }, function () {});
    if (!ALL) Array.prototype.forEach.call(main.children, function (k) { if (k.matches('section, .cc-hr')) k.hidden = k !== target; });
    pageTop();
    links.forEach(function (a) { var on = a.getAttribute('href').slice(1) === target.id; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (target.id === 'index' || target.id === 'components') Object.keys(THUMBS).forEach(function (k) { fitThumb(THUMBS[k]); });
    if (target._dirty) { var drawNow = target._dirty; target._dirty = null; drawNow(); }   // drawn now it shows
    // Its tag says the menu group it sits under (System, Foundations, Components), whatever that label says.
    var tLink = nav.querySelector('a[href="#' + target.id + '"]'), tGroup = tLink && tLink.previousElementSibling;
    while (tGroup && !tGroup.classList.contains('cc-nav-label')) tGroup = tGroup.previousElementSibling;
    var tTag = target.querySelector('.cc-section-badge'); if (tTag && tGroup) tTag.textContent = tGroup.dataset.group || tGroup.textContent;
    if (target.id === 'status') { openTodoKind(at.slug, at.q); setTimeout(a11ySweep, 300); }   // its accessibility number and tasks wait on the try
    if (target.id === 'accessibility') { fillA11yPage(); setTimeout(a11ySweep, 300); }   // every row of it waits on the try too
    underTitle(target);
    // A section's own action level with its title, as a component's Figma and Code links are.
    Array.prototype.forEach.call(target.querySelectorAll(':scope > .cc-section-actions'), function (box) { var t = target.querySelector(':scope > h2'); if (t) box.style.top = (t.offsetTop + (t.offsetHeight - box.offsetHeight) / 2) + 'px'; });
    // Each switch on the page shown says the mode its part is really in: a component's own was set before its page was
    // in the document, when it could not see the page's mode.
    SGModes.syncAll();
    if (!ALL) {
      // Only a page opened (another one than the last): drawn again in place (the Status page filling as components are
      // tried), it keeps where the person is, their scroll and their focus.
      var page = target.id + (target._screen ? '/' + (target._title ? at.slug : '') : ''), fresh = route.at !== page; route.at = page;
      // Every page opens at its top, the browser's own jump to the address's section undone - except on Back or
      // Forward to an address this visit already showed, which lands where the person left it.
      if (fresh) { var y = backTo || 0; backTo = null; if (window.CC.settleTitle) window.CC.settleTitle(y);   /* a page opened at its top shows its title at full size at once, never growing from the size the last page left it at */ window.scrollTo(0, y); if (y > 0) putBack(y, location.hash || '#'); else holdTop(location.hash || '#'); }
      var h = target.querySelector('h1, h2'); document.title = (target._title ? target._title + ' · ' + (srName || 'showroom') + ' · ' : (h && target.id !== 'index' ? titleText(h) + ' · ' : '')) + (DATA.title || 'Design system') + ' · Living control center';
      if (h && route.ran && fresh) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    route.ran = true; nudge();
  }
  // Every page's title is its name in the menu (Status, Identity, Colors): one name for one place.
  Array.prototype.forEach.call(nav.querySelectorAll('a[href^="#"]'), function (a) {
    var sec = document.getElementById(a.getAttribute('href').slice(1)); if (!sec || sec.classList.contains('pg-card-section')) return;
    var h = sec.querySelector('h1, h2'), name = a.textContent.replace(/\s*\(\d+\)$/, '').trim();
    if (!h || !name) return;
    var words = Array.prototype.find.call(h.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
    if (words) words.nodeValue = name; else if (!h.children.length) h.textContent = name;   // the actions it holds stay
  });
  // The columns' widths: each dragged from the line beside it (the arrow keys on it, 16px a press), one width for every
  // component, kept in this browser. A double click (or Escape) gives back the width the page chose. Two lines (the
  // owner's, 8 December 2026): the properties' at the stage's left, the layers' and code's at its right.
  (function () {
    var root = document.documentElement;
    var SIDES = {
      side: { panel: '.pg-panel--side', other: '.pg-panel--props', key: 'cc-panel-w', prop: '--pg-panel-w', cls: 'cc-panel-sized', min: 240 },
      props: { panel: '.pg-panel--props', other: '.pg-panel--side', key: 'cc-props-w', prop: '--pg-props-w', cls: 'cc-props-sized', min: 240 }
    };
    var sideOf = function (grip) { return SIDES[grip.classList.contains('pg-panel-grip--props') ? 'props' : 'side']; };
    // From its own least (k.min: each side down to 240px, the owner's, 8 December 2026: they could only grow) to as
    // wide as the stage leaves.
    var defaultW = function (card, k) {
      var sized = root.classList.contains(k.cls); if (sized) root.classList.remove(k.cls);
      var w = card.querySelector(k.panel).offsetWidth; if (sized) root.classList.add(k.cls); return w;
    };
    var bounds = function (card, k) { var stage = parseFloat(getComputedStyle(card).getPropertyValue('--cc-stage-min')) || 400, least = Math.min(k.min, defaultW(card, k)), o = card.querySelector(k.other), rest = o && o.offsetParent ? o.offsetWidth : 0; return { min: least, max: Math.max(defaultW(card, k), card.clientWidth - stage - rest) }; };
    var say = function (grip) { var card = grip.closest('.pg-preview-card'), k = sideOf(grip), p = card && card.querySelector(k.panel); if (!p) return; var b = bounds(card, k); grip.setAttribute('aria-valuemin', b.min); grip.setAttribute('aria-valuemax', Math.round(b.max)); grip.setAttribute('aria-valuenow', Math.round(p.offsetWidth)); };
    var set = function (k, w, keep) {
      if (w == null) { root.classList.remove(k.cls); root.style.removeProperty(k.prop); }
      else { root.style.setProperty(k.prop, Math.round(w) + 'px'); root.classList.add(k.cls); }
      if (keep) try { if (w == null) localStorage.removeItem(k.key); else localStorage.setItem(k.key, String(Math.round(w))); } catch (e) { /* this visit only */ }
    };
    Object.keys(SIDES).forEach(function (n) { var k = SIDES[n]; try { var kept = parseFloat(localStorage.getItem(k.key)); if (kept >= k.min) set(k, kept, false); } catch (e) { /* the page's own width */ } });
    var clampTo = function (card, k, w) { var b = bounds(card, k); return Math.min(b.max, Math.max(b.min, w)); };
    var gripOf = function (e) { var g = e.target.closest && e.target.closest('.pg-panel-grip'); return g && g.closest('.pg-preview-card') && g.closest('.pg-preview-card').querySelector(sideOf(g).panel) ? g : null; };
    document.addEventListener('pointerdown', function (e) {
      var grip = gripOf(e); if (!grip || e.button !== 0) return;
      var card = grip.closest('.pg-preview-card'), k = sideOf(grip), r = card.getBoundingClientRect(), left = k === SIDES.props;
      e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add('is-dragging'); root.classList.add('cc-panel-dragging');
      var move = function (ev) { set(k, clampTo(card, k, left ? ev.clientX - r.left : r.right - ev.clientX), false); say(grip); };
      var end = function () { grip.classList.remove('is-dragging'); root.classList.remove('cc-panel-dragging'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); set(k, card.querySelector(k.panel).offsetWidth, true); say(grip); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    });
    document.addEventListener('dblclick', function (e) { var grip = gripOf(e); if (grip) { set(sideOf(grip), null, true); say(grip); } });
    document.addEventListener('keydown', function (e) {
      var grip = gripOf(e); if (!grip) return;
      var card = grip.closest('.pg-preview-card'), k = sideOf(grip), now = card.querySelector(k.panel).offsetWidth, b = bounds(card, k), w, grow = k === SIDES.props ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === grow) w = now + 16; else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') w = now - 16; else if (e.key === 'Home') w = b.max; else if (e.key === 'End') w = b.min;
      else if (e.key === 'Escape') { set(k, null, true); say(grip); return; } else return;
      e.preventDefault(); set(k, clampTo(card, k, w), true); say(grip);
    });
    document.addEventListener('focusin', function (e) { if (e.target.classList && e.target.classList.contains('pg-panel-grip') && e.target.closest('.pg-preview-card')) say(e.target); });
  })();
  // Every link to another page of the guide (a component's, a token's, a page of the documentation) is a link pill: its
  // words, then the arrow, the one style for moving around the guide, wherever it stands: a table, a details panel, a
  // card's words, a line of text (a template rule; everywhere since the owner's, 15 December 2026). A token's name that
  // opens its panel in place (cc-token-link) is one too, but in a block of code, which is said as it is written. Several
  // sit side by side, no comma between them. A link out of the guide (a commit, the intent layer's page on GitLab) stays
  // an underlined link. The page's own way around is no link pill: the menu, its tabs, a trail, a whole card, the skip
  // link, a heading. What the system draws itself (a preview, a Showroom screen) is its own and left as it is.
  var PILL_SKIP = '.pg-preview, .pg-frame, .pg-frame-stage, .pg-variants, .pg-offstage, .pg-anat-wrap, .cc-thumb, .cc-showroom, thead, .cc-tip, nav, .cc-nav, [role="tab"], [role="tablist"], .cc-crumb-link, .cc-cgrid-item, .cc-skip, h1, h2, h3, pre';
  function pillLinks(root) {
    // Where a Changelog row's commits changed things besides a component (cc-where-pill) is a pill too, in or out of the
    // guide, so the cell reads as one row of pills.
    Array.prototype.forEach.call((root || document).querySelectorAll('a[href^="#"]:not(.cc-btn):not(.cc-card), table a.cc-where-pill:not(.cc-btn--s), button.cc-token-link:not(.cc-btn)'), function (a) {
      if (a.closest(PILL_SKIP) || a.closest('.cc-btn--s')) return;
      a.classList.add('cc-btn', 'cc-btn--s', 'cc-btn--table');
      if (!a.title) a.title = a.textContent.trim();   // its whole name on hover, when the pill cuts it short
      if (!a.querySelector(':scope > .cc-link-words')) { var w = document.createElement('span'); w.className = 'cc-link-words'; while (a.firstChild) w.appendChild(a.firstChild); a.appendChild(w); }
      a.insertAdjacentHTML('beforeend', LINK_GO);
      // The comma between two pills goes: the pills stand apart by themselves.
      var prev = a.previousSibling;
      if (prev && prev.nodeType === 3 && /^\s*,\s*$/.test(prev.nodeValue) && prev.previousSibling && prev.previousSibling.classList && prev.previousSibling.classList.contains('cc-btn--table')) prev.nodeValue = ' ';
      var next = a.nextSibling;
      if (next && next.nodeType === 3 && /^\s*,\s*$/.test(next.nodeValue) && next.nextSibling && next.nextSibling.nodeName === 'A' && /^#/.test(next.nextSibling.getAttribute('href') || '')) next.nodeValue = ' ';
    });
  }
  (function () {
    // A page shown in a panel (a component's, opened from the Status page): its badge says the page under the panel first.
    var under = (function () { try { if (window.parent && window.parent !== window) { var ps = window.parent.document.querySelector('.cc-section:not([hidden])'), h = ps && ps.querySelector(':scope > h2'); return h ? titleText(h) : ''; } } catch (e) { /* another origin */ } return ''; })();
    var markUnder = function () { if (under) Array.prototype.forEach.call(document.querySelectorAll('.cc-section-badge:not([data-trail])'), function (b) { if (!b.closest('.cc-panel-head')) b.setAttribute('data-trail', under); }); };
    var queued = false, run = function () { queued = false; pillLinks(document); markUnder(); };
    run();
    if (typeof MutationObserver !== 'undefined') new MutationObserver(function () { if (!queued) { queued = true; setTimeout(run, 0); } }).observe(document.querySelector('.cc-layout') || document.body, { childList: true, subtree: true });
  })();
  // The lowest bar stuck at the top carries the line under it (cc-sticky-edge), on every page alike.
  // Every bar that sticks, chip rows included: the line is always under the lowest one, on every page (a template rule).
  var STICKY = '.cc-hero > h1, .pg-head, .pg-areas, .cc-section:not(.pg-card-section) > h2, .cc-size-switch, .cc-todo-head, .cc-overview-group > h3, .cc-tokens-chips, .pg-card-section .pg-par-sum', stickQueued = false;
  function markStuck() {
    stickQueued = false;
    var edge = null;
    Array.prototype.forEach.call(main.querySelectorAll(STICKY), function (el) {
      el.classList.remove('cc-sticky-edge', 'cc-sticky-band');
      if (!el.offsetParent || window.scrollY <= 0) return;
      if (el.getBoundingClientRect().top <= (parseFloat(getComputedStyle(el).top) || 0) + 1) { if (!edge || el.getBoundingClientRect().bottom > edge.getBoundingClientRect().bottom) edge = el; }
    });
    if (edge) {
      edge.classList.add('cc-sticky-edge');
      // The gap under it only where a table's head sticks below it (any table with a head row, a card's head): elsewhere
      // nothing is cut above the content, so no row ever shows between the bar and the head that sticks under it.
      var page = edge.closest('.cc-section');
      if (page && page.querySelector('.pg-inspect-head, .pg-par-table, table > thead')) edge.classList.add('cc-sticky-band');
    }
  }
  window.addEventListener('scroll', function () { if (!stickQueued) { stickQueued = true; requestAnimationFrame(markStuck); } }, { passive: true });
  window.addEventListener('hashchange', route);
  // Skip to content: the title of the page shown, so the next Tab is inside it.
  var skip = document.querySelector('[data-skip]');
  if (skip) { skip.className += ' cc-btn'; skip.addEventListener('click', function (e) { e.preventDefault(); var h = document.getElementById(hashParts().id || homeId()); h = h && h.querySelector('h1, h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }); }
  // Once a frame however many come (the title eases for 360ms, a bar event each frame, and every listener measured).
  var underQueued = false;
  ['resize', 'cc:bars'].forEach(function (t) { window.addEventListener(t, function () { if (underQueued) return; underQueued = true; requestAnimationFrame(function () { underQueued = false; underTitle(document.getElementById(hashParts().id || homeId())); }); }); });   // cc:bars: the stuck title eased to its new size (38)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { underTitle(document.getElementById(hashParts().id || homeId())); });
  // What a module (ds-config.json → controlCenter.modules, inlined after this script) builds with: the page's own buttons,
  // selects and side panel, the system's tokens, and the place beside the Theme choice (made when the system has no
  // brands, so a module's control always has one).
  window.CC = {
    pages: MENU_PAGES, areas: MENU_AREAS,   // the control center's pages and areas (00-start.js), which the menu is laid out from
    rowDetail: function (i) { return ROW_DETAIL[i] || null; },   // a findings row as its table drew it: { r, area } (22-one-table-for-every-issue.js)
    engine: ENGINE,   // what every request starts with
    esc: esc, releaseTag: releaseTag, whenShort: whenShort, dayShort: dayShort, dayKey: dayKey, atOf: atOf, linkGo: LINK_GO, sysButton: sysButton, menuButton: menuButton, customSelect: customSelect, searchField: searchField, tabsHTML: tabsHTML, viewSwitchHTML: viewSwitchHTML, zoomHTML: zoomHTML, editorFrame: editorFrame, sidePanelPage: sidePanelPage, rowMark: rowMark, ask: askDialog, panelCard: panelCard, cgridItemHTML: cgridItemHTML, cgridHTML: cgridHTML, gridOrTable: gridOrTable, saveFile: saveFile, pageBar: pageBar, brandFilter: brandFilter, brandKey: brandKey, themeSaid: themeSaid, themesSoon: themesSoon,
    tokens: TOKENS, allVars: DATA.allVars || [], mixedAway: DATA.mixedAway || [], brands: BRANDS, title: DATA.title || '', components: COMPONENTS,
    // A component's markup as the page draws it: its first rendering (the code's own), else the markup read from it.
    markupOf: function (c) { return (c && c.renders && c.renders[0] && c.renders[0].markup) || (c && c.markup) || ''; },
    // The Showroom's screens, and one drawn in a box as its card draws it (inert, scaled to the box): drawScreen returns
    // the screen's element and its fit, to call again when the box changes size.
    axes: AXES,   // the system's modes: each { attr, colour, values: [{ label, value }] }
    icons: { figma: FIGMA_SVG }, navMarks: NAV_MARK,   // the menu's marks, so a module draws the same ones
    underTitle: underTitle,   // what sticks under a page's title measured again (00-start.js): every frame while the title eases (38)
    redraw: function () { redrawAll(); },   // every page drawn again: a module's theme applied over the brand   // the page's own marks, so a module draws them alike
    brandChoice: BRAND_CTL,   // the Theme choice: { select, set(brand), refresh(), sync() }, when the system has brands
    products: DATA.productList || [], noFigma: !!DATA.noFigma,
    screens: DATA.showroom || [],
    drawScreen: function (s, box) {
      if (!s || !s.markup || typeof drawAt !== 'function') return null;
      box.innerHTML = '';
      var el = screenFrame(box, s.markup); el.setAttribute('inert', ''); srOuter(el).setAttribute('inert', ''); srOuter(el).setAttribute('tabindex', '-1');
      Array.prototype.forEach.call(el.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
      var fit = drawAt(s, el, box); fit();
      return { el: el, fit: fit };
    },
    // Every source Activity lists, for its Info and for Ask: its name, what it brings and its tag
    logSources: Object.keys(LOG_SOURCE).map(function (k) { return { key: k, name: LOG_SOURCE[k], brings: LOG_BRINGS[k] || '' }; }), logTag: logTag, versionDays: versionDays,
    foundRules: function () { return RULE_ROWS ? RULE_ROWS() : []; },   // the rules the search finds
    openPanel: function (o) {
      var m = panelShell(o.id || 'cc-module-panel', o.title || 'Panel');
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: o.crumbs || [], purpose: o.purpose, title: o.title || '', sub: o.sub || '', body: o.body || '' });
      panelShow(m, o.from || document.activeElement);
      // Its own address when it has one (panel=<key>), as every panel has: written as it opens, taken off as it closes.
      m._key = o.key || null; if (o.key) setHashQuery({ panel: o.key });
      if (o.onOpen) o.onOpen(m.querySelector('.cc-panel-body'), m);
      return { el: m, close: function () { m._shut(); } };
    },
    themeBar: function () {
      var bar = mount && mount.querySelector('.cc-brand-ctl');
      if (!bar && mount) { bar = document.createElement('div'); bar.className = 'cc-brand-ctl'; mount.appendChild(bar); }
      return bar || null;
    },
    marks: { figma: FIGMA_SVG, code: CODE_SVG },   // the page's own Figma and code marks, for a link drawn outside this script
    on: function (type, fn) { document.addEventListener(type, fn); }
  };
