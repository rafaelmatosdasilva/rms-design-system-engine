/* ── About a page (the owner's, 1 December 2026): every page says what it is in one place, so its title line stays calm.
   An i button beside the title opens the page's side panel (the one every row opens, window.CC.openPanel) with what
   the page is for, the links that were on its title line (Figma, Code, Contracts, the intent layer: where the page's
   things live) and when the page was built. A page's own actions (Export, Download) stay where they are. ──────────── */
(function () {
  // A component's page opened in a side panel is the same page: its version line, its i button and its Info, as on the
  // page itself (the owner's, 1 December 2026: the two are kept in step).
  var main = document.getElementById('cc-main'); if (!main) return;
  // The page's own escaping and date (00-start.js, through window.CC): this script runs outside the page's one scope.
  var esc = CC.esc;
  // What each page is for, in the page's own words, the same for every system.
  var ABOUT = {
    status: 'This is where your design system stands. The engine compares every component in Figma with the code and tells you how closely they match, how much of the system is already built, how much of it is documented and how accessible it is. Under the cards, each component has its own row, and opening it takes you to everything about it.',
    rules: 'These are the rules your components are meant to follow, like how layers and properties are named and how a component is put together. Some come from your Figma library and some from the code. The cards show how many rules every component already follows, and each row tells you who owns a rule and what is still left to fix.',
    documentation: 'This shows how well your system is written up. Documentation can live in four places: your team\'s own pages, the descriptions in Figma, the contracts and the code. The cards show how much of it is complete in each place, and each row is one page, with where it is written and what is still missing.',
    decisions: 'The calls your team makes along the way. When someone chooses, rules out, keeps an exception or confirms something on the Rules, Documentation, Accessibility or Requests pages, it lands here, with who decided and why. That way the same question never has to be asked twice. Outcome says what came of each: We do this, We don\'t do this (never proposed again), Exception (different on purpose), Confirmed (checked and still true), and for a rule the engine offered to check, Checked on every change, or Not checked automatically (people read and follow it).',
    accessibility: 'This shows whether your components work for everyone. Each one is opened in a browser and tried, variant by variant, against the WCAG 2.2 criteria at levels A and AA. The cards count the criteria no component fails, and each row tells you what needs a review or a fix, and who should act on it.',
    requests: 'What your prototypes needed that the system does not have yet, such as a missing component, variant or token. The most asked come first, for your team to decide whether to build them.',
    history: 'Everything that was done and decided in the system, in one place: when it happened, what it affects and who did it. Open a change to read exactly what changed.\n\nThe table lists every change, newest first. The timeline puts the same changes on their dates, one row for each component, and shows what led to what. Filter both by source, by component or token, and by author.',
    personality: 'What your brand looks like it says, read from its own tokens: eight pairs of opposites, how far each one leans, and which tokens make it so.',
    voice: 'The words your team chose, read from the lists in its writing guide: what to say, what to avoid, what to say instead and when. A word your products say in two ways, and no list has, is suggested as a row to add. How your brand sounds, read from its texts, is coming soon.',
    identity: 'Your system\'s look in one place: its colours, type, corners, lines and motion, all drawn with the system\'s own tokens, so what you see here is what your products get.',
    tokens: 'The table lists every token with its value. Choose a modifier, such as theme or breakpoint, to see each context, narrow the list by group or type, and export the tokens for your tools.\n\nThe map shows what a change reaches. Start from a token or a component to see the tokens, components and products it touches, press a node to light up its links, and try a new value with Edit value.',
    typography: 'Every text style the system has, largest first, each drawn in its own tokens. Each part of a style (its family, size, weight, line height and letter spacing) has a column for every breakpoint, with the token it reads. The family it is set in is shown above.',
    dependencies: 'What a change to one token or component reaches. Choose a token to see every alias token pointing at it, however many steps away, the components they affect and the products that use them. Choose a component to see the tokens bound to it and the products using it. Sorted by most used or by name. Each column has its own search, a pressed node lights up its links, and its arrow opens its details in the side panel.',
    iconography: 'Every icon in the system, at each of its sizes, and the stroke widths they are drawn with.',
    components: 'Every component in the system, read from Figma and from the code. The grid draws each one as it is built, and the table shows how closely its Figma and code versions match. Open a component to try its properties, see its tokens and check its parity, accessibility and documentation.',
    templates: 'A page layout made from the system\'s components: the components it holds, in their order, and whether its code uses each one.',
    themes: 'Where you make a theme of your own: start from one your system has, give its tokens new values, and see every component take them. Each change is one of your tokens, and the colours are checked for contrast before you save.',
    products: 'Everything built on the system: which release each uses, what it uses of the system and what it draws on its own. Open one to try it.',
    usage: 'How much of the system your products use, what nobody uses and what they make without it, now and day by day.',
    prototypes: 'Screens your AI agent builds from the system\'s own components. Describe a screen and it is put together from what the system has, and whatever it is missing becomes a request.'
  };
  // Where each page's information comes from, and the engine's own documentation of it (the owner's, 1 December 2026:
  // a team should know what it is looking at and where to read more).
  // A template's page says what Templates says (each template has its own page, the owner's, 3 December 2026).
  var aboutOf = function (id) { return ABOUT[/^template-/.test(id) ? 'templates' : id]; };
  var DOCS = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/';
  // Learn more only where the engine's documentation has a page about that very area (the owner's, 1 December 2026).
  var LEARN = {
    status: 'audit.md', rules: 'audit.md', documentation: 'documentation.md', decisions: 'documentation.md',
    accessibility: 'test-accessibility.md', requests: 'creation.md', prototypes: 'creation.md', history: 'documentation.md#follow-your-teams-activity'
  };
  // Which of the team's files each page reads: its Figma file and its code (Documentation reads its own sources, said
  // on the page).
  var READS = { status: ['figma', 'code'], rules: ['figma', 'code'], accessibility: ['code'], history: ['figma', 'code'], identity: ['figma', 'code'], personality: ['figma', 'code'], tokens: ['figma', 'code'], dependencies: ['figma', 'code'], typography: ['figma', 'code'], components: ['figma', 'code'], iconography: ['figma', 'code'] };
  // The same words for Ask (42-ask.js), so a question about a page is answered with what its Info says.
  window.CC.about = { text: ABOUT, learn: LEARN, docs: DOCS, reads: Object.assign({ documentation: ['intent', 'figma', 'contracts'] }, READS) };
  // A page whose cards show numbers links to how each one is counted (docs/collaboration.md, the owner's, 15 December
  // 2026: a team should be able to check a figure and know what it leaves out).
  var COUNTED = { status: 'status-cards', rules: 'rules-cards', documentation: 'documentation-cards', accessibility: 'accessibility-cards', components: 'numbers-on-other-pages', products: 'numbers-on-other-pages', requests: 'numbers-on-other-pages' };
  var MARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v4"/><circle cx="8" cy="4.9" r="0.4" fill="currentColor"/></svg>';
  // One way to say a date in the panel, the page's Updated and a component's alike.
  var built = (function () { var d = new Date(document.lastModified); return isNaN(d) ? '' : CC.whenShort(d); })();
  var titleOf = function (sec) { return sec.querySelector(':scope > h2, :scope > .pg-header .pg-head > h2, :scope > .pg-header h2'); };
  var words = function (h) { var c = h.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('.pg-head-links, .cc-section-actions, [role="menu"], .cc-about-btn, .cc-tip, .cc-hidden-text, .cc-version, button, a'), function (x) { x.remove(); }); return c.textContent.trim(); };
  // The title line's links are the page's own: they move into its panel. Its actions (a button that does something on
  // the page, or a download) stay on the line.
  var take = function (sec) {
    // A card's ? goes, and what it said goes into the Info panel, one part per card under the card's own name: what it
    // counts, then where from and when (the owner's, 1 December 2026: a calmer page). A card drawn again keeps none.
    Array.prototype.forEach.call(sec.querySelectorAll('.cc-health-tile .cc-health-top .cc-tip'), function (t) {
      var tile = t.closest('.cc-health-tile'), lab = tile && tile.querySelector('.cc-health-label'), bub = t.querySelector('.cc-tip-bubble');
      var name = lab ? Array.prototype.filter.call(lab.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.nodeValue; }).join('').trim() || words(lab) : '';
      if (name && bub) {
        var said = '', facts = [];
        Array.prototype.forEach.call(bub.childNodes, function (n) {
          if (n.nodeType === 1 && n.classList.contains('cc-tip-part')) { var b = n.querySelector('b'), k = b ? b.textContent.trim() : '', v = n.textContent.slice(k.length).trim(); if (k || v) facts.push([k, v]); }
          else said += n.textContent;
        });
        sec._aboutCards = (sec._aboutCards || []).filter(function (c) { return c.name !== name; }).concat([{ name: name, said: said.trim(), facts: facts }]);
      }
      t.remove();
    });
    // A component's line under its title (its class, version, last change, Code Connect, test coverage) is about the
    // page, so it goes into the panel too (the owner's, 1 December 2026).
    var meta = sec.querySelector(':scope > .pg-header > .pg-meta');
    if (meta) {
      // Its details as one list of names and values, each on its line: its class in the code, its version, when it last
      // changed, and what the code says of it (Code Connect, test coverage) (the owner's, 1 December 2026).
      var rows = [], sel = meta.querySelector('.pg-selector code');
      if (sel) rows.push(['In the code', '<code>' + esc(sel.textContent) + '</code>']);
      Array.prototype.forEach.call(meta.querySelectorAll('.pg-facts > div'), function (d) { var t = d.querySelector('dt'), v = d.querySelector('dd'); if (t && v) rows.push([t.textContent.trim(), esc(v.textContent.trim())]); });
      var st = meta.querySelector('.pg-status:not([hidden])');
      if (st) Array.prototype.forEach.call(st.children, function (x) { var w = x.textContent.trim(); if (w) rows.push(/^code connect/i.test(w) ? ['Code Connect', 'Connected'] : /^tests cover/i.test(w) ? ['Tests', esc(w.replace(/^tests cover\s*/i, 'Cover '))] : ['', esc(w)]); });
      // Each a part of its own, its label above its value as every other part has (the owner's, 1 December 2026).
      if (rows.length) sec._aboutParts = rows.filter(function (r) { return r[0]; });
      // Under its name, its version as a small chip, then its name in the code (its class, as the code writes it)
      // (the owner's, 1 December 2026).
      var ver = Array.prototype.find.call(meta.querySelectorAll('.pg-facts > div'), function (d) { var t = d.querySelector('dt'); return t && /^version$/i.test(t.textContent.trim()); });
      var v = ver && ver.querySelector('dd').textContent.trim(), code = meta.querySelector('.pg-selector code'), head = sec.querySelector(':scope > .pg-header .pg-head');
      if (head && !head.querySelector('.cc-comp-code') && ((v && /\d/.test(v)) || code)) head.insertAdjacentHTML('beforeend', '<p class="cc-comp-code">' + CC.releaseTag(v) + (code ? '<code>' + esc(code.textContent) + '</code>' : '') + '</p>');
      meta.remove();
    }
    // What the component is (a part, only in the code, missing in the code) is said in its head, under its class, so the
    // tab bar that sticks under the head never covers it (the owner's, 1 December 2026).
    var headOf = sec.querySelector(':scope > .pg-header .pg-head');
    if (headOf) Array.prototype.forEach.call(sec.querySelectorAll(':scope > .pg-header > .pg-status'), function (p) { headOf.appendChild(p); });
    var box = sec.querySelector(':scope > h2 > .pg-head-links, :scope > .pg-header .pg-head > .pg-head-links');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('a[href]'), function (a) { if (/^https?:/i.test(a.getAttribute('href')) && !a.hasAttribute('download')) { (sec._aboutLinks = sec._aboutLinks || []).push(a.outerHTML); a.remove(); } });
    if (!box.children.length) { var h = box.parentElement; box.remove(); if (h && h.classList.contains('cc-h2-links') && !h.querySelector('.pg-head-links')) h.classList.remove('cc-h2-links'); }
  };
  // A component says what it is in its own team's words only: its description in Figma, else what its documentation
  // says of when to use it. Nothing is written for it when neither exists (the owner's, 1 December 2026: never invent).
  var ownWords = function (sec) {
    var h = titleOf(sec), name = h ? words(h) : '', c = ((window.CC_DATA || {}).components || []).filter(function (x) { return x.name === name; })[0];
    if (!c) return '';
    var d = typeof c.description === 'string' ? c.description.trim() : '';
    if (d) return d;
    var g = c.guidance && (c.guidance.sections || []).filter(function (x) { return x.key === 'whenToUse' && x.text; })[0];
    return g ? String(g.text).trim() : '';
  };
  var open = function (sec, from) {
    var id = sec.id, isComp = /^c-/.test(id), text = isComp ? ownWords(sec) : aboutOf(id);
    var badge = sec.querySelector('.cc-section-badge'), h = titleOf(sec);
    // Each part a line of its own under a small label, lines between them as a table has, never a boxed card (the
    // owner's, 1 December 2026).
    var part = function (head, html) { return '<section class="cc-about-part"><h3 class="cc-about-label">' + esc(head) + '</h3>' + html + '</section>'; };
    // Documentation also links to the team's intent layer, where its written pages live, when the system has one.
    var D = window.CC_DATA || {}, il = D.intentLayer && D.intentLayer.source && D.intentLayer.source.url, links = (sec._aboutLinks || []).slice();
    if (id === 'documentation' && il && window.CC.sysButton && !links.some(function (x) { return x.indexOf(il) >= 0; })) links.unshift(window.CC.sysButton('a', 'Intent layer', ' href="' + esc(il) + '" target="_blank" rel="noopener"'));
    // A page with no links of its own still says which of the team's files it reads, from the system's own links: its
    // Figma file and its code (the owner's, 1 December 2026: where do the icons come from?).
    if (!links.length && READS[id]) {
      var SYS = (D.links || []), M = window.CC.marks || {};
      READS[id].forEach(function (k) {
        var l = SYS.filter(function (x) { return k === 'figma' ? /figma/i.test(x.label) || /figma\.com/.test(x.url) : /code|repo/i.test(x.label); })[0];
        if (l && window.CC.sysButton) links.push(window.CC.sysButton('a', k === 'figma' ? 'Figma' : 'Code', ' href="' + esc(l.url) + '" target="_blank" rel="noopener"', null, null, M[k] || ''));
      });
    }
    // Where it comes from: the team's own files the page reads, each link named as theirs (your Figma file, your
    // contracts), a contract or the intent layer with the Documentation mark (the owner's, 8 December 2026) rather than a plain outside link's (the owner's, 1 December 2026).
    var DOC_MARK = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + ((window.CC.navMarks || {}).documentation || '') + '</svg>';   // the menu's Documentation mark
    links = links.map(function (html) {
      var box = document.createElement('div'); box.innerHTML = html; var a = box.firstElementChild; if (!a) return html;
      var words0 = Array.prototype.filter.call(a.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); }), said = words0.map(function (n) { return n.nodeValue.trim(); }).join(' ').toLowerCase();
      if (/^(contracts?|intent layer)$/.test(said) || /^(contracts?|intent layer)$/i.test(a.textContent.trim())) { var ic = a.querySelector('svg'); if (ic) ic.outerHTML = DOC_MARK; else a.insertAdjacentHTML('afterbegin', DOC_MARK); }
      return a.outerHTML;
    });
    // A component's Info has no Learn more: the engine's docs say nothing about that component, and the button read as
    // if it would (the owner's, 1 December 2026).
    var learn = isComp ? null : LEARN[id];
    var btn = function (label, url) { return window.CC.sysButton ? window.CC.sysButton('a', label, ' href="' + esc(url) + '" target="_blank" rel="noopener"') : '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a>'; };
    // The page's own paragraph says what its cards show, in running words (the owner's, 1 December 2026).
    var body = '<div class="cc-about">' + (text ? part('What it is', String(text).split('\n\n').map(function (t) { return '<p class="cc-about-text">' + esc(t) + '</p>'; }).join('')) : '') +
      (links.length ? part('Your sources', '<div class="cc-about-links">' + links.join('') + '</div>') : '') +
      // Activity brings together many sources: each one Activity knows, under its own tag, said once in its own list (06-b-timeline.js)
      (id === 'history' ? part('What it lists', '<ul class="cc-about-list">' + window.CC.logSources.map(function (s) { return '<li>' + window.CC.logTag(s.key) + '<span class="cc-about-text">' + esc(s.brings) + (sec.querySelector('tr[data-chip="' + s.key + '"]') ? '' : '<span class="cc-about-none">Nothing yet</span>') + '</span></li>'; }).join('') + '</ul>') : '') +
      (sec._aboutParts || []).map(function (r) { return part(r[0], '<p class="cc-about-text">' + r[1] + '</p>'); }).join('') +
      // The cards' own words are not said again here: the cards say them (the owner's, 3 December 2026).
      // An empty page has nothing updated to date (the owner's, 1 December 2026)
      (built && !isComp && !sec.querySelector('.cc-page-none, .cc-soon-page') ? part('Updated', '<p class="cc-about-text">' + esc(built) + '</p>') : '') +
      // What the page's scores were read from, and what the last check left out (read-from.mjs): here and never on the
      // cards, which keep their number alone (the owner's, 1 January 2027).
      (function () {
        var R = D.readFrom || {}, said = function (x) { return x ? [x.line, x.less].filter(Boolean).join(' ') : ''; };
        // The page tries every component itself, so its own count comes before the deeper check's.
        var own = (D.components || []).filter(function (c) { return c.a11y; }), tried = own.filter(function (c) { return c.__a11y && (c.__a11y.live || c.__a11y.baked); }).length;
        var a11y = [!own.length || !tried ? '' : tried === own.length ? 'This page tried all ' + own.length + ' components.' : 'This page has tried ' + tried + ' of ' + own.length + ' components so far.', said(R.a11y)].filter(Boolean).join(' ');
        var rows = (id === 'status' ? [['Parity', said(R.parity)], ['Accessibility', R.a11y ? a11y : '']] : id === 'accessibility' ? [['', R.a11y ? a11y : '']] : []).filter(function (x) { return x[1]; });
        return rows.length ? part('Last check', rows.map(function (x) { return '<p class="cc-about-text">' + (x[0] ? '<b>' + esc(x[0]) + '.</b> ' : '') + esc(x[1]) + '</p>'; }).join('')) : '';
      })() +
      (learn || (!isComp && COUNTED[id]) ? part('Learn more', '<div class="cc-about-links">' + (learn ? btn('How it works', DOCS + learn) : '') + (!isComp && COUNTED[id] ? btn('How the numbers are counted', DOCS + 'collaboration.md#' + COUNTED[id]) : '') + '</div>') : '') + '</div>';
    // Its breadcrumb says where you are (the page's area, or the page a side panel was opened from, then this page), and
    // its title is Info, so the page's name is never said twice (the owner's, 1 December 2026).
    var where = badge ? (badge.getAttribute('data-trail') || badge.textContent.trim()) : '';
    var page = { crumbs: [where, h ? words(h) : ''].filter(Boolean), title: 'Info', body: body };
    // On a large screen it opens beside the page, which makes room for it, never over it: it is about the page (the
    // owner's, 1 December 2026). A smaller screen has no room beside it: there it is the page's side panel.
    if (WIDE.matches) showDock(page, sec);
    else {
      window.CC.openPanel({ id: 'cc-about-panel', purpose: '', crumbs: page.crumbs, title: page.title, body: page.body, from: from });
      // The info panel always closes with an X, as its docked form does, never the row panels' collapse arrows (the
      // owner's, 3 December 2026)
      var x = document.querySelector('#cc-about-panel .cc-comp-panel-close'); if (x) { x.innerHTML = CLOSE; x.title = 'Close'; }
    }
  };
  var WIDE = window.matchMedia ? window.matchMedia('(min-width: 1101px)') : { matches: true, addEventListener: function () {} };
  var CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  var dock = null, dockSec = null;
  var pressed = function () { document.documentElement.classList.toggle('cc-about-on', !!(dock && dock.classList.contains('is-open'))); Array.prototype.forEach.call(document.querySelectorAll('.cc-about-btn'), function (x) { x.setAttribute('aria-expanded', String(!!(dock && dock.classList.contains('is-open')))); }); };
  var closeDock = function () { if (!dock || !dock.classList.contains('is-open')) return; var had = dock.contains(document.activeElement), from = dockSec; dock.classList.remove('is-open'); dock.setAttribute('aria-hidden', 'true'); dockSec = null; pressed();
    // The Info button was gone while the panel was open: focus goes back to it, the page left where it was
    if (had && from) { var ib = (from.closest('.cc-section') || from).querySelector('.cc-about-btn') || document.querySelector('.cc-main .cc-about-btn'); if (!ib || !ib.offsetParent) ib = document.querySelector('.cc-more-ctl [data-menu-open]') || ib;   // on a phone it is in the More menu
      if (ib) ib.focus({ preventScroll: true }); } };
  var showDock = function (page, sec) {
    if (!dock) {
      dock = document.createElement('aside'); dock.className = 'cc-about-dock'; dock.setAttribute('aria-label', 'About this page'); dock.setAttribute('aria-hidden', 'true');
      dock.innerHTML = '<div class="cc-about-dock-in"><button type="button" class="cc-btn cc-btn--icon cc-about-close" aria-label="Close" title="Close">' + CLOSE + '</button><div class="cc-about-dock-body"></div></div>';
      dock.querySelector('.cc-about-close').addEventListener('click', closeDock);
      dock.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDock(); });
      (document.querySelector('.cc-layout') || document.body).appendChild(dock);
      // Its height, for the page's one scroll (12-the-page-s-look.css): a dock taller than the window scrolls with the
      // page until its end is in view, then stays, never a second scrollbar beside the page's (the owner's, 1 December 2026).
      if (window.ResizeObserver) new ResizeObserver(function () { dock.style.setProperty('--cc-dock-h', dock.offsetHeight + 'px'); }).observe(dock);
      WIDE.addEventListener && WIDE.addEventListener('change', function () { if (!WIDE.matches) closeDock(); });
    }
    dock.querySelector('.cc-about-dock-body').innerHTML = '<header class="cc-about-head"><nav class="cc-panel-crumbs" aria-label="Where you are">' + page.crumbs.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</nav><h2 class="cc-about-title">' + esc(page.title) + '</h2></header>' + page.body;   // its label and title as the page writes its own
    // Laid out closed first, so its first opening slides as every later one does (the owner's, 1 December 2026).
    if (!dock.classList.contains('is-open')) void dock.offsetWidth;
    dock.classList.add('is-open'); dock.removeAttribute('aria-hidden'); dockSec = sec; pressed();
  };
  // The button opens it, and closes it again when it is open on this page.
  var toggle = function (sec, b) { if (dock && dock.classList.contains('is-open') && dockSec === sec) closeDock(); else { open(sec, b); if (dock && dock.classList.contains('is-open')) dock.querySelector('.cc-about-close').focus({ preventScroll: true }); } };   // the button leaves as its panel opens, so the keyboard goes to the panel's own X
  // Every title line's actions as the same square button, its icon alone, its name said on pointing and to a screen
  // reader (the owner's, 1 December 2026; Add a product too, its plus alone, filled: 10 December 2026).
  var iconOnly = function (row) {
    Array.prototype.forEach.call(row.querySelectorAll(':scope > .cc-btn:not(.cc-about-btn), :scope > .cc-dd > .cc-btn'), function (x) {
      var said = Array.prototype.filter.call(x.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); });
      if (!said.length) return;
      if (!x.getAttribute('aria-label')) x.setAttribute('aria-label', said.map(function (n) { return n.nodeValue.trim(); }).join(' '));
      if (!x.title) x.title = x.getAttribute('aria-label');
      said.forEach(function (n) { n.remove(); });
      x.classList.add('cc-icon-only');
    });
  };
  var markOne = function (sec) {
    if (!(/^c-/.test(sec.id) || aboutOf(sec.id))) return;
    var h = titleOf(sec); if (!h) return;
    take(sec);
    var acts = h.querySelector(':scope > .cc-section-actions'); if (acts) iconOnly(acts);
    if ((h.closest('.pg-head') || h).querySelector('.cc-about-btn')) return;   // once a page, wherever it sits
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cc-btn cc-about-btn cc-icon-only';
    b.setAttribute('aria-label', 'About this page'); b.title = 'About this page'; b.innerHTML = MARK;
    b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', function () { toggle(sec, b); });
    // At the title line's right, after the page's own actions.
    var row = h.matches('.pg-head > h2') ? h.parentElement : acts;
    if (!row) { row = document.createElement('div'); row.className = 'cc-section-actions'; h.appendChild(row); }
    row.appendChild(b); document.dispatchEvent(new Event('cc-about-made'));   // a page written late has its i put beside its title too (38-b)
  };
  // Every page written so far, shown or not, so moving between them changes nothing on their title lines.
  var mark = function () {
    Array.prototype.forEach.call(document.querySelectorAll('.cc-chips'), chipSeps);
    if (!window.CC || !window.CC.openPanel) return;
    Array.prototype.forEach.call(main.children, function (e) { if (e.matches('section')) markOne(e); });
    // Open beside the page, it follows to the page shown next, and closes on a page it has nothing to say about.
    if (dock && dock.classList.contains('is-open')) {
      var shown = Array.prototype.find.call(main.children, function (e) { return e.matches('section') && !e.hidden; });
      // A component's page is put in place while it loads, so the page shown for a moment may not be the one asked for:
      // it closes only when the page still shown a moment later has nothing to say (the owner's, 1 December 2026:
      // Info closed on the way to a component).
      var about = function (e) { return e && (/^c-/.test(e.id) || aboutOf(e.id)); };
      if (shown && shown !== dockSec) { if (about(shown)) open(shown); else setTimeout(function () {
        var now = Array.prototype.find.call(main.children, function (e) { return e.matches('section') && !e.hidden; });
        if (!about(now) && now === shown && dock.classList.contains('is-open') && !/^#c-/.test(location.hash)) closeDock();
      }, 400); }
    }
  };
  // Scrolled, the page's title steps down to a smaller size and its i button steps away, so the stuck title takes less
  // room; back at the top, both return (the owner's, 1 December 2026).
  // cc:bars, heard only where what sticks is measured (never a resize, which would run every resize listener).
  // A page's title steps down with the scroll itself (the owner's, 10 December 2026): its words scale from their large
  // size to the small one over the first 160px of scroll, so the two start and finish together, and its buttons fade
  // over the same stretch. Its box keeps the scrolled title's height the whole way (the two sizes differ by a few
  // pixels), its margin giving the rest back at the top, so nothing under it moves and the bars stuck under it never
  // part from it. Only a transform and an opacity change as it scrolls: nothing is laid out. Eased on a timer instead,
  // by its font size, it redrew its words every frame, slow and crooked on a large page, with the page showing between
  // it and the bars.
  var SPAN = 160;
  var shownSec = function () { return Array.prototype.find.call(main.children, function (e) { return e.matches('section') && !e.hidden; }); };
  // How far down the title takes to reach its small size: SPAN, or all there is to scroll on the token map, whose page is
  // short since its columns scroll on their own (the owner's, 27 December 2026).
  var spanOf = function (sec) {
    if (!sec || sec.id !== 'tokens' || !sec.querySelector('.cc-tk-map:not([hidden])')) return SPAN;
    var e = document.scrollingElement; return Math.min(SPAN, Math.max(41, e.scrollHeight - e.clientHeight));
  };
  var tt = null;   // the shown page's title: { sec, h, words, acts, big, small }
  var scalingOf = function (sec) {
    var h = sec && sec.querySelector(':scope > h2'); if (!h || !h.offsetParent || getComputedStyle(h).position !== 'sticky') return null;   // a title that stays at the top
    var words = h.querySelector(':scope > .cc-title-words');
    if (!words) {   // its own words in a box of their own, so they scale apart from its buttons
      words = document.createElement('span'); words.className = 'cc-title-words';
      var lead = []; for (var n = h.firstChild; n && !(n.nodeType === 1 && n.matches('.cc-section-actions, .cc-about-btn, button, .pg-head-links')); n = n.nextSibling) lead.push(n);
      h.insertBefore(words, lead[0] || h.firstChild); lead.forEach(function (x) { words.appendChild(x); });
    }
    var acts = Array.prototype.slice.call(h.querySelectorAll(':scope > .cc-section-actions, :scope .cc-about-btn, :scope > .cc-section-actions .cc-btn'));
    // Both sizes read once from the page's own rules, the scrolled one and the one at the top, the title's own lines
    // put back first; again when the window changes size.
    var de = document.documentElement, was = de.classList.contains('cc-scrolled');
    h.style.fontSize = h.style.paddingBottom = h.style.marginBottom = ''; words.style.transform = '';
    var read = function () { var c = getComputedStyle(h); return { fs: parseFloat(c.fontSize), pb: parseFloat(c.paddingBottom), mb: parseFloat(c.marginBottom), H: h.offsetHeight }; };
    de.classList.toggle('cc-scrolled', false); var big = read(); de.classList.toggle('cc-scrolled', true); var small = read(); de.classList.toggle('cc-scrolled', was);
    if (!big.fs || !small.fs) return null;
    // Its box at the scrolled height whatever the size of its words, its margin making up the difference at the top.
    h.style.fontSize = big.fs + 'px'; h.style.paddingBottom = Math.max(0, big.pb + small.H - big.H) + 'px'; h.style.marginBottom = (big.mb + big.H - small.H) + 'px';
    return { sec: sec, h: h, words: words, acts: acts, big: big, small: small };
  };
  var still = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  // The page's buttons and the theme's line follow the middle of the title's words as they shrink, all three together
  // (the owner's, 27 December 2026: a little way down, the download stood 8px under the Brand). rise: how far that
  // middle rises from the large size to the small one, p: how far along it is.
  var lineUp = function (rise, p) {
    var bar = document.getElementById('cc-controlbar'); if (bar) { bar.style.setProperty('--cc-top-lag', (rise * (1 - p)).toFixed(2) + 'px'); bar.style.setProperty('--cc-top-lift', (rise * p).toFixed(2) + 'px'); }   // stuck, and on its way there
    var acts = tt && tt.h.querySelector(':scope > .cc-section-actions'); if (acts) acts.style.setProperty('--cc-acts-rise', (rise * p).toFixed(2) + 'px');   // read on a wide window only (16-the-top-line.css)
  };
  var scaleTitle = function () {
    var sec = shownSec(); if (!sec) return;
    if (!tt || tt.sec !== sec || !tt.h.isConnected || !tt.words.isConnected) { tt = scalingOf(sec); if (tt && window.CC && window.CC.underTitle) window.CC.underTitle(sec); window.dispatchEvent(new Event('cc:titled')); }
    if (!tt) { lineUp(0, 0); return; }
    var p = Math.min(1, Math.max(0, window.scrollY / spanOf(sec))); if (still()) p = window.scrollY > 40 ? 1 : 0; if (window.innerWidth <= 1100) p = 0;   // a smaller screen's title is small from the start, beside the menu button (16-the-top-line.css)
    var k = 1 + (tt.small.fs / tt.big.fs - 1) * p;
    tt.words.style.transform = k === 1 ? '' : 'scale(' + k.toFixed(4) + ')';
    lineUp(tt.words.offsetHeight / 2 * (1 - tt.small.fs / tt.big.fs), window.innerWidth <= 1100 ? 1 : p);
    tt.acts.forEach(function (a) { a.style.transition = 'none'; a.style.opacity = String(1 - p); a.style.visibility = p >= 1 ? 'hidden' : 'visible'; a.style.pointerEvents = p > 0.5 ? 'none' : ''; });
  };
  var scaleQueued = false, queueScale = function () { if (scaleQueued) return; scaleQueued = true; requestAnimationFrame(function () { scaleQueued = false; scaleTitle(); }); };
  window.addEventListener('scroll', function () { scaleTitle(); }, { passive: true });   // in the scroll's own frame, never one behind it
  window.addEventListener('hashchange', function () { tt = null; setTimeout(queueScale, 0); });
  var sized = null; window.addEventListener('resize', function () { clearTimeout(sized); sized = setTimeout(function () { sized = null; tt = null; queueScale(); }, 150); });
  // The title fitted to the window now, for a reader that cannot wait: the engine's own check of the drawn pages
  // (control-center-render.mjs) changes the width and reads at once, and until the wait above ends the title keeps
  // the size and the margins of the width before (48px on a phone, on two lines, where it is 28.8px).
  window.__ccSized = function () { clearTimeout(sized); sized = null; tt = null; scaleTitle(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { tt = null; queueScale(); });
  setTimeout(queueScale, 0);
  var follow = function () {
    var sec = shownSec(); if (sec && window.CC && window.CC.underTitle) window.CC.underTitle(sec);
    window.dispatchEvent(new Event('cc:bars'));
  };
  // Two thresholds, never one: the title steps down past 160px and back only under 40px. The space it gives back
  // moves the page under the reader (the browser keeps their place), and with one threshold that move crossed it again,
  // so the title stepped down and up for ever and the scroll stuck (the owner's, 8 December 2026).
  var scrolledNow = false, whenScrolled = function () { var y = scrolledNow ? window.scrollY > 40 : window.scrollY > Math.min(160, spanOf(shownSec()) - 1); if (y !== scrolledNow) { scrolledNow = y; document.documentElement.classList.toggle('cc-scrolled', y); follow(); } };   // the page measures its stuck bars again, so what sticks under the title moves with it
  window.addEventListener('scroll', whenScrolled, { passive: true }); whenScrolled();
  // Back to a page scrolled down: its title is put at the size it had when the person left, at once, before the scroll
  // is put back. Eased from its large size instead, it shrank after the scroll was set, and the browser's scroll
  // anchoring moved the page under it, so Back landed on other content than what was being read.
  window.CC.settleTitle = function (y) {
    var on = y > 40; scrolledNow = on; document.documentElement.classList.toggle('cc-scrolled', on);
    Array.prototype.forEach.call(document.querySelectorAll('.cc-main .cc-section > h2, .cc-main .pg-head > h2, .cc-main .cc-about-btn'), function (h) { if (h.getAnimations) h.getAnimations().forEach(function (a) { a.finish(); }); });
    follow(); scaleTitle();   // at once
  };
  // While the page tries its components' accessibility in this browser, a line under the top bar says so and why the
  // page may be slower, and goes when the check ends (the owner's, 1 December 2026).
  (function () {
    var bar = document.getElementById('cc-controlbar'); if (!bar) return;
    var note = document.createElement('div'); note.className = 'cc-running'; note.setAttribute('role', 'status'); note.hidden = true;
    note.innerHTML = '<span class="cc-running-dot" aria-hidden="true"></span><span class="cc-running-text"><span class="cc-running-say"></span><span class="cc-running-where"></span></span><button type="button" class="cc-btn cc-btn--s cc-running-pause"></button>';
    var sayEl = note.querySelector('.cc-running-say'), whereEl = note.querySelector('.cc-running-where'), pause = note.querySelector('.cc-running-pause');
    // How far it has come: components done of all, as a percentage, and the time left from the pace so far.
    var t0 = 0, d0 = 0, pausedAt = 0, pausedFor = 0;
    var left = function (pr) {
      if (!t0 || !pr || pr.done <= d0) return '';
      var per = (Date.now() - t0 - pausedFor) / (pr.done - d0), ms = per * (pr.total - pr.done), m = Math.round(ms / 60000);
      if (m > 20) return '';   // a long wait is a guess from the first few components: how far it is says enough
      return ms < 45000 ? ' · less than a minute left' : ' · about ' + m + ' minute' + (m === 1 ? '' : 's') + ' left';
    };
    var say = function () {
      var p = !!window.__sgSweepPaused, pr = window.__sgSweepProgress;
      // Only how far it is and the time left, no counts (the owner's, 1 December 2026).
      var pct = pr && pr.total ? Math.floor(pr.done / pr.total * 100) + '%' : '', eta = left(pr).replace(/^ · /, '');
      var where = [pct, eta].filter(Boolean).join(' · ');
      note.classList.toggle('is-paused', p);
      // The owner's words (1 December 2026): what runs on one line, how far it is and the time left under it.
      // On a phone it is one line at the screen's foot, so it says what runs in three words (the CSS shows one or the other).
      sayEl.innerHTML = '<span class="cc-running-long">' + (p ? 'Accessibility tests paused. Resume whenever you like.' : 'Running accessibility tests in the background. This may take a little longer the first time.') + '</span><span class="cc-running-short">Accessibility tests' + (p ? ' paused' : '') + '</span>';
      whereEl.textContent = p ? pct : where; whereEl.hidden = !(p ? pct : where);
      pause.textContent = p ? 'Resume' : 'Pause';
    };
    var tick = 0, showT = 0, allDone = false;
    pause.addEventListener('click', function () { window.__sgSweepPaused = !window.__sgSweepPaused; if (window.__sgSweepPaused) pausedAt = Date.now(); else if (pausedAt) { pausedFor += Date.now() - pausedAt; pausedAt = 0; } say(); });
    say();
    bar.insertBefore(note, bar.firstChild);
    var navAt = 0; window.addEventListener('hashchange', function () { navAt = Date.now(); }, true);
    var sync = function () {
      // Shown only once the test has run for a moment: a reload where everything is already tested starts and ends the
      // sweep at once, and the band never flickers in (the owner's, 1 December 2026).
      var on = document.documentElement.hasAttribute('data-cc-trying'), pr0 = window.__sgSweepProgress;
      // Once every component is tested, the band never comes back on this page, whatever starts again (the owner's).
      if (window.__ccSweepDone || (!on && pr0 && pr0.total && pr0.done >= pr0.total)) allDone = true;
      if (allDone) on = false;
      // Its wait to show is cancelled only when the test stops: each component tried raises the count of tries and lowers
      // it again, and a wait started afresh at every change, sooner than it ran out, kept the band from ever showing.
      if (!on) { clearTimeout(showT); showT = 0; }
      // Gone at once when the person went to another page (the check stops there): eased out, it held its height for a
      // moment and the new page's head dropped then jumped up (the owner's, 1 December 2026). Eased out only when the
      // check ends on the page it ran on.
      if (!on && !note.hidden && Date.now() - navAt < 1000) { note.hidden = true; note.classList.remove('is-leaving'); }
      else if (!on) { if (!note.hidden && !note.classList.contains('is-leaving')) { note.classList.add('is-leaving'); setTimeout(function () { note.hidden = true; note.classList.remove('is-leaving'); }, 320); } } else if (note.hidden && !showT) showT = setTimeout(function () { showT = 0; if (document.documentElement.hasAttribute('data-cc-trying') && (!window.__sgSweepProgress || window.__sgSweepProgress.done < window.__sgSweepProgress.total)) note.hidden = false; window.dispatchEvent(new Event('cc:running')); }, 1500);
      document.documentElement.classList.toggle('cc-testing', on);   // a phone's page keeps the line's height free under its last row
      if (on && !tick) { var pr = window.__sgSweepProgress; t0 = Date.now(); d0 = pr ? pr.done : 0; pausedFor = 0; say(); tick = setInterval(say, 1000); }
      if (!on && tick) { clearInterval(tick); tick = 0; }
    };
    new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-cc-trying'] }); sync();
  })();
  // Placed the moment a page is shown, before it is drawn (a mutation's callback runs before the next paint): a page
  // never shows its old title line for a frame (the owner's, 1 December 2026: it flickered). Every page already
  // written gets its button at once too, so moving between them changes nothing on the line.
  // A row parked, sorted or filtered, a list or a chip drawn again, changes nothing on a title line: those are passed over.
  var busy = false, now = function () { if (busy) return; busy = true; try { mark(); } finally { busy = false; } };
  var rowsOnly = function (t) { return t.nodeType === 1 && !!t.closest('tbody, .cc-select-list, .cc-chips'); };
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (rs) { if (rs.some(function (r) { return !rowsOnly(r.target); })) now(); }).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  now();
})();

