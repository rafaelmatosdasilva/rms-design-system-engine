  // ── Health: the dashboard ────────────────────────────────────────────────────────────────────────────────────────
  // The states a row can be in that count as an answer (done, kept on purpose, to check, to fix): what the Status page's
  // rows and cards read. A check that did not run is said apart.
  var HEALTH_PART = { done: 1, kept: 1, check: 0.5, todo: 0 };
  // Every row a check owes the component, those that did not run included (not compared, not reached, Figma not read).
  function healthAllRows(c, withA11y) {
    var rows = [];
    try { rows = rows.concat(parityIssueRows(c), motionIssueRows(c), docIssueRows(c)); } catch (e) { /* read on its own page */ }
    if (withA11y) try {
      var tried = c.__a11y;
      rows = rows.concat(a11yIssueRows(c, tried ? tried.items : c.a11y ? a11yStaticItems(c) : [], tried ? tried.live : null), unreadRows(c));
    } catch (e) { /* its accessibility is read on its own page */ }
    return rows.filter(function (r) { return !r.extra && (r.st in HEALTH_PART || r.st === 'skip' || r.unrun); });
  }
  // The rows each area counts, as before; a check that did not run is also said apart, as what was not checked:
  // one still to run counts as to check here, so it never reads as passed.
  var notRun = function (r) { return r.st === 'skip' || !!r.unrun; };
  // Each component's checks that did not run, with why: for whoever asks what Checked leaves out.
  // Every open task's key, for the build to record when each was first found (control-center-bake.mjs).
  window.__ccOpenKeys = function () { var out = []; COMPONENTS.forEach(function (c) { healthAllRows(c, ALL || !!c.__a11y).forEach(function (r) { if (isOpen(r) && r.key) out.push(r.key); }); }); return out; };
  window.__ccNotRun = function () { var o = {}; COMPONENTS.forEach(function (c) { var rows = healthAllRows(c, true).filter(notRun); if (rows.length) o[c.name] = rows.map(function (r) { return [r.area, r.kind, r.st, plainText(r.rel || r.note || '', '').slice(0, 120)]; }); }); return o; };
  function healthRowsOf(all) { return all.filter(function (r) { return r.st in HEALTH_PART; }); }
