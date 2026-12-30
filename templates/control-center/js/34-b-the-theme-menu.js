  // The one menu for what the system is drawn in (the owner's, 27 December 2026): its themes at the left and its modes at
  // the right, in one panel under one button, on every page that draws the system (38-b). A theme is listed under the one it
  // extends, at any depth, a small step in and a dim line saying so. It works with one theme (its modes alone), with four
  // (all in view) and with thirty: past MANY only the chosen theme's branch is open and a search shows over the list.
  // Choosing leaves it open, so a theme and a mode are picked in one go. It never makes a theme: Manage themes, at its foot,
  // opens the page that does.
  //
  // o.themes: the select that holds the choice, whose options are the list: value, text (its name in the list), data-full
  //           (its name standing alone), data-up (the value of the one it extends), data-group (a brand with no values of
  //           its own: it opens onto its themes and cannot be chosen)
  // o.says(): what a theme is called here, Theme or Brand · o.modes: { select, name } or null · o.colour(value): its colour
  // o.one: the system's modes are themes themselves (more than a light and a dark), so they are not a second choice beside
  //        the themes: one list, the system's own first, each theme made from the system under the one it starts from (the
  //        owner's, 29 December 2026: a column of themes beside a column of themes read as two things)
  // → { wrap, refresh (the list changed), sync (the choice did), open(from), close, said() }
  function themeMenu(o) {
    var MANY = 10, sel = o.themes, modes = o.modes, wrap = document.createElement('div'); wrap.className = 'cc-brand-ctl cc-theme-ctl';
    wrap.innerHTML = '<span class="cc-mode-label cc-dd-named" id="cc-theme-menu-label"></span><span class="cc-dd"><button type="button" class="cc-select-trigger" id="cc-theme-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="cc-theme-menu" aria-labelledby="cc-theme-menu-label cc-theme-trigger">' +
      '<span class="cc-dd-label" aria-hidden="true"></span><span class="cc-tm-now"><span class="cc-dd-value"></span><span class="cc-tm-mode"></span></span>' + listMark() + '</button><div class="cc-select-list cc-tm" id="cc-theme-menu" role="dialog" aria-labelledby="cc-theme-menu-label" hidden></div></span>';
    var one_ = !!(o.one && modes), btn = wrap.querySelector('button'), panel = wrap.querySelector('.cc-tm'), back = null, folds = {}, finding = false, stale = true;
    [sel].concat(modes ? [modes.select] : []).forEach(function (s) {
      s.style.display = 'none'; wrap.appendChild(s);   // kept for the choice they hold, the panel is what a person sees
    });
    var $ = function (q) { return panel.querySelector(q); }, $$ = function (q) { return Array.prototype.slice.call(panel.querySelectorAll(q)); };
    // Lower case and with no accents, so verao finds Verão.
    var plain = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };

    // The themes as they are: each with the one it extends (none, or one that is not there: the system's own), and the names
    // on its way down from it, which is what the search reads.
    var LIST = [], AT = {}, ROOT = '';
    var read = function () {
      LIST = Array.prototype.map.call(sel.options, function (x) { return { k: x.value, name: x.textContent, full: x.dataset.full || x.textContent, up: x.dataset.up || '', group: 'group' in x.dataset }; });
      if (one_) LIST = Array.prototype.map.call(modes.select.options, function (x) { return { k: modes.keyOf(x.value), name: x.textContent, full: x.textContent, up: null, mode: x.value, off: x.disabled ? x.title : '' }; }).concat(LIST.slice(1));
      AT = {}; LIST.forEach(function (t) { AT[t.k] = t; }); ROOT = one_ ? sel.options[0].value : LIST[0].k;
      LIST.forEach(function (t) {
        if (t.mode != null) return;
        if (t.k === ROOT) { t.up = null; return; }
        if (!AT[t.up] || t.up === t.k) t.up = ROOT;
        for (var u = t, seen = {}; u && u.up != null; u = AT[u.up]) { if (seen[u.k]) { t.up = ROOT; break; } seen[u.k] = true; }   // two that say they extend each other
      });
      LIST.forEach(function (t) { var names = [], u = t; for (; u && (u.k !== ROOT || u === t || one_); u = AT[u.up]) names.unshift(u.full, u.name); t.words = plain(names.join(' ')); });
    };
    var colourOf = function (t) { return one_ && t.mode != null ? (window.CC && CC.modeColour ? CC.modeColour(t.name) : null) : o.colour(t.k); };
    var tops = function () { return LIST.filter(function (t) { return t.up == null; }); };
    // The one in use: the theme chosen, else the mode it is drawn in, which is a theme of the list.
    var now = function () { return one_ && sel.value === ROOT && modes.select.value !== modes.root && AT[modes.keyOf(modes.select.value)] ? modes.keyOf(modes.select.value) : sel.value; };
    var under = function (k) { return LIST.filter(function (t) { return t.up === k; }); };
    var above = function (k) { var out = []; for (var u = AT[k] && AT[AT[k].up]; u; u = AT[u.up]) out.push(u.k); return out; };
    var many = function () { return LIST.filter(function (t) { return !t.group; }).length; };
    var shutFirst = function (k) { return many() > MANY && k !== ROOT && above(now()).indexOf(k) < 0; };   // folded before a person folds or opens anything
    var isShut = function (k) { return !finding && (k in folds ? folds[k] : shutFirst(k)); };
    // One list by the team's own word for it, unless that word is only what the collection holds (Color): these are themes.
    var says = function () { return one_ ? (/^(colou?rs?|modes?)$/i.test(modes.own) ? 'Theme' : modes.own) : many() > 1 ? o.says() : modes ? modes.own : o.says(); };
    // The modes' column by the team's own word, unless the column beside it has that very word for the themes.
    var modesSay = function () { return many() > 1 && o.says() === 'Theme' ? modes.name : modes.own; };

    var n = 0, node = function (t, depth) {
      var in_ = under(t.k);
      return '<div class="cc-tm-node' + (in_.length ? '' : ' is-leaf') + '" data-k="' + esc(t.k) + '" style="--tm-d:' + depth + '" role="none">' +
        '<div class="cc-dd-option cc-tm-row" role="treeitem" id="cc-tm-' + (n++) + '" tabindex="-1" aria-level="' + (depth + 1) + '"' + (t.group ? ' data-group="' : ' data-v="') + esc(t.k) + '"' + (t.off ? ' aria-disabled="true" title="' + esc(t.off) + '"' : '') + (t.full !== t.name ? ' aria-label="' + esc(t.full) + '"' : '') + '>' +
        '<span class="cc-tm-tog"' + (in_.length ? ' data-tog title="Themes that extend ' + esc(t.name) + '">' + FOLD_MARK : '>') + '</span><span class="cc-token-swatch cc-dd-swatch" aria-hidden="true"></span><span class="cc-dd-name">' + esc(t.name) + '</span></div>' +
        (in_.length ? '<div class="cc-tm-kids" role="group"><div class="cc-tm-in" role="none">' + in_.map(function (x) { return node(x, depth + 1); }).join('') + '</div></div>' : '') + '</div>';
    };
    var draw = function () {
      stale = false; n = 0; finding = false;
      var one = many() < 2, page = document.getElementById('themes');
      panel.innerHTML = '<div class="cc-tm-cols">' + (one ? '' : '<div class="cc-tm-col cc-tm-themes"><div class="cc-tm-head" aria-hidden="true">' + esc(says()) + '</div>' +
        (many() > MANY ? searchField({ say: 'Find in ' + says(), cls: 'cc-tm-find', input: 'aria-controls="cc-tm-tree" data-tm-find', clear: 'data-tm-clear' }) : '') +
        '<div class="cc-tm-list" id="cc-tm-tree" role="tree" aria-label="' + esc(says()) + '">' + tops().map(function (t) { return node(t, 0); }).join('') + '</div><p class="cc-tm-none" role="status" hidden></p></div>') +
        (modes && !one_ ? '<div class="cc-tm-col cc-tm-modes"><div class="cc-tm-head" aria-hidden="true">' + esc(modesSay()) + '</div><div class="cc-tm-list" role="listbox" aria-label="' + esc(modesSay()) + '">' +
          Array.prototype.map.call(modes.select.options, function (x) { return '<div class="cc-dd-option" role="option" tabindex="-1" data-m="' + esc(x.value) + '"' + (x.disabled ? ' aria-disabled="true" title="' + esc(x.title) + '"' : '') + '>' + esc(x.textContent) + '</div>'; }).join('') + '</div></div>' : '') + '</div>' +
        (page && !page.hasAttribute('data-none') ? '<div class="cc-tm-foot"><a class="cc-tm-manage" href="#themes">' + navMark('themes') + '<span>Manage themes</span><span class="cc-btn cc-btn--icon" aria-hidden="true">' + USERS_ARROW + '</span></a></div>' : '');
      var list = $('#cc-tm-tree'), find = $('.cc-tm-find');
      if (list && find) list.addEventListener('scroll', function () { find.classList.toggle('is-scrolled', list.scrollTop > 0); }, { passive: true });
    };
    var fold = function () {
      $$('.cc-tm-node').forEach(function (x) {
        if (x.classList.contains('is-leaf')) return;
        var shut = isShut(x.dataset.k); x.classList.toggle('is-shut', shut); x.firstElementChild.setAttribute('aria-expanded', shut ? 'false' : 'true');
      });
      // Where the line down from a theme ends: at the last one in view that extends it.
      $$('.cc-tm-in').forEach(function (x) { var l = Array.prototype.filter.call(x.children, function (y) { return !y.hidden; }); l.forEach(function (y, i) { y.classList.toggle('is-last', i === l.length - 1); }); });
    };
    // Every row in the order it is read, those folded away or not found left out.
    var rows = function () { return $$('.cc-dd-option, .cc-tm-manage').filter(function (x) { return !x.closest('[hidden]') && (finding || !(x.parentElement.closest('.cc-tm-kids') && above(x.parentElement.dataset.k).some(isShut))); }); };
    var reach = function (x) { $$('.cc-dd-option').forEach(function (y) { if (y.closest('.cc-tm-list') === (x && x.closest('.cc-tm-list'))) y.tabIndex = y === x ? 0 : -1; }); };
    // One row of each list is reached by Tab: the chosen one, or the first where the chosen one is not in view.
    var reachable = function () { $$('.cc-tm-list').forEach(function (l) { var r = rows().filter(function (x) { return l.contains(x); }); reach(r.filter(function (x) { return x.getAttribute('aria-selected') === 'true'; })[0] || r[0]); }); };
    var sync = function () {
      if (!LIST.length) read();
      var on = AT[now()] || AT[ROOT], one = many() < 2, mode = modes && modes.select.options[modes.select.selectedIndex], c = one ? null : colourOf(on), dot = btn.querySelector('.cc-dd-swatch');
      wrap.hidden = one && !modes;
      wrap.querySelector('.cc-mode-label').textContent = btn.querySelector('.cc-dd-label').textContent = says();
      btn.querySelector('.cc-dd-value').textContent = one ? (mode ? mode.textContent : '') : on.full;
      btn.querySelector('.cc-tm-mode').textContent = one || !mode || (one_ && (on.mode != null || mode.value === modes.root)) ? '' : ' \u00b7 ' + mode.textContent;
      if (dot) dot.remove(); if (c) btn.querySelector('.cc-tm-now').insertAdjacentHTML('beforebegin', '<span class="cc-token-swatch cc-dd-swatch" style="background:' + esc(c) + '" aria-hidden="true"></span>');
      if (stale) return;
      $$('[data-v]').forEach(function (x) { x.setAttribute('aria-selected', x.dataset.v === on.k ? 'true' : 'false'); });
      $$('[data-m]').forEach(function (x) { x.setAttribute('aria-selected', mode && x.dataset.m === mode.value ? 'true' : 'false'); });
      if (!panel.hidden) { colours(); if (!panel.contains(document.activeElement) || !document.activeElement.matches('.cc-dd-option')) reachable(); }
    };
    // Each theme's own main colour before its name; a brand with no values of its own takes its first theme's.
    var colours = function () { $$('.cc-tm-node').forEach(function (x) { var k = x.dataset.k, t = AT[k]; while (t && t.group) t = under(t.k)[0]; var c = t && colourOf(t), d = x.firstElementChild.querySelector('.cc-dd-swatch'); d.hidden = !c; if (c) d.style.background = c; }); };

    // What is typed, in any order and with or without its accents, against a theme's name and the names of what it extends.
    // What a result extends stays over it, quieter, so it is seen where it belongs.
    var look = function (q) {
      var words = plain(q).split(/\s+/).filter(Boolean), col = $('.cc-tm-themes'), hits = 0;
      if (words.length && !finding) col.style.minWidth = col.getBoundingClientRect().width + 'px';   // as wide as it was, whatever is left in it
      finding = words.length > 0;
      var see = function (t) {
        var hit = !t.group && words.every(function (w) { return t.words.indexOf(w) >= 0; }), in_ = under(t.k).map(see).some(Boolean), x = $$('.cc-tm-node').filter(function (y) { return y.dataset.k === t.k; })[0];
        if (hit) hits++;
        x.hidden = finding && !hit && !in_; x.firstElementChild.classList.toggle('is-found', finding && hit); x.firstElementChild.classList.toggle('is-way', finding && !hit);
        return hit || in_;
      };
      tops().forEach(see); if (!finding) col.style.minWidth = '';
      $('[data-tm-clear]').hidden = !q; $('.cc-tm-none').hidden = !finding || hits > 0; $('.cc-tm-none').textContent = finding && !hits ? 'No ' + says().toLowerCase() + ' found' : '';
      $('#cc-tm-tree').hidden = finding && !hits;
      fold(); reachable();
    };
    var toggle = function (k, to) { if (finding || !under(k).length) return; folds[k] = to; fold(); };
    var show = function (x) { var l = x && x.closest('.cc-tm-list'); if (!l) return; var a = x.getBoundingClientRect(), b = l.getBoundingClientRect(); if (a.top < b.top) l.scrollTop -= b.top - a.top + 8; else if (a.bottom > b.bottom) l.scrollTop += a.bottom - b.bottom + 8; };   // the list scrolls to it, never the page
    var to = function (x) { if (!x) return; if (x.matches('.cc-dd-option')) reach(x); x.focus({ preventScroll: true }); show(x); };
    var act = function (x) {
      if (!x || x.getAttribute('aria-disabled') === 'true') return;
      if (x.dataset.group != null) return toggle(x.dataset.group, x.getAttribute('aria-expanded') === 'true');
      choose(x.dataset.m != null ? modes.select : sel, x.dataset.m != null ? x.dataset.m : x.dataset.v);
    };
    var choose = function (s, v) {
      if (s === sel) above(v).forEach(function (k) { folds[k] = false; });
      if (one_) {   // a theme of the system's is its mode with nothing over it, one made from it stands on the mode it starts from
        var t = AT[v], up = [v].concat(above(v)).map(function (k) { return AT[k]; }).filter(function (y) { return y.mode != null; })[0], m = up ? up.mode : modes.root; v = t.mode != null ? ROOT : v;
        if (modes.select.value !== m) { modes.select.value = m; modes.select.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }
      sync();
    };
    var outside = function (e) { if (!panel.contains(e.target) && !btn.contains(e.target)) close(false); };
    var close = function (home) { if (panel.hidden) return; panel.hidden = true; wrap.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); if (home) (back && back.isConnected && back.offsetParent ? back : btn).focus(); };
    var open = function (from) {
      back = from || btn; folds = {}; draw(); var as = {}; LIST.forEach(function (t) { as[t.k] = isShut(t.k); }); folds = as;   // as it opens it stays, whatever is chosen: a branch folds only when a person folds it
      wrap.classList.add('is-open'); panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); sync(); fold(); colours(); reachable();
      to($('[data-v][aria-selected="true"]') || $('[data-m][aria-selected="true"]') || rows()[0]);
      document.addEventListener('mousedown', outside, true);
    };
    btn.addEventListener('click', function () { if (panel.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) { if (/^Arrow(Down|Up)$/.test(e.key)) { e.preventDefault(); open(); } });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('[data-tm-clear]')) { var f = $('[data-tm-find]'); f.value = ''; look(''); f.focus(); return; }
      if (e.target.closest('.cc-tm-manage')) { close(false); return; }
      var x = e.target.closest('.cc-dd-option'); if (!x) return;
      if (e.target.closest('[data-tog]')) toggle(x.parentElement.dataset.k, x.getAttribute('aria-expanded') === 'true'); else act(x);   // its arrow only folds, the rest of the row chooses
      reach(x);
    });
    panel.addEventListener('input', function (e) { if (e.target.matches('[data-tm-find]')) look(e.target.value); });
    panel.addEventListener('keydown', function (e) {
      var k = e.key, x = document.activeElement, field = x.matches('[data-tm-find]'), all = rows(), i = all.indexOf(x), done = true;
      if (k === 'Escape') close(true);
      else if (k === 'ArrowDown') to(all[field ? 0 : Math.min(i + 1, all.length - 1)]);
      else if (k === 'ArrowUp') { if (i > 0) to(all[i - 1]); else if (i === 0 && $('[data-tm-find]')) $('[data-tm-find]').focus(); }
      else if (field) { if (k === 'Enter') act($$('.is-found')[0]); else done = false; }   // the first one found
      else if (k === 'Home') to(all[0]);
      else if (k === 'End') to(all[all.length - 1]);
      else if ((k === 'ArrowRight' || k === 'ArrowLeft') && x.matches('.cc-tm-row')) {
        // As in any tree: right opens it or steps in, left closes it or goes back up to what it extends.
        var at = x.parentElement.dataset.k, is = x.getAttribute('aria-expanded');
        if (k === 'ArrowRight') { if (is === 'false') toggle(at, false); else if (is) to(all[i + 1]); }
        else if (is === 'true' && !finding) toggle(at, true); else if (AT[at].up != null) to(all.filter(function (y) { return y.parentElement.dataset.k === AT[at].up; })[0]);
      }
      else if ((k === 'Enter' || k === ' ') && x.matches('.cc-dd-option')) act(x);
      else done = false;
      if (done) e.preventDefault();
    });
    // Closed as a person moves on from it, a key just pressed: never as a component tried in the browser, in sight or out
    // of it, takes the focus a moment, which it gives back.
    wrap.addEventListener('focusout', function (e) { if (!panel.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget) && !e.relatedTarget.closest('.pg-offstage') && Date.now() - lastTouch < 1000) close(false); });
    window.addEventListener('hashchange', function () { close(false); });
    sel.addEventListener('change', sync); if (modes) modes.select.addEventListener('change', sync);
    return { wrap: wrap, sync: sync, open: open, close: close, refresh: function () { read(); stale = true; if (!panel.hidden) { draw(); fold(); } sync(); },
      // One of the list chosen from elsewhere, as pressing it here does.
      pick: function (k) { read(); if (AT[k]) choose(sel, k); },
      // The same tree for the Themes page's table: which theme each extends, and which branches start folded.
      tree: function () { read(); return { above: above, shutFirst: shutFirst }; },
      said: function () { return { name: says(), now: btn.querySelector('.cc-tm-now').textContent, shown: !wrap.hidden }; } };
  }
