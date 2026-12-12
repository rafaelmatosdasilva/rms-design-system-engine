/* ── Findings picked together and sent as one plan (the owner's backlog, 8 December 2026). A fault shared by dozens of
   components was fixed one row at a time: each row's panel hands one request to the agent. Every findings table
   (Status, Rules, Documentation, a component's areas) now has Pick rows over it: tick the open rows you
   want, or Pick all like these for every row needing the same kind of fix, and send one plan, its rows grouped by the
   fix each needs. Built over the tables as they are drawn, so no table, column or address changes. Never on an
   Accessibility screen, the page or a component's area (the owner, 10 December 2026): those rows are fixed one at a time.
   ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
(function () {
  if (!window.CC || !CC.rowDetail || document.documentElement.classList.contains('cc-embed')) return;
  var esc = CC.esc, main = document.getElementById('cc-main'); if (!main) return;
  var OPEN = { todo: 1, check: 1 };
  var text = function (html) { var d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<(p|li|div|br|ol|ul|h\d)\b/gi, ' <$1'); Array.prototype.forEach.call(d.querySelectorAll('.cc-panel-only, .cc-hidden-text'), function (n) { n.remove(); }); return d.textContent.replace(/\s+/g, ' ').trim(); };
  var rowOf = function (tr) { var d = CC.rowDetail(+tr.getAttribute('data-row-detail')); return d && d.r ? d : null; };
  var openRow = function (tr) { return !!OPEN[tr.getAttribute('data-status')] && !tr.hasAttribute('data-extra') && !!rowOf(tr); };
  // The kind of fix a row needs: its area and its kind, as its table names them (Parity · Prop, Rules · Naming).
  var fixOf = function (d) { var r = d.r; return [d.area || r.area || 'Finding', (typeof r.kind === 'string' && r.kind ? text(r.kind) : text(r.kindHTML || r.type || '')) || 'Other'].join(' · '); };
  var whereOf = function (d) { var r = d.r, c = String(r.key || '').split('\u0000')[0]; return c || r.comp || 'The system'; };
  var shown = function (tr) { return !tr.hidden && tr.offsetParent !== null; };
  // The plan: what it is, then one group per kind of fix, each row where it is and what to do.
  var planText = function (rows) {
    var groups = [], by = {};
    rows.forEach(function (d) { var k = fixOf(d); if (!by[k]) { by[k] = []; groups.push(k); } by[k].push(d); });
    var n = rows.length;
    return CC.engine + (n === 1 ? ' fix this finding' : ' fix these ' + n + ' findings as one plan, one group per kind of fix: say the plan first, then fix each group in one change') + '\n'
      + groups.map(function (k, i) {
        return '\n' + (i + 1) + '. ' + k + ' (' + by[k].length + ')\n' + by[k].map(function (d) { var todo = text(d.r.todo) || 'Decide what to do.'; return '   - ' + whereOf(d) + ': ' + todo; }).join('\n');
      }).join('\n');
  };
  var card = function (t) { return t.closest('.pg-par-card') || t.parentNode; };
  // An Accessibility table (its page or a component's area), or a component's Parity or Motion area, is never picked: no Pick rows, no ticks, no bar.
  var a11y = function (t) { return t.classList.contains('cc-issues--a11y') || t.classList.contains('cc-a11y-table') || !!t.closest('#accessibility')
    || !!t.closest('.pg-area[data-area="parity"], .pg-area[data-area="motion"]'); };   // and a component's Parity and Motion areas (the owner, 11 December 2026)
  var trs = function (t) { return a11y(t) ? [] : Array.prototype.filter.call(t.querySelectorAll('tbody tr[data-row-detail]'), openRow); };
  var picked = function (t) { return trs(t).filter(function (tr) { var b = tr.querySelector('input.cc-pick'); return b && b.checked; }); };
  // What is picked is kept on the card by each row's finding, so a table drawn again ticks the same rows.
  var idOf = function (tr) { var d = rowOf(tr); return whereOf(d) + '\u0001' + fixOf(d) + '\u0001' + text(d.r.todo); };
  var keep = function (t) { card(t)._picked = new Set(picked(t).map(idOf)); };
  // The bar under a table being picked: how many, Pick all like these, the plan, Done.
  var barOf = function (t) {
    var c = card(t), bar = c.querySelector(':scope > .cc-pick-bar');
    if (bar) return bar;
    bar = document.createElement('div'); bar.className = 'cc-pick-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Picked rows');
    bar.innerHTML = '<span class="cc-pick-n" aria-live="polite"></span>'
      + CC.sysButton('button', 'Pick all like these', ' data-pick-like', 'cc-btn--l')
      + CC.sysButton('button', 'Send one plan', ' data-copy="" data-pick-send title="Sends one plan for the picked rows to your agent"', 'cc-btn--l cc-btn--approve')
      + CC.sysButton('button', 'Done', ' data-pick-done', 'cc-btn--l')
      + '<span class="cc-decide-said"></span>';
    c.appendChild(bar); return bar;
  };
  var sync = function (t) {
    var bar = barOf(t), p = picked(t), n = p.length, ds = p.map(rowOf);
    var said = n ? n + ' picked, ' + new Set(ds.map(fixOf)).size + (new Set(ds.map(fixOf)).size === 1 ? ' kind of fix' : ' kinds of fix') : 'Tick the rows to fix together';
    var el = bar.querySelector('.cc-pick-n'); if (el.textContent !== said) el.textContent = said;   // unchanged, no redraw for the watcher below
    var send = bar.querySelector('[data-pick-send]'), like = bar.querySelector('[data-pick-like]');
    send.disabled = !n; send.setAttribute('data-copy', n ? planText(ds) : '');
    like.disabled = !n;
  };
  var start = function (t) {
    t.classList.add('is-picking');
    trs(t).forEach(function (tr) {
      if (tr.querySelector('input.cc-pick')) return;
      var cell = tr.cells[0]; if (!cell) return;
      var d = rowOf(tr), box = document.createElement('input'); box.type = 'checkbox'; box.className = 'cc-pick';
      box.checked = !!(card(t)._picked && card(t)._picked.has(idOf(tr)));
      box.setAttribute('aria-label', 'Pick ' + whereOf(d) + ', ' + fixOf(d));
      cell.insertBefore(box, cell.firstChild);
    });
    barOf(t).hidden = false; sync(t);
  };
  var stop = function (t) {
    t.classList.remove('is-picking'); card(t)._picked = null;
    Array.prototype.forEach.call(t.querySelectorAll('input.cc-pick'), function (b) { b.remove(); });
    var bar = card(t).querySelector(':scope > .cc-pick-bar'); if (bar) bar.remove();
  };
  var tableOf = function (el) { var c = el.closest('.pg-par-card'); return c && c.querySelector('table.cc-issues'); };
  // Pick rows, once over each findings table with an open row: in the row of chips above it when it has one.
  var offer = function () {
    Array.prototype.forEach.call(main.querySelectorAll('table.cc-issues'), function (t) {
      var c = card(t); if (!c || a11y(t)) { var was = c && c.querySelector(':scope > .cc-pick-start'); if (was) was.remove(); return; }
      if (c.querySelector(':scope > .cc-pick-start') || !trs(t).length) return;
      var wrap = document.createElement('div'); wrap.className = 'cc-pick-start';
      wrap.innerHTML = CC.sysButton('button', 'Pick rows', ' data-pick-start aria-pressed="false"', 'cc-btn--l');
      c.insertBefore(wrap, c.firstChild);
    });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pick-start], [data-pick-like], [data-pick-done]');
    if (b) {
      var t = tableOf(b); if (!t || a11y(t)) return;
      if (b.hasAttribute('data-pick-start')) { var on = !t.classList.contains('is-picking'); if (on) start(t); else stop(t); b.setAttribute('aria-pressed', String(on)); return; }
      if (b.hasAttribute('data-pick-done')) { stop(t); var s = card(t).querySelector('[data-pick-start]'); if (s) { s.setAttribute('aria-pressed', 'false'); s.focus(); } return; }
      // Every open row shown in this table that needs a kind of fix already picked. A table drawn again a moment ago
      // has its ticks back first, so what was picked is read from them, never from rows still without one.
      start(t);
      var kinds = new Set(picked(t).map(function (tr) { return fixOf(rowOf(tr)); }));
      trs(t).forEach(function (tr) { var x = tr.querySelector('input.cc-pick'); if (x && shown(tr) && kinds.has(fixOf(rowOf(tr)))) x.checked = true; });
      keep(t); sync(t); return;
    }
    // While picking, a click on a row ticks it rather than opening its panel.
    var tr = e.target.closest && e.target.closest('table.cc-issues.is-picking tbody tr[data-row-detail]');
    if (!tr) return;
    if (!tr.querySelector('input.cc-pick')) start(tr.closest('table'));   // a row drawn again this moment: its tick first
    var box = tr.querySelector('input.cc-pick');
    if (!box) { e.stopPropagation(); e.preventDefault(); return; }   // a row with nothing to fix is not picked, nor opened
    if (e.target !== box && !e.target.closest('a, button')) { e.stopPropagation(); box.checked = !box.checked; }
    else if (e.target === box) e.stopPropagation();
    keep(tr.closest('table')); sync(tr.closest('table'));
  }, true);
  document.addEventListener('keydown', function (e) {
    var tr = e.target.closest && e.target.closest('table.cc-issues.is-picking tbody tr[data-row-detail]');
    if (!tr || e.target !== tr || (e.key !== 'Enter' && e.key !== ' ')) return;
    var box = tr.querySelector('input.cc-pick'); e.stopPropagation(); e.preventDefault();
    if (box) { box.checked = !box.checked; keep(tr.closest('table')); sync(tr.closest('table')); }
  }, true);
  // A table drawn again (a filter, a sort, a row tried) keeps the rows it still has picked.
  var queued = false;
  new MutationObserver(function () { if (queued) return; queued = true; requestAnimationFrame(function () {
    queued = false; offer();
    Array.prototype.forEach.call(main.querySelectorAll('.cc-pick-bar'), function (bar) {
      var t = bar.parentNode.querySelector('table.cc-issues'); if (t && !t.classList.contains('is-picking')) t.classList.add('is-picking');
    });
    Array.prototype.forEach.call(main.querySelectorAll('table.cc-issues.is-picking'), function (t) { if (a11y(t)) stop(t); else start(t); });
  }); }).observe(main, { childList: true, subtree: true });
  offer();
})();
