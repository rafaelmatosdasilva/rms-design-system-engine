  // ── A map of nodes: columns of cards joined by lines, what a change runs through from left to right ─────────────────
  // The one drawing both maps of the page use: the Tokens page's (12-dependencies.js) and the components' (12-c), on the
  // Components page and in a component's Dependencies. It draws and moves. What the nodes are, which columns they fall in
  // and what a press chooses is each map's own.
  //
  //   o.by        the nodes by id: { id, kind, name, reads: { id: … }, readBy: { id: … } }
  //   o.focus()   the node chosen, or null · o.shown() whether the map is on the page now
  //   o.words(n)  what its column's search finds it by
  //   o.find(i, label)   what a column's search says, and (the first) whether Enter chooses what it found
  //   o.path(reader, read, a, b, cols, at)   a line led its own way: its path, '' for none, null for the usual one
  //   o.onLight(on, lit)      once a node is lit, or let go
  //   o.room()    the height its columns take (the page's window, or what they hold)
  // ── Everything a node leads to one way, nearest first. ──
  function mapWalk(by, start, dir, depth) {
    var levels = [], seen = {}; seen[start.id] = 1; var now = [start];
    for (var d = 0; d < (depth || 99) && now.length; d++) {
      var next = [];
      now.forEach(function (n) { Object.keys(n[dir]).forEach(function (k) { if (seen[k]) return; seen[k] = 1; next.push(by[k]); }); });
      if (next.length) levels.push(next); now = next;
    }
    return levels;
  }
  function mapFlat(levels, kind) { var out = []; levels.forEach(function (l) { l.forEach(function (x) { if (x.kind === kind) out.push(x); }); }); return out; }
  // Each kind's mark, as the menu marks it, all at one strength (the owner's, 6 December 2026).
  function mapMark(kind) { return kind === 'product' ? '<svg class="cc-nav-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5.75"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r="0.6"/></svg>' : navMark(kind === 'template' ? 'templates' : kind === 'prototype' ? 'showroom' : 'component'); }   // the product's: the Adoption area's target
  // The heads are one row above the columns, a table's head with one line under it the page's whole width, and the
  // columns scroll under it, each on its own (the owner's, 3 December 2026).
  function mapHead(label, n) {
    if (n === 0) return '<span class="cc-dep-col-head" aria-hidden="true"></span>';   // an empty column: no head, no lines, its room kept (the owner's, 6 December 2026)
    return '<span class="cc-dep-col-head"><span class="cc-dep-col-label">' + esc(label) + '</span>' + (n == null ? '' : ' ' + countHTML(n)) + '</span>';
  }
  // A node is a card of its own, the page's large button, and its actions beside it, shown only once it is chosen or lit
  // (the owner's, 8 December 2026). how: 'at' the one chosen (pressed again it lets go), 'pick' one of the first column's
  // list, else one that lights what it is linked to.
  function mapNode(n, how, o) {
    var act = how === 'at' ? 'data-dep-off' : how === 'pick' ? 'data-dep' : 'data-dep-lit';
    return '<div class="cc-dep-node' + (o.cls ? ' ' + o.cls : '') + (how === 'at' ? ' is-at' : '') + '"' + (o.acts ? ' style="--cc-acts: ' + (o.nActs || 1) + '"' : '') + (how === 'pick' ? '' : ' data-node="' + esc(n.id) + '"') + '><button type="button" class="cc-btn cc-btn--l cc-dep-go" aria-pressed="' + (how === 'at' ? 'true' : 'false') + '" ' + act + '="' + esc(n.id) + '" title="' + (how === 'at' ? 'Deselect ' : how === 'pick' ? '' : 'Show what is linked to ') + esc(o.title || n.name) + '">'
      + '<span class="cc-dep-kind" aria-hidden="true">' + (o.mark || mapMark(n.kind)) + '</span>' + o.words + (o.tag || '') + '</button>' + (o.acts || '') + '</div>';
  }
  function mapEmpty(mark, say, span) { return '<div class="cc-dep-pick" style="flex-grow: ' + (span || 2) + '"><div class="cc-empty" role="status">' + emptyHTML(mark, say) + '</div></div>'; }

  function nodeMap(host, o) {
    host.innerHTML = '<div class="cc-dep' + (o.cls ? ' ' + o.cls : '') + '">'
      + '<div class="cc-dep-map"><div class="cc-dep-heads"></div><div class="cc-dep-body"><svg class="cc-dep-lines" aria-hidden="true"></svg><div class="cc-dep-cols"></div></div></div>'
      + '</div>';
    var box = host.querySelector('.cc-dep'), cols = box.querySelector('.cc-dep-cols'), svg = box.querySelector('.cc-dep-lines'), map = box.querySelector('.cc-dep-map'), heads = box.querySelector('.cc-dep-heads'), body = box.querySelector('.cc-dep-body');
    var BY = o.by, lit = null, M = { box: box, map: map, cols: cols, body: body };
    // What a node pressed in the map lights: itself and every node linked to it either way, as far as the map shows.
    var linkedTo = function (id) { var on = {}; on[id] = 1; ['reads', 'readBy'].forEach(function (dir) { mapWalk(BY, BY[id], dir).forEach(function (l) { l.forEach(function (x) { on[x.id] = 1; }); }); }); return on; };
    // The lines: each node to each one it reads, drawn between the columns once they are laid out, over the columns'
    // scrollbars (the owner's, 6 December 2026). One listed but not chosen has none.
    var lines = function () {
      var focus = o.focus();
      if (!focus || !o.shown()) { svg.innerHTML = ''; return; }
      var mb = body.getBoundingClientRect(), at = {};
      // Each node where it shows: a node scrolled out of its column meets its line at the column's edge. One that two
      // columns hold (two components that hold each other) is joined where it stands nearest.
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node[data-node]:not([hidden])'), function (b) {   // a node a search hid takes its lines with it
        var r = b.getBoundingClientRect(), cr = b.closest('.cc-dep-col').getBoundingClientRect(), k = b.getAttribute('data-node');
        (at[k] = at[k] || []).push({ left: r.left, right: r.right, top: Math.min(Math.max(r.top, cr.top - r.height / 2), cr.bottom - r.height / 2), height: r.height });
      });
      var near = function (as, bs) { var best = null, by = Infinity; as.forEach(function (a) { bs.forEach(function (b) { var d = Math.abs(a.left - b.left) + (a.left > b.left ? 1 : 0); if (d < by) { by = d; best = [a, b]; } }); }); return best; };
      var d = { dim: '', hot: '' }, f = focus.id, on = lit && linkedTo(lit);
      Object.keys(at).forEach(function (k) {
        Object.keys(BY[k].reads).forEach(function (to) {
          if (!at[to] || !at[k]) return;
          var pair = near(at[to], at[k]), a = pair[0], b = pair[1], p;
          var led = o.path ? o.path(k, to, a, b, cols, mb) : null;
          if (led != null) p = led;
          else if (a.left === b.left) {   // one pointing at another in its own column: an arc on the column's left edge, so the chain never breaks (the owner's, 6 December 2026)
            var ex = a.left - mb.left, ya = a.top + a.height / 2 - mb.top, yb = b.top + b.height / 2 - mb.top, bow = Math.min(28, 8 + Math.abs(yb - ya) / 8);
            p = 'M' + ex.toFixed(1) + ' ' + ya.toFixed(1) + 'C' + (ex - bow).toFixed(1) + ' ' + ya.toFixed(1) + ' ' + (ex - bow).toFixed(1) + ' ' + yb.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + yb.toFixed(1);
          } else {
            if (a.left > b.left) { var sw = a; a = b; b = sw; }   // drawn from the one on the left, whichever reads the other
            var x1 = a.right - mb.left, y1 = a.top + a.height / 2 - mb.top, x2 = b.left - mb.left, y2 = b.top + b.height / 2 - mb.top, mx = (x1 + x2) / 2;
            p = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
          }
          var hot = on ? (on[k] || k === f) && (on[to] || to === f) : k === f || to === f;   // chosen, only its own lines marked; a pressed node lights its whole path (the owner's, 6 December 2026)
          d[hot ? 'hot' : 'dim'] += p;
        });
      });
      // Over the chosen path, short dashes drift from left to right: a change flowing to what it reaches (the owner's, 6
      // December 2026). Every path is drawn from its left end, so the drift runs that way.
      svg.innerHTML = '<path class="cc-dep-line" d="' + d.dim + '"/><path class="cc-dep-line is-hot" d="' + d.hot + '"/><path class="cc-dep-flow" d="' + d.hot + '"/>';
    };
    var light = function (id) {
      var focus = o.focus(); lit = id && BY[id] ? id : null; var on = lit && linkedTo(lit);
      map.classList.toggle('is-lighting', !!lit);
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node[data-node]'), function (x) { var k = x.getAttribute('data-node'); x.classList.toggle('is-lit', !!lit && (!!on[k] || k === focus.id)); var b = x.querySelector('[data-dep-lit]'); if (b) b.setAttribute('aria-pressed', k === lit ? 'true' : 'false'); });
      if (o.onLight) o.onLight(on, lit);
      stack(); lines();
    };
    // Every lit node stays in view in its column, one under another at the top and the bottom as the column scrolls; where
    // there is not room for all of them, the first ones from the top let go, one by one, for the rest to fit (the
    // owner's, 6 December 2026).
    var stack = function () {
      Array.prototype.forEach.call(cols.children, function (col) {
        if (!col.classList.contains('cc-dep-col') || col.classList.contains('cc-dep-col--all')) return;
        var ns = Array.prototype.slice.call(col.querySelectorAll(':scope > .cc-dep-node'));
        ns.forEach(function (x) { x.style.position = ''; x.style.top = ''; x.style.bottom = ''; });
        if (!lit) return;
        var on = ns.filter(function (x) { return x.classList.contains('is-lit'); }), line = parseFloat(getComputedStyle(col.querySelector('.cc-dep-go') || col).borderTopWidth) || 1;
        var hs = on.map(function (x) { return x.offsetHeight - line; }), room = col.clientHeight - line * 2, s0 = 0, sum = hs.reduce(function (a, h) { return a + h; }, 0);
        while (s0 < on.length && sum > room) { sum -= hs[s0]; s0++; }
        on.forEach(function (x, i) {
          if (i < s0) { x.style.position = 'relative'; return; }   // let go: no room left for it
          var above = 0, below = 0; for (var j = s0; j < i; j++) above += hs[j]; for (var k = i + 1; k < on.length; k++) below += hs[k];
          x.style.top = above + 'px'; x.style.bottom = below + 'px';   // under the heads' line by the column's own top padding (a line: 08-foundations.css), where its first node already sits, so lighting it does not move it
        });
      });
    };
    // The search is the columns' own, as the Components list finds (the owner's, 3 December 2026): the first column's
    // finds one to choose, and each other column's narrows its own nodes. A press on a node the search found keeps the
    // search, so the node is there to be chosen (the owner's, 10 December 2026: it emptied on the press and the node went
    // before the click).
    var inCol = function (col) { return function (t) { return col.contains(t); }; };
    var finders = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.querySelectorAll('.cc-dep-col');
      Array.prototype.forEach.call(hs, function (h, i) {
        var col = cs[i], label = h.querySelector('.cc-dep-col-label'); if (!col || !label || !col.querySelector('.cc-dep-node')) return;   // a column with nothing in it has nothing to find
        var ask = o.find(i, label.textContent.toLowerCase()); if (!ask) return;
        columnFind(h, ask.say, { input: function (w) { narrow(col, w, ask.what); }, keep: inCol(col), enter: ask.choose ? function () { var f = col.querySelector('.cc-dep-node:not([hidden]) [data-dep]'); if (f) f.click(); } : undefined });
      });
    };
    // A column narrowed to the nodes whose name holds what was typed; nothing found says so, as the Components list does
    // (the owner's, 3 December 2026).
    var narrow = function (col, w, say) {
      var n = 0;
      Array.prototype.forEach.call(col.querySelectorAll('.cc-dep-node'), function (x) { var b = x.querySelector('[data-dep]'), k = BY[x.getAttribute('data-node') || (b && b.getAttribute('data-dep'))]; x.hidden = !!w && !!k && !findsIn(o.words(k), w); if (!x.hidden) n++; });
      var none = col.querySelector('.cc-dep-none'); if (!none) { none = document.createElement('div'); none.className = 'cc-dep-none'; col.appendChild(none); }
      none.innerHTML = n ? '' : searchEmptyHTML(say); none.hidden = !!n;
      lines();
    };
    // Each head as wide as the column under it, so it starts where its nodes start (the owner's, 6 December 2026).
    var alignHeads = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.children;
      Array.prototype.forEach.call(cs, function (c) { if (!c.classList.contains('cc-dep-col')) return; var st = getComputedStyle(c); c.style.setProperty('--cc-dep-node-w', (c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)) + 'px'); });   // the column's right line on its nodes' right edge, not past its scrollbar's room
      Array.prototype.forEach.call(hs, function (h, i) { var c = cs[i], col = c && c.classList.contains('cc-dep-col'); if (col && hs.length === cs.length) { h.style.flex = 'none'; h.style.width = c.getBoundingClientRect().width + 'px'; } else { h.style.flex = ''; h.style.width = ''; } if (col) h.style.setProperty('--cc-dep-node-w', c.style.getPropertyValue('--cc-dep-node-w')); else h.style.removeProperty('--cc-dep-node-w'); });   // its search as wide as the nodes under it, not their scrollbar too, chosen or not
    };
    // The page scrolls first, then each column (the owner's, 27 December 2026): with the title and the filters stuck, as
    // on every page, the heads and their columns fill the window under them.
    var fit = function () {
      if (!o.shown() || !body.offsetHeight) return;   // measured only where it shows
      map.style.setProperty('--cc-dep-room', Math.round(o.room(M)) + 'px');
      pageFirst();
    };
    // A wheel or a trackpad down over a column moves the page until its foot, and what is left of it the column; up, the
    // browser's own way: the column to its top, then the page. A finger has no wheel: the columns hold still until then
    // (is-page-first, 08-foundations.css).
    var pageLeft = function () { var e = document.scrollingElement; return e.scrollHeight - e.clientHeight - e.scrollTop; };
    var pageFirst = function () { map.classList.toggle('is-page-first', !o.within && o.shown() && pageLeft() > 1); };
    if (!o.within) {
      window.addEventListener('scroll', pageFirst, { passive: true });
      cols.addEventListener('wheel', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.deltaY <= 0 || Math.abs(e.deltaX) > e.deltaY) return;
        var left = pageLeft(); if (left <= 1) return;
        var by = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY, col = e.target.closest('.cc-dep-col');
        e.preventDefault(); window.scrollBy({ top: Math.min(by, left), behavior: 'instant' });
        if (by > left && col) col.scrollTop += by - left;
      }, { passive: false });
    }
    map.addEventListener('scroll', lines, true);   // the map, and each column as it scrolls on its own
    window.addEventListener('resize', function () { if (!o.shown()) return; fit(); alignHeads(); stack(); lines(); });
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); alignHeads(); lines(); }).observe(map);
    box.addEventListener('click', function (e) {
      var l = e.target.closest('[data-dep-lit]'); if (!l) return;
      var id = l.getAttribute('data-dep-lit'); light(lit === id ? null : id);   // pressed again, the whole map back
    });
    // Drawn: its heads, its columns. The list stays where it was: choosing never scrolls it (the owner's, 6 December
    // 2026). centre: one brought here from elsewhere (the panel, a link, the search), in the middle of its list.
    M.draw = function (headsHTML, colsHTML, n, centre) {
      var c00 = cols.querySelector('.cc-dep-col--all'), kept = c00 ? c00.scrollTop : 0;
      heads.innerHTML = headsHTML; cols.innerHTML = colsHTML;
      box.style.setProperty('--dep-n', n);   // each column's width from how many there are, never from what is in them: choosing does not move them (the owner's, 6 December 2026)
      finders(); fit();
      var c0 = cols.querySelector('.cc-dep-col--all'), on0 = centre && c0 && c0.querySelector('[aria-pressed="true"]');
      if (c0 && on0) {   // a sticky node reports where it sticks, so it is measured unstuck
        var row = on0.parentNode; row.style.position = 'static';
        var at = row.getBoundingClientRect().top - c0.getBoundingClientRect().top + c0.scrollTop;
        row.style.position = '';
        c0.scrollTop = Math.max(0, at - c0.clientHeight / 2 + row.offsetHeight / 2);
      } else if (c0) c0.scrollTop = kept;
      alignHeads();
      if (lit && o.focus()) light(lit); else { lit = null; map.classList.remove('is-lighting'); lines(); }
    };
    M.from = function (by) { BY = by; lit = null; };   // the same nodes under another reading of their links
    M.light = light; M.lit = function () { return lit; }; M.unlight = function () { lit = null; }; M.fit = fit; M.lines = lines;
    M.again = function () { fit(); alignHeads(); stack(); lines(); };   // shown again, or laid out anew
    return M;
  }
  // The room a map's columns have on a page of their own: the window under the page's title and its filters, both stuck.
  function mapPageRoom(M, sec, bar) {
    var mb = M.map.getBoundingClientRect(), main = sec.closest('.cc-main') || document.body, below = (sec.getBoundingClientRect().bottom - mb.bottom) + (parseFloat(getComputedStyle(sec).marginBottom) || 0) + (parseFloat(getComputedStyle(main).paddingBottom) || 0), under = mb.bottom - M.body.getBoundingClientRect().bottom;   // the page's own room under the map, and the map's under its columns
    var stuck = [sec.querySelector(':scope > h2'), bar].reduce(function (n, x) { return n + (x && getComputedStyle(x).position === 'sticky' ? x.offsetHeight - 1 : 0); }, 0);   // the title and the filters under it, each one pixel over the next
    return Math.max(240, window.innerHeight - stuck - (M.body.getBoundingClientRect().top - mb.top) - below - under);
  }
