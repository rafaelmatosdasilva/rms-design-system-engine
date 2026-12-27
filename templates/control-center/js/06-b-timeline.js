  // Activity seen as a timeline: only what happened, where and when, a row a component, every source on it. What changed,
  // who and why are one click away, in the side panel. It draws the very rows of Activity's table (historyTable), so the
  // two never say a different thing, and it shares its filters.
  // Where a change comes from, said the same in the table, the timeline and the panels: first the source, in the Source
  // filter's own word, then what was done ("Code · Updated"), so what a filter leaves always opens on its word.
  var LOG_SOURCE = { code: 'Code', figma: 'Figma', docs: 'Documentation', decisions: 'Decisions', requests: 'Requests', products: 'Products', themes: 'Themes' };
  // Documentation is one source, whichever of the three it is kept in, and each of its changes says which in what was done
  // ("Contract updated"), so none is taken for another. A link written while two of them were sources of their own opens on it.
  var LOG_PART = { page: 'Page', intent: 'Intent layer', contract: 'Contract' }, LOG_WAS = { intent: 'docs', contracts: 'docs' };
  function logAct(x) { return x.part ? LOG_PART[x.part] + ' ' + x.act.toLowerCase() : x.act; }
  // What each one brings, a line each, for the page's Info (38-about-a-page.js)
  var LOG_BRINGS = {
    code: 'Commits and releases', figma: 'Components, tokens and comments',
    docs: 'Pages kept with the code, your team\'s intent layer and the contracts agents read', decisions: 'What your team decided, and why', requests: 'What was asked of the system, and when it was built',
    products: 'Versions adopted or updated, and components first used', themes: 'Themes and brands made, renamed, taken out or changed'
  };
  var LOG_MARKS = {
    figma: '<path d="M8 1.75H5.9a2.08 2.08 0 0 0 0 4.17H8zM8 1.75h2.1a2.08 2.08 0 0 1 0 4.17H8zM8 5.92H5.9a2.08 2.08 0 0 0 0 4.16H8zM8 10.08H5.9A2.08 2.08 0 1 0 8 12.17z"/><circle cx="10.1" cy="8" r="2.08"/>',
    code: LOG_CODE,
    decisions: '<path d="M8 1.5v13"/><path d="M2.5 2.5h9l2 2-2 2h-9z"/><path d="M13.5 8.5h-9l-2 2 2 2h9z"/>',
    docs: '<path d="M8 4.25C6.5 3 4.5 2.75 2 3v9.5c2.5-.25 4.5 0 6 1.25 1.5-1.25 3.5-1.5 6-1.25V3c-2.5-.25-4.5 0-6 1.25z"/><path d="M8 4.25v9.5"/>',
    requests: '<path d="M8 1.5a4.75 4.75 0 0 0-2.75 8.6v1.65h5.5V10.1A4.75 4.75 0 0 0 8 1.5Z"/><path d="M5.75 14.25h4.5"/>',
    products: '<path d="M2.5 3h11v2.5h-11z"/><path d="M3.25 5.5v7a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1v-7"/><path d="M6.5 8.25h3"/>',
    themes: NAV_MARK.themes   // the menu's own
  };
  function logMark(k) { return '<svg class="tl-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + LOG_MARKS[k] + '</svg>'; }
  function logTag(k) { return '<span class="cc-status tl-pt tl-pt--in tl-pt--' + k + '">' + logMark(k) + '<span class="tl-what">' + esc(LOG_SOURCE[k]) + '</span></span>'; }
  // The versions the products took, a row a day as the reader's clock has it: from the one a product was on to the one it
  // ended the day on, each step kept (the owner's, 27 December 2026). Products that went from the same
  // version to the same one that day are one row.
  function versionDays(list) {
    var by = {}, days = {}, rest = [];
    list.slice().sort(function (a, b) { return (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0); }).forEach(function (b) {
      if (b.kind !== 'adopted') { rest.push(b); return; }
      var on = isNaN(Date.parse(b.at)) ? '' : new Date(b.at).toDateString();
      (b.names || []).forEach(function (n) { var k = on + '|' + n; (by[k] = by[k] || { on: on, name: n, steps: [] }).steps.push(b); });
    });
    Object.keys(by).forEach(function (k) {
      var o = by[k], last = o.steps[o.steps.length - 1], id = [o.on, o.steps[0].from || '', last.to].join('|'), day = days[id];
      if (!day) rest.push(day = days[id] = { at: last.at, source: 'products', kind: 'adopted', names: [], from: o.steps[0].from, to: last.to, steps: [] });
      day.names.push(o.name); if (last.at > day.at) day.at = last.at;
      // Two that got there by other steps are still one row, each step then naming who took it.
      o.steps.forEach(function (s) { var had = day.steps.filter(function (x) { return x.of === s; })[0]; if (had) had.names.push(o.name); else day.steps.push({ of: s, at: s.at, from: s.from, to: s.to, by: s.by, url: s.url, short: s.short, names: [o.name] }); });
    });
    Object.keys(days).forEach(function (id) { days[id].steps.sort(function (a, b) { return (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0); }); });
    return rest;
  }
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
      '<div class="tl-facts">' + (who === null ? '' : logFact('Author', ln(who && who.length ? esc(who.join(', ')) : '<span class="pg-dim">Not known</span>') + (who && who.length && who.every(function (n) { return /^(Scheduled a|A)utomation$/.test(n); }) ? ln('<span class="pg-dim">An automatic job made this change, not a person.</span>') : ''))) + logFact('Date', ln(date ? esc(date) : '<span class="pg-dim">Not known</span>')) + '</div>', { lead: true });
  }
  // A related change, pressed in a panel, opens in its place: by the timeline that opened the panel.
  // The tokens kept behind a row's "N more", drawn when it is pressed, in the table and in a change's panel alike.
  var LOG_TOKENS = [];
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-log-tokens]'); if (b) b.outerHTML = LOG_TOKENS[+b.getAttribute('data-log-tokens')].join(' '); });
  var LOG_OPEN = null, LOG_TICKET = null;   // LOG_TICKET: an issue's commits alone, pressed in a panel, by the table that opened it
  document.addEventListener('click', function (e) { var b = LOG_TICKET && e.target.closest && e.target.closest('#cc-tl-panel [data-ticket]'); if (!b) return; var m = b.closest('#cc-tl-panel'), t = b.getAttribute('data-ticket'); m._shut(); LOG_TICKET(t); });
  document.addEventListener('click', function (e) { var b = LOG_OPEN && e.target.closest && e.target.closest('[data-tl-open]'); if (b) LOG_OPEN(+b.getAttribute('data-tl-open'), document.querySelector('.tl [data-tl-i="' + b.getAttribute('data-tl-open') + '"]')); });
  // sec: the page (or a component's area) whose table was just drawn. ROWS: its rows. RELEASES: [{ v, at, commits }].
  // only: a component's name, on its own page. Answers whether a row passes the filters it adds (Author, Status), and opens a row.
  function activityTimeline(sec, ROWS, RELEASES, only) {
    var DAY = 864e5, REAL = {}, LANE = {}; COMPONENTS.forEach(function (c) { REAL[c.name] = 1; });
    // What it listens to on the window goes with its page, when that is let go (dropBuilt)
    var listen = function (type, fn, how) { window.addEventListener(type, fn, how); var home = sec.closest('[id^="c-"]') || sec; (home._offs = home._offs || []).push(function () { window.removeEventListener(type, fn, how); }); };
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var ago = function (n) { return new Date(today.getTime() - n * DAY); };
    var daysAgo = function (t) { var d = new Date(t); d.setHours(12, 0, 0, 0); return Math.round((today - d) / DAY); };
    var day = function (d) { return dayShort(d.toISOString()); };
    var q = new URLSearchParams((location.hash.split('?')[1] || ''));
    var S = { on: q.get('view') === 'timeline', ms: 0, all: false, who: '', st: '', focus: null, open: {}, sort: '' };
    // ── What is drawn ── a row's changes, each at its day: the same thing done to the same component on one day is one mark
    var it = [], byKey = {}, linked = {}, TOKS = {}; ROWS.forEach(function (x) { x.toks.forEach(function (n) { TOKS[n] = 1; }); });
    // A token chosen in Affects, never a component of the same name
    var isTok = function (a) { return !!TOKS[a] && !REAL[a]; }, hasTok = function (x, a) { return !!x.tokSet && x.tokSet[a] === 1; };
    ROWS.forEach(function (x) {
      if (isNaN(Date.parse(x.at))) return;
      var a = daysAgo(x.at), on = only ? [only] : x.lane ? [REAL[x.lane] ? x.lane + ' theme' : x.lane] : x.names.concat(x.tokens ? ['Tokens'] : []); if (x.lane && !only) LANE[on[0]] = 1; if (!on.length) on = ['System'];   // a theme has a row of its own
      on.forEach(function (c) {
        var k = [c, a, x.chip, x.part, x.act, x.key || ''].join('|'), o = byKey[k];
        if (o) { o.l.push(x); return; }
        o = byKey[k] = { i: it.length, c: c, l: [x], a: a, src: x.chip, part: x.part, act: x.act, holds: x.key && /^dec:/.test(x.key) ? decState(x.key.slice(4)) : null, from: [], to: [] };
        it.push(o); if (x.key) linked[x.key] = o;
      });
    });
    // The versions released on one day are one mark, as anything else done more than once on a day is
    if (!only) RELEASES.forEach(function (r) {
      var a = daysAgo(r.at), o = byKey['released|' + a]; if (o) { o.rels.push(r); return; }
      it.push(byKey['released|' + a] = { i: it.length, c: 'System', rels: [r], l: [], a: a, src: 'code', from: [], to: [] });
    });
    it.forEach(function (o) { if (o.rels) o.act = 'Released ' + o.rels[0].v; });
    // Several changes are said one way everywhere: how many, and of what (5 updates), or changes where they are not all the same
    var NOUN = { Updated: 'updates', Released: 'releases', Adopted: 'adoptions', Created: 'additions', Removed: 'removals', Renamed: 'renames', Moved: 'moves', Commented: 'comments', Proposed: 'proposals', Built: 'builds' };
    var times = function (o) { return o.rels ? o.rels.length : o.l.length; }, actOf = function (o) { return o.rels ? 'Released' : o.act; };
    var count = function (l) { var n = l.reduce(function (m, o) { return m + times(o); }, 0), k = actOf(l[0]), p = l[0].part;
      return n + ' ' + (p && l.every(function (o) { return o.part === p; }) ? LOG_PART[p].toLowerCase() + ' ' : '') + (l.every(function (o) { return actOf(o) === k; }) && NOUN[k] || 'changes'); };
    var sayIt = function (o) {
      o.say = LOG_SOURCE[o.src] + ' · ' + (times(o) < 2 ? logAct(o) : o.act === 'First used' ? 'First used in ' + o.l.length + ' products' : count([o]));
      o.tag = o.say + (o.holds && o.holds.k === 'off' ? ', replaced' : o.holds && o.holds.k === 'again' ? ', look again' : '');
      o.full = o.c + ': ' + o.say + (o.holds ? ', ' + o.holds.say.toLowerCase() : '') + ', ' + day(ago(o.a));
      return o;
    };
    it.forEach(sayIt);
    // With one token chosen, a day's mark holds only the changes that moved that token
    // and with one brand chosen, those of its themes
    var brandNow = function () { return bar._in ? bar._in() : 'all'; }, ofBrand = function (o) { var k = brandNow(); return k === 'all' || o.l.some(function (x) { return x.theme === k; }); };
    var narrow = function (o) { var a = o.l.length > 1 && words().Affects, k = brandNow(); if (!a || !isTok(a) && k === 'all') return o; var l = o.l.filter(function (x) { return (!isTok(a) || hasTok(x, a)) && (k === 'all' || x.theme === k); }); return l.length && l.length < o.l.length ? sayIt(Object.assign({}, o, { l: l })) : o; };
    // Which change led to which, said in its panel, only where it is known: a change in the code to its release, a decision to the one that replaced it
    var tie = function (a, b) { if (a && b && a !== b && a.to.indexOf(b) < 0) { a.to.push(b); b.from.push(a); } };
    it.forEach(function (o) {
      if (o.rels) return;
      o.l.forEach(function (x) { if (x.release) tie(o, it.filter(function (y) { return y.rels && y.rels.some(function (r) { return r.v === x.release.k; }); })[0]); });
      var d = o.holds && o.holds.k === 'off' && DEC_ALL.filter(function (z) { return 'dec:' + z.key === o.l[0].key; })[0]; if (d && d.replacedBy) tie(o, linked['dec:' + d.replacedBy]);
    });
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
    var isNew = function (o) { return !!o.rels || o.act === 'Created'; };
    var kindOf = function (c) { return !c || c === 'All' ? '' : c === 'Tokens' || c === 'System' ? c : isTok(c) ? 'Tokens' : LANE[c] ? 'Themes' : 'Components'; }, affIn = function (a, c) { return a === 'All' || a === c || a === 'Components' && kindOf(c) === a || c === 'Tokens' && isTok(a) || !!LANE[c] && (a === 'Tokens' || isTok(a)); };
    var affIt = function (a, o) { return isTok(a) ? (o.c === 'Tokens' || LANE[o.c]) && o.l.some(function (x) { return hasTok(x, a); }) : affIn(a, o.c); };
    var NAMES = []; it.forEach(function (o) { if (NAMES.indexOf(o.c) < 0) NAMES.push(o.c); });
    // ── A story, down the page ── one item's changes, newest first: in its panel, and in a component's own Activity
    var ln = function (t) { return t ? '<p class="cc-il-line">' + t + '</p>' : ''; };
    var commitsHTML = function (r) { return r.commits.map(function (c) { return ln(esc(c.subject) + (c.short ? ' <code>' + esc(c.short) + '</code>' : '')); }).join(''); };
    var relHTML = function (o) { return o.rels.length < 2 ? commitsHTML(o.rels[0]) : '<ol class="tl-many">' + o.rels.map(function (r) { return '<li><p class="cc-il-line tl-many-v">' + esc(r.v) + '</p>' + commitsHTML(r) + '</li>'; }).join('') + '</ol>'; };
    var story = function (l) {
      var was = 0;
      return '<ol class="tl-story"><li class="tl-step tl-step--now"><span class="tl-step-day">Today</span><span class="tl-step-mark" aria-hidden="true"><i></i></span><span></span></li>' + l.map(function (o) {
        var gap = o.a - was, h = Math.round(Math.min(96, gap * 2)); was = o.a;
        return (gap > 0 ? '<li class="tl-gap" style="height:' + h + 'px" aria-hidden="true"><span></span><span class="tl-gap-line"></span><span></span></li>' : '') +
          '<li class="tl-step"><span class="tl-step-day">' + day(ago(o.a)) + '</span><span class="tl-step-mark"><span class="tl-src tl-src--big tl-pt--' + o.src + (isNew(o) ? ' tl-src--new' : '') + '">' + icon(o) + '</span></span>' +
          '<div class="tl-step-body"><strong>' + esc(o.say) + '</strong><div class="tl-step-what">' + (o.rels ? relHTML(o) : o.l.map(function (x) { return x.what; }).join('')) + '</div>' + (whoOf(o).length ? '<p class="tl-step-by">' + esc(whoOf(o).join(', ')) + '</p>' : '') + '</div></li>';
      }).join('') + '</ol>';
    };
    // ── One card a change: the page's own side panel ── headed by the tag that opened it: its words, its mark, its colour
    var tags = function (l, o) { return l.length ? '<ul class="tl-tags">' + l.slice().sort(function (a, b) { return b.a - a.a; }).map(function (y) { return '<li><button type="button" class="tl-ref cc-status tl-pt tl-pt--in tl-pt--' + y.src + (isNew(y) ? ' tl-pt--new' : '') + (gone(y) ? ' tl-pt--off' : '') + '" data-tl-open="' + y.i + '">' + icon(y) + '<span class="tl-what">' + esc(relTag(y, o)) + '</span></button><span class="pg-dim">' + (y.c === o.c || y.rels ? '' : esc(y.c) + ', ') + esc(day(ago(y.a))) + '</span></li>'; }).join('') + '</ul>' : ''; };
    // A change led to its own version, also where that day's versions share one mark
    function relTag(y, o) { var v = y.rels && y.rels.length > 1 ? o.l.map(function (x) { return x.release && x.release.k; }).filter(function (k, n, a) { return k && a.indexOf(k) === n && y.rels.some(function (r) { return r.v === k; }); }) : []; return v.length === 1 ? LOG_SOURCE.code + ' · Released ' + v[0] : y.tag; }
    function gone(y) { return !!y.holds && y.holds.k === 'off'; }
    var timeOf = function (at) { return whenShort(at); };
    var hourOf = function (at) { var d = dayShort(at) + ', ', t = whenShort(at); return t.indexOf(d) === 0 ? t.slice(d.length) : ''; };   // the hour alone, where the day is already said
    var show1 = function (id, title, body, from, o) {
      LOG_OPEN = open;
      CC.openPanel({ id: 'cc-tl-panel', title: title, crumbs: ['Governance', 'Activity'], body: body, from: from });
      var h = o && document.querySelector('#cc-tl-panel .cc-panel-head'); if (!h) return;
      var p = h.querySelector('.cc-panel-purpose'); if (p) p.textContent = o.c;
      h.querySelector('h2').innerHTML = '<span class="tl-src tl-src--head tl-pt--' + o.src + (isNew(o) ? ' tl-src--new' : '') + '">' + icon(o) + '</span>' + esc(o.say);
    };
    function open(i, from) { var o = it.filter(function (y) { return y.i === i; })[0]; if (o) openItem(narrow(o), from); }
    var byHour = function (o) {
      var many = whoOf(o).length > 1, out = [];
      o.l.slice().sort(function (a, b) { return Date.parse(b.at) - Date.parse(a.at); }).forEach(function (y) { var at = [hourOf(y.at), many ? y.who.join(', ') : ''].filter(Boolean).join(' · '), g = out[out.length - 1]; if (g && g.at === at) g.l.push(y); else out.push({ at: at, l: [y] }); });
      return out;
    };
    function openItem(o, from) {
      if (o.rels) {
        var n = o.rels.reduce(function (m, r) { return m + r.commits.length; }, 0);
        show1(o.i, o.say, logLead(n + (n === 1 ? ' change' : ' changes') + ' released', relHTML(o), '', null, o.rels.length > 1 ? day(ago(o.a)) : timeOf(o.rels[0].at)) + panelCard('Affects', ln('The whole system')), from, o); return;
      }
      var x = o.l[0], one = o.l.length === 1;
      if (one && x.key) { fcOpenKey(x.key, from); return; }   // a decision, or a change made through the engine: its own card
      var body = one ? logLead(x.said, x.more, '', x.who, timeOf(x.at))
        // By the hour, newest first: the hour leads and what was done then is under it, with who only where they are not all one person's. The card says the person and the day once
        : logLead('', '<ol class="tl-many">' + byHour(o).map(function (g) { return '<li><p class="cc-il-line tl-many-at">' + esc(g.at) + '</p>' + g.l.map(function (y) { return '<div>' + ln(y.said) + (y.more || '') + '</div>'; }).join('') + '</li>'; }).join('') + '</ol>', '', whoOf(o), day(ago(o.a)));
      show1(o.i, o.say, body + panelCard('Came from', tags(o.from, o)) + panelCard('Led to', tags(o.to, o)) + panelCard('Affects', ln(x.affects)) + panelCard('Where', o.l.map(function (y) { return y.place || ''; }).filter(function (h, n, a) { return h && a.indexOf(h) === n; }).join('')), from, o);
      if (typeof pillLinks === 'function') { var m = document.getElementById('cc-tl-panel'); if (m) pillLinks(m); }
    }
    // Everything that ever happened to one of them, newest first, whatever the period and the filters
    function openAll(c, from) { show1('all', c, panelCard('History', story(it.filter(function (o) { return o.c === c; }).sort(function (a, b) { return a.a - b.a; }))), from); }
    // A row of the table opens the one change it is
    var openRow = function (x, from) { var o = it.filter(function (y) { return y.l.indexOf(x) >= 0; })[0]; if (o) openItem({ i: o.i, c: o.c, l: [x], a: o.a, src: o.src, part: o.part, act: o.act, say: LOG_SOURCE[o.src] + ' · ' + logAct(o), holds: o.holds, from: o.from, to: x.release || x.key ? o.to : [] }, from); };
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
      '<div class="tl-chart" role="group" aria-label="Timeline of the changes, a row a component. Drag, scroll sideways or click a date to move in time. Enter on a row opens all its history. Arrow keys move between the changes, Enter opens one, or a source\'s many changes under it."></div>' +
      '<div class="tl-float" hidden></div><div class="tl-foot"></div>';

    sec.insertBefore(tl, box);
    var SRC = {}; Object.keys(LOG_SOURCE).forEach(function (k) { SRC[LOG_SOURCE[k]] = k; });
    var words = function () { var o = { Source: 'All', Affects: 'All' }; Array.prototype.forEach.call(bar.querySelectorAll('.cc-chip--menu'), function (b) { o[b.querySelector('.cc-chip-label').textContent] = b.querySelector('.cc-chip-word').textContent; }); return o; };
    // Author: the third filter, a person at a time, in the table and in the timeline
    var whoDD = document.createElement('span'), whoId = 'cc-f-' + (sec.id || 'history') + (only ? '-' + cid(only) : '') + '-who', whoAll = it, clearWho = bar.querySelector('[data-pb-clear]');
    var PEOPLE = whoAll.reduce(function (l, o) { return l.concat(whoOf(o)); }, []).filter(function (p, i, a) { return p && a.indexOf(p) === i; }).sort(function (a, b) { return a.localeCompare(b); });
    var byWho = function (o) { return (!S.who || whoOf(o).indexOf(S.who) >= 0) && stOk(o.holds, S.st) && ofBrand(o); };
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
        if (S.on) return whoAll.filter(function (o) { return ofBrand(o) && (!p || whoOf(o).indexOf(p) >= 0) && (!src || o.src === src) && affIt(f.Affects, o); }).length;
        return ROWS.filter(function (x) { var a = f.Affects, k = brandNow(); return (k === 'all' || x.theme === k) && (!p || x.who.indexOf(p) >= 0) && (!src || x.chip === src) && (a === 'All' || x.names.indexOf(a) >= 0 || isTok(a) && hasTok(x, a) || a === 'Components' && x.names.length > 0 || a === 'Tokens' && x.tokens); }).length;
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
      var l = whoAll.filter(function (o) { return o.src === 'decisions' && (!S.who || whoOf(o).indexOf(S.who) >= 0) && affIt(f.Affects, o); }), n = function (st) { return l.filter(function (o) { return stOk(o.holds, st); }).length; };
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
    var clearSay = function () { if (!clearWho) return; var f = words(), off = (f.Source === 'All' || !f.Source) && (f.Affects === 'All' || !f.Affects) && brandNow() === 'all' && !S.who && !S.st; if (clearWho.hidden !== off) clearWho.hidden = off; };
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
    var probe = document.createElement('span'), wide = {}; probe.className = 'tl-probe'; probe.setAttribute('aria-hidden', 'true'); probe.textContent = 'Documentation · Page updated'; tl.appendChild(probe);
    var pillW = function (t) { if (wide[t]) return wide[t]; var was = probe.textContent; probe.textContent = t; var w = Math.ceil(probe.getBoundingClientRect().width); probe.textContent = was; return w ? wide[t] = w + 46 : 180; };
    var probeW = 0; new ResizeObserver(function () { var w = probe.getBoundingClientRect().width; if (!w || w === probeW) return; var first = !probeW; probeW = w; wide = {}; if (!first && S.on) draw(); }).observe(probe);
    if (document.fonts) { var again = function () { wide = {}; if (S.on) draw(); }; document.fonts.ready.then(again); document.fonts.addEventListener('loadingdone', again); }   // widths measured before the page's own typeface came are measured again
    var tw = function (t) { cv.font = '560 12px "JetBrains Mono", monospace'; return Math.ceil(cv.measureText(t.toUpperCase()).width + t.length * .6) + 2; };   // as the head writes it: mono capitals, a little apart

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
    var stick = function () { chart.style.setProperty('--tl-top', ((parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight) + 'px'); var hd = chart.querySelector('.tl-head'); if (hd) chart.style.setProperty('--tl-headh', hd.offsetHeight + 'px'); };
    listen('scroll', function () { if (S.on) stick(); }, { passive: true });
    var headWas = '', rowEls = {}, drawnFor = '', glued = [], G = null, shownKey = '';
    // Where a change stands, in the drawing's own pixels: its mark on its day, its words after it
    var place = function (o) { return { a: (ago(o.a).getTime() - G.a) * G.ppm - 16, w: pillW(o.tag) }; };
    // In sight as long as any of it is, not only its day
    var inView = function (z) { var x = S.ms * G.ppm; return z.e > x + 4 && z.a < x + G.W - 4; };
    // The days several changes cover, for whoever hears the mark rather than sees where it stands
    var span = function (l) { var a = day(ago(l[0].a)), b = day(ago(l[l.length - 1].a)), m = a.indexOf(' '); return a === b ? a : a.slice(m) === b.slice(b.indexOf(' ')) ? a.slice(0, m) + '–' + b : a + ' – ' + b; };
    var sumTag = function (l) { return LOG_SOURCE[l[0].src] + ' · ' + count(l); };
    // A row's marks, each on its line. A source has one line: its changes that would cover each other are one mark, which opens on the
    // lines under it. A mark gathers only what stands under its own words, so a busy source is a mark every few weeks, never one for all of them.
    // The places are the same wherever the window is, so moving never makes anything jump
    function marksOf(c, l) {
      var by = {}, out = [], n = 0; l.forEach(function (o) { (by[o.src] = by[o.src] || []).push(o); });
      Object.keys(LOG_SOURCE).forEach(function (src) {
        if (!by[src]) return; var marks = [], cur = null, under = [], byDay = ZOOM[S.z].u === 'd';
        // On the first line free for it, from line `from` of this source's own
        var lay = function (o, from) { var p = place(o), k = 0; while (under[k] > p.a - 10) k++; under[k] = p.a + p.w; out.push({ a: p.a, e: p.a + p.w, n: from + k, l: [o] }); };
        var old = by[src].slice().sort(function (a, b) { return b.a - a.a; });
        if (byDay) { old.forEach(function (o) { lay(o, n); }); n += under.length; return; }   // Day by day, every change is seen on its own
        old.forEach(function (o) {
          var p = place(o); if (cur && p.a < cur.e + 10) { cur.l.push(o); cur.e = cur.a + pillW(sumTag(cur.l)) + 24; } else marks.push(cur = { a: p.a, e: p.a + p.w, n: n, l: [o] });
        });
        marks.forEach(function (m) {
          out.push(m); if (m.l.length < 2) return; m.key = c + '|' + m.l[0].i; m.open = !!S.open[m.key]; if (!m.open) return;
          m.l.forEach(function (o) { lay(o, n + 1); });
        });
        n += 1 + under.length;
      });
      return out;
    }
    // A row is as tall as what stands in the window needs, not as its busiest time ever was
    // and a line with nothing in sight takes no room between those that have something
    var SUM_MARK = '<svg class="tl-sum" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
    var LH = 44, laid = {}, used = function (c) { var u = []; (laid[c] || []).forEach(function (z) { if (inView(z) && u.indexOf(z.n) < 0) u.push(z.n); }); return u.sort(function (a, b) { return a - b; }); };
    var tall = function (c) { return Math.max(1, used(c).length) * LH + 6; };
    var shape = function (rows) { return rows.map(function (r) { return used(r.c).join('.'); }).join(); };
    // Which rows the window leaves, in an order that never depends on the window
    function rowsNow() {
      var f = words(), src = SRC[f.Source], ok = function (o) { return (!src || o.src === src) && byWho(o) && affIt(f.Affects, o); };
      var newest = function (l) { return l.reduce(function (m, o) { return Math.min(m, Math.max(0, o.a)); }, 9999); };
      var named = NAMES.filter(function (c) { return affIn(f.Affects, c); });
      var of = {}; it.forEach(function (o) { if (ok(o)) (of[o.c] = of[o.c] || []).push(narrow(o)); });
      var rows = named.map(function (c) { var l = of[c] || []; laid[c] = marksOf(c, l); return { c: c, it: l, on: laid[c].some(inView), n: newest(l) }; });
      var still = rows.filter(function (r) { return !r.on; }); if (!S.all || src || S.who) rows = rows.filter(function (r) { return r.on; });
      // The latest changed first, or by name either way, as the table's own heads sort
      var az = function (a, b) { return a.c.localeCompare(b.c, 'en', { sensitivity: 'base' }); };
      rows.sort(S.sort ? function (a, b) { return S.sort === 'az' ? az(a, b) : az(b, a); } : function (a, b) { return b.on - a.on || a.n - b.n || az(a, b); });
      return { rows: rows, still: still, named: named, f: f, src: src, key: rows.map(function (r) { return r.c + (r.on ? '' : '-'); }).join() };
    }
    // Moving only slides what is already drawn. A name inside a bar, and the month at the left, stay in sight
    var lays = [], drawnX = 0;
    // Only what is in the window, and as much again to each side, is drawn: a busy system has thousands
    var near = function (z) { return z.e > drawnX - G.W && z.a < drawnX + 2 * G.W; };
    function slide() {
      var x = S.ms / winMs * trackW, dpr = window.devicePixelRatio || 1; x = Math.round(x * dpr) / dpr;
      var xNow = 'translateX(' + -x + 'px)'; lays.forEach(function (e) { e.style.transform = xNow; });   // each set on its own: a value every tag inherits would have them all worked out again
      glued.forEach(function (g) { var m = Math.max(0, Math.min(g.max, x + 8 - g.l)); if (m !== g.m) { g.m = m; g.el.style.transform = m ? 'translateX(' + m + 'px)' : ''; } });
    }
    function say() { period.textContent = day(new Date(G.a + S.ms)) + ' – ' + day(new Date(G.b + S.ms - DAY)); }

    var lst = bar.querySelector('[data-aff-pick]'), someTokens = ROWS.some(function (x) { return x.tokens; });
    // What is affected, by kind, at the top of its own filter: the search under it finds in that kind, the only one the list holds
    if (lst && someTokens) lst.closest('.cc-dd-finds').insertAdjacentHTML('afterbegin', '<span class="tl-kinds">' + segHTML([{ v: '', label: 'Both' }, { v: 'Components', label: 'Components', mark: NAV_MARK.component }, { v: 'Tokens', label: 'Tokens', mark: NAV_MARK.tokens }], 'What is affected') + '</span>');
    var kindBox = bar.querySelector('.tl-kinds'), KINDS = ['', 'Components', 'Tokens'];
    if (kindBox) Array.prototype.forEach.call(kindBox.querySelectorAll('button'), function (b, i) { b.setAttribute('data-aff-kind', KINDS[i]); });
    function kinds() {
      if (!kindBox) return; var f = words(), k = kindOf(f.Affects), src = SRC[f.Source];
      if (S.on) bar.querySelector('[data-aff-menu] .cc-chip-n').innerHTML = f.Affects === 'All' ? '' : countHTML(it.filter(function (o) { return affIt(f.Affects, o) && (!src || o.src === src) && byWho(o); }).length);
      Array.prototype.forEach.call(kindBox.querySelectorAll('[data-aff-kind]'), function (b) { var on = String(b.getAttribute('data-aff-kind') === k); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
      findSay(k);
      // Counted once for every name: a system can have moved thousands of tokens
      var of = Object.create(null), any = 0, plus = function (n) { of[n] = (of[n] || 0) + 1; };
      if (S.on) it.forEach(function (o) { if (src && o.src !== src || !byWho(o)) return; if (affIn(k || 'All', o.c)) any++; plus(o.c); if (o.c !== 'Tokens' && !LANE[o.c]) return; var had = Object.create(null); o.l.forEach(function (x) { x.toks.forEach(function (n) { if (!had[n]) { had[n] = 1; if (isTok(n)) plus(n); } }); }); });
      Array.prototype.forEach.call(bar.querySelectorAll('[data-aff-pick]'), function (op) {
        var n = op.getAttribute('data-aff-pick'), c = n ? of[n] || 0 : any;
        op.classList.toggle('tl-not', !!k && !!n && kindOf(n) !== k); if (S.on) { op.querySelector('.cc-count').outerHTML = countHTML(c); op.hidden = !!n && !c; }
      });
    }
    // The search says what it finds in, and what was typed is looked for again in the kind chosen
    function findSay(k) {
      var fd = bar.querySelector('[data-aff-menu] ~ .cc-dd-finds [data-dd-find]'), t = 'Find in ' + (k || 'Affects'); if (!fd || fd.placeholder === t) return;
      fd.placeholder = t; fd.setAttribute('aria-label', t); if (fd.value.trim()) fd.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // ── From one scale to the next, in one movement: every change and date travels from where it stood to where it
    // now stands, the rows grow or shrink, and the dates of the scale before fade out as the new ones fade in ──
    var moving = null, each = function (l, f) { Array.prototype.forEach.call(l, f); };
    function settle() { if (moving) moving.end(); }
    // What is on screen now, also in the middle of a movement
    function seen() {
      var m = moving, v = { ppm: m ? m.ppm : G.ppm, t: m ? m.t : G.a + S.ms, u: ZOOM[S.z].u, y: {}, h: {}, order: [], ghost: [], g: { a: G.a, ppm: G.ppm }, said: {} };
      each(chart.querySelectorAll('.tl-row:not(.tl-going)'), function (e) { var c = e.getAttribute('aria-label'); v.order.push(c); v.h[c] = e.lastChild.offsetHeight; });
      each(chart.querySelectorAll('.tl-row:not(.tl-going) [data-tl-i]'), function (e) { v.y[e.getAttribute('data-tl-i')] = parseFloat(e.style.top) + (e._dy || 0); v.said[e.getAttribute('data-tl-i')] = e.textContent; });
      var time = function (e) { return G.a + parseFloat(e.style.left) / G.ppm; };
      each(chart.querySelectorAll('.tl-grid .tl-line:not(.tl-line--today):not(.tl-ghost), .tl-head .tl-col:not(.tl-ghost), .tl-head .tl-grp:not(.tl-ghost)'), function (e) {
        var x = (time(e) - v.t) * v.ppm; if (x > -200 && x < G.W + 50) v.ghost.push({ n: e.cloneNode(true), t: time(e), p: e.classList.contains('tl-line') ? 0 : e.classList.contains('tl-grp') ? 1 : 2, x: x });
      });
      var rows = {}; each(chart.querySelectorAll('.tl-row:not(.tl-going)'), function (e) { rows[e.getAttribute('aria-label')] = e.cloneNode(true); }); v.rows = rows;
      if (m) m.end(); return v;
    }
    // At one scale, the rows alone: each opens, closes or grows to what it now holds, its changes moving with it. The dates stand
    // still, so it goes on while the timeline is moved sideways
    function redrawn() { if (!G || !S.on) { draw(); return; } var was = seen(); draw(); morph(was, 0, true); }
    function morph(was, ax, level) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || !G) return;
      var p1 = G.ppm, t1 = G.a + S.ms, W = G.W, unit = ZOOM[S.z].u, cross = unit !== was.u, items = [], tracks = [], extra = [];
      // Where a day stood before, and where it stands now, on screen
      var near = function (t) { var a = (t - was.t) * was.ppm, b = (t - t1) * p1; return Math.max(a, b) > -260 && Math.min(a, b) < W + 60; };
      each(chart.querySelectorAll('.tl-row [data-tl-i]'), function (e) {
        var l = parseFloat(e.style.left), t = G.a + (l + 16) / p1, i = e.getAttribute('data-tl-i'), y = was.said[i] === e.textContent ? was.y[i] : null; if (!near(t)) return;
        items.push({ e: e, l: l + 16, t: t, dy: y == null ? 0 : y - parseFloat(e.style.top), fade: y == null });
      });
      var sameHead = unit === was.u, head = chart.querySelector('.tl-head .tl-lay'), lay = chart.querySelector('.tl-grid .tl-lay'), axes = head.querySelectorAll('.tl-axis'), months = unit !== 'm' && was.u !== 'm';
      if (!level) each(chart.querySelectorAll('.tl-grid .tl-line, .tl-grid .tl-ahead, .tl-head .tl-col, .tl-head .tl-grp, .tl-head .tl-today'), function (e) {
        var l = parseFloat(e.style.left), t = G.a + l / p1; if (!e.classList.contains('tl-ahead') && !near(t)) return;
        var k = e.classList, still = k.contains('tl-ahead') || k.contains('tl-today') || k.contains('tl-line--today') || k.contains('tl-grp') && months;
        items.push({ e: e, l: l, t: t, dy: 0, fade: cross && !still, grp: k.contains('tl-grp') });
      });
      // What a row that stays no longer shows, or now says in other words (a group opened by coming closer), fades where it stood as what follows it comes in
      each(chart.querySelectorAll('.tl-row'), function (e) {
        var old = was.rows[e.getAttribute('aria-label')], into = e.querySelector('.tl-lay'), has = {}; if (!old || !into) return; each(e.querySelectorAll('[data-tl-i]'), function (b) { var i = b.getAttribute('data-tl-i'); if (was.said[i] === b.textContent) has[i] = 1; });
        each(old.querySelectorAll('[data-tl-i]'), function (b) {
          if (has[b.getAttribute('data-tl-i')]) return; var l = parseFloat(b.style.left) + 16, t = was.g.a + l / was.g.ppm; if (!near(t)) return;
          b.style.transform = ''; b.style.left = '-16px'; b.removeAttribute('data-tl-i'); b.removeAttribute('data-tl-sum'); b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; into.appendChild(b); extra.push(b); items.push({ e: b, l: null, t: t, dy: 0, out: true });
        });
      });
      if (cross) was.ghost.forEach(function (g) {
        if (g.p === 1 && months) return; var into = g.p === 0 ? lay : axes[g.p - 1]; g.n.classList.add('tl-ghost'); g.n.setAttribute('aria-hidden', 'true'); g.n.removeAttribute('data-max'); g.n.style.left = '0px'; into.appendChild(g.n); extra.push(g.n);
        items.push({ e: g.n, l: null, t: g.t, dy: 0, out: true, grp: g.p === 1 });
      });
      // At the same unit, a date that made way for Today, or comes back from under it, fades too
      if (!cross && !level) {
        var there = {}, had = {}; each(head.querySelectorAll('.tl-col:not(.tl-ghost)'), function (e) { there[Math.round((G.a + parseFloat(e.style.left) / p1) / 36e5)] = 1; });
        was.ghost.forEach(function (g) { if (g.p !== 2) return; var k = Math.round(g.t / 36e5); had[k] = 1; if (there[k]) return; g.n.classList.add('tl-ghost'); g.n.setAttribute('aria-hidden', 'true'); g.n.style.left = '0px'; axes[1].appendChild(g.n); extra.push(g.n); items.push({ e: g.n, l: null, t: g.t, dy: 0, out: true }); });
        items.forEach(function (o) { if (!o.out && o.e.classList.contains('tl-col') && !had[Math.round(o.t / 36e5)] && Math.abs(o.t - today.getTime()) * was.ppm < 60) o.fade = true; });
      }
      // The rows: one that stays changes height, one that comes opens, one that goes closes where it stood
      var now = {}; each(chart.querySelectorAll('.tl-row'), function (e) { var c = e.getAttribute('aria-label'); now[c] = e; tracks.push({ e: e, tr: e.lastChild, h0: was.h[c] == null ? 0 : was.h[c], h1: e.lastChild.offsetHeight, come: was.h[c] == null }); });
      var after = chart.querySelector('.tl-head');
      was.order.forEach(function (c) {
        if (now[c]) { after = now[c]; return; } var e = was.rows[c]; if (!e) return; e.classList.add('tl-going'); e.setAttribute('aria-hidden', 'true'); e.inert = true; after.parentNode.insertBefore(e, after.nextSibling); after = e; extra.push(e);
        tracks.push({ e: e, tr: e.lastChild, h0: was.h[c], h1: 0, go: true });
        each(e.querySelectorAll('[data-tl-i]'), function (b) { var l = parseFloat(b.style.left) + 16; b.style.transform = ''; items.push({ e: b, l: null, own: true, t: was.g.a + l / was.g.ppm, dy: 0 }); b.removeAttribute('data-tl-i'); b.style.left = '-16px'; });
      });
      var M = moving = { level: level, ppm: was.ppm, t: was.t, end: function () {
        if (moving !== M) return; moving = null; cancelAnimationFrame(M.raf); chart.classList.remove('is-scaling'); extra.forEach(function (n) { n.remove(); });
        items.forEach(function (o) { o.e.style.transform = ''; o.e.style.opacity = ''; o.e._dy = 0; });
        tracks.forEach(function (o) { o.e.style.height = o.e.style.overflow = o.e.style.opacity = ''; });
        glued.forEach(function (g) { g.m = NaN; }); slide(); fill();
      } };
      chart.classList.add('is-scaling');
      var ta0 = was.t + ax / was.ppm, ta1 = t1 + ax / p1, t0 = performance.now(), x0 = (t1 - G.a) * p1;
      var step = function (at) {
        if (moving !== M) return; var k = Math.min(1, Math.max(0, (at - t0) / 420)), q = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        var ppm = was.ppm * Math.pow(p1 / was.ppm, q), ta = ta0 + (ta1 - ta0) * q; M.ppm = ppm; M.t = level ? G.a + S.ms : ta - ax / ppm;
        var fin = Math.max(0, Math.min(1, (q - .35) / .65)), fout = Math.max(0, 1 - q / .6), lead = null;
        items.forEach(function (o) {
          var x = ax + (o.t - ta) * ppm, dy = o.dy * (1 - q); if (o.grp) x = Math.max(8, x);
          o.e._dy = dy; o.e.style.transform = 'translate(' + (x - (o.l == null ? 0 : o.l) + x0) + 'px,' + dy + 'px)';
          if (o.fade) o.e.style.opacity = fin; else if (o.out) o.e.style.opacity = fout;
        });
        // No date is ever drawn over Today as they pass each other
        var nowX = ax + (today.getTime() - ta) * ppm; items.forEach(function (o) { if (!o.e.classList.contains('tl-col')) return; var d = ax + (o.t - ta) * ppm - nowX, clearOf = Math.max(0, Math.min(1, (d < 0 ? -50 - d : d - 32) / 14 + 1)); o.e.style.opacity = Math.min(o.fade ? fin : o.out ? fout : 1, clearOf); });
        // Of the months glued to the left edge only the last one is read
        [false, true].forEach(function (gh) { var l = items.filter(function (o) { return o.grp && !!o.out === gh; }).sort(function (a, b) { return a.t - b.t; }); l.forEach(function (o, i) { var n = l[i + 1]; if (!n) return; var hide = ax + (n.t - ta) * ppm < 8 + tw(o.e.textContent) + 10 && ax + (o.t - ta) * ppm < 8; o.e.style.opacity = hide ? 0 : o.fade ? fin : o.out ? fout : 1; }); });
        tracks.forEach(function (o) { o.e.style.overflow = 'clip'; o.e.style.height = o.h0 + (o.h1 - o.h0) * q + 1 + 'px'; if (o.come) o.e.style.opacity = fin; if (o.go) o.e.style.opacity = fout; });
        if (k < 1) M.raf = requestAnimationFrame(step); else M.end();
      };
      step(t0);
    }
    // Affects sorts the rows: A to Z, Z to A, then the latest changed first again
    var SORTS = { '': ['the latest changed first', 'az', 'A to Z'], az: ['A to Z', 'za', 'Z to A'], za: ['Z to A', '', 'the latest changed first'] };
    function sortHTML() { var k = SORTS[S.sort]; return '<button type="button" class="tl-sort" data-tl-sort="' + S.sort + '" aria-label="Affects, ' + k[0] + '. Sort by ' + k[2] + '" title="Sort by ' + k[2] + '">Affects' + MX_TRI + '</button>'; }
    function resort() {
      S.sort = SORTS[S.sort][1]; draw(); var b = chart.querySelector('.tl-sort'); if (b) b.focus({ preventScroll: true });
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) each(chart.querySelectorAll('.tl-row'), function (e, i) { if (e.animate && i < 40) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); });
    }
    function draw() {
      settle();
      drawnFor = stateNow();
      Array.prototype.forEach.call(bar.querySelectorAll('[data-tl-view]'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-tl-view') === 'timeline') === S.on)); });
      tl.hidden = !S.on; box.hidden = S.on; if (!S.on) return;
      var full = chart.clientWidth, NAME = full < 560 ? 118 : 176, pad = full < 560 ? 4 : 12, W = full - NAME + edge(); if (W < 60) return;
      var from = force != null ? force : G && G.a + S.ms; force = null; G = base(W); if (from) S.ms = clamp(from - G.a); if (Math.abs(S.ms) < 1000) S.ms = 0; G.narrow = full < 560; home = 0; winMs = G.b - G.a; trackW = W; say();
      var X = function (t) { return (t - G.a) / winMs * W; }, tx = X(today.getTime()), px = function (n) { return X(ago(n).getTime()); }, U = ZOOM[S.z].u, wk = U !== 'm'; G.tx = tx;
      var R = rowsNow(), rows = R.rows, still = R.still, f = R.f, src = R.src; shownKey = R.key;
      clear.hidden = f.Source === 'All' && f.Affects === 'All' && brandNow() === 'all' && !S.who && !S.st;

      // Every week or month there is to move to, drawn once
      var h = '', lines = '', groups = [], d = new Date(G.a + MIN), end = G.b + MAX; d.setHours(0, 0, 0, 0); if (U === 'w') d.setDate(d.getDate() - (d.getDay() + 6) % 7); else if (U === 'd') ; else d.setDate(1);
      for (; d.getTime() < end; wk ? d.setDate(d.getDate() + (U === 'd' ? 1 : 7)) : d.setMonth(monthNo(d) + 1)) {
        var cx = X(d.getTime()), key = wk ? d.getFullYear() * 12 + monthNo(d) : d.getFullYear();
        if (!groups.length || groups[groups.length - 1].k !== key) groups.push({ k: key, x: cx, t: wk ? MONTHS[monthNo(d)] + ' ' + d.getFullYear() : String(d.getFullYear()) });
        if (cx + 20 < tx - 30 || cx > tx + 32) h += '<span class="tl-col" style="left:' + cx + 'px">' + (wk ? d.getDate() : MONTHS[monthNo(d)]) + '</span>';
        lines += '<i class="tl-line' + (U === 'd' && d.getDay() !== 1 ? ' tl-line--day' : '') + '" style="left:' + cx + 'px"></i>';
      }
      var gh = groups.map(function (g, j) { var w = tw(g.t) + 10, room = (groups[j + 1] ? groups[j + 1].x : 1e6) - g.x; return '<span class="tl-grp" data-l="' + g.x + '" data-max="' + Math.max(0, room - w) + '" style="left:' + g.x + 'px">' + g.t + '</span>'; }).join('');
      lines = '<i class="tl-ahead" style="left:' + tx + 'px;width:' + (X(end) - tx) + 'px"></i>' + lines + '<i class="tl-line tl-line--today" style="left:' + tx + 'px"></i>';
      drawnX = S.ms * G.ppm;
      var html = '<div class="tl-grid" aria-hidden="true"><div class="tl-lay">' + lines + '</div></div><div class="tl-head"><span class="tl-name tl-name--head">' + sortHTML() + '</span><div class="tl-track"><div class="tl-lay"><div class="tl-axis">' + gh + '</div><div class="tl-axis">' + h + '<span class="tl-today" style="left:' + tx + 'px">Today</span></div></div></div></div>';
      float.hidden = false; float.innerHTML = zoomHTML().replace('</button><button', '</button><span class="tl-ctl-say" aria-live="polite">' + ZOOM[S.z].name.split(',')[0] + '</span><button') + '<i></i>' + TODAY;

      // Each row: a line a source, those in sight first
      var made = rows.map(function (r) {
        var out = '', inSight = used(r.c), all = laid[r.c].map(function (z) { return z.n; }).sort(function (a, b) { return a - b; }), order = inSight.concat(all.filter(function (k, i) { return all.indexOf(k) === i && inSight.indexOf(k) < 0; }));
        laid[r.c].forEach(function (z) {
          if (!near(z)) return; var o = z.l[0], sum = z.l.length > 1, tag = sum ? sumTag(z.l) : o.tag;
          out += '<button type="button" class="cc-status tl-pt tl-pt--' + o.src + (z.l.every(isNew) ? ' tl-pt--new' : '') + (z.l.every(gone) ? ' tl-pt--off' : '') + '" tabindex="-1" data-tl-i="' + (sum ? 'g' : '') + o.i + '"' + (sum ? ' data-tl-sum="' + esc(z.key) + '" aria-expanded="' + z.open + '"' : '') + ' data-a="' + z.a + '" data-e="' + z.e + '" aria-label="' + esc(sum ? r.c + ': ' + tag + ', ' + span(z.l) : o.full) + '" style="left:' + z.a + 'px;width:' + (z.e - z.a) + 'px;top:' + (order.indexOf(z.n) * LH + 6) + 'px">' + icon(o) + '<span class="tl-what">' + esc(tag) + '</span>' + (sum ? SUM_MARK : '') + '</button>';
        });
        return { c: r.c, name: (REAL[r.c] ? '<a href="#' + esc(cid(r.c)) + '/history" title="' + esc(r.c) + '">' + esc(r.c) + '</a>' : '<span title="' + esc(r.c) + '">' + esc(r.c) + '</span>') , h: tall(r.c), t: '<div class="tl-lay">' + out + '</div>' + (r.on ? '' : '<span class="cc-hidden-text">Nothing in this period</span>') };
      });
      shownKey += '|' + shape(rows);
      // Nothing to draw: the control center's own empty state in the middle of the page, with the one step that helps: to the latest change there is, or out of the filters
      var none = ''; if (!rows.length) {
        var last = null, picked = src || S.who || S.st || f.Affects !== 'All' || brandNow() !== 'all'; still.forEach(function (r) { r.it.forEach(function (o) { if (!last || o.a < last.a) last = o; }); });
        var ic = document.querySelector('.cc-sidebar a[href="#history"] svg');
        none = '<div class="tl-empty cc-empty">' + (ic ? '<span class="cc-empty-mark"><svg class="cc-empty-ic" viewBox="' + ic.getAttribute('viewBox') + '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic.innerHTML + '</svg></span>' : '') +
          '<strong class="cc-empty-title">' + (last ? 'Nothing changed in this period' : picked ? 'No activity with these filters' : 'No activity yet') + '</strong><span class="cc-empty-hint">' + (last ? 'The latest change' + (picked ? ' with these filters' : '') + ' was on ' + esc(day(ago(last.a))) + '.' : picked ? 'Nothing matches them at any date.' : 'Changes show here as they are made.') + '</span>' +
          (last || picked ? '<div class="cc-empty-act">' + (last ? '<button type="button" class="cc-btn" data-tl-at="' + ago(last.a).getTime() + '">Go to it</button>' : '') + (picked ? '<button type="button" class="cc-btn" data-tl-out>Clear filters</button>' : '') + '</div>' : '') + '</div>';
      }
      chart.classList.toggle('is-empty', !rows.length);
      var act = document.activeElement, hadI = chart.contains(act) && act.getAttribute('data-tl-i');
      chart.style.setProperty('--tl-name', NAME + 'px'); chart.style.setProperty('--tl-pad', pad + 'px'); // Only what differs is drawn again: a row that stays keeps its name, and its track where nothing in it moved
      if (html !== headWas) { headWas = html; Array.prototype.forEach.call(chart.querySelectorAll('.tl-grid, .tl-head'), function (e) { e.remove(); }); chart.insertAdjacentHTML('afterbegin', html); }
      var was = chart.querySelector('.tl-empty'); if (was) was.remove();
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
      tabStop();
    }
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
    var rest = function () { if (down) return; say(); var now = rowsNow(); if (now.key + '|' + shape(now.rows) !== shownKey || Math.abs(S.ms * G.ppm - drawnX) > G.W * .4) redrawn(); else tabStop(); };
    function pan(px) { if (moving && !moving.level) settle(); S.ms = clamp(S.ms + px / trackW * winMs); if (!raf) raf = requestAnimationFrame(function () { raf = 0; slid(); }); clearTimeout(idle); idle = setTimeout(rest, 400); }
    // Far from what is drawn, the next stretch is drawn before it is reached
    function slid() { slide(); if (Math.abs(S.ms * G.ppm - drawnX) > G.W * .8) redrawn(); }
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
    var stateNow = function () { var f = words(); return [S.on, S.all, S.z, S.sort, f.Source, f.Affects, brandNow(), S.who, S.st].join('|'); };
    // A state whose decisions all fell in another time: the timeline goes to the newest of them, never an empty page
    var toFound = function () { if (!S.on || !S.st || !G || chart.querySelector('.tl-row')) return; var l = it.filter(function (o) { return o.holds && byWho(o) && affIt(words().Affects, o); }).sort(function (a, b) { return a.a - b.a; }); if (l[0]) glide(ago(l[0].a).getTime() - G.a - winMs / 2); };
    whoDone = function () { redraw(); toFound(); if (S.who || S.st) clear.hidden = false; };
    var redraw = function () { fitFind(); whoSay(); if (!S.on) sec.dispatchEvent(new CustomEvent('tl-table')); kinds(); if (stateNow() !== drawnFor) draw(); clearSay(); };
    bar.addEventListener('click', function (e) {
      var v = e.target.closest('[data-tl-view]'); if (v) { S.on = v.getAttribute('data-tl-view') === 'timeline'; setHashQuery({ view: S.on ? 'timeline' : null }); }
      if (e.target.closest('[data-pb-clear]')) S.who = S.st = '';
      setTimeout(redraw, 0);
    }, true);
    // The kinds and the search stay in sight while the names under them scroll
    function fitFind() { var l = kindBox && kindBox.closest('.cc-select-list'), fd = l && l.querySelector('.cc-dd-find'); if (fd && fd.offsetHeight) { l.style.setProperty('--tl-kinds', kindBox.offsetHeight + 'px'); l.style.scrollPaddingTop = fd.offsetHeight + kindBox.offsetHeight + 'px'; } }
    tl.addEventListener('click', function (e) {
      var b = e.target.closest('button'), rw = e.target.closest('.tl-row'); if (!b) { if (rw && !e.target.closest('a')) openAll(rw.getAttribute('aria-label'), rw); return; }
      if (b.hasAttribute('data-tl-sort')) resort();
      else if (b.hasAttribute('data-tl-zoom')) { var by = +b.getAttribute('data-tl-zoom'); zoom(by, null, String(by)); }
      else if (b.hasAttribute('data-tl-at')) { glide(+b.getAttribute('data-tl-at') - G.a - winMs / 2); chart.tabIndex = -1; chart.focus({ preventScroll: true }); }
      else if (b.hasAttribute('data-tl-out')) { clear.hidden = false; clear.click(); setTimeout(function () { var at = chart.querySelector('[data-tl-at]'); if (at) at.click(); }, 60); }
      else if (b.hasAttribute('data-tl-go')) { var g = +b.getAttribute('data-tl-go'), inEmpty = !!b.closest('.tl-empty'); glide(g ? S.ms + g * winMs / 2 : home); if (inEmpty) { var r1 = chart.querySelector('.tl-row'); if (r1) r1.focus({ preventScroll: true }); }; }
      else if (b.hasAttribute('data-tl-all')) { S.all = !S.all; redrawn(); foot.querySelector('button').focus(); }
      else if (b.hasAttribute('data-tl-sum')) { var sk = b.getAttribute('data-tl-sum'); if (S.open[sk]) delete S.open[sk]; else S.open[sk] = 1; S.focus = b.getAttribute('data-tl-i'); b.focus({ preventScroll: true }); redrawn(); }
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
      if (!G) { draw(); return; }
      if (W === G.W) return;
      settle();
      // What is beside the timeline pushes it (Info opening at the right): the dates at its right edge stay there, and today with them
      var by = (G.W - W) / G.ppm; S.ms = clamp(S.ms + by); home += by;
      if (G.narrow !== narrow) { draw(); return; }
      G.W = W; G.b = G.a + W / G.ppm; winMs = G.b - G.a; trackW = W; stick(); slide();
      clearTimeout(sized); sized = setTimeout(rest, 300);
    }).observe(tl);
    draw();
    return { passes: passes, openRow: openRow };
  }
