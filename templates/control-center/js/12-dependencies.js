  /* ── Dependencies: what each token reads and what reads it, as a map of nodes ────────────────────────────────────
     A Foundations page (the owner's, 3 December 2026). One token or component at its centre: on its left what it is
     made of (the tokens it points at, and theirs), on its right what changing it reaches (the tokens that point at it,
     then the components that use any of them). A node pressed takes the centre. Read from what the audit already keeps: each token's alias in each mode (allVars) and
     the tokens each component's own rules use (components[].allTokens, tokenUses). */
  NAV_MARK.dependencies = '<circle cx="8" cy="3.5" r="1.75"/><circle cx="3.5" cy="12.5" r="1.75"/><circle cx="12.5" cy="12.5" r="1.75"/><path d="M8 5.25V8M3.5 10.75V9a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v1.75"/>';   // one node over two: what one thing reaches
  (function () {
    var TKS = ALL_TOKENS.filter(function (t) { return t.figma || t.var; });
    if (!TKS.length) return;
    var BY = {}, BY_VAR = {};
    TKS.forEach(function (t) { var id = 't:' + (t.figma || t.var); BY[id] = { id: id, kind: 'token', name: t.figma || t.var, sub: t.var && t.figma ? t.var : '', v: t.var || '', colour: /colou?r/i.test(t.type || '') || /^#|^rgb/i.test(String((t.values || [])[0] || '')), reads: {}, readBy: {} }; if (t.var) BY_VAR[t.var] = BY[id]; });
    // A token points at another in each of its modes.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)];
      (t.aliases || []).forEach(function (a, i) {
        if (!a) return; var to = BY['t:' + a] || BY_VAR[a]; if (!to || to === me) return;
        (me.reads[to.id] = me.reads[to.id] || []).push((t.modes || [])[i] || '');
        to.readBy[me.id] = me.reads[to.id];
      });
    });
    // A component reads the tokens its own rules use (the code's variables), and through them every token they point at.
    (DATA.components || []).forEach(function (c) {
      var id = 'c:' + c.name, n = BY[id] = { id: id, kind: 'component', name: c.name, sub: c.role || '', reads: {}, readBy: {} };
      (c.allTokens || []).forEach(function (u) { var to = (u.var && BY_VAR[u.var]) || (u.figma && BY['t:' + u.figma]); if (to) { n.reads[to.id] = u.props || []; to.readBy[id] = u.props || []; } });
    });
    Object.keys(DATA.tokenUses || {}).forEach(function (v) {
      var to = BY_VAR[v]; if (!to) return;
      ((DATA.tokenUses[v] || {}).direct || []).forEach(function (cn) { var c = BY['c:' + cn]; if (c && !c.reads[to.id]) { c.reads[to.id] = []; to.readBy[c.id] = []; } });
    });
    // Everything a change to a node reaches, and everything it is made of: walked once each way, nearest first.
    var walk = function (start, dir, depth) {
      var levels = [], seen = {}; seen[start.id] = 1; var now = [start];
      for (var d = 0; d < depth && now.length; d++) {
        var next = [];
        now.forEach(function (n) { Object.keys(n[dir]).forEach(function (k) { if (seen[k]) return; seen[k] = 1; next.push(BY[k]); }); });
        if (next.length) levels.push(next); now = next;
      }
      return levels;
    };
    var reach = function (n) { var tk = 0, cp = 0; walk(n, 'readBy', 12).forEach(function (l) { l.forEach(function (x) { if (x.kind === 'token') tk++; else cp++; }); }); return { tokens: tk, comps: cp }; };
    var IMPACT = {}; Object.keys(BY).forEach(function (k) { if (BY[k].kind === 'token') IMPACT[k] = reach(BY[k]); });
    var TOP = Object.keys(IMPACT).sort(function (a, b) { return IMPACT[b].comps - IMPACT[a].comps || IMPACT[b].tokens - IMPACT[a].tokens; }).slice(0, 6);
    if (!TOP.length) return;

    hr(); foundationLink('dependencies', 'dependencies');
    var sec = section('dependencies', 'Foundations', 'Dependencies', null);
    sec.insertAdjacentHTML('beforeend', '<div class="cc-dep">'
      + '<div class="cc-dep-hits" role="listbox" hidden></div>'
      + '<div class="cc-dep-map"><div class="cc-dep-heads"></div><div class="cc-dep-body"><svg class="cc-dep-lines" aria-hidden="true"></svg><div class="cc-dep-cols"></div></div></div>'
      + '</div>');
    var box = sec.querySelector('.cc-dep'), cols = box.querySelector('.cc-dep-cols'), svg = box.querySelector('.cc-dep-lines'), map = box.querySelector('.cc-dep-map'), heads = box.querySelector('.cc-dep-heads'), body = box.querySelector('.cc-dep-body');
    var focus = null;
    // A node is a card of its own, the page's large button: its kind's mark, its name under the group it sits in, nothing more (the owner's, 3 December 2026:
    // bigger and more visual than one line).
    var markHTML = function (n) { return '<span class="cc-dep-kind" aria-hidden="true">' + (n.kind === 'component' ? navMark('component') : (window.CC_TK && window.CC_TK.mark ? window.CC_TK.mark(n.name) : '')) + '</span>'; };   // each node its kind's mark, a token's as the Tokens table marks it, never a colour, which changes with the mode (the owner's, 3 December 2026)   // a component's own mark, as the menu marks one (the owner's, 3 December 2026)
    // Pressed, a node opens what it is in the side panel, a token's as the Tokens page opens it, a component's page as the
    // Status page does, and nothing else sits on it (the owner's, 3 December 2026).
    var nodeHTML = function (n, at) {
      var path = n.name.split('/'), last = n.kind === 'token' && path.length > 1 ? path.slice(1).join('/') : n.name, group = n.kind === 'token' ? (path.length > 1 ? path[0] : n.sub) : '';   // a component's name alone, its mark says what it is (the owner's, 3 December 2026)   // its name under its group (cardTile over background/hover/color): a path's last part alone (color) says too little
      return '<div class="cc-dep-node" data-node="' + esc(n.id) + '"><button type="button" class="cc-btn cc-btn--l cc-dep-go" aria-pressed="' + (at ? 'true' : 'false') + '" data-dep-detail="' + esc(n.id) + '" title="' + esc(n.name + (n.sub ? ' \u00b7 ' + n.sub : '')) + '">'
        + markHTML(n) + '<span class="cc-dep-words"><span class="cc-dep-name">' + esc(last) + '</span>' + (group ? '<span class="cc-dep-sub cc-dep-cut"><bdi>' + esc(group) + '</bdi></span>' : '') + '</span><span class="cc-row-go cc-dep-arrow" aria-hidden="true">' + USERS_ARROW + '</span></button>'
        + '</div>';
    };
    // The heads are one row above the columns, a table's head with one line under it the page's whole width, and the
    // columns scroll under it, each on its own (the owner's, 3 December 2026).
    var headHTML = function (label, n) { return '<span class="cc-dep-col-head"><span class="cc-dep-col-label">' + esc(label) + '</span>' + (n == null ? '' : ' ' + countHTML(n)) + '</span>'; };
    var colHTML = function (list) { return '<div class="cc-dep-col">' + list.map(function (n) { return nodeHTML(n); }).join('') + '</div>'; };
    // What was looked for always comes first (the owner's, 3 December 2026). A token: itself, every token aliased to it
    // (however many steps away, together), then every component they affect. A component: itself, then the tokens bound
    // to it, nothing past them.
    var flat = function (levels, kind) { var out = []; levels.forEach(function (l) { l.forEach(function (x) { if (x.kind === kind) out.push(x); }); }); return out; };
    var byName = function (a, b) { return a.name.localeCompare(b.name); };
    var centre = function (n) { return '<div class="cc-dep-col cc-dep-col--centre">' + nodeHTML(n, true) + '</div>'; };   // the node itself opens its page in the panel: no second way (the owner's, 3 December 2026)
    var draw = function () {
      var n = focus; if (!n) return;
      if (n.kind === 'token') {
        var down = walk(n, 'readBy', 12), al = flat(down, 'token'), cs = flat(down, 'component').sort(byName);
        heads.innerHTML = headHTML('Token') + (al.length ? headHTML('Alias token', al.length) : '') + (cs.length ? headHTML('Affected component', cs.length) : '');
        cols.innerHTML = centre(n) + (al.length ? colHTML(al) : '') + (cs.length ? colHTML(cs) : '');
      } else {
        var own = Object.keys(n.reads).map(function (k) { return BY[k]; }).sort(byName);
        heads.innerHTML = headHTML('Component') + (own.length ? headHTML('Bound tokens', own.length) : '');
        cols.innerHTML = centre(n) + (own.length ? colHTML(own) : '');
      }
      finders();
      if (typeof fit === 'function') fit();
      lines();
    };
    // The lines: each node to each one it reads, drawn between the columns once they are laid out.
    var lines = function () {
      if (!focus || (sec.hidden && !ALL)) return;
      var mb = body.getBoundingClientRect(), at = {}, sl = 0, st = 0;
      // Each node where it shows: a node scrolled out of its column meets its line at the column's edge.
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node:not([hidden])'), function (b) {   // a node a search hid takes its lines with it
        var r = b.getBoundingClientRect(), col = b.closest('.cc-dep-col'), cr = col.getBoundingClientRect(), top = cr.top;
        at[b.getAttribute('data-node')] = { left: r.left, right: r.right, top: Math.min(Math.max(r.top, top - r.height / 2), cr.bottom - r.height / 2), height: r.height };
      });
      var d = '', hot = '', f = focus.id;
      Object.keys(at).forEach(function (k) {
        Object.keys(BY[k].reads).forEach(function (to) {
          var a = at[to], b = at[k]; if (!a || !b || a.left === b.left) return; if (a.left > b.left) { var sw = a; a = b; b = sw; }   // drawn from the one on the left, whichever reads the other
          var x1 = a.right - mb.left + sl, y1 = a.top + a.height / 2 - mb.top + st, x2 = b.left - mb.left + sl, y2 = b.top + b.height / 2 - mb.top + st, mx = (x1 + x2) / 2;
          var p = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
          if (k === f || to === f) hot += p; else d += p;
        });
      });
      svg.innerHTML = '<path class="cc-dep-line" d="' + d + '"/><path class="cc-dep-line is-hot" d="' + hot + '"/>';
    };
    var go = function (id, keep) {
      if (!BY[id]) return; focus = BY[id];
      draw(); if (!keep && !sec.hidden) setHashQuery(focus.kind === 'token' ? { token: focus.name, component: null, focus: null } : { component: focus.name, token: null, focus: null });   // its own address (the owner's, 3 December 2026)
    };
    // The search is the columns' own, as the Components list finds (the owner's, 3 December 2026): the first column's
    // finds any token or component to put first, the ones that reach the most first, and each other column's narrows
    // its own nodes.
    var hits = box.querySelector('.cc-dep-hits'), first = null;
    var finders = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.querySelectorAll('.cc-dep-col');
      Array.prototype.forEach.call(hs, function (h, i) {
        if (!i) { first = columnFind(h, 'Find a token or component', { input: findAll, enter: function () { var f = hits.querySelector('[data-dep]'); if (f) f.click(); }, keep: function (t) { return hits.contains(t); } }); return; }
        var col = cs[i];
        var say = h.querySelector('.cc-dep-col-label').textContent.toLowerCase();
        columnFind(h, 'Find in ' + say, { input: function (w) {
          var n = 0;
          Array.prototype.forEach.call(col.querySelectorAll('.cc-dep-node'), function (x) { var k = BY[x.getAttribute('data-node')]; x.hidden = !!w && (k.name + ' ' + k.sub).toLowerCase().indexOf(w) < 0; if (!x.hidden) n++; });
          var none = col.querySelector('.cc-dep-none'); if (!none) { none = document.createElement('div'); none.className = 'cc-dep-none'; col.appendChild(none); }
          none.innerHTML = n ? '' : searchEmptyHTML(say); none.hidden = !!n;   // nothing found says so, as the Components list does (the owner's, 3 December 2026)
          lines();
        } });
      });
    };
    box.addEventListener('click', function (e) {
      var d = e.target.closest('[data-dep-detail]'); if (d) { var x = BY[d.getAttribute('data-dep-detail')]; if (x.kind === 'token') openTokenPanel(x.name, d); else openComponentPanel(x.name, '#' + cid(x.name), null, null, d); return; }
      var b = e.target.closest('[data-dep]'); if (b) { hits.hidden = true; go(b.getAttribute('data-dep')); }
    });
    // Over a node, its neighbours are marked.
    cols.addEventListener('pointerover', function (e) {
      var b = e.target.closest('.cc-dep-node'), id = b && b.getAttribute('data-node');
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node'), function (x) { var k = x.getAttribute('data-node'); x.classList.toggle('is-near', !!id && x !== b && (BY[id].reads[k] || BY[id].readBy[k]) != null); });
    });
    function findAll(w) {
      if (!w) { hits.hidden = true; return; }
      // Components first, then tokens, each by name (a token by its code name too): "button" finds the buttons as well as
      // every token named after one (the owner's, 3 December 2026).
      var has = function (k) { return (BY[k].name + ' ' + BY[k].sub).toLowerCase().indexOf(w) >= 0; };
      var comps = Object.keys(BY).filter(function (k) { return BY[k].kind === 'component' && has(k); }).sort(function (a, b) { return BY[a].name.localeCompare(BY[b].name); }).slice(0, 8);
      var toks = Object.keys(BY).filter(function (k) { return BY[k].kind === 'token' && has(k); }).sort(function (a, b) { return IMPACT[b].comps - IMPACT[a].comps; }).slice(0, 8);
      var opt = function (k) { return '<span class="cc-dd-option" role="option" data-dep="' + esc(k) + '" aria-selected="false"><span>' + esc(BY[k].name) + '</span></span>'; };
      var part = function (label, ks) { return ks.length ? '<span class="cc-dep-hits-head">' + label + '</span>' + ks.map(opt).join('') : ''; };
      hits.innerHTML = comps.length || toks.length ? part('Components', comps) + part('Tokens', toks) : searchEmptyHTML('token or component');
      hits.hidden = false;
    }
    map.addEventListener('scroll', lines, true);   // the map, and each column as it scrolls on its own
    var fromHash = function () { var i = location.hash.indexOf('?'); if (location.hash.indexOf('#dependencies') !== 0 || i < 0) return ''; var q = new URLSearchParams(location.hash.slice(i + 1)); return q.get('token') ? 't:' + q.get('token') : q.get('component') ? 'c:' + q.get('component') : q.get('focus') || ''; };
    var run = lazyDraw(sec, function () {
      var h = fromHash(); if (h && BY[h] && (!focus || focus.id !== h)) go(h, true); else if (!focus) go(TOP[0], true); else draw(); });
    DRAWERS.push(run); setTimeout(run, 0);   // after the page's script has run whole: the page's search, its mark borrowed, is drawn later
    window.addEventListener('hashchange', function () { var h = fromHash(); if (h && BY[h] && (!focus || focus.id !== h)) go(h, true); });
    // The columns fit the window from where they start, so only they scroll and never the page (the owner's, 3 December 2026).
    function fit() {
      if (sec.hidden || !body.offsetHeight) return;   // measured only where it shows
      var mb = map.getBoundingClientRect(), main = sec.closest('.cc-main') || document.body, below = (sec.getBoundingClientRect().bottom - mb.bottom) + (parseFloat(getComputedStyle(sec).marginBottom) || 0) + (parseFloat(getComputedStyle(main).paddingBottom) || 0), under = mb.bottom - body.getBoundingClientRect().bottom;   // the page's own room under the map (the window's height is the page's least, so the page's length says nothing), and the map's under its columns
      map.style.setProperty('--cc-dep-room', Math.max(240, window.innerHeight - (body.getBoundingClientRect().top + window.scrollY) - below - under) + 'px');
    }
    window.addEventListener('resize', fit); window.addEventListener('hashchange', function () { setTimeout(fit, 0); });
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); lines(); }).observe(map);
  })();
