  /* ── A tip: the system's own tooltip trigger (DATA.ui.tip, read from its markup); with none (or none read yet), the
     page's default one (.cc-tip), its words in a bubble the trigger describes. ─────────────────────────────────── */
  var TIP = DATA.ui && DATA.ui.tip, TIP_NO = 0;
  // The one tooltip every part of the page uses: the round "i", its words in a bubble. o.label: the words it explains
  // (a WCAG criterion's name), written plain before the "i", as the Status table's states are. o.parts adds titled
  // paragraphs under the words: [[title, text], ...].
  function tipHTML(words, name, o) {
    o = o || {};
    var body = (o.label ? '<b class="cc-tip-title">' + esc(words) + '</b>' : esc(words)) + (o.parts || []).filter(function (x) { return x[1]; }).map(function (x) { return '<span class="cc-tip-part"><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</span>'; }).join('');
    var tip;
    if (TIP && !o.label && !o.parts) tip = TIP.markup.replace('{tip}', function () { return esc(words); }).replace('{name}', function () { return esc(name); });
    else { var id = 'cc-tip-' + (++TIP_NO); tip = '<span class="cc-tip' + (o.parts ? ' cc-tip--wide' : '') + '"><button type="button" class="cc-btn cc-btn--info" aria-label="' + esc(name || ('What ' + (o.label || words) + ' means')) + '" aria-describedby="' + id + '">?</button><span class="cc-tip-bubble" role="tooltip" id="' + id + '">' + body + '</span></span>'; }
    return o.label ? '<span class="cc-mx-why">' + esc(o.label) + tip + '</span>' : tip;
  }
  // A tip inside a table opens over it, under its mark (above it when the window has no room below), never cut by the
  // table's own scroll. On a window 1100px or narrower every tip does, so none spills past the screen's edge or is cut
  // by a row that swipes.
  var tipNarrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 1100px)') : null;
  var placeTip = function (e) {
    var t = e.target.closest && e.target.closest(tipNarrow && tipNarrow.matches ? '.cc-tip' : '.cc-mx-why .cc-tip, td .cc-tip'); if (!t) return;
    var b = t.querySelector('.cc-tip-bubble'), r = t.getBoundingClientRect(); if (!b) return;
    b.style.left = Math.max(8, Math.min(r.left, window.innerWidth - b.offsetWidth - 8)) + 'px';
    b.style.top = (r.bottom + 4 + b.offsetHeight > window.innerHeight ? r.top - 4 - b.offsetHeight : r.bottom + 4) + 'px';
  };
  document.addEventListener('mouseover', placeTip, true); document.addEventListener('focusin', placeTip, true);
  // Escape closes the default tip under the pointer or the focus; it shows again once both leave it.
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') Array.prototype.forEach.call(document.querySelectorAll('.cc-tip:hover, .cc-tip:focus-within'), function (t) { t.classList.add('is-dismissed'); }); });
  document.addEventListener('mouseout', function (e) { var t = e.target.closest && e.target.closest('.cc-tip'); if (t && !t.contains(e.relatedTarget) && !t.contains(document.activeElement)) t.classList.remove('is-dismissed'); });
  document.addEventListener('focusout', function (e) { var t = e.target.closest && e.target.closest('.cc-tip'); if (t && !t.contains(e.relatedTarget) && !t.matches(':hover')) t.classList.remove('is-dismissed'); });
  // The system's own icon for a warning (its name says so), else none: the count is still said.
  // A switch that needs attention (an area with something to do) carries the page's own small warning mark, never one
  // of the system's icons: the page's sign, the same on every system.
  var ALERT_ICON = 'warn';
  // The page's own marks for a link to Figma and to the code, the same on every system.
  // Play's mark: a triangle pointing forward.
  var PLAY_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5v9l7.5-4.5z"/></svg>';
  // The Playground's dock (the owner's, 8 December 2026): each of its buttons a mark alone, its name said to a screen
  // reader and shown on hover. Inspect a box in its corners.
  var INSPECT_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3"/><rect x="5.5" y="5.5" width="5" height="5" rx="1"/></svg>';
  var RESIZE_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 2v12M14.5 2v12M4.5 8h7M6.5 6l-2 2 2 2M9.5 6l2 2-2 2"/></svg>';   // its bars 12 tall, 13 apart; one arrow, a head at each end (the owner's, 8 December 2026)
  // Slots: a dashed place with a plus, the mark of a placeholder for content (the owner's, 8 December 2026); pressed, shown.
  var SLOT_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="1.5" width="12" height="13" rx="1.5" stroke-dasharray="2.2 2"/><path d="M8 6v4M6 8h4"/></svg>';
  // Close as an X alone (the owner's, 8 December 2026): the page's icon-only button, as the Info panel's.
  // Zoom as the theme editor's: − the value + and its reset arrow (the owner's, 8 December 2026).
  var ZOOM_IN_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
  var ZOOM_OUT_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 8h8"/></svg>';
  var ZOOM_RESET_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 3v2.5h2.5"/></svg>';
  // The zoom of whatever is drawn on a stage (the theme editor's product, a token's preview cards): back to Fit once it is
  // zoomed, in above out, down the stage's bottom right.
  function zoomHTML(cls) {
    var b = function (attr, say, title, mark) { return '<button type="button" class="cc-btn cc-btn--icon" ' + attr + ' title="' + title + '" aria-label="' + say + '">' + mark + '</button>'; };
    return '<div class="cc-te-zoom pg-zoom' + (cls ? ' ' + cls : '') + '" data-cc-scheme="light" role="group" aria-label="Zoom">' + b('data-zoom="reset" hidden', 'Zoom back to fit', 'Back to fit', ZOOM_RESET_SVG) + b('data-zoomby="1"', 'Zoom in', 'Zoom in', ZOOM_IN_SVG) + b('data-zoomby="-1"', 'Zoom out', 'Zoom out', ZOOM_OUT_SVG) + '</div>';
  }
  // A tool that stays on or off, as a plain button of the page's own, its mark alone, square (the owner's, 8 December
  // 2026: these are not a segmented control, a button with a selected state).
  function toolButton(label, mark, attrs) { return '<button type="button" class="cc-btn cc-btn--square" title="' + esc(label) + '"' + (attrs || '') + '>' + mark + '<span class="cc-hidden-text">' + esc(label) + '</span></button>'; }
  function dockButton(label, mark, attrs) { return '<button type="button" class="cc-btn cc-btn--icon pg-dock-btn" title="' + esc(label) + '"' + (attrs || '') + '>' + mark + '<span class="cc-hidden-text">' + esc(label) + '</span></button>'; }
  // A tool with choices, as a drawing app's tool flyouts (the owner's, 8 December 2026): the page's square button showing
  // the choice made, a small triangle in its corner; a click opens its list beside it, each choice its mark, its name and a
  // note (a width the code sets), the one made marked with a check and the list's chosen fill. items: { v, label, mark, note, off }. With one
  // choice to make once (an action), pick runs it and the button keeps its own mark.
  var PLAY_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.75v10.5L13 8z"/></svg>';
  // The choice made, marked as a check (the owner's, 8 December 2026: not a dot), drawn as the page's other marks are.
  var FLY_CHECK = '<svg class="cc-flyout-on" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.25 3.25L13 4.75"/></svg>';
  var FLY_NO = 0;
  function toolFlyout(label, items, cur, onPick, own) {
    var box = document.createElement('div'); box.className = 'cc-flyout';
    var id = 'cc-fly-' + (++FLY_NO);
    box.innerHTML = '<button type="button" class="cc-btn cc-btn--square cc-flyout-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="' + id + '"></button><div class="cc-select-list cc-flyout-list" id="' + id + '" role="menu" aria-label="' + esc(label) + '" hidden></div>';
    var btn = box.firstChild, list = box.lastChild, now = cur;
    var say = function () {
      var it = items.find(function (x) { return x.v === now; });
      var name = own ? label : label + ': ' + (it ? it.label : '');
      btn.innerHTML = (own || !it ? own || '' : it.mark) + '<span class="cc-flyout-tri" aria-hidden="true"></span><span class="cc-hidden-text">' + esc(name) + '</span>';
      btn.title = name;
      Array.prototype.forEach.call(list.children, function (o) { o.setAttribute('aria-checked', !own && o.dataset.v === now ? 'true' : 'false'); });
    };
    list.innerHTML = items.map(function (x) { return '<div class="cc-dd-option cc-flyout-item" role="' + (own ? 'menuitem' : 'menuitemradio') + '" tabindex="-1" data-v="' + esc(x.v) + '"' + (x.off ? ' aria-disabled="true" title="' + esc(x.off) + '"' : '') + '>' + (x.mark || '') + '<span class="cc-flyout-name">' + esc(x.label) + '</span>' + (x.note ? '<span class="cc-flyout-note">' + esc(x.note) + '</span>' : '') + (own ? '' : FLY_CHECK) + '</div>'; }).join('');
    var opts = function () { return Array.prototype.slice.call(list.children); };
    var outside = function (e) { if (!box.contains(e.target)) close(false); };
    var open = function () { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); var o = opts(), at = o.find(function (x) { return x.dataset.v === now; }) || o[0]; if (at) at.focus(); document.addEventListener('pointerdown', outside, true); };
    var close = function (back) { if (list.hidden) return; list.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); if (back) btn.focus(); };
    btn.addEventListener('click', function () { if (list.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); open(); } });
    list.addEventListener('click', function (e) {
      var o = e.target.closest('.cc-flyout-item'); if (!o || o.getAttribute('aria-disabled') === 'true') return;
      close(true); if (!own) { if (o.dataset.v === now) return; now = o.dataset.v; say(); }
      onPick(o.dataset.v);
    });
    list.addEventListener('keydown', function (e) {
      var o = opts(), i = o.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); o[(i + 1) % o.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); o[(i - 1 + o.length) % o.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); o[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); o[o.length - 1].focus(); }
      else if (e.key === 'Escape' || e.key === 'ArrowLeft') { e.preventDefault(); close(true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (o[i]) o[i].click(); }
      else if (e.key === 'Tab') close(false);
    });
    box._set = function (v) { now = v; say(); };
    say();
    return box;
  }
  // A device's mark (VIEW_MARK) as a tool's mark, or the first two letters of a name that is not a device's.
  function markOf(k, label) { return k ? '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + VIEW_MARK[k] + '</svg>' : '<span class="cc-flyout-word" aria-hidden="true">' + esc(String(label || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2)) + '</span>'; }
  // Full screen's mark: four corners pointing out.
  var FULL_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
  var FIGMA_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1H5.67a2.33 2.33 0 0 0 0 4.67H8ZM8 1h2.33a2.33 2.33 0 0 1 0 4.67H8ZM8 5.67H5.67a2.33 2.33 0 0 0 0 4.66H8ZM8 10.33H5.67a2.33 2.33 0 1 0 2.33 2.34Z"/><circle cx="10.33" cy="8" r="2.33"/></svg>';   // Figma's mark in lines, as every mark of the page
  // A link that leaves the guide for another site (the intent layer where it lives, a team's page): a box and an arrow out.
  var EXTERNAL_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2H14v4.5M14 2 7.5 8.5M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5"/></svg>';
  var DOWNLOAD_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5m0 0L5 7m3 3 3-3M2.5 13h11"/></svg>';
  // Code's one mark, wherever code is named (the owner's, 8 December 2026): two brackets and a slash, the Code link's
  // in Your sources.
  var CODE_PATH = '<path d="M4.75 3.5 1.5 8l3.25 4.5m6.5-9L14.5 8l-3.25 4.5M9.5 1.5l-3 13"/>';   // the slash clear of both brackets
  var CODE_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + CODE_PATH + '</svg>';
  // Editing a value, wherever one is edited (a token's editor, from its panel or the map): a pencil (the owner's, 8 December 2026).
  var EDIT_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 3.5l2 2L6 12H4v-2zM9 5l2 2"/></svg>';
  // The actions a row, a card or a node ends in, each a cell of the page's own icon button (.cc-cell-acts), in order:
  // [{ icon, label, title, attrs }]. A row that opens itself (tr.cc-row-open, already one stop for the keyboard) shows
  // its arrow as rowMark(): the same cell and look, not a second control (the owner's, 8 December 2026).
  var cellActsHTML = function (acts) { return '<span class="cc-cell-acts">' + acts.map(function (a) { return '<button type="button" class="cc-btn cc-btn--icon"' + (a.attrs || '') + ' aria-label="' + esc(a.label) + '" title="' + esc(a.title) + '">' + a.icon + '</button>'; }).join('<span class="cc-sep" aria-hidden="true"></span>') + '</span>'; };
  var rowMark = function () { return '<span class="cc-cell-acts" aria-hidden="true"><span class="cc-btn cc-btn--icon">' + USERS_ARROW + '</span></span>'; };
  var WARN_SVG = '<svg class="cc-switch-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M8 4.75V8.5M8 11.25h.01"/></svg>';
  // name: what the switch chooses. The group says it (WCAG 1.3.1, 4.1.2): the page's own row is a named group, and the
  // system's control carries the name itself, so the role its script gives it (a radio group) has its name.
  // A number beside a name (how many a filter holds), in its own small badge so it never reads as part of the name.
  // A phone's keyboard covers the page's foot and says so only in what is left to see: --cc-keys is how much it covers and
  // --cc-seen what is left, so a dialog, a side panel and the search end over it (their CSS). Neither is set with no
  // keyboard, nor while a person zooms in, which leaves less to see too.
  (function () {
    if (typeof window === 'undefined') return;   // read with no window (the build's own reading of the page)
    var v = window.visualViewport, html = document.documentElement, was = 0; if (!v) return;
    // The field in use and its label stand between what sticks over and under them in a panel or a dialog: its head, its tabs
    // and its buttons, which the browser scrolls a field behind.
    var clear = function () {
      var f = document.activeElement, box = f && was && f.matches('input, textarea') && f.closest('.cc-dialog, .cc-comp-panel-box'); if (!box) return;
      var sc = f.parentElement; while (sc !== box && !(/auto|scroll/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight + 1)) sc = sc.parentElement;
      var all = sc.getBoundingClientRect(), top = all.top, foot = Math.min(all.bottom, v.offsetTop + v.height);
      Array.prototype.forEach.call(box.querySelectorAll('.cc-panel-head, .cc-ts-pick-head, .cc-ts-actions, .cc-te-foot, .cc-dialog-acts'), function (e) {
        var r = e.getBoundingClientRect(); if (!r.height || e.contains(f) || !/sticky|absolute|fixed/.test(getComputedStyle(e).position)) return;
        if (e.matches('.cc-ts-actions, .cc-te-foot, .cc-dialog-acts')) foot = Math.min(foot, r.top); else if (r.top < top + 1 && r.bottom > top) top = r.bottom;
      });
      var own = f.closest('.pg-ctl, .cc-ts-tok, .cc-add-field'), a = f.getBoundingClientRect(), b = own ? own.getBoundingClientRect() : a, from = Math.min(a.top, b.top), room = foot - top - 16;
      if (a.bottom - from > room) from = a.top;
      if (from < top + 8) sc.scrollTop -= top + 8 - from; else if (a.bottom > foot - 8) sc.scrollTop += Math.min(a.bottom - foot + 8 + Math.max(0, (room - (a.bottom - from)) / 2), from - top - 8);
    };
    document.addEventListener('focusin', function () { if (was) requestAnimationFrame(clear); });
    var look = function () {
      if (Math.abs(v.scale - 1) > 0.01) return;
      var by = Math.round(window.innerHeight - v.offsetTop - v.height), open = window.innerHeight - v.height > 100; if (!open) by = 0;
      if (open) { html.style.setProperty('--cc-keys', Math.max(0, by) + 'px'); html.style.setProperty('--cc-seen', Math.round(v.height) + 'px'); }
      else if (was) { html.style.removeProperty('--cc-keys'); html.style.removeProperty('--cc-seen'); }
      was = open; if (open) requestAnimationFrame(clear);
    };
    v.addEventListener('resize', look); v.addEventListener('scroll', look);
  })();
  // A field of the page's own holds a name, a value or a question, never a person's: it says so to the browser and to
  // password managers, which offered passwords, cards and addresses for a theme's name.
  function ownField(f) { if (!f.hasAttribute('autocomplete')) f.setAttribute('autocomplete', 'off'); [['data-1p-ignore', ''], ['data-bwignore', ''], ['data-lpignore', 'true'], ['data-form-type', 'other']].forEach(function (a) { if (!f.hasAttribute(a[0])) f.setAttribute(a[0], a[1]); }); }
  document.addEventListener('focusin', function (e) { if (e.target.matches && e.target.matches('input:is(.cc-input, .cc-ts-hex, .cc-wi-val)')) ownField(e.target); }, true);
  // A question of the page's, every one in this one dialog: a picture of what it is about (top), a title, a text, what it
  // needs to know (body), then its two buttons under them. ready(dialog) says whether it can go on (a field left empty
  // says so and keeps it open). Its answer is given once it has closed as it opened, the other way round. html: the text
  // where part of it stands out, escaped already. no and refused: a second answer in Cancel's place, and left: the dialog
  // closed with no answer.
  function askDialog(o, from) {
    var d = document.createElement('dialog'), id = 'cc-ask-' + Date.now().toString(36); d.className = 'cc-dialog'; d.setAttribute('aria-labelledby', id); if (o.text || o.html) d.setAttribute('aria-describedby', id + '-text');
    d.innerHTML = (o.top ? '<div class="cc-dialog-top" aria-hidden="true">' + o.top + '</div>' : '') + '<div class="cc-dialog-body"><h2 class="cc-dialog-title" id="' + id + '">' + esc(o.title) + '</h2>' + (o.text || o.html ? '<p class="cc-dialog-text" id="' + id + '-text">' + (o.html || esc(o.text)) + '</p>' : '') + (o.body || '') +
      '<div class="cc-dialog-acts">' + sysButton('button', o.no || 'Cancel', ' data-no') + sysButton('button', o.yes, ' data-yes data-tone="' + (o.danger ? 'danger' : 'primary') + '"', null, null, o.icon || null) + '</div></div>';
    Array.prototype.forEach.call(d.querySelectorAll('input'), function (f) { ownField(f); f.setAttribute('enterkeyhint', 'done'); });   // Enter answers it, and the keyboard's key says so
    (document.querySelector('.cc-layout') || document.body).appendChild(d);
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var shut = function (then) { if (d.classList.contains('is-closing')) return; d.classList.add('is-closing'); setTimeout(function () { d.close(); d.remove(); document.documentElement.classList.remove('cc-asking'); if (then) return then(); if (from && from.isConnected) from.focus(); if (o.left) o.left(); }, still ? 0 : 380); };
    var yes = function () { if (!o.ready || o.ready(d)) shut(function () { o.then(d); }); };
    d.addEventListener('click', function (e) { if (e.target.closest('[data-no]')) shut(o.refused); else if (e.target === d) shut(); else if (e.target.closest('[data-yes]')) yes(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); yes(); } });
    d.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    document.documentElement.classList.add('cc-asking');   // the page behind it does not scroll
    d.showModal(); var f = d.querySelector('input'); if (f) { f.focus(); f.select(); } else d.querySelector('[data-no]').focus();
    return d;
  }
  function countHTML(n) { return '<span class="cc-count"><span class="cc-hidden-text"> (</span>' + esc(String(n)) + '<span class="cc-hidden-text">)</span></span>'; }
  // A page's view switch (the owner's, 6 December 2026): icons alone in the page's own switch, never the system's, one for
  // every page that shows the same things more than one way (Tokens' table and map, Components' list and bento). Each
  // item: v, its label (said and shown on hover) and its mark, a VIEW_MARK or a 16px drawing of its own.
  var VIEW_MARK = {
    bento: '<rect x="2" y="2.5" width="6.5" height="11" rx="1"/><rect x="11" y="2.5" width="3" height="4.25" rx="1"/><rect x="11" y="9.25" width="3" height="4.25" rx="1"/>',   // 1px more between its squares (the owner's, 9 December 2026)
    table: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M2.5 9.75h11M6.5 6.5V13"/>',
    light: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05"/>',   // a sun: a light mode (the owner's, 7 December 2026)
    dark: '<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>',   // a moon: a dark mode
    props: '<path d="M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6"/><circle cx="10" cy="4.5" r="1.5"/><circle cx="6" cy="11.5" r="1.5"/>',   // two sliders: a component's properties
    tokens: '<path d="M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9Z"/><circle cx="8" cy="8" r="2"/>',   // the menu's token mark (NAV_MARK.tokens)
    code: CODE_PATH,   // code's one mark
    // The devices a sizing mode can be named for, each drawn only when the system's own mode has that name (the owner's,
    // 8 December 2026).
    desktop: '<rect x="1.75" y="2.5" width="12.5" height="8.5" rx="1.25"/><path d="M6 13.5h4M8 11v2.5"/>',
    laptop: '<rect x="2.75" y="2.5" width="10.5" height="8.5" rx="1.25"/><path d="M1.25 13.5h13.5"/>',   // as tall as Desktop: screen and base from 2.5 to 13.5
    tablet: '<rect x="3.25" y="1.75" width="9.5" height="12.5" rx="1.25"/><path d="M7.25 12h1.5"/>',
    phone: '<rect x="4.75" y="1.75" width="6.5" height="12.5" rx="1.25"/><path d="M7.25 12h1.5"/>',
    watch: '<rect x="4.5" y="4.5" width="7" height="7" rx="1.5"/><path d="M6 4.5 6.5 1.75h3L10 4.5M6 11.5l.5 2.75h3l.5-2.75"/>',
    layers: '<path d="M8 2 14 5 8 8 2 5z"/><path d="M2 8.2 8 11.2l6-3"/><path d="M2 11.2 8 14.2l6-3"/>',   // three sheets stacked: its layers (the owner's, 8 December 2026)
    both: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M8 5.25h4.6M8 8h5.5M8 10.75h4.6"/>',   // the page's own light-and-dark mark, its dark half shaded with three lines (the owner's, 1 and 7 December 2026)
    map: '<rect x="1.5" y="5.75" width="4.5" height="4.5" rx="1"/><rect x="10" y="1.5" width="4.5" height="4.5" rx="1"/><rect x="10" y="10" width="4.5" height="4.5" rx="1"/><path d="M6 8C8 8 8 3.75 10 3.75M6 8C8 8 8 12.25 10 12.25"/>'   // one node to two, left to right as the map runs, its nodes square as the map's are (the owner's, 6 December 2026), each open enough inside that it reads as a line, not a block (7 December 2026)
  };
  // attr: the attribute a choice is read from, when the page's own handler reads another than data-v (Tokens' data-tk-view).
  function viewSwitchHTML(items, name, on, attr) {
    attr = attr || 'data-v';
    return '<span class="cc-switch cc-switch--default cc-view-switch" role="group" aria-label="' + esc(name) + '">' + items.map(function (o) {
      return '<button type="button" ' + attr + '="' + esc(o.v) + '" aria-pressed="' + (o.v === on ? 'true' : 'false') + '" aria-label="' + esc(o.label) + '" title="' + esc(o.label) + '"><svg class="cc-vm cc-vm-' + esc(VIEW_MARK[o.mark] ? o.mark : 'own') + '" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (VIEW_MARK[o.mark] || o.mark) + '</svg><span class="cc-vm-label" aria-hidden="true">' + esc(o.label) + '</span></button>';   // its words, shown where a switch says the one open
    }).join('') + '</span>';
  }
  // A release, drawn the same wherever the page says one (the owner's, 25 December 2026: Usage, Components, Products and a
  // component's own page each had their own): the code's mark in its green, the day it came out on hover, and a link to it
  // where the code's host has one. bare: no link, inside a card that is one itself.
  var LOG_CODE = '<path d="M5.25 4.25 1.75 8l3.5 3.75M10.75 4.25 14.25 8l-3.5 3.75M9.1 3.25 6.9 12.75"/>';   // the code's mark, as Activity's own (06-b)
  function releaseTag(v, bare, rel) {
    v = String(v || ''); if (!/\d/.test(v)) return '';
    var k = /^\d/.test(v) ? 'v' + v : v, g = (DATA.releaseLog || []).find(function (x) { return x.release === k || x.release === v; }), c = g && (g.commits || []).find(function (x) { return x.url; });
    var on = (rel && rel.on) || (g && g.releasedAt), url = rel ? rel.url : c && releaseUrl(c.url, g.release), title = on ? 'Released on ' + dayShort(on) : 'Release';
    var tag = '<span class="cc-status tl-pt tl-pt--in tl-pt--code tl-pt--new tl-pt--s">' + '<svg class="tl-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + LOG_CODE + '</svg>' + esc(k) + '</span>';
    return url && !bare ? '<a class="cc-log-release cc-version" href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(title) + '">' + tag + '</a>' : '<span class="cc-log-release cc-version" title="' + esc(title) + '">' + tag + '</span>';
  }
  // The release's own page on the code's host, from the address of a commit in it.
  function releaseUrl(commit, k) {
    var url = String(commit || '').replace(/\/-\/commit\/[0-9a-f]+$/, '/-/tags/' + encodeURIComponent(k)).replace(/\/commit\/[0-9a-f]+$/, '/releases/tag/' + encodeURIComponent(k));
    return url && url !== commit ? url : null;
  }
  function segHTML(items, name) {
    var tag = SEG ? SEG.item.tag : 'button', cls = SEG ? SEG.item.classes.join(' ') : '', group = 'cc-r' + (++RADIO_NO);
    var open = SEG ? SEG.open : '<div class="cc-switch cc-switch--default" role="group">';
    open = open.replace(/^<([\w-]+)/, '<$1 data-cc-seg');   // every segmented control, the system's or the page's, known as one (its choice slides: below)
    if (name && !/\saria-label(ledby)?=/.test(open.slice(0, open.indexOf('>')))) open = open.replace(/^<([\w-]+)/, '<$1 aria-label="' + esc(name) + '"');
    return open + items.map(function (o) {
      var text = SEG && SEG.item.label ? '<span class="' + esc(SEG.item.label) + '">' + esc(o.label) + '</span>' : esc(o.label);
      // A mark beside the words (the system's alert icon on Parity while something differs), with what it means said.
      if (o.icon) text = WARN_SVG + text;
      if (o.nav) text = navMark(o.nav).replace('cc-nav-mark', 'cc-switch-icon is-plain') + text;   // the menu's own mark for what it names, in the words' colour
      if (o.mark) text = '<svg class="cc-seg-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + o.mark + '</svg>' + text;   // a 16px drawing of what it is
      if (o.count != null) text += countHTML(o.count);   // its number in a small badge, apart from its name
      if (o.say) text += '<span class="cc-hidden-text">, ' + esc(o.say) + '</span>';
      // A radio: its input carries the choice and the label around it is what a click lands on.
      if (RADIO) text = '<input type="radio" name="' + group + '"' + (RADIO.length ? ' class="' + esc(RADIO.join(' ')) + '"' : '') + (o.off ? ' disabled' : '') + '>' + text;
      return '<' + tag + (tag === 'button' ? ' type="button"' : '') + (cls ? ' class="' + esc(cls) + '"' : '') + ' data-v="' + esc(o.v) + '"' + (o.off ? (RADIO ? '' : ' disabled') + ' aria-disabled="true" title="' + esc(o.title || '') + '"' : '') + '>' + text + '</' + tag + '>';
    }).join('') + (SEG ? SEG.close : '</div>');
  }
  // The page's own switch says its choice the way its role does: a radio is checked, a tab or an option selected, a plain
  // button pressed. A radio that also says pressed breaks WCAG 4.1.2, so when the system's script makes the options
  // radios after the page drew them, the pressed state is taken off (never on a component the page shows).
  var CHOICE_ROLE = /^(radio|menuitemradio|tab|option)$/;
  function sayChoice(el, on) {
    var role = el.getAttribute('role') || '';
    if (!CHOICE_ROLE.test(role)) { el.setAttribute('aria-pressed', on ? 'true' : 'false'); return; }
    el.removeAttribute('aria-pressed');
    el.setAttribute(/^(tab|option)$/.test(role) ? 'aria-selected' : 'aria-checked', on ? 'true' : 'false');
  }
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (ms) {
    ms.forEach(function (m) { var el = m.target; if (el.hasAttribute('aria-pressed') && el.hasAttribute('data-v') && CHOICE_ROLE.test(el.getAttribute('role') || '') && !el.closest('.pg-preview, .pg-frame')) sayChoice(el, el.getAttribute('aria-pressed') === 'true'); });
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['role'] });
  function segSelect(el, on) {
    if (SEG) {
      (SEG.selected.add || []).forEach(function (k) { el.classList.toggle(k, on); });
      (SEG.selected.remove || []).forEach(function (k) { el.classList.toggle(k, !on); });   // a stand-in button's quiet look, off when selected
      Object.keys(SEG.selected.attrs || {}).forEach(function (a) { if (on) el.setAttribute(a, SEG.selected.attrs[a]); else el.removeAttribute(a); });
    } else el.classList.toggle('selected', on);
    if (RADIO) { var r = el.querySelector('input'); if (r) r.checked = on; el.dataset.on = on ? '1' : ''; }
    else sayChoice(el, on);
    if (on) nudge();   // the system's own script places what follows the selection (a sliding pill) again
  }
