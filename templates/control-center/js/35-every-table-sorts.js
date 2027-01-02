  /* ── Every table sorts: any column, by what its cells hold ──────────────────────────────────────────────────────── */
  // Every table of the page sorts by any of its columns, as the Status table does: its column's name a button, a
  // triangle on the column sorted, a second press the other way round. A table that sorts its own way (th[data-sort]:
  // Status, Rules, Activity) is left to it, and a table in a preview is the system's own, never touched.
  // What a cell sorts by: what it says it means (data-sort-value: a status by how urgent it is), else its date
  // (data-at, on it or inside it), else its words, numbers as numbers (Task nr 9 before 10). An empty cell goes last
  // either way. Each body sorts on its own, and a row across the whole table (a group's name) stays where it is, the
  // rows between two such rows sorted among themselves. The order chosen is kept while the table is drawn again (a
  // filter, a mode): a table with the same columns in the same place is sorted the same way.
  var SORT_OWN = '.pg-preview, .pg-frame, .pg-offstage, .pg-variants, .pg-example-stage, .cc-showroom-screen, .cc-scope';
  var SORTED = {};   // a table's place and columns → { col, dir }
  var SORT_COLL = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;
  function sortHeadRow(t) { return t.tHead && t.tHead.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : null; }
  function sortWidth(t) { var r = sortHeadRow(t), n = 0; if (r) Array.prototype.forEach.call(r.cells, function (c) { n += c.colSpan || 1; }); return n; }
  // A row under cells it shares with the row above (rowspan: History's rows of one moment) names its cells' columns
  // (data-cols on the row, data-col on each cell): counted by place, its first cell would read as the table's first column.
  function sortCellAt(tr, col) { if (tr.hasAttribute('data-cols')) { for (var j = 0; j < tr.cells.length; j++) if (+tr.cells[j].getAttribute('data-col') === col) return tr.cells[j]; return null; } var at = 0; for (var i = 0; i < tr.cells.length; i++) { var c = tr.cells[i], span = c.colSpan || 1; if (col < at + span) return c; at += span; } return null; }
  function sortColOf(th) { var at = 0, r = th.parentNode; for (var i = 0; i < r.cells.length; i++) { if (r.cells[i] === th) return at; at += r.cells[i].colSpan || 1; } return -1; }
  function sortValueOf(td) {
    if (!td) return '';
    var v = td.getAttribute('data-sort-value'); if (v != null) return v;
    var at = td.hasAttribute('data-at') ? td : td.querySelector('[data-at]'); if (at && at.getAttribute('data-at')) return at.getAttribute('data-at');
    var copy = td.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('.cc-tip, [role="tooltip"], .cc-hidden-text'), function (n) { n.remove(); });   // what a tip says is not what the cell holds
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }
  function sortCompare(a, b) { return SORT_COLL ? SORT_COLL.compare(a, b) : a < b ? -1 : a > b ? 1 : 0; }
  function sortKey(t) {
    var r = sortHeadRow(t), place = t.closest('[id]');
    return (place ? place.id : '') + '|' + t.className + '|' + (r ? Array.prototype.map.call(r.cells, function (c) { return c.textContent.trim(); }).join('|') : '');
  }
  function sortTable(t, col, dir) {
    var width = sortWidth(t);
    Array.prototype.forEach.call(t.tBodies, function (tb) {
      var rows = allRows(tb), runs = [], run = [];   // with the rows a long table keeps aside
      rows.forEach(function (tr) {
        var across = tr.cells.length === 1 && (tr.cells[0].colSpan || 1) >= width && width > 1;   // a group's name: it stays
        if (across) { runs.push(run, [tr]); run = []; } else run.push(tr);
      });
      runs.push(run);
      runs.forEach(function (group, gi) {
        if (gi % 2 || group.length < 2) return;   // a group's name, or nothing to order
        // Each row's value read once per column and kept on the row: reading a cell copies it, and a table of thousands
        // of rows sorted slowly when every sort read every cell again (the owner's, 1 December 2026).
        var keyed = group.map(function (tr, i) { var sv = tr._sv || (tr._sv = {}); if (!(col in sv)) sv[col] = sortValueOf(sortCellAt(tr, col)); return { tr: tr, v: sv[col], i: i }; });
        keyed.sort(function (x, y) { if (!x.v !== !y.v) return x.v ? -1 : 1; return dir * sortCompare(x.v, y.v) || x.i - y.i; });
        keyed.forEach(function (k, i) { group[i] = k.tr; });
        if (t._tree) t._tree(group);   // rows under rows (the Themes page): each stays under its own, sorted among its siblings
      });
      // A long table's rows kept aside are put in the new order with the rest, and only those in the page move in it;
      // the table draws itself again on cc-sorted.
      if (tb._order) { tb._order = [].concat.apply([], runs); tb._order.forEach(function (tr) { if (tr.parentNode === tb) tb.appendChild(tr); }); }
      else runs.forEach(function (group) { group.forEach(function (tr) { tb.appendChild(tr); }); });
    });
    rowsMoved(t);
    var head = sortHeadRow(t);
    if (head) Array.prototype.forEach.call(head.cells, function (th) { if (th.hasAttribute('data-sort-col')) th.setAttribute('aria-sort', sortColOf(th) === col ? (dir > 0 ? 'ascending' : 'descending') : 'none'); });
  }
  function makeSortable(t) {
    if (t._sortSeen) return; t._sortSeen = true;
    if (t.closest(SORT_OWN)) return;
    if (t.querySelector('th[data-sort]')) { var own = sortHeadRow(t); if (own && !own.querySelector('th[aria-sort="ascending"], th[aria-sort="descending"]')) sortSeen(t, own); return; }   // a table that sorts its own way says its first order too
    var head = sortHeadRow(t); if (!head) return;
    Array.prototype.forEach.call(head.cells, function (th) {
      if (th.hasAttribute('data-sort-col') || !th.textContent.trim() || th.querySelector('button, a, input, select') || th.classList.contains('cc-row-go')) return;
      if (t.closest('.cc-tk-table') && !th.classList.contains('cc-token-name-col')) return;   // Tokens sort by name only: a mode's values have no order worth sorting by (the owner's, 1 December 2026)
      th.setAttribute('data-sort-col', ''); th.setAttribute('aria-sort', 'none');
      th.innerHTML = '<button type="button" class="cc-mx-sort">' + th.innerHTML + MX_TRI + '</button>';
    });
    var was = SORTED[sortKey(t)]; if (was) sortTable(t, was.col, was.dir);
    else { var first = head.querySelector('th[data-sort-default][data-sort-col]'); if (first) sortTable(t, sortColOf(first), 1); else sortSeen(t, head); }   // a table that names its default column opens sorted by it, A to Z (the owner's, 3 December 2026: the components by name)
  }
  // A table drawn already in a column's order says so on that column's head from the start, as if it had been pressed
  // (the owner's, 3 December 2026): the first column, left to right, whose values run all one way.
  function sortSeen(t, head) {
    var rows = []; Array.prototype.forEach.call(t.tBodies, function (tb) { allRows(tb).forEach(function (tr) { if (tr.cells.length > 1 && rows.length < 400) rows.push(tr); }); });
    if (rows.length < 2) return;
    var ths = Array.prototype.filter.call(head.cells, function (th) { return th.hasAttribute('data-sort-col') || th.hasAttribute('data-sort'); });
    for (var i = 0; i < ths.length; i++) {
      var col = sortColOf(ths[i]), vals = rows.map(function (tr) { return sortValueOf(sortCellAt(tr, col)); }).filter(Boolean);
      if (vals.length < 2 || vals.every(function (v) { return v === vals[0]; })) continue;
      var up = true, down = true;
      for (var j = 1; j < vals.length && (up || down); j++) { var c = sortCompare(vals[j - 1], vals[j]); if (c > 0) up = false; if (c < 0) down = false; }
      if (up || down) { if (ths[i].hasAttribute('data-sort-col')) SORTED[sortKey(t)] = { col: col, dir: up ? 1 : -1 }; else { t._sortKey = ths[i].getAttribute('data-sort'); t._sortDir = up ? 1 : -1; } ths.forEach(function (th) { th.setAttribute('aria-sort', th === ths[i] ? (up ? 'ascending' : 'descending') : 'none'); }); return; }
    }
  }
  function sortTables(root) {
    if (root.matches && root.matches('table')) makeSortable(root);
    if (root.querySelectorAll) Array.prototype.forEach.call(root.querySelectorAll('table'), makeSortable);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('th[data-sort-col] > .cc-mx-sort'); if (!b) return;
    var th = b.parentNode, t = th.closest('table'), col = sortColOf(th), key = sortKey(t), was = SORTED[key];
    var dir = was && was.col === col ? -was.dir : 1;   // first A to Z, oldest first, the most urgent first; again, the other way
    SORTED[key] = { col: col, dir: dir };
    sortTable(t, col, dir);
    if (sortWatch) sortWatch.takeRecords();   // its own moves are not a new drawing
  });
  // A table drawn later (an area opened, a panel, a filter) sorts too; one whose rows are drawn again keeps its order.
  var sortWatch = null;
  sortTables(document);
  if (typeof MutationObserver !== 'undefined') {
    sortWatch = new MutationObserver(function (ms) {
      var again = []; fitBatch++;
      ms.forEach(function (m) {
        if (m.target.closest && m.target.closest(SORT_OWN)) return;
        Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) { sortTables(n); fitTables(n); edgeWatch(n); swipeRows(n); } });
        var t = m.target.closest && m.target.closest('table');
        if (t && t._sortSeen && m.addedNodes.length) { fitDress(t, m.target); if (again.indexOf(t) < 0) again.push(t); }
      });
      again.forEach(function (t) { var was = SORTED[sortKey(t)]; if (was) sortTable(t, was.col, was.dir); if (t._fitSeen && t._fitBatch !== fitBatch) { t._fitW = null; fitTable(t); } });   // one fitted just now, in this batch, already holds these rows: fitting it again restyled the whole table for nothing
      edgeKeep(ms); fitFocusable();
      sortWatch.takeRecords();
    });
    sortWatch.observe(document.body, { childList: true, subtree: true });
  }

  /* ── Every table fits its box: what matters most always shown, the rest in the row's panel ──────────────────────── */
  // Narrower than 1100px (a tablet, a phone, a split window), a table never scrolls sideways nor stacks its rows into
  // blocks: it keeps its most important columns and drops the others, the least important first, while it is wider
  // than its box. Every column, shown or not, is in the side panel its row opens. Wider than 1100px nothing here runs,
  // and every table is as it was. Each table says, by its columns' names, which one names its rows (title), which
  // always show beside it (key), and in what order the rest come back as room allows. A column it does not name comes
  // after those, in its own place; the arrow that opens a row, last. A table it does not list keeps its first column
  // and the next two (the owner's, 29 November 2026).
  var FIT_SPECS = [
    { sel: '.cc-cx-table', title: ['Rule'], key: ['Status'], order: ['Follow it', 'Area', 'Source', 'Owned by'] },
    { sel: '.cc-il', title: ['For'], key: ['Status'], order: ['Area', 'Last updated', 'Sources', 'File'] },
    { sel: '.cc-dec-table', title: ['Decision'], key: ['Date'], order: ['Affects', 'Outcome', 'Decided by', 'Area'] },
    { sel: '.cc-proto-table', title: ['Prototype'], key: ['Status'], order: ['Product', 'Asked on', 'Source', 'System version', 'Asked by'] },
    { sel: '.cc-req-table', title: ['Need'], key: ['Status'], order: ['Decision', 'Asked by'] },
    { sel: '.cc-words-table', title: ['Word'], key: ['Use'], order: ['Say instead', 'Note'] },
    { sel: '.cc-th-table', title: ['Theme'], key: ['Changed tokens'], order: ['Products', 'Exists in'] },
    { sel: '.cc-prod-table', title: ['Product'], key: ['Release'], order: ['Version', 'Theme', 'Last updated'] },
    { sel: '.cc-matrix', title: ['Component'], key: ['Parity'], order: ['Accessibility', 'Figma', 'Code', 'Documentation', 'Last checked'] },
    { sel: '.cc-a11y-table', title: ['WCAG', 'Affects', 'Component'], key: ['Status'], order: ['Affects', 'Where', 'Task nr', 'Last checked'] },
    { sel: '.cc-log', title: ['Affects'], key: ['Date'], order: ['Source', 'Action', 'Author'] },
    { sel: '.cc-ty-table table', title: ['Style'], key: ['Preview'], order: ['Size', 'Line height', 'Weight', 'Letter spacing', 'Case'], keepGo: true, sample: '.cc-ty-room > span', giveWay: ['Line height', 'Weight', 'Letter spacing', 'Case'] },   // Typography: on a small screen its style and sample, the row's panel the rest (the owner's, 3 December 2026)
    { sel: '.cc-cards-table table', title: ['Component', 'Template', 'Name'], key: ['Updated'], order: ['Status', 'Version'], phone: true },   // Components and Templates as a list (the owner's, 3 December 2026), a phone's its name and its day alone (26 December 2026)
    { sel: '.cc-usage-most', title: ['Name'], key: ['Times used'], order: ['Version', 'Changed by', 'Used by', 'Type'] },   // Usage: its kind goes first, never which products change it
    { sel: '.cc-issues', title: ['What to do', 'What happens', 'When', 'Type', 'Where'], key: ['Status'], order: ['Where', 'WCAG', 'Level', 'Figma', 'Code', 'What changes', 'Open since', 'Task nr', 'Last checked'] },
    { sel: '.cc-token-card:not(.cc-tk-table) table', title: ['Name'], key: ['Preview', 'Value'], order: [] },   // the Tokens table keeps every mode (the owner's, 1 December 2026: a mode was dropped), and past four says the one the page is in and whether the others differ (tkShort)
    { sel: '.cc-tk-table table', title: ['Name'], key: [], order: [], only: true, phone: true },   // Tokens: a phone's its name alone, and the arrow (the owner's, 27 December 2026): every mode's value is in the panel the row opens
    { sel: '.cc-motion-table, #motion table', title: ['Timing'], key: ['Tokens'], order: ['For', 'Used by', 'Figma', 'For the system'] },
    { sel: 'table', title: [], key: [], order: [] }
  ];
  var FIT_MQ = typeof matchMedia === 'function' ? matchMedia('(max-width: 1100px)') : null;
  var FIT_GO = 'cc-row-go cc-mx-open-cell';
  var fitOn = function () { return !!(FIT_MQ && FIT_MQ.matches); };
  // A cell's words, each of its parts apart: a name and the line under it (a token's code name, then Figma's) never run
  // into one word.
  function fitName(c) { var copy = c.cloneNode(true); Array.prototype.forEach.call(copy.querySelectorAll('.cc-tip, [role="tooltip"], .cc-hidden-text, svg'), function (n) { n.remove(); }); Array.prototype.forEach.call(copy.querySelectorAll('*'), function (n) { n.appendChild(document.createTextNode(' ')); }); return copy.textContent.replace(/\s+/g, ' ').trim(); }
  function fitIsGo(c) { return FIT_GO.split(' ').some(function (k) { return c.classList.contains(k); }) || !fitName(c); }
  // The columns of a table, most important first: [{ i, name, keep }] (keep: never dropped).
  function fitRanks(t) {
    var head = sortHeadRow(t); if (!head) return null;
    var cols = [], at = 0;
    Array.prototype.forEach.call(head.cells, function (c) { cols.push({ i: at, span: c.colSpan || 1, name: fitName(c), go: fitIsGo(c), th: c }); at += c.colSpan || 1; });
    if (cols.length < 3 || cols.some(function (c) { return c.span > 1; })) return null;   // nothing to drop, or a head of its own shape
    var spec = FIT_SPECS.filter(function (s) { try { return t.matches(s.sel); } catch (e) { return false; } })[0];
    t._fitSample = spec.sample; t._fitPhone = !!spec.phone; t._fitKeepGo = !!spec.keepGo;   // its arrow column kept whatever the room: the sample it sits beside gives way (Typography, the owner's, 9 December 2026)
    var low = function (n) { return String(n).toLowerCase(); };
    var named = function (n) { return cols.filter(function (c) { return !c.go && low(c.name) === low(n); })[0]; };
    var out = [], take = function (c, keep) { if (c && out.indexOf(c) < 0) { c.keep = keep; out.push(c); } };
    var title = spec.title.map(named).filter(Boolean)[0] || cols.filter(function (c) { return !c.go; })[0];
    take(title, true);
    var keys = spec.key.map(named).filter(Boolean);
    if (!spec.key.length || !keys.length) keys = cols.filter(function (c) { return !c.go && c !== title; }).slice(0, spec.only ? 0 : spec.key.length ? 1 : 2);
    keys.forEach(function (c) { take(c, true); });
    spec.order.map(named).forEach(function (c) { take(c, false); });
    cols.forEach(function (c) { if (!c.go) take(c, false); });
    out.forEach(function (c) { c.gives = !!spec.giveWay && spec.giveWay.some(function (n) { return low(n) === low(c.name); }); });
    cols.forEach(function (c) { if (c.go) take(c, true); });   // the arrow that opens a row always shown, its last item
    return out;
  }
  function fitCells(t, col, fn) {
    Array.prototype.forEach.call(t.rows, function (tr) { var c = sortCellAt(tr, col.i); if (c && (tr.cells.length > 1 || (c.colSpan || 1) === 1)) fn(c); });
    var cg = t.querySelector(':scope > colgroup'); if (cg && cg.children[col.i]) fn(cg.children[col.i]);
  }
  // Rows drawn again in a table already fitted (a check that ran again, a filter) take the state of its columns at once,
  // before they are painted: a new cell of a dropped column showed for a moment, the table grew past the screen, and a
  // phone widened the whole page for it, what is fixed to the screen (the note of a check that runs) running off its
  // right edge. A table whose head was drawn again is ranked again.
  function fitDress(t, at) {
    var ranks = t._fitRanks; if (!ranks || !t.classList.contains('cc-fit')) return;
    if (ranks.some(function (c) { return !t.contains(c.th); })) { t._fitRanks = null; t._fitSig = ''; return; }
    var one = at.closest('tr'), rows = one ? [one] : t.rows;
    ranks.forEach(function (col) {
      var has = ['cc-col-off', 'cc-fit-title', 'cc-fit-last'].filter(function (k) { return col.th.classList.contains(k); }); if (!has.length) return;
      Array.prototype.forEach.call(rows, function (tr) { if (tr.cells.length < 2) return; var c = sortCellAt(tr, col.i); if (c && !c.classList.contains(has[0])) has.forEach(function (k) { c.classList.add(k); }); });
    });
  }
  function fitLabel(t, ranks) {
    ranks.forEach(function (col) { if (col.name) Array.prototype.forEach.call(t.tBodies, function (tb) { Array.prototype.forEach.call(tb.rows, function (tr) { var c = sortCellAt(tr, col.i); if (c && tr.cells.length > 1 && !c.hasAttribute('data-label')) c.setAttribute('data-label', col.name); }); }); });
  }
  // Something in a cell drawn into the cell's padding or past it (a status and its i in a column too narrow for them, a
  // column's name and its sort mark wider than its column): the head and every row read, the padding of each column
  // measured once for each.
  function fitSpills(t) {
    var rows = Array.prototype.slice.call(t.tHead ? t.tHead.rows : []).concat(Array.prototype.slice.call(t.tBodies[0] ? t.tBodies[0].rows : [])), pad = {};
    for (var i = 0; i < rows.length; i++) {
      var cells = rows[i].cells, head = rows[i].parentNode === t.tHead;
      for (var k = 0; k < cells.length; k++) {
        var c = cells[k]; if (!c.firstElementChild) continue;
        var r = c.getBoundingClientRect(); if (!r.width) continue;
        var key = c.hasAttribute('data-col') ? 'u' + c.getAttribute('data-col') : (head ? 'h' : 'b') + k;   // a cell of a row under shared ones names its column: its first is not the table's first, and has a padding of its own
        var p = pad[key] || (pad[key] = (function (cs) { return [parseFloat(cs.paddingLeft), parseFloat(cs.paddingRight)]; })(getComputedStyle(c)));
        for (var n = c.firstElementChild; n; n = n.nextElementSibling) { if (head && n.matches('.cc-hidden-text, [role="tooltip"]')) continue; var b = n.getBoundingClientRect(); if (b.width && (b.right > r.right - p[1] + 1 || b.left < r.left + p[0] - 1)) return true; }
      }
    }
    return false;
  }
  // A sample too large to say its first words in the room the values leave it (176px letters): the values beside it
  // that matter least give theirs, all of them at once, and stay in the row's panel (the owner's, 28 December 2026).
  function fitSampleCut(t) {
    return !!t._fitSample && Array.prototype.some.call(t.querySelectorAll(t._fitSample), function (s) {
      var n = s.firstChild, end = n && n.nodeType === 3 ? n.nodeValue.split(' ').slice(0, 4).join(' ').length : 0; if (!end || !s.clientWidth) return false;
      var r = document.createRange(); r.setStart(n, 0); r.setEnd(n, end); return r.getBoundingClientRect().width > s.clientWidth - (s.scrollWidth > s.clientWidth ? parseFloat(getComputedStyle(s).fontSize) * 0.6 : 0);   // what is cut ends in three dots, which take room too
    });
  }
  // A name's pill whose words had to wrap is as wide as its longest line: a box that wraps takes all the room there is, and
  // left a gap between the words and their arrow. Read all at once, then written. The columns are held as they were read:
  // a narrower pill asks for less, and the columns moving for it would leave a gap in the next one.
  function fitHug(t) {
    var words = Array.prototype.filter.call(t.querySelectorAll('tbody .cc-btn--s > .cc-link-words'), function (w) { return !w.closest(SORT_OWN); });
    (t._hugHeld || []).forEach(function (c) { c.style.width = c.style.boxSizing = ''; }); t._hugHeld = null;
    words.forEach(function (w) { if (w.style.maxWidth) w.style.maxWidth = ''; });
    var wides = words.map(function (w) {
      if (!w.getClientRects().length || getComputedStyle(w).whiteSpace === 'nowrap') return 0;
      var r = document.createRange(); r.selectNodeContents(w); var lines = r.getClientRects(); if (lines.length < 2) return 0;
      var left = Infinity, right = -Infinity; Array.prototype.forEach.call(lines, function (l) { left = Math.min(left, l.left); right = Math.max(right, l.right); });
      return Math.ceil(right - left) + 1;   // one more: a word broken anywhere asks for a hair more than its drawn line
    });
    if (!wides.some(Boolean)) return;
    var head = sortHeadRow(t), cells = head && !head.querySelector('.is-finding') ? Array.prototype.filter.call(head.cells, function (c) { return c.getClientRects().length > 0; }) : [], at = cells.map(function (c) { return c.getBoundingClientRect().width; });
    cells.forEach(function (c, i) { c.style.boxSizing = 'border-box'; c.style.width = at[i] + 'px'; }); t._hugHeld = cells;
    wides.forEach(function (wide, i) { if (wide) words[i].style.maxWidth = wide + 'px'; });
  }
  function fitBox(t) { return t.closest('.pg-par-scroll, .cc-token-scroll') || t.parentElement; }
  function unfit(t) {
    if (!t.classList.contains('cc-fit')) return;
    Array.prototype.forEach.call(t.querySelectorAll('.cc-col-off'), function (c) { c.classList.remove('cc-col-off'); });
    Array.prototype.forEach.call(t.querySelectorAll('[data-fit-span]'), function (c) { c.colSpan = +c.getAttribute('data-fit-span'); c.removeAttribute('data-fit-span'); });
    Array.prototype.forEach.call(t.querySelectorAll('.cc-fit-title, .cc-fit-last'), function (c) { c.classList.remove('cc-fit-title', 'cc-fit-last'); });
    t.classList.remove('cc-fit', 'cc-fit-cut', 'cc-fit-has-go', 'cc-fit-tight', 'cc-fit-go-off', 'cc-fit-numhead');
  }
  function fitTable(t, force) {
    if (!t || t.closest(SORT_OWN)) return;
    // On a wide window a table is fitted only when its columns cannot hold what they say (a laptop's, beside the menu):
    // one that fits keeps the look it was drawn with.
    var wide = !fitOn();
    var box = fitBox(t); if (!box || !box.clientWidth) return;   // not shown yet: fitted once it is (its box's size)
    // Fitted already for what it is now (the same room, rows, words, fonts and screen): a table sorted again, its rows put
    // back in a new order, was fitted once more, and each fit restyled the whole table three times (Status: 6,000 cells).
    var sig = [box.clientWidth, wide, t.rows.length, t.querySelectorAll('tr[hidden]').length, t.textContent.length, document.fonts ? document.fonts.status : ''].join('|');
    if (!force && t._fitSig === sig) { fitHug(t); return; } t._fitSig = sig;   // its rows may be drawn again all the same
    var ranks = t._fitRanks || (t._fitRanks = fitRanks(t)); if (!ranks) return;
    if (wide) { unfit(t); if (!fitSpills(t) && !fitSampleCut(t)) { t._fitW = box.clientWidth; t._fitFonts = !!(document.fonts && document.fonts.status === 'loaded'); fitHug(t); return; } }
    fitLabel(t, ranks);
    Array.prototype.forEach.call(t.querySelectorAll('.cc-col-off'), function (c) { c.classList.remove('cc-col-off'); });
    t.classList.add('cc-fit'); t.classList.remove('cc-fit-cut', 'cc-fit-tight', 'cc-fit-go-off', 'cc-fit-numhead');
    Array.prototype.forEach.call(t.querySelectorAll('.cc-fit-last'), function (c) { c.classList.remove('cc-fit-last'); });
    fitCells(t, ranks[0], function (c) { if (c.tagName !== 'COL') c.classList.add('cc-fit-title'); });
    // Its room is read each time, never once: with every column shown the rows grow, the page's scroll bar comes and its room
    // shrinks, and once some columns go the bar goes too. Against the room read first, every column but two was dropped for it.
    var over = function () { return t.offsetWidth > box.clientWidth; }, off = 0, bare = t._fitPhone && matchMedia('(max-width: 720px)').matches;   // bare: only what always shows
    if (fitSampleCut(t)) ranks.forEach(function (c) { if (!c.gives) return; fitCells(t, c, function (x) { x.classList.add('cc-col-off'); }); off++; });
    // Too wide for its box, or what a cell says running into the next one in columns made to fit.
    for (var k = ranks.length - 1; k >= 0 && (bare || over() || fitSpills(t)); k--) {
      if (ranks[k].keep || ranks[k].th.classList.contains('cc-col-off')) continue;
      fitCells(t, ranks[k], function (c) { c.classList.add('cc-col-off'); });
      off++;
    }
    // Still too wide with only what matters: the heading of the numbers, wider than any of them, gives its room to the
    // names first (its words reach over the end of the names' heading), so a long name wraps only when it must.
    var num = ranks.filter(function (c) { return c.th.matches('.cc-usage-n, .cc-num') && !c.th.classList.contains('cc-col-off'); })[0];
    t.classList.toggle('cc-fit-numhead', !!num && ranks.length - off === (ranks.some(function (c) { return c.go; }) ? 3 : 2) && over());
    // Still too wide: the arrow column gives its room up, its arrow drawn at the row's end instead.
    var goCol = ranks.filter(function (c) { return c.go; })[0];
    if (goCol && !t._fitKeepGo && over()) { fitCells(t, goCol, function (c) { c.classList.add('cc-col-off'); }); off++; t.classList.add('cc-fit-go-off'); }
    // The last column shown ends the row: its corner rounded, its arrow when the table has no arrow column of its own.
    var lastCol = ranks.filter(function (c) { return !c.th.classList.contains('cc-col-off'); }).sort(function (a, b) { return b.i - a.i; })[0];
    if (lastCol) fitCells(t, lastCol, function (c) { if (c.tagName !== 'COL') c.classList.add('cc-fit-last'); });
    t.classList.toggle('cc-fit-has-go', ranks.some(function (c) { return c.go; }));
    if (off) t.classList.add('cc-fit-cut');
    // Its important columns alone still wider than its box (a long word, its borders): their words break where they must.
    t.classList.toggle('cc-fit-tight', over());
    fitHug(t);
    // A row across the whole table (a group's name) spans what is left.
    var shown = ranks.length - off, width = sortWidth(t);
    Array.prototype.forEach.call(t.rows, function (tr) { if (tr.cells.length !== 1) return; var c = tr.cells[0]; var was = +(c.getAttribute('data-fit-span') || c.colSpan || 1); if (was >= width && width > 1) { c.setAttribute('data-fit-span', was); c.colSpan = shown; } });
    t._fitW = box.clientWidth; t._fitFonts = !!(document.fonts && document.fonts.status === 'loaded');   // fitted with the fonts in: their arrival changes nothing for it
  }
  var fitRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function (es) {
    es.forEach(function (e) {
      var t = e.target._fitTable; if (!t || !t.isConnected) return;
      // Once a frame for a table, however many changes came (a table whose rows are drawn again one by one was fitted
      // for each of them).
      if (t._fitQueued) return; t._fitQueued = true;
      requestAnimationFrame(function () {
        t._fitQueued = false; var b = t.isConnected && fitBox(t); if (!b) return;
        // Both are looked at, whichever changed: a row's icons drawn late make the table wider and its box taller at once,
        // and only the first of the two is heard here.
        if (t.offsetWidth > b.clientWidth + 1) { t._fitW = null; fitTable(t, true); }   // the table grew past its box (its fonts arrived, a row drawn again)
        else if (t._fitW !== b.clientWidth) fitTable(t);
      });
    });
  }) : null;
  var fitBatch = 0;
  function fitWatch(t) {
    if (t._fitSeen || t.closest(SORT_OWN)) return; t._fitSeen = true; t._fitBatch = fitBatch;
    var box = fitBox(t); if (box && fitRO && !box._fitTable) { box._fitTable = t; fitRO.observe(box); }
    if (fitRO) { t._fitTable = t; fitRO.observe(t); }
    fitTable(t);
  }
  function fitTables(root) {
    if (root.matches && root.matches('table')) fitWatch(root);
    if (root.querySelectorAll) Array.prototype.forEach.call(root.querySelectorAll('table'), fitWatch);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { Array.prototype.forEach.call(document.querySelectorAll('table'), function (t) { if (t._fitSeen && !t._fitFonts) { t._fitW = null; fitTable(t); } }); });   // words a little wider once the system's fonts are in
  if (FIT_MQ) { var fitAll = function () { Array.prototype.forEach.call(document.querySelectorAll('table'), function (t) { if (t._fitSeen) { t._fitW = null; fitTable(t); } }); }; if (FIT_MQ.addEventListener) FIT_MQ.addEventListener('change', fitAll); else if (FIT_MQ.addListener) FIT_MQ.addListener(fitAll); }
  // A row of a table with columns dropped opens what it holds in full: its own panel when it has one (a row that opens
  // one, a token's row its token's), the link its dropped arrow held, else a panel of every column and its value. A row
  // with its own panel never opens a second one over it.
  var FIT_OWN = '.cc-row-open, [data-token]';
  document.addEventListener('click', function (e) {
    var tr = e.target.closest && e.target.closest('table.cc-fit-cut > tbody > tr'); if (!tr || tr.matches(FIT_OWN) || tr.cells.length < 2) return;
    if (e.target.closest('a, button, input, select, textarea, summary, label, [contenteditable]') || String(window.getSelection && window.getSelection()).length) return;
    var go = fitGoOf(tr); if (go) { go.click(); return; }
    fitPanel(tr);
  });
  document.addEventListener('keydown', function (e) {
    var tr = e.target.closest && e.target.closest('table.cc-fit-cut > tbody > tr'); if (!tr || e.target !== tr || e.key !== 'Enter' || tr.matches(FIT_OWN)) return;
    e.preventDefault(); var go = fitGoOf(tr); if (go) go.click(); else fitPanel(tr);
  });
  // The link or button a row's arrow column holds (its Open), never one of a dropped column's values.
  function fitGoOf(tr) { var c = tr.querySelector(':scope > :is(.cc-row-go, .cc-mx-open-cell)'); return c ? c.querySelector('a[href], button') : null; }
  function fitPanel(tr) {
    var t = tr.closest('table'), ranks = t._fitRanks || []; if (!ranks.length) return;
    var byPlace = ranks.slice().sort(function (a, b) { return a.i - b.i; }).filter(function (c) { return !c.go; });
    var title = ranks[0], tc = sortCellAt(tr, title.i), name = tc ? fitName(tc) : 'Row';
    // Each column a card of its own under its own name, in the table's order; its main column the panel's title.
    var cards = byPlace.filter(function (c) { return c !== title; }).map(function (c) { var cell = sortCellAt(tr, c.i); return cell && cell.textContent.trim() ? panelCard(c.name, cell.innerHTML.replace(/\s(id|aria-describedby|aria-controls)="[^"]*"/g, '')) : ''; }).join('');
    var m = panelShell('cc-fit-panel', 'Row details');
    m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: trailHere(tr), title: name, body: cards });
    panelShow(m, tr);
  }
  // Rows with columns dropped can be opened from the keyboard too.
  function fitFocusable(root) { Array.prototype.forEach.call((root || document).querySelectorAll('table.cc-fit-cut > tbody > tr:not(.cc-row-open):not([tabindex])'), function (tr) { if (tr.cells.length > 1) tr.setAttribute('tabindex', '0'); }); }
  fitTables(document); fitFocusable();

  /* ── One line under a head that sticks ───────────────────────────────────────────────────────────────────────────── */
  // A row's own line passing just under a stuck head's read as two lines (the owner's, 29 December 2026). The row whose line
  // is within a cell's padding of the head, where nothing is written yet, lets it go until it is clear or gone. Read from
  // what is on screen under each head, so a table of thousands of rows costs no more than one of ten.
  var lineHeld = [], lineQueued = false;
  function oneLine() {
    lineQueued = false;
    var held = [];
    Array.prototype.forEach.call(document.querySelectorAll('.cc-section:not([hidden]) table > thead, .cc-comp-panel.is-open table > thead'), function (hd) {
      var th = hd.rows[0] && hd.rows[hd.rows.length - 1].cells[0]; if (!th || !th.getClientRects().length || hd.closest(SORT_OWN)) return;
      var h = th.getBoundingClientRect(), t = hd.parentNode, box = t.getBoundingClientRect(); if (h.bottom < 0 || h.bottom > innerHeight || box.bottom < h.bottom) return;
      if (getComputedStyle(th).position !== 'sticky') return;
      var at = document.elementFromPoint(Math.max(1, h.left + h.width / 2), h.bottom + LINE_ROOM), tr = at && at.closest('tr'); if (!tr || tr.closest('table') !== t || hd.contains(tr)) return;
      var y = tr.getBoundingClientRect().top; if (y < h.bottom - 2 || y > h.bottom + LINE_ROOM) return;
      // The row above, and those before it whose cells it shares: every cell that ends on this line.
      for (var p = tr.previousElementSibling; p; p = p.previousElementSibling) {
        Array.prototype.forEach.call(p.cells, function (c) { if (Math.abs(c.getBoundingClientRect().bottom - y) < 1.5) held.push(c); });
        if (!p.hasAttribute('data-cols')) break;
      }
    });
    lineHeld.forEach(function (c) { if (held.indexOf(c) < 0) c.classList.remove('cc-line-held'); });
    held.forEach(function (c) { c.classList.add('cc-line-held'); });
    lineHeld = held;
  }
  var LINE_ROOM = 12;
  document.addEventListener('scroll', function () { if (!lineQueued) { lineQueued = true; requestAnimationFrame(oneLine); } }, { capture: true, passive: true });

  /* ── A row that scrolls sideways: what it hides shown, what it opens never cut ───────────────────────────────────── */
  // A row of tabs or chips that scrolls sideways (a phone, a tablet) fades at the side where more of it is, so what is
  // cut reads as more to swipe to. The list a chip opens in such a row is placed by the page under its chip, so the row
  // never cuts it, and follows the chip as the page or the row scrolls. A row that does not scroll is left as it is.
  var EDGE_SEL = '.pg-areas-scroll, .cc-chips, .pg-par-filter, .cc-swipe, .cc-fd-seg, .cc-bk-tick-win, :is(.cc-tk-filter, .cc-todo-sum):has(> .cc-view-switch)';
  // The Visuals page's strip of values runs by itself: it is one of these rows only where it stands still.
  function edgeMarks(el) {
    var more = el.scrollWidth > el.clientWidth + 1 && !(el.matches('.cc-bk-tick-win') && getComputedStyle(el).overflowX === 'clip'), x = Math.abs(el.scrollLeft);
    if (el.isConnected) el._at = x;
    el.classList.toggle('cc-more-start', more && x > 1);
    el.classList.toggle('cc-more-end', more && x + el.clientWidth < el.scrollWidth - 1);
    if (more && !el.matches('.cc-swipe')) edgeArrows(el);
  }
  // An arrow at each side where more of the row is, since a row cut between two reads as all there is (the owner's, 26
  // and 28 December 2026). Made the first time a row overflows, beside it. Where it stands is measured from the row, never
  // from the bar it is in: a bar whose room changes as it sticks left the arrow under the row's line. The keys reach
  // everything in the row already, so the arrow is for the pointer alone.
  function edgeArrows(el) {
    var back = el.nextElementSibling;
    if (!back || !back.matches('.cc-edge-more--back')) {
      var what = el.matches('.pg-areas-scroll') ? 'tabs' : 'filters';
      el.insertAdjacentHTML('afterend', [-1, 1].map(function (d) { return '<button type="button" class="cc-btn cc-btn--icon cc-edge-more cc-edge-more--' + (d < 0 ? 'back' : 'on') + '" data-edge-more="' + d + '" tabindex="-1" aria-hidden="true" title="' + (d < 0 ? 'Earlier ' : 'More ') + what + '"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + (d < 0 ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5') + '"/></svg></button>'; }).join(''));
      back = el.nextElementSibling;
    }
    var r = el.getBoundingClientRect(), wide = document.documentElement.clientWidth;
    [back, back.nextElementSibling].forEach(function (b, i) {
      if (!b || !b.getClientRects().length) return;
      var w = b.getBoundingClientRect(), x = parseFloat(b.style.getPropertyValue('--cc-edge-x')) || 0, y = parseFloat(b.style.getPropertyValue('--cc-edge-y')) || 0;
      var to = i ? Math.min(r.right + 5, wide - 4) - w.width : Math.max(r.left - 5, 4), dx = Math.round(x + to - w.left), dy = Math.round((y + r.top + r.height / 2 - w.top - w.height / 2) * 2) / 2;
      if (dx !== x) b.style.setProperty('--cc-edge-x', dx + 'px'); if (dy !== y) b.style.setProperty('--cc-edge-y', dy + 'px');
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-edge-more]'); if (!b) return;
    var d = +b.getAttribute('data-edge-more'), el = d < 0 ? b.previousElementSibling : b.previousElementSibling.previousElementSibling;
    el.scrollBy({ left: d * el.clientWidth * 0.7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  var edgeRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function (es) { var seen = []; es.forEach(function (e) { var el = e.target.matches(EDGE_SEL) ? e.target : e.target.parentElement; if (el && el._edge && seen.indexOf(el) < 0) { seen.push(el); edgeMarks(el); } }); }) : null;   // the row, or what is in it: a filter that says more makes the row longer, not its box
  function edgeHeld(el) { Array.prototype.forEach.call(el.children, function (c) { edgeRO.observe(c); }); }
  // A row drawn again while a check runs stays where the person took it, or it slid back to its start every few seconds.
  function edgeKeep(records) {
    records.forEach(function (m) { var el = m.target; if (el._edge) { if (edgeRO) edgeHeld(el); edgeMarks(el); } else if (el.nodeType === 1 && el.matches(EDGE_SEL)) edgeWatch(el); });   // a row filled after it was made is one only then
    var rows = function (k) { var o = []; records.forEach(function (m) { Array.prototype.forEach.call(m[k], function (n) { if (n.nodeType !== 1) return; if (n.matches(EDGE_SEL)) o.push(n); o.push.apply(o, n.querySelectorAll(EDGE_SEL)); }); }); return o; };
    var was = rows('removedNodes').filter(function (e) { return e._at > 1 && !e.isConnected; }); if (!was.length) return;
    var now = rows('addedNodes').filter(function (e) { return e.isConnected; }), same = function (e) { return e.className.replace(/ ?cc-more-\w+/g, '') + '|' + (e.getAttribute('aria-label') || ''); };
    was.forEach(function (old) { var i = now.findIndex(function (e) { return same(e) === same(old); }); if (i < 0) return; var el = now.splice(i, 1)[0]; el.scrollLeft = old._at; el._at = el.scrollLeft; });   // kept at once: drawn again before its scroll is heard of, it went back to its start (30 December 2026)
  }
  function edgeWatch(root) {
    var els = [];
    if (root.matches && root.matches(EDGE_SEL)) els.push(root);
    if (root.querySelectorAll) els = els.concat(Array.prototype.slice.call(root.querySelectorAll(EDGE_SEL)));
    els.forEach(function (el) { if (el._edge) return; el._edge = true; el.addEventListener('scroll', function () { edgeMarks(el); }, { passive: true }); if (edgeRO) { edgeRO.observe(el); edgeHeld(el); } edgeMarks(el); });
  }
  // A list once placed stays placed while it is open: out of the row, the row no longer overflows, so measured again
  // (a key typed in the list's search, a scroll inside it) it went back into the row and was cut (14 December 2026).
  // again: the screen changed size, so it is measured from the start.
  // Whether or not the row overflows: a row that scrolls sideways cuts what hangs under it all the same (23 December 2026).
  function chipListsPlace(again) {
    Array.prototype.forEach.call(document.querySelectorAll('.cc-chip-dd > .cc-chip--menu'), function (btn) {
      var list = document.getElementById(btn.getAttribute('aria-controls')); if (!list) return;
      var scrolls = function (r) { return r && /auto|scroll/.test(getComputedStyle(r).overflowX); }, row = btn.closest(EDGE_SEL); if (row && !scrolls(row) && row.parentElement) row = row.parentElement.closest(EDGE_SEL);   // the filters alone, or with the view switch beside them on a phone
      var open = btn.getAttribute('aria-expanded') === 'true' && !list.hidden;
      if (again === true && list.classList.contains('cc-list-placed')) { list.classList.remove('cc-list-placed'); list.style.top = list.style.left = ''; }
      if (open && scrolls(row)) {
        var r = btn.getBoundingClientRect(); list.classList.add('cc-list-placed'); list.style.left = '8px';   // measured with the whole screen to grow in, or one that starts by the edge is taken for a narrow one
        // Over the whole page, so the row it opens from keeps its fade and its arrow and cuts none of it.
        if (list.showPopover && !list.matches(':popover-open')) { list.setAttribute('popover', 'manual'); list.showPopover(); }
        list.style.setProperty('--cc-list-wide', document.documentElement.clientWidth + 'px');   // the page's width, a scroll bar that takes room left out
        list.style.top = (r.bottom + 4) + 'px'; list.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - list.offsetWidth - 8)) + 'px';
        var note = document.querySelector('.cc-running:not([hidden])'), foot = window.innerHeight - (note && note.getClientRects().length ? note.offsetHeight + (parseFloat(getComputedStyle(note).bottom) || 0) : 0);   // where it stands, also while it still slides in
        list.style.setProperty('--cc-list-room', Math.max(160, Math.round(foot - r.bottom - 12)) + 'px');   // it ends over the screen's foot and the note of a check that runs, its last items never under them
      } else if (list.classList.contains('cc-list-placed')) { list.classList.remove('cc-list-placed'); list.removeAttribute('popover'); list.style.top = list.style.left = ''; list.style.removeProperty('--cc-list-room'); }
    });
  }
  var chipLater = function () { setTimeout(function () { chipListsPlace(); }, 0); };
  document.addEventListener('click', chipLater, true); document.addEventListener('keydown', chipLater, true);   // on the way in: some of the lists keep their press to themselves
  window.addEventListener('scroll', function () { if (document.querySelector('.cc-list-placed')) chipListsPlace(); }, true);
  window.addEventListener('resize', function () { chipListsPlace(true); }); window.addEventListener('cc:bars', function () { chipListsPlace(); }); window.addEventListener('cc:running', function () { chipListsPlace(); });   // cc:bars: what sticks moved with the title (38)
  edgeWatch(document);

  /* ── The cards at the top of a page swipe sideways on a phone ────────────────────────────────────────────────────── */
  // On a phone the cards over a page's table (Status's, the Rules page's) sit side by side in a row that swipes, the
  // next one showing at the edge (the CSS), with a dot each under them: the card shown filled, a dot pressed showing its
  // card. Wider, the dots are hidden and the cards are as they were.
  function swipeRow(row) {
    if (row._swipe) return; row._swipe = true;
    var cards = Array.prototype.filter.call(row.children, function (c) { return c.classList.contains('cc-health-tile'); });
    if (cards.length < 2) return;
    row.classList.add('cc-swipe');
    // Where the row is: a dot a card, the one shown filled; said to a screen reader by the row's own name, the cards
    // themselves read in order. The row takes the keyboard's focus, so its arrows swipe it.
    var reach = function () {
      var swipes = row.scrollWidth > row.clientWidth + 1;
      if (swipes) { row.setAttribute('role', 'region'); row.setAttribute('aria-label', cards.length + ' cards, side by side'); row.setAttribute('tabindex', '0'); }
      else { row.removeAttribute('role'); row.removeAttribute('aria-label'); row.removeAttribute('tabindex'); }
    };
    reach(); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(reach).observe(row);
    var dots = document.createElement('div'); dots.className = 'cc-swipe-dots'; dots.setAttribute('aria-hidden', 'true');
    dots.innerHTML = cards.map(function (c, i) { return '<span class="cc-swipe-dot' + (i ? '' : ' is-on') + '"></span>'; }).join('');
    row.insertAdjacentElement('afterend', dots);
    var marks = Array.prototype.slice.call(dots.children);
    var now = function () { var x = row.scrollLeft, best = 0; cards.forEach(function (c, i) { if (Math.abs(c.offsetLeft - cards[0].offsetLeft - x) < Math.abs(cards[best].offsetLeft - cards[0].offsetLeft - x)) best = i; }); marks.forEach(function (d, i) { d.classList.toggle('is-on', i === best); }); };
    row.addEventListener('scroll', now, { passive: true });
  }
  function swipeRows(root) {
    if (root.matches && root.matches('.cc-health-tiles')) swipeRow(root);
    if (root.querySelectorAll) Array.prototype.forEach.call(root.querySelectorAll('.cc-health-tiles'), swipeRow);
  }
  swipeRows(document);

  // The page drawn, the last thing its script does (the page's one scope closes here).
  route();
  // Shown once settled (the owner's, 9 December 2026: nothing jumping or flashing as a page opens): after the menu is
  // built (37, cc:menu) and the page's fonts are in, a frame later, so the bars are measured; at most 800ms after.
  (function () {
    var html = document.documentElement, done = false, show = function () { if (done) return; done = true; html.classList.add('cc-ready'); dispatchEvent(new Event('cc:ready')); };
    var menu = new Promise(function (r) { if (html.classList.contains('cc-embed') || document.querySelector('.cc-rail') || !document.getElementById('cc-nav')) r(); else addEventListener('cc:menu', r, { once: true }); });
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.all([menu, fonts]).then(function () { requestAnimationFrame(function () { requestAnimationFrame(show); }); });
    setTimeout(show, 800);
  })();
})();
