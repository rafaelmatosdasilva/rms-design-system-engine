  /* ── Mode engine: the system's mode collections as axes ─────────────────────────────────────────────────────────
     One entry per axis (DATA.modes). An attribute axis sets data-* on <html>, or on one preview when the axis is
     scoped (its CSS nests, as a Figma mode does on a frame); a class axis toggles a class on <html>. The first value
     is the base: choosing it clears the attribute so the :root defaults apply. */
  var AXES = DATA.modes || [];
  // Whether a colour mode is a dark one, by its name, its value or its key: as the build read it (mode-kinds.mjs), so a theme
  // named for a colour is known too, else by its name.
  var modeWord = function (x) { return String(x == null ? '' : x).toLowerCase().replace(/[^a-z0-9]+/g, ''); };
  function modeOf(name) { var w = modeWord(name), hit = null; AXES.forEach(function (a) { if (a.colour) a.values.forEach(function (v) { if (!hit && w && (modeWord(v.label) === w || modeWord(v.key) === w || modeWord(v.value) === w)) hit = v; }); }); return hit; }
  function modeDark(name) { var v = modeOf(name); return v && v.dark != null ? v.dark : /dark|night/i.test(String(name == null ? '' : name)); }
  // Of a token's modes, the one the page shows: the very mode it is in, else the first as light or as dark as the page.
  // -1 when none of them is a colour mode.
  function modeNow(modes) {
    var m = modes || [], ax = AXES.filter(function (a) { return a.colour; })[0], on = ax && SGModes.current(ax);
    var i = on ? m.findIndex(function (x) { return modeOf(x) === on; }) : -1; if (i >= 0) return i;
    var d = m.findIndex(modeDark); if (d < 0) return -1;
    return document.documentElement.getAttribute('data-cc-content') === 'dark' ? d : Math.max(0, m.findIndex(function (x) { return !modeDark(x); }));
  }
