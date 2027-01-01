  /* ── A component's state in Parity, Accessibility and Documentation, and its words: decided here only. The Status
     table, its cards and filters, and the component's own area tabs all read it, so a word or a rule changed here
     changes everywhere. ────────────────────────────────────────────────────────────────────────────────────────── */
  // why: the reason a state's word does not say itself (an N/A), the same in the table's tip and the area's info box.
  // Why a check could not run, in plain words (the raw error is for a developer: in the tip beside it, never in the
  // sentence). Every place that says a check did not run says it so.
  function plainWhy(raw) {
    var r = String(raw || '');
    if (/no markup/i.test(r)) return 'the code has no markup for it yet';
    if (/not opened/i.test(r)) return 'the test browser never opened it';
    if (/time(d)? ?out|ran out of time/i.test(r)) return 'the test ran out of time before reaching it';
    if (/cannot|undefined|not a function|not defined|typeerror|referenceerror|error|failed|not rendered|not drawn/i.test(r)) return 'it broke when the test drew it on its own: its code needs something the test did not give it, such as a setting, data or a service';
    return 'it was not drawn on the page the test opened';
  }
  // The raw reason, tidied, for a developer: what the browser said.
  function rawWhy(raw) { return String(raw || '').replace(/^\w+\)\s*\(/, '').replace(/\)?\s*\(?not rendered\)?$/i, '').replace(/^\(|\)$/g, '').trim(); }
  function whyTip(raw) { var d = rawWhy(raw); return d ? tipHTML('What the test browser said: ' + d, 'Technical detail') : ''; }
  function stateC(cls, say, fix, dec, why) { return { cls: cls, say: say, fix: fix || 0, dec: dec || 0, why: why || '' }; }
  // The checks a state counts: its own count, else what it has to fix or decide (Missing documentation: one, to write).
  function checksOf(x) { return !x || x.say === 'N/A' || x.say === 'Untested' ? 0 : x.n != null ? x.n : x.fix + x.dec; }
  // Why an area is N/A, as precisely as is known: only one side has the component, or nothing of that kind applies.
  var NA_WHY = {
    codeOnly: 'Only the code has this component: Figma has nothing to compare it with.',
    figmaOnly: 'Only Figma has this component: the code has nothing to compare it with yet.',
    // Accessibility is tried on the code, not compared: one not in the code has nothing to try yet.
    figmaOnlyA11y: 'Not in the code yet: there is nothing to try in a browser until it is built.',
    cssOnly: 'Not a component of the code yet (the code has only its CSS class): nothing to compare until it is built.',
    cssOnlyA11y: 'Not a component of the code yet (the code has only its CSS class): nothing to try in a browser until it is built.',
    Parity: 'Nothing of it was read from Figma or the code to compare yet.',
    Accessibility: 'No accessibility check applies to it.',
    Documentation: 'No kind of documentation applies to it.'
  };
  // A word whose reason is not plain, said in a tip beside it: N/A, and Untested while the browser tests it.
  var STATE_WHY = {
    'N/A': 'Not applicable: only Figma or only the code has this component, or it has nothing of this kind to check.',
    Untested: 'Being tested in the background in this browser. This updates as soon as its results are in.'
  };
  // The word with its coloured dot (N/A has no state to colour: the word alone).
  function statePill(cls, say) { return '<span class="pg-par-status pg-par--' + cls + (say === 'Untested' ? ' is-untested' : '') + '">' + (say === 'N/A' ? '' : '<span class="pg-par-sign" aria-hidden="true"></span>') + esc(say) + '</span>'; }
  // withA11y: its accessibility has been tried (here, or baked into the page); else it is Untested.
  function componentStates(c, withA11y) {
    if (withA11y === undefined) withA11y = ALL || !!c.__a11y;
    var all = healthRowsOf(healthAllRows(c, withA11y)), untested = !withA11y;
    var of = function (a) { var rows = all.filter(function (r) { return r.area === a; }); return { n: rows.length, fix: rows.filter(function (r) { return r.st === 'todo'; }).length, dec: rows.filter(function (r) { return r.st === 'check'; }).length }; };
    var p = of('Parity'), a = of('Accessibility'), d = of('Documentation');
    if (untested) a = { n: 0, fix: 0, dec: 0 };
    // Only the code has it: nothing in Figma to compare with, so nothing to fix or decide in Parity (its one task, to add
    // it to Figma or remove it from the code, is on its Figma side).
    if (c.codeOnly) p = { n: 0, fix: 0, dec: 0 };
    // Match: all its props, tokens and values the same in Figma and the code. Partial: some the same, some not.
    // Differs: none the same, something to fix. N/A: only one side has it, or nothing to compare.
    // Unsure: nothing known to differ, only things to decide (none the same yet, none different either).
    var par = !p.n ? stateC('none', 'N/A', 0, 0, c.codeOnly ? NA_WHY.codeOnly : NA_WHY.Parity) : !p.fix && !p.dec ? stateC('match', 'Match') : p.n - p.fix - p.dec > 0 ? stateC('figma', 'Partial', p.fix, p.dec) : !p.fix ? stateC('figma', 'Unsure', 0, p.dec) : stateC('differs', 'Differs', p.fix, p.dec);
    // Met: nothing to fix or decide. Issues: something to fix. Review: something to decide. Untested: not tried yet.
    var acc = untested ? stateC('none', 'Untested') : a.fix ? stateC('differs', 'Issues', a.fix, a.dec) : a.dec ? stateC('figma', 'Review', 0, a.dec) : a.n ? stateC('match', 'Met') : stateC('none', 'N/A', 0, 0, (c.__a11y && c.__a11y.live && c.__a11y.live.standIn) || NA_WHY.Accessibility);
    // Written: everything written. Missing: nothing written at all. Partial: anything between, text to check included.
    var doc = !d.n ? stateC('none', 'N/A', 0, 0, c.codeOnly ? NA_WHY.codeOnly : NA_WHY.Documentation) : !d.fix && !d.dec ? stateC('match', 'Done') : d.fix === d.n ? stateC('differs', 'Missing', d.fix, d.dec) : stateC('figma', 'Review', d.fix, d.dec);
    // How many checks each state counts, so a card can say how much of them is done (its percentage).
    par.n = p.n; acc.n = a.n; doc.n = d.n;
    return { par: par, acc: acc, doc: doc, all: all, untested: untested, fix: p.fix + a.fix + d.fix + (c.codeOnly ? 1 : 0), dec: p.dec + a.dec + d.dec };
  }
  // The stage the page suggests for it, from what it measures, in the Status row's own words: Stable when Parity is
  // Match, Accessibility Met and Documentation Written (N/A counts as met) and, when the project's tests report it, at
  // least STABLE_COVERAGE of its lines covered; Deprecated when a release retired it or Figma or the code says so, with
  // what replaces it; Beta otherwise, with what is left. None while its accessibility is untested, and none for a
  // component only one side has. The team's own stage (c.status) is never replaced: the suggestion is said beside it
  // only when they differ.
  var STABLE_COVERAGE = 80;
  function suggestedStage(c) {
    if (c.retiring) return { kind: 'deprecated', status: 'Deprecated', why: [c.retiring.from ? 'retired, as ' + c.retiring.from + ' says' : 'retired'], instead: c.retiring.instead || null };
    if (c.codeOnly || cssOnly(c)) return null;
    var s = componentStates(c);
    if (s.untested) return null;
    var left = [];
    if (s.par.say !== 'Match') left.push('Parity ' + s.par.say);
    if (s.acc.say !== 'Met' && s.acc.say !== 'N/A') left.push('Accessibility ' + s.acc.say);
    if (s.doc.say !== 'Done' && s.doc.say !== 'N/A') left.push('Documentation ' + s.doc.say);
    if (c.coverage && c.coverage.lines < STABLE_COVERAGE) left.push('tests cover ' + Math.round(c.coverage.lines) + '% of its lines, under ' + STABLE_COVERAGE + '%');
    return left.length ? { kind: 'beta', status: 'Beta', why: left }
      : { kind: 'stable', status: 'Stable', why: ['Parity Match, Accessibility ' + s.acc.say + ', Documentation ' + s.doc.say + (c.coverage ? ', tests cover ' + Math.round(c.coverage.lines) + '% of its lines' : '')] };
  }
  // The stage the page measures, on the Tasks page: one to set when the team gave none, one to look at again when it
  // differs from the team's. The team makes it its own with status in contract.authored.json.
  function stageRows(c) {
    var sug = suggestedStage(c), team = c.status;
    if (!sug || (team && team.kind === sug.kind)) return [];
    var why = sug.why.join(' · ');
    var said = team ? 'Its stage says ' + team.status + ', but what the page measures makes it ' + sug.status + ' (' + why + ').' : 'No stage yet: what the page measures makes it ' + sug.status + ' (' + why + ').';
    var how = team ? 'Keep ' + team.status + ', or change its status in contract.authored.json.' : 'Set its status in contract.authored.json (' + sug.kind + ').';
    return [{ key: c.name + '\u0000stage', area: 'System', kind: 'Stage', figma: '', code: '', todo: esc(how + (sug.instead ? ' Use ' + sug.instead + ' instead.' : '')), why: '<p>' + esc(said) + '</p>',
      who: WHO.both, st: 'check', rel: '', at: DATA.builtAt || null,
      scope: { scope: 'shared', reason: 'Shared: its stage is what every product reads before it uses ' + c.name + '.' } }];
  }
  // A component's area tab and the state it carries, as its Status row says it.
  var AREA_STATE = { parity: 'par', a11y: 'acc', docs: 'doc' };
  function areaState(btn, x) {
    if (!btn) return;
    Array.prototype.forEach.call(btn.querySelectorAll('.cc-tab-state'), function (n) { n.remove(); });
    var arrow = btn.querySelector(':scope > .cc-dd-mark');   // a tab with a list: its dot before its arrow, the arrow always last (the owner's, 13 December 2026)
    if (x) { if (arrow) arrow.insertAdjacentHTML('beforebegin', stateMark(x)); else btn.insertAdjacentHTML('beforeend', stateMark(x)); }
  }
  // On a tab, the state's dot alone, its word said to a screen reader; N/A, nothing (its area says why, in an info box).
  function stateMark(x) { return !x || x.say === 'N/A' ? '' : '<span class="cc-tab-state"><span class="pg-par-status pg-par--' + x.cls + (x.say === 'Untested' ? ' is-untested' : '') + '"><span class="pg-par-sign" aria-hidden="true"></span></span><span class="cc-hidden-text">, ' + esc(x.say) + '</span></span>'; }
  // An area whose state is N/A says why at its top, in the same words as the Status table's tip (STATE_WHY).
  function naInfo(x) { return x && x.say === 'N/A' ? areaInfo(x.why || STATE_WHY['N/A']) : ''; }
  // The one info box an area uses to say why it has nothing to show (N/A, nothing moves, no commit, not used yet).
  function areaInfo(words) { return '<p class="cc-info cc-area-na">' + esc(words) + '</p>'; }
  function areaNA(area, x) {
    if (!area) return;
    var had = area.querySelector('.cc-area-na'); if (had) had.remove();
    var at = area.querySelector('.pg-footer') || area; if (x && x.say === 'N/A') at.insertAdjacentHTML('afterbegin', naInfo(x));
  }
  // Each row's status in its area's own words, the Status page's: Parity Differs, Unsure, Match; Accessibility Issues,
  // Review, Met; Documentation Missing, Review, Done, the Documentation page's own words everywhere (the owner's, 15 November 2026). Elsewhere, the general words (STATUS).
  var ROW_WORD = {
    Parity: { todo: 'Differs', check: 'Unsure', done: 'Match' },
    Accessibility: { todo: 'Issues', check: 'Review', done: 'Met' },
    Documentation: { todo: 'Missing', check: 'Review', done: 'Done' },
    Rules: { todo: 'Fix', check: 'Decide', done: 'Done' }   // the Rules page's own words
  };
  function rowWord(st, area) { return (ROW_WORD[area] && ROW_WORD[area][st]) || (STATUS[st] || STATUS.none)[1]; }
  // The four cards above the table, read from its rows: the same components (one a family, a part with its parent)
  // and the same states, in the same words (Match, Differs; Built, Unsure, Missing; Met, Issues, Review,
  // Untested; Done, Review, Missing). The big number is what is done; the bar and its legend split the rest.
  // The score cards on one row while each one's number, its word and its links fit in it, else two a row, else one.
  // Their size is the system's own (its heading font), so it is measured, never a width written here: held to the
  // window's width, four cards beside the menu on a 1280px laptop spilled Match, Built, Done and Met past their edge,
  // and See Partial broke onto two lines. Measured again once the system's font is in, and on every resize.
  function fitTiles(tiles) {
    if (!tiles || tiles._fit) return;
    tiles._fit = true;
    var n = Number(tiles.style.getPropertyValue('--cc-tiles')) || tiles.children.length;
    // A card too narrow: anything drawn into its padding or past it (its title's i, the number's word, the count at its
    // foot), or its number's line or its foot's broken onto a second line (they wrap only so a single card never spills).
    var oneLine = function (row) {   // every item beside the tallest: each overlaps its height (a dot centred, a word on the baseline)
      var rs = row ? [].filter.call(row.children, function (k) { return k.getClientRects().length; }).map(function (k) { return k.getBoundingClientRect(); }) : [];
      var tall = rs.reduce(function (m, r) { return r.height > m.height ? r : m; }, rs[0]);
      return rs.every(function (r) { return r.top < tall.bottom - 1 && r.bottom > tall.top + 1; });
    };
    var spills = function () {
      return [].some.call(tiles.children, function (c) {
        var cs = getComputedStyle(c), edge = c.getBoundingClientRect().right - parseFloat(cs.paddingRight);
        var num = c.querySelector('.cc-health-num');
        if ([].some.call(c.querySelectorAll('.cc-health-top > *, .cc-health-num > *, .cc-health-legend > *, .cc-health-go > *'), function (k) { return k.getBoundingClientRect().right > edge + 0.5; })) return true;
        return !!(num && num.querySelector('.cc-health-dot') && !oneLine(num)) || !oneLine(c.querySelector('.cc-health-go'));
      });
    };
    var set = function () {
      if (!tiles.isConnected || !tiles.getClientRects().length) return;
      var cols = n;
      tiles.style.setProperty('--cc-tiles', String(cols));
      while (cols > 1 && spills()) { cols = cols > 2 ? 2 : 1; tiles.style.setProperty('--cc-tiles', String(cols)); }
    };
    set();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
    // One resize listener for every set of tiles, and those no longer in the page let go each time another is fitted:
    // a listener and a watcher each, kept, held every component page the accessibility sweep had tried and let go,
    // and a large system's sweep grew to some 6 GB.
    FITS = (FITS || []).filter(function (f) { if (f.tiles.isConnected) return true; if (f.ro) f.ro.disconnect(); return false; });
    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
    if (ro) ro.observe(tiles.parentElement || tiles);
    FITS.push({ tiles: tiles, set: set, ro: ro });
    if (!fitTiles.listening) { fitTiles.listening = true; addEventListener('resize', function () { FITS.forEach(function (f) { f.set(); }); }); }
  }
  var FITS = FITS || [];   // the summary cards of a page drawn before this line are in it already

  function fillHealth(mx) {
    if (!hl || !mx) return;
    var figmaRows = mx.filter(function (o) { return o.figma; }), built = figmaRows.filter(function (o) { return o.code === 'found' || o.code === 'css'; });
    var BAR = { match: 'done', figma: 'check', differs: 'fix', none: 'none' };
    var ORDER_ = { done: 0, check: 1, fix: 2, none: 3 };
    // Each state of a column, counted: its words as the table says them, its colour as its dot has it.
    var states = function (list, pick, na) {   // na: what the grey part says (a check that cannot apply to it)
      var by = {}, out = [];
      list.forEach(function (o) { var x = pick(o), w = x.say === '–' ? 'N/A' : x.say; if (!by[w]) { by[w] = { cls: BAR[x.cls] || 'none', n: 0, word: w }; out.push(by[w]); } by[w].n++; });
      return out.sort(function (p, q) { var a = MX_ORDER.indexOf(p.word), b = MX_ORDER.indexOf(q.word); return (a < 0 ? 99 : a) - (b < 0 ? 99 : b) || ORDER_[p.cls] - ORDER_[q.cls]; }).map(function (x) { return { cls: x.cls, n: x.n, word: x.word, say: x.n + ' ' + (x.word === 'N/A' ? (na || 'with nothing to compare') : /^[A-Z]{2}/.test(x.word) ? x.word : x.word.charAt(0).toLowerCase() + x.word.slice(1)) }; });   // N/A said in words: only one side has it, or nothing of this kind to check
    };
    var countOf = function (parts, word) { return (parts.filter(function (x) { return x.word === word; })[0] || { n: 0 }).n; };
    // Rows of checks, each done, to check (it waits for a person) or to fix: how many of each.
    var rowsSplit = function (rows) { var s = { all: 0, fix: 0, dec: 0 }; rows.forEach(function (r) { s.all++; if (r.st === 'todo') s.fix++; else if (r.st === 'check') s.dec++; }); return s; };
    // Of every check a column's rows count (never one N/A or not tried yet), how many are to check and to fix.
    var checksSplit = function (list, k) { var s = { all: 0, fix: 0, dec: 0 }; list.forEach(function (o) { var x = o[k], n = checksOf(x); if (!n) return; var f = Math.min(n, x.fix), d = Math.min(n - f, x.dec); s.all += n; s.fix += f; s.dec += d; }); return s; };
    // A card in shares of 100: what is done, the big number, rounded down so 100% is all done, and the rest split between
    // to check and to fix so the three always add up to 100. The bar draws these shares and its legend says them, so
    // what the bar shows is what the numbers say. words: the table's words for what is done, to check and to fix.
    var card = function (title, s, words) {
      var o = { title: title, pct: null, pctWord: words[0], rest: [] };
      if (!s.all) return o;
      var pct = Math.floor((s.all - s.fix - s.dec) / s.all * 100), rest = 100 - pct, fix = s.fix + s.dec ? Math.round(rest * s.fix / (s.fix + s.dec)) : 0;
      o.pct = pct;
      o.rest = [{ cls: 'check', pct: rest - fix, word: words[1], any: s.dec > 0 }, { cls: 'fix', pct: fix, word: words[2], any: s.fix > 0 }].filter(function (x) { return x.any; });
      return o;
    };
    var share = function (p) { return p < 1 ? '<1%' : p + '%'; };
    var tile = function (o) {
      var tip = o.how ? tipHTML(o.how, 'How ' + o.title + ' is counted', o.howParts ? { parts: o.howParts } : undefined) : '';
      var parts = o.pct == null ? [] : [{ cls: 'done', pct: o.pct, any: o.pct > 0 }].concat(o.rest);
      // The bold bar every card on the page draws (boldBar, 00-start.js), each state as wide as its share.
      var barHTML = boldBar(parts.filter(function (x) { return x.any; }).map(function (x) { return { cls: x.cls, n: Math.max(1, x.pct) }; }));
      // Only what is left, side by side: its share, in the table's word. What a browser has not tried yet is said apart,
      // with no share: none of it is counted yet.
      // The same words, markers and colour as every page's cards (boldWords, 00-start.js, the owner's, 1 December 2026).
      // No link to what differs by browser here: the Accessibility page's own filter says it (the owner's, 8 December 2026).
      var legend = boldWords(o.rest.map(function (x) { return { cls: x.cls, n: 1, line: share(x.pct) + ' ' + x.word }; }).concat(o.untested ? [{ cls: 'none is-untested', n: 1, line: o.untested + ' Untested' }] : []));
      legend = legend.replace('<p class="cc-bold-words">', '<p class="cc-health-legend cc-bold-words">');
      // At its foot, on one line: how many of everything in the system are done in full here (complete, never the big
      // number's word, which counts the work), and the link down to the table with that filter on (its arrow points down).
      var done = '<p class="cc-health-done"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M5.5 8.2l1.7 1.7 3.3-3.4"/></svg><b>' + o.doneN + '</b> of ' + o.total + ' complete</p>';
      // The share done, big, after a green dot that ties it to the green of the bar, and its word beside it (51% Match).
      var count = '<div class="cc-health-count"><p class="cc-health-num">' + (o.pct == null ? '–' : (o.pct ? '<span class="cc-health-dot" aria-hidden="true"></span>' : '') + '<span class="cc-health-pct">' + o.pct + '<span class="cc-health-side"><span class="cc-health-unit">%</span><span class="cc-health-out">' + esc(o.pctWord) + '</span></span></span>') + '</p></div>';
      return '<div class="cc-health-tile"><div class="cc-health-top"><p class="cc-health-label">' + esc(o.title) + '</p>' + tip + '</div>' + count + barHTML + legend + readWords(o.read) + '<div class="cc-health-go">' + done + '</div></div>';
    };
    // Every card counts over the same whole: everything the table lists, as its All filter does. Parity compares only
    // what the code has built; Accessibility tries only that, in a browser.
    var builtRows = figmaRows.filter(function (o) { return o.code !== 'missing'; });
    var parP = states(mx, function (o) { return o.par || { say: 'N/A' }; }), codeP = states(mx, function (o) { return { cls: { found: 'match', css: 'match', unsure: 'figma', missing: 'differs' }[o.code], say: MX_WORD.code[o.code] }; });
    var accP = states(mx, function (o) { return o.acc || { say: 'N/A' }; }), docP = states(mx, function (o) { return o.doc || { say: 'N/A' }; });
    // Accessibility by criterion, over the whole system: a criterion is met when nothing tried fails it or waits on it,
    // to review when only a check by hand is left somewhere, failing when anything fails it. One that fails anywhere is
    // not met: that is how an audit reads WCAG.
    var a11yAll = [];
    // Documentation by what people write: the page existing and its properties are the engine's own, never counted.
    var docOwn = [];
    COMPONENTS.forEach(function (c) {
      var s = componentStates(c);
      s.all.forEach(function (r) {
        if (r.area === 'Accessibility') a11yAll.push(r);
        if (r.area === 'Documentation' && (!c.codeOnly || CODE_DOCS) && r.kind !== 'Intent layer' && r.kind !== 'Properties') docOwn.push(r);
      });
    });
    var bySc = a11yCriteria(a11yAll), scSplit = rowsSplit(Object.keys(bySc).map(function (k) { return { st: bySc[k].st }; }));
    var pT = card('Parity', checksSplit(builtRows, 'par'), ['Match', 'Unsure', 'Differs']);
    // Code's checks are the rows themselves: built, the rest unsure (or only its CSS class) or missing.
    var unsureN = countOf(codeP, 'Unsure'), cssN = countOf(codeP, 'CSS only'), missingN = countOf(codeP, 'Missing');
    var iT = card('Code', { all: MX_HIDE.Code ? 0 : mx.length, fix: missingN, dec: unsureN + cssN }, ['Built', cssN && unsureN ? 'Unsure or CSS only' : cssN ? 'CSS only' : 'Unsure', 'Missing']);
    var aT = card('Accessibility', scSplit, ['Met', 'Review', 'Issues']);
    aT.untested = countOf(accP, 'Untested');
    var dT = card('Documentation', rowsSplit(docOwn), ['Done', 'Review', 'Missing']);
    // What the Documentation card counts, for Ask to answer "how much documentation is left" with the card's own numbers
    // (42-ask.js): each piece to write or to review, with its component (15 December 2026).
    window.CC_DOC_TODO = { components: mx.length, complete: 0, rows: docOwn.filter(function (r) { return r.st === 'todo' || r.st === 'check'; }).map(function (r) { return { c: String(r.key || '').split('\u0000')[0], kind: r.kind, st: r.st }; }), all: docOwn.length };
    [[pT, parP], [iT, codeP], [aT, accP], [dT, docP]].forEach(function (x) { x[0].total = mx.length; x[0].doneN = countOf(x[1], x[0].pctWord); });
    window.CC_DOC_TODO.complete = dT.doneN;
    // What each card counts, said simply: one or two fixed sentences a person reads at a glance (25 words at most, nothing
    // made from data: test/control-center-template.test.mjs holds them to it).
    pT.how = 'How closely the code matches Figma, in every property, token and value. The line under it counts what matches in full.';
    iT.how = 'How much of the system exists in the code. The line under it counts what is built.';
    aT.how = 'WCAG 2.2 AA: level A and AA criteria met ÷ all of them, rounded down. Met only when no component fails it.';
    // The criteria that belong to a page are not counted on the card: each one left is a row of the table below.
    dT.how = 'How much of each component\'s documentation is written. The line under it counts what is written in full.';
    // Under the sentence, in the same bubble: what the number was counted from, when that side was last read, and what
    // it could not see. A number with no method behind it is trusted blindly or not at all, and the three facts are
    // the ones somebody checking a figure asks for. The sentence above stays fixed words (the tips test holds it);
    // these are data, so they live here, and a part with nothing to say is left out by tipHTML.
    var B = DATA.built || {};
    var readAt = function (iso) { return iso ? dayShort(iso) : ''; };
    var figmaRead = readAt(B.figmaRead), buildRead = readAt(B.at || DATA.builtAt);
    var naOf = function (parts) { return countOf(parts, 'N/A'); };
    var plural = function (n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); };
    pT.howParts = [['Counted from', 'Figma and the code, property by property'], ['Figma last read', figmaRead],
      ['Not counted', naOf(parP) ? plural(naOf(parP), 'component') + ' with only one side to read' : '']];
    iT.howParts = [['Counted from', 'The code, against every component Figma has'], ['Code last read', buildRead]];
    // Documentation has four sources and no other (Figma, the code, the contract, the intent layer); what the engine
    // writes itself is not counted, because it is not what a team wrote.
    dT.howParts = [['Counted from', DATA.noFigma ? 'The code, the contract and the intent layer' : 'Figma, the code, the contract and the intent layer'], ['Last read', buildRead],
      ['Not counted', 'What the engine writes itself: that a page exists, and its properties']];
    aT.howParts = [['Counted from', 'Each component tried in this browser, against WCAG 2.2 AA'], ['Last tried', buildRead],
      ['Not counted', aT.untested ? plural(aT.untested, 'component') + ' this browser has not tried yet' : '']];
    // What the last check read, and what it left out of the one before (read-from.mjs): Code and Documentation are read
    // whole on every build, so only these two can read less. Parity's components are the card's own count.
    var RF = DATA.readFrom || {}, parRead = builtRows.length - naOf(parP), parThemes = (RF.parity || {}).themes;
    aT.read = RF.a11y;
    pT.read = { line: parRead > 0 ? 'Read from ' + plural(parRead, 'component') + (parThemes ? ' and ' + plural(parThemes, 'theme') : '') + '.' : null, less: (RF.parity || {}).less };
    pT.howParts = pT.howParts.concat((RF.parity || {}).parts || []);
    aT.howParts = aT.howParts.concat((RF.a11y || {}).parts || []);
    // In the menu's order: Documentation before Accessibility, as their pages are (the owner's, 15 November 2026).
    // A card with nothing counted (built from the code alone: no Figma to compare, no documentation to count) is left
    // out, never a dash over 0 of everything: the page shows what it knows. Accessibility stays while a browser has
    // components to try.
    var shown = [pT, iT, dT, aT].filter(function (o) { return o.pct != null || o.untested; });
    var tiles = shown.map(tile).join('');
    // A Figma token that is no longer accepted: every number read from Figma stays as it was until a new one is there.
    var ft = DATA.figmaToken, tokenNote = !ft ? '' : '<p class="cc-pending cc-figma-token"><b>' + esc(ft.says) + '.</b> What comes from Figma is still as read on ' + esc(dayShort(ft.read)) + '. Create a new one in Figma, under Settings, Security, Personal access tokens. Put it in <code>FIGMA_TOKEN</code> in ' + (ft.where === 'the environment' ? 'the environment' : '<code>' + esc(ft.where) + '</code>') + ', then build the control center again.</p>';
    var html = tokenNote + '<div class="cc-health"><div class="cc-health-tiles" style="--cc-tiles:' + shown.length + '">' + tiles + '</div></div>';
    var box = hl.querySelector('.cc-health-box') || hl.appendChild(document.createElement('div'));
    box.className = 'cc-health-box';
    if (box._drawn !== html) { box.innerHTML = html; box._drawn = html; fitTiles(box.querySelector('.cc-health-tiles')); }
  }
  // Only the kind chosen, its own tables, and its own count of what is to fix and to check; the numbers stay as they are.
  // Accessibility last: what a browser still has to try is numbered after the rest, so no other number moves.
  // What the page itself stands in for (a control the system lacks) comes last, as the Control center's own.
  var TODO_KINDS = ['Parity', 'Rules', 'Motion', 'Documentation', 'Migration', 'Products', 'System', 'Accessibility', 'Control center'];
  // The tabs in the cards' order (Parity, Accessibility, Documentation), then the rest; the numbering keeps its own.
  var TAB_ORDER = ['Parity', 'Accessibility', 'Documentation', 'Motion', 'Migration', 'Products', 'System', 'Control center'];
  // The Status page's table: which area it is sorted by (#status/parity), and which chip is chosen.
  var todoArea = 'Parity';
  // The column the table is sorted by and which way (1 up, -1 down), the sort's arrow, and the table's columns.
  var todoKey = 'Parity', todoDir = -1;
  var MX_COLS = ['Component', 'Figma', 'Code', 'Parity', 'Accessibility', 'Documentation', 'Last checked'];
  // Each column's states in one word, the same in the table, the cards and the chips.
  var MX_WORD = { code: { found: 'Built', css: 'CSS only', unsure: 'Unsure', missing: 'Missing' } };
  // One order for a column's states, the cards' legends and the filters' lists alike: done first, then what is to
  // check, then what is to fix, then what was not tried.
  var MX_ORDER = ['Found', 'Built', 'Match', 'Met', 'Done', 'Unsure', 'Review', 'Missing', 'Differs', 'Issues', 'Untested', 'N/A'];
  // The filters in the cards' order, Parity, Code, Documentation, Accessibility; Figma's column has no filter (the
  // owner's, 3 December 2026).
  var MX_CHIP_COLS = [
    ['Parity', 'par', function (o) { return o.par.say; }],
    ['Code', 'code', function (o) { return MX_WORD.code[o.code]; }],
    ['Documentation', 'doc', function (o) { return o.doc.say; }],
    ['Accessibility', 'acc', function (o) { return o.acc.say; }]
  ];
  // A state's dot, the cards' legend colour: done green, to check amber, to fix red.
  var MX_DOT = { Found: 'match', Built: 'match', Match: 'match', Met: 'match', Done: 'match', Partial: 'figma', Unsure: 'figma', Review: 'figma', Untested: 'none', Missing: 'differs', Differs: 'differs', Issues: 'differs' };
  var MX_COL_OF = { figma: 'Figma', code: 'Code', par: 'Parity', acc: 'Accessibility', doc: 'Documentation' };
  // The columns with nothing to say in any row, left out of the table with their filter (built from the code alone:
  // no Figma, so nothing found there, compared with it or documented from it). Set when the table is drawn
  // (30-its-accessibility.js); its cells stay, hidden, so every column keeps its place in MX_COLS.
  var MX_HIDE = {};
  // The area the table is sorted by when none is named: the first whose column shows.
  function mxFirstArea() { return MX_AREAS.filter(function (a) { return !MX_HIDE[a]; })[0] || null; }
  var MX_AREAS = ['Parity', 'Accessibility', 'Documentation'];
  // The Status page's address says what it shows, so a link opens it as it is: the area it is sorted by
  // (#status/parity), each filter (?code=Missing&doc=Missing), a sort another than the area's (sort=Component&dir=up),
  // and the component open in the panel with its tab and filter (open=c-chip/accessibility?st=todo).
  var MX_FILTERS = {}, PANEL_PATH = null;
  function todoLink() {
    if (ALL || hashParts().id !== 'status') return;
    var q = [];
    Object.keys(MX_FILTERS).forEach(function (k) { if (MX_FILTERS[k]) q.push(k + '=' + encodeURIComponent(MX_FILTERS[k])); });
    if (todoKey && todoKey !== todoArea) q.push('sort=' + encodeURIComponent(todoKey));
    if (todoDir > 0 && todoKey) q.push('dir=up');
    if (PANEL_PATH) q.push('open=' + encodeURIComponent(PANEL_PATH));
    var h = '#status' + (todoArea ? '/' + todoArea.toLowerCase() : '') + (q.length ? '?' + q.join('&') : '');
    if (h !== location.hash) history.replaceState(null, '', h);
  }
  // A chip's list, as the Brand selector's: open on a click or the arrow keys, the arrow keys, Home and End move, Enter
  // or Space picks, Escape or Tab closes, a click outside closes.
  function mxMenu(btn, open, back) {
    var list = document.getElementById(btn.getAttribute('aria-controls')); if (!list) return;
    var opts = Array.prototype.slice.call(list.querySelectorAll('[role="option"]'));
    // A list with a search of its own (filterBar's find): the field keeps the focus and names the option the keys are
    // on, and the keys move through the options the search leaves.
    var find = list.querySelector('[data-dd-find]'), clr = find && find.parentElement.querySelector('.cc-search-clear');
    var shown = function (o) { return !!o && !o.hidden && !o.hasAttribute('data-find-out') && !o.classList.contains('tl-not'); };
    var setActive = function (i, pointed) { list._i = Math.max(0, Math.min(opts.length - 1, i)); opts.forEach(function (o, k) { o.classList.toggle('is-active', k === list._i); }); if (opts[list._i]) { (find || list).setAttribute('aria-activedescendant', opts[list._i].id); if (!pointed) keepInView(list, opts[list._i]); } };
    var move = function (from, step) { var i = from + step; while (opts[i] && !shown(opts[i])) i += step; if (opts[i]) setActive(i); };
    if (!list._wired) {
      list._wired = true;
      list.addEventListener('keydown', function (e) {
        if (e.target === find && (e.key === ' ' || e.key === 'Home' || e.key === 'End')) return;   // the field's own keys
        if (e.key === 'ArrowDown') { e.preventDefault(); move(list._i, 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(list._i, -1); }
        else if (e.key === 'Home') { e.preventDefault(); move(-1, 1); }
        else if (e.key === 'End') { e.preventDefault(); move(opts.length, -1); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (shown(opts[list._i])) opts[list._i].click(); }
        else if (e.key === 'Escape') { e.preventDefault(); mxMenu(btn, false, true); }
        else if (e.key === 'Tab') mxMenu(btn, false);
      });
      list.addEventListener('mousemove', function (e) { var o = e.target.closest('[role="option"]'); if (o) setActive(opts.indexOf(o), true); });
      btn.addEventListener('keydown', function (e) { if (/^(ArrowDown|ArrowUp)$/.test(e.key)) { e.preventDefault(); mxMenu(btn, true); } });
      // The search: a value stays when its words hold what was typed (findsIn, as every column's search), and the keys
      // start on the first value found. All is no result of a search, so it goes while something is typed (the
      // owner's, 14 December 2026) and is back with the X.
      if (find) find.addEventListener('input', function () {
        var w = find.value.trim();
        opts.forEach(function (o, k) { if (w && (k === 0 || !findsIn(o.firstElementChild.textContent, w))) o.setAttribute('data-find-out', ''); else o.removeAttribute('data-find-out'); });
        move(-1, 1);
        if (clr) clr.hidden = !w;
      });
      // Its X, as every search field's (cc-search-clear): what was typed goes, every value is back, the field keeps the focus.
      if (clr) clr.addEventListener('click', function (e) { e.stopPropagation(); find.value = ''; find.dispatchEvent(new Event('input', { bubbles: true })); find.focus({ preventScroll: true }); });
    }
    if (open) {
      Array.prototype.forEach.call(document.querySelectorAll('.cc-chip--menu[aria-expanded="true"]'), function (b) { if (b !== btn) mxMenu(b, false); });
      list.hidden = false; btn.setAttribute('aria-expanded', 'true');
      if (find) { find.value = ''; if (clr) clr.hidden = true; opts.forEach(function (o) { o.removeAttribute('data-find-out'); });
        // As wide as its longest value for as long as it is open: a search or a kind chosen in it leaves fewer values, never a narrower list.
        list.style.width = ''; list.classList.add('is-measured'); list.style.width = Math.ceil(list.getBoundingClientRect().width) + 'px'; list.classList.remove('is-measured'); }
      chipListsPlace();   // where it stays, before it is first drawn (35)
      var sel = opts.map(function (o) { return o.getAttribute('aria-selected'); }).indexOf('true'); if (sel >= 0 || byKeys()) setActive(Math.max(0, sel)); else { list._i = -1; opts.forEach(function (o) { o.classList.remove('is-active'); }); } focusIn(find || list, list);
      btn._outside = function (e) { if (!btn.parentElement.contains(e.target)) mxMenu(btn, false); }; document.addEventListener('mousedown', btn._outside, true);
    } else {
      list.hidden = true; btn.setAttribute('aria-expanded', 'false');
      if (btn._outside) document.removeEventListener('mousedown', btn._outside, true);
      chipListsPlace(); if (back) btn.focus();
    }
  }
  // A row's arrow opens the component's own page in a panel over the Status page, the same view as its page (loaded
  // whole, without the menu and the bar: ?embed); a cell's arrow opens it on that area, filtered to what is to fix or
  // to decide. The X, Escape or a click outside closes it, the focus going back to the arrow.
  var MX_X = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  // Close the panel: two arrows pointing back to the right, the way it came.
  var MX_COLLAPSE = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="0.75" y="0.75" width="14.5" height="14.5" rx="2.5"/><path d="M5.25 5.5 7.5 8l-2.25 2.5M8.5 5.5 10.75 8 8.5 10.5"/></svg>';
  // The panel's page: this one, embedded, in the same theme and modes (its address less the embed flag, plus it).
  function panelBase() { var search = location.search.replace(/([?&])embed(=[^&]*)?(&|$)/, '$1').replace(/[?&]$/, ''); return location.pathname + search + (search ? '&' : '?') + 'embed'; }
  // Loaded once, in the background, after the page settles, and kept (parked out of sight) when the panel closes: opening
  // a component then only changes the page's address inside, so it shows at once instead of loading the whole guide again.
  function preloadComponentPanel() {
    if (html.classList.contains('cc-embed') || !COMPONENTS.length) return;
    var m = componentPanel(), frame = m.querySelector('.cc-comp-panel-frame');
    if (m._open || frame._base === panelBase()) return;
    m.classList.add('is-parked'); m.hidden = false;
    frame._base = panelBase(); frame._loaded = false; frame.src = frame._base + '#' + cid(COMPONENTS[0].name);   // resting on a component's page, never on Status: its tables, thousands of cells on a large system, were fitted again at every change of width, out of sight
  }
  function openComponentPanel(name, href, area, filter, from) {
    var m = componentPanel();
    var frame = m.querySelector('.cc-comp-panel-frame'), path = href + (area ? '/' + area : '') + (filter ? '?st=' + filter : '');
    m.querySelector('.cc-comp-panel-box').setAttribute('aria-label', name);
    panelBackTo(m);
    frame.title = name;
    PANEL_PATH = path.slice(1);
    var w = null; try { w = frame._loaded && frame._base === panelBase() ? frame.contentWindow : null; } catch (e) { w = null; }
    if (w) { try { if (w.__ccClosePanels) w.__ccClosePanels(); w.scrollTo(0, 0); w.location.replace(w.location.pathname + w.location.search + path); } catch (e) { w = null; } }   // an item opens on its first level: nothing the last one opened inside stays open   // the page already there: only its address, no new history entry
    if (!w) { frame.classList.remove('is-ready'); frame._base = panelBase(); frame._loaded = false; frame.src = frame._base + path; }
    frame.setAttribute('data-at', panelBase() + path);   // the address shown inside, loaded or only routed to
    todoLink();
    m.classList.remove('is-parked'); m.hidden = false; m._from = from || null; panelLock();
    m._open = true;
    // Over every other open panel, as panelShow puts the one it opens: a component opened from a product's panel had slid in
    // under it (found 10 December 2026).
    Array.prototype.forEach.call(document.querySelectorAll('.cc-comp-panel'), function (p) { p.classList.toggle('is-top', p === m); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (m._open) m.classList.add('is-open'); }); });   // unless closed in the meantime
    m.querySelector('.cc-comp-panel-box').focus({ preventScroll: true });   // the dialog itself, so no ring shows on its close button; Tab reaches it next
  }
  function componentPanel() {
    var m = document.getElementById('cc-comp-panel');
    if (!m) {
      m = document.createElement('div'); m.id = 'cc-comp-panel'; m.className = 'cc-comp-panel'; m.hidden = true;
      // The page alone, sliding in from the right at the window's full height, its way back across its top.
      m.innerHTML = '<div class="cc-comp-panel-scrim" data-panel-close></div><div class="cc-comp-panel-box" role="dialog" aria-modal="true" tabindex="-1">' +
        panelBack() +   // first, so Tab reaches it before the page
        '<iframe class="cc-comp-panel-frame" title="Component"></iframe></div>';
      // Shown once the page inside has its own colours: never a white flash while it loads.
      m.querySelector('.cc-comp-panel-frame').addEventListener('load', function () {
        if (this.getAttribute('src') === 'about:blank') return;
        this._loaded = true; this.classList.add('is-ready');
        // The way back at the margin of the page inside, which steps by its own width, not the window's.
        var fr = this, bar = m.querySelector('.cc-panel-back'), margin = function () { try { var mn = fr.contentDocument.querySelector('.cc-main'); if (mn && bar) bar.style.setProperty('--cc-panel-back-x', getComputedStyle(mn).paddingLeft); } catch (e) { /* another origin */ } };
        margin(); try { if (!fr._margin) { fr._margin = true; fr.contentWindow.addEventListener('resize', margin); } } catch (e) { /* another origin */ }
        // Its tab and filter, as the page inside writes them, written into this page's address too.
        var w = this.contentWindow, follow = function () { try { var hh = w.location.hash.slice(1), cur = PANEL_PATH; if (hh && cur !== null && hh !== cur) { PANEL_PATH = hh; todoLink(); } } catch (e) { /* another origin */ } };
        try { w.addEventListener('hashchange', follow); w.addEventListener('popstate', follow); var rs = w.history.replaceState.bind(w.history); w.history.replaceState = function () { rs.apply(null, arguments); follow(); }; } catch (e) { /* another origin */ }
      });
      (document.querySelector('.cc-layout') || document.body).appendChild(m);   // inside the page's frame: its colour roles, its brand
      m.addEventListener('click', function (e) { if (e.target.closest('[data-panel-close]')) closeComponentPanel(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && e.isTrusted && m._open) { e.preventDefault(); closeComponentPanel(); } });   // a person's Escape, never the accessibility try's
    }
    return m;
  }
  // Every panel this page holds over itself (a row's, a token's), closed at once: what a component's page opened inside
  // a panel never opens again with it. A panel's page holding a component's page calls it on the page inside.
  window.__ccClosePanels = function () {
    Array.prototype.forEach.call(document.querySelectorAll('.cc-comp-panel:not(#cc-comp-panel)'), function (p) { p._open = false; p.classList.remove('is-open'); p.hidden = true; });
    if (!(document.getElementById('cc-comp-panel') || {})._open) document.documentElement.classList.remove('cc-panel-open');
  };
  var closeInner = function (frame) { try { var w = frame && frame.contentWindow; if (w && w.__ccClosePanels) w.__ccClosePanels(); } catch (e) { /* another origin */ } };
  function closeComponentPanel() {
    var m = document.getElementById('cc-comp-panel'); if (!m || !m._open) return;
    closeInner(m.querySelector('.cc-comp-panel-frame'));   // the next item opens on its first level only
    m._open = false; m.classList.remove('is-open'); document.documentElement.classList.remove('cc-panel-open');
    PANEL_PATH = null; todoLink();
    setTimeout(function () { if (!m._open) m.classList.add('is-parked'); }, 200);   // after it slides out: parked, its page kept for the next one
    var from = m._from; if (from && document.contains(from)) requestAnimationFrame(function () { from.focus({ preventScroll: true }); });   // after the panel has started to go, the page not scrolled
  }
  // Opened from an address: sorted by the area it names, else by what is left in all of them; every component shown.
  function openTodoKind(slug, q) {
    var box = td.querySelector('.cc-todo');
    // With none named, by Parity (the first card), the most left first, its arrow showing.
    todoArea = MX_AREAS.filter(function (a) { return a.toLowerCase() === String(slug || '').toLowerCase() && !MX_HIDE[a]; })[0] || mxFirstArea();
    todoKey = todoArea; todoDir = -1;
    // What the address asks for: its filters, its sort, the component open in the panel.
    MX_FILTERS = {};
    if (q) {
      Object.keys(MX_COL_OF).forEach(function (k) { if (q.get(k)) MX_FILTERS[k] = q.get(k); });
      if (q.get('sort') && MX_COLS.indexOf(q.get('sort')) >= 0) todoKey = q.get('sort');
      if (q.get('dir') === 'up') todoDir = 1;
    }
    if (box) showTodoArea(box);
    var open = q && q.get('open');
    if (open && open !== PANEL_PATH) { var id = open.split(/[/?]/)[0], c = COMPONENTS.filter(function (x) { return cid(x.name) === id; })[0]; openComponentPanel(c ? c.name : id, '#' + open, '', '', null); }
    else if (!open && PANEL_PATH) closeComponentPanel();
  }
  // The chip chosen shows its rows; the sort puts what has most to fix first, in the area chosen or in all of them.
  function showTodoArea(box) {
    var body = box.querySelector('.cc-matrix tbody'); if (!body) return;
    var col = todoArea ? MX_COLS.indexOf(todoArea) : -1, F = MX_FILTERS, ci = MX_COLS.indexOf(todoKey), dir = ci < 0 ? -1 : todoDir;
    var on = Object.keys(F).filter(function (k) { return F[k]; });
    var passes = function (r, but) { return on.every(function (k) { return k === but || r.getAttribute('data-st-' + k) === F[k]; }); };
    var rows = Array.prototype.filter.call(body.rows, function (r) { return r.classList.contains('cc-mx-row'); });
    // What a row is sorted on: its name, Found before Missing, its date, or in an area (or all of them) what is left.
    var val = function (r) {
      if (ci < 0) return [+r.dataset.fix, +r.dataset.dec];
      if (ci === 0) return [r.dataset.name.toLowerCase()];
      var d = r.cells[ci].dataset;
      return ci === 1 || ci === 2 ? [d.ok === '1' ? 0 : 1] : ci === 6 ? [d.at || ''] : [+d.rank || 0, +d.fix, +d.dec];
    };
    rows.sort(function (a, b) {
      var x = val(a), y = val(b);
      for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return (x[i] < y[i] ? -1 : 1) * dir;
      return a.dataset.name.localeCompare(b.dataset.name);
    });
    rows.forEach(function (r) {
      body.appendChild(r); r.hidden = !passes(r);
    });
    tableNone(body.parentNode, 'components');
    Array.prototype.forEach.call(box.querySelectorAll('.cc-chip--menu'), function (b) {
      var g = b.dataset.mxg, w = F[g] || '', list = document.getElementById(b.getAttribute('aria-controls'));
      b.querySelector('.cc-chip-word').textContent = w || 'All';
      b.setAttribute('aria-pressed', w ? 'true' : 'false');
      Array.prototype.forEach.call(list ? list.querySelectorAll('[role="option"]') : [], function (o) {
        var ow = o.dataset.mx.slice(g.length + 1), n = rows.filter(function (r) { return passes(r, g) && (!ow || r.getAttribute('data-st-' + g) === ow); }).length;
        o.querySelector('.cc-count').outerHTML = countHTML(n);
        o.setAttribute('aria-selected', ow === w ? 'true' : 'false');
        o.hidden = !!ow && !n && ow !== w;   // a state the other chips leave no row in is not offered
        if (ow && ow === w) b.querySelector('.cc-chip-n').innerHTML = countHTML(n);   // chosen: its count on the chip too
      });
      if (!w) b.querySelector('.cc-chip-n').innerHTML = '';
    });
    var clear = box.querySelector('[data-mx-clear-all]'); if (clear) clear.hidden = !on.length;
    Array.prototype.forEach.call(box.querySelectorAll('.cc-matrix th[data-sort]'), function (th) { th.setAttribute('aria-sort', th.dataset.sort === todoKey ? (todoDir > 0 ? 'ascending' : 'descending') : 'none'); });
    todoHeadHeight();
  }
  // What the browser found on each component. Tried once while the page was built (--control-center opens it in a browser
  // and keeps the results in it, cc-a11y-baked): the Status page and every Accessibility area show those results at
  // once, the final ones, with nothing running in the viewer's browser. A component the build could not try is tried in
  // the viewer's browser and kept there, so it is never tried again until it changes. Each component's own signature
  // (what is drawn and what its accessibility check reads) and the page's (its styles and scripts) say whether what was
  // kept still holds; what the data says (the audit, the code) is read again on every visit.
  function sigOf(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  // The build's own run: the page opened by --control-center to try a share of the components (#status?bake=1/4).
  var BAKING = !ALL && /(^|[?&])bake=\d+\/\d+/.test(location.hash);
  var BAKED = null;
  try { BAKED = JSON.parse((document.getElementById('cc-a11y-baked') || {}).textContent || 'null'); } catch (e) { BAKED = null; }
  // How the page tries the focus and the keyboard signs them too, as how it measures text does (MEASURE_SIG).
  var FOCUS_SIG = sigOf([wordsOff, unseen, accName, labelsNear, nearCopy, tabStops, unreachedClicks, seenBox, scriptedFocus, opensOnFocus, within, focusLook, liveA11yHTML, standInWhy].map(String).join('\u0000'));
  function compSig(c) { return PAGE_SIG + '.' + MEASURE_SIG + '.' + FOCUS_SIG + '.' + sigOf(COMP_DATA[c.name] || ''); }
  // Each theme its own results (a theme changes the colours contrast is measured on): the ones shown are the chosen
  // theme's, the default one when none is. An older page's single set (BAKED.results) is the default one's.
  var themeKey = function (k) { return k && ((DATA.brands && DATA.brands.list) || []).some(function (b) { return b.key === k; }) ? k : 'default'; };
  var A11Y_THEME = themeKey(html.getAttribute('data-brand') || URLQ.get('brand') || (function () { try { return localStorage.getItem('cc-brand'); } catch (e) { return null; } })());
  function bakedFor(t) { return !BAKED ? null : BAKED.themes ? BAKED.themes[t] || null : t === 'default' ? BAKED.results || null : null; }
  // Each page its own: every page opened from a disk (file://) shares one browser storage, and two guides whose
  // components share names (a team's and a copy of it) wrote over each other's results, so each tried everything again
  // whenever the other was opened. Kept under the page's own address (the owner's, 16 November 2026).
  var A11Y_BASE = 'cc-a11y-kept:' + location.pathname, A11Y_KEY = A11Y_BASE + ':' + A11Y_THEME;
