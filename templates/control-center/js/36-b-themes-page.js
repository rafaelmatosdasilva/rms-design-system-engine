// The Themes page: every theme of the system on one page, the system's own first, then the ones its file or its code
// gives (CC.brands) and the ones made here (CC.themes, the theme editor's), as a grid of pictures or as a table. Each
// says which tokens it changes and which products use it, gives its tokens as files, and opens on Visuals drawn in it.
// Its own script, after the theme editor's. A system with no theme but its own has that one here, to start others from.
(function () {
  var CC = window.CC, sec = document.getElementById('themes'), html = document.documentElement; if (!CC || !sec || sec.hasAttribute('data-none')) return;
  var esc = CC.esc, TK = window.CC_TK || {}, VARS = (CC.allVars || []).filter(function (v) { return v.var; });
  // The tokens a theme can set: those, and the ones the CSS reads that the list does not hold (36-theme-editor.js), each at
  // the value the CSS falls back to until something sets it.
  var READS = CC.readVars || [], LISTED = VARS.concat(READS), FALL = {}; READS.forEach(function (v) { if (v.fallback) FALL[v.var] = v.values[0]; });
  var LIST = (CC.brands && CC.brands.list) || [];
  var saved = function () { return CC.themes ? CC.themes.saved() : []; };
  var ONE = CC.brandChoice && CC.brandChoice.one || null;
  // What the system's own theme is called: Standard, unless its themes are colour modes, each with a name of its own.
  var OWN = ONE && (ONE.list.filter(function (x) { return !x.k; })[0] || {}).name || 'Standard';
  // Which of the system's own a theme is drawn over: itself, or the one a theme made here starts from.
  var modeOf = function (t) { var l = saved(), k = t.mode || t.made && t.made.fromKey || '', n = 0; while (/^ts:/.test(k) && n++ < 20) { var u = l.filter(function (x) { return 'ts:' + x.id === k; })[0]; k = u && u.fromKey || ''; } var v = ONE && (ONE.list.filter(function (x) { return x.k === k; })[0] || ONE.list.filter(function (x) { return !x.k; })[0]); return v ? v.value : ''; };
  // key: '' the system's own, a brand's key, 'ts:<id>' one made here.
  var all = function () {
    var nameOf = LIST.length ? CC.brands.nameOf : function () { return OWN; }, order = [];
    // In the order the choice beside the title has them: each brand with its themes, then what is of no brand.
    ((CC.brands && CC.brands.tree && CC.brands.tree.brands) || []).forEach(function (g) { if (g.pick) order.push(g.key); g.themes.forEach(function (t) { order.push(t.key); }); });
    LIST.forEach(function (b) { if (order.indexOf(b.key) < 0) order.push(b.key); });
    // A theme of the system changed here stands in its own place, drawn with its changes (src: the theme as the system has it).
    var here = function (x) { var m = saved().filter(function (t) { return t.of === x.k; })[0]; return m ? Object.assign({}, x, { k: 'ts:' + m.id, made: m, src: x }) : x; };
    // Colour modes that are themes themselves are listed as the menu lists them, the one the page starts from first.
    return (ONE ? ONE.list.filter(function (v) { return !v.off; }).map(function (v) { return v.k ? { k: v.k, name: v.name, brand: '', mode: v.k } : here({ k: '', name: v.name, own: true }); }).sort(function (a, b) { return (b.own ? 1 : 0) - (a.own ? 1 : 0); }) : [here({ k: '', name: nameOf(''), own: true })]).concat(order.map(function (k) { return here({ k: k, name: nameOf(k), brand: k }); }),
      saved().filter(function (t) { return t.of == null; }).map(function (t) { return { k: 'ts:' + t.id, name: t.name, brand: t.base || '', made: t, from: t.from && (t.from !== 'Standard' || t.fromKey) ? t.from : nameOf(t.base || '') }; }));
  };

  // What every token is in a theme, in each mode: read from the page's own CSS on a hidden element, with the theme put on
  // the page for the one reading and taken off before anything is drawn.
  var AXIS = (CC.axes || []).filter(function (a) { return a.colour && a.attr && !a.classes; })[0] || null;
  var MODES = AXIS ? (AXIS.values || []).filter(function (v) { return v.value && /^(light|dark)$/i.test(v.label); }).map(function (v) { return { key: String(v.label).toLowerCase(), label: v.label, value: v.value }; }).sort(function (x, y) { return x.key < y.key ? 1 : -1; }) : [];   // light, then dark
  if (!MODES.length) MODES = [{ key: 'all', label: 'Value', value: null }];
  var VAL = {}, FACE = CC.tokens && CC.tokens.typeFamily && CC.tokens.typeFamily.var;
  var as = function (t, fn) {
    var b = html.getAttribute('data-brand'), m = html.getAttribute('data-ts-theme'), put = function (a, v) { if (v) html.setAttribute(a, v); else html.removeAttribute(a); };
    var ax = ONE && ONE.axis, all = ax ? ax.values.map(function (v) { return v.value; }).filter(Boolean) : [], had = !ax ? null : ax.classes ? all.filter(function (v) { return html.classList.contains(v); }) : html.getAttribute(ax.attr);
    var wear = function (v) { if (!ax) return; if (!ax.classes) return put(ax.attr, v); all.forEach(function (c) { html.classList.remove(c); }); [].concat(v || []).forEach(function (c) { html.classList.add(c); }); };
    put('data-brand', t.brand); put('data-ts-theme', t.made && t.made.id); wear(modeOf(t));
    try { return fn(); } finally { put('data-brand', b); put('data-ts-theme', m); wear(had); }
  };
  var read = function (t) {
    if (VAL[t.k]) return VAL[t.k];
    var names = LISTED.map(function (v) { return v.var; }).concat(FACE ? [FACE] : []), out = {};
    as(t, function () {
      MODES.forEach(function (m) {
        var el = document.createElement('span'); el.hidden = true; if (AXIS && m.value) el.setAttribute(AXIS.attr, m.value);
        sec.appendChild(el); var cs = getComputedStyle(el), o = out[m.key] = {};
        names.forEach(function (n) { o[n] = cs.getPropertyValue(n).trim() || FALL[n] || ''; }); el.remove();
      });
    });
    return (VAL[t.k] = out);
  };
  var modeNow = function () { var s = html.getAttribute('data-cc-scheme') || 'light'; return MODES.some(function (m) { return m.key === s; }) ? s : MODES[0].key; };
  // What was changed here of a theme the system has: the tokens it sets to something the system does not say yet, each in the
  // modes where it does. One the code says too by now is no change, so the list empties by itself.
  var pending = function (t) {
    if (!t.src) return [];
    var a = read(t.src), b = read(t), sets = t.made.sets || {};
    return LISTED.map(function (v) { return { v: v, on: MODES.filter(function (m) { var s = sets[m.key === 'dark' ? 'dark' : 'light'] || {}; return s[v.var] != null && a[m.key][v.var] !== b[m.key][v.var]; }) }; }).filter(function (x) { return x.on.length; });
  };
  var many = function (n) { return n + (n === 1 ? ' change' : ' changes'); };
  var changes = function (t) { if (t.own) return []; var a = read({ k: '', brand: '' }), b = read(t); return LISTED.filter(function (v) { return MODES.some(function (m) { return a[m.key][v.var] !== b[m.key][v.var]; }); }); };

  // What a picture is made of, found by what each token is named for, in any system. A part the system has no token for is
  // left out or drawn without it: no line, no shadow and no corner is made up.
  var find = function () { for (var i = 0; i < arguments.length; i++) { var re = arguments[i], hit = VARS.filter(function (v) { return re.test(v.figma); }).sort(function (a, b) { return a.figma.length - b.figma.length; })[0]; if (hit) return hit.var; } return null; };
  var cv = document.createElement('canvas'); cv.width = cv.height = 1; var ctx = cv.getContext('2d', { willReadFrequently: true });
  var rgba = function (c) { if (!c || !CSS.supports('color', c)) return null; ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return Array.prototype.slice.call(ctx.getImageData(0, 0, 1, 1).data); };
  var lum = function (c) { var l = c.slice(0, 3).map(function (x) { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  var ratio = function (a, b) { a = lum(a); b = lum(b); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  // The colour Visuals shows large, where the themes tell themselves apart by it. One they all share says nothing of any of
  // them, so a theme is then known by the button's fill or the accent, as below.
  var shownMain = function () { var v = window.CC_TK && window.CC_TK.main && window.CC_TK.main(), k = MODES[0].key, l = v ? all() : [], own = v && read({ k: '', brand: '' })[k][v]; return v && (l.length < 2 || l.some(function (t) { return read(t)[k][v] !== own; })) ? v : null; };
  // The ground a theme's page stands on, where some themes are dark and others light: the plainest name it goes by, never a
  // component's. Elsewhere the picture keeps the letters' own colour behind them, as it says nothing of any theme.
  var shownGround = function () {
    var l = all(), k = modeNow(), hit = l.length < 2 ? null : VARS.filter(function (v) { return /(^|[-_/ ])(background|bg|surface|canvas)([-_/ ](default|base|primary|page|app|body))?$/i.test(v.figma) && !/invers|button|input|field|form|card|modal|dialog|tooltip|popover|menu|badge|banner|header|footer/i.test(v.figma); }).sort(function (a, b) { return a.figma.length - b.figma.length; })[0];
    var c = hit ? l.map(function (t) { return rgba(read(t)[k][hit.var]); }) : [], dark = c.filter(function (x) { return x && lum(x) < 0.179; }).length;
    return dark && dark < c.length && c.every(function (x) { return x && x[3] === 255; }) ? hit.var : null;
  };
  var ROLE = null, roles = function () {
    if (ROLE) return ROLE;
    var steps = {}; VARS.forEach(function (v) { var m = /^(.*?)[-_/ ]?(\d+)$/.exec(v.figma); if (m && rgba((v.values || [])[0])) (steps[m[1]] = steps[m[1]] || []).push(v.var); });
    var own = read({ k: '', brand: '' })[MODES[0].key], grey = function (l) { return l.reduce(function (s, n) { var c = rgba(own[n]); return s + (c ? Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) : 255); }, 0) / l.length; };
    var ramp = Object.keys(steps).filter(function (k) { return steps[k].length >= 4; }).map(function (k) { return steps[k]; }).sort(function (a, b) { return grey(a) - grey(b) || b.length - a.length; })[0] || [];
    var rad = function (re) { var l = VARS.filter(function (v) { return /radi(us|i)|corner/i.test(v.figma) && re.test(v.figma); }).sort(function (a, b) { return a.figma.length - b.figma.length; })[0]; return l ? l.var : null; };
    var sh = find(/(modal|dialog|card|popover)[^/]*\/shadow\/blur$/i, /shadow(\/|-)blur$/i), at = sh && VARS.filter(function (v) { return v.var === sh; })[0].figma.replace(/blur$/i, ''), part = function (re) { var v = at && VARS.filter(function (x) { return x.figma.indexOf(at) === 0 && re.test(x.figma.slice(at.length)); })[0]; return v ? v.var : null; };
    return (ROLE = {
      page: shownGround(),
      main: shownMain() || find(/button-?primary\/(background|bg|fill)(\/default)?(\/colou?r)?$/i, /primary\/(background|bg|fill)/i, /^(?!.*(text|ink|icon|label|border|line|content|foreground|surface)).*(^|\/)primary(-?hue)?(\/default)?(\/colou?r)?$/i,
        // A button's own colour named for it whole (button-primary), with no part of it said.
        /(^|\/)(button|btn)-primary(\/default)?(\/colou?r)?$/i,
        // A system with one button and no primary one: its button's fill, then its accent. A text called primary comes last.
        /(^|\/)button\/(background|bg|fill)(\/default)?(\/colou?r)?$/i, /(^|\/)(accent|brand)(-?hue)?(\/default)?(\/colou?r)?$/i, /primary/i),
      on: find(/button-?primary\/(icon-?text|text|label|content|foreground)(\/default)?(\/colou?r)?$/i, /(^|[^a-z])on-?primary/i, /(^|[^a-z])on-?colou?r(\/default)?$/i),   // a word of its own: "icon-primary" ends in it too
      second: find(/(^|\/)secondary-?hue/i, /(content|brand|action|accent)\/secondary(\/default)?(\/colou?r)?$/i, /(^|\/)secondary(\/default)?(\/colou?r)?$/i, /(^|\/)(button|btn)-secondary(\/default)?(\/colou?r)?$/i),
      ramp: ramp, good: find(/background\/(positive|success)(\/colou?r)?$/i, /(^|\/)(positive|success)(\/|$)/i), bad: find(/background\/(negative|error|danger)(\/colou?r)?$/i, /(^|\/)(negative|error|danger)(\/|$)/i),
      field: find(/(^|\/)(input|text-?field)[^/]*\/border(\/default)?(\/colou?r)?$/i), edge: find(/(^|\/)(card|modal)\/border(\/default)?(\/colou?r)?$/i), ground: find(/(^|\/)modal\/(background|surface)(\/default)?(\/colou?r)?$/i),
      rBtn: rad(/button/i) || rad(/control/i), rCard: rad(/card/i) || rad(/surface|container/i), rBox: rad(/modal|dialog/i) || rad(/card/i),
      x: part(/^x$/i), y: part(/^y$/i), blur: sh, spread: part(/^spread$/i), shade: part(/^(display|show)$/i)
    });
  };
  // A theme's picture: its main colour as the ground, its second colour and its neutrals as cards fanned out behind one
  // that holds its letters, a chosen segment, a field and its yes and no, each with the corners the theme gives it. Drawn
  // in the control center's own mode. Every length is of the picture's own width, so it is the same picture at any size.
  var picture = function (t) {
    var R = roles(), v = read(t)[modeNow()], val = function (n) { return n ? v[n] : ''; }, len = function (n) { return /^[\d.]+(px|rem|em|%)?$/.test(val(n)) ? (/^[\d.]+$/.test(val(n)) ? val(n) + 'px' : val(n)) : '0px'; };
    var main = val(R.main) || '#1c1c1e', mc = rgba(main) || [28, 28, 30, 255], on = val(R.on), oc = rgba(on);
    if (!oc || ratio(mc, oc) < 3) on = lum(mc) > 0.179 ? '#000' : '#fff';   // letters that read on it, whatever the token is made for
    // On a theme's own ground its main colour is kept where it can be seen, else black or white is.
    var sheet = val(R.page) || on, sc = rgba(sheet), ink = !R.page || ratio(mc, sc) >= 3 ? main : lum(sc) > 0.179 ? '#000' : '#fff';
    var second = val(R.second) || on, n = R.ramp.length, grey = function (f) { return n ? v[R.ramp[Math.round(f * (n - 1))]] : 'color-mix(in srgb, ' + on + ' ' + Math.round(f * 100) + '%, ' + main + ')'; };
    var a = rgba(val(R.ground)), off = R.shade && /^(false|0|none)$/i.test(val(R.shade));
    var vars = { main: main, on: on, sheet: sheet, ink: ink, 'ink-on': ink === main ? on : sheet, face: (FACE ? val(FACE) + ', ' : '') + 'system-ui, sans-serif', good: val(R.good) || main, bad: val(R.bad) || 'color-mix(in srgb, ' + main + ' 16%, transparent)', 'r-btn': len(R.rBtn), 'r-card': len(R.rCard), 'r-box': len(R.rBox),
      see: (a && a[3] < 255 ? Math.round(a[3] / 2.55) : 100) + '%', shadow: R.blur && !off && parseFloat(val(R.blur)) ? [len(R.x), len(R.y), 'calc(' + len(R.blur) + ' * 1.5)', len(R.spread), 'rgb(0 0 0 / .42)'].join(' ') : 'none', field: val(R.field) || 'transparent', edge: val(R.edge) || 'transparent' };
    var pairs = [[second, grey(0.55)], [grey(0.65), second], [grey(0.4), grey(0.8)]];
    var card = function (c, k, side) { return '<i class="cc-th-card" style="--c:' + esc(c) + ';--k:' + (k + 1) + ';--s:' + side + '"></i>'; };
    return '<span class="cc-th-pic" style="' + Object.keys(vars).map(function (x) { return '--th-' + x + ':' + esc(vars[x]); }).join(';') + '">' + pairs.map(function (p, k) { return card(p[0], k, -1) + card(p[1], k, 1); }).reverse().join('') +
      '<span class="cc-th-card is-first"><b>Aa</b><span class="cc-th-blocks"><i></i><i></i></span><span class="cc-th-seg"><i></i><i></i><i></i></span>' + (R.field ? '<span class="cc-th-field"></span>' : '') + '<span class="cc-th-acts"><i></i><i></i></span></span></span>';
  };

  var MORE = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="3.5" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="12.5" cy="8" r="1.25"/></svg>';
  var PRODUCTS = CC.products || [], usedIn = function (t) { var k = t.src ? t.src.k : t.k; return t.made && !t.src ? [] : PRODUCTS.filter(function (p) { return p.usesTheme && (p.usesTheme.keys || []).indexOf(k) >= 0; }); }, KNOWN = PRODUCTS.some(function (p) { return p.usesTheme; });
  var pill = function (words, attrs) { return '<button type="button" class="cc-btn cc-btn--s cc-btn--table"' + attrs + '><span class="cc-link-words">' + esc(words) + '</span>' + CC.linkGo + '</button>'; };
  var changed = function (t, i) { var n = changes(t).length; return t.own ? '<span class="pg-dim">' + (TOPS.length > 1 ? 'The others compare to it' : 'Every theme starts here') + '</span>' : !n ? '<span class="pg-dim">None</span>' : pill(n + ' of ' + LISTED.length, ' data-th-changes="' + i + '" aria-haspopup="dialog" aria-label="' + esc('See the ' + n + ' tokens ' + t.name + ' changes') + '"'); };
  var home = function (t) { return t.made && !t.src ? 'Control center' : t.own ? (CC.noFigma ? 'Code' : 'Figma · Code') : CC.brands && CC.brands.file ? 'Figma' : 'Code'; };
  // One of the system's own that is a mode of its colours (the theme menu's one list): the same colour, as the token says it there.
  CC.modeColour = function (label) { var v = VARS.filter(function (x) { return x.var === roles().main; })[0], at = v ? (v.modes || []).indexOf(label) : -1, c = at < 0 ? null : (v.values || [])[at]; return c && rgba(c) ? c : null; };
  CC.themeColour = function (k) { var t = all().filter(function (x) { return x.k === k; })[0], c = t && read(t)[modeNow()][roles().main]; return c || null; };
  if (CC.brandChoice) CC.brandChoice.sync();   // the choice beside the title shows the colour of the theme it is on
  var swatch = function (t) { var c = read(t)[modeNow()][roles().main]; return c ? '<span class="cc-token-swatch" style="background:' + esc(c) + '"></span> ' : ''; };

  // The table is the same tree as the theme menu's (34-b-the-theme-menu.js): a theme under the one it extends, at any depth,
  // the same step in, the same arrow and the same branches folded as it opens. FOLDS: what a person folded or opened here.
  // TOPS: the ones that extend none. The system's own alone, or every one of its themes where they stand side by side.
  var UP = {}, KIDS = {}, TOPS = [], FOLDS = {}, keyOf = function (t) { return t.src ? t.src.k : t.k; };
  var plant = function () {
    var tree = CC.brandChoice && CC.brandChoice.tree && CC.brandChoice.tree(), at = {}; UP = {}; KIDS = {}; TOPS = []; THEMES.forEach(function (t) { at[keyOf(t)] = t; });
    THEMES.forEach(function (t) { var k = keyOf(t); if (t.own || isMode(t)) { UP[k] = null; TOPS.push(k); return; } UP[k] = ((tree ? tree.above(k) : []).filter(function (x) { return at[x]; })[0]) || ''; (KIDS[UP[k]] = KIDS[UP[k]] || []).push(k); });   // the nearest one over it that is a theme: a brand with no values of its own is no row
    THEMES.forEach(function (t) { var k = keyOf(t); if (KIDS[k] && !(k in FOLDS)) FOLDS[k] = !!tree && tree.shutFirst(k); });
    var out = [], put = function (k) { out.push(at[k]); (KIDS[k] || []).forEach(put); }; TOPS.forEach(put); return out;
  };
  var above = function (k) { var l = []; for (k = UP[k]; k != null; k = UP[k]) l.push(k); return l; };
  var rowKey = function (tr) { return keyOf(THEMES[+tr.getAttribute('data-th-row')]); };
  // Sorted, a theme stays under the one it extends, and only those that extend the same one change places.
  var regroup = function (rows) { var kids = {}, tops = [], out = []; rows.forEach(function (tr) { var k = rowKey(tr); if (UP[k] == null) tops.push(tr); else (kids[UP[k]] = kids[UP[k]] || []).push(tr); }); var put = function (tr) { out.push(tr); (kids[rowKey(tr)] || []).forEach(put); }; tops.forEach(put); out.forEach(function (tr, i) { rows[i] = tr; }); };
  // What is in view: a folded theme's own put away (never hidden, which is the filter's and takes its picture too), and with
  // a filter on, everything a match extends shown over it, every branch open. Then each row's lines, to the last one shown.
  var shape = function () {
    var rows = Array.prototype.slice.call(box.querySelectorAll('[data-th-row]')), sifted = rows.some(function (tr) { return tr.hidden; }), way = {}, seen = {};
    rows.forEach(function (tr) { if (!tr.hidden) above(rowKey(tr)).forEach(function (k) { way[k] = true; }); });
    rows.forEach(function (tr) {
      var k = rowKey(tr), t = tr.querySelector('[data-tog]'), shut = !sifted && FOLDS[k];
      tr.classList.toggle('is-way', tr.hidden && !!way[k]); tr.classList.toggle('is-folded', !sifted && above(k).some(function (x) { return FOLDS[x]; }));
      if (t) { t.setAttribute('aria-expanded', shut ? 'false' : 'true'); if (sifted) t.setAttribute('aria-disabled', 'true'); else t.removeAttribute('aria-disabled'); }
    });
    var on = rows.filter(function (tr) { return (!tr.hidden || tr.classList.contains('is-way')) && !tr.classList.contains('is-folded'); }).map(function (tr) { return { tr: tr, k: rowKey(tr) }; });
    on.forEach(function (x, at) {
      var more = function (k) { return on.some(function (y, i) { return i > at && UP[y.k] === k; }); }, path = [x.k].concat(above(x.k)).reverse(), d = path.length - 1, line = function (l, cls) { return '<i class="cc-th-line' + cls + '" style="--tm-l:' + l + '"></i>'; };
      var inBox = x.tr.querySelector('.cc-th-lines'), lines = path.slice(1).map(function (k, i) { var goes = more(path[i]); return (goes ? line(i, '') : '') + (i === d - 1 ? line(i, ' is-elbow' + (KIDS[x.k] ? '' : ' is-leaf')) : ''); }).join('') + (KIDS[x.k] && more(x.k) ? line(d, ' is-start') : '');
      // Its own line starts at its colour, while something of its branch goes on past its foot. The last of a group closes it:
      // its line starts where that group's branch is, just past the ones that go on, and the last of all has the whole width.
      var runs = path.slice(1).map(function (k, l) { return more(path[l]) ? l : -1; }), deep = Math.max.apply(null, [-1].concat(runs)), own = KIDS[x.k] && more(x.k) || d && runs[d - 1] >= 0, to = own ? d : deep, name = x.tr.querySelector('.cc-th-in');
      x.tr.classList.toggle('is-joined', own || deep >= 0); name.style.setProperty('--th-l', to); x.tr._shuts = d && runs[d - 1] >= 0 ? null : deep < 0 ? '0px' : 'calc(var(--th-pad) + ' + deep + ' * var(--tm-step))';   // where it starts once its own branch is folded, when that is further out
      if (inBox._html !== lines) { inBox._html = lines; inBox.innerHTML = lines; }   // written only when it changes: a table's rows drawn again are sorted again
    });
  };
  // A branch opens and closes as the theme menu's does, the same move and time (--tm-move): what extends it is uncovered or
  // covered from its foot as it fades, and every row under it moves with that edge. Pressed again on its way, it turns back.
  // Only time runs on the table (a property that draws nothing): an opacity there would put it all on a layer of its own.
  // And what falls below it is clipped, never hidden: a box that scrolls would take the header that sticks to the page.
  var SLIDE = null;
  var slide = function (k, shut) {
    var table = box.querySelector('.cc-th-table'), was = SLIDE, from = was && was.k === k ? was.now() : shut ? 1 : 0;
    if (was) was.stop(was.k !== k);
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!shut || still) { FOLDS[k] = shut; shape(); if (still) return; }
    var rows = Array.prototype.filter.call(table.querySelectorAll('[data-th-row]'), function (tr) { return tr.offsetHeight; }), kids = rows.filter(function (tr) { return above(rowKey(tr)).indexOf(k) >= 0; });
    if (!kids.length) { FOLDS[k] = shut; shape(); return; }
    var after = rows.slice(rows.indexOf(kids[kids.length - 1]) + 1), y = 0, at = kids.map(function (tr) { var h = tr.getBoundingClientRect().height; y += h; return [y, h]; }), wrap = table.parentElement, now = from;
    rows.forEach(function (tr) { if (rowKey(tr) === k) tr.querySelector('[data-tog]').setAttribute('aria-expanded', shut ? 'false' : 'true'); });
    var move = (getComputedStyle(table).getPropertyValue('--tm-move').trim().match(/^([\d.]+)s (.+)$/) || [0, 0.26, 'ease']), run = table.animate([{ '--cc-at': 0 }, { '--cc-at': 1 }], { duration: move[1] * 1000, easing: move[2] }), done = false;
    var top = rows.filter(function (tr) { return rowKey(tr) === k; })[0], ends = top._shuts != null;   // shut, its own line starts further out: that part comes and goes with the branch
    if (ends) top.style.setProperty('--th-left', top._shuts);
    var paint = function () {
      if (ends) top.style.setProperty('--th-at', now);
      kids.forEach(function (tr, i) { tr.style.opacity = now; tr.style.clipPath = 'inset(0 0 ' + Math.max(0, Math.min(at[i][1], at[i][0] - y * now)) + 'px 0)'; });
      after.forEach(function (tr) { tr.style.transform = 'translateY(' + y * (now - 1) + 'px)'; }); table.style.marginBottom = y * (now - 1) + 'px';
    };
    var stop = function (put) {
      if (done) return; done = true; SLIDE = null; run.cancel(); top.style.removeProperty('--th-at'); top.style.removeProperty('--th-left'); wrap.style.overflowY = table.style.marginBottom = '';
      kids.concat(after).forEach(function (tr) { tr.style.opacity = tr.style.clipPath = tr.style.transform = ''; });
      if (put) { FOLDS[k] = shut; shape(); }
    };
    var step = function () { if (done) return; var p = run.effect.getComputedTiming().progress; if (p == null) return stop(true); now = from + ((shut ? 0 : 1) - from) * p; paint(); requestAnimationFrame(step); };
    SLIDE = { k: k, now: function () { return now; }, stop: stop }; wrap.style.overflowY = getComputedStyle(wrap).overflowY === 'visible' ? 'clip' : 'hidden'; run.onfinish = function () { stop(true); }; paint(); step();
  };
  var THEMES = [], box = null;
  var draw = function () {
    THEMES = all(); VAL = {}; ROLE = null; THEMES = plant();
    var done = THEMES.filter(function (t) { return t.src && !pending(t).length; })[0]; if (done) return CC.themes.settle(done.made.id);   // drawn again without it
    if (!box) { box = document.createElement('div'); box.className = 'cc-th'; sec.appendChild(box); }
    Array.prototype.forEach.call(sec.querySelectorAll(':scope > .cc-todo-head'), function (x) { x.remove(); });
    var nested = THEMES.length > 1, some = function (t) { return t.src ? '<span class="pg-dim cc-th-n">' + many(pending(t).length) + '</span>' : ''; };
    var acts = function (i) { return '<span class="cc-th-more" data-th-more="' + i + '"></span>'; };
    box.innerHTML = '<div class="pg-par-card cc-th-tablecard"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-th-table"><thead><tr><th data-sort-default>Theme</th><th>Changed tokens</th><th>Exists in</th>' + (KNOWN ? '<th>Products</th>' : '') + '<th class="cc-row-go"><span class="cc-hidden-text">Actions</span></th></tr></thead><tbody>' +
      THEMES.map(function (t, i) { var k = keyOf(t), up = UP[k] != null && THEMES.filter(function (x) { return keyOf(x) === UP[k]; })[0]; return '<tr class="cc-row-open" tabindex="0" data-th-row="' + i + '" data-in="' + esc(CC.brandKey(t.brand)) + '"><td data-sort-value="' + (t.own ? '0 ' : '1 ') + esc(t.name) + '">' + (nested ? '<span class="cc-th-in" style="--tm-d:' + above(k).length + '"><span class="cc-th-lines" aria-hidden="true"></span>' + (KIDS[k] ? '<button type="button" class="cc-th-fold" data-tog="' + esc(k) + '" aria-expanded="true" aria-label="Themes that extend ' + esc(t.name) + '" title="Themes that extend ' + esc(t.name) + '"><span class="cc-tm-tog cc-btn cc-btn--icon" data-tog-mark>' + CC.foldMark + '</span></button>' : '<span class="cc-tm-tog"></span>') : '<span>') + '<span><strong>' + swatch(t) + esc(t.name) + '</strong>' + (t.src ? ' ' + some(t) : t.from && !(up && up.name === t.from) ? ' <span class="pg-dim">from ' + esc(t.from) + '</span>' : '') + '</span></span></td><td>' + changed(t, i) + '</td><td>' + esc(home(t)) + '</td>' +
        (KNOWN ? '<td>' + (usedIn(t).length ? '<span class="cc-il-codes">' + usedIn(t).map(function (p) { return pill(p.name, ' data-th-product="' + esc(p.key) + '" aria-haspopup="dialog"'); }).join('') + '</span>' : '<span class="pg-dim">None</span>') + '</td>' : '') + '<td class="cc-row-go"><span class="cc-cell-acts">' + acts(i) + CC.rowMark() + '</span></td></tr>'; }).join('') + '</tbody></table></div></div>' +
      CC.cgridHTML(THEMES.map(function (t, i) { return CC.cgridItemHTML({ box: true, href: '#identity', cls: 'cc-th-tile', attrs: ' data-th-card="' + i + '" data-name="' + esc(t.name.toLowerCase()) + '"', stageCls: 'cc-th-stage', stageAttrs: ' aria-hidden="true"', stage: picture(t), name: esc(t.name), after: some(t) + acts(i) }); }), 'cc-card-grid cc-th-grid');
    Array.prototype.forEach.call(box.querySelectorAll('[data-th-more]'), function (at) {
      var t = THEMES[+at.getAttribute('data-th-more')], where = at.closest('tr') ? 'row' : 'card';
      var end = where === 'card' && at.closest('.cc-cgrid-item').querySelector('.cc-cgrid-name .cc-cell-acts'), n = end && at.closest('.cc-cgrid-item').querySelector(':scope > .cc-th-n'); if (end) end.prepend(at); if (n) end.prepend(n);   // beside the arrow, at the name's end
      at.replaceWith(CC.menuButton({ id: 'cc-th-' + where + '-' + at.getAttribute('data-th-more'), over: true, aria: 'More for ' + t.name, head: ['Theme', t.name], lead: MORE, btnCls: 'cc-btn--icon', cls: 'cc-th-more', menuCls: 'cc-th-menu', items: function () { return items(t); }, onChoose: function (k, btn) { act(t, k, btn); } }));
    });
    CC.pageBar(sec, { said: 'themes', list: CC.brandFilter(THEMES.map(function (t) { return [t.brand || '']; }), 'data-in') });
    CC.gridOrTable(sec, { table: box.querySelector('.cc-th-table'), tableCard: box.querySelector('.cc-th-tablecard'), grid: box.querySelector('.cc-th-grid'), row: 'data-th-row', card: 'data-th-card' });
    if (nested) { var table = box.querySelector('.cc-th-table'); table._tree = regroup; shape(); new MutationObserver(function (l) { if (l.some(function (m) { return m.type === 'childList' ? m.target.tagName === 'TBODY' : m.target.matches('[data-th-row]'); })) shape(); }).observe(table.tBodies[0], { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); }
    addNew();
    if (CC.brandChoice && CC.brandChoice.fonts) THEMES.forEach(function (t) { if (t.brand) CC.brandChoice.fonts(t.brand); });   // each picture in its theme's own letters
  };

  // What can be done with a theme: one made here is edited, renamed and deleted, any of them starts another, and each
  // gives its tokens as files, in the formats the Tokens page gives. With the editor off, the files alone.
  var IC = function (d) { return '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var ICONS = { changes: IC('<path d="M8 2.5v6M5 5.5h6M5 12.5h6"/>'), edit: IC('<path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z"/><path d="M9 4l3 3"/>'), rename: IC('<path d="M5.5 3h5M8 3v10M5.5 13h5"/><path d="M3.5 5.5h-1v5h1M12.5 5.5h1v5h-1"/>'), like: IC('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>'), remove: IC('<path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.5a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9L12 4.5"/>'), files: IC('<path d="M8 2.5v7.5m0 0L5 7m3 3 3-3M2.5 13.5h11"/>') };
  // A theme that is one of the system's colour modes is in every file of the system's own already, beside the others, and the
  // editor starts from the first: so the others give their files, and are not edited here.
  var isMode = function (t) { return !!t.mode && !t.own && !t.made; };
  // The theme as the system's own files know it: one of the system's by its key, or what one made here sets.
  var fileAsk = function (t) { return t.made ? CC.themes.asks(t.made) : { key: isMode(t) ? '' : t.k }; };
  var items = function (t) {
    // One of the system's modes starts others, and gives the system's own files, which hold every mode of them.
    if (isMode(t)) return (CC.themes ? [{ key: '-like', label: 'New theme from this', icon: ICONS.like }] : []).concat((TK.exports ? TK.exports.items(null, fileAsk(t)) : []).map(function (x) { return CC.themes ? Object.assign({}, x, { fold: { name: 'Download tokens', icon: ICONS.files } }) : x; }));
    var files = TK.exports ? TK.exports.items(t.own ? null : t.name, fileAsk(t)) : []; if (!CC.themes) return files;
    return (t.src ? [{ key: '-edit', label: 'Edit', icon: ICONS.edit }, { key: '-changes', label: 'See changes', icon: ICONS.changes }] : t.made ? [{ key: '-edit', label: 'Edit', icon: ICONS.edit }, { key: '-rename', label: 'Rename', icon: ICONS.rename }] : [{ key: '-edit', label: 'Edit', icon: ICONS.edit }]).concat([{ key: '-like', label: 'New theme from this', icon: ICONS.like }],
      files.map(function (x) { return Object.assign({}, x, { fold: { name: 'Download tokens', icon: ICONS.files } }); }), t.src ? [{ key: '-discard', label: 'Discard changes', icon: ICONS.remove, tone: 'danger' }] : t.made ? [{ key: '-remove', label: 'Delete', icon: ICONS.remove, tone: 'danger' }] : []);
  };
  var act = function (t, k, from) {
    if (k === '-edit') return t.made && !t.src ? CC.themes.edit(t.made.id, from) : CC.themes.change({ key: t.src ? t.src.k : t.k, name: t.name }, from);
    if (k === '-changes') return seeChanges(t, from);
    if (k === '-discard') return discard(t, from);
    if (k === '-like') return like(t, from);
    if (k === '-rename') return rename(t, from);
    if (k === '-remove') return remove(t, from);
    TK.exports.save(k, t.own || isMode(t) ? null : t.name, function (fn) { return as(t, fn); }, fileAsk(t));
  };
  var like = function (t, from) { CC.themes.like({ name: t.name, key: t.k, base: t.brand, brief: t.made && t.made.brief, css: t.made && t.made.css }, from); };
  // The themes one can start from, for the editor's own list of them (a theme read from a file).
  CC.themeList = function () { return THEMES.map(function (t) { return { name: t.name, key: t.k, base: t.brand, made: !!t.made, brief: t.made && t.made.brief, css: t.made && t.made.css }; }); };
  var focusOn = function (k) { setTimeout(function () { focusNow(k); }, 60); };   // once the list has been put in order
  var focusNow = function (k) { var i = THEMES.map(function (t) { return t.k; }).indexOf(k), b = i >= 0 && Array.prototype.filter.call(box.querySelectorAll('#cc-th-card-' + i + ', #cc-th-row-' + i), function (m) { return m.parentElement.offsetParent; })[0]; if (b) b.parentElement.querySelector('[data-menu-open]').focus(); };
  var rename = function (t, from) {
    CC.ask({ top: picture(t), icon: ICONS.rename, title: 'Rename ' + t.name, yes: 'Rename', body: '<div class="cc-add-field cc-th-name"><label class="cc-add-label" for="cc-th-name">Name</label><input type="text" class="cc-input" id="cc-th-name" maxlength="60" autocomplete="off" value="' + esc(t.name) + '" aria-describedby="cc-th-name-say"><p class="cc-add-say" id="cc-th-name-say"></p></div>',
      ready: function (d) { var f = d.querySelector('input'), ok = !!f.value.trim(), say = d.querySelector('.cc-add-say'); f.setAttribute('aria-invalid', String(!ok)); say.classList.toggle('cc-add-say--error', !ok); say.textContent = ok ? '' : 'Give the theme a name.'; if (!ok) f.focus(); return ok; },
      then: function (d) { CC.themes.rename(t.made.id, d.querySelector('input').value.trim()); focusOn(t.k); } }, from);
  };
  // The changes beside what the system says, and the patch that puts them into its code: a person applies it, never the page.
  var seeChanges = function (t, from) {
    var l = pending(t), f = fileFor(t, l), a = read(t.src), b = read(t), figma = home(t) === 'Figma';
    CC.ask({ top: picture(t), icon: ICONS.files, title: many(l.length) + ' to ' + t.name, text: 'What you changed here and the system does not say yet. ' + (f.patch ? 'Download the patch and give it to a developer.' : 'Download the values as CSS and give them to whoever keeps the theme.'),
      body: '<ul class="cc-th-changes">' + l.map(function (x) { return changeRow(x.v, x.on, a, b); }).join('') + '</ul><p class="cc-dialog-text">' + (l.length === 1 ? 'It clears' : 'They clear') + ' by ' + (l.length === 1 ? 'itself' : 'themselves') + ' when ' + (figma ? 'Figma' : 'the code') + ' has ' + (l.length === 1 ? 'the change' : 'them') + ' and the control center is built again.</p>',
      yes: f.patch ? 'Download patch' : 'Download CSS', then: function () { CC.saveFile(f.name, 'text/plain', f.text); if (from && from.isConnected) from.focus(); } }, from);
  };
  // The file the changes go in: a patch of the theme's own stylesheet, or the values alone where the page has none to patch.
  var fileFor = function (t, l) {
    var sheets = CC.themes.sheets[t.src.k], sets = t.made.sets || {}, slug = t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), a = read(t.src), ch = {}, css = {};
    var said = function (m, v) { return (sets[m.key === 'dark' ? 'dark' : 'light'] || {})[v.var]; };
    l.forEach(function (x) { x.on.forEach(function (m) { (css[m.key] = css[m.key] || {})[x.v.var] = said(m, x.v); }); });
    var out = Object.keys(css).map(function (k) { var m = MODES.filter(function (y) { return y.key === k; })[0]; return (k === 'dark' && AXIS ? '[' + AXIS.attr + '="' + m.value + '"]' : ':root') + ' {\n' + Object.keys(css[k]).map(function (n) { return '  ' + n + ': ' + css[k][n] + ';\n'; }).join('') + '}\n'; }).join('');
    if (sheets && sheets.length && window.CC_THEME_PATCH) {
      var names = Object.keys(sheets[0].modes), base = names.filter(function (n) { return sheets[0].modes[n].sel === ':root'; })[0] || names[0], modeOf = function (k) { return names.filter(function (n) { return n.toLowerCase() === k; })[0] || (k === 'dark' ? null : base); }, sure = true;
      Object.keys(css).forEach(function (k) { var n = modeOf(k); if (!n) { sure = false; return; } ch[n] = Object.assign(ch[n] || {}, css[k]); });
      // A value changed in the base mode alone is what every other mode falls back to: one that says nothing of its own is given what it had.
      if (sure && ch[base]) MODES.forEach(function (m) {
        var n = modeOf(m.key); if (!n || n === base) return;
        Object.keys(ch[base]).forEach(function (v) { if ((ch[n] || {})[v] == null && !sheets.some(function (s) { return s.modes[n] && s.modes[n].at[v] != null; })) (ch[n] = ch[n] || {})[v] = a[m.key][v]; });
      });
      var made = sure && window.CC_THEME_PATCH(sheets, ch); if (made && made.patch && !made.left.length) return { patch: true, name: slug + '.patch', text: made.patch };
    }
    return { patch: false, name: slug + '-changes.css', text: out };
  };
  var discard = function (t, from) { CC.ask({ top: picture(t), icon: ICONS.remove, title: 'Discard the changes to ' + t.name + '?', text: 'The theme goes back to what the system says.', yes: 'Discard changes', danger: true, then: function () {
    var at = CC.themes.saved().map(function (x) { return x.id; }).indexOf(t.made.id), kept = CC.themes.saved()[at], used = html.getAttribute('data-ts-theme') === t.made.id;
    CC.themes.remove(t.made.id); undo('Changes to ' + t.name + ' discarded', function () { CC.themes.putBack(kept, at); if (used) CC.themes.use(kept.id); });
  } }, from); };
  var remove = function (t, from) {
    var n = changes(t).length;
    CC.ask({ top: picture(t), icon: ICONS.remove, title: 'Delete ' + t.name + '?', text: 'This removes ' + t.name + (n ? ' and the ' + n + (n === 1 ? ' token' : ' tokens') + ' it changes.' : '.'), yes: 'Delete theme', danger: true, then: function () {
      var at = CC.themes.saved().map(function (x) { return x.id; }).indexOf(t.made.id), kept = CC.themes.saved()[at], used = html.getAttribute('data-ts-theme') === t.made.id;
      CC.themes.remove(t.made.id);
      undo(t.name + ' deleted', function () { CC.themes.putBack(kept, at); if (used) CC.themes.use(kept.id); focusOn(t.k); });
    } }, from);
  };
  // What was just done and its way back, for ten seconds, longer while the pointer or the focus is on it.
  var undo = function (words, back) {
    var was = document.querySelector('.cc-undo'); if (was) was.remove();
    var u = document.createElement('div'), timer = null; u.className = 'cc-undo';
    u.innerHTML = '<span role="status">' + esc(words) + '</span>' + CC.sysButton('button', 'Undo', ' data-undo');
    (document.querySelector('.cc-layout') || document.body).appendChild(u);
    var hold = function () { clearTimeout(timer); }, wait = function () { hold(); timer = setTimeout(function () { u.remove(); }, 10000); };
    u.addEventListener('mouseenter', hold); u.addEventListener('mouseleave', wait); u.addEventListener('focusin', hold); u.addEventListener('focusout', wait); wait();
    u.addEventListener('click', function (e) { if (e.target.closest('[data-undo]')) { hold(); u.remove(); back(); } });
    u.querySelector('[data-undo]').focus();
  };
  // New theme, the page's one filled button beside its title: from one of the themes there are, or from one of the starts.
  var addNew = function () {
    if (!CC.themes || sec.querySelector('.cc-th-new')) return;
    var h = sec.querySelector(':scope > h2'), at = h.querySelector('.cc-section-actions'); if (!at) { at = document.createElement('div'); at.className = 'cc-section-actions'; h.appendChild(at); }
    at.appendChild(CC.menuButton({ id: 'cc-th-start', over: true, aria: 'New theme', head: ['New theme'], lead: '<svg class="cc-link-mark cc-add-plus" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>', cls: 'cc-th-new', btnCls: 'cc-btn--fill cc-icon-only', menuCls: 'cc-th-menu',
      items: function () { return THEMES.map(function (t, i) { return { key: 'like:' + i, label: t.name, icon: '<span class="cc-th-mark">' + swatch(t) + '</span>', fold: { name: 'From another theme', icon: ICONS.like } }; }).concat(CC.themes.starts); },
      onChoose: function (k, btn) { if (/^like:/.test(k)) like(THEMES[+k.slice(5)], btn); else CC.themes.make(k, btn); } }));
  };

  // Opened: the theme is the one the page shows, on Visuals.
  var show = function (t) {
    var c = CC.brandChoice; if (c && c.one) c.pick(t.k); else if (c) { c.select.value = t.k; c.select.dispatchEvent(new Event('change')); c.sync(); }
    location.hash = '#identity';
  };
  // A token changed, with what it was and what it is, in the modes given: the same change in every mode is said once, with no
  // mode named. a and b: every token's value before and after, by mode.
  var saidAs = function (x) { return (rgba(x) ? '<span class="cc-token-swatch" style="background:' + esc(x) + '"></span> ' : '') + esc(x || 'none'); };
  var changeRow = function (v, on, a, b) {
    var once = on.length === MODES.length && on.every(function (m) { return a[m.key][v.var] === a[on[0].key][v.var] && b[m.key][v.var] === b[on[0].key][v.var]; });
    return '<li><code>' + esc(v.figma) + '</code>' + (once ? on.slice(0, 1) : on).map(function (m) { return '<span>' + (m.value && !once ? '<span class="pg-dim">' + esc(m.label) + '</span> ' : '') + saidAs(a[m.key][v.var]) + ' <span aria-hidden="true">→</span><span class="cc-hidden-text"> becomes </span> ' + saidAs(b[m.key][v.var]) + '</span>'; }).join('') + '</li>';
  };
  var changesPanel = function (t, from) {
    var a = read({ k: '', brand: '' }), b = read(t), groups = {}; changes(t).forEach(function (v) { var g = v.group || v.figma.split('/')[0].replace(/[-_ ]?\d+$/, ''); (groups[g] = groups[g] || []).push(v); });
    CC.openPanel({ id: 'cc-th-panel', key: 'theme:' + t.k, purpose: t.name, crumbs: ['Themes', t.name], title: 'Changed tokens', from: from, body: Object.keys(groups).map(function (g) {
      return CC.panelCard(g, '<ul class="cc-th-changes">' + groups[g].map(function (v) { return changeRow(v, MODES.filter(function (m) { return a[m.key][v.var] !== b[m.key][v.var]; }), a, b); }).join('') + '</ul>');
    }).join('') });
  };
  sec.addEventListener('click', function (e) {
    var c = e.target.closest('[data-th-changes]'); if (c) return changesPanel(THEMES[+c.getAttribute('data-th-changes')], c);
    var p = e.target.closest('[data-th-product]'); if (p) { var ps = document.getElementById('products'); if (ps && ps._openKey) ps._openKey('prod:' + p.getAttribute('data-th-product'), p); return; }
    var g = e.target.closest('[data-tog]'); if (g) { if (g.getAttribute('aria-disabled')) return; return slide(g.getAttribute('data-tog'), g.getAttribute('aria-expanded') === 'true'); }   // it only folds: the row opens the theme
    if (e.target.closest('.cc-menu-dd') || (e.target.closest('button') && !e.target.closest('[data-th-card]'))) return;
    var at = e.target.closest('[data-th-card], [data-th-row]'); if (!at) return;
    e.preventDefault(); show(THEMES[+(at.getAttribute('data-th-card') || at.getAttribute('data-th-row'))]);
  });
  sec.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-th-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); show(THEMES[+tr.getAttribute('data-th-row')]); } });

  // Drawn the first time the page is opened, again when a theme is made or changed, and its pictures when the mode turns.
  var drawn = false, open = function () { if (!sec.hidden && !drawn) { drawn = true; draw(); } };
  new MutationObserver(open).observe(sec, { attributes: true, attributeFilter: ['hidden'] }); open();
  document.addEventListener('cc-themes', function () { if (drawn) draw(); });
  new MutationObserver(function () { if (!box) return; Array.prototype.forEach.call(box.querySelectorAll('[data-th-card]'), function (x) { x.querySelector('.cc-th-stage').innerHTML = picture(THEMES[+x.getAttribute('data-th-card')]); }); }).observe(html, { attributes: true, attributeFilter: ['data-cc-scheme'] });
})();
