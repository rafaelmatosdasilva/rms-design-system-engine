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
    TKS.forEach(function (t) { var id = 't:' + (t.figma || t.var); BY[id] = { id: id, kind: 'token', name: t.figma || t.var, sub: t.var && t.figma ? t.var : '', v: t.var || '', reads: {}, readBy: {}, how: {} }; if (t.var) BY_VAR[t.var] = BY[id]; });
    var TOKEN_IDS = Object.keys(BY);   // the first column's list of tokens, in the Tokens table's own order
    // A token points at another in each of its modes.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)];
      (t.aliases || []).forEach(function (a, i) {
        if (!a) return; var to = BY['t:' + a] || BY_VAR[a], val = (t.values || [])[i];
        // A token of another Figma file (a library of raw colours): Figma still gave its value, so it is there. A node of
        // its own, named as Figma names it, with no row in the Tokens table to open. Only one with no value leads nowhere.
        if (!to && val != null && val !== '' && String(val) !== String(a)) to = BY['t:' + a] = { id: 't:' + a, kind: 'token', name: a, sub: '', v: '', outside: true, reads: {}, readBy: {}, how: {} };
        if (!to) { me.broken = a; return; } if (to === me) return;
        (me.reads[to.id] = me.reads[to.id] || []).push((t.modes || [])[i] || '');
        to.readBy[me.id] = me.reads[to.id];
      });
    });
    // A component, with a page or only named by Figma (that one is shown and never opens: it has no page).
    var comp = function (name) { var id = 'c:' + name; return BY[id] || (BY[id] = { id: id, kind: 'component', name: name, sub: '', page: !!HAS_PAGE[name], reads: {}, readBy: {}, how: {} }); };
    // Each link says where it is made: bound in the code, or only in Figma (the code's wins when both say so).
    var bind = function (c, to, props, how) { if (!c.reads[to.id]) { c.reads[to.id] = props || []; to.readBy[c.id] = props || []; c.how[to.id] = how; } else if (how === 'code') c.how[to.id] = how; };
    // A component reads the tokens its own rules use (the code's variables), and through them every token they point at.
    (DATA.components || []).forEach(function (c) {
      var n = comp(c.name); n.sub = c.role || '';
      (c.allTokens || []).forEach(function (u) { var to = (u.var && BY_VAR[u.var]) || (u.figma && BY['t:' + u.figma]); if (to) bind(n, to, u.props, 'code'); });
    });
    // And every component the token's panel says uses it, in the code or in Figma, each through the token it names: what
    // the panel counts (usesOf) the map always reaches, the code's first so a link both name is drawn as the code's.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)], u = (t.var && USES[t.var]) || {}, f = USES_F[String(t.figma || '').replace(/\/colou?r$/i, '')] || [];
      (u.direct || []).forEach(function (cn) { bind(comp(cn), me, null, 'code'); });
      (u.via || []).forEach(function (x) { var through = x.through && (BY_VAR[x.through] || BY['t:' + x.through]); bind(comp(x.name), through || me, null, 'code'); });
      f.forEach(function (cn) { if (!(u.via || []).some(function (x) { return x.name === cn; })) bind(comp(cn), me, null, 'figma'); });
    });
    // An alias that comes back to where it started leads nowhere too.
    TKS.forEach(function (t) {
      var me = BY['t:' + (t.figma || t.var)], seen = {}, now = me;
      while (now) { var to = Object.keys(now.reads).filter(function (k) { return BY[k].kind === 'token'; })[0]; if (!to) break; if (to === me.id || seen[to]) { me.loop = BY[to].name; break; } seen[to] = 1; now = BY[to]; }
    });
    // The products each component is used in, and in how many places (the audit's own count).
    var USE = {};
    (DATA.components || []).forEach(function (c) { USE[c.name] = (c.usage || []).map(function (u) { return { name: u.name, places: +u.places || 0, figma: !!u.figmaOnly, unread: !!u.codeUnread }; }); });
    // Each product a node too, after the components that it uses (the owner's, 6 December 2026): it reads them.
    (DATA.components || []).forEach(function (c) { (c.usage || []).forEach(function (u) { var id = 'p:' + u.name, p = BY[id] || (BY[id] = { id: id, kind: 'product', name: u.name, sub: '', href: u.href || '', reads: {}, readBy: {}, how: {} }), cn = BY['c:' + c.name]; if (cn) { p.reads[cn.id] = []; cn.readBy[id] = []; } }); });
    var HAS_PRODUCTS = Object.keys(BY).some(function (k) { return BY[k].kind === 'product'; });   // a system with no products named: no column for them
    var places = function (n) { return (USE[n.name] || []).reduce(function (a, u) { return a + u.places; }, 0); };
    var products = function (list) { var p = {}; list.forEach(function (c) { (USE[c.name] || []).forEach(function (u) { p[u.name] = (p[u.name] || 0) + u.places; }); }); return p; };
    // The products whose screens use these components in Figma with no place in their code to count: their node says why,
    // never 0 (the owner's, 7 December 2026: "connected, but the counter is zero"). Either its code was read and builds
    // them by hand (In Figma only), or this build could not read its code (Code not read).
    var inFigma = function (list) { var p = {}; list.forEach(function (c) { (USE[c.name] || []).forEach(function (u) { if (u.figma) p[u.name] = 'hand'; else if (u.unread && !p[u.name]) p[u.name] = 'unread'; }); }); return p; };
    var placesHTML = function (k, counts, fig) {
      if (counts[k] > 0 || !fig[k]) return countHTML(counts[k] || 0);
      return fig[k] === 'unread' ? '<span class="cc-dep-tag" title="Its screens use these components in Figma. This build could not read its code, so where they are in it is not known">Code not read</span>'
        : '<span class="cc-dep-tag" title="Its screens use these components in Figma, but its code builds them by hand, so there is no place in it to count">In Figma only</span>';
    };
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
    // Each token's impact, after the score of an impact plugin for Figma: the alias tokens that point at it, however far, six each; the
    // components that use it or any of them, four each; and the products those are used in, eight each, for a change
    // reaches people only there. No weight for where it sits in its chain: a primitive many tokens point at reaches all of
    // them, so it scores them all (the owner's, 6 December 2026). The lists sort by it; no label over the map shows it.
    var SCORE = {}, COMP_SCORE;
    TOKEN_IDS.forEach(function (k) {
      var deps = 0, cs0 = []; walk(BY[k], 'readBy', 12).forEach(function (l) { l.forEach(function (x) { if (x.kind === 'token') deps++; else if (x.kind === 'component') cs0.push(x); }); });
      var prods = Object.keys(products(cs0)).length;
      SCORE[k] = deps * 6 + cs0.length * 4 + prods * 8;
    });
    // A component's: the products it is used in, eight each, and each place it is used in them, one; with no products
    // named, none (and the list stays in name order).
    COMP_SCORE = function (k) { var u = USE[BY[k].name] || []; return u.length * 8 + places(BY[k]); };

    // The first column's list of components, every one the map knows, by name.
    var COMP_IDS = Object.keys(BY).filter(function (k) { return BY[k].kind === 'component'; }).sort(function (a, b) { return BY[a].name.localeCompare(BY[b].name); });
    tkMapHost.linked = function (name) { var n = BY['t:' + name] || BY_VAR[name]; return !!n && (Object.keys(n.reads).length + Object.keys(n.readBy).length) > 0; };   // the map has something to draw for it
    tkMapHost.counts = function () { return { tokens: TOKEN_IDS.length, components: COMP_IDS.length }; };
    var listing = function () { return tkMapHost.list && tkMapHost.list() === 'components' ? 'component' : 'token'; };
    var sec = document.getElementById('tokens'), box = tkMapHost.box;
    box.innerHTML = '<div class="cc-dep">'
      + '<div class="cc-dep-map"><div class="cc-dep-reach" hidden></div><div class="cc-dep-heads"></div><div class="cc-dep-body"><svg class="cc-dep-lines" aria-hidden="true"></svg><div class="cc-dep-cols"></div></div></div>'
      + '</div>';
    box = box.querySelector('.cc-dep');
    var cols = box.querySelector('.cc-dep-cols'), svg = box.querySelector('.cc-dep-lines'), map = box.querySelector('.cc-dep-map'), heads = box.querySelector('.cc-dep-heads'), body = box.querySelector('.cc-dep-body'), reach = box.querySelector('.cc-dep-reach');
    var focus = null, shown = function () { return tkMapHost.shown() || (typeof ALL !== 'undefined' && ALL); };
    // A node is a card of its own, the page's large button: its kind's mark, its name under the group it sits in, nothing
    // more (the owner's, 3 December 2026). Each mark as the Tokens table marks a token, never a colour, which changes
    // with the mode, and a component's as the menu marks one, all at one strength (the owner's, 6 December 2026).
    var PRODUCT_MARK = '<svg class="cc-nav-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5.75"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r="0.6"/></svg>';   // the Adoption area's target
    var markHTML = function (n) { return '<span class="cc-dep-kind" aria-hidden="true">' + (n.kind === 'product' ? PRODUCT_MARK : n.kind === 'component' ? navMark('component') : (window.CC_TK && window.CC_TK.mark ? window.CC_TK.mark(n.name) : '')) + '</span>'; };
    // A token by the name the table leads with, its code name whole (--badge-label-neutral-color), cut from its start
    // when long, so its own last words stay; the Figma path is in its title (the owner's, 6 December 2026).
    var codeName = function (n) {
      if (n.kind !== 'token') return n.name;
      if (n.outside) return n.name;   // Figma's name: this system's code has none for it
      if (n.v && window.CC_TK && CC_TK.name) { var c = CC_TK.name(n.v); if (c && c !== n.v) return c; }
      return n.name.indexOf('/') < 0 ? n.name : '--' + n.name.split('/').map(function (p) { return String(p).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-');
    };
    var wordsHTML = function (n) {   // as the table names it: the code name, the Figma path under it, its group dimmed (the owner's, 6 December 2026)
      if (n.kind !== 'token') return '<span class="cc-dep-words"><span class="cc-dep-name">' + esc(n.name) + '</span></span>';
      var code = codeName(n), fig = n.name !== code && n.name.indexOf('/') >= 0 ? n.name : '', off = unused(n) ? ' · nothing reads it' : '';
      return '<span class="cc-dep-words cc-tk-names"><span class="cc-tk-export cc-trunc-start"><bdi>' + esc(code) + '</bdi></span>'
        + (fig || off ? '<span class="cc-tk-figma cc-trunc-start"><bdi>' + esc(fig).replace(/^(.*\/)/, '<span class="cc-tk-figma-g">$1</span>') + off + '</bdi></span>' : '') + '</span>';
    };
    // What a node says of itself besides its name: a component's places in the products, or that none uses it; a token
    // nothing reads; an alias that leads nowhere, to a token that is not there or back to itself.
    var NOW = {}, NOW_FIGMA = {};   // the places each product uses the chosen token's components in, and those that use them in Figma only
    var unused = function (n) { if (n.kind === 'product') return false; return n.kind === 'component' ? !(USE[n.name] || []).length : !Object.keys(n.readBy).length; };
    var tagHTML = function (n) {
      if (n.kind === 'token' && (n.broken || n.loop)) return '<span class="cc-dep-tag is-bad" title="' + esc(n.broken ? 'Points at ' + n.broken + ', which is not there' : 'Comes back to ' + n.loop) + '">Leads nowhere</span>';
      if (n.outside) return '<span class="cc-dep-tag" title="In another Figma file, which this one reads its value from">From a library</span>';
      if (n.kind === 'product') return '<span class="cc-dep-places" title="Places these components are used in it">' + placesHTML(n.name, NOW, NOW_FIGMA) + '</span>';
      return '';
    };
    // Pressed, a node opens what it is in the side panel, a token's as the Tokens table opens it, a component's page as
    // the Status page does. One in the first column's list that is not chosen takes the map instead. A component only in
    // Figma has no page and nothing to open, so it is no button.
    // A node is two buttons side by side (the owner's, 6 December 2026). The node itself: in the first column's list it
    // chooses, chosen it lets go, and anywhere else it lights what it is linked to, the rest of the map dimmed. Its arrow
    // opens what it is in the side panel, a token's as the Tokens table opens it, a component's page as the Status page
    // does; a product, or a component only in Figma, has nothing to open and no arrow.
    var nodeHTML = function (n, at, pick) {
      var title = esc((n.kind === 'token' ? codeName(n) + ' · ' + n.name : n.name) + (n.kind === 'component' && !n.page ? ' · only in Figma' : ''));
      var opens = (n.kind === 'token' && !n.outside) || (n.kind === 'component' && n.page);
      var act = at ? 'data-dep-off' : pick ? 'data-dep' : 'data-dep-lit';
      // Its actions, the page's cell actions, shown only once it is chosen or lit (the owner's, 8 December 2026: pressing a
      // node selects it, and what it can do comes with the selection, never before): a token's editor, a pencil, when it
      // has components to try a value on, then what it is, an arrow. One in the first column's list not chosen has none.
      var edit = opens && !pick && n.kind === 'token' && canEdit(n);
      var acts = opens && !pick ? cellActsHTML((edit ? [{ icon: EDIT_SVG, label: 'Edit the value of ' + n.name, title: 'Edit value', attrs: ' data-dep-edit="' + esc(n.id) + '" aria-haspopup="dialog"' }] : []).concat([{ icon: USERS_ARROW, label: 'Open the details of ' + n.name, title: 'Details', attrs: ' data-dep-detail="' + esc(n.id) + '"' }])) : '';
      return '<div class="cc-dep-node' + (n.kind === 'token' && unused(n) ? ' is-unused' : '') + (at ? ' is-at' : '') + '"' + (acts ? ' style="--cc-acts: ' + (edit ? 2 : 1) + '"' : '') + (pick ? '' : ' data-node="' + esc(n.id) + '"') + '><button type="button" class="cc-btn cc-btn--l cc-dep-go" aria-pressed="' + (at ? 'true' : 'false') + '" ' + act + '="' + esc(n.id) + '" title="' + (at ? 'Deselect ' : pick ? '' : 'Show what is linked to ') + title + '">'
        + markHTML(n) + wordsHTML(n) + tagHTML(n) + '</button>'   // no mark of its own: pressed again it lets go, as every node does (the owner's, 6 December 2026)
        + acts + '</div>';
    };
    // The heads are one row above the columns, a table's head with one line under it the page's whole width, and the
    // columns scroll under it, each on its own (the owner's, 3 December 2026).
    var headHTML = function (label, n) { if (n === 0) return '<span class="cc-dep-col-head" aria-hidden="true"></span>';   // an empty column: no head, no lines, its room kept (the owner's, 6 December 2026)
      return '<span class="cc-dep-col-head"><span class="cc-dep-col-label">' + esc(label) + '</span>' + (n == null ? '' : ' ' + countHTML(n)) + '</span>'; };
    var colHTML = function (list, none) { return '<div class="cc-dep-col">' + list.map(function (n) { return nodeHTML(n); }).join('') + '</div>'; };   // an empty column keeps its place, its head says 0 (the owner's, 6 December 2026)
    var flat = function (levels, kind) { var out = []; levels.forEach(function (l) { l.forEach(function (x) { if (x.kind === kind) out.push(x); }); }); return out; };
    var byName = function (a, b) { return a.name.localeCompare(b.name); };
    // The first column: every token, the chosen one pressed and stuck in view while the list scrolls past it (the owner's,
    // 6 December 2026); a component found by the search, alone.
    // The first column lists the kind the List filter chose (the owner's, 6 December 2026): every token, or every component.
    // Sorted by name, or by impact (the Sort filter): tokens the highest score first; components by the places the products use them in.
    var firstCol = function (n) {
      var comps = listing() === 'component', byImpact = tkMapHost.sort && tkMapHost.sort() === 'impact', one = function (k) { return k === (n && n.id) ? nodeHTML(BY[k], true) : nodeHTML(BY[k], false, true); };
      var ids = (comps ? COMP_IDS : TOKEN_IDS).slice(), name = function (a, b) { return BY[a].name.localeCompare(BY[b].name); };
      if (!byImpact || (comps && !HAS_PRODUCTS)) return '<div class="cc-dep-col cc-dep-col--centre cc-dep-col--all">' + ids.sort(name).map(one).join('') + '</div>';
      var sc = function (k) { return comps ? COMP_SCORE(k) : SCORE[k]; };
      ids.sort(function (a, b) { return sc(b) - sc(a) || name(a, b); });
      return '<div class="cc-dep-col cc-dep-col--centre cc-dep-col--all">' + ids.map(one).join('') + '</div>';   // most used first, no impact heads: the order says it (the owner's, 7 December 2026)
    };
    var unlinked = function (say, span) { return '<div class="cc-dep-pick" style="flex-grow: ' + (span || 2) + '"><div class="cc-empty" role="status">' + emptyHTML('unlinked', say) + '</div></div>'; };
    var draw = function () {
      var c00 = cols.querySelector('.cc-dep-col--all'), kept = c00 ? c00.scrollTop : 0;   // the list stays where it was: choosing never scrolls it (the owner's, 6 December 2026)
      if (focus && focus.kind !== listing()) focus = null;   // the list turned to the other kind: nothing chosen in it yet
      var n = focus, down = null, al = [], cs = [];
      if (!n) {
        // Nothing chosen yet: every token, and the rest of the map says what to do (the owner's, 6 December 2026).
        var comps0 = listing() === 'component';
        heads.innerHTML = comps0 ? headHTML('Component', COMP_IDS.length) : headHTML('Token', TOKEN_IDS.length);   // nothing chosen: only the list's head, the rest says what to do (the owner's, 6 December 2026)   // the three columns always, chosen or not (the owner's, 6 December 2026)
        cols.innerHTML = firstCol(null) + '<div class="cc-dep-pick" style="flex-grow: ' + (HAS_PRODUCTS ? 3 : 2) + '"><div class="cc-empty" role="status">' + emptyHTML(comps0 ? 'component' : 'pick', comps0 ? 'Select a component\nto see the tokens it uses.' : 'Select a token\nto see what it affects.') + '</div></div>';
      } else if (n.kind === 'token') {
        down = walk(n, 'readBy', 12); al = flat(down, 'token'); cs = flat(down, 'component').sort(byName);
        NOW = products(cs); NOW_FIGMA = inFigma(cs); var ps = Object.keys(NOW).sort(function (a, b) { return NOW[b] - NOW[a] || a.localeCompare(b); }).map(function (k) { return BY['p:' + k]; }).filter(Boolean);
        heads.innerHTML = headHTML('Token', TOKEN_IDS.length) + headHTML('Alias token', al.length) + headHTML('Component', cs.length) + (HAS_PRODUCTS ? headHTML('Product', ps.length) : '');
        // The components that use the token itself run behind the alias column, its nodes one block with no gap between
        // them, so a line is never seen across a node (the owner's, 6 December 2026).
        cols.innerHTML = firstCol(n) + (al.length || cs.length ? colHTML(al) + colHTML(cs) + (HAS_PRODUCTS ? colHTML(ps) : '') : unlinked('No alias token or component\nuses this token.', HAS_PRODUCTS ? 3 : 2));   // nothing at all: one empty state across the columns (the owner's, 6 December 2026)   // the three columns always, an empty one saying so (the owner's, 6 December 2026)
      } else {
        // A component: the tokens bound to it, then the tokens those point at, however many steps away.
        var up = walk(n, 'reads', 12), own = (up[0] || []).slice().sort(byName), src = flat(up.slice(1), 'token').sort(byName);
        // and the products that use it, as the token view ends with them (the owner's, 6 December 2026)
        NOW = {}; (USE[n.name] || []).forEach(function (u) { NOW[u.name] = u.places; }); NOW_FIGMA = inFigma([n]);
        var cps = Object.keys(NOW).sort(function (a, b) { return NOW[b] - NOW[a] || a.localeCompare(b); }).map(function (k) { return BY['p:' + k]; }).filter(Boolean);
        heads.innerHTML = headHTML('Component', COMP_IDS.length) + headHTML('Bound token', own.length) + headHTML('Referenced token', src.length) + (HAS_PRODUCTS ? headHTML('Product', cps.length) : '');
        cols.innerHTML = firstCol(n) + (own.length ? colHTML(own) + colHTML(src) : unlinked('No tokens are bound\nto this component.', 2)) + (HAS_PRODUCTS ? colHTML(cps) : '');
      }
      box.style.setProperty('--dep-n', HAS_PRODUCTS ? 4 : 3);   // each column's width from how many there are, never from what is in them: choosing does not move them (the owner's, 6 December 2026)
      reachLine(n, down, al, cs);
      finders();
      fit();
      var c0 = cols.querySelector('.cc-dep-col--all'), on0 = centre && c0 && c0.querySelector('[aria-pressed="true"]');
      // Chosen from the list, it stays where it was; brought here from elsewhere (the panel, a link, the search), the chosen
      // one in the middle of its list (the owner's, 6 December 2026).
      if (c0 && on0) {   // a sticky node reports where it sticks, so it is measured unstuck
        var row = on0.parentNode; row.style.position = 'static';
        var at = row.getBoundingClientRect().top - c0.getBoundingClientRect().top + c0.scrollTop;
        row.style.position = '';
        c0.scrollTop = Math.max(0, at - c0.clientHeight / 2 + row.offsetHeight / 2);
      } else if (c0) c0.scrollTop = kept;
      centre = false;
      alignHeads();
      if (lit && focus) light(lit); else { lit = null; map.classList.remove('is-lighting'); lines(); }
    };
    // One line over the map says what the choice reaches, in the words a change is weighed in: how many tokens and
    // components, in how many products and places; beside it what the lines and numbers mean. A token the page can draw
    // offers to try a value on the components it reaches, in a panel of its own (whatIf), never saved.
    var LEGEND = '';   // what Figma or the code binds, each component's own panel says (the owner's, 6 December 2026)
    var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
    var reachLine = function (n, down, al, cs) {
      reach.hidden = false;
      if (!n) { reach.innerHTML = ''; return; }
      var say;
      if (n.kind === 'token') {
        var p = products(cs), pn = Object.keys(p), pl = pn.reduce(function (a, k) { return a + p[k]; }, 0);
        // What it reaches the columns' heads count (the owner's, 6 December 2026), and its use no label over the map says
        // (the owner's, 8 December 2026): only what is wrong with it.
        say = n.broken || n.loop ? tagHTML(n) : '';
      } else {
        var r = Object.keys(n.reads).length, u = USE[n.name] || [];
        say = '';
      }
      reach.innerHTML = '<span class="cc-dep-say">' + say + '</span>' + LEGEND;   // its editor is on its node (the owner's, 8 December 2026)
    };
    // A component's live preview, as its card on the Components page draws it.
    var canEdit = function (n) { return !!(n && n.v); };   // every token with a value can be edited, shown on a component or not (the owner's, 8 December 2026)
    var thumbOf = function (c) { if (c.page) thumbNow(cid(c.name)); return c.page && document.querySelector('#components .cc-card[href="#' + cid(c.name) + '"] .cc-thumb-live'); };
    var hexOf = function (v) { var x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#000'; x.fillStyle = v; return /^#[0-9a-f]{6}$/i.test(x.fillStyle) ? x.fillStyle : ''; };
    // The token editor: a value tried on a token, in a wide panel as the theme editor's (the owner's, 6 December 2026): the value
    // and what it reaches on the left, a Showroom of every component it changes on the right, drawn live with the value
    // and, side by side, as they are now. Nothing is saved; closing the panel puts everything back.
    // The scale its components are drawn at, kept from one token to the next: 0 is Fit (each at its real size, smaller
    // only when wider than a row), else a zoom chosen with − and +, the same for every tile so they stay comparable
    // (the owner's, 18 December 2026: many components, some too small to check, some too big).
    // The theme editor's own zoom (the owner's, 21 December 2026: one zoom on the page, not a third kind): its number field,
    // − the value % its reset arrow +, a pinch or Ctrl or Cmd with the wheel at the pointer, Ctrl or Cmd with 0 back to Fit,
    // and the space bar held (or the middle button) with a drag to pan.
    var WI_ZMIN = 0.25, WI_ZMAX = 10;   // times Fit: a desktop drawn at a sixth of its size reaches past its real one
    var whatIf = function (n, from) {
      if (!n || n.kind !== 'token' || !n.v || !window.CC || !CC.openPanel) return false;
      var down = walk(n, 'readBy', 12), al = flat(down, 'token'), cs = flat(down, 'component').sort(byName).filter(thumbOf);
      var now = getComputedStyle(document.documentElement).getPropertyValue(n.v).trim(), hex = CSS.supports('color', now) ? hexOf(now) : '';
      var chain = [n].concat(al), inChain = {}; chain.forEach(function (x) { inChain[x.id] = x; });
      // Each component through the token of the chain it reads: the one tried, or the alias it reaches it by.
      var through = function (c) { var k = Object.keys(c.reads).filter(function (id) { return inChain[id]; })[0]; return k && k !== n.id ? BY[k].name : ''; };
      // The state a token is for, read from its name (checkbox/background/selected/color: selected), and the component's
      // own variant option of that name, so it is drawn where the token shows: a checkbox's selected colour on a checked
      // box. A state the component has no option for is said, never drawn at rest as if it changed nothing.
      var STATES = ['selected', 'checked', 'hover', 'pressed', 'active', 'focus', 'disabled', 'error', 'invalid', 'open', 'expanded', 'current', 'on', 'off'];
      var stateOf = function (c) {
        var ids = Object.keys(c.reads).filter(function (id) { return inChain[id]; }), word = '';
        ids.concat([n.id]).some(function (id) { var w = BY[id].name.toLowerCase().split(/[\/\-_. ]+/).filter(function (x) { return STATES.indexOf(x) >= 0; })[0]; if (w) word = w; return !!w; });
        if (!word) return null;
        var data = (CC.components || []).filter(function (x) { return x.name === c.name; })[0], opt = null;
        ((data && data.controls) || []).some(function (ctl) { return ctl.type === 'VARIANT' && (ctl.options || []).some(function (o) { if (String(o.label).toLowerCase() === word) { opt = o; return true; } return false; }); });
        return { word: word, opt: opt };
      };
      var setState = function (k, c, st) {
        if (!st || !st.opt) return;
        var root = k, el = (st.opt.target && k.querySelector(st.opt.target)) || root;   // k: the component's own element (a card's live preview is the component itself)
        (st.opt.add || []).forEach(function (cl) { root.classList.add(cl); });
        (st.opt.remove || []).forEach(function (cl) { root.classList.remove(cl); });
        Object.keys(st.opt.attrs || {}).forEach(function (a) {
          // A property its root has not (a radio's label: checked) is its control's (the input inside), as a click on it gives.
          var on = a in el ? el : Array.prototype.filter.call(el.querySelectorAll('input, select, textarea, button'), function (x) { return a in x; })[0] || el;
          on.setAttribute(a, st.opt.attrs[a]); if (a in on && typeof on[a] === 'boolean') on[a] = true;
        });
      };
      var cap = function (w) { return w.charAt(0).toUpperCase() + w.slice(1); };
      // A component with no option for the state, whose slot is empty (checkBoxGroup: a label over an empty slot), is
      // drawn with what it holds: the affected component it reaches the token through, the one whose name it starts
      // with first (checkBox in checkBoxGroup), once in that state and once at rest, as its Figma stack shows them.
      var nestOf = function (c, st) {
        if (st && st.opt) return null;
        var ids = Object.keys(c.reads).filter(function (id) { return inChain[id]; });
        // In a state, one that has it; at rest (checkbox/border/default), any that reads the same token.
        var them = cs.filter(function (p) { if (p === c) return false; var sp = stateOf(p); return (st ? sp && sp.opt && sp.word === st.word : true) && Object.keys(p.reads).some(function (id) { return ids.indexOf(id) >= 0; }); });
        them.sort(function (a, b) { return (c.name.indexOf(b.name) === 0) - (c.name.indexOf(a.name) === 0); });
        return them[0] || null;
      };
      var fillSlot = function (k, c, st) {
        fillSlot.say = '';
        var p = nestOf(c, st), slot = p && Array.prototype.filter.call(k.querySelectorAll('[class$="-slot"]'), function (x) { return !x.children.length; })[0];
        if (!slot) return false;
        var src = thumbOf(p); if (!src) return false;
        [true, false].forEach(function (on) {
          var x = src.cloneNode(true); x.classList.remove('cc-thumb-live'); x.removeAttribute('inert');
          Array.prototype.forEach.call(x.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
          if (on && st) setState(x, p, stateOf(p));
          slot.appendChild(x);
          // The first one also given what the token's own rules ask (radioButton--unselected), said in the caption.
          if (on && !shows(x)) fillSlot.say = cssReach(x, p);
        });
        return p;
      };
      // The system's rules that paint with the token or an alias of it: each selector a component's element must match
      // for the change to show (.toast.toast-error, .badge.high, .tier-dot), the page's own chrome and themes left out.
      // A selector list cut at its own commas, never at those inside :not(.a, .b).
      var topLevel = function (t) { var out = [], d = 0, at = 0; for (var i = 0; i < t.length; i++) { var ch = t.charAt(i); if (ch === '(') d++; else if (ch === ')') d--; else if (ch === ',' && !d) { out.push(t.slice(at, i)); at = i + 1; } } out.push(t.slice(at)); return out; };
      var VARS = chain.map(function (x) { return x.v; }).filter(Boolean), RULES = [];
      var usesVar = function (t) { return VARS.some(function (v) { return new RegExp('var\\(\\s*' + v.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\s*[,)]').test(t); }); };
      Array.prototype.forEach.call(document.styleSheets, function (sh) {
        var walkR = function (list) { Array.prototype.forEach.call(list || [], function (ru) { if (ru.cssRules) walkR(ru.cssRules); if (!ru.selectorText || !ru.style || !usesVar(ru.style.cssText)) return; topLevel(ru.selectorText).forEach(function (x) { x = x.trim(); if (x && !/^:root|\[data-(color|brand|cc-)|(^|\s)\.(cc|pg)-/.test(x)) RULES.push(x); }); }); };
        try { walkR(sh.cssRules); } catch (e) { /* a sheet from elsewhere cannot be read */ }
      });
      // A rule painting a pseudo-element (.statusBar::before, .menuRow.selected::before) shows where its element is; one
      // painting ::placeholder only on a field left empty that has a placeholder to show.
      var PSEUDO = /::?(before|after|placeholder|marker|selection|first-line|first-letter|backdrop)\b/g;
      var hits = function (k, x) {
        var base = x.replace(PSEUDO, '') || '*', ph = /::placeholder/.test(x);
        try { return [k].concat(Array.prototype.slice.call(k.querySelectorAll(base))).filter(function (e) { return e.matches(base) && (!ph || (e.value === '' && !!e.placeholder)); }); } catch (e) { return []; }
      };
      var shows = function (k) { return RULES.some(function (x) { return hits(k, x).length > 0; }); };
      // A rule that needs the pointer or the keyboard on the element (:hover, :focus) cannot be drawn in a copy.
      var LIVE = /:(hover|active|focus|focus-visible|focus-within|visited)\b/;
      var dataOf = function (c) { return (CC.components || []).filter(function (x) { return x.name === c.name; })[0] || {}; };
      // What a rule asks of an element, given to it: the classes of its first step on the element of the first class
      // (the component itself, or a part of it), and a part the component shows at rest but its markup leaves out (a
      // dividerSection's priority dot) drawn first. A rule that needs a state no class gives (:hover) is not tried.
      var cssReach = function (k, c) {
        var got = '', part = null;
        RULES.some(function (x) {
          if (LIVE.test(x)) return false;
          var cls = ((x.replace(PSEUDO, '').replace(/:not\([^)]*\)/g, '').split(/[\s>+~]+/)[0] || '').match(/\.[\w-]+/g) || []).map(function (y) { return y.slice(1); }); if (!cls.length) return false;
          var hosts = [k].concat(Array.prototype.slice.call(k.querySelectorAll('.' + cls[0]))).filter(function (e) { return e.classList.contains(cls[0]); }), made = null;
          if (!hosts.length) {
            var ctl = (dataOf(c).controls || []).filter(function (q) { return q.type === 'BOOLEAN' && q.default !== false && q.part && q.part.trim() === '.' + cls[0]; })[0];
            if (!ctl) return false;
            made = document.createElement('span'); made.className = cls[0]; k.insertBefore(made, k.firstChild); hosts = [made];
          }
          var added = []; hosts.forEach(function (h) { cls.slice(1).forEach(function (y) { if (!h.classList.contains(y)) { h.classList.add(y); added.push([h, y]); } }); });
          if (shows(k)) { got = cls.slice(1).join(' ') || cls[0]; part = made ? ctl : null; return true; }
          added.forEach(function (a) { a[0].classList.remove(a[1]); }); if (made) made.remove();
          return false;
        });
        if (!got) return '';
        // Said by the variant option that gives those classes when there is one (badge high: Negative), else by the part.
        var say = '';
        (dataOf(c).controls || []).some(function (q) { return (q.options || []).some(function (o) { if ((o.add || []).length && (o.add || []).every(function (y) { return got.split(' ').indexOf(y) >= 0; })) { say = o.label; return true; } return false; }); });
        // An option whose name the class carries (toast-error: Error), or the prop that shows the part (Show Priority: Priority).
        if (!say) (dataOf(c).controls || []).some(function (q) { return (q.options || []).some(function (o) { if (o.label && got.toLowerCase().split(/[\s_-]+/).indexOf(String(o.label).toLowerCase()) >= 0) { say = o.label; return true; } return false; }); });
        if (!say && part) say = String(part.label).replace(/^show\s+/i, '');
        return say || got;
      };
      // A component made ready to show the change, and what its caption says of how.
      // screen: drawn in a screen of a breakpoint's width, where it takes the width its own rules give it there.
      var SRCW = {}, FIXW = {};
      var prep = function (c, screen) {
        var src = thumbOf(c), k = src.cloneNode(true);
        // Its width read once, the same in every view (the owner's, 21 December 2026: actionBar drawn 540px wide in Light
        // and at its own 362 in Dark, its last label then broken over two lines), and one layout read a component, not one a view.
        if (!screen) { if (!(c.id in SRCW)) SRCW[c.id] = src.offsetWidth || 0; if (SRCW[c.id]) k.style.width = SRCW[c.id] + 'px'; }   // (a screen first: no layout read for it)   // its own width, so a box that fits its room is not squeezed in a narrower one
        [k].concat(Array.prototype.slice.call(k.querySelectorAll('[id]'))).forEach(function (e) { e.removeAttribute('id'); });
        var st = stateOf(c), say = '', nest = null;
        if (st && st.opt) { setState(k, c, st); say = cap(st.word); }
        if (!shows(k)) { var cr = cssReach(k, c); if (cr) say = cap(cr); }
        if (!shows(k)) { nest = fillSlot(k, c, st); if (nest) say = (st ? cap(st.word) + ' ' : fillSlot.say ? cap(fillSlot.say) + ' ' : '') + nest.name + ' in its slot'; }
        if (!shows(k) && RULES.some(function (x) { return /::placeholder/.test(x); })) {   // a field's empty look (input/value/empty): its words taken out, shown as its placeholder
          var fs = Array.prototype.filter.call(k.querySelectorAll('input, textarea'), function (e) { return RULES.some(function (x) { return /::placeholder/.test(x) && e.matches(x.replace(PSEUDO, '')); }); });
          fs.forEach(function (e) { if (!e.placeholder) e.setAttribute('placeholder', e.value || e.getAttribute('value') || 'Value'); e.value = ''; e.setAttribute('value', ''); });
          if (fs.length) say = 'Empty';
        }
        var unseen = !shows(k), own = '';
        // Unseen, and no rule of the code that paints with the token names one of the component's classes: the link is
        // Figma's (a variable bound in its file) and the code paints the component with another token.
        if (unseen) {
          var mine = {}, root = (src.className.split(/\s+/).filter(function (y) { return y && y !== 'cc-thumb-live'; })[0]) || '';
          Array.prototype.forEach.call([k].concat(Array.prototype.slice.call(k.querySelectorAll('[class]'))), function (e) { Array.prototype.forEach.call(e.classList, function (y) { mine[y] = 1; }); });
          var ours = RULES.filter(function (x) { return (x.match(/\.[\w-]+/g) || []).some(function (y) { y = y.slice(1); return mine[y] || (root && y.indexOf(root + '-') === 0); }); });
          // Every rule of its own that paints with the token waits for the pointer or the keyboard (.menuRow:hover).
          own = !ours.length ? 'figma' : ours.every(function (x) { return LIVE.test(x); }) ? 'live' : '';
        }
        return { el: k, say: say, unseen: unseen, why: own };
      };
      // A colour is tried in each of the system's colour modes, as the theme editor sets a token: a Light and a Dark field,
      // each a swatch, its value and its way back (the owner's, 7 December 2026). Any other token has one value.
      // Any other token is tried in each mode of the axis it differs on (the owner's, 9 December 2026: a size that is 24px
      // on Desktop and 32px on Phone has a field for each), never one value standing for them all.
      var TK = ((window.CC && CC.allVars) || []).filter(function (t) { return t.var === n.v; })[0] || null;
      var differsOn = function (a) {
        var tm = (TK && TK.modes) || [], tv = (TK && TK.values) || [], lab = a.values.map(function (v) { return String(v.label).toLowerCase(); });
        var mine = tm.map(function (m, i) { return lab.indexOf(String(m).toLowerCase()) >= 0 ? tv[i] : null; }).filter(function (x) { return x != null; });
        return mine.length > 1 && mine.some(function (x) { return x !== mine[0]; });
      };
      var AX = (CC.axes || []).filter(function (a) { return a.attr && (a.values || []).length > 1 && (hex ? a.colour : !a.colour && differsOn(a)); })[0] || null;
      // The system's other axes the components are drawn in, each with its own switch when it applies (the owner's, 9
      // December 2026: a mode and a breakpoint to choose): a size token's components in Light or Dark, a colour's at a
      // breakpoint. Each opens on the page's own (its theme, its size).
      // Only an axis the token takes a value on (the owner's, 9 December 2026: a breakpoint switch only for a token with
      // breakpoints), so a colour with one value at every size has no breakpoint switch.
      // Every axis, whether the token takes a value on it or not (the owner's, 21 December 2026: a colour token's components
      // still look different at each breakpoint, a size token's in Light and Dark): a switch for each.
      // A colour token's components have no breakpoint switch, unless the colour itself differs by breakpoint (the owner's,
      // 21 December 2026: a colour is the same on every screen, only the layout differs).
      var ALSO = (CC.axes || []).filter(function (a) { return a.attr && (a.values || []).length > 1 && (!AX || a.attr !== AX.attr) && (!hex || a.colour || differsOn(a)); });
      var alsoNow = {};
      // The breakpoint a view is drawn at and the width the system gives that breakpoint (its viewport width variable:
      // Phone 360px), so a component lays itself out in a screen that wide by its own fill, hug and max-width, never in
      // its card's width with only the breakpoint's values (the owner's, 18 December 2026). None: drawn as its card is.
      var widthOf = function (m) { return (DATA.widths || []).filter(function (w) { return String(w.label).toLowerCase() === String(m.label).toLowerCase() || (m.value && w.value === m.value); })[0] || null; };
      var BP = [AX].concat(ALSO).filter(function (a) { return a && !a.colour && (a.values || []).some(widthOf); })[0] || null;
      var screenOf = function (v) {
        if (!BP) return 0;
        var at = BP === AX ? v.getAttribute('data-m') : alsoNow[BP.attr], m = BP.values.filter(function (x) { return x.value === at; })[0], w = m && widthOf(m);
        return w ? w.px : 0;
      };
      var alsoPage = function (a) { var h = document.documentElement, cur = h.getAttribute(a.attr); if (cur == null && a.colour) cur = (SGModes.current(a) || {}).value; return (a.values.filter(function (v) { return v.value === (cur || ''); })[0] || a.values[0]).value; };
      // A mode's icon, the page's own (VIEW_MARK): a sun or a moon for a colour mode, the playground's device for a
      // breakpoint named for one (the owner's, 9 December 2026: the same icons as the component's Playground).
      var modeMark = function (m) { var w = String(m.value + ' ' + m.label).toLowerCase(); return AX && AX.colour && AX.kind === 'themes' ? '' : modeDark(m.label) ? 'dark' : /light|day/.test(w) ? 'light' : ['desktop', 'laptop', 'tablet', 'phone', 'watch'].filter(function (d) { return w.indexOf(d) >= 0; })[0] || ''; };
      var MODES = AX ? (AX.colour ? AX.values.slice().sort(function (a, b) { return modeDark(a.label) - modeDark(b.label); }) : AX.values.slice()) : [];
      // Its value now in a mode, read where that mode is drawn (inside the brand, as a preview is).
      var readIn = function (m) { var pr = document.createElement('div'); pr.className = 'cc-wi-view'; pr.style.cssText = 'position:absolute;visibility:hidden'; pr.setAttribute(AX.attr, m.value); document.body.appendChild(pr); var v = getComputedStyle(pr).getPropertyValue(n.v).trim(); pr.remove(); return v; };
      var FIELDS = MODES.length ? MODES.map(function (m) { return { key: m.value, label: m.label, now: readIn(m) || now }; }) : [{ key: '', label: '', now: now }];
      // A colour linked to another token (picked from the System list, or typed {its name}): the value tried is that token's
      // variable, so the change runs through it, and the field names it as Figma does, {name}, never its hex.
      var LINKS = (function () { var out = [], seen = {}; ((window.CC && CC.allVars) || []).forEach(function (t) { if (t.var && /colou?r/i.test(t.type || '') && !seen[t.figma]) { seen[t.figma] = 1; out.push({ name: t.figma, v: t.var, modes: t.modes || [], values: t.values || [] }); } }); ((TOKENS && TOKENS.colors) || []).forEach(function (g) { (g.items || []).forEach(function (t) { if (t.primitive && t.var) { var nm = (g.group ? g.group + '/' : '') + (t.figma || t.var); if (!seen[nm]) { seen[nm] = 1; out.push({ name: nm, v: t.var, modes: ['Light', 'Dark'], values: [(t.values || {}).light || t.value, (t.values || {}).dark || (t.values || {}).light || t.value] }); } } }); }); return out; })();
      var linkOf = function (val) { var m = /^var\((--[\w-]+)\)$/.exec(String(val || '').trim()); return m ? m[1] : null; };
      var PICKED = {};   // the token's own name for a variable picked or typed: several Figma tokens can share one variable
      var linkName = function (v) { if (PICKED[v]) return PICKED[v]; var l = LINKS.filter(function (x) { return x.v === v; })[0]; return l ? l.name : v; };
      var linkHex = function (v, key) { var l = LINKS.filter(function (x) { return x.v === v; })[0]; if (!l) return ''; var dk = modeDark(key), i = l.modes.findIndex(function (m) { return modeOf(m) && modeOf(m) === modeOf(key); }); if (i < 0) i = l.modes.findIndex(function (m) { return modeDark(m) === dk; }); return hexOf(l.values[i < 0 ? 0 : i] || ''); };
      var exportOf = function (name) { return '--' + String(name).split('/').map(function (x) { return String(x).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-'); };   // the Tokens table's exported name (tkExportOfPath, 11)
      var shownAs = function (val) { var v = linkOf(val); return v ? '{' + linkName(v) + '}' : val; };
      var readTyped = function (txt) { var m = /^\{(.+)\}$/.exec(txt); if (!m) return txt; var l = LINKS.filter(function (x) { return x.name.toLowerCase() === m[1].trim().toLowerCase(); })[0]; if (l) PICKED[l.v] = l.name; return l ? 'var(' + l.v + ')' : txt; };
      var WI_RESET = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 3v2.5h2.5"/></svg>';
      // A number (a size, a radius, a time, a share) is set as the theme editor sets one (the owner's, 7 December 2026): a
      // slider beside the number, − and + at its ends, its unit after it; the value tried is the number in that unit.
      var numOf = function (v) { var m = /^(-?\d*\.?\d+)(px|rem|em|%|ms|s|vw|vh)?$/.exec(String(v || '').trim()); return m ? { n: parseFloat(m[1]), unit: m[2] || '' } : null; };
      var NUM = !hex && FIELDS.every(function (f) { var x = numOf(f.now), y = numOf(FIELDS[0].now); return x && y && x.unit === y.unit; }) ? numOf(FIELDS[0].now) : null;
      if (NUM) NUM.n = Math.max.apply(null, FIELDS.map(function (f) { return numOf(f.now).n; }));   // the range reaches past the largest mode's value
      var NUM_STEP = NUM ? ({ rem: 0.125, em: 0.125, ms: 10, s: 0.05 }[NUM.unit] || (NUM.n % 1 ? 0.1 : 1)) : 1;
      var NUM_MAX = NUM ? Math.max(NUM.unit === '%' ? 200 : NUM.unit === 'ms' ? 1000 : NUM.unit === 's' ? 2 : /r?em/.test(NUM.unit) ? 4 : NUM.unit ? 64 : 4, Math.ceil(NUM.n * 3)) : 0;
      var WI_MINUS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 8h8"/></svg>', WI_PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
      var numHTML = function (f) {
        var say = (f.label ? f.label + ' ' : '') + 'value of ' + n.v, i = FIELDS.indexOf(f), fn = numOf(f.now) || NUM;
        // Several modes: the theme editor's own field for a number in each breakpoint, its mode's name under its value.
        if (FIELDS.length > 1) return '<label class="cc-ts-num cc-input cc-ts-tok-num cc-ts-bp cc-wi-mode-field" for="cc-wi-val-' + i + '" data-mode="' + esc(f.key) + '">'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn cc-wi-step" data-step="-1" aria-label="Less">' + WI_MINUS + '</button>'
          + '<input type="number" class="cc-ts-hex cc-wi-num" id="cc-wi-val-' + i + '" step="' + NUM_STEP + '" value="' + fn.n + '" aria-label="' + esc(say + (NUM.unit ? ' in ' + NUM.unit : '')) + '">'
          + '<span class="cc-ts-mode-tag" aria-hidden="true">' + esc(f.label) + '</span><input type="hidden" class="cc-wi-val" value="' + esc(f.now) + '"><span class="cc-wi-link" hidden></span>'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-wi-undo" title="Back to where it started" aria-label="' + esc((f.label ? f.label + ' ' : '') + 'back to where it started') + '" hidden>' + WI_RESET + '</button>'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn cc-wi-step" data-step="1" aria-label="More">' + WI_PLUS + '</button></label>';
        return '<span class="cc-ts-range cc-wi-range"><input type="range" class="cc-wi-slide" min="' + Math.min(0, fn.n) + '" max="' + NUM_MAX + '" step="' + NUM_STEP + '" value="' + fn.n + '" aria-label="' + esc(say) + '">'
          + '<label class="cc-ts-num cc-input cc-wi-mode-field" for="cc-wi-val-' + i + '" data-mode="' + esc(f.key) + '">'   // a click in the field goes to its number, never to its −
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn cc-wi-step" data-step="-1" aria-label="Less">' + WI_MINUS + '</button>'
          + '<input type="number" class="cc-ts-hex cc-wi-num" id="cc-wi-val-' + i + '" step="' + NUM_STEP + '" value="' + fn.n + '" aria-label="' + esc(say + (NUM.unit ? ' in ' + NUM.unit : '')) + '">'
          + (NUM.unit ? '<span class="cc-ts-mode-tag" aria-hidden="true">' + esc(NUM.unit) + '</span>' : '')
          + '<input type="hidden" class="cc-wi-val" value="' + esc(f.now) + '"><span class="cc-wi-link" hidden></span>'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-wi-undo" title="Back to where it started" aria-label="Back to where it started" hidden>' + WI_RESET + '</button>'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn cc-wi-step" data-step="1" aria-label="More">' + WI_PLUS + '</button></label></span>';
      };
      var fieldHTML = function (f) {
        if (NUM) return numHTML(f);
        return '<label class="cc-ts-colour cc-input cc-wi-mode-field" data-mode="' + esc(f.key) + '">'
          + (hex ? '<input type="color" class="cc-wi-pick" value="' + esc(hexOf(f.now) || hex) + '" aria-label="' + esc((f.label ? f.label + ' ' : '') + 'colour') + '">' : '')
          + '<input type="text" class="cc-ts-hex cc-wi-val" id="cc-wi-val-' + FIELDS.indexOf(f) + '" value="' + esc(f.now) + '" spellcheck="false" aria-label="' + esc((f.label ? f.label + ' ' : '') + 'value of ' + n.v) + '">'
          + '<span class="cc-wi-link" hidden></span>'
          + '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-wi-undo" title="Back to where it started" aria-label="' + esc((f.label ? f.label + ' ' : '') + 'back to where it started') + '" hidden>' + WI_RESET + '</button>'
          + (f.label ? '<span class="cc-ts-mode-tag">' + esc(f.label) + '</span>' : '') + '</label>';
      };
      var form = '<div class="cc-ts cc-wi-form">'
        // As the theme editor's rows (the owner's, 7 December 2026): the token's value in each mode on one line, as a colour
        // is set there, and under it the switch between the values tried (After) and the ones it has now (Before).
        + panelCard('Value', '<div class="pg-controls">'
          // A number in several modes: one row, a field for each named by its mode, as the theme editor's.
          + (NUM && FIELDS.length > 1 ? '<div class="pg-ctl cc-ts-tok"><span class="cc-mode-label">Value</span><div class="cc-ts-field cc-ts-bps">' + FIELDS.map(fieldHTML).join('') + '</div></div>'
            : '<div class="pg-ctl"><label class="cc-mode-label" for="cc-wi-val-0">' + esc(FIELDS.length > 1 ? 'Colour' : 'Value') + '</label><div class="cc-ts-field">'
              + (FIELDS.length > 1 ? '<div class="cc-ts-pair">' + FIELDS.map(fieldHTML).join('') + '</div>' : fieldHTML(FIELDS[0])) + '</div></div>')
          + '<div class="pg-ctl cc-wi-compare"><label class="cc-mode-label" id="cc-wi-cmp-l" for="cc-wi-cmp">Compare</label><div class="cc-ts-field cc-wi-compare-field"><span id="cc-wi-before">Before</span><button type="button" class="pg-switch cc-wi-cmp" id="cc-wi-cmp" role="switch" aria-checked="true" aria-labelledby="cc-wi-cmp-l cc-wi-after-l"></button><span id="cc-wi-after-l">After</span><label class="cc-te-hl" title="Outline every part the token paints"><input type="checkbox" class="cc-pick cc-wi-hl-btn" id="cc-wi-hl">Highlight</label></div></div>'
          + '</div>'
          + '')
        // The alias tokens the value runs through, folded away as the editor opens, its head a toggle with how many (the
        // owner's, 7 December 2026), as the menu's areas fold. Only the tokens: the components are the previews beside it,
        // so with no alias between there is nothing to add, and no card (the owner's, 7 December 2026).
        + (!al.length ? '' : panelCard({ html: '<button type="button" class="cc-wi-fold" aria-expanded="false" aria-controls="cc-wi-changes">' + '<svg class="cc-area-chev" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>' + '<span>Alias tokens</span>' + countHTML(al.length) + '</button>' },
          '<div class="cc-row-detail-body" id="cc-wi-changes" hidden><ul class="cc-wi-chain">' + al.map(function (x) { return '<li>' + (tkMapHost.pill ? tkMapHost.pill(x.name) : '<code>' + esc(x.name) + '</code>') + '</li>'; }).join('') + '</ul></div>', { bare: true }))
        + '</div>';
      var BOTH = '*both';   // the mode switch's third choice: each card's stage halved, the component in each mode
      var grid = '<div class="cc-wi-preview"><div class="pg-inspect"><div class="pg-inspect-head cc-wi-head"><span>Affected components ' + countHTML(cs.length) + '</span>'
        // Every card back to fit, once one is zoomed: the page's underlined text button, before the modes (the owner's, 21 December 2026).
        + '<button type="button" class="cc-btn-link cc-wi-zoom-all" title="Every card back to fit" hidden>Fit all</button>'
        // The page's own segmented control (the system's, else the page's default), as every switch on the page.
        // Light, Dark and Both as icons, a sun, a moon and a half (the owner's, 7 December 2026), in the page's one icon
        // switch; a mode with no icon of its own (not light or dark) keeps the switch of words.
        + (MODES.length ? '<div class="cc-wi-mode">' + (function () {
          var items = MODES.map(function (m) { return { v: m.value, label: m.label, mark: modeMark(m) }; }).concat([{ v: BOTH, label: MODES.length > 2 ? 'All' : 'Both', mark: AX && AX.colour ? 'both' : 'bento' }]);
          return items.every(function (o) { return o.mark; }) ? viewSwitchHTML(items, 'Components drawn in', null) : segHTML(items, 'Components drawn in');
        })() + '</div>' : '')
        + ALSO.map(function (a, i) {
          alsoNow[a.attr] = alsoPage(a);
          var items = (a.colour ? a.values.slice().sort(function (x, y) { return /dark|night/i.test(x.label) - /dark|night/i.test(y.label); }) : a.values).map(function (m) { return { v: m.value, label: m.label, mark: modeMark(m) }; });
          var say = a.colour ? 'Mode' : 'Breakpoint';
          return '<div class="cc-wi-also" data-ax="' + i + '">' + (items.every(function (o) { return o.mark; }) ? viewSwitchHTML(items, 'Components drawn in ' + say, null) : segHTML(items, 'Components drawn in ' + say)) + '</div>';
        }).join('')
        // Each card zooms on its own (the owner's, 21 December 2026: one zoom for every card drew them all again, slow, and
        // a small part and a whole screen never want the same): here only the way back to Fit for every card, once one is zoomed.
        + '</div>'
        // The component grid (cgridItemHTML), the same tiles as the Components page's: the drawing over the name.
        + cgridHTML(cs.map(function (c) {
          var t = through(c), pr = prep(c);
          // One view in each mode on one stage: one shown at a time, or both side by side, Light then Dark (Both).
          var views = MODES.length ? MODES.map(function (m) { return '<div class="cc-wi-view cc-wi-after" data-m="' + esc(m.value) + '" data-label="' + esc(m.label) + '"></div>'; }).join('') : '<div class="cc-wi-view cc-wi-after"></div>';
          // Its caption only the component's name, quiet; the part, the alias it reads through and why a card cannot show
          // the change are the name's tip, so the grid reads as components, not as text (the owner's, 7 December 2026).
          var why = pr.unseen ? (pr.why === 'figma' ? 'Figma binds it to this token, but the code paints it with another, so it does not change.' : pr.why === 'live' ? 'It takes this token only under the pointer or the keyboard (hover, press, focus), which a drawing cannot show.' : 'Its markup here has no part this token paints, so the change cannot be drawn.') : '';
          var tip = [pr.say ? 'Part: ' + pr.say : '', t ? 'Through ' + t : '', why].filter(Boolean).join('\n');
          return cgridItemHTML({ still: true, href: '#' + cid(c.name), cls: 'cc-wi-item', attrs: ' data-c="' + esc(c.id) + '"' + (tip ? ' title="' + esc(tip) + '"' : ''), stageCls: 'cc-wi-stage', stage: views,
            // Said by its cause (the owner's, 21 December 2026: "Not drawn" left the reason to a tip).
            name: esc(c.name) + (pr.unseen ? '<span class="cc-wi-unseen" title="' + esc(why) + '">' + (pr.why === 'figma' ? 'Not used in the code' : pr.why === 'live' ? 'Only on hover or focus' : 'No part shows it') + '</span>' : '') });
        }), 'cc-wi-grid') + '</div></div>';
      // A token no component shows: its value still edited, the components' side saying so in the page's one empty state.
      if (!cs.length) grid = '<div class="cc-wi-preview"><div class="pg-inspect"><div class="pg-inspect-head cc-wi-head"><span>Affected components ' + countHTML(0) + '</span></div><div class="cc-empty" role="note">' + emptyHTML('none', 'No component shows it', 'Nothing on this page draws with it, so there is nothing to preview. Its new value still applies wherever it is used.') + '</div></div></div>';
      // Named as the token's own panel names it: its exported name, Figma's path under it, its groups and Edit value as the
      // trail (the owner's, 8 December 2026: the title is the token being edited).
      var tkName = n.v && window.CC_TK && CC_TK.name ? CC_TK.name(n.v) : n.name;
      var panel = CC.openPanel({ id: 'cc-whatif-panel', key: 'tke:' + n.name, purpose: 'Edit value', title: tkName, sub: tkName !== n.name ? n.name : '', crumbs: ['Tokens'].concat(n.name.split('/').slice(0, -1)).concat(['Edit value']), from: from, body: '<div class="cc-ts-split cc-wi">' + form + grid + '</div>' });
      var root = panel.el.querySelector('.cc-wi'), after = root.querySelectorAll('.cc-wi-after');
      // Its actions at the foot of the column, as the theme editor's: every value put back, or done.
      var foot = document.createElement('div'); foot.className = 'cc-te-foot'; foot.innerHTML = '<button type="button" class="cc-ts-reset" disabled>Undo changes</button>' + sysButton('button', 'Done', ' data-panel-close data-tone="primary"');
      root.parentNode.appendChild(foot);
      (function () {
        var b = foot.firstChild, moved = function () { return Array.prototype.filter.call(root.querySelectorAll('.cc-wi-undo'), function (x) { return !x.hidden; }); }, say = function () { b.disabled = !moved().length; };
        b.addEventListener('click', function () { moved().forEach(function (x) { x.click(); }); say(); });
        new MutationObserver(say).observe(root.querySelector('.cc-wi-form'), { subtree: true, attributes: true, attributeFilter: ['hidden'] });
      })();
      editorFrame(panel.el);
      // Each alias in the chain is read again on each view tried, so the value runs through it: in the view's own mode only,
      // where the alias reads the chain in that mode. An alias that reads it in Light alone keeps its own Dark value in a
      // Dark view (the owner's, 7 December 2026: badge/label/positive, green in Dark, was made to read Neutral 300 there,
      // so linking Neutral 300 to it went round in a circle and nothing changed).
      var AX_LABELS = MODES.map(function (m) { return String(m.label).toLowerCase(); });
      var rewire = function (el, md) {
        var lab = String(((MODES.filter(function (m) { return m.value === md; })[0]) || {}).label || '').toLowerCase();
        var inMode = function (modes) { return !lab || !modes || !modes.length || modes.some(function (m) { m = String(m || '').toLowerCase(); return !m || AX_LABELS.indexOf(m) < 0 || m === lab; }); };
        al.forEach(function (x) { if (!x.v) return; var up = Object.keys(x.reads).filter(function (k) { return inChain[k] && inChain[k].v && inMode(x.reads[k]); })[0]; if (up && BY[up].v !== x.v) el.style.setProperty(x.v, 'var(' + BY[up].v + ')'); else el.style.removeProperty(x.v); });   // two tokens on one variable (node/label/idle): never pointed at itself, which the browser drops
      };
      // Whether the change shows on a component drawn in a view: every element's paint and size read with the token at a
      // value no system uses, then without, in that view's own mode. A token read only in another mode, or by a variant
      // not drawn, changes nothing there.
      var PAINT = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'fill', 'stroke', 'boxShadow', 'textDecorationColor', 'width', 'height', 'paddingTop', 'paddingLeft', 'gap', 'fontSize', 'lineHeight', 'borderTopWidth', 'borderTopLeftRadius', 'opacity'];
      // A number is tried larger and smaller (the owner's, 21 December 2026: a field narrower than its max-width read as
      // "Unchanged" when only a larger max was tried, though a smaller one narrows it).
      var PROBES = hex ? ['rgb(3, 251, 9)'] : NUM ? [(NUM.n * 2 + 5) + NUM.unit].concat(NUM.n > 0 ? [Math.round(NUM.n / 4 * 100) / 100 + NUM.unit] : []) : [], PROBE = PROBES[0] || '';
      // A colour read only for its paint (the owner's, 21 December 2026: the first switch to Both took 6 seconds): sizes
      // force a layout of the page at every read, colours only a style.
      if (hex) PAINT = PAINT.slice(0, 11);
      var paintOf = function (k) { return [k].concat(Array.prototype.slice.call(k.querySelectorAll('*'))).map(function (e) { var cs = getComputedStyle(e); return PAINT.map(function (p) { return cs[p]; }).join(','); }).join('|'); };
      // The parts a view's change paints (the owner's, 21 December 2026: a 1px border turned blue went unseen), each
      // element read with the token at the probe's values and without, marked to be outlined while Highlight changes is on.
      var HL = false;
      var markHits = function (v, k) {
        if (!PROBE || !k) return;
        var els = [k].concat(Array.prototype.slice.call(k.querySelectorAll('*'))), one = function (e) { var cs = getComputedStyle(e); return PAINT.map(function (p) { return cs[p]; }).join(','); };
        var was = v.style.getPropertyValue(n.v); v.classList.add('is-probing');
        v.style.removeProperty(n.v); var b = els.map(one), hit = els.map(function () { return false; });
        PROBES.forEach(function (pv) { v.style.setProperty(n.v, pv); els.forEach(function (e, i) { if (!hit[i] && one(e) !== b[i]) hit[i] = true; }); });
        v.style.removeProperty(n.v); if (was) v.style.setProperty(n.v, was); v.classList.remove('is-probing');
        els.forEach(function (e) { e.classList.remove('cc-wi-hit'); });
        v.__hlFor = k; v.__hlTodo = false;
        // A part of a drawing (a path) draws no outline: its <svg> is outlined for it (the owner's, 22 December 2026: a
        // map pin's icon, painted by the token, went unmarked).
        var painted = [];
        els.forEach(function (e, i) { if (!hit[i]) return; var cs = getComputedStyle(e); ['backgroundColor', 'color', 'borderTopColor', 'fill', 'stroke'].forEach(function (p) { painted.push(cs[p]); }); var t = e instanceof SVGElement && e.ownerSVGElement ? e.ownerSVGElement : e; while (t.ownerSVGElement) t = t.ownerSVGElement; t.classList.add('cc-wi-hit'); });
        hlColour(v, painted);
      };
      // The outline's colour, the one of the page's own (warning, danger, positive, info) that stands out most from what it
      // is drawn on (the owner's, 22 December 2026): the view's ground and the colours the change paints, the least of its
      // contrasts with them the greatest.
      var rgbOf = function (c) { var m = String(c || '').match(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/); if (!m || (m[4] != null && +m[4] < 0.2)) return null; return [+m[1], +m[2], +m[3]]; };
      var lum = function (c) { return c.map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }).reduce(function (a, x, i) { return a + x * [0.2126, 0.7152, 0.0722][i]; }, 0); };
      var ratio = function (a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      var HL_C = ['--cc-warning', '--cc-danger', '--cc-positive', '--cc-info-mark'];
      var hlColour = function (v, painted) {
        var probe = document.createElement('span'); v.appendChild(probe);
        var cands = HL_C.map(function (n) { probe.style.color = 'var(' + n + ')'; return { n: n, c: rgbOf(getComputedStyle(probe).color) }; }).filter(function (x) { return x.c; });
        var ground = rgbOf(getComputedStyle(v).backgroundColor) || (/dark/.test(getComputedStyle(v).colorScheme) ? [24, 24, 24] : [255, 255, 255]);
        probe.remove();
        var on = [ground].concat(painted.map(rgbOf).filter(Boolean));
        var best = cands.map(function (x) { return { n: x.n, s: Math.min.apply(null, on.map(function (o) { return ratio(x.c, o); })) }; }).sort(function (a, b) { return b.s - a.s; })[0];
        if (best) v.style.setProperty('--cc-wi-hl-c', 'var(' + best.n + ')');
      };
      // Only the views on screen are read when it is switched on, the others as they come near (a read of every view
      // took 1.3s on a page of 74 cards): each view's own, kept until it is drawn again.
      var hlIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
        es.forEach(function (e) { var v = e.target; if (!e.isIntersecting) return; hlIO.unobserve(v); if (HL && v.__hlTodo && v.__k && v.contains(v.__k)) { v.__hlTodo = false; markHits(v, v.__k); } });
      }, { rootMargin: '50% 0px' }) : null;
      var markAll = function () {
        var vh = window.innerHeight;
        Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-view'), function (v) {
          if (v.hidden || !v.__k || !v.contains(v.__k) || v.__hlFor === v.__k) return;
          var r = v.getBoundingClientRect();
          if (!hlIO || (r.bottom > -vh / 2 && r.top < vh * 1.5)) { markHits(v, v.__k); }
          else { v.__hlTodo = true; hlIO.observe(v); }
        });
      };
      var differs = function (v, k) {
        if (!PROBE) return true;
        var was = v.style.getPropertyValue(n.v);
        v.classList.add('is-probing');   // no transition: a colour caught mid-way reads as no change
        v.style.removeProperty(n.v); var b = paintOf(k), moved = false;
        for (var pi = 0; pi < PROBES.length && !moved; pi++) { v.style.setProperty(n.v, PROBES[pi]); moved = paintOf(k) !== b; }
        v.style.removeProperty(n.v);
        if (was) v.style.setProperty(n.v, was);
        v.classList.remove('is-probing');
        return moved;
      };
      // A variant of the component's own, tried in turn when the one drawn shows no change (badge: Neutral, not Negative).
      var optionsOf = function (c) { var out = []; (dataOf(c).controls || []).forEach(function (q) { if (q.type === 'VARIANT' || (q.options || []).length) (q.options || []).forEach(function (o) { if ((o.add || []).length || (o.remove || []).length || Object.keys(o.attrs || {}).length) out.push(o); }); }); return out; };
      // What a probe found for a component in a view (the variant that shows the change, or none), kept while the panel is
      // open: a view drawn again (a breakpoint, a mode, a zoom) reads it back instead of painting every part twice.
      var probed = {};
      // A state the component's code draws as other markup (a Vue v-if: the button's saved state, its icon then in the saved
      // colour), from the renders the build kept for it (the owner's, 21 December 2026: a token read only in such a state
      // was "No part shows it"): tried after its variants, each as its own markup.
      var rendersOf = function (c) { return (dataOf(c).renders || []).filter(function (r) { return r && r.markup && r.markup !== dataOf(c).markup; }); };
      var fromRender = function (r) {
        var t = document.createElement('div'); t.innerHTML = r.markup; var k = t.firstElementChild; if (!k) return null;
        [k].concat(Array.prototype.slice.call(k.querySelectorAll('[id]'))).forEach(function (e) { e.removeAttribute('id'); });
        k.setAttribute('inert', ''); return k;
      };
      // Its largest size, where it has a size variant and opens on a smaller one (the owner's, 21 December 2026: a card
      // opens on xs, a 40px card whose number runs out of it): the change is seen where there is room for it.
      var largest = function (c) {
        var q = (dataOf(c).controls || []).filter(function (x) { return x.type === 'VARIANT' && (/^size$/i.test(x.label) || /size$/i.test(x.prop || '')) && (x.options || []).length > 1; })[0];
        if (!q) return null;
        // Largest first, down to the one it opens on; a render the build kept while it was still loading (its skeleton, a
        // background loaded later by its script: a card's m and l) is passed over.
        var names = [q.label, q.prop].filter(Boolean), rs = dataOf(c).renders || [];   // its renders name it by Figma's name or the code's (size, cardSize)
        for (var oi = q.options.length - 1; oi >= 0; oi--) {
          var top = q.options[oi].label; if (String(q.default) === String(top)) return null;
          var r = rs.filter(function (x) { return x.markup && names.some(function (nm) { return x.label === nm + '=' + top; }); })[0];
          if (r && !/skeleton|lazy-loading|is-loading/i.test(r.markup)) return r;
        }
        return null;
      };
      // The state drawn, named on its card's head beside its name, so what is seen is known.
      var sayDrawn = function (f0, what) {
        var hd = f0 && f0.querySelector('.cc-cgrid-name'); if (!hd) return;
        var sp = hd.querySelector('.cc-wi-drawn'); if (!what) { if (sp) sp.remove(); return; }
        if (!sp) { sp = document.createElement('span'); sp.className = 'cc-wi-drawn'; var op = hd.querySelector('.cc-cgrid-open'); hd.insertBefore(sp, op || null); }   // beside its name, before its arrow
        sp.textContent = what;
        var un = hd.querySelector('.cc-wi-unseen:not(.cc-wi-still)'); if (un) un.remove();   // a state shows it: "No part shows it" was said of the default only
      };
      // A state's drawing as wide as the component's own (the owner's, 21 December 2026: a modal's state, kept with no
      // width, shrank to a column, its text broken a few letters a line).
      var sameW = function (nk, k) { if (k && k.style.width && !nk.style.width) nk.style.width = k.style.width; };
      var stateEl = function (c, px, st) {
        var e = st.render ? fromRender(st.render) : null;
        if (!e && st.opt) { e = prep(c, px).el; setState(e, c, { opt: st.opt }); }
        if (e) e.setAttribute('inert', '');
        return e;
      };
      var restate = function (o, c, st) {
        var old = o.__k; if (!old || !old.parentNode) return;
        var nk = stateEl(c, screenOf(o), st); if (!nk) return;
        sameW(nk, old); old.parentNode.replaceChild(nk, old); o.__k = nk;
        todo.forEach(function (x) { if (x[1] === old) x[1] = nk; });
        if (o.__lazyK === old) o.__lazyK = nk;
        if (o.__cgridK === old) { o.__cgridK = nk; o.style.height = ''; cgridFit(o, nk); }
        if (HL) { o.__hlFor = null; o.__hlTodo = true; if (hlIO) hlIO.observe(o); else markHits(o, nk); }
      };
      var place = function (v, c) {
        var px = screenOf(v), k = prep(c, px).el, f0 = v.closest('.cc-wi-item'), host = v;
        var pk = c.id + '|' + (v.getAttribute(AX ? AX.attr : 'data-m') || v.getAttribute('data-m') || '') + '|' + px + '|' + ALSO.map(function (a) { return alsoNow[a.attr]; }).join(','), was = probed[pk];
        k.setAttribute('inert', '');
        // At a breakpoint: inside a screen as wide as it, its edge drawn, the screen fitted to the tile as a whole.
        if (px) { host = document.createElement('div'); host.className = 'cc-wi-screen'; host.style.setProperty('--cc-wi-screen-w', px + 'px'); host.title = px + 'px'; v.appendChild(host); }
        host.appendChild(k);
        // One width in every view (00-start.js) for a component that stretches to its room (a bar): its own widest
        // (max-content), at least 20rem, read once a component. One with a width of its own keeps it (the owner's,
        // 21 December 2026: a map pin 32px wide drawn at the 16px its thumbnail had, its icon off its pin).
        if (!px && !(c.id in FIXW) && v.clientWidth) {   // read only where it is drawn: a hidden view has no room to read
          var w0 = k.style.width; k.style.width = ''; var au = k.offsetWidth, room = v.clientWidth;
          if (au && au < room - 1) FIXW[c.id] = 0;
          else { k.style.width = 'max-content'; FIXW[c.id] = Math.max(Math.ceil(k.offsetWidth) || 0, 20 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)); }
          k.style.width = w0;
        }
        v.__cgridW = px ? 0 : FIXW[c.id] || 0;   // a view drawn hidden takes it as it is shown (fill)
        // A layer laid over its page (an overlay, absolute or fixed, as tall as what holds it) drawn in the flow, as tall
        // as what it holds (the owner's, 21 December 2026: a loader's overlay grew with its view at every fit, 3696px).
        if (!px && /^(absolute|fixed)$/.test(getComputedStyle(k).position)) { k.style.position = 'relative'; k.style.inset = 'auto'; k.style.height = 'auto'; }
        v.__cgridZoom = (f0 && f0.__z) || 0; v.__cgridCanvas = true;   // its card's own zoom   // its tile Fit's size at any zoom (00-start.js)
        if (was && was.opt) { var kc = prep(c, px).el; kc.setAttribute('inert', ''); setState(kc, c, { opt: was.opt }); host.replaceChild(kc, k); k = kc; }
        if (was && was.render) { var kr = fromRender(was.render); if (kr) { sameW(kr, k); host.replaceChild(kr, k); k = kr; } }
        var big = was ? null : largest(c); if (big) { var kb = fromRender(big); if (kb) { host.replaceChild(kb, k); k = kb; } else big = null; }   // a size of its own: its own width
        if (f0 && (was ? !was.plain : !differs(v, k))) {
          var opts = optionsOf(c), hit = was ? was.opt : null;
          for (var oi = 0; oi < opts.length && !hit && !was; oi++) {
            var k2 = prep(c, px).el; k2.setAttribute('inert', ''); setState(k2, c, { opt: opts[oi] }); host.replaceChild(k2, k);
            if (differs(v, k2)) { hit = opts[oi]; k = k2; } else { host.replaceChild(k, k2); }
          }
          var rhit = was ? was.render : null, rs = hit || was ? [] : rendersOf(c);
          for (var ri = 0; ri < rs.length && !rhit; ri++) {
            var k3 = fromRender(rs[ri]); if (!k3) continue; sameW(k3, k); host.replaceChild(k3, k);
            if (differs(v, k3)) { rhit = rs[ri]; k = k3; } else { host.replaceChild(k, k3); }
          }
          if (rhit && !hit) hit = { label: rhit.label };
          if (!was) probed[pk] = { plain: false, opt: rhit ? null : hit, render: rhit };
          if (hit) f0.__shows = true;
          // One state in every view of a card (the owner's, 21 December 2026: Light drew a dropdown open, Dark, which
          // the change does not reach, its default): a view the probe found nothing in draws the state another view found.
          if (hit) { f0.__state = { opt: rhit ? null : hit, render: rhit }; Array.prototype.forEach.call(f0.querySelectorAll('.cc-wi-view'), function (o) { if (o !== v && o.__still) restate(o, c, f0.__state); }); }
          else if (f0.__state) { var ks = stateEl(c, px, f0.__state); if (ks) { sameW(ks, k); host.replaceChild(ks, k); k = ks; } }
          v.__still = !hit; v.__k = k;
          sayDrawn(f0, hit ? hit.label : (f0.__state ? (f0.__state.render || f0.__state.opt || {}).label || '' : ''));
          // Said on the card: the variant drawn, or that this mode does not read the token (only another mode does).
          // Each mode it does not change in is named (the owner's, 21 December 2026: segmentedControl said Light only, though Dark did not change either).
          var md = v.getAttribute('data-label') || '', a0 = f0, tag = f0.querySelector('.cc-wi-still[data-m="' + md + '"]');
          if (!hit && md && !tag && !f0.querySelector('.cc-wi-unseen:not(.cc-wi-still)')) { var sp = document.createElement('span'); sp.className = 'cc-wi-unseen cc-wi-still'; sp.setAttribute('data-m', md); sp.textContent = 'Unchanged in ' + md; sp.title = 'Drawn in ' + md + ', no part of it reads this token: it reads it in another mode, or in a state or part this drawing does not hold.'; f0.querySelector('.cc-cgrid-name').appendChild(sp); }
        } else if (f0) { v.__still = false; v.__k = k; f0.__shows = true; var shownR = was ? was.render : big; sayDrawn(f0, shownR ? shownR.label : ''); if (!was) probed[pk] = { plain: true, render: big }; var t0 = f0.querySelector('.cc-wi-still[data-m="' + (v.getAttribute('data-label') || '') + '"]'); if (t0) t0.remove(); }
        // A mode the change does not reach says so at its own corner, beside its name (the owner's, 21 December 2026:
        // "Dark · Unchanged"), not on the card's head.
        var tg = (v.getAttribute('data-tag') || v.getAttribute('data-label') || '').replace(/ · Unchanged$/, ''); if (v.__still) tg += ' · Unchanged'; v.setAttribute('data-tag', tg);
        if (HL) { v.__hlFor = null; v.__hlTodo = true; if (hlIO) hlIO.observe(v); else markHits(v, k); }   // read when near the screen
        return px ? host : k;
      };
      var todo = [];
      var lazyIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { var v = e.target; if (!e.isIntersecting) return; lazyIO.unobserve(v); if (v.__lazyK && v.contains(v.__lazyK) && !v.hidden) { var k = v.__lazyK; v.__lazyK = null; cgridFit(v, k); } }); }, { rootMargin: '100% 0px' }) : null;
      // The first card's top on the first value field's (the owner's, 21 December 2026), when the two sides stand side by
      // side: their heads differ by their controls' heights, so the room under the cards' head is measured, not set.
      var alignTop = function () {
        var g = root.querySelector('.cc-wi-grid'), ff = root.querySelector('.cc-wi-form .cc-wi-mode-field') || root.querySelector('.cc-wi-form .cc-input');
        if (!g || !ff) return; g.style.marginTop = '';
        // The two heads one height, their lines on one line (the owner's, 21 December 2026), when side by side.
        var lh = root.querySelector('.cc-wi-form .pg-inspect-head'), rh = root.querySelector('.cc-wi-head');
        if (lh && rh) { lh.style.minHeight = rh.style.minHeight = ''; var lr = lh.getBoundingClientRect(), rr = rh.getBoundingClientRect(); if (lr.right <= rr.left) { var H = Math.ceil(Math.max(lr.height, rr.height)); lh.style.boxSizing = rh.style.boxSizing = 'border-box'; lh.style.minHeight = rh.style.minHeight = H + 'px'; } }
        var gr = g.getBoundingClientRect(), fr = ff.getBoundingClientRect();
        if (fr.right > gr.left || !gr.height) return;   // stacked (a narrow panel): the cards under the values, no matching
        var d = Math.round(fr.top - gr.top); if (d > 0 && d < 64) g.style.marginTop = d + 'px';
      };
      if (typeof ResizeObserver === 'function') { var alignRO = new ResizeObserver(function () { if (!root.isConnected) { alignRO.disconnect(); return; } alignTop(); }); alignRO.observe(root); }
      // Tiles side by side, as many as fit the row (the owner's, 21 December 2026: one a row left half of it empty): at a
      // breakpoint, a column as wide as its screen. A screen wider than the row (a desktop in a narrow panel) takes the
      // row, drawn smaller.
      var gridMin = function () {
        var g = root.querySelector('.cc-wi-grid'); if (!g) return;
        var v = root.querySelector('.cc-wi-view:not([hidden])'), px = v ? screenOf(v) : 0, both = shown === BOTH;
        if (!px || both) { g.style.removeProperty('--cc-cgrid-min'); return; }
        g.style.setProperty('--cc-cgrid-min', 'max(28rem, ' + Math.ceil(px + 2 * 56) + 'px)');   // never narrower than the grid's own least (08-foundations.css)   // a screen's own width at Fit, whatever the zoom (a tile's size is Fit's); 56: a tile's room round it (00-start.js)
      };
      var keyOf = function (v, c) { return c.id + '|' + (v.getAttribute(AX ? AX.attr : 'data-m') || v.getAttribute('data-m') || '') + '|' + screenOf(v) + '|' + ALSO.map(function (a) { return alsoNow[a.attr]; }).join(','); };
      // The views of the modes not shown drawn while the page is idle (the owner's, 22 December 2026: the first switch to
      // a mode drew its 74 cards, 1.5 seconds): one at a time, so a click is never kept waiting; fitted when shown.
      var preRun = 0, prefill = function () {
        if (preRun) return;
        var idle = window.requestIdleCallback || function (f) { return setTimeout(function () { f({ timeRemaining: function () { return 8; } }); }, 50); };
        var step = function (dl) {
          preRun = 0; if (!root.isConnected) return;
          var left = Array.prototype.filter.call(root.querySelectorAll('.cc-wi-item .cc-wi-view[hidden]'), function (v) { return v.__pk !== keyOf(v, BY[v.closest('.cc-wi-item').getAttribute('data-c')]); });
          while (left.length && dl.timeRemaining() > 6) {
            var v = left.shift(), f = v.closest('.cc-wi-item'), c = BY[f.getAttribute('data-c')];
            var old = v.firstElementChild; if (old) old.remove();
            var lab = v.getAttribute('data-label') || '', tg = lab && f.querySelector('.cc-wi-still[data-m="' + lab + '"]'); if (tg) tg.remove();
            v.__pk = keyOf(v, c); v.__ret = place(v, c); v.__lazyK = v.__ret;
          }
          if (left.length) preRun = idle(step);
        };
        preRun = idle(step);
      };
      var fill = function () {
        Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-item'), function (f) {
          var c = BY[f.getAttribute('data-c')];
          f.classList.remove('is-wide'); Array.prototype.forEach.call(f.querySelectorAll('.cc-wi-view'), function (v) { v.style.height = ''; });
          // A view drawn already in the same mode, breakpoint and choice is kept and only fitted again to its room (the
          // owner's, 22 December 2026: a switch of mode drew all 74 cards anew, 1 to 2.4 seconds); the others drawn anew.
          Array.prototype.forEach.call(f.querySelectorAll('.cc-wi-view'), function (v) {
            if (v.hidden) return;
            var key = keyOf(v, c);
            // what it was fitted to, or is to be (a view off screen not fitted yet, 00-start.js), or was placed as
            var kept = [v.__cgridK, v.__lazyK, v.__ret].filter(function (e) { return e && v.contains(e); })[0];
            // Kept: its width as the fit sets it now, never one an earlier room or a hidden draw left on it (the owner's,
            // 22 December 2026: calendar wider in Light than in Dark, side by side).
            if (v.__pk === key && kept) { if (!screenOf(v)) { if (!(c.id in FIXW) && v.clientWidth) { var kk = kept, w1 = kk.style.width; kk.style.width = ''; var au1 = kk.offsetWidth; if (au1 && au1 < v.clientWidth - 1) FIXW[c.id] = 0; else { kk.style.width = 'max-content'; FIXW[c.id] = Math.max(Math.ceil(kk.offsetWidth) || 0, 20 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)); } kk.style.width = w1; } v.__cgridW = FIXW[c.id] || 0; kept.style.width = ''; } todo.push([v, kept]); return; }
            var old = v.firstElementChild; if (old) old.remove();
            var lab = v.getAttribute('data-label') || '', tg = lab && f.querySelector('.cc-wi-still[data-m="' + lab + '"]'); if (tg) tg.remove();   // said again as it is drawn
            v.__pk = key; v.__ret = place(v, c); todo.push([v, v.__ret]);   // each drawn to the room it has: half a stage in Both
          });
        });
        // Every view placed first, then each fitted: the grid's columns set once for all of them.
        // A component no state or variant of which shows the change, while another listed does, is left out (the owner's,
        // 21 December 2026: Icon listed for a save button's saved colour, which Figma offers every icon, though only
        // the button's saved state paints it): its link is Figma's offer, not where the token is seen. Not one listed
        // for a cause of its own (Not used in the code, Only on hover or focus).
        var tiles = Array.prototype.slice.call(root.querySelectorAll('.cc-wi-item'));
        // Those the change does not reach in the mode shown come last (the owner's, 21 December 2026), the ones it changes first.
        var shownLab = ((MODES.filter(function (m) { return m.value === shown; })[0]) || {}).label || '';
        tiles.forEach(function (t) { t.style.order = t.querySelector(shown === BOTH || !shownLab ? '.cc-wi-still' : '.cc-wi-still[data-m="' + shownLab + '"]') ? '1' : ''; });
        if (tiles.some(function (t) { return t.__shows; })) tiles.forEach(function (t) {
          var why = t.querySelector('.cc-wi-unseen:not(.cc-wi-still)') || t.querySelector('.cc-wi-still');   // one no view of shows the change: left out
          t.hidden = !t.__shows && !!why && !/hover/.test(why.textContent);   // "Not used in the code" too: an empty card (the owner's, 21 December 2026)
        });
        alignTop();
        var cnt = root.querySelector('.cc-wi-head .cc-count'); if (cnt && cnt.childNodes[1]) cnt.childNodes[1].nodeValue = String(tiles.filter(function (t) { return !t.hidden; }).length);
        // Only the cards on or near the screen fitted now, the rest as they scroll near (the owner's, 21 December 2026: a
        // switch of mode measured 74 cards, 6 to 13 seconds): their places read first, then fitted, one layout for all.
        gridMin();
        var due = todo.filter(function (x) { return !x[0].closest('.cc-wi-item[hidden]'); }), vh = window.innerHeight || 800;
        var near = due.map(function (x) { var r = x[0].getBoundingClientRect(); return r.bottom > -vh && r.top < vh * 2; });
        due.forEach(function (x, i) { if (near[i] || !lazyIO) { x[0].__lazyK = null; cgridFit(x[0], x[1]); } else { x[0].__lazyK = x[1]; lazyIO.observe(x[0]); } });
        todo = [];
        if (zoomSay) zoomSay();
        prefill();   // the others, as a breakpoint or a choice changed, drawn again while idle
      };
      // After (the switch on, as it opens): the values tried; Before: the components as they are, the same views. The views
      // are drawn in one mode at a time, the page's own as it opens, and the one whose field is being changed.
      // Zoom: every view drawn again at the scale chosen. The field shows the scale drawn now (Fit's, when on Fit); its −
      // and + step it by 10, the arrow goes back to Fit.
      // A view's breakpoint name (All) stays at its corner while what is drawn pans under it (the owner's, 21 December
      // 2026): moved back by as far as the view has scrolled.
      // A view's breakpoint name (All) stays at its corner while what is drawn pans under it (the owner's, 21 December
      // 2026): moved back by as far as the view has scrolled.
      Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-view'), function (v) {
        v.addEventListener('scroll', function () { v.style.setProperty('--cc-wi-sx', v.scrollLeft + 'px'); v.style.setProperty('--cc-wi-sy', v.scrollTop + 'px'); }, { passive: true });
      });
      // A component's views side by side (All) pan together (the owner's, 21 December 2026): a drag, a finger or a sideways
      // scroll moves every view of its tile as far, in the same frame.
      var panViews = function (v) { return Array.prototype.filter.call(v.parentNode.children, function (o) { return o.classList.contains('cc-wi-view') && !o.hidden; }); };
      var zoomAll = root.querySelector('.cc-wi-zoom-all'), gridEl = root.querySelector('.cc-wi-grid');
      // A card's zoom, a multiple of its Fit: the page's one zoom, as the theme editor's and the Playground's (the owner's,
      // 27 December 2026), down its stage's bottom right: back to Fit once zoomed, in above out, the level in their tips.
      var TZ = zoomHTML('cc-wi-tz');
      Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-item'), function (t) { t.__z = 0; var st = t.querySelector('.cc-wi-stage'); if (st) st.insertAdjacentHTML('beforeend', TZ); });
      var zoomNow = function (t) { return (t && t.__z) || 1; };
      // The scale a card is really drawn at (the owner's, 21 December 2026: a card at Fit said 100% while drawn at 37%):
      // its Fit's times its zoom, from its first view shown.
      var fitOf = function (t) { var v = t && t.querySelector('.cc-wi-view:not([hidden])'); return (v && v.__cgridFit) || 1; };
      var realOf = function (t) { return fitOf(t) * zoomNow(t); };
      var zoomSay = function () {
        var any = false;
        Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-item'), function (t) { if (t.__z) any = true; var bx = t.querySelector('.cc-wi-tz'); if (!bx) return;
          var pct = Math.round(realOf(t) * 100) + '%', vs = t.querySelectorAll('.cc-wi-view:not([hidden])'), last = vs[vs.length - 1];
          bx.querySelector('[data-zoom="reset"]').hidden = !t.__z;
          bx.querySelector('[data-zoomby="1"]').title = 'Zoom in (' + pct + ')'; bx.querySelector('[data-zoomby="-1"]').title = 'Zoom out (' + pct + ')';
          if (last) bx.setAttribute('data-cc-scheme', /dark/.test(getComputedStyle(last).colorScheme) ? 'dark' : 'light');   // in the mode of the stage it stands on
        });
        if (zoomAll) zoomAll.hidden = !any;
      };
      var sayRaf = 0, saySoon = function () { if (!sayRaf) sayRaf = requestAnimationFrame(function () { sayRaf = 0; zoomSay(); }); };
      Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-view'), function (v) { v.__onFit = saySoon; });   // said again once each is fitted
      // Only that card's views are drawn again: the others are not touched.
      var zoomTo = function (t, z) {
        if (!t) return;
        z = z ? Math.max(WI_ZMIN, Math.min(WI_ZMAX, z)) : 0; if (Math.abs(z - 1) < 0.005) z = 0;   // its Fit
        t.__z = z;
        Array.prototype.forEach.call(t.querySelectorAll('.cc-wi-view'), function (v) { v.__cgridZoom = z; if (!v.hidden && v.__cgridK && v.contains(v.__cgridK)) { v.style.height = ''; cgridFit(v, v.__cgridK); } });
        zoomSay();
      };
      var hlBtn = root.querySelector('.cc-wi-hl-btn');
      // Only After has changes to outline: on Before the check waits, off, and what was chosen comes back with After.
      var hlSay = function () { var on = root.querySelector('.cc-wi-cmp').getAttribute('aria-checked') === 'true'; hlBtn.disabled = !on; root.classList.toggle('cc-wi-hl', HL && on); };
      if (hlBtn) {
        new MutationObserver(hlSay).observe(root.querySelector('.cc-wi-cmp'), { attributes: true, attributeFilter: ['aria-checked'] });
        hlBtn.addEventListener('change', function () { HL = hlBtn.checked; hlSay(); if (HL) markAll(); });
      }
      if (zoomAll) zoomAll.addEventListener('click', function (e) { e.preventDefault(); Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-item'), function (t) { if (t.__z) zoomTo(t, 0); }); });
      if (gridEl) {
        // A pinch (Ctrl or Cmd with the wheel) zooms by how far it moved, a frame at a time, the point under the pointer
        // kept under it.
        var pinchZ = null, pinchAt = null;
        var pinchT = null;
        gridEl.addEventListener('wheel', function (e) {
          if (!(e.ctrlKey || e.metaKey)) return;   // a plain wheel or trackpad scrolls the page, never pans (the owner's, 21 December 2026)
          var t = e.target.closest('.cc-wi-item'); if (!t) return;   // the card under the pointer
          e.preventDefault();
          if (pinchT && pinchT !== t) pinchZ = null;
          var from = pinchZ == null ? zoomNow(t) : pinchZ, step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
          pinchZ = Math.max(WI_ZMIN, Math.min(WI_ZMAX, from * Math.exp(-step * 0.01))); pinchT = t;
          if (!pinchAt) requestAnimationFrame(function () { zoomTo(pinchT, pinchZ); pinchZ = null; pinchAt = null; });
          pinchAt = true;
        }, { passive: false });
        gridEl.addEventListener('click', function (e) {
          var b = e.target.closest('.cc-wi-tz button'); if (!b) return;
          e.preventDefault(); e.stopPropagation();
          var t = b.closest('.cc-wi-item'), st = +b.getAttribute('data-zoomby') || 0;
          // − and + step the real scale by 10 (37% → 40%, 50%), the arrow back to Fit.
          var real = realOf(t), to = st > 0 ? Math.floor(real * 10 + 1e-6) / 10 + 0.1 : Math.ceil(real * 10 - 1e-6) / 10 - 0.1;
          zoomTo(t, st ? Math.max(0.1, to) / fitOf(t) : 0);
        });
        // Ctrl or Cmd with 0 over the components: back to Fit (the browser's own zoom elsewhere).
        root.addEventListener('keydown', function (e) { var t = gridEl.querySelector('.cc-wi-item:hover'); if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '0' && t && t.__z) { e.preventDefault(); zoomTo(t, 0); } });
        // Panning: a drag on a component moves what is drawn in its view, across and down; the panel scrolls down when the
        // view itself cannot (the owner's, 21 December 2026: the tile is to look into, so a drag is the pan, as the space
        // bar held or the middle button is anywhere on the page).
        var pan = null, panned = false, touches = {}, pinch2 = null;
        // Two fingers on a phone or a tablet: a pinch, zooming as they part or close, a frame at a time (the owner's,
        // 21 December 2026: the mobile too). One finger is a drag, as the mouse's.
        var fingers = function () { return Object.keys(touches).map(function (k) { return touches[k]; }); };
        var apart = function (f) { return Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) || 1; };
        var spaceHeld = false;
        var spaceKey = function (e) {
          if (!root.isConnected) { ['keydown', 'keyup'].forEach(function (t) { window.removeEventListener(t, spaceKey, true); }); return; }   // the panel closed
          if (e.code !== 'Space') return;
          spaceHeld = e.type === 'keydown';
          // Over the components, the space bar pans them, never scrolls the panel a screen down.
          if (spaceHeld && gridEl.matches(':hover') && spaceOn()) e.preventDefault();
          readyNow();
        };
        window.addEventListener('keydown', spaceKey, true); window.addEventListener('keyup', spaceKey, true);
        var spaceOn = function () { return spaceHeld && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)); };
        var readyNow = function () { gridEl.classList.toggle('pg-pan-ready', spaceOn() && gridEl.matches(':hover')); };
        gridEl.addEventListener('pointerdown', function (e) {
          if (e.button !== 0 && e.button !== 1) return;
          var v = e.target.closest('.cc-wi-view'); if (!v) return;
          if (e.pointerType === 'touch') {
            touches[e.pointerId] = { x: e.clientX, y: e.clientY };
            var f2 = fingers();
            if (f2.length === 2) { pan = null; gridEl.classList.remove('pg-panning'); pinch2 = { d: apart(f2), t: v.closest('.cc-wi-item'), z: zoomNow(v.closest('.cc-wi-item')) }; e.preventDefault(); return; }
          }
          e.preventDefault(); e.stopPropagation();
          var sc = gridEl.closest('.cc-panel-body') || document.scrollingElement;
          pan = { x: e.clientX, y: e.clientY, v: v, vs: panViews(v).map(function (o) { return { o: o, l: o.scrollLeft, t: o.scrollTop }; }), sc: sc, st: sc ? sc.scrollTop : 0 }; panned = false;
          gridEl.setPointerCapture(e.pointerId); gridEl.classList.add('pg-panning');
        }, true);
        gridEl.addEventListener('pointermove', function (e) {
          if (e.pointerType === 'touch' && touches[e.pointerId]) touches[e.pointerId] = { x: e.clientX, y: e.clientY };
          if (pinch2) {
            var f3 = fingers(); if (f3.length < 2) return;
            var to = pinch2.z * apart(f3) / pinch2.d;
            if (!pinch2.raf) pinch2.raf = requestAnimationFrame(function () { if (pinch2) { pinch2.raf = 0; zoomTo(pinch2.t, pinch2.to); } });
            pinch2.to = to; panned = true;
            return;
          }
          if (!pan) return;
          var dx = e.clientX - pan.x, dy = e.clientY - pan.y; if (Math.abs(dx) + Math.abs(dy) > 2) panned = true;
          var down = pan.v.scrollHeight > pan.v.clientHeight + 1;
          pan.vs.forEach(function (x) { x.o.scrollLeft = x.l - dx; if (down) x.o.scrollTop = x.t - dy; x.o.style.setProperty('--cc-wi-sx', x.o.scrollLeft + 'px'); x.o.style.setProperty('--cc-wi-sy', x.o.scrollTop + 'px'); });   // its name held in this frame (00-start.js)
          if (!down && pan.sc) pan.sc.scrollTop = pan.st - dy;
        }, true);
        var panEnd = function (e) {
          if (e && e.pointerType === 'touch') { delete touches[e.pointerId]; if (pinch2 && fingers().length < 2) pinch2 = null; }
          if (!pan) return; pan = null; gridEl.classList.remove('pg-panning'); readyNow();
        };
        gridEl.addEventListener('pointerup', panEnd, true); gridEl.addEventListener('pointercancel', panEnd, true);
        gridEl.addEventListener('click', function (e) { if (panned || spaceOn()) { e.preventDefault(); e.stopPropagation(); panned = false; } }, true);
        gridEl.addEventListener('auxclick', function (e) { if (e.button === 1) e.preventDefault(); }, true);
      }
      var cmp = root.querySelector('.cc-wi-cmp'), tried = {}, segB = root.querySelectorAll('.cc-wi-mode [data-v]');
      // The components open in the page's own mode, dark on a dark page (the owner's, 7 December 2026), and follow it when it turns.
      // It opens in the mode the page is in (the owner's, 9 December 2026): its light or dark, or its size.
      var pageMode = function () { var h = document.documentElement; if (AX && !AX.colour) { var cur = h.getAttribute(AX.attr) || ''; return (MODES.filter(function (m) { return m.value === cur; })[0] || MODES[0]).value; } var dark = h.getAttribute('data-cc-content') === 'dark'; var on = AX && AX.colour && SGModes.current(AX); if (on) return on.value; return (MODES.filter(function (m) { return modeDark(m.label) === dark; })[0] || MODES.filter(function (m) { return m.value === h.getAttribute(AX.attr); })[0] || MODES[0]).value; };
      var shown = MODES.length ? pageMode() : '';   // the mode the control center is in
      var boxes = Array.prototype.map.call(root.querySelectorAll('.cc-wi-mode-field'), function (box, i) { return { f: FIELDS[i], box: box, txt: box.querySelector('.cc-wi-val'), pk: box.querySelector('.cc-wi-pick'), undo: box.querySelector('.cc-wi-undo'), link: box.querySelector('.cc-wi-link'), num: box.querySelector('.cc-wi-num'), slide: box.parentNode.querySelector('.cc-wi-slide') || document.createElement('input'), steps: box.querySelectorAll('.cc-wi-step') }; });
      var drawn = null;
      var show = function () {
        var on = cmp.getAttribute('aria-checked') === 'true', both = shown === BOTH;
        Array.prototype.forEach.call(after, function (el) {
          // Each view in its own mode, its stage too: the Playground's checkered stage, light or dark by its color-scheme.
          var md = el.hasAttribute('data-m') ? el.getAttribute('data-m') : shown, t = tried[md]   // a mode whose value is '' (Desktop, the root's) is a mode too, never every one || (MODES.length ? '' : tried['']);
          if (AX && MODES.length) { el.hidden = !both && md !== shown; el.setAttribute(AX.attr, md); el.style.colorScheme = modeDark(el.getAttribute('data-label')) || modeDark(md) ? 'dark' : 'light'; }
          ALSO.forEach(function (a) { var v = alsoNow[a.attr]; el.setAttribute(a.attr, v); if (a.colour) el.style.colorScheme = modeDark(v) ? 'dark' : 'light'; });   // and in the mode and breakpoint chosen
          // Its name at its corner, every view in every choice (the owner's, 21 December 2026): its breakpoint and its mode.
          el.setAttribute('data-tag', [el.getAttribute('data-label') || ''].concat(ALSO.map(function (a) { var m = a.values.filter(function (x) { return x.value === alsoNow[a.attr]; })[0]; return m ? m.label : ''; })).filter(Boolean).join(' · ') + (el.__still ? ' · Unchanged' : ''));
          // An axis the token takes no value on (no switch for it): the page's own, so the components show as the control
          // center does, dark in a dark one (the owner's, 9 December 2026).
          (CC.axes || []).forEach(function (a) { if (!a.attr || (a.values || []).length < 2 || (AX && a.attr === AX.attr) || ALSO.indexOf(a) >= 0) return; var v = alsoPage(a); el.setAttribute(a.attr, v); if (a.colour) el.style.colorScheme = modeDark(v) ? 'dark' : 'light'; });
          if (el.__rw !== md) { el.__rw = md; rewire(el, md); }   // its aliases as they read in the mode it is drawn in: set once a mode (149 of them a view, each a style of its own)
          if (on && t && t !== (FIELDS.filter(function (f) { return f.key === md; })[0] || FIELDS[0]).now) el.style.setProperty(n.v, t); else el.style.removeProperty(n.v);
        });
        Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-stage'), function (sg) { sg.classList.toggle('is-both', both); });
        var lay = (both ? BOTH : shown) + '|' + (BP && BP !== AX ? alsoNow[BP.attr] : ''); if (lay !== drawn) { drawn = lay; fill(); }   // drawn again when the views shown change (a view hidden until now was never drawn), or the breakpoint's screen does
        boxes.forEach(function (b) {
          var v = on && tried[b.f.key] ? tried[b.f.key] : b.f.now;   // Before: the value it was; After: the one tried
          var lk = linkOf(v);
          if (readTyped(b.txt.value.trim()) !== v && document.activeElement !== b.txt) b.txt.value = shownAs(v);
          if (b.pk) { var h3 = lk ? linkHex(lk, b.f.key) : hexOf(v); if (h3) b.pk.value = h3; if (lk) b.pk.setAttribute('data-linked', lk); else b.pk.removeAttribute('data-linked'); }
          b.box.classList.toggle('is-linked', !!lk);
          // A link reads as the page's token pill (its exported name), not as {its name} typed; a click on it opens the
          // picker, as the field's square does, to choose another or go back to a colour.
          b.txt.hidden = !!lk; b.link.hidden = !lk;
          if (lk) { var ln = linkName(lk); if (b.link.getAttribute('data-for') !== ln) { b.link.setAttribute('data-for', ln); b.link.innerHTML = '<span class="cc-btn cc-btn--s cc-tk-alias" title="' + esc(ln) + '"><span class="cc-link-words cc-trunc-start"><bdi>' + esc(exportOf(ln)) + '</bdi></span></span>'; } }
          b.undo.hidden = !on || !tried[b.f.key] || tried[b.f.key] === b.f.now;
          // Before is the value it has: shown, never changed there (the owner's, 7 December 2026). Only After is tried.
          b.txt.readOnly = !on; if (b.pk) b.pk.disabled = !on; b.box.classList.toggle('is-before', !on);
          if (b.num) { var nv = numOf(v); if (nv && document.activeElement !== b.num) b.num.value = nv.n; if (nv) { b.slide.value = nv.n; ccRangeFill(b.slide); } b.num.readOnly = !on; b.slide.disabled = !on; Array.prototype.forEach.call(b.steps, function (x) { x.disabled = !on; }); }
        });
        Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-also [data-v]'), function (x) { var a = ALSO[+x.closest('.cc-wi-also').getAttribute('data-ax')], on2 = x.getAttribute('data-v') === alsoNow[a.attr]; if (x.closest('.cc-view-switch')) x.setAttribute('aria-pressed', on2 ? 'true' : 'false'); else segSelect(x, on2); });
        Array.prototype.forEach.call(segB, function (x) { if (x.closest('.cc-view-switch')) x.setAttribute('aria-pressed', x.getAttribute('data-v') === shown ? 'true' : 'false'); else segSelect(x, x.getAttribute('data-v') === shown); });
      };
      var loopsIn = function (md) {
        var view = root.querySelector('.cc-wi-view[data-m="' + md + '"]') || root.querySelector('.cc-wi-view'), at = {}, out = [];
        String((view && view.getAttribute('style')) || '').split(';').forEach(function (d) { var m = /^\s*(--[\w-]+)\s*:\s*var\(\s*(--[\w-]+)/.exec(d); if (m && m[1] !== n.v) at[m[1]] = m[2]; });
        Object.keys(at).forEach(function (k) { var x = k; for (var i = 0; i < 24 && x; i++) { x = at[x]; if (x === n.v) { out.push(k); break; } } });
        return out;
      };
      var set = function (b, val) { tried[b.f.key] = val; if (shown !== BOTH) shown = b.f.key; cmp.setAttribute('aria-checked', 'true'); show(); };   // a value typed is seen, in its mode: back to After
      boxes.forEach(function (b) {
        b.txt.addEventListener('input', function () { set(b, readTyped(b.txt.value.trim())); });
        b.txt.addEventListener('blur', function () { show(); });   // a link typed reads back as its name
        if (b.pk) {
          b.pk.addEventListener('input', function () { b.txt.value = b.pk.value; set(b, b.pk.value); });
          // The picker's System list: this field links to the token picked (itself: back to where it started).
          b.pk.addEventListener('cc-colour-token', function (e) { e.preventDefault(); if (e.detail.v !== n.v) PICKED[e.detail.v] = e.detail.name; set(b, e.detail.v === n.v ? '' : 'var(' + e.detail.v + ')'); });
          // The tokens that already read this one in the field's mode, however many steps away, are offered but not
          // taken: linked back, the three would point round in a circle and the browser would drop them all, nothing
          // changing (the owner's, 7 December 2026: Neutral 300 → badge/label/positive, which reads it in Dark).
          b.pk.addEventListener('cc-colour-open', function () { b.snap = tried[b.f.key] || ''; b.pk.setAttribute('data-loops', loopsIn(b.f.key).join(' ')); });
          b.pk.addEventListener('cc-colour-revert', function (e) { e.preventDefault(); set(b, b.snap || ''); });
        }
        if (b.num) {
          var tryNum = function (x, typed) { if (!isFinite(x)) return; x = Math.round(x * 1000) / 1000; var val = x + NUM.unit; if (!typed) b.num.value = x; b.txt.value = val; set(b, val === b.f.now ? '' : val); };   // the slider and − + write the number, even while it has the focus
          b.num.addEventListener('input', function () { if (b.num.value !== '') tryNum(parseFloat(b.num.value), true); });
          b.slide.addEventListener('input', function () { tryNum(parseFloat(b.slide.value)); });
          Array.prototype.forEach.call(b.steps, function (x) { x.addEventListener('click', function (e) { e.preventDefault(); var cur = numOf(tried[b.f.key] || b.f.now); tryNum((cur ? cur.n : 0) + NUM_STEP * +x.getAttribute('data-step')); }); });
        }
        b.box.addEventListener('focusin', function () { if (shown !== b.f.key && shown !== BOTH && MODES.length) { shown = b.f.key; show(); } });
        b.undo.addEventListener('click', function (e) { e.preventDefault(); set(b, ''); (b.num || b.txt).focus(); });
      });
      Array.prototype.forEach.call(segB, function (x) { x.addEventListener('click', function () { shown = x.getAttribute('data-v'); show(); }); });
      Array.prototype.forEach.call(root.querySelectorAll('.cc-wi-also [data-v]'), function (x) { x.addEventListener('click', function () { alsoNow[ALSO[+x.closest('.cc-wi-also').getAttribute('data-ax')].attr] = x.getAttribute('data-v'); show(); }); });
      if (MODES.length && typeof MutationObserver !== 'undefined') { var turn = new MutationObserver(function () { if (!root.isConnected) { turn.disconnect(); return; } if (shown !== BOTH && shown !== pageMode()) { shown = pageMode(); show(); } }); turn.observe(document.documentElement, { attributes: true, attributeFilter: ['data-cc-content', AX.attr || 'class'] }); }
      var fold = root.querySelector('.cc-wi-fold');
      if (fold) fold.addEventListener('click', function () { var open = fold.getAttribute('aria-expanded') !== 'true'; fold.setAttribute('aria-expanded', String(open)); root.querySelector('#cc-wi-changes').hidden = !open; });
      // A token of What changes opens its own panel, as its pill does in the token panel.
      root.addEventListener('click', function (e) { var a = e.target.closest('.cc-tk-alias[data-alias]'); if (a && tkPanelOpen) tkPanelOpen('tk:' + a.getAttribute('data-alias')); });
      cmp.addEventListener('click', function () { cmp.setAttribute('aria-checked', cmp.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); show(); });
      show(); zoomSay(); prefill();
      requestAnimationFrame(zoomSay);   // Fit's scale is known once the views are laid out
      if (boxes[0].pk) boxes[0].pk.focus({ preventScroll: true }); else focusIn(boxes[0].num || boxes[0].txt, root.closest('.cc-comp-panel-box'));
      return true;
    };
    tkMapHost.whatIf = function (name, from) { return whatIf(BY['t:' + name] || BY_VAR[name], from); };
    // The editor an address names (panel=tke:<name>): a link straight to it, as to every panel.
    tkEditOpen = function (key) { return !!tkMapHost.whatIf(String(key).replace(/^tke:/, ''), null); };
    tkMapHost.canTry = function (name) { return canEdit(BY['t:' + name] || BY_VAR[name]); };
    // The impact and its buttons sit on the filters' line, a row of the page's height saved for the columns.
    var head0 = sec.querySelector('.cc-tk-main > .cc-todo-head'); if (head0) head0.appendChild(reach);
    reach.addEventListener('click', function (e) {
      var dc = e.target.closest('[data-dep-detail]'); if (dc) { var x0 = BY[dc.getAttribute('data-dep-detail')]; if (x0) openTokenPanel(x0.name, dc); return; }
    });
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
      var d = '', hot = '', f = focus.id, on = lit && linkedTo(lit);
      Object.keys(at).forEach(function (k) {
        Object.keys(BY[k].reads).forEach(function (to) {
          var a = at[to], b = at[k]; if (!a || !b) return;
          // A component's products sit past its token columns: each joined to the chosen component alone (the owner's,
          // 7 December 2026: connected, but no line to show it), along a rail at the columns' top edge. It rises from the
          // component, runs under the token columns (seen only between them, at their top, never at a token's middle as a
          // token's own line meets it, so it is never read as coming from one) and comes down to the product.
          if (focus.kind === 'component' && BY[k].kind === 'product') {
            if (to !== f) return;
            var cc = cols.children, g1 = cc[1] && cc[1].getBoundingClientRect(), gl = cc[cc.length - 2] && cc[cc.length - 2].getBoundingClientRect(); if (!g1 || !gl) return;
            var rx1 = a.right - mb.left, ry1 = a.top + a.height / 2 - mb.top, rx2 = b.left - mb.left, ry2 = b.top + b.height / 2 - mb.top, rail = 0.5;
            var in1 = g1.left - mb.left, out1 = gl.right - mb.left, m1 = (rx1 + in1) / 2, m2 = (out1 + rx2) / 2;
            var rp = 'M' + rx1.toFixed(1) + ' ' + ry1.toFixed(1) + 'C' + m1.toFixed(1) + ' ' + ry1.toFixed(1) + ' ' + m1.toFixed(1) + ' ' + rail + ' ' + in1.toFixed(1) + ' ' + rail
              + 'L' + out1.toFixed(1) + ' ' + rail + 'C' + m2.toFixed(1) + ' ' + rail + ' ' + m2.toFixed(1) + ' ' + ry2.toFixed(1) + ' ' + rx2.toFixed(1) + ' ' + ry2.toFixed(1);
            if (on ? (on[k] || k === f) && (on[to] || to === f) : true) hot += rp; else d += rp;
            return;
          }
          if (a.left === b.left) {   // an alias pointing at another in its own column: an arc on the column's left edge, so the chain never breaks (the owner's, 6 December 2026)
            var ex = a.left - mb.left, ya = a.top + a.height / 2 - mb.top, yb = b.top + b.height / 2 - mb.top, bow = Math.min(28, 8 + Math.abs(yb - ya) / 8);
            var arc = 'M' + ex.toFixed(1) + ' ' + ya.toFixed(1) + 'C' + (ex - bow).toFixed(1) + ' ' + ya.toFixed(1) + ' ' + (ex - bow).toFixed(1) + ' ' + yb.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + yb.toFixed(1);
            if (on ? (on[k] || k === f) && (on[to] || to === f) : k === f || to === f) hot += arc; else d += arc;
            return;
          }
          if (a.left > b.left) { var sw = a; a = b; b = sw; }   // drawn from the one on the left, whichever reads the other
          var x1 = a.right - mb.left, y1 = a.top + a.height / 2 - mb.top, x2 = b.left - mb.left, y2 = b.top + b.height / 2 - mb.top, mx = (x1 + x2) / 2;
          var p = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + mx.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
          if (on ? (on[k] || k === f) && (on[to] || to === f) : k === f || to === f) hot += p; else d += p;   // chosen, only its own lines marked; a pressed node lights its whole path (the owner's, 6 December 2026)   // one kind of line: what Figma or the code binds, the panel says (the owner's, 6 December 2026)
        });
      });
      // Over the chosen path, short dashes drift from left to right: a change flowing from the token to what it reaches
      // (the owner's, 6 December 2026). Every path is drawn from its left end, so the drift runs that way.
      svg.innerHTML = '<path class="cc-dep-line" d="' + d + '"/><path class="cc-dep-line is-hot" d="' + hot + '"/><path class="cc-dep-flow" d="' + hot + '"/>';
    };
    // What a node pressed in the map lights: itself and every node linked to it either way, as far as the map shows.
    var lit = null, linkedTo = function (id) { var on = {}; on[id] = 1; ['reads', 'readBy'].forEach(function (dir) { walk(BY[id], dir, 12).forEach(function (l) { l.forEach(function (x) { on[x.id] = 1; }); }); }); return on; };
    var light = function (id) {
      lit = id && BY[id] ? id : null; var on = lit && linkedTo(lit);
      map.classList.toggle('is-lighting', !!lit);
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node[data-node]'), function (x) { var k = x.getAttribute('data-node'); x.classList.toggle('is-lit', !!lit && (!!on[k] || k === focus.id)); var b = x.querySelector('[data-dep-lit]'); if (b) b.setAttribute('aria-pressed', k === lit ? 'true' : 'false'); });
      // Each product's number counts only the lit components' places in it, so it follows what is pressed (the owner's, 6 December 2026).
      var litComps = lit ? Object.keys(on).concat([focus.id]).map(function (k) { return BY[k]; }).filter(function (b) { return b && b.kind === 'component'; }) : null;
      var counts = litComps ? products(litComps) : NOW, figs = litComps ? inFigma(litComps) : NOW_FIGMA;
      Array.prototype.forEach.call(cols.querySelectorAll('.cc-dep-node[data-node^="p:"] .cc-dep-places'), function (el) { var k = el.closest('[data-node]').getAttribute('data-node').slice(2); el.innerHTML = placesHTML(k, counts, figs); });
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
    var pick = function (id) { lit = null; focus = id && BY[id] ? BY[id] : null; };
    // A token chosen while components are listed (or the other way round) turns the list to its kind, so the chosen one is
    // always in the first column; the page draws the map again with its filter.
    var go = function (id) { pick(id); if (focus && focus.kind !== listing() && tkMapHost.setList) { tkMapHost.setList(focus.kind + 's'); return; } draw(); tkMapHost.link(); };   // its own address, beside the view (the owner's, 3 December 2026)
    // The search is the columns' own, as the Components list finds (the owner's, 3 December 2026): the first column's
    // finds any token or component to choose, the ones that reach the most first, and each other column's narrows its
    // own nodes.
    // A press on a node the search found keeps the search, so the node is there to be chosen (the owner's, 10 December
    // 2026: it emptied on the press and the node went before the click).
    var inCol = function (col) { return function (t) { return col.contains(t); }; };
    var finders = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.querySelectorAll('.cc-dep-col');
      Array.prototype.forEach.call(hs, function (h, i) {
        var col = cs[i]; if (!col || !col.querySelector('.cc-dep-node')) return;   // a column with nothing in it has nothing to find
        // The first column finds in its own list, a token or a component as the List filter says (the owner's, 6 December
        // 2026); Enter chooses the first one found.
        if (!i) { var kind0 = listing(); columnFind(h, 'Find a ' + kind0, { input: function (w) { narrow(col, w, kind0 + 's'); }, keep: inCol(col), enter: function () { var f = col.querySelector('.cc-dep-node:not([hidden]) [data-dep]'); if (f) f.click(); } }); return; }
        var say = h.querySelector('.cc-dep-col-label').textContent.toLowerCase();
        columnFind(h, 'Find in ' + say, { input: function (w) { narrow(col, w, say); }, keep: inCol(col) });
      });
    };
    // A column narrowed to the nodes whose name holds what was typed; nothing found says so, as the Components list does
    // (the owner's, 3 December 2026).
    var narrow = function (col, w, say) {
      var n = 0;
      Array.prototype.forEach.call(col.querySelectorAll('.cc-dep-node'), function (x) { var b = x.querySelector('[data-dep], [data-dep-detail]'), k = BY[x.getAttribute('data-node') || (b && (b.getAttribute('data-dep') || b.getAttribute('data-dep-detail')))]; x.hidden = !!w && !!k && !findsIn(codeName(k) + ' ' + k.name + ' ' + k.sub, w); if (!x.hidden) n++; });
      var none = col.querySelector('.cc-dep-none'); if (!none) { none = document.createElement('div'); none.className = 'cc-dep-none'; col.appendChild(none); }
      none.innerHTML = n ? '' : searchEmptyHTML(say); none.hidden = !!n;
      lines();
    };
    box.addEventListener('click', function (e) {
      var ed = e.target.closest('[data-dep-edit]'); if (ed) { whatIf(BY[ed.getAttribute('data-dep-edit')], ed); return; }
      var d = e.target.closest('[data-dep-detail]'); if (d) { var x = BY[d.getAttribute('data-dep-detail')]; if (x.kind === 'token') openTokenPanel(x.name, d); else openComponentPanel(x.name, '#' + cid(x.name), null, null, d); return; }
      if (e.target.closest('[data-dep-off]')) { go(null); return; }
      var l = e.target.closest('[data-dep-lit]'); if (l) { var id = l.getAttribute('data-dep-lit'); light(lit === id ? null : id); return; }   // pressed again, the whole map back
      var b = e.target.closest('[data-dep]'); if (b) { go(b.getAttribute('data-dep')); }
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && focus && !e.target.closest('input')) { e.preventDefault(); if (lit) light(null); else go(null); } });   // the light first, then the choice   // Escape lets the choice go too
    map.addEventListener('scroll', lines, true);   // the map, and each column as it scrolls on its own
    // The page scrolls first, then each column (the owner's, 27 December 2026): with the title and
    // the filters stuck, as on every page, the heads and their columns fill the window under them.
    // Each head as wide as the column under it, so it starts where its nodes start (the owner's, 6 December 2026).
    var alignHeads = function () {
      var hs = heads.querySelectorAll('.cc-dep-col-head'), cs = cols.children;
      Array.prototype.forEach.call(cs, function (c) { if (!c.classList.contains('cc-dep-col')) return; var st = getComputedStyle(c); c.style.setProperty('--cc-dep-node-w', (c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)) + 'px'); });   // the column's right line on its nodes' right edge, not past its scrollbar's room
      Array.prototype.forEach.call(hs, function (h, i) { var c = cs[i], col = c && c.classList.contains('cc-dep-col'); if (col && hs.length === cs.length) { h.style.flex = 'none'; h.style.width = c.getBoundingClientRect().width + 'px'; } else { h.style.flex = ''; h.style.width = ''; } if (col) h.style.setProperty('--cc-dep-node-w', c.style.getPropertyValue('--cc-dep-node-w')); else h.style.removeProperty('--cc-dep-node-w'); });   // its search as wide as the nodes under it, not their scrollbar too, chosen or not
    };
    function fit() {
      if (!shown() || !body.offsetHeight) return;   // measured only where it shows
      var mb = map.getBoundingClientRect(), main = sec.closest('.cc-main') || document.body, below = (sec.getBoundingClientRect().bottom - mb.bottom) + (parseFloat(getComputedStyle(sec).marginBottom) || 0) + (parseFloat(getComputedStyle(main).paddingBottom) || 0), under = mb.bottom - body.getBoundingClientRect().bottom;   // the page's own room under the map, and the map's under its columns
      var bar = sec.querySelector('.cc-tk-main > .cc-todo-head'), stuck = [sec.querySelector(':scope > h2'), bar].reduce(function (n, x) { return n + (x && getComputedStyle(x).position === 'sticky' ? x.offsetHeight - 1 : 0); }, 0);   // the title and the filters under it, each one pixel over the next
      map.style.setProperty('--cc-dep-room', Math.max(240, window.innerHeight - stuck - (body.getBoundingClientRect().top - mb.top) - below - under) + 'px');
      pageFirst();
    }
    // A wheel or a trackpad down over a column moves the page until its foot, and what is left of it the column; up, the
    // browser's own way: the column to its top, then the page. A finger has no wheel: the columns hold still until then
    // (is-page-first, 08-foundations.css).
    var pageLeft = function () { var e = document.scrollingElement; return e.scrollHeight - e.clientHeight - e.scrollTop; };
    function pageFirst() { map.classList.toggle('is-page-first', shown() && pageLeft() > 1); }
    window.addEventListener('scroll', pageFirst, { passive: true });
    cols.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.deltaY <= 0 || Math.abs(e.deltaX) > e.deltaY) return;
      var left = pageLeft(); if (left <= 1) return;
      var by = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY, col = e.target.closest('.cc-dep-col');
      e.preventDefault(); window.scrollBy({ top: Math.min(by, left), behavior: 'instant' });
      if (by > left && col) col.scrollTop += by - left;
    }, { passive: false });
    window.addEventListener('resize', function () { fit(); alignHeads(); stack(); lines(); });
    window.addEventListener('cc:titled', fit);   // the title's height settled (38)
    if (window.ResizeObserver) new ResizeObserver(fit).observe(sec.querySelector('.cc-tk-main > .cc-todo-head'));   // the filters on two lines, or what a choice reaches beside them
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); alignHeads(); lines(); }).observe(map);
    // The Tokens page drives it: it draws when its view is the map, and hands it the pick from the address it opened on.
    // What a token reaches, as the map's columns list it, for its panel to say the same in the same order (the owner's,
    // 6 December 2026): its alias tokens however far, the components, the products and their places, its impact.
    tkMapHost.reach = function (name) {
      var n = BY['t:' + name] || BY_VAR[name]; if (!n) return null;
      var down = walk(n, 'readBy', 12), cs = flat(down, 'component').sort(byName), p = products(cs);
      return { aliases: flat(down, 'token').map(function (x) { return x.name; }), components: cs.map(function (x) { return x.name; }), products: Object.keys(p).sort(function (a, b) { return p[b] - p[a] || a.localeCompare(b); }).map(function (k) { return { name: k, places: p[k] }; }), hasProducts: HAS_PRODUCTS };
    };
    var centre = false;
    tkMapHost.pick = function (id) { pick(id); centre = true; };
    tkMapHost.draw = draw;
    tkMapHost.focusId = function () { return focus ? focus.id : null; };
    tkMapHost.key = function () { return !focus ? '' : (focus.kind === 'token' ? 'token=' + encodeURIComponent(focus.name).replace(/%2F/g, '/') : 'component=' + encodeURIComponent(focus.name)); };
    tkMapHost.ready();
  })();