// An empty page's card, and a page coming soon, reach down to the bottom of the screen with their content centred in
// that height, so neither sits stuck at the top, and never so far that the page scrolls (the owner's, 1 December 2026).
// A floor keeps them from shrinking to nothing on a short window. Measured again on every page change and resize.
(function () {
  function scroller(el) { for (var p = el.parentElement; p; p = p.parentElement) { var o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; } return document.scrollingElement || document.documentElement; }
  function fill() {
    Array.prototype.forEach.call(document.querySelectorAll('.cc-page-none, .cc-soon-page'), function (el) {
      if (!el.offsetParent) return;
      var floor = el.classList.contains('cc-soon-page') ? 440 : 360, r = el.getBoundingClientRect();
      el.style.minHeight = Math.max(floor, Math.round(innerHeight - r.top)) + 'px';
      var s = scroller(el), over = s.scrollHeight - s.clientHeight;
      if (over > 0) el.style.minHeight = Math.max(floor, el.offsetHeight - over) + 'px';
    });
  }
  addEventListener('hashchange', function () { requestAnimationFrame(fill); setTimeout(fill, 120); });
  addEventListener('resize', fill); addEventListener('cc:bars', fill); addEventListener('load', fill); setTimeout(fill, 0);
})();
// The menu's header height, for the folded menu's hover panel to reach the top of the window above it (the owner's,
// 1 December 2026): measured, as the header holds the system's own name or logo.
(function () {
  var sb = document.querySelector('.cc-sidebar'), hd = sb && sb.querySelector('.cc-sidebar-header'); if (!hd) return;
  var set = function () { sb.style.setProperty('--cc-side-head-h', hd.getBoundingClientRect().height + 'px'); };
  set(); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(set).observe(hd);
})();

