(function () {
  // How wide the window's scroll bar is (none where it floats over the page): a panel gives that room back while open.
  var gutter = function () { var de = document.documentElement; if (de.classList.contains('cc-panel-open')) return; de.style.setProperty('--cc-gutter', Math.max(0, window.innerWidth - de.clientWidth) + 'px'); };
  gutter(); window.addEventListener('resize', gutter);
  // A panel opening: the page's scroll bar measured that moment, then let go, its room given back as padding, so the page
  // under it never moves: a short page with no bar gets none (the owner's, 9 December 2026: every page checked).
  function panelLock() { gutter(); document.documentElement.classList.add('cc-panel-open'); }
  // The system's own font, read from its page's body, given back to what the page shows of the system (its previews):
  // the page's own words are the template's Schibsted Grotesk on every system (the owner's, 1 December 2026).
  try { var sysFont = getComputedStyle(document.body).fontFamily; if (sysFont) document.documentElement.style.setProperty('--cc-system-font', sysFont); } catch (e) {}
  // Its text colour the same way, read again each time the page changes mode or theme (a class or an attribute of its root).
  try {
    var sysInk = function () { var h = document.documentElement, c = getComputedStyle(document.body).color; if (c && h.style.getPropertyValue('--cc-system-ink') !== c) h.style.setProperty('--cc-system-ink', c); };
    sysInk(); new MutationObserver(sysInk).observe(document.documentElement, { attributes: true });
  } catch (e) {}
  // A component that draws into its shadow root (a Lit one) comes as a declarative one, <template shadowrootmode>,
  // which a browser attaches only while it parses a page: markup put in later (a case, a thumbnail, a drawing in a
  // panel) keeps it inert, and the component shows its bare text. Each is attached as it arrives, wherever the page
  // puts it, so every place a component is shown draws it as it ships.
  // A stylesheet many drawings share is in the page once (DATA.sheets), and each drawing names it.
  function fillSheets(sr) {
    var sheets = (self.CC_DATA || DATA || {}).sheets, st = sheets ? sr.querySelectorAll('style[data-dse-adopted]') : [];
    for (var i = 0; i < st.length; i++) { var css = sheets[st[i].getAttribute('data-dse-adopted')]; if (css && !st[i].textContent) st[i].textContent = css; }
  }
  function attachShadows(root) {
    var ts = root && root.querySelectorAll ? root.querySelectorAll('template[shadowrootmode]') : [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], host = t.parentElement;
      if (!host || host.shadowRoot) continue;
      try {
        var sr = host.attachShadow({ mode: t.getAttribute('shadowrootmode') === 'closed' ? 'closed' : 'open' });
        sr.appendChild(t.content.cloneNode(true));
        t.remove();
        fillSheets(sr); attachShadows(sr);
      } catch (e) { /* the element takes no shadow root */ }
    }
  }
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) {
      var n = ms[i].addedNodes[j];
      if (n.nodeType === 1) attachShadows(n.parentNode || n);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  // The page's data: set by its data file beside it (control-center-files.mjs), or written in the page itself.
  var DATA_TAG = document.getElementById('cc-data');
  var DATA = self.CC_DATA || JSON.parse(self.CC_DATA_JSON || (DATA_TAG && DATA_TAG.type === 'application/json' && DATA_TAG.textContent) || '{}');
  attachShadows(document);
  // Those the browser attached itself, as it read the page.
  if (DATA.sheets) Array.prototype.forEach.call(document.querySelectorAll('*'), function (e) { if (e.shadowRoot) fillSheets(e.shadowRoot); });
  var TOKENS = DATA.tokens || { colors: [], spacing: [], radii: [], sizing: [], typography: [] };
  var COMPONENTS = DATA.components || [];
  // A system Figma holds nothing of whose code says how its components are used (@useWhen, @dontUse, @a11y): its
  // documentation is the code's, and shows. With nothing said anywhere there is none to show.
  var CODE_DOCS = !!DATA.noFigma && COMPONENTS.some(function (c) { return Object.keys(c.written || {}).length > 0; });
  // A component's part (control-center-files.mjs): what only its own page reads, in a file of its own (DATA.ccParts names
  // it), loaded when that page opens. One the page loaded with it (the component the address names, every one with
  // ?all) is put in its component before anything is drawn; a page written whole has none, and every part is here.
  var PARTS = DATA.ccParts || {}, PART_IN = {}, PART_WAIT = {};
  function partTake(c) {
    var make = self.CC_PARTS && self.CC_PARTS[c.name]; if (!make) return false;
    var f = make().fields || {}; Object.keys(f).forEach(function (k) { c[k] = f[k]; });
    PART_IN[c.name] = true; return true;
  }
  function partHere(c) { return !c || !PARTS[c.name] || !!PART_IN[c.name]; }
  // The part of a component, loaded when it is not here yet (from the page around the panel when it holds it, else its
  // file): true while it loads, done(ok) called once it has (ok false: it could not be read); false when it is here.
  function needPart(c, done) {
    if (partHere(c) || partTake(c) || (self.CC_PART_TAKE && self.CC_PART_TAKE(c.name) && partTake(c))) return false;
    if (PART_WAIT[c.name]) { PART_WAIT[c.name].push(done); return true; }
    PART_WAIT[c.name] = [done];
    var s = document.createElement('script'), file = PARTS[c.name];
    (self.CC_PART_FILES = self.CC_PART_FILES || {})[c.name] = file;
    s.onload = s.onerror = function () {
      var ok = false; try { ok = partTake(c); } catch (e) { ok = false; }
      if (!ok) s.remove();   // asked for again next time
      var waiting = PART_WAIT[c.name] || []; delete PART_WAIT[c.name];
      waiting.forEach(function (f) { f(ok); });
    };
    s.src = file; document.head.appendChild(s);
    return true;
  }
  COMPONENTS.forEach(function (c) { if (PARTS[c.name]) partTake(c); });
  // What the first screen never shows, each in a later file of its own (control-center-files.mjs → LATERS; DATA.ccLater names
  // it): the brands' embedded fonts, the Showroom screens' drawings, the intent layer's text. The data keeps each value's
  // place, empty, until it is loaded; then each is put back where it was. One the page loaded with it (the address shows
  // it at once) is put back before anything is drawn.
  var LATER = DATA.ccLater || {}, LATER_IN = {}, LATER_WAIT = {};
  var LATER_GIVE = {
    productPages: function (m) { (DATA.productList || []).forEach(function (x) { if (x && x.page === '' && Object.prototype.hasOwnProperty.call(m, x.key)) x.page = m[x.key]; }); },
    fonts: function (f) { if (DATA.brands) DATA.brands.faces = f; },
    pictograms: function (m) { (DATA.pictograms || []).forEach(function (x, i) { if (x && m[i]) x.svg = m[i]; }); },
    tokenMaker: function (c) { if (DATA.tokenMaker) DATA.tokenMaker.code = c; },
    showroom: function (m) { (DATA.showroom || []).forEach(function (x) { if (x && x.markup === '' && Object.prototype.hasOwnProperty.call(m, x.key)) x.markup = m[x.key]; }); },
    intentLayer: function (t) { var il = DATA.intentLayer; if (!il) return; (t.pages || []).forEach(function (x, i) { var p = il.pages && il.pages[i]; if (x && p) Object.keys(x).forEach(function (k) { p[k] = x[k]; }); }); if (t.noPageOthers) il.noPageOthers = t.noPageOthers; }
  };
  function laterTake(k) {
    if (LATER_IN[k]) return true;
    var make = self.CC_LATER && self.CC_LATER[k]; if (!make || !LATER_GIVE[k]) return false;
    LATER_GIVE[k](make()); LATER_IN[k] = true; return true;
  }
  function laterHere(k) { return !LATER[k] || !!LATER_IN[k]; }
  // A later file, loaded when it is not here yet: true while it loads, done(ok) called once it has; false when it is here.
  function needLater(k, done) {
    if (laterHere(k) || laterTake(k)) return false;
    if (LATER_WAIT[k]) { LATER_WAIT[k].push(done); return true; }
    LATER_WAIT[k] = [done];
    var s = document.createElement('script');
    (self.CC_LATER_FILES = self.CC_LATER_FILES || {})[k] = LATER[k];
    s.onload = s.onerror = function () {
      var ok = false; try { ok = laterTake(k); } catch (e) { ok = false; }
      if (!ok) s.remove();   // asked for again next time
      var waiting = LATER_WAIT[k] || []; delete LATER_WAIT[k];
      waiting.forEach(function (f) { f(ok); });
    };
    s.src = LATER[k]; document.head.appendChild(s);
    return true;
  }
  Object.keys(LATER).forEach(laterTake);
  // The component grid (the owner's, 9 December 2026): one object wherever components are shown as tiles, the
  // Components page's bento and a token's Edit value alike, never a second look. Its markup is made here and its look is
  // one block (.cc-cgrid in 03-every-switch-on-the-page-is-the-system-s.css), so a change there changes every grid.
  // Every tile is the same element: a link to its component's page (the whole tile, never a link inside it) holding its
  // drawing and its name, plain words in one element, so no heading's or link's style ever reaches one grid and not the
  // other (the owner's, 9 December 2026: the same exact style). o.href (escaped), o.cls and o.stageCls (the caller's
  // own hooks, never a look), o.attrs and o.stageAttrs (escaped attributes: a tip, a data mark), o.stage (the drawing),
  // o.name (the name's HTML: its words, a status beside them), o.after (after the name, hidden: a list view's cells).
  function cgridItemHTML(o) {
    // A tile that holds a control of its own (o.box: a product's Preview button) is a box, never a link, since a button is
    // never inside a link: its name is the link, and it opens and lights as a link tile does (cc-cgrid-item--open).
    if (o.box) return '<div class="cc-cgrid-item cc-cgrid-item--open' + (o.cls ? ' ' + o.cls : '') + '"' + (o.attrs || '') + '>'
      + '<div class="cc-cgrid-stage' + (o.stageCls ? ' ' + o.stageCls : '') + '"' + (o.stageAttrs || '') + '>' + (o.stage || '') + '</div>'
      + '<span class="cc-cgrid-name"><a href="' + o.href + '">' + (o.name || '') + '</a>' + rowMark() + '</span>' + (o.after || '') + '</div>';
    // A tile to look into, never to open (o.still: Edit value's, the owner's, 21 December 2026: a drag there pans what is
    // drawn, so the tile is no link and lights on nothing): only the arrow after its name opens the component's page.
    if (o.still) return '<div class="cc-cgrid-item cc-cgrid-item--still' + (o.cls ? ' ' + o.cls : '') + '"' + (o.attrs || '') + '>'
      + '<div class="cc-cgrid-stage' + (o.stageCls ? ' ' + o.stageCls : '') + '"' + (o.stageAttrs || '') + '>' + (o.stage || '') + '</div>'
      + '<span class="cc-cgrid-name">' + (o.name || '') + (o.href ? '<a class="cc-cgrid-open" href="' + o.href + '" title="Open its page" aria-label="Open its page">' + rowMark() + '</a>' : '') + '</span>' + (o.after || '') + '</div>';
    return '<a class="cc-cgrid-item' + (o.cls ? ' ' + o.cls : '') + '" href="' + o.href + '"' + (o.attrs || '') + '>'
      + '<div class="cc-cgrid-stage' + (o.stageCls ? ' ' + o.stageCls : '') + '"' + (o.stageAttrs || '') + '>' + (o.stage || '') + '</div>'
      + '<span class="cc-cgrid-name">' + (o.name || '') + (o.href ? rowMark() : '') + '</span>' + (o.after || '') + '</a>';   // a link: the tables' row arrow at its name's end (the owner's, 9 December 2026)
  }
  // How a tile fits its component, the same in every grid (the owner's, 9 December 2026: each tile sized to its
  // component, centred, never squeezed). view: where it is drawn (the tile's stage, or one mode's half of it); k: the
  // component drawn there. In order:
  // 1. its width: what its parts need, never less (a switch's field over its label), and one that stretches to its room
  //    (a bar, a list row, a scrim) as wide as its tile, never a fixed width with its content lost or cut;
  // 2. its tile: the whole row when it needs more than a tile's width;
  // 3. its stage: taller for a component taller than it, unless the component only takes the height it is given (a
  //    panel, a sheet), which would grow with the stage for ever;
  // 4. what it paints, wherever its parts are (one placed by itself, an overlay's), always drawn at its real size (its
  //    tile grows instead), and centred.
  // A zoom chosen over the grid (view.__cgridZoom: 0.5, 2) draws it at that scale instead, its tile and stage sized to
  // what it then paints, and one wider than its stage scrolled to from its left edge. 0 or none: as above (Fit).
  // Fitted again whenever its stage or the component itself changes size: a panel still opening (no size yet), a page
  // that widens, a token's value tried that makes the component taller. Each stage remembers what it draws.
  var CGRID_RO = typeof ResizeObserver === 'function' ? new ResizeObserver(function (es) {
    es.forEach(function (e) { var v = e.target.__cgridView || e.target, k = v.__cgridK; if (k && k.parentNode === v && v.__cgridSize !== cgridSize(v, k)) cgridFit(v, k); });
  }) : null;
  // Light or dark, as what is drawn on a stage says it: its colour scheme when the system names one, else its own text
  // colour (dark text stands on a light surface, light text on a dark one). A system that names none would otherwise be
  // drawn on the page's own mode, dark words on a dark tile.
  function drawnScheme(el) {
    var cs = getComputedStyle(el); if (/^\s*(?:only\s+)?(?:light|dark)\s*$/.test(cs.colorScheme)) return cs.colorScheme;
    var tx = (cs.color.match(/[\d.]+/g) || []).map(Number), lum = tx.length >= 3 ? (0.2126 * tx[0] + 0.7152 * tx[1] + 0.0722 * tx[2]) / 255 : 0.5;
    return lum < 0.35 ? 'light' : lum > 0.65 ? 'dark' : cs.colorScheme;
  }
  // A gallery tile's stage in the mode its component is drawn in, as the Playground's is. Read from the stage, whose text
  // colour is the system's own: a component's may be a button's white on its own blue.
  function stageMode(at) { at.style.colorScheme = ''; var s = drawnScheme(at); if (s !== getComputedStyle(at).colorScheme) at.style.colorScheme = s; }
  function cgridFit(view, k) {
    if (CGRID_RO && view.__cgridK !== k) { if (view.__cgridK) CGRID_RO.unobserve(view.__cgridK); view.__cgridK = k; k.__cgridView = view; CGRID_RO.observe(view); CGRID_RO.observe(k); }
    if (!view.clientWidth) return;   // not laid out yet: fitted when it is
    // What it was fitted to: only a change from it fits it again. Nothing painted yet (a panel still opening): tried
    // again on the next frames.
    if (cgridFitNow(view, k) !== false) {
      view.__cgridSize = cgridSize(view, k); view.__cgridTries = 0;
      // A part still easing to its place (a sheet that slides in) is measured on its way: fitted once more where it ends.
      var moving = k.getAnimations && !view.__cgridEased ? easing(k).filter(function (a) { var t = a.effect && a.effect.getComputedTiming(); return a.playState === 'running' && t && isFinite(t.endTime); }) : [];
      if (moving.length) { view.__cgridEased = true; Promise.all(moving.map(function (a) { return a.finished.catch(function () {}); })).then(function () { if (k.parentNode === view) cgridFit(view, k); view.__cgridEased = false; }); }
      // What it paints can still change with its size the same (a button whose colour comes a moment later): looked at once
      // more, and fitted again only when that moved.
      else if (!view.__cgridCanvas && view.__cgridLooked !== k) {
        view.__cgridLooked = k; view.__cgridLook = true; var was = paintedBox(k), box = function (b, at) { return b ? [b.L - at.left, b.T - at.top, b.R - at.left, b.B - at.top].map(Math.round).join() : ''; }, then = box(was, view.getBoundingClientRect());
        setTimeout(function () { view.__cgridLook = false; if (k.parentNode === view && view.clientWidth && box(paintedBox(k), view.getBoundingClientRect()) !== then) cgridFit(view, k); }, 600);
      }
    }
    else if ((view.__cgridTries = (view.__cgridTries || 0) + 1) < 30) requestAnimationFrame(function () { if (k.parentNode === view) cgridFit(view, k); });
    else if (view.__cgridNext) { view.__cgridTries = 0; view.__cgridNext(); }   // it paints nothing at all: another of its cases, or said
  }
  // Everything moving in a component, in its own shadow roots and those of what it holds too: a browser lists only the
  // animations of the tree it is asked in.
  function easing(k) {
    var all = k.getAnimations({ subtree: true });
    (function go(e) { if (e.shadowRoot) { all = all.concat(e.shadowRoot.getAnimations ? e.shadowRoot.getAnimations() : []); go(e.shadowRoot); } Array.prototype.forEach.call(e.children || [], go); })(k);
    return all.filter(function (a, i) { return all.indexOf(a) === i; });
  }
  function cgridSize(v, k) { return [v.clientWidth, v.clientHeight, k.offsetWidth, k.offsetHeight].join(); }
  // What a drawing really paints: its words, fills, lines and pictures, never a box that only holds them (a part closed, a
  // row that stretches), and never what a part of it clips away. null when it paints nothing.
  function paintedBox(k) {
    var L = Infinity, T = Infinity, R = -Infinity, B = -Infinity, clear = function (c) { return !c || c === 'transparent' || /^rgba\(.*,\s*0(?:\.0+)?\)$|\/\s*0(?:\.0+)?%?\)$/.test(c); };
    var ink = function (e, cs) {
      if (/^(svg|img|input|textarea|select|video|canvas|progress|meter|iframe)$/i.test(e.tagName)) return true;
      if (!clear(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none') return true;
      if (['Top', 'Right', 'Bottom', 'Left'].some(function (x) { return parseFloat(cs['border' + x + 'Width']) && !clear(cs['border' + x + 'Color']); })) return true;
      if (['::before', '::after'].some(function (x) { var p = getComputedStyle(e, x); return p.content !== 'none' && p.content !== 'normal' && p.display !== 'none' && (!clear(p.backgroundColor) || /[^"'\s]/.test(p.content)); })) return true;
      return !e.shadowRoot && cs.display !== 'contents' && Array.prototype.some.call(e.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim(); });
    };
    // Words with no box of their own round them (put straight in a slot, or in an element written display: contents),
    // where they stand and as far as the part that holds them shows them.
    var words = function (list, c) { Array.prototype.forEach.call(list, function (x) { if (x.nodeType !== 3 || !x.nodeValue.trim()) return; var g = document.createRange(); g.selectNodeContents(x); var r = g.getBoundingClientRect(), l = Math.max(r.left, c.l), t = Math.max(r.top, c.t), h = Math.min(r.right, c.r), b = Math.min(r.bottom, c.b); if (h - l > 1 && b - t > 1) { L = Math.min(L, l); T = Math.min(T, t); R = Math.max(R, h); B = Math.max(B, b); } }); };
    (function look(e, c) {
      var cs = getComputedStyle(e); if (cs.display === 'none' || +cs.opacity === 0) return;
      var r = e.getBoundingClientRect(), q = { l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b) }, seen = q.r - q.l > 1 && q.b - q.t > 1;
      if (/inset\(50%|rect\(0/.test(cs.clipPath) || /rect\((?:0|1)px/.test(cs.clip)) return;   // words kept for a screen reader alone
      if ((seen || (r.width * r.height >= 1 && q.r > q.l && q.b > q.t && !(r.width <= 1 && r.height <= 1))) && cs.visibility !== 'hidden' && ink(e, cs)) { L = Math.min(L, q.l); T = Math.min(T, q.t); R = Math.max(R, q.r); B = Math.max(B, q.b); }
      if (/^svg$/i.test(e.tagName)) return;
      var cut = e !== k && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') && cs.display !== 'contents' ? q : c;
      if (cut === q && !(q.r > q.l && q.b > q.t)) return;
      // What a page puts in a component is looked at where its slot stands, so a part that scrolls cuts it there too.
      var put = e.localName === 'slot' && e.assignedNodes ? e.assignedNodes() : [];
      if (cs.display === 'contents' && !e.shadowRoot && cs.visibility !== 'hidden') words(put.length ? put : e.childNodes, cut);
      Array.prototype.forEach.call(put.length ? put : (e.shadowRoot || e).children, function (x) { if (x.nodeType === 1) look(x, cut); });
    })(k, { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity });
    return R > L && B > T ? { L: L, T: T, R: R, B: B } : null;
  }
  function cgridFitNow(view, k) {
    var tile = view.closest('.cc-cgrid-item'), PAD = 56,   /* room round a component in its tile: 32px more (the owner's, 9 December 2026) */ rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    var Z = +view.__cgridZoom || 0;
    // A canvas (view.__cgridCanvas: Edit value's, the owner's, 21 December 2026: "it should just zoom"): its tile keeps
    // the size it has at Fit whatever the zoom, and the zoom draws larger or smaller inside it, panned to see the rest.
    var canvas = !!view.__cgridCanvas, ZS = canvas ? 0 : Z;
    view.scrollLeft = 0; view.scrollTop = 0; view.style.overflow = ''; view.style.removeProperty('--cc-cgrid-ex'); view.style.removeProperty('--cc-cgrid-ey');
    k.style.flex = 'none'; k.style.transformOrigin = 'center'; k.style.transform = tile && !canvas ? 'translate(0px, 0px)' : '';   /* measured as it is drawn: what it pins (a close button) is pinned to it, never to its stage */ k.style.maxWidth = ''; k.style.width = ''; if (!canvas) k.style.height = '';
    // Its own rule first (the owner's, 9 December 2026: respect the component's max size, never force the fill): the
    // least and most width its CSS gives it bound every width set here.
    var kcs = getComputedStyle(k), kMax = parseFloat(kcs.maxWidth), kMin = parseFloat(kcs.minWidth) || 0, own = function (w) { return Math.max(kMin, isNaN(kMax) ? w : Math.min(kMax, w)); };
    // A screen of a breakpoint's width (Edit value's) is that wide whatever it holds, and paints its own box: none of its
    // parts is measured, which is most of what fitting costs (18 December 2026: 44 style reads a tile, 9 tiles a switch).
    var fixed = k.classList.contains('cc-wi-screen');
    // A width given by its canvas (view.__cgridW: Edit value's, one width a component in every view, the owner's,
    // 21 December 2026): used as it is, nothing measured for it.
    var given = canvas && !fixed ? +view.__cgridW || 0 : 0;
    // (a screen: none of this is read, each read a layout of the whole page, 21 December 2026: 190-300ms a switch)
    var sized = fixed || !!given;
    var auto = sized ? 0 : k.offsetWidth; if (!sized) k.style.width = 'max-content'; var need = sized ? 0 : k.offsetWidth;
    var fluid = !sized && (!auto || auto >= view.clientWidth - 1);
    if (given) k.style.width = own(given) + 'px';
    // Words that would all stand on one line (a page of text beside a header) wrap at the row's width, never drawn tiny.
    var row = tile && !canvas ? tile.parentNode.clientWidth - 2 * PAD : 0;
    // But never narrower than what cannot wrap (a field of a set width), which its own edge would cut: drawn smaller
    // instead. Nor so narrow that a label runs into the field beside it, which the width a browser gives a component as its
    // own can be: as much wider as the label is short, and a little more to stand clear of it (twice, as another part may
    // take as much again across the field). A part that runs past its box at any width is meant to: left as wide as it was.
    if (row > 0 && need > 0) {
      var least = need, clears = false; if (need > row) { k.style.width = 'min-content'; least = Math.max(row, k.offsetWidth); }
      var wide = least;
      for (var go = 0; go < 4 && !clears && wide <= 2 * need; go++) {
        k.style.width = wide + 'px'; var tight = 0; Array.prototype.forEach.call(k.querySelectorAll('*'), function (e) {
          var past = e.scrollWidth - e.clientWidth, n = e.nextElementSibling; if (past <= tight || !n || !e.offsetWidth || getComputedStyle(e).overflowX !== 'visible') return;
          var r = e.getBoundingClientRect(), b = n.getBoundingClientRect(), z = r.width / e.offsetWidth;   // z: the picture may be drawn smaller already
          if (b.width && b.left > r.left && b.top < r.bottom && b.bottom > r.top && r.left + e.scrollWidth * z > b.left) tight = past;
        });
        if (tight <= 1) clears = true; else wide += 2 * tight + (go ? 0 : 16);
      }
      need = clears ? wide : least;
    }
    if (given) { /* set above */ } else if (!fixed) k.style.width = fluid ? own(Math.max(need, 20 * rem)) + 'px' : need > auto + 1 ? own(need) + 'px' : '';
    // A part whose words still run past its own box (a label beside a field) widens it the rest.
    for (var tries = 0; tries < 3 && !sized; tries++) {
      var extra = 0; Array.prototype.forEach.call(k.querySelectorAll('*'), function (e) { var cs = getComputedStyle(e); if (cs.overflowX === 'visible' || e.clientWidth < 3) return; var d = e.scrollWidth - e.clientWidth; if (d > extra) extra = d; });   // (one pixel wide: words for a screen reader)
      if (row > 0) extra = Math.min(extra, row - k.offsetWidth);
      if (extra <= 1) break; k.style.width = (k.offsetWidth + extra) + 'px';
    }
    // One that cuts what runs past its own edge, when a wider box shows all of it: as wide as that takes, drawn smaller.
    if (tile && !sized && getComputedStyle(k).overflowX !== 'visible') {
      var past = k.scrollWidth - k.clientWidth, had = k.style.width;
      if (past > 1) { k.style.width = own(k.offsetWidth + past) + 'px'; if (k.scrollWidth > k.clientWidth + 1) k.style.width = had; }
    }
    // As tall as the stage by its own rule (height: 100%): as tall as what it holds, so there is room round it here too.
    if (tile && !canvas && !sized) {
      var tall = function () { var h = k.offsetHeight, was = view.style.height; view.style.height = (view.clientHeight + 100) + 'px'; var up = k.offsetHeight > h + 50; view.style.height = was; return up; };
      if (tall()) { k.style.height = 'auto'; if (tall() || !paintedBox(k)) k.style.height = (view.clientHeight - 2 * PAD) + 'px'; }
      // One with no height of its own, its part pinned from the top of the screen to the bottom (a side menu): the height
      // of a stage, and as much more as that part holds, else it is pinned to nothing and never seen.
      else if (!k.offsetHeight && !paintedBox(k)) {
        k.style.height = (view.clientHeight - 2 * PAD) + 'px';
        if (!paintedBox(k)) k.style.height = '';
        else { var more = 0; (function deep(e) { var cs = getComputedStyle(e); if (cs.overflowY !== 'visible' && e.clientHeight > 2) more = Math.max(more, e.scrollHeight - e.clientHeight); Array.prototype.forEach.call((e.shadowRoot || e).children, deep); if (e.shadowRoot) Array.prototype.forEach.call(e.children, deep); })(k); if (more) k.style.height = (k.offsetHeight + Math.min(more, 400)) + 'px'; }
      }
    }
    // Its tile spans as many of the grid's columns as it needs (the owner's, 9 December 2026: a real bento, tiles of
    // more than two sizes): one column for a button, two or three for a field or a bar, the whole row past that.
    // A canvas's tile: the whole row when its views stand side by side (All, Both), else one column, as wide as the grid's
    // own (Edit value sets it to its screen's): nothing measured.
    if (tile && canvas) { var many = Array.prototype.filter.call(view.parentNode.children, function (x) { return !x.hidden && x.className === view.className; }).length > 1; tile.style.gridColumn = many ? '1 / -1' : ''; tile.classList.toggle('is-wide', many); }
    if (tile && !canvas) {
      var grid = tile.parentNode, cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean), colW = parseFloat(cols[0]) || view.clientWidth, gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      // A stage of several views side by side (Edit value's All: one per mode) needs room for each of them, whichever is
      // fitted last.
      var sibs = Array.prototype.filter.call(view.parentNode.children, function (x) { return x === view || (!x.hidden && x.className === view.className); });
      var ink0 = sibs.length === 1 && paintedBox(k), inkW = ink0 ? ink0.R - ink0.L : k.offsetWidth;   // the room what it paints needs, never a closed part's
      var needW = sibs.length === 1 ? Math.max(inkW, fluid ? 0 : Math.min(inkW, k.offsetWidth)) * (ZS || 1) + 2 * PAD : sibs.reduce(function (a, x) { var kk = x === view ? k : x.__cgridK; return a + (kk ? kk.offsetWidth : k.offsetWidth) * (ZS || 1) + 2 * PAD; }, 0);
      var span = Math.max(1, Math.ceil((needW + gap) / (colW + gap)));
      tile.classList.toggle('is-wide', span >= cols.length && cols.length > 1);
      tile.style.gridColumn = span > 1 && span < cols.length ? 'span ' + span : '';
    }
    if (fluid) k.style.width = own(Math.max(k.offsetWidth, view.clientWidth - 2 * PAD)) + 'px';   // stretching: its tile's width, inset, never past its own max-width
    // Taller than its stage: the stage grows, unless its height is the stage's (it grows with it).
    var h0 = k.offsetHeight, vh = view.style.height, stretchesUp = false;
    if (!sized) { view.style.height = (view.clientHeight + 100) + 'px'; stretchesUp = k.offsetHeight > h0 + 50; view.style.height = vh; }   // a screen's height is its content's, never its stage's
    var PADV = PAD + 40;   // above and below it: 40px more than at its sides (the owner's, 9 December 2026)
    if (tile && !canvas && !sized) { var ink1 = paintedBox(k); h0 = ink1 ? ink1.B - ink1.T : 0; stretchesUp = false; view.style.height = ''; }   // by what it paints: a menu closed takes no room, a dialog past its box takes its own
    if (!stretchesUp && h0 * (ZS || 1) > view.clientHeight - 2 * PADV) view.style.height = (h0 * (ZS || 1) + 2 * PADV) + 'px';   // as tall as it needs, never capped
    // What it paints, wherever its parts are.
    var L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
    // A screen draws no edge now (the owner's, 21 December 2026): what its component paints is centred, not the screen,
    // so one that hugs sits in the middle of its tile rather than at the screen's left.
    if (tile && !canvas && !sized) { var ink = paintedBox(k); if (ink) { L = ink.L; T = ink.T; R = ink.R; B = ink.B; } }
    else (function drawn(e) {
      var cs = getComputedStyle(e); if (cs.display === 'none') return;
      var r = e.getBoundingClientRect();
      // In a screen, a box counts only where it paints (its words, a fill, a line, a picture): a block that only stretches
      // to the screen's width would otherwise centre the screen, its component left at its edge.
      var paints = !fixed || /^(svg|img|input|button|textarea|select|video|canvas)$/i.test(e.tagName) || (cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) || parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth) || cs.boxShadow !== 'none' || Array.prototype.some.call(e.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim(); });
      if (paints && cs.visibility !== 'hidden' && r.width * r.height >= 1) { L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); }
      if (e !== k && cs.overflowX !== 'visible' && cs.overflowY !== 'visible') return;
      for (var i = 0; i < e.children.length; i++) drawn(e.children[i]);
    })(fixed && k.firstElementChild ? k.firstElementChild : k);
    // Nothing painted in its screen yet (its styles still coming): tried again on the next frames (cgridFit), never fitted
    // to the screen's whole width, which drew it small and at the left until something moved (the owner's, 21 December 2026).
    if (!(R > L && B > T)) return false;
    var bw = R - L, bh = B - T, vw = view.clientWidth, vhh = view.clientHeight;
    // Always its real size (the owner's, 9 December 2026: never larger, never shrunk): one that does not fit has a
    // bigger tile instead, more columns (above) and a taller stage. Only one wider than a whole row (a small screen)
    // is drawn smaller, to the row's width.
    var scFit = Math.max(0.1, Math.min(1, (vw - PAD) / bw)), sc = canvas && Z ? scFit * Z : Z || scFit;   // a canvas's zoom a multiple of its Fit
    // Drawn smaller to fit: its stage only as tall as what it then paints, never the height of it at full size (a
    // canvas's always, at any zoom: its size is Fit's).
    if ((!Z || canvas) && scFit < 1 && !stretchesUp) { view.style.height = vh; if (bh * scFit + 2 * PADV > view.clientHeight) view.style.height = (bh * scFit + 2 * PADV) + 'px'; }
    // Zoomed past its stage: scrolled, from its left edge (and a canvas from its top edge too), with room after it so
    // its far edges are reached as its near ones are.
    var overX = bw * sc > vw - PAD, overY = canvas && bh * sc > view.clientHeight - PAD; if (overX || overY) view.style.overflow = canvas ? 'hidden' : 'auto';   // a canvas pans by a drag only: a wheel or a trackpad scrolls the page (the owner's, 21 December 2026)
    var a = view.getBoundingClientRect(), kb = k.getBoundingClientRect(), cx = (kb.left + kb.right) / 2, cy = (kb.top + kb.bottom) / 2;
    var tx = overX ? a.left + PAD / 2 - cx - sc * (L - cx) : (a.left + a.right) / 2 - cx - sc * ((L + R) / 2 - cx), ty = overY ? a.top + PAD / 2 - cy - sc * (T - cy) : (a.top + a.bottom) / 2 - cy - sc * ((T + B) / 2 - cy);
    view.__cgridScale = sc; view.__cgridFit = scFit; view.style.setProperty('--cc-cgrid-sc', String(sc));   // a mark drawn over it keeps its own width at any scale   // the scale drawn at and Fit's, for a zoom field that says the real one
    if (view.__onFit) view.__onFit();
    k.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    // Placed and sized, it may paint another box (a sheet as tall as its stage, a page whose words wrap anew): its stage and
    // its place follow what it paints now, so it is always in the middle with its room.
    for (var more = 0; more < 3 && tile && !canvas && !sized && !overX && !stretchesUp; more++) {
      var now = paintedBox(k); if (!now) break;
      var grown = view.style.height; view.style.height = ''; var tallTo = now.B - now.T + 2 * PADV; if (tallTo <= view.clientHeight) tallTo = 0;
      view.style.height = tallTo ? (grown && Math.abs(parseFloat(grown) - tallTo) <= 1 ? grown : tallTo + 'px') : '';
      now = paintedBox(k); var va = view.getBoundingClientRect(); if (!now) break;
      var dx = (va.left + va.right - now.L - now.R) / 2, dy = (va.top + va.bottom - now.T - now.B) / 2;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && view.style.height === grown) break;
      tx += dx; ty += dy; k.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    }
    if (canvas && overX) view.style.setProperty('--cc-cgrid-ex', Math.ceil(PAD + bw * sc) + 'px');
    if (canvas && overY) view.style.setProperty('--cc-cgrid-ey', Math.ceil(PAD + bh * sc) + 'px');
    // Zoomed in, a canvas opens on the middle of what it draws, as a zoom from its middle would show it.
    // (its middle as drawn: its layout box, wider than what it paints at a scale, would scroll to an empty middle)
    if (canvas && overX) view.scrollLeft = Math.max(0, PAD / 2 + bw * sc / 2 - vw / 2);
    if (canvas && overY) view.scrollTop = Math.max(0, PAD / 2 + bh * sc / 2 - view.clientHeight / 2);
    // What is pinned to its corner over the scroll (Edit value's breakpoint names) moves with it now, in this frame, not
    // a frame later when the scroll event comes (the owner's, 21 December 2026: the names flickered on a zoom).
    view.style.setProperty('--cc-wi-sx', view.scrollLeft + 'px'); view.style.setProperty('--cc-wi-sy', view.scrollTop + 'px');
  }
  // A slider's filled part (10-theme-editor.css draws it): how far along its value is, kept on the slider as it moves,
  // as it is drawn, and when a script sets its value (ccRangeFill).
  function ccRangeFill(r) { var lo = parseFloat(r.min) || 0, hi = parseFloat(r.max), v = parseFloat(r.value); if (!isFinite(hi) || hi <= lo) hi = 100; r.style.setProperty('--cc-range-fill', Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)).toFixed(2) + '%'); }
  (function () {
    var sweep = function () { Array.prototype.forEach.call(document.querySelectorAll('.cc-ts-range input[type="range"]'), ccRangeFill); }, queued = false;
    document.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('.cc-ts-range input[type="range"]')) ccRangeFill(e.target); }, true);
    if (typeof MutationObserver === 'function') new MutationObserver(function () { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; sweep(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  })();
  // What a switch changes eases in, never swapped at once (the owner's, 9 December 2026): a choice made in any switch on
  // the page, and what follows it in its section (a table for a map, the tiles in another mode, a column's pane) fades
  // in quickly where it is, nothing moving. A part that eases in by itself already (cc-view-in) is left to it. Still for one who asks for less.
  function ccEaseIn(el) {
    if (!el.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    if (el.getAnimations && el.getAnimations().length) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });   // a quick fade, never a move (the owner's, 9 December 2026)
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cc-switch > button, .cc-switch > [data-v], .cc-switch label, .cc-view-switch > button');
    if (!b || b.disabled || b.getAttribute('aria-pressed') === 'true' || b.classList.contains('selected')) return;
    if (b.hasAttribute('data-tl-view')) return;   // Activity's table and timeline change places at once: a whole page fading from nothing read as a flash (the owner's, 25 December 2026)
    var sw = b.closest('.cc-switch, .cc-view-switch'), scope = sw.closest('.cc-section, .cc-comp-panel, dialog, .pg-inspect, .pg-card-section, .cc-wi-preview') || document.body;
    var key = sw.getAttribute('aria-label') || '', scopeId = scope.id;
    requestAnimationFrame(function () {
      // Drawn anew on the choice (the Tokens page draws its whole head again): the new switch, found by its name.
      if (!sw.isConnected) { var root = (scopeId && document.getElementById(scopeId)) || document; sw = Array.prototype.filter.call(root.querySelectorAll('.cc-switch, .cc-view-switch'), function (x) { return key && x.getAttribute('aria-label') === key && x.offsetParent; })[0]; scope = (scopeId && document.getElementById(scopeId)) || document.body; if (!sw) return; }
      // What follows its bar, never the bar's own other controls (a filter beside it).
      var from = sw.closest('.pg-par-sum, .cc-cards-filter, .cc-tk-filter, .pg-inspect-head, .pg-panel-seg, .cc-todo-head') || sw;
      var out = [];
      for (var n = from; n && n !== scope && out.length < 12; n = n.parentElement) {
        for (var x = n.nextElementSibling; x && out.length < 12; x = x.nextElementSibling) if (x.offsetParent && x.getBoundingClientRect().height > 0) out.push(x);
      }
      out.forEach(ccEaseIn);
    });
  }, true);
  function cgridHTML(tiles, cls) { return '<div class="cc-cgrid' + (cls ? ' ' + cls : '') + '">' + tiles.join('') + '</div>'; }
  // A file the page names that could not be read, when a person is waiting for it: a build since this page opened has
  // taken it (each build keeps the one before it, no more), or the connection dropped. The page is opened again once, at
  // the same address, and reads the files its folder holds now. Once a file for this tab: missed again, the page says so
  // instead, never opening again and again. The page's own check for a newer copy (in the template's head) moves to one
  // only over http and when nobody is in the middle of something: this is for the moment a person is waiting, on a file
  // opened from disk too. true: the page is opening again.
  function openAgain(file) {
    try { var k = 'cc-open-again:' + file; if (!file || sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); } catch (e) { return false; }
    location.reload(); return true;
  }
  // A component the code has only as a CSS class (its class in the stylesheet, no component file, nothing it renders):
  // found, yet with no props to read or try, so its page draws it from Figma's structure.
  // Where an accessibility finding is, as places of a table (What it affects, in the row's panel), never a run-on list in
  // a sentence: each place's part, what of it, its element. Carried inside the finding's text as a hidden mark the panel
  // reads (placesTag), so every source of findings says its places one way.
  var PLACE_TAG = { button: 'Button', a: 'Link', input: 'Field', select: 'Select', textarea: 'Text field', img: 'Image', svg: 'Icon', path: 'Icon', g: 'Icon', label: 'Label', li: 'List item', ul: 'List', table: 'Table' };
  function placeOf(desc) {
    var d = String(desc || ''), m = /^(.*?)\s*\((.*)\)\s*(?:in\s+(.+))?$/.exec(d), own = (m ? m[1] : d.split(' in ')[0]).trim(), what = m ? m[2] : '';
    var tag = /^<(\w+)>/.exec(own), el = /^(\w+)?[#.]/.exec(own), word = tag ? tag[1] : el && el[1] ? el[1] : '';
    var cls = /\.([\w-]+)/.exec(own);
    var part = PLACE_TAG[String(word).toLowerCase()] || (cls ? cls[1].replace(/[-_]+/g, ' ').replace(/^\w/, function (k) { return k.toUpperCase(); }) : '');
    return { part: part, what: what || (tag ? d.replace(/^<\w+>\s*/, '').split(' in ')[0] : ''), element: tag ? '<' + tag[1] + '>' : own };
  }
  function placesTag(list) { list = (list || []).filter(Boolean); return list.length ? '<span class="cc-places" hidden data-places="' + esc(JSON.stringify(list)) + '"></span>' : ''; }
  function cssOnly(c) { return !!c && !c.codeOnly && !(c.api && c.api.file) && !c.source && !c.markup && !(c.renders || []).length; }
  // The page is still while the search is open (the loops below skip a beat).
  var ccQuiet = function () { return document.documentElement.classList.contains('cc-searching'); };
  // The page keeps the root size it loaded with: a system whose own CSS sizes text on a mode attribute (data-color, data-size)
  // would otherwise shrink or grow every rem on the page when a mode is switched on <html>.
  document.documentElement.style.fontSize = getComputedStyle(document.documentElement).fontSize;
  // The whole page in the family the theme chosen names (its font token, as that theme sets it), whatever the code's own page
  // rule writes by hand; read again whenever the theme, the brand or the mode changes.
  (function () {
    var tf = TOKENS.typeFamily && TOKENS.typeFamily.var ? TOKENS.typeFamily.var : ((TOKENS.typography || []).map(function (t) { return t.family && t.family.var; }).filter(Boolean)[0] || null);
    if (!tf) return;
    var apply = function () { var at = document.querySelector('.cc-layout') || document.body, fam = getComputedStyle(at).getPropertyValue(tf).trim(); document.body.style.fontFamily = fam ? fam + ', system-ui, sans-serif' : ''; };
    apply();
    // Read once the theme's own styles have landed (a brand's are written into the page just after its attribute).
    var later = function () { apply(); setTimeout(apply, 60); };
    if (typeof MutationObserver !== 'undefined') { var fo = new MutationObserver(later); fo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-brand', 'data-theme', 'data-cc-scheme', 'data-cc-content', 'class'] }); fo.observe(document.head, { childList: true, subtree: true, characterData: true }); }
  })();
  // The room a card lets its stuck head paint past its edge: the page's radius as a plain length, which is all the
  // browser takes there (a system whose radius is calc(12px + 4px) would otherwise get none, and its card borders show).
  (function () { var p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;width:var(--cc-radius)'; document.body.appendChild(p); var w = p.getBoundingClientRect().width; p.remove(); if (w > 0) document.documentElement.style.setProperty('--cc-clip-m', Math.ceil(w) + 'px'); })();
  // What each component is, as the data gives it, taken before anything is drawn (drawing adds to it): the base of its
  // signature, which says whether accessibility results kept for it still hold (compSig).
  var COMP_DATA = {};
  COMPONENTS.forEach(function (c) {
    var a = {}; Object.keys(c.a11y || {}).forEach(function (k) { if (!/^(checked|audited|static|sources)$/.test(k)) a[k] = c.a11y[k]; });
    // Where a render, or the markup copied from a page, was placed on the page it was measured in (top: 112665px) is not
    // the component: left out of both, so a component moved down a page is not tried again (it was, on every build).
    var renders = c.renders ? JSON.parse(noPlace(JSON.stringify(c.renders))) : null;
    COMP_DATA[c.name] = noScopeIds(JSON.stringify([c.name, c.cls, c.role, c.markup && noPlace(c.markup), c.markups && c.markups.map(function (m) { return typeof m === 'string' ? noPlace(m) : JSON.parse(noPlace(JSON.stringify(m))); }), c.controls, a].concat(renders ? [renders] : [])));
  });
  // The system's CSS as its rules, in any order: a bundler can write the same rules in another order on each build
  // (the project's Vite does), which changes nothing a result rests on.
  // A Vue component's scoped id (data-v-1a2b3c4d) is a hash of where its file sits on the computer that built the page:
  // the same component built in another folder, or by the team's pipeline, gets another one. Left out of every
  // signature, so results saved anywhere hold wherever the page is built.
  function noPlace(text) { return String(text).replace(/\b(top|left|right|bottom|inset)\s*:\s*-?[\d.]+px/g, '$1:*'); }
  function noScopeIds(text) { return String(text).replace(/data-v-[0-9a-f]{6,}/g, 'data-v'); }
  function cssSigText(css) { return noScopeIds(css).split('}').map(function (x) { return x.trim(); }).filter(Boolean).sort().join('}'); }
  // What a component's accessibility result rests on beyond its own data: the system's CSS and the checks themselves
  // (wcag-page.js). Never the page's own code, its data or what a build measures, which change with every build: a
  // result kept in this browser holds until the code, Figma or the checks change, and only what changed is tried again.
  var PAGE_SIG = sigOf(Array.prototype.filter.call(document.querySelectorAll('style[data-system], script:not([type="application/json"])'), function (s) { return s.tagName === 'STYLE' || /wcag-page\.js/.test(s.textContent.slice(0, 200)); }).map(function (s) { return s.tagName === 'STYLE' ? cssSigText(s.textContent) : s.textContent; }).join('\u0000'));
  var html = document.documentElement, main = document.getElementById('cc-main'), nav = document.getElementById('cc-nav');
  // A page opens at its top (route), a reload too: the browser puts back where the person had scrolled only once the
  // page has loaded, after the page has opened at its top, so the page keeps its own place instead.
  try { history.scrollRestoration = 'manual'; } catch (e) { /* an older browser: it keeps its own */ }
  // A product at its own address (?product=<key>): its built page alone over the whole window, nothing of this page drawn.
  // It runs in a frame, sandboxed: its scripts run, nothing of this page is theirs. Once hosted somewhere, it is there.
  var prodKey = /[?&]product=([^&]*)/.exec(location.search);
  var prodAt = prodKey && (DATA.productList || []).find(function (x) { try { return x.key === decodeURIComponent(prodKey[1]); } catch (err) { return false; } });
  if (prodAt && prodAt.url) { location.replace(prodAt.url); return; }
  if (prodAt && prodAt.page != null) {
    window.stop();   // the rest of this page is never read: it is the product's window now
    var prodShow = function () {
      var f = document.createElement('iframe'); f.className = 'cc-product-frame'; f.title = prodAt.name;
      f.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-downloads'); f.srcdoc = prodAt.page;
      document.title = prodAt.name; html.classList.add('cc-product', 'cc-ready'); document.body.appendChild(f);
    };
    if (!needLater('productPages', prodShow)) prodShow();
    return;
  }
  // Opened in the Status page's panel (?embed): the component's page alone, no menu and no bar.
  if (/[?&]embed\b/.test(location.search)) html.classList.add('cc-embed');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // A share as the Status page draws it (06-health.css): its track, filled in the colour of how far along it is (done,
  // to check, to fix), or the colour given. Nothing done: the empty track, no colour.
  function healthBar(v, lv) { return '<span class="cc-health-bar" aria-hidden="true">' + (v > 0 ? '<span class="is-' + (lv || (v >= 90 ? 'done' : v >= 75 ? 'check' : 'fix')) + '" style="width:' + Number(v) + '%"></span>' : '') + '</span>'; }
  // How far along a list is, as one card (doneCard below): how much is done, big, then one bold bar of its states
  // (done, to check, to fix: the filters' own colours below it) side by side, each as wide as its share. The Rules
  // page, the Documentation page and the Accessibility page draw it alike, from this one function and one set of
  // styles (cc-cx-score in 09-component-playground.css), so a change to it changes all of them.
  // items: [{ state: 'done' | 'check' | 'fix' }].
  var DONE_STATES = ['done', 'check', 'fix'];
  // how: what the number counts, in a few plain sentences, in the tip at the card's top right as the Status page's cards have it.
  // One bold bar for a card (the owner's, 1 December 2026, in place of a ring and a bar per area): its states side by
  // side, each as wide as its share (never too narrow for its number), the number inside. parts: [{ cls: 'done' |
  // 'check' | 'fix', n }]. And under it what is left, each state that has anything in the page's own word, so no
  // legend is needed; a state with nothing is not said, and done is the big number's (the owner's, 1 December 2026).
  function boldBar(parts) {
    var t = parts.reduce(function (k, x) { return k + x.n; }, 0), on = parts.filter(function (x) { return x.n > 0; });
    if (!t) return '';
    return '<span class="cc-bold-bar" aria-hidden="true">' + on.map(function (x) { return '<span class="is-' + x.cls + '" style="flex:' + Math.max(x.n / t, 0.015).toFixed(3) + '"></span>'; }).join('') + '</span>';   // no number inside: the words under it say them (the owner's, 1 December 2026)
  }
  function boldWords(parts) {
    if (!parts.some(function (x) { return x.n > 0; })) return '';   // nothing left: no line
    return '<p class="cc-bold-words">' + parts.filter(function (x) { return x.n > 0; }).map(function (x) { return '<span class="is-' + x.cls + '"><i aria-hidden="true"></i>' + esc(x.line) + '</span>'; }).join('') + '</p>';
  }
  // What a score was read from, under its words, and after it what the last run read less of, so a number that rose because
  // less was checked never looks like good news (read-from.mjs cardWords). The detail of it is in the card's tip.
  function readWords(x) {
    return x && (x.line || x.less) ? '<p class="cc-health-read">' + esc([x.line, x.less].filter(Boolean).join(' ')) + '</p>' : '';
  }
  // A page's card: how much is done, big, then the bold bar and its words. words: the page's own for what is done, to
  // check and to fix (Done, Review, Missing on Documentation, Met, Review, Issues on Accessibility, Done, Decide, Fix on
  // Rules). items: [{ state: 'done' | 'check' | 'fix' }]. how: what the number counts, in the tip at the card's top right.
  // A card read from a source scan-status says is out of date (scan-status.mjs) keeps its colours but sinks into the page,
  // with a dashed edge and faint hatching, and its top right says Out of date in a neutral tag (never a status's colour)
  // beside the page's small bordered button that reads it again, so a number from an old read never looks current and
  // never leaves the person without the way to fix it (the owner's, 22 December 2026: no bell, the cards alone say it).
  // reads: the source the card is counted from, its own title when none is given. A source old only for the checks that
  // wait on a fresh scan (rulesOnly) is old on the Rules page alone.
  function staleSource(title, reads) {
    var S = (DATA.scanStatus && DATA.scanStatus.sources) || [], one = function (n) { return String(n).toLowerCase().replace(/s$/, ''); }, k = one((reads && reads.from) || title);
    return S.filter(function (x) { return one(x.name) === k && x.old && (!x.rulesOnly || (reads && reads.rules)); })[0] || null;
  }
  // The tag and the button are one height and one corner (the small control's), the button the rescan mark alone, its
  // full words in its title, sending its request as every Send to your agent does. Without a request, the tag alone.
  var RESCAN_MARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1M13.5 2.5v3h-3"/></svg>';
  function outdatedFlag(src, title) {
    return '<span class="cc-health-flag' + (title.length > 8 ? ' is-long' : '') + '"><span class="cc-outdated-tag" title="' + esc(src.says) + '">' + esc(src.status) + '</span>'
      + (src.ask ? '<button type="button" class="cc-btn cc-btn--s cc-outdated-act" data-copy="' + esc(src.ask) + '" title="' + esc(src.act) + '" aria-label="' + esc(src.act) + '">' + RESCAN_MARK + '</button>' : '')
      + '</span>';
  }
  function doneCard(title, items, how, words, reads) {
    if (!items.length) return '';
    var stale = staleSource(title, reads);
    words = words || ['Done', 'Review', 'Fix'];
    var all = { done: 0, check: 0, fix: 0 };
    items.forEach(function (x) { all[x.state]++; });
    var t = all.done + all.check + all.fix, pct = Math.floor(all.done / t * 100);   // rounded down, as the Status page's cards are: 100% is all done
    var parts = DONE_STATES.map(function (k, i) { return { cls: k, n: all[k], line: all[k] + ' ' + words[i].toLowerCase() }; });
    return '<div class="cc-health-tile cc-cx-score' + (stale ? ' is-outdated' : '') + '"><div class="cc-health-top"><p class="cc-health-label">' + esc(title) + '</p>'
      + (stale ? outdatedFlag(stale, title) : '')
      + (how ? tipHTML(how, 'How ' + title + ' is counted', reads && reads.said && reads.said.parts.length ? { parts: reads.said.parts } : undefined) : '') + '</div>'
      + '<div class="cc-health-count"><p class="cc-health-num">' + (all.done ? '<span class="cc-health-dot" aria-hidden="true"></span>' : '') + '<span class="cc-health-pct">' + pct + '<span class="cc-health-side"><span class="cc-health-unit">%</span><span class="cc-health-out">' + esc(words[0]) + '</span></span></span></p></div>'   // beside the number its word only, as Status's Match is (the owner's, 1 December 2026)
      + boldBar(parts) + boldWords(parts.slice(1)) + readWords(reads && reads.said)
      // At its foot the count, on the line and in the look Status's cards have it (14 of 36 complete).
      + ('<div class="cc-health-go"><p class="cc-health-done"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M5.5 8.2l1.7 1.7 3.3-3.4"/></svg><b>' + all.done + '</b> of ' + t + ' ' + esc(words[0].toLowerCase()) + '</p>'
      + '</div></div>');   // what is done is the big number, with its dot: the words say only what is left
  }
  // The cards above a page's filters, half the width each, as far over the chips as the Status page's cards are.
  function doneCards(sec, cards) {
    if (!cards) return;
    // On one row up to four, the Documentation page's four sources together (the owner's, 11 November 2026), while each
    // card's number, word and count fit in it, else two a row (the owner's, 27 December 2026), measured as the Status
    // page's cards are (fitTiles); more wrap, four a row. A card too narrow for its ring and its areas side by side puts the areas under the ring
    // (.cc-cx-score-body wraps). Two a row at the least, so one card is still half the width.
    var n = Math.min(4, (cards.match(/class="cc-health-tile /g) || []).length);
    var html = '<div class="cc-health-box"><div class="cc-health-tiles cc-cx-scores" style="--cc-tiles:' + Math.max(2, n) + '">' + cards + '</div></div>';
    var fb = sec.querySelector(':scope > .cc-todo-head');
    if (fb) fb.insertAdjacentHTML('beforebegin', html); else (sec.querySelector(':scope > h2') || sec).insertAdjacentHTML('afterend', html);
    fitTiles(sec.querySelector('.cc-cx-scores') || (sec.nextElementSibling && sec.nextElementSibling.querySelector('.cc-cx-scores')));
  }
  // A text's words, its tags taken out (sep in their place) until none is left, and any < or > a broken tag left
  // behind with them: for measuring a cell, a plain line or a copied task, never markup to put in the page.
  function plainText(html, sep) { var s = String(html == null ? '' : html), was; sep = sep == null ? ' ' : sep; do { was = s; s = s.replace(/<[^<>]*>/g, sep); } while (s !== was); return s.replace(/[<>]/g, ''); }
  // Its entities as characters, &amp; last, so a text that says &amp;lt; reads &lt;, never <.
  function unescapeHTML(s) { return String(s == null ? '' : s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); }
  // A component's place on the page: its name, any character an address reads (a slash, a space) as a dash.
  function cid(n) { return 'c-' + String(n).replace(/[^\w-]+/g, '-'); }
  // How far down a bar that sticks under this one sits: this one's real height (its fraction of a pixel too, which a
  // rounded height loses), less a pixel, so the bar under it tucks under its edge and nothing scrolling ever shows
  // between two stuck bars, whatever the browser rounds. The one above is drawn over the one under it.
  function stuckH(el) { return el ? Math.max(0, el.getBoundingClientRect().height - 1) : 0; }
  // Each item of the menu with the page's own mark before it: one for each page of the system and each foundation, one
  // shared by every component. Drawn with lines in the text's colour, never one of the system's icons.
  var NAV_MARK = {
    'personality': '<circle cx="8" cy="8" r="6.25"/><path d="M8 3.6l3.4 3.1-1.2 4.6-4.6-.6L4.4 6.2z"/>', 'voice': '<path d="M2.5 1.75h11v9.5H7.75l-3 2.75v-2.75H2.5z"/><path d="M5.25 5.5v2M8 5v3M10.75 5.5v2"/>',
    'identity': '<path d="M8 1.8a6.2 6.2 0 1 0 0 12.4c1 0 1.3-.8.8-1.5-.5-.8 0-1.7 1-1.7h1.5a3 3 0 0 0 3-3c0-3.4-2.8-6.2-6.3-6.2z"/><circle cx="4.8" cy="7.2" r=".7"/><circle cx="7.6" cy="4.6" r=".7"/><circle cx="10.8" cy="6.2" r=".7"/>',   // a painter's palette
    // A signpost: which way the team went, and the way it did not. Its two signs are one shape, mirrored (the owner's,
    // 30 November 2026).
    decisions: '<path d="M8 1.5v13"/><path d="M2.5 2.5h9l2 2-2 2h-9z"/><path d="M13.5 8.5h-9l-2 2 2 2h9z"/>',
    tokens: '<path d="M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9Z"/><circle cx="8" cy="8" r="2"/>',   // a token, the same mark as the map's empty state (the owner's, 6 December 2026)
    index: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>',
    health: '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M4 8.5h1.75l1-2.25 1.75 4 1-1.75H12"/>',   // a pulse in a square: the system's health
    status: '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M4 8.5h1.75l1-2.25 1.75 4 1-1.75H12"/>',
    'history': '<circle cx="3.75" cy="4.5" r="1.75"/><circle cx="3.75" cy="11.5" r="1.75"/><path d="M7.5 4.5h6M7.5 8h4M7.5 11.5h6"/>',   // a clock: what changed, and when (the Activity area's mark gave it, the owner's, 3 December 2026)
    documentation: '<rect x="2.5" y="2.25" width="11" height="11.5" rx="1.25"/><path d="M5.75 2.25V1.75h4.5v.5"/><path d="M5.25 6.75h5.5M5.25 9.75h3.25"/>',   // a clipboard of what is written
    colors: '<circle cx="8" cy="8" r="6"/><path d="M8 2v12M2.8 5h10.4M2.8 11h10.4"/>',
    typography: '<path d="M3 4V3h10v1M8 3v10M6 13h4"/>',
    spacing: '<path d="M2 3v10M14 3v10M5 8h6M5 8l1.5-1.5M5 8l1.5 1.5M11 8l-1.5-1.5M11 8l-1.5 1.5"/>',
    radii: '<path d="M3 13V8a5 5 0 0 1 5-5h5"/>',
    motion: '<path d="M2 11c3 0 3-6 6-6s3 6 6 6"/><circle cx="8" cy="5" r="1.2"/>',
    iconography: '<path d="M8 2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.2 4.4 13.1l.7-4L2.2 6.3l4-.6z"/>',
    showroom: '<rect x="1.5" y="2.5" width="13" height="9" rx="1.5"/><path d="M5.5 14h5M8 11.5V14"/>',
    templates: '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M2 6h12M6 6v8"/>',   // a page frame: its header, a side column and the content
    component: '<path d="M8 1.6l2.2 2.2L8 6 5.8 3.8zM3.8 5.8 6 8l-2.2 2.2L1.6 8zM12.2 5.8 14.4 8l-2.2 2.2L10 8zM8 10l2.2 2.2L8 14.4l-2.2-2.2z"/>',   // four diamonds, as Figma marks a component
    rules: '<rect x="5.71" y="5.71" width="4.58" height="4.58" rx=".69"/><rect x="2.5" y="2.5" width="2.29" height="2.29" rx=".37"/><rect x="11.21" y="2.5" width="2.29" height="2.29" rx=".37"/><rect x="2.5" y="11.21" width="2.29" height="2.29" rx=".37"/><rect x="11.21" y="11.21" width="2.29" height="2.29" rx=".37"/><path d="M4.79 4.79l.92.92M11.21 4.79l-.92.92M4.79 11.21l.92-.92M11.21 11.21l-.92-.92"/>',   // parts joined to a whole: how the system's components are built (11 wide, a point under the others: the owner's, 30 November 2026)
    accessibility: '<circle cx="8" cy="8" r="6.5"/><circle cx="8" cy="4.6" r=".9"/><path d="M5 6.6l3 .6 3-.6M8 7.2v2M8 9.2l-1.4 2.6M8 9.2l1.4 2.6"/>',   // a person, arms open, in a circle: the system as everyone uses it
  };
  NAV_MARK.requests = '<path d="M8 1.5a4.75 4.75 0 0 0-2.75 8.6v1.65h5.5V10.1A4.75 4.75 0 0 0 8 1.5Z"/><path d="M5.75 14.25h4.5"/>';   // a lightbulb: what others ask the system for
  NAV_MARK.themes = '<circle cx="8" cy="8" r="6.25"/><path d="M8 1.75v12.5"/><path d="M8 4.75h5.3M8 8h6.25M8 11.25h5.3"/>';   // a circle, one half drawn in three lines (the owner's, 27 December 2026): one system, light and dark and every theme
  // Products: a box, what ships to people built on the system (the owner's, 9 December 2026), never the components' mark.
  NAV_MARK.products = '<path d="M2.5 3h11v2.5h-11z"/><path d="M3.25 5.5v7a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1v-7"/><path d="M6.5 8.25h3"/>';   // a pixel inside the others' frame, to sit as light as they do (the owner's, 9 December 2026)
  NAV_MARK.usage = '<path d="M2 13.5h12"/><path d="M4 13.5V9M8 13.5V4.5M12 13.5V7"/>';   // bars: how much each component is used
  NAV_MARK.prototypes = '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M6.5 5.6v4.8l4.1-2.4Z"/>';   // a screen that plays: a page somebody can try
  function navMark(id) { return '<svg class="cc-nav-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (NAV_MARK[id] || (/^template-/.test(id) ? NAV_MARK.templates : NAV_MARK.component)) + '</svg>'; }
  // A decision's mark, to tell approve, change and drop apart at a glance. Set here, before any page is drawn, so every
  // page has them.
  // Drawn as the menu's marks are, a circle for yes and no (the owner's, 14 December 2026).
  var DECIDE_MARK = { approve: '<circle cx="8" cy="8" r="6.25"/><path d="m5.4 8.2 1.8 1.8 3.4-3.7"/>', change: '<path d="M10.8 2.7a1.6 1.6 0 0 1 2.3 2.3L5.6 12.5l-3 .8.8-3Z"/><path d="m9.6 3.9 2.3 2.3"/>', drop: '<circle cx="8" cy="8" r="6.25"/><path d="m5.9 5.9 4.2 4.2M10.1 5.9l-4.2 4.2"/>', off: '<circle cx="8" cy="8" r="6.25"/><path d="M4.2 11.8 11.8 4.2"/>' };   // off: Turn off, a check the engine turned on by itself
  function decideMark(k) { return DECIDE_MARK[k] ? '<svg class="cc-decide-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + DECIDE_MARK[k] + '</svg>' : ''; }
  // What every request copied from the guide starts with: the system's own command (control-center-gen.mjs → engineCommand),
  // with no agent's prefix. Every agent the engine runs in takes it as written: Claude Code's and Codex's hooks route a
  // request that starts with it (guard.mjs), and Cursor's guide routes it (agent-rules.mjs). Nobody picks an agent.
  var ENGINE = String(DATA.engineCommand || 'rms-design-system-engine').replace(/^[/$]+/, '');   // a page built before the command lost its prefix too
  // The one way the page hands a request to the person's agent (the owner's, 23 November 2026): a button with its
  // decision's mark, and the line under it that says where the request went (SAID, once for the buttons beside it).
  // Which agent is the person's choice, asked at the first click (toAgent, 27-changelog.js; the owner's, 8 December
  // 2026). One handler below serves every such button.
  var SAID = '<span class="cc-decide-said"></span>';   // the agent the requests go to, and Change (27-changelog.js → agentLine)
  function copyAction(label, text, mark, title) {
    return sysButton('button', label, ' data-copy="' + esc(text) + '" title="' + esc(title || 'Sends the request to your agent') + '"', 'cc-btn--l' + (mark ? ' cc-btn--' + mark : ''), null, mark ? decideMark(mark) : null);
  }
  document.addEventListener('click', function (e) { var cp = e.target.closest && e.target.closest('[data-copy]'); if (cp) toAgent(cp.getAttribute('data-copy'), cp, cp.parentNode.querySelector('.cc-decide-said'), e); });
  // A request to copy, written out above its button: the words it starts with, and "…" where the person's own go.
  function askHTML(ask, label) { return '<div class="cc-ask"><code>' + esc(ask) + '…</code>' + copyAction(label, ask, 'approve') + SAID + '</div>'; }
  // A page with nothing on it yet (the owner's, 23 November 2026): its menu mark drawn large, what it will hold, and how
  // to start it (an askHTML, or soonLabel while it cannot be started yet), in a dashed space where its entries will be.
  // Never a tinted box: nothing is wrong, it is only empty.
  function pageNone(id, head, say, action) {
    return '<div class="cc-page-none cc-empty" role="note">' + emptyHTML(navMark(id), head, say, action) + '</div>';
  }
  // A page with nothing to show still has its place in the menu and its title, and says so with pageNone (the owner's,
  // 23 November 2026): no page is left out of the menu for being empty. A foundation under the Foundations label.
  function emptyPage(id, label, badge, title, head, say, action, foundation) {
    hr(); (foundation ? foundationLink : navLink)(id, label);
    var s = section(id, badge, title, null); s.insertAdjacentHTML('beforeend', pageNone(id, head, say, action)); return s;
  }
  // In place of a request's copy button while what it asks for is coming soon (the owner's, 23 November 2026): a label
  // that copies nothing, so nobody pastes a request the engine cannot answer yet. Its request is not shown either.
  // A page not built yet looks unlike an empty one (the owner's, 1 December 2026): an amber ground, its Coming soon
  // badge, and what it will do in three steps. Nothing to press, since nothing works yet. An empty page that works keeps
  // the plain dashed look (pageNone).
  function soonPage(id, head, steps, say) {
    return '<div class="cc-soon-page cc-soon-page--' + id + '" role="note"><div class="cc-soon-copy">' + '<span class="cc-name cc-soon-name">Coming soon</span>' + '<p class="cc-soon-head">' + esc(head) + '</p>' + (say ? '<p class="cc-soon-say">' + esc(say) + '</p>' : '')
      // Its three steps as a connected row (the owner's choice, 1 December 2026): a number in a circle on one dashed line,
      // a short name under it and a line that says it, each step written "name|line".
      + '<ol class="cc-soon-flow">' + steps.slice(0, 3).map(function (t, i) { var p = String(t).split('|'); return '<li><span class="cc-soon-n"><i>' + (i + 1) + '</i><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg></span><strong>' + esc(p[0]) + '</strong>' + (p[1] ? '<span>' + esc(p[1]) + '</span>' : '') + '</li>'; }).join('') + '</ol></div></div>';   // no scene and nothing moving: the page's ground says it is being built (the owner's, 1 December 2026)
  }
  function soonLabel() { return '<span class="cc-soon" role="note"><span class="cc-soon-dot" aria-hidden="true"></span>Coming soon</span>'; }
  // Every page of the control center, in one table: its address, the name the menu gives it, the area it sits in and,
  // by its place here, its order in that area. The areas come in the menu's order. When says what has to hold for the
  // page to be built: the part that builds it checks that, since only it holds the data, and calls navLink with the
  // page's address alone. A page whose menu is false is built and opened from elsewhere, with no link of its own.
  // Four areas, each one word (the owner's): Audit, what the engine finds; Foundations, Identity first (6 December
  // 2026), the themes beside it, a brand being one of them, then Tokens, Components and Templates, a card for each
  // opening its own page, Typography, Iconography and Motion (9 December 2026: Components and Templates are part of the
  // foundations, not areas of their own); Activity; Adoption. Each component's and each template's page is listed by
  // Components and Templates, never here. An address stays as it was when a page moves. Adding, moving or
  // renaming a page is a change to this table, and test/control-center-pages-table.test.mjs holds the parts to it.
  var MENU_AREAS = [['audit', 'Governance'], ['brand', 'Brand'], ['foundations', 'Foundations'], ['adoption', 'Adoption']];
  var MENU_PAGES = [
    { id: 'index', label: 'index', area: 'audit', menu: false, when: 'always: the page every card starts from, off the menu, since the page opens on Status' },
    { id: 'status', label: 'status', area: 'audit', when: 'always' },
    { id: 'rules', label: 'rules', area: 'audit', when: 'always: empty until the code\'s rules are read' },
    { id: 'accessibility', label: 'accessibility', area: 'audit', when: 'always: empty until a component has its accessibility checked' },
    { id: 'documentation', label: 'documentation', area: 'audit', when: 'always: empty until the documentation is read' },
    { id: 'history', label: 'activity', area: 'audit', when: 'always: empty until something changed' },
    { id: 'identity', label: 'visuals', area: 'brand', when: 'always: empty until the system has tokens' },
    { id: 'personality', label: 'personality', area: 'brand', when: 'always' }, { id: 'voice', label: 'voice', area: 'brand', when: 'always: Coming soon' },
    { id: 'themes', label: 'themes', area: 'brand', when: 'always: empty until the system has tokens' },
    { id: 'tokens', label: 'tokens', area: 'foundations', when: 'always: empty until the system has tokens' },
    { id: 'components', label: 'components', area: 'foundations', when: 'the system has a component' },
    { id: 'templates', label: 'templates', area: 'foundations', when: 'always: Coming soon until the system lists the frames its pages are made of' },
    { id: 'typography', label: 'typography', area: 'foundations', when: 'always: coming soon until a text style is read' },
    { id: 'iconography', label: 'iconography', area: 'foundations', when: 'always: empty until the system has an icon sheet' },
    { id: 'motion', label: 'motion', area: 'foundations', when: 'always: empty until the system has motion' },
    { id: 'decisions', label: 'decisions', area: 'audit', menu: false, when: 'always: its links open Activity' },
    { id: 'products', label: 'products', area: 'adoption', when: 'always: empty until the system has a product' },
    { id: 'prototypes', label: 'prototypes', area: 'adoption', when: 'always' },
    { id: 'requests', label: 'requests', area: 'adoption', when: 'always: empty until something is asked of the system' },
    { id: 'usage', label: 'usage', area: 'adoption', when: 'always: empty until the products\' code is read' }
  ];
  var MENU_PAGE = {}; MENU_PAGES.forEach(function (p, i) { MENU_PAGE[p.id] = p; p.order = i; });
  // A page's name starts with a capital (Status, Identity, In use); a component's is written as the system names it.
  function navLink(id, label, parent) { var a = document.createElement('a'); a.href = '#' + id; var l = String(label == null ? (MENU_PAGE[id] || {}).label || id : label); if (!/^c-/.test(id)) l = l.charAt(0).toUpperCase() + l.slice(1); a.innerHTML = navMark(id) + '<span class="cc-nav-words">' + esc(l) + '</span>'; a.title = l; if (MENU_PAGE[id] && MENU_PAGE[id].menu === false) a.hidden = true; (parent || nav).appendChild(a); }   // its name in a box of its own, cut with … when the menu is narrow
  // How many a page holds, at its menu item's right in the count's small badge (the owner's, 3 December 2026:
  // Components and Tokens)
  // Nothing to show, one look everywhere (the owner's, 3 December 2026): a mark, what is missing, what to try, left in
  // line with the page. A search finds nothing (the search mark, its lens struck through), filters leave nothing (the
  // filter mark struck through), or nothing is there yet (an empty box).
  var EMPTY_MARK = {
    search: '<path d="M7 11.33a4.33 4.33 0 1 0 0-8.66 4.33 4.33 0 0 0 0 8.66Zm3.07-1.26L13.5 13.5"/><path d="M4.2 9.8 9.8 4.2"/>',
    filter: '<path d="M2.5 4h11M4.5 8h7M6.5 12h3"/><path d="M3 13.5 13 2.5"/>',
    component: '<g transform="scale(0.6667)" stroke-width="2.25"><path d="M12 2.5l3.3 3.3L12 9.1 8.7 5.8zM5.8 8.7 9.1 12l-3.3 3.3L2.5 12zM18.2 8.7 21.5 12l-3.3 3.3L14.9 12zM12 14.9l3.3 3.3-3.3 3.3-3.3-3.3z"/></g>',   // the menu's Components mark, drawn on the empty state's 16px grid
    none: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M2.5 7.5h3l1 1.5h3l1-1.5h3"/>',
    props: '<path d="M2.5 4.5h3M8.5 4.5h5M2.5 8h7M12.5 8h1M2.5 11.5h1M6.5 11.5h7"/><circle cx="7" cy="4.5" r="1.5"/><circle cx="11" cy="8" r="1.5"/><circle cx="5" cy="11.5" r="1.5"/>',   // no props to set: the props' own controls, three sliders (the owner's, 12 December 2026)
    pick: '<path d="M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9Z"/><circle cx="8" cy="8" r="2"/>',   // nothing chosen yet: a token, waiting to be picked
    unlinked: '<path d="M8.8 5.4l1.7-1.7a2.1 2.1 0 0 1 3 3l-1.7 1.7M7.2 10.6l-1.7 1.7a2.1 2.1 0 0 1-3-3l1.7-1.7"/><path d="M6 2.5V4M2.5 6H4M10 13.5V12M13.5 10H12"/>'   // a link broken: nothing reaches it, or it reaches nothing
  };
  // Every empty state in the control center is this one (the owner's, 6 December 2026): its mark centred over a title,
  // a line on what to try, and the action that fills it, if any. The mark is a kind above, a page's own menu mark
  // (its svg) or none (a page that draws its own picture, as Decisions does).
  function emptyHTML(kind, title, hint, act) {
    var mark = kind === '' ? '' : /^<svg/.test(kind || '') ? kind.replace(/class="[^"]*"/, 'class="cc-empty-ic"')
      : '<svg class="cc-empty-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (EMPTY_MARK[kind] || EMPTY_MARK.none) + '</svg>';
    return (mark ? '<span class="cc-empty-mark">' + mark + '</span>' : '')
      + '<strong class="cc-empty-title">' + esc(title).replace(/\n/g, '<br>') + '</strong>' + (hint ? '<span class="cc-empty-hint">' + esc(hint) + '</span>' : '') + (act ? '<div class="cc-empty-act">' + act + '</div>' : '');
  }
  function searchEmptyHTML(what) { return '<div class="cc-empty" role="status">' + emptyHTML('search', 'No ' + what + ' found', 'Check the spelling, or try part of the name.') + '</div>'; }
  function navCount(id, n) { var a = nav.querySelector('a[href="#' + id + '"]'); if (a && n) a.insertAdjacentHTML('beforeend', '<span class="cc-nav-end">' + countHTML(n) + '</span>'); }
  // The foundations in the menu under their own label, as the components are under theirs.
  function foundationLink(id, label) {
    if (!foundationLink.labelled) { var lab = document.createElement('div'); lab.className = 'cc-nav-label'; lab.textContent = 'Foundations'; nav.appendChild(lab); foundationLink.labelled = true; }
    navLink(id, label);
  }
  // The page the address opens, read as the router will (its older names too; none: Status). Every other page is built
  // hidden, so what a page measures as it is built lays out the page shown only; each is measured again when it opens.
  var START = (function () {
    if (/[?&]all\b/.test(location.search)) return null;   // ?all: every page shows
    var id = decodeURIComponent(location.hash.slice(1).split(/[\/?]/)[0] || '');
    return !id || /^(documentation|coverage|todo|tasks|health)$/.test(id) ? 'status' : id === 'overview' ? 'index' : id === 'whats-new' || id === 'changelog' || id === 'decisions' ? 'history' : id;
  })();
  function section(id, badge, title, lead) {
    var s = document.createElement('section'); s.id = id; s.className = 'cc-section';
    // A page is its title and what it shows: no line of description under the title.
    s.innerHTML = (badge ? '<div class="cc-section-badge">' + esc(badge) + '</div>' : '') + '<h2>' + esc(title) + '</h2>';
    if (START && START !== id) s.hidden = true;
    main.appendChild(s); return s;
  }
  function foundationLead(sec, text) {}   // kept for the pages that call it: no line under a page's title
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
  // The size an icon's name gives it (m-close-m, close-s, s-arrow): the system's own name for that size, or ''.
  var iconSizeName = function (id) { var m = String(id).match(/^(xxs|xs|s|m|l|xl|xxl)[-_]/i) || String(id).match(/[-_](xxs|xs|s|m|l|xl|xxl)$/i); return m ? m[1].toLowerCase() : ''; };
  // An asset in the icon sprite is not an icon: a logo, a wordmark, an illustration, a map's own pin. Named so, or drawn
  // well off square (an icon may be a little wider, 26 × 24; a logo is 109 × 28, a map's pin 32 × 40, while a pin in an
  // icon's square is an icon as the others are). Assets stay off the
  // icons page and out of the icon counts.
  var isAsset = function (id) {
    if (/(^|[-_\s])(logos?|wordmark|lockup|brandmark|illustrations?)([-_\s]|$)/i.test(id) && !iconSizeName(id)) return true;
    if (/(^|[-_\s])(logos?|wordmark|lockup|brandmark)([-_\s]|$)/i.test(id)) return true;
    var el = document.getElementById(id), p = ((el && el.getAttribute('viewBox')) || '').split(/[\s,]+/).map(Number), r = p[2] > 0 && p[3] > 0 ? p[2] / p[3] : 1;
    return r > 1.2 || r < 0.85;
  };
  DATA.icons = (DATA.icons || []).filter(function (id) { return !isAsset(id); });
  // A title's own words, without the actions it holds.
  // Code Connect's mark: two links hooked into each other (the code and its Figma component).
  var CODE_CONNECT_SVG = '<svg class="cc-status-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 10.3 9.6 6.9a1.6 1.6 0 0 1 2.3 2.3L8.5 12.6"/><path d="M9.8 5.7 6.4 9.1a1.6 1.6 0 0 1-2.3-2.3l3.4-3.4"/></svg>';
  function titleText(h) { var c = h.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll('.cc-section-actions, .pg-head-links'), function (x) { x.remove(); }); return c.textContent.trim(); }
  // How tall the menu's head is, for each group's name to stick under it.
  (function () { var side = document.getElementById('cc-sidebar'), head = side && side.querySelector('.cc-sidebar-header'); if (!head) return; var set = function () { side.style.setProperty('--cc-sidebar-head-h', stuckH(head) + 'px'); }; set(); addEventListener('resize', set); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(set).observe(head); })();
  // The menu's own stuck line: under its head while the menu scrolls, or under the group's name stuck beneath it.
  (function () {
    var side = document.getElementById('cc-sidebar'), head = side && side.querySelector('.cc-sidebar-header'); if (!head) return;
    var queued = false, mark = function () {
      queued = false;
      var top = head.getBoundingClientRect().bottom, stuck = null;
      Array.prototype.forEach.call(side.querySelectorAll('.cc-nav-label'), function (l) { l.classList.remove('cc-sticky-edge'); if (side.scrollTop > 0 && Math.abs(l.getBoundingClientRect().top - top) < 1.5) stuck = l; });
      if (stuck) stuck.classList.add('cc-sticky-edge');
      head.classList.toggle('cc-sticky-edge', side.scrollTop > 0 && !stuck);
    };
    side.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(mark); } }, { passive: true });
  })();
  function hr() { var h = document.createElement('hr'); h.className = 'cc-hr'; main.appendChild(h); }
  // How far down what sticks at the top of a page reaches (its title and size switch, a component's areas, the Tasks
  // page's filter and counts), for every table's head to stick under it (--pg-areas-h); and how tall a card's head is,
  // for the table's own head row to stick under that (--pg-card-head-h).
  var STICK_BARS = '.cc-hero > h1, .pg-head, .pg-areas, .cc-section > h2, .cc-size-switch, .cc-todo-head, .cc-tokens-chips';
  // A foundation's size switch, or the Status page's chips, stay in view under the page's title as it scrolls: measured
  // again when the window changes and once the fonts are in, as the title's height can change with them.
  function underTitle(target) {
    if (!target) return;
    var tTitle = target.querySelector(':scope > h2'), tSwitch = Array.prototype.filter.call(target.querySelectorAll('.cc-size-switch'), function (x) { return !x.hidden; })[0] || target.querySelector('.cc-todo-head');   // the switch shown (the Showroom has one on its grid, another on a screen's page)   // what sticks under the title (a size switch, the Tasks' filter)
    // The title's height as laid out, never as drawn: while it glides to a new size (38) a scale is on it, and its drawn
    // box, measured then, left the bars under it where the larger title had been (the owner's, 10 December 2026).
    var tH = tTitle ? Math.max(0, tTitle.offsetHeight - 1) : 0;
    if (tTitle && tTitle.offsetParent) target.style.setProperty('--cc-title-h', tH + 'px');   // the Status page's chips: the bar is drawn again, the page keeps it
    if (tTitle && tSwitch && tTitle.offsetParent && !tSwitch.classList.contains('cc-todo-head')) tSwitch.style.top = 'calc(var(--cc-sticky-top, 0px) + ' + tH + 'px)';
    stickHeight(target);
  }
  function stickHeight(sec) {
    if (!sec) return;
    var headRow = sec.querySelector('.pg-header > .pg-head'); if (headRow && headRow.offsetParent) sec.style.setProperty('--pg-head-h', stuckH(headRow) + 'px');   // a component's title row, the areas sticking under it
    var tabs = sec.querySelector('.pg-areas'); if (tabs && tabs.offsetParent) sec.style.setProperty('--pg-tabs-h', stuckH(tabs) + 'px');   // a component's areas: an area's filters stick under them
    var top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cc-sticky-top')) || 0, low = top;
    Array.prototype.forEach.call(sec.querySelectorAll(STICK_BARS), function (el) {
      if (!el.offsetParent || getComputedStyle(el).position !== 'sticky') return;
      low = Math.max(low, (parseFloat(getComputedStyle(el).top) || 0) + stuckH(el));
    });
    sec.style.setProperty('--pg-bars-h', (low - top) + 'px');   // the page's own bars: a component's chips stick under them
    Array.prototype.forEach.call(sec.querySelectorAll('.pg-card-section .pg-par-sum'), function (el) {
      if (!el.offsetParent || getComputedStyle(el).position !== 'sticky' || el.closest('.cc-todo-head')) return;   // counts in a filter bar stick with it
      low = Math.max(low, (parseFloat(getComputedStyle(el).top) || 0) + stuckH(el));
    });
    sec.style.setProperty('--pg-areas-h', (low - top) + 'px');   // with its chips: the cards' heads stick under all of them
    var head = Array.prototype.filter.call(sec.querySelectorAll('.pg-inspect-head'), function (h) { return h.offsetParent; })[0];
    if (head) sec.style.setProperty('--pg-card-head-h', stuckH(head) + 'px');
    // Each card its own: a table's head row sticks under its own card's head, however tall that head is.
    Array.prototype.forEach.call(sec.querySelectorAll('.pg-inspect-head'), function (h) { if (h.offsetParent && h.parentElement) h.parentElement.style.setProperty('--pg-card-head-h', stuckH(h) + 'px'); });
  }
  // A token's name, wherever the page shows it, opens a panel in place: its Figma name, its value in each mode, the
  // components that use it (each linked to its page) and a button to copy it. Nothing moves; Escape or a click outside
  // closes it, the focus going back to the name.
  var USES = DATA.tokenUses || {}, USES_F = DATA.tokenUsesFigma || {};
  // Every component that uses a token: in its own rules or through another token (USES, by the code's variable), and
  // by Figma's name (USES_F: named after it, bound on its Figma component, or reached through an alias).
  var HAS_PAGE = {}; (DATA.components || []).forEach(function (c) { HAS_PAGE[c.name] = c; });   // a component with a page of its own, linked; one only in Figma, named
  // The side panels' one template, as a component's page is laid out: a head that stays at the panel's top as it scrolls
  // (what it is, its name, its full name or path) and the body under it, cards a card gap apart.
  // Where a page or a panel sits, from the outermost: the page under a panel holding a component's page (the Status
  // page), the page or component it was opened from. Read from the page it is in, and from the page around it when it
  // is itself shown in a panel.
  function trailHere(from) {
    var t = [], head = function (sec) { var h = sec && sec.querySelector(':scope > h2, :scope .pg-head h1, :scope .pg-head h2, :scope > h1'); return h ? titleText(h) : ''; };
    try { if (window.parent && window.parent !== window) { var up = head(window.parent.document.querySelector('.cc-section:not([hidden])')); if (up) t.push(up); } } catch (e) { /* another origin */ }
    var here = head((from && from.closest && from.closest('.cc-section')) || document.querySelector('.cc-section:not([hidden])'));
    if (here && t[t.length - 1] !== here) t.push(here);
    return t;
  }
  // A panel's head: where it is (each level, from the outermost), then what the panel is for (Details, Edit value, as a
  // page's area names it above its title), then its title, then what it is in full. What it is for is also the name its
  // way back gives it from a panel of the same thing over it (the owner's, 9 December 2026: ‹ Details, never the token's
  // name twice).
  function sidePanelPage(o) {
    var crumbs = (o.crumbs || []).filter(Boolean), purpose = o.purpose == null ? 'Details' : o.purpose;
    return '<header class="cc-panel-head"' + (purpose ? ' data-purpose="' + esc(purpose) + '"' : '') + '>' + (crumbs.length ? '<nav class="cc-panel-crumbs" aria-label="Where you are">' + crumbs.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</nav>' : o.badge ? '<p class="cc-section-badge">' + esc(o.badge) + '</p>' : '') + (purpose ? '<p class="cc-section-badge cc-panel-purpose">' + esc(purpose) + '</p>' : '') + '<h2>' + esc(o.title) + (o.titleTip ? ' ' + o.titleTip : '') + '</h2>' + (o.sub ? '<p class="cc-panel-sub">' + esc(o.sub) + '</p>' : '') + '</header>' +
      '<div class="cc-panel-body">' + o.body + '</div>';
  }
  // A card of a side panel, the one way every panel draws one: its head, then what it holds, nothing when it holds
  // nothing. What to do is the panel's lead card. Every panel says its cards in one order: What to do, what it changes or where (the components, the places), its Status, then the
  // rest (who, why, where it was read, when it was last checked). See in Figma or See in code sits in the card that
  // says where it was read, the place it opens (the owner's, 22 December 2026), and under What to do only for something
  // still to write, which has no such card.
  // opts.see: the See button's markup, under what it holds. opts.bare: what it holds is a block of its own (a list of
  // labelled values), set straight under the head.
  function panelCard(head, html, opts) {
    opts = opts || {};
    if (!html) return '';
    // A card with nothing to say (a dash, or no words at all) is left out, never shown empty (the owner's, 1 December 2026).
    if (!opts.see && /^\s*(—|-|–)?\s*$/.test(String(html).replace(/<[^>]*>/g, ''))) return '';
    // What to do holds only what to do and its buttons: its See in Figma or See in code sit under the card, never in it
    // (the owner's, 14 December 2026).
    var lead = head === 'What to do' || opts.lead, below = lead && opts.see ? '<div class="wtd-where">' + opts.see + '</div>' : '';
    return '<div class="pg-inspect cc-token-card' + (lead ? ' cc-lead-card' : '') + '"><div class="pg-inspect-head">' + (head && head.html ? head.html : esc(head)) + '</div>' +
      (opts.bare ? html + (below ? '' : opts.see || '') : '<div class="cc-row-detail-body">' + (head === 'What to do' ? wtdFrom(html) : html) + (below ? '' : opts.see || '') + '</div>') + '</div>' + below;
  }
  // One decision or task a card, for the person who reads it (the owner's, 14 December 2026): its first sentence is the
  // heading, what follows it one line under it, the buttons after. A card already in that shape (cc-wtd) is left as it is.
  function wtdFrom(html) {
    var h = String(html || '');
    // A card already in that shape, handed in inside a line of its own: the line's large type would size its parts as
    // its heading, so the card is taken out of it.
    h = h.replace(/^\s*<(p|div) class="cc-il-line">(?:<span class="cc-il-text">)?(<div class="cc-wtd">[\s\S]*?<\/div>)(?:<\/span>)?<\/\1>/, '$2');
    if (/class="[^"]*\bcc-wtd\b/.test(h) || /cc-il-group|cc-il-draft|cc-il-points|cc-il-label|cc-cx-ways/.test(h)) return h;
    var m = /^\s*(?:<p class="cc-il-line">|<div class="cc-il-line">)?(?:<span class="cc-il-text">)?([\s\S]*?)(?:<\/span>)?(?:<\/p>|<\/div>)?(\s*<(?:div class="cc-il-group-actions"|p class="cc-see")[\s\S]*)?$/.exec(h);
    if (!m) return h;
    // Several tasks, each a block of its own (one in the code, one in Figma): each its own heading.
    var blocks = /^\s*<div>[\s\S]*<\/div>\s*$/.test(m[1]) ? Array.from(m[1].matchAll(/<div>([\s\S]*?)<\/div>/g), function (b) { return b[1]; }) : [m[1]];
    if (blocks.some(function (t) { return /<(p|div|ul|li)\b/.test(t); })) return h;
    var one = function (t) {
      var cut = -1, re = /[.!?](?=\s+[A-Z<“"])/g, x;
      while ((x = re.exec(t))) { var pre = t.slice(0, x.index + 1); if ((pre.match(/<[a-z]/g) || []).length === (pre.match(/<\//g) || []).length) { cut = x.index + 1; break; } }
      var first = cut < 0 ? t : t.slice(0, cut), rest = cut < 0 ? '' : t.slice(cut).trim();
      return '<div class="cc-wtd"><span class="wtd-head">' + first.trim() + '</span>' + (rest ? '<span class="wtd-part"><span class="wtd-text">' + rest + '</span></span>' : '') + '</div>';
    };
    return blocks.map(one).join('') + (m[2] || '');
  }
  // The components a token is used by, as the Status table shows them: whether Figma has each (Found) and the code (Built), and an
  // arrow to its page (one only in Figma has none to open).
  // A status with its dot (match, differs, figma, code, none, paired), the one way every page writes one.
  var parDot = function (k, label) { return '<span class="pg-par-status pg-par--' + k + '"><span class="pg-par-sign" aria-hidden="true"></span>' + esc(label) + '</span>'; };
  var STATUS_PILL = function (ok, yes) { return parDot(ok ? 'match' : 'differs', ok ? yes || 'Found' : 'Missing'); };
  var USERS_ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  // The mark every control that opens a list to choose from wears, a select or a tab with a list alike: one filled
  // arrow pointing down, turned up while its list is open (the owner's, 12 December 2026). A filter keeps its own mark
  // below: a filter is a filter, a list to choose from is another thing.
  // The arrow that folds what extends a theme, here and in the Themes page's table.
  // One highlight in every list and menu, and it follows what the person is using (the owner's, 28 December 2026): the
  // item under the pointer while the pointer moves, the one the keys are on while the keys are used, never both, and none
  // in a list just opened with the pointer. data-cc-keys on the page says it is the keys, and the lists' look goes by it.
  function byKeys() { return document.documentElement.hasAttribute('data-cc-keys'); }
  // A list, a panel or a picker that opens with a field in it: the field takes the focus, ready to type in, except under a
  // finger, where that brings the keyboard up over what was just opened. There the box takes it, so a screen reader is
  // still inside, and the keyboard comes when the field is tapped (the owner's, 28 December 2026). A question whose one
  // answer is typed (Rename), the search and Ask keep the field: typing is what they are opened for.
  function focusIn(field, box) {
    var finger = !byKeys() && !!window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches, to = finger && box || field;
    if (to === box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
    to.focus({ preventScroll: true });
  }
  (function () {
    var x = null, y = null, off = function () { if (byKeys()) document.documentElement.removeAttribute('data-cc-keys'); };
    document.addEventListener('keydown', function (e) { if (!/^(Shift|Control|Alt|Meta)$/.test(e.key) && !byKeys()) document.documentElement.setAttribute('data-cc-keys', ''); }, true);
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('mousemove', function (e) {
      if (e.screenX === x && e.screenY === y) return; x = e.screenX; y = e.screenY;   // the page moved under a pointer that is still
      off();
      // A list whose own items take the focus: it goes with the pointer, so the keys go on from there. Never out of a search.
      var o = e.target.closest && e.target.closest('.cc-dd-option[tabindex]'), a = document.activeElement, l = o && a !== o && a && a.matches('.cc-dd-option') && o.closest('.cc-select-list');
      if (l && l.contains(a)) o.focus({ preventScroll: true });
    }, true);
  })();
  // An item of a list brought into view by scrolling the list alone, clear of what stays at its top (a menu's header, a search).
  function keepInView(list, item) {
    var l = list.getBoundingClientRect(), r = item.getBoundingClientRect(), gap = 8, top = l.top, stays = Array.prototype.filter.call(list.children, function (x) { return x !== item && x.offsetHeight && getComputedStyle(x).position === 'sticky'; })[0];
    if (stays) top = l.top + stays.offsetHeight;
    if (r.top < top + gap) list.scrollTop -= top + gap - r.top; else if (r.bottom > l.bottom - gap) list.scrollTop += r.bottom - l.bottom + gap;
  }
  var FOLD_MARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 6 5 5 5-5"/></svg>';
  var DD_MARK = '<svg class="cc-dd-mark cc-dd-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.6 6.2h6.8a.6.6 0 0 1 .46.98l-3.4 4.08a.6.6 0 0 1-.92 0L4.14 7.18a.6.6 0 0 1 .46-.98z" fill="currentColor"/></svg>';
  // A filter's mark: three lines, each shorter, centred. Shared, as the sort mark is: the pages that filter are built
  // before the Status page's part runs.
  var FILTER_MARK = '<svg class="cc-dd-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3"/></svg>';
  // The mark on the column a table is sorted by, on every table whose heads sort (the Status page's, the Rules page's).
  var MX_TRI = '<svg class="cc-mx-tri" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5h6L4 6.5z" fill="currentColor"/></svg>';
  // A table with no row to show: its column names stand over nothing, so the head goes with the rows and the card holds
  // one line instead. Two tables are empty for two reasons, and they are not the same thing to say.
  //   A filter hid them all. The person did it and a click undoes it: "Nothing matches these filters", and how many the
  //   table holds in all. Called wherever rows are hidden (a chip, a column filter, a ticket).
  //   It never had a row. Nothing is filtered, the system has none of this yet, and no click undoes it: what the table
  //   waits for, which only the page that built it knows (yet). Called once as the table is built.
  // Saying the first of the second reads as a bug - a filter the person never set, that nothing they do will clear - so
  // a table that never had a row is left alone unless its page says what it waits for.
  // said: what the table holds, in the plural ("rules"), for the line under the filters one.
  // yet: { head, say } for a table that never had a row; without it, such a table is left as it is.
  function tableNone(table, said, yet) {
    if (!table || !table.tBodies.length) return;
    var rows = allRows(table.tBodies[0]);   // every row, those parked outside the page too (filterBar)
    var bare = rows.length === 0;
    // Nothing shown is counted on the rows in the table: a filter parks the rows it leaves out outside the page, never
    // hidden, so counted with them a table filtered to nothing kept its head and said nothing.
    var none = bare ? !!yet : !Array.prototype.some.call(table.tBodies[0].rows, function (tr) { return !tr.hidden; });
    if (table.tHead) table.tHead.hidden = none;
    var note = table.nextElementSibling;
    if (!note || !note.classList.contains('cc-none')) {
      if (!none) return;   // nothing to say, and nothing said before: no note to make
      note = document.createElement('div'); note.className = 'cc-none cc-empty'; note.setAttribute('role', 'status');
      table.parentNode.insertBefore(note, table.nextSibling);
    }
    note.hidden = !none;
    if (!none) return;
    note.innerHTML = bare ? emptyHTML('none', yet.head, yet.say)
      : emptyHTML('filter', 'Nothing matches these filters', said ? rows.length + ' ' + said + ' in all, none of them this combination.' : '');
  }
  // What a table would say, inside a panel that opens from a table's row: labelled values, never another table (the
  // owner's rule). kvOne: one item, each label over its value; kvList: several, each its own block. An empty value is left out.
  // A label is words, escaped; { html } when it is markup the page made itself (the components a change is for, linked).
  // A list of names, the one way the guide sets one, on every page and in every panel (the owner's, 16 November 2026):
  // each name a pill (.cc-name), the first five shown, the rest behind one chevron pill ("9 more") that opens them.
  // A name in a sentence is namePill. One handler opens every list's rest.
  // A moment as the reader's clock has it (the owner's report, 16 December 2026: times read in UTC for anyone east or west of
  // it). The engine writes every time with its zone (Z or an offset), which the browser turns into the reader's. A time with
  // none is the engine's older UTC form and is read as UTC, never as the reader's own clock, and a bare day (2026-10-15) is
  // that day wherever the reader is, never the evening before it west of Greenwich.
  var dayOnly = function (iso) { return typeof iso === 'string' && /^\d{4}-\d\d-\d\d$/.test(iso.trim()); };
  var atOf = function (iso) { if (iso instanceof Date) return iso; if (typeof iso === 'number') return new Date(iso); var s = String(iso == null ? '' : iso).trim(), m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12); if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(s)) return new Date(s.replace(' ', 'T') + 'Z'); return new Date(s); };
  // A date and time in the reader's own clock (two changes on one day read apart).
  // One way to say a date and time on the whole page, a row's: 16 Oct, 22:11, the year only when it is not this one
  // (the owner's, 1 December 2026: the page said 2026-10-12 22:15 in some places and 1 Dec, 16:22 in others).
  var when = function (iso) { return whenShort(iso); };
  // A date as a row says it, short: 16 Oct, 22:11 (the year only when it is not this one).
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var monthNo = function (d) { return d.getMonth(); };   // a month's place in MONTHS, for the timeline's dates
  var whenShort = function (iso) { var d = atOf(iso); if (isNaN(d)) return String(iso || ''); if (dayOnly(iso)) return dayShort(iso); var z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '') + ', ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
  // A day as a sentence says it: 15 Oct (the year only when it is not this one).
  var dayShort = function (iso) { var d = atOf(iso); if (isNaN(d)) return String(iso || ''); return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
  // The reader's own day of a moment, as 2026-10-15: what groups the rows of one day together, and what a date said in
  // words is taken from. A moment late in the evening is the next day further east, never the day it was in UTC.
  var dayKey = function (iso) { var d = atOf(iso); if (isNaN(d)) return String(iso || '').slice(0, 10); var z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
  var PILLS_SHOWN = 5;
  // A table's rows shown at first: the rest behind the same chevron, so a page of thousands opens at once, and one click
  // on it shows every row left, never another batch (the owner's, 17 November 2026). Activity opens the same way.
  var ROWS_SHOWN = 100;
  // Every row of a table body, those a long table keeps out of the page too (filterBar): what counts or sorts rows
  // reads them all, never only the ones shown.
  function allRows(tb) { return tb ? (tb._order ? tb._order.slice() : Array.prototype.slice.call(tb.rows)) : []; }
  // The one "N more" under a long table, on every page and on Activity alike: hidden when nothing is left.
  function rowsFoot(t, rest, attr) {
    if (!t) return;
    var foot = t.querySelector(':scope > tfoot.cc-rows-more');
    if (rest <= 0) { if (foot) foot.hidden = true; return; }
    if (!foot) { foot = document.createElement('tfoot'); foot.className = 'cc-rows-more'; t.appendChild(foot); }
    foot.hidden = false;
    foot.innerHTML = '<tr><td colspan="' + ((t.tHead && t.tHead.rows[0] && t.tHead.rows[0].cells.length) || 1) + '">' + pillsMore(rest, attr) + '</td></tr>';
  }
  // A table's rows put in another order: its filter bar shows the first ones again.
  function rowsMoved(el) { if (el) el.dispatchEvent(new CustomEvent('cc-sorted', { bubbles: true })); }
  var PILLS_CHEV = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3.5v9M3.5 8h9"/></svg>';   // a plus: every "N more" adds the rest (the owner's choice, 1 December 2026)
  // The way back: a chevron pointing left, the one mark for it (the Showroom's way back, a side panel's).
  var BACK_MARK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>';
  // Open on that area: a diagonal arrow, drawn as the page's other marks are.
  var MX_DIAG = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 11 5M6 5h5v5"/></svg>';
  var LINK_GO = MX_DIAG.replace('<svg ', '<svg class="cc-link-go" ');   // the arrow after a link pill's words Here, since a page opened by its address is drawn before the later files run.
  function pillsMore(n, attr) { return '<button type="button" class="cc-btn cc-btn--s cc-btn--table cc-pills-more" ' + (attr || 'data-pills-more') + '>' + PILLS_CHEV + esc(n.toLocaleString('en') + ' more') + '</button>'; }
  function namePill(n) { return '<code class="cc-name">' + esc(n) + '</code>'; }
  // A token's name as the export writes it, from its Figma path: one name for a token on every page (the owner's, 6 December 2026).
  function tkCodeOf(f) { return /^--/.test(String(f)) ? String(f) : '--' + String(f).split('/').map(function (p) { return String(p).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-'); }
  function namePills(names, go, label) { names = names || []; return '<span class="cc-il-codes">' + names.map(function (n, i) { return go ? '<button type="button" class="cc-btn cc-btn--s cc-btn--table" ' + go + '="' + esc(n) + '" title="' + esc(n) + '"' + (i >= PILLS_SHOWN ? ' hidden' : '') + '><span class="cc-link-words">' + esc(label ? label(n) : n) + '</span>' + LINK_GO + '</button>' : '<code class="cc-name"' + (i >= PILLS_SHOWN ? ' hidden' : '') + '>' + esc(n) + '</code>'; }).join('') + (names.length > PILLS_SHOWN ? pillsMore(names.length - PILLS_SHOWN) : '') + '</span>'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pills-more]'); if (!b || !b.parentNode) return;
    Array.prototype.forEach.call(b.parentNode.querySelectorAll(':scope > [hidden]'), function (p) { p.hidden = false; }); b.remove();
  });
  function kvOne(pairs, cls) { return '<dl class="cc-kv' + (cls ? ' ' + cls : '') + '">' + pairs.filter(function (p) { return p[1]; }).map(function (p) { return '<div><dt>' + (p[0] && typeof p[0] === 'object' ? p[0].html : esc(p[0])) + '</dt><dd>' + p[1] + '</dd></div>'; }).join('') + '</dl>'; }
  function kvList(items, cls) { return '<ul class="cc-kv-list' + (cls ? ' ' + cls : '') + '">' + items.map(function (pairs) { return '<li>' + kvOne(pairs) + '</li>'; }).join('') + '</ul>'; }
  // The components that use a token: each its name (its page when it has one) and where it is, in Figma and in the code.
  function usersTable(names) {
    if (!names.length) return '<p class="cc-tk-none">No component uses it.</p>';
    // One line a component, its name then where it is in Figma and in the code, the three named once above (the owner's,
    // 1 December 2026: the same three labels on every component read as a long list).
    return '<div class="cc-users-grid" role="list"><div class="cc-users-head" aria-hidden="true"><span>Component</span><span>Figma</span><span>Code</span></div>' + names.map(function (n) { var c = HAS_PAGE[n], inFigma = c ? !c.codeOnly : true, inCode = !!c;
      return '<div class="cc-users-row" role="listitem"><span>' + (c ? '<a class="cc-uses-link" href="#' + esc(cid(n)) + '">' + esc(n) + '</a>' : esc(n)) + '</span><span>' + STATUS_PILL(inFigma) + '</span><span>' + STATUS_PILL(inCode, 'Built') + '</span></div>'; }).join('') + '</div>';
  }
  function usesOf(v, figma) {
    var u = (v && USES[v]) || { direct: [], via: [] }, f = USES_F[String(figma || '').replace(/\/colou?r$/i, '')] || [], direct = (u.direct || []).slice();
    f.forEach(function (n) { if (direct.indexOf(n) < 0 && !(u.via || []).some(function (x) { return x.name === n; })) direct.push(n); });
    return { direct: direct, via: u.via || [] };
  }
  function usesLink(v) { return /[?&]all\b/.test(location.search) ? esc(v) : '<button type="button" class="cc-token-link" data-token="' + esc(v) + '" aria-expanded="false" aria-haspopup="dialog">' + esc(v) + '</button>'; }
  var TOKEN_INFO = (function () {
    var out = {}, T = DATA.tokens || {};
    (T.colors || []).forEach(function (g) { (g.items || []).forEach(function (t) { out[t.var] = t; }); });
    ['spacing', 'radii', 'sizing', 'iconStrokes'].forEach(function (k) { (T[k] || []).forEach(function (t) { if (t && t.var) out[t.var] = t; }); });
    (T.typography || []).forEach(function (t) { ['size', 'weight', 'lh', 'ls', 'family'].forEach(function (k) { if (t[k] && t[k].var) out[t[k].var] = t[k]; }); });
    return out;
  })();
  var tokenPop = null, tokenFrom = null;
  function closeToken(back) { if (!tokenPop || tokenPop.hidden) return; tokenPop.hidden = true; if (tokenFrom) { tokenFrom.setAttribute('aria-expanded', 'false'); if (back) tokenFrom.focus(); } tokenFrom = null; }
  function popPanel() {
    if (!tokenPop) {
      tokenPop = document.createElement('div'); tokenPop.className = 'cc-token-pop'; tokenPop.setAttribute('role', 'dialog'); tokenPop.hidden = true; document.body.appendChild(tokenPop);
      tokenPop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); closeToken(true); } });
      // A panel opened by the pointer resting on its button stays while the pointer is on the panel.
      tokenPop.addEventListener('mouseenter', function () { clearTimeout(tipTimer); });
      tokenPop.addEventListener('mouseleave', function () { if (tokenPop.dataset.byHover) tipSoon(); });
    }
    return tokenPop;
  }
  // The panel under (or over) the button that opened it, the focus in it when a click or a key opened it.
  function placePop(btn, focus) {
    tokenPop.hidden = false;
    var r = btn.getBoundingClientRect(), w = Math.min(520, window.innerWidth - 32);   // as wide as the room allows, up to 520px
    tokenPop.style.width = w + 'px';
    tokenPop.style.left = Math.max(16, Math.min(r.left + window.scrollX, window.scrollX + window.innerWidth - w - 16)) + 'px';
    var below = r.bottom + window.scrollY + 6, h = tokenPop.offsetHeight;
    tokenPop.style.top = (r.bottom + h + 6 > window.innerHeight && r.top - h - 6 > 0 ? r.top + window.scrollY - h - 6 : below) + 'px';
    if (tokenFrom && tokenFrom !== btn) tokenFrom.setAttribute('aria-expanded', 'false');
    tokenFrom = btn; btn.setAttribute('aria-expanded', 'true');
    if (focus) { delete tokenPop.dataset.byHover; tokenPop.setAttribute('tabindex', '-1'); tokenPop.focus({ preventScroll: true }); } else tokenPop.dataset.byHover = '1';
  }
  var tipTimer = null;
  function tipSoon() { clearTimeout(tipTimer); tipTimer = setTimeout(function () { if (tokenPop && tokenPop.dataset.byHover) closeToken(false); }, 300); }
  function tokenModes(t, btn) {
    var at = btn && btn.closest && btn.closest('.pg-card-section'), stage = at && at.querySelector('.pg-preview'), out = [];
    var nowOf = function (ax) {
      var v = (stage && stage.getAttribute(ax.attr)) || document.documentElement.getAttribute(ax.attr);
      return v || (ax.media && window.matchMedia && window.matchMedia(ax.media).matches ? ax.mediaValue : ax.restValue);
    };
    AXES.forEach(function (ax) {
      var now = nowOf(ax);
      if (ax.colour && t.values) ax.values.forEach(function (m) { if (t.values[m.value] != null) out.push({ label: m.label, value: String(t.values[m.value]), now: m.value === now }); });
      else if (!ax.colour && t.figma && ax.changes) ax.values.forEach(function (m) {
        var ch = (ax.changes[m.value] || []).find(function (x) { return x.name === t.figma; });
        out.push({ label: m.label, value: ch ? ch.to : (t.value || ''), now: m.value === now });
      });
    });
    return out.filter(function (r) { return r.value; });
  }
  function openToken(btn) {
    var v = btn.getAttribute('data-token'), t = TOKEN_INFO[v] || {}, u = usesOf(v, t.figma);
    popPanel();
    var now = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    // Its value in every mode of every collection that changes it (Light and Dark, Desktop and Phone), the one drawn
    // where its button sits marked (the Playground's own modes, else the page's).
    var rows = tokenModes(t, btn), differs = rows.some(function (r) { return r.value !== rows[0].value; });
    var values = !rows.length ? '<p>' + esc(t.value || now || '-') + '</p>' : rows.map(function (r) { return '<p>' + esc(r.label) + '  ·  ' + esc(r.value) + (r.now && differs ? '  ·  <b>shown now</b>' : '') + '</p>'; }).join('') + (differs ? '' : '<p>The same in every mode.</p>');
    var comps = u.direct.map(function (n) { return { n: n }; }).concat(u.via.map(function (x) { return { n: x.name, through: x.through }; }));
    var seenC = {}; comps = comps.filter(function (c) { if (seenC[c.n]) return false; seenC[c.n] = 1; return true; }).sort(function (a, b) { return a.n.localeCompare(b.n); });
    tokenPop.setAttribute('aria-label', v);
    tokenPop.innerHTML = '<p class="cc-token-pop-name"><code>' + esc(v) + '</code></p><dl class="pg-updated">' +
      (t.figma ? '<div><dt>In Figma</dt><dd><p>' + esc(t.figma) + '</p></dd></div>' : '') +
      // What it is for, as Figma describes it; a semantic token with none says so (a primitive needs none).
      (t.description ? '<div><dt>What it is for</dt><dd><p>' + esc(t.description) + '</p></dd></div>' : t.figma && !t.primitive ? '<div><dt>What it is for</dt><dd><p class="pg-missing">Not written yet.</p></dd></div>' : '') +
      '<div><dt>' + (rows.length ? 'In each mode' : 'Its value') + '</dt><dd>' + values + '</dd></div>' +
      '<div><dt>Used by</dt><dd>' + (comps.length ? comps.map(function (c, i) { return '<p' + (i >= PILLS_SHOWN ? ' hidden' : '') + '><a class="cc-uses-link" href="#' + esc(cid(c.n)) + '">' + esc(c.n) + '</a>' + (c.through ? ', through ' + esc(c.through) : '') + '</p>'; }).join('') + (comps.length > PILLS_SHOWN ? pillsMore(comps.length - PILLS_SHOWN) : '') : (t.figma && NOT_USED_YET[String(t.figma).replace(/\/colou?r$/, '')] ? '<p>Not used yet: kept for a brand or a component to come. Its description says which.</p>' : '<p>No component uses it yet.</p>')) + '</dd></div></dl>' +
      '<div class="cc-token-pop-actions">' + sysButton('button', 'Copy ' + v, ' data-copy-token') + '</div>';
    tokenPop.querySelector('[data-copy-token]').addEventListener('click', function (e) { copyText('var(' + v + ')', e.currentTarget); });
    Array.prototype.forEach.call(tokenPop.querySelectorAll('a'), function (a) { a.addEventListener('click', function () { closeToken(false); }); });
    placePop(btn, true);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cc-token-link');
    if (b) { e.preventDefault(); clearTimeout(tipTimer); if (tokenFrom === b && tokenPop && !tokenPop.hidden && !tokenPop.dataset.byHover) closeToken(true); else openToken(b); return; }
    if (tokenPop && !tokenPop.hidden && !tokenPop.contains(e.target) && !fromCheck(e)) closeToken(false);
  });
  // A click or a key the accessibility check gives a component in the preview while it tries it never closes the panel
  // a person opened.
  function fromCheck(e) { return !e.isTrusted && !!(e.target && e.target.closest && e.target.closest('.pg-preview, .pg-offstage, .pg-frame, .pg-variants')); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !fromCheck(e)) closeToken(true); });
  window.addEventListener('hashchange', function () { closeToken(false); });
  function linkVars(text) { return esc(text).replace(/(^|[^\w-])(--[\w-]+)/g, function (m, pre, v) { return pre + usesLink(v); }); }
  if (DATA.title) { document.getElementById('cc-title').textContent = DATA.title; document.title = DATA.title + ' · Living control center'; }
  // The top of the menu: the project's own logo (controlCenter.logo), when it gives one, in place of the system's name,
  // which is then said to a screen reader only; it follows the page's light and dark.
  //
  // With no logo of its own, the system's own name takes its place, in the style of the Status page's own numbers, over
  // what the guide is: never another system's mark, so a team's guide built where its logo is not (a CI, another
  // repository) still reads as its own (the owner's, 16 November 2026: RMS DS was the demo's name, never every guide's). No version beside it: a version read from
  // the code says nothing about the Figma file the same guide shows, so one number over both would be a claim the guide
  // cannot make. The changelog still carries it, per component and per release.
  var lhead = document.querySelector('.cc-sidebar-header'), lfirst = lhead && lhead.querySelector('#cc-title');
  // Always the system's name in the template's own text style, never a logo file it gives (the owner's, 1 December
  // 2026): the page's look is the template's, the same on every system.
  if (lfirst) {
    lfirst.classList.add('cc-wordmark');
    var full = DATA.title || 'Design system';
    lfirst.textContent = full;   // the system's own name
    fitOneLine(lfirst);
  }
  // The wordmark on one line, whatever the name's length: it starts at the big number's size and drops to the width the
  // menu gives it. Measured again once the page's own font is in, and on every resize (the menu is narrower on a phone).
  function fitOneLine(el) {
    var set = function () {
      if (!el.offsetParent) return;   // hidden (a folded menu): keep the fit it had, so it never starts again from nothing
      el.style.removeProperty('--cc-wordmark-fit');
      var room = el.clientWidth, drawn = el.scrollWidth;
      if (room > 0 && drawn > room) el.style.setProperty('--cc-wordmark-fit', String(Math.floor(room / drawn * 1000) / 1000));
    };
    set();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
    addEventListener('resize', set); addEventListener('cc:bars', set);   // cc:bars: the menu settled in its place (37)
    // And whenever its own room changes: the menu eases from the phone's drawer to its desktop width after the resize.
    if (typeof ResizeObserver !== 'undefined') { var w = 0; new ResizeObserver(function () { if (el.clientWidth !== w) { w = el.clientWidth; set(); } }).observe(el); }
  }
  // Whether release a is later than release b (v2.10.01 after v2.9.3): their numbers compared one by one.
  // The releases of a changelog in order: what is not released yet first, then the newest version (v2.12.00 before
  // v2.11.01, whatever day each one's last commit was). g: { k: its tag, '' when none yet; at: its newest commit's date;
  // on: the day it was tagged }.
  function releaseOrder(a, b) { return (a.k ? 1 : 0) - (b.k ? 1 : 0) || (a.k && b.k && a.k !== b.k ? (versionAfter(a.k, b.k) ? -1 : 1) : (b.at > a.at ? 1 : b.at < a.at ? -1 : 0)); }
  // Commits grouped by the ticket each was made for (r.ticket, read from its subject), in the order given (newest first);
  // a commit for no ticket is a group of its own. → [{ ticket, ticketUrl, items }]
  function byTicket(list, rOf) {
    var out = [], at = {};
    list.forEach(function (x) { var r = rOf(x), k = r.ticket ? 't:' + r.ticket : 'c:' + (r.sha || r.subject); if (!at[k]) { at[k] = { ticket: r.ticket || null, ticketUrl: r.ticketUrl || null, items: [] }; out.push(at[k]); } at[k].items.push(x); });
    return out;
  }
  // What a commit says (without its ticket, its pull request and any co-author line) and its link.
  function commitLine(r, extra) {
    var sha = r.url ? '<a class="cc-uses-link" href="' + esc(r.url) + '" target="_blank" rel="noopener"><code>' + esc(r.short) + '</code></a>' : '<code>' + esc(r.short) + '</code>';
    var says = String(r.says || r.subject).replace(/\s*Co-Authored-By:[\s\S]*$/i, '').replace(/\s*\(#\d+\)\s*$/, '');
    // The merge or pull request it came in by, after it, when its row is an issue's (a row with no issue leads with it).
    var req = r.ticket && r.request ? ' <span class="pg-log-date">' + (r.via ? 'via' : '·') + '</span> ' + requestLink(r.request) : '';
    return esc(says) + ' ' + sha + req + doneByHTML(r) + (extra || '');
  }
  // Who did it (who-did-it.mjs), beside what a decision says of who answered it: the commit's author, and who brought
  // it in when that is somebody else, or the schedule for a run nobody started.
  function doneByHTML(r) { return r && r.by ? ' <span class="pg-log-date">' + esc(r.by) + '</span>' : ''; }
  function requestLink(q) { return q.url ? '<a class="cc-uses-link" href="' + esc(q.url) + '" target="_blank" rel="noopener">' + esc(q.label) + '</a>' : esc(q.label); }
  // Where a commit changed the system besides a component's code (change-where.mjs): Figma's data, the documentation, the
  // tokens, the version, the pipeline, the setup, a folder; each linked to where the change is seen, quieter than a
  // component, after the components.
  function whereHTML(list) {
    return (list || []).map(function (w) {
      var one = /^(docs|figma|examples|tests|code)$/.test(w.kind) && (w.names || []).length === 1 ? w.names[0] : null;
      var label = w.label + (one ? ': ' + one : w.kind === 'figma' ? [w.count ? w.count + ' component' + (w.count === 1 ? '' : 's') : '', w.tokens ? w.tokens + ' token' + (w.tokens === 1 ? '' : 's') : ''].filter(Boolean).map(function (x) { return ' · ' + x; }).join('') : w.count && w.kind !== 'other' ? ' · ' + w.count : '');
      // The components it names, when several: in its title, for whoever hovers.
      var title = !one && (w.names || []).length > 1 ? ' title="' + esc(w.names.join(', ')) + '"' : '';
      var href = one ? '#' + cid(one) : w.url;
      var ext = href && !/^#/.test(href);
      return href ? '<a class="cc-uses-link cc-where-pill" href="' + esc(href) + '"' + title + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(label) + '</a>' : '<span class="cc-log-where"' + title + '>' + esc(label) + '</span>';
    }).join(' ');
  }
  // A ticket's cell: the ticket (linked to its issue), then each of its commits on a line; a commit for no ticket, alone.
  function ticketHTML(t, line) {
    if (!t.ticket) return line(t.items[0]);
    var head = t.ticketUrl ? '<a class="cc-uses-link" href="' + esc(t.ticketUrl) + '" target="_blank" rel="noopener"><strong>' + esc(t.ticket) + '</strong></a>' : '<strong>' + esc(t.ticket) + '</strong>';
    return '<p class="cc-il-line">' + head + '</p>' + t.items.map(function (x) { return '<p class="cc-il-line">' + line(x) + '</p>'; }).join('');
  }
  // Its head: the release and the day it came out (its tag's), else its newest commit's day.
  function releaseHead(g, k) { return (k || esc(g.k || 'Merged, no release tag yet')) + '  ·  ' + (g.k && g.on ? 'released ' + esc(dayShort(g.on)) : esc(dayShort(g.at))); }
  function versionAfter(a, b) { var x = String(a).match(/\d+/g) || [], y = String(b).match(/\d+/g) || []; for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d > 0; } return false; }

