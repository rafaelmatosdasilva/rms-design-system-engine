/* ── The search, one for the whole control center: names, results and answers in one panel, opened from the left over
   everything by the menu's first button or Cmd K (Ctrl K). It holds the page's own search field (34) and Ask's answers
   (42): it draws neither, it gives them one place. ─────────────────────────────────────────── */
(function () {
  if (document.documentElement.classList.contains('cc-embed') || !document.querySelector('#cc-search input')) return;   // a page inside a panel searches nothing
  var LENS = '<path d="M7 11.33a4.33 4.33 0 1 0 0-8.66 4.33 4.33 0 0 0 0 8.66Zm3.07-1.26L13.5 13.5"/>', X = '<path d="M4 4l8 8M12 4l-8 8"/>';
  var svg = function (p) { return '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">' + p + '</svg>'; };
  var KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K', NAME = 'Search or ask a question', page = 0, turns = 0;
  // Examples, four at a time, made from this system: its latest changes, its decisions, the components with something to fix, then what any system can be
  // asked. Each is answered first, unseen, and stays only when the answer says what it must (the third of each, on the answer's own words).
  var TRY = null, making = null;
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
  var ideas = function () {
    var D = window.CC_DATA || {}, names = (D.components || []).map(function (c) { return c.name; }), own = [], any = [];
    var has = function (t) { return function (a) { return a.toLowerCase().indexOf(String(t).toLowerCase()) >= 0; }; }, one = function (l) { return l.filter(function (x, i) { return x && l.indexOf(x) === i; }); };
    var moved = [];
    (D.releaseLog || []).forEach(function (r) { (r.commits || []).forEach(function (c) { var w = String(c.subject || '').split(':')[0].trim().toLowerCase(); (c.where || []).map(function (x) { return x.name || x; }).concat(w).forEach(function (n) { if (names.indexOf(n) >= 0) moved.push([c.date, n]); }); }); });
    (D.contractChanges || []).forEach(function (c) { (c.changes || []).forEach(function (x) { if (names.indexOf(x.name) >= 0) moved.push([c.at, x.name]); }); });
    moved = one(moved.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }).map(function (x) { return x[1]; }));
    var decided = (D.decisions || []).filter(function (d) { return d.status !== 'replaced' && d.title; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var changed = moved.slice(0, 3).map(function (n) { return ['history', 'What changed in ' + n + '?', has('last change to ' + n), n]; });
    var who = decided.filter(function (d) { return d.title.length <= 48; }).slice(0, 3).map(function (d) { return ['decisions', 'Who decided “' + d.title + '”?', has('it was decided: ' + d.title), d.component]; });
    var about = one(decided.map(function (d) { return d.component; })).slice(0, 3).map(function (n) { return ['decisions', 'What did we decide about ' + n + '?', function (a) { return /^\d+ decisions? about/.test(a) && has('about ' + n)(a); }, n]; });
    var near = one(moved.concat(names)), fix = near.slice(0, 4).map(function (n) { return ['accessibility', 'Which accessibility issues does ' + n + ' have?', has(' on ' + n), n, /^\d+ issues?/]; });
    var props = near.filter(function (n) { var c = (D.components || []).filter(function (c) { return c.name === n; })[0]; return c && c.api && (c.api.props || []).length > 1; }).slice(0, 2).map(function (n) { return ['components', 'Which props does ' + n + ' have?', function (a) { return /takes [1-9]/.test(a) && has(n)(a); }, n]; });
    var use = near.slice(0, 4).map(function (n) { return ['documentation', 'When should I use ' + n + '?', function (a) { return has(n)(a) && !/no approved guidance|^About /i.test(a); }, n]; });
    for (var i = 0; i < 4; i++) [changed, who, fix, about, props, use].forEach(function (l) { if (l[i]) own.push(l[i]); });
    any = [['components', 'What is the most complex component?'], ['tokens', 'How many tokens do we have?', /[1-9]\d* token/], ['rules', 'Which rules are not followed?', /[1-9]\d* rules?/], ['history', 'What changed recently?'], ['documentation', 'Which components have no documentation?', /^[1-9]/], ['tokens', 'Which token is used the most?', /most used/], ['components', 'Which components are only in Figma?', /^[1-9]\d* components?/], ['rules', 'How many deterministic gates do we have?', /\d/], ['themes', 'Which themes do we have?', /theme/i], ['components', 'How many components do we have?', /[1-9]/]];
    return { own: own, any: any };
  };
  // The answer's words, or nothing when it has none to give
  var said = function (t) { var d = document.createElement('div'); d.innerHTML = window.CC_ASK._try(t); if (d.querySelector('.cc-ask-none, .cc-ask-near')) return ''; var a = d.textContent.replace(/\s+/g, ' ').trim(); return /undefined|I don.t know/.test(a) ? '' : a; };
  var stands = function (x) { var a = said(x[1]); return !!a && [x[2], x[4]].every(function (m) { return !m || (m.test ? m.test(a) : m(a)); }); };
  // Two of this system's own beside two any system has, no part and no component twice in a set where there is another
  var sets = function (own, any) {
    var out = [], pick = function (l, set) { var i = l.findIndex(function (x) { return !set.some(function (y) { return y[0] === x[0] || (x[3] && y[3] === x[3]); }); }); return l.length ? l.splice(i < 0 ? 0 : i, 1)[0] : null; };
    own = own.slice(); any = any.slice();
    while (own.length + any.length && out.length < 5) { var set = []; [own, any, own, any].forEach(function (l) { var x = pick(l, set) || pick(l === own ? any : own, set); if (x) set.push(x); }); if (set.length < 4 && out.length) break; out.push(set); }
    return out;
  };
  var make = function () {
    if (making) return making;
    return making = window.CC_ASK._ready().then(function () { return new Promise(function (done) {
      var all = ideas(), ok = { own: [], any: [] }, l = all.own.map(function (x) { return ['own', x]; }).concat(all.any.map(function (x) { return ['any', x]; }));
      (function next() { var t = performance.now(); while (l.length && performance.now() - t < 30) { var x = l.shift(); if (stands(x[1])) ok[x[0]].push(x[1]); } if (l.length) { setTimeout(next, 0); return; } TRY = sets(ok.own, ok.any); page = 0; examples(); done(TRY); })();
    }); });
  };
  var html = document.documentElement, box, q, input, talk, side, reply, talking = false, name = '', from = -1, more = false, asked = '';
  var narrow = function () { return innerWidth <= 1100; }, on = function () { return html.classList.contains('cc-findering'); };
  var flag = function (e, c, v) { if (e.classList.contains(c) !== v) e.classList.toggle(c, v); };
  var fit = function () { if (!input.value || input.value !== asked) asked = ''; flag(box, 'is-typing', !!input.value.trim() && !asked); flag(box, 'has-text', !!input.value); var n = box.querySelectorAll('.cc-ask-q').length; if (!n) talking = false; flag(box, 'is-talking', talking); flag(box, 'has-asked', !!asked); flag(box, 'has-talk', !!n); };
  // One field at a time: the search's own on top, or, in a conversation, the question's at the bottom
  // Back to the start
  var toSearch = function () { talking = false; if (input.value) { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); } fit(); seen(); input.focus({ preventScroll: true }); };
  // The title gives way as the list scrolls, as a page's does; never where that would leave nothing to scroll
  var shrink = function (e) { var l = e.target; if (!l.matches || !l.matches('.cc-results, .cc-finder-body')) return; var k = l.scrollHeight - l.clientHeight > 120 ? Math.min(1, l.scrollTop / 80) : 0; box.style.setProperty('--cc-fd-k', k.toFixed(3)); };
  var grown = function () { if (box) box.style.setProperty('--cc-fd-k', 0); };
  var toTalk = function () {
    talking = true; pairs(); input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
    var wide = matchMedia('(hover: hover)').matches; (wide ? input : box.querySelector('.cc-finder-x')).focus({ preventScroll: true }); keep(wide);
  };
  // The field goes on saying what is answered under it, the caret after its last word
  var keep = function (pick) { var l = box.querySelectorAll('.cc-ask-q'), e = l[l.length - 1]; if (!e) return; input.value = asked = e.textContent.trim(); q.querySelector('.cc-search-clear').hidden = false; fit(); if (pick) input.setSelectionRange(input.value.length, input.value.length); };
  // A question asked from an answer's own suggestion takes the field too
  var follow = function () { if (!talking || !asked) return; var l = box.querySelectorAll('.cc-ask-q'), e = l[l.length - 1]; if (e && e.textContent.trim() !== asked) { from = -1; pairs(); keep(matchMedia('(hover: hover)').matches); seen(); } };
  // One field, always in the same place; under it the question sent from it, with those that followed from its suggestions, never the ones before
  var pairs = function () { var l = box.querySelector('.cc-ask-log'); if (!l) return; var last = l.querySelectorAll('.cc-ask-q').length - 1, n = -1; if (from < 0 || from > last) from = last; Array.prototype.forEach.call(l.children, function (e) { if (e.matches('.cc-ask-q')) n++; flag(e, 'cc-fd-off', n < from); flag(e, 'cc-fd-q1', n === from && e.matches('.cc-ask-q')); }); };
  var seen = function () { grown(); box.querySelector('.cc-finder-body').scrollTop = 0; };
  var tell = function () { var r = document.querySelector('.cc-fd-rail'); if (r) r.setAttribute('aria-expanded', String(on())); };
  // It lies over everything, and holds what is under it still
  var hold = function (v) { var m = document.getElementById('cc-main'); if (m) m.inert = v; side.inert = v; };   // over everything: nothing behind it can be reached
  var ground = function () { if (!box) return; var m = document.getElementById('cc-main'), l = m.getBoundingClientRect().left, c = document.querySelector('.cc-section:not([hidden])'); box.style.setProperty('--cc-fd-bg', getComputedStyle(m).backgroundColor); box.style.setProperty('--cc-fd-left', Math.round(l) + 'px'); if (c) box.style.setProperty('--cc-fd-x', Math.round(c.getBoundingClientRect().left - l) + 'px'); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { setTimeout(ground, 50); });
  // The start: where to go, each card filled with what is in it, then questions in the results' own rows
  var ICON = function (h) { var a = document.querySelector('.cc-sidebar a[href="#' + h + '"] svg'); return a ? '<span class="cc-fd-ic" aria-hidden="true">' + a.outerHTML + '</span>' : ''; };
  // On a component's page the questions about it come first, then the system's
  var ideasNow = function () { var here = (window.CC_ASK._here() || []).slice(0, 4).map(function (t) { return ['components', t]; }); return here.length > 1 ? [here].concat(TRY) : TRY; };
  // Tried only once somebody goes for the panel: each is a whole answer, too much work for a page nobody asks on
  var wanted = false, want = function () { wanted = true; if (!TRY) make(); };
  var examples = function () { if (!TRY) { if (wanted) make(); return; } var now = ideasNow(); page = page % (now.length || 1); flag(box, 'no-ideas', !now.length); if (!now.length) return; box.querySelector('.cc-fd-more').hidden = now.length < 2; box.querySelector('.cc-finder-try .cc-fd-qs').innerHTML = now[page].map(function (x) { return '<button type="button" class="cc-fd-try">' + ICON(x[0]) + '<span class="cc-fd-t">' + esc(x[1]) + '</span></button>'; }).join(''); };
  var count = function (h) { var a = document.querySelector('.cc-sidebar a[href="#' + h + '"]'), m = a && /(\d+)/.exec(a.textContent); return m ? m[1] : '0'; };
  // One row for each kind of thing the search finds, with how many there are; a kind with none is not offered
  var KINDS = [['components', 'Components'], ['tokens', 'Tokens'], ['rules', 'Rules'], ['decisions', 'Decisions']];
  var howMany = function (h) { return h === 'rules' ? CC.foundRules().length : h === 'decisions' ? (window.CC_DATA && CC_DATA.decisions || []).length : +count(h); };
  var tiles = function () {
    box.querySelector('.cc-fd-go').innerHTML = KINDS.map(function (k) { var n = howMany(k[0]); return n ? '<a class="cc-btn" href="#' + (k[0] === 'decisions' ? 'history?show=decisions' : k[0]) + '">' + ICON(k[0]) + '<span class="cc-fd-t">' + k[1] + '</span><span class="cc-count"><span class="cc-hidden-text"> (</span>' + n + '<span class="cc-hidden-text">)</span></span></a>' : ''; }).join('');
    examples();
  };
  var open = function () { page = 0; wanted = true;
    talking = false; if (asked) { asked = ''; input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); }
    var nav = document.body.classList.contains('cc-nav-open');
    if (nav) { var c = document.querySelector('.cc-nav-close'); if (c) c.click(); }
    if (!box.scrim) { box.scrim = document.createElement('div'); box.scrim.className = 'cc-fd-scrim'; box.scrim.addEventListener('click', function () { close(); }); box.parentNode.insertBefore(box.scrim, box); }
    tiles(); ground(); grown(); void box.offsetWidth; flag(html, 'cc-findering', true); box.inert = false; hold(true); tell(); fit(); input.focus({ preventScroll: true }); if (!nav) input.select();
  };
  var close = function (back) { if (!on()) return; flag(html, 'cc-findering', false); box.inert = true; hold(false); tell(); var r = document.querySelector(narrow() ? '#cc-menu' : '.cc-fd-rail'); if (back !== false && r) r.focus({ preventScroll: true }); };
  // The result whose page is open says so
  // Every row ends in the tables' own arrow, the same button look, so it answers the pointer as theirs does.
  var GO = '<span class="cc-cell-acts cc-fd-row-go" aria-hidden="true"><span class="cc-btn cc-btn--icon"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span></span>';
  var arrows = function () { Array.prototype.forEach.call(box.querySelectorAll('.cc-results > a, .cc-fd-qs .cc-fd-try'), function (a) { if (!a.querySelector('.cc-fd-row-go')) a.insertAdjacentHTML('beforeend', GO); });
    // Questions close the list of everything, under their own heading; a list of one kind holds that kind alone
    var on1 = box.querySelector('.cc-fd-seg [aria-pressed=true], .cc-fd-seg [aria-selected=true], .cc-fd-seg [aria-checked=true]'); flag(box, 'one-kind', !!on1 && on1.dataset.v !== 'all');
    var first = box.querySelector('.cc-results .cc-ask-sugg'), head = box.querySelector('.cc-results .cc-fd-sugg-h'); if (!first && head) head.remove(); if (first && first.previousElementSibling !== head || first && !head) { if (!head) { head = document.createElement('div'); head.className = 'cc-fd-sugg-h'; head.textContent = 'Ask'; } first.parentNode.insertBefore(head, first); }
    var seg = box.querySelector('.cc-fd-seg'), all = seg && seg.querySelector('[data-v=all] .cc-count'); if (all) { var kinds = 0; Array.prototype.forEach.call(seg.querySelectorAll('[data-v]:not([data-v=all])'), function (b) { var c = b.querySelector('.cc-count'), n = c ? +c.textContent.replace(/\D/g, '') : 0; b.hidden = !n; if (n) kinds++; }); seg.hidden = kinds < 2; }   // nothing found: nothing to choose between
  };
  var here = function () { Array.prototype.forEach.call(box.querySelectorAll('.cc-results a[data-n]'), function (a) { var h = a.getAttribute('href'), t = h.split('token=')[1], yes = t ? location.hash.indexOf('token=' + t) > 0 : location.hash.split(/[/?]/)[0] === h; if (yes) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); };
  // An answer comes into the column, under the questions before it; called by the engine's Ask in place of its side panel
  window.CC_FINDER = function (log, root) {
    if (log.parentNode !== talk) { talk.appendChild(log); box.appendChild(root.querySelector('.cc-ask-foot')); reply = box.querySelector('.cc-ask-form input');  }
    if (more) return true;
    if (!on()) open(); from = -1; setTimeout(function () { from = -1; toTalk(); seen(); }, 0); setTimeout(function () { from = -1; pairs(); fit(); seen(); }, 80); return true; };
  var ask = function (t) { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); window.CC_ASK.ask(t); };
  var build = function () {
    // Ready by the time it opens: found from when the pointer or the focus reaches what opens it
    ['pointerover', 'focusin'].forEach(function (n) { document.addEventListener(n, function (e) { if (!wanted && e.target.closest && e.target.closest('.cc-fd-rail, #cc-menu')) want(); }, { passive: true }); });
    q = document.getElementById('cc-search'); input = q.querySelector('input'); side = document.querySelector('.cc-sidebar');
    box = document.createElement('section'); box.className = 'cc-finder'; box.setAttribute('aria-label', 'Search'); box.inert = true;
    new MutationObserver(function () { arrows(); follow(); }).observe(box, { childList: true, subtree: true });
    box.innerHTML = '<header class="cc-fd-ph"><h2><span class="cc-fd-ph-t">Search or ask</span></h2><button type="button" class="cc-btn cc-btn--icon cc-finder-x" aria-label="Close" title="Close (Esc)">' + svg(X) + '</button></header><div class="cc-finder-body"><div class="cc-finder-try"><h3 class="tl-lab cc-fd-browse">Search in</h3><div class="cc-fd-go"></div><div class="cc-fd-any"><h3 class="tl-lab cc-fd-ask-t">Ask anything, for example</h3></div><div class="cc-fd-qs" aria-live="polite"></div><button type="button" class="cc-btn cc-fd-more" aria-label="Other ideas" title="Other ideas"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.7M13.5 2.5v3.200h-3.200"/></svg><span>Other ideas</span></button><p class="cc-fd-priv">Nothing you ask leaves your computer.</p></div>' +
      '<div class="cc-finder-talk"></div></div>';
    (document.querySelector('.cc-layout') || document.body).appendChild(box); box.insertBefore(q, box.querySelector('.cc-finder-body')); name = (document.querySelector('.cc-sidebar-header') || side).textContent.trim().split(/living/i)[0].trim(); talk = box.querySelector('.cc-finder-talk');
    var clr = q.querySelector('.cc-search-clear'); clr.setAttribute('aria-label', 'Clear'); clr.title = 'Clear';
    clr.addEventListener('click', toSearch);
    // The field's button sends a question. A name needs none: its results come while it is typed
    var go = document.createElement('button'); go.type = 'button'; go.className = 'cc-btn cc-btn--fill cc-ask-send cc-fd-send'; go.hidden = true; go.innerHTML = svg('<path d="M3.5 2.5h9A1.5 1.5 0 0 1 14 4v6a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.75V11.5H3.5A1.5 1.5 0 0 1 2 10V4a1.5 1.5 0 0 1 1.5-1.5Z"/>') + '<span>Ask</span>'; go.setAttribute('aria-label', 'Ask ' + name); go.title = 'Ask ' + name; q.insertBefore(go, input.nextSibling);
    var says = function () { go.hidden = !!asked && input.value === asked || !input.value.trim() || !q.querySelector('.cc-ask-row[aria-selected="true"]'); flag(box, 'can-ask', !go.hidden); var none = !go.hidden && !!q.querySelector('.cc-fd-none'); if (none === say.hidden) { say.hidden = !none; say.textContent = none ? 'Nothing has this name. Send it as a question.' : ''; } fit(); };
    var say = document.createElement('p'); say.className = 'cc-fd-say'; say.setAttribute('role', 'status'); say.hidden = true; q.insertBefore(say, input.nextSibling);
    new MutationObserver(says).observe(q.querySelector('.cc-results'), { childList: true });
    go.addEventListener('mousedown', function (e) { e.preventDefault(); });
    go.addEventListener('click', function () { input.focus({ preventScroll: true }); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    input.addEventListener('input', function () { setTimeout(says, 0); });
    box.addEventListener('scroll', shrink, true);
    // A question already answered is not sent again: Enter does nothing until its words change
    window.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target === input && asked && input.value === asked) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    var up = function () { q.querySelector('.cc-results').scrollTop = 0; grown(); }; q.querySelector('.cc-fd-seg').addEventListener('click', function () { up(); setTimeout(function () { input.dispatchEvent(new Event('input', { bubbles: true })); }, 0); });   // another list starts at its top
    input.addEventListener('input', function () { fit(); up(); setTimeout(here, 0); });
    input.addEventListener('focus', function () { setTimeout(here, 20); });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
    box.addEventListener('click', function (e) {
      if (e.target.closest('.cc-finder-x')) { close(); return; }
      if (box.classList.contains('is-typing') && !e.target.closest('a, button')) { input.focus({ preventScroll: true }); return; }   // the results never go while there is a word in the field
      if (e.target.closest('.cc-fd-more')) { if (!TRY || !ideasNow().length) return; page += 1; examples(); var m = box.querySelector('.cc-fd-more svg'); turns += 1; m.style.rotate = turns * 360 + 'deg'; box.querySelector('.cc-fd-qs').classList.add('is-new'); return; }
      var t = e.target.closest('button.cc-fd-try'); if (t) { ask(t.querySelector('.cc-fd-t').textContent); return; }
      // Opening something closes it
      if (e.target.closest('.cc-results a[data-n], [data-ask-go], .cc-fd-go a')) { close(false); }
    });
  };
  var place = function () {
    if (!box) return; var rail = document.querySelector('.cc-rail'), b = document.querySelector('.cc-fd-rail'); if (!rail) return;
    if (!b) {
      var d = document.createElement('div'); d.innerHTML = '<button type="button" class="cc-rail-btn cc-fd-rail" aria-expanded="false" aria-label="' + NAME + '" title="' + NAME + ' (' + KEY + ')"><span class="cc-rail-ic">' + svg(LENS) + '</span><span class="cc-rail-lb" aria-hidden="true">Search</span></button>'; b = d.firstChild;
      b.addEventListener('click', function () { if (on() && document.body.classList.contains('cc-nav-open')) { document.querySelector('.cc-nav-close').click(); toSearch(); } else if (on()) close(); else open(); });
      rail.addEventListener('click', function (e) { var o = e.target.closest('.cc-rail-btn'); if (o && o !== b && !o.matches('.cc-rail-full, .cc-rail-mode')) close(false); }, true);   // another area: the search gives its place
    }
    if (rail.firstChild !== b) rail.insertBefore(b, rail.firstChild);
    window.dispatchEvent(new Event('resize'));
  };
  // A key opens the search from any page: "/" as documentation sites have it, and Ctrl K (Cmd K on a Mac) as
  // applications do. Never a "/" typed in a field, and never over a browser shortcut of its own (Alt, or Shift).
  var typing = function (el) { return !!el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName)); };
  window.addEventListener('keydown', function (e) {
    if (!box || e.altKey || e.shiftKey || e.defaultPrevented) return;
    var meta = e.metaKey || e.ctrlKey, key = String(e.key).toLowerCase();
    if (meta ? key !== 'k' : key !== '/' || typing(document.activeElement)) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (meta && on()) close(); else open();
  }, true);
  var start = function () { build(); place(); setTimeout(place, 700); setTimeout(place, 1600); new ResizeObserver(function () { ground(); }).observe(document.getElementById('cc-main')); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // Esc also from the menu beside the page
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && on() && !e.defaultPrevented && !document.body.classList.contains('cc-nav-open')) { e.preventDefault(); close(); } });
  window.addEventListener('hashchange', function () { close(false); setTimeout(function () { place(); here(); }, 50); });
  // A page chosen in the menu, also the one already open under it
  document.addEventListener('click', function (e) { if (on() && e.target.closest('.cc-sidebar a[href^="#"]')) close(false); });
})();