// A thin divider before each filter and one after the last (the owner's, 3 December 2026), its own element: the page
// draws nothing on a button. The search's own chips are a list of kinds, not a page's filters, and only have them between.
// Put again whenever a bar's chips are drawn again, and touched only when they are not already right, so it never loops.
function chipSeps(g) {
  var sep = function (el) { return el && el.classList.contains('cc-sep'); }, bare = !!g.closest('.cc-search-flyout');
  var items = Array.prototype.filter.call(g.children, function (el) { return !sep(el) && !el.classList.contains('cc-mx-clear'); });
  if (!items.length) return;
  var want = [], kids = Array.prototype.slice.call(g.children);
  items.forEach(function (el, i) { if (!(bare && !i)) want.push(el); });
  var ok = want.every(function (el) { return sep(el.previousElementSibling); }) && (bare || sep(items[items.length - 1].nextElementSibling))
    && kids.every(function (el, i) { return !sep(el) || (kids[i + 1] && !sep(kids[i + 1]) && !kids[i + 1].classList.contains('cc-mx-clear')) || (!bare && kids[i - 1] === items[items.length - 1]); });
  if (ok) return;
  kids.forEach(function (el) { if (sep(el)) el.remove(); });
  var html = '<span class="cc-sep" aria-hidden="true"></span>';
  want.forEach(function (el) { el.insertAdjacentHTML('beforebegin', html); });
  if (!bare) items[items.length - 1].insertAdjacentHTML('afterend', html);
}
(function () {
  if (typeof MutationObserver === 'undefined') return;
  new MutationObserver(function (rs) { rs.forEach(function (r) { var g = r.target.nodeType === 1 && r.target.closest('.cc-chips'); if (g) chipSeps(g); }); }).observe(document.body, { childList: true, subtree: true });
})();

