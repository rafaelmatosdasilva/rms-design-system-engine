  // ── The components' map: what each is built from, what uses it, and how far a change to it reaches ─────────────────
  // Read from DATA.componentLinks (component-links.mjs, the same reading the contracts and the audit keep), and drawn by
  // the page's one map (09-map-of-nodes.js): in a component's Dependencies, the component in the middle, and on the
  // Components page, where its first column lists every component. What was not read is said, never counted as unused.
  var MAP_SVG = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + VIEW_MARK.map + '</svg>';
  function linksOf(name) { var l = DATA.componentLinks; return l && Object.prototype.hasOwnProperty.call(l, name) ? l[name] : null; }
  function hasLinks(name) { return !!linksOf(name); }
  function compMapHash(name) { return '#components?view=map' + (name ? '&component=' + encodeURIComponent(name) : ''); }
  // The components, and the products, prototypes and templates that place them, as nodes: each reads what it holds.
  // src: every link, or only the ones 'code' or 'figma' has, as the map's Source filter says (the owner's, 1 January
  // 2027: a filter, never words beside the map). A product and a prototype are code, a template is a Figma page.
  function compGraph(src) {
    var kept = compGraph._by = compGraph._by || {}, key = src || 'all'; if (kept[key]) return kept[key];
    var by = kept[key] = {}, L = DATA.componentLinks || {}, node = function (id, kind, name) { return by[id] || (by[id] = { id: id, kind: kind, name: name, reads: {}, readBy: {}, places: {} }); };
    Object.keys(L).forEach(function (n) { node('c:' + n, 'component', n).links = L[n]; });
    Object.keys(L).forEach(function (n) {
      var me = by['c:' + n];
      (L[n].from || []).forEach(function (l) { var to = by['c:' + l.name]; if (!to || (src && !linkIn(l, src))) return; me.reads[to.id] = l; to.readBy[me.id] = l; });
      [['product', 'p:', L[n].products, 'code'], ['prototype', 'x:', L[n].prototypes, 'code'], ['template', 't:', L[n].templates, 'figma']].forEach(function (k) {
        if (src && src !== k[3]) return;
        (k[2] || []).forEach(function (u) { var p = node(k[1] + u.name, k[0], u.name), l = { name: n, in: [k[3]] }; if (u.key) p.key = u.key; if (u.places) p.places[n] = u.places; p.reads[me.id] = l; me.readBy[p.id] = l; });
      });
    });
    return by;
  }
  function linkIn(l, src) { return l.in.some(function (k) { return src === 'code' ? k === 'code' || k === 'drawn' : k === 'figma' || k === 'slot'; }); }
  // The Source filter is there only where a choice changes something: some link is in one of the two alone.
  function hasSources() {
    if (hasSources._is == null) { var L = DATA.componentLinks || {}, all = [].concat.apply([], Object.keys(L).map(function (n) { return L[n].from || []; })), some = function (a, b) { return all.some(function (l) { return linkIn(l, a) && !linkIn(l, b); }); }; hasSources._is = all.some(function (l) { return linkIn(l, 'code'); }) && all.some(function (l) { return linkIn(l, 'figma'); }) && (some('code', 'figma') || some('figma', 'code')); }
    return hasSources._is;
  }
  var COMP_SOURCE = [['all', 'All'], ['code', 'In code'], ['figma', 'In Figma']];
  // A filter of the maps: its chip and its list, as the page's other filters. options: [[value, word, count]].
  function mapChip(id, label, options) {
    return '<span class="cc-chip-dd" data-map-chip="' + id + '"><button type="button" class="cc-chip cc-chip--menu" aria-haspopup="listbox" aria-expanded="false" aria-controls="cc-map-' + id + '" aria-pressed="false"><span class="cc-chip-label">' + esc(label) + '</span><span class="cc-chip-word"></span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button><span class="cc-select-list" id="cc-map-' + id + '" role="listbox" aria-label="' + esc(label) + '" tabindex="-1" hidden>'
      + options.map(function (x, i) { return '<span class="cc-dd-option" role="option" id="cc-map-' + id + '-' + i + '" data-map-option="' + x[0] + '" aria-selected="false"><span>' + esc(x[1]) + '</span>' + (x[2] == null ? '' : countHTML(x[2])) + '</span>'; }).join('') + '</span></span>';
  }
  // Which one is on, said on the chip; pressed, its list; an option chosen, chose(its value).
  function mapChipSay(el, v, n) {
    if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll('[data-map-option]'), function (x) { var on = x.getAttribute('data-map-option') === v; x.setAttribute('aria-selected', on ? 'true' : 'false'); if (on) el.querySelector('.cc-chip-word').textContent = x.firstChild.textContent; });
    el.querySelector('.cc-chip--menu').setAttribute('aria-pressed', v === 'all' ? 'false' : 'true'); el.querySelector('.cc-chip-n').innerHTML = v === 'all' || n == null ? '' : countHTML(n);
  }
  function mapChipWire(host, chose) {
    host.addEventListener('click', function (e) {
      var m = e.target.closest('[data-map-chip] > .cc-chip--menu'); if (m) { mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      var x = e.target.closest('[data-map-option]'); if (!x) return;
      var el = x.closest('[data-map-chip]'); mxMenu(el.querySelector('.cc-chip--menu'), false, true); chose(el.getAttribute('data-map-chip').split('-')[0], x.getAttribute('data-map-option'));
    });
  }
  // What a change to a component reaches: the components one step away, the ones through those, and the products and
  // screens (templates and prototypes) that place any of them.
  function compReach(name, src) {
    var memo = compReach._m = compReach._m || {}, key = (src || 'all') + ':' + name; if (memo[key]) return memo[key];
    var by = compGraph(src), me = by['c:' + name], up = mapWalk(by, me, 'readBy'), az = function (a, b) { return a.name.localeCompare(b.name); };
    var direct = mapFlat(up.slice(0, 1), 'component').sort(az), far = mapFlat(up.slice(1), 'component'), all = direct.concat(far), hold = {}; all.forEach(function (x) { hold[x.id] = 1; });
    var outside = function (kind) {
      return mapFlat(up, kind).map(function (p) { return { node: p, own: !!p.reads[me.id], places: p.places[name] || 0, by: Object.keys(p.reads).filter(function (k) { return hold[k]; }).length }; })
        .sort(function (a, b) { return b.own - a.own || b.places - a.places || b.by - a.by || az(a.node, b.node); });
    };
    return memo[key] = { direct: direct, far: far, components: all.length, products: outside('product'), screens: outside('template').concat(outside('prototype')) };
  }
  function countWords(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  // The reach in a few words: what it reaches, or that nothing read uses it. "No use found" when something that could
  // use it was not read: never "nothing" on a reading that was short.
  function reachSay(name) {
    var r = compReach(name), l = linksOf(name), screens = function (k) { return r.screens.filter(function (s) { return s.node.kind === k; }).length; };
    var parts = [r.components && countWords(r.components, 'component'), r.products.length && countWords(r.products.length, 'product'), screens('template') && countWords(screens('template'), 'template'), screens('prototype') && countWords(screens('prototype'), 'prototype')].filter(Boolean);
    if (!parts.length) return { say: l.unused === true ? 'Nothing uses it' : l.unused ? 'No use found' : 'No component uses it', sub: l.unused && l.unused !== true ? 'not everything could be read' : '' };
    return { say: 'Reaches ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]), sub: [r.direct.length ? countWords(r.direct.length, 'uses it directly', 'use it directly') : '', l.notRead ? 'may be more' : ''].filter(Boolean).join(', ') };
  }
  function depsOpen(n) { return n.kind === 'component' ? (HAS_PAGE[n.name] ? '#' + cid(n.name) + '/' + AREA_SLUG.deps : '') : n.kind === 'product' ? (n.key ? '#products?panel=' + encodeURIComponent('prod:' + n.key) : '') : n.kind === 'template' ? '#templates' : '#prototypes'; }
  // A node of the map: its name whole, on two lines when long, how it is linked under it, and its arrow once it is lit.
  function compNode(n, how, tag, sub) {
    var go = how === 'pick' || how === 'self' ? '' : depsOpen(n), name = esc(n.name).replace(/([a-z0-9])([A-Z])/g, '$1<wbr>$2');
    return mapNode(n, how === 'self' ? 'at' : how, { cls: n.kind === 'component' && n.links.unused === true ? 'is-unused' : '', title: n.name, tag: tag ? '<span class="cc-dep-places" title="' + esc(tag.title) + '">' + countHTML(tag.n) + '</span>' : '',
      words: '<span class="cc-dep-words"><span class="cc-dep-name">' + name + '</span>' + (sub ? '<span class="cc-dep-sub">' + esc(sub) + '</span>' : '') + '</span>',
      acts: go ? cellActsHTML([{ icon: USERS_ARROW, label: 'Open ' + n.name, title: 'Open', attrs: ' data-dep-open="' + esc(go) + '"' }]) : '' });
  }
  // The columns of one component. self: whether it has a column of its own in the middle (in its page), or stands chosen
  // in the list before them (on the Components page).
  function compColumns(name, self, src) {
    var by = compGraph(src), me = by['c:' + name], r = compReach(name, src), low = mapFlat(mapWalk(by, me, 'reads'), 'component').sort(function (a, b) { return (!!me.reads[b.id]) - (!!me.reads[a.id]) || a.name.localeCompare(b.name); });
    var times = function (l) { return l && l.times > 1 && src !== 'figma' ? { n: '\u00d7' + l.times, title: 'Times its code places it' } : null; }, heads = [], cols = [];
    var col = function (label, list, none) { heads.push(list.length ? mapHead(label, list.length) : mapHead(label)); cols.push('<div class="cc-dep-col">' + (list.length ? list.join('') : '<p class="cc-dep-nothing">' + esc(none) + '</p>') + '</div>'); };
    var short = !!(me.links.unread) && src !== 'figma', unsure = me.links.unused && me.links.unused !== true;
    col('Built from', low.map(function (x) { return compNode(x, '', times(me.reads[x.id]), me.reads[x.id] ? '' : 'through others'); }), short ? 'Not known' : 'No other component');
    if (self) { heads.push(mapHead('This component')); cols.push('<div class="cc-dep-col">' + compNode(me, 'self') + '</div>'); }   // no arrow: its page is the one open
    col('Uses it', r.direct.map(function (x) { return compNode(x, '', times(me.readBy[x.id])); }), unsure || me.links.notRead ? 'None found' : 'No component');
    col('Through those', r.far.map(function (x) { return compNode(x, ''); }), 'Nothing further');
    var outside = function (x) { return compNode(x.node, '', x.places ? { n: x.places, title: 'Places it is used in directly' } : null, [x.node.kind === 'product' ? '' : x.node.kind === 'template' ? 'Template' : 'Prototype', x.own ? '' : 'through ' + countWords(x.by, 'component')].filter(Boolean).join(', ')); };
    if (compHas('product', src)) col('Product', r.products.map(outside), 'None found');
    if (compHas('template', src) || compHas('prototype', src)) col('Screen', r.screens.map(outside), 'None found');
    return { heads: heads.join(''), cols: cols.join(''), n: cols.length };
  }
  function compHas(kind, src) { var by = compGraph(src); return Object.keys(by).some(function (k) { return by[k].kind === kind; }); }
  function compFind(i, label) { return label === 'this component' ? null : { say: 'Find in ' + label, what: 'match' }; }
  // ── On a component's page ──
  // Under its name: how far a change reaches, in the page's small button, which opens Dependencies.
  function depsSummaryHTML(c) {
    if (ALL || !hasLinks(c.name)) return '';
    var s = reachSay(c.name);
    return '<p class="cc-comp-reach"><button type="button" class="cc-btn cc-btn--s" data-area-go="deps">' + MAP_SVG + '<span class="cc-link-words">' + esc(s.say) + '</span>' + LINK_GO + '</button>' + (s.sub ? '<span>' + esc(s.sub) + '</span>' : '') + '</p>';
  }
  function depsHTML(c) {
    var l = linksOf(c.name), sec = function (label, list, say, go, words) { return list.length ? '<div class="cc-deps-sec"><h3>' + esc(label) + ' ' + countHTML(list.length) + '</h3>' + (say ? '<p>' + esc(say) + '</p>' : '') + namePills(list, go || 'data-dep-to', words) + '</div>' : ''; };
    var loop = l.loop ? l.loop.path.slice(0, -1) : [];
    // The tokens it reads itself, each opening the tokens' map on it: what a change to one of them reaches.
    var tokens = [], seen = {}; (c.allTokens || []).forEach(function (t) { var f = t.figma || t.var; if (f && !seen[f] && ALL_TOKENS.some(function (x) { return x.figma === f || x.var === f; })) { seen[f] = 1; tokens.push(f); } });
    var notes = [l.unread ? 'Built from may be short: ' + l.unread + '.' : '', l.notRead ? 'The reach may be longer: ' + countWords(l.notRead, 'other component') + ' could not be read whole.' : ''].filter(Boolean);
    return (hasSources() ? '<div class="cc-todo-head"><p class="pg-par-sum cc-todo-sum"><span class="cc-chips" role="group" aria-label="Filter"><span class="cc-sep" aria-hidden="true"></span>' + mapChip('source-' + cid(c.name), 'Source', COMP_SOURCE) + '</span></p></div>' : '')
      + '<div class="cc-deps-map"></div><div class="cc-deps-more">' + notes.map(function (n) { return '<p class="cc-deps-note">' + esc(n) + '</p>'; }).join('')
      + sec('Holds itself', loop, (l.loop && l.loop.in === 'figma' ? 'In Figma' : 'In the code') + ', each one holds the next and the last holds the first.')
      + sec('Beside it in stories', l.beside || [], 'Shown with it in a story, not built on it. Not counted in the reach.')
      + sec('Tokens it reads', tokens, 'Each opens the tokens’ map on what a change to it reaches.', 'data-dep-token', tkCodeOf) + '</div>';
  }
  function depsShow(area, c) {
    if (!area) return;
    if (!area._map) {
      area.innerHTML = depsHTML(c);
      var src = '', host = area.querySelector('.cc-deps-map'), M = area._map = nodeMap(host, {
        by: compGraph(), cls: 'cc-dep--comps', within: true, focus: function () { return compGraph(src)['c:' + c.name]; }, shown: function () { return !area.hidden && !!area.offsetParent; },
        words: function (n) { return n.name; }, find: compFind,
        // As tall as its longest column, and never taller than most of the window: a longer one scrolls.
        room: function (m) { var most = 0; Array.prototype.forEach.call(m.cols.children, function (x) { var h = 0; Array.prototype.forEach.call(x.children, function (y) { h += y.offsetHeight; }); most = Math.max(most, h + 2); }); return Math.min(most, Math.max(320, window.innerHeight * 0.7)); }
      });
      var draw = function () { var k = compColumns(c.name, true, src); M.from(compGraph(src)); M.draw(k.heads, k.cols, k.n); mapChipSay(area.querySelector('[data-map-chip]'), src || 'all'); };
      draw(); depsWire(area, M);
      mapChipWire(area, function (which, v) { src = v === 'all' ? '' : v; draw(); });
      // Where the columns do not fit (a phone), it opens on the component itself, what it is built from to its left.
      if (M.map.scrollWidth > M.map.clientWidth + 1) { var at = M.cols.children[1]; M.map.scrollLeft = at.offsetLeft - (M.map.clientWidth - at.offsetWidth) / 2; }
    }
    area._map.again();
  }
  // The presses both maps answer: a node's arrow, and a chip of a component or a token.
  function depsWire(host, M) {
    host.addEventListener('click', function (e) {
      var o = e.target.closest('[data-dep-open]'); if (o) { location.hash = o.getAttribute('data-dep-open'); return; }
      var c = e.target.closest('[data-dep-to]'); if (c) { var n = compGraph()['c:' + c.getAttribute('data-dep-to')], to = n && depsOpen(n); location.hash = to || compMapHash(c.getAttribute('data-dep-to')); return; }
      var t = e.target.closest('[data-dep-token]'); if (t) { location.hash = '#tokens?view=map&token=' + encodeURIComponent(t.getAttribute('data-dep-token')).replace(/%2F/g, '/'); return; }
      if (e.target.closest('[data-dep-off]') && M) M.light(null);   // the component itself, pressed: the whole map back
    });
    host.addEventListener('keydown', function (e) { if (e.key === 'Escape' && M && M.lit() && !e.target.closest('input')) { e.preventDefault(); M.light(null); } });
  }

  // ── On the Components page: the Map view beside Table and Grid ──
  // Every component in the first column, the one a change to reaches furthest first, and what the whole system shows
  // that one component's page cannot: the ones nothing uses and the ones that hold themselves.
  var COMP_SHOW = [['all', 'All'], ['unused', 'Nothing uses it'], ['unknown', 'No use found'], ['loops', 'Holds itself']];
  function compsMapHost(sec) {
    var by = compGraph(), ids = Object.keys(by).filter(function (k) { return by[k].kind === 'component' && (!DATA.scope || HAS_PAGE[by[k].name]); }), bar = sec.querySelector('.cc-cards-filter');
    var test = { all: function () { return true; }, unused: function (l) { return l.unused === true; }, unknown: function (l) { return !!l.unused && l.unused !== true; }, loops: function (l) { return !!l.loop; } };
    var listOf = function (k) { return ids.filter(function (id) { return test[k](by[id].links); }); }, far = function (id) { var r = compReach(by[id].name, src); return r.components * 1000 + r.products.length + r.screens.length; };
    var src = '', order = [], sorted = function () { order = ids.slice().sort(function (a, b) { return far(b) - far(a) || by[a].name.localeCompare(by[b].name); }); };   // the first column's, under the Source chosen
    sorted();
    var box = document.createElement('div'); box.className = 'cc-comps-map'; box.hidden = true; sec.appendChild(box);
    var chips = document.createElement('span'); chips.className = 'cc-chips'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter'); chips.hidden = true;
    var shows = COMP_SHOW.filter(function (x) { return x[0] !== 'unknown' || listOf('unknown').length; });   // No use found only where a reading was short
    chips.innerHTML = mapChip('show', 'Show', shows.map(function (x) { return [x[0], x[1], listOf(x[0]).length]; })) + (hasSources() ? mapChip('source', 'Source', COMP_SOURCE) : '') + '<button type="button" class="cc-mx-clear" data-comps-clear hidden>Clear filters</button>';
    bar.appendChild(chips);
    var show = 'all', focus = null, on = false;
    var M = nodeMap(box, {
      by: by, cls: 'cc-dep--comps', focus: function () { return focus; }, shown: function () { return on && !sec.hidden; }, words: function (n) { return n.name; },
      find: function (i, label) { return i ? compFind(i, label) : { say: 'Find a component', what: 'component', choose: true }; },
      room: function (m) { return mapPageRoom(m, sec, sec.querySelector('.cc-cards-head')); }
    });
    var NONE = { unused: 'Every component\nis used.', loops: 'No component\nholds itself.' };
    var draw = function (centre) {
      var list = order.filter(function (id) { return test[show](by[id].links); }); if (focus && list.indexOf(focus.id) < 0) focus = null;
      var k = focus ? compColumns(focus.name, false, src) : null, n = 1 + (k ? k.n : 3 + (compHas('product', src) ? 1 : 0) + (compHas('template', src) || compHas('prototype', src) ? 1 : 0));
      var tag = function (x) { var r = compReach(x.name, src).components; return r ? { n: r, title: 'Components a change to it reaches' } : null; };
      M.draw(mapHead('Component', list.length) + (k ? k.heads : ''), '<div class="cc-dep-col cc-dep-col--centre cc-dep-col--all">' + list.map(function (id) { return compNode(by[id], focus && focus.id === id ? 'at' : 'pick', tag(by[id])); }).join('') + '</div>'
        + (k ? k.cols : mapEmpty(list.length ? 'component' : 'none', list.length ? 'Select a component\nto see what a change to it reaches.' : NONE[show], n - 1)), n, centre);
      mapChipSay(chips.querySelector('[data-map-chip="show"]'), show, list.length); mapChipSay(chips.querySelector('[data-map-chip="source"]'), src || 'all');
      chips.querySelector('[data-comps-clear]').hidden = show === 'all' && !src;
    };
    var link = function () { setHashQuery({ component: focus ? focus.name : null, show: show === 'all' ? null : show, source: src || null }); };
    var source = function (v) { src = v; by = compGraph(src); M.from(by); focus = focus && by[focus.id]; sorted(); };
    var pick = function (id) { M.unlight(); focus = id && by[id] ? by[id] : null; draw(); link(); };
    mapChipWire(chips, function (which, v) { M.unlight(); if (which === 'show') show = v; else source(v === 'all' ? '' : v); draw(); link(); });
    chips.addEventListener('click', function (e) { if (!e.target.closest('[data-comps-clear]')) return; M.unlight(); show = 'all'; if (src) source(''); draw(); link(); });
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-dep-off]')) { pick(null); return; }
      var b = e.target.closest('[data-dep]'); if (b) pick(b.getAttribute('data-dep'));
    });
    depsWire(box, null);
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && focus && !e.target.closest('input')) { e.preventDefault(); if (M.lit()) M.light(null); else pick(null); } });   // the light first, then the choice
    window.addEventListener('cc:titled', M.fit);
    // The view shown, or another one: what its address names is chosen, and a page come back to starts where it opens.
    return { show: function (yes) {
      on = yes; box.hidden = !yes; chips.hidden = !yes; sec.classList.toggle('is-on-map', yes); if (!yes) return;
      var q = new URLSearchParams(location.hash.split('?')[1] || ''), at = by['c:' + q.get('component')], s = q.get('show'), f = hasSources() && /^(code|figma)$/.test(q.get('source')) ? q.get('source') : '';
      if (focus && at === focus && (s || 'all') === show && f === src) { M.again(); return; }
      M.unlight(); if (f !== src) source(f); focus = at ? by[at.id] : null; show = shows.some(function (x) { return x[0] === s; }) ? s : 'all'; draw(true);
    }, off: function () { setHashQuery({ component: null, show: null, source: null }); } };
  }
