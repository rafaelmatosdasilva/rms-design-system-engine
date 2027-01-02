// wcag-page.js - the WCAG 2.1 A and AA checks that run in the page, on one component's root element.
//
// Plain browser code with no imports: the audit's Chrome injects it (a11y-check.mjs), the control center carries it in
// its page (styleguide-gen.mjs) and runs it on every variant. Two calls, on window.__wcag21:
//   check(root, opts)    → { findings: [{ kind, sc, desc }], ran: [kind], spoken: [{ desc, role, name, says }] }
//                          what the markup and the CSS show, and what a screen reader says on each control
//   interact(root, opts) → Promise of { findings, ran }    what it does when used (hover, focus, input, press, keys)
//   facts(root)          → { role, name, states, focusable, keys }   its control as a screen reader is given it, for
//                          the contract: the role, where its name comes from, the states it announces, whether Tab
//                          reaches it and the keys a native control answers
// `ran` names each check that had something to look at (a component with no link never runs the link check), so a
// criterion with nothing failing is said to be met only where it was tried. `desc` locates the element as the audit
// does (tag#id.class), so a finding names the component it sits in. opts: { name } (the component's name, for the
// status-message check), { example } (drawn with sample links and out of its container, so neither is held against it),
// { wait } (ms a hover or focus is given to show its content, 300 by default), { triggers } (how many
// elements the hover check tries, 10 by default), { keys } (true where the component's own script is on the page: its
// keys are pressed; drawn as markup alone, nothing would answer them), { skip } (key checks the caller makes itself with real keys: 'arrows', 'escape',
// 'focusreturn', 'modalescape'), { host, stage } (an element or a selector: the host page's own area, and where in it the
// component is drawn; what appears in the host outside the stage while a control is hovered is the page's, not the component's).
(function (g) {
  'use strict';
  var FOCUSABLE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable=""],[contenteditable=true]';
  var CONTROL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=option],[role=combobox],[role=textbox],[role=searchbox],[role=slider],[role=spinbutton],[tabindex]:not([tabindex="-1"])';
  var ROLES = ('alert alertdialog application article banner blockquote button caption cell checkbox code columnheader combobox complementary ' +
    'contentinfo definition deletion dialog directory document emphasis feed figure form generic grid gridcell group heading img image insertion link list ' +
    'listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph ' +
    'presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status ' +
    'strong subscript superscript switch tab table tablist tabpanel term textbox time timer toolbar tooltip tree treegrid treeitem').split(' ').concat(
    // The roles of the ARIA modules for digital publishing (doc-*) and graphics (graphics-*), valid on the web too.
    ('doc-abstract doc-acknowledgments doc-afterword doc-appendix doc-backlink doc-biblioentry doc-bibliography doc-biblioref doc-chapter doc-colophon ' +
    'doc-conclusion doc-cover doc-credit doc-credits doc-dedication doc-endnote doc-endnotes doc-epigraph doc-epilogue doc-errata doc-example doc-footnote ' +
    'doc-foreword doc-glossary doc-glossref doc-index doc-introduction doc-noteref doc-notice doc-pagebreak doc-pagefooter doc-pageheader doc-pagelist ' +
    'doc-part doc-preface doc-prologue doc-pullquote doc-qna doc-subtitle doc-tip doc-toc graphics-document graphics-object graphics-symbol').split(' '));
  var ARIA = ('activedescendant atomic autocomplete braillelabel brailleroledescription busy checked colcount colindex colindextext colspan controls current ' +
    'describedby description details disabled dropeffect errormessage expanded flowto grabbed haspopup hidden invalid keyshortcuts label labelledby ' +
    'level live modal multiline multiselectable orientation owns placeholder posinset pressed readonly relevant required roledescription rowcount ' +
    'rowindex rowindextext rowspan selected setsize sort valuemax valuemin valuenow valuetext').split(' ');
  var BOOL = { atomic: 1, busy: 1, disabled: 1, expanded: 1, hidden: 1, modal: 1, multiline: 1, multiselectable: 1, readonly: 1, required: 1, selected: 1 };
  var TRI = { checked: 1, pressed: 1 };
  // The true-or-false attributes that also take "undefined" (ARIA's true/false/undefined type); the rest do not.
  var UNDEF_OK = { expanded: 1, hidden: 1, selected: 1, grabbed: 1 };
  // Whole numbers, and numbers.
  var INT = { colcount: 1, colindex: 1, colspan: 1, level: 1, posinset: 1, rowcount: 1, rowindex: 1, rowspan: 1, setsize: 1 };
  var NUM = { valuemin: 1, valuemax: 1, valuenow: 1 };
  // The values an enumerated ARIA attribute takes.
  var TOKEN_VALUES = { live: 'off polite assertive', current: 'page step location date time true false', haspopup: 'false true menu listbox tree grid dialog',
    sort: 'ascending descending none other', orientation: 'horizontal vertical undefined', autocomplete: 'inline list both none', relevant: 'additions removals text all' };
  // The states a role must carry (ARIA 1.2, required states and properties), when the role is written on an element that
  // does not give them natively (a <input type=checkbox> carries its checked state; a <div role=checkbox> must say it).
  var REQUIRED = { checkbox: ['checked'], radio: ['checked'], switch: ['checked'], menuitemcheckbox: ['checked'], menuitemradio: ['checked'],
    slider: ['valuenow'], scrollbar: ['valuenow', 'controls'], combobox: ['expanded'], heading: ['level'], meter: ['valuenow'] };
  var NATIVE = { checkbox: 'input[type=checkbox]', radio: 'input[type=radio]', switch: 'input[type=checkbox]', slider: 'input[type=range]',
    combobox: 'select,input:not([type])[list],input[type=text][list],input[type=search][list]', heading: 'h1,h2,h3,h4,h5,h6', meter: 'meter' };
  var IDREFS = ['labelledby', 'describedby', 'controls', 'owns', 'activedescendant', 'errormessage', 'details', 'flowto'];
  // A role that has to sit inside another (WCAG 1.3.1, ARIA's required context).
  var CONTEXT = { tab: '[role=tablist]', option: '[role=listbox],[role=group],[role=combobox],select,datalist', menuitem: '[role=menu],[role=menubar],[role=group]',
    menuitemcheckbox: '[role=menu],[role=menubar],[role=group]', menuitemradio: '[role=menu],[role=menubar],[role=group]', treeitem: '[role=tree],[role=group]',
    row: 'table,[role=table],[role=grid],[role=treegrid],[role=rowgroup]', cell: '[role=row],tr', gridcell: '[role=row],tr', columnheader: '[role=row],tr', rowheader: '[role=row],tr', listitem: '[role=list],ul,ol,menu' };
  // A field asking for something about the person (WCAG 1.3.5) and the autocomplete token it needs.
  var PURPOSE = [[/e-?mail/i, 'email'], [/phone|mobile|\btel\b/i, 'tel'], [/first.?name|given.?name|forename/i, 'given-name'], [/last.?name|family.?name|surname/i, 'family-name'],
    [/full.?name|your.?name|^name$/i, 'name'], [/user.?name|login/i, 'username'], [/new.?password/i, 'new-password'], [/password/i, 'current-password'],
    [/street|address.?line|^address/i, 'street-address'], [/postal|post.?code|zip/i, 'postal-code'], [/\bcity\b|town/i, 'address-level2'], [/country/i, 'country-name'],
    [/organi[sz]ation|company/i, 'organization'], [/birth|bday|date.?of.?birth/i, 'bday'], [/credit.?card|card.?number/i, 'cc-number']];
  var TOKENS = ('name honorific-prefix given-name additional-name family-name honorific-suffix nickname username new-password current-password one-time-code ' +
    'organization-title organization street-address address-line1 address-line2 address-line3 address-level4 address-level3 address-level2 address-level1 ' +
    'country country-name postal-code cc-name cc-given-name cc-additional-name cc-family-name cc-number cc-exp cc-exp-month cc-exp-year cc-csc cc-type ' +
    'transaction-currency transaction-amount language bday bday-day bday-month bday-year sex url photo tel tel-country-code tel-national tel-area-code ' +
    'tel-local tel-extension email impp').split(' ');
  var VAGUE = /^(click here|here|more|read more|learn more|see more|link|this|go|details|continue|info)$/i;
  var STATUSY = /toast|snack|notif|alert|banner|status|message|feedback|(?<!up)(?<!down)loader|loading|spinner|progress|saving|saved/i;
  // What only looks like one by its name: what loads a file up or down, a callout or a page's banner (words that stand on the page from the start), a list
  // of steps named after its progress.
  function standing(el, name) { return /callout|(page|hero|promo|site|cookie|top)[-_ ]?banner/i.test((typeof el.className === 'string' ? el.className : '') + ' ' + name) || [el].concat(Array.prototype.slice.call(el.querySelectorAll('ol,ul'))).filter(function (l) { return /^(OL|UL)$/.test(l.tagName); }).some(function (l) { return l.children.length > 1; }) && /progress|step/i.test((typeof el.className === 'string' ? el.className : '') + ' ' + name); }
  // A banner that shows a picture (never an icon beside its words) is part of the page, not a message that arrives. Any
  // other word of a message in its name (an alert banner) still makes it one.
  function pictured(el) {
    var words = (typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '');
    return /banner/i.test(words) && !STATUSY.test(words.replace(/banner/gi, '')) && Array.prototype.some.call(el.querySelectorAll('img,picture,video'), function (n) { var r = n.getBoundingClientRect(); return r.width >= 96 && r.height >= 64; });
  }
  // A skeleton, or a line or a block inside one: the component's name, its tag or its class says it. A box named
  // skeleton that holds something to use is a page's layout, not what stands in for it.
  function skeletonOf(el, root, name) {
    var NAMED = /skeleton|shimmer/i;
    for (var n = el, k = 0; n && k < 6 && n !== document.body; n = up(n), k++) {
      if (NAMED.test(n.tagName + ' ' + (typeof n.className === 'string' ? n.className : '') + (n === root ? ' ' + (name || '') : ''))) return n === el || !n.querySelector(FOCUSABLE);
      if (n === root) break;
    }
    return false;
  }
  var LIVE = '[role=status],[role=alert],[role=log],[role=marquee],[role=timer],[role=progressbar],[aria-live]:not([aria-live=off]),output';
  var LOADING = '[role=progressbar],[role=status],[aria-busy=true]';

  // Shown: drawn, visible, not transparent, with a size. The browser answers for the element and all its parents in one
  // call (checkVisibility); asking each parent's style in turn cost a second a pass over a large page (a control center of
  // 40 000 elements), and a press asks it every 50 ms, so a page's check never ended.
  function vis(el) {
    if (typeof el.checkVisibility === 'function') { if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; }
    else {
      var s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
      for (var p = el; p && p !== document.documentElement; p = p.parentElement) { if (p.hidden || getComputedStyle(p).display === 'none') return false; }
    }
    var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  }
  function desc(el) { return (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '')).slice(0, 80); }
  function scope(root) { return [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))); }
  // The element a role sits in, as the accessibility tree has it: the one that owns it by aria-owns, else the nearest
  // ancestor the tree keeps (a plain div or span with no role, name or ARIA of its own is passed over, as the tree does).
  function contextOf(el) {
    if (el.id) { try { var owner = (el.getRootNode() || document).querySelector('[aria-owns~="' + CSS.escape(el.id) + '"]'); if (owner) return owner; } catch (e) { /* an id CSS cannot name */ } }
    // Out of a component's shadow root to the component itself, and through the slot it is put in.
    for (var n = up(el); n; n = up(n)) {
      var r = n.getAttribute('role');
      if (r === 'none' || r === 'presentation') continue;
      if (r) return n;
      var plain = /^(DIV|SPAN|SLOT)$/.test(n.tagName) && !Array.prototype.some.call(n.attributes, function (a) { return /^aria-/.test(a.name); }) && !n.hasAttribute('tabindex');
      if (!plain) return n;
    }
    return null;
  }
  // In the accessibility tree: not display none or visibility hidden anywhere up, and not under aria-hidden.
  function inTree(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) { var cs = getComputedStyle(n); if (cs.display === 'none' || n.getAttribute('aria-hidden') === 'true') return false; }
    return getComputedStyle(el).visibility !== 'hidden';
  }
  // The words a person sees on an element, which is not what a screen reader is given (text()).
  function visibleText(el) {
    var out = '';
    (function walk(n) {
      if (n.nodeType === 3) { out += n.textContent; return; }
      if (n.nodeType !== 1) return;
      var s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return;
      if (/icon/i.test(s.fontFamily)) return;
      var r = n.getBoundingClientRect(); if (n !== el && r.width <= 1 && r.height <= 1) return;
      var block = n !== el && !/^inline/.test(s.display);
      if (block) out += ' ';
      for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
      if (block) out += ' ';
    })(el);
    return out.replace(/\s+/g, ' ').trim();
  }
  function text(el) {
    var out = '';
    (function walk(n) {
      if (n.nodeType === 3) { out += n.textContent; return; }
      if (n.nodeType !== 1 || n.getAttribute('aria-hidden') === 'true') return;
      var s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return;
      if (n.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(n.type)) out += ' ' + n.value + ' ';
      // What a slot or a component's shadow root shows is its words; a slot with nothing put in it shows its own.
      var put = n.tagName === 'SLOT' && n.assignedNodes ? n.assignedNodes() : [], kids = put.length ? put : n.shadowRoot ? n.shadowRoot.childNodes : n.childNodes;
      for (var i = 0; i < kids.length; i++) walk(kids[i]);
      if (/^(DIV|P|LI|BR|H[1-6])$/.test(n.tagName)) out += ' ';
    })(el);
    return out.replace(/\s+/g, ' ').trim();
  }
  // An id is looked for where the element that names it is: in its shadow root when it is in one, else in the page.
  // A page that draws a component many times holds its ids many times, and an id then names the first copy: the one
  // meant is the nearest, in the smallest box around the element that has it.
  function nearest(at, el, id, sel) {
    if (at.querySelectorAll('[id="' + CSS.escape(id) + '"]').length > 1) for (var n = el.parentElement; n; n = n.parentElement) { var hit = n.querySelectorAll(sel); if (hit.length) return hit; }
    return null;
  }
  function rootOf(el) { var at = el && el.getRootNode && el.getRootNode(); return at && at.getElementById ? at : document; }
  function byIds(ids, el) { var at = rootOf(el); return String(ids || '').split(/\s+/).filter(Boolean).map(function (i) { var own = el && nearest(at, el, i, '[id="' + CSS.escape(i) + '"]'); return own ? own[0] : at.getElementById(i); }); }
  function labelsOf(el) { return (el.id && /^(INPUT|SELECT|TEXTAREA|BUTTON|METER|OUTPUT|PROGRESS)$/.test(el.tagName) && nearest(rootOf(el), el, el.id, 'label[for="' + CSS.escape(el.id) + '"]')) || el.labels; }
  // What holds the focus, inside a component's open shadow root too where the page's queries reach into them.
  function active() { var a = document.activeElement; if (g.__dseDeepQueries) while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; }
  function labelled(el) {
    if (el.getAttribute('aria-labelledby')) return byIds(el.getAttribute('aria-labelledby'), el).filter(Boolean).map(function (n) { return n.textContent; }).join(' ').replace(/\s+/g, ' ').trim();
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
    return null;
  }
  function name(el) {
    var n = labelled(el); if (n) return n;
    if (labelsOf(el) && labelsOf(el).length) return Array.prototype.map.call(labelsOf(el), function (l) { return text(l); }).join(' ').trim();
    if (el.tagName === 'IMG' || (el.tagName === 'INPUT' && el.type === 'image')) return (el.getAttribute('alt') || '').trim();
    var t = text(el); if (t) return t;
    // An image inside names it by its own name: aria-label or labelledby, its alt, else its title.
    var imgs = el.querySelectorAll('img,[role=img],svg');
    for (var i = 0; i < imgs.length; i++) { var im = imgs[i]; if (im.closest('[aria-hidden="true"]') || (/^(none|presentation)$/.test(im.getAttribute('role') || '') && !im.hasAttribute('tabindex'))) continue; var nm = labelled(im) || (im.getAttribute('alt') || '').trim() || (im.tagName === 'svg' && im.querySelector('title') ? im.querySelector('title').textContent.trim() : '') || (im.getAttribute('title') || '').trim(); if (nm) return nm; }
    return (el.getAttribute('title') || '').trim();
  }
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); };

  // ── Colour, for a control's boundary (WCAG 1.4.11) ──
  var paint = null;
  function rgba(s) {
    var m = String(s).match(/rgba?\(([^)]+)\)/);
    if (m) { var p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    // Chrome keeps oklch(), lab() and color() as written: the browser paints one pixel of it and that pixel is read.
    var fn = String(s).match(/(?:oklch|oklab|lab|lch|color|hsla?|hwb)\([^)]*\)/); if (!fn) return null;
    try {
      if (!paint) { var cv = document.createElement('canvas'); cv.width = cv.height = 1; paint = cv.getContext('2d', { willReadFrequently: true }); }
      paint.clearRect(0, 0, 1, 1); paint.fillStyle = '#000'; paint.fillStyle = fn[0]; paint.fillRect(0, 0, 1, 1);
      var d = paint.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: Math.round(d[3] / 255 * 1000) / 1000 };
    } catch (e) { return null; }
  }
  function over(f, b) { return { r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 }; }
  // Its id is used again in its own page or shadow root: each component may use the same id inside itself. On a page that
  // draws one case after another, each case is a page of its own.
  function inOneRoot(el) { var at = el.getRootNode(), box = at === document && el.closest('[data-dse-case]') || at; return Array.prototype.filter.call(box.querySelectorAll('[id="' + el.id.replace(/["\\]/g, '\\$&') + '"]'), function (n) { return n.getRootNode() === at; }).length > 1; }
  // A part of a component that is itself disabled (its host carries the attribute): inactive as the component is.
  function hostOff(el) { var h = el.getRootNode && el.getRootNode().host; return !!h && h.hasAttribute('disabled') && h.getAttribute('disabled') !== 'false'; }
  // Kept for screen readers only (clipped to nothing, or a box of a pixel): it has no place on the screen to be out of.
  function unseen(el) { for (var n = el; n; n = up(n)) { var s = getComputedStyle(n), b = n.getBoundingClientRect(); if (/absolute|fixed/.test(s.position) && /^rect\((?:[01](?:px)?,? ?){4}\)$/.test(s.clip) || /^inset\((50|100)%/.test(s.clipPath) || /hidden|clip/.test(s.overflowX) && b.width <= 1 && b.height <= 1) return true; } return false; }
  // Scrolled out of the box that holds it (a dialog's long body): it has no place on the screen to come before or after.
  function scrolledOut(el) {
    var r = el.getBoundingClientRect();
    for (var n = up(el); n && n !== document.body && n !== document.documentElement; n = up(n)) {
      if (n.nodeType !== 1 || !/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowY)) continue;
      var b = n.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
      if (mid <= b.top || mid >= b.bottom) return true;
    }
    return false;
  }
  // Scrolled under a part that floats over its box and holds the other (a dialog's fixed footer): out of sight there, so
  // it has no place to come before or after. below: what floats; el: what may be under it.
  function scrolledUnder(el, below) {
    for (var s = up(el); s && !(/auto|scroll/.test(getComputedStyle(s).overflowY) && s.scrollHeight > s.clientHeight + 1); s = up(s)) if (s === document.body) return false;
    if (!s) return false;
    var r = el.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    for (var n = below; n && n !== document.body && !n.contains(el); n = up(n)) {
      if (!/absolute|fixed|sticky/.test(getComputedStyle(n).position)) continue;
      var b = n.getBoundingClientRect(); if (x > b.left && x < b.right && y > b.top && y < b.bottom) return true;
    }
    return false;
  }
  // What comes before the one at i, in a list in the order of the code, leaving out what is scrolled under it.
  function beforeIt(list, i) { for (var k = i - 1; k >= 0; k--) if (!scrolledUnder(list[k], list[i])) return list[k]; return null; }
  // A field that takes no entry: its value is read, never typed, so its box is not what a person has to find.
  function readOnly(el) { return el.readOnly === true || el.getAttribute('aria-readonly') === 'true'; }
  // The text fields a component holds, in its shadow root and in those inside it too.
  var FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]):not([type=range]):not([type=color]):not([type=file]),select,textarea,[role=textbox],[role=searchbox],[role=combobox],[role=spinbutton]';
  function fieldsIn(el) {
    var out = [];
    (function walk(n) {
      if (n !== el && n.matches && n.matches(FIELD)) out.push(n);
      Array.prototype.forEach.call(n.children || [], walk);
      if (n.shadowRoot) Array.prototype.forEach.call(n.shadowRoot.children, walk);
    })(el);
    return out;
  }
  // Set as invalid by whoever uses it: the attribute a custom element or a wrapper takes for it, or the element's own property.
  function saysInvalid(el) {
    var own = el.tagName.indexOf('-') > 0, on = function (a) { return el.hasAttribute(a) && !/^(false|0)$/i.test(el.getAttribute(a)); };
    return on('data-invalid') || el.getAttribute('aria-invalid') === 'true' || own && (on('invalid') || on('error') || on('has-error') || el.invalid === true);
  }
  // The modal dialog an element is in, or null: what is behind an open one and what is in it have no order between them.
  function modalOf(el) { for (var n = el; n; n = up(n)) if (n.nodeType === 1 && (n.getAttribute('aria-modal') === 'true' || n.tagName === 'DIALOG' && n.matches(':modal'))) return n; return null; }
  // What an element is drawn in: the slot it is put in, its parent, else the host of its shadow root.
  function up(n) { return n.assignedSlot || n.parentElement || (n.getRootNode && n.getRootNode().host) || null; }
  function behind(el) {
    var layers = [];
    for (var p = el; p; p = up(p)) { var c = rgba(getComputedStyle(p).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    var bg = { r: 255, g: 255, b: 255, a: 1 };
    for (var i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  }
  function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  // What draws a control's edge: the element itself, or (a native box drawn hidden) the box its label shows.
  function edgeOf(el) {
    var s = getComputedStyle(el);
    // A <button role="switch"> kept for the keyboard and a screen reader alone is drawn by its label too.
    var hiddenNative = /^(checkbox|radio|switch)$/.test(el.getAttribute('role') || '') && unseen(el) || el.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(el.type) && (+s.opacity === 0 || s.appearance === 'none' && el.getBoundingClientRect().width < 2 || s.clipPath !== 'none' || el.getBoundingClientRect().width < 2);
    if (!hiddenNative) return el.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(el.type) && s.appearance !== 'none' ? null : el;   // a native box the browser draws: its own edge
    var host = (labelsOf(el) && labelsOf(el)[0]) || el.parentElement; if (!host) return null;
    var best = null, bw = 0;
    Array.prototype.forEach.call(host.querySelectorAll('*'), function (n) {
      if (n === el || !vis(n)) return;
      var r = n.getBoundingClientRect(); if (r.width > 72 || r.height > 40 || r.width < 6) return;
      var ns = getComputedStyle(n), w = Math.max(parseFloat(ns.borderTopWidth) || 0, parseFloat(ns.borderLeftWidth) || 0);
      var fill = rgba(ns.backgroundColor);
      if (w > bw || (!best && fill && fill.a > 0)) { best = n; bw = w; }
    });
    return best;
  }
  function boundary(el) {
    var s = getComputedStyle(el), bg = behind(up(el) || el), own = rgba(s.backgroundColor), best = 0;
    var drawn = ['Top', 'Right', 'Bottom', 'Left'].filter(function (side) { return (parseFloat(s['border' + side + 'Width']) || 0) >= 1 && s['border' + side + 'Style'] !== 'none'; });
    // One line at its left or its right alone parts it from what is beside it (a page list in a bar): no edge of its own.
    if (drawn.length === 1 && /^(Left|Right)$/.test(drawn[0])) drawn = [];
    drawn.forEach(function (side) {
      var c = rgba(s['border' + side + 'Color']); if (!c || c.a === 0) return;
      best = Math.max(best, ratio(over(c, bg), bg));
    });
    // An edge drawn as an outline (a field in error, often).
    if (s.outlineStyle !== 'none' && s.outlineStyle !== 'auto' && (parseFloat(s.outlineWidth) || 0) >= 1) { var line = rgba(s.outlineColor); if (line && line.a > 0) best = Math.max(best, ratio(over(line, bg), bg)); }
    if (own && own.a > 0) best = Math.max(best, ratio(over(own, bg), bg));
    var sh = s.boxShadow && s.boxShadow !== 'none' ? rgba(s.boxShadow) : null;
    if (sh && sh.a > 0) best = Math.max(best, ratio(over(sh, bg), bg));
    return best;
  }

  // The line under a field when something else draws it: a thin element beside it, or its wrapper's own ::before or
  // ::after. How far it stands out, 0 where there is none.
  function lineUnder(el) {
    var box = up(el), er = el.getBoundingClientRect(), best = 0; if (!box || box === document.body || fieldsIn(box).length > 1) return 0;
    Array.prototype.forEach.call(box.children, function (n) {
      var r = n.getBoundingClientRect();
      if (n !== el && r.height > 0 && r.height <= 4 && r.width >= er.width * 0.8 && r.top >= er.bottom - 5 && r.top <= er.bottom + 8 && vis(n)) best = Math.max(best, boundary(n));
    });
    var br = box.getBoundingClientRect(); if (Math.abs(br.bottom - er.bottom) > 8) return best;
    ['::before', '::after'].forEach(function (which) {
      var s = getComputedStyle(box, which); if (!s.content || s.content === 'none' || s.position !== 'absolute' || s.transform !== 'none' || +s.opacity === 0 || s.visibility === 'hidden') return;
      var line = parseFloat(s.borderBottomWidth) >= 1 && s.borderBottomStyle !== 'none' ? rgba(s.borderBottomColor) : rgba(s.backgroundColor), tall = (parseFloat(s.height) || 0) + (parseFloat(s.borderBottomWidth) || 0);
      if (tall >= 1 && tall <= 4 && parseFloat(s.width) >= er.width * 0.8 && Math.abs(parseFloat(s.bottom)) <= 4 && line && line.a > 0) { var bg = behind(box); best = Math.max(best, ratio(over(line, bg), bg)); }
    });
    return best;
  }
  // The clearest thing drawn inside a box (a switch's knob, a tick): what shows its state where it cannot be changed.
  function markIn(el) {
    var best = 0;
    scope(el).forEach(function (n) {
      if (n !== el && vis(n)) { best = Math.max(best, boundary(n)); var f = /^(path|circle|rect|polygon|polyline|line)$/i.test(n.tagName) && rgba(getComputedStyle(n).fill); if (f && f.a > 0) best = Math.max(best, ratio(over(f, behind(n)), behind(n))); }
      ['::before', '::after'].forEach(function (which) {
        var s = getComputedStyle(n, which), c = s.content && s.content !== 'none' && parseFloat(s.width) >= 4 && parseFloat(s.height) >= 4 ? rgba(s.backgroundColor) : null, bg = behind(n);
        if (c && c.a > 0) best = Math.max(best, ratio(over(c, bg), bg));
      });
    });
    return best;
  }
  // A list with its own arrow, filled with the very colour around it: nothing is drawn as its edge, and the arrow shows it.
  function plainList(el) {
    if (el.tagName !== 'SELECT') return false;
    var fill = rgba(getComputedStyle(el).backgroundColor), around = behind(up(el) || el), box = up(el);
    return !!fill && ratio(over(fill, around), around) < 1.01 && (getComputedStyle(el).backgroundImage !== 'none' || !!(box && box !== document.body && fieldsIn(box).length === 1 && box.querySelector('svg,img')));
  }

  // 1.4.11 Non-text contrast: the edge of a field, a checkbox, a radio or a switch stands out 3:1 from what is around it.
  function edgeCheck(root, all, shown, push, seen) {
    shown.concat(all.filter(function (el) { return el.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(el.type); })).forEach(function (el) {
      var field = (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|image|range|color|file|hidden)$/i.test(el.type)) || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || /^(textbox|searchbox|combobox)$/.test(el.getAttribute('role') || '');
      var box = el.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(el.type) || /^(checkbox|radio|switch)$/.test(el.getAttribute('role') || '');
      if (!field && !box || el.disabled || el.getAttribute('aria-disabled') === 'true' || field && readOnly(el)) return;
      var edge = field ? el : edgeOf(el); if (!edge || !vis(edge)) return;
      // A field drawn inside a wrapper that carries its edge (an input in a bordered wrapper): the wrapper's edge is the one
      // seen. A faint bar far wider than the field (a page list in a pager) holds it with other things and is no edge of it.
      if (field && edge.parentElement && edge.parentElement !== root.parentElement) { var w = edge.parentElement; var wr = w.getBoundingClientRect(), fr = edge.getBoundingClientRect(); if (wr.height <= fr.height + 16 && boundary(w) > boundary(edge) && (wr.width <= fr.width * 2 || boundary(w) >= 3)) edge = w; }
      // Or by a box round it and its message (a field in error, outlined with what is wrong): the line that box draws. The
      // field is at its top, however long its message or its open list makes it.
      if (field && boundary(edge) < 3) for (var box1 = up(edge), k = 0; box1 && k < 4 && box1 !== root.parentElement; box1 = up(box1), k++) {
        var br = box1.getBoundingClientRect(), er = el.getBoundingClientRect(), bs = getComputedStyle(box1);
        if (br.width > er.width + 32 || er.top - br.top > 48 || fieldsIn(box1).length > 1) break;
        if (((parseFloat(bs.outlineWidth) || 0) >= 1 && bs.outlineStyle !== 'none' || (parseFloat(bs.borderBottomWidth) || 0) >= 1 && bs.borderBottomStyle !== 'none') && boundary(box1) >= 3) { edge = box1; break; }
      }
      seen('boundary');
      var r = boundary(edge);
      if (r < 3 && field) r = Math.max(r, lineUnder(el));
      // One that cannot be changed is read, never found to be used: what shows its state is enough.
      if (r < 3 && box && readOnly(el)) r = Math.max(r, markIn(edge));
      if (r < 3 && edge === el && boundary(el) < 1.01 && plainList(el)) return;
      // No edge drawn at all (a field shown as plain text) asks nothing of 1.4.11; an edge drawn too faint does.
      if (r > 0 && r < 3) push('boundary', '1.4.11', edge, 'its edge stands out ' + (Math.floor(r * 10) / 10).toFixed(1) + ':1 from what is around it, needs 3:1');
    });
  }

  // A heading that holds nothing but the slot of the component being shown, which this example fills with nothing.
  function slotLeftOpen(el) {
    var box = el.closest('[data-dse-case]'), at = el.querySelector && el.querySelector('slot');
    for (var i = 0; at && i < 8; i++) {
      var host = at.getRootNode && at.getRootNode().host; if (!host) return false;
      var put = at.assignedNodes().filter(function (n) { return n.nodeType === 1 || n.textContent.trim(); });
      if (!put.length) return host.parentElement === box;
      if (put.length > 1 || put[0].nodeType !== 1) return false;
      at = put[0].tagName === 'SLOT' ? put[0] : null;
    }
    return false;
  }
  function wordsElsewhere(el) {
    var sec = el.closest('[data-dse-component]'); if (!sec) return false;
    var head = /^H[1-6]$/.test(el.tagName);
    if (head && slotLeftOpen(el)) return true;
    var cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    var like = Array.prototype.slice.call(sec.querySelectorAll(head ? 'h1,h2,h3,h4,h5,h6' : el.tagName.toLowerCase() + (cls ? '.' + CSS.escape(cls) : ''))).filter(function (n) { return !head || !cls || n.classList.contains(cls); });
    var first = sec.querySelector('[data-dse-case]'), said = function (n) {
      // What a value shows is no name for it: a control that holds one is named by its label alone.
      var holds = /^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) || /^(spinbutton|slider|scrollbar|textbox|searchbox|combobox|listbox|progressbar|meter|img|dialog|alertdialog|grid|tree|tablist|radiogroup)$/.test(n.getAttribute('role') || '');
      if (!holds) return !!(name(n) || text(n));
      return !!(labelled(n) || (labelsOf(n) && labelsOf(n).length && name(n)) || (n.getAttribute('title') || '').trim());
    };
    // An example that empties a text on purpose (label="") is the example with no words, not the component.
    var own = el.closest('[data-dse-case]');
    if (own && /(^|, )[\w-]+=""(,|$)/.test(own.getAttribute('data-dse-case') || '') && like.some(said)) return true;
    return like.some(said) && !(first && !first.contains(el) && like.some(function (n) { return first.contains(n) && said(n); }));
  }

  function check(root, opts) {
    opts = opts || {};
    var out = [], ran = {}, all = scope(root).filter(function (el) { return el.nodeType === 1; });
    var push = function (kind, sc, el, why) { out.push({ kind: kind, sc: sc, desc: (el ? desc(el) : '') + (why ? ' (' + why + ')' : '') }); };
    var seen = function (kind) { ran[kind] = 1; };
    var shown = all.filter(vis);
    // A component drawn as an example (opts.example, or by the engine's own harness): where its links go, what they
    // say and what holds it belong to the page that uses it, not to the component.
    var example = !!opts.example || !!(root.closest && root.closest('[data-dse-component]'));
    // A heading, a label or a control this example leaves without words that another example of the same component has:
    // its words are the page's to give, and only this example was not given them. One that has them in the component's
    // first example and loses them in this one is the component's doing, and is reported.
    var given = function (el) { return example && wordsElsewhere(el); };
    var outermost = function (el) { for (var n = el; n !== root; n = n.parentElement) if (!n.parentElement || n.parentElement.children.length > 1) return false; return true; };

    // 1.1.1 Non-text content: an image with no alt, an image button with no alt, a role=img with no name.
    shown.forEach(function (el) {
      // Hidden from assistive technology, or marked as decoration (role none or presentation), it needs no name. A title
      // names it too. An alt of spaces only is not the empty alt that marks decoration: it names it with nothing.
      if (el.closest('[aria-hidden="true"]') || (/^(none|presentation)$/.test(el.getAttribute('role') || '') && !el.matches('input') && !el.hasAttribute('tabindex'))) return;
      var titled = !!(el.getAttribute('title') || '').trim();
      if (el.tagName === 'IMG') { seen('textalt'); var alt = el.getAttribute('alt'); if (alt === null) { if (!titled && !labelled(el)) push('textalt', '1.1.1', el, 'no alt'); } else if (alt.length && !alt.trim() && !titled && !labelled(el)) push('textalt', '1.1.1', el, 'its alt is only spaces'); else if (/\.(png|jpe?g|gif|svg|webp)$/i.test(alt)) push('textalt', '1.1.1', el, 'its alt is a file name'); }
      else if (el.tagName === 'INPUT' && el.type === 'image') { seen('textalt'); if (!((el.getAttribute('alt') || '').trim() || labelled(el) || titled)) push('textalt', '1.1.1', el, 'an image button with no alt'); }
      else if (el.getAttribute('role') === 'img') { seen('textalt'); if (!labelled(el) && !el.querySelector('title')) push('textalt', '1.1.1', el, 'role="img" with no name'); }
    });

    // 1.2.2 Captions and 1.4.2 Audio control: a video with no captions track; sound that starts by itself.
    shown.forEach(function (el) {
      if (el.tagName !== 'VIDEO') return;
      seen('media');
      if (!el.querySelector('track[kind=captions],track[kind=subtitles]')) push('captions', '1.2.2', el, 'no captions track');
    });
    // Sound plays whether or not it is drawn (an <audio> with no controls has no size), so every one is looked at. It is
    // fine when it can be paused or stopped (its own controls, or a play, pause, stop or mute button beside it), when it
    // lasts 3 seconds or less, or when it carries no sound at all.
    all.forEach(function (el) {
      if (!/^(VIDEO|AUDIO)$/.test(el.tagName) || !el.autoplay || el.muted) return;
      seen('media');
      if (el.controls) return;
      var box = el.parentElement, near = box ? Array.prototype.slice.call(box.querySelectorAll('button,[role=button]')) : [];
      if (near.some(function (b) { return /\b(play|pause|stop|mute)\b/i.test(name(b)); })) return;
      var src = el.currentSrc || el.getAttribute('src') || '', frag = src.match(/#t=([\d.]*),([\d.]+)/);
      var length = frag ? +frag[2] - (+frag[1] || 0) : (isFinite(el.duration) ? el.duration : null);
      if (length !== null && length <= 3) return;
      if (typeof el.webkitAudioDecodedByteCount === 'number' && el.currentTime > 0.3 && el.webkitAudioDecodedByteCount === 0) return;
      push('autoaudio', '1.4.2', el, 'plays sound by itself, with no way to pause or stop it');
    });

    // 1.3.1 Info and relationships: groups of choices named as a group, tables with headers, roles in the context they need.
    var radios = shown.filter(function (el) { return (el.tagName === 'INPUT' && el.type === 'radio') || el.getAttribute('role') === 'radio'; });
    var groups = {};
    radios.forEach(function (r) { var k = r.name || (r.parentElement && desc(r.parentElement)); (groups[k] = groups[k] || []).push(r); });
    Object.keys(groups).forEach(function (k) {
      var list = groups[k]; if (list.length < 2) return;
      seen('group');
      var holder = list[0].closest('fieldset,[role=radiogroup],[role=group]');
      var named = holder && (holder.tagName === 'FIELDSET' ? !!(holder.querySelector('legend') && text(holder.querySelector('legend'))) || !!labelled(holder) : !!labelled(holder));
      // An example that empties the group's name on purpose is that example, not the component.
      if (!named && holder && holder.querySelector('legend') && given(holder.querySelector('legend'))) return;
      if (!named) push('group', '1.3.1', list[0].closest('[class]') || list[0], 'radio buttons with no group named around them (a fieldset with a legend, or role="radiogroup" with aria-label)');
    });
    shown.forEach(function (el) {
      var role = el.getAttribute('role');
      if ((role === 'radiogroup' || role === 'group' && el.querySelector('input,[role=radio],[role=checkbox]')) ) { seen('group'); if (!labelled(el)) push('group', '1.3.1', el, 'role="' + role + '" with no name'); }
      if (el.tagName === 'TABLE' && el.querySelectorAll('td').length > 1) { seen('table'); if (!el.querySelector('th,[role=columnheader],[role=rowheader]')) push('table', '1.3.1', el, 'a data table with no header cells'); }
      var alone = example && outermost(el);   // a part drawn alone: what holds it is where it is used
      if (!alone && role && CONTEXT[role]) { seen('context'); var ctx = contextOf(el); if (!ctx || !ctx.matches(CONTEXT[role])) push('context', '1.3.1', el, 'role="' + role + '" outside ' + CONTEXT[role].split(',')[0]); }
      if (!alone && el.tagName === 'LI') { seen('context'); if (!el.parentElement || !/^(UL|OL|MENU)$/.test(el.parentElement.tagName) && !el.parentElement.closest('[role=list]')) push('context', '1.3.1', el, '<li> outside a list'); }
    });

    // 1.3.2 Meaningful sequence: what a screen reader reads (words, an image's alt, a control) comes in the code in the
    // order it is seen, with one control or none as well as many. A control is read as one: its own words are inside it.
    // What is hidden from a screen reader is not read.
    var reads = shown.filter(function (el) {
      if (el.closest('[aria-hidden="true"]')) return false;
      if (unseen(el) || scrolledOut(el)) return false;
      if (el.matches(FOCUSABLE) || (el.tagName === 'IMG' && el.getAttribute('alt'))) return true;
      return Array.prototype.some.call(el.childNodes, function (k) { return k.nodeType === 3 && k.textContent.trim(); });
    });
    reads = reads.filter(function (el) { return !reads.some(function (o) { return o !== el && o.contains(el) && o.matches(FOCUSABLE); }); });
    if (reads.length > 1) {
      seen('readorder');
      var rtlR = getComputedStyle(root).direction === 'rtl';
      for (var r = 1; r < reads.length; r++) {
        var readA = beforeIt(reads, r); if (!readA) continue;
        var ra = readA.getBoundingClientRect(), rb = reads[r].getBoundingClientRect();
        // Two that share neither a row nor a column (a chart's labels round a pie) have no order to be seen in.
        var sameRow = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > Math.min(ra.height, rb.height) / 2;
        var sameColumn = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 0;
        var before = sameRow ? (rtlR ? rb.left > ra.left + 4 : rb.right < ra.left + 4 && rb.left < ra.left - 4) : sameColumn && rb.bottom <= ra.top;
        if (before && modalOf(reads[r]) === modalOf(readA) && !reads[r].contains(readA) && !readA.contains(reads[r])) { push('readorder', '1.3.2', reads[r], 'read after ' + desc(readA) + ', which is shown after it'); break; }
      }
    }

    // 2.4.3 Focus order: what Tab reaches comes in the order it is seen. Columns beside each other (a board) are read each
    // from top to bottom, so the top of the next one comes after the foot of the one before.
    var nextColumn = function (from, to, rtl) {
      var path = function (n) { var l = []; for (; n; n = up(n)) l.unshift(n); return l; };
      var x = path(from), y = path(to), k = 0; while (k < x.length && x[k] === y[k]) k++;
      var drawn = function (l) { for (var j = k; j < l.length; j++) { var q = l[j].getBoundingClientRect(); if (q.width && q.height) return q; } return null; };
      var p = drawn(x), q = drawn(y); if (!p || !q) return false;
      return Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.height, q.height) / 2 && (rtl ? q.right <= p.left + 1 : q.left >= p.right - 1);
    };
    var stops = shown.filter(function (el) { return el.matches(FOCUSABLE) && el.tabIndex >= 0 && !el.disabled && !unseen(el) && !scrolledOut(el); });
    if (stops.length > 1) {
      seen('order');
      var rtl = getComputedStyle(root).direction === 'rtl';
      for (var i = 1; i < stops.length; i++) {
        var stopA = beforeIt(stops, i); if (!stopA) continue;
        var a = stopA.getBoundingClientRect(), b = stops[i].getBoundingClientRect();
        var row = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2;
        var back = row ? (rtl ? b.left > a.left + 4 : b.right < a.left + 4 && b.left < a.left - 4) : b.bottom <= a.top;
        if (back && modalOf(stops[i]) === modalOf(stopA) && !stops[i].contains(stopA) && !stopA.contains(stops[i]) && (row || !nextColumn(stopA, stops[i], rtl))) { push('order', '2.4.3', stops[i], 'Tab reaches it after ' + desc(stopA) + ', which is shown after it'); break; }
      }
    }

    // 1.3.5 Identify input purpose: a field asking about the person says what it asks for (autocomplete). A component
    // that takes its autocomplete from the page that uses it (opts.takes, or the harness's mark) is not asked for it: which
    // one is right (current-password or new-password) is that page's to say.
    var taken = (opts.takes || []).concat(((root.closest && root.closest('[data-dse-takes]') || root).getAttribute('data-dse-takes') || '').split(/\s+/)).indexOf('autocomplete') >= 0;
    shown.forEach(function (el) {
      if (!(el.tagName === 'INPUT' && /^(text|email|tel|password|url|)$/i.test(el.getAttribute('type') || '') || el.tagName === 'SELECT')) return;
      var hint = [el.name, el.id, el.getAttribute('placeholder'), name(el), el.type === 'email' ? 'email' : '', el.type === 'tel' ? 'phone' : ''].join(' ');
      var hit = PURPOSE.filter(function (p) { return p[0].test(hint); })[0]; if (!hit) return;
      var ac = (el.getAttribute('autocomplete') || '').trim().toLowerCase().split(/\s+/).pop();
      if (!ac && taken) return;
      seen('autocomplete');
      if (TOKENS.indexOf(ac) < 0) push('autocomplete', '1.3.5', el, 'asks for ' + hit[1] + ' with ' + (ac ? 'autocomplete="' + ac + '"' : 'no autocomplete') + ', needs autocomplete="' + hit[1] + '"');
    });

    edgeCheck(root, all, shown, push, seen);

    // 2.2.2 Pause, stop, hide and 2.3.1 Three flashes: what moves by itself for more than 5 seconds, what flashes.
    var secs = function (v) { return Math.max.apply(null, [0].concat(String(v).split(',').map(function (x) { x = x.trim(); return (x.slice(-2) === 'ms' ? parseFloat(x) / 1000 : parseFloat(x)) || 0; }))); };
    shown.forEach(function (el) {
      var s = getComputedStyle(el); if (s.animationName === 'none') return;
      var d = secs(s.animationDuration), n = s.animationIterationCount === 'infinite' ? Infinity : Math.max.apply(null, String(s.animationIterationCount).split(',').map(parseFloat));
      if (!(d > 0)) return;
      seen('moving');
      // A skeleton stands in for what is loading, as a spinner does. A banner's own art is not loading anything.
      var loading = el.closest(LOADING) || skeletonOf(el, root, opts.name) || STATUSY.test(((typeof el.className === 'string' ? el.className : '') + ' ' + (el.parentElement && typeof el.parentElement.className === 'string' ? el.parentElement.className : '')).replace(/banner/gi, ''));
      // A loading indicator that turns fast is a spinner, not a flash: only one inside role=progressbar or role=status is let go.
      if (n === Infinity && d < 0.34 && !el.closest(LOADING)) push('flash', '2.3.1', el, 'repeats ' + Math.round(1 / d) + ' times a second');
      if (d * n > 5 && !loading && s.animationPlayState !== 'paused') push('pause', '2.2.2', el, 'moves for more than 5 seconds with no way to stop it');
    });

    // 2.4.4 Link purpose: a link says where it goes.
    all.forEach(function (el) {
      if (!el.matches('a[href],[role=link]') || !inTree(el)) return;
      seen('link');
      var n = name(el);
      if (!n && wordsElsewhere(el)) return;   // the example that empties its words
      if (!n) push('link', '2.4.4', el, 'no words');
      else if (!example && VAGUE.test(n.trim()) && !el.getAttribute('aria-describedby')) push('link', '2.4.4', el, '"' + n.trim() + '" says nothing about where it goes');
    });

    // 3.3.2 Labels or instructions: a field's placeholder is not its label (it goes once typing starts, and is often faint).
    shown.forEach(function (el) {
      if (!el.matches('input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=image]):not([type=range]):not([type=color]),textarea') || !el.getAttribute('placeholder')) return;
      seen('placeholderlabel');
      if (!labelled(el) && !(labelsOf(el) && labelsOf(el).length && text(labelsOf(el)[0])) && !(el.getAttribute('title') || '').trim()) push('placeholderlabel', '3.3.2', el, 'named only by its placeholder "' + el.getAttribute('placeholder').slice(0, 30) + '", which goes once typing starts');
    });

    // 2.4.6 Headings and labels: none is empty.
    all.forEach(function (el) {
      if (!inTree(el)) return;
      if (/^H[1-6]$/.test(el.tagName) || el.getAttribute('role') === 'heading') { seen('emptylabel'); if (!name(el) && !given(el)) push('emptylabel', '2.4.6', el, 'an empty heading'); }
      if (el.tagName === 'LABEL' || el.tagName === 'LEGEND') { seen('emptylabel'); if (!text(el) && !el.querySelector('input,select,textarea') && !given(el)) push('emptylabel', '2.4.6', el, 'an empty ' + el.tagName.toLowerCase()); }
    });

    // 2.5.3 Label in name: the words on a control are in the name a screen reader and voice control use, as whole words.
    // The words are the ones a person sees: text hidden from a screen reader but on screen counts, text drawn off
    // screen (a 1px clip) does not, letters in inline pieces run together ("A" "C" "T" reads ACT), an icon font's
    // ligature ("search" drawn as a magnifier) is no words, and a hint in brackets after the label is not the label.
    shown.forEach(function (el) {
      if (!el.matches(CONTROL)) return;
      // A control that shows a value (a slider's 3, a stepper's 1) shows that value, not its label.
      if (/^(slider|spinbutton|progressbar|meter|scrollbar)$/.test(el.getAttribute('role') || '') || el.matches('input[type=range],input[type=number],progress,meter')) return;
      // A list that opens shows the option chosen, a value too; a scrolled area shows its content, and no one calls it by it.
      // So does one that holds words to read or type (a copyable line of code): the words are its value.
      if (/^(combobox|textbox|searchbox)$/.test(el.getAttribute('role') || '') || /^(listbox|tree|grid)$/.test(el.getAttribute('aria-haspopup') || '') || (/^(DIV|SECTION|ARTICLE|MAIN)$/.test(el.tagName) && /^(|region|group|dialog|document|none|presentation|tabpanel)$/.test(el.getAttribute('role') || ''))) return;
      var given = labelled(el); if (!given) return;
      var seenText = visibleText(el).replace(/\([^()]*\)\s*$/, '');
      var shownWords = norm(seenText); if (!shownWords || !/[\p{L}\p{N}]/u.test(shownWords) || /^\p{L}$/u.test(shownWords)) return;   // one letter alone ("X") is a symbol, a digit is not
      seen('labelname');
      if ((' ' + norm(given) + ' ').indexOf(' ' + shownWords + ' ') < 0) push('labelname', '2.5.3', el, 'shows "' + seenText.trim().slice(0, 30) + '" but is named "' + given.slice(0, 30) + '"');
    });

    // 4.1.1 Parsing and 4.1.2 Name, role, value: ids once, roles and ARIA that exist, references that resolve, values ARIA allows.
    var twice = {};
    all.forEach(function (el) {
      if (el.id) { seen('aria'); if (!twice[el.id] && el.getRootNode().querySelectorAll && inOneRoot(el)) { twice[el.id] = 1; push('dupid', '4.1.1', el, 'id="' + el.id + '" is used more than once'); } }
      var role = el.getAttribute('role');
      if (role) {
        seen('aria');
        var roles = role.split(/\s+/).filter(Boolean);
        // A list of roles is a role and its fallbacks: it is wrong only when none of them is a role ARIA knows.
        if (!roles.some(function (r) { return ROLES.indexOf(r) >= 0; })) roles.forEach(function (r) { push('aria', '4.1.2', el, 'role="' + r + '" is not an ARIA role'); });
        // The first role ARIA knows is the one used: a screen reader cannot tell its state when a required one is missing.
        var used = roles.filter(function (r) { return ROLES.indexOf(r) >= 0; })[0];
        // Only what is in the accessibility tree is held to it (shown, even with no size, and not hidden from it), and a
        // separator Tab reaches is a widget whose value is required.
        var needs = (REQUIRED[used] || []).concat(used === 'separator' && el.tabIndex >= 0 && el.hasAttribute('tabindex') ? ['valuenow'] : []);
        if (used && needs.length && inTree(el) && !(NATIVE[used] && el.matches(NATIVE[used]))) {
          var missing = needs.filter(function (k) { return !el.hasAttribute('aria-' + k); });
          if (missing.length) push('aria', '4.1.2', el, 'role="' + used + '" without ' + missing.map(function (k) { return 'aria-' + k; }).join(' and '));
        }
      }
      Array.prototype.forEach.call(el.attributes, function (at) {
        if (at.name.indexOf('aria-') !== 0) return;
        seen('aria');
        var k = at.name.slice(5), v = at.value.trim();
        if (ARIA.indexOf(k) < 0) { push('aria', '4.1.2', el, at.name + ' is not an ARIA attribute'); return; }
        // An attribute with no value at all is as if it were absent: there is no value to be wrong.
        if (v === '') return;
        if (BOOL[k] && !(UNDEF_OK[k] ? /^(true|false|undefined)$/ : /^(true|false)$/).test(v)) push('aria', '4.1.2', el, at.name + '="' + v + '" takes true or false');
        if (INT[k] && !/^-?\d+$/.test(v)) push('aria', '4.1.2', el, at.name + '="' + v + '" takes a whole number');
        if (NUM[k] && !/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v)) push('aria', '4.1.2', el, at.name + '="' + v + '" takes a number');
        if (TRI[k] && !/^(true|false|mixed|undefined)$/.test(v)) push('aria', '4.1.2', el, at.name + '="' + v + '" takes true, false or mixed');
        if (k === 'invalid' && !/^(true|false|grammar|spelling)$/.test(v)) push('aria', '4.1.2', el, at.name + '="' + v + '" takes true, false, grammar or spelling');
        if (TOKEN_VALUES[k] && (k === 'relevant' ? v.split(/\s+/) : [v]).some(function (t) { return TOKEN_VALUES[k].split(' ').indexOf(t) < 0; })) push('aria', '4.1.2', el, at.name + '="' + v + '" takes ' + TOKEN_VALUES[k].split(' ').join(', '));
        // An error message is only read once the field is invalid, so it may point at one not yet on the page.
        if (IDREFS.indexOf(k) >= 0 && v && !(k === 'controls' && (example || el.getAttribute('aria-expanded') === 'false' || el.getAttribute('aria-selected') === 'false')) && !(k === 'errormessage' && el.getAttribute('aria-invalid') !== 'true') && byIds(v, el).some(function (n) { return !n; })) push('aria', '4.1.2', el, at.name + ' points to an id that is not on the page');
      });
      if (el.getAttribute('aria-hidden') === 'true') {
        seen('aria');
        var f = el.matches(FOCUSABLE) && el.tabIndex >= 0 && !el.disabled ? el : Array.prototype.filter.call(el.querySelectorAll(FOCUSABLE), function (n) { return n.tabIndex >= 0 && !n.disabled && vis(n); })[0];
        if (f) push('aria', '4.1.2', f, 'aria-hidden="true" on something Tab reaches');
      }
    });

    // A component set as invalid says so on the field a person is in: a screen reader reads the field, never the component
    // or the wrapper round it, whether the field sits in its shadow root or beside it. The innermost one set so answers.
    var asked = [];
    all.filter(saysInvalid).reverse().forEach(function (el) {
      if (el.matches(FIELD)) return;
      var fields = fieldsIn(el).filter(function (f) { return !f.disabled && f.getAttribute('aria-disabled') !== 'true' && f.getClientRects().length && asked.indexOf(f) < 0; });
      if (!fields.length) return;
      asked = asked.concat(fields);
      seen('aria');
      // One the browser itself finds invalid (required and empty) is announced so with no attribute.
      if (fields.some(function (f) { return f.getAttribute('aria-invalid') && f.getAttribute('aria-invalid') !== 'false' || f.matches(':invalid'); })) return;
      push('invalidfield', '4.1.2', fields[0], 'in ' + el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '') + ', which is set as invalid, but the field itself has no aria-invalid="true"');
    });

    // 2.5.7 Dragging movements: something moved by dragging (draggable, a grab or move cursor) in a component that has no
    // other control to do it with one click or tap. A slider's track takes a click, and a part inside the dragged one is it.
    shown.forEach(function (el) {
      var cur = getComputedStyle(el).cursor, drag = el.getAttribute('draggable') === 'true';
      if (!drag && !/^(grab|grabbing|move)$/.test(cur)) return;
      if (el.closest('input[type=range],[role=slider],[role=scrollbar]') || el.parentElement && (el.parentElement.closest('[draggable=true]') || !drag && getComputedStyle(el.parentElement).cursor === cur)) return;
      seen('dragging');
      // The other way to do it sits beside it or in it (a list's move buttons, an item's menu), not anywhere on the page.
      var others = scope(el.parentElement && root.contains(el.parentElement) ? el.parentElement : root).filter(function (n) { return n.nodeType === 1 && n !== el && !n.contains(el) && n.matches(CONTROL) && vis(n); });
      if (!others.length) push('dragging', '2.5.7', el, (drag ? 'draggable' : 'a ' + cur + ' cursor') + ', with no button or click that does the same');
    });

    // 3.3.8 Accessible authentication: a password field lets a password manager fill it (paste is tried when it is used).
    shown.forEach(function (el) {
      if (!el.matches('input[type=password],input[autocomplete=one-time-code]')) return;
      seen('auth');
      if ((el.getAttribute('autocomplete') || '').trim().toLowerCase() === 'off') push('authfill', '3.3.8', el, 'autocomplete="off" on a password field');
    });

    // 4.1.2 A link with nowhere to go (href="#", javascript:) that a script turns into an action: it is announced as a link,
    // and Space does nothing on it.
    shown.forEach(function (el) {
      if (example || !el.matches('a[href="#"],a[href^="javascript:"]') || el.getAttribute('role')) return;
      seen('link');
      push('fakelink', '4.1.2', el, 'href="' + el.getAttribute('href').slice(0, 24) + '" goes nowhere, so it acts as a button');
    });

    // 4.1.3 Status messages: a message, a toast or a loader is announced without taking focus.
    // A tag or a badge that names a state (Ready, Draft) is a label that stands there, not a message that arrives.
    var labelOf = function (el) { return /(^|[-_\s])(tag|badge|chip|pill)(?=$|\s|--)/i.test(el.tagName + ' ' + (typeof el.className === 'string' ? el.className : '')) && !/toast|snack|notif|alert|message|loading|saving/i.test(typeof el.className === 'string' ? el.className : ''); };
    var statusy = function (el) { return !labelOf(el) && STATUSY.test((typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '')) || el === root && STATUSY.test(opts.name || ''); };
    var cands = shown.filter(function (el) { return statusy(el) && !el.matches(CONTROL) && !el.closest('button,a,[role=dialog],[role=alertdialog]') && (text(el) || el.getAttribute('aria-label')); });
    cands = cands.filter(function (el) { return !cands.some(function (o) { return o !== el && o.contains(el); }); });
    cands.forEach(function (el) {
      seen('status');
      if (standing(el, el === root ? opts.name || '' : '') || el.matches('[role=banner],header') || el.querySelector('[role=banner]') || pictured(el)) return;
      if (!el.matches(LIVE) && !el.closest(LIVE) && !el.querySelector(LIVE)) push('status', '4.1.3', el, 'a message a screen reader is not told about (role="status", role="alert" or aria-live)');
    });

    // What a screen reader says on each control: its name, its role, its state ("Save, button, pressed"). A name that
    // says nothing ("icon", "button", a file or an icon's name), or says the role a second time ("Close button, button"),
    // fails 2.4.6; two links with the same words going to different places fail 2.4.4.
    var spoken = [], said = {};
    shown.filter(function (el) { return el.matches(CONTROL) || el.tagName === 'IMG' || el.getAttribute('role') === 'img'; }).forEach(function (el) {
      var r = roleOf(el); if (!r) return;
      var n = name(el), says = announce(el, r, n);
      spoken.push({ desc: desc(el), role: r, name: n, says: says });
      if (!n) return;
      // Only a name nobody sees (aria-label, a title, alt text): a visible label, or a name whose words the component
      // shows, is the words the design shows (its own sample text on a specimen) and reads as what it says.
      if (norm(n) === norm(text(el)) || (labelsOf(el) && labelsOf(el).length && norm(n) === norm(Array.prototype.map.call(labelsOf(el), text).join(' '))) || (' ' + norm(text(root)) + ' ').indexOf(' ' + norm(n) + ' ') >= 0) { if (r === 'link' && el.getAttribute('href')) { seen('samename'); var kv = norm(n); (said[kv] = said[kv] || []).push(el); } return; }
      seen('weakname');
      var w = weak(n, r);
      if (w) push('weakname', '2.4.6', el, 'a screen reader says "' + says.slice(0, 60) + '": ' + w);
      if (r === 'link' && el.getAttribute('href')) { seen('samename'); var k = norm(n); (said[k] = said[k] || []).push(el); }
    });
    Object.keys(said).forEach(function (k) {
      var list = said[k], to = list.map(function (a) { return a.href; });
      if (to.filter(function (h, i) { return to.indexOf(h) === i; }).length > 1) push('samename', '2.4.4', list[1], list.length + ' links say "' + name(list[0]).slice(0, 30) + '" and go to different places');
    });

    return { findings: out, ran: Object.keys(ran), spoken: spoken };
  }

  // ── What a screen reader says ──
  var IMPLICIT = { A: function (el) { return el.hasAttribute('href') ? 'link' : ''; }, BUTTON: 'button', SUMMARY: 'button', TEXTAREA: 'textbox', IMG: function (el) { return el.getAttribute('alt') === '' ? '' : 'img'; },
    SELECT: function (el) { return el.multiple || el.size > 1 ? 'listbox' : 'combobox'; }, H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading',
    INPUT: function (el) { var t = (el.type || 'text').toLowerCase(), by = { checkbox: 'checkbox', radio: 'radio', range: 'slider', number: 'spinbutton', search: el.list ? 'combobox' : 'searchbox', button: 'button', submit: 'button', reset: 'button', image: 'button', hidden: '' }; return t in by ? by[t] : el.list ? 'combobox' : 'textbox'; } };
  function roleOf(el) {
    var r = (el.getAttribute('role') || '').trim().split(/\s+/)[0];
    if (r && r !== 'none' && r !== 'presentation') return r;
    var i = IMPLICIT[el.tagName]; return typeof i === 'function' ? i(el) : i || (el.matches(FOCUSABLE) && el.tabIndex >= 0 ? 'generic' : '');
  }
  // The words for each role and state, as screen readers say them (NVDA and VoiceOver say much the same).
  var SAY_ROLE = { img: 'image', textbox: 'edit text', searchbox: 'search field', combobox: 'combo box', listbox: 'list box', menuitem: 'menu item', menuitemcheckbox: 'menu item checkbox',
    menuitemradio: 'menu item radio', spinbutton: 'stepper', radio: 'radio button', option: 'option', generic: 'group' };
  function announce(el, r, n) {
    var a = function (k) { return el.getAttribute('aria-' + k); }, parts = [n || '(no name)', SAY_ROLE[r] || r];
    if (r === 'heading') parts[1] = 'heading level ' + (a('level') || (el.tagName.match(/^H(\d)$/) || [])[1] || 2);
    var checked = a('checked') != null ? a('checked') : el.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(el.type) ? String(el.indeterminate ? 'mixed' : el.checked) : null;
    if (checked != null) parts.push(checked === 'mixed' ? 'mixed' : checked === 'true' ? (r === 'switch' ? 'on' : 'checked') : (r === 'switch' ? 'off' : 'not checked'));
    if (a('pressed') === 'true') parts.push('pressed'); else if (a('pressed') === 'false') parts.push('not pressed');
    if (a('expanded') === 'true') parts.push('expanded'); else if (a('expanded') === 'false') parts.push('collapsed');
    if (a('selected') === 'true') parts.push('selected');
    if (a('current') && a('current') !== 'false') parts.push('current' + (a('current') === 'true' ? '' : ' ' + a('current')));
    if (/^(true|menu|listbox|dialog|tree|grid)$/.test(a('haspopup') || '') && r !== 'combobox') parts.push('has popup');
    if (el.required || a('required') === 'true') parts.push('required');
    if (a('invalid') && a('invalid') !== 'false') parts.push('invalid entry');
    if (el.disabled || a('disabled') === 'true') parts.push('dimmed');
    if (r === 'slider' || r === 'spinbutton') { var v = a('valuetext') || a('valuenow') || el.value; if (v) parts.splice(1, 0, v); }
    var more = byIds(a('describedby'), el).filter(Boolean).map(function (d) { return d.textContent; }).join(' ').replace(/\s+/g, ' ').trim();
    return parts.join(', ') + (more ? '. ' + more : '');
  }
  // ── What a screen reader is given, as facts for the contract ──
  // The component's control (its root when it is one, else its first control), as the browser has it: its role, where
  // its name comes from, the states it announces, whether Tab reaches it and the keys a native control answers by
  // itself, and whether that control is the component itself (own: a modal's is its first button's). Nothing in it is a
  // guess: what it cannot see is left out. → { role, name, states, focusable, keys, own }
  function nameFrom(el) {
    if ((el.getAttribute('aria-labelledby') || '').trim() && labelled(el)) return 'labelledby';
    if ((el.getAttribute('aria-label') || '').trim()) return 'aria-label';
    if (labelsOf(el) && labelsOf(el).length && Array.prototype.some.call(labelsOf(el), function (l) { return text(l); })) return 'label';
    if (el.tagName === 'IMG' || (el.tagName === 'INPUT' && el.type === 'image')) return (el.getAttribute('alt') || '').trim() ? 'alt' : null;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(button|submit|reset)$/i.test(el.type)) return (el.getAttribute('title') || '').trim() ? 'title' : null;
    if (text(el) || el.querySelector('img[alt]:not([alt=""]), svg title')) return 'content';
    return (el.getAttribute('title') || '').trim() ? 'title' : null;
  }
  var STATE_ATTRS = ['expanded', 'pressed', 'checked', 'selected', 'current', 'invalid', 'disabled', 'required', 'busy', 'haspopup'];
  // A web component's own tag only holds it: what a screen reader meets is the first element its shadow root draws, and
  // in again where that is a web component too. A tag that says a role of its own is the element.
  function drawnRoot(root) {
    for (var i = 0; root.shadowRoot && !root.getAttribute('role') && i < 6; i++) {
      var first = Array.prototype.filter.call(root.shadowRoot.children, function (n) { return !/^(STYLE|LINK|SCRIPT|TEMPLATE|SLOT)$/.test(n.tagName); })[0];
      if (!first) break;
      root = first;
    }
    return root;
  }
  // Everything in it, in every shadow root it opens, and what it is given through its slots.
  function within(root) {
    var out = [], seen = new Set();
    (function walk(n) {
      if (n.nodeType !== 1 || seen.has(n)) return;
      seen.add(n); out.push(n);
      var put = n.tagName === 'SLOT' && n.assignedElements ? n.assignedElements() : [];
      Array.prototype.forEach.call(put.length ? put : n.shadowRoot ? n.shadowRoot.children : n.children, walk);
    })(root);
    return out;
  }
  // What holds other things and is met as itself: a dialog is a dialog, never the button that closes it.
  var HOLDS = /^(dialog|alertdialog|alert|status|navigation|table|grid|treegrid|tablist|radiogroup|toolbar|menu|menubar|listbox|tree)$/;
  var holderOf = function (el) { return (el.getAttribute('role') || '').trim().split(/\s+/)[0] || { DIALOG: 'dialog', NAV: 'navigation', TABLE: 'table' }[el.tagName] || ''; };
  function facts(host) {
    var root = drawnRoot(host), all = within(host);
    var tabbable = function (el) { return el.matches(FOCUSABLE) && el.tabIndex >= 0 && !el.disabled && vis(el) && !el.closest('[inert]'); };
    var ctl = root.matches(CONTROL) ? root : all.filter(function (el) { return el.matches(CONTROL) && vis(el); })[0] || null;
    if (!ctl) {
      var r0 = holderOf(root) || roleOf(root);
      return { role: r0 && r0 !== 'generic' ? r0 : null, name: null, states: [], focusable: all.some(tabbable), keys: [], own: false };
    }
    var states = [], holder = ctl === root ? '' : holderOf(root);
    if (HOLDS.test(holder)) {
      STATE_ATTRS.forEach(function (k) { if (root.hasAttribute('aria-' + k)) states.push('aria-' + k); });
      var by = nameFrom(root);
      return { role: holder, name: by === 'labelledby' || by === 'aria-label' ? by : null, states: states, focusable: tabbable(root), keys: [], own: false };
    }
    STATE_ATTRS.forEach(function (k) { if (ctl.hasAttribute('aria-' + k)) states.push('aria-' + k); });
    if (ctl.disabled) states.push('disabled');
    if (ctl.required) states.push('required');
    if (ctl.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(ctl.type)) states.push('checked');
    var t = ctl.tagName, type = String(ctl.type || '').toLowerCase(), keys = [];
    if (t === 'BUTTON' || t === 'SUMMARY' || (t === 'INPUT' && /^(button|submit|reset|image)$/.test(type))) keys = ['Enter', 'Space'];
    else if (t === 'A' && ctl.hasAttribute('href')) keys = ['Enter'];
    else if (t === 'INPUT' && /^(checkbox|radio)$/.test(type)) keys = ['Space'];
    else if (t === 'INPUT' && type === 'range') keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    else if (t === 'INPUT' && type === 'number') keys = ['ArrowUp', 'ArrowDown'];
    var on = tabbable(ctl);
    return { role: roleOf(ctl) || null, name: nameFrom(ctl), states: states, focusable: on, keys: on ? keys : [], own: ctl === root };
  }

  // A name that tells nothing of what the control does: a placeholder word, a role, a file or an icon's own name.
  // Only words that show the name is missing (an icon's or an image's stand-in, a verb alone, a placeholder): a plain noun
  // ("Field", "Label", "Title") is a specimen's sample text as often as a weak name, and is left to a person.
  var GENERIC = /^(icon|image|img|picture|photo|graphic|svg|logo|button|btn|link|click|tap|press|untitled|placeholder|lorem ipsum.*|x|\W)$/i;
  var ROLE_WORD = { button: /\bbutton$/i, link: /\blink$/i, checkbox: /\bcheck ?box$/i, radio: /\bradio( button)?$/i, switch: /\b(toggle|switch)$/i, tab: /\btab$/i, img: /\b(image|icon|picture)$/i, menuitem: /\bmenu item$/i };
  function weak(n, r) {
    var t = n.trim();
    if (GENERIC.test(t)) return 'the name says nothing of what it is for';
    if (/\.(svg|png|jpe?g|gif|webp)$/i.test(t)) return 'the name is a file name';
    if (/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(t) || /^(ic|icon|svg)[-_ ]/i.test(t)) return 'the name is an icon\'s or a file\'s name ("' + t.slice(0, 24) + '"), not what it does';
    // A short name ending with its role ("Close button"); a sentence that happens to end so ("A card around its link") is not.
    var words = t.split(/\s+/).length;
    if (!ROLE_WORD[r] || !ROLE_WORD[r].test(t) || words > 3) return '';
    return words > 1 ? 'the role is said twice (the name ends with "' + t.match(ROLE_WORD[r])[0].trim() + '")' : 'the name is only its role';
  }

  // ── What it does when used ──
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var fire = function (el, type, init) {
    var E = /^pointer/.test(type) && g.PointerEvent ? PointerEvent : /^(mouse|click)/.test(type) ? MouseEvent : /^key/.test(type) ? KeyboardEvent : /^focus|^blur/.test(type) ? FocusEvent : Event;
    var o = { bubbles: !/^(mouseenter|mouseleave|pointerenter|pointerleave|focus|blur)$/.test(type), cancelable: true, view: g, button: 0 };
    // A pointer says which kind it is, as a browser's always does. One that said none read as a finger to a tooltip's
    // script, which then took no hover for a while after: whether the next component's tip was seen hung on the clock.
    if (E === g.PointerEvent) { o.pointerType = 'mouse'; o.pointerId = 1; o.isPrimary = true; }
    for (var k in init || {}) o[k] = init[k];
    el.dispatchEvent(new E(type, o));
  };
  // Every element shown, in the page's order. A part the browser does not draw (another page of a control center, a closed
  // panel) is passed over whole: its elements cannot show. One with display: contents draws no box of its own but its
  // children do, so they are still looked at.
  var showing = function () {
    if (!document.createTreeWalker || typeof document.body.checkVisibility !== 'function') return Array.prototype.filter.call(document.body.querySelectorAll('*'), vis);
    var out = [], walk = document.createTreeWalker(document.body, 1, { acceptNode: function (n) { return n.checkVisibility() ? 1 : getComputedStyle(n).display === 'contents' ? 3 : 2; } });
    for (var n = walk.nextNode(); n; n = walk.nextNode()) if (vis(n)) out.push(n);
    return out;
  };
  // What appeared covers or replaces something that showed before (1.4.13 asks Escape only of that): it lies over another
  // element, or one that showed is gone. A button that appears in the room it makes (a row's action on hover) covers nothing.
  var covers = function (pop, before) {
    var r = pop.getBoundingClientRect();
    return before.some(function (n) {
      if (n === pop || n.contains(pop) || pop.contains(n)) return false;
      if (!n.isConnected || !vis(n)) return true;
      var q = n.getBoundingClientRect();
      return q.width > 0 && q.height > 0 && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1;
    });
  };
  // Another page: the path changed, a page was pushed on the history, or a window opened. A page that only writes its
  // own state into its address (replaceState, a query or a hash, as the control center does for the props) has not moved.
  var nav = { pushed: 0, opened: 0 };
  function page() { return location.pathname + '|' + nav.pushed + '|' + nav.opened; }
  function state(root) {
    return [page(), document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]').length,
      // A tooltip shown or hidden is not the page acting: a tip closes when anything is pressed, as it should (1.4.13).
      scope(root).filter(function (el) { return !(el.nodeType === 1 && el.closest && el.closest('[role=tooltip]')); }).map(function (el) { return el.nodeType === 1 ? [el.getAttribute('aria-pressed'), el.getAttribute('aria-checked'), el.getAttribute('aria-expanded'), el.getAttribute('aria-selected'), el.checked, el.className].join() : ''; }).join('|'),
      root.isConnected].join('§');
  }

  // What a control says of itself: its class and its states.
  function looksPressed(el) { return [el.className, el.getAttribute('aria-pressed'), el.getAttribute('aria-checked'), el.getAttribute('aria-expanded'), el.getAttribute('aria-selected')].join(); }

  function interact(root, opts) {
    opts = opts || {};
    var wait = opts.wait || 300, out = [], ran = {};
    var pick = function (x) { return typeof x === 'string' ? document.querySelector(x) : x || null; };
    var host = pick(opts.host), stage = pick(opts.stage);
    var hostOwn = function (n) { return !!host && host.contains(n) && !(stage ? stage.contains(n) : root.contains(n)); };
    var push = function (kind, sc, el, why) { out.push({ kind: kind, sc: sc, desc: desc(el) + (why ? ' (' + why + ')' : '') }); };
    // A native radio or checkbox drawn hidden behind its own look still takes the focus and the value: its label shows it.
    var seenOn = function (el) { return vis(el) || !!(labelsOf(el) && labelsOf(el)[0] && vis(labelsOf(el)[0])); };
    var controls = scope(root).filter(function (el) { return el.nodeType === 1 && el.matches(CONTROL) && seenOn(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true'; }).slice(0, 24);
    var keep = active();
    // A person who takes the focus somewhere else on the page while this runs (a click on a filter, the Brand choice)
    // stops it: what it was trying is left untried, never half-measured, and the focus stays where they put it.
    var hurt = null, INTERRUPTED = { interrupted: true };
    // `own` is set while a key check moves the focus itself (a menu drawn at the end of the page takes it).
    var own = false;
    // opts.person false: no one is on the page (a build trying it), so no focus is ever taken for theirs.
    var watch = function (e) { if (opts.person !== false && !own && e.target && e.target !== document.body && !root.contains(e.target) && !(e.target.closest && e.target.closest('.pg-offstage'))) hurt = e.target; };
    document.addEventListener('focusin', watch, true);
    // While it waits, the page's own code runs with the browser's own queries (DEEP_QUERIES, lit-harness.mjs).
    var nap = function (ms) { var deep = g.__dseDeepOn; if (deep) g.__dseDeepOn = false; return sleep(ms).then(function () { if (deep) g.__dseDeepOn = true; if (hurt) throw INTERRUPTED; }); };
    var stopSubmit = function (e) { e.preventDefault(); submitted = true; };
    var realOpen = window.open, realPush = history.pushState;
    window.open = function () { nav.opened++; return null; };
    history.pushState = function () { nav.pushed++; return realPush.apply(history, arguments); };
    var submitted = false;
    document.addEventListener('submit', stopSubmit, true);
    return (async function () {
      // 1.4.13 Content on hover or focus: what appears can be closed with Escape, stays while the pointer moves onto it,
      // and stays until the person moves away.
      var cand = scope(root).filter(function (el) { return el.nodeType === 1 && vis(el); });
      var triggers = cand.filter(function (el) { return el.hasAttribute('data-tip') || el.hasAttribute('aria-describedby') || el.hasAttribute('data-tooltip'); })
        .concat(cand.filter(function (el) { return el.matches(CONTROL) && !el.hasAttribute('data-tip') && !el.hasAttribute('aria-describedby'); })).slice(0, opts.triggers || 10);
      for (var t = 0; t < triggers.length; t++) {
        var el = triggers[t];
        var on = function () { fire(el, 'pointerover'); fire(el, 'pointerenter'); fire(el, 'mouseover'); fire(el, 'mouseenter'); if (el.matches(FOCUSABLE)) el.focus({ preventScroll: true }); };
        var offEl = function (to) { fire(el, 'pointerout', { relatedTarget: to || null }); fire(el, 'pointerleave', { relatedTarget: to || null }); fire(el, 'mouseout', { relatedTarget: to || null }); fire(el, 'mouseleave', { relatedTarget: to || null }); };
        // What shows when it is hovered or focused: the outermost element that was not showing before. A trigger that says
        // it has a tip (data-tip, aria-describedby) is given longer, as a tooltip often waits a second before it shows.
        var patient = el.hasAttribute('data-tip') || el.hasAttribute('aria-describedby') || el.hasAttribute('data-tooltip');
        var before = [];
        var appear = async function () {
          before = showing(); var shown = new Set(before); var until = Date.now() + (patient ? Math.max(wait, 1600) : wait), found = null;
          // The page is looked at again only when something in it changed (an element added, a class or a style set), and
          // once just after the hover (what CSS shows on :hover) and once at the end (what shows after a delay of its own).
          var changed = true, watch = typeof MutationObserver === 'function' ? new MutationObserver(function () { changed = true; }) : null;
          if (watch) watch.observe(document.body, { subtree: true, childList: true, attributes: true });
          on();
          try { while (!found && Date.now() < until) {
            await nap(50);
            // The trigger drawn again (the page redrew itself on the hover or the focus): nothing popped up from it.
            if (!el.isConnected) return null;
            if (watch && !changed && Date.now() + 50 < until) continue;
            changed = false;
            // What a page draws for itself and hides from assistive technology (a guide's overlay) is not content shown.
            // Nor is what the host page redraws of its own meanwhile (opts.host, outside opts.stage): a control center's
            // health card drawn again as results come in is not the component's popup.
            var fresh = showing().filter(function (n) { return !shown.has(n) && !el.contains(n) && !n.contains(el) && !n.closest('[aria-hidden="true"]') && !hostOwn(n); });
            found = fresh.filter(function (n) { return !fresh.some(function (o) { return o !== n && o.contains(n); }); })[0] || null;
          } } finally { if (watch) watch.disconnect(); }
          return found;
        };
        var leave = async function () { offEl(null); if (active() === el) el.blur(); await nap(wait); };
        var pop = await appear();
        if (pop) {
          ran.hovercontent = 1;
          fire(active() || document.body, 'keydown', { key: 'Escape', code: 'Escape' }); fire(document, 'keydown', { key: 'Escape', code: 'Escape' });
          // Given time to fade out (a transition of a few tenths of a second) before it is said to stay. A fade it started
          // is taken to its end at once: in a page the browser does not draw (one of several tried at a time), a
          // transition never moves on, and a tip that closed would read as one still shown.
          for (var tEsc = 0; tEsc < 12 && pop.isConnected && vis(pop); tEsc++) {
            if (pop.getAnimations) pop.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) { /* an endless one is left */ } });
            if (vis(pop)) await nap(50);
          }
          if (pop.isConnected && vis(pop) && covers(pop, before)) push('hovercontent', '1.4.13', el, 'what it shows (' + desc(pop) + ') does not close with Escape');
          await leave();
          pop = await appear();
          if (pop) {
            offEl(pop); fire(pop, 'pointerover'); fire(pop, 'pointerenter'); fire(pop, 'mouseover'); fire(pop, 'mouseenter');
            await nap(Math.max(150, wait));
            if (!(pop.isConnected && vis(pop))) push('hovercontent', '1.4.13', el, 'what it shows (' + desc(pop) + ') goes away when the pointer moves onto it');
            fire(pop, 'mouseleave'); fire(pop, 'pointerleave');
          }
          await leave();
          pop = await appear();
          if (pop) { await nap(1500); if (!(pop.isConnected && vis(pop))) push('hovercontent', '1.4.13', el, 'what it shows (' + desc(pop) + ') goes away on its own'); }
        }
        await leave();
      }
      // 3.2.1 On focus: taking the focus changes nothing else (no new page, no dialog, the focus stays).
      for (var i = 0; i < controls.length; i++) {
        var c = controls[i]; ran.onfocus = 1;
        var href = page(), dialogs = document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true]').length;
        c.focus({ preventScroll: true }); await nap(40);
        var moved = active() !== c && !c.contains(active()) && active() !== document.body;
        if (page() !== href || moved || document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true]').length > dialogs)
          push('onfocus', '3.2.1', c, page() !== href ? 'taking the focus opens another page' : moved ? 'taking the focus moves it to ' + desc(active()) : 'taking the focus opens a dialog');
        c.blur();
      }
      // 3.2.2 On input: changing a value changes nothing else (no page, no form sent, the focus stays).
      var fields = scope(root).filter(function (el) { return el.nodeType === 1 && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/^(button|submit|reset|image|hidden|file)$/i.test(el.type) && seenOn(el) && !el.disabled && !el.readOnly; }).slice(0, 6);
      for (var f = 0; f < fields.length; f++) {
        var x = fields[f]; ran.oninput = 1;
        var href2 = page(); submitted = false;
        x.focus({ preventScroll: true });
        var was = x.type === 'checkbox' || x.type === 'radio' ? x.checked : x.tagName === 'SELECT' ? x.selectedIndex : x.value;
        if (x.type === 'checkbox' || x.type === 'radio') x.checked = !x.checked;
        else if (x.tagName === 'SELECT') { if (x.options.length < 2) continue; x.selectedIndex = (x.selectedIndex + 1) % x.options.length; }
        else x.value = String(x.value || '') + '1';
        fire(x, 'input'); fire(x, 'change'); await nap(60);
        var gone = active() !== x && active() !== document.body && !x.contains(active());
        if (page() !== href2 || submitted || gone) push('oninput', '3.2.2', x, page() !== href2 ? 'changing it opens another page' : submitted ? 'changing it sends the form' : 'changing it moves the focus to ' + desc(active()));
        if (x.type === 'checkbox' || x.type === 'radio') x.checked = was; else if (x.tagName === 'SELECT') x.selectedIndex = was; else x.value = was;
        fire(x, 'input'); fire(x, 'change'); x.blur();
      }
      // 3.3.8 Accessible authentication: a password or a one-time code can be pasted (a password manager, a copied code).
      var secrets = scope(root).filter(function (el) { return el.nodeType === 1 && el.matches('input[type=password],input[autocomplete=one-time-code]') && seenOn(el) && !el.disabled && !el.readOnly; }).slice(0, 4);
      for (var q = 0; q < secrets.length; q++) {
        ran.auth = 1;
        var ev;
        try { var dt = new DataTransfer(); dt.setData('text/plain', 'x'); ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }); } catch (e) { ev = new Event('paste', { bubbles: true, cancelable: true }); }
        secrets[q].dispatchEvent(ev);
        if (ev.defaultPrevented) push('authpaste', '3.3.8', secrets[q], 'it cancels a paste');
      }
      // 2.5.2 Pointer cancellation: pressing a control does nothing until it is released, so sliding off cancels it.
      // A handle that is dragged (a splitter, a resize grip) acts on the press by nature and is left out.
      var press = controls.filter(function (el) { var s = getComputedStyle(el); return !/resize|move|grab/.test(s.cursor) && el.getAttribute('role') !== 'separator' && !/resize|drag|handle|splitter|grip/i.test(typeof el.className === 'string' ? el.className : '') && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); });
      for (var p = 0; p < press.length; p++) {
        var b = press[p]; ran.pointerdown = 1;
        // A press on nothing first closes what an earlier step left open (a menu or a tip that closes on any press
        // outside it), and a page still changing by itself is let settle: only what the press itself changes counts.
        var was0 = desc(b), changed = false;
        // Pressed again before it is said, unless the control itself says it was pressed: on a busy computer something
        // else of the page can change in the same moment, and it does not come back with the next press.
        for (var go = 0; go < 2; go++) {
          fire(document.body, 'pointerdown'); fire(document.body, 'mousedown'); fire(document.body, 'pointerup'); fire(document.body, 'mouseup');
          var s0 = state(root);
          for (var settle = 0; settle < 6; settle++) { await nap(50); var s1 = state(root); if (s1 === s0) break; s0 = s1; }
          var b0 = looksPressed(b); fire(b, 'pointerdown'); fire(b, 'mousedown'); await nap(50);
          changed = state(root) !== s0; var its = looksPressed(b) !== b0;
          fire(document.body, 'pointerup'); fire(document.body, 'mouseup');
          if (!changed || its || !root.isConnected) break;
        }
        if (changed) out.push({ kind: 'pointerdown', sc: '2.5.2', desc: was0 + ' (it acts when pressed, before the pointer is released)' });
        if (!root.isConnected) break;
      }
      // 2.1.1 and 2.4.3, the keys of the ARIA Authoring Practices: arrows, Home and End in a tab list, a menu, a list box
      // and a radio group; a combobox opens on Down and closes on Escape; a menu button's menu closes on Escape and gives
      // the focus back; Tab stays inside a modal dialog. Only where the component's own script runs (opts.keys): drawn as
      // markup alone, nothing answers a key. `skip` leaves out what the caller checks itself with real keys.
      if (opts.keys) { own = true; try { await keyPatterns(root, opts.skip || [], push, ran, nap); } finally { own = false; } }
      if (hurt) throw INTERRUPTED;
      if (keep && keep.focus && keep !== document.body) keep.focus({ preventScroll: true }); else if (active() && active().blur) active().blur();
      return { findings: out, ran: Object.keys(ran) };
    })().finally(function () { window.open = realOpen; history.pushState = realPush; document.removeEventListener('submit', stopSubmit, true); document.removeEventListener('focusin', watch, true); if (hurt && hurt.isConnected && active() !== hurt) hurt.focus({ preventScroll: true }); });
  }

  // ── The keys of the ARIA Authoring Practices (APG), pressed as the component's script hears them ──
  var KEYCODE = { ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35, Escape: 27, Tab: 9, Enter: 13 };
  function press(el, k, extra) {
    var o = { key: k, code: k, bubbles: true, cancelable: true, composed: true };
    Object.keys(extra || {}).forEach(function (x) { o[x] = extra[x]; });
    var e = new KeyboardEvent('keydown', o);
    // Older scripts read keyCode or which, which the event's options cannot set.
    try { Object.defineProperty(e, 'keyCode', { get: function () { return KEYCODE[k] || 0; } }); Object.defineProperty(e, 'which', { get: function () { return KEYCODE[k] || 0; } }); } catch (x) { /* read as given */ }
    el.dispatchEvent(e); el.dispatchEvent(new KeyboardEvent('keyup', o));
    return e;
  }
  var GROUPS = [['tablist', '[role=tab]'], ['menu', '[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]'], ['menubar', '[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]'],
    ['listbox', '[role=option]'], ['radiogroup', '[role=radio]']];
  var marks = function (els) { return els.map(function (el) { return [el.getAttribute('aria-selected'), el.getAttribute('aria-checked'), el.getAttribute('aria-expanded')].join(); }).join('|'); };
  async function keyPatterns(root, skip, push, ran, nap) {
    var usable = function (el) { return vis(el) && !el.disabled && !hostOff(el) && el.getAttribute('aria-disabled') !== 'true'; };
    // Arrows, Home and End move along the items of a composite.
    for (var gi = 0; gi < GROUPS.length; gi++) {
      var role = GROUPS[gi][0];
      var groups = scope(root).filter(function (el) { return el.nodeType === 1 && el.getAttribute('role') === role && vis(el); }).slice(0, 3);
      for (var gj = 0; gj < groups.length; gj++) {
        var grp = groups[gj];
        var items = Array.prototype.filter.call(grp.querySelectorAll(GROUPS[gi][1]), function (it) { return usable(it) && it.closest('[role=' + role + ']') === grp; });
        if (items.length < 2) continue;
        // The focus sits on the container that names its current item (aria-activedescendant), or on the item Tab reaches.
        var viaActive = grp.hasAttribute('aria-activedescendant') && grp.tabIndex >= 0;
        var start = items.filter(function (it) { return it.tabIndex >= 0; })[0] || items.filter(function (it) { return it.getAttribute('aria-selected') === 'true' || it.getAttribute('aria-checked') === 'true'; })[0] || items[0];
        var host = viaActive ? grp : start;
        host.focus({ preventScroll: true });
        if (active() !== host) continue;
        var at = function () { var a = viaActive ? document.getElementById(grp.getAttribute('aria-activedescendant') || '') : active(); return items.indexOf(a); };
        var on = function () { return viaActive ? grp : active(); };
        var was = marks(items), from = at();
        var vertical = role === 'menu' || role === 'listbox' || grp.getAttribute('aria-orientation') === 'vertical';
        var keys = role === 'radiogroup' ? ['ArrowDown', 'ArrowRight'] : [vertical ? 'ArrowDown' : 'ArrowRight'];
        var moved = false;
        for (var ki = 0; ki < keys.length && !moved; ki++) { press(on(), keys[ki]); await nap(30); moved = at() >= 0 && at() !== from; }
        press(on(), 'End'); await nap(30); var toEnd = at() === items.length - 1;
        press(on(), 'Home'); await nap(30); var toHome = at() === 0;
        if (skip.indexOf('arrows') < 0) { ran.arrows = 1; if (!moved) push('arrows', '2.1.1', grp, 'role="' + role + '": ' + keys.join(' or ') + ' does not move to the next ' + (role === 'tablist' ? 'tab' : role === 'radiogroup' ? 'choice' : 'item')); }
        // Home and End are asked where the arrows work: without them, the arrows are what is missing.
        if (moved && role !== 'radiogroup') { ran.homeend = 1; if (!toEnd || !toHome) push('homeend', '2.1.1', grp, 'role="' + role + '": ' + (!toEnd && !toHome ? 'Home and End do' : !toEnd ? 'End does' : 'Home does') + ' not go to the ' + (!toEnd && !toHome ? 'first and the last' : !toEnd ? 'last' : 'first') + ' item'); }
        // What following the focus selected (a tab shown, a choice made) is put back.
        if (marks(items) !== was && start.isConnected) { start.click(); start.focus({ preventScroll: true }); }
        if (active() && root.contains(active())) active().blur();
      }
    }
    // A combobox opens its list on Down and closes it on Escape, the focus staying in it.
    var combos = scope(root).filter(function (el) { return el.nodeType === 1 && el.getAttribute('role') === 'combobox' && el.tagName !== 'SELECT' && usable(el) && el.getAttribute('aria-expanded') === 'false'; }).slice(0, 2);
    for (var ci = 0; ci < combos.length; ci++) {
      var cb = combos[ci], field = cb.matches(FOCUSABLE) ? cb : cb.querySelector('input,[tabindex]') || cb;
      field.focus({ preventScroll: true });
      if (active() !== field) continue;
      ran.comboboxkeys = 1;
      press(field, 'ArrowDown'); await nap(60);
      if (cb.getAttribute('aria-expanded') !== 'true') { push('comboboxkeys', '2.1.1', cb, 'Down does not open its list'); field.blur(); continue; }
      press(active() || field, 'Escape'); await nap(60);
      var stays = active() === field || cb.contains(active());
      if (cb.getAttribute('aria-expanded') === 'true') { push('comboboxkeys', '2.1.1', cb, 'Escape does not close its list'); press(field, 'Escape'); }
      else if (!stays) push('comboboxkeys', '2.1.1', cb, 'Escape closes its list but the focus goes to ' + (active() ? desc(active()) : 'the page'));
      if (active() && active().blur) active().blur();
    }
    // A menu button: its menu closes on Escape, and the focus is back on the button.
    if (skip.indexOf('escape') < 0) {
      var opens = scope(root).filter(function (el) { return el.nodeType === 1 && /^(true|menu|listbox|dialog)$/.test(el.getAttribute('aria-haspopup') || '') && el.getAttribute('aria-expanded') === 'false' && el.getAttribute('role') !== 'combobox' && usable(el); }).slice(0, 2);
      for (var oi = 0; oi < opens.length; oi++) {
        var t = opens[oi];
        t.focus({ preventScroll: true }); t.click(); await nap(80);
        if (t.getAttribute('aria-expanded') !== 'true') { t.blur(); continue; }
        ran.escape = 1;
        press(active() && active() !== document.body ? active() : t, 'Escape'); await nap(80);
        if (t.getAttribute('aria-expanded') === 'true') { push('escape', '2.1.1', t, 'what it opens does not close with Escape'); t.click(); await nap(40); }
        else if (skip.indexOf('focusreturn') < 0) { ran.focusreturn = 1; if (active() !== t) push('focusreturn', '2.4.3', t, 'Escape closes what it opens, but the focus goes to ' + (active() && active() !== document.body ? desc(active()) : 'the page')); }
        if (active() && active().blur) active().blur();
      }
    }
    // Tab and Shift+Tab stay inside a modal dialog: a native modal (showModal) and a page made inert behind it keep it so;
    // otherwise its script has to move the focus round from its last control to its first.
    if (skip.indexOf('modalescape') < 0) {
      var modals = scope(root).filter(function (el) { return el.nodeType === 1 && vis(el) && (el.matches('dialog[open]') || el.matches('[role=dialog][aria-modal=true],[role=alertdialog][aria-modal=true]') && getComputedStyle(el).position === 'fixed'); }).slice(0, 2);
      for (var mi = 0; mi < modals.length; mi++) {
        var dlg = modals[mi];
        var stops = Array.prototype.filter.call(dlg.querySelectorAll(FOCUSABLE), function (n) { return n.tabIndex >= 0 && !n.disabled && vis(n); });
        if (stops.length < 2) continue;
        var inert = dlg.matches(':modal') || Array.prototype.every.call(document.body.children, function (n) { return n.contains(dlg) || n.inert || n.getAttribute('aria-hidden') === 'true' || !vis(n); });
        if (inert) { ran.modalescape = 1; continue; }
        if (dlg.tagName === 'DIALOG' && !dlg.matches('[aria-modal=true]')) continue;   // shown with show(): not modal, Tab may leave
        ran.modalescape = 1;
        var last = stops[stops.length - 1], first = stops[0];
        last.focus({ preventScroll: true }); press(last, 'Tab'); await nap(30);
        var wraps = active() === first;
        first.focus({ preventScroll: true }); press(first, 'Tab', { shiftKey: true }); await nap(30);
        var back = active() === last;
        if (!wraps || !back) push('modalescape', '2.4.3', dlg, (!wraps && !back ? 'Tab and Shift+Tab' : !wraps ? 'Tab from its last control' : 'Shift+Tab from its first control') + ' can leave it for the page behind');
        if (active() && active().blur) active().blur();
      }
    }
  }

  // Only the control edges (1.4.11), for the passes that read them again in another mode or state: fast on a big page.
  function edges(root) {
    var out = [], all = scope(root).filter(function (el) { return el.nodeType === 1; });
    edgeCheck(root, all, all.filter(vis), function (kind, sc, el, why) { out.push({ kind: kind, sc: sc, desc: (el ? desc(el) : '') + (why ? ' (' + why + ')' : '') }); }, function () {});
    return { findings: out, ran: [] };
  }

  g.__wcag21 = { wordsElsewhere: wordsElsewhere, check: check, interact: interact, edges: edges, facts: facts };
})(typeof window !== 'undefined' ? window : globalThis);