// The whole control center in full screen (the owner's, 6 December 2026): the browser itself full screen, everything in
// the page kept. One toggle at the rail's foot, over Mode, the two that change how everything shows; it, or Escape,
// gives the window back.
(function () {
  var rail = document.querySelector('.cc-rail'), bar = document.getElementById('cc-controlbar'); if (!rail && !bar) return;
  var root = document.documentElement, b = document.createElement('button');
  b.type = 'button'; b.className = rail ? 'cc-rail-btn cc-rail-full' : 'cc-btn cc-full-btn';
  var OPEN = '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>', SHUT = '<path d="M6 2.5V6H2.5M10 2.5V6h3.5M13.5 10H10v3.5M2.5 10H6v3.5"/>';
  var on = function () { return root.classList.contains('cc-full'); };
  var paint = function () {
    var say = on() ? 'Leave full screen' : 'Full screen', mark = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (on() ? SHUT : OPEN) + '</svg>';
    b.setAttribute('aria-pressed', String(on())); b.setAttribute('aria-label', say); b.title = say;
    b.innerHTML = rail ? '<span class="cc-rail-ic">' + mark + '</span><span class="cc-rail-lb" aria-hidden="true">' + (on() ? 'Exit' : 'Fullscreen') + '</span>' : mark;
  };
  var set = function (v) { root.classList.toggle('cc-full', v); paint(); window.dispatchEvent(new Event('cc:bars')); window.dispatchEvent(new Event('resize')); };
  b.addEventListener('click', function () {
    if (!on()) { set(true); if (root.requestFullscreen) root.requestFullscreen().catch(function () {}); }
    else { set(false); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); }
  });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && on()) set(false); });   // the browser's own Escape
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && on() && !document.fullscreenElement && !e.defaultPrevented && !root.classList.contains('cc-panel-open')) set(false); });
  if (rail) rail.insertBefore(b, rail.querySelector('.cc-rail-mode')); else bar.appendChild(b);
  paint();
  // On every screen, a phone's too, in its menu (the owner's, 27 December 2026), but where the browser cannot go full
  // screen (an iPhone's lets only a video): there it changed nothing.
  if (!document.fullscreenEnabled) b.hidden = true;
})();
