  // A component the build went through with nothing to try in a browser is kept too (live: null), so it is not tried here.

// A select in the Playground's props panel opens its list over the page, under its button (or over it when the window
// has no room below), not inside the panel that scrolls: the list held to the window while open, placed again as the
// page or the panel scrolls (the owner's, 1 December 2026: a list opened at the page's bottom). One listener for every
// list, once a frame, placing only the lists open.
var pinned = [], pinQueued = false;
var pinAll = function () { if (pinQueued) return; pinQueued = true; requestAnimationFrame(function () { pinQueued = false; pinned.forEach(function (place) { place(); }); }); };
window.addEventListener('scroll', pinAll, { capture: true, passive: true }); window.addEventListener('resize', pinAll); window.addEventListener('cc:bars', pinAll);
function pinList(wrap) {
  var btn = wrap && wrap.querySelector('.cc-select-trigger'), list = wrap && wrap.querySelector('.cc-select-list');
  if (!btn || !list || list._pinned) return;
  list._pinned = true;
  var place = function (force) {
    if (list.hidden && force !== true) return;
    if (!list.isConnected) { pinned.splice(pinned.indexOf(place), 1); return; }   // gone with its page: no longer placed
    var r = btn.getBoundingClientRect(), gap = 4, h = list.offsetHeight, below = window.innerHeight - r.bottom - gap;
    list.style.position = 'fixed'; list.style.left = r.left + 'px'; list.style.width = r.width + 'px'; list.style.right = 'auto';
    list.style.top = (below < h && r.top > below ? Math.max(gap, r.top - gap - h) : r.bottom + gap) + 'px';
  };
  var first = function () { place(true); requestAnimationFrame(place); };
  btn.addEventListener('click', first, true); btn.addEventListener('keydown', first, true);
  pinned.push(place);
  // Let go with its page (dropBuilt): a hidden list is never placed, so a scroll alone never let it go.
  return function () { var i = pinned.indexOf(place); if (i >= 0) pinned.splice(i, 1); };
}
// The Playground's selects, numbered for their labels' ids.
var pgSelN = 0;
  function useKept(c, k, baked) {
    if (!k || k.sig !== compSig(c) || !(k.live || baked)) return;
    if (k.live && !k.live.whole) return;   // a try that never finished, or one kept before that was told apart: tried again
    c.__a11y = { items: (c.a11y ? a11yStaticItems(c, k.live) : []).concat(k.items || []), live: k.live || null, liveItems: k.items || [], baked: !!baked };
    if (k.parts) c.__textParts = k.parts;   // its text parts, as drawn when it was tried, named in what a person checks
  }
  // Results kept from an earlier build (the page's own, or saved with the snapshots) count wherever the component is the
  // same as when it was tried, the build included: it tries only what changed since.
  function loadA11y() {
    var baked = bakedFor(A11Y_THEME) || {};
    COMPONENTS.forEach(function (c) { useKept(c, baked[c.name], true); });
    if (!BAKING) {
      try { var kept = JSON.parse(localStorage.getItem(A11Y_KEY) || 'null') || {}; COMPONENTS.forEach(function (c) { if (!c.__a11y) useKept(c, kept[c.name], false); }); } catch (e) { /* none kept */ }
    }
  }
  loadA11y();
  // Another theme chosen (setBrand, before anything is drawn again): its own results, and what it has not tried yet is
  // tried now where a page waits on it, else when its area is opened. A sweep under way starts over: what it passed was
  // tried in the theme before.
  function useA11yTheme(k) {
    var t = themeKey(k); if (t === A11Y_THEME) return;
    A11Y_THEME = t; A11Y_KEY = A11Y_BASE + ':' + t;
    COMPONENTS.forEach(function (c) { c.__a11y = null; c.__textParts = null; });
    loadA11y(); fillTodo();
    if (sweeping) sweepAt = 0;
    else if (['status', 'accessibility'].some(function (id) { var s = document.getElementById(id); return s && !s.hidden; })) setTimeout(a11ySweep, 300);
  }
  function keepA11y() {
    if (BAKING) return;
    try {
      var o = JSON.parse(localStorage.getItem(A11Y_KEY) || 'null') || {};
      COMPONENTS.forEach(function (c) { if (c.__a11y && c.__a11y.live && c.__a11y.live.whole && !c.__a11y.baked) o[c.name] = { sig: compSig(c), live: c.__a11y.live, items: c.__a11y.liveItems || [], parts: c.__textParts || [] }; });
      localStorage.setItem(A11Y_KEY, JSON.stringify(o));
    } catch (e) { /* not kept: tried again next time */ }
  }
  // What this page tried, for the build to keep in the page: { name: { sig, live, items } }.
  window.__ccA11yResults = function () { var o = {}; COMPONENTS.forEach(function (c) { if (c.__a11y && !c.__a11y.cut && !(c.__a11y.live && !c.__a11y.live.whole)) o[c.name] = { sig: compSig(c), live: c.__a11y.live || null, items: c.__a11y.liveItems || [], parts: c.__textParts || [] }; }); return o; };
  fillTodo();
  // The Documentation page drawn with the rest (drawn later, in a quiet moment, two loads of one page could differ, and
  // the page's own check that compares them said it moved).
  if (fillDocs) { fillDocs(); fillDocs = null; }
  // Every component not tried yet in this browser, one after another, while the Status page is open: each built out of
  // sight, its Accessibility check run as its own area runs it, kept, then the list drawn again with what it found.
  // What the sweep found is kept and drawn at most every 1.5s, and once more when it ends: drawn after every component,
  // the Status page and the Accessibility tables were drawn again 140 times on a large system, and the page never rested.
  var sweepAt = 0, sweeping = false, sweepMissed = [], partFailed = {}, sweepPainted = 0;
  // The next component is tried when the browser has nothing else to do, so a click or a page opening always comes
  // first (the owner's, 1 December 2026: the page felt slow while the sweep ran); within a second whatever happens.
  var idleNext = function (fn) { if (window.requestIdleCallback && !BAKING) requestIdleCallback(function () { fn(); }, { timeout: 1000 }); else setTimeout(fn, 30); };
  // How many tries are running on the page (data-cc-trying): a component's page being tried, and the sweep of every
  // component the Status and Accessibility pages wait on. The build's pictures of the guide wait for none, so neither a
  // hover a try leaves showing nor a count the sweep has not finished is taken for a change in the layout.
  // The page can be tried: loaded, and shown (cc-ready). Until then all of it is held out of sight, and a component
  // measured there reads as one no key reaches, with no name and no role. fn runs once it is, and never before.
  function pageShown(fn) {
    var up = function () { return document.readyState === 'complete' && document.documentElement.classList.contains('cc-ready'); };
    if (up()) return true;
    var go = function () { if (!up()) return; window.removeEventListener('load', go); window.removeEventListener('cc:ready', go); setTimeout(fn, 60); };
    window.addEventListener('load', go); window.addEventListener('cc:ready', go);
    return false;
  }
  // A component's page laid out of sight while it is tried: whatever page is opened meanwhile, it stays laid out, or the
  // rest of its try would measure something with no box. Opened itself, it is in sight at once, tried or not.
  function beingTried(k) { return sweeping && !!k._tried; }
  function tryAside(target) { Array.prototype.forEach.call(main.children, function (k) { if (beingTried(k)) k.classList.toggle('pg-offstage', k !== target); }); }
  function pageTrying(on) {
    var root = document.documentElement, n = Math.max(0, (Number(root.getAttribute('data-cc-trying')) || 0) + (on ? 1 : -1));
    if (n) root.setAttribute('data-cc-trying', String(n)); else root.removeAttribute('data-cc-trying');
  }
  // The components the sweep tried and could not measure in the browser (nothing drawn to try), for the build to name.
  window.__ccSweepMissed = function () { return sweepMissed.slice(); };
  // A component the sweep draws out of sight can take the focus on its own (a modal that opens, a field that focuses
  // itself): while a person is on a control of the page, any focus that lands out of sight goes straight back to them.
  var personFocus = null, restFocus = null;
  // Whether the focus a person left on the page is one a try must wait on: moving it would close their list or take
  // their typing (a field, a list, a menu or the theme menu they opened), or they touched the page a moment ago (as personBusy). Where
  // the focus only rests (a row a closed panel gave it back to, a page's title the route moved it to, a button already
  // pressed) costs them nothing: the check takes it, and the page gives it back once the component is tried, or as soon as a key is
  // pressed, so the key acts where they were (restFocus). Given back at each step, no control being tried ever kept the
  // focus, and every component tried after a page was opened was left out as one that could not be tried.
  var HOLDS = 'input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]),select,textarea,[contenteditable=""],[contenteditable=true],[role=textbox],[role=searchbox],[role=combobox],[role=listbox],[role=menu],[aria-expanded="true"]';
  function personHolds(el) { return !!(el && el.matches && (el.matches(HOLDS) || el.closest('[role=listbox],[role=menu],[aria-expanded="true"],.cc-theme-ctl.is-open'))) || Date.now() - lastTouch < 2000; }
  document.addEventListener('focusin', function (e) {
    var t = e.target, away = t && t.closest && t.closest('.pg-offstage');
    if (away) {
      if (!personFocus || !personFocus.isConnected || personFocus === t || personFocus.closest('.pg-offstage')) return;
      if (personHolds(personFocus)) personFocus.focus({ preventScroll: true }); else restFocus = personFocus;
      return;
    }
    restFocus = null; personFocus = t && t !== document.body ? t : null;
  }, true);
  document.addEventListener('focusout', function () { setTimeout(function () { if (!document.activeElement || document.activeElement === document.body) personFocus = null; }, 0); }, true);
  function giveBack() {
    var to = restFocus, at = document.activeElement; restFocus = null;
    if (to && to.isConnected && to.getClientRects().length && (!at || at === document.body || at.closest('.pg-offstage') || !at.getClientRects().length)) to.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) { if (e.isTrusted && restFocus) giveBack(); }, true);
  // The try in this browser waits while the person uses the page (a pointer moving, a key, a tooltip open, and two
  // seconds after): each component tried draws the Status page again, which would close what they are reading.
  var lastTouch = 0;
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.isTrusted) lastTouch = Date.now(); }, { capture: true, passive: true }); });
  // A component's panel loaded ahead and parked out of sight (preloadComponentPanel) is not one a person reads.
  var personBusy = function () { return !BAKING && (Date.now() - lastTouch < 2000 || !!document.querySelector('.cc-tip:hover, .cc-tip:focus-within, .cc-comp-panel:not([hidden]):not(.is-parked)')); };
  // Started by the pages that wait on the try (the Status page's numbers, the Accessibility page, every row of which is
  // one), then carried on whichever page is opened until every component is tried: stopped on leaving them, its notice
  // slid away and back with every page changed (the owner's, 2 December 2026: it looked broken). It stays, with its
  // progress, until the last one, then leaves once.
  function a11ySweep() {
    // The component panel (?embed) is this page again: the page around it tries every component already.
    if (ALL || sweeping || html.classList.contains('cc-embed')) return;
    // Only once the page has loaded (its fonts, its images): before then a component's check waits for the load, and the
    // sweep would pass it untried, its facts never measured.
    if (a11ySweep.waiting || !pageShown(function () { a11ySweep.waiting = false; a11ySweep(); })) { a11ySweep.waiting = true; return; }
    var list = COMPONENTS.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var share = /(?:^|[?&])bake=(\d+)\/(\d+)/.exec(location.hash);
    if (BAKING && share) list = list.filter(function (c, i) { return i % +share[2] === +share[1]; });
    sweeping = true; pageTrying(true);
    (function next() {
      if (sweepAt >= list.length) { sweeping = false; pageTrying(false); if (sweepAt >= list.length) { sweepAt = 0; window.__ccSweepDone = true; } keepA11y(); fillTodo(); return; }
      window.__sgSweepProgress = { done: sweepAt, total: list.length };   // for the page's notice: how far the test has come
      if (window.__sgSweepPaused) return setTimeout(next, 500);   // paused from the page's notice: it waits, then goes on where it stopped (the owner's, 1 December 2026)
      if (personBusy() && !(list[sweepAt].__a11y && (list[sweepAt].__a11y.live || list[sweepAt].__a11y.baked))) return setTimeout(next, 500);
      var c = list[sweepAt++], id = cid(c.name);
      // Never the component whose page is being read: trying it lays its page out of sight. It goes to the end of the list,
      // and when it is the last one left, it waits until the person moves on.
      if (id === hashParts().id && !BAKING) { sweepAt--; if (sweepAt < list.length - 1) { list.splice(sweepAt, 1); list.push(c); return setTimeout(next, 0); } return setTimeout(next, 500); }
      if (c.__a11y && (c.__a11y.live || c.__a11y.baked)) return setTimeout(next, 0);
      // Its part first, as its page needs it: loaded, then this component tried. One whose part cannot be read is not
      // tried, and named with those the sweep could not measure.
      if (!partHere(c) && !partFailed[c.name] && needPart(c, function (ok) { if (!ok) partFailed[c.name] = true; setTimeout(next, 0); })) { sweepAt--; return; }
      if (partFailed[c.name]) { if (!c.__a11y) c.__a11y = { items: c.a11y ? a11yStaticItems(c) : [], live: null }; if (sweepMissed.indexOf(c.name) < 0) sweepMissed.push(c.name); return setTimeout(next, 0); }
      var sec = null, builtHere = !document.getElementById(id); try { sec = document.getElementById(id) || (BUILDERS[id] && BUILDERS[id]()); } catch (e) { setTimeout(next, 0); throw e; }
      if (!sec || !sec._a11yRun) { if (!c.__a11y) c.__a11y = { items: c.a11y ? a11yStaticItems(c) : [], live: null }; return setTimeout(next, 0); }   // nothing to try in a browser
      sec.hidden = false; sec._tried = true; sec.classList.add('pg-offstage');
      var finish = function () {
        sec._tried = false; sec.classList.remove('pg-offstage');
        // Only the page being viewed shows: the person may have moved on while this one was tried.
        var here = document.getElementById(hashParts().id || homeId()); if (!here || !here.matches('main > section')) here = document.getElementById('index');
        Array.prototype.forEach.call(main.children, function (k) { if (k.matches('section, .cc-hr')) k.hidden = k !== here; });
        // A page built only to be tried is let go once tried (dropBuilt), unless the person has opened it meanwhile.
        if (builtHere && sec !== here && !(ONLY && ONLY.indexOf(c.name) >= 0)) { try { dropBuilt(sec); } catch (e) { /* kept */ } }
        // The next one is tried whatever happens here: one component's error never stops the rest.
        // One the person opened while it was tried was let go for them, not measured: it goes back to the end of the list.
        try { if (!c.__a11y) c.__a11y = { items: c.a11y ? a11yStaticItems(c) : [], live: null }; if (c.__a11y.left) { delete c.__a11y.left; list.push(c); } else if (!(c.__a11y.live && c.__a11y.live.whole) && sec.querySelector('.pg-a11y-rows') && sweepMissed.indexOf(c.name) < 0) sweepMissed.push(c.name); if (Date.now() - sweepPainted > 1500) { sweepPainted = Date.now(); keepA11y(); fillTodo(); } } finally { idleNext(next); }
      };
      try { sec._a11yRun(finish); } catch (e) { finish(); }
    })();
  }
  // The criteria with their status for the component, from its items and how each criterion is known. live: what this
  // page's run tried ({ ran: { check: 1 }, tried, usedN }), or null before it ran (and on the page of every component).
  // Each criterion with its status for the component (the rows its Accessibility area shows, and what the Status page
  // gathers): [{ k, st, its, note, how, fig }].
  function a11yStatus(c, items, live) {
    var a = c.a11y || {}, ch = a.checked, audited = a.audited;
    var tried = !!live || !!(audited && audited.ran.indexOf('wcag21') >= 0);
    var by = {};
    items.forEach(function (it) { (by[it.sc] = by[it.sc] || []).push(it); });
    // The criteria, then what the checks look at beyond them (forced colours, translated words, reduced motion): each a row of its own,
    // in its own words, never a criterion (wcag21.mjs BEYOND_AA). They are the audit's: both are emulated through the
    // browser's protocol, which this page cannot do, so a row reads Run the audit until one has run.
    var crit = (WCAG ? WCAG.criteria.slice() : []);
    if (WCAG && WCAG.beyond) WCAG.beyond.forEach(function (b) { crit.push({ sc: b.sc, name: b.name, level: '', how: b.how, kinds: b.kinds, says: b.says, browser: b.browser, extra: true, beyond: true }); });
    // A criterion the checks stand for beyond WCAG 2.2 A and AA (a AAA one: a focus ring's thickness, a comfortable target): listed when it has a
    // finding, named as its label names it.
    Object.keys(by).forEach(function (sc) {
      if (crit.some(function (k) { return k.sc === sc; })) return;
      if (/\(beyond WCAG 2\.2 at A and AA\)$/.test(by[sc][0].label || '')) return;   // its own row is already in the list
      var m = /WCAG [\d.]+ (.+) \((A+)\)$/.exec(by[sc][0].label || '');
      crit.push({ sc: sc, name: m ? m[1] : '', level: m ? m[2] : '', how: 'auto', says: 'Beyond WCAG 2.2 at A and AA (a AAA criterion), advisory.', extra: true });
    });
    var rows = crit.map(function (k) {
      var its = (by[k.sc] || []).filter(function (it) { return it.st !== 'none'; }), st = null, note = '';
      // What fails in another browser only (a11y-browsers.mjs): a finding of its own, so the row keeps the worst status
      // across browsers, with what to change and the browser it fails in.
      var bb = WCAG && WCAG.byBrowser && WCAG.byBrowser.components[c.name] ? WCAG.byBrowser.components[c.name][k.sc] : null;
      if (bb && bb.only.length) its = its.concat(bb.only.map(function (line) { var b = /^Fails in (.+?) only/.exec(line); return { st: 'todo', html: esc(line), todo: 'Change the code so it holds in ' + (b ? b[1].replace(/ [\d.]+(?= and |$)/g, '') : 'that browser') + ' as it does in Chrome.', from: 'Tested in ' + (b ? b[1] : 'another browser') }; }));
      var fig = (a.notes || []).filter(function (n) { return n.sc.indexOf(k.sc) >= 0; }).map(function (n) { return n.text; });
      // A try that did not reach every variant never says a criterion is met, or leaves it out: it says what was not tried.
      var useOnly = /^(1\.4\.13|2\.5\.2|3\.2\.1|3\.2\.2)$/.test(k.sc), cut = !live && c.__a11y && c.__a11y.cut;
      var short = live ? Math.max((live.untried || []).length, useOnly ? (live.unused || []).length : 0) : 0, tryN = live ? useOnly && !live.untried ? live.usedN + short : live.tried : 0;
      var how = (WCAG_HOW[k.how] || '') + (fig.length ? ', with the Figma annotation' + (fig.length > 1 ? 's ' : ' ') + fig.join(', ') : '');
      var texts = /^(1\.3\.3|1\.4\.5|3\.1\.2|1\.4\.12|2\.4\.6)$/.test(k.sc) && (c.__textParts || []).length ? ', its ' + c.__textParts.join(', ') : '';
      var person = k.person ? 'On ' + c.name + texts + ', a person checks that ' + k.person.replace(/^\w/, function (x) { return x.toLowerCase(); }) : '';
      if (k.extra && !k.beyond) st = 'done';
      // A page reversed is tried only where the system says it supports one: until it has been, nothing is asked of it.
      else if (k.sc === 'Right to left' && !(audited && audited.ran.indexOf('reversed') >= 0)) st = null;
      else if (k.how === 'page') st = null;   // the page that uses it answers for it
      else if (k.how === 'media' && !(live && live.ran.media)) st = null;   // it plays no video or sound
      else if (k.how === 'person' || (k.how === 'media' && !k.kinds)) { st = 'check'; note = person; }
      else if (k.how === 'static') { st = WCAG.staticRan ? 'done' : 'check'; note = WCAG.staticRan ? 'Passes, its code read. ' + k.says : 'Read once the audit runs over the code.'; }
      else if (k.how === 'audit') {
        var did = audited && audited.ran.indexOf(WCAG_AUDIT[k.sc]) >= 0;
        st = did ? 'done' : 'check';
        // Not tried by the audit that ran: a component the code has no markup for is built first; one it did not reach is
        // tried by running it again.
        var why = ch && ch.notRead ? ch.why || '' : null;
        note = did ? 'Passes, tried by the last audit in a browser. ' + k.says : why != null ? (/no markup/.test(why) ? 'Build ' + c.name + ' in the code: the audit tries this once the page draws it from the code.' : 'The last audit could not try ' + c.name + ': ' + plainWhy(why) + '. Run it again once that is fixed.') : !audited ? 'Run the audit, it tries this on ' + c.name + ' in a browser.' : WCAG_AUDIT[k.sc] === 'reflow' ? 'The last audit did not try ' + c.name + ' 320 pixels wide. Run it again.' : 'The last audit did not get to ' + c.name + '. Run it again.';
      } else if (short && !its.some(function (it) { return it.st === 'todo' || it.st === 'check'; })) { st = 'check'; note = 'Could not be tried in this browser in ' + (short === tryN ? 'any variant' : short + ' of its ' + tryN + ' variants') + ', so whether it passes is not known.'; }
      else if (cut && !its.some(function (it) { return it.st === 'todo' || it.st === 'check'; })) { st = 'check'; note = 'The try in this browser could not finish, so whether it passes is not known. Open the page again to try it.'; }
      else if (k.ran && live && !k.ran.some(function (r) { return live.ran[r]; }) && !its.length) st = null;   // nothing in it that this asks about
      else if (!tried && !(ch && !ch.notRead)) { st = 'check'; note = 'Tried on ' + c.name + ' when its Accessibility area is open.'; }
      else {
        st = k.person ? 'check' : 'done';
        var used = useOnly && live && live.usedN != null, n = used ? live.usedN : live && live.tried;
        // Done says what passed and where it was tried, in the words of the criterion; one a person still checks says
        // that no problem was found, then what the person looks at.
        var where = live ? (n === 1 ? 'the variant tried' : 'all ' + n + ' variants' + (used ? ' that can be used' : '')) : 'the last audit in a browser';
        note = its.some(function (it) { return it.st === 'done'; }) ? person : k.person ? 'No problem found in ' + where + '. ' + person : 'Passes in ' + where + '. ' + k.says;
      }
      // What asks of a control or a field, on a component with none in any variant: not asked of it (unless a finding says
      // otherwise).
      if (live && !short && !live.ran.control && /^(2\.1\.1|2\.1\.2|2\.4\.3|2\.4\.7|2\.5\.2|2\.5\.3|3\.2\.1|3\.2\.2|4\.1\.2|1\.4\.13)$/.test(k.sc)) { st = null; its = its.filter(function (it) { return it.st === 'todo'; }); }
      if (live && !short && !live.ran.field && /^(3\.3\.1|3\.3\.2|3\.3\.3|1\.3\.5)$/.test(k.sc)) { st = null; its = its.filter(function (it) { return it.st === 'todo'; }); }
      // Beyond A and AA (a AAA criterion) a finding is advice: something to check and decide, never a must-fix.
      if (its.some(function (it) { return it.st === 'todo'; })) st = k.extra ? 'check' : 'todo';
      else if (its.some(function (it) { return it.st === 'check'; }) && st) st = 'check';
      else if (!st && its.some(function (it) { return it.st === 'done'; })) st = 'done';
      // What a person checked by hand: Done, by whom and when, while the component is as it was then; once it has
      // changed, to check again, saying who checked it before. Asked of a person only: a finding still open keeps it open.
      var ok = k.person && st === 'check' && !its.some(function (it) { return it.st === 'todo' || it.st === 'check'; }) && (a.confirmed || {})[k.sc];
      // What it was checked with, when the person said: a criterion read out loud is only checked for the pair that
      // read it, so the page says which rather than letting the row stand for every browser and screen reader.
      // A record is testimony, never a measurement: nothing confirms the screen reader was running, or that it said
      // what the person reports. The row still reads Done - their word is what the criterion asks for - but it says
      // whose word it is, what they checked with (or that they did not say), and that the engine measured none of it.
      var withSaid = ok && ok.using ? ', in ' + ok.using : ', and they did not say what they checked with';
      var said = false;
      if (ok && ok.current) { st = 'done'; said = true; note = 'Said by ' + ok.by + ' on ' + dayShort(ok.at) + withSaid + ': their word, not a measurement the engine made. ' + k.person; }
      else if (ok) note = 'Said by ' + ok.by + ' on ' + dayShort(ok.at) + withSaid + ', before ' + c.name + ' changed - and their word, not a measurement. ' + person;
      if (k.person && st === 'check' && !its.some(function (it) { return it.st === 'todo'; })) note += ' Once someone has checked it, record it as checked and this row reads Done.';
      if (!st) return null;
      if (live && live.standIn && st !== 'todo') return null;   // not drawn from its code: only what its code or Figma says holds
      return { k: k, st: st, its: its, note: note, how: how, fig: fig, said: said };
    }).filter(Boolean);
    return rows;
  }
  // What is open on its Accessibility area, as the area counts it: { todo, say } (3 to fix, 5 to check).
  function a11yOpen(c, items, live) {
    var rows = [];
    try { rows = a11yStatus(c, items || (c.__a11y ? c.__a11y.items : c.a11y ? a11yStaticItems(c) : []), live !== undefined ? live : c.__a11y ? c.__a11y.live : null).filter(function (r) { return !r.k.extra; }); } catch (e) { rows = []; }
    var fix = rows.filter(function (r) { return r.st === 'todo'; }).length, check = rows.filter(function (r) { return r.st === 'check'; }).length + unreadRows(c).filter(isOpen).length;
    return { todo: fix + check > 0, say: [fix ? fix + ' to fix' : '', check ? check + ' to check' : ''].filter(Boolean).join(', ') };
  }
  // Its Accessibility rows, one per criterion, in the table every issue shares: the criterion (what it means opens from
  // its name) under the area; what Figma's annotations state for it; what was found (each finding with its own sign, or
  // what passed and where); what to do (each finding's fix, else what a person checks or what still has to run, else
  // what the criterion asks); where it is fixed; its status; when and where it was read. To fix first, then to check, then done;
  // what goes beyond WCAG 2.2 A and AA last, apart. Each row keeps its criterion, items and note (k, its, note) for the
  // Status page.
  // A colour task's way to fix it: its change sent to the person's agent (copyAction, the page's one way to hand work
  // to the agent the person chose), in Figma, in the code, or both when one task holds both sides (the owner's, 21
  // December 2026). The agent shows each change in Figma and asks before writing there, and hands the code's back as a
  // patch for a person to apply, as the Rules page's own fixes do. side: figma, code or both.
  function colourFix(c, sc, todoHTML, side) {
    // Its words as the person reads them: the title, then each change, each a sentence of its own.
    var box = document.createElement('div'); box.innerHTML = todoHTML;
    var clean = function (n) { return String(n.textContent || '').replace(/\s+/g, ' ').trim(); };
    var head = box.querySelector('.wtd-head'), lines = Array.prototype.map.call(box.querySelectorAll('.wtd-text'), clean);
    var said = (head ? clean(head) + ': ' + lines.join(' ') : clean(box)).replace(/\.?$/, '.');
    var about = c.name + ' (WCAG ' + sc + '): ' + said;
    // Fixed or not, the choice is the person's and is kept as a decision, with who and when (--decision, decisions.mjs),
    // so a task turned down is never offered as if nobody had read it (the owner's, 22 December 2026).
    var where = side === 'figma' ? 'in Figma' : side === 'code' ? 'in the code' : 'in Figma and in the code';
    var record = function (what, why) { return ENGINE + ' --decision ' + c.name + ' "' + what + '"' + why; };
    var kept = 'The colours of ' + c.name + ' ' + where + ' stay as they are, though WCAG ' + sc + ' fails';
    var done = 'The colours of ' + c.name + ' ' + where + ' change so WCAG ' + sc + ' passes';
    var after = ' Once I approve the change, record it: run ' + record(done, ' --ruled-out "' + kept + '" --why "WCAG ' + sc + '"') + '.';
    var figma = copyAction('Fix in Figma', 'In Figma, fix the colour contrast of ' + about + ' Use the figma-edits recipe of rms-design-system-engine: bind each variable it names on the component\'s layers, show me each change and ask me before writing anything in Figma.' + after, 'approve', 'Sends the fix to your agent');
    var code = copyAction('Fix in code', 'In the code, fix the colour contrast of ' + about + ' Hand each change back as a patch for a person to apply, and change no code yourself.' + after, 'approve', 'Sends the fix to your agent');
    var skip = copyAction('Don\'t fix', 'Don\'t fix the colour contrast of ' + c.name + ' (WCAG ' + sc + ') ' + where + ', on purpose. Ask me why, in my own words, then run ' + record(kept, ' --ruled-out "' + said.replace(/"/g, '\'') + '" --why "<my words>"') + '.', 'drop', 'Records that it stays as it is');
    return '<div class="cc-il-group-actions" role="group" aria-label="Fix">' + (side === 'figma' ? figma : side === 'code' ? code : figma + code) + skip + SAID + '</div>';
  }
  function a11yIssueRows(c, items, live) {
    var rows = a11yStatus(c, items, live), ch = c.a11y && c.a11y.checked;
    var order = { todo: 0, check: 1, done: 2 }, num = function (sc) { return sc.split('.').map(function (x) { return ('000' + x).slice(-3); }).join('.'); };
    rows.sort(function (p, q) { return (!!p.k.extra - !!q.k.extra) || order[p.st] - order[q.st] || (num(p.k.sc) < num(q.k.sc) ? -1 : 1); });
    return rows.map(function (r) {
      // "1.4.3 Contrast (Minimum) (AA)" for a criterion; "Forced colours: icons, borders… " for a row beyond A and AA,
      // written exactly as the engine labels its findings (control-center-data.mjs wcagLabel).
      var name = r.k.sc + (r.k.beyond ? ': ' : ' ') + r.k.name + (r.k.level ? ' (' + r.k.level + ')' : '');
      var found = r.its.map(function (it) { var y = STATUS[it.st] || STATUS.done; return '<div class="pg-a11y-item"><span class="pg-par--' + y[2] + '"><span class="pg-par-sign" aria-hidden="true">' + y[0] + '</span></span> ' + it.html + '</div>'; }).join('');
      // Its note, as the area always said it under what was found (never on a row to fix): what passed and where stays
      // there; what a person checks, or what has still to run, is what to do.
      var note = r.st === 'todo' ? '' : r.note || '', act = '', cut = note.indexOf('On ' + c.name);
      if (/a person checks that/.test(note) && cut >= 0) { act = note.slice(cut); note = note.slice(0, cut).trim(); }
      else if (/^(Run the audit|Build .* in the code: the audit|For every component|The last audit did not get|Tried on .* when its Accessibility area is open|Read once the audit runs)/.test(note)) { act = note; note = ''; }
      if (note) found += '<div class="pg-a11y-item pg-a11y-quiet">' + esc(note) + '</div>';
      // Where it was tried, by what the criterion depends on: the same in every browser, in each browser (and only
      // Chrome runs today), or Chrome alone for what a screen reader hears.
      // Where it was tried: each browser's result when the other browsers tried it on this component, else what the
      // criterion depends on.
      var bbRow = WCAG && WCAG.byBrowser && WCAG.byBrowser.components[c.name] ? WCAG.byBrowser.components[c.name][r.k.sc] : null;
      var triedLine = bbRow ? 'Tried in ' + bbRow.line + (WCAG.byBrowser.altTab && /^2\.(1\.1|4\.7)$/.test(r.k.sc) ? ' (in WebKit with Option+Tab, as Safari reaches every control with it)' : '') + '.'
        : WCAG && WCAG.tried ? WCAG.tried[r.k.browser === 'each' && (WCAG.passSc || []).indexOf(r.k.sc) >= 0 ? 'pass' : (r.k.browser || 'same')] : '';
      if (triedLine) found += '<div class="pg-a11y-item pg-a11y-quiet">' + esc(triedLine) + '</div>';
      // What to do: each open finding's own fix, then what a person checks or what has still to run; a finding with no
      // fix of its own, what the criterion asks.
      var todos = [];
      r.its.forEach(function (it) { if (it.todo && it.st !== 'done' && todos.indexOf(it.todo) < 0) todos.push(it.todo); });
      var ownN = todos.length;   // what comes after these is the criterion's own, not a finding's
      if (act) todos.push(esc(act));
      // The few short things to do to see it (wcag21.mjs), so two people checking the same criterion check the same
      // way, and the command that records it with who checked and what they checked with.
      if (r.k.steps && r.k.steps.length && r.st === 'check') {
        todos.push('<ol class="pg-a11y-steps">' + r.k.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
          '<p class="pg-a11y-say">Then say so: <code>rms-design-system-engine --checked ' + esc(c.name) + ' ' + esc(r.k.sc) + ' --by "&lt;name&gt;" --with "&lt;browser and screen reader&gt;"</code></p>');
      }
      // A finding with no fix of its own: what the criterion asks, said where it is fixed (the colours in Figma and in the
      // code when the system has both, else the code), as Where says.
      if (!todos.length && r.st === 'todo' && r.k.says) todos.push(esc((COLOUR_SC.test(r.k.sc) ? (HAS_FIGMA ? 'Change the colours in Figma and in the code so ' : 'Change the colours in the code so ') : 'Change the code so ') + r.k.says.replace(/^\w/, function (k) { return k.toLowerCase(); })));
      // The wordings a model listed for this criterion on this component (--judge-a11y): what to look at first, in
      // its own words, marked as a reading of the words and not a decision - the row's status is untouched by it.
      var listed = ((WCAG && WCAG.judged && WCAG.judged[c.name] ? WCAG.judged[c.name].words : []) || []).filter(function (w) { return w.sc === r.k.sc && w.verdict !== 'fine'; });
      if (listed.length) todos.push('<p class="pg-a11y-listed">' + esc(listed.length === 1 ? 'One wording to look at first, from a model\'s reading of the words (it decides nothing):' : listed.length + ' wordings to look at first, from a model\'s reading of the words (it decides nothing):') + '</p><ul class="pg-a11y-listed-list">' +
        listed.map(function (w) { return '<li><b>' + esc('"' + w.text + '"') + '</b> ' + esc('(' + w.where + (w.verdict === 'unclear' ? ', unclear from the words alone' : '') + ')') + (w.why ? ' - ' + esc(w.why) : '') + '</li>'; }).join('') + '</ul>');
      // What is still to be tried once the audit runs in a browser: running it is what to do.
      if (!todos.length && r.st === 'check' && r.its.some(function (it) { return /Tried once the audit runs/.test(it.html); })) todos.push(esc('Run the audit, it tries this on ' + c.name + ' in a browser.'));
      // What a real screen reader said on this component (--hear), on the row for name, role and value: a measurement
      // of one reader on one computer, said with what the check found, each control it said apart from the browser
      // with what it left out. Once the component has changed, hearing it again is what to do.
      var heard = r.k.sc === '4.1.2' && WCAG && WCAG.heard ? WCAG.heard[c.name] : null;
      if (heard) {
        var hDay = heard.at, hWho = heard.reader + (heard.version ? ' (' + heard.version + ')' : '') + ' on ' + dayShort(hDay);
        if (heard.stale) todos.push(esc('Hear ' + c.name + ' again with ' + heard.reader + ', it changed after ' + hWho + ':') + ' <code>rms-design-system-engine --hear --component ' + esc(c.name) + '</code>');
        else found += '<div class="pg-a11y-item pg-a11y-heard">' + esc('Heard with ' + hWho + ': ' + (heard.apart.length ? heard.same + ' of ' + heard.heard + ' controls said as the browser says them.' : 'every control said as the browser says it.') + ' A measurement of one reader, it decides nothing.') +
          (heard.apart.length ? '<ul class="pg-a11y-listed-list">' + heard.apart.map(function (l) { return '<li>' + esc(l.desc + ': the browser says "' + l.want + '" and ' + heard.reader + ' said "' + (l.said || 'nothing') + '"' + (l.why ? ', ' + l.why : '')) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      }
      var open = r.its.filter(function (it) { return it.st !== 'done'; });
      // What the checks found with nobody's place on it: the code fails it.
      var failed = open.some(function (it) { return it.st === 'todo' && !it.who; });
      // Where it is fixed: a row a place, each with that place's own steps alone (the owner's words, In Figma, In the code
      // and By hand), so a task in Figma never holds the code's work, nor the reverse. A finding can owe a step in two of
      // them (a size drawn in Figma, then built), and two findings of one criterion can be in two. Each row's status is
      // its own: a note still to write in Figma is to check beside a failure in the code.
      var places = [], at = {}, SUFFIX = { figma: 'designer', code: 'developer', person: 'a11y' };   // the row's key keeps the words it had, so how long it has been open holds
      var give = function (place, todo, todoSt, t) {
        var g = at[place]; if (!g) places.push(g = at[place] = { who: place, st: 'check', todos: [], step: 0, steps: 0 });
        if (g.todos.indexOf(todo) < 0) g.todos.push(todo);
        if (todoSt === 'todo' && r.st === 'todo') g.st = 'todo';
        if (t && t.step > g.step) { g.step = t.step; g.steps = t.steps; }
      };
      if (r.st !== 'done') open.forEach(function (it) {
        var ts = it.tasks || [];
        if (ts.length > 1) { ts.forEach(function (t) { give(t.who, esc(capital(t.todo)), it.st, t); }); return; }
        var words = it.todo || (ts.length ? esc(capital(ts[0].todo)) : it.st === 'todo' && r.k.says ? esc('Change the code so ' + r.k.says.replace(/^\w/, function (k) { return k.toLowerCase(); })) : '');
        if (words) give(ts.length ? ts[0].who : WHO_OF[it.who] || WHO_OF[a11yWho(r.k.sc, r.k.how, [it], '')], words, it.st);
      });
      // What the criterion itself asks, beside its findings: what a person checks is by hand, the rest goes with the code's.
      var byHand = r.st === 'check' && (/a person checks that/.test(act) || (r.k.steps || []).length > 0);
      var rest = r.st === 'done' ? [] : todos.slice(ownN);
      var home = byHand ? 'person' : at.code ? 'code' : places.length ? places[0].who : WHO_OF[a11yWho(r.k.sc, r.k.how, open, r.note)];
      var homeSt = at[home] ? 'check' : r.st;
      rest.forEach(function (x) { give(home, x, homeSt); });
      if (!places.length && r.st !== 'done') give(home, '', r.st);
      places.sort(function (p, q) { return p.step - q.step || PLACES.indexOf(p.who) - PLACES.indexOf(q.who); });
      // Where it is read from: each finding's own source, else how the criterion is known; Figma's annotations stand in
      // the Figma column.
      var src = [];
      r.its.forEach(function (it) { if (it.from && src.indexOf(it.from) < 0) src.push(it.from); });
      // A criterion a person answered is read from their word, and the row says so where every other row says which
      // measurement it came from.
      if (r.said) { var sb = (c.a11y.confirmed || {})[r.k.sc] || {}; src.unshift('A person\'s word (' + (sb.by || 'someone') + ', ' + dayShort(sb.at || '') + ')'); }
      if (!src.length) src.push(r.k.how === 'audit' && c.a11y && c.a11y.checked && c.a11y.checked.at ? auditOn(c.a11y.checked.at) : WCAG_SRC[r.k.how] || r.how || '');
      // Its date, its own check's: tried now on this page, the last audit's day, else when the page was built (what the
      // code and Figma said then).
      var rowAt = src.indexOf(FROM_PAGE) >= 0 ? (live && live.at) || new Date().toISOString() : src.some(function (x) { return /^Tested (on|at the last audit)/.test(x); }) ? (ch && ch.at) || DATA.builtAt || null : DATA.builtAt || null;
      // What the last audit tried in a browser says which, with the version it was, never "a browser": each browser
      // the browsers pass tried this criterion in on this component, else Chrome, where the audit itself runs.
      var bbNames = bbRow ? bbRow.line.split(' · ').map(function (x) { return x.replace(/ [✓✕]$/, ''); }) : WCAG && WCAG.byBrowser && WCAG.byBrowser.chrome ? [WCAG.byBrowser.chrome] : [];
      if (bbNames.length) {
        var bbSaid = 'Tested in ' + (bbNames.length > 1 ? bbNames.slice(0, -1).join(', ') + ' and ' + bbNames[bbNames.length - 1] : bbNames[0]);
        src = src.map(function (x) { return /^Tested (on .+|at the last audit)$/.test(x) ? bbSaid : x; }).filter(function (x, i, all) { return all.indexOf(x) === i; });
      }
      // Several colours to change on one criterion: one title over them, each change a line of its own under it (the
      // owner's, 20 December 2026), never a heading each. Anything else, a block each.
      var todoOf = function (sc, list) {
        list = list.filter(Boolean);
        // The title counts only the colours the system can give: a pair no colour of the system passes is said apart.
        var none = list.filter(function (x) { return /^\s*no colour (in the system is readable|the system has passes)/i.test(plainText(x)); }).length, can = list.length - none;
        var title = (can ? 'Change ' + (can === 1 ? 'one colour' : can + ' colours') + ' to ' + (can === 1 ? 'one' : 'ones') + ' the system already has' : 'No colour the system has passes here') + (can && none ? '. ' + (none === 1 ? 'One has' : none + ' have') + ' none that passes' : '');
        if (COLOUR_SC.test(sc) && list.length > 1 && list.every(function (x) { return !/<(p|div|ul|ol)\b/.test(x); })) return '<div class="cc-wtd"><span class="wtd-head">' + esc(title) + '</span>' + list.map(function (x) { return '<span class="wtd-part"><span class="wtd-text">' + x + '</span></span>'; }).join('') + '</div>';
        return list.map(function (x) { return '<div>' + x + '</div>'; }).join('');
      };
      var base = { key: c.name + '\u0000a:' + r.k.sc, area: 'Accessibility', kind: name, kindHTML: ALL ? esc(name) : tipHTML((r.k.beyond ? '' : 'WCAG ') + name, '', { label: name, parts: [['What it means', r.k.says], ['How it is checked', r.how]] }),
        figma: r.fig.map(function (x) { return '<div>' + esc(x) + '</div>'; }).join(''), code: found, todo: todoOf(r.k.sc, todos),
        who: places.length ? WHO[places[0].who] : '', st: r.st, at: rowAt, src: src, extra: !!r.k.extra, said: !!r.said, fresh: open.some(function (it) { return it.fresh; }), k: r.k, its: r.its, note: r.note,
        // To check only because its check has not run yet (no audit, not reached, not built, not opened): not a check that ran.
        unrun: r.st === 'check' && (/^(Run the audit|Build .* in the code: the audit|The last audit did not|Tried on .* when its Accessibility area is open|Read once the audit runs)/.test(act || r.note || '') || r.its.some(function (it) { return /Tried once the audit runs/.test(it.html); })) };
      // A colour criterion that fails in the code of a system that has Figma is fixed in two stages, each a task of its
      // own (the owner's, 21 December 2026): the colours in Figma first, then in the code, each with only its own side's
      // What to do and its own way to send the fix to the person's agent.
      if (COLOUR_SC.test(r.k.sc) && r.st === 'todo' && HAS_FIGMA && failed) {
        var says = r.k.says.replace(/^\w/, function (k) { return k.toLowerCase(); });
        var inFigma = []; open.forEach(function (it) { if (it.who === WHO.figma && it.todo && inFigma.indexOf(it.todo) < 0) inFigma.push(it.todo); });
        if (!inFigma.length) inFigma.push(esc('Change the colours in Figma so ' + says));
        // The code's side is the same change in the code's own variables, once Figma's is made: each name said as a
        // developer says it (pairName), so neither task names the other side's tokens.
        var inCode = inFigma[0] === esc('Change the colours in Figma so ' + says) ? [esc('Change the colours in the code so ' + says)]
          : inFigma.map(function (x) { return x.replace(/(<code class="cc-name"[^>]*>)([^<]+)(<\/code>)/g, function (m, a, n, b) { return a + esc(pairName(unescapeHTML(n), true)) + b; }); });
        return [['figma', 1, todoOf(r.k.sc, inFigma)], ['code', 2, todoOf(r.k.sc, inCode)]].map(function (s) {
          return Object.assign({}, base, { key: base.key + '\u0000' + SUFFIX[s[0]], who: WHO[s[0]], step: s[1], steps: 2, todo: s[2], decide: colourFix(c, r.k.sc, s[2], s[0]) });
        });
      }
      var fixable = COLOUR_SC.test(r.k.sc) && r.st === 'todo';
      // In one place, or done: the row as it was. In several: a row each, with the step said (1 of 2) when one follows
      // the other, so a row read on its own still says so.
      if (places.length < 2) { if (fixable) base.decide = colourFix(c, r.k.sc, base.todo, places[0].who); return [base]; }
      return places.map(function (g) {
        var todo = todoOf(r.k.sc, g.todos);
        return Object.assign({}, base, { key: base.key + '\u0000' + SUFFIX[g.who], who: WHO[g.who], st: g.st, step: g.step, steps: g.steps, todo: todo },
          fixable && g.who !== 'person' ? { decide: colourFix(c, r.k.sc, todo, g.who) } : {});
      });
    }).reduce(function (a, b) { return a.concat(b); }, []);
  }

  // A text that shows only while a boolean is on (Show Text and Text Content, show-label and label-content, or both
  // acting on the same part) comes right after that boolean, which decides whether it is seen; the rest keep their
  // order and nothing is left out. list: the controls in Figma's order; propOf(item) its prop, or none.
  // Whether an on/off prop shows a text prop's words (Show Text and Text Content, or both acting on the same part).
  function showsText(b, t) {
    var word = function (x, cut) { return String(x || '').toLowerCase().replace(cut, '').replace(/[^a-z0-9]+/g, ''); };
    var n = word(b.label, /^\s*show[\s_-]*/); return b.type === 'BOOLEAN' && t.type === 'TEXT' && ((n && n === word(t.label, /[\s_-]*content\s*$/)) || (!!b.part && b.part === t.part));
  }
  // A control with no name only in the variants where an on/off prop hides its words (an icon-only button, a box with no
  // text): it fails as it is, and what to do is the product's, which names it where it uses it that way. sets: the props
  // of each variant it fails in; props: the component's. → what to do, or '' when it fails with its words shown too.
  // The code hides these words from sight and keeps them for a screen reader (hideLabel): out of sight here too, never
  // taken out, or the field would read as one with no name.
  // Words its build already drew out of sight are left as the component has them.
  // One that places itself in a corner of what holds it in a product (a badge over an icon) has only the stage here: drawn in
  // the middle like the rest. One as wide or as tall as what holds it would lose its size, so it stays as it is.
  function outOfItsCorner(e) {
    if (getComputedStyle(e).position !== 'absolute') return;
    var was = e.getBoundingClientRect(), position = e.style.position, inset = e.style.inset;
    e.style.position = 'relative'; e.style.inset = 'auto';
    var now = e.getBoundingClientRect(); if (Math.abs(now.width - was.width) > 1 || Math.abs(now.height - was.height) > 1) { e.style.position = position; e.style.inset = inset; }
  }
  // One whose own tag has no size, all it draws in a layer that starts there (a menu held open): given that layer's size, or
  // the stage would put the tag in the middle and the menu below it and to its right.
  // Its own opacity is the one read: the page around it may still be fading in.
  function roomOfItsLayer(e) {
    var at = e.getBoundingClientRect(); if (at.width >= 1 || at.height >= 1) return;
    var layer = deepAll(e).filter(function (k) { var cs = getComputedStyle(k); return /^(absolute|fixed)$/.test(cs.position) && cs.opacity !== '0' && k.checkVisibility({ checkVisibilityCSS: true }); }).filter(function (k) { return k.offsetWidth > 2 && k.offsetHeight > 2; })[0], box = layer && layer.getBoundingClientRect();
    if (!layer || Math.abs(box.left - at.left) > 1 || Math.abs(box.top - at.top) > 1) return;
    e.style.width = layer.offsetWidth + 'px'; e.style.height = layer.offsetHeight + 'px'; e.style.flex = 'none';
  }
  function unseen(el) { var cs = getComputedStyle(el); if (cs.position === 'absolute' && parseFloat(cs.width) <= 1) return; el.style.cssText += ';position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;border:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important'; }
  // What a switch turned off takes away, when its part is a guess by its name ([class*="label"], [class*="text"], span):
  // the first of the guesses that holds words, never what another switch names as its own, and only the innermost, so a
  // label that also holds the box or the track is left with it. null when the part is no guess of words.
  function wordsOff(e, p, props) {
    var alts = String(p.part || '').split(/\s*,\s*/); if (alts.length < 2 || !/^\[class\*=/.test(alts[0])) return null;
    var others = props.filter(function (o) { return o !== p && o.type === 'BOOLEAN' && /^\[class\*=/.test(o.part || ''); }).map(function (o) { return o.part.split(/\s*,\s*/)[0]; }).filter(function (s) { return s !== alts[0]; });
    for (var i = 0; i < alts.length; i++) {
      var hit = partsOf(e, alts[i]).filter(function (k) { return k.textContent.trim() && !others.some(function (o) { return k.matches(o); }); });
      if (hit.length) return hit.filter(function (k) { return !hit.some(function (o) { return o !== k && k.contains(o); }); });
    }
    return [];
  }
  function namedWhereUsed(sets, props) {
    var bools = props.filter(function (b) { return props.some(function (x) { return showsText(b, x); }); }), offs = [];
    var every = sets.length && sets.every(function (set) {
      var off = bools.filter(function (b) { var v = b.label in set ? set[b.label] : !!b.default; return v === false || v === 'false'; });
      off.forEach(function (b) { if (offs.indexOf(b.label) < 0) offs.push(b.label); });
      return off.length > 0;
    });
    return every && offs.length ? 'With ' + offs.map(namePill).join(' or ') + esc(' off it shows no words, so nothing names it. Where a product uses it that way, give it a name there: an aria-label, or aria-labelledby on words beside it. Say so in its Usage.') : '';
  }
  function showFirst(list, propOf) {
    var out = list.slice(), shows = showsText;
    out.filter(function (k) { var p = propOf(k); return p && p.type === 'TEXT'; }).forEach(function (t) {
      var b = out.find(function (k) { var p = propOf(k); return p && shows(p, propOf(t)); });
      if (!b) return;
      out.splice(out.indexOf(t), 1); out.splice(out.indexOf(b) + 1, 0, t);
    });
    return out;
  }

  function buildCard(c) {
    // What the page listens to and watches outside its own section (the document, the window), each registered here, so
    // the page let go (dropBuilt) takes them with it: kept, each tried component left its page and some 27,000 elements
    // held by them, and a large system's sweep grew to some 6 GB, past what a 16 GB laptop gives it with three others.
    var offs = [];
    var onG = function (t, type, fn, opts) { t.addEventListener(type, fn, opts); offs.push(function () { t.removeEventListener(type, fn, opts); }); };
    var watchG = function (mo) { offs.push(function () { mo.disconnect(); }); return mo; };
    var props = c.controls || [];
    // An option pair the component never takes (its contract's neverTogether): the pair that choosing label=v would
    // make with what is set (state), else null.
    var low = function (x) { return String(x).toLowerCase(); };
    function pairWith(set, label, v) {
      return (c.neverTogether || []).filter(function (pr) {
        var ks = Object.keys(pr.props); if (!ks.some(function (k) { return low(k) === low(label) && low(pr.props[k]) === low(v); })) return false;
        return ks.every(function (k) { if (low(k) === low(label)) return low(pr.props[k]) === low(v); var have = Object.keys(set).filter(function (s) { return low(s) === low(k); })[0]; return have != null && low(set[have]) === low(pr.props[k]); });
      })[0] || null;
    }
    // Why it is never together: the template's copy of pairWhy (never-together.mjs), said the same on every page.
    function pairWhyOf(pr) { var why = pr.why ? String(pr.why).replace(/\.$/, '') : ''; return pr.from === 'figma' ? 'Figma draws no variant with both' : pr.from === 'code' ? 'the code keeps them apart' + (why ? ': ' + why : '') : pr.from === 'storybook' ? 'its stories never offer both' : 'the team rules it out' + (why ? ': ' + why : ''); }
    // The pair in a few words, under the option it rules out: "Not with Secondary · the code keeps them apart", an on or
    // off prop by its name ("Not with Icon", "Not with no Icon").
    function pairNote(pr, label) { var others = Object.keys(pr.props).filter(function (k) { return low(k) !== low(label); }).map(function (k) { var v = String(pr.props[k]); return /^true$/i.test(v) ? k : /^false$/i.test(v) ? 'no ' + k : v; }); var w = pairWhyOf(Object.assign({}, pr, { why: '' })); return 'Not with ' + others.join(', ') + ' · ' + w.charAt(0).toUpperCase() + w.slice(1); }
    function pairSaid(pr) { return Object.keys(pr.props).map(function (k) { return k + '=' + pr.props[k]; }).join(' with ') + ': ' + pairWhyOf(pr); }
    var state = {};
    function byDefault(p) { return p.type === 'BOOLEAN' ? !!p.default : (p.default == null ? '' : String(p.default)); }
    props.forEach(function (p) { state[p.label] = byDefault(p); });
    // What a person puts in it: an icon of the system's, a slot's content (playground-controls.mjs). Kept apart from the
    // props' values, which Figma and the code compare. Nothing chosen: as the component is drawn.
    var fills = c.fills || [], put = {}, kept = null;   // kept: the choices set aside while a check reads the drawing (sec._play)
    fills.forEach(function (f) { put[f.label] = ''; });
    function fillChoices(f) {
      if (f.kind === 'icon') return [{ v: '', name: 'As drawn' }].concat((DATA.icons || []).map(function (id) { return { v: id, name: id, icon: id }; }));
      var can = COMPONENTS.filter(function (x) { return x.name !== c.name && x.markup && !(x.uses || []).some(function (u) { return (u.name || u) === c.name; }); }).map(function (x) { return x.name; });
      var liked = (f.preferred || []).filter(function (n) { return can.indexOf(n) >= 0; });
      return [{ v: '', name: 'As drawn' }, { v: 'empty', name: 'Empty' }].concat(f.noWords ? [] : [{ v: 'text', name: 'Sample text' }])
        .concat((f.only && liked.length ? liked : liked.concat(can.filter(function (n) { return liked.indexOf(n) < 0; }))).map(function (n) { return { v: 'c:' + n, name: n }; }));
    }
    // The nodes a choice puts in a slot.
    function fillNodes(f, v) {
      if (f.kind === 'icon') return [iconNode(v)];
      if (v === 'empty') return [];
      // A named slot of a custom element or an Angular component takes an element marked for it, never bare words.
      if (v === 'text') { if (c.api && (f.slot === 'default' || /^(jsx|vue)$/.test(c.api.syntax))) return [document.createTextNode('Sample text')]; var s = document.createElement('span'); s.textContent = 'Sample text'; return [s]; }
      var el = specimenOf(v.slice(2)); return el ? [el] : [];
    }
    function applyFills(e) {
      fills.forEach(function (f) {
        var v = put[f.label]; if (!v) return;
        if (f.slot) { fillSlot(c, e, f.slot, fillNodes(f, v)); return; }
        if (f.prop) { Array.prototype.some.call(e.querySelectorAll('use'), function (u) { if ((u.getAttribute('href') || u.getAttribute('xlink:href')) !== '#' + f.was) return false; u.setAttribute('href', '#' + v); return true; }); return; }
        // Drawn from its own markup: the part that holds it, else the component's own icon or its content.
        var at = f.part ? partsOf(e, f.part).filter(function (k) { return k !== e; })[0] : e;
        if (!at) return;
        if (f.kind === 'icon') {
          var svg = /^svg$/i.test(at.tagName) ? at : f.part ? at.querySelector('svg') : Array.prototype.filter.call(at.querySelectorAll('svg'), function (k) { return !inOther(e, k, 'svg'); })[0];
          if (!svg) { at.appendChild(iconNode(v)); return; }
          var use = svg.querySelector('use');
          if (use) { use.removeAttribute('xlink:href'); use.setAttribute('href', '#' + v); }
          else { svg.innerHTML = ''; svg.appendChild(iconNode(v).firstChild); }
          return;
        }
        var row = SLOTS.filter(function (r) { return low(r.figma.name) === low(f.label); })[0], own = row && /^[.#]/.test(row.code.name) && row.code.name;
        if (own) { try { at = e.matches(own) ? e : e.querySelector(own) || at; } catch (x) { /* not a selector */ } }
        // Straight inside the component: what is there and is no part of its own goes, the new content in its place.
        var old = f.part || own ? Array.prototype.slice.call(at.childNodes) : slotKids(at);
        var next = old.length ? old[old.length - 1].nextSibling : null;
        old.forEach(function (k) { k.remove(); });
        fillNodes(f, v).forEach(function (k) { at.insertBefore(k, next); });
      });
    }
    // A link to the variant shown: the props set away from their defaults and the width, read when it opens, so a
    // shared link opens exactly that variant. A value the component does not have is left at its default.
    var openedOnce = false, startsOn = null;   // opensFirst: a closed layer opened as its page is first seen
    function fromLink(q) {
      if (!q) return false; var any = false;
      props.forEach(function (p) {
        if (!q.has(p.label)) return; var v = q.get(p.label); openedOnce = true;
        if (p.type === 'BOOLEAN') { if (v !== 'true' && v !== 'false') return; state[p.label] = v === 'true'; }
        else if (p.type === 'VARIANT') { if (!(p.options || []).some(function (o) { return o.label === v && !o.unbuilt; }) || pairWith(state, p.label, v)) return; state[p.label] = v; }
        else state[p.label] = v;
        any = true;
      });
      fills.forEach(function (f) { if (q.has(f.label) && fillChoices(f).some(function (o) { return o.v === q.get(f.label); })) { put[f.label] = q.get(f.label); any = true; } });
      if (q.has('width') && WIDTHS.some(function (w) { return w[0] === q.get('width'); })) { WIDTH = q.get('width'); SIZE_W = null; any = true; }
      else if (/^\d{2,4}$/.test(q.get('width') || '')) { WIDTH = 'custom'; SIZE_W = null; CUSTOM_W[2] = +q.get('width'); any = true; }   // a width dragged to, in pixels
      return any;
    }
    function linkFor() {
      var q = props.filter(function (p) { return state[p.label] !== (p.label === startsOn ? true : byDefault(p)); }).map(function (p) { return encodeURIComponent(p.label) + '=' + encodeURIComponent(String(state[p.label])); });
      fills.forEach(function (f) { if (put[f.label]) q.push(encodeURIComponent(f.label) + '=' + encodeURIComponent(put[f.label])); });
      if (WIDTH !== 'fit' && WIDTH !== SIZE_W) q.push('width=' + (WIDTH === 'custom' ? CUSTOM_W[2] : WIDTH));
      // The props set are the Playground's: only its address carries them; another area's address is the area alone.
      var onPlay = !areaNow || areaNow === 'play';
      // Another area keeps what its own address says: its filter and the panel open in it (st, panel).
      if (!onPlay) { var now = hashParts(); if (now.area === areaNow && now.q) ['st', 'show', 'panel'].forEach(function (k) { if (now.q.get(k)) q.push(k + '=' + encodeURIComponent(now.q.get(k)).replace(/%2F/g, '/').replace(/%3A/g, ':')); }); }
      var keep = onPlay ? q : q.filter(function (x) { return /^(st|show|panel)=/.test(x); });
      return '#' + sec.id + (onPlay ? '' : '/' + AREA_SLUG[areaNow]) + (keep.length ? '?' + keep.join('&') : '');
    }
    // Kept as the variant changes, without a new step in the browser's history; only while this view is the one shown.
    var probing = false;   // a test draw (where a text lands) is never written to the address or into a width frame
    // While the area the address names is not shown yet, nothing is written over it.
    // Never while every variant is drawn in turn (the Variant list, the option grid, a check): the address stayed still as the list
    // drew, instead of running through each one (the owner's, 8 December 2026).
    function writeLink() { if (ALL || probing || drawingVariants || checking || hashParts().id !== sec.id) return; if (!areaNow && hashParts().area) return; var h = linkFor(); if (h !== location.hash) history.replaceState(null, '', h); }
    var sec = document.createElement('section'); sec.id = cid(c.name); sec.className = 'cc-section pg-card-section';
    sec._offs = offs;   // what it listens to outside itself, let go with it (dropBuilt)
    if (!ALL && hashParts().id === sec.id) fromLink(hashParts().q);
    var facts = factsOf(c), states = componentStates(c);
    // Its documentation: Figma's description and annotations first, then the code's own note.
    var figDesc = c.description && c.description.replace(/@\w+/g, '').trim();
    var figNotes = (c.annotations || []).filter(function (a) { return a && a !== figDesc; });
    // What is not one of the kinds the Coverage page counts: Figma's notes, its slots, the code's own note when Figma has
    // the description (else the note is what it is, above).
    var docRows = (figNotes.length ? '<div><dt>From Figma</dt><dd>' + figNotes.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</dd></div>' : '') +
      (c.slots ? '<div><dt>Slots</dt><dd>' + c.slots.map(function (sl) {
        var count = sl.min && sl.max ? ', ' + sl.min + ' to ' + sl.max + ' items' : sl.min ? ', at least ' + sl.min + (sl.min === 1 ? ' item' : ' items') : sl.max ? ', at most ' + sl.max + ' items' : '';
        // HTML: the components it takes, a list of pills (namePills), the words around them escaped.
        var what = sl.preferredOnly ? (sl.preferred.length ? esc('Takes only' + count + ': ') + namePills(sl.preferred) : esc((sl.preferredCount ? 'Takes only its ' + (sl.preferredCount === 1 ? 'preferred component' : sl.preferredCount + ' preferred components') : 'Set in Figma to take only preferred components, with none listed yet') + count + '.'))
          : (sl.preferred.length ? esc('Takes any content' + count + ', with these suggested: ') + namePills(sl.preferred) : esc('Takes any content the product puts in it' + count + '.'));
        return '<p><b>' + esc(sl.name) + '</b> ' + what + esc((sl.emptyAtFirst ? ' Empty until the product fills it.' : '') + (sl.description ? ' ' + sl.description : '')) + '</p>';
      }).join('') + '</dd></div>' : '') +
      (c.note && figDesc ? '<div><dt>From the code</dt><dd><p>' + esc(c.note) + '</p></dd></div>' : '') +
      // Its file and the props its code declares, for a component only the code has (no Figma props to show them by).
      (c.codeOnly ? '<div><dt>In the code</dt><dd><p><code>' + esc(c.codeOnly.file) + '</code></p>' + ((c.codeOnly.props || []).length ? '<ul class="pg-code-props">' + c.codeOnly.props.map(function (p) {
        return '<li><code>' + esc(p.name) + '</code>' + (p.options ? ' ' + namePills(p.options) : '') + (p.default != null ? ', ' + esc('default ' + p.default) : '') + (p.required ? ', required' : '') + '</li>';
      }).join('') + '</ul>' : '<p>No props declared.</p>') + '</dd></div>' : '');
    // The rules that change it, as the Rules page has them (none when the system has no rules).
    var compRules = RULES_PAGE ? RULES_PAGE.of(c.name) : [];
    // The Documentation page's rows for it, as the page has them (drawn first when it is not yet).
    if (!DOC_PAGE && fillDocs) { fillDocs(); fillDocs = null; }
    var compDocs = DOC_PAGE ? DOC_PAGE.of(c.name) : [];
    var compReq = REQ_PAGE ? REQ_PAGE.of(c.name) : [];
    // An area is shown only with something to show: Parity once something is compared (built from the code alone,
    // nothing is), Documentation once it has a row or a state, Used in once products' pages are read (USAGE_READ). The
    // Activity area leaves itself out when nothing names the component (fillHistoryArea).
    var areaShown = function (k) { return k === 'parity' ? states.par.say !== 'N/A' : k === 'docs' ? !!compDocs.length || states.doc.say !== 'N/A' : k === 'used' ? USAGE_READ : true; };
    // Under its name, its version as a small chip and its class as the code writes it, drawn as they stay: the line they
    // come from (pg-meta, its class, version, last change, Code Connect and coverage) is never shown, only read into the
    // About panel (38-about-a-page.js), so nothing under the title shows for a moment and goes (the owner's, 8 December 2026).
    function headCodeHTML(c) {
      var v = ALL ? '' : String(factsOf(c).version || ''), code = c.cls ? (/^#/.test(c.cls) ? c.cls : '.' + c.cls) : '';
      if (!/\d/.test(v)) v = '';
      return v || code ? '<p class="cc-comp-code">' + releaseTag(v) + (code ? '<code>' + esc(code) + '</code>' : '') + '</p>' : '';
    }
    sec.innerHTML =
      '<div class="pg-header"><div class="cc-section-badge">Components</div>' +
        // Its name, and at its top right where else it lives (its Figma node, its code, the team's pages).
        '<div class="pg-head"><h2>' + esc(c.name) + '</h2>' + headLinksHTML(c.links) + headCodeHTML(c) + depsSummaryHTML(c) +
        // A part: placed only inside its root, documented in the root's page.
        (parentOf(c.name) && COMPONENTS.some(function (x) { return x.name === parentOf(c.name); }) ? '<p class="pg-status"><span class="cc-status">Part</span><span>Of <a class="cc-uses-link" href="#' + esc(cid(parentOf(c.name))) + '/parts">' + esc(parentOf(c.name)) + '</a>, placed only inside it. Its documentation is in ' + esc(parentOf(c.name)) + '\'s page.</span></p>' : '') +
        // A component only the code has: said at its top, so nothing on its page reads as agreed with Figma.
        (c.codeOnly && !DATA.noFigma ? '<p class="pg-status pg-code-only"><span class="cc-status cc-status--code-only">Only in the code</span><span>' + (c.codeOnly.figma ? 'Figma has no component for it, so nothing on this page is compared with Figma.' : 'Figma has not been read yet, so nothing on this page is compared with Figma.') + '</span></p>' : '') +
        // One the code has only as a CSS class: said at its top, so its preview and its missing props read for what they are.
        (cssOnly(c) ? '<p class="pg-status pg-code-only"><span class="cc-status cc-status--code-only">Missing in the code</span><span>' + esc('The code has only its CSS class' + (c.cls ? ' (.' + c.cls + ')' : '') + ', no component file: it is not a component of the code yet, so it has no props to read or try, and its preview is drawn from Figma.') + '</span></p>' : '') +
        // One whose own code could not be drawn here: said at its top, so its preview is not taken for the component.
        (c.notDrawn ? '<p class="pg-status pg-not-drawn"><span class="cc-status">Not drawn</span><span>' + esc('Its own code could not be drawn here (' + c.notDrawn + '). ' + (c.markup ? 'Its preview is read from its source and may differ from the real component.' : 'It has no preview.')) + '</span></p>' : '') +
        // Connected by the project's own Code Connect: a badge, its file named on hover.
        // (its status, Code Connect and test coverage open the line of its class, version and last change, below)
        // Retired and still in use: what replaces it and how much still moves, each place a row of the Status page.
        (c.migration ? '<p class="pg-status pg-migration">' + (c.status ? '' : statusPill({ kind: 'deprecated', status: 'Deprecated' })) + '<span>' + esc((c.migration.toName ? 'Use ' + c.migration.toName + ' instead. ' : 'Nothing replaces it yet. ') + 'Still used in ' + c.migration.count + (c.migration.count === 1 ? ' place' : ' places') + ' (' + c.migration.products.map(function (p) { return p.name + ' ' + p.count; }).join(', ') + '), each on the ') + '<a href="#status">Status</a> page.</span></p>' : '') +
        // Its class, its version, when it last changed and how to import it: one line, wrapping only when the room runs out.
        '</div>' +   // its head ends here: what it is (a part, only in the code) said under its class, in place from the start
        '<div class="pg-meta" hidden>' + (c.coverage || c.codeConnect || !c.codeOnly ? '<p class="pg-status"' + (c.coverage || c.codeConnect ? '' : ' hidden') + '>' + (c.codeConnect ? '<span class="cc-status cc-status--connected" title="' + esc('Code Connect: ' + c.codeConnect.file) + '">' + CODE_CONNECT_SVG + 'Code Connect</span>' : '') + (c.coverage ? '<span>Tests cover ' + esc(String(Math.round(c.coverage.lines))) + '% of its lines</span>' : '') + '</p>' : '') + (c.cls ? '<p class="pg-selector"><code>' + esc(/^#/.test(c.cls) ? c.cls : '.' + c.cls) + '</code></p>' : '') + (ALL ? '' : factsHTML(c)) + '</div>' +
      '</div>' +
      // Each area says where it stands: Parity, Accessibility and Documentation in the Status row's own words and dots
      // (componentStates), Motion with the system's alert icon while something moves otherwise than Figma.
      '<div class="pg-areas"><div class="pg-areas-scroll">' + tabsHTML(areaTabs(AREAS.filter(function (a) { return areaShown(a[0]) && (a[0] !== 'requests' || compReq.length) && (a[0] !== 'protos' || !!usedScreensHTML(c)) && (a[0] !== 'rules' || compRules.length) && (a[0] !== 'deps' || (!ALL && hasLinks(c.name))) && (a[0] !== 'parts' || (c.parts || []).length || hasBuilt(c)) && (a[0] !== 'variants' || (!ALL && c.optionParts && c.optionParts.cells.length)) && (a[0] !== 'api' || !!apiHTML(c) || !!docRows || !!importHTML(c) || !!storybookHTML(c)); }).map(function (a) {
        // Parity, Accessibility and Documentation carry their state, the Status row's word (componentStates); Motion,
        // which the Status page does not rate, its alert icon while something is to do.
        // Documentation counts what its table shows, the Documentation page's rows for it in their words, as Rules does
        // from its rules: Done when none is open, Missing when every one is still to write (or to remove), else Review.
        if (a[0] === 'docs' && compDocs.length) { var dSt = compDocs.map(DOC_PAGE.status), dFix = dSt.filter(function (k) { return k === 'write' || k === 'remove'; }).length, dDec = dSt.filter(function (k) { return k === 'review'; }).length;
          return { v: a[0], label: a[1], state: !dFix && !dDec ? { cls: 'match', say: 'Done' } : dFix === dSt.length ? { cls: 'differs', say: 'Missing' } : { cls: 'figma', say: 'Review' } }; }
        if (AREA_STATE[a[0]]) return { v: a[0], label: a[1], state: states[AREA_STATE[a[0]]] };
        // Motion carries the same dot as the other areas: something to fix, else matched where it moves.
        // Counted as its table counts them, in the Rules page's words: the rules to fix, else the rules to decide.
        if (a[0] === 'rules') { var nf = compRules.filter(function (r) { return r.status === 'fix'; }).length; return { v: a[0], label: a[1], state: nf ? { cls: 'differs', say: nf + ' to fix' } : { cls: 'figma', say: compRules.length + ' to decide' } }; }
        var f = a[0] === 'motion' ? motionOpen(c) : null;
        if (f && f.todo) return { v: a[0], label: a[1], state: { cls: 'differs', say: f.say } };
        // Green only when something it has matches. When every motion is Not needed (only in the code, nothing to compare)
        // the tab has no dot, so it never says Match over a table that says Not needed (the owner's, 1 December 2026).
        return { v: a[0], label: a[1], state: f && motionIssueRows(c).some(function (r) { return r.st === 'done'; }) ? { cls: 'match', say: 'Match' } : null };
      }))) + '</div></div>' +   // words alone: five tabs need no marks to be told apart (the owner's, 12 December 2026)
      // Playground: the component drawn, its controls, the tokens behind what is drawn and its code.
      '<div class="pg-area" data-area="play">' +
      '<div class="pg-stage"><div class="pg-preview-card' + (isBig(c) ? ' pg-preview-card--tall' : '') + '">' +
      // Three columns (the owner's, 8 December 2026): its properties alone at the left, the stage in the middle with every
      // tool down its left side, its layers, tokens and code at the right; each column as wide as it is dragged.
      // With variants, the column's top is one button, Select variant (the owner's, 8 December 2026): it lists each set
      // of properties already put together, to choose one; All variants side by side beside it; the properties under it.
      (ALL ? '' : '<div class="pg-panel pg-panel--props">' + (variantRows(c).length ? '<div class="pg-vpick"><button type="button" class="cc-select-trigger pg-vpick-btn" aria-haspopup="true" aria-expanded="false"><span class="cc-dd-label">Variant</span><span class="cc-dd-value"></span>' + listMark() + '</button><div class="cc-select-list pg-vlist" role="group" aria-label="Variants" hidden></div></div>' : '') + '<div class="pg-panel-pane" data-pane="props"><div class="pg-props-head"><span>Property</span><span>Value</span></div><div class="pg-controls"></div></div></div>') +
      '<div class="pg-preview-col">' + (ALL ? '' : '<div class="pg-panel-grip pg-panel-grip--props" role="separator" aria-orientation="vertical" aria-label="Properties width" tabindex="0" title="Drag to resize the properties. Double-click to reset."></div>') + '<div class="pg-stage-bar pg-stage-bar--tools" role="toolbar" aria-orientation="vertical" aria-label="Stage tools"><div class="pg-stage-mode pg-stage-size"></div><div class="pg-stage-tools"></div></div>' +
      // What shows only for some components has a corner of its own (the owner's, 8 December 2026): the component's own
      // actions (Play) at the top right, the colour mode at the bottom left.
      '<div class="pg-stage-corner pg-stage-corner--play"><div class="pg-actions"></div></div><div class="pg-stage-corner pg-stage-corner--mode"><div class="pg-stage-mode"></div></div><div class="pg-preview"></div><div class="pg-frame" hidden></div><div class="pg-anatomy" hidden></div>' + (ALL ? '' : '<div class="pg-wsize" hidden><span class="pg-wgrip" data-side="l" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Width, from the left" title="Drag to make it wider or narrower. Double-click to fit"></span><span class="pg-wgrip" data-side="r" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Width" title="Drag to make it wider or narrower. Double-click to fit"></span><button type="button" class="cc-btn cc-btn--s pg-wreset" data-w-reset hidden>Reset width</button></div>') + '<div class="pg-panel-grip" role="separator" aria-orientation="vertical" aria-label="Controls width" tabindex="0" title="Drag to resize the controls. Double-click to reset."></div></div><div class="pg-panel pg-panel--side">' +
        // The column beside the stage holds three things, one at a time, chosen with the page's own icon switch (the owner's,
        // 8 December 2026: the tokens and the code beside the stage, not under it): its properties, the tokens behind what
        // is drawn, and its code.
        (ALL ? '' : '<div class="pg-panel-seg">' + viewSwitchHTML([{ v: 'props', label: 'Properties', mark: 'props' }, { v: 'tokens', label: 'Tokens', mark: 'tokens' }, { v: 'layers', label: 'Layers', mark: 'layers' }, { v: 'code', label: c.api && c.api.tag ? 'Code' : 'HTML', mark: 'code' }], 'What the column shows', PANE, 'data-pane-go') + '</div><div class="pg-pick" hidden></div>') +
        (ALL ? '<div class="pg-panel-pane" data-pane="props"><div class="pg-controls"></div></div>' : '') +
        // Its layers (the owner's, 8 December 2026): the parts as a tree, on and off Inspect; a click picks one in Inspect.
        (ALL ? '' : '<div class="pg-panel-pane" data-pane="layers"' + (PANE === 'layers' ? '' : ' hidden') + '><div class="pg-props-head"><span>Layer</span></div><div class="pg-layers" role="tree" aria-label="Layers"></div></div>') +   // the same head as Properties'
        // The tokens behind what is drawn now, following every change made here. Every token the component has is in Parity.
        '<div class="pg-panel-pane" data-pane="tokens"' + (ALL || PANE === 'tokens' ? '' : ' hidden') + '><div class="pg-inspect"><div class="pg-inspect-head">Tokens</div><table class="pg-tokens"></table></div></div>' +
        // Its code, as a product writes it, with Copy code kept in view at the top.
        '<div class="pg-panel-pane" data-pane="code"' + (ALL || PANE === 'code' ? '' : ' hidden') + '><div class="pg-code"><div class="pg-code-head"><span class="pg-code-title">' + (c.api && c.api.tag ? 'Code' : 'HTML') + '</span>' + '<button type="button" class="cc-btn-link" data-copy>Copy code</button>' + '<span class="cc-hidden-text" role="status"></span></div><pre><code></code></pre></div></div>' +
        '</div></div>' +
        (ALL || !(c.figmaShots || []).length ? '' : '<div class="pg-inspect pg-compare" hidden><div class="pg-inspect-head">Figma beside the code</div><div class="pg-compare-bar">' + segHTML([{ v: 'side', label: 'Side by side' }, { v: 'over', label: 'Over' }], 'Figma beside the code') +
          '<label class="pg-ctl-label pg-compare-amount">How much of Figma shows <input type="range" min="0" max="100" value="50"></label></div><div class="pg-compare-body"></div></div>') +
        '</div>' +
      '</div>' +
      // Variants: only what each option changes, part by part; choosing a variant is the Playground's own list now.
      (ALL || !(c.optionParts && c.optionParts.cells.length) ? '' : '<div class="pg-area" data-area="variants"><div class="pg-footer"><div class="pg-variants"></div></div></div>') +
      // Documentation: the Documentation page's own table, filtered to the rows it has for this component (its page in the
      // intent layer, each decision on it a row, or the page still to write), with the page's filters, each row opening
      // the same panel (DOC_PAGE, 07-second-in-the-list.js, the owner's, 16 November 2026).
      (areaShown('docs') ? '<div class="pg-area" data-area="docs"><div class="pg-footer">' + naInfo(states.doc) +
        (compDocs.length ? '<div class="pg-doc pg-par pg-knowledge" id="' + esc(cid(c.name)) + '-documentation">' + DOC_PAGE.tableHTML(compDocs) + '</div>' : states.doc.say === 'N/A' ? '' : areaInfo('The Documentation page has no row for it.')) +
        '</div></div>' : '') +
      // API: its props (each one the code says must be given marked), the events it sends and its slots, as the code has them.
      // with its Details (its slots and what each takes), how it is built rather than how it is used.
      // Code: how a product brings it in (its import, its file), then its API and its Details.
      (apiHTML(c) || docRows || importHTML(c) || storybookHTML(c) ? '<div class="pg-area" data-area="api"><div class="pg-footer">' + codeImportHTML(c) + apiHTML(c) + storybookHTML(c) +
        (docRows ? '<div class="pg-doc"><h3>Details</h3><dl class="pg-updated">' + docRows + '</dl></div>' : '') + '</div></div>' : '') +
      // Motion: how it moves, as a spec, the code's beside Figma's.
      '<div class="pg-area" data-area="motion"><div class="pg-footer">' + motionHTML(c) + '</div></div>' +
      '<div class="pg-area" data-area="a11y"><div class="pg-footer">' + naInfo(states.acc) + a11yHTML(c) + '</div></div>' +
      (areaShown('parity') ? '<div class="pg-area" data-area="parity"><div class="pg-footer">' + parityHTML(c) + '</div></div>' : '') +
      // Dependencies, the first of Build (the owner's, 12 December 2026): what it is built from, what uses it and how far a
      // change reaches, drawn when first shown (12-c-components-map.js).
      (!ALL && hasLinks(c.name) ? '<div class="pg-area" data-area="deps"></div>' : '') +
      // Parts: what is placed only inside it, then the system's other components it is made with, under Also uses (the
      // owner's, 12 December 2026: one area for what it is made of, Built with's tiles kept as they were).
      ((c.parts || []).length || hasBuilt(c) ? '<div class="pg-area" data-area="parts"><div class="pg-footer"><div class="pg-doc">' + ((c.parts || []).length ? partsHTML(c) : '') + (hasBuilt(c) ? '<h3 class="pg-usedin-title">Also uses</h3>' + builtWithHTML(c) : '') + '</div></div></div>' : '') +
      // Adoption's Products: the Products page's own view of the products that use it (productsView, filled when first
      // shown), else where it was looked for.
      (areaShown('used') ? '<div class="pg-area" data-area="used">' + (usedProducts(c).length ? '' : '<div class="pg-footer"><div class="pg-doc">' + usedInHTML(c) + '</div></div>') + '</div>' : '') +
      // Adoption's Prototypes, as the menu's (the owner's, 13 December 2026): the prototypes from Figma built with it.
      (usedScreensHTML(c) ? '<div class="pg-area" data-area="protos"><div class="pg-footer"><div class="pg-doc">' + usedScreensHTML(c) + '</div></div></div>' : '') +
      // Rules: the Rules page's own table, filtered to the rules that change this component, on either side, to fix or
      // to decide (RULES_PAGE, 07-second-in-the-list.js), with the page's filters and sorting, each row opening the same
      // panel (the owner's, 16 November 2026). No line above the table: each rule's own panel has See in Figma.
      (compRules.length ? '<div class="pg-area" data-area="rules"><div class="pg-footer"><div class="pg-doc pg-par" id="' + esc(cid(c.name)) + '-rules">' + RULES_PAGE.tableHTML(compRules) + '</div></div></div>' : '') +
      // Requests: the Requests page's own table, filtered to what teams ask for that names it, with the page's chips, each
      // row opening the same panel (REQ_PAGE, 07-second-in-the-list.js).
      (compReq.length ? '<div class="pg-area" data-area="requests"><div class="pg-footer"><div class="pg-doc pg-par">' + REQ_PAGE.tableHTML(compReq) + '</div></div></div>' : '') +
      '<div class="pg-area" data-area="log"><div class="pg-footer"><div class="pg-doc"></div></div></div>';
    // Its Rules, Documentation, Requests and Activity areas: the pages' own tables, wired as the pages wire them.
    if (compRules.length) RULES_PAGE.wire(sec.querySelector('.pg-area[data-area="rules"] .pg-doc'), compRules);
    if (compDocs.length) DOC_PAGE.wire(sec.querySelector('.pg-area[data-area="docs"] .pg-doc'), compDocs);
    if (compReq.length) REQ_PAGE.wire(sec.querySelector('.pg-area[data-area="requests"] .pg-doc'), compReq);
    fillHistoryArea(sec, c);
    var preview = sec.querySelector('.pg-preview'), controlsEl = sec.querySelector('.pg-controls'), frame = sec.querySelector('.pg-frame');
    // The names as wide as the longest of them (the owner's, 8 December 2026), never more than three fifths of the column
    // (the CSS caps it): the properties' and the tokens' alike, the values starting right after them, read again whenever
    // the rows are drawn anew.
    (function () {
      var props = controlsEl && controlsEl.closest('.pg-panel--props .pg-panel-pane'), toks = sec.querySelector('.pg-panel--side .pg-panel-pane[data-pane="tokens"]');
      var queued = false, r = document.createRange();
      var textW = function (l) { r.selectNodeContents(l); return r.getBoundingClientRect().width; };
      var fitNames = function () {
        queued = false;
        if (props && props.offsetParent) {
          var most = 0;
          Array.prototype.forEach.call(props.querySelectorAll('.pg-props-head > span:first-child, .pg-controls > .pg-ctl > .pg-ctl-label'), function (l) { var why = l.querySelector('.cc-mx-why'); most = Math.max(most, why ? why.getBoundingClientRect().width : textW(l)); });   // beside its "i", never with the words of its bubble
          if (most) props.style.setProperty('--pg-name-fit', Math.ceil(most) + 'px');
        }
        // The tokens' first column: its words and the cell's own room on both sides.
        if (toks && toks.offsetParent) {
          var cell = 0;
          Array.prototype.forEach.call(toks.querySelectorAll('.pg-tokens tr > :first-child'), function (td) { var cs = getComputedStyle(td), inner = td.querySelector('button') || td; cell = Math.max(cell, textW(inner) + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (inner !== td ? (parseFloat(getComputedStyle(inner).paddingLeft) || 0) + (parseFloat(getComputedStyle(inner).paddingRight) || 0) : 0)); });
          if (cell) toks.style.setProperty('--pg-name-fit', Math.ceil(cell) + 'px');
        }
      };
      var soon = function () { if (!queued) { queued = true; requestAnimationFrame(fitNames); } };
      if (controlsEl) new MutationObserver(soon).observe(controlsEl, { childList: true });
      if (toks) new MutationObserver(soon).observe(toks, { childList: true, subtree: true });
      Array.prototype.forEach.call(sec.querySelectorAll('[data-pane-go]'), function (b) { b.addEventListener('click', soon); });
      sec.addEventListener('pg:shown', soon);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
      soon();
    })();
    // The team's own story, when the project has a Storybook (DATA.storybook, published beside the page): the Playground
    // draws the component live, as the story does, with its own script running (a disclosure opens, a menu drops down).
    // A copy of its markup runs nothing, so a component that needs its script never answered a click. One frame, loaded
    // once: each control sets the story's args through Storybook's own channel, so nothing reloads and nothing flickers.
    // The copy stays underneath, unseen, for what reads markup (its tokens, its code, the variants, the checks).
    var STORY = !ALL && storyCanRun(DATA.storybook && DATA.storybook.base, location.href) && (c.stories || []).length ? { base: DATA.storybook.base, id: c.stories[0].id } : null;
    var storyBox = null, storyIfr = null, storySent = null, storyH = 0, storyGrew = 0, storyReady = false;
    // A Storybook the team hosts at another address (storybook.url): its page cannot be read from here, so the story is
    // reached through Storybook's own channel, the messages its manager and its preview send each other, which a built
    // Storybook takes from any address. Its args and argTypes come back once it is prepared (storyPrepared), and each
    // render is said (storyRendered). FAR: { origin, id, story } once prepared.
    var FAR = null;
    if (STORY) try { var so = new URL(STORY.base, location.href).origin; if (so !== location.origin) FAR = { origin: so, id: null, story: null }; } catch (e) { /* a base the page cannot read: as its own */ }
    if (STORY) {
      storyBox = document.createElement('div'); storyBox.className = 'pg-story';
      // Loaded once its Playground is in view, not with the page: a system of a hundred components is a hundred stories.
      storyBox.innerHTML = '<iframe class="pg-story-frame" loading="lazy" title="' + esc(c.name + ', as its story draws it') + '" src="' + esc(STORY.base + 'iframe.html?id=' + encodeURIComponent(STORY.id) + '&viewMode=story') + '"></iframe>';
      preview.parentNode.insertBefore(storyBox, preview.nextSibling);
      preview.classList.add('pg-preview--model');
      storyIfr = storyBox.firstElementChild;
      // Scrolled while inspected (zoomed past its stage): its marks follow it, cut at the stage again.
      var storyScrollQ = false;
      storyBox.addEventListener('scroll', function () { if (!inspecting || storyScrollQ) return; storyScrollQ = true; requestAnimationFrame(function () { storyScrollQ = false; drawAnatomy(); }); }, { passive: true });
      storyIfr.addEventListener('load', function () { if (!FAR) storyWhenDrawn(0); });
      if (FAR) onG(window, 'message', function (e) {
        if (!storyIfr || e.source !== storyIfr.contentWindow) return;
        var m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
        var ev = m && m.key === 'storybook-channel' && m.event, a = ev && (ev.args || [])[0];
        if (!ev) return;
        if (ev.type === 'storyPrepared' && a) { FAR.id = a.id; FAR.story = { argTypes: a.argTypes || {}, initialArgs: a.initialArgs || {} }; storyReady = true; storySent = null; storySync(); }
        else if (ev.type === 'storyRendered') { storySize(); if (!storyIfr.classList.contains('is-drawn')) setTimeout(function () { storySize(); storyIfr.classList.add('is-drawn'); }, 60); }
      });
      // Sized again when its stage is shown or resized: a frame on a page not shown has nothing laid out to measure.
      if (window.ResizeObserver) new ResizeObserver(function () { storySize(); }).observe(storyBox);
    }
    // Storybook's preview, once it has drawn the story, else null (its page not there yet, or another origin).
    function storyPreview() { try { var w = storyIfr && storyIfr.contentWindow, P = w && w.__STORYBOOK_PREVIEW__; return P && P.currentRender && P.currentRender.story && P.channel ? P : null; } catch (e) { return null; } }
    // What the story drew of the component itself, inside whatever its decorators wrap it in (a theme provider, a
    // padded box): the element most like the Playground's own copy of it, by its tag, its attributes, its classes and a
    // class that names it (a CSS module's hashed name still carries it), the outermost of equals. With nothing alike,
    // the first element that is more than a wrapper round one other.
    function storyRoot() {
      var r; try { var d = storyIfr.contentDocument; r = d && (d.querySelector('#storybook-root') || d.querySelector('#root')); } catch (e) { return null; }
      if (!r || !r.firstElementChild) return null;
      var model = preview.firstElementChild, best = null, bestScore = 0, word = squashKey(c.name);
      if (model) Array.prototype.forEach.call(r.querySelectorAll('*'), function (el) {
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return;
        var sc = el.tagName === model.tagName ? 3 : 0;
        Array.prototype.forEach.call(model.attributes, function (a) { if (!/^(class|style|id)$/.test(a.name) && el.getAttribute(a.name) === a.value) sc += 2; });
        Array.prototype.forEach.call(model.classList, function (k) { if (el.classList.contains(k)) sc += 2; });
        if (word && Array.prototype.some.call(el.classList, function (k) { return squashKey(k).indexOf(word) >= 0; })) sc += 2;
        if (sc > bestScore) { best = el; bestScore = sc; }
      });
      if (best && bestScore > 3) return best;
      var el = r.firstElementChild;
      while (el.children.length === 1 && !Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); })) el = el.firstElementChild;
      return el;
    }
    function storyWhenDrawn(n) {
      var P = storyPreview();
      if (!P) { if (n < 600) setTimeout(function () { storyWhenDrawn(n + 1); }, 50); return; }
      var d = storyIfr.contentDocument;
      // As tall as what it draws, laid out as Storybook lays the story out (padded, centred or full width), but never a
      // screen high: a centred story fills its window, which a frame sized to its page would follow up for ever.
      if (!d.getElementById('cc-story-fit')) {
        var st = d.createElement('style'); st.id = 'cc-story-fit';
        st.textContent = 'html,body{height:auto!important;min-height:0!important;overflow:hidden!important;background:transparent!important}.sb-main-centered,.sb-main-centered #storybook-root,#storybook-root,#root{min-height:0!important;height:auto!important}';
        d.head.appendChild(st);
      }
      // Seen only once its story is drawn and sized: Storybook's own loading screen never shows in the stage, and the
      // stage takes its height once, never the loading screen's and then the story's.
      storyReady = true;
      P.channel.on('storyRendered', function () { storySize(); storyAgain(); if (inspecting) requestAnimationFrame(drawAnatomy); });
      try { new storyIfr.contentWindow.ResizeObserver(function () { storySize(); }).observe(d.body); } catch (e) { /* sized on each render */ }
      storySent = null; storySync(); storySize();
      var shown = function (n) { storySize(); if (n) { requestAnimationFrame(function () { shown(n - 1); }); return; } storyIfr.classList.add('is-drawn'); storyAgain(); };
      setTimeout(function () { shown(2); }, 60);
    }
    // Read again once what opens or closes in it has: a story set another way does not always say it was drawn.
    function storyAgain() { [400, 1500].forEach(function (ms) { setTimeout(function () { storySize(); sayBare(); }, ms); }); }
    // How tall a screen the parts laid over it need: none when the story has no such part showing.
    function overScreen(d) {
      var r = d.querySelector('#storybook-root') || d.querySelector('#root'), need = 0;
      if (r) deepAll(r).forEach(function (n) {
        if (d.defaultView.getComputedStyle(n).position !== 'fixed' || (n.checkVisibility && !n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) return;
        var b = n.getBoundingClientRect(); if (b.width <= 2 || b.height <= 2) return;
        need = Math.max(need, 480, n.scrollHeight);
      });
      return need;
    }
    // Sized to its page, never by a pixel back and forth, and never growing for ever: a component as tall as its window
    // (100vh) grows its page with its frame, so it stops at six steps up in a row.
    function storySize() {
      // Another address: its page cannot be measured, so the frame takes the height of the copy underneath, drawn with the
      // same props, and Storybook's own padding round it.
      if (FAR) {
        var m = preview.firstElementChild, fh = m ? Math.ceil(m.getBoundingClientRect().height) + 32 : 0;
        if (!storyReady || !fh || !storyIfr.offsetParent || Math.abs(fh - storyH) <= 1) return;
        storyH = fh; storyIfr.style.height = fh + 'px'; return;
      }
      var d; try { d = storyIfr.contentDocument; } catch (e) { return; }
      if (!storyReady || !d || !d.body) return;   // the loading screen is never measured
      // Its body's own height: the page's scroll height is never less than the frame, so it could grow but never shrink.
      var h = Math.ceil(d.body.getBoundingClientRect().height);
      // One laid over the screen (a modal, a drawer) adds nothing to its page's height and takes the frame's for its own:
      // it is given a screen to lie over, as tall as what it holds.
      var over = overScreen(d); if (over) h = Math.max(h, over);
      // A frame on a page not shown (another component's, or an area not open) has nothing laid out: sized once it shows.
      if (!h || !storyIfr.offsetParent || Math.abs(h - storyH) <= 1) return;
      storyGrew = h > storyH ? storyGrew + 1 : 0;
      if (storyGrew > 6) return;
      storyH = h; storyIfr.style.height = h + 'px';
    }
    // The story's args for the props as the Playground sets them: each prop under the arg of its name (isDisabled is
    // Disabled), an option spelled as the story's own options spell it (danger for Danger), a variant option that is an
    // arg of its own set on or off (State=Disabled is disabled), and the Playground's modes on its page.
    function storyArgs(story) {
      var types = story.argTypes || {}, given = story.initialArgs || {}, names = Object.keys(types).concat(Object.keys(given).filter(function (n) { return !(n in types); }));
      var named = function (label) { return names.filter(function (n) { return squashKey(n) === squashKey(label) || squashKey(n.replace(/^is(?=[A-Z])/, '')) === squashKey(label); })[0]; };
      var isFlag = function (n) { var t = types[n] || {}; return typeof given[n] === 'boolean' || (t.type && (t.type.name || t.type) === 'boolean') || (t.control && (t.control.type || t.control) === 'boolean'); };
      var out = {};
      props.forEach(function (p) {
        var v = state[p.label], arg = named(p.label);
        if (!arg) {
          if (p.type === 'VARIANT') (p.options || []).forEach(function (o) { var a = named(o.label); if (a && isFlag(a)) out[a] = o.label === v; });
          return;
        }
        // Not set: the story draws it without the option, as the code beside writes it.
        if (v === '' && (p.type === 'VARIANT' || p.sample)) { out[arg] = undefined; return; }
        if (p.type === 'BOOLEAN' || isFlag(arg)) out[arg] = p.type === 'BOOLEAN' ? !!v : /^(true|yes|on)$/i.test(String(v));
        else if (p.type === 'VARIANT') { var t = types[arg] || {}, opts = t.options || (t.control && t.control.options) || []; var hit = opts.filter(function (o) { return squashKey(o) === squashKey(v); })[0]; out[arg] = hit !== undefined ? hit : v; }
        else if (p.type === 'TEXT') out[arg] = v == null ? '' : String(v);
      });
      return out;
    }
    function storySync() {
      if (FAR) {
        // Its modes are its own page's to set: only its args are sent.
        if (!FAR.story) return;
        var fa = storyArgs(FAR.story), fk = JSON.stringify(fa);
        if (fk === storySent) { storySize(); return; }
        storySent = fk;
        storyIfr.contentWindow.postMessage(JSON.stringify({ key: 'storybook-channel', event: { type: 'updateStoryArgs', args: [{ storyId: FAR.id, updatedArgs: fa }] } }), FAR.origin);
        return;
      }
      var P = storyPreview(); if (!P) return;
      var w = storyIfr.contentWindow, de = w.document.documentElement;
      AXES.forEach(function (a) {
        if (a.classes) a.values.forEach(function (v) { if (v.value) de.classList.toggle(v.value, preview.classList.contains(v.value)); });
        else if (preview.hasAttribute(a.attr)) de.setAttribute(a.attr, preview.getAttribute(a.attr)); else de.removeAttribute(a.attr);
      });
      var args = storyArgs(P.currentRender.story), key = JSON.stringify(args);
      if (key === storySent) { storySize(); return; }
      storySent = key;
      P.channel.emit('updateStoryArgs', { storyId: P.currentRender.id, updatedArgs: args }); storyAgain();
    }
    // A component taller than the stage: the room above and below it shrinks first (to the stage's least), then the stage
    // grows to it, so it always shows whole and centred, never cut at the bottom with the room left at the top.
    (function () {
      var box = preview && preview.closest('.pg-preview-card'), col = preview && preview.closest('.pg-preview-col'); if (!box || !col) return;
      var watched = null, ro = window.ResizeObserver ? new ResizeObserver(function () { fit(); }) : null;
      var fit = function () {
        if (STORY) return;   // its story's frame is sized to what it draws
        var kids = Array.prototype.filter.call(preview.children, function (k) { return k.offsetHeight; }); if (!kids.length) return;
        box.style.removeProperty('--pg-stage-room'); box.classList.remove('pg-preview-card--fit');
        var top = Infinity, bottom = -Infinity; kids.forEach(function (k) { var r = k.getBoundingClientRect(); top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); });
        var content = bottom - top, room = parseFloat(getComputedStyle(box).getPropertyValue('--pg-stage-room')) || 0, xl = getComputedStyle(document.documentElement).getPropertyValue('--cc-space-xl').trim(), least = (parseFloat(xl) * (/rem$/.test(xl) ? 16 : 1)) || 24;
        var avail = (parseFloat(getComputedStyle(col).maxHeight) || Infinity) - (col.offsetHeight - preview.offsetHeight);
        if (content + 2 * room <= avail) return;
        var r2 = Math.floor((avail - content) / 2);
        if (r2 >= least) box.style.setProperty('--pg-stage-room', r2 + 'px');
        else { box.style.setProperty('--pg-stage-room', least + 'px'); box.classList.add('pg-preview-card--fit'); }
      };
      var watch = function () { var k = preview.firstElementChild; if (ro && k !== watched) { if (watched) ro.unobserve(watched); if (k) ro.observe(k); watched = k; } fit(); };
      if (window.MutationObserver) new MutationObserver(watch).observe(preview, { childList: true });
      watch();
    })();
    // Its Used in: the Showroom's screens built with it, each the Showroom's own card, drawn to its width once shown.
    if (SHOWROOM_CARD) Array.prototype.forEach.call(sec.querySelectorAll('.pg-usedin-screens'), function (box) {
      box.dataset.screens.split(' ').forEach(function (k) {
        var s = (DATA.showroom || []).filter(function (x) { return x.key === k; })[0]; if (!s) return;
        var card = SHOWROOM_CARD(s); box.appendChild(card);
        var th = card.querySelector('.cc-thumb');
        if (card._fit && th && typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { card._fit(); }).observe(th);
      });
    });
    // The component at a chosen width: a frame of that width holding the page's own stylesheets, the icon sheet and the
    // component as drawn now, so the system's media queries apply; scaled down to fit the room, never up. It is live
    // too: the system's scripts run in it and it can be used, by mouse or keyboard.
    // What a box holds as markup, each shadow root written with it: a component that draws in its own was an empty tag in the frame.
    function wholeHTML(box) {
      var roots = [], find = function (r) { Array.prototype.forEach.call(r.querySelectorAll('*'), function (n) { if (n.shadowRoot) { roots.push(n.shadowRoot); find(n.shadowRoot); } }); };
      find(box);
      return roots.length && box.getHTML ? box.getHTML({ shadowRoots: roots }) : Array.prototype.map.call(box.children, function (n) { return n.outerHTML; }).join('');
    }
    var frameFit = null;   // the frame drawn now, sized again to its width (a handle dragged)
    function renderFrame() {
      frameFit = null;
      if (!frame || probing || checking || drawingVariants) return;
      // Inspecting: the anatomy stands in for both, drawn at the Width chosen.
      // A story at another address cannot be read: Inspect reads the copy, drawn with the same props, in its place.
      if (storyBox) storyBox.hidden = !!(FAR && inspecting);
      if (inspecting) { frame.hidden = true; frame.innerHTML = ''; preview.hidden = true; requestAnimationFrame(drawAnatomy); return; }
      // A story at the Width chosen: its own frame that wide, its media queries applying, never written again.
      if (STORY) { frame.hidden = true; frame.innerHTML = ''; preview.hidden = false; var sw = widthNow(); storyIfr.style.width = sw ? sw[2] + 'px' : '100%'; storySize(); return; }
      if (WIDTH === 'fit' || ALL) { frame.hidden = true; frame.innerHTML = ''; preview.hidden = false; return; }
      var w = widthNow();
      preview.hidden = true; frame.hidden = false;
      var head = Array.prototype.map.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { return n.outerHTML; }).join('');
      var attrs = function (el, only) { return Array.prototype.filter.call(el.attributes, function (a) { return !only || only.test(a.name); }).map(function (a) { return ' ' + a.name + '="' + esc(a.value) + '"'; }).join(''); };
      var sheet = document.querySelector('body > svg');
      // The frame's page in the stage's own mode (its data-color, the page's scheme to match), never the page's.
      var own = {}; Array.prototype.forEach.call(preview.attributes, function (x) { if (/^data-/.test(x.name)) own[x.name] = x.value; });
      var pcs = getComputedStyle(preview).colorScheme; if (/^(light|dark)$/.test(pcs)) own['data-cc-scheme'] = pcs;
      var rootAttrs = Array.prototype.filter.call(document.documentElement.attributes, function (x) { return !(x.name in own); }).map(function (x) { return ' ' + x.name + '="' + esc(x.value) + '"'; }).join('') + Object.keys(own).map(function (k) { return ' ' + k + '="' + esc(own[k]) + '"'; }).join('');
      var html = '<!doctype html><html' + rootAttrs + '><head><meta charset="utf-8">' + head + '</head><body style="margin:0;padding:0">' + (sheet ? sheet.outerHTML : '') +
        '<div class="pg-frame-stage"' + attrs(preview, /^data-/) + '>' + wholeHTML(preview) + '</div>' +
        // The system's own scripts run in the frame too, so it works there as in a product (a selection moves, an overlay opens).
        Array.prototype.map.call(document.querySelectorAll('script[data-system-script]'), function (n) { return n.outerHTML; }).join('') + '</body></html>';
      frame.innerHTML = '<div class="pg-frame-device"><div class="pg-frame-label">' + esc(w[1] + ' · ' + w[2] + 'px wide') + '</div><div class="pg-frame-box"><iframe title="' + esc(c.name + ' at ' + w[2] + ' pixels wide') + '"></iframe></div></div>';
      var box = frame.querySelector('.pg-frame-box'), ifr = frame.querySelector('iframe');
      ifr.style.width = w[2] + 'px';
      // Written in at once (a font stylesheet the page links can keep a load waiting), then sized to what it holds,
      // again whenever that or the room changes (a font arriving, the window resized).
      // A component opened with a width already chosen is drawn before its page is on screen: the frame then has no
      // document yet, so it is drawn on the next frame, once the page is placed.
      var d = ifr.contentDocument;
      if (!d) { if (!frame.isConnected) requestAnimationFrame(function () { if (frame.isConnected) renderFrame(); }); return; }
      d.open(); d.write(html); d.close(); attachShadows(d.body);
      var st = d.querySelector('.pg-frame-stage');
      // The frame's page see-through: the stage and its checks behind the component, as at Fit.
      [d.documentElement, d.body].forEach(function (n) { if (n) n.style.setProperty('background', 'transparent', 'important'); });
      // Drawn again at a width, it stands as it was, never playing its entry again (as the live preview does): a modal
      // sliding in moved under the handles at the first grab (the owner's, 8 December 2026).
      if (!playNext && st && st.getAnimations) st.getAnimations({ subtree: true }).forEach(function (an) { var tm = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null; if (tm && isFinite(tm.endTime)) an.finish(); });
      selectionMoves(st);   // a click moves a selection here too, as in the live preview
      function fit() {
        // Measured in a window of one height: one as tall as its window (a dialog's overlay) grew with each measure, without end.
        ifr.style.height = Math.min(window.innerHeight, 900) + 'px';
        var h = Math.max(1, Math.ceil(st.getBoundingClientRect().height))   /* its own height, so what it holds sits where the live preview put it */, fcs = getComputedStyle(frame);
        var room = (frame.clientWidth - parseFloat(fcs.paddingLeft) - parseFloat(fcs.paddingRight)) / anatZoom, k = Math.min(1, (room > 0 ? room : w[2]) / w[2]);
        ifr.style.height = h + 'px'; ifr.style.transform = 'scale(' + k + ')'; box.style.width = w[2] * k + 'px'; box.style.height = h * k + 'px';
        placeW();   // the width handles at the frame's edges as drawn
      }
      fit(); frameFit = fit;
      // What the frame holds is watched from inside it (an observer sees only its own document), so a font or a
      // stylesheet arriving there sizes the frame again: a mode changed never leaves it at an earlier height.
      var inner = ifr.contentWindow && ifr.contentWindow.ResizeObserver;
      if (inner) new inner(fit).observe(st);
      if (window.ResizeObserver) new ResizeObserver(fit).observe(frame);
      ifr.addEventListener('load', fit);
    }
    // The stage one height whatever its props show, so a change never moves the page under the pointer: when it opens, as
    // tall as the component and its props need (up to most of the window), then fixed. Its bottom edge dragged (or its
    // handle moved with the arrow keys) makes it taller or shorter, that height kept for this component (the owner's,
    // 1 December 2026).
    (function () {
      var card = sec.querySelector('.pg-preview-card'); if (!card || card.querySelector('.pg-stage-grip')) return;
      // TALL: the most of the window the stage takes, dragged or as it opens.
      var KEY = 'cc-stage-h:' + location.pathname + ':' + c.name, MIN = 200, TALL = 0.9, want = 0;
      // Where the props stand under the stage (a phone, a narrow window), the stage leaves their tabs in sight at the
      // window's foot, dragged or not, so what is under it is always seen and reached (the owner's, 26 December 2026).
      var under = function () { var seg = card.querySelector('.pg-panel-seg'), col = card.querySelector('.pg-preview-col'); if (!seg || !col || !seg.offsetParent) return 0; var s = seg.getBoundingClientRect(); return s.top >= col.getBoundingClientRect().bottom - 1 ? s.height : 0; };
      var max = function () { var u = under(); return Math.max(MIN, Math.round(u ? window.innerHeight - (card.getBoundingClientRect().top + (window.scrollY || 0)) - u : window.innerHeight * TALL)); };
      var grip = document.createElement('div'); grip.className = 'pg-stage-grip'; grip.tabIndex = 0;
      grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'horizontal'); grip.setAttribute('aria-label', 'Preview height'); grip.setAttribute('aria-valuemin', String(MIN));
      card.appendChild(grip);
      var set = function (h, keep) { want = h; h = Math.max(MIN, Math.min(max(), Math.round(h))); card.style.setProperty('--pg-stage-h', h + 'px'); grip.setAttribute('aria-valuenow', String(h)); if (keep) { try { localStorage.setItem(KEY, String(h)); } catch (e) {} } };
      // What the stage and the panel need, whatever height they have now: their bars as they are, the part that grows by
      // what it holds.
      var need = function () {
        var col = card.querySelector('.pg-preview-col'), panel = card.querySelector('.pg-panel--side'), h = 0;
        if (col) Array.prototype.forEach.call(col.children, function (k) { if (k.hidden || !k.offsetParent || k.classList.contains('pg-panel-grip')) return; h += /\bpg-(preview|frame|anatomy)\b/.test(k.className) ? k.scrollHeight : k.offsetHeight; });
        return Math.min(Math.max(h, panel ? panel.scrollHeight : 0), max());
      };
      // With nothing under it (its tokens and code are in its column), it opens down to the window's bottom edge, its
      // column scrolling inside it, never the page: the page's own room under it is taken off too, so a window tall
      // enough never scrolls (the owner's, 8 December 2026).
      var room = function () { var top = card.getBoundingClientRect().top + (window.scrollY || 0); return top > 0 && top < window.innerHeight ? window.innerHeight - top : 0; };
      var saved = null; try { saved = parseFloat(localStorage.getItem(KEY)); } catch (e) {}
      if (saved) set(saved);
      else { var fit = function () { if (!card.dataset.sized && card.offsetParent) { var r = room(); if (r >= MIN) sec.classList.add('pg-to-edge'); set(r >= MIN ? r : need()); if (r >= MIN) { var over = document.scrollingElement.scrollHeight - window.innerHeight, now = +grip.getAttribute('aria-valuenow'); if (over > 0 && now - over >= MIN) set(now - over); } card.dataset.sized = '1'; } };
        // Sized at its first layout, before it is painted, never drawn at a default height first and then jumping to its
        // own as the page opens (the owner's, 8 December 2026).
        if (window.ResizeObserver) { var firstFit = new ResizeObserver(function () { fit(); if (card.dataset.sized) firstFit.disconnect(); }); firstFit.observe(card); }
        setTimeout(fit, 1200); }
      // What is over the stage or the window itself changes size: held to the room there is now, the height asked for kept.
      var again = function () { if (want && card.isConnected && card.offsetParent) set(want); };
      window.addEventListener('resize', again); offs.push(function () { window.removeEventListener('resize', again); }); if (window.ResizeObserver) new ResizeObserver(again).observe(sec.querySelector('.pg-head') || card); setTimeout(again, 1300);
      grip.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add('is-dragging'); document.documentElement.classList.add('cc-stage-dragging');
        var y0 = e.clientY, h0 = card.getBoundingClientRect().height;
        var move = function (ev) { set(h0 + ev.clientY - y0); };
        var up = function () { grip.classList.remove('is-dragging'); document.documentElement.classList.remove('cc-stage-dragging'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); set(card.getBoundingClientRect().height, true); };
        grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('keydown', function (e) { var d = e.key === 'ArrowDown' ? 24 : e.key === 'ArrowUp' ? -24 : 0; if (!d) return; e.preventDefault(); set(card.getBoundingClientRect().height + d, true); });
    })();
    var compareBtn = null, compareOn = false;
    // The size chosen on the stage (SM, LG) draws a component the system lays out by the window's width in a window that
    // wide, as a product shows it there: at the stage's own width its desktop layout was squeezed into a phone's room. One
    // no width query reaches stays live. A width the person set (dragged, or in the address) is theirs, and a size the page
    // opens at is left alone in a window narrower than it (the owner's, 25 December 2026).
    var sizeChosen = false, sizeAxis = ALL ? null : AXES.find(function (a) { return a.scoped && a.attr === 'data-size'; });
    function followSize() {
      if (!sizeAxis || STORY || probing || checking || drawingVariants || WIDTH !== 'fit' && WIDTH !== SIZE_W) return;
      var w = compareOn ? null : sizeWidth(sizeAxis, SGModes.effective(sizeAxis, preview));
      var want = w && (sizeChosen || w[2] <= window.innerWidth) && answersWidth(preview.children) ? w[0] : 'fit', was = WIDTH;
      WIDTH = want; SIZE_W = want === 'fit' ? null : want;
      if (want === 'fit' && was !== 'fit') renderFrame();
      if (want !== was && typeof wSay === 'function') wSay();
    }
    function showWidth(v) {
      WIDTH = v; if (v === 'fit') followSize(); writeLink();
      if (v !== 'fit' && compareOn) { compareOn = false; if (compareBtn) compareBtn.setAttribute('aria-pressed', 'false'); }
      if (wFly) wFly._set(v);
      renderFrame(); if (typeof wSay === 'function') { wSay(); placeW(); }
    }
    // The system's breakpoints in the stage's tools, for one whose tokens have no mode a breakpoint (whose own switch is
    // drawn there otherwise): each draws the component in a frame that wide, where the system's media queries apply.
    var wFly = null, wFlyAt = sec.querySelector('.pg-stage-size');
    if (!ALL && wFlyAt && (DATA.widths || []).length && !AXES.some(function (a) { return a.scoped && a.attr === 'data-size'; })) {
      wFly = toolFlyout('Breakpoint', WIDTHS.map(function (w) { return { v: w[0], label: w[1], mark: markOf(null, w[1]), note: w[2] ? w[2] + 'px' : '' }; }).concat([{ v: 'custom', label: 'Custom', mark: RESIZE_SVG, off: 'Resize sets it' }]), WIDTH, function (v) { showWidth(v); });
      wFlyAt.appendChild(wFly);
    }
    // Width on the component itself (the owner's, 8 December 2026): a handle on each side of what is drawn, dragged to
    // make it wider or narrower about its middle, its width in pixels in the chip under it, the named widths (Fit, and
    // each breakpoint) in the chip's list. A drag near a named width lands on it.
    var wBox = sec.querySelector('.pg-wsize'), wCol = sec.querySelector('.pg-preview-col');
    // The width is changed only with the handles, shown by the dock's Resize (the owner's, 8 December 2026: never always
    // there); once changed, Reset width under it, and nothing else, puts it back to Fit.
    var wReset = wBox && wBox.querySelector('[data-w-reset]'), resizing = false, resizeBtn = null;
    function wSay() {
      var now = widthNow();
      if (wReset) { wReset.hidden = WIDTH === 'fit' || WIDTH === SIZE_W; wReset.title = now ? 'Now ' + now[2] + 'px: back to Fit' : 'Back to Fit'; }
      if (wBox) wBox.classList.toggle('pg-wsize--on', resizing);
      Array.prototype.forEach.call(wBox ? wBox.querySelectorAll('.pg-wgrip') : [], function (g) { g.hidden = !resizing; if (now) g.setAttribute('aria-valuenow', now[2]); else g.removeAttribute('aria-valuenow'); });
    }
    // Inspecting, the handles sit on the anatomy, drawn at the width they set (the owner's, 8 December 2026: Resize and
    // Inspect work together).
    function wTarget() { if (inspecting) return (anatBox && !anatBox.hidden && anatBox.querySelector('.pg-anat-stage')) || null; if (STORY) return storyIfr;   /* its story's own frame, which the width sizes */ var fb = !frame.hidden && frame.querySelector('.pg-frame-box'); return fb || (!preview.hidden && preview.firstElementChild) || null; }
    // What an element draws: its own box when it paints one (a fill, a border, a shadow, a control, a picture) or holds
    // words over several lines, else the room what is inside it takes. A component whose parts have a width of their own
    // (two date fields side by side) stands in a box as wide as the stage and paints none of it: the handles stood at
    // the stage's sides, far from it, and a drag did nothing until it reached the component.
    // What an element draws in its place: a web component its shadow root, a slot what is put in it (its own content when
    // nothing is), and what has no box of its own (display: contents, as a slot) what it holds.
    function drawnNodes(el) {
      var win = el.ownerDocument.defaultView, out = [];
      var put = el.tagName === 'SLOT' && el.assignedNodes ? el.assignedNodes() : [];
      Array.prototype.forEach.call(put.length ? put : el.shadowRoot ? el.shadowRoot.childNodes : el.childNodes, function (n) {
        if (n.nodeType === 1 && win.getComputedStyle(n).display === 'contents') out = out.concat(drawnNodes(n)); else out.push(n);
      });
      return out;
    }
    function drawnRect(el) {
      var box = el.getBoundingClientRect(), win = el.ownerDocument.defaultView, cs = win && win.getComputedStyle(el);
      if (!cs || !box.width || !box.height) return box;
      var clear = function (c) { return !c || c === 'transparent' || /[,/] *0(\.0+)?\)$/.test(c) && /rgba|\//.test(c); };
      var edge = ['Top', 'Right', 'Bottom', 'Left'].some(function (s) { return parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' && !clear(cs['border' + s + 'Color']); });
      if (edge || !clear(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || /^(input|select|textarea|button|img|svg|canvas|video|iframe|hr|table)$/i.test(el.tagName)) return box;
      var rs = [], out = [], lines = false;
      drawnNodes(el).forEach(function (n) {
        if (n.nodeType === 3 && n.nodeValue.trim()) { var g = el.ownerDocument.createRange(); g.selectNodeContents(n); var ls = g.getClientRects(); if (ls.length > 1) lines = true; if (ls.length) rs.push(g.getBoundingClientRect()); return; }
        if (n.nodeType !== 1) return;
        var ncs = win.getComputedStyle(n), r = n.getBoundingClientRect();
        if ((r.width <= 1 || r.height <= 1 && !n.children.length) || ncs.visibility === 'hidden' || ncs.display === 'none') return;
        (/absolute|fixed/.test(ncs.position) ? out : rs).push(drawnRect(n));
      });
      rs = (rs.filter(Boolean).length ? rs : out).filter(Boolean);
      if (lines || !rs.length) return box;
      var l = Math.min.apply(null, rs.map(function (q) { return q.left; })), rt = Math.max.apply(null, rs.map(function (q) { return q.right; })), tp = Math.min.apply(null, rs.map(function (q) { return q.top; })), bt = Math.max.apply(null, rs.map(function (q) { return q.bottom; }));
      return { left: l, right: rt, top: tp, bottom: bt, width: rt - l, height: bt - tp };
    }
    // Where the handles go: on the component as drawn, in the width's frame too (what it holds, never the frame's edge),
    // so a grab never moves them (the owner's, 8 December 2026).
    function wRect(t) {
      if (!t) return null;
      if (t === storyIfr) return t.getBoundingClientRect();
      var ifr = t.classList && t.classList.contains('pg-frame-box') && t.querySelector('iframe'), d = ifr && ifr.contentDocument;
      var kids = d ? Array.prototype.slice.call(d.querySelectorAll('.pg-frame-stage > *')).map(drawnRect).filter(function (q) { return q.width || q.height; }) : [];
      if (!kids.length) return inspecting ? t.getBoundingClientRect() : drawnRect(t);
      var fr = ifr.getBoundingClientRect(), k = fr.width / (ifr.offsetWidth || fr.width);
      var l = Math.min.apply(null, kids.map(function (q) { return q.left; })), rt = Math.max.apply(null, kids.map(function (q) { return q.right; }));
      var tp = Math.min.apply(null, kids.map(function (q) { return q.top; })), bt = Math.max.apply(null, kids.map(function (q) { return q.bottom; }));
      return { left: fr.left + l * k, right: fr.left + rt * k, top: fr.top + tp * k, width: (rt - l) * k, height: (bt - tp) * k };
    }
    function placeW() {
      if (!wBox || !wCol) return;
      var t = wTarget();
      var r = wRect(t);
      wBox.hidden = !t || !r.width || compareOn || (!resizing && (WIDTH === 'fit' || WIDTH === SIZE_W));
      if (wBox.hidden) return;
      var cr = wCol.getBoundingClientRect();
      wBox.style.left = (r.left - cr.left) + 'px'; wBox.style.top = (r.top - cr.top) + 'px'; wBox.style.width = r.width + 'px'; wBox.style.height = r.height + 'px';
      // Drawn close to the stage's sides (a phone, a wide width): the handles sit just inside its edges, never off the stage.
      var edge = parseFloat(getComputedStyle(wBox.querySelector('.pg-wgrip')).width) || 24;
      wBox.classList.toggle('pg-wsize--tight', r.left - cr.left < edge || cr.right - r.right < edge);
    }
    function wRoom() { if (STORY) return Math.max(120, storyBox.clientWidth / anatZoom); var cs = getComputedStyle(frame); return Math.max(120, ((frame.hidden ? wCol.clientWidth : frame.clientWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / anatZoom); }   // in the component's own pixels: zoomed, it may be wider than the stage
    function wStart() {
      var t = wTarget(), now = widthNow();
      var w0 = now ? now[2] : Math.round(t ? wRect(t).width / anatZoom : 320);   // its own width, not as zoomed (the live component is zoomed too)
      w0 = Math.min(w0, wRoom());
      var fromFit = !now;
      if (WIDTH !== 'custom' || CUSTOM_W[2] !== w0) { CUSTOM_W[2] = w0; showWidth('custom'); }
      // From Fit, the frame starts as wide as it takes to draw the component as wide as it was: the frame's own room and
      // a max-width of its container's (a modal's) would otherwise narrow it at the first grab (the owner's, 8 December 2026).
      if (fromFit && !inspecting && t) {
        var want = w0, ifr = frame.querySelector('iframe');   // w0: its width as drawn at Fit, read before the frame
        // First the frame's own room around it (its stage's padding), never under the narrowest width a drag allows.
        var fst = ifr && ifr.contentDocument && ifr.contentDocument.querySelector('.pg-frame-stage'), fcs = fst && ifr.contentWindow.getComputedStyle(fst);
        var pad = fcs ? parseFloat(fcs.paddingLeft) + parseFloat(fcs.paddingRight) : 0;
        w0 = Math.min(wRoom(), Math.max(120, Math.round(want + pad))); CUSTOM_W[2] = w0; if (ifr) ifr.style.width = w0 + 'px'; if (frameFit) frameFit();
        for (var i = 0; i < 4 && ifr && ifr.contentDocument; i++) {
          var inner = ifr.contentDocument.querySelector('.pg-frame-stage > *'), got = inner ? drawnRect(inner).width : want;
          if (Math.abs(want - got) < 1 || w0 >= wRoom()) break;
          w0 = Math.min(wRoom(), Math.round(w0 + want - got)); CUSTOM_W[2] = w0; ifr.style.width = w0 + 'px'; if (frameFit) frameFit();
        }
        wSay(); placeW(); writeLink();
      }
      return w0;
    }
    function wSet(px, done) {
      px = Math.round(Math.max(120, Math.min(wRoom(), px)));
      var named = WIDTHS.find(function (x) { return x[2] && Math.abs(x[2] - px) <= 8; });
      CUSTOM_W[2] = named ? named[2] : px;
      var ifr = STORY ? storyIfr : frame.querySelector('iframe'); if (ifr) ifr.style.width = CUSTOM_W[2] + 'px';
      if (frameFit) frameFit();
      if (done && named) { showWidth(named[0]); return; }
      if (inspecting) requestAnimationFrame(function () { drawAnatomy(); placeW(); });
      wSay(); placeW(); if (done) writeLink();
    }
    if (wBox) Array.prototype.forEach.call(wBox.querySelectorAll('.pg-wgrip'), function (g) {
      var dir = g.getAttribute('data-side') === 'l' ? -1 : 1;
      g.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return; e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('is-dragging');
        // Only a real drag changes the width: a press, or a move under 3px, leaves it as it was, and Reset width hidden
        // (the owner's, 8 December 2026: a press alone reset it).
        var w0 = null, x0 = e.clientX, z = anatZoom;   // zoomed: the pointer's move in the component's own pixels
        var move = function (ev) { if (w0 === null) { if (Math.abs(ev.clientX - x0) < 3) return; w0 = wStart(); } wSet(w0 + 2 * dir * (ev.clientX - x0) / z); };
        var up = function (ev) { g.classList.remove('is-dragging'); g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); if (w0 !== null) wSet(w0 + 2 * dir * (ev.clientX - x0) / z, true); };
        g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
      });
      // Back to Fit with a double-click, or Home, as the controls' own grip goes back to its width.
      g.addEventListener('dblclick', function () { showWidth('fit'); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Home') { e.preventDefault(); showWidth('fit'); return; } var d = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0; if (!d) return; e.preventDefault(); wSet(wStart() + 2 * dir * d, true); });
    });
    if (wBox) {
      if (window.ResizeObserver) { var wRo = new ResizeObserver(function () { placeW(); }); wRo.observe(wCol); wRo.observe(preview); wRo.observe(frame); var wAnat = sec.querySelector('.pg-anatomy'); if (wAnat) wRo.observe(wAnat); }
      preview.addEventListener('scroll', placeW, { passive: true }); frame.addEventListener('scroll', placeW, { passive: true });
      // A theme or a mode changed, or the stage's room set again, moves what is drawn without resizing it: the handles
      // follow it at once and again as it settles.
      var wSoon = function () { placeW(); setTimeout(placeW, 250); setTimeout(placeW, 700); };
      if (window.MutationObserver) {
        watchG(new MutationObserver(wSoon)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-brand', 'data-color', 'data-size', 'data-cc-content'] });
        var wCard = sec.querySelector('.pg-preview-card'); if (wCard) new MutationObserver(wSoon).observe(wCard, { attributes: true, attributeFilter: ['style', 'class'] });
        new MutationObserver(wSoon).observe(preview, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      wCol.addEventListener('transitionend', placeW);
      onG(window, 'cc:bars', placeW);
    }
    if (wReset) wReset.addEventListener('click', function () { showWidth('fit'); });
    var dockTools = sec.querySelector('.pg-stage-tools');
    if (wBox && dockTools) {
      dockTools.insertAdjacentHTML('beforeend', toolButton('Resize', RESIZE_SVG, ' aria-pressed="false"'));
      resizeBtn = dockTools.lastElementChild;
      resizeBtn.addEventListener('click', function () {
        resizing = !resizing; resizeBtn.setAttribute('aria-pressed', resizing ? 'true' : 'false');
        // Resize turned off puts the width back to Fit (the owner's, 8 December 2026).
        if (!resizing && WIDTH !== 'fit') { showWidth('fit'); return; }
        wSay(); placeW();
      });
      wSay();
    }
    docCards(sec);
    labelCells(sec);
    var tTokens = sec.querySelector('.pg-tokens');
    // The code as tall as what it holds, never taller than the tokens beside it: past their height it scrolls inside.
    // On its own row, its own height.
    var codeBox = sec.querySelector('.pg-code'), tokBox = tTokens && tTokens.closest('.pg-inspect');
    function codeHeight() {
      if (!codeBox || !tokBox) return;
      codeBox.style.maxHeight = '';
      if (tokBox.offsetHeight && Math.abs(codeBox.offsetTop - tokBox.offsetTop) < 2) codeBox.style.maxHeight = tokBox.offsetHeight + 'px';
    }
    if (window.ResizeObserver && tokBox) new ResizeObserver(codeHeight).observe(tokBox);
    // The code for what the preview shows now: the component as a product writes it (its tag and the props set here,
    // each value as the code spells it; a prop the code requires and the playground does not set is written with …),
    // else the HTML the preview draws. Copied by the system's own button.
    var codeEl = sec.querySelector('.pg-code code'), copyBtn = sec.querySelector('.pg-code [data-copy]'), copySaid = sec.querySelector('.pg-code [role="status"]');
    function showCode(e) { codeEl.innerHTML = codeColours(c.api && c.api.tag ? callCode(c, props, state, putNow()) : htmlCode(e)); }
    // What is put in it now, for its code: each fill's place in the code with what a product writes there.
    function putNow() { return fills.filter(function (f) { return put[f.label]; }).map(function (f) { return { f: f, v: put[f.label], nodes: f.prop ? [] : fillNodes(f, put[f.label]) }; }); }
    copyBtn.addEventListener('click', function () { copyText(codeEl.textContent, copyBtn, copySaid); });
    Array.prototype.forEach.call(sec.querySelectorAll('[data-copy-text]'), function (b) { b.addEventListener('click', function () { copyText(b.getAttribute('data-copy-text'), b, b.parentNode.querySelector('[role="status"]')); }); });
    Array.prototype.forEach.call(sec.querySelectorAll('[data-download]'), function (b) { b.addEventListener('click', function () { download(b.getAttribute('data-download')); }); });
    // One area at a time (every one at once on the measuring page, ?all); the one chosen stays chosen on the next
    // component. A link to the parity area from the line that says what differs.
    var areaBar = sec.querySelector('.pg-areas');
    // What sticks under the areas (every table's head) knows how tall they are.
    var areasHeight = function () { stickHeight(sec); };
    if (window.ResizeObserver) new ResizeObserver(areasHeight).observe(areaBar); else areasHeight();
    // Its title row (its name, its Figma and Code links) sticks at the top as the page scrolls, the areas under it: both
    // plain bars that keep their size, so nothing moves as they stick.
    var headRow = sec.querySelector('.pg-head');
    if (headRow) { var headHeight = function () { sec.style.setProperty('--pg-head-h', stuckH(headRow) + 'px'); areasHeight(); }; headHeight(); if (window.ResizeObserver) new ResizeObserver(headHeight).observe(headRow); }
    // More areas than the row has room for: an arrow at each side where more of them are, since a row cut between two
    // tabs reads as all there is (the owner's, 26 December 2026). It slides the row on. The keys reach every tab already.
    var tabStrip = areaBar && areaBar.querySelector('.pg-areas-scroll');
    // The row is the person's once they move it (an arrow, a swipe, the wheel): what still waits to centre the tab chosen
    // is dropped, or it took the row back from under them.
    var stripLater = 0, stripTaken = function () { clearTimeout(stripLater); };
    if (tabStrip) {
      ['pointerdown', 'wheel'].forEach(function (k) { tabStrip.addEventListener(k, stripTaken, { passive: true }); });
      areaBar.addEventListener('click', function (e) { if (e.target.closest('[data-edge-more]')) stripTaken(); }, true);
    }
    function showArea(v, kept) {
      // The area last chosen, kept for the next component only when that one has it (not every one is built with others).
      // Variants, once an area of its own, is the Playground's list now: a link to it opens the list over the stage.
      if (AREA_MOVED[v]) v = AREA_MOVED[v];   // an area that went into another, by an old address
      var wantAll = v === 'variants' && !sec.querySelector('.pg-area[data-area="variants"]');   // with the grid of what each option changes, its own tab
      if (!sec.querySelector('.pg-area[data-area="' + v + '"]')) v = 'play';   // Specs, once its own area, is in the Playground
      if (!kept) AREA = v;
      areaNow = v;
      Array.prototype.forEach.call(sec.querySelectorAll('.pg-area'), function (a) { a.hidden = !ALL && a.getAttribute('data-area') !== v; });
      segItems(areaBar).forEach(function (b) { var on = tabHolds(b, v); tabSelect(b, on); tabListShow(b, on ? v : ''); });
      // The area chosen in view in the scrolling bar, the page itself left where it is.
      var strip = areaBar.querySelector('.pg-areas-scroll'), on = segItems(areaBar).find(function (b) { return tabHolds(b, v); });
      // When the row scrolls (a small screen), the tab chosen slides to its middle, so the areas either side of it show
      // (the owner's, 8 December 2026).
      if (strip && on && strip.scrollWidth > strip.clientWidth) {
        var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // Where the tab's middle meets the strip's, read again each time: the tab's name may still be opening.
        var mid = function () { var sr = strip.getBoundingClientRect(), br = on.getBoundingClientRect(); return Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + (br.left + br.width / 2) - (sr.left + sr.width / 2))); };
        strip.scrollTo({ left: mid(), behavior: kept || still ? 'auto' : 'smooth' });
        // There for sure once the glide's time is up: a browser in the background never glides.
        stripTaken(); stripLater = setTimeout(function () { var to = mid(); if (Math.abs(strip.scrollLeft - to) > 1) strip.scrollLeft = to; }, 450);
      }
      if (v === 'play') { nudge(); codeHeight(); if (inspecting) requestAnimationFrame(drawAnatomy); else drawLayers(); }   // its layers read again now it is laid out: drawn while hidden, they had no parts
      if (v === 'variants') requestAnimationFrame(drawVariants);
      if (wantAll) setTimeout(function () { vOpen(true); });   // the old address opens Select variant's list
      if (v !== 'a11y' && tryStop) tryStop();
      if (v !== 'a11y' && wcagStop) wcagStop('left');
      if (v === 'a11y') checkLive();
      if (v === 'deps') requestAnimationFrame(function () { depsShow(sec.querySelector('.pg-area[data-area="deps"]'), c); });
      if (v === 'parts') requestAnimationFrame(function () { builtThumbs(sec); });
      if (v === 'used') { var ua = sec.querySelector('.pg-area[data-area="used"]'); if (ua && !ua._filled && usedProducts(c).length) { ua._filled = true; productsView(ua, usedProducts(c), c.name); } }
      if (!kept) writeLink();   // the address names the area, to send someone straight to it
      markTaskCols(sec);
      stickHeight(sec);   // its cards' heads, now in view, measured for the table heads under them
    }
    // A tab with a list opens it, and the area chosen there is shown; a plain tab shows its area.
    segItems(areaBar).forEach(function (b) { b.addEventListener('click', function () { if (tabList(b)) tabListOpen(b, areaNow, function (v) { showArea(v); }); else showArea(b.dataset.v); }); });
    Array.prototype.forEach.call(sec.querySelectorAll('[data-area-go]'), function (b) { b.addEventListener('click', function () { showArea(b.getAttribute('data-area-go')); }); });
    sec._area = showArea;
    // The column's switch: one pane at a time, the choice kept for the next component.
    var paneSeg = sec.querySelector('.pg-panel-seg'), paneCard = sec.querySelector('.pg-preview-card');
    // On a narrow page (one column) the properties are one more pane of the switch, first, so the column is one pane at a
    // time and never every list one under another (the owner's, 8 December 2026); wide, they keep their own column.
    function paneNarrow() { var g = paneCard && paneCard.offsetParent ? getComputedStyle(paneCard).gridTemplateColumns.trim() : 'none'; return g !== 'none' && g.split(/\s+/).length === 1; }   // hidden (another component's page): not narrow, read again once shown
    function paneMark() {
      var narrow = paneNarrow(), props = PANE_PROPS && narrow;
      if (paneCard) { paneCard.classList.toggle('pg-props-on', PANE_PROPS); paneCard.classList.toggle('pg-pane-narrow', narrow); }
      if (paneSeg) Array.prototype.forEach.call(paneSeg.querySelectorAll('[data-pane-go]'), function (b) { var v = b.getAttribute('data-pane-go'); b.setAttribute('aria-pressed', (props ? v === 'props' : v === PANE) ? 'true' : 'false'); });
    }
    function showPane(v) {
      if (v === 'props') { PANE_PROPS = true; paneMark(); return; }
      PANE = v; PANE_PROPS = false;
      if (v === 'layers') drawLayers();
      Array.prototype.forEach.call(sec.querySelectorAll('.pg-panel--side .pg-panel-pane'), function (p) { p.hidden = p.getAttribute('data-pane') !== v; });
      paneMark();
      Array.prototype.forEach.call(sec.querySelectorAll('.pg-panel--side .pg-panel-pane'), function (p) { p.scrollTop = 0; });
    }
    if (paneSeg) paneSeg.addEventListener('click', function (e) { var b = e.target.closest('[data-pane-go]'); if (b) showPane(b.getAttribute('data-pane-go')); });
    paneMark();
    if (paneCard && window.ResizeObserver) new ResizeObserver(paneMark).observe(paneCard);
    // Anatomy: a copy of the component as the Playground draws it now, larger, with each part numbered (a slot outlined
    // in the accent), each padding and gap outlined and numbered after them and named by its token in the list (numbers,
    // never colours, so nothing reads as a token's colour), and how it lines its items up.
    // One that covers the window has none (a modal is drawn as its card). Never on the measuring page (?all).
    var anatBox = sec.querySelector('.pg-anatomy'), drawnWidth = 0;
    // Inspect's zoom: the anatomy drawn larger or smaller, its marks with it (the owner's, 8 December 2026). Kept while
    // inspecting, back to 100% when Inspect is done.
    var ZOOMS = [1, 1.5, 2, 3, 4], anatZoom = 1, zoomBox = null;   // from 100% up, never under (the owner's, 8 December 2026): − is the way back
    // Its parts, paddings and gaps, measured on root (a copy of the live component, as the Playground sets it): each part
    // outlined and numbered in reading order (a slot in the accent), each padding and gap outlined and numbered after
    // them, and how it lines up its items. box(el) gives a rect in the drawing's own coordinates, mark and num draw.
    // A part with no class: another tag of the system's by its own name, else by what it holds.
    function plainName(n) { return n.localName.indexOf('-') > 0 ? n.localName : drawnKids(n).length ? 'group' : shownWords(n).trim() ? 'text' : n.localName; }
    function annotate(root, box, mark, num) {
      function px(v) { return parseFloat(v) || 0; }
      var spacing = [];
      function spaces(el, label) {
        var b = box(el), cs = getComputedStyle(el);
        var bt = px(cs.borderTopWidth), br = px(cs.borderRightWidth), bb = px(cs.borderBottomWidth), bl = px(cs.borderLeftWidth);
        var pt = px(cs.paddingTop), pr = px(cs.paddingRight), pb = px(cs.paddingBottom), pl = px(cs.paddingLeft);
        var iw = b.w - bl - br, ih = b.h - bt - bb;
        var band = { top: [b.x + bl, b.y + bt, iw, pt], bottom: [b.x + bl, b.y + b.h - bb - pb, iw, pb], left: [b.x + bl, b.y + bt + pt, pl, ih - pt - pb], right: [b.x + b.w - br - pr, b.y + bt + pt, pr, ih - pt - pb] };
        var sideCss = { top: cs.paddingTop, right: cs.paddingRight, bottom: cs.paddingBottom, left: cs.paddingLeft };
        // Each band says what it is when Specs picks it: its side and the token behind it.
        Object.keys(band).forEach(function (side) { mark('pg-anat-space', band[side], { key: label + ' padding ' + side, what: label + ' padding ' + side, value: sideTok(el, sideCss[side], 'pad') }); });
        // Each listed padding is numbered on its own band: top for all four or top and bottom, left for left and right.
        if (pt || pr || pb || pl) padRows(el, cs).forEach(function (r) { if (r[1] === '0') return; var side = /left/.test(r[0]) ? 'left' : /right/.test(r[0]) ? 'right' : /bottom$/.test(r[0]) && !/top/.test(r[0]) ? 'bottom' : 'top'; spacing.push({ what: label + ' ' + r[0].replace(/-/g, ' '), value: r[1], at: band[side], key: label + ' padding ' + side }); });
        var flex = /flex|grid/.test(cs.display), row = /^row/.test(cs.flexDirection) && !/grid/.test(cs.display);
        if (!flex || !px(row ? cs.columnGap : cs.rowGap)) return;
        var kids = drawnParts(el).filter(function (n) { var ncs = getComputedStyle(n); var r = n.getBoundingClientRect(); return ncs.position !== 'absolute' && ncs.position !== 'fixed' && r.width > 0 && r.height > 0; })
          .map(box).sort(function (q, z) { return row ? q.x - z.x : q.y - z.y; });
        var first = null;
        for (var i = 1; i < kids.length; i++) {
          var q = kids[i - 1], z = kids[i], at = null;
          if (row && z.x - (q.x + q.w) > 0.5) at = [q.x + q.w, b.y + bt + pt, z.x - q.x - q.w, ih - pt - pb];
          if (!row && z.y - (q.y + q.h) > 0.5) at = [b.x + bl + pl, q.y + q.h, iw - pl - pr, z.y - q.y - q.h];
          if (at) { mark('pg-anat-space', at, { key: label + ' gap', what: label + ' gap', value: sideTok(el, row ? cs.columnGap : cs.rowGap, 'gap') }); first = first || at; }
        }
        if (first) spacing.push({ what: label + ' gap', value: sideTok(el, row ? cs.columnGap : cs.rowGap, 'gap'), at: first, key: label + ' gap' });
      }
      // Its parts: the contract's named parts, else the elements directly inside it. Seen only: a part drawn hidden (a
      // native input under its drawn box, at no opacity) is not one a person sees.
      function seen(n) { var r = n.getBoundingClientRect(), ncs = getComputedStyle(n); return r.width > 1 && r.height > 1 && ncs.visibility !== 'hidden' && ncs.opacity !== '0'; }
      function nameOf(n) { var cls = (n.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0]; return n.tagName.toLowerCase() === 'svg' ? 'icon' : cls || plainName(n); }
      // A layer Figma named on its own (Frame 106) says nothing: its class names it instead.
      var named = (c.anatomy || []).map(function (p) { var hit = partsOf(root, p.selector).filter(function (n) { return n !== root && seen(n); })[0]; return hit ? { el: hit, name: /^(frame|group|rectangle|ellipse|vector|instance)\s*\d+$/i.test(p.name) ? nameOf(hit) : p.name, slot: p.slot || (!!c.slots && /slot/i.test(nameOf(hit))) } : null; }).filter(Boolean);
      var parts = named.concat(drawnParts(root).filter(function (n) { return seen(n) && !named.some(function (p) { return drawnHolds(p.el, n) || drawnHolds(n, p.el); }); }).map(function (n) { return { el: n, name: nameOf(n), slot: !!c.slots && /slot/i.test(nameOf(n)) }; }));
      // Numbered in reading order: top to bottom, then start to end.
      parts.sort(function (q, z) { var ra = q.el.getBoundingClientRect(), rz = z.el.getBoundingClientRect(); var sameLine = ra.top < rz.bottom && rz.top < ra.bottom; return sameLine ? ra.left - rz.left : ra.top - rz.top; });
      parts = parts.filter(function (p, i) { return parts.findIndex(function (q) { return q.el === p.el; }) === i; }).slice(0, 12);
      spaces(root, c.name);
      parts.forEach(function (p) { if (drawnKids(p.el).length) spaces(p.el, p.name); });
      parts.forEach(function (p, i) { var b = box(p.el); p.key = 'part ' + (i + 1) + ' ' + p.name; mark('pg-anat-part' + (p.slot ? ' is-slot' : ''), [b.x, b.y, b.w, b.h], { key: p.key, name: p.name, el: p.el }); num(i + 1, b.x, b.y); });
      spacing.forEach(function (sp, i) { num(parts.length + i + 1, sp.at[0] + sp.at[2] / 2, sp.at[1] + sp.at[3] / 2); });
      var cs = getComputedStyle(root), lines = '';
      if (/flex/.test(cs.display)) {
        var rowDir = /^row/.test(cs.flexDirection);
        var along = { center: 'centred', 'flex-end': 'from the end', end: 'from the end', 'space-between': 'spread to both ends', 'space-around': 'spread evenly', 'space-evenly': 'spread evenly' }[cs.justifyContent] || 'from the start';
        var across = { center: 'centred', 'flex-end': 'at the end', end: 'at the end', baseline: 'on the text baseline', stretch: 'stretched', normal: 'stretched' }[cs.alignItems] || 'at the start';
        lines = 'Its items sit in a ' + (rowDir ? 'row' : 'column') + ', ' + along + ', ' + across + (rowDir ? ' up and down.' : ' side to side.');
      }
      return { parts: parts, spacing: spacing, lines: lines };
    }
    // A layer of marks over a drawing: outlines and numbers, at scale k. A mark that says what it is (info) can be picked.
    function marker(layer, k) {
      var placed = [];
      return {
        mark: function (cls, at, info) { if (at[2] < 0.5 || at[3] < 0.5) return; var m = document.createElement('div'); m.className = cls; m.style.left = at[0] * k + 'px'; m.style.top = at[1] * k + 'px'; m.style.width = at[2] * k + 'px'; m.style.height = at[3] * k + 'px'; if (info) { m._info = info; m.setAttribute('data-hit', info.key); } layer.appendChild(m); },
        // A number that would cover another moves to the nearest free place around where it belongs, a line back to it.
        num: function (n, x, y) {
          var e = document.createElement('span'); e.className = 'pg-anat-num'; e.textContent = String(n); layer.appendChild(e);
          var w = e.offsetWidth + 2, h = e.offsetHeight + 2, x0 = x * k, y0 = y * k;
          function free(px, py) { return placed.every(function (q) { return Math.abs(q[0] - px) >= (q[2] + w) / 2 || Math.abs(q[1] - py) >= (q[3] + h) / 2; }); }
          var at = [x0, y0];
          for (var ring = 1; !free(at[0], at[1]) && ring <= 6; ring++) {
            var tries = [[0, -h * ring], [0, h * ring], [-w * ring, 0], [w * ring, 0], [-w * ring, -h * ring], [w * ring, -h * ring], [-w * ring, h * ring], [w * ring, h * ring]];
            for (var t = 0; t < tries.length; t++) if (free(x0 + tries[t][0], y0 + tries[t][1])) { at = [x0 + tries[t][0], y0 + tries[t][1]]; break; }
          }
          if (at[0] !== x0 || at[1] !== y0) {
            var dx = at[0] - x0, dy = at[1] - y0, lead = document.createElement('div'); lead.className = 'pg-anat-lead';
            lead.style.left = x0 + 'px'; lead.style.top = y0 + 'px'; lead.style.width = Math.sqrt(dx * dx + dy * dy) + 'px'; lead.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
            layer.insertBefore(lead, layer.firstChild);
          }
          e.style.left = at[0] + 'px'; e.style.top = at[1] + 'px'; placed.push([at[0], at[1], w, h]);
        }
      };
    }
    // Drawn again (a part picked, a prop changed), what is seen stays where it was: the copy is replaced, its scroll kept
    // (the owner's, 8 December 2026: picking a part never moves the component, zoomed or not).
    function drawAnatomy() {
      if (!anatBox) return;
      var sl = anatBox.scrollLeft, st = anatBox.scrollTop;
      drawAnatomyNow();
      anatBox.scrollLeft = sl; anatBox.scrollTop = st;
      anatDim();   // the cut-out where the part is now, after the scroll is put back, never a frame where it was (the owner's, 8 December 2026: it flickered while zooming)
    }
    function drawAnatomyNow() {
      if (!anatBox || !cur || !preview.firstElementChild || anatBox.offsetParent === null) return;
      anatBox.innerHTML = ''; anatCopy = null; anatLive = null;
      var live = STORY ? storyRoot() : null, stage, wrap = null, marks, root, k = 1, box;
      if (STORY && !live && !FAR) return;   // drawn once its story has drawn (storyRendered)
      if (live) {
        // A story is inspected where it is drawn: its marks laid over its own frame, measured on the elements its own
        // script made with its own styles. A copy of it in this page would lose the styles its page alone has.
        anatBox.classList.add('pg-anatomy--live');
        var ir = storyIfr.getBoundingClientRect(), cr = anatBox.parentNode.getBoundingClientRect();
        anatBox.style.left = ir.left - cr.left + 'px'; anatBox.style.top = ir.top - cr.top + 'px';
        anatBox.style.width = ir.width + 'px'; anatBox.style.height = ir.height + 'px';
        // Its marks seen only where the story is (the owner's, 9 December 2026): zoomed past its stage, the frame runs on
        // under the side panel, and its marks with it; they are cut at the stage's edges, as the frame is.
        var sv = storyIfr.closest('.pg-story') || anatBox.parentNode, vr = sv.getBoundingClientRect();
        var cut = function (x) { return Math.max(0, x).toFixed(1) + 'px'; };
        anatBox.style.clipPath = 'inset(' + cut(vr.top - ir.top) + ' ' + cut(ir.right - (vr.left + sv.clientWidth)) + ' ' + cut(ir.bottom - (vr.top + sv.clientHeight)) + ' ' + cut(vr.left - ir.left) + ')';
        stage = document.createElement('div'); stage.className = 'pg-anat-stage';
        stage.style.width = ir.width + 'px'; stage.style.height = ir.height + 'px';
        marks = document.createElement('div'); marks.className = 'pg-anat-marks'; marks.setAttribute('aria-hidden', 'true');
        stage.appendChild(marks); anatBox.appendChild(stage);
        anatLive = live; root = layerRoot(live);
        // The frame's own coordinates are the marks': it is laid exactly over them, and its page never scrolls.
        box = function (el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      } else {
      k = anatZoom;
      // In the modes the Playground is set to (colour, sizing): the copy is drawn with the same tokens.
      AXES.forEach(function (a) {
        if (a.classes) a.values.forEach(function (v) { if (v.value) anatBox.classList.toggle(v.value, preview.classList.contains(v.value)); });
        else if (preview.hasAttribute(a.attr)) anatBox.setAttribute(a.attr, preview.getAttribute(a.attr)); else anatBox.removeAttribute(a.attr);
      });
      // A component shown in an overlay (a modal over the window) is drawn as itself: its own element, without the layer.
      var src = preview.firstElementChild;
      if ((c.motion && c.motion.overlay) || getComputedStyle(src).position === 'fixed') { var own = c.cls && src.querySelector(clsSel(clsName(c))); if (own) src = own; }
      var copy = deepCopy(src); anatCopy = copy;   // its shadow roots too: without them a component drawing in one is only its slots' bare words
      // At the Width chosen (Phone, Tablet, Desktop): laid out as that width's frame lays it out, whole; at Fit, at the
      // width the Playground last drew it (it is hidden while inspecting), so the copy lays out the same.
      var wv = widthNow();
      // At Fit, its width now: the live preview shown for the measure only (never painted), so a width reset while
      // inspecting draws it at Fit again, as wide as the Playground draws it (the owner's, 8 December 2026).
      var unzoom = preview.contains(src) ? anatZoom : 1;   // the live one is drawn zoomed: its own width, not as seen
      // Hidden while inspecting, the Playground's own last width is the one (drawnWidth, read at 100%); measured again
      // only as the Playground lays it out, at 100% and alone in the stage, never squeezed beside Inspect's copy nor
      // divided by the zoom (a modal went from 311px to 199px at 150%, the owner's, 8 December 2026).
      var pw = preview.hidden ? 0 : drawnBox(src).width / unzoom;
      if (!pw && src === preview.firstElementChild) pw = drawnWidth;
      if (!wv && !pw && preview.hidden) {
        var fr = frame.hidden, ah = anatBox.hidden, pz = preview.style.getPropertyValue('--pg-zoom');
        frame.hidden = true; anatBox.hidden = true; preview.hidden = false; preview.style.setProperty('--pg-zoom', '1');
        pw = drawnBox(src).width;
        preview.hidden = true; frame.hidden = fr; anatBox.hidden = ah; if (pz) preview.style.setProperty('--pg-zoom', pz); else preview.style.removeProperty('--pg-zoom');
      }
      if (!wv && pw) { copy.style.width = pw + 'px'; copy.style.maxWidth = 'none'; copy.style.boxSizing = 'border-box'; }   // exactly as wide as drawn: a max-width of its container's (a modal's) never narrows it here
      copy.setAttribute('inert', ''); copy.setAttribute('aria-hidden', 'true');
      uniqueIds(copy);
      stage = document.createElement('div'); stage.className = 'pg-anat-stage';
      wrap = document.createElement('div'); wrap.className = 'pg-anat-wrap'; wrap.appendChild(copy);
      // The modes set on the copy's own wrap too: the system's mode rules name .pg-anat-wrap itself, so the page's mode on
      // it would win over one set only on the box around it (the owner's, 8 December 2026: Inspect keeps the stage's mode).
      AXES.forEach(function (ax) {
        if (ax.classes) ax.values.forEach(function (v) { if (v.value) wrap.classList.toggle(v.value, preview.classList.contains(v.value)); });
        else if (preview.hasAttribute(ax.attr)) wrap.setAttribute(ax.attr, preview.getAttribute(ax.attr));
      });
      if (preview.style.colorScheme) wrap.style.colorScheme = preview.style.colorScheme;
      // The slots as the stage shows them: their button works in Inspect too (the owner's, 8 December 2026).
      ['pg-slots-shown', 'pg-slots-hidden'].forEach(function (k) { wrap.classList.toggle(k, preview.classList.contains(k)); });
      marks = document.createElement('div'); marks.className = 'pg-anat-marks'; marks.setAttribute('aria-hidden', 'true');
      stage.appendChild(wrap); stage.appendChild(marks); anatBox.appendChild(stage);
      Array.prototype.forEach.call(copy.querySelectorAll('.pg-slot-over'), placeSlot);   // laid over its content as the copy lays it out
      root = layerRoot(copy);
      if (!wv && pw && getComputedStyle(copy).display === 'contents') wrap.style.width = pw + 'px';   // no box of its own to size: the room it is laid out in is
      if (/^(fixed|absolute)$/.test(getComputedStyle(root).position)) { anatBox.textContent = 'This component sits over the page, so it is inspected in the browser rather than here.'; return; }
      if (wv) { wrap.classList.add('pg-frame-stage'); wrap.style.width = wv[2] + 'px'; wrap.style.boxSizing = 'border-box'; }
      var whole = wv ? wrap.getBoundingClientRect() : drawnBox(copy);
      // At the size the Playground draws it, always: one wider than the area scrolls sideways, as the Playground does.
      stage.style.width = whole.width * k + 'px'; stage.style.height = whole.height * k + 'px';
      // Measured from where the copy sits now (the stage moves once it is sized), before it is scaled.
      box = function (el) { var r = el.getBoundingClientRect(), o = wrap.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
      }
      var m = marker(marks, k), b0 = box(root);
      m.mark('pg-anat-root', [b0.x, b0.y, b0.w, b0.h], { key: 'part 0 ' + c.name, name: c.name, el: root });   // under the rest: a click on the component itself
      var r = annotate(root, box, m.mark, m.num);
      // Nested parts: along the path picked, the elements inside each picked part are drawn as parts too, so whatever
      // sits in a group (an icon in a button in a footer) can be reached, one level per click.
      var hitOf = function (key) { return marks.querySelector('[data-hit="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]'); };
      var seenEl = function (n) { var nr = n.getBoundingClientRect(), ncs = getComputedStyle(n); return nr.width > 1 && nr.height > 1 && ncs.visibility !== 'hidden' && ncs.opacity !== '0'; };
      var nameEl = function (n) { var cl = (n.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0]; return n.tagName.toLowerCase() === 'svg' ? 'icon' : cl || plainName(n); };
      var chain = anatPath; anatPath = [];
      for (var ci = 0; ci < chain.length; ci++) {
        var ph = hitOf(chain[ci]), pel = ph && ph._info && ph._info.el;
        if (!ph) break;
        anatPath.push(chain[ci]);
        if (!pel || pel.tagName.toLowerCase() === 'svg') continue;
        var last = ci === chain.length - 1;
        drawnParts(pel).filter(seenEl).forEach(function (n, j) {
          var bb = box(n), nm = nameEl(n);
          m.mark('pg-anat-part is-nested' + (last ? ' is-inside' : ''), [bb.x, bb.y, bb.w, bb.h], { key: chain[ci] + ' > ' + (j + 1) + ' ' + nm, name: nm, el: n });
        });
      }
      anatPicked = anatPath[anatPath.length - 1] || null; zoomSay();
      if (wrap) wrap.style.transform = 'scale(' + k + ')';
      // What is picked: the tokens it is drawn with; nothing picked, how to pick.
      var hit = anatPicked && hitOf(anatPicked), info = hit && hit._info;
      if (hit) hit.classList.add('is-picked'); else anatPicked = null;
      marks.classList.toggle('has-pick', !!hit); anatDim();
      // At the foot, only how to pick (the owner's, 8 December 2026): what is picked, its path and its values are in the
      // column beside, once (Layers, Tokens, Code follow what is picked).
      var pathNames = info ? (info.el && anatOn() && drawnHolds(anatOn(), info.el) ? layerTrail(info.el).map(function (t) { return t.name; }).join(' › ') : info.name || info.what) : '';
      pickSay(info, pathNames);
    }
    // The dimming over the whole stage, the part picked cut out of it; kept in place as the anatomy scrolls.
    var dimBox = null;
    function anatDim() {
      var col = anatBox && anatBox.parentNode, hit = inspecting && anatBox.querySelector('.pg-anat-marks [data-hit].is-picked');
      if (!hit) { if (dimBox) dimBox.hidden = true; return; }
      if (!dimBox) { dimBox = document.createElement('div'); dimBox.className = 'pg-anat-dim'; dimBox.setAttribute('aria-hidden', 'true'); col.appendChild(dimBox); }
      var bar0 = col.querySelector('.pg-wsize[data-cc-scheme]'); if (bar0) dimBox.setAttribute('data-cc-scheme', bar0.getAttribute('data-cc-scheme'));   // the stage's mode, as its width handles take it
      var c0 = col.getBoundingClientRect(), r = hit.getBoundingClientRect(), w = c0.width, h = c0.height;
      var x = r.left - c0.left, y = r.top - c0.top;
      dimBox.style.clipPath = 'path(evenodd, "M0 0H' + w + 'V' + h + 'H0Z M' + x + ' ' + y + 'H' + (x + r.width) + 'V' + (y + r.height) + 'H' + x + 'Z")';
      dimBox.hidden = false;
    }
    function zoomSay() {
      if (!zoomBox) return;
      zoomBox.hidden = inspecting && anatBox.classList.contains('pg-anatomy--live');   // a story drawn in its own frame is inspected as drawn
      zoomBox.querySelector('.pg-zoom-level').textContent = Math.round(anatZoom * 100);
      var pct = Math.round(anatZoom * 100) + '%';
      zoomBox.querySelector('[data-zoom="1"]').title = 'Zoom in (' + pct + ')'; zoomBox.querySelector('[data-zoom="-1"]').title = anatZoom === 1 ? 'Zoom out (100%, the smallest)' : 'Zoom out (' + pct + '). Ctrl or Cmd + 0: back to 100%';
      zoomBox.querySelector('[data-zoom="-1"]').disabled = anatZoom <= ZOOMS[0];
      zoomBox.querySelector('[data-zoom="1"]').disabled = anatZoom >= ZOOMS[ZOOMS.length - 1];
    }
    // Where the zoom is anchored: the point under the pointer stays under it (the owner's, 8 December 2026), read as a
    // share of what is drawn, so the stage's padding and centring never shift it.
    function zoomFrom(at) {
      var sc = inspecting ? anatBox : (frame && !frame.hidden ? frame : preview);
      var el = inspecting ? anatCopy : (sc === frame ? sc.querySelector('.pg-frame-box') : null) || sc.firstElementChild;
      if (!sc || !el) return null;
      var r = el.getBoundingClientRect(); if (!r.width || !r.height) return null;
      return { sc: sc, el: el, x: at.x, y: at.y, fx: (at.x - r.left) / r.width, fy: (at.y - r.top) / r.height };
    }
    function zoomKeep(a) {
      if (!a || !a.el.isConnected) { if (a && inspecting && anatCopy) { a.el = anatCopy; } else return; }
      // Rounded to the nearest device pixel, as a scroll can only stop on one: given a fraction, Chrome drops it, and the
      // point under the pointer moved by up to a whole pixel (one at 100% on a screen of one pixel per point).
      var r = a.el.getBoundingClientRect(), px = window.devicePixelRatio || 1, snap = function (v) { return Math.round(v * px) / px; };
      a.sc.scrollLeft = snap(a.sc.scrollLeft + r.left + a.fx * r.width - a.x); a.sc.scrollTop = snap(a.sc.scrollTop + r.top + a.fy * r.height - a.y);
    }
    // Inspect's canvas alike: room round the copy while zoomed, centred again at 100%.
    function anatPan() {
      anatBox.classList.remove('pg-anatomy--zoomed'); anatBox.style.removeProperty('--pg-pan-x'); anatBox.style.removeProperty('--pg-pan-y');
      if (anatZoom === 1) return;
      anatBox.style.setProperty('--pg-pan-x', Math.round(anatBox.clientWidth / 2) + 'px'); anatBox.style.setProperty('--pg-pan-y', Math.round(anatBox.clientHeight / 2) + 'px'); anatBox.classList.add('pg-anatomy--zoomed');
    }
    function zoomTo(z, quiet, at, held) {
      if (z === anatZoom) { zoomSay(); return; }
      // + and − zoom at the middle of what is seen.
      if (!at) { var sc0 = inspecting ? anatBox : (frame && !frame.hidden ? frame : preview), b0 = sc0 && sc0.getBoundingClientRect(); if (b0 && b0.width) at = { x: b0.left + b0.width / 2, y: b0.top + b0.height / 2 }; }
      var anchor = held || (at ? zoomFrom(at) : null);
      // The point at the middle of what is seen stays in the middle.
      var cx = (anatBox.scrollLeft + anatBox.clientWidth / 2) / anatZoom, cy = (anatBox.scrollTop + anatBox.clientHeight / 2) / anatZoom;
      // The live component keeps its own width while zoomed, so a zoom only draws it larger, never squeezes it to the
      // stage (and Inspect then draws it as large, not stretched).
      anatZoom = z; zoomSay(); zoomWidth();
      stageCol.style.setProperty('--pg-zoom', z);   // the live component at the same zoom, in its width's frame too, inspecting or not (the owner's, 8 December 2026)
      if (frameFit) frameFit();
      if (quiet) return;
      if (!inspecting) { zoomKeep(anchor); placeW(); return; }
      anatPan();
      drawAnatomy();
      if (anchor) zoomKeep(anchor);
      else { anatBox.scrollLeft = cx * z - anatBox.clientWidth / 2; anatBox.scrollTop = cy * z - anatBox.clientHeight / 2; }
      anatDim();   // the picked part's cut-out follows the zoom in the same frame
      placeW();   // the width's handles on the copy where the zoom left it, not where it was before
    }
    // Its own width read at 100%, again whenever it is drawn anew (a breakpoint, a prop): what it holds and the mode it is
    // in set that width, never the zoom.
    // A web component draws itself a moment after it is put here, and so do the ones inside it: read before that, a field
    // whose buttons were still empty kept the width of its label at every zoom. Read again once each has drawn, and only
    // while what is on the stage is the one it was read from.
    var zoomSettle = 0;
    function zoomLater() {
      var kid = preview.children.length === 1 && preview.firstElementChild, turn = ++zoomSettle; if (!kid) return;
      var made = [kid].concat(Array.prototype.slice.call(kid.querySelectorAll('*'))).filter(function (n) { return n.localName.indexOf('-') > 0; }); if (!made.length) return;
      var left = 6, again = function () {
        if (turn !== zoomSettle || anatZoom === 1 || preview.firstElementChild !== kid || !kid.isConnected || inspecting) return;
        var w = preview.style.getPropertyValue('--pg-zoom-w'), h = preview.style.getPropertyValue('--pg-zoom-h'), x = preview.scrollLeft, y = preview.scrollTop; zoomWidth(true);
        preview.scrollLeft = x; preview.scrollTop = y;   // measured in place: the part in view stays in view
        if (w !== preview.style.getPropertyValue('--pg-zoom-w') || h !== preview.style.getPropertyValue('--pg-zoom-h')) placeW();
        if (--left) setTimeout(again, left > 3 ? 32 : 160);
      };
      requestAnimationFrame(again);
    }
    function zoomWidth(settling) {
      if (!settling) zoomLater();
      var kid = preview.children.length === 1 && preview.firstElementChild;
      preview.classList.remove('pg-preview--zoomed'); preview.style.removeProperty('--pg-zoom-w'); preview.style.removeProperty('--pg-zoom-h'); preview.style.removeProperty('--pg-pan-x'); preview.style.removeProperty('--pg-pan-y');
      if (!kid || anatZoom === 1) { preview.style.removeProperty('--pg-zoom'); if (restNow) restNow(); return; }
      preview.style.setProperty('--pg-zoom', '1');   // laid out for the measure at 100%, never painted so
      var w = kid.offsetWidth, h = kid.offsetHeight;
      preview.style.removeProperty('--pg-zoom');
      // Zoomed, the stage is a canvas: half its own width and height of room round the component, so any point of it can
      // be held under the pointer, even while the component is still smaller than the stage.
      if (w) { preview.style.setProperty('--pg-pan-x', Math.round(preview.clientWidth / 2) + 'px'); preview.style.setProperty('--pg-pan-y', Math.round(preview.clientHeight / 2) + 'px'); preview.style.setProperty('--pg-zoom-w', w + 'px'); preview.style.setProperty('--pg-zoom-h', h + 'px'); preview.classList.add('pg-preview--zoomed'); }
      if (restNow) restNow();   // its entry, started again by the class it lost, never replayed
    }
    // + and − go to the next step up or down from wherever a pinch left it.
    function zoomStep(d) {
      var next = d > 0 ? ZOOMS.find(function (z) { return z > anatZoom + 0.001; }) : ZOOMS.slice().reverse().find(function (z) { return z < anatZoom - 0.001; });
      zoomTo(next == null ? anatZoom : next);
    }
    // A trackpad's pinch (and Ctrl or Cmd with the wheel) zooms smoothly, by how far it moved, at the pointer; one
    // drawing a frame, however many events come in it.
    var wheelZ = null, wheelAt = null, wheelHeld = null;
    function zoomWheel(e) {
      e.preventDefault();
      var from = wheelZ == null ? anatZoom : wheelZ, step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      wheelZ = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], from * Math.exp(-step * 0.01)));
      if (Math.abs(wheelZ - 1) < 0.02) wheelZ = 1;
      // The point under the pointer read as the pinch moves, never a frame later, when what is drawn may have moved.
      if (!wheelAt) requestAnimationFrame(function () { var z = Math.round(wheelZ * 100) / 100, at = wheelAt, held = wheelHeld; wheelAt = null; wheelZ = null; wheelHeld = null; zoomTo(z, false, at, held && held.x === at.x && held.y === at.y ? held : null); });
      wheelAt = { x: e.clientX, y: e.clientY }; wheelHeld = zoomFrom(wheelAt);
    }
    // Variants: each option drawn by the Playground itself (its own refresh), copied still and inert into its row, then
    // the Playground set back as it was. Each row names its prop and option; a click on Try it sets it in the Playground.
    var variantsBox = sec.querySelector('.pg-variants');
    // The Variants area: the grid of what each option changes, drawn when the area opens.
    function drawVariants() {
      if (!variantsBox || drawingVariants || !(OG && OG.cells.length)) return;
      drawingVariants = true; var keep = {}; Object.keys(state).forEach(function (k) { keep[k] = state[k]; }); var html = '';
      try { html = optionGridHTML(); } finally { Object.keys(keep).forEach(function (k) { state[k] = keep[k]; }); refresh(); drawingVariants = false; }
      variantsBox.innerHTML = html;
    }
    var drawingVariants = false;   // while every variant is drawn in turn, nothing else reacts to the redraws
    // Variants (the owner's, 8 December 2026): sets of properties already put together, a moment of choosing one. Each
    // group a set of choices: its combinations first (every mix of the props that show or hide a part, each drawn by the
    // component's own code; a mix its code draws the same as one before it, or draws empty, is one the code does not
    // allow, so it is left out), then each prop's options. An on/off prop its combinations already hold is not twice.
    // { title, quiet, items: [{ name, sets, unbuilt }] }; the combinations' group quiet, its title said but not shown.
    function variantGroups() {
      var keep = {}; Object.keys(state).forEach(function (k) { keep[k] = state[k]; });
      var groups = [], x = preview.scrollLeft, y = preview.scrollTop;
      drawingVariants = true;
      try {
        var shows = (c.controls || []).filter(function (p) { return p.type === 'BOOLEAN' && !!(p.on || p.off || p.part || p.showsPart) && /^(show|has)/i.test(p.label); }).slice(0, 4);
        if (shows.length >= 2) {
          var seenMix = {}, mixes = [];
          for (var mi = (1 << shows.length) - 1; mi >= 1; mi--) {
            var on = shows.filter(function (p, i) { return mi & (1 << i); });
            shows.forEach(function (p) { state[p.label] = on.indexOf(p) >= 0; }); refresh();
            var msrc = preview.firstElementChild; if (!msrc) continue;
            var drawn = msrc.textContent.trim() || msrc.querySelector('svg, img, input');
            var mkey = msrc.outerHTML.replace(/\s(id|for|aria-[a-z]+)="[^"]*"/g, '');
            if (!drawn || seenMix[mkey]) continue;
            seenMix[mkey] = true;
            var sets = {}; shows.forEach(function (p) { sets[p.label] = on.indexOf(p) >= 0; });
            mixes.push({ name: on.map(function (p) { var w = p.label.replace(/^(show|has)\s*/i, ''); return w.charAt(0).toUpperCase() + w.slice(1); }).join(' + ') + (on.length === 1 ? ' only' : ''), sets: sets });
          }
          shows.forEach(function (p) { state[p.label] = keep[p.label]; });
          if (mixes.length) groups.push({ title: 'Combinations', quiet: true, items: mixes });
        }
        var inMix = groups.length ? shows.map(function (p) { return p.label; }) : [];
        variantRows(c).forEach(function (p) {
          if (inMix.indexOf(p.label) >= 0) return;
          var items = [];
          (p.options || []).forEach(function (o) {
            var val = 'value' in o ? o.value : o.label, name = val === true ? 'On' : val === false ? 'Off' : optionName(o.label), sets = {}; sets[p.label] = val;
            if (o.unbuilt) { items.push({ name: name, sets: sets, unbuilt: true }); return; }
            items.push({ name: name, sets: sets });
          });
          state[p.label] = keep[p.label];
          groups.push({ title: p.label, items: items });
        });
      } finally { Object.keys(keep).forEach(function (k) { state[k] = keep[k]; }); refresh(); drawingVariants = false; preview.scrollLeft = x; preview.scrollTop = y; }   // drawn when the page is idle, never by the person: what they zoomed in on stays in view
      return groups;
    }
    // What each option changes, part by part (the contract's optionParts): a row a part, a column an option, each cell
    // the values that option changes on that part in Figma, said against the variant it starts on. The code's are measured
    // here, drawn by the Playground with and without the option: a value Figma changes on a part the code draws, and the
    // code does not, is marked; so is a binding Figma loses in that variant. A click on a cell draws the part both ways.
    var OG = c.optionParts || null, ogDrawn = {};
    var OG_CSS = { fills: ['background-color', 'color'], strokes: ['border-top-color'], opacity: ['opacity'], 'look:opacity': ['opacity'], strokeWeight: ['border-top-width'], 'look:border': ['border-top-width'],
      topLeftRadius: ['border-top-left-radius'], topRightRadius: ['border-top-right-radius'], bottomRightRadius: ['border-bottom-right-radius'], bottomLeftRadius: ['border-bottom-left-radius'],
      paddingTop: ['padding-top'], paddingRight: ['padding-right'], paddingBottom: ['padding-bottom'], paddingLeft: ['padding-left'], 'tree:pad': ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
      itemSpacing: ['column-gap', 'row-gap'], 'tree:gap': ['column-gap', 'row-gap'], fontSize: ['font-size'], 'look:size': ['font-size'], fontWeight: ['font-weight'], lineHeight: ['line-height'], letterSpacing: ['letter-spacing'], 'style:text': ['font-size', 'font-weight', 'line-height'], effects: ['box-shadow'], 'tree:hidden': ['display', 'visibility'] };
    var OG_WORDS = { fills: 'fill', strokes: 'border colour', effects: 'shadow', opacity: 'opacity', 'look:opacity': 'opacity', strokeWeight: 'border width', 'look:border': 'border width', topLeftRadius: 'corner', topRightRadius: 'corner', bottomRightRadius: 'corner', bottomLeftRadius: 'corner', paddingTop: 'padding top', paddingRight: 'padding right', paddingBottom: 'padding bottom', paddingLeft: 'padding left', 'tree:pad': 'padding', itemSpacing: 'gap', 'tree:gap': 'gap', fontSize: 'text size', 'look:size': 'text size', fontWeight: 'text weight', lineHeight: 'line height', letterSpacing: 'letter spacing', 'style:text': 'text style', 'tree:hidden': 'shown' };
    var ogWord = function (f) { return OG_WORDS[f] || (/^with:/.test(f) ? f.slice(5) : f); };
    var ogLow = function (x) { return String(x).trim().toLowerCase(); };
    // The Playground's control for a Figma axis, and the value it takes for one of its options.
    var ogCtl = function (axis) { return (c.controls || []).filter(function (p) { return p.type === 'VARIANT' && ogLow(p.label) === ogLow(axis); })[0] || null; };
    var ogVal = function (p, opt) { var o = (p.options || []).filter(function (x) { return ogLow(x.label) === ogLow(opt); })[0]; return o && !o.unbuilt ? ('value' in o ? o.value : o.label) : undefined; };
    // The component drawn by its code at rest, or with one option: a still copy, and each part's computed values.
    function ogDraw(axis, opt) {
      var set = {}; Object.keys(OG.rest).forEach(function (a) { var p = ogCtl(a); if (p) { var v = ogVal(p, a === axis ? opt : OG.rest[a]); if (v !== undefined) set[p.label] = v; } });
      if (axis && (!ogCtl(axis) || set[ogCtl(axis).label] === undefined)) return null;   // an option the code does not build, or no control sets
      Object.keys(set).forEach(function (k) { state[k] = set[k]; }); refresh();
      var root = preview.firstElementChild; if (!root) return null;
      var vals = {};
      OG.parts.forEach(function (pt) {
        var el = pt.place === '' ? root : pt.selector ? (root.matches(pt.selector) ? root : root.querySelector(pt.selector)) : null;
        if (!el) return;
        var cs = getComputedStyle(el), v = {}; Object.keys(OG_CSS).forEach(function (f) { OG_CSS[f].forEach(function (p) { v[p] = cs.getPropertyValue(p); }); });
        vals[pt.place] = v;
      });
      var copy = root.cloneNode(true); copy.setAttribute('inert', ''); copy.setAttribute('aria-hidden', 'true'); uniqueIds(copy);
      return { vals: vals, html: copy.outerHTML };
    }
    // Each Figma change in a cell with what the code does: 'same' (it changes too), 'differs' (it does not), or null
    // (the code's part is not paired, or the value is not one a browser draws).
    function ogMeasure() {
      var rest = ogDraw(null, null); ogDrawn.rest = rest;
      OG.cells.forEach(function (cell) {
        var key = cell.axis + '\u0000' + cell.option;
        if (!(key in ogDrawn)) ogDrawn[key] = rest ? ogDraw(cell.axis, cell.option) : null;
        var on = ogDrawn[key], a = rest && rest.vals[cell.place], b = on && on.vals[cell.place];
        cell._code = cell.changes.map(function (ch) {
          var props = OG_CSS[ch.field]; if (!a || !b || !props) return null;
          return props.some(function (p) { return a[p] !== b[p]; }) ? 'same' : 'differs';
        });
      });
    }
    function optionGridHTML() {
      if (!OG || !OG.cells || !OG.cells.length) return '';
      try { ogMeasure(); } catch (e) { /* drawn without the code's side */ }
      var cols = []; OG.cells.forEach(function (x) { if (!cols.some(function (k) { return k.axis === x.axis && k.option === x.option; })) cols.push({ axis: x.axis, option: x.option }); });
      var cellOf = function (pt, k) { return OG.cells.filter(function (x) { return x.place === pt.place && x.axis === k.axis && x.option === k.option; })[0] || null; };
      var head = '<tr><th scope="col">Part</th>' + cols.map(function (k) { return '<th scope="col">' + esc(k.axis) + ' ' + esc(k.option) + '</th>'; }).join('') + '</tr>';
      var body = OG.parts.map(function (pt) {
        return '<tr><th scope="row">' + esc(pt.name) + '</th>' + cols.map(function (k) {
          var x = cellOf(pt, k); if (!x) return '<td><span class="pg-dim">No change</span></td>';
          var lost = x.changes.some(function (ch) { return ch.lost; }), off = (x._code || []).some(function (v) { return v === 'differs'; });
          var words = x.changes.map(function (ch) { return ogWord(ch.field); }).filter(function (w, i, all) { return all.indexOf(w) === i; }).join(', ');
          return '<td>' + sysButton('button', words, ' data-og="' + OG.cells.indexOf(x) + '" aria-label="' + esc(pt.name + ' with ' + k.axis + ' ' + k.option + ': ' + words) + '"', 'cc-btn--s cc-btn--table') +
            (lost ? ' <span class="pg-missing">Binding lost</span>' : '') + (off ? ' <span class="pg-missing">Code differs</span>' : '') + '</td>';
        }).join('') + '</tr>';
      }).join('');
      var rest = Object.keys(OG.rest).map(function (a) { return a + ' ' + OG.rest[a]; }).join(', ');
      var notDrawn = (OG.notDrawn || []).map(function (x) { return x.axis + ' ' + x.option; });
      return '<div class="pg-inspect pg-variant-group pg-optgrid"><div class="pg-inspect-head"><h3>What each option changes</h3></div>' +
        '<p class="pg-par-sum">Each part as Figma draws it against where the component starts (' + esc(rest) + '), with the code\'s own drawing measured beside it. Choose a cell to draw that part both ways.' +
        (notDrawn.length ? ' No variant draws ' + esc(notDrawn.join(', ')) + ' with the rest as they start.' : '') + '</p>' +
        '<div class="pg-par-scroll"><table class="pg-par-table cc-optgrid"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div><div class="pg-optgrid-detail" hidden></div></div>';
    }
    // A cell chosen: the part drawn at rest and with the option, outlined, and each value said with what the code does.
    function ogShow(btn) {
      var cell = OG.cells[+btn.getAttribute('data-og')]; if (!cell) return;
      var place = cell.place, axis = cell.axis, opt = cell.option, pt = OG.parts.filter(function (p) { return p.place === place; })[0];
      var box = btn.closest('.pg-optgrid').querySelector('.pg-optgrid-detail'); if (!cell || !box) return;
      var stage = function (d, label) {
        if (!d) return '<div class="pg-variant-row"><div class="pg-ctl-label">' + esc(label) + '</div><p class="pg-empty">The code does not build it yet.</p></div>';
        var wrap = document.createElement('div'); wrap.innerHTML = d.html; var root = wrap.firstElementChild;
        var el = root && (place === '' ? root : pt.selector ? (root.matches(pt.selector) ? root : root.querySelector(pt.selector)) : null);
        if (el) el.classList.add('pg-optgrid-part');
        return '<div class="pg-variant-row"><div class="pg-ctl-label">' + esc(label) + '</div><div class="pg-variant-stage">' + wrap.innerHTML + '</div></div>';
      };
      var CODE = { same: 'The code changes it too.', differs: 'The code draws it the same.' };
      box.innerHTML = '<div class="pg-inspect-head"><h3>' + esc(pt.name + ' with ' + axis + ' ' + opt) + '</h3></div>' +
        stage(ogDrawn.rest, 'As it starts') + stage(ogDrawn[axis + '\u0000' + opt], axis + ' ' + opt) +
        '<table class="pg-par-table"><tbody>' + cell.changes.map(function (ch, i) {
          var code = (cell._code || [])[i];
          return '<tr><th scope="row">' + esc(ogWord(ch.field)) + '</th><td>' + esc((ch.from == null ? 'none' : ch.from) + ' → ' + (ch.to == null ? 'none' : ch.to)) + '</td><td>' +
            (ch.lost ? '<span class="pg-missing">Binding lost: bind it to a variable in this variant</span>' : code === 'differs' ? '<span class="pg-missing">' + CODE.differs + '</span>' : code === 'same' ? esc(CODE.same) : '<span class="pg-dim">' + (!ogDrawn.rest || !ogDrawn[axis + '\u0000' + opt] ? 'The code does not draw this option yet' : !pt.selector && place !== '' ? 'Its part is not paired with the code\'s' : 'Not a value the browser draws') + '</span>') + '</td></tr>';
        }).join('') + '</tbody></table>';
      box.hidden = false;
    }
    if (variantsBox) variantsBox.addEventListener('click', function (e) { var ogb = e.target.closest && e.target.closest('[data-og]'); if (ogb) ogShow(ogb); });
    function isCurrent(sets) { return Object.keys(sets).every(function (k) { return String(state[k]) === String(sets[k]); }); }
    // A variant chosen: its properties set together, the column's controls following.
    function applySets(sets) {
      Object.keys(sets).forEach(function (k) { state[k] = sets[k]; });
      Object.keys(syncs).forEach(function (k) { syncs[k](); });
      refresh(); markVariants();
    }
    // The list in the column (the owner's, 8 December 2026): the page's own list, each variant by its name, the one in the
    // Playground checked in each group; a click or Enter chooses it, the arrows move between them.
    var vList = sec.querySelector('.pg-vlist'), vGroups = null;
    function drawVList() {
      if (!vList || drawingVariants) return;
      vGroups = variantGroups();
      vList.innerHTML = vGroups.map(function (g, gi) {
        return '<div class="pg-vgroup" role="radiogroup" aria-label="' + esc(g.title) + '">' + (g.quiet ? '' : '<div class="pg-vgroup-name" aria-hidden="true">' + esc(g.title) + '</div>') + g.items.map(function (it, ii) {
          return '<div class="cc-dd-option pg-vitem" role="radio" aria-checked="false"' + (it.unbuilt ? ' aria-disabled="true" title="Figma has it, but the code does not build it yet"' : ' tabindex="-1" data-vi="' + gi + ':' + ii + '"') + '><span class="pg-vitem-name">' + esc(it.name) + '</span>' + FLY_CHECK + '</div>';
        }).join('') + '</div>';
      }).join('');
      markVariants();
    }
    // The pair the variant's settings would make with the rest of what is set, else null.
    function setsPair(sets) {
      var set = {}; Object.keys(state).forEach(function (k) { set[k] = state[k]; }); Object.keys(sets || {}).forEach(function (k) { set[k] = sets[k]; });
      return (c.neverTogether || []).filter(function (pr) {
        var ks = Object.keys(pr.props);
        return ks.some(function (k) { return Object.keys(sets || {}).some(function (s) { return low(s) === low(k); }); }) && ks.every(function (k) { var have = Object.keys(set).filter(function (s) { return low(s) === low(k); })[0]; return have != null && low(set[have]) === low(pr.props[k]); });
      })[0] || null;
    }
    function markVariants() {
      if (!vList || !vGroups) return;
      var items = vList.querySelectorAll('[data-vi]'), first = null, any = false;
      Array.prototype.forEach.call(items, function (el) {
        var at = el.getAttribute('data-vi').split(':'), it = vGroups[+at[0]].items[+at[1]], on = isCurrent(it.sets);
        el.setAttribute('aria-checked', on ? 'true' : 'false'); el.tabIndex = -1; if (!first) first = el; if (on && !any) { el.tabIndex = 0; any = true; }
        // A variant that would make, with what the others are set to, a pair the component never takes: listed, off, its
        // title saying why, as the property menus do.
        var pr = !on && setsPair(it.sets);
        var note = el.querySelector('.cc-dd-note');
        if (pr) { el.setAttribute('aria-disabled', 'true'); el.title = pairNote(pr, Object.keys(it.sets || {})[0] || '') + (pr.why ? ': ' + String(pr.why).replace(/\.$/, '') : ''); el.dataset.never = '1'; if (!note) { note = document.createElement('span'); note.className = 'cc-dd-note'; el.appendChild(note); } note.textContent = pairNote(pr, Object.keys(it.sets || {})[0] || ''); }
        else if (el.dataset.never) { el.removeAttribute('aria-disabled'); el.removeAttribute('title'); delete el.dataset.never; if (note) note.remove(); }
      });
      if (!any && first) first.tabIndex = 0;
      // The button says the variant in the Playground, as the page's other dropdowns say their choice (the owner's,
      // 8 December 2026): each group's checked one, or Custom when the properties set match none.
      var val = vBtn && vBtn.querySelector('.cc-dd-value');
      // An option left as the component has it says nothing of its own: Not set is said once, when nothing is set.
      var said = Array.prototype.filter.call(items, function (el) { return el.getAttribute('aria-checked') === 'true'; }).map(function (el) { return el.textContent; });
      if (val) val.textContent = said.filter(function (s) { return s !== 'Not set'; }).join(' · ') || said[0] || 'Custom';
    }
    if (vList) {
      var vPick = function (el) { if (el.getAttribute('aria-disabled') === 'true') return; var at = el.getAttribute('data-vi').split(':'); applySets(vGroups[+at[0]].items[+at[1]].sets); vOpen(false); if (vBtn) vBtn.focus({ preventScroll: true }); };
      vList.addEventListener('click', function (e) { var el = e.target.closest && e.target.closest('[data-vi]'); if (el) vPick(el); });
      vList.addEventListener('keydown', function (e) {
        var el = e.target.closest && e.target.closest('[data-vi]'); if (!el) return;
        var all = Array.prototype.slice.call(vList.querySelectorAll('[data-vi]')), at = all.indexOf(el), to = null;
        if (e.key === 'ArrowDown') to = all[Math.min(all.length - 1, at + 1)]; else if (e.key === 'ArrowUp') to = all[Math.max(0, at - 1)];
        else if (e.key === 'Home') to = all[0]; else if (e.key === 'End') to = all[all.length - 1];
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vPick(el); return; }
        if (to) { e.preventDefault(); all.forEach(function (x) { x.tabIndex = x === to ? 0 : -1; }); to.focus({ preventScroll: true }); }
      });
    }
    // Select variant opens the list under it and a choice closes it; Esc, or a click anywhere else, closes it too.
    var vBtn = sec.querySelector('.pg-vpick-btn');
    function vOpen(on) {
      if (!vList || !vBtn) return;
      vList.hidden = !on; vBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (!on) { document.removeEventListener('pointerdown', vOut, true); return; }
      if (vGroups) markVariants(); else drawVList();   // worked out once: opening it only marks the one in the Playground
      document.addEventListener('pointerdown', vOut, true);
      var at = vList.querySelector('[data-vi][tabindex="0"]'); if (at) at.focus({ preventScroll: true });
    }
    function vOut(e) { if (!e.target.closest || !e.target.closest('.pg-vpick')) vOpen(false); }
    if (vBtn) vBtn.addEventListener('click', function () { vOpen(vList.hidden); });
    // Worked out once, while the page is idle (every combination is drawn to find the ones the code allows): its choice
    // said from the start, and the list opens at once (the owner's, 8 December 2026).
    // Only while the Playground shows (drawn hidden, what it measures, its layers, came out empty), and never while the
    // component is being tried: each combination drawn puts a new element in the stage, so on a busy computer this came
    // between a press and its reading, the button pressed was gone, and it read as one that acts when pressed. Asked again
    // when a try ends and when the page is laid out.
    var vAsked = false;
    function vListSoon() {
      if (!vBtn || vGroups || vAsked) return;
      vAsked = true;
      (window.requestIdleCallback || setTimeout)(function vListIdle() { vAsked = false; if (!vGroups && !checking && preview.offsetParent && !preview.closest('.pg-offstage')) drawVList(); });
    }
    vListSoon();
    if (vList) vList.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); vOpen(false); vBtn.focus({ preventScroll: true }); } else if (e.key === 'Tab') vOpen(false); });
    refresh = (function (draw) { return function () { var r = draw.apply(this, arguments); if (!drawingVariants && !probing && !checking) markVariants(); return r; }; })(refresh);
    var anatPicked = null, anatPath = [];   // no hint line (the owner's, 8 December 2026): what is picked is said in the column
    // A slot is only a place for content: the control center marks it, and only the spacing the component gives it is its own.
    // Figma's slot frame holds only its spacing (its padding and the gap between what is put in it), checked against the
    // code's like every other part's; the rest of what shows there is the page's mark.
    function isSlot(el) { return el.classList.contains('pg-slot-area') || !!el.closest('.pg-slot-area') || (el.hasAttribute('data-slot') && !el.closest('.pg-preview')); }
    // What a picked part is drawn with, by its tokens: an icon's size and colour; else its padding, gap, fill, line,
    // corners, shadow, text style and colour (what it has of them).
    function pickedRows(el) {
      if (el.tagName.toLowerCase() === 'svg') { var r = el.getBoundingClientRect(), k = parseFloat((anatBox.querySelector('.pg-anat-wrap') || {}).style ? (anatBox.querySelector('.pg-anat-wrap').style.transform.match(/scale\(([\d.]+)\)/) || [0, 1])[1] : 1) || 1; return [['size', Math.round(r.width / k) + '×' + Math.round(r.height / k) + 'px'], ['colour', tok(el, getComputedStyle(el).color, 'color', c.name)]]; }
      return lookRows(el, false).filter(function (x) { return x[1] !== '-' && x[1] !== 'none' && x[1] !== 'transparent' && x[1] !== '0'; });
    }
    // ── Layers, and what is picked in the column (the owner's, 8 December 2026) ─────────────────────────────────────
    // The parts as a tree, read from the component as drawn: the anatomy's names (Figma's), else its first class. A part
    // that is another component of the system (a Button in a modal) is marked as one and opens one level: it is edited on
    // its own page. Properties never change with what is picked; Layers, Tokens and Code follow it.
    var anatCopy = null, anatLive = null, layersBox = sec.querySelector('.pg-layers'), pickBox = sec.querySelector('.pg-pick'), layerOpen = {}, wholeTokens = '', lastShown = null, pickedLayer = null, ghost = null;
    // What Inspect draws its marks over: its own copy, or the story where it is drawn.
    function anatOn() { return anatCopy || (anatLive && anatLive.isConnected ? anatLive : null); }
    function layerSrc() {
      var src = preview.firstElementChild; if (!src) return null;
      if ((c.motion && c.motion.overlay) || getComputedStyle(src).position === 'fixed') { var own = c.cls && src.querySelector(clsSel(clsName(c))); if (own) src = own; }
      return src;
    }
    // A tag that only holds a shadow root, with no look of its own, is not the component as drawn: the one element it draws is.
    function layerRoot(base) {
      if (!base) return null; if (c.only) { try { return base.querySelector(c.only) || base; } catch (err) { /* not a selector */ } }
      var cs = base.shadowRoot && getComputedStyle(base), one = cs && drawnParts(base);
      return one && one.length === 1 && cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.borderTopWidth === '0px' && cs.paddingTop === '0px' && cs.paddingLeft === '0px' ? one[0] : base;
    }
    function pathIn(base, el) { var p = []; while (el && el !== base) { var up = drawnUp(el); if (!up) return null; p.unshift(drawnKids(up).indexOf(el)); el = up; } return el === base ? p.join('.') : null; }
    function elAt(base, path) { var el = base; if (path) path.split('.').forEach(function (i) { el = el && drawnKids(el)[+i]; }); return el || null; }
    // The way down to a part, as Layers names it: each part around it from the component itself.
    function layerTrail(el) { var on = anatOn(), root = layerRoot(on), out = []; for (var n = el; n && on && drawnHolds(on, n); n = drawnUp(n)) { out.unshift({ name: layerName(n, root), path: pathIn(on, n) }); if (n === root) break; } return out; }
    function seenLayer(n) { var b = n.getBoundingClientRect(), ncs = getComputedStyle(n); return b.width > 1 && b.height > 1 && ncs.visibility !== 'hidden' && ncs.opacity !== '0' && ncs.display !== 'none'; }
    function instOf(n) {
      var own = clsName(c);
      return (COMPONENTS || []).find(function (o) { return o !== c && o.name !== c.name && (n.localName.indexOf('-') > 0 && o.api && o.api.tag === n.localName || o.cls && !/^#/.test(o.cls) && clsName(o) !== own && (function () { try { return n.matches(clsSel(clsName(o))); } catch (err) { return false; } })()); }) || null;
    }
    // The component it is drawn as: none for the element inside another's tag that draws that tag, already said by it.
    function instAt(n, root) { var o = n === root ? null : instOf(n), up = o && drawnUp(n); return up && up.shadowRoot && instOf(up) === o ? null : o; }
    function layerName(n, root) {
      if (n === root && n.getRootNode().host) return c.name;   // the one its tag draws: the component itself
      // Another component by what it says (Confirm), so two Buttons are told apart; its own name is beside it.
      var said = instAt(n, root) && (shownWords(n).trim().replace(/\s+/g, ' ') || n.getAttribute('aria-label') || n.getAttribute('title') || '');   // an icon-only one by its accessible name (Close)
      if (said && said.length <= 24) return said;
      var named = (c.anatomy || []).find(function (p) { return partsOf(root, p.selector).indexOf(n) >= 0; });
      if (named && !/^(frame|group|rectangle|ellipse|vector|instance)\s*\d+$/i.test(named.name)) return named.name;
      if (n.tagName.toLowerCase() === 'svg') return 'icon';
      if (n.classList.contains('pg-slot-area')) return n.getAttribute('data-slot-name') || 'slot';
      var known = systemClasses(), cl = Array.prototype.find.call(n.classList, function (k) { return known[k]; }) || n.classList[0];
      return cl || (n === root ? c.name : plainName(n));
    }
    var LAYER_MARK = { box: '<rect x="3" y="3" width="10" height="10" rx="1.5"/>', text: '<path d="M3.5 4h9M8 4v8.5"/>', icon: '<circle cx="8" cy="8" r="4.5"/>', slot: '<rect x="3" y="3" width="10" height="10" rx="1.5" stroke-dasharray="2 1.75"/>', inst: NAV_MARK.component };   // the menu's component mark
    function drawLayers() {
      if (!layersBox) return;
      // While inspecting, what the anatomy is drawn over (the Playground itself is hidden then): the same tree, the same paths.
      var base = inspecting && anatOn() || layerSrc(), root = layerRoot(base);
      if (!root) { layersBox.innerHTML = ''; return; }
      var rows = [], max = 160;
      (function walk(n, depth, inInst) {
        if (rows.length >= max) return;
        var path = pathIn(base, n), inst = instAt(n, root), kids = drawnParts(n).filter(seenLayer);
        var open = !inst || layerOpen[path] || (pickedLayer && pickedLayer.indexOf(path + '.') === 0);
        var mark = inst ? 'inst' : isSlot(n) ? 'slot' : n.tagName.toLowerCase() === 'svg' ? 'icon' : (!kids.length && shownWords(n).trim()) ? 'text' : 'box';
        rows.push('<div class="pg-layer' + (inst ? ' pg-layer--inst' : '') + '" role="treeitem" tabindex="-1" data-layer="' + esc(path) + '" aria-level="' + (depth + 1) + '" aria-selected="' + (pickedLayer === path ? 'true' : 'false') + '"' + (inst && kids.length ? ' aria-expanded="' + (open ? 'true' : 'false') + '"' : '') + ' style="padding-left: calc(var(--cc-space-s) + ' + depth + ' * var(--cc-space-m))">' +
          '<span class="pg-layer-caret"' + (inst && kids.length ? ' data-layer-open="' + esc(path) + '"' : '') + ' aria-hidden="true">' + (inst && kids.length ? (open ? '▾' : '▸') : '') + '</span>' +
          '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + LAYER_MARK[mark] + '</svg>' +
          '<span class="pg-layer-name"' + (inst ? ' title="' + esc(inst.name) + '"' : '') + '>' + esc(layerName(n, root)) + '</span></div>');   // a component told by its mark; its name on the line above when picked
        if (open && depth < 10 && !(n.tagName.toLowerCase() === 'svg')) kids.forEach(function (k) { walk(k, depth + 1, inInst || !!inst); });
      })(root, 0, false);
      layersBox.innerHTML = rows.join('');
      var sel = layersBox.querySelector('[aria-selected="true"]') || layersBox.firstElementChild; if (sel) sel.tabIndex = 0;
    }
    // A layer under the pointer outlined where it is drawn: the anatomy while inspecting, else the Playground.
    function layerGhost(path) {
      var col = anatBox && anatBox.parentNode; if (!col) return;
      var base = inspecting ? anatOn() : layerSrc(), el = path != null && base ? elAt(base, path) : null;
      if (!el || (!inspecting && preview.hidden)) { if (ghost) ghost.hidden = true; return; }
      if (!ghost) { ghost = document.createElement('div'); ghost.className = 'pg-layer-ghost'; ghost.setAttribute('aria-hidden', 'true'); col.appendChild(ghost); }
      var r = el.getBoundingClientRect(), c0 = col.getBoundingClientRect(), f0 = el.ownerDocument === document ? { left: 0, top: 0 } : storyIfr.getBoundingClientRect();   // a story's own page starts where its frame does
      ghost.style.left = r.left + f0.left - c0.left + 'px'; ghost.style.top = r.top + f0.top - c0.top + 'px'; ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px'; ghost.hidden = false;
    }
    // Picked from Layers: Inspect turned on, then the part found in the anatomy, one level at a time down to it.
    function pickLayer(path) {
      if (!inspecting && inspectBtn) inspectBtn.click();
      if (inspecting && anatOn() && elAt(anatOn(), path) === layerRoot(anatOn())) { anatPath = []; drawAnatomy(); return; }   // the top layer: the whole component
      anatPath = []; drawAnatomy();
      for (var d = 0; d < 12 && anatOn(); d++) {
        var target = elAt(anatOn(), path); if (!target) break;
        var hits = Array.prototype.filter.call(anatBox.querySelectorAll('.pg-anat-marks [data-hit]'), function (h) { return h._info && h._info.el; });
        var exact = hits.find(function (h) { return h._info.el === target; });
        if (exact) { if (anatPath[anatPath.length - 1] !== exact.getAttribute('data-hit')) anatPath.push(exact.getAttribute('data-hit')); break; }
        var round = hits.filter(function (h) { return h._info.el !== target && drawnHolds(h._info.el, target) && anatPath.indexOf(h.getAttribute('data-hit')) < 0 && (!anatPath.length || h.getAttribute('data-hit').indexOf(anatPath[anatPath.length - 1] + ' > ') === 0 || !/ > /.test(h.getAttribute('data-hit'))); });
        round.sort(function (q, z) { return drawnHolds(q._info.el, z._info.el) ? 1 : -1; });   // the deepest first
        if (!round.length) break;
        anatPath.push(round[0].getAttribute('data-hit')); drawAnatomy();
      }
      drawAnatomy();
    }
    if (layersBox) {
      layersBox.addEventListener('click', function (e) {
        var o = e.target.closest('[data-layer-open]');
        if (o) { var p = o.getAttribute('data-layer-open'); layerOpen[p] = !layerOpen[p]; drawLayers(); return; }
        var row = e.target.closest('[data-layer]'); if (row) pickLayer(row.getAttribute('data-layer'));
      });
      layersBox.addEventListener('keydown', function (e) {
        var row = e.target.closest('[data-layer]'); if (!row) return;
        var rows = Array.prototype.slice.call(layersBox.querySelectorAll('[data-layer]')), i = rows.indexOf(row), go = null;
        if (e.key === 'ArrowDown') go = rows[i + 1]; else if (e.key === 'ArrowUp') go = rows[i - 1];
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickLayer(row.getAttribute('data-layer')); return; }
        else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && row.hasAttribute('aria-expanded')) { e.preventDefault(); layerOpen[row.getAttribute('data-layer')] = e.key === 'ArrowRight'; drawLayers(); var back = layersBox.querySelector('[data-layer="' + row.getAttribute('data-layer') + '"]'); if (back) back.focus(); return; }
        if (go) { e.preventDefault(); rows.forEach(function (x) { x.tabIndex = -1; }); go.tabIndex = 0; go.focus(); layerGhost(go.getAttribute('data-layer')); }
      });
      layersBox.addEventListener('mouseover', function (e) { var row = e.target.closest('[data-layer]'); layerGhost(row ? row.getAttribute('data-layer') : null); });
      layersBox.addEventListener('mouseleave', function () { layerGhost(null); });
    }
    // The rules of the system's own CSS that draw a part, for Code when a part is picked; its HTML when none is read.
    // Those of the shadow root it is drawn in, where that is what styles it.
    function sheetsOf(el) { var r = el.getRootNode(), at = r && r.styleSheets ? r : document; return Array.prototype.slice.call(at.styleSheets).concat(Array.prototype.slice.call(at.adoptedStyleSheets || [])); }
    function cssFor(el) {
      var out = [];
      (function scan(list) {
        Array.prototype.forEach.call(list || [], function (rule) {
          if (out.length >= 8) return;
          if (rule.cssRules && !rule.selectorText) { scan(rule.cssRules); return; }
          var sel = rule.selectorText; if (!sel || /\b(cc|pg)-/.test(sel) || sel.indexOf('.') < 0) return;
          var hit = false; try { hit = el.matches(sel); } catch (err) { /* a selector the browser cannot match */ }
          if (!hit) return;
          var txt = rule.cssText, body = txt.slice(txt.indexOf('{') + 1, txt.lastIndexOf('}')).trim().split(/;\s*(?![^(]*\))/).filter(function (x) { return x.trim(); }).map(function (x) { return '  ' + x.trim() + ';'; }).join('\n');   // as written, its shorthands kept
          if (body) out.push(sel + ' {\n' + body + '\n}');
        });
      })([].concat.apply([], sheetsOf(el).map(function (sh) { try { return Array.prototype.slice.call(sh.cssRules); } catch (err) { return []; } })));
      return out.join('\n\n');
    }
    function pickSay(info, pathNames) {
      var el = info && info.el && anatOn() && drawnHolds(anatOn(), info.el) ? info.el : null;
      pickedLayer = el ? pathIn(anatOn(), el) : null;
      if (pickBox) {
        // Nothing picked: nothing said, but for a Storybook at another address, which Inspect cannot read: what it reads
        // instead, said once in the column (the hint line at the foot is gone, the owner's of 8 December 2026).
        if (!info) { var far = inspecting && FAR; pickBox.hidden = !far; pickBox.innerHTML = far ? '<p class="pg-pick-note">Your Storybook is at another address, which this page cannot read, so Inspect reads the page\'s own copy of it, drawn with the same props.</p>' : ''; }
        else {
          // One line (the owner's, 8 December 2026: the crumb and the card were too much): the component's name, back to the
          // whole (Escape, a click on the empty stage or the top layer do the same); the part's name; when it is another
          // component, that component's mark and its name, linked to its page.
          var own = null, host = el;
          while (host && host !== anatOn()) { own = instOf(host); if (own) break; host = drawnUp(host); }
          var name = el ? layerName(el, layerRoot(anatOn())) : (info.what || info.name);
          var steps = el ? layerTrail(el).slice(1, -1) : [];   // between the component and the part: its parts, said quietly
          pickBox.innerHTML = '<span class="pg-pick-trail"><button type="button" class="cc-btn-link" data-pick-clear title="Back to the whole component">' + esc(c.name) + '</button>' +
            steps.map(function (t) { return '<span aria-hidden="true">›</span><span>' + esc(t.name) + '</span>'; }).join('') + '</span><b class="pg-pick-name">' + esc(name) + '</b>' +
            (own ? (function () {
              var mark = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + NAV_MARK.component + '</svg>';
              // Another page: the link pill, its arrow after the words (the owner's, 8 December 2026).
              return HAS_PAGE[own.name] ? '<a class="cc-btn cc-btn--s pg-pick-inst" href="#' + cid(own.name) + '" title="Open its page">' + mark + '<span class="cc-link-words">' + esc(own.name) + '</span>' + LINK_GO + '</a>' : '<span class="pg-pick-inst">' + mark + esc(own.name) + '</span>';
            })() : '');
          pickBox.hidden = false;
        }
      }
      // Tokens and Code follow what is picked; the whole component's again when nothing is.
      if (!info) { if (tTokens && wholeTokens) tTokens.innerHTML = wholeTokens; if (lastShown) showCode(lastShown); codeTitle(null); }
      else {
        var rows = el ? (isSlot(el) ? [['what', 'a placeholder for content, which brings its own look']].concat(pickedRows(el).filter(function (r) { return /^(padding|gap)\b/.test(r[0]); })) : pickedRows(el)) : [[info.what, info.value]];
        if (tTokens) tTokens.innerHTML = '<thead><tr><th scope="col">Property</th><th scope="col">Value</th></tr></thead><tbody>' + (rows.length ? rowsHTML(rows) : '<tr><td colspan="2">Nothing of its own</td></tr>') + '</tbody>';
        if (el) { var css = cssFor(el); codeEl.textContent = css || ''; if (!css) codeEl.innerHTML = codeColours(htmlCode(el)); codeTitle(css ? 'CSS' : 'HTML'); }
      }
      drawLayers();
    }
    function codeTitle(t) { var h = sec.querySelector('.pg-code-title'); if (h) h.textContent = t || (c.api && c.api.tag ? 'Code' : 'HTML'); }
    if (pickBox) pickBox.addEventListener('click', function (e) {
      if (e.target.closest('[data-pick-clear]')) { anatPath = []; drawAnatomy(); }
    });
    // A click picks a part; one inside the part picked goes a level down; the part picked again goes a level up.
    function pickAnatomy(key) {
      var at = anatPath.indexOf(key);
      if (at >= 0) anatPath = anatPath.slice(0, at);   // picked again: back to the part around it
      else {
        var parent = key.lastIndexOf(' > ') > 0 ? key.slice(0, key.lastIndexOf(' > ')) : null, pi = parent ? anatPath.indexOf(parent) : -1;
        anatPath = pi >= 0 ? anatPath.slice(0, pi + 1).concat(key) : [key];
      }
      drawAnatomy();
    }
    // A click outside the component (the stage around it) lets go of what is picked.
    sec.addEventListener('keydown', function (e) { if (e.key === 'Escape' && inspecting && anatPath.length && !e.defaultPrevented && (anatBox.contains(e.target) || (layersBox && layersBox.contains(e.target)) || (pickBox && pickBox.contains(e.target)))) { anatPath = []; drawAnatomy(); } });   // Escape: the whole component again
    if (anatBox) anatBox.addEventListener('click', function (e) { var h = e.target.closest && e.target.closest('.pg-anat-marks [data-hit]'); if (!h) { if (anatPath.length) { anatPath = []; drawAnatomy(); } return; } e.preventDefault(); pickAnatomy(h.getAttribute('data-hit')); });
    // Figma beside the code: the Figma image of the variant set (its variant props equal to the Playground's), beside a
    // still copy of the component as drawn, or over it, as much of it as the slider says. A variant Figma has no image
    // of is said so, never shown with another's.
    var compareEl = sec.querySelector('.pg-compare'), compareMode = 'side';
    function shotFor() {
      var best = null, bestN = -1, atDefault = props.every(function (p) { return p.type !== 'VARIANT' || state[p.label] === byDefault(p); });
      (c.figmaShots || []).forEach(function (sh) {
        if (!sh.variant) { if (atDefault && bestN < 0) { best = sh; bestN = 0; } return; }
        var n = 0, ok = Object.keys(sh.variant).every(function (k) {
          var p = props.find(function (q) { return q.type === 'VARIANT' && low(q.label) === low(k); });
          if (!p) return true;
          n++; return low(state[p.label]) === low(sh.variant[k]);
        });
        if (ok && n > bestN) { best = sh; bestN = n; }
      });
      return best;
    }
    function drawCompare() {
      if (!compareEl) return;
      compareEl.hidden = !compareOn;
      if (!compareOn || !cur) return;
      var body = compareEl.querySelector('.pg-compare-body'), sh = shotFor(), amount = compareEl.querySelector('input[type="range"]');
      compareEl.querySelector('.pg-compare-amount').hidden = compareMode !== 'over' || !sh;
      if (!sh) { body.innerHTML = '<div class="cc-empty" role="status">' + emptyHTML('none', 'No Figma image yet', 'Figma has no image of this variant yet' + ((c.figmaShots || []).length ? ' (it has ' + c.figmaShots.length + ' of others)' : '') + '.') + '</div>'; return; }
      var src = preview.firstElementChild;
      if ((c.motion && c.motion.overlay) || getComputedStyle(src).position === 'fixed') { var own = c.cls && src.querySelector(clsSel(clsName(c))); if (own) src = own; }
      var copy = src.cloneNode(true), w = src.getBoundingClientRect().width;
      if (w) { copy.style.width = w + 'px'; copy.style.boxSizing = 'border-box'; }
      copy.setAttribute('inert', ''); copy.setAttribute('aria-hidden', 'true');
      uniqueIds(copy);
      var img = '<img loading="lazy" class="pg-compare-img" alt="' + esc(c.name + ' in Figma') + '" src="' + esc(sh.src) + '" width="' + Math.round(sh.w) + '" height="' + Math.round(sh.h) + '">';
      // A small one drawn larger, both by the same amount, so a pixel of difference can be seen.
      var k = Math.max(1, Math.min(4, Math.floor(120 / Math.max(1, sh.h, src.getBoundingClientRect().height))));
      // Figma draws it in the mode its frame uses there; the page's own mode switch brings the code to the same one.
      var larger = '<p class="pg-empty">' + (k > 1 ? 'Both drawn ' + k + ' times larger. ' : '') + 'Figma\'s image is in the mode its frame uses in Figma. Switch ' + esc((AXES.find(function (a) { return a.attr !== 'data-size'; }) || { label: 'the mode' }).label) + ' in the playground to match it.</p>';
      if (compareMode === 'side') {
        body.innerHTML = larger + '<div class="pg-compare-row"><div class="pg-compare-fig"><div class="pg-ctl-label">Figma</div><div class="pg-compare-stage"><div class="pg-compare-layer">' + img + '</div></div></div><div class="pg-compare-fig"><div class="pg-ctl-label">Code</div><div class="pg-compare-stage"><div class="pg-compare-layer pg-compare-code"></div></div></div></div>';
        body.querySelector('.pg-compare-code').appendChild(copy);
        Array.prototype.forEach.call(body.querySelectorAll('.pg-compare-layer'), function (l) { l.style.zoom = k; });
      } else {
        body.innerHTML = larger + '<div class="pg-compare-row"><div class="pg-compare-stage"><div class="pg-compare-layer pg-compare-over">' + img + '<div class="pg-compare-cut"></div></div></div></div>';
        var layer = body.querySelector('.pg-compare-layer'); layer.insertBefore(copy, layer.firstChild); layer.style.zoom = k;
        var cut = function () { var x = +amount.value; layer.querySelector('.pg-compare-img').style.clipPath = 'inset(0 ' + (100 - x) + '% 0 0)'; layer.querySelector('.pg-compare-cut').style.left = x + '%'; };
        amount.oninput = cut; cut();
      }
    }
    if (compareEl) {
      var cmpBar = compareEl.querySelector('.pg-compare-bar');
      segItems(cmpBar).forEach(function (b) { segSelect(b, b.dataset.v === compareMode); b.addEventListener('click', function () { compareMode = b.dataset.v; segItems(cmpBar).forEach(function (x) { segSelect(x, x === b); }); drawCompare(); }); });
    }
    // The Accessibility area: the Accessibility page's own table, drawn from the items the data gives and those this
    // page's run finds (a11yArea, 30-its-accessibility.js), with when the last audit ran above it.
    var a11yEl = sec.querySelector('.pg-a11y'), a11yNote = sec.querySelector('.pg-a11y-note');
    // What this browser tried before (kept on the Status page) shows at once, until this page tries it again.
    var liveItems = (c.__a11y && c.__a11y.liveItems) || [], liveNow = (c.__a11y && c.__a11y.live) || null;
    // The parts of what is drawn that hold words (its label, its description), by their own class, for the rows a person
    // checks on its words.
    function textParts() {
      var root = cur || preview, out = [];
      if (!root) return out;
      root.querySelectorAll('*').forEach(function (k) {
        if (k.closest('svg') || !Array.prototype.some.call(k.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); })) return;
        var cl = (typeof k.className === 'string' && k.className.split(/\s+/).filter(function (x) { return x && !/^(cc-|pg-)/.test(x); })[0]) || '';
        var nm = cl ? (cl.replace(new RegExp('^' + (c.cls || c.name).replace(/^[#.]/, '') + '[-_]*', 'i'), '') || cl).replace(/^\w/, function (x) { return x.toUpperCase(); }) + ' part' : 'text';
        if (out.indexOf(nm) < 0) out.push(nm);
      });
      return out.slice(0, 4);
    }
    // The theme these results were found in: once another is chosen they are not its results, so what that theme has of
    // its own is shown instead, and a try that was under way is let go.
    var ranIn = A11Y_THEME;
    function a11yRender(live) {
      if (!a11yEl) return;
      if (ranIn !== A11Y_THEME) {
        liveItems = ((c.__a11y && c.__a11y.liveItems) || []).slice(); liveNow = (c.__a11y && c.__a11y.live) || null;
        if (!checking) ranIn = A11Y_THEME;
      } else if (live !== undefined) liveNow = live;
      var tp = textParts(); if (tp.length || !c.__textParts) c.__textParts = tp;   // before it is drawn: the parts kept with its results
      if (liveNow && !liveNow.at) liveNow.at = new Date().toISOString();
      var wasLive = c.__a11y && c.__a11y.live;   // what the lists already show for it
      if (liveNow) c.__a11y = { items: (c.a11y ? a11yStaticItems(c, liveNow) : []).concat(liveItems), live: liveNow, liveItems: liveItems.slice(), baked: !!(c.__a11y && c.__a11y.baked && c.__a11y.live === liveNow) };
      a11yArea(a11yEl, c);
      if (liveNow && liveNow !== wasLive) { fillTodoSoon(); if (!checking) keepA11y(); }   // drawn again only when what it found changed   // the Status page and the Accessibility page list what it shows
      // Its tab carries its state, as its Status row says it, once the browser has tried it.
      var accNow = componentStates(c).acc;
      tabItemState(sec.querySelector('.pg-areas'), 'a11y', accNow); areaNA(sec.querySelector('.pg-area[data-area="a11y"]'), accNow);
      labelCells(a11yEl);
      // Nothing to fix or to check in its criteria at A and AA, the checks a person makes included, and none still being
      // tried: it meets WCAG 2.2 at A and AA, said with how much of that rests on a person's word.
      var a11yRows = a11yEl.querySelector('.cc-a11y-table tbody').rows, n = {};
      Array.prototype.forEach.call(a11yRows, function (r) { n[r.dataset.status] = (n[r.dataset.status] || 0) + 1; });
      function saidRest(rows) {
        var said = 0;
        Array.prototype.forEach.call(rows, function (r) { if (r.hasAttribute('data-said')) said++; });
        return said ? ' \u00b7 ' + said + (said === 1 ? ' criterion on a person\'s word' : ' criteria on a person\'s word') : '';
      }
      var meets = !n.todo && !n.check && !n.pending && n.done ? esc('Meets WCAG 2.2 at level A and AA' + saidRest(a11yRows) + '.') : '';
      var ch = c.a11y && c.a11y.checked;
      // Only what a row cannot say: when each check ran is in its own row.
      a11yNote.innerHTML = [meets, liveNow && liveNow.standIn ? esc(liveNow.standIn) : '', !ch ? '' : ch.notRead ? '<span class="cc-mx-why">' + esc('The last audit (' + when(ch.at) + ') could not try it: ' + plainWhy(ch.why) + '. Run the audit again once that is fixed.') + whyTip(ch.why) + '</span>' : '',
        (c.a11y && c.a11y.excused || []).length ? esc('Not asked of it, ' + c.a11y.excused.map(function (x) { return x.says + ' (' + x.reason + ')'; }).join(' · ') + '.') : ''].filter(Boolean).join(' ');
      a11yNote.hidden = !a11yNote.textContent;
      stickHeight(sec);   // its chips, now filled, measured for the table's head under them
    }
    a11yRender(liveNow);
    // Every variant tried in the browser (checkLive, below), its rows in the Accessibility table.
    var liveSig = null, checking = false, areaNow = null;
    // The page's modes and settings, each read by its own name on the root (the system's modes, its theme, the control
    // center's light or dark) and nothing else there. The root also carries what the page is doing: the count this very
    // check raises as it starts (data-cc-trying), the page scrolled, a size measured again. Any of them read as a new mode
    // ended the try at its first redraw, so what a component does when used was never tried, and half a try was kept.
    var modesSig = function () {
      var root = document.documentElement, says = ['data-cc-scheme', 'data-cc-content', 'data-brand', 'data-ts-theme'].map(function (n) { return n + '=' + root.getAttribute(n); });
      AXES.forEach(function (a) { says.push(a.classes ? a.values.filter(function (v) { return v.value && root.classList.contains(v.value); }).map(function (v) { return v.value; }).join('+') : a.attr + '=' + root.getAttribute(a.attr)); });
      return says.join();
    };
    // Whether this component's page is being tried, counted on the page (pageTrying).
    var setChecking = function (on) { if (checking === on) return; checking = on; pageTrying(on); if (!on) { giveBack(); vListSoon(); } };
    // Every variant, as Parity lists everything the component has: each one tried on the live component whenever the
    // Accessibility area shows (the Playground laid out out of sight for it, one task, nothing painted), the text
    // contrast measured in each colour mode too, and what each check found said once, with the variants it holds in.
    // Every combination when there are 32 or fewer, else each option on its own beside the defaults. The Playground is
    // drawn again as it was set.
    function a11yCombos() {
      var axes = variantRows(c).map(function (p) { return { label: p.label, opts: (p.options || []).filter(function (o) { return !o.unbuilt; }).map(function (o) { return { label: o.label === '' ? 'Not set' : o.label, val: 'value' in o ? o.value : o.label }; }) }; }).filter(function (a) { return a.opts.length; });
      var total = axes.reduce(function (n, a) { return n * a.opts.length; }, 1), combos = [];
      if (total <= 32) (function rec(i, set, names) {
        if (i === axes.length) { combos.push({ set: set, name: names.join(', ') || 'as it is' }); return; }
        axes[i].opts.forEach(function (o) { if (pairWith(set, axes[i].label, o.val)) return; var next = {}; Object.keys(set).forEach(function (k) { next[k] = set[k]; }); next[axes[i].label] = o.val; rec(i + 1, next, names.concat(axes[i].label + '=' + o.label)); });
      })(0, {}, []);
      else { combos.push({ set: {}, name: 'its defaults' }); axes.forEach(function (a) { a.opts.forEach(function (o) { var one = {}; one[a.label] = o.val; combos.push({ set: one, name: a.label + '=' + o.label }); }); }); }
      // And once as it is in error, where that is an on or off of its own: what a field owes a person then (its input saying
      // so, its message joined to it) shows in no other variant.
      props.filter(function (p) { return p.type === 'BOOLEAN' && /^(is|has)?[\s_-]*(invalid|error)$/i.test(p.label) && !byDefault(p); }).slice(0, 1).forEach(function (p) { var bad = {}; bad[p.label] = true; combos.push({ set: bad, name: p.label }); });
      return { combos: combos, every: total <= 32 };
    }
    // The Status page has every component tried in the background, as its Accessibility area does; cb when it is done.
    var bgRun = null;
    sec._a11yRun = function (cb) {
      if (ALL || !a11yEl || !cur) { cb(); return; }
      // Before the page has loaded the check waits for the load: so does cb, never told it is done with nothing tried.
      if (!pageShown(function () { sec._a11yRun(cb); })) return;
      // A check already under way (the area was just opened) ends first; then every variant is tried again for this one.
      if (checking) { var before = bgRun; bgRun = function () { if (before) before(); sec._a11yRun(cb); }; return; }
      bgRun = cb; liveSig = null; checkLive();
      if (!checking && bgRun) { var f = bgRun; bgRun = null; f(); }   // nothing left running after it
    };
    // A try that ended in another theme than it began in: nothing of it is kept, and this theme's own is run.
    function themeLeft() {
      if (ranIn === A11Y_THEME) return false;
      a11yRender();
      if (bgRun) { var f = bgRun; bgRun = null; f(); } else setTimeout(checkLive, 0);
      return true;
    }
    function checkLive() {
      if (!checking && ranIn !== A11Y_THEME) a11yRender();
      if (ALL || !a11yEl || !cur || (areaNow !== 'a11y' && !bgRun)) return;
      if (!bgRun && c.__a11y && c.__a11y.live) return;   // tried already, by the build or in this browser: its results stand
      // Tried once the page has started: the system's scripts, which run after this one, add their own elements, and one
      // added during a hover would be taken for what the hover shows.
      if (checkLive.waiting || !pageShown(function () { checkLive.waiting = false; checkLive(); })) { checkLive.waiting = true; return; }
      // A mode or a setting changed while what it does was being tried: that try ends, and every variant is tried again.
      var sig0 = modesSig();
      if (wcagStop && sig0 !== liveSig) wcagStop('again');
      // A page not shown is tried only by the sweep (bgRun). Ending that try handed the page back to the sweep, which put
      // it away, and a new try started here on a page with no box: every control in it read as not focusable, with no
      // role (in Chrome with reduced motion, as on Windows).
      if (!bgRun && (sec.hidden || !sec.getClientRects().length)) return;
      if (checking) return;
      var sig = modesSig();
      if (sig === liveSig) return;
      // What stands for a component is never measured as the component: said instead, with why.
      var apart = standInWhy(c, cur);
      if (apart) { liveSig = sig; liveItems = []; a11yRender({ ran: {}, tried: 0, standIn: apart, whole: true }); return; }
      setChecking(true); liveSig = sig; ranIn = A11Y_THEME;
      var play = sec.querySelector('[data-area="play"]'), keep = {}, wasPreview = preview.hidden, wasPlay = play.hidden;
      Object.keys(state).forEach(function (k) { keep[k] = state[k]; });
      var colours = AXES.filter(function (a) { return a.scoped && a.attr !== 'data-size' && !a.classes; });
      var keptAttrs = colours.map(function (a) { return [a.attr, preview.getAttribute(a.attr)]; });
      var modeSets = [[]];
      colours.forEach(function (a) { var next = []; modeSets.forEach(function (ms) { a.values.forEach(function (v) { if (v.value) next.push(ms.concat([[a, v]])); }); }); if (next.length) modeSets = next; });
      // Colours read as they settle in each mode, never halfway through a component's own transition.
      play.hidden = false; play.classList.add('pg-offstage'); preview.hidden = false; preview.classList.add('pg-still');
      var plan = a11yCombos(), groups = [], byKey = {}, lowest = null, failing = 0, measured = 0, wran = {}, wkinds = {}, spoken = {}, spokenOrder = [], facts = [], factsBy = {}, untried = [];
      // Each variant is drawn, then measured once the system's own scripts have answered the change: their observers add
      // roles, Tab stops, names and wiring a moment after it is drawn, as in a product, so it is never measured in the
      // same step it is drawn in. A message to the page itself is the next task without a timer's wait.
      var settle = function (fn) { var ch = new MessageChannel(); ch.port1.onmessage = function () { ch.port1.close(); fn(); }; ch.port2.postMessage(0); };
      // Ended while its variants are measured, by the person opening another area of its page: nothing of it is kept, and
      // it is tried another time.
      var gone = false;
      tryStop = function () { gone = true; tryStop = null; restore(); liveItems = []; notFinished('left'); if (bgRun) { var g = bgRun; bgRun = null; g(); } };
      var restore = function () {
        keptAttrs.forEach(function (k) { if (k[1] == null) preview.removeAttribute(k[0]); else preview.setAttribute(k[0], k[1]); });
        play.classList.remove('pg-offstage'); play.hidden = gone ? !ALL && areaNow !== 'play' : wasPlay; preview.hidden = wasPreview; preview.classList.remove('pg-still');
        Object.keys(keep).forEach(function (k) { state[k] = keep[k]; });
        Object.keys(syncs).forEach(function (k) { syncs[k](); });
        refresh();
        setChecking(false);
      };
      // again: how it is tried once the person leaves; it answers false then, and the variants wait for it.
      var measure = function (cb, again) {
        // Never while a person is on a control of the page (the Brand choice, the search, a filter): the check moves the
        // focus to each control it tries, which would close their list or take their typing. It waits until they leave.
        // Any control of the page a person is on (a field, a list, the Status page's filter, a menu it opened), not only a
        // field: wherever the focus is outside what is being tried, it stays there.
        var busy = document.activeElement, inPage = busy && busy !== document.body && busy !== document.documentElement && !preview.contains(busy) && !(busy.closest && busy.closest('.pg-offstage'));
        // One the person cannot see any more (a closed panel gave the focus back to a button on a page since hidden) is
        // left until the browser's next frame takes it away: no one is on it, so nothing waits for it.
        if (inPage && (!document.contains(busy) || !busy.getClientRects().length)) inPage = false;
        // Nor one where the focus only rests (personHolds): a row a closed panel gave it back to, the page's title the
        // route moved it to, a button pressed. Waiting on it held the try for as long as the person stayed: its rows read
        // "Being tried in this browser…" for minutes, and every component after it too.
        if (inPage && !personHolds(busy)) inPage = false;
        // The build's own run has no person on the page: nothing to wait for.
        // It waits for them to leave it: its blur, or, as the sweep waits on a person (personBusy, every half second), the
        // moment it is no longer theirs. A control drawn again or hidden under them (a row of the Accessibility page
        // redrawn as a try ends, a page left, a panel closed onto a row since replaced) never blurs, and the variant
        // waiting on it waited for good: its try stayed "Being tried in this browser…" and every component after it too.
        if (inPage && !BAKING) {
          var left = false, leave = function () { if (left) return; left = true; setTimeout(again, 50); };
          busy.addEventListener('blur', leave, { once: true });
          (function stillOn() { if (left) return; if (document.activeElement !== busy || !busy.isConnected || !busy.getClientRects().length || !personHolds(busy)) leave(); else setTimeout(stillOn, 500); })();
          return false;
        }
        // Not laid out or not visible: nothing measured here would be about the component, so the variant is left untried.
        if (!canSee()) { untried.push(cb.name); return; }
        var root = preview.firstElementChild || cur, tb = document.createElement('tbody');
        // Whether it holds anything a person acts on, or a field, in any variant: what asks of controls and fields only
        // applies then.
        var all0 = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
        if (all0.some(function (el) { return el.matches('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[contenteditable=""],[contenteditable=true],[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[role=slider],[role=spinbutton],[role=combobox],[role=textbox],[role=searchbox]'); })) wran.control = 1;
        if (all0.some(function (el) { return el.matches('input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]),select,textarea,[role=textbox],[role=searchbox],[role=combobox],[role=spinbutton],[contenteditable=""],[contenteditable=true]'); })) wran.field = 1;
        try { tb.innerHTML = liveA11yHTML(root, c.a11y); } catch (e) { tb.innerHTML = a11yRow('check', 'In the browser', 'It could not be tried here.', '', FROM_PAGE); }
        // Its control as a screen reader is given it in this variant (its role, where its name comes from, the states it
        // announces, whether Tab reaches it, the keys it answers), kept with the results for its contract: the same facts
        // once, with the variants they hold in.
        if (window.__wcag21 && window.__wcag21.facts) try {
          var fx = window.__wcag21.facts(root), kd = liveA11yHTML.keys || [];
          fx.keys = fx.keys.concat(kd.filter(function (k, i) { return fx.keys.indexOf(k) < 0 && kd.indexOf(k) === i; }));
          var fk = JSON.stringify(fx);
          if (!factsBy[fk]) { factsBy[fk] = { f: fx, when: [] }; facts.push(factsBy[fk]); }
          factsBy[fk].when.push(cb.set);
        } catch (e) { /* the other variants' facts stand */ }
        // WCAG 2.1 (wcag-page.js): what its markup and its CSS show in this variant.
        if (window.__wcag21) try {
          var w = window.__wcag21.check(root, { name: c.name, example: true, takes: c.takes || [] }), byKind = {};
          w.ran.forEach(function (k) { wran[k] = 1; });
          // What a screen reader says on each control, gathered across the variants (the same words said once).
          (w.spoken || []).forEach(function (sp) { if (!spoken[sp.says]) { spoken[sp.says] = []; spokenOrder.push(sp.says); } spoken[sp.says].push(cb.name); });
          w.findings.forEach(function (f) { (byKind[f.kind] = byKind[f.kind] || []).push(f.desc); });
          Object.keys(byKind).forEach(function (k) {
            wkinds[k] = Math.max(wkinds[k] || 0, byKind[k].length);
            tb.insertAdjacentHTML('beforeend', a11yRow('todo', 'In the browser', esc(wcagTitle(k, byKind[k].length) + '. ' + wcagFix(k)) + placesTag(byKind[k].map(placeOf)), wcagLabelOf(wcagScOf(k)), FROM_PAGE));
          });
        } catch (e) { untried.push(cb.name); }   // the rest of the table stands
        // The same check with only the words of its control differing (Tab reaches "Text", Tab reaches "Description")
        // is one row: what it found, in the variants it holds in.
        Array.prototype.forEach.call(tb.rows, function (tr) {
          var html = tr.cells[1].innerHTML, plain = html.replace(/"[^"]*"/g, '"…"');
          var key = tr.dataset.status + '|' + plain + '|' + tr.cells[3].textContent;
          if (!byKey[key]) { byKey[key] = { st: tr.dataset.status, html: html, plain: plain, wcag: tr.cells[3].textContent, where: [], sets: [] }; groups.push(byKey[key]); }
          if (byKey[key].html !== html) byKey[key].mixed = true;
          byKey[key].where.push(cb.name); byKey[key].sets.push(cb.set);
        });
        modeSets.forEach(function (ms) {
          ms.forEach(function (m) { preview.setAttribute(m[0].attr, m[1].value); });
          var lo = contrastLowest(root); if (!lo) return;
          measured++; if (lo.ratio < lo.need) failing++;
          if (!lowest || lo.ratio / lo.need < lowest.ratio / lowest.need) { lowest = lo; lowest.where = cb.name + ms.map(function (m) { return ' · ' + (m[1].label || m[1].value); }).join(''); }
        });
        keptAttrs.forEach(function (k) { if (k[1] == null) preview.removeAttribute(k[0]); else preview.setAttribute(k[0], k[1]); });
      };
      (function step(i) {
        if (gone) return;
        if (i >= plan.combos.length) { restore(); return finish(); }
        var cb = plan.combos[i];
        try {
          props.forEach(function (p) { state[p.label] = byDefault(p); });
          Object.keys(cb.set).forEach(function (k) { state[k] = cb.set[k]; });
          refresh();
        } catch (e) { plan.combos.slice(i).forEach(function (x) { untried.push(x.name); }); restore(); return finish(); }   // drawn no further: what was tried stands, and the rest is said
        // The next variant waits while this one waits for the person to leave a control, so none is left untried.
        var tryIt = function () { if (gone) return; var waits = false; try { waits = measure(cb, tryIt) === false; } catch (e) { if (untried.indexOf(cb.name) < 0) untried.push(cb.name); }   /* the rest are tried */ if (!waits) step(i + 1); };
        settle(tryIt);
      })(0);
      function finish() {
        tryStop = null;
        var n = plan.combos.length, scope = function (where) {
          if (where.length === n) return esc(n === 1 ? '' : plan.every ? ' In all ' + n + ' variants.' : ' In every option.');
          return ' In ' + namePills(where);   // HTML: the variants a list of pills
        };
        // Each check's result as an item under its criterion, with the variants it holds in; the text contrast as one.
        // A control with no name only where an on/off prop hides its words (an icon-only button, a box with no text): it
        // fails as it is, and what to do is said: the product that uses it that way names it there.
        liveItems = groups.map(function (g) { var say = g.st === 'todo' && /has no name a screen reader can read/.test(g.html) ? namedWhereUsed(g.sets, props) : ''; return { sc: scOfLabel(g.wcag), label: g.wcag, st: g.st, todo: say, html: (g.mixed ? g.plain.replace(/: "…"/g, ', on what each variant shows').replace(/"…"/g, 'its control') : g.html) + scope(g.where), from: FROM_PAGE }; }).filter(function (it) { return it.sc; });
        // What a screen reader says on its controls, in the variants tried: the words a person hears, name, role, state.
        if (spokenOrder.length) liveItems.push({ sc: '4.1.2', label: wcagLabelOf('4.1.2'), st: 'done', from: FROM_PAGE,
          html: 'A screen reader says ' + spokenOrder.slice(0, 8).map(function (t) { return '“' + esc(t) + '”' + (spoken[t].length < n && n > 1 ? ' (in ' + namePills(spoken[t]) + ')' : ''); }).join(', ') + (spokenOrder.length > 8 ? ', and ' + (spokenOrder.length - 8) + ' more' : '') + '.' });
        if (lowest) liveItems.push({ sc: '1.4.3', label: 'WCAG 1.4.3 Contrast (Minimum) (AA)', st: failing ? 'todo' : 'done', from: FROM_PAGE, html: failing
          ? esc((Math.floor(lowest.ratio * 10) / 10).toFixed(1)) + ':1 on "' + esc(lowest.words) + '" in ' + esc(lowest.where) + ', needs ' + lowest.need + ':1. Too low in ' + failing + ' of ' + measured + ' variants and colour modes.'
          : 'Text at least ' + esc((Math.floor(lowest.ratio * 10) / 10).toFixed(1)) + ':1 in all ' + measured + ' variants and colour modes (the lowest on "' + esc(lowest.words) + '" in ' + esc(lowest.where) + '), needs ' + lowest.need + ':1.' });
        var live = { ran: wran, tried: n };
        if (untried.length) live.untried = untried;
        if (facts.length) live.facts = facts;
        if (themeLeft()) return;
        // Not one variant could be measured: there is no result, and the page says that rather than what it lacks.
        if (untried.length >= n) { liveItems = []; notFinished('cut'); if (bgRun) { var g = bgRun; bgRun = null; g(); } return; }
        // Shown once what it does when used is tried too, never half way.
        if (window.__wcag21 && a11yEl) wcagUse(plan, live); else { live.whole = !untried.length; a11yRender(live); }
        if (!checking && bgRun) { var f = bgRun; bgRun = null; f(); }   // nothing left to try after it (no in-page checks)
      }
    }
    // What it does when used (WCAG 2.1, wcag-page.js interact): what shows on hover or focus, what taking the focus or
    // changing a value does, whether a press acts before the release. Tried on the first six variants, one at a time,
    // out of sight as the rest; its rows join the table and the criteria above are counted again.
    var wcagStop = null, tryStop = null;
    // Whether what is being tried is laid out and visible. Asked of the stage, never of the component, which may be
    // hidden by its own right (a closed dialog).
    function canSee() { return !!(preview.isConnected && preview.getClientRects().length && getComputedStyle(preview).visibility !== 'hidden'); }
    // A try that ended with no result: nothing of it is shown or kept. how: 'cut' when it could not be measured, which its
    // rows say, or 'left' when the person moved on, which leaves it still to try.
    function notFinished(how) {
      c.__a11y = { items: c.a11y ? a11yStaticItems(c) : [], live: null };
      c.__a11y[how] = true; if (how === 'left') liveSig = null;
      a11yRender(null);
    }
    function wcagUse(plan, live) {
      if (!window.__wcag21 || !a11yEl) return;
      setChecking(true);
      var stopped = false;
      var play = sec.querySelector('[data-area="play"]'), keep = {}, wasPreview = preview.hidden;
      Object.keys(state).forEach(function (k) { keep[k] = state[k]; });
      play.hidden = false; play.classList.add('pg-offstage'); preview.hidden = false;
      // Six variants that can be used: one drawn disabled (nothing in it takes the focus, an input or a press) is passed
      // over while others remain.
      var all = plan.combos, combos = [], found = {}, order = [];
      var usable = function (root) { return [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))).some(function (el) { return el.matches && el.matches('a[href],button,input,select,textarea,summary,[tabindex],[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=option],[role=menuitem],[role=slider],[role=spinbutton],[data-tip],[aria-describedby]') && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('[disabled],[aria-disabled="true"]'); }); };
      var unused = [];   // the variants that can be used and could not be tried
      // how: none when every variant was reached, 'left' when the person moved on, 'again' when a mode changed and the
      // try starts over at once (checkLive), for whoever waits on it.
      var done = function (how) {
        if (stopped) return;
        stopped = true; wcagStop = null;
        live.usedN = combos.length;
        play.classList.remove('pg-offstage'); play.hidden = !ALL && areaNow !== 'play'; preview.hidden = wasPreview;
        Object.keys(keep).forEach(function (k) { state[k] = keep[k]; });
        Object.keys(syncs).forEach(function (k) { syncs[k](); });
        refresh();
        setChecking(false);
        if (how === 'again') { liveItems = []; return; }
        if (themeLeft()) return;
        if (how === 'left') { liveItems = []; notFinished('left'); if (bgRun) { var g = bgRun; bgRun = null; g(); } return; }
        if (unused.length) live.unused = unused;
        live.whole = !live.untried && !unused.length;
        order.forEach(function (key) {
          var f = found[key];
          liveItems.push({ sc: f.sc, label: wcagLabelOf(f.sc), st: 'todo', from: FROM_PAGE, html: esc(wcagTitle(f.kind, 1) + '. ' + wcagFix(f.kind) + (f.where.length === combos.length ? (combos.length > 1 ? ' In all ' + combos.length + ' variants tried.' : '') : ' In ')) + (f.where.length === combos.length ? '' : namePills(f.where)) + placesTag([placeOf(f.desc)]), tasks: stepsHere(((WCAG && WCAG.tasks) || {})[f.kind]) });
        });
        a11yRender(live);
        if (bgRun) { var f = bgRun; bgRun = null; f(); }
      };
      // Leaving the area, or a new mode, ends it at once: the Playground is drawn again as set.
      wcagStop = done;
      var retried = {};   // how many times each variant was started again after a person stopped it
      (function next(i) {
        if (stopped) return;
        if (i >= all.length || combos.length >= 6) { if (!combos.length && all.length) combos.push(all[0]); return done(); }
        if (!canSee()) { all.slice(i).forEach(function (x) { unused.push(x.name); }); return done(); }   // put away meanwhile: nothing more to measure
        props.forEach(function (p) { state[p.label] = byDefault(p); });
        Object.keys(all[i].set).forEach(function (k) { state[k] = all[i].set[k]; });
        refresh();
        var root = preview.firstElementChild || cur;
        if (!usable(root)) return next(i + 1);
        combos.push(all[i]);
        var cb = all[i];
        // Never while a person is on a control of the page outside it: tried once they leave it; one they take mid-way
        // stops the try, which runs again from this variant once they leave.
        // The build's own run has no person: the focus its component's script moves is never taken for one.
        var personOn = function () { if (BAKING) return null; var a = document.activeElement; return a && a !== document.body && a !== document.documentElement && !preview.contains(a) && !(a.closest && a.closest('.pg-offstage')) && personHolds(a) ? a : null; };
        // A variant stopped by a person is tried again once they leave, three times at most: then it is left untried and
        // the rest go on, so a component whose own script keeps moving the focus never holds the others up.
        retried[i] = (retried[i] || 0);
        var later = function () { if (++retried[i] > 3) { unused.push(cb.name); setTimeout(function () { if (!stopped) next(i + 1); }, 0); return; } setTimeout(function () { if (stopped) return; if (personOn()) later(); else next(i); }, 400); };
        if (personOn()) { combos.pop(); later(); return; }
        // Its keys (arrows, Home and End, Escape, Tab in a modal) only where the system's own script is on the page.
        window.__wcag21.interact(root, { wait: 200, triggers: 6, keys: !!document.querySelector('script[data-system-script]'), person: !BAKING, host: document.querySelector('.cc-layout'), stage: preview }).then(function (r) {
          r.ran.forEach(function (k) { live.ran[k] = 1; });
          r.findings.forEach(function (f) {
            var key = f.kind + '|' + f.desc;
            if (!found[key]) { found[key] = { kind: f.kind, sc: f.sc, desc: f.desc, where: [] }; order.push(key); }
            found[key].where.push(cb.name);
          });
        }, function (e) { if (e && e.interrupted) { combos.pop(); later(); throw e; } combos.pop(); unused.push(cb.name); }).then(function () { if (!stopped) next(i + 1); }, function () {});
      })(0);
    }
    // Per-component mode controls, inside the playground: only the axes that nest, so this preview can differ from the
    // page. The sizing mode (Desktop, Phone) at its top left, the colour mode and any other collection at its bottom right; they are the
    // system's modes, not the component's props. The stage keeps room for them above and below the component.
    var stageCol = sec.querySelector('.pg-preview-col'), barBottom = sec.querySelector('.pg-stage-bar--tools');   // one bar since the owner's of 8 December 2026: the zoom at its right
    if (stageCol && AXES.some(function (a) { return a.scoped; })) {
      var slots = stageCol.querySelectorAll('.pg-stage-mode');
      [function (a) { return a.scoped && a.attr === 'data-size'; }, function (a) { return a.scoped && a.attr !== 'data-size'; }].forEach(function (which, i) {
        if (!AXES.some(which)) return;
        var row = SGModes.controls(preview, function (axis) { if (axis && axis === sizeAxis) { sizeChosen = true; SIZE_W = WIDTH === 'fit' ? null : WIDTH; } refresh(); if (inspecting) requestAnimationFrame(drawAnatomy); }, which);
        slots[i].appendChild(row); offs.push(SGModes.register(row));   // let go with its page
        // In the dock's field: a select drawn without a frame of its own (the shared in-field look).
        if (!slots[i].classList.contains('pg-stage-size')) Array.prototype.forEach.call(row.querySelectorAll('.cc-select-wrap'), function (w) { w.classList.add('cc-select-wrap--in-field'); });   // the size, at the top left, a select of its own (the owner's, 8 December 2026)
      });
    }
    // The bottom bar shows while it holds something: the colour mode, a button that plays how it moves (at its left), or
    // what the inspector picked.
    // Two bars (the owner's, 8 December 2026), every control in them one height (a button's, 40px): at the top, the
    // component's own actions at the left, its sizing mode and the toggles of how to look at it at the right; at the
    // foot, All variants and the colour mode at the left, how to pick in Inspect beside them, the zoom at the right.
    // Each bar shows while it holds something.
    function bottomBar() {
      var top = sec.querySelector('.pg-stage-bar--tools');
      // One bar (the owner's, 8 December 2026): the size and the component's own actions at the left, All variants, the
      // colour mode and the zoom at the right; the tools down the stage's left side.
      if (top) top.hidden = !top.querySelectorAll('.pg-stage-mode > *, .pg-stage-tools > *').length;
      if (zoomBox) zoomSay();   // the zoom always, the live component as the anatomy (the owner's, 8 December 2026)
    }
    var inspecting = false;
    // Zoomed and scrolled, it stays where it was looked at (the owner's, 9 December 2026): a mode, a theme or a prop
    // changed draws it again, and the stage's width changing on the way would put it back at its corner. Where it was
    // is read as the control is used, anywhere on the page, and given back once the new drawing has settled. Its own
    // zoom and panning move it on purpose and are left alone.
    (function () {
      var keep = function (e) {
        var bx = preview.classList.contains('pg-preview--zoomed') ? preview : anatBox && anatBox.classList.contains('pg-anatomy--zoomed') ? anatBox : null;
        if (!bx || !sec.isConnected || !(bx.scrollLeft || bx.scrollTop)) return;
        if (e.target.closest && e.target.closest('.pg-zoom, .pg-preview, .pg-anatomy, .pg-wsize')) return;
        var x = bx.scrollLeft, y = bx.scrollTop, until = performance.now() + 700, own = false;
        var mine = function () { own = true; };   // scrolled or dragged by hand meanwhile: that wins
        bx.addEventListener('wheel', mine, { once: true, passive: true }); bx.addEventListener('pointerdown', mine, { once: true });
        var back = function () {
          if (own) return;
          if (bx.scrollLeft !== x || bx.scrollTop !== y) { bx.scrollLeft = x; bx.scrollTop = y; }
          if (performance.now() < until) requestAnimationFrame(back); else { bx.removeEventListener('wheel', mine); bx.removeEventListener('pointerdown', mine); }
        };
        requestAnimationFrame(back);
      };
      onG(document, 'click', keep, true); onG(document, 'change', keep, true); onG(document, 'input', keep, true);
    })();
    bottomBar();
    // The tools down the left start under the bar, however many lines the bar takes.
    if (barBottom && window.ResizeObserver) new ResizeObserver(function () { stageCol.style.setProperty('--pg-bar-h', (barBottom.hidden ? 0 : barBottom.offsetTop + barBottom.offsetHeight) + 'px'); }).observe(barBottom);
    var cur = null;   // the element the props act on, as last drawn
    var leaves = {};   // the part each text prop wrote into, as last drawn
    // What the person did in the component that no prop holds (a radio chosen in a group, words typed, an option picked):
    // kept when it is drawn again (a mode changed, a prop set), as the same component keeps it in a product. Only what
    // they changed from the markup's own, and never on a draw the page makes to check or picture its variants.
    function usedState(e) {
      return Array.prototype.map.call(e.querySelectorAll('input, select, textarea'), function (k) {
        if (k.tagName === 'SELECT') return k.selectedIndex !== Array.prototype.findIndex.call(k.options, function (o) { return o.defaultSelected; }) ? { index: k.selectedIndex } : null;
        if (/^(checkbox|radio)$/i.test(k.type)) return k.checked !== k.defaultChecked ? { checked: k.checked } : null;
        return k.value !== k.defaultValue ? { value: k.value } : null;
      });
    }
    function keepUsed(e, used) {
      var ks = e.querySelectorAll('input, select, textarea');
      if (!used || used.length !== ks.length) return;   // another markup: nothing to say which is which
      used.forEach(function (u, i) {
        if (!u) return;
        var k = ks[i];
        if ('index' in u && k.tagName === 'SELECT') k.selectedIndex = u.index;
        else if ('checked' in u && /^(checkbox|radio)$/i.test(k.type)) k.checked = u.checked;
        else if ('value' in u && k.tagName !== 'SELECT') k.value = u.value;
      });
    }
    var playNext = false;   // the next drawing plays its entry (Play entry)
    // Shown again (the page opened, its tab back in view), it stands where it rests too: an entry the browser starts
    // when the stage appears is finished at once, so the stage never jumps as the page opens (the owner's, 8 December
    // 2026). Only Play entry lets it run (entryRun, until it ends).
    var entryRun = false, entryEnd = function () { entryRun = false; };
    // Every entry the browser has just started again (a zoom back to 100%, the stage shown again after Inspect) finished
    // at once, before a frame is painted.
    var restNow = function () {
      if (entryRun || playNext || !preview.getAnimations) return;
      preview.getAnimations({ subtree: true }).forEach(function (an) { var tm = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null; if (tm && isFinite(tm.endTime) && an.playState !== 'finished') an.finish(); });
    };
    preview.addEventListener('animationstart', function (e) {
      if (entryRun || playNext || !e.target.getAnimations) return;
      e.target.getAnimations().forEach(function (an) { if (an.animationName !== e.animationName) return; var tm = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null; if (tm && isFinite(tm.endTime)) an.finish(); });
    });
    preview.addEventListener('animationend', entryEnd); preview.addEventListener('animationcancel', entryEnd);
    function refresh() {
      setTimeout(placeW, 0);   // the width handles follow what is drawn
      setTimeout(function () { sayBare(); }, 0);   // and whether anything shows
      // The stage takes the colour mode set here, its surface and checker light or dark with the component on it.
      var stageBg = sec.querySelector('.pg-preview-col'); if (stageBg) stageBg.style.colorScheme = '';   // read as the system says it, never as it was set here before
      var stageCs = drawnScheme(preview);   // a system that names no colour scheme too: its own text colour says which
      if (stageBg) stageBg.style.colorScheme = stageCs;
      // What sits on the stage in the stage's own mode, so it reads on it whatever the page's: its tools, its corners and
      // the zoom too (the owner's, 8 December 2026: a mode changed, the buttons on the stage change with it).
      var stageSch = /dark/.test(stageCs) && !/light/.test(stageCs) ? 'dark' : /light/.test(stageCs) && !/dark/.test(stageCs) ? 'light' : (document.documentElement.getAttribute('data-cc-content') || 'light');
      if (stageBg) stageBg.classList.toggle('pg-stage-light', stageSch === 'light');   // a light stage beside the page's column needs no line between them (the owner's, 8 December 2026)
      Array.prototype.forEach.call(sec.querySelectorAll('.pg-preview-col > :is(.pg-wsize, .pg-anat-dim, .pg-stage-bar, .pg-stage-corner, .pg-zoom)'), function (n) { n.setAttribute('data-cc-scheme', stageSch); });
      var used = !drawingVariants && !probing && !checking && cur && preview.contains(cur) ? usedState(cur) : null;
      preview.innerHTML = '';
      var inIt = fills.filter(function (f) { return put[f.label]; });
      var drawn = drawFor(c, state, inIt.length === 1 && put[inIt[0].label] !== 'empty' && inIt[0].slot, inIt.length === 1 && put[inIt[0].label] === 'text'), e = baseElement(c, drawn.markup);
      var filledSo = !!drawn.filled;
      preview.appendChild(e);
      attachShadows(preview);   // its own styles now, not a moment later: what follows reads where it sits (a dialog fixed to the window)
      sayMix(!!(drawn && drawn.added));
      // A component that takes its width from where it is placed (a divider line) draws nothing in a centred stage:
      // it gets the stage's width, as it would in a product's row.
      if (!e.children.length && !e.textContent.trim() && e.getBoundingClientRect().width < 1) e.style.width = '100%';
      // Centred in the playground: a margin the instance has in its product (where it sits there) is not its own.
      e.style.margin = '0';
      // One that only grows because the stage is a row (a form item round a short field), and paints nothing there: as wide as
      // what it draws, so that is centred. What needs the width it is given (a field as wide as its form) keeps it.
      var gcs = getComputedStyle(e);
      if (parseFloat(gcs.flexGrow) > 0 && e.children.length && !e.shadowRoot && /^rgba\(.*, 0\)$|^transparent$/.test(gcs.backgroundColor) && gcs.borderTopWidth === '0px') {
        var ends = Array.prototype.filter.call(e.querySelectorAll('*'), function (n) { return !n.children.length; }), wide = function () { return ends.map(function (n) { return Math.round(n.getBoundingClientRect().width); }).join(); }, wideAt = wide();
        e.style.flexGrow = '0'; if (wide() !== wideAt) e.style.flexGrow = '';
      }
      // One as tall as the place it is put in (a card that fills its cell: height 100%) stands at the top of an empty
      // stage: as tall as what it draws, so that is centred. One whose parts take the height too (a page's shell), or that
      // paints its own ground, keeps it.
      if (!e.style.height && /^rgba\(.*, 0\)$|^transparent$/.test(gcs.backgroundColor) && gcs.backgroundImage === 'none' && gcs.borderTopWidth === '0px') {
        var inner = Array.prototype.filter.call((e.shadowRoot || e).querySelectorAll('*'), function (n) { return n.getClientRects().length; }), tall = function () { return inner.map(function (n) { return Math.round(n.getBoundingClientRect().height); }).join(); }, tallAt = tall(), was = e.getBoundingClientRect().height;
        if (inner.length && was > 1) { e.style.height = 'auto'; if (tall() !== tallAt || e.getBoundingClientRect().height > was - 2) e.style.height = ''; }
      }
      // One the code lets grow to fill its place, up to a width (a dialog's max-width), shrinks in a centred stage: drawn
      // as wide as Figma fixes it, never wider than the code allows or the stage has room for.
      if (c.figmaWidth && e.getBoundingClientRect().width < c.figmaWidth - 1) {
        var grows = false;
        for (var k = e, d = 0; k && d < 4 && !grows; k = k.firstElementChild, d++) { var mw = parseFloat(getComputedStyle(k).maxWidth); grows = mw >= c.figmaWidth - 1; }
        if (grows) e.style.width = 'min(100%, ' + c.figmaWidth + 'px)';
      }
      // Hidden at rest until a class shows it (a tooltip): shown, as it is seen in use. One fixed to the window
      // (a tooltip at the pointer), not an overlay: drawn in place in the playground.
      var ecs = getComputedStyle(e);
      if (c.cls && (ecs.opacity === '0' || ecs.visibility === 'hidden')) { var sc = showClass(c); if (sc) { e.classList.add(sc); e.style.transition = 'none'; } }
      if (!(c.motion && c.motion.overlay)) outOfItsCorner(e);
      // It is then the window of whatever is fixed inside it (a dialog's box, on a phone), which would else cover the page.
      if (ecs.position === 'fixed' && !(c.motion && c.motion.overlay)) { e.style.position = 'relative'; e.style.inset = 'auto'; e.style.contain = 'layout'; }
      // So is one that holds something fixed to the window (a side navigation and the shade behind it): the stage is its
      // window, as tall as the stage has room for, or it would cover the page.
      else if (ecs.position !== 'fixed') {
        var pinned = [e, e.shadowRoot].filter(Boolean).reduce(function (l, at) { return l.concat(Array.prototype.slice.call(at.querySelectorAll('*'))); }, []).filter(function (k) { return getComputedStyle(k).position === 'fixed'; });
        if (pinned.length) {
          e.style.contain = 'layout';
          // One that only holds a layer still closed (the wrapper of a date field's calendar) shows nothing, so it asks for no
          // room: given the stage's height, a field's label stood far above its box.
          var closed = function (k) { return k.children.length > 0 && /^rgba\(.*, 0\)$|^transparent$/.test(getComputedStyle(k).backgroundColor) && Array.prototype.every.call(k.children, function (x) { var xcs = getComputedStyle(x); return xcs.visibility === 'hidden' || xcs.display === 'none' || xcs.opacity === '0'; }); };
          if (pinned.some(function (k) { var kcs = getComputedStyle(k); return !closed(k) && k.style.position !== 'fixed' && (kcs.visibility !== 'hidden' || getComputedStyle(e).visibility === 'hidden') && kcs.display !== 'none'; })) { e.style.width = '100%'; e.style.minHeight = 'calc(var(--pg-stage-h, 360px) - 2 * var(--pg-stage-room, 0px))'; }
        }
      }
      // A component that lives inside another (one segment of a segmented control): drawn once, inside its parent,
      // and its props act on it, not on the parent.
      // A part that is not a selector the browser parses draws the whole, so one bad name never stops the page.
      if (c.only) { var ones = []; try { ones = Array.prototype.slice.call(e.querySelectorAll(c.only)); } catch (err) { /* not a selector */ } if (ones.length) { ones.slice(1).forEach(function (k) { k.remove(); }); e = ones[0]; } }
      cur = e;
      keepUsed(e, used);   // before the props, so one the person set in the controls still decides its own part
      var written = [], hidden = []; leaves = {};
      // Shows, hides and options first, text last, so a part a show prop draws gets its text.
      props.slice().sort(function (a, b) { return (a.type === 'TEXT') - (b.type === 'TEXT'); }).forEach(function (p) {
        var v = state[p.label];
        // Disabled on: the native controls in it are disabled too, as a product sets them, so Tab passes them by and a
        // screen reader says so; a look of disabled alone leaves them working.
        // One its own build drew disabled is as that drawing has it (a file button that only says so).
        if (/^\s*disabled\s*$/i.test(p.label) && (p.type === 'BOOLEAN' || p.type === 'VARIANT') && ((drawn && drawn.added) || !renderedWith(c, p, p.type === 'BOOLEAN' ? true : v))) {
          var off = p.type === 'BOOLEAN' ? !!v : /^(true|yes|on)$/i.test(String(v));
          // Off, what it drew disabled of its own (the first page's "Previous") stays so: only a component disabled whole is let go.
          var ctls = [e].concat(Array.prototype.slice.call(e.querySelectorAll('input, button, select, textarea'))).filter(function (k) { return /^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(k.tagName); });
          if (off || ctls.every(function (k) { return k.disabled; })) ctls.forEach(function (k) { k.disabled = off; });
        }
        if (p.type === 'VARIANT') (p.options || []).forEach(function (o) { applyEffect(e, o, o.label === v, c.built); });
        else if (p.type === 'BOOLEAN') {
          if (p.on || p.off) {
            applyEffect(e, p.on, !!v, c.built); applyEffect(e, p.off, !v, c.built);
            if (v && p.part && !partsOf(e, p.part).some(function (k) { return k !== e; })) addPart(e, p);   // an off modifier's part no instance holds
          }
          else if (p.part && !(drawn && drawn.added) && renderedWith(c, p, !!v)) { /* its build drew it so: with its part, or without */ }
          else if (p.part) {
            var have = v ? partsOf(e, p.part).filter(function (k) { return k !== e; }) : wordsOff(e, p, props) || partsOf(e, p.part).filter(function (k) { return k !== e; });
            if (!v) { have.forEach(function (k) { if (/^hide[A-Z]/.test(p.prop || '')) unseen(k); else k.remove(); }); hidden = hidden.concat(lastCompound(p.part)); }
            else if (!have.length && !(c.built && !!v === !!p.default)) addPart(e, p);   // no instance in the products has it: drawn from the code's own CSS
          }
        } else if (p.type === 'TEXT' && (p.fromCode || p.within)) {
          // A text only its build draws (no part in the contract): written where the build drew its default words.
          var was = String(p.default || (v && p.sample) || ''), drawn = leaves[p.label] && deepHolds(e, leaves[p.label]) ? leaves[p.label] : wordsAt(e, was);
          if (drawn) { setText(drawn, v); written.push(drawn); leaves[p.label] = drawn; }
          else saidAt(e, was).forEach(function (x) { x[0].setAttribute(x[1], v); });
        } else if (p.type === 'TEXT' && v) {
          if (lastCompound(p.part).some(function (x) { return hidden.indexOf(x) >= 0; })) return;   // its show prop is off
          if (filledSo && !wordsAt(e, String(p.default))) return;   // what fills it stands where these words were
          if (c.built && p.prop === p.label && unsaidIn(c, state, p, 'default')) return;   // the code writes no words here now
          var shown = leaves[p.label] && e.contains(leaves[p.label]) ? leaves[p.label] : drawnText(c, e, p);
          if (shown === false) return;
          if (shown) { if (/^(INPUT|TEXTAREA)$/.test(shown.tagName)) { if (shown.getAttribute('value') === String(p.default)) { shown.value = v; shown.setAttribute('value', v); } else if (shown.placeholder !== String(p.default)) { if (shown.value === String(p.default)) shown.value = v; } else shown.placeholder = v; } else setText(shown, v); written.push(shown); return; }
          // Its default words, given to its build, are nowhere in what it drew: the component says none of them here.
          if (c.built && String(v) === String(p.default)) return;
          // Its own part missing from the instance (a class the code styles): drawn, never written into another part.
          if (/^\.[\w-]+$/.test(lastCompound(p.part)[0]) && !partsInOrder(e, p.part).some(function (k) { return k !== e && written.indexOf(k) < 0; })) { addPart(e, p); return; }
          var leaf = textLeaf(e, p.part, written);   // a part another text prop already wrote is not this one's
          if (leaf.tagName === 'INPUT') { if (/value/i.test(p.label)) { leaf.value = v; leaf.setAttribute('value', v); } else leaf.placeholder = v; }
          else setText(leaf, v);
          written.push(leaf); leaves[p.label] = leaf;
        }
      });
      if (!drawn.filled) applyFills(e);
      // A control the instance named by aria-label (an icon-only button in a product) that the props now give visible
      // words: its words name it, as voice control expects (WCAG 2.5.3), so the old name goes.
      if (!drawn.filled && !c.built) [e].concat(Array.prototype.slice.call(e.querySelectorAll('[aria-label]'))).forEach(function (k) {
        var given = k.getAttribute('aria-label'), shown = (k.textContent || '').replace(/\s+/g, ' ').trim();
        if (given && shown && /^(BUTTON|A)$/.test(k.tagName) && given.toLowerCase().indexOf(shown.toLowerCase()) < 0) k.removeAttribute('aria-label');
      });
      if (!(c.motion && c.motion.overlay)) { roomOfItsLayer(e); requestAnimationFrame(function () { if (cur === e && e.isConnected) roomOfItsLayer(e); }); }   // again once laid out: drawn while its page was still hidden, nothing has a size
      if (anatZoom !== 1) zoomWidth();   // zoomed: its own width as this mode and these props draw it, once it is drawn: read before, it kept the width of what stood there until then
      inspect(e);
      drawSlots();
      drawnWidth = (preview.firstElementChild && preview.firstElementChild.getBoundingClientRect().width / anatZoom) || drawnWidth;
      if (AREA === 'variants' && !drawingVariants) requestAnimationFrame(drawVariants);
      dependents();
      if (STORY && !drawingVariants && !probing && !checking) storySync();   // never in the middle of a check that draws every variant in turn
      // Drawn again (a prop, a mode, the theme changed), it shows where it rests: its entry animation is for Play entry
      // and Open alone, never a redraw, so it never slides in again under a change (the owner's, 8 December 2026). A
      // motion that runs for ever (a spinner) keeps running.
      if (!playNext && preview.getAnimations) preview.getAnimations({ subtree: true }).forEach(function (a) { var t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null; if (t && isFinite(t.endTime)) a.finish(); });
      playNext = false;
    }
    // A control whose prop the code uses only while another is on (labelContent with showLabel on, alignment with
    // fullWidth on) is disabled while that one is not: nothing it sets would show. Its tooltip says what it waits for.
    function dependents() {
      Array.prototype.forEach.call(controlsEl ? controlsEl.children : [], function (k) {
        var p = k._prop || k._fill; if (!p || !(p.onlyWith || []).length) return;
        var met = p.onlyWith.every(function (w) { return onlyMet(w, state[w.label]); });
        k.classList.toggle('is-off', !met);
        Array.prototype.forEach.call(k.querySelectorAll('input, select, textarea, button:not(.cc-btn--info)'), function (x) { x.disabled = !met; });
      });
      // An option that would make a pair the component never takes, with what the others are set to: listed, disabled,
      // its title saying why. Its own reason to be off (not built, shown live) stays.
      if ((c.neverTogether || []).length) Array.prototype.forEach.call(controlsEl ? controlsEl.children : [], function (k) {
        var p = k._prop, sel = k.querySelector('select'); if (!p || p.type !== 'VARIANT' || !sel) return;
        var changed = false;
        Array.prototype.forEach.call(sel.options, function (o) {
          if (o.dataset.own == null) o.dataset.own = o.disabled ? '1' : '';
          var pr = o.value !== String(state[p.label]) && pairWith(state, p.label, o.value), off = !!o.dataset.own || !!pr;
          if (o.disabled !== off) { o.disabled = off; changed = true; }
          if (pr) { o.title = pairNote(pr, p.label) + (pr.why ? ': ' + String(pr.why).replace(/\.$/, '') : ''); o.dataset.never = '1'; o.dataset.note = pairNote(pr, p.label); } else if (o.dataset.never) { o.removeAttribute('title'); delete o.dataset.never; delete o.dataset.note; }
        });
        if (changed && k._sApi && k._sApi()) k._sApi().refresh();
      });
    }
    // Each slot of the component (a Figma SLOT) marked where it sits: the area it takes, named Slot (and its own name when
    // it has one). A slot the code gives a part of its own
    // (.modal-slot) is that part; one whose content the markup puts straight inside the component (a card, a status bar,
    // a segmented control's segments) is the area that content takes, the parts of its other slots left as they are.
    var SLOTS = ((c.parity && c.parity.rows) || []).filter(function (r) { return r.type === 'Prop' && r.figma && /^slot$/.test(r.figma.value) && r.code; });
    function slotName(r) { return /^slot$/i.test(r.figma.name) ? 'Slot' : 'Slot ' + r.figma.name; }
    // A slot marked over its content: laid over the area that content takes where it is drawn now (the preview, or
    // Inspect's copy, which lays it out again), its content named by its place among the component's children.
    function placeSlot(fill) {
      var el = fill.parentElement; if (!el) return;
      var on = (fill.getAttribute('data-kids') || '').split(',').map(function (i) { return el.children[+i]; }).filter(function (k) { return k && k !== fill; })
        .map(function (k) { return k.getBoundingClientRect(); }).filter(function (q) { return q.width || q.height; });
      if (!on.length) return;
      var b = el.getBoundingClientRect();
      var x0 = Math.min.apply(null, on.map(function (q) { return q.left; })), y0 = Math.min.apply(null, on.map(function (q) { return q.top; }));
      fill.style.left = (x0 - b.left - el.clientLeft) + 'px'; fill.style.top = (y0 - b.top - el.clientTop) + 'px';
      fill.style.width = (Math.max.apply(null, on.map(function (q) { return q.right; })) - x0) + 'px';
      fill.style.height = (Math.max.apply(null, on.map(function (q) { return q.bottom; })) - y0) + 'px';
    }
    // A slot whose content shows is said beside Inspect: a button named for it, its eye struck through while the area
    // is unmarked and open while it is marked, so the slot is never found only by inspecting. One for every such slot.
    // A slot drawn as an empty area of its own (a modal's) shows its mark from the start, the button on; off, the area
    // keeps its room without its outline and name (the owner's, 8 December 2026: a button to hide the slots).
    var slotBtn = null, slotsShown = false, slotPlaceSeen = false;
    function slotsShow(on) {
      slotsShown = on;
      if (slotBtn) slotBtn.setAttribute('aria-pressed', on ? 'true' : 'false');   // one mark, its pressed look says shown
      preview.classList.toggle('pg-slots-shown', on); preview.classList.toggle('pg-slots-hidden', !on);
      if (inspecting) drawAnatomy();   // the copy shown in Inspect follows
    }
    function slotButton(place) {
      var tools = sec.querySelector('.pg-stage-tools');
      if (ALL || !tools) return;
      var names = SLOTS.map(slotName).filter(function (n, i, a) { return a.indexOf(n) === i; }), said = names.length === 1 ? names[0] : 'Slots';
      if (!slotBtn) {
        // Under Inspect: it shows only for a component with a slot (the owner's, 8 December 2026).
        var after = Array.prototype.find.call(tools.children, function (b) { return b.title === 'Inspect' || b.title === 'Done inspecting'; }), before = after ? after.nextSibling : null;
        slotBtn = document.createElement('span'); slotBtn.innerHTML = toolButton(said, SLOT_SVG, ' aria-pressed="false"'); slotBtn = slotBtn.firstElementChild;
        tools.insertBefore(slotBtn, before || null); bottomBar();
        slotBtn.addEventListener('click', function () { slotsShow(!slotsShown); });
      }
      if (place && !slotPlaceSeen) { slotPlaceSeen = true; slotsShow(true); }
    }
    // The parts that are not the slot's content: the slots the code gives a part of their own, and the parts the
    // controls show, hide or fill (a title, an icon). What is left inside the component is what the slot holds.
    function slotKids(el) {
      var partSel = SLOTS.filter(function (r) { return /^[.#]/.test(r.code.name); }).map(function (r) { return r.code.name; })
        .concat((c.controls || []).map(function (k) { return k.part; }).filter(function (sel) { return sel && /^[.#[]/.test(sel); }));
      return Array.prototype.filter.call(el.children, function (k) { return !partSel.some(function (sel) { try { return k.matches(sel) || partsOf(el, sel).some(function (p) { return k.contains(p); }); } catch (e) { return false; } }); });
    }
    function drawSlots() {
      if (!SLOTS || !SLOTS.length || !cur || kept) return;   // read for a check: the component alone, no slot marked
      SLOTS.forEach(function (r) {
        var own = /^[.#]/.test(r.code.name), els = [];
        try { els = own ? (cur.matches(r.code.name) ? [cur] : []).concat(Array.prototype.slice.call(cur.querySelectorAll(r.code.name))) : [cur]; } catch (e) { return; }
        // Filled with what the person chose: that shows as it is, the slot marked around it.
        var filled = fills.some(function (f) { return put[f.label] && put[f.label] !== 'empty' && f.kind !== 'icon' && (f.slot ? f.slot === r.code.name : low(f.label) === low(r.figma.name)); });
        els.forEach(function (el) {
          if (el !== cur) { el.classList.add('pg-slot-area'); el.classList.toggle('pg-slot-filled', filled); el.setAttribute('data-slot', slotName(r)); slotButton(true); return; }
          if (el.querySelector(':scope > .pg-slot-fill')) return;
          var kids = slotKids(el);
          var rs = kids.map(function (k) { return k.getBoundingClientRect(); }).filter(function (q) { return q.width || q.height; });
          var w = rs.length ? Math.max.apply(null, rs.map(function (q) { return q.right; })) - Math.min.apply(null, rs.map(function (q) { return q.left; })) : 0;
          var h = rs.length ? Math.max.apply(null, rs.map(function (q) { return q.bottom; })) - Math.min.apply(null, rs.map(function (q) { return q.top; })) : 0;
          var fill = document.createElement('div');
          fill.className = 'pg-slot-area pg-slot-fill'; fill.setAttribute('data-slot', slotName(r)); fill.setAttribute('aria-hidden', 'true');
          // The component's own markup already fills the slot (a group's radios): that content shows, as it is, so the
          // checks read the real content and the code shown stays the component's. The area it takes is marked over it,
          // seen only in Inspect (its CSS), never in the flow, and it follows the content when the stage reflows.
          if (rs.length) {
            if (getComputedStyle(el).position === 'static') el.classList.add('pg-slot-host');
            fill.classList.add('pg-slot-over'); fill.classList.toggle('pg-slot-filled', filled);
            fill.setAttribute('data-kids', kids.map(function (k) { return Array.prototype.indexOf.call(el.children, k); }).join(','));
            el.appendChild(fill); placeSlot(fill);
            if (window.ResizeObserver) new ResizeObserver(function () { placeSlot(fill); }).observe(el);
            slotButton();
            return;
          }
          // No content to show: an empty area in its place, at least the size a slot needs to be read, so the component
          // grows around it and its other parts still show.
          // Its width is the content's, never more than the room it has: a minimum would hold a component wider than a
          // narrow screen (a 469px action bar at 320px) and fail its reflow for a size the page set, not the system.
          fill.style.width = 'min(' + Math.max(w, 96) + 'px, 100%)'; fill.style.minHeight = Math.max(h, 40) + 'px';
          el.insertBefore(fill, kids[0] || null);
          kids.forEach(function (k) { k.classList.add('pg-slot-gone'); });
          slotButton(true);
        });
      });
    }
    // The tokens table beside the code, read from the component as it is drawn now.
    // Every change in the Playground passes here (a control, a text typed, the component used in the preview), so the
    // anatomy is drawn again from it, once a frame.
    var anatQueued = false;
    // A mix of options the component did not draw itself (more than two at once, or a pair past what a build draws): the
    // page puts it together from each option's own drawing, and says so under the controls.
    var mixEl = null;
    function sayMix(added) {
      if (drawingVariants || probing || checking) return;
      if (!mixEl) { if (!added || !controlsEl) return; mixEl = document.createElement('p'); mixEl.className = 'pg-ctl-none pg-mix'; mixEl.setAttribute('role', 'status'); controlsEl.parentNode.insertBefore(mixEl, controlsEl.nextSibling); }
      mixEl.textContent = added ? 'This mix is put together from each option\'s own drawing. The component was not drawn with all of them at once.' : '';
      mixEl.hidden = !added;
    }
    // One that shows nothing as it is set (a panel closed until something opens it, a menu with nothing in it): said, so
    // an empty stage is not taken for a drawing that failed. Read once it is laid out.
    var bareEl = null, bareAgain = 0;
    function drawsNothing(root) {
      // Whether an element shows something itself: words, a picture, a field, a ground, a line or a shadow.
      function paints(n) {
        if (/^(img|picture|video|canvas|iframe|object|embed|input|textarea|select|progress|meter|audio|hr|path|rect|circle|ellipse|line|polyline|polygon|text|use|image)$/i.test(n.tagName)) return true;
        if (Array.prototype.some.call(n.childNodes, function (k) { return k.nodeType === 3 && k.textContent.trim(); })) return true;
        return ['', '::before', '::after'].some(function (part) {
          var cs = getComputedStyle(n, part || null); if (part && /^(none|normal)$/.test(cs.content)) return false;
          return (part && !/^(""|'')$/.test(cs.content)) || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none'
            || ['Top', 'Right', 'Bottom', 'Left'].some(function (s) { return cs['border' + s + 'Style'] !== 'none' && parseFloat(cs['border' + s + 'Width']) > 0; });
        });
      }
      return ![root].concat(deepAll(root)).some(function (n) {
        if (n.tagName === 'STYLE' || n.checkVisibility && !n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        // A line is seen however thin (a divider). A box with nothing of its own to see is not, whatever its size: a
        // closed dialog's tag keeps the room of what it holds back.
        var r = n.getBoundingClientRect(); if (!r.width || !r.height || r.width <= 2 && r.height <= 2 || !paints(n)) return false;
        for (var up = drawnUp(n); up && drawnHolds(root, up); up = drawnUp(up)) { var b = up.getBoundingClientRect(); if ((b.width <= 2 || b.height <= 2) && /hidden|clip/.test(getComputedStyle(up).overflow)) return false; }
        return true;
      });
    }
    // A layer that shows nothing while it is closed (a panel, a dialog) opens the first time its page is seen, its control
    // on with it, or its Playground starts on an empty stage. One that shows its trigger closed (a menu, a list) is left so.
    // Only with nothing chosen yet, and once: closed again by hand, or by the address, it stays closed.
    function opensFirst() {
      if (openedOnce || (STORY && !FAR) || props.some(function (p) { return state[p.label] !== byDefault(p); })) return false;
      openedOnce = true;
      var p = props.filter(function (x) { return x.type === 'BOOLEAN' && !byDefault(x) && /^(is[\s_-]*)?open(ed)?$/i.test(x.label) && renderedWith(c, x, true); })[0]; if (!p) return false;
      startsOn = p.label; state[p.label] = true; if (syncs[p.label]) syncs[p.label](); refresh(); return true;
    }
    var goingOut = false;
    function goneFrom(root) {
      if (goingOut) return;
      var moves = [root].concat(deepAll(root)).reduce(function (l, n) { return l.concat(n.getAnimations ? n.getAnimations() : []); }, []).filter(function (m) { var t = m.effect && m.effect.getComputedTiming(); return m.playState === 'running' && t && isFinite(t.endTime); });
      if (!moves.length) return;
      goingOut = true;
      Promise.all(moves.map(function (m) { return m.finished.catch(function () { /* drawn again meanwhile */ }); })).then(function () { goingOut = false; sayBare(true); });
    }
    function sayBare(again) {
      // At a width it is seen in the width's frame, and the live preview under it is put away: the one on screen is read.
      var framed = !!frame && !frame.hidden && !(STORY && !FAR), ifr = framed && frame.querySelector('iframe'), at = ifr && ifr.contentDocument && ifr.contentDocument.querySelector('.pg-frame-stage');
      if (drawingVariants || probing || checking || !cur || !controlsEl || !(framed ? frame : preview).getClientRects().length) return;
      var shown = STORY && !FAR ? storyRoot() : framed ? at && at.firstElementChild : cur;   // a story is seen in its own frame, never in the copy under it
      if (!shown) return;
      var on = shown.isConnected && drawsNothing(shown);
      if (on && opensFirst()) return;
      // Read while the page was still coming in, everything is unseen for a moment: asked again before it stands.
      if (again !== true) bareAgain = 0;
      // Still on its way out (a closed panel that fades as its page opens) it is seen for a moment: read once it has gone.
      if (!on && !openedOnce) goneFrom(shown);
      if (on && bareAgain++ < 4) setTimeout(function () { sayBare(true); }, 250);
      if (!on && !bareEl) return;
      if (!bareEl) { bareEl = document.createElement('p'); bareEl.className = 'pg-ctl-none pg-bare'; bareEl.setAttribute('role', 'status'); preview.parentNode.appendChild(bareEl); }   // on the empty stage itself, where the eye is
      bareEl.textContent = on ? 'Nothing shows as it is set now. ' + c.name + ' is closed, or empty, until something opens or fills it.' : '';
      bareEl.hidden = !on;
    }
    // What a component draws past its own box (a row whose cells need more than it has) ends flush with the stage's
    // scroll: a little room is kept after it, so its last control and its focus ring are seen whole.
    function roomPast() {
      preview.classList.remove('pg-preview--past'); if (preview.scrollWidth <= preview.clientWidth + 1) return;
      var from = preview.getBoundingClientRect().left + preview.clientLeft - preview.scrollLeft, end = 0;
      Array.prototype.forEach.call(preview.querySelectorAll('*'), function (x) { var r = x.getBoundingClientRect(); if (r.width && r.height) end = Math.max(end, r.right - from); });
      if (preview.scrollWidth - end >= 12 || end > preview.scrollWidth + 1) return;
      preview.style.setProperty('--pg-end', Math.ceil(end) + 'px'); preview.classList.add('pg-preview--past');
    }
    if (window.ResizeObserver) { var seenRO = new ResizeObserver(function () { if (cur && !(c.motion && c.motion.overlay)) roomOfItsLayer(cur); sayBare(); roomPast(); vListSoon(); }); seenRO.observe(preview); if (frame) seenRO.observe(frame); }   // once its page is opened, the first time it is laid out
    // A component that draws in its shadow root wears its look on the element inside it, never on its own tag, which is
    // drawn with nothing of its own: that element is the one read, unless the tag has a look of its own.
    function drawnIn(e) {
      attachShadows(preview);
      if (!e.shadowRoot) return e;
      var cs = getComputedStyle(e); if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.borderTopWidth !== '0px' || cs.paddingTop !== '0px' || cs.paddingLeft !== '0px') return e;
      var inside = deepAll(e).slice(1).filter(function (k) { return k.getRootNode() === e.shadowRoot && !/^(STYLE|SCRIPT|TEMPLATE|LINK|SLOT)$/.test(k.tagName); });
      return (c.cls && inside.find(function (k) { return k.classList.contains(clsName(c)); })) || inside[0] || e;
    }
    function inspect(e, again) {
      if (inspecting && !anatQueued) { anatQueued = true; requestAnimationFrame(function () { anatQueued = false; drawAnatomy(); }); }
      var el = (c.cls && (e.classList.contains(clsName(c)) ? e : e.querySelector(clsSel(clsName(c))))) || drawnIn(e);
      // Read on its way (a fill that eases in), a value is neither of its two: read again once it has arrived.
      var easing = again === true || !e.getAnimations ? [] : e.getAnimations({ subtree: true }).filter(function (a) { return window.CSSTransition && a instanceof CSSTransition && a.playState === 'running'; });
      if (easing.length) Promise.all(easing.map(function (a) { return a.finished.catch(function () {}); })).then(function () { if (lastShown === e && e.isConnected) inspect(e, true); });
      wholeTokens = '<thead><tr><th scope="col">Property</th><th scope="col">Value</th></tr></thead><tbody>' + rowsHTML(lookRows(el, true).concat(partRows(el, c.name))) + '</tbody>';
      lastShown = e;
      if (!(inspecting && anatPicked)) tTokens.innerHTML = wholeTokens;   // a part picked in Inspect keeps its own   // a table with its columns named, its head in view as it scrolls (the owner's, 1 December 2026)
      writeLink(); checkLive(); codeHeight();
      if (!(inspecting && anatPicked)) showCode(e);
      if (!inspecting) drawLayers();
      nudge(); roomPast();
      followSize();
      if (WIDTH !== 'fit') renderFrame();
      if (compareOn) requestAnimationFrame(drawCompare);
    }
    // What an element is drawn with, by the tokens behind it: its spacing, fill, line, corners, shadow, text. The
    // component's own rows (whole) add the colours its states set elsewhere; a part clicked in Inspect has its own.
    function lookRows(el, whole) {
      // Its text colour and font only when it draws text itself (a button whose label is a part of its own has only the
      // browser's colour: its label part says its colour and font).
      var ownText = Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); }) || /^(INPUT|TEXTAREA)$/.test(el.tagName);
      var cs = getComputedStyle(el), bw = cs.borderTopWidth, hasGap = cs.gap && cs.gap !== 'normal' && cs.gap !== '0px', texted = (whole || ownText) && drawsText(el);
      var shadow = cs.boxShadow && cs.boxShadow !== 'none' ? (c.allTokens || []).filter(function (t) { return t.props.some(function (p) { return /shadow/.test(p); }); }) : [];
      return [].concat(
        padRows(el, cs),
        [['gap', hasGap ? tok(el, cs.gap, 'gap') : '-']],
        [['background', (cs.backgroundColor === 'rgba(0, 0, 0, 0)') ? 'transparent' : tok(el, cs.backgroundColor, 'color', c.name, 'background-color')]],
        [['border', bw === '0px' ? 'none' : (tok(el, cs.borderTopColor, 'color', c.name, 'border-top-color') + '  ·  ' + bw + ' ' + cs.borderTopStyle)]],
        radiusRows(el, cs),
        cs.boxShadow && cs.boxShadow !== 'none' ? [['shadow', (shadow.length === 1 ? (shadow[0].figma || shadow[0].var) + '  ·  ' : '') + cs.boxShadow]] : [],
        texted ? [['color', tok(el, cs.color, 'color', c.name, 'color')]] : [],
        whole ? extraColorRows(el, preview, c.name) : [],
        texted ? fontFields(el, cs) : [],
        cs.opacity !== '1' ? [['opacity', cs.opacity]] : []
      );
    }
    // A part no instance in the products holds, made from the selector the code styles it with: an icon from the
    // system's own sheet at its icon size, else an element with the selector's classes and the text its text prop gives.
    function lastCompound(sel) { return String(sel || '').split(',').map(function (x) { return x.trim().split(/\s+/).pop(); }); }
    function addPart(e, p) {
      var simple = lastCompound(p.part)[0], tag = (/^[a-z][\w-]*/i.exec(simple) || [])[0] || 'span';
      var classes = (simple.match(/\.[\w-]+/g) || []).map(function (k) { return k.slice(1); });
      // An icon prop's part is an icon, whatever the selector names it by (.icon-left).
      if (tag === 'svg' || (!/^[a-z]/i.test(simple) && /icon|glyph|symbol/i.test(simple + ' ' + (p.label || '')))) {
        var id = (DATA.icons || [])[0]; if (!id) return;
        e.insertBefore(iconNode(id, classes), e.firstChild); return;
      }
      var el = document.createElement(tag);
      classes.forEach(function (k) { el.classList.add(k); });
      var mine = lastCompound(p.part);
      var t = props.find(function (k) { return k.type === 'TEXT' && k.part && lastCompound(k.part).some(function (x) { return mine.indexOf(x) >= 0; }); });
      // A part the code draws as a shape (a priority dot: its own CSS gives it a size while empty) is no text part:
      // it stays empty and comes before the component's words, as a leading mark does.
      if (!t) {
        e.appendChild(el); var box = el.getBoundingClientRect(); el.remove();
        if (box.width > 0 && box.height > 0) {
          var first = props.find(function (k) { return k.type === 'TEXT' && k.part; }), at = first && textLeaf(e, first.part);
          var words = at && at !== e && Array.prototype.find.call(at.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
          if (words) at.insertBefore(el, words); else if (at && at !== e) at.parentNode.insertBefore(el, at); else e.insertBefore(el, e.firstChild);
          return;
        }
      }
      if (t) el.textContent = state[t.label] || t.default || '';
      // A text part no text prop writes (Show Description alone) gets its own name, so showing it shows something.
      else if (!/^(svg|img|input|hr|br)$/i.test(tag)) el.textContent = String(p.label || '').replace(/^show[\s-]+/i, '').replace(/^\w/, function (c) { return c.toUpperCase(); });
      // Beside the component's other text parts, in the order of its props (a title before its description).
      var rank = function (k) { return /title|heading/i.test(k.label) ? -1 : props.indexOf(k); };   // a title leads
      var me = rank(t || p), next = null, last = null;
      props.slice().sort(function (a, b) { return rank(a) - rank(b); }).forEach(function (k) {
        if (k.type !== 'TEXT' || k === t || !k.part) return;
        var at = partsInOrder(e, k.part).find(function (x) { return x !== e && !x.closest('svg') && x.tagName !== 'INPUT'; });
        if (!at) return;
        if (rank(k) > me && !next) next = at; else if (rank(k) < me) last = at;
      });
      if (next) next.parentNode.insertBefore(el, next); else if (last) last.parentNode.insertBefore(el, last.nextSibling); else e.appendChild(el);
    }
    function textLands(p) {
      var keep = {}, probe = 'cc' + Math.random().toString(36).slice(2, 8);
      props.forEach(function (k) { keep[k.label] = state[k.label]; });
      var at = false, look = function () {
        refresh();
        return preview.innerHTML.indexOf(probe) >= 0 || deepAll(preview).some(function (k) { return k.shadowRoot && k.shadowRoot.innerHTML.indexOf(probe) >= 0; }) || Array.prototype.some.call(preview.querySelectorAll('input'), function (i) { return i.value === probe || i.placeholder === probe; });
      };
      probing = true;
      try {
        // As it opens first, then with every show prop on: one that hides the text (icon only) is on with them.
        state[p.label] = probe; at = look();
        if (!at) { props.forEach(function (k) { if (k.type === 'BOOLEAN') state[k.label] = true; }); at = look(); }
        // One written on a component inside it: with each choice alone, too, as one of them can be what shows it.
        if (!at && p.within) props.forEach(function (k) {
          if (at || k === p || k.type === 'TEXT') return;
          props.forEach(function (o) { state[o.label] = o === p ? probe : keep[o.label]; });
          (k.type === 'BOOLEAN' ? [!keep[k.label]] : (k.options || []).map(function (o) { return o.label; })).forEach(function (v) { if (!at) { state[k.label] = v; at = look(); } });
        });
      } finally { probing = false; props.forEach(function (k) { state[k.label] = keep[k.label]; }); refresh(); }
      return at;
    }
    // ── The component works as in a product ────────────────────────────────────────────────────────────────────────
    // A group of items one of which is selected (a segmented control, tabs): a click moves the selection, as the
    // product's own code would. Native inputs (a radio, a checkbox, a field) already work.
    var MARK = /^(is-)?(selected|active|current|checked|on)$/i;
    function selectionMoves(box, after) { box.addEventListener('click', function (ev) {
      for (var n = ev.target; n && n !== box; n = n.parentElement) {
        var p = n.parentElement; if (!p || !box.contains(p)) break;
        var sibs = Array.prototype.filter.call(p.children, function (k) { return k.tagName === n.tagName; });
        if (sibs.length < 2) continue;
        var marked = sibs.find(function (k) { return Array.prototype.some.call(k.classList, function (x) { return MARK.test(x); }) || /true/.test(k.getAttribute('aria-selected') || k.getAttribute('aria-pressed') || k.getAttribute('aria-checked') || ''); });
        if (!marked) continue;
        if (n.disabled || n.getAttribute('aria-disabled') === 'true' || marked === n) return;
        var cls = Array.prototype.filter.call(marked.classList, function (x) { return MARK.test(x); });
        sibs.forEach(function (k) { cls.forEach(function (x) { k.classList.toggle(x, k === n); }); ['aria-selected', 'aria-pressed', 'aria-checked'].forEach(function (a) { if (marked.hasAttribute(a)) k.setAttribute(a, k === n ? 'true' : 'false'); }); });
        if (after) after(); return;
      }
    }); }
    selectionMoves(preview, nudge);
    // Using the component sets its props: a switch flipped, a box ticked, a value typed in the preview shows in the
    // controls, as long as the option it lands on is one the page can read from the component.
    var syncs = {};
    function readBack() {
      if (!cur || !preview.contains(cur)) return;
      var changed = false;
      props.forEach(function (p) {
        var v = state[p.label], next = v;
        if (p.type === 'VARIANT') {
          var opts = p.options || [], now = opts.find(function (o) { return o.label === v; });
          if (now && now.state) return;   // a live state the page holds by a class of its own
          var holds = opts.filter(function (o) { return effectHolds(cur, o) === true; });
          var mine = now && effectHolds(cur, now);
          if (mine === true) return;
          if (holds.length) next = holds.sort(function (a, b) { return ((b.add || []).length + Object.keys(b.attrs || {}).length) - ((a.add || []).length + Object.keys(a.attrs || {}).length); })[0].label;
          else if (mine === false) { var plain = opts.filter(function (o) { return effectHolds(cur, o) === null && !o.state; }); if (plain.length === 1) next = plain[0].label; }
        } else if (p.type === 'BOOLEAN' && (p.on || p.off)) {
          var on = effectHolds(cur, p.on), off = effectHolds(cur, p.off);
          if (on === true && off !== true) next = true;
          else if (off === true && on !== true) next = false;
          else if (on === false && off !== false) next = false;
          else if (off === false && on !== false) next = true;
        } else if (p.type === 'TEXT' && /value/i.test(p.label)) {
          var leaf = textLeaf(cur, p.part);
          if (leaf && leaf.tagName === 'INPUT') next = leaf.value;
        }
        if (next !== v) { state[p.label] = next; changed = true; if (syncs[p.label]) syncs[p.label](); }
      });
      if (changed) inspect(cur);
    }
    ['click', 'change', 'input'].forEach(function (t) { preview.addEventListener(t, function () { setTimeout(readBack, 0); }); });
    // A component its build draws (no script of its own runs on the page): a click on it flips the state it is in (a
    // switch on, a box ticked, a tab chosen), as using it in a product does, and the controls follow. Not while it is
    // disabled, nor while Inspect picks its parts; a radio or a tab is chosen, never unchosen, by a click.
    var STATE_RE = /^(is)?(active|checked|selected|pressed|on|toggled|open|expanded|modelvalue|value)$/;
    var stateProp = c.renders ? props.filter(function (p) { return p.type === 'BOOLEAN' && STATE_RE.test(squashKey(p.label)) && renderedWith(c, p, !(p.type === 'BOOLEAN' ? !!p.default : p.default)); })[0] : null;
    if (stateProp) {
      preview.classList.add('pg-preview--usable');
      preview.addEventListener('click', function (e) {
        if (inspecting || !cur || !cur.contains(e.target)) return;
        var off = props.filter(function (p) { return p.type === 'BOOLEAN' && /^(is)?disabled$/.test(squashKey(p.label)); })[0];
        if (off && state[off.label]) return;
        var picks = /^(radio|tab|option|menuitemradio)$/i.test(c.role || '') || /^(radio|tab)/i.test(c.name);
        var next = picks ? true : !state[stateProp.label];
        if (next === state[stateProp.label]) return;
        e.preventDefault();
        state[stateProp.label] = next; if (syncs[stateProp.label]) syncs[stateProp.label](); refresh();
      });
    }
    // How it moves (DATA, read from the system's CSS): its entry and exit replayed, an overlay opened with its own
    // container, layers and open and closing classes. Each button is the system's own.
    var actions = sec.querySelector('.pg-actions'), mv = c.motion;
    // The component's own actions in the stage's tools (the owner's, 8 December 2026): one, a button that plays it; more,
    // a flyout listing them. Each gets back a handle on the button it was run from, to rename it (Hide, Show) or to give
    // it the focus back.
    var ACTS = [];
    function actHandle(a) { return { focus: function () { var b = actions.querySelector('button'); if (b) b.focus(); }, set textContent(t) { a.label = t; drawActs(); } }; }
    function drawActs() {
      actions.innerHTML = '';
      if (ACTS.length === 1) { actions.insertAdjacentHTML('beforeend', toolButton(ACTS[0].label, PLAY_SVG)); actions.lastElementChild.addEventListener('click', function () { ACTS[0].fn(actHandle(ACTS[0])); }); }
      else if (ACTS.length) actions.appendChild(toolFlyout('Play', ACTS.map(function (a, i) { return { v: String(i), label: a.label, mark: PLAY_SVG }; }), '', function (v) { var a = ACTS[+v]; a.fn(actHandle(a)); }, PLAY_SVG));
      bottomBar();
    }
    function action(label, fn) { ACTS.push({ label: label, fn: fn }); drawActs(); }
    // Inspect: the Playground turns into its anatomy, the component as set, larger, each part, padding and gap outlined;
    // a click on one says in one line what it is and its value. Again puts the live component back.
    var tools = sec.querySelector('.pg-stage-tools');
    if (!ALL && tools && anatBox) {
      tools.insertAdjacentHTML('beforeend', toolButton('Inspect', INSPECT_SVG, ' aria-pressed="false"'));
      var inspectBtn = tools.lastElementChild; bottomBar();
      // Zoom, at the bottom right while inspecting: out, the level, in; Ctrl or Cmd with the wheel (a trackpad's pinch) too.
      if (barBottom) {
        // The theme editor's number field (the owner's, 8 December 2026): − the value % its reset +.
        // Two of the page's own square buttons, in above out, down the stage's right side at its foot, as the tools down its left
        // (the owner's, 8 December 2026); the level in each one's tip, and said to a screen reader.
        stageCol.insertAdjacentHTML('beforeend', '<div class="pg-zoom" role="group" aria-label="Zoom">' + toolButton('Zoom in', ZOOM_IN_SVG, ' data-zoom="1"') + toolButton('Zoom out', ZOOM_OUT_SVG, ' data-zoom="-1"') + '<output class="pg-zoom-level cc-hidden-text" aria-live="polite">100</output></div>');
        zoomBox = stageCol.querySelector(':scope > .pg-zoom');   // over the stage's bottom right corner (the owner's, 8 December 2026)
        zoomBox.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-zoom]'); if (b) { if (b.getAttribute('data-zoom') === 'reset') zoomTo(1); else zoomStep(+b.getAttribute('data-zoom')); } });
      }
      anatBox.addEventListener('scroll', anatDim, { passive: true });
      // Ctrl or Cmd with 0: back to 100%, while the pointer or the focus is on this stage (the browser's own zoom
      // otherwise), as a browser and Figma do (the owner's, 8 December 2026).
      onG(document, 'keydown', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key !== '0' || anatZoom === 1 || !sec.isConnected) return;
        if (!stageCol.matches(':hover') && !stageCol.contains(document.activeElement)) return;
        e.preventDefault(); zoomTo(1);
      });
      // Space held over the stage, then a drag: the stage pans, as in Figma (the owner's, 8 December 2026). Never while
      // typing in a field; the drag picks nothing in Inspect and presses nothing.
      var spaceDown = false, panFrom = null, panMoved = false;
      var typing = function (el) { return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };
      var panBox = function () { return inspecting ? anatBox : (frame && !frame.hidden ? frame : preview); };
      var panReady = function (on) { spaceDown = on; stageCol.classList.toggle('pg-pan-ready', on); if (!on && !panFrom) stageCol.classList.remove('pg-panning'); };
      onG(document, 'keydown', function (e) {
        if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement) || !sec.isConnected || !stageCol.matches(':hover')) return;
        e.preventDefault(); if (!spaceDown) panReady(true);
      });
      onG(document, 'keyup', function (e) { if (e.key === ' ' && spaceDown) { e.preventDefault(); panReady(false); } });
      onG(window, 'blur', function () { panReady(false); });
      stageCol.addEventListener('pointerdown', function (e) {
        if (!spaceDown || e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        var bx = panBox(); panFrom = { x: e.clientX, y: e.clientY, l: bx.scrollLeft, t: bx.scrollTop, bx: bx }; panMoved = false;
        stageCol.setPointerCapture(e.pointerId); stageCol.classList.add('pg-panning');
      }, true);
      stageCol.addEventListener('pointermove', function (e) {
        if (!panFrom) return;
        var dx = e.clientX - panFrom.x, dy = e.clientY - panFrom.y; if (Math.abs(dx) + Math.abs(dy) > 2) panMoved = true;
        panFrom.bx.scrollLeft = panFrom.l - dx; panFrom.bx.scrollTop = panFrom.t - dy;
      }, true);
      var panEnd = function () { if (!panFrom) return; panFrom = null; stageCol.classList.remove('pg-panning'); if (!spaceDown) stageCol.classList.remove('pg-pan-ready'); };
      stageCol.addEventListener('pointerup', panEnd, true); stageCol.addEventListener('pointercancel', panEnd, true);
      stageCol.addEventListener('click', function (e) { if (spaceDown || panMoved) { e.preventDefault(); e.stopPropagation(); panMoved = false; } }, true);
      [preview, frame].forEach(function (box) { if (box) box.addEventListener('wheel', function (e) {   // Ctrl or Cmd with the wheel (a pinch) on the live component too, at a chosen width as well
        if (!(e.ctrlKey || e.metaKey)) return;
        zoomWheel(e);
      }, { passive: false }); });
      anatBox.addEventListener('wheel', function (e) {
        if (!(e.ctrlKey || e.metaKey) || anatBox.classList.contains('pg-anatomy--live')) return;
        zoomWheel(e);
      }, { passive: false });
      // What is seen of the component, and where it scrolls: Inspect's copy, or the live one (in its width's frame).
      var seenNow = function () {
        if (inspecting) return anatCopy && anatCopy.isConnected ? { el: anatCopy, sc: anatBox } : null;
        if (frame && !frame.hidden) { var fb = frame.querySelector('.pg-frame-box'); return fb ? { el: fb, sc: frame } : null; }
        return preview.firstElementChild ? { el: preview.firstElementChild, sc: preview } : null;
      };
      // Inspect on or off, the component stays where it is on the screen, zoomed or not: the view it goes to scrolled so
      // it lands where the other showed it (it jumped 300px at 200%, the owner's, 8 December 2026).
      var keepSeen = function (was) {
        var now = seenNow(); if (!was || !now) return false;
        var r = now.el.getBoundingClientRect(); if (!r.width) return false;
        now.sc.scrollLeft += r.left - was.left; now.sc.scrollTop += r.top - was.top; return true;
      };
      inspectBtn.addEventListener('click', function () {
        var seen0 = seenNow(), was = seen0 && seen0.el.getBoundingClientRect();
        if (was && !was.width) was = null;
        inspecting = !inspecting;
        // Inspect keeps the width set: with Resize on, its handles move to the anatomy.
        inspectBtn.setAttribute('aria-pressed', inspecting ? 'true' : 'false');
        (inspectBtn.querySelector('span') || inspectBtn).textContent = inspecting ? 'Done inspecting' : 'Inspect'; inspectBtn.title = inspecting ? 'Done inspecting' : 'Inspect'; placeW();
        drawnWidth = (preview.firstElementChild && preview.firstElementChild.getBoundingClientRect().width / anatZoom) || drawnWidth;
        // One of the two at a time, whatever the Width: the anatomy in the stage, or the Playground (live, or in its
        // Width's frame).
        anatBox.hidden = !inspecting;
        if (inspecting) anatPan();
        // Back on the live component while zoomed: its zoomed width, read now it is shown again, and the middle of it in view.
        // (after renderFrame, once the live component is shown again)
        if (!inspecting) { anatDim(); pickSay(null); } else if (!anatPicked) pickSay(null);   // inspecting, nothing picked yet: the column says what it reads, where it must
        if (!inspecting) { anatPicked = null; anatPath = []; anatBox.innerHTML = ''; anatBox.classList.remove('pg-anatomy--live'); anatBox.style.clipPath = ''; ['left', 'top', 'width', 'height'].forEach(function (k) { anatBox.style.removeProperty(k); }); }
        bottomBar();
        renderFrame();
        if (!inspecting && anatZoom !== 1) zoomWidth();
        if (!inspecting && restNow) restNow();   // shown again, it stands where it rests
        if (inspecting) { anatPan(); drawAnatomy(); }   // its copy drawn now, not on the next frame, so it is put where the live one was before it is ever painted
        if (anatZoom !== 1 && !keepSeen(was) && !inspecting) { var kz = preview.firstElementChild; if (kz) { var pr = preview.getBoundingClientRect(), kr = kz.getBoundingClientRect(); preview.scrollLeft += kr.left + kr.width / 2 - (pr.left + pr.width / 2); preview.scrollTop += kr.top + kr.height / 2 - (pr.top + pr.height / 2); } }
        if (!inspecting) nudge();
        placeW();   // the width's handles on what is seen now, where it was put
      });
    }
    // Opened again by a link: its variant set, the controls following.
    sec._link = function (q) {
      if (!fromLink(q)) { writeLink(); return; }
      Object.keys(syncs).forEach(function (k) { syncs[k](); });
      refresh();
      wSay(); placeW();   // a width the link names: Reset width shown
    };
    if (!ALL && compareEl && tools) { tools.insertAdjacentHTML('beforeend', toolButton('Figma beside the code', FIGMA_SVG, ' aria-pressed="false"')); compareBtn = tools.lastElementChild; compareBtn.addEventListener('click', function () { compareOn = !compareOn; compareBtn.setAttribute('aria-pressed', compareOn ? 'true' : 'false'); if (compareOn && WIDTH !== 'fit') showWidth('fit'); drawCompare(); }); bottomBar(); }
    function playTime(root) { var ms = 0; [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))).forEach(function (k) { var cs = getComputedStyle(k); cs.animationDuration.split(',').forEach(function (d, i) { var t = (parseFloat(d) || 0) * (/ms$/.test(d.trim()) ? 1 : 1000) + (parseFloat((cs.animationDelay.split(',')[i] || '0')) || 0) * 1000; ms = Math.max(ms, t); }); }); return ms; }
    if (mv && mv.overlay) action('Open ' + c.name, function (trigger) {
      var o = mv.overlay, src = preview.firstElementChild; if (!src) return;
      var wrap = document.createElement('div'); wrap.className = o.container + ' ' + o.open + ' cc-overlay-host';   // the brand and the Playground's modes reach it
      AXES.forEach(function (a) { if (a.attr && preview.hasAttribute(a.attr)) wrap.setAttribute(a.attr, preview.getAttribute(a.attr)); if (a.classes) a.values.forEach(function (v) { if (v.value && preview.classList.contains(v.value)) wrap.classList.add(v.value); }); });
      o.layers.forEach(function (z) { var d = document.createElement('div'); d.className = z; wrap.appendChild(d); });
      var card = src.cloneNode(true); if (!card.getAttribute('role')) card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', c.name);
      // It opens as in a product: over the whole browser window, in the system's own container.
      wrap.appendChild(card); document.body.appendChild(wrap);
      var closing = false;
      function key(e) { if (e.key === 'Escape') close(); }
      function close() {
        if (closing) return; closing = true; document.removeEventListener('keydown', key, true);
        if (o.closing) wrap.classList.add(o.closing);
        setTimeout(function () { wrap.remove(); trigger.focus(); }, o.closing ? playTime(wrap) + 30 : 0);
      }
      wrap.addEventListener('click', function (e) { if (e.target === wrap || o.layers.some(function (z) { return e.target.classList.contains(z); }) || e.target.closest('button, a')) close(); });
      document.addEventListener('keydown', key, true);
      var first = Array.prototype.find.call(card.querySelectorAll('button, a[href], input, select, textarea, [tabindex]'), function (k) { return !k.disabled && k.getClientRects().length && getComputedStyle(k).visibility !== 'hidden'; });
      if (!first) { card.setAttribute('tabindex', '-1'); first = card; }
      first.focus();
    });
    // A component its build draws teleported away (a modal, opened over the window by its own wrapper): opened over the
    // page from that drawing, the system's own overlay and motion with it; closed by Escape, a click outside it or any of
    // its buttons.
    else if (!(mv && mv.overlay) && (c.renders || []).some(function (r) { return r.label === 'opened'; })) action('Open ' + c.name, function (trigger) {
      var r = c.renders.filter(function (x) { return x.label === 'opened'; })[0], wrap = rootOf(r.markup); if (!wrap) return;
      AXES.forEach(function (a) { if (a.attr && preview.hasAttribute(a.attr)) wrap.setAttribute(a.attr, preview.getAttribute(a.attr)); if (a.classes) a.values.forEach(function (v) { if (v.value && preview.classList.contains(v.value)) wrap.classList.add(v.value); }); });
      var card = wrap.querySelector('[class]:not(:empty)') || wrap; if (!card.getAttribute('role')) card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', c.name);
      // In a layer of its own over the whole window, as the product's app gives it one: its overlay fills it, centred.
      var host = document.createElement('div'); host.className = 'cc-overlay-host'; host.appendChild(wrap); document.body.appendChild(host);
      var closing = false;
      function key(e) { if (e.key === 'Escape') close(); }
      function close() { if (closing) return; closing = true; document.removeEventListener('keydown', key, true); setTimeout(function () { host.remove(); trigger.focus(); }, playTime(wrap) + 30); }
      wrap.addEventListener('click', function (e) { if (!card.contains(e.target) || e.target.closest('button, a')) close(); });
      document.addEventListener('keydown', key, true);
      var first = Array.prototype.find.call(card.querySelectorAll('button, a[href], input, select, textarea, [tabindex]'), function (k) { return !k.disabled && k.getClientRects().length; });
      if (!first) { card.setAttribute('tabindex', '-1'); first = card; }
      first.focus();
    });
    // A component that enters and leaves with a Vue transition (a toast sliding up): Hide and Show play its own leave and
    // enter classes on the drawing, as Vue sets them, so it moves with its own timing and curve.
    else if (c.vueTransition && !(mv && mv.entry)) (function () {
      var tn = c.vueTransition, shown = true;
      var span = function (el) { var cs = getComputedStyle(el), d = (cs.transitionDuration + ',' + cs.animationDuration).split(',').map(parseFloat).filter(isFinite); return Math.max.apply(null, d.concat([0])) * 1000 + 50; };
      var play = function (el, phase, done) {
        el.classList.add(tn + '-' + phase + '-from', tn + '-' + phase + '-active'); void el.offsetWidth;
        requestAnimationFrame(function () { el.classList.remove(tn + '-' + phase + '-from'); el.classList.add(tn + '-' + phase + '-to');
          setTimeout(function () { el.classList.remove(tn + '-' + phase + '-active', tn + '-' + phase + '-to'); if (done) done(); }, span(el)); });
      };
      action('Hide ' + c.name, function (trigger) {
        var el = preview.firstElementChild; if (!el) return;
        if (shown) { play(el, 'leave', function () { el.style.visibility = 'hidden'; }); shown = false; trigger.textContent = 'Show ' + c.name; }
        else { el.style.visibility = ''; play(el, 'enter'); shown = true; trigger.textContent = 'Hide ' + c.name; }
      });
    })();
    // An Angular component that enters and leaves with animate.enter and animate.leave: Hide and Show put its own leave
    // and enter classes on that element, as Angular does, and take them off once its animation has played.
    else if (c.enterLeave && !(mv && mv.entry)) (function () {
      var el2 = c.enterLeave, shown = true;
      var target = function () { var h = preview.firstElementChild; return h && ((el2.at && h.querySelector('.' + el2.at)) || (el2.at && h.classList.contains(el2.at) && h) || h.firstElementChild || h); };
      var play = function (el, cls, done) { if (!cls) { if (done) done(); return; } el.classList.add.apply(el.classList, cls.split(/\s+/)); setTimeout(function () { el.classList.remove.apply(el.classList, cls.split(/\s+/)); if (done) done(); }, playTime(el) + 50); };
      action('Hide ' + c.name, function (trigger) {
        var el = target(); if (!el) return;
        if (shown) { play(el, el2.leave, function () { el.style.visibility = 'hidden'; }); shown = false; trigger.textContent = 'Show ' + c.name; }
        else { el.style.visibility = ''; play(el, el2.enter); shown = true; trigger.textContent = 'Hide ' + c.name; }
      });
    })();
    // A Lit component or a plain custom element that animates its own host: its entry played by drawing it again, and
    // each exit by putting that class or attribute on it, the drawing put back once it has played.
    else if (c.hostMotion && !(mv && mv.entry)) {
      if (c.hostMotion.entry) action('Play entry', function () { entryRun = true; playNext = true; refresh(); });
      (c.hostMotion.exits || []).forEach(function (x) { action('Play exit', function () {
        var h = preview.firstElementChild; if (!h) return;
        if (x.cls) h.classList.add(x.cls); else h.setAttribute(x.attr, '');
        setTimeout(function () { setTimeout(refresh, 400); }, playTime(h));
      }); });
    }
    else if (mv && mv.entry) action('Play entry', function () { var src = preview.firstElementChild; entryRun = true; if (src) src.replaceWith(src.cloneNode(true)); });
    if (mv && !mv.overlay) (mv.exits || []).forEach(function (x) { action('Play exit', function () {
      var src = preview.firstElementChild; if (!src) return; src.classList.add(x);
      setTimeout(function () { setTimeout(refresh, 400); }, playTime(src));
    }); });
    sec._refresh = refresh;
    // An option the page cannot set by itself: one the code does not build, a live state such as :hover.
    var optionOff = function (o) { return !!(o.unbuilt || (o.live && !o.state && !(o.add || []).length && !Object.keys(o.attrs || {}).length)); };
    var onOff = function (p) { return !p.on && !p.off && !p.part && !renderedWith(c, p, true); };
    // What the build asks of the Playground as it checks it (playground-drawn.mjs): some of its props set, what goes in its
    // slots, and the drawing and its code read back. Nothing is written in the address, and the person's choices come back.
    var asOpens = function (p) { return byDefault(p); };
    sec._play = {
      c: c, props: props, fills: fills, choices: fillChoices, start: asOpens,
      off: function (p) { return p.type === 'VARIANT' ? (p.options || []).filter(optionOff).map(function (o) { return String(o.label); }) : p.type === 'BOOLEAN' && onOff(p) ? ['true'] : []; },
      at: function (set, filled) {
        if (!kept) { kept = { state: {}, put: {} }; Object.keys(state).forEach(function (k) { kept.state[k] = state[k]; }); fills.forEach(function (f) { kept.put[f.label] = put[f.label]; }); }
        // Asked of the frame, never of the width: the width is every component's, and one built behind this one sets it.
        if (!STORY && !inspecting && frame && !frame.hidden) { preview.hidden = false; frame.hidden = true; }
        probing = true;
        props.forEach(function (p) { state[p.label] = set && p.label in set ? set[p.label] : asOpens(p); });
        fills.forEach(function (f) { put[f.label] = (filled || {})[f.label] || ''; });
        refresh();
        var tag = !!(c.api && c.api.tag);
        return { el: cur, tag: tag, syntax: tag ? (c.api.framework === 'lit' ? 'lit' : c.api.syntax) : 'html', code: tag ? callCode(c, props, state, putNow()) : htmlCode(cur) };
      },
      // The component as Inspect draws it, beside the one it was copied from. A story is inspected where it is drawn: how far
      // its marks sit from it, and how many of its parts Layers lists.
      inspected: function () {
        if (!inspectBtn || !anatBox) return null;
        var was = inspecting; if (!was) inspectBtn.click(); drawAnatomy();
        if (STORY) {
          // An icon is one part, whatever it is drawn with.
          var on = anatOn(), base = on && layerRoot(on), mk = base && anatBox.querySelector('.pg-anat-root'), at = null;
          if (mk) { drawLayers(); var f = storyIfr.getBoundingClientRect(), e = base.getBoundingClientRect(), m = mk.getBoundingClientRect(); at = { off: Math.round(Math.max(Math.abs(m.left - f.left - e.left), Math.abs(m.top - f.top - e.top))), layers: layersBox ? layersBox.querySelectorAll('[data-layer]').length : 0, parts: 1 + (base.localName === 'svg' ? 0 : drawnParts(base).filter(seenLayer).length) }; }
          if (!was) inspectBtn.click();
          return at;
        }
        var live = layerSrc(), got = anatCopy && live ? { live: live, el: anatCopy, layers: layersBox ? layersBox.querySelectorAll('[data-layer]').length : 0 } : null;
        if (got) ['inert', 'aria-hidden'].forEach(function (k) { if (live.hasAttribute(k)) got.el.setAttribute(k, live.getAttribute(k)); else got.el.removeAttribute(k); });
        if (!was) inspectBtn.click();
        return got;
      },
      back: function () { if (kept) { Object.keys(kept.state).forEach(function (k) { state[k] = kept.state[k]; }); fills.forEach(function (f) { put[f.label] = kept.put[f.label]; }); } kept = null; probing = false; refresh(); }
    };
    // Every prop with options: the page's own select (customSelect), as the Theme one, so it can hold many (the owner's,
    // 1 December 2026); an option the page cannot draw listed but disabled, its title saying why.
    function selectRow(ctl, label, opts, now, choose) {
      var lid = 'pg-p-' + (++pgSelN);
      var option = function (o) { return '<option value="' + esc(o.v) + '"' + (o.icon ? ' data-icon="' + esc(o.icon) + '"' : '') + (o.off ? ' disabled title="' + esc(o.off) + '"' : '') + '>' + esc(o.name) + '</option>'; };
      // A long list (every component of the system, or every icon) is written when it is opened: until then only what is
      // chosen. A large library's five such lists were half of what a component's page held, laid out again at each change.
      var long = opts.length > 40, chosen = function () { var v = now(); return opts.filter(function (o, i) { return !i || o.v === v; }); };
      ctl.innerHTML = label.replace('class="pg-ctl-label"', 'class="pg-ctl-label" id="' + lid + '"') + '<div class="cc-select-wrap"><select id="' + lid + '-s" hidden>' + (long ? chosen() : opts).map(option).join('') + '</select></div>';
      var sel = ctl.querySelector('select'), sApi = null;
      var sync = function () { if (sel._whole) sel.innerHTML = chosen().map(option).join(''); sel.value = now(); if (sApi) sApi.sync(); };
      if (long) sel._whole = function () { sel._whole = null; sel.innerHTML = opts.map(option).join(''); sel.value = now(); };
      sel.addEventListener('change', function () { choose(sel.value); });
      ctl._sApi = function () { return sApi; };
      setTimeout(function () { sApi = customSelect(sel, lid); offs.push(pinList(sel.parentElement) || function () {}); sync(); dependents(); }, 0);
      return sync;
    }
    // Every control is one segmented control showing the actual value: a boolean as false/true, a variant by its
    // option names, a text prop as a field. An option the page cannot show (a live state such as :hover, or a
    // markup-only switch) is offered but disabled.
    props.forEach(function (p) {
      var ctl = document.createElement('div'); ctl.className = 'pg-ctl'; if (p.at != null) ctl.dataset.at = p.at; ctl._prop = p;
      // A prop the control is set from the code says so, in words a person says: only the code has it, or Figma has it
      // too and the two do not agree on it yet (its values written differently: Loud and loud).
      // What the label says beyond its name is in a tooltip beside it: a prop only the code's API takes, and a value the
      // code applies only while another prop is on (alignment with fullWidth).
      var when = (p.onlyWith || []).length ? 'Applies only with ' + p.onlyWith.map(onlySaid).join(' and ') : '';
      var tip = [p.fromCode ? (p.inFigma ? 'Figma and the code write this differently. The menu uses the code\'s' : 'Only the code has this. Figma doesn\'t yet') : '', when].filter(Boolean).join('. ');
      // The page's own tooltip, its round "i" beside the name, says it (its bubble placed over the panel, never cut).
      var called = p.within ? (p.within.prop ? p.within.prop + ' of ' : 'Set on ') + p.within.tag : p.prop + ' in the code';
      var name = p.within || p.prop !== p.label ? '<span title="' + esc(called) + '">' + esc(p.label) + '</span>' : esc(p.label);   // one font in every row: the code's name in its title, not a second face beside it (the owner's, 1 December 2026)
      // What the team decided about it, beside its name: a mark that opens the decision's card (DEC_MARK).
      var label = '<div class="pg-ctl-label">' + (tip ? '<span class="cc-mx-why"><span>' + name + '</span>' + tipHTML(tip, 'About ' + p.label) + '</span>' : name) + DEC_MARK.html(DEC_MARK.forProp(c.name, p)) + '</div>';
      if (p.type === 'TEXT') {
        ctl.innerHTML = label + (DATA.ui && DATA.ui.field ? DATA.ui.field.markup : '<input type="text" class="cc-input">');
        var field = ctl.querySelector('input'); field.value = state[p.label]; field.setAttribute('aria-label', p.label);
        // Only its words change: written into its part as drawn, so whatever else is set, in the controls or by using the
        // component in the preview (a radio picked, a box ticked), stays as it is. Emptied, or with no part yet, it is
        // drawn again.
        field.addEventListener('input', function () {
          state[p.label] = field.value;
          var leaf = leaves[p.label];
          if (!field.value || !leaf || !cur || !cur.isConnected || !deepHolds(cur, leaf)) { refresh(); return; }
          if (leaf.tagName === 'INPUT') { if (/value/i.test(p.label)) { leaf.value = field.value; leaf.setAttribute('value', field.value); } else leaf.placeholder = field.value; }
          else setText(leaf, field.value);
          if (anatZoom !== 1) { zoomWidth(); setTimeout(placeW, 0); }   // other words, another width
          inspect(cur);
        });
        syncs[p.label] = function () { field.value = state[p.label]; };
        // A text the preview has nowhere to put (no part in the code for it, with every show prop on) is offered but not
        // editable, so a field never seems to do nothing.
        if (!textLands(p)) { field.disabled = true; field.title = 'No part in the code holds this text yet'; }
      } else {
        var opts = p.type === 'VARIANT' ? (p.options || []).map(function (o) { return { v: o.label, off: optionOff(o), unbuilt: o.unbuilt }; })
          : [{ v: 'false' }, { v: 'true', off: onOff(p), drawn: p.part && !hasPart(c, p.part) }];   // a part no instance holds is drawn from the code's CSS
        var titleOf = function (o) { return o.drawn ? 'No instance in the products has this part: drawn from the code\'s own CSS for it' : o.unbuilt ? 'Figma has this option, but the code does not build it yet' : o.off ? 'Shown live, not as a style the page can set' : '' ; };
        var choose = function (v) { var next = p.type === 'VARIANT' ? v : v === 'true'; if (next === state[p.label]) return; state[p.label] = next; sync(); refresh(); };
        var sync;
        if (p.type !== 'VARIANT') {
          // A boolean: a switch on the row's right, on when true. Its true the page cannot draw: the switch is off and says why.
          var onOpt = opts[1];
          ctl.innerHTML = label + '<button type="button" class="pg-switch" role="switch" aria-checked="false" aria-label="' + esc(p.label) + '"' + (onOpt.off ? ' disabled title="' + esc(titleOf(onOpt)) + '"' : onOpt.drawn ? ' title="' + esc(titleOf(onOpt)) + '"' : '') + '></button>';
          var sw = ctl.querySelector('.pg-switch');
          sync = function () { sw.setAttribute('aria-checked', String(state[p.label]) === 'true' ? 'true' : 'false'); };
          sw.addEventListener('click', function () { if (sw.disabled) return; choose(String(state[p.label]) === 'true' ? 'false' : 'true'); });
        } else {
          sync = selectRow(ctl, label, opts.map(function (o) { return { v: o.v, name: optionName(o.v), off: o.off ? titleOf(o) : '' }; }), function () { return String(state[p.label]); }, choose);
        }
        syncs[p.label] = sync;
        sync();
      }
      controlsEl.appendChild(ctl);
    });
    // An icon chosen from the system's, a slot filled with sample text or one of the system's components.
    fills.forEach(function (f) {
      var ctl = document.createElement('div'); ctl.className = 'pg-ctl'; if (f.at != null) ctl.dataset.at = f.at;
      if (f.show) ctl._fill = { onlyWith: [{ label: f.show, on: true }] };
      var tip = [f.fromCode ? 'Only the code has this. Figma doesn\'t yet' : '', f.kind === 'icon' ? 'Any of the system\'s icons' : f.only ? 'What Figma says may go here' : 'Sample text or a component of the system', f.show ? 'Applies only with ' + f.show + ' on' : ''].filter(Boolean).join('. ');
      var label = '<div class="pg-ctl-label"><span class="cc-mx-why"><span>' + esc(f.label) + '</span>' + tipHTML(tip, 'About ' + f.label) + '</span></div>';
      var sync = selectRow(ctl, label, fillChoices(f), function () { return put[f.label]; }, function (v) { if (v === put[f.label]) return; put[f.label] = v; sync(); refresh(); });
      syncs[f.label] = sync;
      controlsEl.appendChild(ctl);
    });
    // A prop with no control says why not, beside its name: never left out as if the component did not have it.
    function noneRow(label, short, why, at) {
      var ctl = document.createElement('div'); ctl.className = 'pg-ctl'; if (at != null) ctl.dataset.at = at;
      ctl.innerHTML = '<div class="pg-ctl-label"><span class="cc-mx-why"><span>' + esc(label) + '</span>' + tipHTML(why, 'Why ' + label + ' has no control') + '</span></div><span class="pg-ctl-none">' + esc(short) + '</span>';
      controlsEl.appendChild(ctl);
      return ctl;
    }
    (c.noControl || []).forEach(function (n, i) { noneRow(n.label, n.short, n.why, n.at != null ? n.at : 3000 + i); });
    // Figma's props the code does not build yet: listed with the rest, offered but not drawn.
    (c.unbuilt || []).forEach(function (u) {
      noneRow(u.label, 'Not in code', 'Figma has this prop, but the code does not build it yet', u.at);
    });
    // In Figma's order (its panel's: variants first, then the rest as Figma lists them), built or not.
    var ordered = Array.prototype.slice.call(controlsEl.children).map(function (k, i) { return { k: k, at: k.dataset.at === undefined ? 1e6 + i : +k.dataset.at }; })
      .sort(function (a, b) { return a.at - b.at; }).map(function (x) { return x.k; });
    showFirst(ordered, function (k) { return k._prop; }).forEach(function (k) { controlsEl.appendChild(k); });
    dependents();
    if (!controlsEl.children.length) { var none = document.createElement('div'); none.className = 'cc-empty pg-empty--state'; none.setAttribute('role', 'status'); if (c.codeOnly) none.innerHTML = emptyHTML('props', 'No props to set', c.api && c.api.group && !c.api.group.draws ? 'Its parts take the props: ' + esc(c.api.group.parts.map(function (p) { return p.call; }).join(', ')) + '. Code shows them put together.' : (c.codeOnly.props || []).length ? 'Its props are under Code, as its code declares them.' : 'Its code declares no props.');
      else {
        // Why there is nothing to set: the panel draws a prop only once Figma and the code agree on it (Parity), so it says
        // whether Figma gives none, or how far apart the two are, and links to Parity (the owner's, 1 December 2026).
        var pr = ((c.parity && c.parity.rows) || []).filter(function (r) { return r.type === 'Prop'; }), st = { differs: 0, figma: 0, code: 0 };
        pr.forEach(function (r) { if (r.status in st) st[r.status]++; });
        var gaps = [st.differs ? st.differs + (st.differs === 1 ? ' differs' : ' differ') : '', st.figma ? st.figma + ' only in Figma' : '', st.code ? st.code + ' only in the code' : ''].filter(Boolean);
        // Shown as an empty state: centred in the panel, its words and a real button (the owner's, 1 December 2026).
        none.innerHTML = !pr.length ? emptyHTML('props', 'No props to set', 'Figma gives it no props, so there is nothing to set here.')
          : emptyHTML('props', 'No props to set yet', 'A prop is set here once Figma and the code agree on it. None does yet' + (gaps.length ? ', ' + gaps.join(' · ') : '') + '.', sysButton('a', 'See Parity', ' href="#' + esc(cid(c.name)) + '/parity"'));
      }
      controlsEl.appendChild(none); }
    return sec;
  }

