  // Activity seen as a timeline: only what happened, where and when, a row a component, every source on it. What changed,
  // who and why are one click away, in the side panel. It draws the very rows of Activity's table (historyTable), so the
  // two never say a different thing, and it shares its filters.
  // Where a change comes from, said the same in the table, the timeline and the panels: first the source, in the Source
  // filter's own word, then what was done ("Code · Updated"), so what a filter leaves always opens on its word.
  var LOG_SOURCE = { code: 'Code', figma: 'Figma', intent: 'Intent layer', contracts: 'Contracts', docs: 'Documentation', decisions: 'Decisions', requests: 'Requests', audit: 'Audit', products: 'Products', themes: 'Themes' };
  var LOG_MARKS = {
    figma: '<path d="M8 1.75H5.9a2.08 2.08 0 0 0 0 4.17H8zM8 1.75h2.1a2.08 2.08 0 0 1 0 4.17H8zM8 5.92H5.9a2.08 2.08 0 0 0 0 4.16H8zM8 10.08H5.9A2.08 2.08 0 1 0 8 12.17z"/><circle cx="10.1" cy="8" r="2.08"/>',
    code: '<path d="M5.25 4.25 1.75 8l3.5 3.75M10.75 4.25 14.25 8l-3.5 3.75M9.1 3.25 6.9 12.75"/>',
    intent: '<path d="M8 2 14 5 8 8 2 5z"/><path d="M2 8.2 8 11.2l6-3"/><path d="M2 11.2 8 14.2l6-3"/>',
    contracts: '<rect x="2.5" y="2.25" width="11" height="11.5" rx="1.25"/><path d="M5.75 2.25V1.75h4.5v.5"/><path d="M5.25 6.75h5.5M5.25 9.75h3.25"/>',
    decisions: '<path d="M8 1.5v13"/><path d="M2.5 2.5h9l2 2-2 2h-9z"/><path d="M13.5 8.5h-9l-2 2 2 2h9z"/>',
    docs: '<path d="M8 4.25C6.5 3 4.5 2.75 2 3v9.5c2.5-.25 4.5 0 6 1.25 1.5-1.25 3.5-1.5 6-1.25V3c-2.5-.25-4.5 0-6 1.25z"/><path d="M8 4.25v9.5"/>',
    requests: '<path d="M8 1.5a4.75 4.75 0 0 0-2.75 8.6v1.65h5.5V10.1A4.75 4.75 0 0 0 8 1.5Z"/><path d="M5.75 14.25h4.5"/>',
    audit: '<circle cx="8" cy="8" r="6.25"/><path d="m5.4 8.15 1.85 1.85 3.4-3.75"/>',
    products: '<path d="M2.5 3h11v2.5h-11z"/><path d="M3.25 5.5v7a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1v-7"/><path d="M6.5 8.25h3"/>',
    themes: '<circle cx="8" cy="8" r="6.25"/><path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z"/>'
  };
  function logMark(k) { return '<svg class="tl-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + LOG_MARKS[k] + '</svg>'; }
  function logTag(k) { return '<span class="cc-status tl-pt tl-pt--in tl-pt--' + k + '">' + logMark(k) + '<span class="tl-what">' + esc(LOG_SOURCE[k]) + '</span></span>'; }
  // Whether a decision still holds: in force, in force with something to look at again, or replaced by a later one.
  function decState(key) {
    var d = DEC_ALL.filter(function (x) { return x.key === key; })[0]; if (!d) return null;
    if (d.status === 'replaced') { var n = DEC_ALL.filter(function (x) { return x.key === d.replacedBy; })[0]; return { k: 'off', mark: 'none', say: 'No longer in force', more: n && n.at ? 'Replaced on ' + dayShort(n.at) : '' }; }
    var due = d.until && new Date(d.until + 'T23:59:59') < new Date();
    if (due || (d.checks || []).length || d.changed || d.secondLook) return { k: 'again', mark: 'figma', say: 'In force, look at it again', more: due ? 'Due since ' + dayShort(d.until) : '' };
    return { k: 'on', mark: 'match', say: 'In force', more: d.until ? 'Look at it again on ' + dayShort(d.until) : '' };
  }
  function decStateHTML(key) { var h = decState(key); return h ? '<span class="pg-par-status pg-par--' + h.mark + ' tl-state"><span class="pg-par-sign" aria-hidden="true"></span>' + h.say + '</span>' + (h.more ? ' <span class="pg-dim tl-state-more">' + esc(h.more) + '</span>' : '') : ''; }
  // The card on top of a change's panel: what, why, who and when, each its label over its words, in the columns' names.
  function logFact(t, h) { return h ? '<div class="tl-fact"><h4 class="tl-lab">' + t + '</h4>' + h + '</div>' : ''; }
  function logLead(said, more, why, who, date) {
    var ln = function (h) { return '<p class="cc-il-line">' + h + '</p>'; };
    return panelCard('What', (said ? '<p class="cc-il-line tl-lead">' + said + '</p>' : '') + (more || '') + logFact('Why', why ? ln(esc(capital(why).replace(/\.?$/, '.'))) : '') +
      '<div class="tl-facts">' + (who === null ? '' : logFact('Author', ln(who && who.length ? esc(who.join(', ')) : '<span class="pg-dim">Not known</span>'))) + logFact('Date', ln(date ? esc(date) : '<span class="pg-dim">Not known</span>')) + '</div>', { lead: true });
  }
  // A related change, pressed in a panel, opens in its place: by the timeline that opened the panel.
  var LOG_OPEN = null;
  document.addEventListener('click', function (e) { var b = LOG_OPEN && e.target.closest && e.target.closest('[data-tl-open]'); if (b) LOG_OPEN(+b.getAttribute('data-tl-open'), document.querySelector('.tl [data-tl-i="' + b.getAttribute('data-tl-open') + '"]')); });
  // sec: the page (or a component's area) whose table was just drawn. ROWS: its rows. RELEASES: [{ v, at, commits }].
  // only: a component's name, on its own page. Answers whether a row passes the filters it adds (Author, Status), and opens a row.
  function activityTimeline(sec, ROWS, RELEASES, only) {
    var DAY = 864e5, REAL = {}; COMPONENTS.forEach(function (c) { REAL[c.name] = 1; });
    // What it listens to on the window goes with its page, when that is let go (dropBuilt)
    var listen = function (type, fn, how) { window.addEventListener(type, fn, how); var home = sec.closest('[id^="c-"]'); if (home) (home._offs = home._offs || []).push(function () { window.removeEventListener(type, fn, how); }); };
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var ago = function (n) { return new Date(today.getTime() - n * DAY); };
    var daysAgo = function (t) { var d = new Date(t); d.setHours(12, 0, 0, 0); return Math.round((today - d) / DAY); };
    var day = function (d) { return dayShort(d.toISOString()); };
    var q = new URLSearchParams((location.hash.split('?')[1] || ''));
    var S = { on: q.get('view') === 'timeline', ms: 0, all: false, who: '', st: '', focus: null };
    // ── What is drawn ── a row's changes, each at its day: the same thing done to the same component on one day is one mark
    var it = [], byKey = {}, linked = {}, LINKS = [], tied = {}, ACROSS = [];
    ROWS.forEach(function (x) {
      if (isNaN(Date.parse(x.at))) return;
      var a = daysAgo(x.at), on = only ? [only] : x.names.concat(x.tokens ? ['Tokens'] : []); if (!on.length) on = ['System'];
      on.forEach(function (c) {
        var k = [c, a, x.chip, x.act, x.key || ''].join('|'), o = byKey[k];
        if (o) { o.l.push(x); return; }
        o = byKey[k] = { i: it.length, c: c, l: [x], a: a, src: x.chip, act: x.act, holds: x.key && /^dec:/.test(x.key) ? decState(x.key.slice(4)) : null, from: [], to: [] };
        it.push(o); if (x.key) linked[x.key] = o;
      });
    });
    if (!only) RELEASES.forEach(function (r) { it.push({ i: it.length, c: 'System', rel: r, l: [], a: daysAgo(r.at), src: 'code', act: 'Released ' + r.v, from: [], to: [] }); });
    it.forEach(function (o) {
      o.say = LOG_SOURCE[o.src] + ' · ' + o.act;
      o.tag = o.say + (o.l.length > 1 ? ' × ' + o.l.length : '') + (o.holds && o.holds.k === 'off' ? ', replaced' : o.holds && o.holds.k === 'again' ? ', look again' : '');
      o.full = o.c + ': ' + o.say + (o.l.length > 1 ? ', ' + o.l.length + ' changes' : '') + (o.holds ? ', ' + o.holds.say.toLowerCase() : '') + ', ' + day(ago(o.a));
    });
    // Which change led to which, only where it is known: a change in the code to its release, a decision to the one that replaced it
    var tie = function (a, b) { if (a && b && a !== b && a.to.indexOf(b) < 0) { a.to.push(b); b.from.push(a); var l = [a, b]; LINKS.push(l); if (a.c === b.c) (tied[a.c] = tied[a.c] || []).push(l); else ACROSS.push(l); } };
    it.forEach(function (o) {
      if (o.rel) return;
      o.l.forEach(function (x) { if (x.release) tie(o, it.filter(function (y) { return y.rel && y.rel.v === x.release.k; })[0]); });
      var d = o.holds && o.holds.k === 'off' && DEC_ALL.filter(function (z) { return 'dec:' + z.key === o.l[0].key; })[0]; if (d && d.replacedBy) tie(o, linked['dec:' + d.replacedBy]);
    });
    // Everything before it that led to it, and everything after it that came of it
    var chain = function (o) { var seen = {}, go = function (n, w) { n[w].forEach(function (m) { if (!seen[m.i]) { seen[m.i] = 1; go(m, w); } }); }; seen[o.i] = 1; go(o, 'from'); go(o, 'to'); return seen; };
    var whoOf = function (o) { var out = []; o.l.forEach(function (x) { x.who.forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); }); return out; };
    var icon = function (o) { return logMark(o.src); };
    // The same mark and colour beside each source in its filter, and beside the one chosen
    var markSources = function () {
      var chip = srcChip(), list = chip && document.getElementById(chip.getAttribute('aria-controls')); if (!chip || !list) return;
      var mark = function (k) { return '<span class="tl-src tl-pt--' + k + '" aria-hidden="true">' + logMark(k) + '</span>'; }, on = 'all';
      Array.prototype.forEach.call(list.querySelectorAll('[data-chip]'), function (o) { var k = o.getAttribute('data-chip'); if (o.getAttribute('aria-selected') === 'true') on = k; if (LOG_MARKS[k] && !o.querySelector('.tl-src')) o.insertAdjacentHTML('afterbegin', mark(k)); });
      var w = chip.querySelector('.cc-chip-word'), had = chip.querySelector('.tl-src'), want = LOG_MARKS[on] ? on : '';
      if ((had ? had.getAttribute('data-k') : '') !== want) { if (had) had.remove(); if (want) { w.insertAdjacentHTML('beforebegin', mark(want)); chip.querySelector('.tl-src').setAttribute('data-k', want); } }
    };
    var srcChip = function () { return Array.prototype.filter.call(bar.querySelectorAll('.cc-chip--menu'), function (b) { return b.querySelector('.cc-chip-label').textContent === 'Source'; })[0]; };
    var isNew = function (o) { return !!o.rel || o.act === 'Created'; };
    var kindOf = function (c) { return !c || c === 'All' ? '' : c === 'Tokens' || c === 'System' ? c : 'Components'; }, affIn = function (a, c) { return a === 'All' || a === c || a === 'Components' && kindOf(c) === a; };
    var NAMES = []; it.forEach(function (o) { if (NAMES.indexOf(o.c) < 0) NAMES.push(o.c); });
    // ── A story, down the page ── one item's changes, newest first: in its panel, and in a component's own Activity
    var ln = function (t) { return t ? '<p class="cc-il-line">' + t + '</p>' : ''; }, dim = function (t) { return '<span class="pg-dim">' + esc(t) + '</span>'; };
    var relHTML = function (r) { return r.commits.map(function (c) { return ln(esc(c.subject) + (c.short ? ' <code>' + esc(c.short) + '</code>' : '')); }).join(''); };
    var story = function (l) {
      var was = 0;
      return '<ol class="tl-story"><li class="tl-step tl-step--now"><span class="tl-step-day">Today</span><span class="tl-step-mark" aria-hidden="true"><i></i></span><span></span></li>' + l.map(function (o) {
        var gap = o.a - was, h = Math.round(Math.min(96, gap * 2)); was = o.a;
        return (gap > 0 ? '<li class="tl-gap" style="height:' + h + 'px" aria-hidden="true"><span></span><span class="tl-gap-line"></span><span></span></li>' : '') +
          '<li class="tl-step"><span class="tl-step-day">' + day(ago(o.a)) + '</span><span class="tl-step-mark"><span class="tl-src tl-src--big tl-pt--' + o.src + (isNew(o) ? ' tl-src--new' : '') + '">' + icon(o) + '</span></span>' +
          '<div class="tl-step-body"><strong>' + esc(o.say) + '</strong><div class="tl-step-what">' + (o.rel ? relHTML(o.rel) : o.l.map(function (x) { return x.what; }).join('')) + '</div>' + (whoOf(o).length ? '<p class="tl-step-by">' + esc(whoOf(o).join(', ')) + '</p>' : '') + '</div></li>';
      }).join('') + '</ol>';
    };
    // ── One card a change: the page's own side panel ── headed by the tag that opened it: its words, its mark, its colour
    var tags = function (l, o) { return l.length ? '<ul class="tl-tags">' + l.slice().sort(function (a, b) { return b.a - a.a; }).map(function (y) { return '<li><button type="button" class="tl-ref cc-status tl-pt tl-pt--in tl-pt--' + y.src + (isNew(y) ? ' tl-pt--new' : '') + (gone(y) ? ' tl-pt--off' : '') + '" data-tl-open="' + y.i + '">' + icon(y) + '<span class="tl-what">' + esc(y.tag) + '</span></button><span class="pg-dim">' + (y.c === o.c || y.rel ? '' : esc(y.c) + ', ') + esc(day(ago(y.a))) + '</span></li>'; }).join('') + '</ul>' : ''; };
    function gone(y) { return !!y.holds && y.holds.k === 'off'; }
    var timeOf = function (at) { return whenShort(at); };
    var show1 = function (id, title, body, from, o) {
      LOG_OPEN = open;
      CC.openPanel({ id: 'cc-tl-panel', title: title, crumbs: ['Governance', 'Activity'], body: body, from: from });
      var h = o && document.querySelector('#cc-tl-panel .cc-panel-head'); if (!h) return;
      var p = h.querySelector('.cc-panel-purpose'); if (p) p.textContent = o.c;
      h.querySelector('h2').innerHTML = '<span class="tl-src tl-src--head tl-pt--' + o.src + (isNew(o) ? ' tl-src--new' : '') + '">' + icon(o) + '</span>' + esc(o.say);
    };
    function open(i, from) { var o = it.filter(function (y) { return y.i === i; })[0]; if (o) openItem(o, from); }
    function openItem(o, from) {
      if (o.rel) {
        var n = o.rel.commits.length;
        show1(o.i, o.say, logLead(n + (n === 1 ? ' change' : ' changes') + ' released', relHTML(o.rel), '', null, timeOf(o.rel.at)) + panelCard('Affects', ln('The whole system')), from, o); return;
      }
      var x = o.l[0], one = o.l.length === 1;
      if (one && x.key) { fcOpenKey(x.key, from); return; }   // a decision, or a change made through the engine: its own card
      var body = one ? logLead(x.said, x.more, '', x.who, timeOf(x.at))
        : logLead(o.l.length + ' changes', '<div class="tl-many">' + o.l.map(function (y) { return '<div>' + ln(y.said) + (y.more || '') + ln(dim([y.who.join(', '), timeOf(y.at)].filter(Boolean).join(' · '))) + '</div>'; }).join('') + '</div>', '', whoOf(o), day(ago(o.a)));
      show1(o.i, o.say, body + panelCard('Came from', tags(o.from, o)) + panelCard('Led to', tags(o.to, o)) + panelCard('Affects', ln(x.affects)) + panelCard('Where', o.l.map(function (y) { return y.place || ''; }).filter(function (h, n, a) { return h && a.indexOf(h) === n; }).join('')), from, o);
      if (typeof pillLinks === 'function') { var m = document.getElementById('cc-tl-panel'); if (m) pillLinks(m); }
    }
    // Everything that ever happened to one of them, newest first, whatever the period and the filters
    function openAll(c, from) { show1('all', c, panelCard('History', story(it.filter(function (o) { return o.c === c; }).sort(function (a, b) { return a.a - b.a; }))), from); }
    // A row of the table opens the one change it is
    var openRow = function (x, from) { var o = it.filter(function (y) { return y.l.indexOf(x) >= 0; })[0]; if (o) openItem({ i: o.i, c: o.c, l: [x], a: o.a, src: o.src, act: o.act, say: o.say, holds: o.holds, from: o.from, to: x.release || x.key ? o.to : [] }, from); };
    // ── The page ──
    if (!sec.querySelector(':scope > .cc-todo-head')) return null;   // a component drawn off the page to be tried has no head yet
    var box = sec.querySelector(':scope > .pg-cards'), bar = sec.querySelector(':scope > .cc-todo-head'), chips = bar.querySelector('.cc-chips');
    var R3 = function (x, y, w) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="3.75" rx=".75"/>'; };
    var CLOCK = R3(1.75, 2.38, 7.5) + R3(5.75, 6.13, 8.5) + R3(2.75, 9.88, 7.5);
    chips.insertAdjacentHTML('beforebegin', viewSwitchHTML([{ v: 'table', label: 'Table', mark: 'table' }, { v: 'timeline', label: 'Timeline', mark: CLOCK }], 'View', S.on ? 'timeline' : 'table', 'data-tl-view'));
    bar.querySelector('.pg-par-sum').classList.add('tl-bar');
    var tl = document.createElement('div'); tl.className = 'tl'; tl.hidden = true;
    var ar = function (d) { return '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>'; };
    tl.innerHTML =
      '<span class="tl-period cc-hidden-text" aria-live="polite"></span>' +
      '<div class="tl-chart" role="group" aria-label="Timeline of the changes, a row a component. Drag, scroll sideways or click a date to move in time. Enter on a row opens all its history. Arrow keys move between the changes, Enter opens one."></div>' +
      '<div class="tl-float" hidden></div><div class="tl-foot"></div>';

    sec.insertBefore(tl, box);
    var SRC = {}; Object.keys(LOG_SOURCE).forEach(function (k) { SRC[LOG_SOURCE[k]] = k; });
    var words = function () { var o = { Source: 'All', Affects: 'All' }; Array.prototype.forEach.call(bar.querySelectorAll('.cc-chip--menu'), function (b) { o[b.querySelector('.cc-chip-label').textContent] = b.querySelector('.cc-chip-word').textContent; }); return o; };
    // Author: the third filter, a person at a time, in the table and in the timeline
    var whoDD = document.createElement('span'), whoId = 'cc-f-' + (sec.id || 'history') + (only ? '-' + cid(only) : '') + '-who', whoAll = it, clearWho = bar.querySelector('[data-pb-clear]');
    var PEOPLE = whoAll.reduce(function (l, o) { return l.concat(whoOf(o)); }, []).filter(function (p, i, a) { return p && a.indexOf(p) === i; }).sort(function (a, b) { return a.localeCompare(b); });
    var byWho = function (o) { return (!S.who || whoOf(o).indexOf(S.who) >= 0) && stOk(o.holds, S.st); };
    var rowOf = function (tr) { return ROWS[+tr.getAttribute('data-log-n')]; };
    var passes = function (x) { return (!S.who || x.who.indexOf(S.who) >= 0) && (!S.st || stOk(x.key && /^dec:/.test(x.key) ? decState(x.key.slice(4)) : null, S.st)); };
    whoDD.className = 'cc-chip-dd';
    whoDD.innerHTML = '<button type="button" class="cc-chip cc-chip--menu" data-who-menu aria-haspopup="listbox" aria-expanded="false" aria-controls="' + whoId + '" aria-pressed="false"><span class="cc-chip-label">Author</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
      '<span class="cc-select-list" id="' + whoId + '" role="listbox" aria-label="Author" tabindex="-1" hidden>' + [''].concat(PEOPLE).map(function (p, i) { return '<span class="cc-dd-option" role="option" id="' + whoId + '-' + i + '" data-who="' + esc(p) + '" aria-selected="' + !i + '"><span>' + esc(p || 'All') + '</span><span class="cc-count"></span></span>'; }).join('') + '</span>';
    if (PEOPLE.length > 1) chips.insertBefore(whoDD, clearWho && clearWho.parentElement === chips ? clearWho : null);
    var whoSay = function () {
      stSay();
      var f = words(), src = SRC[f.Source];
      var n = function (p) {
        if (S.on) return whoAll.filter(function (o) { return (!p || whoOf(o).indexOf(p) >= 0) && (!src || o.src === src) && affIn(f.Affects, o.c); }).length;
        return ROWS.filter(function (x) { var a = f.Affects; return (!p || x.who.indexOf(p) >= 0) && (!src || x.chip === src) && (a === 'All' || x.names.indexOf(a) >= 0 || a === 'Components' && x.names.length > 0 || a === 'Tokens' && x.tokens); }).length;
      };
      var m = whoDD.querySelector('[data-who-menu]'), w = m.querySelector('.cc-chip-word'), k = n(S.who); if (w.textContent !== (S.who || 'All')) w.textContent = S.who || 'All';
      m.setAttribute('aria-pressed', String(!!S.who)); m.querySelector('.cc-chip-n').innerHTML = S.who ? countHTML(k) : '';
      Array.prototype.forEach.call(whoDD.querySelectorAll('[data-who]'), function (o) { var p = o.getAttribute('data-who'), c = n(p); o.setAttribute('aria-selected', String(p === S.who)); o.querySelector('.cc-count').outerHTML = countHTML(c); o.hidden = !!p && !c && p !== S.who; });
    };
    // State: whether a decision still holds. Beside the others only while Source says Decisions, the one thing it is true of
    var stDD = document.createElement('span'), stId = whoId + '-st', STATES = [['', 'All'], ['on', 'In force'], ['again', 'Look at it again'], ['off', 'No longer in force']];
    var stOk = function (h, st) { return !st || !!h && (st === 'on' ? h.k !== 'off' : h.k === st); };   // one to look at again is in force all the same
    stDD.className = 'cc-chip-dd'; stDD.hidden = true;
    stDD.innerHTML = '<button type="button" class="cc-chip cc-chip--menu" data-st-menu aria-haspopup="listbox" aria-expanded="false" aria-controls="' + stId + '" aria-pressed="false"><span class="cc-chip-label">Status</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
      '<span class="cc-select-list" id="' + stId + '" role="listbox" aria-label="State" tabindex="-1" hidden>' + STATES.map(function (p, i) { return '<span class="cc-dd-option" role="option" id="' + stId + '-' + i + '" data-st="' + p[0] + '" aria-selected="' + !i + '"><span>' + p[1] + '</span><span class="cc-count"></span></span>'; }).join('') + '</span>';
    chips.insertBefore(stDD, clearWho && clearWho.parentElement === chips ? clearWho : null);
    var stSay = function () {
      var f = words(), dec = f.Source === 'Decisions'; if (!dec) S.st = ''; if (stDD.hidden === dec) stDD.hidden = !dec; if (!dec) return;
      var l = whoAll.filter(function (o) { return o.src === 'decisions' && (!S.who || whoOf(o).indexOf(S.who) >= 0) && affIn(f.Affects, o.c); }), n = function (st) { return l.filter(function (o) { return stOk(o.holds, st); }).length; };
      var m = stDD.querySelector('[data-st-menu]'), w = m.querySelector('.cc-chip-word'), t = STATES.filter(function (p) { return p[0] === S.st; })[0][1]; if (w.textContent !== t) w.textContent = t;
      if (m.getAttribute('aria-pressed') !== String(!!S.st)) m.setAttribute('aria-pressed', String(!!S.st)); m.querySelector('.cc-chip-n').innerHTML = S.st ? countHTML(n(S.st)) : '';
      Array.prototype.forEach.call(stDD.querySelectorAll('[data-st]'), function (o) { var p = o.getAttribute('data-st'); if (o.getAttribute('aria-selected') !== String(p === S.st)) o.setAttribute('aria-selected', String(p === S.st)); o.querySelector('.cc-count').outerHTML = countHTML(n(p)); });
    };
    stDD.addEventListener('click', function (e) {
      var m = e.target.closest('[data-st-menu]'), o = e.target.closest('[data-st]'); if (!m && !o) return; e.stopPropagation();
      if (m) { stSay(); mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      S.st = o.getAttribute('data-st'); mxMenu(stDD.querySelector('[data-st-menu]'), false, true); whoDone();
    });
    whoDD.addEventListener('click', function (e) {
      var m = e.target.closest('[data-who-menu]'), o = e.target.closest('[data-who]'); if (!m && !o) return; e.stopPropagation();
      if (m) { whoSay(); mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      S.who = o.getAttribute('data-who'); mxMenu(whoDD.querySelector('[data-who-menu]'), false, true); whoDone();
    });
    // Clear filters shows whenever any filter is set, whichever view and whichever filter
    var clearSay = function () { if (!clearWho) return; var f = words(), off = (f.Source === 'All' || !f.Source) && (f.Affects === 'All' || !f.Affects) && !S.who && !S.st; if (clearWho.hidden !== off) clearWho.hidden = off; };
    var whoDone = function () { whoSay(); if (clearWho && S.who) clearWho.hidden = false; };
    var menuTop = function () { bar.style.setProperty('--tl-menu', chips.getBoundingClientRect().bottom + 4 + 'px'); }; menuTop();
    bar.addEventListener('click', function (e) {
      menuTop(); var m = e.target.closest('.cc-chip--menu'); if (!m) return;
      setTimeout(function () { var l = document.getElementById(m.getAttribute('aria-controls')); if (l) bar.style.setProperty('--tl-menu-x', Math.max(12, Math.min(m.getBoundingClientRect().left, document.documentElement.clientWidth - l.offsetWidth - 12)) + 'px'); }, 0);
    }, true); listen('scroll', menuTop, { passive: true }); listen('resize', menuTop);
    markSources(); new MutationObserver(markSources).observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
    // A component's own Activity: the same switch and filter, and its changes down one line, since there is one row only
    if (only) {
      var mine = it.slice().sort(function (a, b) { return a.a - b.a; }), was = null;
      // A moment's rows go together, so the cells they share keep their rows
      var momentPasses = function (tr) { while (tr.classList.contains('cc-log-more') && tr.previousElementSibling) tr = tr.previousElementSibling; do { if (passes(rowOf(tr))) return true; tr = tr.nextElementSibling; } while (tr && tr.classList.contains('cc-log-more')); return false; };
      var show = function () {
        var src = SRC[words().Source], k; stSay(); k = S.on + '|' + src + '|' + S.who + '|' + S.st; clearSay(); if (k === was) return; was = k;
        Array.prototype.forEach.call(bar.querySelectorAll('[data-tl-view]'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-tl-view') === 'timeline') === S.on)); });
        tl.hidden = !S.on; box.hidden = S.on; if (S.on) tl.innerHTML = story(mine.filter(function (o) { return (!src || o.src === src) && byWho(o); }));
        Array.prototype.forEach.call(box.querySelectorAll('.cc-log tbody tr'), function (tr) { tr.classList.toggle('tl-who-off', !momentPasses(tr)); });
        whoSay();
      };
      new MutationObserver(show).observe(bar, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'] });
      bar.addEventListener('click', function (e) { var v = e.target.closest('[data-tl-view]'); if (!v) return; S.on = v.getAttribute('data-tl-view') === 'timeline'; setHashQuery({ view: S.on ? 'timeline' : null }); show(); });
      whoDone = function () { whoSay(); show(); clearSay(); };
      if (clearWho) clearWho.addEventListener('click', function () { S.who = S.st = ''; whoDone(); });
      tl.className = 'tl tl--one'; show(); return { passes: passes, openRow: openRow };
    }
    var float = tl.querySelector('.tl-float');
    var chart = tl.querySelector('.tl-chart'), foot = tl.querySelector('.tl-foot'), period = tl.querySelector('.tl-period'), clear = bar.querySelector('[data-pb-clear]');

    var winMs = 1, trackW = 1, run = 0, home = 0;
    var cv = document.createElement('canvas').getContext('2d');
    // Measured on a real piece of text, so a person's own text spacing or font counts too; when that changes, all is placed again
    var probe = document.createElement('span'), wide = {}; probe.className = 'tl-probe'; probe.setAttribute('aria-hidden', 'true'); probe.textContent = 'Intent layer · Updated'; tl.appendChild(probe);
    var pillW = function (t) { if (wide[t]) return wide[t]; var was = probe.textContent; probe.textContent = t; var w = Math.ceil(probe.getBoundingClientRect().width); probe.textContent = was; return w ? wide[t] = w + 46 : 180; };
    var probeW = 0; new ResizeObserver(function () { var w = probe.getBoundingClientRect().width; if (!w || w === probeW) return; var first = !probeW; probeW = w; wide = {}; if (!first && S.on) draw(); }).observe(probe);
    if (document.fonts) { var again = function () { wide = {}; if (S.on) draw(); }; document.fonts.ready.then(again); document.fonts.addEventListener('loadingdone', again); }   // widths measured before the page's own typeface came are measured again
    var tw = function (t) { cv.font = '600 12px "Schibsted Grotesk", sans-serif'; return Math.ceil(cv.measureText(t).width) + 2; };

    // The window at rest: as many weeks or months as fit, today near the right with a little of what is to come
    var MIN = -Math.min(3650, Math.max(365, Math.max.apply(null, [0].concat(it.map(function (o) { return o.a; }))) + 120)) * DAY, MAX = 270 * DAY;
    // How close it looks: each step is a width for a day, a week or a month, and which dates are written
    var ZOOM = [{ u: 'd', w: 36, d: 1, name: 'Days' }, { u: 'w', w: 144, d: 7, name: 'Weeks, wide' }, { u: 'w', w: 72, d: 7, name: 'Weeks' }, { u: 'w', w: 40, d: 7, name: 'Weeks, narrow' }, { u: 'm', w: 84, d: 30.44, name: 'Months' }, { u: 'm', w: 44, d: 30.44, name: 'Months, narrow' }];
    if (S.z == null) S.z = 2; var force = null, pinch = 0;
    var zoom = function (by, atX, back) {
      var z = Math.max(0, Math.min(ZOOM.length - 1, S.z + by)); if (z === S.z || !G) return;
      var now = today.getTime(), a = G.a + S.ms, f = atX == null ? (now - a) / winMs : atX; if (f < 0 || f > 1) f = .5;
      var t = a + f * winMs, Z = ZOOM[z]; run++; var was = seen(); S.z = z; force = t - f * G.W / (Z.w / (Z.d * DAY)); draw(); morph(was, f * G.W);
      if (back) { var n = tl.querySelector('[data-tl-zoom="' + back + '"]'); if (n) n.focus({ preventScroll: true }); }
    };
    var zoomHTML = function () {
      var b = function (n, t, p) { var off = n < 0 ? S.z === 0 : S.z === ZOOM.length - 1; return '<button type="button" class="tl-ctl" data-tl-zoom="' + n + '" aria-label="' + t + '" title="' + t + '" aria-disabled="' + off + '">' + ar(p) + '</button>'; };
      return '<span class="tl-ctls" role="group" aria-label="Scale">' + b(1, 'Show more time', 'M3.5 8h9') + b(-1, 'Show less time, closer', 'M8 3.5v9M3.5 8h9') + '</span>';
    };
    var TODAY = '<button type="button" class="tl-ctl tl-ctl--word" data-tl-go="0">Today</button>';
    // A week and a month are always as wide: a wider page shows more of them, never the same ones stretched
    var base = function (W) {
      var Z = ZOOM[S.z], wk = Z.u !== 'm', unit = Z.u === 'd' ? 7 * Z.w : Z.w, ppm = Z.w / (Z.d * DAY), n = Math.max(Z.u === 'd' ? 1 : 3, Math.floor(W / unit)), ahead = n > 7 ? 2 : n > 2 ? 1 : 0, a;
      if (wk) { var mo = new Date(today); mo.setHours(0, 0, 0, 0); mo.setDate(mo.getDate() - (mo.getDay() + 6) % 7 + (1 + ahead - n) * 7); a = mo.getTime(); }
      else a = new Date(today.getFullYear(), monthNo(today) - n + 1 + ahead, 1).getTime();
      return { a: a, b: a + W / ppm, ppm: ppm, W: W };
    };
    // The head stays in view under the filters as the page scrolls, as the table's does
    // How far the page's own edge is past the chart's: the lanes run to it
    var edge = function () { return parseFloat(getComputedStyle(sec.closest('.cc-main') || sec).paddingRight) || 0; };
    // The grid reaches the bottom of the window whatever the scale leaves in it
    var fill = function () { if (!S.on || !chart.offsetHeight) return; chart.style.minHeight = Math.max(240, Math.floor(window.innerHeight - chart.getBoundingClientRect().top - window.scrollY)) + 'px';
      // The page's own space under it is the grid's too
      tl.style.marginBottom = '0px'; var under = 0; for (var e = tl.parentElement; e && e !== document.body; e = e.parentElement) { var g = getComputedStyle(e); under += (parseFloat(g.paddingBottom) || 0) + (parseFloat(g.marginBottom) || 0); if (e.matches('.cc-main')) break; } tl.style.marginBottom = -under + 'px'; };
    listen('resize', function () { fill(); });
    var stick = function () { chart.style.setProperty('--tl-top', ((parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight) + 'px'); };
    listen('scroll', function () { if (S.on) stick(); }, { passive: true });
    var headWas = '', rowEls = {}, drawnFor = '', glued = [], G = null, shownKey = '';
    // Where a change stands, in the drawing's own pixels: its mark on its day, its words after it, or before it where they would run over today
    var place = function (o) { var tx = (today.getTime() - G.a) * G.ppm, x = (ago(o.a).getTime() - G.a) * G.ppm, pw = pillW(o.tag), left = false; return { a: left ? x + 16 - pw : x - 16, w: pw, left: left }; };
    // In sight as long as any of it is, not only its day
    var inView = function (o) { var p = place(o), x = S.ms * G.ppm; return p.a + p.w > x + 4 && p.a < x + G.W - 4; };
    // A row is as tall as what stands in the window needs, not as its busiest time ever was
    // and a line with nothing in sight takes no room between those that have something
    var LH = 44, laid = {}, used = function (c) { var x = S.ms * G.ppm, u = []; (laid[c] || []).forEach(function (z) { if (z.e > x && z.a < x + G.W && u.indexOf(z.n) < 0) u.push(z.n); }); return u.sort(function (a, b) { return a - b; }); };
    var tall = function (c) { return Math.max(1, used(c).length) * LH + 6; };
    var shape = function (rows) { return rows.map(function (r) { return used(r.c).join('.'); }).join(); };
    // Which rows the window leaves, in an order that never depends on the window
    function rowsNow() {
      var f = words(), src = SRC[f.Source], ok = function (o) { return (!src || o.src === src) && byWho(o); };
      var newest = function (l) { return l.reduce(function (m, o) { return Math.min(m, Math.max(0, o.a)); }, 9999); };
      var named = NAMES.filter(function (c) { return affIn(f.Affects, c); });
      var of = {}; it.forEach(function (o) { if (ok(o)) (of[o.c] = of[o.c] || []).push(o); });
      var rows = named.map(function (c) { var l = of[c] || []; return { c: c, it: l, on: l.some(inView), n: newest(l) }; });
      var still = rows.filter(function (r) { return !r.on; }); if (!S.all || src || S.who) rows = rows.filter(function (r) { return r.on; });
      rows.sort(function (a, b) { return b.on - a.on || a.n - b.n || (a.c < b.c ? -1 : 1); });
      return { rows: rows, still: still, named: named, f: f, src: src, key: rows.map(function (r) { return r.c + (r.on ? '' : '-'); }).join() };
    }
    // Moving only slides what is already drawn. A name inside a bar, and the month at the left, stay in sight
    var xNow = '', lays = [], drawnX = 0, spots = {};
    // Only what is in the window, and as much again to each side, is drawn: a busy system has thousands
    var near = function (z) { return z.e > drawnX - G.W && z.a < drawnX + 2 * G.W; };
    function slide() {
      var x = S.ms / winMs * trackW, dpr = window.devicePixelRatio || 1; x = Math.round(x * dpr) / dpr;
      xNow = 'translateX(' + -x + 'px)'; lays.forEach(function (e) { e.style.transform = xNow; });   // each set on its own: a value every tag inherits would have them all worked out again
      glued.forEach(function (g) { var m = Math.max(0, Math.min(g.max, x + 8 - g.l)); if (m !== g.m) { g.m = m; g.el.style.transform = m ? 'translateX(' + m + 'px)' : ''; } });
    }
    function say() { period.textContent = day(new Date(G.a + S.ms)) + ' – ' + day(new Date(G.b + S.ms - DAY)); }

    var lst = bar.querySelector('[data-aff-pick]'), someTokens = ROWS.some(function (x) { return x.tokens; });
    // What is affected, by kind, at the top of its own filter: the list under it holds only that kind
    if (lst && someTokens) lst.closest('.cc-dd-found').insertAdjacentHTML('beforebegin', '<span class="tl-kinds">' + segHTML([{ v: '', label: 'All' }, { v: 'Components', label: 'Components' }, { v: 'Tokens', label: 'Tokens' }], 'What is affected') + '</span>');
    var kindBox = bar.querySelector('.tl-kinds'), KINDS = ['', 'Components', 'Tokens'];
    if (kindBox) Array.prototype.forEach.call(kindBox.querySelectorAll('button'), function (b, i) { b.setAttribute('data-aff-kind', KINDS[i]); });
    function kinds() {
      if (!kindBox) return; var f = words(), k = kindOf(f.Affects), src = SRC[f.Source];
      if (S.on) bar.querySelector('[data-aff-menu] .cc-chip-n').innerHTML = f.Affects === 'All' ? '' : countHTML(it.filter(function (o) { return affIn(f.Affects, o.c) && (!src || o.src === src) && byWho(o); }).length);
      Array.prototype.forEach.call(kindBox.querySelectorAll('[data-aff-kind]'), function (b) { var on = String(b.getAttribute('data-aff-kind') === k); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
      Array.prototype.forEach.call(bar.querySelectorAll('[data-aff-pick]'), function (op) {
        var n = op.getAttribute('data-aff-pick'), c = S.on ? it.filter(function (o) { return (n ? o.c === n : affIn(k || 'All', o.c)) && (!src || o.src === src) && byWho(o); }).length : null;
        op.classList.toggle('tl-not', !!k && !!n && kindOf(n) !== k); if (S.on) { op.querySelector('.cc-count').outerHTML = countHTML(c); op.hidden = !!n && !c; }
      });
    }
    // ── From one scale to the next, in one movement: every change, line and date travels from where it stood to where it
    // now stands, the rows grow or shrink, and the dates of the scale before fade out as the new ones fade in ──
    var moving = null, each = function (l, f) { Array.prototype.forEach.call(l, f); };
    function settle() { if (moving) moving.end(); }
    // What is on screen now, also in the middle of a movement
    function seen() {
      var m = moving, v = { ppm: m ? m.ppm : G.ppm, t: m ? m.t : G.a + S.ms, u: ZOOM[S.z].u, y: {}, h: {}, order: [], ghost: [], g: { a: G.a, ppm: G.ppm } };
      each(chart.querySelectorAll('.tl-row:not(.tl-going)'), function (e) { var c = e.getAttribute('aria-label'); v.order.push(c); v.h[c] = e.lastChild.offsetHeight; });
      each(chart.querySelectorAll('.tl-row:not(.tl-going) [data-tl-i]'), function (e) { v.y[e.getAttribute('data-tl-i')] = parseFloat(e.style.top) + (e._dy || 0); });
      var time = function (e) { return G.a + parseFloat(e.style.left) / G.ppm; };
      each(chart.querySelectorAll('.tl-grid .tl-line:not(.tl-line--today):not(.tl-ghost), .tl-head .tl-col:not(.tl-ghost), .tl-head .tl-grp:not(.tl-ghost)'), function (e) {
        var x = (time(e) - v.t) * v.ppm; if (x > -200 && x < G.W + 50) v.ghost.push({ n: e.cloneNode(true), t: time(e), p: e.classList.contains('tl-line') ? 0 : e.classList.contains('tl-grp') ? 1 : 2, x: x });
      });
      var rows = {}; each(chart.querySelectorAll('.tl-row:not(.tl-going)'), function (e) { rows[e.getAttribute('aria-label')] = e.cloneNode(true); }); v.rows = rows;
      if (m) m.end(); return v;
    }
    function morph(was, ax) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || !G) return;
      var p1 = G.ppm, t1 = G.a + S.ms, W = G.W, unit = ZOOM[S.z].u, cross = unit !== was.u, items = [], tracks = [], extra = [];
      // Where a day stood before, and where it stands now, on screen
      var near = function (t) { var a = (t - was.t) * was.ppm, b = (t - t1) * p1; return Math.max(a, b) > -260 && Math.min(a, b) < W + 60; };
      each(chart.querySelectorAll('.tl-row [data-tl-i]'), function (e) {
        var l = parseFloat(e.style.left), t = G.a + (l + 16) / p1, i = e.getAttribute('data-tl-i'), y = was.y[i]; if (!near(t)) return;
        items.push({ e: e, l: l + 16, t: t, dy: y == null ? 0 : y - parseFloat(e.style.top), fade: y == null });
      });
      var sameHead = unit === was.u, head = chart.querySelector('.tl-head .tl-lay'), lay = chart.querySelector('.tl-grid .tl-lay'), axes = head.querySelectorAll('.tl-axis'), months = unit !== 'm' && was.u !== 'm';
      each(chart.querySelectorAll('.tl-grid .tl-line, .tl-grid .tl-ahead, .tl-head .tl-col, .tl-head .tl-grp, .tl-head .tl-today'), function (e) {
        var l = parseFloat(e.style.left), t = G.a + l / p1; if (!e.classList.contains('tl-ahead') && !near(t)) return;
        var k = e.classList, still = k.contains('tl-ahead') || k.contains('tl-today') || k.contains('tl-line--today') || k.contains('tl-grp') && months;
        items.push({ e: e, l: l, t: t, dy: 0, fade: cross && !still, grp: k.contains('tl-grp') });
      });
      if (cross) was.ghost.forEach(function (g) {
        if (g.p === 1 && months) return; var into = g.p === 0 ? lay : axes[g.p - 1]; g.n.classList.add('tl-ghost'); g.n.setAttribute('aria-hidden', 'true'); g.n.removeAttribute('data-max'); g.n.style.left = '0px'; into.appendChild(g.n); extra.push(g.n);
        items.push({ e: g.n, l: null, t: g.t, dy: 0, out: true, grp: g.p === 1 });
      });
      // The rows: one that stays changes height, one that comes opens, one that goes closes where it stood
      var now = {}; each(chart.querySelectorAll('.tl-row'), function (e) { var c = e.getAttribute('aria-label'); now[c] = e; tracks.push({ e: e, tr: e.lastChild, h0: was.h[c] == null ? 0 : was.h[c], h1: e.lastChild.offsetHeight, come: was.h[c] == null }); });
      var after = chart.querySelector('.tl-head');
      was.order.forEach(function (c) {
        if (now[c]) { after = now[c]; return; } var e = was.rows[c]; if (!e) return; e.classList.add('tl-going'); e.setAttribute('aria-hidden', 'true'); e.inert = true; after.parentNode.insertBefore(e, after.nextSibling); after = e; extra.push(e);
        tracks.push({ e: e, tr: e.lastChild, h0: was.h[c], h1: 0, go: true });
        each(e.querySelectorAll('[data-tl-i]'), function (b) { var l = parseFloat(b.style.left) + 16; b.style.transform = ''; items.push({ e: b, l: null, own: true, t: was.g.a + l / was.g.ppm, dy: 0 }); b.removeAttribute('data-tl-i'); b.style.left = '-16px'; });
      });
      var M = moving = { ppm: was.ppm, t: was.t, end: function () {
        if (moving !== M) return; moving = null; cancelAnimationFrame(M.raf); chart.classList.remove('is-scaling'); extra.forEach(function (n) { n.remove(); });
        items.forEach(function (o) { o.e.style.transform = ''; o.e.style.opacity = ''; o.e._dy = 0; });
        tracks.forEach(function (o) { o.e.style.height = o.e.style.overflow = o.e.style.opacity = ''; });
        glued.forEach(function (g) { g.m = NaN; }); slide(); fill();
      } };
      chart.classList.add('is-scaling');
      var ta0 = was.t + ax / was.ppm, ta1 = t1 + ax / p1, t0 = performance.now(), x0 = S.ms * p1;
      var step = function (at) {
        if (moving !== M) return; var k = Math.min(1, Math.max(0, (at - t0) / 420)), q = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        var ppm = was.ppm * Math.pow(p1 / was.ppm, q), ta = ta0 + (ta1 - ta0) * q; M.ppm = ppm; M.t = ta - ax / ppm;
        var fin = Math.max(0, Math.min(1, (q - .35) / .65)), fout = Math.max(0, 1 - q / .6), lead = null;
        items.forEach(function (o) {
          var x = ax + (o.t - ta) * ppm, dy = o.dy * (1 - q); if (o.grp) x = Math.max(8, x);
          o.e._dy = dy; o.e.style.transform = 'translate(' + (x - (o.l == null ? 0 : o.l) + x0) + 'px,' + dy + 'px)';
          if (o.fade) o.e.style.opacity = fin; else if (o.out) o.e.style.opacity = fout;
        });
        // Of the months glued to the left edge only the last one is read
        [false, true].forEach(function (gh) { var l = items.filter(function (o) { return o.grp && !!o.out === gh; }).sort(function (a, b) { return a.t - b.t; }); l.forEach(function (o, i) { var n = l[i + 1]; if (!n) return; var hide = ax + (n.t - ta) * ppm < 8 + tw(o.e.textContent) + 10 && ax + (o.t - ta) * ppm < 8; o.e.style.opacity = hide ? 0 : o.fade ? fin : o.out ? fout : 1; }); });
        tracks.forEach(function (o) { o.e.style.overflow = 'clip'; o.e.style.height = o.h0 + (o.h1 - o.h0) * q + 1 + 'px'; if (o.come) o.e.style.opacity = fin; if (o.go) o.e.style.opacity = fout; });
        if (k < 1) M.raf = requestAnimationFrame(step); else M.end();
      };
      step(t0);
    }
    function draw() {
      settle();
      if (traced != null) trace(null);
      drawnFor = stateNow();
      Array.prototype.forEach.call(bar.querySelectorAll('[data-tl-view]'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-tl-view') === 'timeline') === S.on)); });
      tl.hidden = !S.on; box.hidden = S.on; if (!S.on) return;
      var full = chart.clientWidth, NAME = full < 560 ? 118 : 176, pad = full < 560 ? 4 : 12, W = full - NAME + edge(); if (W < 60) return;
      var from = force != null ? force : G && G.a + S.ms; force = null; G = base(W); if (from) S.ms = clamp(from - G.a); if (Math.abs(S.ms) < 1000) S.ms = 0; G.narrow = full < 560; home = 0; winMs = G.b - G.a; trackW = W; say();
      var X = function (t) { return (t - G.a) / winMs * W; }, tx = X(today.getTime()), px = function (n) { return X(ago(n).getTime()); }, U = ZOOM[S.z].u, wk = U !== 'm'; G.tx = tx;
      var R = rowsNow(), rows = R.rows, still = R.still, f = R.f, src = R.src; shownKey = R.key;
      clear.hidden = f.Source === 'All' && f.Affects === 'All' && !S.who && !S.st;

      // Every week or month there is to move to, drawn once
      var h = '', lines = '', groups = [], d = new Date(G.a + MIN), end = G.b + MAX; d.setHours(0, 0, 0, 0); if (U === 'w') d.setDate(d.getDate() - (d.getDay() + 6) % 7); else if (U === 'd') ; else d.setDate(1);
      for (; d.getTime() < end; wk ? d.setDate(d.getDate() + (U === 'd' ? 1 : 7)) : d.setMonth(monthNo(d) + 1)) {
        var cx = X(d.getTime()), key = wk ? d.getFullYear() * 12 + monthNo(d) : d.getFullYear();
        if (!groups.length || groups[groups.length - 1].k !== key) groups.push({ k: key, x: cx, t: wk ? MONTHS[monthNo(d)] + ' ' + d.getFullYear() : String(d.getFullYear()) });
        if (cx + 20 < tx - 24 || cx > tx + 26) h += '<span class="tl-col" style="left:' + cx + 'px">' + (wk ? d.getDate() : MONTHS[monthNo(d)]) + '</span>';
        lines += '<i class="tl-line' + (U === 'd' && d.getDay() !== 1 ? ' tl-line--day' : '') + '" style="left:' + cx + 'px"></i>';
      }
      var gh = groups.map(function (g, j) { var w = tw(g.t) + 10, room = (groups[j + 1] ? groups[j + 1].x : 1e6) - g.x; return '<span class="tl-grp" data-l="' + g.x + '" data-max="' + Math.max(0, room - w) + '" style="left:' + g.x + 'px">' + g.t + '</span>'; }).join('');
      lines = '<i class="tl-ahead" style="left:' + tx + 'px;width:' + (X(end) - tx) + 'px"></i>' + lines + '<i class="tl-line tl-line--today" style="left:' + tx + 'px"></i>';
      drawnX = S.ms * G.ppm; spots = {};
      var html = '<div class="tl-grid" aria-hidden="true"><div class="tl-lay">' + lines + '</div></div><div class="tl-head"><span class="tl-name tl-name--head">Affects</span><div class="tl-track"><div class="tl-lay"><div class="tl-axis">' + gh + '</div><div class="tl-axis">' + h + '<span class="tl-today" style="left:' + tx + 'px">Today</span></div></div></div></div>';
      float.hidden = false; float.innerHTML = zoomHTML().replace('</button><button', '</button><span class="tl-ctl-say" aria-live="polite">' + ZOOM[S.z].name.split(',')[0] + '</span><button') + '<i></i>' + TODAY;

      // Each row: its bars, in as many lines as they need so nothing covers anything. The places are the same wherever the
      // window is, so moving never makes anything jump
      var made = rows.map(function (r) {
        var lanes = [], put = [], out = '', last = 0, stands = laid[r.c] = [], ends = -1e9, at = {}, ties = '';
        r.it.slice().sort(function (a, b) { return b.a - a.a; }).forEach(function (o) {
          // Oldest first, from the top: a later one never stands above an earlier one beside it, and past them all it starts at the top again
          // A pill whose mark stands on its day, its words after it, or before it where they would run over today or the edge
          var P = place(o), left = P.left, a = P.a, e = a + P.w;
          // Where changes never pause, the steps down end after six: the next one takes the first line free from the top, so a busy row never runs off the page
          var full = function (k) { return lanes[k] && lanes[k].some(function (z) { return a < z[1] + 10 && e > z[0] - 10; }); }, n = a >= ends + 10 ? 0 : last;
          while (full(n)) n++; if (n > 5) for (n = 0; full(n);) n++;
          (lanes[n] = lanes[n] || []).push([a, e]); stands.push({ a: a, e: e, n: n }); last = n; ends = Math.max(ends, e);
          put.push({ o: o, a: a, e: e, n: n, left: left });
        });
        // The lines in sight first, in their order, then the others
        var inSight = used(r.c), order = inSight.concat(lanes.map(function (_, k) { return k; }).filter(function (k) { return inSight.indexOf(k) < 0; }));
        put.forEach(function (x) {
          var o = x.o, a = x.a, e = x.e, left = x.left, n = order.indexOf(x.n);
          at[o.i] = spots[o.i] = { c: r.c, a: a, e: e, m: left ? e - 16 : a + 16, y: n * LH + 22 };
          if (near(at[o.i])) out += '<button type="button" class="cc-status tl-pt tl-pt--' + o.src + (isNew(o) ? ' tl-pt--new' : '') + (o.holds && o.holds.k === 'off' ? ' tl-pt--off' : '') + (left ? ' tl-pt--flip' : '') + '" tabindex="-1" data-tl-i="' + o.i + '" data-a="' + a + '" data-e="' + e + '" aria-label="' + esc(o.full) + '" style="left:' + a + 'px;width:' + (e - a) + 'px;top:' + (n * LH + 6) + 'px">' + icon(o) + '<span class="tl-what">' + esc(o.tag) + '</span></button>';
        });
        (tied[r.c] || []).forEach(function (l) { var p = at[l[0].i], q = at[l[1].i]; if (p && q && near({ a: Math.min(p.a, q.a), e: Math.max(p.e, q.e) })) ties += tiePath(p, q, l); });
        if (ties) out = '<svg class="tl-ties" aria-hidden="true">' + ties + '</svg>' + out;
        return { c: r.c, name: (REAL[r.c] ? '<a href="#' + esc(cid(r.c)) + '/history" title="' + esc(r.c) + '">' + esc(r.c) + '</a>' : '<span title="' + esc(r.c) + '">' + esc(r.c) + '</span>') , h: tall(r.c), t: '<div class="tl-lay">' + out + '</div>' + (r.on ? '' : '<span class="cc-hidden-text">Nothing in this period</span>') };
      });
      shownKey += '|' + shape(rows);
      // Nothing to draw: the control center's own empty state in the middle of the page, with the one step that helps: to the latest change there is, or out of the filters
      var none = ''; if (!rows.length) {
        var last = null, picked = src || S.who || S.st || f.Affects !== 'All'; still.forEach(function (r) { r.it.forEach(function (o) { if (!last || o.a < last.a) last = o; }); });
        var ic = document.querySelector('.cc-sidebar a[href="#history"] svg');
        none = '<div class="tl-empty cc-empty">' + (ic ? '<span class="cc-empty-mark"><svg class="cc-empty-ic" viewBox="' + ic.getAttribute('viewBox') + '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic.innerHTML + '</svg></span>' : '') +
          '<strong class="cc-empty-title">' + (last ? 'Nothing changed in this period' : picked ? 'No activity with these filters' : 'No activity yet') + '</strong><span class="cc-empty-hint">' + (last ? 'The latest change' + (picked ? ' with these filters' : '') + ' was on ' + esc(day(ago(last.a))) + '.' : picked ? 'Nothing matches them at any date.' : 'Changes show here as they are made.') + '</span>' +
          (last || picked ? '<div class="cc-empty-act">' + (last ? '<button type="button" class="cc-btn" data-tl-at="' + ago(last.a).getTime() + '">Go to it</button>' : '') + (picked ? '<button type="button" class="cc-btn" data-tl-out>Clear filters</button>' : '') + '</div>' : '') + '</div>';
      }
      chart.classList.toggle('is-empty', !rows.length);
      var act = document.activeElement, hadI = chart.contains(act) && act.getAttribute('data-tl-i');
      chart.style.setProperty('--tl-name', NAME + 'px'); chart.style.setProperty('--tl-pad', pad + 'px'); // Only what differs is drawn again: a row that stays keeps its name, and its track where nothing in it moved
      if (html !== headWas) { headWas = html; Array.prototype.forEach.call(chart.querySelectorAll('.tl-grid, .tl-head'), function (e) { e.remove(); }); chart.insertAdjacentHTML('afterbegin', html); }
      var gone = chart.querySelector('.tl-empty'); if (gone) gone.remove();
      var at0 = chart.querySelector('.tl-head'), keep = {};
      made.forEach(function (m) {
        var k = rowEls[m.c]; keep[m.c] = 1;
        if (!k) { var e = document.createElement('div'); e.className = 'tl-row'; e.setAttribute('role', 'group'); e.tabIndex = 0; e.className += ' cc-row-open'; e.setAttribute('aria-label', m.c); e.innerHTML = '<span class="tl-name">' + m.name + '</span><div class="tl-track"></div>'; k = rowEls[m.c] = { e: e, t: null, h: 0 }; }
        var tr = k.e.lastChild; if (k.h !== m.h) { k.h = m.h; tr.style.minHeight = m.h + 'px'; k.e.style.containIntrinsicBlockSize = m.h + 'px'; } if (k.t !== m.t) { k.t = m.t; tr.innerHTML = m.t; }
        if (at0.nextSibling !== k.e) chart.insertBefore(k.e, at0.nextSibling); at0 = k.e;
      });
      Object.keys(rowEls).forEach(function (c) { if (!keep[c] && rowEls[c].e.parentNode) rowEls[c].e.remove(); });
      if (none) chart.insertAdjacentHTML('beforeend', none);
      chart.appendChild(foot); stick(); fill();
      lays = Array.prototype.slice.call(chart.querySelectorAll('.tl-lay')); glued = Array.prototype.map.call(chart.querySelectorAll('[data-max]'), function (el) { return { el: el, l: +el.getAttribute('data-l'), max: +el.getAttribute('data-max'), m: NaN }; }); slide();
      foot.innerHTML = !src && !S.who && /^(All|Components|Tokens)$/.test(f.Affects) && still.length && (rows.length || S.all) ? pillsMore(still.length, 'data-tl-all aria-expanded="' + S.all + '" title="' + (S.all ? 'Hide' : 'Show') + ' the items with nothing in this period"').replace(/<svg[\s\S]*$/, function (m) { return S.all ? ar('M3.5 8h9') + 'Show less</button>' : m; }) : '';
      var back = hadI && chart.querySelector('[data-tl-i="' + hadI + '"]'); if (back) back.focus({ preventScroll: true });
      tabStop(); across(null);
    }
    // From the earlier one to the later one, in right angles: down from its mark, then along to where the other begins
    function tiePath(p, q, l) {
      var d, h, STEM = 16, R = 5;
      if (Math.abs(p.y - q.y) < 2) { d = 'M' + p.e + ' ' + p.y + 'H' + (q.a - 3); h = [q.a - 3, q.y, 'r']; }
      else { var s1 = q.y > p.y ? 1 : -1, y0 = p.y + s1 * STEM;
        if (q.a - 10 > p.m) { d = 'M' + p.m + ' ' + y0 + 'V' + (q.y - s1 * R) + 'Q' + p.m + ' ' + q.y + ' ' + (p.m + R) + ' ' + q.y + 'H' + (q.a - 3); h = [q.a - 3, q.y, 'r']; }
        else if (q.e + 10 < p.m) { d = 'M' + p.m + ' ' + y0 + 'V' + (q.y - s1 * R) + 'Q' + p.m + ' ' + q.y + ' ' + (p.m - R) + ' ' + q.y + 'H' + (q.e + 3); h = [q.e + 3, q.y, 'l']; }
        else { var y1 = q.y - s1 * (STEM + 2); d = 'M' + p.m + ' ' + y0 + 'V' + y1; h = [p.m, y1, s1 > 0 ? 'd' : 'u']; } }
      var a = { r: 'm-4 -3.5l4 3.5l-4 3.5', l: 'm4 -3.5l-4 3.5l4 3.5', d: 'm-3.5 -4l3.5 4l3.5 -4', u: 'm-3.5 4l3.5 -4l3.5 4' }[h[2]];
      return '<path data-l="' + l[0].i + '-' + l[1].i + '" d="' + d + 'M' + h[0] + ' ' + h[1] + a + '"/>';
    }
    // Pointed at, or reached by keyboard: what it is connected to stays, across the rows, and the rest steps back
    var over = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), traced = null, wait = 0, touched = false; over.setAttribute('class', 'tl-ties tl-ties--over'); over.setAttribute('aria-hidden', 'true');
    // Between rows, always there, so nothing hangs on a pointer: it moves with the lanes. The releases only for the one chosen: they are too many at once
    function across(on) {
      var d = '', top = {}, pos = function (n) { var z = spots[n.i]; if (!z) return null; if (top[z.c] == null) top[z.c] = rowEls[z.c].e.offsetTop; return { a: z.a, e: z.e, m: z.m, y: top[z.c] + z.y }; };
      ACROSS.forEach(function (l) { var t = !!on && !!on[l[0].i] && !!on[l[1].i]; if (l[1].rel && !t) return; var z0 = spots[l[0].i], z1 = spots[l[1].i]; if (!z0 || !z1 || !near({ a: Math.min(z0.a, z1.a), e: Math.max(z0.e, z1.e) })) return; d += tiePath(pos(l[0]), pos(l[1]), l).replace('<path', t ? '<path class="is-tied"' : '<path'); });
      over.innerHTML = d ? '<g>' + d + '</g>' : ''; lays = lays.filter(function (e) { return e.tagName !== 'g'; }); if (d) { over.firstChild.style.transform = xNow; lays.push(over.firstChild); } if (over.parentNode !== chart) chart.insertBefore(over, chart.firstChild);
    }
    function trace(i) {
      if (traced === i) return; traced = i; var o = i != null && it.filter(function (y) { return y.i === i; })[0], on = o && o.from.length + o.to.length ? chain(o) : null;
      chart.classList.toggle('is-tracing', !!on);
      Array.prototype.forEach.call(chart.querySelectorAll('.tl-row [data-tl-i]'), function (b) { b.classList.toggle('is-tied', !!on && !!on[b.getAttribute('data-tl-i')]); });
      Array.prototype.forEach.call(chart.querySelectorAll('.tl-row [data-l]'), function (p) { var l = p.getAttribute('data-l').split('-'); p.classList.toggle('is-tied', !!on && !!on[l[0]] && !!on[l[1]]); });
      across(on);
    }
    var soon = function (i, ms) { clearTimeout(wait); wait = setTimeout(function () { if (!down) trace(i); }, ms); };
    chart.addEventListener('pointerover', function (e) { touched = e.pointerType === 'touch'; if (touched) return; var b = e.target.closest('.tl-row [data-tl-i]'); soon(b ? +b.getAttribute('data-tl-i') : null, b ? 120 : 200); });
    chart.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') soon(null, 200); });
    // By touch, the one touched stays chosen after its panel closes, until another is touched, or none
    chart.addEventListener('click', function (e) { if (e.pointerType !== 'touch') return; var b = e.target.closest('.tl-row [data-tl-i]'); clearTimeout(wait); trace(b ? +b.getAttribute('data-tl-i') : null); touched = true; });
    chart.addEventListener('focusin', function (e) { var b = e.target.closest('.tl-row [data-tl-i]'); if (b && b.matches(':focus-visible')) soon(+b.getAttribute('data-tl-i'), 0); });
    chart.addEventListener('focusout', function () { if (!touched) soon(null, 200); });
    // One stop for Tab, on something in sight
    var stop = null;
    function tabStop() {
      if (stop && stop.isConnected && stop === document.activeElement) return; if (stop) stop.tabIndex = -1;
      var x = S.ms * G.ppm, L = Array.prototype.slice.call(chart.querySelectorAll('.tl-row [data-tl-i]')), seen1 = L.filter(function (b) { return +b.dataset.e > x && +b.dataset.a < x + G.W; });
      stop = seen1.filter(function (b) { return S.focus && b.getAttribute('data-tl-i') === S.focus; })[0] || seen1[0] || null; if (stop) stop.tabIndex = 0;
    }

    // ── Moved sideways: dragged, or scrolled with two fingers (or Shift and the wheel); the buttons do the same by keyboard ──
    var clamp = function (m) { return Math.max(MIN, Math.min(MAX, m)); }, raf = 0, idle = 0, dragged = false, down = false;
    // Once it stops, and only then, the rows with nothing in the new period leave and the others come in
    var rest = function () { if (down) return; say(); var now = rowsNow(); if (now.key + '|' + shape(now.rows) !== shownKey || Math.abs(S.ms * G.ppm - drawnX) > G.W * .4) draw(); else tabStop(); };
    function pan(px) { settle(); if (traced != null) trace(null); S.ms = clamp(S.ms + px / trackW * winMs); if (!raf) raf = requestAnimationFrame(function () { raf = 0; slid(); }); clearTimeout(idle); idle = setTimeout(rest, 400); }
    // Far from what is drawn, the next stretch is drawn before it is reached
    function slid() { slide(); if (Math.abs(S.ms * G.ppm - drawnX) > G.W * .8) draw(); }
    function glide(to) {
      settle(); to = clamp(to); clearTimeout(idle); var from = S.ms, t0 = performance.now(), my = ++run;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { S.ms = to; slide(); rest(); return; }
      (function f(t) { if (my !== run) return; var k = Math.min(1, Math.max(0, (t - t0) / 300)); S.ms = from + (to - from) * (1 - Math.pow(1 - k, 3)); slid(); if (k < 1) requestAnimationFrame(f); else rest(); })(t0);
    }
    chart.addEventListener('wheel', function (e) {
      // Two fingers apart or together on the trackpad (or the wheel with Ctrl): closer or further, around the pointer
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); pinch += e.deltaY * (e.deltaMode ? 16 : 1); if (Math.abs(pinch) > 30) { var q0 = chart.querySelector('.tl-track').getBoundingClientRect(); zoom(pinch > 0 ? 1 : -1, Math.max(0, Math.min(1, (e.clientX - q0.left) / trackW))); pinch = 0; } return; }
      var dx = e.deltaX || (e.shiftKey ? e.deltaY : 0); if (!dx || Math.abs(dx) < Math.abs(e.deltaY) && !e.shiftKey) return;
      e.preventDefault(); run++; pan(dx * (e.deltaMode ? 16 : 1));
    }, { passive: false });
    chart.addEventListener('pointerdown', function (e) {
      if (e.button || !e.target.closest('.tl-track') && e.target !== chart) return;
      var x = e.clientX, id = e.pointerId, on = false; dragged = false; down = true; run++;
      var mv = function (ev) { if (ev.pointerId !== id) return; if (!on) { if (Math.abs(ev.clientX - x) < 5) return; on = dragged = true; chart.setPointerCapture(id); chart.classList.add('is-panning'); } pan(x - ev.clientX); x = ev.clientX; };
      var up = function (ev) { if (ev.pointerId !== id) return; down = false; clearTimeout(idle); if (on) idle = setTimeout(rest, 250); chart.classList.remove('is-panning'); ['pointermove', 'pointerup', 'pointercancel'].forEach(function (n, i) { window.removeEventListener(n, i ? up : mv); }); setTimeout(function () { dragged = false; }, 0); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    // A click on the dates brings that time to the middle: moving in time never needs a drag
    chart.addEventListener('click', function (e) { var h = !dragged && e.target.closest('.tl-head .tl-track'); if (h) glide(S.ms + ((e.clientX - h.getBoundingClientRect().left) / trackW - .5) * winMs); });
    chart.addEventListener('click', function (e) { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

    // ── What a person does ──
    var stateNow = function () { var f = words(); return [S.on, S.all, S.z, f.Source, f.Affects, S.who, S.st].join('|'); };
    // A state whose decisions all fell in another time: the timeline goes to the newest of them, never an empty page
    var toFound = function () { if (!S.on || !S.st || !G || chart.querySelector('.tl-row')) return; var l = it.filter(function (o) { return o.holds && byWho(o) && affIn(words().Affects, o.c); }).sort(function (a, b) { return a.a - b.a; }); if (l[0]) glide(ago(l[0].a).getTime() - G.a - winMs / 2); };
    whoDone = function () { redraw(); toFound(); if (S.who || S.st) clear.hidden = false; };
    var redraw = function () { fitFind(); whoSay(); if (!S.on) sec.dispatchEvent(new CustomEvent('tl-table')); kinds(); if (stateNow() !== drawnFor) draw(); clearSay(); };
    bar.addEventListener('click', function (e) {
      var v = e.target.closest('[data-tl-view]'); if (v) { S.on = v.getAttribute('data-tl-view') === 'timeline'; setHashQuery({ view: S.on ? 'timeline' : null }); }
      if (e.target.closest('[data-pb-clear]')) S.who = S.st = '';
      setTimeout(redraw, 0);
    }, true);
    // The search and the kinds stay in sight while the names under them scroll
    function fitFind() { var l = kindBox && kindBox.closest('.cc-select-list'), fd = l && l.querySelector('.cc-dd-find'); if (fd && fd.offsetHeight) { l.style.setProperty('--tl-find', fd.offsetHeight + 'px'); l.style.scrollPaddingTop = fd.offsetHeight + kindBox.offsetHeight + 'px'; } }
    tl.addEventListener('click', function (e) {
      var b = e.target.closest('button'), rw = e.target.closest('.tl-row'); if (!b) { if (rw && !e.target.closest('a')) openAll(rw.getAttribute('aria-label'), rw); return; }
      if (b.hasAttribute('data-tl-zoom')) { var by = +b.getAttribute('data-tl-zoom'); zoom(by, null, String(by)); }
      else if (b.hasAttribute('data-tl-at')) { glide(+b.getAttribute('data-tl-at') - G.a - winMs / 2); chart.tabIndex = -1; chart.focus({ preventScroll: true }); }
      else if (b.hasAttribute('data-tl-out')) { clear.hidden = false; clear.click(); setTimeout(function () { var at = chart.querySelector('[data-tl-at]'); if (at) at.click(); }, 60); }
      else if (b.hasAttribute('data-tl-go')) { var g = +b.getAttribute('data-tl-go'), inEmpty = !!b.closest('.tl-empty'); glide(g ? S.ms + g * winMs / 2 : home); if (inEmpty) { var r1 = chart.querySelector('.tl-row'); if (r1) r1.focus({ preventScroll: true }); }; }
      else if (b.hasAttribute('data-tl-all')) { S.all = !S.all; draw(); foot.querySelector('button').focus(); }
      else if (b.hasAttribute('data-tl-i')) { S.focus = b.getAttribute('data-tl-i'); open(+S.focus, b); }
    });
    chart.addEventListener('keydown', function (e) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey) { if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(-1); return; } if (e.key === '-') { e.preventDefault(); zoom(1); return; } if (e.key === 't') { glide(home); return; } }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('tl-row')) { e.preventDefault(); openAll(e.target.getAttribute('aria-label'), e.target); return; }
      var b = e.target.closest('[data-tl-i]'); if (!b || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(e.key) < 0) return; e.preventDefault();
      var mid = function (n) { return +n.dataset.a; }, rows = Array.prototype.filter.call(chart.querySelectorAll('.tl-row'), function (r) { return r.querySelector('[data-tl-i]'); });
      var of = function (r) { return Array.prototype.slice.call(r.querySelectorAll('[data-tl-i]')).sort(function (p, q2) { return mid(p) - mid(q2); }); };
      var r = b.closest('.tl-row'), l = of(r), n = l.indexOf(b), to;
      if (e.key === 'ArrowLeft') to = l[n - 1]; if (e.key === 'ArrowRight') to = l[n + 1]; if (e.key === 'Home') to = l[0]; if (e.key === 'End') to = l[l.length - 1];
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { var nx = rows[rows.indexOf(r) + (e.key === 'ArrowUp' ? -1 : 1)]; if (nx) to = of(nx).sort(function (p, q2) { return Math.abs(mid(p) - mid(b)) - Math.abs(mid(q2) - mid(b)); })[0]; }
      if (to) { b.tabIndex = -1; to.tabIndex = 0; stop = to; S.focus = to.getAttribute('data-tl-i'); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); var tr = chart.querySelector('.tl-track').getBoundingClientRect(), q3 = to.getBoundingClientRect(); if (q3.right < tr.left + 12 || q3.left > tr.right - 12) glide(S.ms + (q3.left - tr.left - tr.width / 3) / trackW * winMs); }
    });
    // The page made wider or narrower (its menu opened, closed or dragged): more or less of the same drawing shows, and
    // nothing is drawn again until it stops, and then only when the rows differ
    var sized = 0;
    new ResizeObserver(function () {
      if (!S.on || !chart.clientWidth) return;
      var narrow = chart.clientWidth < 560, W = chart.clientWidth - (narrow ? 118 : 176) + edge();
      if (!G || G.narrow !== narrow) { draw(); return; }
      if (W === G.W) return;
      settle();
      G.W = W; G.b = G.a + W / G.ppm; winMs = G.b - G.a; trackW = W; stick();
      clearTimeout(sized); sized = setTimeout(function () { if (S.ms === home) { var g = base(W), d = g.a - G.a; if (d) { var now = today.getTime(); if (now > G.b - DAY) { home = d; glide(home); return; } } } rest(); }, 300);
    }).observe(tl);
    draw();
    return { passes: passes, openRow: openRow };
  }
