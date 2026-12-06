  /* ── The Tokens page's Map: what each token reads and what reads it, as a map of nodes ──────────────────────────────
     A view of the Tokens page beside its table (the owner's, 6 December 2026: it was a Foundations page of its own, the
     owner's of 3 December). Every token in the first column, the one chosen pressed among them and kept in view; after
     it what changing it reaches (the tokens that point at it, however many steps away, then the components that use any
     of them). The List filter turns the first column to every component instead, a chosen one followed by the tokens bound to it. Nothing is
     chosen until someone picks: the map says so. Read from what the audit already keeps: each token's alias in each
     mode (allVars), the tokens each component's own rules use (components[].allTokens), and the components that use a
     token in the code or in Figma, as its panel's Used by reads them (usesOf), so the two never disagree. */
  (function () {
    var TKS = ALL_TOKENS.filter(function (t) { return t.figma || t.var; });
    if (!TKS.length || !tkMapHost) return;
    var BY = {}, BY_VAR = {};
    TKS.forEach(function (t) { var id = 't:' + (t.figma || t.var); BY[id] = { id: id, kind: 'token', name: t.figma || t.var, sub: t.var && t.figma ? t.var : '', v: t.var || '', reads: {}, readBy: {} }; if (t.var) BY_VAR[t.var] = BY[id]; });
    var TOKEN_IDS = Object.keys(BY);   // the first column's list of tokens, in the Tokens table's own order
    // A token points at another in each of its modes.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)];
      (t.aliases || []).forEach(function (a, i) {
        if (!a) return; var to = BY['t:' + a] || BY_VAR[a]; if (!to || to === me) return;
        (me.reads[to.id] = me.reads[to.id] || []).push((t.modes || [])[i] || '');
        to.readBy[me.id] = me.reads[to.id];
      });
    });
    // A component, with a page or only named by Figma (that one is shown and never opens: it has no page).
    var comp = function (name) { var id = 'c:' + name; return BY[id] || (BY[id] = { id: id, kind: 'component', name: name, sub: '', page: !!HAS_PAGE[name], reads: {}, readBy: {} }); };
    var bind = function (c, to, props) { if (!c.reads[to.id]) { c.reads[to.id] = props || []; to.readBy[c.id] = props || []; } };
    // A component reads the tokens its own rules use (the code's variables), and through them every token they point at.
    (DATA.components || []).forEach(function (c) {
      var n = comp(c.name); n.sub = c.role || '';
      (c.allTokens || []).forEach(function (u) { var to = (u.var && BY_VAR[u.var]) || (u.figma && BY['t:' + u.figma]); if (to) bind(n, to, u.props); });
    });
    // And every component the token's panel says uses it, in the code or in Figma (usesOf), each through the token it
    // names: what the panel counts the map always reaches.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)], u = usesOf(t.var, t.figma);
      (u.direct || []).forEach(function (cn) { bind(comp(cn), me); });
      (u.via || []).forEach(function (x) { var through = x.through && (BY_VAR[x.through] || BY['t:' + x.through]); bind(comp(x.name), through || me); });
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
    var IMPACT = {};   // how many components a token reaches, for the search's order
    TOKEN_IDS.forEach(function (k) { var n = 0; walk(BY[k], 'readBy', 12).forEach(function (l) { l.forEach(function (x) { if (x.kind === 'component') n++; }); }); IMPACT[k] = n; });

    // The first column's list of components, every one the map knows, by name.
    var COMP_IDS = Object.keys(BY).filter(function (k) { return BY[k].kind === 'component'; }).sort(function (a, b) { return BY[a].name.localeCompare(BY[b].name); });
    tkMapHost.linked = function (name) { var n = BY['t:' + name] || BY_VAR[name]; return !!n && (Object.keys(n.reads).length + Object.keys(n.readBy).length) > 0; };   // the map has something to draw for it
    tkMapHost.counts = function () { return { tokens: TOKEN_IDS.length, components: COMP_IDS.length }; };
    var listing = function () { return tkMapHost.list && tkMapHost.list() === 'components' ? 'component' : 'token'; };
    var sec = document.getElementById('tokens'), box = tkMapHost.box;
    box.innerHTML = '<div class="cc-dep">'
      + '<div class="cc-dep-map"><div class="cc-dep-heads"></div><div class="cc-dep-body"><svg class="cc-dep-lines" aria-hidden="true"></svg><div class="cc-dep-cols"></div></div></div>'
      + '</div>';
    box = box.querySelector('.cc-dep');
    var cols = box.querySelector('.cc-dep-cols'), svg = box.querySelector('.cc-dep-lines'), map = box.querySelector('.cc-dep-map'), heads = box.querySelector('.cc-dep-heads'), body = box.querySelector('.cc-dep-body');
    var focus = null, shown = function () { return tkMapHost.shown() || (typeof ALL !== 'undefined' && ALL); };
    // A node is a card of its own, the page's large button: its kind's mark, its name under the group it sits in, nothing
    // more (the owner's, 3 December 2026). Each mark as the Tokens table marks a token, never a colour, which changes
    // with the mode, and a component's as the menu marks one, all at one strength (the owner's, 6 December 2026).
    var markHTML = function (n) { return '<span class="cc-dep-kind" aria-hidden="true">' + (n.kind === 'component' ? navMark('component') : (window.CC_TK && window.CC_TK.mark ? window.CC_TK.mark(n.name) : '')) + '</span>'; };
    var wordsHTML = function (n) {
      var path = n.name.split('/'), last = n.kind === 'token' && path.length > 1 ? path.slice(1).join('/') : n.name, group = n.kind === 'token' ? (path.length > 1 ? path[0] : n.sub) : '';   // a component's name alone, its mark says what it is   // its name under its group: a path's last part alone (color) says too little
      return '<span class="cc-dep-words"><span class="cc-dep-name">' + esc(last) + '</span>' + (group ? '<span class="cc-dep-sub cc-dep-cut"><bdi>' + esc(group) + '</bdi></span>' : '') + '</span>';
    };
    // Pressed, a node opens what it is in the side panel, a token's as the Tokens table opens it, a component's page as
    // the Status page does. One in the first column's list that is not chosen takes the map instead. A component only in
    // Figma has no page and nothing to open, so it is no button.
    var nodeHTML = function (n, at, pick) {
      var title = esc(n.name + (n.sub ? ' · ' + n.sub : '') + (n.kind === 'component' && !n.page ? ' · only in Figma' : ''));
      if (n.kind === 'component' && !n.page && !pick) return '<div class="cc-dep-node"' + (pick ? '' : ' data-node="' + esc(n.id) + '"') + '><span class="cc-btn cc-btn--l cc-dep-go cc-dep-go--still" title="' + title + '">' + markHTML(n) + wordsHTML(n) + '</span></div>';
      return '<div class="cc-dep-node"' + (pick ? '' : ' data-node="' + esc(n.id) + '"') + '><button type="button" class="cc-btn cc-btn--l cc-dep-go" aria-pressed="' + (at ? 'true' : 'false') + '" ' + (pick ? 'data-dep' : 'data-dep-detail') + '="' + esc(n.id) + '" title="' + title + '">'
        + markHTML(n) + wordsHTML(n) + '<span class="cc-row-go cc-dep-arrow" aria-hidden="true">' + USERS_ARROW + '</span></button></div>';
    };
    // The heads are one row above the columns, a table's head with one line under it the page's whole width, and the
    // columns scroll under it, each on its own (the owner's, 3 December 2026).
    var headHTML = function (label, n) { return '<span class="cc-dep-col-head"><span class="cc-dep-col-label">' + esc(label) + '</span>' + (n == null ? '' : ' ' + countHTML(n)) + '</span>'; };
    var colHTML = function (list) { return '<div class="cc-dep-col">' + list.map(function (n) { return nodeHTML(n); }).join('') + '</div>'; };
    var flat = function (levels, kind) { var out = []; levels.forEach(function (l) { l.forEach(function (x) { if (x.kind === kind) out.push(x); }); }); return out; };
    var byName = function (a, b) { return a.name.localeCompare(b.name); };
    // The first column: every token, the chosen one pressed and stuck in view while the list scrolls past it (the owner's,
    // 6 December 2026); a component found by the search, alone.
    // The first column lists the kind the List filter chose (the owner's, 6 December 2026): every token, or every component.
    var firstCol = function (n) {
      var ids = listing() === 'component' ? COMP_IDS : TOKEN_IDS;
      return '<div class="cc-dep-col cc-dep-col--centre cc-dep-col--all">' + ids.map(function (k) { return k === (n && n.id) ? nodeHTML(BY[k], true) : nodeHTML(BY[k], false, true); }).join('') + '</div>';
    };
    var unlinked = function (say) { return '<div class="cc-dep-pick"><div class="cc-empty" role="status">' + emptyHTML('unlinked', say) + '</div></div>'; };
    var draw = function () {
      if (focus && focus.kind !== listing()) focus = null;   // the list turned to the other kind: nothing chosen in it yet
      var n = focus;
      if (!n) {
        // Nothing chosen yet: every token, and the rest of the map says what to do (the owner's, 6 December 2026).
        var comps0 = listing() === 'component';
        heads.innerHTML = comps0 ? headHTML('Component', COMP_IDS.length) : headHTML('Token', TOKEN_IDS.length);
        cols.innerHTML = firstCol(null) + '<div class="cc-dep-pick"><div class="cc-empty" role="status">' + emptyHTML(comps0 ? 'component' : 'pick', comps0 ? 'Select a component\nto see the tokens it uses.' : 'Select a token\nto see what it affects.') + '</div></div>';
      } else if (n.kind === 'token') {
        var down = walk(n, 'readBy', 12), al = flat(down, 'token'), cs = flat(down, 'component').sort(byName);
        heads.innerHTML = headHTML('Token', TOKEN_IDS.length) + (al.length ? headHTML('Alias token', al.length) : '') + (cs.length ? headHTML('Affected component', cs.length) : '');
        cols.innerHTML = firstCol(n) + (al.length ? colHTML(al) : '') + (cs.length ? colHTML(cs) : '') + (al.length || cs.length ? '' : unlinked('No alias tokens or components\nreference this variable.'));   // never a map with one column and nothing beside it (the owner's, 6 December 2026)
      } else {
        var own = Object.keys(n.reads).map(function (k) { return BY[k]; }).sort(byName);
        heads.innerHTML = headHTML('Component', COMP_IDS.length) + (own.length ? headHTML('Bound tokens', own.length) : '');
        cols.innerHTML = firstCol(n) + (own.length ? colHTML(own) : unlinked('No tokens are bound\nto this component.'));
      }
      finders();
      fit();
      var on = cols.querySelector('.cc-dep-col--all [aria-pressed="true"]'), c0 = on && on.closest('.cc-dep-col');
      if (on) c0.scrollTop = Math.max(0, on.parentNode.offsetTop - c0.offsetTop - c0.clientHeight / 2);   // the chosen token in the middle of its list
      lines();
    };
    // The lines: each node to each one it reads, drawn between the columns once they are laid out, over the columns'
    // scrollbars (the owner's, 6 December 2026). A token listed but not chosen has none.
    var lines = function () {
      if (!focus || !shown()) { svg.innerHTML = ''; return; }
      var mb = body.getBoundingClientRect(), at = {};
      // Each node where it shows: a node scrolled out of its column meets its line at the column's edge.
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node[data-node]:not([hidden])'), function (b) {   // a node a search hid takes its lines with it
        var r = b.getBoundingClientRect(), cr = b.closest('.cc-dep-col').getBoundingClientRect();
        at[b.getAttribute('data-node')] = { left: r.left, right: r.right, top: Math.min(Math.max(r.top, cr.top - r.height / 2), cr.bottom - r.height / 2), height: r.height };
      });
      var d = '', hot = '', f = focus.id;
      Object.keys(at).forEach(function (k) {
        Object.keys(BY[k].reads).forEach(function (to) {
          var a = at[to], b = at[k]; if (!a || !b || a.left === b.left) return; if (a.left > b.left) { var sw = a; a = b; b = sw; }   // drawn from the one on the left, whichever reads the other
          var x1 = a.right - mb.left, y1 = a.top + a.height / 2 - mb.top, x2 = b.left - mb.left, y2 = b.top + b.height / 2 - mb.top, mx = (x1 + x2) / 2;
          var p = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
          if (k === f || to === f) hot += p; else d += p;
        });
      });
      svg.innerHTML = '<path class="cc-dep-line" d="' + d + '"/><path class="cc-dep-line is-hot" d="' + hot + '"/>';
    };
    var pick = function (id) { focus = id && BY[id] ? BY[id] : null; };
    // A token chosen while components are listed (or the other way round) turns the list to its kind, so the chosen one is
    // always in the first column; the page draws the map again with its filter.
    var go = function (id) { pick(id); if (focus && focus.kind !== listing() && tkMapHost.setList) { tkMapHost.setList(focus.kind + 's'); return; } draw(); tkMapHost.link(); };   // its own address, beside the view (the owner's, 3 December 2026)
    // The search is the columns' own, as the Components list finds (the owner's, 3 December 2026): the first column's
    // finds any token or component to choose, the ones that reach the most first, and each other column's narrows its
    // own nodes.
    var finders = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.querySelectorAll('.cc-dep-col');
      Array.prototype.forEach.call(hs, function (h, i) {
        var col = cs[i];
        // The first column finds in its own list, a token or a component as the List filter says (the owner's, 6 December
        // 2026); Enter chooses the first one found.
        if (!i) { var kind0 = listing(); columnFind(h, 'Find a ' + kind0, { input: function (w) { narrow(col, w, kind0 + 's'); }, enter: function () { var f = col.querySelector('.cc-dep-node:not([hidden]) [data-dep]'); if (f) f.click(); } }); return; }
        var say = h.querySelector('.cc-dep-col-label').textContent.toLowerCase();
        columnFind(h, 'Find in ' + say, { input: function (w) { narrow(col, w, say); } });
      });
    };
    // A column narrowed to the nodes whose name holds what was typed; nothing found says so, as the Components list does
    // (the owner's, 3 December 2026).
    var narrow = function (col, w, say) {
      var n = 0;
      Array.prototype.forEach.call(col.querySelectorAll('.cc-dep-node'), function (x) { var b = x.querySelector('[data-dep], [data-dep-detail]'), k = BY[x.getAttribute('data-node') || (b && (b.getAttribute('data-dep') || b.getAttribute('data-dep-detail')))]; x.hidden = !!w && !!k && (k.name + ' ' + k.sub).toLowerCase().indexOf(w) < 0; if (!x.hidden) n++; });
      var none = col.querySelector('.cc-dep-none'); if (!none) { none = document.createElement('div'); none.className = 'cc-dep-none'; col.appendChild(none); }
      none.innerHTML = n ? '' : searchEmptyHTML(say); none.hidden = !!n;
      lines();
    };
    box.addEventListener('click', function (e) {
      var d = e.target.closest('[data-dep-detail]'); if (d) { var x = BY[d.getAttribute('data-dep-detail')]; if (x.kind === 'token') openTokenPanel(x.name, d); else openComponentPanel(x.name, '#' + cid(x.name), null, null, d); return; }
      var b = e.target.closest('[data-dep]'); if (b) { go(b.getAttribute('data-dep')); }
    });
    map.addEventListener('scroll', lines, true);   // the map, and each column as it scrolls on its own
    // The columns fit the window from where they start, so only they scroll and never the page (the owner's, 3 December 2026).
    function fit() {
      if (!shown() || !body.offsetHeight) return;   // measured only where it shows
      var mb = map.getBoundingClientRect(), main = sec.closest('.cc-main') || document.body, below = (sec.getBoundingClientRect().bottom - mb.bottom) + (parseFloat(getComputedStyle(sec).marginBottom) || 0) + (parseFloat(getComputedStyle(main).paddingBottom) || 0), under = mb.bottom - body.getBoundingClientRect().bottom;   // the page's own room under the map, and the map's under its columns
      map.style.setProperty('--cc-dep-room', Math.max(240, window.innerHeight - (body.getBoundingClientRect().top + window.scrollY) - below - under) + 'px');
    }
    window.addEventListener('resize', function () { fit(); lines(); });
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); lines(); }).observe(map);
    // The Tokens page drives it: it draws when its view is the map, and hands it the pick from the address it opened on.
    tkMapHost.pick = pick;
    tkMapHost.draw = draw;
    tkMapHost.key = function () { return !focus ? '' : (focus.kind === 'token' ? 'token=' + encodeURIComponent(focus.name).replace(/%2F/g, '/') : 'component=' + encodeURIComponent(focus.name)); };
    tkMapHost.ready();
  })();
