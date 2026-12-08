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
  // Full screen's mark: four corners pointing out.
  // An area shown or not (a slot's, in the Playground): the eye open while it shows, struck through while it does not.
  var EYE_PATH = '<path d="M1.5 8C3.2 5 5.4 3.5 8 3.5S12.8 5 14.5 8C12.8 11 10.6 12.5 8 12.5S3.2 11 1.5 8Z"/><circle cx="8" cy="8" r="2"/>';
  var EYE_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + EYE_PATH + '</svg>';
  var EYE_OFF_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + EYE_PATH + '<path d="M2.5 2.5l11 11"/></svg>';
  var FULL_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
  var FIGMA_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1H5.67a2.33 2.33 0 0 0 0 4.67H8ZM8 1h2.33a2.33 2.33 0 0 1 0 4.67H8ZM8 5.67H5.67a2.33 2.33 0 0 0 0 4.66H8ZM8 10.33H5.67a2.33 2.33 0 1 0 2.33 2.34Z"/><circle cx="10.33" cy="8" r="2.33"/></svg>';   // Figma's mark in lines, as every mark of the page
  // A link that leaves the guide for another site (the intent layer where it lives, a team's page): a box and an arrow out.
  var EXTERNAL_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2H14v4.5M14 2 7.5 8.5M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5"/></svg>';
  var DOWNLOAD_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5m0 0L5 7m3 3 3-3M2.5 13h11"/></svg>';
  var CODE_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4m5-8 4 4-4 4M9.5 2.5l-3 11"/></svg>';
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
  function countHTML(n) { return '<span class="cc-count"><span class="cc-hidden-text"> (</span>' + esc(String(n)) + '<span class="cc-hidden-text">)</span></span>'; }
  // A page's view switch (the owner's, 6 December 2026): icons alone in the page's own switch, never the system's, one for
  // every page that shows the same things more than one way (Tokens' table and map, Components' list and bento). Each
  // item: v, its label (said and shown on hover) and its mark, a VIEW_MARK or a 16px drawing of its own.
  var VIEW_MARK = {
    bento: '<rect x="2" y="2.5" width="7" height="11" rx="1"/><rect x="10.5" y="2.5" width="3.5" height="4.75" rx="1"/><rect x="10.5" y="8.75" width="3.5" height="4.75" rx="1"/>',
    table: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M2.5 9.75h11M6.5 6.5V13"/>',
    light: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05"/>',   // a sun: a light mode (the owner's, 7 December 2026)
    dark: '<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>',   // a moon: a dark mode
    both: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M8 5.25h4.6M8 8h5.5M8 10.75h4.6"/>',   // the page's own light-and-dark mark, its dark half shaded with three lines (the owner's, 1 and 7 December 2026)
    map: '<rect x="1.5" y="5.75" width="4.5" height="4.5" rx="1"/><rect x="10" y="1.5" width="4.5" height="4.5" rx="1"/><rect x="10" y="10" width="4.5" height="4.5" rx="1"/><path d="M6 8C8 8 8 3.75 10 3.75M6 8C8 8 8 12.25 10 12.25"/>'   // one node to two, left to right as the map runs, its nodes square as the map's are (the owner's, 6 December 2026), each open enough inside that it reads as a line, not a block (7 December 2026)
  };
  // attr: the attribute a choice is read from, when the page's own handler reads another than data-v (Tokens' data-tk-view).
  function viewSwitchHTML(items, name, on, attr) {
    attr = attr || 'data-v';
    return '<span class="cc-switch cc-switch--default cc-view-switch" role="group" aria-label="' + esc(name) + '">' + items.map(function (o) {
      return '<button type="button" ' + attr + '="' + esc(o.v) + '" aria-pressed="' + (o.v === on ? 'true' : 'false') + '" aria-label="' + esc(o.label) + '" title="' + esc(o.label) + '"><svg class="cc-vm cc-vm-' + esc(VIEW_MARK[o.mark] ? o.mark : 'own') + '" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (VIEW_MARK[o.mark] || o.mark) + '</svg></button>';
    }).join('') + '</span>';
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
