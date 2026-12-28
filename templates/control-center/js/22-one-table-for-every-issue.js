  /* ── One table for every issue: the Status page, and each component's Parity and Accessibility areas ─────────────
     The same columns everywhere: its issue number (the Status page's), its area (Parity or Accessibility, with the type or the WCAG criterion
     under it), what Figma has and what the code has, what to do with who acts above it, and the status with when it was
     last updated and where it was read under it. The Status page lists the open rows of every component; a component's area lists all of its own,
     the open ones under the same numbers. A row: { key, area, kind, kindHTML, type, figma, code, todo (html), who, st,
     rel, at, src, extra }. */
  // What each status says: ready to fix (the answer is known: the code follows Figma), needs a decision (someone says
  // which side is right first), done.
  var STATUS = { todo: ['✕', 'Ready to fix', 'differs'], check: ['!', 'Needs a decision', 'figma'], done: ['✓', 'Done', 'match'], kept: ['≠', 'Kept on purpose', 'none'], none: ['–', 'Not needed', 'none'], skip: ['–', 'Not compared', 'none'],
    // A row of a component this browser is still trying (its Accessibility): a status of its own, a neutral dot, until
    // its try ends and the row is drawn again in place.
    pending: ['…', 'Being tried in this browser…', 'none'] };
  function isOpen(r) { return r.st === 'todo' || r.st === 'check'; }
  // How long each open task has been open: when a build first found it (open-since.snapshot.json, put in the page as
  // cc-open-since). A task it does not list is as new as this build.
  var OPEN_SINCE = (function () { try { return JSON.parse((document.getElementById('cc-open-since') || {}).textContent || '{}') || {}; } catch (e) { return {}; } })();
  function openDays(r) { var at = isOpen(r) && OPEN_SINCE[r.key]; if (!at) return 0; var d = Math.floor((Date.parse(DATA.builtAt || new Date().toISOString()) - Date.parse(at)) / 864e5); return d > 0 ? d : 0; }
  // The day an open task was first found, for its table: one no kept run lists is as new as this build, and with no run
  // kept at all nothing is known, so nothing is said.
  var HAS_SINCE = Object.keys(OPEN_SINCE).length > 0;
  function openSince(r) { return isOpen(r) && HAS_SINCE ? OPEN_SINCE[r.key] || DATA.builtAt || '' : ''; }
  function openFor(r) { var d = openDays(r); return !d ? '' : d < 14 ? 'Open ' + d + (d === 1 ? ' day' : ' days') : d < 60 ? 'Open ' + Math.floor(d / 7) + ' weeks' : 'Open ' + Math.floor(d / 30) + ' months'; }
  // The one line under a status, the table's and the panel's: what it says, else that it is new, else how it is checked,
  // with no date (its date is in Last checked): a check a person still has to make says it is still to make.
  // A source by name only: what it is (Figma, the intent layer, the code, the contract, a guidelines file), never its path.
  function srcNames(src) {
    var name = function (x) { x = String(x || ''); return /intent layer/i.test(x) ? 'Intent layer' : /contract/i.test(x) ? 'Contract' : /figma|variables/i.test(x) ? 'Figma' : /guideline|\.md\b|notion|wiki/i.test(x) ? 'Guidelines' : /code|css|\.(vue|jsx?|tsx?)\b|comment|stylesheet/i.test(x) ? 'Code' : /^(the )?references|pictures|\.png\b/i.test(x) ? 'References' : x; };
    var out = []; (src || []).forEach(function (x) { var n = name(x); if (n && out.indexOf(n) < 0) out.push(n); }); return out;
  }  // Documentation has four sources and no other (the owner's rule): Figma, the code, the contract, the intent layer. The
  // team's own written pages, wherever they live (a Markdown file, Notion, a wiki), are its intent layer; a picture is
  // Figma's; anything else is no source of documentation.
  var DOC_SOURCES = ['Intent layer', 'Figma', 'Contract', 'Code'];
  function docSrcNames(src) {
    var out = [];
    // The code is a source where it says something itself (its element read, a comment above a prop); a bare file path a
    // line merely cites (the stylesheet a guidance line points to) documents nothing.
    (src || []).forEach(function (x) { var n = srcNames([x])[0], w = n === 'Guidelines' ? 'Intent layer' : n === 'References' ? 'Figma' : n;
      if (w === 'Code' && /^[\w@./-]+\.(css|scss|less|js|mjs|cjs|ts|tsx|jsx|vue|svelte)$/i.test(String(x).trim())) return;
      if (DOC_SOURCES.indexOf(w) >= 0 && out.indexOf(w) < 0) out.push(w); });
    return out;
  }

  // How a row was checked, in words, never its date: the date is said once, in Last checked (the owner's, 16 November
  // 2026). The table's status line and the panel's Where it was read say it alike.
  // What was tried on this page now was tried in the reader's own browser: named, with its version, as each browser of
  // the last audit is ("Tested in Chrome 131, Firefox 133 and WebKit 18.2"). Only a source that named none says "a browser".
  var VIEWER = (function () {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '', m, short = function (v) { var p = v.split('.'); return p[1] && !/^0+$/.test(p[1]) ? p[0] + '.' + p[1] : p[0]; };
    if ((m = /Edg\/([\d.]+)/.exec(ua))) return 'Edge ' + short(m[1]);
    if ((m = /Firefox\/([\d.]+)/.exec(ua))) return 'Firefox ' + short(m[1]);
    if ((m = /Chrome\/([\d.]+)/.exec(ua))) return 'Chrome ' + short(m[1]);
    if ((m = /Version\/([\d.]+).*Safari/.exec(ua))) return 'Safari ' + short(m[1]);
    return '';
  })();
  function howChecked(x, st) { return String(x || '').replace(/^Tested now$/, VIEWER ? 'Tested in this browser (' + VIEWER + ')' : 'Tested in this browser').replace(/^Tested (on .+|at the last audit)$/, 'Tested in a browser').replace(/^Checked by a person$/, st === 'done' ? 'Checked by a person' : 'To check by a person'); }
  function statusLine(r) {
    var how = function (x) { return howChecked(x, r.st); };
    if (r.st === 'pending') return '';   // nothing is known yet of how it is checked
    return (r.st === 'done' ? '' : r.rel) || (r.fresh && isOpen(r) ? 'New in the last audit' : '') || (r.writeTo || r.area === 'Documentation' ? '' : how((r.src || []).filter(Boolean)[0]));   // a Documentation row's Source says where
  }
  // A status is its colour and its word, nothing more, in a table and in a panel alike (the owner's, 1 December 2026).
  function statusHTML(st, sub, area) { var x = STATUS[st] || STATUS.none; return '<span class="pg-par-status pg-par--' + x[2] + '"><span class="pg-par-sign" aria-hidden="true">' + x[0] + '</span>' + esc(rowWord(st, area)) + '</span>' + (sub ? '<span class="pg-par-val">' + esc(sub) + '</span>' : ''); }
  // Each kind of issue in a table of its own shape: Parity compares Figma with the code, Accessibility a criterion with
  // what Figma states and what was found, Documentation a kind with what is written, and the rest where it is and what
  // to do. A component's own Parity, Accessibility and Documentation areas show the same tables as the Status page.
  // A token named in a table cell is its name alone: the row itself opens its panel, where the name opens what the
  // token is (the owner's, 8 December 2026).
  function plainTokens(html) { return String(html || '').replace(/<button type="button" class="cc-token-link"[^>]*>([^<]*)<\/button>/g, '$1'); }
  var ISSUE_CELL = {
    no: function (r) { var n = isOpen(r) ? TODO_NO[r.key] : null; return '<td class="pg-par-type cc-todo-no" data-todo-key="' + esc(encodeURIComponent(r.key)) + '">' + (n || '') + '</td>'; },
    kind: function (r) { return '<td class="cc-todo-area">' + (r.kindHTML || esc(r.kind || '')) + '</td>'; },
    // What a motion changes (its background, its colour), a column of its own beside when it happens (the owner's, 1
    // December 2026).
    changes: function (r) { return '<td>' + (r.changes || '') + '</td>'; },
    // Figma and the code: the name and its value under it, to compare; a finding written out in full is the row panel's.
    figma: function (r) { return '<td>' + plainTokens(clip(firstLine(r.figma))) + '</td>'; },
    // When it was last updated, in a column of its own: short, the full date and time on hover.
    updated: function (r) { return '<td class="pg-at-cell"' + (r.at ? ' data-at="' + esc(r.at) + '"' : '') + '>' + (r.at ? '<span class="pg-at-date" title="' + esc(when(r.at)) + '">' + esc(whenShort(r.at)) + '</span>' : '') + '</td>'; },
    // The day it was first found, how long ago on hover: sorted by it, what has waited longest is read first.
    since: function (r) { var at = openSince(r); return '<td class="pg-at-cell"' + (at ? ' data-at="' + esc(at) + '"' : '') + '>' + (at ? '<span class="pg-at-date" title="' + esc(openFor(r) || 'New in this build') + '">' + esc(dayShort(at)) + '</span>' : '') + '</td>'; },
    written: function (r) { return '<td class="pg-written">' + plainTokens(clip(r.written)) + '</td>'; },
    code: function (r) { return '<td>' + plainTokens(clip(firstLine(r.code))) + '</td>'; },
    where: function (r) { return '<td>' + plainTokens(r.where || r.code || esc(r.kind || '')) + '</td>'; },
    // What to do says only what to do: who acts, and whether it is local or shared, are not repeated in it (the owner's,
    // 12 November 2026).
    todo: function (r) { return '<td>' + (r.steps > 1 ? '<span class="cc-todo-step" title="' + esc('Step ' + r.step + ' of ' + r.steps + ': it follows another person\u2019s task') + '">' + r.step + '/' + r.steps + '</span>' : '') + plainTokens(r.todo) + '</td>'; },
    // Who acts, in a column of its own: an accessibility task says the person, so a team can see its own work without
    // opening every row.
    whoCell: function (r) { return '<td class="cc-todo-whocell">' + (r.who ? '<span class="cc-todo-who">' + esc(r.who) + '</span>' : '') + '</td>'; },
    // Where it was read, by name only (Figma, Intent layer, Code, Contract, Guidelines); the file and its path are in the
    // row's panel.
    source: function (r) { return '<td class="cc-src-cell">' + esc((r.area === 'Documentation' ? docSrcNames : srcNames)(r.src).join(' · ')) + '</td>'; },
    // Its status in the table: the word, and one line under it (what it says, else that it is new, else where it was
    // read, unless its table has a Source column); every source is in the row's panel.
    status: function (r) {
      // How it was checked, its date left to the Last checked column (one date per row, never two).
      // Then, open, how long it has been open: what is stuck apart from what is new.
      var one = [r.area === 'Documentation' ? (r.st === 'done' ? '' : r.rel || '') : statusLine(r), openFor(r)].filter(Boolean).join(' \u00b7 ');
      return '<td data-sort-value="' + ({ todo: 1, check: 2, done: 3 }[r.st] || 4) + '"' + (openDays(r) ? ' data-open-days="' + openDays(r) + '"' : '') + (one ? ' title="' + esc(one) + '"' : '') + '>' + statusHTML(r.st, '', r.area) + '</td>';
    }
  };
  var ISSUE_COLS = {
    Parity: [['Task nr', 'no'], ['Type', 'kind'], ['Figma', 'figma'], ['Code', 'code'], ['What to do', 'todo'], ['Status', 'status'], ['Open since', 'since'], ['Last checked', 'updated']],
    Accessibility: [['Task nr', 'no'], ['WCAG', 'kind'], ['Who acts', 'whoCell'], ['What to do', 'todo'], ['What the Figma notes say', 'figma'], ['What the check found', 'code'], ['Status', 'status'], ['Last checked', 'updated']],
    Motion: [['Task nr', 'no'], ['When', 'kind'], ['What changes', 'changes'], ['Code', 'code'], ['Figma', 'figma'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    Documentation: [['Task nr', 'no'], ['Type', 'kind'], ['Source', 'source'], ['What is written', 'written'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    Migration: [['Task nr', 'no'], ['Where', 'where'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    Products: [['Task nr', 'no'], ['Where', 'where'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    // The Figma review's findings on a component's page: who acts and where are the same for every row, so said once above.
    Rules: [['Task nr', 'no'], ['Rule', 'kind'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    System: [['Task nr', 'no'], ['Type', 'kind'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']],
    Page: [['Task nr', 'no'], ['Type', 'kind'], ['What to do', 'todo'], ['Status', 'status'], ['Last checked', 'updated']]
  };
  var colsOf = function (area) { return (ISSUE_COLS[area] || ISSUE_COLS.System).filter(function (col) { return col[1] !== 'since' || HAS_SINCE; }); };
  // What a table leaves to its row's panel: Accessibility's table is its task, criterion, who acts, status and when it
  // was checked, what to do and what was found read in full in its panel (the owner's choice, 11 November 2026);
  // Documentation's table is its task, kind, status and when it was checked, what is written and what to do read in
  // its panel.
  var PANEL_ONLY = { Parity: ['todo'], Accessibility: ['todo', 'figma', 'code'], Documentation: ['written', 'todo'], Motion: ['code', 'figma', 'todo'] };   // Motion: its task, when, what changes, status and date, the timings and what to do in the panel (the owner's, 24 November and 8 December 2026)   // the rest: the row's panel
  var tableColsOf = function (area) { var off = PANEL_ONLY[area] || []; return colsOf(area).filter(function (col) { return off.indexOf(col[1]) < 0; }); };
  // A long cell (what is written, what was found, what Figma states) shows its first lines in the table; the whole row
  // opens in the side panel (openRowPanel).
  function firstLine(html) { var d = document.createElement('div'); d.innerHTML = html || ''; Array.prototype.forEach.call(d.querySelectorAll('.cc-panel-only'), function (n) { n.remove(); }); return d.innerHTML; }
  function clip(html) { html = html || ''; return /<(p|div|details|table|ul)\b/i.test(html) || plainText(html, '').length > 180 ? '<div class="cc-cell-clip">' + html + '</div>' : html; }
  var ROW_DETAIL = [];   // every row drawn, by its index: what its side panel shows
  // A row's own address in a link (panel=row:<area>:<component>|<what>), the same however many times it is drawn.
  // Every panel its own short address (the owner's, 16 November 2026): the row's area and a short code made from what
  // the row is, the same on every build while the row is, never the row's whole text in the link. A link sent before,
  // with the whole text in it, still opens its row.
  function rowWhole(d) { return 'row:' + (d.area || '') + ':' + String(d.r.key || d.r.kind || '').replace(/\u0000/g, '|'); }
  function shortCode(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function rowKey(d) { return 'row:' + (d.area || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') + ':' + shortCode(rowWhole(d)); }
  // A row's panel by its key: the row on the page showing first (a component's own Accessibility row and the
  // Accessibility page's can share a key), else the last one drawn. The order rows happen to be drawn in decided it
  // before, and a page drawn later took the link to its own row, on another page.
  function openRowKey(key) {
    var is = function (d) { return d && (rowKey(d) === key || rowWhole(d) === key); }, hit = -1, here = document.getElementById(pageNow());
    if (here) Array.prototype.some.call(here.querySelectorAll('tr[data-row-detail]'), function (tr) { var i = +tr.getAttribute('data-row-detail'); if (is(ROW_DETAIL[i])) { hit = i; return true; } return false; });
    for (var i = ROW_DETAIL.length - 1; hit < 0 && i >= 0; i--) if (is(ROW_DETAIL[i])) hit = i;
    if (hit < 0) return false;
    openRowPanel(hit, null); return true;
  }
  function issueRowHTML(r, area) {
    var a = area || r.area, id = ROW_DETAIL.push({ r: r, area: a }) - 1;
    return '<tr class="cc-row-open" data-row-detail="' + id + '" tabindex="0" data-status="' + r.st + '"' + (r.area ? ' data-area="' + esc(r.area) + '"' : '') + (r.whoKey ? ' data-who="' + esc(r.whoKey) + '"' : '') + (r.said ? ' data-said="1"' : '') + (r.type ? ' data-type="' + esc(r.type) + '"' : '') + listAttrs(r, a) + (r.extra ? ' data-extra' : '') + '>' +
      tableColsOf(a).map(function (col) { return ISSUE_CELL[col[1]](r); }).join('') + '<td class="cc-row-go">' + rowMark() + '</td></tr>';
  }
  // A row in full, in a panel from the right, as a token opens: each column of its table as a card, nothing cut short,
  // and what the table only counts (what was read from a page) written out.
  function openRowPanel(id, from) {
    var d = ROW_DETAIL[id]; if (!d) return;
    var r = d.r, m = panelShell('cc-row-panel', 'Row details');
    m._key = rowKey(d);
    // Its title: what the row is about, its words alone (a criterion's tip, what it means, stays out of it).
    var tmp = document.createElement('div'); tmp.innerHTML = r.kind ? esc(r.kind) : r.kindHTML || '';
    Array.prototype.forEach.call(tmp.querySelectorAll('.cc-tip, [role="tooltip"], .cc-hidden-text'), function (x) { x.remove(); });
    var title = tmp.textContent.trim() || d.area || 'Row';
    // The tip the row's name carries in the table, after the panel's title too (a copy, its ids its own).
    var tipNode = null, tipBox = document.createElement('div'); tipBox.innerHTML = r.kindHTML || '';
    var tipSrc = tipBox.querySelector('.cc-tip');
    if (tipSrc) { tipNode = tipSrc.cloneNode(true); Array.prototype.forEach.call([tipNode].concat(Array.prototype.slice.call(tipNode.querySelectorAll('[id], [aria-describedby], [aria-controls]'))), function (n) { ['id', 'aria-describedby', 'aria-controls'].forEach(function (a) { if (n.getAttribute && n.getAttribute(a)) n.setAttribute(a, n.getAttribute(a) + '-panel'); }); }); }
    // Its task number, as the table and the Status page number it.
    var nr = isOpen(r) ? TODO_NO[r.key] : null;
    var comp = String(r.key || '').split('\u0000')[0];
    var card = panelCard;
    // A source in the intent layer opens there: the component's own page, or the layer itself when no page is written yet.
    var ilHref = function (x) { if (!/intent layer/i.test(x)) return null; var own = HAS_PAGE[comp] && HAS_PAGE[comp].intentLayer; return (own && own.url) || (DATA.intentLayer && DATA.intentLayer.source && DATA.intentLayer.source.url) || null; };
    var ilFile = function (url) { var m = /\/-\/blob\/[^/]+\/(.+)$/.exec(url); return m ? decodeURIComponent(m[1]) : url.replace(/^https?:\/\//, ''); };
    // Each source on its own line, linked to where it is: its page in the intent layer (with its file), the component in
    // Figma; the row's own link when it carries one.
    var figmaOf = function () { var c0 = HAS_PAGE[comp]; return c0 ? figmaUrlOf(c0) : null; };
    var srcLines = function () { return (r.src || []).filter(Boolean).map(function (x, i) { var url = (r.srcLinks || [])[i] || ilHref(x) || (/figma/i.test(x) ? figmaOf() : null), file = url && /intent layer/i.test(x) && x.indexOf(ilFile(url)) < 0 ? ilFile(url) : ''; x = howChecked(x, r.st); return '<p>' + (url ? '<a class="cc-uses-link" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(x) + '</a>' + (file ? '<span class="pg-par-val">' + esc(file) + '</span>' : '') : esc(x)) + '</p>'; }).join(''); };
    var hasSource = colsOf(d.area).some(function (col) { return col[1] === 'source'; });
    // An accessibility task says, under what to do and what it affects, the component it is on (a link to its page),
    // so a panel opened from the Accessibility page, where every component is listed, says whose it is (the owner's,
    // 15 November 2026).
    var A11Y_TOP = d.area === 'Accessibility' && !!comp;
    // Where to see it, in what to do, as a link it names for what it does (See, never Fix: nothing is fixed by a click).
    // A designer's task: the component's node in the Figma file, with Figma's mark. A developer's: its file in the
    // code, with the code's mark. In a tab of their own. A task of the code never links to Figma (the owner's,
    // 15 November 2026). The system's own button, as a component's Figma and Code links at the top of its page are.
    var see = '';
    if (A11Y_TOP) {
      var c0 = HAS_PAGE[comp], codeUrl = c0 ? ((c0.links || []).filter(function (l) { return l.label === 'Code'; })[0] || {}).url : null;
      var seeOf = r.who && r.who.indexOf(WHO.designer) === 0 && figmaOf() ? ['cc-cx-figma', figmaOf(), FIGMA_SVG, 'See in Figma', 'Open ' + comp + ' in Figma']
        : r.who && r.who.indexOf(WHO.developer) === 0 && codeUrl ? ['cc-cx-code', codeUrl, CODE_SVG, 'See in code', 'Open ' + comp + '\'s file in the code'] : null;
      if (seeOf) see = '<p class="cc-see">' + sysButton('a', seeOf[3], ' href="' + esc(seeOf[1]) + '" target="_blank" rel="noopener" title="' + esc(seeOf[4]) + '" data-see="' + seeOf[0] + '"', null, null, seeOf[2]) + '</p>';
    }
    // A Figma task on no component, such as a problem on a designed screen: its own layer in the Figma file.
    else if (r.figmaUrl && r.who && r.who.indexOf(WHO.figma) === 0) see = '<p class="cc-see">' + sysButton('a', 'See in Figma', ' href="' + esc(r.figmaUrl) + '" target="_blank" rel="noopener" title="Open the layer in Figma" data-see="cc-cx-figma"', null, null, FIGMA_SVG) + '</p>';
    // Every panel's one order (panelCard, 00-start.js): what to do (and, for something still to write, where), what it
    // affects and the component it is on, its status, then the rest in its table's order, why, where it was read and when
    // it was last checked (the owner's, 12 and 16 November 2026). Who acts is a card of its own where the table has its column.
    // Where it was read: its See button alone when it has one, which says the place and opens it (the owner's,
    // 22 December 2026), else the words.
    var readAt = function () { return see && !r.writeTo ? see : srcLines() || ''; };
    var cols = colsOf(d.area).filter(function (col) { return ['no', 'kind'].indexOf(col[1]) < 0; });
    var colCard = function (col) {
      var k = col[1];
      // Its source, said once: what it was read from, or, still to write, nothing yet and where it belongs.
      // See in Figma or See in code sits with where it was read, the place it opens (the owner's, 22 December 2026).
      if (k === 'source') return r.writeTo ? '' : card(col[0], readAt());   // still to write: where is in What to do
      // Written in two places: what each says, apart, under where it was read.
      if (k === 'written' && (r.writtenParts || []).length > 1) return r.writtenParts.map(function (p) { return card(col[0] + ' · ' + p.where.replace(/\s*\([^()]*\)$/, ''), p.html); }).join('');
      // A criterion's level and the WCAG principle it is under, the Accessibility page's Level and Principle filters, said
      // before who acts on it (the owner's, 15 November 2026).
      // Level is the Accessibility page's column, a card of its own by that name (the owner's, 29 November 2026), and the
      // principle a card beside it.
      if (k === 'whoCell') return (r.k && r.k.sc ? card('Level', '<p>' + esc(r.k.beyond || !r.k.level ? 'Beyond A and AA' : r.k.level) + '</p>') + (/^(\d)\./.test(r.k.sc) ? card('Principle', '<p>' + esc(A11Y_PRINCIPLE[r.k.sc.charAt(0)]) + '</p>') : '') : '') + card(col[0], r.who ? '<p><span class="cc-todo-who">' + esc(r.who) + '</span></p>' : '');
      if (k === 'todo') return card(col[0], (r.todo ? '<div class="cc-il-line">' + ((r.notes || []).length ? '<span class="cc-il-label">Points to cover</span><ul class="cc-il-points">' + r.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul><span class="cc-il-label">How to write it</span><span class="cc-il-text">' + esc(r.how) + '</span>' : (r.writeTo && srcLines() ? '<span class="cc-il-label">What to do</span>' : '') + '<span class="cc-il-text">' + r.todo + '</span>') + (r.writeTo && srcLines() ? '<span class="cc-il-label">Where</span><span class="cc-il-text">' + srcLines().replace(/<\/?p>/g, ' ').trim() + '</span>' : '') + '</div>' + (r.decide || '') : ''), r.writeTo ? { see: see } : null);   // nothing to do: no card; a decision to copy after it (a pair to confirm)
      if (k === 'status') return card(col[0], '<p>' + statusHTML(r.st, '', d.area) + '</p>');
      // What to do says only what to do (the owner's, 1 December 2026): how the row was checked is a card of its own, and
      // how long it has been open goes with when it was last checked.
      if (k === 'updated') { var how = statusLine(r), open = openFor(r);
        return (how ? card('How it was checked', '<p>' + esc(how) + '</p>') : '') + card(col[0], r.at ? '<p>' + esc(whenShort(r.at) + (open ? ' \u00b7 ' + open : '')) + '</p>' : ''); }   // the table's own format, its one date
      if (k === 'since') return '';   // said with when it was last checked, above
      var v = k === 'where' ? (r.where || r.code || '') : k === 'written' && r.writtenFull ? r.writtenFull : r[k];
      // A token the code names is its name, then the components that use it as a table (the owner's, 8 December 2026):
      // what the token's own panel said, read in place rather than opened from a link.
      if (k === 'code' && /class="cc-token-link"/.test(v || '')) {
        var toks = [];
        v = v.replace(/<button type="button" class="cc-token-link"[^>]*data-token="([^"]*)"[^>]*>[^<]*<\/button>/g, function (m, t) { if (toks.indexOf(t) < 0) toks.push(t); return '<code>' + t + '</code>'; });
        return card(col[0], v) + toks.map(function (t) {
          var u = usesOf(t, (TOKEN_INFO[t] || {}).figma), names = u.direct.concat(u.via.map(function (x) { return x.name; }));
          names = names.filter(function (n, i) { return names.indexOf(n) === i; }).sort(function (a, b) { return a.localeCompare(b); });
          return card(toks.length > 1 ? 'Where ' + t + ' is used' : 'Where it is used', usersTable(names), { bare: true });
        }).join('');
      }
      // A column with nothing to say for this row is left out of its panel, never shown as Nothing (the owner's, 1 December
      // 2026).
      return card(col[0], v || '');
    };
    // Who owns what the row is about, under who acts and never in the table (the owner's, 14 December 2026): the team, then
    // where it was read (CODEOWNERS and its rule, or ds-config.json owners and its key), so a wrong name is fixed there.
    var ownerCard = function () {
      var f = r.from || {}, o = taskOwner(comp || f.say || '', f.team);
      if (!o || !o.team) return '';
      var where = o.from ? 'From ' + esc(o.from) + (o.rule && o.rule !== '*' ? ' <code>' + esc(o.rule) + '</code>' : '') : '';
      return card('Owner', '<p>' + esc(o.team) + (where ? '<span class="pg-par-val">' + where + '</span>' : '') + '</p>');
    };
    var colsAt = function (keys) { return cols.filter(function (col) { return keys.indexOf(col[1]) >= 0; }).map(colCard).join(''); };
    // What it affects: each place its findings carry (placesTag), as labelled values: the part, what of it, its element,
    // the words on it, the state and mode it was seen in, and its measure against what it needs.
    var hits = [], tmpP = document.createElement('div');
    tmpP.innerHTML = (r.its || []).map(function (it) { return it.html || ''; }).join('') + (r.code || '');
    Array.prototype.forEach.call(tmpP.querySelectorAll('.cc-places[data-places]'), function (n) { try { hits = hits.concat(JSON.parse(n.getAttribute('data-places'))); } catch (e) { /* none */ } });
    var seenP = {}; hits = hits.filter(function (x) { var k = JSON.stringify(x); if (seenP[k]) return false; seenP[k] = 1; return true; });
    var affects = '';
    if (hits.length) {
      var COLS = [['Part', function (x) { return esc(x.part || '') + (x.places > 1 ? '<span class="pg-par-val">' + x.places + ' places</span>' : ''); }],
        ['What', function (x) { return esc(x.what || ''); }], ['Element', function (x) { return x.element ? '<code>' + esc(x.element) + '</code>' : ''; }],
        ['Words', function (x) { return x.text ? esc('"' + x.text + '"') : ''; }], ['State', function (x) { return esc(x.state || ''); }],
        ['Mode', function (x) { return esc(x.mode || ''); }], ['Measured', function (x) { return x.measured ? esc(x.measured) + (x.needs ? '<span class="pg-par-val">needs ' + esc(x.needs) + '</span>' : '') : ''; }],
        ['In the code', function (x) { return x.where ? '<code>' + esc(x.where) + '</code>' : ''; }]];
      var used = COLS.filter(function (cc) { return hits.some(function (x) { return cc[1](x); }); });
      // A list: the panel opens from a row of an issue table.
      affects = card('What it affects', kvList(hits.map(function (x) { return used.map(function (cc) { return [cc[0], cc[1](x)]; }); }), 'cc-affects'), { bare: true });
    }
    // Task nr is the table's first column: a card of its own, by its name (the owner's rule, 29 November 2026).
    // A contrast task's lines of What to do show their pair's pictures, before and after (30-its-accessibility.js).
    var body = pairsShown(colsAt(['todo']), A11Y_TOP ? comp : null, r)
      + (nr ? card('Task nr', '<p>' + esc(String(nr)) + '</p>') : '')
      + affects + colsAt(['where']) + (A11Y_TOP ? card('Component', '<p><a class="cc-btn cc-btn--s" href="#' + esc(cid(comp)) + '" title="' + esc(comp) + '"><span class="cc-link-words">' + esc(comp) + '</span>' + LINK_GO + '</a></p>') : r.from && r.from.part ? card('Affects', '<p>' + esc(r.from.part) + '</p>') : '')
      + colsAt(['status'])
      + cols.filter(function (col) { return ['todo', 'where', 'status', 'source', 'updated'].indexOf(col[1]) < 0; }).map(colCard).join('')
      + ownerCard()
      + card('Why', r.why || '')
      + (hasSource ? colsAt(['source']) : card('Where it was read', readAt()))
      + colsAt(['updated']);
    var det = m.querySelector('.cc-row-detail');
    var trail = trailHere(from);
    if (comp && trail.indexOf(comp) < 0) trail.push(comp);
    det.innerHTML = sidePanelPage({ crumbs: trail.concat([d.area || 'Task']), title: title, titleTip: tipNode ? tipNode.outerHTML : '', body: body });
    panelShow(m, from);
  }
  // The side panel from the right a row opens in (and a module's, window.CC.openPanel): its scrim, its close button,
  // Escape, and the focus given back to what opened it.
  // A side panel's way back (the owner's, 9 December 2026): a bar across its top that stays as the panel scrolls, the
  // page's text button in it naming where the panel goes back to, at the panel's own margin. The whole bar takes the
  // click. Info keeps its close button, as the dock it stands in for has one, and a theme's panel has none (Escape and
  // Cancel close it). Add a product has none either: its Cancel answers the adding itself (the owner's, 10 December 2026).
  function panelBack() {
    return '<div class="cc-panel-back" data-panel-close><button type="button" class="cc-btn--text cc-comp-panel-close" data-panel-close aria-label="Back">' + BACK_MARK + '<span class="cc-panel-back-to">Back</span></button></div>';
  }
  // Where it goes back to: the panel under it when one is open there, else the page under it, by its title.
  function panelUnder(m) {
    var open = Array.prototype.filter.call(document.querySelectorAll('.cc-comp-panel.is-open'), function (p) { return p !== m && p.id !== 'cc-about-panel'; });
    var p = open[open.length - 1];
    if (p) {
      var f = p.querySelector('.cc-comp-panel-frame'), hd = p.querySelector('.cc-panel-head'), h = hd && hd.querySelector(':scope > h2'), mine = m.querySelector('.cc-panel-head > h2');
      // The same thing under it, another view of it (a token's details under its value's editor): that view's name, as
      // its title would only say again what this one's says (the owner's, 9 December 2026).
      var a = h && titleText(h), b = mine && titleText(mine); if (a && b && (a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0)) return hd.getAttribute('data-purpose') || 'Details';   // its name, with or without what follows it
      if (f && f.title) return f.title; if (h) return titleText(h);
    }
    var sec = document.querySelector('.cc-section:not([hidden])'), t = sec && sec.querySelector(':scope > h2, :scope .pg-head h1, :scope .pg-head h2, :scope > h1');
    return t ? titleText(t) : '';
  }
  function panelBackTo(m) { panelBackNow(m); requestAnimationFrame(function () { panelBackNow(m); }); }   // again a frame on: an address that changed the page as well opens the panel before the page under it shows
  function panelBackNow(m) {
    var b = m.querySelector('.cc-panel-back > .cc-comp-panel-close'); if (!b) return;
    var to = panelUnder(m) || 'Back';
    b.querySelector('.cc-panel-back-to').textContent = to; b.setAttribute('aria-label', to === 'Back' ? 'Back' : 'Back to ' + to);
  }
  // A panel's title, smaller once it is scrolled, as a page's is. It shrinks past one gap and grows back only near the
  // top: the head is shorter once it shrinks, and one line for both ways had it flick between the two sizes.
  document.addEventListener('scroll', function (e) {
    var d = e.target; if (!d || !d.classList || !d.classList.contains('cc-tk-detail')) return;
    var p = d.closest('.cc-comp-panel'); if (!p) return;
    var on = p.classList.contains('cc-panel-scrolled');
    if (!on && d.scrollTop > 64) p.classList.add('cc-panel-scrolled'); else if (on && d.scrollTop < 8) p.classList.remove('cc-panel-scrolled');
  }, true);
  function panelShell(id, label) {
    var m = document.getElementById(id); if (m) return m;
    m = document.createElement('div'); m.id = id; m.className = 'cc-comp-panel cc-comp-panel--wide'; m.hidden = true;
    m.innerHTML = '<div class="cc-comp-panel-scrim" data-panel-close></div><div class="cc-comp-panel-box" role="dialog" aria-modal="true" aria-label="' + esc(label) + '" tabindex="-1">' + (id === 'cc-prod-add-panel' ? '' : id === 'cc-about-panel' || id === 'cc-theme-panel' ? '<button type="button" class="cc-btn cc-comp-panel-close" data-panel-close aria-label="Close">' + MX_COLLAPSE + '</button>' : panelBack()) + '<div class="cc-tk-detail cc-row-detail"></div></div>';
    (document.querySelector('.cc-layout') || document.body).appendChild(m);
    m._shut = function () { if (m._key && new URLSearchParams(location.hash.split('?')[1] || '').get('panel') === m._key) setHashQuery({ panel: null }); m._open = false; m.classList.remove('is-open'); document.documentElement.classList.remove('cc-panel-open'); setTimeout(function () { if (!m._open) m.hidden = true; }, 200); var to = m._from; if (to && document.contains(to) && !to.getClientRects().length) to = document.querySelector('.cc-more-ctl [data-menu-open]') || to; if (to && document.contains(to)) to.focus(); };   // opened from an item of the phone's More menu, back to More
    m.addEventListener('click', function (e) { if (e.target.closest('[data-panel-close]') || e.target.closest('.cc-row-detail a[href^="#"]')) m._shut(); });
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape' && e.isTrusted) { e.stopPropagation(); m._shut(); } });
    return m;
  }
  // Every side panel's tables keep their heads in view as the panel scrolls, as the page's do: each card's head stuck
  // under the panel's head, its table's head under the card's. The CSS places them from the heights measured here, once
  // the panel is shown, again once it has slid in and its title has its final lines, and whenever its head changes size.
  function panelHeads(m) {
    var det = m.querySelector('.cc-row-detail'), ph = det && det.querySelector('.cc-panel-head'); if (!det) return;
    var heads = function () {
      if (ph && ph.offsetHeight) det.style.setProperty('--cc-panel-head-h', stuckH(ph) + 'px');
      Array.prototype.forEach.call(det.querySelectorAll('.cc-panel-body .pg-inspect'), function (c) { var h = c.querySelector(':scope > .pg-inspect-head'); if (h && h.offsetHeight) c.style.setProperty('--pg-card-head-h', stuckH(h) + 'px'); });
    };
    heads(); setTimeout(heads, 300);
    if (typeof ResizeObserver !== 'undefined' && ph && !ph._sized) { ph._sized = true; new ResizeObserver(heads).observe(ph, { box: 'border-box' }); }   // its whole box: a head that steps down by its padding alone changed nothing the default box sees, and what sticks under it was left low, a strip of what scrolls showing between them
  }
  function panelShow(m, from) {
    m._from = from || null; m.hidden = false; m._open = true; panelLock();
    // The panel opened last over every other open one, whatever their order in the page (found 8 December 2026: a
    // token's editor, opened from its details, opened under them).
    Array.prototype.forEach.call(document.querySelectorAll('.cc-comp-panel'), function (p) { p.classList.toggle('is-top', p === m); });
    if (m._key) setHashQuery({ panel: m._key });   // its own address, to send
    // Every panel opens at its top, whatever was opened in it before and how far it was scrolled.
    var sc = m.querySelector('.cc-row-detail'); if (sc) sc.scrollTop = 0;
    m.classList.remove('cc-panel-scrolled');
    panelBackTo(m);
    panelHeads(m);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (m._open) m.classList.add('is-open'); }); });
    m.querySelector('.cc-comp-panel-box').focus({ preventScroll: true });
  }
  // A click on a row (not on a link or a button in it), or Enter on it, opens it in full. Only a row this panel holds (it
  // carries its number): a table with a panel of its own (the Intent layer's) opens that one alone.
  document.addEventListener('click', function (e) {
    var tr = e.target.closest && e.target.closest('tr.cc-row-open[data-row-detail]'); if (!tr) return;
    if (e.target.closest('a, button, input, select, textarea, summary, label, [contenteditable]') || String(window.getSelection && window.getSelection()).length) return;
    openRowPanel(+tr.getAttribute('data-row-detail'), tr);
  });
  document.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr.cc-row-open[data-row-detail]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); openRowPanel(+tr.getAttribute('data-row-detail'), tr); } });
  // Each open row's task number, as the Status page numbers it.
  function fillTodoNos(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.cc-todo-no[data-todo-key]'), function (el) {
      var tr = el.closest('tr'), n = TODO_NO[decodeURIComponent(el.dataset.todoKey)];
      el.textContent = n && tr && (tr.dataset.status === 'todo' || tr.dataset.status === 'check') ? n : '';
    });
    markTaskCols(root);
  }
  // A table where nothing is open (everything done or not needed) has no Task nr column: there is no task in it. Nor any
  // other column with nothing in any row (what to do on a table where nothing is to do): its share goes to the rest.
  function markTaskCols(root) {
    Array.prototype.forEach.call(root.querySelectorAll('table.cc-issues'), function (t) {
      var cells = t.querySelectorAll('td.cc-todo-no');
      t.classList.toggle('cc-no-tasks', !!cells.length && !Array.prototype.some.call(cells, function (k) { return k.textContent.trim(); }));
      markEmptyCols(t);
    });
  }
  function markEmptyCols(t) {
    var heads = t.tHead && t.tHead.rows[0] ? Array.prototype.slice.call(t.tHead.rows[0].cells) : [], rows = t.tBodies[0] ? allRows(t.tBodies[0]) : [];
    Array.prototype.forEach.call(t.querySelectorAll('[data-empty-col]'), function (n) { n.removeAttribute('data-empty-col'); });
    if (!rows.length) return;   // nothing drawn yet: nothing is known to be empty
    heads.forEach(function (th, i) {
      if (!/\bcc-col-/.test(th.className) || th.classList.contains('cc-col-no')) return;   // the arrow's column; Task nr has its own rule
      var empty = rows.every(function (tr) { var td = tr.cells[i]; return !td || (!td.textContent.trim() && !td.querySelector('img, svg, video, canvas')); });
      if (!empty) return;
      th.setAttribute('data-empty-col', '');
      rows.forEach(function (tr) { if (tr.cells[i]) tr.cells[i].setAttribute('data-empty-col', ''); });
    });
  }
  // The column a table is read for takes the width the others leave: what to do, what is written, or where; with none of
  // those (Parity, whose what to do is in the panel), Figma and the code, side by side as wide as each other; else the
  // row's own name (Accessibility's criterion). Every other column has its share, by what it holds (the CSS).
  function restCols(cols) {
    var keys = cols.map(function (c) { return c[1]; }), has = function (k) { return keys.indexOf(k) >= 0; };
    var read = ['todo', 'written', 'where'].filter(has);
    return read.length ? read : has('figma') && has('code') ? ['figma', 'code'] : ['kind'];
  }
  function issueTableHTML(rows, bodyCls, head, area) {
    var cols = tableColsOf(area || ((rows || [])[0] || {}).area);
    var rest = restCols(cols), kindOf = area || ((rows || [])[0] || {}).area || '';
    return '<div class="pg-par-card' + (head ? ' cc-todo-card' : '') + '">' + (head ? '<div class="pg-inspect-head">' + head + '</div>' : '') + '<div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-cols-' + cols.length + (area === 'Accessibility' ? ' cc-issues--a11y' : '') + (kindOf ? ' cc-issues--' + esc(String(kindOf).toLowerCase()) : '') + '"><thead><tr>' + cols.map(function (col) { return '<th class="cc-col-' + col[1] + (rest.indexOf(col[1]) >= 0 ? ' cc-col-rest' : '') + (col[1] === 'no' ? ' cc-todo-no-head' : '') + '">' + esc(col[0]) + '</th>'; }).join('') + '<th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody' + (bodyCls ? ' class="' + bodyCls + '"' : '') + '>' + (rows || []).map(function (r) { return issueRowHTML(r, area); }).join('') + '</tbody></table></div></div>';
  }
  // A count of each status above a table, as the Status page counts them.
  function statusSum(rows) {
    var n = {}; rows.forEach(function (r) { if (!r.extra) n[r.st] = (n[r.st] || 0) + 1; });
    var area = rows.length && rows.every(function (r) { return r.area === rows[0].area; }) ? rows[0].area : null;
    return chipsHTML(n, area, listChipsHTML(rows, area));
  }
  // The chips: All, then each status there is, its dot, its name and its count in the segments' badge; a click shows
  // only those rows (filterChips).
  // lead: a filter (Who acts) inside the same group, after All and before every status, as every page orders its chips
  // (All, then the filters, then the rest), and as far from the next chip as the chips are from each other (the
  // owner's rule, 11 November 2026).
  function chipsHTML(n, area, lead) {
    lead = lead || '';
    var sts = ['todo', 'check', 'done', 'kept', 'skip'].filter(function (k) { return n[k]; }), all = sts.reduce(function (t, k) { return t + n[k]; }, 0);
    if (!all) return '';
    var chip = function (k, label, count) { return '<button type="button" class="cc-chip" data-st="' + k + '" aria-pressed="' + (k === 'all') + '">' + (k === 'all' ? '' : '<span class="pg-par-status pg-par--' + STATUS[k][2] + '"><span class="pg-par-sign" aria-hidden="true"></span></span>') + esc(label) + countHTML(count) + '</button>'; };
    // One status only: nothing to filter, so the chip alone, shown chosen (it is all there is) and not a button, so it
    // cannot be unchosen (no All beside it).
    if (sts.length === 1) return '<span class="cc-chips">' + lead + '<span class="cc-chip cc-chip--only"><span class="pg-par-status pg-par--' + STATUS[sts[0]][2] + '"><span class="pg-par-sign" aria-hidden="true"></span></span>' + esc(rowWord(sts[0], area)) + countHTML(all) + '</span></span>';
    return '<span class="cc-chips" role="group" aria-label="Show">' + lead + sts.map(function (k) { return chip(k, rowWord(k, area), n[k]); }).join('') + '<button type="button" class="cc-mx-clear" data-st-clear hidden>Clear filters</button></span>';   // no All chip: Clear filters once a status is chosen (the owner's, 3 December 2026)
  }
  // ── Who acts, as a filter before the status chips ────────────────────────────────────────────────────────────────
  // An accessibility table says the person on every row, so a team can show its own work and nobody has to read the
  // rest. Several at once, because one criterion often owes work to more than one of them. The shape is the Status
  // page's own filter (a chip that opens a listbox, each choice with how many rows it has), and it combines with the
  // status chips: a row is shown when both let it through.
  // ── The page's own list filters, in a component's area ───────────────────────────────────────────────────────────
  // A component's area filters its rows as the page of the same name does (the owner's, 15 November 2026): the
  // Documentation page's Source, the Rules page's Area, each a chip that opens a list, beside the status chips and
  // combined with them. A list every row answers the same way is no filter, so it is left out, as on the page.
  var LIST_FILTERS = {
    Documentation: [['source', 'Source', function (r) { return docSrcNames(r.src); }]],
    Rules: [['area', 'Area', function (r) { return r.ruleArea ? [r.ruleArea] : []; }]]
  };
  function listAttrs(r, area) { return (LIST_FILTERS[area] || []).map(function (f) { var v = f[2](r); return v.length ? ' data-lf-' + f[0] + '="' + esc(v.join('|')) + '"' : ''; }).join(''); }
  var LF_DD = 0;
  function listChipsHTML(rows, area) {
    return (LIST_FILTERS[area] || []).map(function (f) {
      var n = {}, words = [], total = 0;
      rows.forEach(function (r) { if (r.extra) return; var v = f[2](r); if (v.length) total++; v.forEach(function (w) { if (!n[w]) { n[w] = 0; words.push(w); } n[w]++; }); });
      if (words.length < 2) return '';
      var id = 'cc-lf-dd-' + (++LF_DD);
      return '<span class="cc-chip-dd cc-lf-dd" data-lf-key="' + f[0] + '"><button type="button" class="cc-chip cc-chip--menu" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="false">' +
        '<span class="cc-chip-label">' + esc(f[1]) + '</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
        '<span class="cc-select-list" id="' + id + '" role="listbox" aria-label="' + esc(f[1]) + '" tabindex="-1" hidden>' +
        '<span class="cc-dd-option" role="option" data-lfpick="" aria-selected="true"><span>All</span><span class="cc-count">' + total + '</span></span>' +
        words.map(function (w) { return '<span class="cc-dd-option" role="option" data-lfpick="' + esc(w) + '" aria-selected="false"><span>' + esc(w) + '</span><span class="cc-count">' + n[w] + '</span></span>'; }).join('') +
        '</span></span>';
    }).join('');
  }
  // The rows every list filter of the area lets through, and the word on each chip: none chosen is All.
  function applyLists(scope) {
    var dds = Array.prototype.slice.call(scope.querySelectorAll('.cc-lf-dd'));
    var picked = dds.map(function (dd) { var o = dd.querySelector('.cc-dd-option[aria-selected="true"]'); return [dd.getAttribute('data-lf-key'), o ? o.getAttribute('data-lfpick') : '']; });
    Array.prototype.forEach.call(scope.querySelectorAll('table.cc-issues tbody tr'), function (tr) {
      tr.classList.toggle('cc-lf-off', !picked.every(function (p) { return !p[1] || String(tr.getAttribute('data-lf-' + p[0]) || '').split('|').indexOf(p[1]) >= 0; }));
    });
    dds.forEach(function (dd, i) { var btn = dd.querySelector('.cc-chip--menu'), w = picked[i][1]; btn.setAttribute('aria-pressed', w ? 'true' : 'false'); btn.querySelector('.cc-chip-word').textContent = w || 'All'; });
    Array.prototype.forEach.call(scope.querySelectorAll('.pg-par-card'), function (card) { card.classList.toggle('cc-st-empty', !Array.prototype.some.call(card.querySelectorAll('tbody tr'), function (tr) { return !tr.classList.contains('cc-st-off') && !tr.classList.contains('cc-who-off') && !tr.classList.contains('cc-lf-off') && !tr.hidden; })); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cc-lf-dd .cc-chip--menu');
    if (b) { var list = document.getElementById(b.getAttribute('aria-controls')), open = b.getAttribute('aria-expanded') !== 'true'; list.hidden = !open; b.setAttribute('aria-expanded', String(open)); return; }
    var o = e.target.closest && e.target.closest('.cc-lf-dd .cc-dd-option[data-lfpick]');
    if (o) {
      Array.prototype.forEach.call(o.parentElement.querySelectorAll('.cc-dd-option'), function (x) { x.setAttribute('aria-selected', x === o ? 'true' : 'false'); });
      var dd = o.closest('.cc-lf-dd'), m = dd.querySelector('.cc-chip--menu'); m.setAttribute('aria-expanded', 'false'); o.parentElement.hidden = true;
      applyLists(dd.closest('.pg-par, .cc-todo') || dd.parentElement); return;
    }
    if (!(e.target.closest && e.target.closest('.cc-lf-dd'))) Array.prototype.forEach.call(document.querySelectorAll('.cc-lf-dd .cc-chip--menu[aria-expanded="true"]'), function (x) { x.setAttribute('aria-expanded', 'false'); document.getElementById(x.getAttribute('aria-controls')).hidden = true; });
  });
  var WHO_DD = 0;
  function whoChipsHTML(rows) {
    var n = {}, keys = [], total = 0;
    Array.prototype.forEach.call(rows, function (tr) {
      if (tr.hasAttribute('data-extra')) return;
      if (String(tr.dataset.who || '').trim()) total++;
      String(tr.dataset.who || '').split(' ').filter(Boolean).forEach(function (k) { if (!n[k]) { n[k] = 0; keys.push(k); } n[k]++; });
    });
    if (keys.length < 2) return '';   // one person, or none said: nothing to filter
    keys.sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });
    var id = 'cc-who-dd-' + (++WHO_DD);
    return '<span class="cc-chip-dd cc-who-dd"><button type="button" class="cc-chip cc-chip--menu" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="false">' +
      '<span class="cc-chip-label">Who acts</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
      '<span class="cc-select-list" id="' + id + '" role="listbox" aria-multiselectable="false" aria-label="Who acts" tabindex="-1" hidden>' +
      '<span class="cc-dd-option" role="option" data-whopick="all" aria-selected="true"><span>All</span><span class="cc-count">' + total + '</span></span>' +
      keys.map(function (k) { return '<span class="cc-dd-option" role="option" data-whopick="' + esc(k) + '" aria-selected="false"><span>' + esc(WHO[k]) + '</span><span class="cc-count">' + n[k] + '</span></span>'; }).join('') +
      '</span></span>';
  }
  // The rows this filter lets through, and the words on its chip: none chosen is All.
  function applyWho(dd) {
    var list = document.getElementById(dd.querySelector('.cc-chip--menu').getAttribute('aria-controls'));
    var picked = Array.prototype.filter.call(list.querySelectorAll('.cc-dd-option'), function (o) { return o.getAttribute('aria-selected') === 'true'; })
      .map(function (o) { return o.dataset.whopick; }).filter(function (k) { return k !== 'all'; });   // All is every row: no filter at all
    var scope = dd.closest('.pg-par, .cc-todo') || dd.parentElement, shown = 0;
    Array.prototype.forEach.call(scope.querySelectorAll('table.cc-issues tbody tr'), function (tr) {
      var has = !picked.length || picked.some(function (k) { return (' ' + (tr.dataset.who || '') + ' ').indexOf(' ' + k + ' ') >= 0; });
      tr.classList.toggle('cc-who-off', !has);
      if (has && !tr.classList.contains('cc-st-off')) shown++;
    });
    var btn = dd.querySelector('.cc-chip--menu');
    btn.setAttribute('aria-pressed', picked.length ? 'true' : 'false');
    btn.querySelector('.cc-chip-word').textContent = !picked.length ? 'All' : picked.length === 1 ? String(WHO[picked[0]]).split(',')[0] : String(WHO[picked[0]]).split(',')[0] + ' +' + (picked.length - 1);
    btn.querySelector('.cc-chip-n').textContent = shown;
    Array.prototype.forEach.call(scope.querySelectorAll('.pg-par-card'), function (card) {
      card.classList.toggle('cc-st-empty', !Array.prototype.some.call(card.querySelectorAll('tbody tr'), function (tr) { return !tr.classList.contains('cc-st-off') && !tr.classList.contains('cc-who-off') && !tr.hidden; }));
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cc-who-dd .cc-chip--menu');
    if (b) {
      var list = document.getElementById(b.getAttribute('aria-controls')), open = b.getAttribute('aria-expanded') !== 'true';
      list.hidden = !open; b.setAttribute('aria-expanded', String(open));
      return;
    }
    var o = e.target.closest && e.target.closest('.cc-who-dd .cc-dd-option[data-whopick]');
    if (o) {
      Array.prototype.forEach.call(o.parentElement.querySelectorAll('.cc-dd-option'), function (x) { x.setAttribute('aria-selected', x === o ? 'true' : 'false'); });
      applyWho(o.closest('.cc-who-dd')); return;
    }
    if (!(e.target.closest && e.target.closest('.cc-who-dd'))) Array.prototype.forEach.call(document.querySelectorAll('.cc-who-dd .cc-chip--menu[aria-expanded="true"]'), function (x) {
      x.setAttribute('aria-expanded', 'false'); document.getElementById(x.getAttribute('aria-controls')).hidden = true;
    });
  });
  function chipsCount(rows) { var n = {}; Array.prototype.forEach.call(rows, function (tr) { if (!tr.hasAttribute('data-extra')) n[tr.dataset.status] = (n[tr.dataset.status] || 0) + 1; }); return n; }
  function applyChip(b, want) {
    var group = b.closest('.cc-chips'), scope = group.closest('.pg-par, .cc-todo') || group.parentElement, st = want || b.dataset.st;
    scope._chip = st;
    Array.prototype.forEach.call(group.querySelectorAll('.cc-chip[data-st]'), function (x) { x.setAttribute('aria-pressed', x.dataset.st === st ? 'true' : 'false'); });
    var clr = group.querySelector('[data-st-clear]'); if (clr) clr.hidden = st === 'all';   // the status chips only: a filter in the same group (Who acts) keeps its own
    Array.prototype.forEach.call(scope.querySelectorAll('table.cc-issues tbody tr'), function (tr) { tr.classList.toggle('cc-st-off', st !== 'all' && tr.dataset.status !== st); });
    Array.prototype.forEach.call(scope.querySelectorAll('.pg-par-card'), function (card) { card.classList.toggle('cc-st-empty', !Array.prototype.some.call(card.querySelectorAll('tbody tr'), function (tr) { return !tr.classList.contains('cc-st-off') && !tr.classList.contains('cc-who-off') && !tr.classList.contains('cc-lf-off') && !tr.hidden; })); });
    Array.prototype.forEach.call(scope.querySelectorAll('.cc-who-dd'), function (dd) { applyWho(dd); });   // the two filters agree on what is shown
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.cc-chip[data-st], [data-st-clear]'); if (!b) return; var st = b.hasAttribute('data-st-clear') || b.getAttribute('aria-pressed') === 'true' ? 'all' : b.dataset.st; applyChip(b, st); if (e.isTrusted && hashParts().id !== 'status') setHashQuery({ st: st }); });   // a chosen chip, pressed again, lets go
  var ST_ORDER = { todo: 0, check: 1, done: 2, kept: 3, skip: 4, none: 5 };
  function byStatus(rows) { return rows.map(function (r, i) { return [r, i]; }).sort(function (p, q) { return (!!p[0].extra - !!q[0].extra) || ST_ORDER[p[0].st] - ST_ORDER[q[0].st] || p[1] - q[1]; }).map(function (x) { return x[0]; }); }
  function capital(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

