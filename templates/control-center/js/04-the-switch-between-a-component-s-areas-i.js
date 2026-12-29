  /* ── The switch between a component's areas is the system's own tabs (DATA.ui.tabs, read from its markup). With none,
     the page's own: a row of words with a line under the chosen one, in the system's colours, text styles and spacing,
     without a note, a base the page always has. ─────────────────────────────────────────────────────────────── */
  var TABS = DATA.ui && DATA.ui.tabs;
  function tabsHTML(items) {
    var tag = TABS ? TABS.item.tag : 'button', cls = TABS ? TABS.item.classes.join(' ') : 'cc-tab';
    // The page's own tabs are a tab list: one Tab stop (the chosen tab), the arrow keys move between them.
    return (TABS ? TABS.open : '<div class="cc-tabs" role="tablist">') + items.map(function (o) {
      var text = TABS && TABS.item.label ? '<span class="' + esc(TABS.item.label) + '">' + esc(o.label) + '</span>' : esc(o.label);
      // A tab with a mark: the mark, its words kept for a screen reader and shown only where nothing hovers.
      if (o.mark) text = '<svg class="cc-tab-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + o.mark + '</svg><span class="cc-tab-words"><span>' + text + '</span></span>';
      if (o.icon) text = WARN_SVG + text;
      if (o.say) text += '<span class="cc-hidden-text">, ' + esc(o.say) + '</span>';
      if (o.count != null) text += countHTML(o.count);   // its number in the segments' badge
      // A tab with a list: the area chosen in it after its name, then the arrow every list's control wears (tabListShow fills it in).
      if (o.list) text = '<span class="cc-tab-name">' + text + '</span><span class="cc-tab-pick"></span>' + DD_MARK;   // the arrow every control that opens a list wears
      else if (o.one) text = '<span class="cc-tab-name">' + text + '</span><span class="cc-tab-pick" data-one="' + esc(o.one) + '"></span>';   // a group of one area: its area after its name once chosen, no arrow
      if (o.state) text += stateMark(o.state);   // its area's state, the Status row's dot
      var list = o.list ? ' data-name="' + esc(o.label) + '" data-list="' + esc(JSON.stringify(o.list.map(function (x) { return { v: x.v, label: x.label, state: x.state || null }; }))) + '" aria-haspopup="menu" aria-expanded="false"' : '';
      return '<' + tag + (tag === 'button' ? ' type="button"' : '') + (TABS ? '' : ' role="tab"') + (cls ? ' class="' + esc(cls) + '"' : '') + ' data-v="' + esc(o.v) + '"' + list + '>' + text + '</' + tag + '>';
    }).join('') + (TABS ? TABS.close : '</div>');
  }
  // A tab may carry a list (the owner's, 12 December 2026): the same tab, its name, then the area chosen in it once it
  // is the tab chosen, said as a filter chip says its choice ("Audit Parity": the name quieter, the choice full), and the
  // arrow. A click opens the list under it, in the page's one menu (the
  // look and keys of Send to's), and choosing an area chooses the tab. A list of one is never drawn: that tab is plain.
  var STATE_RANK = { differs: 3, figma: 2, code: 2, match: 1 };
  function worstState(list) { var w = null; list.forEach(function (x) { if (x.state && x.state.say !== 'N/A' && (!w || (STATE_RANK[x.state.cls] || 0) > (STATE_RANK[w.cls] || 0))) w = x.state; }); return w; }
  function tabList(tab) { if (!tab || !tab.hasAttribute('data-list')) return null; if (!tab._list) { try { tab._list = JSON.parse(tab.getAttribute('data-list')); } catch (e) { tab._list = []; } } return tab._list; }
  // Whether a tab is, or holds, the area v.
  function tabHolds(tab, v) { var l = tabList(tab); return l ? l.some(function (x) { return x.v === v; }) : tab.dataset.v === v; }
  // A tab with a list says the area chosen in it and that area's own dot, or, when another tab is chosen, the worst dot of
  // its areas: a dot is always the colour of what it stands for (the owner's, 12 December 2026).
  function tabListShow(tab, v) {
    var l = tabList(tab), one = tab.querySelector('.cc-tab-pick[data-one]');
    if (!l) { if (one) one.innerHTML = v ? '<span class="cc-hidden-text"> </span>' + esc(one.getAttribute('data-one')) : ''; return; }
    var on = l.filter(function (x) { return x.v === v; })[0], pick = tab.querySelector('.cc-tab-pick');
    if (pick) pick.innerHTML = on && on.label !== tab.getAttribute('data-name') ? '<span class="cc-hidden-text"> </span>' + esc(on.label) : '';   // never "Playground Playground"
    tab.setAttribute('data-on', on ? v : '');
    areaState(tab, on ? on.state : worstState(l));
  }
  // An area's state set after the page is drawn (its accessibility, once tried), on its own tab or in its tab's list.
  function tabItemState(bar, v, state) {
    var tab = bar && segItems(bar).filter(function (t) { return tabHolds(t, v); })[0]; if (!tab) return;
    var l = tabList(tab); if (!l) { areaState(tab, state); return; }
    l.forEach(function (x) { if (x.v === v) x.state = state || null; });
    tabListShow(tab, tab.getAttribute('data-on') || '');
  }
  // An area left out after the page is drawn (nothing known to have changed it): out of its list, and a list left with
  // one area is a plain tab for it, as one drawn so would be.
  function tabItemRemove(bar, v) {
    var tab = bar && segItems(bar).filter(function (t) { return tabHolds(t, v); })[0]; if (!tab) return;
    var l = tabList(tab); if (!l) { tab.parentNode.removeChild(tab); return; }
    l.splice(l.map(function (x) { return x.v; }).indexOf(v), 1);
    if (l.length > 1) { tab.setAttribute('data-list', JSON.stringify(l)); tab._list = l; tabListShow(tab, tab.getAttribute('data-on') || ''); return; }
    var only = l[0]; tab.removeAttribute('data-list'); tab.removeAttribute('aria-haspopup'); tab.removeAttribute('aria-expanded'); tab._list = null;
    Array.prototype.forEach.call(tab.querySelectorAll('.cc-tab-pick, .cc-dd-mark'), function (n) { n.remove(); });
    tab.dataset.v = only.v; areaState(tab, only.state);
  }
  // The list under a tab: the page's one menu (cc-select-list, its options cc-dd-option), each area with its dot, the one
  // chosen checked. Over everything, where the tab is, so the row's scroll never cuts it. A scroll closes it.
  var TAB_MENU = null;
  function tabListOpen(tab, cur, onPick) {
    if (TAB_MENU) { var was = TAB_MENU.tab; TAB_MENU.shut(false); if (was === tab) return; }
    var l = tabList(tab) || [], host = document.querySelector('.cc-layout') || document.body;
    var m = document.createElement('div'); m.className = 'cc-select-list cc-menu cc-tab-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', (tab.textContent || '').trim()); m.tabIndex = -1;
    m.innerHTML = l.map(function (x) { return '<div class="cc-dd-option cc-menu-item" role="menuitemradio" aria-checked="' + (x.v === cur) + '" tabindex="-1" data-pick="' + esc(x.v) + '"><span class="cc-tab-menu-name">' + esc(x.label) + '</span>' + stateMark(x.state) + '</div>'; }).join('');
    host.appendChild(m);
    var r = tab.getBoundingClientRect(), gap = 4, w = m.offsetWidth, h = m.offsetHeight, top = r.bottom + gap + h > window.innerHeight && r.top - gap - h > 0 ? r.top - gap - h : r.bottom + gap, left = Math.max(gap, Math.min(r.left, window.innerWidth - w - gap));
    m.style.position = 'fixed'; m.style.top = top + 'px'; m.style.left = left + 'px';
    var at0 = m.getBoundingClientRect(); m.style.top = (top - (at0.top - top)) + 'px'; m.style.left = (left - (at0.left - left)) + 'px';   // where a box around it moves what fixed means
    tab.setAttribute('aria-expanded', 'true');
    var items = Array.prototype.slice.call(m.querySelectorAll('[data-pick]')), at = 0;
    var mark = function (i) { at = (i + items.length) % items.length; items.forEach(function (x, k) { x.classList.toggle('is-active', k === at); }); if (byKeys()) keepInView(m, items[at]); };
    var outside = function (e) { if (!m.contains(e.target) && !tab.contains(e.target)) shut(false); };
    // The page tells its own scripts of a resize when nothing changed size (nudge): only a tab that moved, or a window
    // of another size, leaves the list where its tab is not.
    var winW = window.innerWidth, winH = window.innerHeight;
    var scrolled = function () { var now = tab.getBoundingClientRect(); if (window.innerWidth !== winW || window.innerHeight !== winH || Math.abs(now.top - r.top) > 1 || Math.abs(now.left - r.left) > 1) shut(false); };
    var shut = function (back) { m.remove(); TAB_MENU = null; tab.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); window.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', scrolled); if (back) tab.focus(); };
    var pick = function (i) { var v = items[i].getAttribute('data-pick'); shut(true); onPick(v); };
    m.addEventListener('click', function (e) { var x = e.target.closest('[data-pick]'); if (x) pick(items.indexOf(x)); });
    m.addEventListener('mousemove', function (e) { var x = e.target.closest('[data-pick]'); if (x) mark(items.indexOf(x)); });
    m.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(at + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(at - 1); }
      else if (e.key === 'Home') { e.preventDefault(); mark(0); }
      else if (e.key === 'End') { e.preventDefault(); mark(items.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(at); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); }
      else if (e.key === 'Tab') shut(false);
    });
    TAB_MENU = { tab: tab, shut: shut };
    mark(Math.max(0, l.map(function (x) { return x.v; }).indexOf(cur))); m.focus({ preventScroll: true }); document.addEventListener('mousedown', outside, true);
    window.addEventListener('scroll', scrolled, true); window.addEventListener('resize', scrolled);
  }
  function tabSelect(el, on) {
    if (TABS) {
      (TABS.selected.add || []).forEach(function (k) { el.classList.toggle(k, on); });
      (TABS.selected.remove || []).forEach(function (k) { el.classList.toggle(k, !on); });
      Object.keys(TABS.selected.attrs || {}).forEach(function (a) { if (on) el.setAttribute(a, TABS.selected.attrs[a]); else el.removeAttribute(a); });
    } else el.classList.toggle('is-on', on);
    sayChoice(el, on);
    if (el.getAttribute('role') === 'tab') el.tabIndex = on ? 0 : -1;
    if (on) nudge();
  }
  // In a tab list, the arrow keys (and Home and End) move to the next tab and choose it, as a tab list does.
  document.addEventListener('keydown', function (e) {
    var t = e.target && e.target.closest && e.target.closest('[role="tab"]'), list = t && t.closest('[role="tablist"]');
    if (!list || !/^(ArrowRight|ArrowLeft|ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return;
    var tabs = Array.prototype.filter.call(list.querySelectorAll('[role="tab"]'), function (k) { return !k.disabled && k.getClientRects().length; }), i = tabs.indexOf(t);
    var j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : /Right|Down/.test(e.key) ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
    // A tab with a list is only reached: its list opens on Enter or Space, never as the arrows pass it.
    e.preventDefault(); tabs[j].focus(); if (!tabs[j].hasAttribute('data-list')) tabs[j].click();
  });
  function segItems(box) { return Array.prototype.slice.call(box.querySelectorAll('[data-v]')); }

  // The page's address says the theme on screen (before the page's own #anchor), so a link opens the guide as it was
  // shared: ?brand=retail for one of the system's own, ?theme=ocean for one made here (with its brand beside it when it is
  // made over one), and neither for the system itself. Choosing writes it back, without a new entry in the history. The mode is never
  // kept there: the page opens in this device's mode on every load (a link's ?mode=dark opens it once, then is dropped).
  var URLQ = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  function setQuery(k, v) { try { var u = new URL(location.href); if (v) u.searchParams.set(k, v); else u.searchParams.delete(k); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* a page opened as a file in a browser that refuses it */ } }
  // One place writes the theme in the address: both names at once, from what is on screen, so an older one never stays
  // beside the choice that replaced it. Going back or forward keeps the theme shown, and the address found there says it.
  var THEME_SHOWN = { brand: '', theme: '' };
  function sayTheme(o) {
    Object.assign(THEME_SHOWN, o || {});
    try {
      var u = new URL(location.href), was = u.search; u.searchParams.delete('brand'); u.searchParams.delete('theme');
      if (THEME_SHOWN.brand) u.searchParams.set('brand', THEME_SHOWN.brand); if (THEME_SHOWN.theme) u.searchParams.set('theme', THEME_SHOWN.theme);
      if (u.search !== was) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (e) { /* a page opened as a file in a browser that refuses it */ }
  }
  window.addEventListener('popstate', function () { sayTheme(); });
  var SGModes = (function () {
    // The mode the page starts in: the one the code's own media query draws on this device or window, else the first.
    function base(axis) { return axis.media && window.matchMedia && window.matchMedia(axis.media).matches ? axis.mediaValue : (axis.restValue != null ? axis.restValue : axis.values[0].value); }
    // A colour switch with a dark mode starts on Auto, following this device's setting, even when the code has no media
    // query of its own (a data-theme the product sets): then the page sets the mode the device asks for, and follows it
    // when it changes, until a mode is picked by hand.
    var PREFERS = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null, AUTO = {};
    // A mode the system writes as a media query (dark-media) is followed by its attribute too: a brand's own dark values
    // sit under it ([data-color="dark"]), so a page opened in Auto on a dark device drew its components light until the
    // mode was switched by hand (the owner's, 6 December 2026: the components follow the mode chosen).
    function darkOf(axis) { return axis.colour && (axis.attr && !axis.classes || axis.kind === 'themes') ? axis.values.filter(function (v) { return v.value && v.dark; })[0] || null : null; }
    function idOf(axis) { return axis.attr || 'class'; }
    function deviceValue(axis) {
      var d = darkOf(axis); if (d && PREFERS && PREFERS.matches) return d.value;
      return axis.restValue != null ? axis.restValue : (axis.values.filter(function (v) { return !v.dark; })[0] || axis.values[0]).value;
    }
    // The control center's own light and dark: this device's until its button is pressed, and nothing a system has (a mode,
    // a theme) ever moves it, nor does it move them (the owner's, 25 December 2026). What is drawn from the system says its
    // own in data-cc-content and --cc-content-scheme, which the stages take (css/12); none when its modes say neither.
    var PAGE_AUTO = true;
    function deviceScheme() { return PREFERS && PREFERS.matches ? 'dark' : 'light'; }
    function pageScheme() { return html.getAttribute('data-cc-scheme') === 'dark' ? 'dark' : 'light'; }
    function setPage(now) {
      var was = html.getAttribute('data-cc-scheme');
      html.setAttribute('data-cc-scheme', now); html.style.colorScheme = now;
      // Chrome keeps a visited link's colour from before the switch (pale links in the menu): the page styled again
      // at once, within the frame, so every colour is the new scheme's. The scroll stays where it was.
      if (was && was !== now) { var y = window.scrollY; html.style.display = 'none'; void html.offsetHeight; html.style.display = ''; window.scrollTo(0, y); }
    }
    function setContent(now) { if (now) { html.setAttribute('data-cc-content', now); html.style.setProperty('--cc-content-scheme', now); } else { html.removeAttribute('data-cc-content'); html.style.removeProperty('--cc-content-scheme'); } }
    function follow() { var moved = false; if (PAGE_AUTO && (html.getAttribute('data-cc-scheme') !== deviceScheme() || !html.style.colorScheme)) { setPage(deviceScheme()); moved = true; } AXES.forEach(function (a) { if (AUTO[idOf(a)] && darkOf(a)) { var v = deviceValue(a); if ((a.classes ? effective(a, html) : html.getAttribute(a.attr) || '') !== v) { apply(html, a, v); moved = true; } } }); return moved; }
    // A mode the address asks for (?mode=dark): the page starts in it, not following the device.
    var asked = String(URLQ.get('mode') || '').toLowerCase(), fixed = {};
    if (asked) setQuery('mode', '');   // honoured once: a reload goes back to the device's mode
    AXES.forEach(function (a) { if (!a.colour || !asked || asked === 'auto') return; var v = a.values.filter(function (x) { return String(x.label).toLowerCase() === asked || String(x.value).toLowerCase() === asked; })[0]; if (!v) return; fixed[idOf(a)] = true; apply(html, a, v.value); });
    AXES.forEach(function (a) { if (darkOf(a) && !(a.attr && html.hasAttribute(a.attr)) && !fixed[idOf(a)]) AUTO[idOf(a)] = true; });
    // A page shown inside another (a panel's ?embed copy) takes its modes from the page around it, and follows them as
    // they change: never the device's own, so a Light page never opens a Dark panel (the owner's, 1 December 2026).
    if (html.classList.contains('cc-embed') && window.parent !== window) {
      try {
        var outer = window.parent.document.documentElement;
        var takeOuter = function () { var os = outer.getAttribute('data-cc-scheme'); PAGE_AUTO = false; if (os && (os !== html.getAttribute('data-cc-scheme') || !html.style.colorScheme)) setPage(os); AXES.forEach(function (a) { if (a.classes) { var o = a.values.filter(function (x) { return x.value && outer.classList.contains(x.value); })[0]; if (o ? !html.classList.contains(o.value) : effective(a, html) !== base(a)) { AUTO[idOf(a)] = false; apply(html, a, o ? o.value : base(a)); } else AUTO[idOf(a)] = false; return; } var v = outer.getAttribute(a.attr); if (v != null && v !== html.getAttribute(a.attr)) { AUTO[a.attr] = false; apply(html, a, v); } }); };
        // Only the axes' own attributes are watched: the outer page's other attributes change often and say nothing here.
        var outerAttrs = AXES.filter(function (a) { return !a.classes && a.attr; }).map(function (a) { return a.attr; });
        if (AXES.some(function (a) { return a.classes; })) outerAttrs.push('class');
        outerAttrs.push('data-cc-scheme');
        takeOuter(); if (outerAttrs.length) new MutationObserver(takeOuter).observe(outer, { attributes: true, attributeFilter: outerAttrs });
      } catch (e) {}
    }
    function apply(scope, axis, value) {
      if (axis.classes) { axis.values.forEach(function (v) { if (v.value) scope.classList.remove(v.value); }); if (value) scope.classList.add(value); }
      else if (!value) scope.removeAttribute(axis.attr); else scope.setAttribute(axis.attr, value);
      // The browser's own colours (a field, a scrollbar, the template's defaults) follow the mode chosen, not the device.
      if (axis.colour) {
        if (scope === html) setContent(schemeOf(axis, value)); else scope.style.colorScheme = schemeOf(axis, value);
      }
      // The galleries' tiles in the mode the components on them are drawn in now.
      if (scope === html) Array.prototype.forEach.call(document.querySelectorAll('.cc-thumb'), function (at) { if (at.querySelector('.cc-thumb-live')) stageMode(at); });
    }
    function schemeOf(axis, value) { if (!axis.values.some(function (v) { return v.value && v.dark; })) return ''; return axis.values.some(function (v) { return v.value && v.dark && v.value === value; }) ? 'dark' : 'light'; }
    function effective(axis, scope) {
      if (axis.classes) { var on = axis.values.find(function (v) { return v.value && html.classList.contains(v.value); }); return on ? on.value : base(axis); }
      var a = scope.closest('[' + axis.attr + ']');
      return (a && a.getAttribute(axis.attr)) || base(axis);
    }
    // The page's own light and dark: one icon button that switches to the other mode, when the system's colour modes are
    // exactly those two. More colour modes keep the switch.
    // Its icon says the mode a click goes to (the owner's, 7 December 2026): a sun to go light, a moon to go dark, the
    // marks the page's segmented switches draw them with (VIEW_MARK); the half-shaded mark is now the switches' Both.
    var schemeIcon = function (v) { var k = v && v.dark ? 'dark' : 'light'; return '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + VIEW_MARK[k] + '</svg>'; };
    function schemeButton(axis, scope, onChange) {
      var wrap = document.createElement('div'); wrap.className = 'cc-mode-ctl cc-mode-ctl--toggle';
      // The system's own button, as every action on the page is (sysButton), its icon as the mark and no words, as the
      // theme editor's Full screen button is.
      // The page's own icon button (cc-btn--icon), the kind it already draws for an icon alone (the owner's, 1 December 2026).
      wrap.innerHTML = '<button type="button" class="cc-btn ' + (scope === html ? 'cc-btn--icon' : 'cc-btn--square') + '" data-scheme-toggle></button>';   // a preview's, a plain square button as the stage's tools (the owner's, 8 December 2026)
      var b = wrap.querySelector('[data-scheme-toggle]');
      // The other of its two modes: the control center's own, or a preview's.
      var other = function () { if (!axis) { var to = pageScheme() === 'dark' ? 'light' : 'dark'; return { label: to, dark: to === 'dark' }; } var c = effective(axis, scope); return axis.values.filter(function (v) { return v.value !== c; })[0]; };
      wrap._sync = function () { var o = other(), say = axis ? 'Switch to ' + (o ? o.label : '') : 'Switch the control center to ' + o.label; b.innerHTML = schemeIcon(o); b.setAttribute('aria-label', say); b.title = say; nudge(); };
      b.addEventListener('click', function () { var o = other(); if (!o) return; if (!axis) { PAGE_AUTO = false; setPage(o.label); } else apply(scope, axis, o.value); wrap._sync(); if (onChange) onChange(axis); });
      wrap._sync();
      return wrap;
    }
    function control(axis, scope, onChange) {
      // The system's colour modes for everything drawn from it: its menu on the page's top line (34), never the control
      // center's own light and dark button. A set of themes on a preview: the stage's flyout, as its sizes are.
      if (axis.colour && scope !== html && axis.kind === 'themes') return flyControl(axis, scope, onChange);
      if (axis.colour && scope === html) {
        var gone = document.createElement('div'); gone.className = 'cc-mode-ctl'; gone.hidden = true; gone._sync = function () {}; return gone;
      }
      // The page's light and dark, and a preview's alike: the menu's one icon toggle (the owner's, 1 December 2026: the
      // Playground's Dark and Light switch is now that icon).
      if (axis.colour && axis.values.length === 2 && schemeOf(axis, axis.values[0].value) && !axis.values.some(function (v) { return v.notInCode; })) return schemeButton(axis, scope, onChange);
      // A preview's sizing, by what the system's own modes are: one mode or none, no control; more, the stage's flyout.
      if (scope !== html && !axis.colour) {
        if (axis.values.length < 2) { var none = document.createElement('div'); none.className = 'cc-mode-ctl'; none.hidden = true; none._sync = function () {}; return none; }
        return flyControl(axis, scope, onChange);
      }
      // Many themes on the page's own bar: the Theme dropdown a system's brands have, since a switch of eight runs over the
      // page's title on a small screen. A few stay a switch.
      if (scope === html && axis.values.length > 4) return dropControl(axis, onChange);
      return segControl(axis, scope, onChange);
    }
    function dropControl(axis, onChange) {
      var wrap = document.createElement('div'), id = 'cc-mode-select-' + AXES.indexOf(axis); wrap.className = 'cc-mode-ctl cc-brand-ctl';
      wrap.innerHTML = '<label class="cc-mode-label cc-dd-named" id="' + id + '-label" for="' + id + '">' + (axis.colour ? 'Theme' : esc(axis.label)) + '</label><span class="cc-dd"><select id="' + id + '" class="cc-input cc-select-native" tabindex="-1" aria-hidden="true">' +
        axis.values.map(function (v) { return '<option value="' + esc(v.value) + '"' + (v.notInCode ? ' disabled' : '') + '>' + esc(v.label) + '</option>'; }).join('') + '</select></span>';
      var sel = wrap.querySelector('select'), drop = customSelect(sel, id + '-label');
      sel.addEventListener('change', function () { AUTO[axis.attr] = false; apply(html, axis, sel.value); if (onChange) onChange(axis); });
      wrap._sync = function () { sel.value = effective(axis, html); drop.sync(); nudge(); };
      wrap._sync();
      return wrap;
    }
    var DEVICE = [[/desktop|monitor|wide/i, 'desktop'], [/laptop|notebook/i, 'laptop'], [/tablet|ipad/i, 'tablet'], [/phone|mobile|handset/i, 'phone'], [/watch/i, 'watch']];
    function deviceOf(v) { var hit = DEVICE.find(function (d) { return d[0].test(v.label); }); return hit ? hit[1] : ''; }
    // A preview's sizing in the stage's tools (the owner's, 8 December 2026, after a drawing app's flyouts): one square
    // button showing the size now, by its device's mark (or its first letters), a triangle in its corner; a click lists
    // every size, the width the code draws it at beside the one a breakpoint sets.
    function widthNote(axis, v) {
      if (!axis.media || v.value !== axis.mediaValue) return '';
      var m = /(min|max)-width\s*:\s*(\d+(?:\.\d+)?)(px|rem|em)/.exec(axis.media); if (!m) return '';
      return (m[1] === 'max' ? '\u2264 ' : '\u2265 ') + m[2] + (m[3] === 'px' ? ' px' : ' ' + m[3]);
    }
    function flyControl(axis, scope, onChange) {
      var items = axis.values.map(function (v) { return { v: v.value, label: v.label, mark: markOf(deviceOf(v), v.label), note: widthNote(axis, v), off: v.notInCode && !(axis.attr === 'data-size' && sizeWidth(axis, v.value)) ? v.label + ' is in Figma, not in the code yet' : '' }; });
      var fly = toolFlyout(axis.label, items, effective(axis, scope), function (v) { apply(scope, axis, v); if (onChange) onChange(axis); });
      fly.classList.add('cc-mode-ctl', 'cc-mode-fly');
      fly._sync = function () { fly._set(effective(axis, scope)); nudge(); };
      return fly;
    }
    function segControl(axis, scope, onChange, bare) {
      var wrap = document.createElement('div'); wrap.className = 'cc-mode-ctl';
      // Two choices, no Auto: the page starts in the mode this device asks for (and follows it until a mode is picked by
      // hand), its switch showing that mode. Each component's switch shows the mode it is in.
      var items = axis.values.map(function (v) { return { v: v.value, label: v.label, off: !!v.notInCode, title: v.notInCode ? v.label + ' is in Figma, not in the code yet' : '' }; });
      // The page's own switch in the menu has no word over it (the switch is still named for a screen reader).
      wrap.innerHTML = (scope === html || bare ? '' : '<span class="cc-mode-label">' + esc(axis.label) + '</span>') + segHTML(items, axis.label);
      // On the page's own switch, what the chosen mode changes in the code (axis.changes, from the theme's own values).
      var diff = null;
      if (scope === html && axis.changes) { diff = document.createElement('p'); diff.className = 'cc-mode-diff'; diff.setAttribute('aria-live', 'polite'); wrap.appendChild(diff); }
      wrap._sync = function () {
        var c = effective(axis, scope), on = c;
        segItems(wrap).forEach(function (b) {
          segSelect(b, b.dataset.v === on);
        });
        nudge();
        if (!diff) return;
        var list = axis.changes[c] || [], on = axis.values.find(function (v) { return v.value === c; });
        diff.textContent = list.length ? (on ? on.label : c) + ' changes ' + list.map(function (x) { return x.name + ' ' + x.from + ' → ' + x.to; }).join(' · ') : '';
        diff.hidden = !list.length;
      };
      wrap._sync();
      segItems(wrap).forEach(function (b) { b.addEventListener('click', function () { if (b.disabled || b.getAttribute('aria-disabled') === 'true') return; if (/true/.test(b.getAttribute('aria-pressed') || b.getAttribute('aria-checked') || b.getAttribute('aria-selected') || '') || b.dataset.on === '1') return;   // the choice already set changes nothing
      if (b.dataset.v === '__auto') { if (darkOf(axis)) { AUTO[axis.attr] = true; follow(); } else { scope.removeAttribute(axis.attr); scope.style.colorScheme = ''; } }
      else { if (scope === html) AUTO[idOf(axis)] = false; apply(scope, axis, b.dataset.v); }
      wrap._sync(); if (onChange) onChange(axis); }); });
      return wrap;
    }
    function controls(scope, onChange, which) {
      var box = document.createElement('div'); box.className = 'cc-modes'; var ctls = [];
      AXES.forEach(function (a) { if (which(a)) { var w = control(a, scope, onChange); ctls.push(w); box.appendChild(w); } });
      box._sync = function () { ctls.forEach(function (w) { w._sync(); }); };
      return box;
    }
    var boxes = [];
    follow();   // the page starts in the mode this device asks for
    AXES.forEach(function (a) { if (a.colour) setContent(schemeOf(a, effective(a, html))); });   // said from the start, in the mode it rests in too
    // The control center's own light and dark button, on every page of every system, whatever modes it has.
    function pageButton(onChange) { return schemeButton(null, html, onChange); }
    // A mode or a theme picked for what is drawn from the system: it stops following the device.
    function choose(axis, value) { AUTO[idOf(axis)] = false; apply(html, axis, value); }
    function current(axis) { var c = effective(axis, html); return axis.values.filter(function (v) { return v.value === c; })[0] || null; }
    return { controls: controls, pageButton: pageButton, choose: choose, current: current, effective: effective, follow: follow, prefers: PREFERS, register: function (b) { boxes.push(b); return function () { var i = boxes.indexOf(b); if (i >= 0) boxes.splice(i, 1); }; }, syncAll: function () { boxes.forEach(function (b) { b._sync(); }); } };
  })();

  // The stage behind each preview is the system's own page surface, so a dark mode reads as dark.
  var FLAT = []; (TOKENS.colors || []).forEach(function (g) { FLAT = FLAT.concat(g.items); });

