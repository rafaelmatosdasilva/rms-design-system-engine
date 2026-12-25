  // ── Its accessibility on the variant shown, tried on the live component: what Tab reaches and in what order, whether
  // each stop shows its focus (a change at least 3:1 against what is around it), a name on each control, and each
  // behaviour its role and Figma's notes ask for. Keys go in as the page's own events: one only a native element
  // answers (Space on a <button>) is given by the browser and said so.
  var FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';
  var INTERACTIVE = /^(button|link|checkbox|radio|switch|tab|menuitem|menuitemcheckbox|menuitemradio|option|slider|spinbutton|textbox|combobox|searchbox|treeitem)$/;
  function shown(el) { var cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[hidden]')) return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function tabStops(root) {
    var all = [root].concat(Array.prototype.slice.call(root.querySelectorAll(FOCUSABLE))).filter(function (el) { return el.matches(FOCUSABLE) && !el.disabled && el.tabIndex >= 0 && shown(el) && !el.closest('[inert]'); });
    // A radio group is one stop: its checked radio, else its first.
    var groups = {};
    all = all.filter(function (el) {
      if (el.type !== 'radio' || !el.name) return true;
      var g = groups[el.name] || (groups[el.name] = all.filter(function (x) { return x.type === 'radio' && x.name === el.name; }));
      return el === (g.find(function (x) { return x.checked; }) || g[0]);
    });
    return all.filter(function (e) { return e.tabIndex > 0; }).sort(function (a, b) { return a.tabIndex - b.tabIndex; }).concat(all.filter(function (e) { return e.tabIndex === 0; }));
  }
  // What answers a click and Tab never reaches: a control by what it does as well as by its role, read as the full check
  // reads it (a11y-check.mjs). A click handler where a framework keeps it (an onclick, React's props, Vue's invokers),
  // else the pointer cursor the page gives it (the outermost, since the cursor is inherited). A part of a control, one
  // around its own control, one with a control's role and one shown disabled are not.
  function unreachedClicks(root, stops) {
    var handles = function (el) { return typeof el.onclick === 'function' || el.hasAttribute('onclick') || Object.keys(el).some(function (k) { return (k.indexOf('__reactProps$') === 0 && el[k] && (el[k].onClick || el[k].onMouseDown || el[k].onPointerDown)) || (k === '_vei' && el[k] && (el[k].onClick || el[k].onMousedown || el[k].onPointerdown)); }); };
    var points = function (el) { return getComputedStyle(el).cursor === 'pointer' && !(el !== root && el.parentElement && root.contains(el.parentElement) && getComputedStyle(el.parentElement).cursor === 'pointer'); };
    return [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))).filter(function (el) {
      return stops.indexOf(el) < 0 && shown(el) && !el.closest('[disabled], [aria-disabled="true"]') && !el.matches(FOCUSABLE) && !el.querySelector(FOCUSABLE) && !(el.parentElement && el.parentElement.closest(FOCUSABLE)) && !INTERACTIVE.test(el.getAttribute('role') || '') && (handles(el) || points(el));
    });
  }
  // Its accessible name, as a screen reader reads it (the common cases): a label, its words, an icon's title.
  function textName(el) {
    var out = '';
    Array.prototype.forEach.call(el.childNodes, function (k) {
      if (k.nodeType === 3) out += k.textContent;
      else if (k.nodeType === 1 && k.getAttribute('aria-hidden') !== 'true' && !k.hidden) {
        if (k.tagName === 'IMG') out += ' ' + (k.getAttribute('alt') || '');
        else if (k.getAttribute('aria-label')) out += ' ' + k.getAttribute('aria-label');
        else if (k.tagName.toLowerCase() === 'svg') { var t = k.querySelector('title'); out += ' ' + (t ? t.textContent : ''); }
        else out += ' ' + textName(k);
      }
    });
    return out.replace(/\s+/g, ' ').trim();
  }
  // The page draws a component many times, so an id is on it many times and names the first copy: the one meant is in
  // the smallest box around the element that has it (wcag-page.js reads it the same way).
  function nearCopy(el, id, sel) {
    for (var n = el.parentElement; n; n = n.parentElement) { var hit = n.querySelectorAll(sel); if (hit.length) return hit; }
    return [];
  }
  function labelsNear(el) {
    if (!('labels' in el)) return null;
    if (el.labels && el.labels.length) return el.labels;
    return el.id && el.type !== 'hidden' ? nearCopy(el, el.id, 'label[for="' + CSS.escape(el.id) + '"]') : null;
  }
  function accName(el) {
    var by = (el.getAttribute('aria-labelledby') || '').trim();
    if (by) { var t = by.split(/\s+/).map(function (id) { var n = nearCopy(el, id, '[id="' + CSS.escape(id) + '"]')[0]; return n ? n.textContent : ''; }).join(' ').trim(); if (t) return t; }
    if ((el.getAttribute('aria-label') || '').trim()) return el.getAttribute('aria-label').trim();
    var labs = labelsNear(el);
    if (labs && labs.length) { var l = Array.prototype.map.call(labs, function (x) { return textName(x); }).join(' ').trim(); if (l) return l; }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return /^(button|submit|reset)$/.test(el.type) ? el.value : (el.getAttribute('title') || '').trim();   // a placeholder is not a name
    return textName(el) || (el.getAttribute('title') || '').trim();
  }
  function who(el) { var n = accName(el); return n ? '"' + n.slice(0, 40) + '"' : el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : ''); }
  function ratioOf(a, b) { var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  // Its focus: what changes when it takes the focus from the keyboard, and how strongly that change stands out.
  var LOOK = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderTopColor', 'borderBottomColor', 'backgroundColor', 'color', 'textDecorationLine'];
  // Where a focus can show: on it, on a box that holds it (:focus-within), or on what follows it (a hidden native input
  // whose drawn box comes next: input:focus-visible + .box). An element no one sees (at no opacity, a pixel wide) is not
  // where a person sees it.
  // One with no words of its own may still draw the box a person sees (a checkbox's, on its empty label's ::before).
  function seenBox(el) {
    var cs = getComputedStyle(el), r = el.getBoundingClientRect(); if (cs.visibility === 'hidden' || !(+cs.opacity > 0)) return false;
    return (r.width > 2 && r.height > 2) || ['::before', '::after'].some(function (ps) { var p = getComputedStyle(el, ps); return !/^(none|normal)$/.test(p.content) && parseFloat(p.width) > 2 && parseFloat(p.height) > 2; });
  }
  // A focus its script draws (a class set while it is focused, which a copy without its scripts never gets): the page's
  // CSS has that class for it or for a box that holds it, so the copy cannot say the focus is missing.
  var FOCUS_CLASS = null;
  function scriptedFocus(el, root) {
    if (!FOCUS_CLASS) {
      FOCUS_CLASS = [];
      var walk = function (rules) { Array.prototype.forEach.call(rules || [], function (r) { (String(r.selectorText || '').match(/\.[\w-]*focus(?:ed)?(?![\w-])/gi) || []).forEach(function (k) { if (FOCUS_CLASS.indexOf(k.slice(1)) < 0) FOCUS_CLASS.push(k.slice(1)); }); if (r.cssRules) walk(r.cssRules); }); };
      Array.prototype.forEach.call(document.styleSheets, function (s) { try { walk(s.cssRules); } catch (x) { /* another site's sheet */ } });
    }
    for (var n = el; n && (n === root || root.contains(n)); n = n.parentElement) if (Array.prototype.some.call(n.classList, function (c) { return FOCUS_CLASS.some(function (k) { return k !== c && k.indexOf(c) === 0 && /^[-_]/.test(k.slice(c.length)); }); })) return true;
    return false;
  }
  // A field a person types in, at no opacity and with a place of its own (a search closed to its icon): nobody types where
  // they see nothing, so its script opens it as it takes the focus, which a copy without its scripts never does. A native
  // checkbox or file field hidden this way stays judged, since what is drawn beside it has to show the focus.
  function opensOnFocus(el) {
    if (!el.matches('textarea,input:not([type]),input[type=""],input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=password],input[type=number]')) return false;
    var cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return cs.visibility !== 'hidden' && !(+cs.opacity > 0) && r.width > 2 && r.height > 2;
  }
  // A ::before smaller than its box is drawn on it; one as large (a ring round a track) stands out from what is around it.
  function within(n, ps) { var p = getComputedStyle(n, ps), r = n.getBoundingClientRect(); return parseFloat(p.width) < r.width - 2 || parseFloat(p.height) < r.height - 2; }
  function focusLook(el, root) {
    var spots = [el];
    for (var up = el.parentElement; up && root.contains(up); up = up.parentElement) spots.push(up);
    for (var nx = el.nextElementSibling; nx && spots.length < 24; nx = nx.nextElementSibling) spots = spots.concat([nx], Array.prototype.slice.call(nx.querySelectorAll('*'), 0, 4));
    // And in it: a step's words underlined, the box drawn inside a button.
    // An icon's own shapes are not looked at one by one: a step's icon of a dozen paths hid the words that follow it.
    spots = spots.concat(Array.prototype.filter.call(el.querySelectorAll('*'), function (n) { return !(n.ownerSVGElement); }).slice(0, 24));
    var hid = !seenBox(el);
    spots = spots.filter(seenBox);
    // Read at rest and focused, never mid-way: a transition would still show the old colour.
    var kept = spots.map(function (n) { var t = n.style.getPropertyValue('transition'), p = n.style.getPropertyPriority('transition'); n.style.setProperty('transition', 'none', 'important'); return [t, p]; });
    var restore = function () { spots.forEach(function (n, i) { if (kept[i][0]) n.style.setProperty('transition', kept[i][0], kept[i][1]); else n.style.removeProperty('transition'); }); };
    // Each one as itself and as its ::before and ::after, where a ring is often drawn (one shown only while focused too).
    var PSEUDO = ['', '::before', '::after'];
    var read = function () { return spots.map(function (n) { return PSEUDO.map(function (ps) { var cs = getComputedStyle(n, ps || null), o = {}; if (ps && /^(none|normal)$/.test(cs.content)) return null; LOOK.forEach(function (k) { o[k] = cs[k]; }); return o; }); }); };
    var was = read();
    el.focus({ focusVisible: true, preventScroll: true });
    if (document.activeElement !== el) { restore(); return null; }
    var now = read(), changed = hid && seenBox(el), best = 0;   // a skip link: drawn only while it has the focus
    el.blur(); restore();
    spots.forEach(function (n, i) { PSEUDO.forEach(function (ps, j) {
      var a = was[i][j] || {}, b = now[i][j], around = behind(ps && within(n, ps) ? n : n.parentElement || n);
      if (!b || !LOOK.some(function (k) { return a[k] !== b[k]; })) return;
      changed = true;
      var drawn = b.outlineStyle !== 'none' && parseFloat(b.outlineWidth) > 0;
      if (drawn && (b.outlineStyle !== a.outlineStyle || b.outlineWidth !== a.outlineWidth || b.outlineColor !== a.outlineColor)) { var oc = rgba(b.outlineColor); if (oc) best = Math.max(best, ratioOf(over(oc, around), around)); }
      // A ring may be two, a gap in the page's colour and the ring round it: the one that stands out is the focus.
      if (b.boxShadow !== a.boxShadow && b.boxShadow !== 'none') (b.boxShadow.match(/rgba?\([^)]*\)/g) || []).forEach(function (m) { var sc = rgba(m); if (sc) best = Math.max(best, ratioOf(over(sc, around), around)); });
      ['borderTopColor', 'backgroundColor', 'color'].forEach(function (k) { if (a[k] === b[k]) return; var x = rgba(a[k]), y = rgba(b[k]); if (x && y) best = Math.max(best, ratioOf(over(y, around), over(x, around))); });
    }); });
    return { changed: changed, ratio: best };
  }
  // A behaviour tried: its control set up, the act done, then what changed.
  function tryBehaviour(root, row, roleKey) {
    var own = roleKey ? '[role="' + roleKey + '"]' + (roleKey === 'spinbutton' ? ',input[type=number]' : '') + (roleKey === 'textbox' ? ',input:not([type=hidden]),textarea' : '') + (roleKey === 'checkbox' ? ',input[type=checkbox]' : '') : '';
    var CONTROL = 'input:not([type=hidden]),textarea,select,button,[role=button],[role=switch],[role=checkbox],[role=tab],[role=textbox],[role=spinbutton],[role=slider],a[href]';
    var ctl = (own && (root.matches(own) ? root : root.querySelector(own))) || (root.matches(CONTROL) ? root : root.querySelector(CONTROL)) || root;
    var tag = ctl.tagName, native = (tag === 'BUTTON' || (tag === 'INPUT' && /^(button|submit|reset|checkbox|radio)$/.test(ctl.type))) ? 'click' : (tag === 'INPUT' || tag === 'TEXTAREA') ? 'type' : '';
    if (row.act.keys && native === 'click' && row.act.keys.every(function (k) { return k === ' ' || k === 'Enter'; })) return { given: 'a native <' + tag.toLowerCase() + '> answers ' + (row.act.keys[0] === ' ' ? 'Space' : 'Enter') + ' itself' };
    if (row.act.type && native === 'type') return { given: 'a native text field takes typing itself' };
    if (row.act.keys && native === 'type' && row.expect === 'valuenow' && ctl.type === 'number') return { given: 'a native number field steps with the arrow keys itself' };
    var panel = function () { var id = (ctl.getAttribute('aria-controls') || '').split(/\s+/)[0]; return id ? document.getElementById(id) : null; };
    var st = function () { return { pressed: ctl.getAttribute('aria-pressed'), checked: ctl.getAttribute('aria-checked') || ('checked' in ctl ? String(ctl.checked) : null), expanded: ctl.getAttribute('aria-expanded'), panel: !!(panel() && shown(panel())), selected: ctl.getAttribute('aria-selected'), valuenow: ctl.getAttribute('aria-valuenow') || ('value' in ctl ? String(ctl.value) : null), value: 'value' in ctl ? String(ctl.value) : '', shown: shown(root), focus: document.activeElement }; };
    var clicks = 0, count = function () { clicks++; }, stop = function (e) { if (e.target.closest && e.target.closest('a[href]')) e.preventDefault(); };
    ctl.addEventListener('click', count, true); window.addEventListener('click', stop, true);
    if (row.expect === 'focus-moves') { var items = Array.prototype.filter.call(root.querySelectorAll('button,a[href],input,[tabindex],[role=option],[role=tab],[role=radio],[role=menuitem]'), shown); (items.find(function (x) { return x.tabIndex >= 0; }) || items[0] || ctl).focus({ preventScroll: true }); }
    else ctl.focus({ preventScroll: true });
    var was = st(), at = document.activeElement || ctl;
    if (row.act.click) ctl.click();
    (row.act.keys || []).forEach(function (k) { ['keydown', 'keyup'].forEach(function (t) { at.dispatchEvent(new KeyboardEvent(t, { key: k, code: k === ' ' ? 'Space' : k, bubbles: true, cancelable: true })); }); });
    if (row.act.type) { ctl.value = (ctl.value || '') + row.act.type; ctl.dispatchEvent(new Event('input', { bubbles: true })); }
    var now = st(), flip = function (k) { return now[k] != null && now[k] !== was[k]; }, ok = false, saw = '';
    if (row.expect === 'aria-pressed') { ok = flip('pressed'); saw = 'aria-pressed stayed ' + (now.pressed || 'unset'); }
    else if (row.expect === 'aria-checked' || row.expect === 'checked') { ok = flip('checked'); saw = 'it stayed ' + (now.checked === 'true' ? 'checked' : 'unchecked'); }
    else if (row.expect === 'expanded') { ok = flip('expanded') && (!panel() || now.panel !== was.panel); saw = flip('expanded') ? 'the panel it controls did not change' : 'aria-expanded stayed ' + (now.expanded || 'unset'); }
    else if (row.expect === 'selected') { ok = now.selected === 'true'; saw = 'aria-selected is ' + (now.selected || 'unset'); }
    else if (row.expect === 'value') { ok = now.value !== was.value; saw = 'its value did not change'; }
    else if (row.expect === 'valuenow') { ok = Number(now.valuenow) > Number(was.valuenow); saw = 'its value stayed ' + (now.valuenow || 'unset'); }
    else if (row.expect === 'hidden') { ok = !now.shown || ctl.getAttribute('aria-expanded') === 'false'; saw = 'it is still shown'; }
    else if (row.expect === 'focus-moves') { ok = now.focus !== was.focus && root.contains(now.focus); saw = 'the focus stayed where it was'; }
    else if (row.expect === 'activates') { ok = clicks > 0 || ['pressed', 'checked', 'expanded', 'selected'].some(flip); saw = 'nothing happened'; }
    ctl.removeEventListener('click', count, true); window.removeEventListener('click', stop, true);
    return { ok: ok, saw: saw };
  }
  function liveA11yHTML(root, a) {
    var line = function (ok, text, wcag) { return a11yRow(ok ? 'done' : 'todo', 'In the browser', esc(text), wcag, FROM_PAGE); };
    var out = [], stops = tabStops(root), had = document.activeElement;
    liveA11yHTML.keys = [];
    var interactive = [root].concat(Array.prototype.slice.call(root.querySelectorAll('[role]'))).filter(function (el) { return INTERACTIVE.test(el.getAttribute('role') || '') && shown(el); });
    // One of a set the arrow keys move in (tabs, menu items, options): Tab reaches the set once, at the one chosen.
    var ROVES = /^(tab|option|radio|treeitem|menuitem|menuitemradio|menuitemcheckbox|gridcell|row)$/;
    var roves = function (el) { var r = el.getAttribute('role'); return ROVES.test(r) && el.tabIndex === -1 && stops.some(function (s) { return s !== el && s.getAttribute('role') === r && s.parentElement && el.parentElement && (s.parentElement === el.parentElement || (s.closest('[role=tablist],[role=listbox],[role=radiogroup],[role=tree],[role=menu],[role=menubar],[role=grid]') || s) === el.closest('[role=tablist],[role=listbox],[role=radiogroup],[role=tree],[role=menu],[role=menubar],[role=grid]')); }); };
    // One made to sit in a set (a tree's item, a menu's), drawn here without it: the set gives it its place in the Tab order.
    var SET = { treeitem: '[role=tree]', option: '[role=listbox]', tab: '[role=tablist]', menuitem: '[role=menu],[role=menubar]', menuitemcheckbox: '[role=menu],[role=menubar]', menuitemradio: '[role=menu],[role=menubar]' };
    var alone = function (el) { var s = SET[el.getAttribute('role')], at = s && el.closest(s); return !!s && !(at && root.contains(at)) && !(el.tabIndex >= 0); };
    var apart = interactive.filter(alone);
    // One the pointer alone presses beside a field that keeps the focus (the cross that clears it), taken out of the Tab
    // order on purpose: the field's own keys may do the same, which nothing drawn here can tell.
    var pointerOnly = function (el) { return el.getAttribute('role') === 'button' && el.getAttribute('tabindex') === '-1' && /\b(clear|remove|dismiss|delete|reset|limpar|remover|apagar)\b/i.test(accName(el)) && stops.some(function (s) { return s.matches('input,select,textarea,[role=combobox],[role=textbox],[role=searchbox],[aria-haspopup=listbox]'); }); };
    // A box given a button's or a link's role around a control of its own, which Tab does reach: the role is the mistake.
    var around = function (el) { return /^(button|link)$/.test(el.getAttribute('role')) && el.tabIndex < 0 && stops.some(function (s) { return s !== el && el.contains(s); }); };
    var wants = a && a.key && INTERACTIVE.test(a.key);
    var unreached = unreachedClicks(root, stops);
    // Disabled as set: Tab passes it by, as it should, and its behaviours are not tried.
    var offAll = !stops.length && [root].concat(Array.prototype.slice.call(root.querySelectorAll('input, button, select, textarea, [aria-disabled="true"]'))).some(function (el) { return el.disabled || el.getAttribute('aria-disabled') === 'true'; });
    if (offAll) return line(true, 'It is disabled as set, so Tab passes it by and a screen reader says it is unavailable.', 'WCAG 4.1.2 Name, Role, Value (A)');
    if (stops.length) out.push(a11yRow('done', 'In the browser', (stops.length === 1 ? esc('Tab reaches it once: ') + namePill(who(stops[0])) + '.' : esc('Tab reaches ' + stops.length + ' stops in this order: ') + namePills(stops.map(function (s) { return who(s); }))), 'WCAG 2.1.1 Keyboard (A)', FROM_PAGE));
    else if (apart.length && apart.length === interactive.length) out.push(a11yRow('none', 'In the browser', esc(who(apart[0]) + ' is a ' + apart[0].getAttribute('role') + ' drawn without the set it belongs to, which is what gives it its place in the Tab order: check it there.'), 'WCAG 2.1.1 Keyboard (A)', FROM_PAGE));
    else if (wants || interactive.length || unreached.length) out.push(line(false, 'Tab never reaches it, so it cannot be used without a mouse.' + (!wants && !interactive.length ? ' It answers a click, and has no role and no tab stop.' : ''), 'WCAG 2.1.1 Keyboard (A)'));
    else out.push(a11yRow('none', 'In the browser', 'Nothing in it takes the focus, and as drawn nothing in it needs to.', 'WCAG 2.1.1 Keyboard (A)', FROM_PAGE));
    interactive.filter(pointerOnly).forEach(function (el) { out.push(a11yRow('check', 'In the browser', esc(who(el) + ' is for the pointer only (tabindex="-1"). Check that a key does the same from the field beside it.'), 'WCAG 2.1.1 Keyboard (A)', FROM_PAGE)); });
    interactive.filter(around).forEach(function (el) { var s = stops.filter(function (x) { return el.contains(x); })[0]; out.push(line(false, 'A box around ' + who(s) + ' has the role ' + el.getAttribute('role') + ', so a screen reader hears one control inside another. Take the role off the box.', 'WCAG 4.1.2 Name, Role, Value (A)')); });
    interactive.filter(function (el) { return stops.indexOf(el) < 0 && !alone(el) && !pointerOnly(el) && !around(el) && !el.closest('[disabled], [aria-disabled="true"]') && !(el.type === 'radio' && el.name) && !roves(el); }).forEach(function (el) { out.push(line(false, who(el) + ' acts as a ' + el.getAttribute('role') + ' but Tab does not reach it.', 'WCAG 2.1.1 Keyboard (A)')); });
    // Nor what a <label> holds: a click on it is its field's own, which Tab does reach.
    // A radio not chosen is reached with the arrow keys from the one Tab stops at, so its label is too.
    var reached = function (c) { return stops.indexOf(c) >= 0 || (c.type === 'radio' && !!c.name && stops.some(function (s) { return s.type === 'radio' && s.name === c.name; })); };
    var labels = function (el) { var l = el.closest('label'); return !!(l && l.control && reached(l.control)); };
    if (stops.length) unreached.filter(function (el) { return interactive.indexOf(el) < 0 && !labels(el); }).forEach(function (el) { out.push(line(false, who(el) + ' answers a click but Tab does not reach it.', 'WCAG 2.1.1 Keyboard (A)')); });
    stops.filter(function (el) { return el.tabIndex > 0; }).forEach(function (el) { out.push(line(false, who(el) + ' sets its own place in the Tab order (tabindex="' + el.tabIndex + '"), ahead of the page.', 'WCAG 2.4.3 Focus Order (A)')); });
    // Drawn as disabled (its class says so) while Tab still reaches it: a screen reader offers a control that does nothing.
    var looksOff = function (el) { for (var n = el; n && (n === root || root.contains(n)); n = n.parentElement) if (/(^|[-_\s])(is-)?disabled\b/i.test(typeof n.className === 'string' ? n.className : '')) return true; return false; };
    stops = stops.filter(function (el) {
      if (!looksOff(el)) return true;
      out.push(line(false, who(el) + ' is drawn as disabled, but Tab still reaches it. Set disabled on the control itself (or aria-disabled="true").', 'WCAG 4.1.2 Name, Role, Value (A)'));
      return false;
    });
    stops.forEach(function (el) {
      if (!/[\p{L}\p{N}]/u.test(accName(el))) out.push(line(false, who(el) + ' has no name a screen reader can read' + (accName(el) ? ' (only "' + accName(el) + '")' : '') + '. Give it words, an aria-label or a label.', 'WCAG 4.1.2 Name, Role, Value (A)'));
      var f = focusLook(el, root);
      if (!f) return;
      // The ends of a dialog, there only to send the focus back in: no one stops on them.
      if (!f.changed && !seenBox(el) && /sentinel/i.test(accName(el) + ' ' + el.className)) return;
      if ((!f.changed || (f.ratio && f.ratio < 3)) && scriptedFocus(el, root)) { out.push(a11yRow('none', 'In the browser', esc('The focus on ' + who(el) + ' is drawn by its script, which this copy does not run: check it where it is used.'), 'WCAG 2.4.7 Focus Visible (AA)', FROM_PAGE)); return; }
      if (!f.changed && opensOnFocus(el)) { out.push(a11yRow('none', 'In the browser', esc(who(el) + ' is closed until its script opens it, which this copy does not run: check its focus where it is used.'), 'WCAG 2.4.7 Focus Visible (AA)', FROM_PAGE)); return; }
      if (!f.changed) out.push(line(false, who(el) + ' shows no change when it takes the focus.', 'WCAG 2.4.7 Focus Visible (AA)'));
      else if (f.ratio && f.ratio < 3) out.push(line(false, 'The focus on ' + who(el) + ' stands out ' + (Math.floor(f.ratio * 10) / 10).toFixed(1) + ':1 from what is around it, needs 3:1.', 'WCAG 1.4.11 Non-text Contrast (AA)'));
    });
    if (stops.length && !out.some(function (h) { return /Focus Visible|Non-text|Name, Role/.test(h); })) out.push(line(true, (stops.length === 1 ? 'It shows its focus' : 'Each stop shows its focus') + ' and has a name.', 'WCAG 2.4.7 Focus Visible (AA)'));
    ((a && a.behaviours) || []).forEach(function (row) {
      var r = tryBehaviour(root, row, a.key);
      // The keys that did what its role asks, pressed here (or a native control's own): its contract says them.
      if (row.act.keys && (r.ok || r.given)) row.act.keys.forEach(function (k) { liveA11yHTML.keys.push(k === ' ' ? 'Space' : k); });
      out.push(r.given ? a11yRow('done', 'In the browser', 'Given by the browser: ' + esc(row.says) + ' (' + esc(r.given) + ').', row.act.keys ? 'WCAG 2.1.1 Keyboard (A)' : 'WCAG 4.1.2 Name, Role, Value (A)', FROM_PAGE) : line(r.ok, row.says.replace(/^\w/, function (ch) { return ch.toUpperCase(); }) + (r.ok ? '.' : ', but ' + r.saw + '.'), row.act.keys ? 'WCAG 2.1.1 Keyboard (A)' : 'WCAG 4.1.2 Name, Role, Value (A)'));
    });
    if (had && had.focus && document.activeElement !== had) had.focus({ preventScroll: true, focusVisible: false });
    return out.join('');
  }

