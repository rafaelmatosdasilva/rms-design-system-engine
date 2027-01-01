// The theme editor: the control center's editor for new themes of the system. The + on the Themes page
// (36-b-themes-page.js) is the one place a theme is started from: the Brand or Theme choice in the top bar only lists
// what can be viewed (the owner's, 27 December 2026). It opens a panel: the form on the left, a Showroom screen on the right that takes the theme live while it is set,
// and a component clicked in it shows its own tokens to change. A theme is kept in this browser and as a file in the
// person's themes folder (controlCenter.themes: <folder>/<system>/), which the next build puts into the page; the team's
// themes store adds the ones others made. It changes no code: a theme is tokens over the system, never the system.
// Its own script, after the page's (which it builds on: window.CC); its themes are in #cc-theme-editor-data.
(function () {
  var CC = window.CC; if (!CC || !CC.themeBar || document.querySelector('#themes[data-none]')) return;   // no token, nothing to make a theme of
  // A token's link to one of the system's colours, as a theme keeps it: one name for every mode (as themes saved it
  // before), or one per mode, so Light and Dark are pointed apart (the owner's, 17 November 2026).
  function linkIn(a, mode) { return typeof a === 'string' ? a : a ? a[mode === 'dark' ? 'dark' : 'light'] : undefined; }
  function linkSet(a, mode, to) { if (!mode) return to; var both = typeof a === 'string' ? { light: a, dark: a } : Object.assign({}, a || {}); both[mode] = to; return both; }
  var DATA_EL = document.getElementById('cc-theme-editor-data'), EDITOR = (function () { try { return JSON.parse((DATA_EL && DATA_EL.textContent) || '{}') || {}; } catch (e) { return {}; } })();
  // What this browser keeps is kept per system: every control center opened from disk shares one storage, so a theme made
  // on one guide never shows on another's Theme list. (What the keys held before, for every system at once, is left as
  // it was and read by none.)
  var ICON = function (d) { return '<svg class="cc-ts-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  // The starts not offered: their code stays, and taking a name out of this list is all it takes to offer it again. One
  // asked for by an old draft or by its name opens From scratch. A page with nothing to read a file with offers neither.
  var HIDDEN_STARTS = ['references'].concat(CC.fileTokens ? [] : ['figma', 'file']);
  var STARTS = [
    ['figma', 'From a Figma file', CC.icons && CC.icons.figma ? CC.icons.figma.replace(/class="[^"]*"/, 'class="cc-ts-icon"') : ICON('<path d="M6 2h4a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4Z"/>')],   // the guide's own Figma mark
    ['file', 'From a tokens file', ICON('<path d="M8 10V2.5M5 5.5l3-3 3 3"/><path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"/>')],
    ['scratch', 'From scratch', ICON('<path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z"/><path d="M9 4l3 3"/>')],
    ['references', 'From references', ICON('<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="6" cy="6.5" r="1.2"/><path d="M14 10.5l-3.5-3.5L4 13"/>')]
  ];
  var OFFERED = STARTS.filter(function (x) { return HIDDEN_STARTS.indexOf(x[0]) < 0; });
  var offered = function (k) { return OFFERED.some(function (x) { return x[0] === k; }) ? k : 'scratch'; };
  var PER = ':' + ((EDITOR.system || 'system'));
  var esc = CC.esc, T = CC.tokens || {}, KEY = 'cc-theme-draft' + PER;
  // Every variable of the system, each with its CSS variable: its own, else its Figma name as the system writes it
  // (a/b/c → --a-b-c; a switch has none in the page's data). A copy: the page's own data is left as it is.
  // Light first and dark second, whatever order the system lists its modes in: a token's first value and its first link are
  // its light ones everywhere below, and its second its dark ones. A token with no such modes (a size) is left as it is.
  var lightFirst = function (v) {
    var names = v.modes || [], at = function (re) { for (var i = 0; i < names.length; i++) if (re.test(names[i])) return i; return -1; }, l = at(/\blight\b/i), d = at(/\bdark\b/i);
    if (l < 0 || d < 0 || (l === 0 && d === 1)) return v;
    var order = [l, d].concat(names.map(function (_, i) { return i; }).filter(function (i) { return i !== l && i !== d; })), sorted = function (a) { return a && order.map(function (i) { return a[i]; }); };
    return Object.assign({}, v, { modes: sorted(names), values: sorted(v.values), aliases: sorted(v.aliases) });
  };
  var VARS = (CC.allVars || []).map(lightFirst).map(function (v) { return Object.assign({}, v, { var: v.var || '--' + String(v.figma).split('/').join('-').replace(/\s+/g, '') }); });
  // The tokens the system's own CSS reads that its list does not hold (read-tokens.mjs): a text size, a button's corners, a
  // height. Each is a token as any other, set under the name the CSS has already; kept beside VARS, so nothing that looks a
  // token up by its name (the spacing, the borders) takes one for its own.
  var READS = CC.readVars = (EDITOR.reads || []).filter(function (v) { return !VARS.some(function (x) { return x.var === v.var; }); }), LISTED = VARS.concat(READS);
  // The colour tokens the code mixes at 0% (the audit's Colour never shows): a change to one never shows, so its field
  // says so rather than leave the person changing a colour nothing draws.
  var MIXED_AWAY = {}; (CC.mixedAway || []).forEach(function (x) { if (x && x.var) MIXED_AWAY[x.var] = x; });
  var PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
  var draft = (function () { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } })() || {};
  var keep = function () { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) { /* this browser keeps nothing */ } };

  // Colour: hex ⇄ OKLCH, so a new colour keeps each step of a scale as light as the system's own step.
  // A colour as #rrggbb plus its alpha (1 when opaque), from #rgb, #rrggbb, #rrggbbaa, rgb(a)() or color(srgb …).
  var parse = function (v) {
    var raw = String(v || '').trim(), m;
    if ((m = raw.match(/#([0-9a-f]{8})\b/i))) return { hex: '#' + m[1].slice(0, 6).toLowerCase(), a: parseInt(m[1].slice(6), 16) / 255 };
    if ((m = raw.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?/i))) return { hex: '#' + [m[1], m[2], m[3]].map(function (x) { return Math.round(Math.min(1, +x) * 255).toString(16).padStart(2, '0'); }).join(''), a: m[4] == null ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : +m[4] };
    if ((m = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/i))) return { hex: '#' + [m[1], m[2], m[3]].map(function (x) { return Math.round(+x).toString(16).padStart(2, '0'); }).join(''), a: m[4] == null ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : +m[4] };
    var h = hexOfPlain(raw); return h ? { hex: h, a: 1 } : null;
  };
  var withAlpha = function (hex, a) { return a == null || a >= 0.999 ? hex : hex + Math.round(a * 255).toString(16).padStart(2, '0'); };
  var hexOf = function (v) { var p = parse(v); return p ? withAlpha(p.hex, p.a) : null; };
  var hex6 = function (v) { var p = parse(v); return p ? p.hex : null; };
  var alphaOf = function (v) { var p = parse(v); return p ? p.a : 1; };
  var hexOfPlain = function (v) { var m = String(v || '').match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/i); if (!m) return null; var h = m[0]; return h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h.toLowerCase(); };
  var lin = function (c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  var gam = function (c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
  var toLch = function (hex) {
    hex = hex6(hex) || '#000000';
    var r = lin(parseInt(hex.slice(1, 3), 16)), g = lin(parseInt(hex.slice(3, 5), 16)), b = lin(parseInt(hex.slice(5, 7), 16));
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return { l: L, c: Math.sqrt(A * A + B * B), h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 };
  };
  var rgbOf = function (L, C, H) {
    var A = C * Math.cos(H * Math.PI / 180), B = C * Math.sin(H * Math.PI / 180);
    var l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map(gam);
  };
  var fromLch = function (L, C, H) {
    var rgb = rgbOf(L, C, H);
    for (var i = 0; i < 24 && rgb.some(function (x) { return x < -0.001 || x > 1.001; }); i++) { C *= 0.9; rgb = rgbOf(L, C, H); }   // inside sRGB: less colourful, never another lightness
    return '#' + rgb.map(function (x) { return Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0'); }).join('');
  };
  var hueGap = function (a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

  // A system that gives each text style a family of its own and names none for them all: its body text's (else the one
  // most tokens follow), followed to the token that holds it, so a new family reaches every style that reads it.
  T = Object.assign({}, T, T.typeFamily && T.typeFamily.var ? {} : { typeFamily: (function () {
    var fams = VARS.filter(function (v) { return /font-?family/i.test(v.figma) && String(v.values && v.values[0] || '').trim(); });
    var named = function (n) { return n && fams.filter(function (x) { return x.figma === n; })[0]; };
    var root = function (v) { for (var n = 0, up; n < 8 && (up = named(v.aliases && v.aliases[0])); n++) v = up; return v; };
    var body = fams.filter(function (v) { return /(^|[\/_-])(body|text|paragraph|base|default)([\/_-]|$)/i.test(v.figma) && !/(display|head|title|mono|code)/i.test(v.figma); }).sort(function (a, b) { return !/body/i.test(a.figma) - !/body/i.test(b.figma) || a.figma.length - b.figma.length; })[0];
    if (body) { body = root(body); return { var: body.var, value: body.values[0] }; }
    var roots = fams.map(root), many = function (v) { return roots.filter(function (x) { return x === v; }).length; };
    var top = roots.slice().sort(function (a, b) { return many(b) - many(a); })[0];
    return top ? { var: top.var, value: top.values[0] } : T.typeFamily;
  })() });
  // The system's own choices, to start from: its families, its radii, its primary and secondary colours.
  var WEB_FONTS = ["Albert Sans", "Alegreya", "Anton", "Archivo", "Archivo Narrow", "Arimo", "Arvo", "Asap", "Atkinson Hyperlegible", "Barlow", "Barlow Condensed", "Be Vietnam Pro", "Bebas Neue", "Besley", "Bitter", "Bricolage Grotesque", "Cabin", "Caveat", "Chivo", "Cormorant Garamond", "Crimson Pro", "DM Mono", "DM Sans", "DM Serif Display", "Dosis", "EB Garamond", "Epilogue", "Exo 2", "Figtree", "Fira Code", "Fira Sans", "Fjalla One", "Fraunces", "Geist", "Geist Mono", "Hanken Grotesk", "Heebo", "Hind", "Inconsolata", "Instrument Sans", "Instrument Serif", "Inter", "Inter Tight", "JetBrains Mono", "Josefin Sans", "Jost", "Kanit", "Karla", "Lato", "Lexend", "Libre Baskerville", "Libre Franklin", "Literata", "Lobster", "Lora", "Manrope", "Merriweather", "Montserrat", "Mukta", "Mulish", "Newsreader", "Noto Sans", "Noto Serif", "Nunito", "Nunito Sans", "Onest", "Open Sans", "Oswald", "Outfit", "Oxygen", "PT Sans", "PT Serif", "Pacifico", "Playfair Display", "Plus Jakarta Sans", "Poppins", "Prompt", "Public Sans", "Quicksand", "Raleway", "Red Hat Display", "Red Hat Text", "Roboto", "Roboto Condensed", "Roboto Mono", "Roboto Serif", "Roboto Slab", "Rubik", "Schibsted Grotesk", "Signika", "Sora", "Source Code Pro", "Source Sans 3", "Source Serif 4", "Space Grotesk", "Space Mono", "Spectral", "Syne", "Titillium Web", "Ubuntu", "Unbounded", "Urbanist", "Varela Round", "Vollkorn", "Work Sans", "Young Serif", "Zilla Slab"];   // checked on Google Fonts, every weight asked for answered
  var OWN_FONTS = [], DEVICE_FONTS = ['Arial', 'Georgia', 'Helvetica', 'Times New Roman', 'Verdana'];
  var firstFamily = function (css) { return String(css || '').split(',')[0].replace(/["']/g, '').trim(); };
  var families = (function () {
    var out = [], add = function (f) { f = firstFamily(f); if (f && !out.some(function (x) { return x.toLowerCase() === f.toLowerCase(); })) out.push(f); };
    if (CC.typeFromCode) add(CC.typeFromCode.family);   // a system whose family is the code's alone
    if (T.typeFamily) add(T.typeFamily.value || T.typeFamily.css || T.typeFamily.family);
    (T.typography || []).forEach(function (t) { if (t.family) add(t.family.value || t.family.css); });
    VARS.forEach(function (v) { if (/font-?family/i.test(v.figma) && !/^(ui-|system-ui|-apple|sans-serif|serif|monospace|inherit|var\()/i.test(firstFamily(v.values && v.values[0]))) add(v.values && v.values[0]); });
    OWN_FONTS = out.slice(); DEVICE_FONTS.forEach(add); WEB_FONTS.forEach(add);
    return out;   // the system's own first: what a new theme starts from (families[0])
  })();
  // A family drawn as chosen: one the page has no face for (and that is not one every computer has) is loaded from
  // Google Fonts, in the page and in the preview's frame, so what is chosen is what is seen and what a theme keeps.
  var SYSTEM_FONTS = /^(system-ui|-apple-system|sans-serif|serif|monospace|arial|helvetica|helvetica neue|times|times new roman|georgia|verdana|courier|courier new|segoe ui)$/i;
  var ensureFont = function (family, doc) {
    family = firstFamily(family); doc = doc || document; if (!family || SYSTEM_FONTS.test(family)) return;
    var has = Array.prototype.some.call(doc.fonts || [], function (f) { return firstFamily(f.family).toLowerCase() === family.toLowerCase(); });
    var id = 'cc-ts-font-' + family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (has || doc.getElementById(id)) return;
    var l = doc.createElement('link'); l.id = id; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(family).replace(/%20/g, '+') + ':wght@300;400;500;600;700;800&display=swap';
    doc.head.appendChild(l);
  };
  var pretty = function (f) { return String(f).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); };
  var radii = (T.radii || []).map(function (r) { return { name: r.figma || r.var, v: r.var, px: parseFloat(r.value != null ? r.value : r.px) }; }).filter(function (r) { return r.name && !isNaN(r.px); });
  var radiusNamed = function (re) { return radii.filter(function (x) { return re.test(x.name); })[0] || null; };
  var colourToken = function (re) {
    var best = null;
    (T.colors || []).forEach(function (g) { (g.items || []).forEach(function (t) {
      var name = String(t.figma || t.var || ''); if (!re.test(name)) return;
      var vals = t.values || {}, v = hexOf(vals[Object.keys(vals)[0]] || t.value);
      // A semantic token (an action's or a brand's colour) before a ramp's step.
      var score = (/action|brand|interactive/i.test(name) ? 2 : 0) + (/background|fill|surface|default/i.test(name) ? 1 : 0);
      if (v && (!best || score > best.score)) best = { v: t.var, hex: v, score: score };
    }); });
    return best;
  };
  // What the system's own theme is called: Standard, unless its themes are colour modes, each with a name of its own.
  var ownName = function () { var one = CC.brandChoice && CC.brandChoice.one, own = one && one.list.filter(function (x) { return !x.k; })[0]; return own ? own.name : 'Standard'; };
  // The themes the file has (its extended collections: the brands the guide's Theme choice lists), each named with the
  // theme it extends; a theme others are built on is listed too, as one can start from it.
  var THEMES = (function () {
    var list = (CC.brands && CC.brands.list) || [];
    return [''].concat(list.map(function (b) { return b.key; })).map(function (k) { return [k, CC.brands && CC.brands.nameOf ? CC.brands.nameOf(k) : ownName()]; });
  })();
  // The main colour is the main button's fill where the system names one, as the Themes page's pictures read it: a text called
  // primary is the colour of words. Else the best token named for it.
  var byName = function (res) {
    for (var i = 0; i < res.length; i++) {
      var hit = VARS.filter(function (v) { return v.var && res[i].test(v.figma) && hexOf(v.values && v.values[0]); }).sort(function (x, y) { return x.figma.length - y.figma.length; })[0];
      if (hit) return { v: hit.var, hex: hexOf(hit.values[0]) };
    }
    return null;
  };
  var PRIMARY = byName([/button-?primary\/(background|bg|fill)(\/default)?(\/colou?r)?$/i, /primary\/(background|bg|fill)/i, /(^|\/)button-?primary$/i]) || colourToken(/primary/i) || byName([/(^|[\/-])(background|bg|fill)[\/-](brand|accent|primary)$/i, /(^|[\/-])(brand|accent)([\/-](background|bg|fill|default))?$/i]), SECONDARY = byName([/(^|\/)button-?secondary$/i]) || colourToken(/secondary/i);
  // The colour of the words on the main colour: a text token beside it (the same component or role), else none.
  var ON_PRIMARY = (function () {
    var main = PRIMARY && VARS.filter(function (v) { return v.var === PRIMARY.v; })[0]; if (!main) return null;
    var up = String(main.figma).split('/').slice(0, -1).join('/') + '/'; if (up === '/') return null;
    return VARS.filter(function (v) { return v.var && v.var !== PRIMARY.v && v.figma.indexOf(up) === 0 && /(text|label|icon|foreground|content|\bon\b)/i.test(v.figma.slice(up.length)) && !/(hover|press|disabled|focus)/i.test(v.figma) && hexOf(v.values && v.values[0]); })[0] || null;
  })();
  // The app's background: the token named for it (app, page or canvas background), from every variable the system has.
  var FONT = T.typeFamily && T.typeFamily.var ? { v: T.typeFamily.var } : null;
  // Shadows: the system's switch for them (a shadow …display token, the shortest named) and each shadow's colour token.
  // A token's CSS variable: its own, else its Figma name as the system writes it (a/b/c → --a-b-c; a switch has none in the page's data).
  var varOf = function (v) { return v.var || '--' + String(v.figma).split('/').join('-').replace(/\s+/g, ''); };
  var SHADOW = (function () { var v = VARS.filter(function (x) { return /shadow/i.test(x.figma) && /display/i.test(x.figma); }).sort(function (x, y) { return x.figma.length - y.figma.length; })[0]; return v ? { v: varOf(v), figma: v.figma, values: v.values } : null; })();
  // Every shadow's own switch: all follow the theme's choice, so what reads them (Identity) sees shadows on or off.
  var SHADOW_ALL = VARS.filter(function (x) { return /shadow/i.test(x.figma) && /display$/i.test(x.figma); }).map(varOf);
  var SHADOW_COLOURS = VARS.filter(function (v) { return v.var && /shadow/i.test(v.figma) && /colou?r$/i.test(v.figma); });
  var shadowsOn = SHADOW ? String(SHADOW.values[0]) === 'true' : true;
  var APP_BG = (function () {
    var v = VARS.filter(function (x) { return x.var && /(app|page|canvas)[\s_/-]*background|background[\s_/-]*(app|page)/i.test(x.figma) && hexOf(x.values && x.values[0]); })
      .sort(function (x, y) { return x.figma.length - y.figma.length; })[0];
    // Else the one called background and nothing more, whatever the group it sits in is called.
    return v ? { v: v.var, hex: hexOf(v.values[0]) } : byName([/^((colou?rs?|theme|background)\/)*(background|canvas)(\/(default|base))?(\/colou?r)?$/i]) ||
      // Or the background every surface starts from (color-background-default, surface/base).
      byName([/(^|[\/-])colou?rs?([\/-]\w+)?[\/-](background|bg|surface|canvas)([\/-](default|base|page|body))?$/i, /(^|[\/-])(background|bg|surface|canvas)[\/-](default|base|page|body)$/i]);
  })();
  // The headers' background: every header's own background colour token (…header…/background[/default]/color), one
  // setting for them all, as the system gives each header its own. The shortest named gives its value.
  var HEADER_BG = (function () {
    var all = VARS.filter(function (x) { return x.var && /header[^/]*\/background(\/default)?\/colou?r$/i.test(x.figma); }).sort(function (x, y) { return x.figma.length - y.figma.length; });
    return all.length ? { v: all[0].var, vars: all.map(function (x) { return x.var; }), hex: (function (v, n) { while (v && n--) { var h = hexOf(v.values && v.values[0]); if (h) return h; var to = v.aliases && v.aliases[0]; v = to && VARS.filter(function (x) { return x.figma === to; })[0]; } return null; })(all[0], 8) } : null;   // its value, through what it links to
  })();
  var mostFollowed = function (test) {
    var cands = VARS.filter(function (v) { return v.var && test(v.figma) && !(v.aliases && v.aliases[0]) && /^[\d.]+px$/.test(String(v.values && v.values[0]).trim()); });
    var count = function (v) { var n = 0; VARS.forEach(function (x) { if (x.aliases && x.aliases[0] === v.figma) n++; }); return n; };
    var best = cands.sort(function (x, y) { return count(y) - count(x) || x.figma.length - y.figma.length; })[0];
    return best ? { v: best.var, figma: best.figma, px: parseFloat(best.values[0]) } : null;
  };
  var BORDER = mostFollowed(function (f) { return /border|stroke/i.test(f) && !/colou?r|radius|display|appearance/i.test(f); });
  var BLUR = mostFollowed(function (f) { return /shadow/i.test(f) && /blur/i.test(f); });
  var SPACES = VARS.filter(function (v) { return v.var && /(^|\/)(spacing|gap|padding|margin)(\/|$)|padding|gap|margin/i.test(v.figma) && !/radius/i.test(v.figma) && !(v.aliases && v.aliases.some(Boolean)) && /^-?[\d.]+(px)?$/.test(String(v.values && v.values[0]).trim()); });
  // A gradient: a background the system gives in stops (…/<part>/background/start, …/end), two at least. Each is named
  // after its part (sidebarContainer → Sidebar background), and its stem (sidebar) names the texts and icons drawn on it.
  var GRADIENTS = (function () {
    var groups = {};
    VARS.forEach(function (v) { var g = String(v.figma).match(/^((?:.*\/)?([^/]+)\/background)\/(start|top|left|middle|mid|center|end|bottom|right|stop\d*)(colou?r)?$/i); if (g && v.var && hexOf(v.values && v.values[0])) (groups[g[1]] = groups[g[1]] || { part: g[2], stops: [] }).stops.push({ v: v.var, figma: v.figma, stop: g[3].toLowerCase(), hex: hexOf(v.values[0]) }); });
    var order = ['start', 'top', 'left', 'stop1', 'middle', 'mid', 'center', 'stop2', 'end', 'bottom', 'right'];
    return Object.keys(groups).filter(function (k) { return groups[k].stops.length >= 2; }).map(function (k) {
      var g = groups[k], stem = g.part.replace(/(container|wrapper|surface)$/i, '') || g.part;
      var name = stem.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); }).trim() + ' background';
      return { name: name, stem: stem, stops: g.stops.sort(function (x, y) { return order.indexOf(x.stop) - order.indexOf(y.stop); }) };
    });
  })();
  var STOPS = []; GRADIENTS.forEach(function (g) { g.stops.forEach(function (st) { st.id = 'ts-g' + STOPS.length; st.stem = g.stem; st.label = g.name + ' · ' + st.stop.charAt(0).toUpperCase() + st.stop.slice(1); STOPS.push(st); }); });
  // A colour in dark, for a token the system draws lighter or darker in dark: moved by as much as the system moves it.
  // A step of a ramp of primitives keeps its own dark value: a ramp often runs the other way in dark, so moving a step by the
  // distance between its two values takes it to black or white.
  var isStep = function (v) { return /^(primitives?|base)\//i.test(v.figma) || !!(REF && REF.steps.some(function (s) { return s.v === v; })); };
  var tokenDark = function (st, hex) { var v = BYVAR[st.v]; if (!v) return hex6(hex); if (isStep(v)) return shown(v, 'dark') || hex6(hex); var n = toLch(hex), shift = toLch(shown(v, 'dark')).l - toLch(shown(v, 'light')).l; return fromLch(Math.min(0.99, Math.max(0.01, n.l + shift)), n.c, n.h); };
  // A corner the radii listed leave out, by its variable's name: the card's own, never another part's in its place.
  var radiusVar = function (re) { return VARS.filter(function (v) { return v.var && /radi(us|i)/i.test(v.figma) && re.test(v.figma) && /^[\d.]+(px)?$/.test(String((v.values || [])[0]).trim()); }).map(function (v) { return { name: v.figma, v: v.var, px: parseFloat(v.values[0]) }; }).sort(function (x, y) { return x.name.length - y.name.length; })[0] || null; };
  // A button's corners the CSS reads from a token the list does not hold, where the list has no corner of the code's own.
  var READ_BTN = READS.filter(function (v) { return v.sets === 'corner' && /button|btn/i.test(v.figma) && !v.aliases; }).sort(function (x, y) { return x.figma.length - y.figma.length; })[0] || null;
  var inPx = function (x) { x = String(x); return Math.round(parseFloat(x) * (/r?em$/i.test(x) ? 16 : 1)) || 0; };
  var BTN = radiusNamed(/button/i) || radiusNamed(/control/i) || (READ_BTN && !radii.some(function (r) { return r.v; }) ? { name: READ_BTN.figma, v: READ_BTN.var, px: inPx(READ_BTN.values[0]), read: true } : null) || radii[0] || null, CARD = radiusNamed(/card/i) || radiusVar(/card/i) || radiusNamed(/container|surface/i) || radii[radii.length - 1] || null;
  // The other surfaces' own corners: a bar, a panel, a sheet, a modal (the navigation bar, say), with a radius of their
  // own that follows no token. The card's roundness reaches them too, as the surfaces they are.
  var SURFACE_R = CARD ? VARS.filter(function (v) { return v.var && v.var !== CARD.v && /\/radius(\/|$)/i.test(v.figma) && !(v.aliases && v.aliases.some(Boolean)) && /(bar|panel|sheet|modal|dialog|drawer|navigation)/i.test(v.figma) && !/button|tab|badge|input|chip|toggle|switch|scroll|progress|loader|card/i.test(v.figma); }).map(function (v) { return v.var; }) : [];
  var start = {
    name: '', fontFamily: families[0] || '', primary: PRIMARY ? PRIMARY.hex : '#1c1c1e', secondary: SECONDARY ? SECONDARY.hex : '#6e6e73', appBg: APP_BG ? APP_BG.hex : '#ffffff', headerBg: HEADER_BG ? HEADER_BG.hex : '#ffffff',
    shadowColour: SHADOW_COLOURS[0] ? (hex6(SHADOW_COLOURS[0].values && SHADOW_COLOURS[0].values[0]) || '#000000') : '#000000',
    buttonRadius: BTN ? BTN.px : 8, cardRadius: CARD ? CARD.px : 16, borderWidth: BORDER ? BORDER.px : 1, shadowBlur: BLUR ? BLUR.px : 16, spacing: 100, textScale: 100, density: 100, shadows: shadowsOn
  };
  var asPx = function (v) { return v && typeof v === 'object' ? v.px : v; };   // a draft kept before the sliders held { token, px }
  var brief = Object.assign({}, start, draft.brief || {});
  brief.buttonRadius = asPx(brief.buttonRadius); brief.cardRadius = asPx(brief.cardRadius);
  var source = offered(draft.source);

  // The specimen: a screen of the system's own components, so every system has one to preview, Showroom or not. What it
  // places is planned by the build (specimen.mjs) and held to the guardrail every composition is (the catalog's check):
  // the page only draws it, each tile the component as its code renders it, never a drawing.
  var PLAN = EDITOR.specimen || null;
  var codeMarkups = function (c) {
    var r = (c.renders || []).map(function (x) { return x && x.markup; }).filter(Boolean);
    if (!r.length && c.markup) r = [c.markup].concat(c.markups || []);
    var seen = {}; return r.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  };
  var specText = (function () { var own = byName([/(^|\/)(text|content|foreground)-(primary|default)$/i]); if (own) return own.v; var v = VARS.filter(function (x) { return x.var && /(text|content|foreground)[^/]*\/?(primary|default|main)?[^/]*colou?r?$/i.test(x.figma) && !/(button|disabled|inverse|on[A-Z]|link|placeholder)/i.test(x.figma) && hexOf(x.values && x.values[0]); }).sort(function (a, b) { return a.figma.length - b.figma.length; })[0]; v = v || byName([/(^|[\/-])(content|text|foreground)[\/-](default|base|primary|body)$/i]); return v ? v.var || v.v : null; })();
  var prettyName = function (n) { return String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_/]+/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }); };
  var stripIds = function (m) { return String(m).replace(/\s(id|for|aria-controls|aria-labelledby|aria-describedby)="[^"]*"/g, ''); };
  var specimen = function () {
    if (!PLAN || !(PLAN.sections || []).length) return null;
    var byName = {}; (CC.components || []).forEach(function (c) { byName[c.name] = c; });
    var marks = function (name) { var c = byName[name]; return c ? codeMarkups(c) : []; };
    var placed = [];
    // One grid, no headings: each component a tile, its name only on hover. A button shows the variants its code renders;
    // what reads in a row (navigation, tables, charts) and a text area take two columns; an overlay stays in its tile.
    // Each part of the preview says which component it is, where nothing in its markup does: a class with the system's own
    // prefix (a name before two dashes), or a web component's shadow root, names none by itself.
    var stage = function (name, m) {
      var k = normN(name), d = document.createElement('div'); d.innerHTML = m;
      var said = Array.prototype.some.call(d.querySelectorAll('[class],[data-figma]'), function (n) { return figNames(n).concat(String(n.getAttribute('class') || '').split(/\s+/)).some(function (c) { return c && compKey(c) === k; }); });
      return '<div class="cc-spec-stage"' + (said ? '' : ' data-figma="' + esc(name) + '"') + '>' + stripIds(m) + '</div>';
    };
    var tile = function (name, list, cls) { if (!list.length) return ''; placed.push(name); return '<figure class="cc-spec-tile' + (cls ? ' ' + cls : '') + '" title="' + esc(prettyName(name)) + '">' + list.map(function (m) { return stage(name, m); }).join('') + '</figure>'; };
    // Everything at once is a composed page: a cover (the type and the colours), a few lines of text, a row of small
    // parts, then groups packed into columns that end together, so no hole is left. A surface (a modal, a card, a
    // toast) stands on the page by itself, and small controls share a card. One tile a component is kept for what a
    // single token changes.
    var over = []; (PLAN.sections || []).forEach(function (x) { over = over.concat(x.overlays || []); });
    (CC.components || []).forEach(function (c) { tile(c.name, codeMarkups(c).slice(0, 4), ''); });
    if (!placed.length) return null;
    var flat = function (n) { return String(n).toLowerCase().replace(/[^a-z]/g, ''); };
    // A row a product fills as it runs is an empty shell in its code: no words, or an icon's place with no icon. Never a sample.
    var whole = function (m) {
      var d = document.createElement('div'); d.innerHTML = m; CC.attachShadows(d);
      // What a web component draws is in its shadow root: its words and its pictures count as its own.
      var inside = 0, look = function (r) { inside += r.querySelectorAll('svg,input,img').length; Array.prototype.forEach.call(r.querySelectorAll('*'), function (e) { if (!e.shadowRoot) return; Array.prototype.forEach.call(e.shadowRoot.children, function (k) { if (!/^(style|link)$/i.test(k.tagName)) inside += k.textContent.trim().length; }); look(e.shadowRoot); }); };
      look(d); if (d.textContent.trim().length < 2 && !inside) return false;
      return !Array.prototype.some.call(d.querySelectorAll('button,[class*="title"],[class*="label"]'), function (x) { return !x.closest('svg') && !x.textContent.trim() && !x.querySelector('svg,img,input'); }) &&
        !Array.prototype.some.call(d.querySelectorAll('svg'), function (x) { return !x.children.length || Array.prototype.some.call(x.querySelectorAll('use'), function (u) { return !/#.+/.test(u.getAttribute('href') || u.getAttribute('xlink:href') || ''); }); });
    };
    // What goes together, by the words a component's name holds in any system: [a card of small parts, the kinds, how many
    // components of a kind, how many looks of each]. A component is placed once, in the first kind that names it.
    var used = {}, kind = function (re, comps, looks) {
      return (CC.components || []).filter(function (c) { return !used[c.name] && over.indexOf(c.name) < 0 && re.test(flat(c.name)); }).slice(0, comps).map(function (c) {
        var l = codeMarkups(c).filter(whole).slice(0, looks); if (!l.length) return ''; used[c.name] = 1;
        return l.map(function (m) { return stage(c.name, m); }).join('');
      }).join('');
    };
    var strip = kind(/^(?!.*(group|list|bar|segment|radio|icon)).*button/, 5, 3) + kind(/(badge|chip|tag|pill)$/, 2, 3);
    var GROUPS = [
      ['is-card', [[/(segment|tabs?$|actionbar|toolbar|statusbar|breadcrumb|pagination)/, 4, 1]]],
      ['is-card', [[/(radio|checkbox|switch|toggle|slider)/, 4, 2]]],
      ['is-card', [[/(input|textfield|textarea|select|search|combobox)/, 3, 2]]],
      ['is-card', [[/^list|(list|menu|group|item|row)$/, 3, 3]]],
      ['is-card', [[/(empty|avatar|progress|loader|spinner|skeleton)/, 3, 1]]],
      ['', [[/(modal|dialog|sheet)$/, 1, 1]]], ['', [[/card/, 1, 1]]], ['', [[/(toast|snackbar|alert|banner|notification)/, 2, 1]]]
    ].map(function (g) { return [g[0], g[1].map(function (q) { return kind(q[0], q[1], q[2]); }).join('')]; }).filter(function (g) { return g[1]; });
    var colourVar = function (t) { return t && t.v ? 'var(' + t.v + ')' : null; };
    var block = function (cls, label, v) { return v ? '<div class="cc-te-s-c ' + cls + '" style="--c:' + v + '"><span>' + esc(label) + '</span></div>' : ''; };
    var ramp = VARS.filter(function (v) { return v.var && /(neutral|gr[ae]y)[ /-]*\d+$/i.test(v.figma) && hexOf(v.values && v.values[0]); });
    // Greys the system's colour package holds and no variable does: drawn as they are, darkest first, and never offered to be changed.
    var greys = (function () {
      var of = function (r) { return Math.max.apply(null, r.steps.map(function (x) { return toLch(x[1]).c; })); };
      var g = (CC.coloursFromPackage || []).filter(function (r) { return /(neutral|gr[ae]y)/i.test(r.name) && r.steps.length > 2; }).sort(function (a, b) { return of(a) - of(b) || b.steps.length - a.steps.length; })[0];
      return g ? g.steps.map(function (x) { return x[1]; }).sort(function (a, b) { return toLch(a).l - toLch(b).l; }) : [];
    })();
    // The four samples by the size each is read at, in pixels whatever unit the token has: a heading, a subtitle, body
    // text and a caption. Never the largest sizes there are, which are a poster's and run over one another.
    var pxOf = function (v) { var m = /^(-?[\d.]+)(px|rem|em)?$/.exec(String(v.values && v.values[0]).trim()); return m ? parseFloat(m[1]) * (/em$/.test(m[2] || '') ? 16 : 1) : 0; };
    var sizes = LISTED.filter(function (v) { return v.var && /(typo|text|type|font)/i.test(v.figma) && /font-?size([\/_-][\w]+)?$/i.test(v.figma) && pxOf(v) > 0; });
    var sizeAt = function (px) { return sizes.slice().sort(function (a, b) { return Math.abs(pxOf(a) - px) - Math.abs(pxOf(b) - px) || !/size$/i.test(a.figma) - !/size$/i.test(b.figma) || a.figma.length - b.figma.length; })[0]; };
    var sib = function (v, what) { if (!/font-?size$/i.test(v.figma)) return what.test('weight') ? 'inherit' : '1.3';   /* a step of a scale (font-size-16): it has no line height or weight beside it */
      var f = v.figma.replace(/font-?size$/i, ''), o = LISTED.filter(function (x) { return x.var && x.figma.indexOf(f) === 0 && what.test(x.figma); })[0]; return o ? 'var(' + o.var + ')' : 'var(' + v.var.replace(/font-?size$/i, what.test('weight') ? 'font-weight' : 'line-height') + ', inherit)'; };
    var line = function (px, words) { var v = sizeAt(px); return '<p' + (v ? ' style="font-size:var(' + v.var + ');line-height:' + sib(v, /line-?height$/i) + ';font-weight:' + sib(v, /weight$/i) + '"' : '') + '>' + words + '</p>'; };
    var hero = '<section class="cc-spec-hero cc-te-s-cover"><div class="cc-te-s-face"><p class="cc-te-s-family"></p><p class="cc-te-s-abc">ABCDEFGHIJKLM<br>nopqrstuvwxyz<br>0123456789</p><span class="cc-te-s-aa">Aa</span></div>' +
      '<div class="cc-te-s-colours"><div class="cc-te-s-pair">' + block('cc-te-s-c-p', 'Primary', colourVar(PRIMARY)) + block('cc-te-s-c-s', 'Secondary', colourVar(SECONDARY)) + '</div>' + (ramp.length < 3 && greys.length ? '<div class="cc-te-s-ramp" aria-hidden="true">' + greys.map(function (x) { return '<i style="background:' + esc(x) + '"></i>'; }).join('') + '</div>' : ramp.length > 2 ? '<div class="cc-te-s-ramp" aria-hidden="true">' + ramp.map(function (v) { return '<i data-ramp="' + esc(v.var) + '" style="background:var(' + v.var + ')"></i>'; }).join('') + '</div>' : '') + '</div></section>' +
      '<section class="cc-te-s-type">' + line(40, 'A clear heading') + line(24, 'A subtitle adds one detail') + line(16, 'Body text is short and calm, and wraps when it needs to.') + line(12, 'A caption, for the small things') + '</section>';
    var body = '<div class="cc-te-s-lay"><div class="cc-te-s-strip">' + strip + '</div><div class="cc-te-s-cols"><div class="cc-te-s-col">' + GROUPS.map(function (g) { return '<div class="cc-te-s-g ' + g[0] + '">' + g[1] + '</div>'; }).join('') + '</div></div></div>' +
      '<div class="cc-spec-grid">' + (CC.components || []).map(function (c) { return tile(c.name, codeMarkups(c).slice(0, 4), 'cc-te-more' + (over.indexOf(c.name) >= 0 ? ' is-overlay' : '')); }).join('') + '</div>';
    placed = placed.filter(function (x, n) { return placed.indexOf(x) === n; });
    return { key: 'cc-specimen', title: 'Specimen', size: [1280, 900], flow: true, uses: placed,
      markup: '<div class="cc-spec" style="' + (PRIMARY && PRIMARY.v ? '--spec-accent:var(' + PRIMARY.v + ');' : '') + (SECONDARY && SECONDARY.v ? '--spec-accent-2:var(' + SECONDARY.v + ');' : '') + (CARD && CARD.v ? '--spec-r:var(' + CARD.v + ');' : '') + (APP_BG ? 'background:var(' + APP_BG.v + ');' : '') + (specText ? 'color:var(' + specText + ');' : '') + (T.typeFamily && T.typeFamily.var ? 'font-family:var(' + T.typeFamily.var + '), system-ui, sans-serif;' : '') + '">' + hero + body + '</div>' };
  };
  CC.specimen = function () { previewScreens(); return SPECIMEN || null; };   // for the check and its tests
  // A page built for showing the editor (the demo) may ask for its screens side by side (row: true in its data): one
  // preview of every screen at once, each at its own size and in its own modes, and no list to choose from.
  var modeAttrs = function (sc) {
    var named = Object.keys(sc.modes || {}).map(function (k) { return String(sc.modes[k]).toLowerCase(); }), out = '';
    (CC.axes || []).forEach(function (a) { if (a.colour || !a.attr) return; var v = (a.values || []).filter(function (x) { return named.indexOf(String(x.label).toLowerCase()) >= 0; })[0]; if (v && v.value) out += ' ' + a.attr + '="' + esc(v.value) + '"'; });
    return out;
  };
  var rowOfScreens = function (list) {
    var gap = 32, w = 0, h = 0;
    var parts = list.map(function (sc) { var sw = (sc.size && sc.size[0]) || 375, sh = (sc.size && sc.size[1]) || 760; w += sw; h = Math.max(h, sh); return '<div class="cc-ts-row-screen cc-showroom-screen"' + modeAttrs(sc) + ' style="width:' + sw + 'px;height:' + sh + 'px" aria-label="' + esc(sc.title || sc.key) + '">' + sc.markup + '</div>'; });
    w += gap * (list.length + 1);
    return { key: 'cc-row', title: 'Every screen', size: [w, h + gap * 2], markup: '<div class="cc-ts-row" style="gap:' + gap + 'px;padding:' + gap + 'px">' + parts.join('') + '</div>' };
  };
  var SPECIMEN = null, previewScreens = function () {
    var shown = (CC.screens || []).filter(function (sc) { return sc.markup; });
    if (EDITOR.row && shown.length > 1) return [rowOfScreens(shown)];
    if (SPECIMEN === null) SPECIMEN = specimen() || false; return (SPECIMEN ? [SPECIMEN] : []).concat(shown);
  };
  var startName = function (k) { return (STARTS.filter(function (x) { return x[0] === k; })[0] || STARTS[2])[1]; };
  // A new theme starts from the theme the guide shows (its own brand, under a saved theme the brand that one is based on).
  var baseTheme = document.documentElement.getAttribute('data-brand') || '';

  // The theme over the system: the tokens it changes, then every token that points at one of them declared again on the
  // preview's screen, so the whole chain takes the new values there and nowhere else. Light and dark each: a new colour
  // is given in light; in dark, each token keeps the system's own dark lightness and takes the new hue, so the dark
  // values follow from the light ones as the system's do.
  var BY = {}, BYVAR = {}; LISTED.forEach(function (v) { if (READS.indexOf(v) < 0 || !BY[v.figma]) BY[v.figma] = v; if (v.var) BYVAR[v.var] = v; });
  // Each component's own tokens (advanced/cardTile/background/color → cardTile), so a component picked in the
  // preview shows what it is made of.
  var normN = function (n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var COMP_TOK = {};
  var OWNER = {};   // a component token's CSS variable → its component's key
  var TEXT_STYLES = (T.typography || []).filter(function (x) { return x && x.scale && x.size; });   // the system's text styles, each with its variables
  VARS.forEach(function (v) { var p = String(v.figma).split('/'); if (!v.var || p.length < 3 || !/^(advanced|components?)$/i.test(p[0])) return; var k = normN(p[1]); (COMP_TOK[k] = COMP_TOK[k] || { name: p[1], toks: [] }).toks.push(v); OWNER[v.var] = k; });
  // A component the system gives only semantic tokens (semantic/avatar/…: the avatar has no advanced/ tokens of its own):
  // its group is its tokens too, picked where something on the screen carries its name. Never merged into a component's
  // own group, and not counted as owned, so another component's tokens are never shown with them.
  VARS.forEach(function (v) { var p = String(v.figma).split('/'); if (!v.var || p.length < 3 || !/^semantic$/i.test(p[0])) return; var k = normN(p[1]); if (COMP_TOK[k] && !COMP_TOK[k].semantic) return; (COMP_TOK[k] = COMP_TOK[k] || { name: p[1], toks: [], semantic: true }).toks.push(v); });
  var HEADED = /^(advanced|components?|semantic)$/i, restOf = function (v) { var p = String(v.figma).split('/'); return p.slice(HEADED.test(p[0]) ? 2 : 1); };
  var NAMES = {}; (CC.components || []).forEach(function (c) { if (c && c.name) NAMES[normN(c.name)] = c.name; });
  VARS.forEach(function (v) { var p = String(v.figma).split('/'), k = normN(p[0]); if (!v.var || p.length < 2 || HEADED.test(p[0]) || !Object.keys(NAMES).some(function (n) { return n === k; })) return; (COMP_TOK[k] = COMP_TOK[k] || { name: p[0], toks: [] }).toks.push(v); OWNER[v.var] = k; });
  Object.keys(NAMES).forEach(function (k) { if (!COMP_TOK[k]) COMP_TOK[k] = { name: NAMES[k], toks: [] }; });
  // The component an element of a screen belongs to: the nearest one whose class names it (card-primary, has-card-primary…).
  // A class names its component with what is around the name taken off (has-, is-, data-; -wrapper, -container…):
  // data-table-wrapper is the table's.
  // How the code writes each one: its own tag, and the class its outer part carries, whatever they start with.
  var SAID = {}; (CC.components || []).forEach(function (c) { if (!c || !c.name) return; [c.api && c.api.tag, c.cls].forEach(function (w) { if (w && /^[\w-]+$/.test(w) && !SAID[w]) SAID[w] = normN(c.name); }); });
  var compKey = function (c) { if (SAID[c]) return SAID[c]; var whole = normN(c); if (COMP_TOK[whole]) return whole; var a = String(c).replace(/^(has|is)-/, '').replace(/-?(wrapper|container|styles|root|wrap)$/i, ''), k = normN(a); if (COMP_TOK[k]) return k; var b = normN(a.replace(/^(data|ds|ui|app|c)-/, '')); return COMP_TOK[b] ? b : k; };
  // An element's Figma name (a Showroom screen marks each component with it) and the families that name sits in: a
  // set's path, navigation/MenuBar, is the navigation's, whose tokens are its family's.
  var figNames = function (n) { var fig = n.getAttribute('data-figma') || '', path = fig.split('/'), out = [fig]; for (var pl = path.length - 1; pl > 0; pl--) out.push(path.slice(0, pl).join('/')); return out; };
  var compOf = function (el) {
    for (var n = el; n && n.nodeType === 1 && n.id !== 'ts-screen'; n = n.parentElement) {
      var cls = figNames(n).concat(String(n.getAttribute('class') || '').split(/\s+/));   // its Figma name first (a Showroom screen marks each component with it), then its classes
      for (var i = 0; i < cls.length; i++) { var k = compKey(cls[i]); if (k && COMP_TOK[k]) return { el: n, key: k }; }
    }
    return null;
  };
  // The colour modes, read from a token that has them: the first with several may be a size, whose modes are breakpoints.
  var MODES = (VARS.filter(function (v) { return (v.modes || []).some(function (x) { return /\bdark\b/i.test(x); }); })[0] || VARS.filter(function (v) { return (v.modes || []).length > 1; })[0] || { modes: ['Light'] }).modes;
  // Where the colour modes are themes of their own (the theme menu's one list), the one a theme starts from: drawn, read and
  // named in the editor as the page has it. startKey: 'mode:…', else the system's own.
  var startKey = '', startValue = function () { var one = CC.brandChoice && CC.brandChoice.one; return one && startKey ? one.axis.values.filter(function (v) { return 'mode:' + v.value === startKey; })[0] || null : null; };
  var startOf = function (t) { var all = savedThemes(), n = 0, k = t && (t.key != null ? t.key : t.fromKey); while (/^ts:/.test(k || '') && n++ < 20) { t = all.filter(function (x) { return 'ts:' + x.id === k; })[0]; k = t && t.fromKey; } return /^mode:/.test(k || '') ? k : ''; };
  var modeIndex = function (mode) { var own = startValue(), at = own ? MODES.indexOf(own.label) : -1; if (at >= 0) return at; var i = MODES.map(function (x) { return String(x).toLowerCase(); }).indexOf(mode); return i < 0 ? (mode === 'dark' ? Math.min(1, MODES.length - 1) : 0) : i; };
  var COLOUR_AXIS = (CC.axes || []).filter(function (a) { return a.colour && a.attr; })[0] || null;
  // A system that picks its theme with a class on the page (each theme its own, none called light or dark): the editor
  // draws the one the system starts from, in that theme's own light or dark, whatever the control center is in.
  var CLASS_AXIS = COLOUR_AXIS ? null : (CC.axes || []).filter(function (a) { return a.colour && a.classes && (a.values || []).length; })[0] || null;
  var firstOf = function () { return startValue() || CLASS_AXIS.values[0]; };
  var classOn = function (html) { var v = CLASS_AXIS && firstOf(), s = COLOUR_AXIS && startValue(); if (v && v.value) html.classList.add(v.value); if (s) html.setAttribute(COLOUR_AXIS.attr, s.value); };
  var firstSays = function () { return CLASS_AXIS ? firstOf().label : 'Light'; };   // what a colour's first field is called: the theme's own name where nothing is called light
  var axisValue = function (mode) { if (!COLOUR_AXIS) return null; var v = (COLOUR_AXIS.values || []).filter(function (x) { return new RegExp(mode, 'i').test(x.label || x.value); })[0]; return v ? v.value : null; };
  var liveHex = function (cssVar, at) {
    return hexOf((at.getPropertyValue ? at : getComputedStyle(at)).getPropertyValue(cssVar));
  };
  // What the screen shows for each colour token in each mode (the brand it is drawn in), read before any theme is on it.
  var LIVE = { light: {}, dark: {} }, MIXED = { light: {}, dark: {} };
  var readLive = function (el, mode) {
    var m = modeIndex(mode), out = LIVE[mode] = {}, mix = MIXED[mode] = {}, cs = (el.ownerDocument.defaultView || window).getComputedStyle(el);
    VARS.forEach(function (v) {
      if (!v.var || !hexOf(v.values && v.values[m])) return;
      var raw = cs.getPropertyValue(v.var).trim();
      // Made from another colour (a mix of the primary, say): it follows that colour by itself, so it is never set.
      if (/color-mix\(|var\(|calc\(/i.test(raw)) { mix[v.var] = raw; return; }
      out[v.var] = hexOf(raw) || hexOf(v.values[m]);
    });
    SPACES.forEach(function (v) { var raw = cs.getPropertyValue(v.var).trim(), n = parseFloat(raw); if (!isNaN(n)) SPACE_NOW[v.var] = { n: n, unit: /px$/.test(raw) ? 'px' : '' }; });
    SCALES.forEach(function (s) { s.of.forEach(function (v) { var x = /^(-?[\d.]+)(px|rem|em|%)$/i.exec(cs.getPropertyValue(v.var).trim() || v.values[0]); if (x) READ_NOW[v.var] = { n: +x[1], unit: x[2] }; }); });
  };
  // One setting for a whole kind of the tokens the CSS reads: the text's sizes (with the line heights written as lengths,
  // which would not follow), and the heights and inner padding components take. One that follows another there is left to it.
  // Their ends are where components still hold on a real system: larger text runs over what is under it, a lower button cuts
  // its words, and one taller than the box it was measured for loses its edges, so density only goes tighter.
  var READ_NOW = {}, SCALES = [
    { id: 'ts-text', key: 'textScale', label: 'Text size', one: 'text token', min: 85, max: 115, of: READS.filter(function (v) { return (v.sets === 'text' || v.sets === 'line') && !v.aliases && /[a-z%]$/i.test(v.values[0]); }) },
    { id: 'ts-density', key: 'density', label: 'Density', one: 'height and padding token', min: 85, max: 100, of: READS.filter(function (v) { return (v.sets === 'height' || v.sets === 'padding') && !v.aliases && /[a-z%]$/i.test(v.values[0]); }) }
  ].filter(function (s) { return s.of.length; });
  var scaled = function (v, pct) { var x = READ_NOW[v.var]; return x ? Math.round(x.n * pct / 100 * (x.unit === 'px' ? 100 : 10000)) / (x.unit === 'px' ? 100 : 10000) + x.unit : null; };
  var SPACE_NOW = {};   // each spacing token's size as the screen shows it (its breakpoint)
  var shown = function (v, mode) { return (LIVE[mode] || {})[v.var] || hexOf(v.values && v.values[modeIndex(mode)]); };
  var rootOf = function (cssVar, mode) { var m = modeIndex(mode), v = BYVAR[cssVar], n = 0; while (v && v.aliases && v.aliases[m] && BY[v.aliases[m]] && n++ < 12) v = BY[v.aliases[m]]; return v || null; };
  // A colour's family: every token drawn in its hue that is a colour of its own (no alias in the system, or one the
  // brand shown gives its own value), each moved to the new hue at its own lightness.
  var family = function (root, mode, not) {
    var h0 = shown(root, mode); if (!h0) return [];
    var c0 = toLch(h0), m = modeIndex(mode);
    if (c0.c < 0.03) return [root];   // a grey: only itself
    return VARS.filter(function (v) {
      if (!v.var || (not && not.indexOf(v) >= 0) || (MIXED[mode] || {})[v.var]) return false;
      var h = shown(v, mode); if (!h) return false;
      var own = !(v.aliases && v.aliases[m]) || ((LIVE[mode] || {})[v.var] && LIVE[mode][v.var] !== hexOf(v.values[m]));
      var c = toLch(h); return own && c.c >= Math.max(0.06, c0.c * 0.35) && hueGap(c.h, c0.h) < 22;
    });
  };
  // The new colour in a mode: in light, as given; in dark, the root's own dark lightness, the new hue, its chroma scaled
  // as the light one was.
  // WCAG contrast of two colours (their opaque part).
  var lum = function (hex) { var h = hex6(hex) || '#000000'; return [1, 3, 5].map(function (i) { var c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }).reduce(function (t, c, i) { return t + c * [0.2126, 0.7152, 0.0722][i]; }, 0); };
  var contrast = function (a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // What a colour is read against in a mode: the texts and icons each component draws on it (its own tokens beside the
  // fill that follows it), and, where it is itself a text or an icon, the app's background. Each needs WCAG AA (4.5:1).
  var pairsFor = function (tok, mode) {
    var root = rootOf(tok.v, mode); if (!root) return [];
    var m = modeIndex(mode), reaches = function (v) { var x = v, n = 0; while (x && n++ < 14) { if (x === root) return true; x = x.aliases && x.aliases[m] && BY[x.aliases[m]]; } return false; };
    var count = {}, add = function (hex, n) { hex = hex && hex6(hex); if (hex) count[hex] = (count[hex] || 0) + (n || 1); }, bg = null;
    VARS.forEach(function (v) {
      if (!v.var || !reaches(v)) return;
      var at = String(v.figma).search(/\/(background|fill|surface)(\/|$)/i);
      // A fill drawn as a tint of the colour (a mix, or see-through) is read as the background under it, not as the colour.
      // Only a fill that shows the colour itself: a tint of it (a mix, see-through) is read as what is under it, and one
      // the brand shown gives its own colour does not follow it at all.
      if (at > 0 && ((MIXED[mode] || {})[v.var] || alphaOf(shown(v, mode)) < 0.9 || hex6(shown(v, mode)) !== hex6(shown(root, mode)))) return;
      if (at > 0) {
        // The texts of the same state as the fill (a selected fill, its selected text), else the ones of no state.
        var prefix = v.figma.slice(0, at) + '/', STATES = /\/(default|hover|press|pressed|selected|active|current|focus|disabled|done|inactive|blocked|open|checked)(\/|$)/i;
        var state = (v.figma.slice(at).match(STATES) || [])[1];
        var texts = VARS.filter(function (t) { return t.figma.indexOf(prefix) === 0 && /(icon|text|label|content)/i.test(t.figma) && /colou?r$/i.test(t.figma) && !/statelayer|border|shadow/i.test(t.figma) && !reaches(t); });
        var same = state ? texts.filter(function (t) { return (t.figma.match(STATES) || [])[1] === state; }) : [];
        (same.length ? same : texts.filter(function (t) { var st = (t.figma.match(STATES) || [])[1]; return !st || /^default$/i.test(st); })).forEach(function (t) { add(shown(t, mode)); });
      } else if (/(icon|text|label|title)/i.test(v.figma) && APP_BG) bg = hex6(shown(BYVAR[APP_BG.v] || { var: APP_BG.v }, mode));
    });
    // The colours drawn on it most (each used more than a quarter as often as the most used), and the background it sits on.
    var most = Math.max.apply(null, [0].concat(Object.keys(count).map(function (k) { return count[k]; })));
    var out = Object.keys(count).filter(function (k) { return count[k] > most / 4; });
    if (bg && out.indexOf(bg) < 0) out.push(bg);
    return out;
  };
  // The colour nearest the one worked out that every pair reads at AA; when none can, the one that reads best.
  var safe = function (tok, hex, mode) {
    var pairs = pairsFor(tok, mode); if (!pairs.length) return hex;
    var score = function (h) { return Math.min.apply(null, pairs.map(function (p) { return contrast(h, p) / 4.5; })); };
    if (score(hex) >= 1) return hex;
    var c = toLch(hex), best = null, bestScore = -1;
    for (var L = 0.2; L <= 0.97; L += 0.01) {
      var h = fromLch(L, c.c, c.h), sc = score(h);
      if (sc >= 1 && (!best || bestScore < 1 || Math.abs(L - c.l) < Math.abs(toLch(best).l - c.l))) { best = h; bestScore = sc; }
      else if (bestScore < 1 && sc > bestScore) { best = h; bestScore = sc; }
    }
    return best || hex;
  };
  var inMode = function (tok, hex, mode) {
    var worked = inModeRaw(tok, hex, mode);
    return mode === 'light' ? worked : safe(tok, worked, mode);
  };
  var inModeRaw = function (tok, hex, mode) {
    if (mode === 'light') return hex6(hex);
    var r = ramp(hex, mode, tok), k = r.filter(function (x) { return x.key; })[0];
    if (k) return k.hex;
    var alone = { var: tok.v }, n = toLch(hex), cL = toLch(shown(rootOf(tok.v, 'light') || alone, 'light')), d = toLch(shown(rootOf(tok.v, mode) || alone, mode));   // no ramp to go by: the system's own dark lightness
    return fromLch(d.l, d.c * (n.c / Math.max(cL.c, 0.001)), n.h);
  };
  var recolour = function (tok, hex, mode, out, not, darkHex) {
    var root = rootOf(tok.v, mode); if (!root) { out[tok.v] = mode === 'light' ? hex6(hex) : hex6(darkHex || inMode(tok, hex, mode)); return []; }   // named by the code alone: it changes by itself
    var list = not && not.indexOf(root) >= 0 ? [root] : family(root, mode, not);
    var newRoot = mode !== 'light' && darkHex ? hex6(darkHex) : hex6(inMode(tok, hex, mode)), was0 = shown(root, mode), c0 = toLch(was0), rn = toLch(newRoot), k = rn.c / Math.max(c0.c, 0.001);
    list.forEach(function (v) {
      var was = shown(v, mode), c = toLch(was);
      // The root's own colour, wherever a token repeats it, is the new colour exactly; another shade keeps its distance.
      var now = v === root || hex6(was) === hex6(was0) ? newRoot : fromLch(Math.min(0.99, Math.max(0.01, rn.l + (c.l - c0.l))), Math.max(0, c.c * k), rn.h);
      out[v.var] = withAlpha(now, alphaOf(was));
    });
    return list;
  };
  // The reference ramp: the system's longest scale of primitives (name + step number), each step's lightness in light
  // and in dark as the screen shows it. A new colour's ramp takes the same steps at the same lightness, in its own hue,
  // its chroma highest at its own lightness and fading to the ends; the step nearest the colour is the colour itself.
  var REF = (function () {
    var groups = {};
    VARS.forEach(function (v) { var m = String(v.figma).match(/^(.*?)(\d+)$/); if (!m || !v.var || !hexOf(v.values && v.values[0])) return; (groups[m[1]] = groups[m[1]] || []).push({ step: m[2], v: v }); });
    var best = Object.keys(groups).sort(function (x, y) { return groups[y].length - groups[x].length; })[0];
    return best && groups[best].length >= 5 ? { name: best, steps: groups[best].sort(function (x, y) { return +x.step - +y.step; }) } : null;
  })();
  // How much lighter (or darker) the system draws a colour in dark than in light: its own primary's two values.
  var darkShift = function (tok) { if (!tok) return 0; var l = rootOf(tok.v, 'light'), d = rootOf(tok.v, 'dark'); return l && d ? toLch(shown(d, 'dark')).l - toLch(shown(l, 'light')).l : 0; };
  var ramp = function (hex, mode, tok) {
    if (!REF) return [];
    var n = toLch(hex), Ls = REF.steps.map(function (s) { return toLch(shown(s.v, mode)).l; });
    // The colour's own lightness in this mode: as given in light; in dark, moved as the system moves its own.
    var target = mode === 'light' ? n.l : Math.min(0.97, Math.max(0.05, n.l + darkShift(tok)));
    var key = Ls.reduce(function (k, L, i) { return Math.abs(L - target) < Math.abs(Ls[k] - target) ? i : k; }, 0);
    var span = Math.max(target, 1 - target, 0.001);
    return REF.steps.map(function (s, i) {
      if (i === key) return { step: s.step, hex: mode === 'light' ? hex6(hex) : fromLch(target, n.c, n.h), key: true };
      // The colour's chroma carried to this step's lightness: highest at the key step, none at white or black.
      var fall = Math.max(0, 1 - Math.abs(Ls[i] - target) / span);
      return { step: s.step, hex: fromLch(Ls[i], n.c * Math.pow(fall, 0.8), n.h), key: false };
    });
  };
  var nearest = function (r, hex) { var L = toLch(hex).l; return r.reduce(function (b, x) { return !b || Math.abs(toLch(x.hex).l - L) < Math.abs(toLch(b.hex).l - L) ? x : b; }, null); };
  // The tokens a field is linked to: its token, and every token whose chain reaches it (in light), as the system names them.
  var followers = function (cssVar) {
    var users = {}, grew = true; users[cssVar] = 1;
    while (grew) { grew = false; VARS.forEach(function (v) { var to = v.aliases && v.aliases[0] && BY[v.aliases[0]]; if (v.var && to && users[to.var] && !users[v.var]) { users[v.var] = 1; grew = true; } }); }
    return VARS.filter(function (v) { return v.var !== cssVar && users[v.var]; });
  };
  var linkLine = function (tok, re) {
    if (!tok) return '<p class="cc-ts-hint">Not linked: the system has no token for it.</p>';
    var self = BYVAR[tok.v] || (tok.figma ? { figma: tok.figma } : null), f = followers(tok.v), named = re ? f.filter(function (v) { return re.test(v.figma); }) : f;
    var list = re && named.length ? named : null;
    return '<p class="cc-ts-hint cc-ts-link">' + (list ? 'Changes ' + list.length + ' token' + (list.length === 1 ? '' : 's') + ' named for it, from ' : 'Changes ') + '<code>' + esc(self ? self.figma : tok.v) + '</code>' + (!list && f.length ? ' and the ' + f.length + ' token' + (f.length === 1 ? '' : 's') + ' that follow it' : '') + '</p>';
  };
  // A background in dark: moved as the system moves its own, keeping only a hint of the hue.
  var bgDark = function (hex) { var n = toLch(hex), Ld = Math.min(0.97, Math.max(0.04, n.l + darkShift(APP_BG))); return fromLch(Ld, Math.min(n.c, 0.03), n.h); };
  var live = {};   // the colours the screen shows in light before any change
  // A main colour that is a step of a ramp of its own hue moves that ramp with it. One that borrows a grey changes alone:
  // the neutrals are everyone's.
  var followsRamp = function (mode) { var r = rootOf(PRIMARY.v, mode), h = r && r !== BYVAR[PRIMARY.v] && shown(r, mode); return !!h && toLch(h).c >= 0.03; };
  var themeCss = function (b, scope, mode) {
    var set = {}, prim = [], m = modeIndex(mode);
    if (PRIMARY && b.primary && (b.primary !== (live.primary || PRIMARY.hex) || (mode !== 'light' && (b.dark || {}).primary))) prim = followsRamp(mode) ? recolour(PRIMARY, b.primary, mode, set, null, (b.dark || {}).primary) : (function () {   // a main colour that follows no ramp: every token that shows it takes the new one
      var old = hex6(shown(BYVAR[PRIMARY.v] || { var: PRIMARY.v }, mode)), to = mode === 'light' ? b.primary : (b.dark || {}).primary || inMode(PRIMARY, b.primary, mode), out = [];
      VARS.forEach(function (v) { if (v.var && hex6(shown(v, mode)) === old && toLch(old).c > 0.02 || v.var === PRIMARY.v) { set[v.var] = to; out.push(v); } }); set[PRIMARY.v] = to;   // named by the code alone, it is no variable of Figma's
      var on = ON_PRIMARY && ON_PRIMARY.var, now = on && shown(ON_PRIMARY, mode); if (on && contrast(now, to) < Math.min(4.5, contrast(now, old))) set[on] = contrast('#ffffff', to) > contrast('#000000', to) ? '#ffffff' : '#000000';
      return out; })();
    if (SECONDARY && b.secondary && (b.secondary !== (live.secondary || SECONDARY.hex) || (mode !== 'light' && (b.dark || {}).secondary))) recolour(SECONDARY, b.secondary, mode, set, prim, (b.dark || {}).secondary);
    // The neutrals stay the system's own: a new main colour never tints them.
    // A roundness reaches only what is named for it: the tokens that point at the system's radius and name a card (or a
    // button). The radius itself is shared (a screen's own frame takes the card's), so it is left as it is; only when
    // nothing is named for it is the radius itself changed.
    var radiusFor = function (tok, re, px) {
      var users = {}, grew = true; users[tok.v] = 1;
      while (grew) { grew = false; VARS.forEach(function (v) { var to = v.aliases && v.aliases[m] && BY[v.aliases[m]]; if (v.var && to && users[to.var] && !users[v.var]) { users[v.var] = 1; grew = true; } }); }
      var named = VARS.filter(function (v) { return v.var && v.var !== tok.v && users[v.var] && re.test(v.figma); });
      (named.length ? named : [BYVAR[tok.v] || { var: tok.v }]).forEach(function (v) { set[v.var] = px + 'px'; });
    };
    if (APP_BG && b.appBg && (b.appBg !== (live.appBg || APP_BG.hex) || (mode !== 'light' && (b.dark || {}).appBg))) set[APP_BG.v] = mode === 'light' ? hex6(b.appBg) : ((b.dark || {}).appBg || bgDark(b.appBg));
    // The headers' background: every header's token, in dark as set by hand, else moved as the system moves its own.
    if (HEADER_BG && b.headerBg && (hex6(b.headerBg) !== hex6(live.headerBg || HEADER_BG.hex) || (mode !== 'light' && (b.dark || {}).headerBg))) HEADER_BG.vars.forEach(function (v) { set[v] = mode === 'light' ? hex6(b.headerBg) : ((b.dark || {}).headerBg || tokenDark({ v: v }, b.headerBg)); });
    // Shadows through the system's own tokens: its switch, and on, each shadow in the system's own colour for this mode
    // (a brand that hides them draws them transparent).
    // The components draw their shadows from their own colour tokens, never from the switch, so off is every shadow's
    // colour transparent: one switch for every component with a shadow.
    if (b.shadows === false) SHADOW_COLOURS.forEach(function (v) { set[v.var] = 'transparent'; });
    if (SHADOW && (b.shadows !== shadowsOn || b.shadows)) {
      set[SHADOW.v] = b.shadows ? 'true' : 'false';
      if (b.shadows) SHADOW_COLOURS.forEach(function (v) { var own = hexOf(v.values && v.values[m]); if (own) set[v.var] = own; });
      // One colour for every shadow: the system has no shared shadow colour, only each component's, so all of them take
      // it (each keeping its own see-through); in dark, as set by hand, else moved as the system moves its own.
      // Turned on by the theme, every shadow takes it too, and the blur: the system draws some transparent or with no blur
      // (a button's, a white card's), and those would stay unseen with the switch alone.
      var turnedOn = b.shadows && !shadowsOn;
      if (b.shadows && b.shadowColour && (turnedOn || hex6(b.shadowColour) !== hex6(start.shadowColour || ''))) SHADOW_COLOURS.forEach(function (v) {
        var hex = mode === 'light' ? hex6(b.shadowColour) : ((b.dark || {}).shadowColour || tokenDark({ v: v.var }, b.shadowColour));
        var a = alphaOf(shown(v, mode) || hexOf(v.values && v.values[m]));
        set[v.var] = withAlpha(hex6(hex), a > 0 ? a : alphaOf(b.shadowColour));
      });
      if (turnedOn && b.shadowBlur != null) VARS.forEach(function (v) { if (v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma)) set[v.var] = b.shadowBlur + 'px'; });
      // A shadow's offset and spread the system has in Figma but never wrote to its CSS: one missing part and the browser
      // draws no shadow at all, so they are declared with Figma's own value.
      if (b.shadows) (CC.allVars || []).map(lightFirst).forEach(function (v) { if (v.var || !/shadow/i.test(v.figma) || !/\/(x|y|spread|blur)$/i.test(v.figma)) return; var x = String(v.values && v.values[m] != null ? v.values[m] : (v.values || [])[0]).trim(); if (/^-?[\d.]+(px)?$/.test(x)) set[varOf(v)] = /blur$/i.test(v.figma) && turnedOn && b.shadowBlur != null ? b.shadowBlur + 'px' : parseFloat(x) + 'px'; });
    }
    // The button's radius reaches every token that follows it (buttons, the menu's items…); the card's only the cards'.
    STOPS.forEach(function (st) { var hex = (b.grad || {})[st.v]; if (!hex) return; var hand = ((b.dark || {}).grad || {})[st.v]; if (hex6(hex) === hex6((live.grad || {})[st.v] || st.hex) && !(mode !== 'light' && hand)) return; set[st.v] = mode === 'light' ? hex6(hex) : (hand || tokenDark(st, hex)); });
    if (BTN && b.buttonRadius !== BTN.px) radiusFor(BTN, /./, b.buttonRadius);
    if (CARD && b.cardRadius !== CARD.px) { radiusFor(CARD, /card/i, b.cardRadius); SURFACE_R.forEach(function (v) { set[v] = b.cardRadius + 'px'; }); }
    if (BORDER && b.borderWidth != null && b.borderWidth !== BORDER.px) set[BORDER.v] = b.borderWidth + 'px';
    // Spacing: every gap, padding and margin of the system scaled alike, from the size the screen shows it at.
    if (b.spacing && b.spacing !== 100) SPACES.forEach(function (v) { var x = SPACE_NOW[v.var]; if (x) set[v.var] = Math.round(x.n * b.spacing / 100) + x.unit; });
    SCALES.forEach(function (s) { if (b[s.key] && b[s.key] !== 100) s.of.forEach(function (v) { var x = scaled(v, b[s.key]); if (x) set[v.var] = x; }); });
    // One blur for every shadow: the system's blur and each shadow's own.
    if (BLUR && b.shadowBlur != null && b.shadowBlur !== BLUR.px) VARS.forEach(function (v) { if (v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma)) set[v.var] = b.shadowBlur + 'px'; });
    if (T.typeFamily && T.typeFamily.var && b.fontFamily && b.fontFamily.toLowerCase() !== String(live.font || start.fontFamily).toLowerCase()) set[T.typeFamily.var] = '"' + b.fontFamily.replace(/"/g, '') + '", system-ui, sans-serif';
    // A gradient's own words (4.5:1) and icons (3:1), at rest and chosen, readable on its background, each moved only as
    // far as it needs; the background stays as set. Its words are the texts and icons of the parts its stem names
    // (a sidebar's background: sidebarItem/text/default/color).
    var extra = '';
    var menuStops = STOPS.filter(function (st) { return BYVAR[st.v]; });
    var stemRe = function (stem) { return new RegExp('^(?:.*/)?' + stem.replace(/[^\w]/g, '') + '[^/]*/(text|icon\\w*)/(default|selected)/colou?r$', 'i'); };
    if (menuStops.length) {
      var now = function (cssVar) { return set[cssVar] || shown(BYVAR[cssVar] || { var: cssVar }, mode); };
      var reach = function (hex, against, need) {
        var ok = function (h) { return against.every(function (a) { return contrast(h, a) >= need; }); };
        if (!hex || ok(hex)) return null;
        var c = toLch(hex), best = null, bestGap = 9;
        for (var L = 0.02; L <= 0.99; L += 0.01) { var h = fromLch(L, c.c, c.h); if (ok(h) && Math.abs(L - c.l) < bestGap) { best = h; bestGap = Math.abs(L - c.l); } }
        return best;
      };
      var bgs = menuStops.map(function (st) { return now(st.v); }).filter(Boolean);
      // The primary on a gradient reads at 3:1 on it: a colour just set stays, and the gradient's own background tokens
      // move only as far as they must.
      var brand = PRIMARY && now(PRIMARY.v);
      if (brand && b.menuLead === 'content') {
        menuStops.forEach(function (st) { var bg = now(st.v), moved = reach(bg, [brand], 3); if (moved) set[st.v] = withAlpha(moved, alphaOf(bg)); });
        bgs = menuStops.map(function (st) { return now(st.v); }).filter(Boolean);
      }
      GRADIENTS.forEach(function (g) {
        var on = g.stops.filter(function (st) { return BYVAR[st.v]; }).map(function (st) { return now(st.v); }).filter(Boolean), re = stemRe(g.stem); if (!on.length) return;
        VARS.forEach(function (v) {
          if (!v.var || !re.test(v.figma)) return;
          var cur = now(v.var); if (!cur || alphaOf(cur) < 0.9) return;
          var fixed = reach(cur, on, /\/text\//i.test(v.figma) ? 4.5 : 3); if (fixed) set[v.var] = fixed;
        });
      });
    }
    var tk = b.tokens || {}, applyTok = function () {
      // Pointed at one of the system's colours, as Figma links a variable: each mode its own (a single name, as a theme saved
      // it before, is both), and a mode with none keeps what the system links it to.
      Object.keys(tk.alias || {}).forEach(function (k) { var to = linkIn(tk.alias[k], mode); if (to) set[k] = 'var(' + to + ')'; });
      Object.keys(tk.all || {}).forEach(function (k) { set[k] = tk.all[k]; });
      if (mode !== 'light') Object.keys(tk.light || {}).forEach(function (k) { if (!(tk[mode] || {})[k] && BYVAR[k]) set[k] = tokenDark({ v: k }, tk.light[k]); });
      Object.keys(tk[mode] || {}).forEach(function (k) { set[k] = tk[mode][k]; });
    };
    applyTok();
    // Every token whose chain reaches a changed one, declared again here (pointing on, as in the system).
    var changed = {}; LISTED.forEach(function (v) { if (set[v.var]) changed[v.figma] = 1; });
    var lines = [], grew = true;
    // One the brand shown writes its own way (a mix of the primary, its own colour) keeps the brand's: declared again
    // here it would lose it.
    var brandOwn = function (v) { return (MIXED[mode] || {})[v.var] || ((LIVE[mode] || {})[v.var] && hexOf(v.values && v.values[m]) && LIVE[mode][v.var] !== hexOf(v.values[m])); };
    while (grew) { grew = false; LISTED.forEach(function (v) { var to = !v.fallback && v.aliases && v.aliases[v.fromCss ? 0 : m]; if (to && changed[to] && !changed[v.figma] && BY[to] && BY[to].var && !brandOwn(v)) { changed[v.figma] = 1; lines.push(v.var + ': var(' + BY[to].var + ')'); grew = true; } }); }
    SHADOW_ALL.forEach(function (v) { set[v] = b.shadows ? 'true' : 'false'; });   // every switch, whatever the default
    applyTok();   // a component's own change wins over the theme's wider ones (its shadow on, say)
    var decl = Object.keys(set).map(function (k) { return k + ': ' + set[k]; }).concat(lines);
    // A text style's token at a breakpoint: declared where the screen is at that breakpoint (its mode's attribute, on
    // the screen or inside it), so each breakpoint keeps its own size.
    var BP_AXIS = (CC.axes || []).filter(function (a) { return !a.colour && a.attr && (a.values || []).some(function (x) { return /^(desktop|laptop|tablet|phone|mobile)$/i.test(x.label); }); })[0] || null;
    Object.keys(tk.bp || {}).forEach(function (v) {
      Object.keys(tk.bp[v]).forEach(function (bp) {
        var val = tk.bp[v][bp], av = bp && BP_AXIS && (BP_AXIS.values || []).filter(function (x) { return String(x.label).toLowerCase() === bp.toLowerCase(); })[0];
        if (av && !av.value) { extra += '\n' + scope + ':not([' + BP_AXIS.attr + ']), ' + scope + '[' + BP_AXIS.attr + '=""] { ' + v + ': ' + val + '; }'; return; }
        if (!bp || !av) { extra += '\n' + scope + ' { ' + v + ': ' + val + '; }'; return; }
        extra += '\n' + scope + '[' + BP_AXIS.attr + '="' + av.value + '"], ' + scope + ' [' + BP_AXIS.attr + '="' + av.value + '"] { ' + v + ': ' + val + '; }';
      });
    });
    // Only the system's own tokens, never a rule of the editor's: everything a theme says is a token's value.
    return scope + ' { ' + decl.join('; ') + (decl.length ? ';' : '') + ' }' + extra;
  };

  // What a preview is drawn at: its breakpoint, then light or dark, the one pair of switches of every preview.
  var SIZE_AXIS = (CC.axes || []).filter(function (a) { return !a.colour && a.attr && (a.values || []).some(function (x) { return /^(desktop|laptop|tablet|phone|mobile)$/i.test(x.label); }); })[0] || null;
  var SIZE_W = { desktop: 0, laptop: 1024, tablet: 768, phone: 390, mobile: 390 };
  var viewSwitches = function (bp, md) {
    var of = function (what, items, say, on) { return CC.viewSwitchHTML(items, say, on).replace('<span class="', '<span data-seg="' + what + '" class="'); };
    return (SIZE_AXIS ? of('bp', SIZE_AXIS.values.map(function (x) { return { v: x.value, label: x.label, mark: x.label.toLowerCase().replace('mobile', 'phone') }; }), 'Breakpoint', bp) : '') + (COLOUR_AXIS ? of('mode', [{ v: 'light', label: 'Light', mark: 'light' }, { v: 'dark', label: 'Dark', mark: 'dark' }], 'Mode', md) : '');
  };

  // The controls, in the page's own rows (a name on the left, its control on the right).
  // under: what goes below the row's label and field, across its whole width (the spacing's list of tokens).
  var NEEDED = ['ts-url', 'ts-file', 'ts-ref-name', 'ts-refs', 'ts-name'];   // From scratch asks for a name alone: the rest starts as the theme it is made from
  var row = function (label, id, control, hint, under) { return '<div class="pg-ctl' + (under ? ' cc-ts-has-under' : '') + '"><label class="cc-mode-label" for="' + id + '">' + esc(label) + (NEEDED.indexOf(id) >= 0 ? ' <span class="cc-te-req">Required</span>' : '') + '</label><div class="cc-ts-field">' + control + (hint ? '<p class="cc-ts-hint">' + esc(hint) + '</p>' : '') + '<p class="cc-ts-error" id="' + id + '-error" hidden></p></div>' + (under || '') + '</div>'; };
  // On or off: the playground's own switch (pg-switch), so a switch reads the same everywhere on the page.
  var toggle = function (attrs, on) { return '<button type="button" class="pg-switch" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"' + attrs + '></button>'; };
  // What the column edits: the theme's main settings, or every token of the system.
  // The very tabs a component's page has (CC.tabs), each naming the view it opens.
  var PAGE_MODE = function () { return CLASS_AXIS ? 'light' : document.documentElement.getAttribute('data-cc-scheme') === 'dark' ? 'dark' : 'light'; };
  // The editor's three parts are the page's one tabs, each told what it opens and which is on.
  var viewTabs = function (on) {
    var box = document.createElement('div'); box.innerHTML = CC.tabsHTML([{ v: 'base', label: 'Basics' }, { v: 'all', label: 'Tokens' }, { v: 'comp', label: 'Components' }]);
    var row = box.firstElementChild; row.classList.add('cc-te-views', 'cc-tabs--fill'); row.setAttribute('aria-label', 'What to edit');
    Array.prototype.forEach.call(row.children, function (t) { var v = t.getAttribute('data-v'); t.removeAttribute('data-v'); t.setAttribute('data-te-view', v); t.classList.toggle('is-on', v === on); t.setAttribute('aria-selected', String(v === on)); t.tabIndex = v === on ? 0 : -1; });
    return box.innerHTML;
  };
  var seg = function (name, opts, on) { return '<div class="cc-switch cc-switch--default cc-ts-seg" role="group" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(o[0]) === String(on)) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; };
  // A choice: the guide's own dropdown (as its Theme choice), drawn over a select that keeps the value.
  var select = function (id, opts, on, label) { return '<span class="cc-hidden-text" id="' + id + '-label">' + esc(label) + '</span><span class="cc-dd cc-ts-dd"><select id="' + id + '" class="cc-input cc-select-native" tabindex="-1" aria-hidden="true">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(on) ? ' selected' : '') + (o[2] ? ' disabled title="' + esc(o[2]) + '"' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></span>'; };
  // Why a product is in the list and cannot be chosen: a theme is drawn on a copy of its screens, and this page has none.
  var NO_SCREENS = 'No screens to draw a theme on: this product is read from its repository';
  // Every number field gets a − before it and a + after it, a step of the field's own each (its step, else 1), for
  // changes finer than typing; the field then tells the form as typing does.
  var MINUS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 8h8"/></svg>';
  var stepId = 0, steppers = function (root) {
    Array.prototype.forEach.call(root.querySelectorAll('.cc-ts-num'), function (box) {
      if (box._steps) return; box._steps = true;
      var inp = box.querySelector('input[type="number"]'); if (!inp) return;
      var name = inp.getAttribute('aria-label') || 'value';
      // The field is a label: a click on it goes to its input, never to the first button inside it (the −).
      if (box.tagName === 'LABEL') { if (!inp.id) inp.id = 'ts-num-' + (++stepId); box.htmlFor = inp.id; }
      box.insertAdjacentHTML('afterbegin', '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn" data-step="-1" aria-label="Less ' + esc(name) + '">' + MINUS + '</button>');
      // Its reset arrow inside it, after the value, as a colour's is (it was beside the field).
      var rs = box.nextElementSibling; if (rs && rs.classList.contains('cc-ts-auto')) box.appendChild(rs);
      box.insertAdjacentHTML('beforeend', '<button type="button" class="cc-btn cc-btn--icon cc-ts-step-btn" data-step="1" aria-label="More ' + esc(name) + '">' + PLUS + '</button>');
    });
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cc-ts-step-btn[data-step]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var inp = b.parentNode.querySelector('input[type="number"]'); if (!inp || inp.disabled) return;
    var step = parseFloat(inp.getAttribute('data-by')) || parseFloat(inp.step) || 1, min = inp.min !== '' ? parseFloat(inp.min) : -Infinity, max = inp.max !== '' ? parseFloat(inp.max) : Infinity;
    var v = Math.min(max, Math.max(min, Math.round(((parseFloat(inp.value) || 0) + step * +b.getAttribute('data-step')) * 1000) / 1000));
    inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, true);
  // The space bar held, for panning the preview (read by each preview's frame).
  var spaceKey = function (on) { return function (e) { if (e.code === 'Space') window._tsSpace = on; }; };
  window.addEventListener('keydown', spaceKey(true), true); window.addEventListener('keyup', spaceKey(false), true); window.addEventListener('blur', function () { window._tsSpace = false; });
  var dropdowns = function (root) { if (!CC.customSelect) return; Array.prototype.forEach.call(root.querySelectorAll('select.cc-select-native'), function (sel) { if (!sel._dd) sel._dd = CC.customSelect(sel, sel.id + '-label'); }); };
  var RESET = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M3 3v2.5h2.5"/></svg>';
  var colourField = function (id, v, mode) {
    var dark = mode === 'Dark', hand = dark && !!v;
    return '<label class="cc-ts-colour cc-input"><input type="color" id="' + id + '" value="' + esc(hex6(v) || '#000000') + '" aria-label="' + esc(mode) + ' colour"><input type="text" class="cc-ts-hex" id="' + id + '-hex" value="' + esc(v || '') + '" spellcheck="false" aria-label="' + esc(mode) + ' hex"' + (dark ? ' placeholder="Auto"' + (hand ? ' data-hand="1"' : '') : '') + '>' +
      (!dark ? '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-undo="' + esc(id) + '" title="Back to where it started" aria-label="Back to the colour it started from" hidden>' + RESET + '</button>' : '') +
      (dark ? '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-auto="' + esc(id) + '" title="Back to where it started" aria-label="Back to the dark colour it started from" hidden>' + RESET + '</button>' : '') +
      '<span class="cc-ts-mode-tag">' + esc(mode) + '</span></label>';
  };
  // A colour in light and in dark: dark is worked out from light, and can be set by hand (emptied, it is worked out again).
  var colour = function (id, v, d) { return '<div class="cc-ts-pair">' + colourField(id, v, firstSays()) + (COLOUR_AXIS ? colourField(id + '-d', d || '', 'Dark') : '') + '</div>'; };
  var rampHTML = function (r, label) { return '<div class="cc-ts-ramp" role="img" aria-label="' + esc(label) + '"><span class="cc-ts-ramp-label">' + esc(label) + '</span>' + r.map(function (x) { return '<span class="cc-ts-step' + (x.key ? ' is-key' : '') + '" style="background:' + x.hex + '" title="' + esc(x.step + ' · ' + x.hex) + '"></span>'; }).join('') + '</div>'; };
  // A radius: a slider from square to round, its size beside it, the system's own sizes marked under it.
  var slider = function (id, v, label, max, step, unit, min, held) {   // held: the number stays inside the slider's ends too
    max = max || 40; step = step || 1; unit = unit || 'px'; min = min || 0;
    if (unit === 'px') v = Math.round(+v || 0);   // whole pixels, as every px field is
    var marks = (max === 40 && /-r$/.test(id) ? radii : []).filter(function (r) { return r.px <= max; }).map(function (r) { return '<option value="' + r.px + '" label="' + esc(r.px + 'px') + '"></option>'; }).join('');
    return '<span class="cc-ts-range"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(v) + '" list="' + id + '-marks" aria-label="' + esc(label) + '"><label class="cc-ts-num cc-input"><input type="number" class="cc-ts-hex" id="' + id + '-num" min="' + (held ? min : 0) + '" max="' + (held ? max : 999) + '" step="' + step + '" value="' + esc(v) + '" aria-label="' + esc(label) + ' in ' + unit + '"><span class="cc-ts-mode-tag" aria-hidden="true">' + unit + '</span></label><button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-undo="' + id + '" title="Back to where it started" aria-label="' + esc(label) + ' back to where it started" hidden>' + RESET + '</button></span><datalist id="' + id + '-marks">' + marks + '</datalist>';
  };

  // A file to choose: the page's own button, which opens the browser's list, with the name of what was chosen beside it.
  var chooser = function (id, types, many) { return '<div class="cc-te-acts"><input type="file" class="cc-hidden-text" id="' + id + '" accept="' + types + '"' + (many ? ' multiple' : '') + ' tabindex="-1">' + CC.sysButton('button', many ? 'Choose files' : 'Choose the file', ' data-te-choose="' + id + '"') + '<span class="cc-te-chosen" data-te-chosen="' + id + '"></span></div>'; };
  var many = function (n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); };

  // What a file said that the editor cannot fill by itself, over the theme's main settings: each token the system has no
  // name for, with its value, to be placed on one of the system's by a person, and each value not read, with why.
  var filled = null;
  var valueSays = function (x) { var h = hexOf(x); return (h ? '<span class="cc-ts-chip-swatch" style="background:' + esc(h) + '"></span>' : '') + '<span class="cc-te-val">' + esc(x == null ? 'none' : x) + '</span>'; };
  var placeField = function (u, i, v) {
    return v ? '<div class="cc-ts-chipfield cc-input"><button type="button" class="cc-ts-alias-chip" data-te-place="' + i + '" title="' + esc(v.figma) + ': choose another token"><span class="cc-ts-chip"><span>' + esc(String(v.figma).split('/').join(' / ')) + '</span></span></button><button type="button" class="cc-btn cc-btn--icon cc-ts-link-btn" data-te-unplace="' + i + '" title="Take it off this token" aria-label="Take ' + esc(u.label + ' off ' + v.figma) + '">' + UNLINK + '</button></div>'
      : CC.sysButton('button', 'Choose a token', ' data-te-place="' + i + '" aria-haspopup="listbox" aria-label="Choose a token for ' + esc(u.label) + '"');
  };
  var SHOWN = 8, fileSays = function () {
    if (!filled) return '';
    var r = filled.read, left = r.unmatched, no = r.unread, notes = [many(r.filled.length, 'token') + ' of ' + filled.file + (r.filled.length === 1 ? ' is' : ' are') + ' filled in, over ' + filled.over + '.'];
    if (r.oneMode && COLOUR_AXIS) notes.push('It says nothing for dark, so dark stays as ' + filled.over + ' has it.');
    if (r.leftModes.length) notes.push('Left out, since this system has no such mode: ' + r.leftModes.join(', ') + '.');
    return '<div class="cc-te-file"><p class="cc-ts-hint" role="status">' + esc(notes.join(' ')) + '</p>' +
      (left.length ? '<p class="cc-ts-tok-group">To place <span class="cc-count">' + left.length + '</span></p><p class="cc-ts-hint">No token a theme can set has ' + (left.length === 1 ? 'this name' : 'these names') + '. Choose the one each is for. One left here is not in the theme.</p>' +
        left.map(function (u, i) { return '<div class="pg-ctl cc-ts-tok cc-te-place"' + (i >= SHOWN ? ' hidden' : '') + '><div class="cc-mode-label"><span class="cc-te-name">' + esc(u.label) + '</span><span class="cc-te-says">' + valueSays(u.value) + '</span></div><div class="cc-ts-field cc-ts-tok-field" data-te-at="' + i + '">' + placeField(u, i) + '</div><p class="cc-ts-error" hidden></p></div>'; }).join('') + (left.length > SHOWN ? CC.sysButton('button', 'Show all ' + left.length, ' data-te-more') : '') : '') +
      (no.length ? '<p class="cc-ts-tok-group">Not read <span class="cc-count">' + no.length + '</span></p><p class="cc-ts-hint">Kept as ' + esc(filled.over) + ' has ' + (no.length === 1 ? 'it' : 'them') + '.</p><ul class="cc-ts-affects-list cc-te-unread">' + no.map(function (x) { return '<li><span class="cc-te-name">' + esc(x.label) + '<span class="cc-te-says">' + valueSays(x.value) + '</span></span><span class="cc-te-why">' + esc(x.why) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<p class="cc-ts-tok-group">The theme</p></div>';
  };
  // The system as the reader matches a file against it: its tokens, their modes with what switches each, and its themes.
  var systemSays = function () {
    var seen = {}, axes = [], same = function (a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); };
    LISTED.forEach(function (v) {
      var m = v.modes || [], k = m.join('|'); if (m.length < 2 || seen[k]) return; seen[k] = 1;
      var ax = (CC.axes || []).filter(function (a) { return m.some(function (n) { return (a.values || []).some(function (x) { return same(x.label, n); }); }); })[0];
      axes.push(m.map(function (n, i) { var x = ax && ax.values.filter(function (y) { return same(y.label, n); })[0]; return { name: n, cssSelector: x && x.value ? (ax.attr ? 'data:' + ax.attr + '=' + x.value : 'class:' + x.value) : !i || x ? 'root' : 'unsaid' }; }));
    });
    return { vars: LISTED, axes: axes, themes: ((CC.brands && CC.brands.list) || []).map(function (b) { return { key: b.key, name: b.name }; }) };
  };
  // A token's values from a file as the editor keeps them: light, dark, and a size at each screen. left: a mode it has no
  // field for, where the file says something else than the system.
  var heldAs = function (x, v) {
    var out = { bp: {}, left: [] }, L = MODES[modeIndex('light')], D = COLOUR_AXIS ? MODES[modeIndex('dark')] : null; if (x.all != null) { out.light = x.all; if (D) out.dark = x.all; }
    Object.keys(x.modes).forEach(function (m) {
      var at = (v.modes || []).indexOf(m), size = SIZE_AXIS && SIZE_AXIS.values.some(function (y) { return String(y.label).toLowerCase() === m.toLowerCase(); });
      if (m === L) out.light = x.modes[m]; else if (m === D) out.dark = x.modes[m];
      else if (x.modes[m] === String((v.values || [])[at])) return; else if (size) out.bp[m] = x.modes[m]; else out.left.push({ label: x.label || v.figma, value: x.modes[m], why: 'For ' + m + ', which has no field here' });
    });
    return out;
  };
  // The editor opened with what a file says over the theme it starts from (at, as the Themes page lists it): that theme's
  // own changes first, then the file's, each read back into the editor's fields against the theme under them all.
  var arrived = null;   // { name, text }: what the engine read from Figma and opened the page with
  var openFilled = function (read, at, file, from) {
    var b = null, notHeld = [];
    readBase(at.base || '', function () {
      var css = at.css || (at.brief ? themeCss(at.brief, 'x', 'light') : ''), plain = String(css).replace(/[^{}]+\{[^{}]*\}/g, function (r) { return SIZE_AXIS && r.split('{')[0].indexOf('[' + SIZE_AXIS.attr) >= 0 ? '' : r; });
      var sets = at.brief ? { light: declsIn(themeCss(at.brief, 'x', 'light').split('\n')[0]), dark: declsIn(themeCss(at.brief, 'x', 'dark').split('\n')[0]) } : setsOf(plain), bp = JSON.parse(JSON.stringify(((at.brief || {}).tokens || {}).bp || {}));
      read.filled.forEach(function (f) { var v = BYVAR[f.var], h = v && heldAs(f, v); if (!h) return; if (h.light != null) sets.light[f.var] = h.light; if (h.dark != null) sets.dark[f.var] = h.dark; if (Object.keys(h.bp).length) bp[f.var] = Object.assign(bp[f.var] || {}, h.bp); notHeld = notHeld.concat(h.left); });
      b = readBack('', sets); b.tokens.bp = bp;
    }, startOf({ key: at.key }));
    var taken = savedThemes().concat((CC.brands && CC.brands.list) || []).some(function (x) { return String(x.name).toLowerCase() === read.name.toLowerCase(); });
    open(from, 'scratch', null, { name: at.name, key: at.key, base: at.base || '', brief: b, filled: { file: file, over: at.name, name: taken ? '' : read.name, read: Object.assign({}, read, { unread: read.unread.concat(notHeld) }) } });
  };

  // The setting the font comes from, said where a system's Sass says it for certain (sass-settings.mjs).
  var SASS = function () { var f = (EDITOR.settings || {}).font; return !f ? '' : ' The font family is ' + (f.key ? f.key + ' in ' : '') + f.name + ' of ' + f.from + ', in Sass.'; };
  var body = function () {
    var famIdx = families.map(function (f) { return f.toLowerCase(); }).indexOf(String(brief.fontFamily || '').toLowerCase()), famKnown = famIdx >= 0; if (famKnown) brief.fontFamily = families[famIdx];
    var screens = previewScreens();
    var screenKey = (screens.filter(function (s) { return s.key === draft.screen; })[0] || screens[0] || {}).key;
    var form = '<div class="cc-ts">' +
      '<div class="pg-inspect cc-token-card" data-pane="figma"' + (source === 'figma' ? '' : ' hidden') + '><div class="pg-controls">' +
        '<div class="cc-te-ask"><p class="cc-ts-hint cc-te-lead">Reads the file\'s variables, not its components, and matches them by name to this system\'s tokens. The editor then opens filled in.</p>' +
        row('Figma link', 'ts-url', '<input type="url" class="cc-input" id="ts-url" value="' + esc(draft.url || '') + '" placeholder="Paste the file\'s link">') +
        '<div class="pg-ctl cc-te-go"><div class="cc-ts-field">' + CC.sysButton('button', 'Read from Figma', ' data-te-ask data-tone="primary"') + '<span class="cc-decide-said"></span></div></div>' +
        '<div class="pg-ctl cc-te-alone"><span class="cc-mode-label">Without an agent</span><div class="cc-ts-field"><p class="cc-ts-hint">One command in a terminal does the same.</p><div class="cc-te-acts">' + CC.sysButton('button', 'Copy command', ' data-te-copy') + '<span class="cc-hidden-text" role="status"></span></div></div></div></div>' +
        '<p class="cc-ts-error" id="ts-fig-read-error" role="alert" hidden></p>' +
        '<div class="cc-te-read"></div>' +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="file"' + (source === 'file' ? '' : ' hidden') + '><div class="pg-controls">' +
        row('Tokens file', 'ts-file', chooser('ts-file', '.json,.css,.scss,.zip,application/json,text/css,application/zip', true), 'JSON (DTCG or Tokens Studio), CSS, the system\'s own token files, or a .zip of them. Several at once when a theme has several. They are read here and stay on your computer.') +
        '<div class="cc-te-read"></div>' +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="references"' + (source === 'references' ? '' : ' hidden') + '><div class="pg-controls">' +
        row('Name', 'ts-ref-name', '<input type="text" class="cc-input" id="ts-ref-name" maxlength="60" value="' + esc(draft.name || '') + '" placeholder="Name this theme">') +
        row('Pictures', 'ts-refs', '<input type="file" class="cc-input" id="ts-refs" accept="image/*" multiple>', 'Screens, moodboards or brand pictures. Reading them into a theme comes next.') +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card cc-ts-pick" data-pane="scratch"' + (source === 'scratch' ? '' : ' hidden') + '></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="scratch"' + (source === 'scratch' ? '' : ' hidden') + '><div class="pg-inspect-head cc-ts-pick-head">' + viewTabs('base') + '</div><div class="pg-controls">' + fileSays() +
        row('Name', 'ts-name', '<input type="text" class="cc-input" id="ts-name" maxlength="60"' + (editing && editing.of != null ? ' readonly' : '') + ' value="' + esc(brief.name || (madeFrom ? '' : draft.name) || '') + '" placeholder="Name this theme">') +
        row('Font family', 'ts-font', select('ts-font', families.slice().sort(function (x, y) { return x.localeCompare(y, 'en', { sensitivity: 'base' }); }).map(function (f) { return [f, f]; })   /* A to Z (the owner's, 16 November 2026), Other… after them all */.concat([['other', 'Other…']]), famKnown ? brief.fontFamily : 'other', 'Font family') +
          '<input type="text" class="cc-input" id="ts-font-other" value="' + esc(famKnown ? '' : brief.fontFamily) + '" placeholder="Name the font family"' + (famKnown ? ' hidden' : '') + '>') +
        row('Primary colour', 'ts-primary', colour('ts-primary', brief.primary, (brief.dark || {}).primary)) +
        row('Secondary colour', 'ts-secondary', colour('ts-secondary', brief.secondary, (brief.dark || {}).secondary)) +
        (APP_BG ? row('App background', 'ts-bg', colour('ts-bg', brief.appBg, (brief.dark || {}).appBg)) : '') +
        (HEADER_BG ? row('Header background', 'ts-hbg', colour('ts-hbg', brief.headerBg || start.headerBg, (brief.dark || {}).headerBg)) : '') +
        STOPS.map(function (st) { return row(st.label, st.id, colour(st.id, (brief.grad || {})[st.v] || st.hex, ((brief.dark || {}).grad || {})[st.v])); }).join('') +
        row('Button roundness', 'ts-btn-r', slider('ts-btn-r', brief.buttonRadius, 'Button roundness')) +
        row('Card roundness', 'ts-card-r', slider('ts-card-r', brief.cardRadius, 'Card roundness')) +
        (SPACES.length ? row('Spacing', 'ts-space', slider('ts-space', brief.spacing || 100, 'Spacing', 200, 5, '%', 50), null, '<details class="cc-ts-affects" id="ts-space-affects"><summary></summary><ul class="cc-ts-affects-list"></ul></details>') : '') +
        SCALES.map(function (s) { return row(s.label, s.id, slider(s.id, brief[s.key] || 100, s.label, s.max, 5, '%', s.min, true), null, '<details class="cc-ts-affects" id="' + s.id + '-affects"><summary></summary><ul class="cc-ts-affects-list"></ul></details>'); }).join('') +
        (BORDER ? row('Border thickness', 'ts-border', slider('ts-border', brief.borderWidth, 'Border thickness', 8, 1)) : '') +
        '<div class="pg-ctl"><span class="cc-mode-label" id="ts-shadows-label">Shadows</span><div class="cc-ts-field">' + toggle(' data-sw="shadows" aria-labelledby="ts-shadows-label"', brief.shadows !== false) + '</div></div>' +
        (BLUR ? row('Shadow blur', 'ts-blur', slider('ts-blur', brief.shadowBlur, 'Shadow blur', 40, 1)) : '') +
        (SHADOW_COLOURS.length ? row('Shadow colour', 'ts-shc', colour('ts-shc', brief.shadowColour || start.shadowColour, (brief.dark || {}).shadowColour)) : '') +
        '<p class="cc-ts-hint" id="ts-not-here" hidden></p>' +
      '</div></div>' +
      '<p class="cc-info cc-ts-done" role="status" hidden></p>' +
    '</div>';
    // Nothing of the system can be drawn: said, never a blank place beside the form.
    var preview = !screens.length ? '<div class="cc-ts-preview cc-ts-none"><p class="cc-empty"><span class="cc-empty-title">Nothing to preview</span><span class="cc-empty-hint">None of the system\u2019s components could be drawn from its code. What you change is still saved in the theme.</span></p></div>' : '<div class="cc-ts-preview pg-inspect cc-token-card"><div class="pg-inspect-head cc-ts-preview-head"><span class="cc-te-pv-w">' + select('cc-te-show', [['', 'Components']].concat((CC.products || []).filter(function (x) { return x.page != null; }).map(function (x) { return [x.key, x.name]; })).concat((CC.products || []).filter(function (x) { return x.page == null; }).map(function (x) { return ['none:' + x.key, x.name, NO_SCREENS]; })), '', 'Preview').replace('cc-hidden-text', 'cc-hidden-text cc-dd-named') + '</span>' + '<span class="cc-te-pv-n">Preview</span><span class="cc-switch cc-switch--default cc-ts-seg cc-te-pv-s" role="group" aria-label="What the preview shows" hidden><button type="button" data-te-scope="only" aria-pressed="true">Affected<span class="cc-count"></span></button><button type="button" data-te-scope="all" aria-pressed="false">Everything</button></span>' +
        (screens.length > 1 ? select('ts-screen', screens.map(function (s) { return [s.key, s.title || s.key]; }), screenKey, 'Screen') : screens[0].key === 'cc-row' || screens[0].key === 'cc-specimen' ? '' : '<span>' + esc(screens[0].title || screens[0].key) + '</span>') +
        CC.sysButton('button', '', ' data-te-insp aria-pressed="false" aria-label="Inspect" title="Inspect: pick a component in the product to change it"', 'cc-te-insp', null, '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3"/><rect x="5.5" y="5.5" width="5" height="5" rx="1"/></svg>') + viewSwitches('', PAGE_MODE()) + (document.fullscreenEnabled ? CC.sysButton('button', '', ' data-ts-full aria-pressed="false" aria-label="Full screen" title="Full screen"', 'cc-ts-full', null, FULL_ICON) : '') + '</div><div class="cc-ts-stage"><div class="cc-ts-screen" data-screen="' + esc(screenKey) + '"></div></div>' + CC.zoomHTML() + '</div>';
    return '<div class="cc-ts-split' + (source === 'figma' || source === 'file' ? ' is-reading' : '') + '">' + form + preview + '</div>';
  };

  var editing = null;   // the saved theme being edited, else null (a new one)
  var madeFrom = null, madeKey = null;   // the name of the theme a new one was started from, and its key, kept with it
  // like: a theme to start a new one from ({ base, brief }, what it is over and what it sets); its name is left to be given.
  // What a theme sets, as the editor's own choices. One made here holds them (its brief). One kept only as the values it
  // gives its tokens (a file written by hand, or by another tool) is read back into them against its base: its font, its
  // colours in light and dark, its roundness and border each in their field, and every other value it gives a token kept
  // as that token's own, so what is drawn and saved from them is what the theme draws, value by value.
  var READ_BACK = {};
  var briefOf = function (t) {
    if (!t) return null; if (t.brief) return t.brief; if (!t.css) return null;
    var key = (t.base || '') + '|' + startOf(t) + '|' + t.css;
    if (!READ_BACK[key]) readBase(t.base, function () { READ_BACK[key] = readBack(t.css); }, startOf(t));
    return JSON.parse(JSON.stringify(READ_BACK[key]));
  };
  var setsOf = function (css) {
    var out = { light: {}, dark: {} }, dark = COLOUR_AXIS && axisValue('dark'), light = COLOUR_AXIS && axisValue('light');
    String(css).replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, function (_, sel, body) {
      var is = function (v, x) { return !!v && x.indexOf('[' + COLOUR_AXIS.attr + '="' + v + '"]') >= 0; }, not = (sel.match(/:not\([^)]*\)/g) || []).join(' '), rest = sel.replace(/:not\([^)]*\)/g, '');
      var at = is(dark, rest) ? ['dark'] : is(light, rest) || is(dark, not) ? ['light'] : ['light', 'dark'];
      at.forEach(function (md) { Object.assign(out[md], declsIn(body)); });
    });
    return out;
  };
  var readBack = function (css, said) {
    var sets = said || setsOf(css), b = Object.assign({}, start, { dark: { grad: {} }, grad: {}, tokens: { light: {}, dark: {}, all: {}, text: {}, bp: {}, detached: {}, alias: {} } });
    // What a token is drawn as with these values on the base, its links followed.
    var drawn = function (set, n, md, deep) {
      var x = set[n], to = x != null && (String(x).match(/^var\((--[\w-]+)\)$/) || [])[1]; if (deep > 12) return null; if (to) return drawn(set, to, md, (deep || 0) + 1); if (x != null) return x;
      var v = BYVAR[n], m = modeIndex(md); if (!v) return null; if ((MIXED[md] || {})[n]) return MIXED[md][n];
      var link = v.aliases && v.aliases[m] && BY[v.aliases[m]], own = (LIVE[md] || {})[n], says = v.values && v.values[m];
      return link && link.var && !(own && hexOf(says) && own !== hexOf(says)) ? drawn(set, link.var, md, (deep || 0) + 1) : own || (says == null ? null : says);
    };
    var plain = function (n, x) { return x == null ? '' : FONT && n === FONT.v ? firstFamily(x).toLowerCase() : hexOf(x) || String(x).replace(/["']/g, '').replace(/\s+/g, ' ').replace(/^(-?[\d.]+)px$/, '$1').trim().toLowerCase(); };
    var colour = function (v) { return { light: hexOf(drawn(sets.light, v, 'light')), dark: hexOf(drawn(sets.dark, v, 'dark')), was: hexOf(drawn({}, v, 'light')), wasDark: hexOf(drawn({}, v, 'dark')) }; };
    [['primary', PRIMARY], ['secondary', SECONDARY], ['appBg', APP_BG], ['headerBg', HEADER_BG]].forEach(function (x) {
      if (!x[1]) return; var c = colour(x[1].v); if (c.light) b[x[0]] = c.light; if (c.dark && (c.light !== c.was || c.dark !== c.wasDark)) b.dark[x[0]] = c.dark;
    });
    STOPS.forEach(function (st) { var c = colour(st.v); if (c.light) b.grad[st.v] = c.light; if (c.dark && (c.light !== c.was || c.dark !== c.wasDark)) b.dark.grad[st.v] = c.dark; });
    if (FONT) b.fontFamily = firstFamily(sets.light[FONT.v]) || live.font || b.fontFamily;
    [['buttonRadius', BTN], ['cardRadius', CARD], ['borderWidth', BORDER]].forEach(function (x) { var n = x[1] && parseFloat(drawn(sets.light, x[1].v, 'light')); if (x[1] && !isNaN(n)) b[x[0]] = Math.max(0, Math.round(n)); });
    if (SHADOW && sets.light[SHADOW.v] != null) b.shadows = /^(true|1)$/i.test(sets.light[SHADOW.v]);
    // Then what those choices alone would draw otherwise than the theme does, token by token: the values it gives first,
    // then its links, then what its base has and the choices would move.
    [function (md, n) { return sets[md][n] != null && !/^var\(/.test(sets[md][n]); }, function (md, n) { return sets[md][n] != null; }, function () { return true; }, function () { return true; }].forEach(function (now) {
      ['light', 'dark'].forEach(function (md) {
        var made = declsIn(themeCss(b, 'x', md)), names = {}; [sets[md], made, BYVAR].forEach(function (o) { Object.keys(o).forEach(function (n) { names[n] = 1; }); });
        Object.keys(names).forEach(function (n) {
          var want = drawn(sets[md], n, md); if (!now(md, n) || want == null || plain(n, want) === plain(n, drawn(made, n, md))) return;
          var to = (String(sets[md][n] || '').match(/^var\((--[\w-]+)\)$/) || [])[1];
          if (to && BYVAR[to]) { b.tokens.alias[n] = Object.assign({}, b.tokens.alias[n]); b.tokens.alias[n][md] = to; delete b.tokens[md][n]; } else { b.tokens[md][n] = hexOf(want) || want; }
        });
      });
    });
    // A size is one for both modes, as the Tokens tab keeps it.
    Object.keys(b.tokens.light).forEach(function (n) { var x = b.tokens.light[n]; if (!hexOf(x) && b.tokens.dark[n] === x) { b.tokens.all[n] = x; delete b.tokens.light[n]; delete b.tokens.dark[n]; } });
    return b;
  };
  var open = function (from, kind, theme, like) {
    editing = theme || null; filled = (!theme && like && like.filled) || null;
    var has = briefOf(theme || like);   // what it starts with, when it starts as a theme that says so
    var tokOver = { light: {}, dark: {}, all: {}, text: {}, bp: {}, detached: {}, alias: {} }, picked = null;
    startKey = startOf(theme || like);
    if (theme) { source = 'scratch'; brief = Object.assign({}, start, has || {}, { name: theme.name }); baseTheme = theme.base || ''; }
    else {
      if (kind) source = offered(kind);
      // A new theme starts from the system's own default, never from the theme the page shows, and one made like another
      // starts from that one.
      if (!like) { draft.brief = null; draft.name = ''; draft.base = null; }
      brief = Object.assign({}, start, like ? JSON.parse(JSON.stringify(has || {})) : {}, like ? { name: filled ? filled.name : '' } : {}); brief.buttonRadius = asPx(brief.buttonRadius); brief.cardRadius = asPx(brief.cardRadius);
      if (like) source = 'scratch';
      baseTheme = like ? like.base || '' : '';
      madeFrom = like ? like.name || null : null; madeKey = like && like.key != null ? like.key : null;
    }
    var panel = CC.openPanel({ id: 'cc-theme-panel', purpose: theme ? 'Edit theme' : 'New theme', title: theme ? theme.name : madeFrom ? 'From ' + madeFrom : startName(source), crumbs: theme ? ['Theme', 'Edit theme'] : ['Theme', 'New theme'], body: body(), from: from });
    var root = panel.el.querySelector('.cc-ts-split'), $ = function (id) { return root.querySelector('#' + id); };
    // The top says the theme's name as it is typed. Where a new one came from stays in the small line over it.
    var topSay = function () {
      var h = panel.el.querySelector('.cc-panel-head h2'), l = panel.el.querySelector('.cc-panel-head .cc-panel-crumbs span:last-child'), reads = source === 'figma' || source === 'file', i = reads ? null : $(source === 'references' ? 'ts-ref-name' : 'ts-name'), n = i ? i.value.trim() : ''; if (!h || !l) return;
      if (!theme) { var o = filled ? 'From ' + filled.file : madeFrom ? 'From ' + madeFrom : startName(source); l.textContent = 'New theme ' + o.charAt(0).toLowerCase() + o.slice(1); }
      else if (theme.from) l.textContent = 'Edit theme \u00b7 from ' + (theme.from === 'Standard' && !theme.fromKey ? ownName() : theme.from);
      h.textContent = n || (theme ? theme.name : reads ? startName(source) : 'Untitled'); h.classList.toggle('is-untitled', !n && !reads);
    };
    CC.editorFrame(panel.el);
    topSay(); root.addEventListener('input', function (e) { if (/^ts-(ref-)?name$/.test(e.target.id)) topSay(); if (e.target.id === 'ts-url') sayCommand(); });
    dropdowns(root); steppers(root);
    var phead = panel.el.querySelector('.cc-panel-head');
    if (phead && !phead.querySelector('.cc-ts-actions')) phead.insertAdjacentHTML('beforeend', '<div class="cc-ts-actions"><button type="button" class="cc-ts-reset" data-ts="reset" aria-label="Reset changes" title="Reset changes" disabled>Reset</button>' + CC.sysButton('button', 'Cancel', ' data-ts="cancel"') + CC.sysButton('button', editing ? 'Save changes' : source === 'figma' || source === 'file' ? 'Open in the editor' : 'Create theme', ' data-ts="create" data-tone="primary"' + (editing || source === 'figma' || source === 'file' ? ' disabled' : '')) + '<button type="button" class="cc-ts-reset cc-te-c" data-te-undo disabled>Undo changes</button>' + CC.sysButton('button', 'Done', ' data-te-back data-tone="primary"', 'cc-te-c') + '</div>');
    // Reset changes: the editor as it opened (a new theme from the system's own values, a saved one as it was saved),
    // every setting and every token changed since put back.
    var pacts = phead.querySelector('.cc-ts-actions'); phead.parentNode.appendChild(pacts); [60, 500].forEach(function (t) { setTimeout(function () { if (root.isConnected) fit(); }, t); });
    pacts.onclick = function (e) {
      var a = e.target.closest('[data-ts]'); if (!a) return;
      var what = a.getAttribute('data-ts');
      if (what === 'cancel') return panel.close();
      if (what === 'reset') { confirmReset(a, function () { if (putBack()) return; if (!editing) { draft.brief = null; draft.base = null; keep(); } var st = document.getElementById('cc-ts-theme'); if (st) st.textContent = ''; open(from, source, editing, like); }); return; }
      create();
    };
    var err = function (id, text) { var e = $(id + '-error'); if (!e) return; e.textContent = text || ''; e.hidden = !text; var f = $(id); if (f) { if (text) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); } };
    var swVal = function (name) { var b = root.querySelector('[data-sw="' + name + '"]'); return b ? (b.getAttribute('aria-checked') === 'true' ? 'true' : 'false') : null; };
    var segVal = function (name) { var b = root.querySelector('[data-seg="' + name + '"] [aria-pressed="true"]'); return b ? b.getAttribute('data-v') : null; };

    // The preview's box, and the page's own style for the theme (kept empty: the theme goes in the preview's frame).
    var box = root.querySelector('.cc-ts-screen'), drawn = null, style = document.getElementById('cc-ts-theme');
    if (!style) { style = document.createElement('style'); style.id = 'cc-ts-theme'; document.head.appendChild(style); }
    var mode = PAGE_MODE();   // the editor opens in the mode the control center is in
    // The preview: one Showroom screen in a frame of its own, made of the page's own styles, with the page's brand and
    // the mode chosen on its own <html>, so it reads in light or in dark exactly as the Showroom draws it then (inside
    // the guide's page, a screen would take the page's mode for the brand's colours); the theme's CSS is in it alone.
    var INSIDE = {}, ROOTS = [];   // the preview's shadow roots, and what their styles say
    var frame = null, fdoc = null, screenEl = null, tstyle = null, size = [1280, 800], zoom = 1, lastFit = 1, nowK = 1, at = { x: 0, y: 0 };   // zoom: times what fits; at: how far the preview was moved
    var unhover = null, movedAt = 0;
    var moveTo = function (x, y) {
      movedAt = Date.now(); if (unhover) unhover();
      var stage = box && box.parentNode; if (!stage) return;
      var W = box.offsetWidth, H = box.offsetHeight, L = box.offsetLeft, T = box.offsetTop, sw = stage.clientWidth, sh = stage.clientHeight, mx = Math.min(sw / 2, W / 2), my = Math.min(sh / 2, H / 2);
      at.x = Math.round(Math.max(mx - L - W, Math.min(sw - mx - L, x))); at.y = Math.round(Math.max(my - T - H, Math.min(sh - my - T, y)));
      box.style.transform = at.x || at.y ? 'translate(' + at.x + 'px,' + at.y + 'px)' : '';
      var zr = root.querySelector('[data-zoom="reset"]'); if (zr) zr.hidden = zoom === 1 && !at.x && !at.y;
      if (typeof placeLabel === 'function') placeLabel();
    };
    // Zoom to a scale, the point under the pointer (else the middle of the stage) staying where it is
    var zoomAt = function (to, cx, cy) {
      var stage = box && box.parentNode; if (!stage || !frame) return; var s = stage.getBoundingClientRect(); if (cx == null) { cx = s.left + s.width / 2; cy = s.top + s.height / 2; }
      var r = frame.getBoundingClientRect(), px = (cx - r.left) / nowK, py = (cy - r.top) / nowK;
      zoom = Math.max(0.3, Math.min(4, to)); if (Math.abs(zoom - 1) < 0.02) zoom = 1; fit();
      r = frame.getBoundingClientRect(); moveTo(at.x + cx - (r.left + px * nowK), at.y + cy - (r.top + py * nowK));
    };
    var bpNow = '', bpW = 0;
    var setBp = function (v) {
      var x = SIZE_AXIS && SIZE_AXIS.values.filter(function (y) { return y.value === v; })[0]; if (!x) return;
      bpNow = v; bpW = SIZE_W[x.label.toLowerCase()] || 0; if (screenEl) { if (v) screenEl.setAttribute(SIZE_AXIS.attr, v); else screenEl.removeAttribute(SIZE_AXIS.attr); }
      Array.prototype.forEach.call(root.querySelectorAll('[data-seg="bp"] > button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
      fit(); if (SCOPE.v) { SCOPE.els = drawnWith(SCOPE.v, true); scopeShow(); } soloFit();
    };
    // On a phone the zoom stands under the preview, never on it (19-editors.css): there it takes the page's own mode.
    var UNDER = window.matchMedia('(max-width: 720px)'), zoomIn = function (zb, md) { zb._md = md; if (UNDER.matches) zb.removeAttribute('data-cc-scheme'); else zb.setAttribute('data-cc-scheme', md); };
    UNDER.addEventListener('change', function () { var zb = root.querySelector('.cc-te-zoom'); if (zb && zb._md) zoomIn(zb, zb._md); });
    var setMode = function (md) {
      var zb = root.querySelector('.cc-te-zoom'), sg = root.querySelector('.cc-ts-stage'); if (zb) zoomIn(zb, md);   // the zoom and the ground take the preview's own mode, as the Playground's do
      if (!fdoc) return;
      var html = fdoc.documentElement, v = axisValue(md);
      if (COLOUR_AXIS && v != null) html.setAttribute(COLOUR_AXIS.attr, v);
      var sch = CLASS_AXIS ? (firstOf().dark ? 'dark' : 'light') : md; if (zb) zoomIn(zb, sch);
      html.setAttribute('data-cc-scheme', sch); html.style.colorScheme = sch; html.setAttribute('data-cc-content', sch); html.style.setProperty('--cc-content-scheme', sch);
    };
    var fit = function () {
      var phd = panel.el.querySelector('.cc-panel-head'); if (phd) root.style.setProperty('--ts-head', phd.offsetHeight + 'px');   // where the cards' heads stay
      var stage = box && box.parentNode; if (!frame || !stage || !stage.clientWidth) return;
      var cs = getComputedStyle(stage), w = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var sc = box.closest('.cc-tk-detail'), pvEl = box.closest('.cc-ts-preview'), headEl = pvEl && pvEl.querySelector('.cc-ts-preview-head');
      var top = window.matchMedia('(min-width: 1101px)').matches ? 0 : parseFloat(getComputedStyle(root).getPropertyValue('--ts-top')) || 0;
      var oneScroll = getComputedStyle(root.querySelector('.cc-ts')).overflowY === 'auto';   // side by side: the split is the room
      var full = pvEl && document.fullscreenElement === pvEl;   // full screen: the whole screen is the room
      var h = full ? pvEl.clientHeight - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) : oneScroll ? root.clientHeight - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 8 :
        sc ? sc.clientHeight - top - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) : Infinity;
      // Fluid: the screen laid out in all the room there is (its own width at least, scaled down to fit when the room
      // is narrower), so it fills the stage's width and the panel's height.
      // Zoom (the bar's − and +) scales what fits: in, the screens keep their own size and the stage scrolls; out, they
      // are laid out in the room there is, as at fit.
      var kFit = Math.max(0.2, Math.min(1, w / (bpW || size[0]))), k = Math.max(0.1, kFit * zoom), roomH = h > 160 ? h : size[1] * kFit;
      var lw = bpW || Math.round(w / kFit), lh = Math.round(roomH / kFit);   // laid out as at fit whatever the zoom, and as tall as it runs: a canvas to move over
      if (screenEl && screenEl._flow) { screenEl.style.width = lw + 'px'; screenEl.style.height = 'auto'; screenEl.style.minHeight = '0'; frame.style.width = lw + 'px'; frame.style.height = '1px'; lh = Math.max(lh, screenEl.offsetHeight, screenEl.scrollHeight); }
      nowK = k;
      // Zoom is the page's own number field (− the value % reset +), its value the scale the screens are drawn at.
      lastFit = kFit;
      var zv = $('ts-zoom'); if (zv && document.activeElement !== zv) zv.value = Math.round(k * 100);
            frame.style.width = lw + 'px'; frame.style.height = lh + 'px'; frame.style.transform = 'scale(' + k + ')';
      // Every screen scrolls in its frame: the specimen as long as it runs, a Showroom screen at its own height at least.
      if (screenEl) { screenEl.style.width = lw + 'px'; screenEl.style.minHeight = lh + 'px'; screenEl.style.height = screenEl._flow ? 'auto' : Math.max(lh, size[1]) + 'px'; }
      box.style.width = Math.floor(lw * k) + 'px'; box.style.height = Math.floor(lh * k) + 'px'; box.style.marginInline = 'auto';
      // Zoomed in, the stage keeps the size it has at fit and scrolls: the zoom is the preview's alone, and never grows the
      // panel around it, whose own scroll it would take over.
      var bs = getComputedStyle(stage).boxSizing === 'border-box' ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0;
      stage.style.height = Math.floor(roomH) + bs + 'px'; moveTo(at.x, at.y);
      if (typeof placeLabel === 'function') placeLabel();   // the labels follow the zoom
    };
    window.addEventListener('resize', function () { fit(); }); window.addEventListener('cc:bars', function () { fit(); });   // cc:bars: the stuck title eased to its new size (38)
    // Full screen: the preview alone, at its own size, to judge the theme as a person will see it; the button or Escape
    // brings the form back, and the theme and the mode chosen stay as they were.
    root.addEventListener('input', function (e) {
      if (e.target.id !== 'ts-zoom') return; e.stopPropagation();
      var v = parseFloat(e.target.value); if (isNaN(v)) return;
      zoom = Math.max(0.1, Math.min(4, v / 100)) / (lastFit || 1); fit();
    }, true);
    root.addEventListener('change', function (e) { if (e.target.id === 'ts-zoom') e.stopPropagation(); }, true);
    root.addEventListener('click', function (e) {
      var zb = e.target.closest('[data-zoom]'); if (!zb) return;
      var d = zb.getAttribute('data-zoom');
      zoom = 1; at.x = at.y = 0; fit();
      if (d === 'reset' || d === 'fit') { var stg = root.querySelector('.cc-ts-stage'); if (stg) stg.scrollTo(0, 0); }
    });
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-zoomby]'); if (!b) return; zoomAt(zoom * (b.getAttribute('data-zoomby') === '1' ? 1.25 : 0.8)); });
    var fullBtn = root.querySelector('[data-ts-full]'), pvBox = root.querySelector('.cc-ts-preview');
    if (fullBtn && pvBox) {
      fullBtn.addEventListener('click', function () { if (document.fullscreenElement === pvBox) document.exitFullscreen(); else pvBox.requestFullscreen().catch(function () { /* refused: it stays in the panel */ }); });
      document.addEventListener('fullscreenchange', function () {
        var on = document.fullscreenElement === pvBox;
        // Trying the screens: the outlines and names off while it lasts, back after.
        Array.prototype.forEach.call(pvBox.querySelectorAll('.cc-ts-frame'), function (fr) { var d = fr.contentDocument; if (!d) return; d.documentElement.classList.toggle('ts-testing', on); Array.prototype.forEach.call(d.querySelectorAll('.ts-hover'), function (x) { x.classList.remove('ts-hover'); }); });
        fullBtn.setAttribute('aria-pressed', String(on)); fullBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); fullBtn.title = on ? 'Exit full screen' : 'Full screen';
        fullBtn.innerHTML = on ? EXIT_ICON : FULL_ICON;
        requestAnimationFrame(fit);
      });
    }
    // A product's own page in the preview, live, with the theme being made on it. It runs in a sandboxed frame, as its
    // window does, and is only ever sent the values of the custom properties it already declares.
    // The product's own screen may sit in a frame of its own (a plugin's window does): the theme is handed on to it.
    // Escape on an open list closes the list, never the panel behind it.
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !root.isConnected) return;
      var t = root.querySelector('.cc-select-trigger[aria-expanded="true"]'); if (!t) return;
      e.preventDefault(); e.stopImmediatePropagation(); t.click(); t.focus();
    }, true);
    // What a component draws with, read the same way from the components' own screen and inside a product's page: this is written
    // into that page too, so it names nothing from outside itself.
    var TOKENS_READ = function () {
    var specOf = function (sel) {
      sel = sel.replace(/:where\([^)]*\)/g, '');
      var ids = (sel.match(/#[\w-]+/g) || []).length;
      var cls = (sel.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)(?!is\(|not\(|where\(|has\()[\w-]+(\([^)]*\))?/g) || []).length;
      var els = (sel.replace(/\[[^\]]*\]|\([^)]*\)/g, '').match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) || []).length;
      return ids * 10000 + cls * 100 + els;
    };
    var DYN = /:(hover|focus|focus-visible|focus-within|active)\b/g;
    // Every rule of the preview that names a token, read once per screen: what draws with which token.
    var rulesOf = function (sheets, win) {
      // A rule kept to one part of the page (@scope) is about what is inside it, and its :scope is that part itself.
      var all = [], walk = function (rs, scope) { Array.prototype.forEach.call(rs || [], function (r) { if (win && r.media && !win.matchMedia(r.media.mediaText).matches) return; if (r.cssRules && !r.selectorText) walk(r.cssRules, 'start' in r && r.start ? r.start : scope); else if (r.selectorText && r.style) all.push({ r: r, scope: scope }); }); };
      Array.prototype.forEach.call(sheets, function (sh) { try { walk(sh.cssRules); } catch (e) { /* another origin's sheet */ } });
      var out = [];
      all.forEach(function (one, order) {
        var r = one.r;
        if (/^#ts-screen$/.test(String(r.selectorText).trim())) return;
        var decls = [];
        // Read from the rule's own text: a shorthand written with a token (border-radius: var(--x)) keeps it there, while
        // the browser reports its longhands empty, and the token was missed.
        String(r.style.cssText).split(/;(?![^(]*\))/).forEach(function (part) {
          var at = part.indexOf(':'); if (at < 0) return;
          var prop = part.slice(0, at).trim(), val = part.slice(at + 1).replace(/!\s*important\s*$/i, '').trim(), imp = /!\s*important\s*$/i.test(part), m, re = /var\((--[\w-]+)/g, vars = [];
          while ((m = re.exec(val))) vars.push(m[1]);
          if (vars.length) decls.push({ prop: prop, vars: vars, val: val, imp: imp });
        });
        if (!decls.length) return;
        var sels = String(r.selectorText).split(',').map(function (sel) {
          if (one.scope) sel = /:scope/.test(sel) ? sel.replace(/:scope/g, ':is(' + one.scope + ')') : ':is(' + one.scope + ') ' + sel.trim();
          var pe = /::?(before|after|placeholder|marker)\b/.exec(sel), dyn = DYN.test(sel); DYN.lastIndex = 0;
          return { s: sel.replace(/::?(before|after|placeholder|marker)\b/g, '').replace(DYN, '').trim() || '*', pe: pe ? pe[1] : '', dyn: dyn, spec: specOf(sel) };
        });
        out.push({ order: order, sels: sels, decls: decls });
      });
      return out;
    };
    // Whether a rule of a web component's own root is about one of its parts, or about the component itself (:host).
    var inRoot = function (sel, t, host) {
      var m = /^:host(?:\(((?:[^()]|\([^()]*\))*)\))?\s*>?\s*/.exec(sel); if (!m) return t !== host && t.matches(sel);
      if (m[1] && !host.matches(m[1])) return false; var rest = sel.slice(m[0].length); return rest ? t !== host && t.matches(rest) : t === host;
    };
    // The tokens of what is asked: of page (rules of the page it is in) and of the roots inside it, rootRules(root) the rules of one,
    // other(host) whether that one is a component of its own.
    var drawsWith = function (targets, page, rootRules, other) {
      // How each token is used, read from the rules that name it: calc(var(--x) * 1%) is a percentage, * 1px pixels, an
      // opacity a fraction shown as a percentage; a token is never given a unit its rules do not give it.
      var units = {}, unitIn = function (d, v) {
        if (units[v]) return;
        var m = new RegExp('var\\(' + v.replace(/[-]/g, '\\-') + '[^)]*\\)\\s*\\*\\s*1(%|px|rem|em|deg|ms|s)(?![a-z])').exec(d.val || '');
        if (m) units[v] = { unit: m[1], scale: 1 };
        else if (d.prop === 'line-height') return;   // times the text's own size, unless its value says a unit
        else if (/(^|-)opacity$/.test(d.prop)) units[v] = { unit: '%', scale: 100 };
        else if (/radius|width|height|gap|padding|margin|inset|top|left|right|bottom|size|spacing|blur|offset/.test(d.prop)) units[v] = { unit: 'px', scale: 1 };
      };
      var win = {}, states = {}, who = {}, hit = function (v, el) { (who[v] = who[v] || []).indexOf(el) < 0 && who[v].push(el); };
      var read = function (rules, targets, at, host) { rules.forEach(function (r) {
        targets.forEach(function (t, ti) {
          r.sels.forEach(function (x) {
            var ok = false; try { ok = host ? inRoot(x.s, t, host) : t.matches(x.s); } catch (e) { ok = false; } if (!ok) return;
            r.decls.forEach(function (d) {
              d.vars.forEach(function (v) { unitIn(d, v); });
              if (x.dyn) { d.vars.forEach(function (v) { states[v] = 1; hit(v, t); }); return; }
              var key = at + ti + '|' + x.pe + '|' + d.prop, w = win[key], rank = [d.imp ? 1 : 0, x.spec, r.order];
              if (!w || rank[0] > w.rank[0] || (rank[0] === w.rank[0] && (rank[1] > w.rank[1] || (rank[1] === w.rank[1] && rank[2] >= w.rank[2])))) win[key] = { rank: rank, vars: d.vars, t: t };
            });
          });
        });
      }); };
      read(page, targets, '', null);
      // A web component draws with the styles of its own root, which no rule of the page says. One inside it that is a component of
      // its own keeps its tokens to itself, as a part inside a nested component does.
      var n = 0, go = function (h) {
        if (other(h)) return; var els = Array.prototype.slice.call(h.shadowRoot.querySelectorAll('*'));
        read(rootRules(h.shadowRoot), [h].concat(els), 'r' + n++ + '|', h); els.forEach(function (x) { if (x.shadowRoot) go(x); });
      };
      targets.forEach(function (x) { if (x.shadowRoot) go(x); });
      // The winners' tokens, followed through the custom properties they set (a part's own --x: var(--token)).
      var out = {};
      Object.keys(win).forEach(function (k) { win[k].vars.forEach(function (v) { out[v] = 1; hit(v, win[k].t); }); });
      Object.keys(states).forEach(function (v) { out[v] = 1; });
      return { vars: Object.keys(out), who: who, units: units };
    };
      return { rulesOf: rulesOf, drawsWith: drawsWith };
    };
    var READ = TOKENS_READ();
    var PROD_CODE = function (code, css) {
      var READ = '@tokens';
      var last = { teTheme: css }, put = function () { var s = document.getElementById('cc-te-t') || document.createElement('style'); s.id = 'cc-te-t'; s.textContent = last.teTheme; (document.head || document.documentElement).appendChild(s); if (last.teFont && !document.querySelector('link[href="' + last.teFont + '"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = last.teFont; document.head.appendChild(l); } };
      var on = function (w) { try { w.postMessage(last, '*'); } catch (e) { /* gone */ } };
      // Inspecting: a component under the pointer is outlined and named, a click says which one it is, and the screen does nothing of its own.
      var I = {}, hov = null, sel = null, layer = null, holds = 'iframe[srcdoc]', ends = function () { return !!I.on && !document.querySelector(holds); };   // a page drawn inside this one has this code too, a film or a map has not
      // A web component keeps its parts in a root of its own: read through it, from what is seen up to what holds it.
      var over = function (n) { return n.assignedSlot || n.parentElement || (n.getRootNode && n.getRootNode().host) || null; };
      var within = function (a, n) { for (; n; n = over(n)) if (n === a) return true; return false; };
      var deep = function (root, o) { Array.prototype.forEach.call(root.querySelectorAll('*'), function (n) { if (keyOf(n)) o.push(n); if (n.shadowRoot) deep(n.shadowRoot, o); }); return o; };
      var keyOf = function (n) { var c = String(n.getAttribute('class') || '').split(/\s+/).concat(/-/.test(n.localName) ? n.localName : []); for (var i = 0; i < c.length; i++) if (I.names[c[i]]) return I.names[c[i]]; return null; };
      var chain = function (n) { var o = []; for (; n && n.nodeType === 1; n = over(n)) { var k = keyOf(n); if (k && !o.some(function (x) { return x.k[0] === k[0]; })) o.unshift({ el: n, k: k }); } return o; };
      var box = function (el, kind, name) {
        var r = el.getBoundingClientRect(); if (!r.width || !r.height) return; var b = document.createElement('div'), g = kind === 'sel' ? 4 : 3;
        // Never past the screen's own edge: what fills it from side to side still shows its four lines.
        var L = Math.max(3, r.left - g), T = Math.max(3, r.top - g), W = Math.min(innerWidth - 3, r.right + g) - L, H = Math.min(innerHeight - 3, r.bottom + g) - T; if (W < 4 || H < 4) return;
        b.style.cssText = 'all:initial;position:fixed;box-sizing:border-box;pointer-events:none;left:' + L + 'px;top:' + T + 'px;width:' + W + 'px;height:' + H + 'px;border:2px ' + (kind === 'sel' ? 'solid ' : 'dashed ') + I.ink + ';box-shadow:0 0 0 1px ' + I.paper + ',inset 0 0 0 1px ' + I.paper + ';background:' + (kind === 'hov' ? 'color-mix(in srgb,' + I.ink + ' 12%,transparent)' : 'transparent') + ';border-radius:4px;opacity:' + (kind === 'also' ? '.55' : '1'); layer.appendChild(b);
        if (!name) return; var t = document.createElement('div'); t.textContent = name; t.style.cssText = 'all:initial;position:fixed;pointer-events:none;padding:2px 8px;border-radius:4px;background:' + I.ink + ';color:' + I.paper + ';font:600 12px/1.5 system-ui,sans-serif;white-space:nowrap'; layer.appendChild(t);
        var h = t.offsetHeight, y = r.top - h - 5; t.style.top = (y < 0 ? Math.min(r.bottom + 5, innerHeight - h) : y) + 'px'; t.style.left = Math.max(2, Math.min(r.left, innerWidth - t.offsetWidth - 2)) + 'px';
      };
      // Every one of the component picked: a web component is its drawn part, never that and the tag around it both.
      var kept = { k: null, at: 0, l: [] }, sameAs = function (k) {
        if (kept.k === k && Date.now() - kept.at < 600) return kept.l;
        var l = deep(document, []).filter(function (n) { return keyOf(n)[0] === k && n.getClientRects().length; });
        kept = { k: k, at: Date.now(), l: l.filter(function (n) { return !n.shadowRoot || !l.some(function (m) { return m !== n && within(n, m); }); }) }; return kept.l;
      };
      var mark = '', draw = function () {
        if (!ends()) { if (layer) { layer.remove(); layer = null; mark = ''; } return; }
        var at = null, also = [];
        if (I.picked) { var same = sameAs(I.picked).filter(function (n) { return n.isConnected; }); at = same.filter(function (n) { return sel && within(n, sel); }).pop() || same[0] || null; also = same.filter(function (n) { return n !== at && !within(n, at); }).slice(0, 60); }
        var h = hov && hov.el.isConnected && hov.el !== at ? hov : null, sig = [at, h && h.el].concat(also).map(function (n) { if (!n) return ''; var r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); }).join('|') + I.ink + (h ? h.k[1] : '') + I.picked;
        if (sig === mark && layer && layer.isConnected) return; mark = sig;
        if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.id = 'cc-te-i'; layer.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647'; document.body.appendChild(layer); }
        layer.textContent = ''; also.forEach(function (n) { box(n, 'also'); }); if (at) box(at, 'sel'); if (h) box(h.el, 'hov', h.k[1]);
      };
      setInterval(draw, 80);
      // What the one picked draws with here, at this size: its own tokens, which the components' own screen may not show.
      var sheetsOf = function (r) { return Array.prototype.slice.call(r.styleSheets || []).concat(Array.prototype.slice.call(r.adoptedStyleSheets || [])); };
      var draws = function (x) {
        var el = x.el, key = x.k[0], home = el.getRootNode(); while (home.host && (keyOf(home.host) || [])[0] === key) { el = home.host; home = el.getRootNode(); }
        var mine = [el].concat(Array.prototype.filter.call(el.querySelectorAll('*'), function (n) { var c = chain(n); return c[c.length - 1].k[0] === key; }));
        var got = READ.drawsWith(mine, READ.rulesOf(sheetsOf(home), window), function (sr) { return READ.rulesOf(sheetsOf(sr), window); }, function (h) { var k = keyOf(h); return !!k && k[0] !== key; });
        return { vars: got.vars, units: got.units };
      };
      // What is under the pointer, with what takes no pointer itself (a disabled button) counted in.
      var under = function (e) {
        var t = e.composedPath()[0] || e.target, x = e.clientX, y = e.clientY; if (t && t.nodeType === 3) t = t.parentElement; if (!t || !t.querySelectorAll) return t;
        var in_ = deep(t, t.shadowRoot ? deep(t.shadowRoot, []) : []).filter(function (n) { var q = n.getBoundingClientRect(); return q.width && x >= q.left && x <= q.right && y >= q.top && y <= q.bottom && getComputedStyle(n).pointerEvents === 'none' && getComputedStyle(n).visibility === 'visible' && getComputedStyle(n).opacity !== '0'; });
        return in_.pop() || t;
      };
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu', 'submit'].forEach(function (t) { addEventListener(t, function (e) {
        if (!ends()) return; e.preventDefault(); e.stopImmediatePropagation(); if (t !== 'pointerup' || e.button) return;   // the pointer's own event: a disabled button gives no click
        var tg = under(e), c = chain(tg); sel = c.length ? tg : null; parent.postMessage({ tePick: c.map(function (x) { return x.k[0]; }), teDraws: c.length ? draws(c[c.length - 1]) : null }, '*');
      }, true); });
      addEventListener('pointermove', function (e) { if (!ends()) return; var c = chain(under(e)); hov = c[c.length - 1] || null; draw(); }, true);
      var off = function () { hov = null; draw(); }; document.addEventListener('mouseleave', off); addEventListener('blur', off); document.addEventListener('scroll', off, true);
      addEventListener('keydown', function (e) { if (ends() && e.key === 'Escape' && I.picked) { e.preventDefault(); e.stopImmediatePropagation(); parent.postMessage({ tePick: [] }, '*'); } }, true);
      addEventListener('message', function (e) { if (e.source !== parent || !e.data || !e.data.teOut) return; e.stopImmediatePropagation(); off(); for (var i = 0; i < frames.length; i++) frames[i].postMessage(e.data, '*'); });
      addEventListener('message', function (e) { if (e.data && e.data.tePick && e.source !== parent) parent.postMessage(e.data, '*'); });
      // A page may wear its theme on a part of its own, under the page itself: the outermost one that is given most of the tokens is
      // where the values go too. One inside it (a dark band) keeps its own look.
      var home = function () {
        var l = []; Array.prototype.forEach.call(document.styleSheets, function (sh) { var rs; try { rs = sh.cssRules; } catch (e) { return; } Array.prototype.forEach.call(rs, function (r) {
          if (!r.style || !r.selectorText || r.style.length < 40) return; var n = 0; for (var i = 0; i < r.style.length; i++) if (r.style[i].slice(0, 2) === '--') n++; if (n < 40) return;
          try { Array.prototype.forEach.call(document.querySelectorAll(r.selectorText), function (e) { if (e !== document.documentElement && e !== document.body && l.indexOf(e) < 0) l.push(e); }); } catch (e) { /* a selector this browser does not read */ }
        }); });
        l.forEach(function (e) { if (!l.some(function (x) { return x !== e && x.contains(e); })) e.setAttribute('data-te-home', ''); });
      };
      put(); var up = function () { home(); parent.postMessage({ teReady: 1 }, '*'); }; addEventListener('message', function (e) { if (e.data && e.data.teReady && e.source !== parent) up(); }); addEventListener('load', function () { setTimeout(function () { if (!document.querySelector(holds)) up(); }, parent === top ? 0 : 60); });
      addEventListener('message', function (e) { if (e.source !== parent || !e.data || typeof e.data.teTheme !== 'string') return; e.stopImmediatePropagation(); last = e.data; I = last.teInspect || {}; put(); document.documentElement.style.cursor = I.on ? 'default' : ''; draw(); for (var i = 0; i < frames.length; i++) on(frames[i]); });
      var d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc');
      Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { configurable: true, enumerable: true, get: d.get, set: function (h) { var f = this, run = '<scr' + 'ipt>(' + code + ')(' + JSON.stringify(code).replace(/<\//g, '<\\/') + ',' + JSON.stringify(last.teTheme).replace(/<\//g, '<\\/') + ')</scr' + 'ipt>', t = String(h); f.addEventListener('load', function () { on(f.contentWindow); }); d.set.call(f, /<head[^>]*>/i.test(t) ? t.replace(/<head[^>]*>/i, function (m) { return m + run; }) : run + t); } });
    };
    var PROD_SRC = String(PROD_CODE).replace("'@tokens'", function () { return '(' + TOKENS_READ + ')()'; });
    var PROD_RUN = function (css) { return '<script>(' + PROD_SRC + ')(' + JSON.stringify(PROD_SRC).replace(/<\//g, '<\\/') + ',' + JSON.stringify(css) + ')<\/script>'; };
    var PROD = { insp: false, names: {}, key: '', el: null, vars: [], pages: null };
    var prodCss = function () { var cs = fdoc.defaultView.getComputedStyle(screenEl); return ':root,:root body,[data-te-home]{color-scheme:' + mode + ';' + PROD.vars.map(function (n) { var v = cs.getPropertyValue(n).trim(); return v ? n + ':' + v + '!important;' : ''; }).join('') + '}'; };
    var prodSend = function () {
      if (!PROD.key || !PROD.el || !screenEl) return;
      var st = box.parentNode, w = bpW || st.clientWidth, k = Math.min(1, st.clientWidth / w), y = PROD.el.style; y.width = w + 'px'; y.height = Math.ceil(st.clientHeight / k) + 'px'; y.transform = 'scale(' + k + ')'; y.left = Math.max(0, (st.clientWidth - w * k) / 2) + 'px'; y.colorScheme = mode;
      if (PROD.el.contentWindow) PROD.el.contentWindow.postMessage({ teTheme: prodCss(), teFont: (function () { var l = fdoc.querySelectorAll('link[id^="cc-ts-font-"]'), f = current().fontFamily, id = 'cc-ts-font-' + String(f).toLowerCase().replace(/[^a-z0-9]+/g, '-'); return Array.prototype.filter.call(l, function (x) { return x.id === id; }).map(function (x) { return x.href; })[0] || ''; })(), teInspect: { on: PROD.insp && !document.fullscreenElement, names: PROD.names, picked: picked && picked.key !== '__all' && picked.key !== '__text' ? picked.key : '', ink: mode === 'dark' ? '#ffffff' : '#111111', paper: mode === 'dark' ? '#111111' : '#ffffff' } }, '*');
    };
    window.addEventListener('message', function (e) { if (PROD.el && e.source === PROD.el.contentWindow && e.data && e.data.teReady) { prodSoon(); reveal(PROD.el); } });
    // The pointer anywhere on the page itself is out of the product: nothing in it stays outlined.
    var outAt = 0; document.addEventListener('mousemove', function () { if (!PROD.el || !PROD.el.isConnected || Date.now() - outAt < 80) return; outAt = Date.now(); if (PROD.el.contentWindow) PROD.el.contentWindow.postMessage({ teOut: 1 }, '*'); }, true);
    // What a product's page says its part draws with: the system's own tokens, in the units the editor knows, and nothing else of it.
    var drawn = function (d) {
      if (!d || !Array.isArray(d.vars)) return null; var units = {}, vars = d.vars.filter(function (v) { return typeof v === 'string' && Object.prototype.hasOwnProperty.call(BYVAR, v); });
      vars.forEach(function (v) { var u = d.units && d.units[v]; if (u && /^(%|px|rem|em|deg|ms|s)$/.test(u.unit) && (u.scale === 1 || u.scale === 100)) units[v] = { unit: u.unit, scale: u.scale }; });
      return vars.length ? { vars: vars, units: units } : null;
    };
    // A component picked in a product is the same component picked among the components: its tokens open, and what changes shows in the product at once.
    window.addEventListener('message', function (e) {
      if (!PROD.el || e.source !== PROD.el.contentWindow || !e.data || !Array.isArray(e.data.tePick)) return;
      if (!e.data.tePick.length) { var dn = picked && pickCard.querySelector('[data-tok-done]'); if (dn) dn.click(); prodSoon(); return; }
      var here = compsIn(), ch = e.data.tePick.map(function (k) { var d = here.filter(function (y) { return y.k === k; })[0]; return d ? d.x : null; }).filter(Boolean);
      var want = e.data.tePick[e.data.tePick.length - 1], c = ch[ch.length - 1];
      // One the components' own screen does not draw still has its tokens: they open, as from the list.
      if (!c || c.key !== want) { var g = unseen([]).filter(function (d) { return d.k === want; })[0]; if (g) { ALL.tab = 'all'; ALL.g = g.g; ALL.q = ''; ALL.back = 'comp'; showAll(); prodSoon(); return; } }
      if (c) { pick({ el: c.el, key: c.key, cls: c.cls, chain: ch, part: null, draws: c.key === want ? drawn(e.data.teDraws) : null }); prodSoon(); }
    });
    // What the preview shows, under the menu's own area names: the components are the foundations', each product is its own.
    var drawList = function () {
      var sel = $('cc-te-show'), list = sel && sel.parentElement.querySelector('.cc-select-list'); if (!list || list._mk) return; list._mk = 1; list.classList.add('cc-te-groups');
      var o = list.querySelectorAll('[role="option"]'), head = function (t, at) { var h = document.createElement('div'); h.className = 'cc-cp-col'; h.setAttribute('role', 'presentation'); h.textContent = t; list.insertBefore(h, at); };
      if (o[0]) head('Foundations', o[0]); if (o[1]) head('Products', o[1]);
    };
    // The families: found by name, each written in itself, and drawn in the preview while the pointer or the keys are on it.
    var fontList = function () {
      var sel = $('ts-font'), wrap = sel && sel.parentElement, list = wrap && wrap.querySelector('.cc-select-list'); if (!list || list._mk) return; list._mk = 1; list.classList.add('cc-te-fonts');
      var opts = Array.prototype.slice.call(list.querySelectorAll('[role="option"]')), low = function (a) { return a.map(function (x) { return x.toLowerCase(); }); }, own = low(OWN_FONTS), dev = low(DEVICE_FONTS);
      var bar = document.createElement('div'); bar.className = 'cc-te-font-find'; bar.innerHTML = CC.searchField({ say: 'Find a font', cls: 'cc-cp-search cc-te-s', input: 'cc-cp-find' });
      var none = document.createElement('p'); none.className = 'cc-cp-none'; none.hidden = true; none.textContent = 'No font matches. Other… takes any name.';
      var groups = [['In the system', []], ['On this computer', []], ['Google Fonts', []]], last = null;
      opts.forEach(function (o) { var v = o.dataset.v.toLowerCase(); if (v === 'other') { last = o; return; } groups[own.indexOf(v) >= 0 ? 0 : dev.indexOf(v) >= 0 ? 1 : 2][1].push(o); });
      // The select's own options go in the same order, since the list finds a choice by its place.
      var order = []; list.textContent = ''; list.appendChild(bar);
      groups.forEach(function (g) { if (!g[1].length) return; var h = document.createElement('div'); h.className = 'cc-cp-col'; h.textContent = g[0]; var box = document.createElement('div'); box.className = 'cc-te-fgroup'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', g[0]); g.h = box; box.appendChild(h); list.appendChild(box); g[1].forEach(function (o) { box.appendChild(o); order.push(o.dataset.v); }); });
      if (last) { list.appendChild(last); order.push('other'); } list.appendChild(none);
      var was = sel.value; order.forEach(function (v) { var o = Array.prototype.filter.call(sel.options, function (x) { return x.value === v; })[0]; if (o) sel.appendChild(o); }); sel.value = was;
      // A name in its own face: only its letters are asked for, and only once it is on screen.
      var face = function (o) {
        var f = o.dataset.v; if (o._f) return; o._f = 1; if (own.indexOf(f.toLowerCase()) >= 0 || dev.indexOf(f.toLowerCase()) >= 0) { o.style.fontFamily = '"' + f + '"'; return; }
        fetch('https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f) + '&text=' + encodeURIComponent(f)).then(function (r) { return r.text(); }).then(function (c) { var u = /url\(([^)]+)\)/.exec(c); return u && new FontFace('mkf ' + f, 'url(' + u[1] + ')').load(); }).then(function (x) { if (x) { document.fonts.add(x); o.style.fontFamily = '"mkf ' + f + '"'; } }).catch(function () { /* offline: the page's own face */ });
      };
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); face(e.target); } }); }, { root: list, rootMargin: '120px' }); opts.forEach(function (o) { if (o.dataset.v !== 'other') io.observe(o); });
      var find = bar.querySelector('input'), tm = 0, tryOn = function (f) { clearTimeout(tm); tm = setTimeout(function () { if (f === FONT_TRY) return; FONT_TRY = f; repaint(); }, f ? 70 : 0); };
      var filter = function () { var q = find.value.trim().toLowerCase(), any = 0; opts.forEach(function (o) { o.hidden = o !== last && !!q && o.dataset.v.toLowerCase().indexOf(q) < 0; if (!o.hidden && o !== last) any++; }); groups.forEach(function (g) { if (g.h) g.h.hidden = !g[1].some(function (o) { return !o.hidden; }); }); none.hidden = !!any; };
      find.addEventListener('input', function (e) { e.stopPropagation(); filter(); list.scrollTop = 0; var q = find.value.trim().toLowerCase(), seen = opts.length ? Array.prototype.filter.call(list.querySelectorAll('[role="option"]'), function (o) { return !o.hidden; }) : [], at = seen.findIndex(function (o) { return o.dataset.v.toLowerCase().indexOf(q) === 0; }); list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' })); for (; at > 0; at--) list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); });
      find.addEventListener('change', function (e) { e.stopPropagation(); });
      find.addEventListener('keydown', function (e) { if (!/^(ArrowDown|ArrowUp|Enter|Escape|Tab)$/.test(e.key)) e.stopPropagation(); });
      var moved = 0; list.addEventListener('pointermove', function () { moved = 1; }); list.addEventListener('keydown', function () { moved = 1; });
      // Under the search and its group's title, both kept in view, never behind them.
      new MutationObserver(function () { var o = document.getElementById(list.getAttribute('aria-activedescendant')), over = 92; if (o && !list.hidden && o.offsetTop - over < list.scrollTop) list.scrollTop = Math.max(0, o.offsetTop - over); }).observe(list, { attributes: true, attributeFilter: ['aria-activedescendant'] });
      new MutationObserver(function (ms) {
        if (list.hidden) { moved = 0; tryOn(''); if (find.value) { find.value = ''; filter(); } return; }
        if (ms.some(function (m) { return m.attributeName === 'hidden'; })) CC.focusIn(find, list);
        var at = document.getElementById(list.getAttribute('aria-activedescendant') || ''); if (moved && at) tryOn(at.dataset.v === 'other' ? '' : at.dataset.v);
      }).observe(list, { attributes: true, attributeFilter: ['hidden', 'aria-activedescendant'] });
      if (sel._dd) sel._dd.sync();
    };
    setTimeout(function () { fontList(); drawList(); }, 0);
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-te-insp]'); if (!b) return; e.stopImmediatePropagation(); PROD.insp = !PROD.insp; b.setAttribute('aria-pressed', String(PROD.insp)); prodSend(); }, true);
    document.addEventListener('fullscreenchange', function () { prodSoon(); });
    setTimeout(function () { if (pickCard) new MutationObserver(function () { prodSoon(); }).observe(pickCard, { childList: true }); }, 0);
    var prodSoon = function () { clearTimeout(PROD.t); PROD.t = setTimeout(prodSend, 40); };
    // The next screen fades in over the one shown, which stays until it is covered: never an empty stage between them.
    var FADE = 280, reveal = function (f) {
      if (f._in) return; f._in = true;
      setTimeout(function () {
        if (PROD.el !== f) { f.remove(); return; }
        root.classList.add('cc-te-reveal', 'cc-te-on-prod'); f.classList.add('is-ready'); if (PROD.wait) { PROD.wait.remove(); PROD.wait = null; }
        setTimeout(function () {
          if (PROD.old) { PROD.old.remove(); PROD.old = null; }
          var c = PROD.leave; PROD.leave = null; if (c && c === picked && c !== ALL) { var dn = pickCard.querySelector('[data-tok-done]'); if (dn) dn.click(); }
          root.classList.remove('cc-te-reveal');
        }, FADE + 20);
      }, 60);
    };
    var prodShow = function (key) {
      PROD.key = key; if (PROD.wait) { PROD.wait.remove(); PROD.wait = null; } if (PROD.old) PROD.old.remove(); PROD.old = null;
      if (PROD.el && !PROD.el.classList.contains('is-ready')) { PROD.el.remove(); PROD.el = null; }
      if (!key) { root.classList.remove('cc-te-on-prod'); var gone = PROD.el; PROD.el = null; if (gone) { gone.classList.remove('is-ready'); setTimeout(function () { gone.remove(); }, FADE + 20); } fit(); return; }
      PROD.old = PROD.el; PROD.el = null;
      var called = ((CC.products || []).filter(function (x) { return x.key === key; })[0] || {}).name || key, wait = PROD.wait = document.createElement('p'); wait.className = 'cc-te-prod-wait'; wait.setAttribute('role', 'status'); wait.innerHTML = '<span></span>'; wait.firstChild.textContent = 'Opening ' + called; box.parentNode.appendChild(wait);
      var go = function () {
        if (PROD.key !== key) return; var html = PROD.pages[key], seen = {}; PROD.names = {}; (html.match(/[A-Za-z][\w-]{2,40}/g) || []).forEach(function (w) { if (w in seen) return; seen[w] = 0; var k = compKey(w); if (COMP_TOK[k]) PROD.names[w] = [k, COMP_TOK[k].name]; }); PROD.vars = (html.match(/--[a-zA-Z][\w-]*(?=\s*:)/g) || []).filter(function (n) { if (seen[n] || !BYVAR[n]) return false; seen[n] = 1; return true; });
        var f = document.createElement('iframe'); f.className = 'cc-te-prod'; f.setAttribute('sandbox', 'allow-scripts allow-forms'); f.title = 'Preview: ' + called; PROD.el = f; prodSend(); setTimeout(function () { reveal(f); }, 9000); f.addEventListener('load', prodSend); f.addEventListener('mouseleave', function () { if (f.contentWindow) f.contentWindow.postMessage({ teOut: 1 }, '*'); });
        f.srcdoc = html.replace(/<head[^>]*>/i, function (m) { return m + PROD_RUN(prodCss()); });
        box.parentNode.appendChild(f);
      };
      // Each product's own page is in a later file, named by what it holds: asked for by the name this build gave it.
      var got = function (ok) { PROD.pages = {}; (CC.products || []).forEach(function (x) { if (x && x.page) PROD.pages[x.key] = x.page; }); if (ok !== false && PROD.pages[key]) return go(); if (PROD.key === key) { wait.firstChild.textContent = called + ' could not be opened'; } };
      if (PROD.pages && PROD.pages[key]) return go();
      if (!CC.needLater('productPages', got)) got();
    };
    root.addEventListener('change', function (e) { if (e.target.id !== 'cc-te-show') return; e.stopImmediatePropagation(); PROD.leave = picked && picked !== ALL ? picked : null; if (!e.target.value && PROD.leave) { PROD.leave = null; var dn = pickCard.querySelector('[data-tok-done]'); if (dn) dn.click(); } prodShow(e.target.value); if (e.target._dd) e.target._dd.sync(); }, true);   // a component picked in one product is not one of the next
    window.addEventListener('resize', prodSoon);
    var draw = function (key) {
      if (!box) return;
      var s = previewScreens().filter(function (x) { return x.key === key; })[0]; if (!s) return;
      box.setAttribute('data-screen', key); size = [(s.size && s.size[0]) || 1280, (s.size && s.size[1]) || 800];
      box.innerHTML = ''; frame = document.createElement('iframe'); frame.className = 'cc-ts-frame'; frame.style.visibility = 'hidden'; /* shown once the theme is on it, never the brand under it first */ frame.title = 'Preview: ' + (s.title || s.key); frame.tabIndex = -1; box.appendChild(frame);
      fdoc = frame.contentDocument; fdoc.open(); fdoc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); fdoc.close();
      Array.prototype.forEach.call(document.documentElement.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style') fdoc.documentElement.setAttribute(a.name, a.value); }); classOn(fdoc.documentElement);
      if (baseTheme) fdoc.documentElement.setAttribute('data-brand', baseTheme); else fdoc.documentElement.removeAttribute('data-brand');
      fdoc.documentElement.removeAttribute('data-ts-theme');   // the theme being made starts from its base, never from a saved theme applied to the page
      Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { if (n.id !== 'cc-ts-theme') fdoc.head.appendChild(fdoc.importNode(n, true)); });
      tstyle = fdoc.createElement('style'); fdoc.head.appendChild(tstyle);
      fdoc.body.style.margin = '0'; fdoc.body.style.background = 'transparent';
      screenEl = fdoc.createElement('div'); screenEl.id = 'ts-screen'; screenEl.className = 'cc-showroom cc-showroom-screen'; screenEl.setAttribute('aria-hidden', 'true');
      screenEl.style.cssText = 'position: relative; margin: 0; width: ' + size[0] + 'px; height: ' + size[1] + 'px;';
      screenEl._flow = !!s.flow;   // the specimen runs as long as the system has components: the frame scrolls it
      screenEl.innerHTML = s.markup; CC.attachShadows(screenEl);   // a web component draws what its shadow root holds
      // The screen's own other modes (its breakpoint, its language), as the Showroom sets them.
      var named = Object.keys(s.modes || {}).map(function (k) { return String(s.modes[k]).toLowerCase(); });
      (CC.axes || []).forEach(function (a) { if (a.colour || !a.attr) return; var v = (a.values || []).filter(function (x) { return named.indexOf(String(x.label).toLowerCase()) >= 0; })[0]; if (v && v.value) screenEl.setAttribute(a.attr, v.value); });
      fdoc.body.appendChild(screenEl);
      if (CC.attachShadows) CC.attachShadows(screenEl);   // a component that draws in a shadow root draws there here too
      ROOTS = rootsIn(screenEl); INSIDE = {}; REACH = null;
      // Picking: what is under the pointer is outlined; a click picks its component, which flashes once and then shows
      // as it is, so nothing sits over what is being changed. Nothing in the screen does what it
      // would on its own (a link, a field, a button).
      // Drawn inside the element's own edge: outside it, a tile's clipping or the cell beside it cut its sides off.
      /* What is picked is named above it, never outlined: an outline sat on what was being judged. */
      var hl = fdoc.createElement('style'); hl.textContent = '#ts-screen, #ts-screen * { cursor: pointer; } .ts-testing #ts-screen, .ts-testing #ts-screen * { cursor: revert; } .ts-testing #ts-hover-label, .ts-testing #ts-pick-label { display: none !important; } #ts-screen .ts-picked, #ts-screen .ts-picked-part { outline: none !important; } #ts-hover-label, #ts-pick-label { position: absolute; z-index: 2147483646; pointer-events: none; padding: 2px 8px; border-radius: 4px; background: var(--cc-text, #111); color: var(--cc-bg, #fff); box-shadow: var(--cc-shadow-lift, none); font: 600 12px/1.5 system-ui, sans-serif; white-space: nowrap; } #ts-pick-label { z-index: 2147483647; } html, html * { scrollbar-width: none; } html::-webkit-scrollbar, html *::-webkit-scrollbar { display: none; }'; /* a screen scrolls as a phone does, with no bar of its own */ /* the guide's own tooltip (its text colour behind its background colour): it reads whatever the brand */ hl.textContent += ''; fdoc.head.appendChild(hl);
      // Full screen is for trying the screens: nothing outlined or named, and the screen does what it does on its own.
      var testing = function () { var f = document.fullscreenElement; return !!(f && f.classList.contains('cc-ts-preview')); };
      fdoc.documentElement.classList.toggle('ts-testing', testing());
      var hovered = null, stop = function (e) { if (testing()) return; e.preventDefault(); e.stopPropagation(); };
      ['mousedown', 'mouseup', 'submit', 'keydown', 'dblclick', 'contextmenu'].forEach(function (t) { fdoc.addEventListener(t, stop, true); });
      // What the next click picks is outlined and named (the component, and the layer when it is one), never a tooltip.
      // While the preview moves nothing is hovered: what passes under a still pointer is not what it points at.
      unhover = function () { if (!hovered) return; hovered.classList.remove('ts-hover'); hovered = null; boxes('hover', []); tagOn('ts-hover-label', null, ''); };
      fdoc.addEventListener('mousemove', function (e) { if (!hovered && !pan && Date.now() - movedAt > 160) overIt(e); }, true);
      var overIt = function (e) { if (testing() || pan && panned || Date.now() - movedAt < 160) return; var n = nextPick(e.target); if (hovered) hovered.classList.remove('ts-hover'); hovered = !n ? null : n.node || n.el; if (hovered) hovered.classList.add('ts-hover'); boxes('hover', hovered && !hovered.classList.contains('ts-picked') && !hovered.classList.contains('ts-picked-part') ? [hovered] : []); tagOn('ts-hover-label', hovered, n ? nameOf(n) + (n.part ? ' › ' + n.part : '') : ''); };
      fdoc.addEventListener('mouseover', overIt, true);
      // Scrolled (the screen in its frame, or the stage around it): the labels move with what they name.
      fdoc.defaultView.addEventListener('scroll', function () { placeLabel(); }, { passive: true });
      if (box.parentNode && !box.parentNode._tagScroll) { box.parentNode._tagScroll = true; box.parentNode.addEventListener('scroll', function () { placeLabel(); }, { passive: true }); }
      tagOn('ts-hover-label', null, '');
      fdoc.addEventListener('mouseleave', function () { if (hovered) hovered.classList.remove('ts-hover'); hovered = null; boxes('hover', []); tagOn('ts-hover-label', null, ''); }, true);
      // Panning: the space bar held (never while typing in the form) or the middle button, and a drag moves the stage;
      // a drag never picks.
      var pan = null, panned = false, stageEl = box.parentNode;
      var spaceOn = function () { return !!window._tsSpace && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)); };
      // A drag moves the preview and a click picks: past 12px it is a drag (a click on a trackpad slips a few), and nothing is picked. Two fingers on a
      // trackpad (or the wheel) move it too, and a pinch, or Ctrl or Cmd with the wheel, zooms where the pointer is.
      var html0 = fdoc.documentElement, pcss = fdoc.createElement('style'); pcss.textContent = ':where(.cc-spec-stage)>:where(li){list-style:none}html{overflow:hidden!important;touch-action:none}html.ts-panning,html.ts-panning *{cursor:grabbing!important;user-select:none!important}.cc-spec-stage.cc-te-airy{overflow:visible}.seg-pill:not([style*="width"]){display:none!important}#ts-screen>.cc-spec{display:flex;flex-direction:column;align-items:stretch;gap:32px;padding:48px}.cc-te-s-cover.cc-spec-hero{display:grid;grid-template:none;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:0;padding:0;align-items:stretch;border-radius:var(--spec-r);overflow:hidden}.cc-te-s-cover p,.cc-te-s-type p{margin:0}.cc-te-s-face{position:relative;min-height:300px;padding:32px 32px 32px 0;box-sizing:border-box;display:flex;justify-content:space-between;align-items:flex-start;gap:32px}.cc-te-s-family{font-size:16px;line-height:1.4;font-weight:600}.cc-te-s-abc{font-size:14px;line-height:1.7;letter-spacing:.06em;text-align:right;opacity:.75}.cc-te-s-aa{position:absolute;left:-4px;bottom:20px;font-size:168px;line-height:.9;font-weight:600;letter-spacing:-.04em}.cc-te-s-colours{display:flex;flex-direction:column}.cc-te-s-pair{flex:1;display:grid;grid-template-columns:2fr 1fr}.cc-te-s-c{background:var(--c);padding:32px 24px;display:flex;align-items:flex-end;font-size:14px;line-height:1.4;font-weight:600;color:oklch(from var(--c) calc((.64 - l)*1000) 0 0)}.cc-te-s-ramp{display:flex;height:60px}.cc-te-s-ramp i{flex:1}.cc-te-s-type{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px;align-items:baseline;padding:8px 0}.cc-te-s-lay{display:grid;gap:32px}.cc-te-s-strip{display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;padding:24px 0;border-block:1px solid var(--spec-line)}.cc-te-s-strip .cc-spec-stage{flex:none}.cc-te-s-cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:24px;align-items:stretch}.cc-te-s-col{display:flex;flex-direction:column;gap:24px;min-width:0}.cc-te-s-g{display:flex;flex-direction:column;gap:16px;min-width:0}.cc-te-s-g.is-card{padding:24px;border-radius:var(--spec-r);background:var(--spec-soft);box-shadow:inset 0 0 0 1px var(--spec-line)}.cc-te-s-col>.cc-te-s-g:last-child{flex:1;justify-content:space-between}.cc-spec-grid{display:none}.cc-spec.cc-te-only .cc-te-s-lay,.cc-spec.cc-te-only .cc-te-s-type{display:none}.cc-spec.cc-te-only .cc-spec-grid{display:grid}.cc-te-s-narrow .cc-te-s-cover.cc-spec-hero{grid-template-columns:minmax(0,1fr)}.cc-te-s-narrow .cc-te-s-type{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.cc-te-s-narrow .cc-te-s-strip{justify-content:flex-start}.cc-te-s-one .cc-te-s-type{grid-template-columns:minmax(0,1fr);gap:16px}.cc-te-s-one .cc-te-s-colours{min-height:240px}'; fdoc.head.appendChild(pcss);
      // The icons the components point at live in the page: their sheet goes with them into the preview.
      var sheet = document.getElementById('ds-icon-sheet'); if (sheet && !fdoc.getElementById('ds-icon-sheet')) fdoc.body.appendChild(fdoc.importNode(sheet, true));
      // What fits its place is never cut, so its shadow shows whole. Only what is too wide for its tile is.
      var airy = function () { var all = Array.prototype.slice.call(fdoc.querySelectorAll('.cc-spec-tile:not(.is-overlay) > .cc-spec-stage, .cc-te-s-lay .cc-spec-stage')); all.forEach(function (x) { x.classList.remove('cc-te-airy'); }); var ok = all.filter(function (x) { var b = x.getBoundingClientRect(); return b.height > 1 && x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1 && Array.prototype.every.call(x.querySelectorAll('*'), function (y) { var r = y.getBoundingClientRect(); return !r.width || !r.height || (r.top >= b.top - 2 && r.left >= b.left - 2 && r.right <= b.right + 2 && r.bottom <= b.bottom + 2); }); }); ok.forEach(function (x) { x.classList.add('cc-te-airy'); }); };
      // The groups are shared among the columns so that they end as close together as they can, and each column's last
      // one takes what is left: no hole anywhere. An example that draws nothing, or is wider than its place, is left out.
      var pack = function () {
        var sp = fdoc.querySelector('.cc-spec'), cols = fdoc.querySelector('.cc-te-s-cols'); if (!cols || !sp.offsetWidth || sp.classList.contains('cc-te-only')) return;
        var n = sp.offsetWidth >= 1000 ? 3 : sp.offsetWidth >= 640 ? 2 : 1; sp.classList.toggle('cc-te-s-narrow', n < 3); sp.classList.toggle('cc-te-s-one', n < 2);
        var fam = fdoc.querySelector('.cc-te-s-family'); if (fam) fam.textContent = fdoc.defaultView.getComputedStyle(fam).fontFamily.split(',')[0].replace(/["']/g, '');
        var key = n + ':' + sp.offsetWidth; if (cols._n === key) return; cols._n = key;
        var gs = cols._gs || (cols._gs = Array.prototype.slice.call(cols.querySelectorAll('.cc-te-s-g'))), made = []; cols.textContent = '';
        for (var q = 0; q < n; q++) { var c = fdoc.createElement('div'); c.className = 'cc-te-s-col'; cols.appendChild(c); made.push(c); }
        gs.forEach(function (g) { g.style.display = ''; made[0].appendChild(g); });
        Array.prototype.forEach.call(fdoc.querySelectorAll('.cc-te-s-lay .cc-spec-stage'), function (x) { x.style.display = ''; });
        Array.prototype.forEach.call(fdoc.querySelectorAll('.cc-te-s-lay .cc-spec-stage'), function (x) { if (x.offsetHeight < 4 || x.offsetWidth < 4 || x.scrollWidth > x.clientWidth + 1) x.style.display = 'none'; });
        gs = gs.filter(function (g) { var on = Array.prototype.some.call(g.children, function (x) { return x.style.display !== 'none'; }); if (!on) g.remove(); return on; });
        var hs = gs.map(function (g, m) { return (m === gs.length - 1 ? g.firstElementChild.offsetHeight : g.offsetHeight) + 24; }), card = gs.map(function (g) { return g.classList.contains('is-card'); }), best = null, low = Infinity, tot = Math.pow(n, gs.length);
        for (var t = 0; t < tot; t++) { var sum = [0, 0, 0], cd = [0, 0, 0], r = t, put = []; for (var m = 0; m < gs.length; m++) { var at = r % n; r = (r - at) / n; put.push(at); sum[at] += hs[m]; if (card[m]) cd[at]++; } var u = sum.slice(0, n), sc = Math.max.apply(null, u) - Math.min.apply(null, u); for (var b2 = 0; b2 < n; b2++) if (cd[b2] < 1) sc += 1000; else if (cd[b2] > 2) sc += 40; if (sc < low) { low = sc; best = put; } }
        made.forEach(function (c, at) { var mine = gs.filter(function (g, m) { return best[m] === at; }), ca = mine.filter(function (g) { return g.classList.contains('is-card'); }), lo = mine.filter(function (g) { return !g.classList.contains('is-card'); }), out = []; while (ca.length + lo.length) { if (ca.length > 1 || (!lo.length && ca.length)) out.push(ca.shift()); if (lo.length) out.push(lo.shift()); } out.forEach(function (g) { c.appendChild(g); }); });
      };
      var dress = function () { pack(); airy(); }; fdoc._dress = dress;
      // One ground: what lies round the preview is the theme's own background, followed as it changes.
      var ground = function () { if (!fdoc.defaultView) return; /* the panel closed before the frame came round */ var sg = root.querySelector('.cc-ts-stage'), c = fdoc.defaultView.getComputedStyle(fdoc.documentElement).backgroundColor; if (sg && c && !/, 0\)$|transparent/.test(c)) sg.style.setProperty('--te-ground', c); }, gt = 0, soon = function () { cancelAnimationFrame(gt); gt = requestAnimationFrame(ground); };
      new fdoc.defaultView.MutationObserver(soon).observe(fdoc.documentElement, { attributes: true, childList: true, subtree: true, characterData: true, attributeFilter: ['class', 'style', 'data-theme', 'data-cc-scheme', 'data-brand'] }); soon();
      if (window.MutationObserver) { var see = new MutationObserver(prodSoon); see.observe(tstyle, { childList: true, characterData: true, subtree: true }); see.observe(fdoc.documentElement, { attributes: true }); see.observe(screenEl, { attributes: true }); }
      dress(); setTimeout(dress, 900); var settle = 0; new fdoc.defaultView.ResizeObserver(function () { clearTimeout(settle); settle = setTimeout(dress, 350); }).observe(html0); if (fdoc.fonts && fdoc.fonts.ready) fdoc.fonts.ready.then(dress);
      var fingers = {}, two = null, pts = function () { return Object.keys(fingers).map(function (q) { return fingers[q]; }); }, gap2 = function (f) { return Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) || 1; };
      fdoc.addEventListener('pointerdown', function (e) { panned = false; if (testing() && !spaceOn() && e.button !== 1 && e.pointerType === 'mouse') return; if (e.button !== 0 && e.button !== 1) return; fingers[e.pointerId] = { x: e.screenX, y: e.screenY }; if (pts().length === 2) { pan = null; panned = true; two = { d: gap2(pts()), z: zoom }; return; } pan = { x: e.screenX, y: e.screenY, l: at.x, t: at.y, id: e.pointerId }; }, true);
      fdoc.addEventListener('pointermove', function (e) {
        if (fingers[e.pointerId]) fingers[e.pointerId] = { x: e.screenX, y: e.screenY };
        if (two && pts().length === 2) { zoomAt(two.z * gap2(pts()) / two.d); return; }
        if (!pan || e.pointerId !== pan.id) return; var dx = e.screenX - pan.x, dy = e.screenY - pan.y;
        if (!e.buttons && e.pointerType === 'mouse') { pan = null; delete fingers[e.pointerId]; return; }
        if (!panned) { if (Math.hypot(dx, dy) < 12) return; panned = true; html0.classList.add('ts-panning'); try { html0.setPointerCapture(pan.id); } catch (er) { /* a pointer already gone */ } boxes('hover', []); tagOn('ts-hover-label', null, ''); }
        moveTo(pan.l + dx, pan.t + dy);
      }, true);
      ['pointerup', 'pointercancel'].forEach(function (t) { fdoc.addEventListener(t, function (e) { delete fingers[e.pointerId]; if (pts().length < 2) two = null; pan = null; html0.classList.remove('ts-panning'); }, true); });
      var wheel = function (e, inner) {
        e.preventDefault(); e.stopPropagation(); var u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        if (e.ctrlKey || e.metaKey) { var r = frame.getBoundingClientRect(); zoomAt(zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * u)) * 0.01), inner ? r.left + e.clientX * nowK : e.clientX, inner ? r.top + e.clientY * nowK : e.clientY); return; }
        moveTo(at.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u, at.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u);
      };
      fdoc.addEventListener('wheel', function (e) { wheel(e, true); }, { capture: true, passive: false });
      if (stageEl && !stageEl._canvas) {
        stageEl._canvas = true; stageEl.tabIndex = 0; stageEl.setAttribute('role', 'group'); stageEl.setAttribute('aria-label', 'Preview. The arrow keys move it');
        stageEl.addEventListener('wheel', function (e) { wheel(e, false); }, { passive: false });
        stageEl.addEventListener('pointerdown', function (e) { if (e.button > 1 || e.target.closest('button')) return; var g = { x: e.clientX, y: e.clientY, l: at.x, t: at.y }; stageEl.setPointerCapture(e.pointerId); stageEl.style.cursor = 'grabbing'; var mv = function (v) { moveTo(g.l + v.clientX - g.x, g.t + v.clientY - g.y); }, up = function () { stageEl.style.cursor = ''; stageEl.removeEventListener('pointermove', mv); stageEl.removeEventListener('pointerup', up); stageEl.removeEventListener('pointercancel', up); }; stageEl.addEventListener('pointermove', mv); stageEl.addEventListener('pointerup', up); stageEl.addEventListener('pointercancel', up); });
        stageEl.addEventListener('keydown', function (e) { var d = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key]; if (!d || e.target !== stageEl) return; e.preventDefault(); moveTo(at.x + d[0], at.y + d[1]); });
      }
      if (window.ResizeObserver && screenEl.firstElementChild) { var tall = 0, grow = new fdoc.defaultView.ResizeObserver(function () { var n = screenEl.firstElementChild && screenEl.firstElementChild.offsetHeight; if (n && Math.abs(n - tall) > 1) { tall = n; dress(); fit(); } }); grow.observe(screenEl.firstElementChild); }
      fdoc.addEventListener('keydown', function (e) { if (e.code === 'Space') window._tsSpace = true; }, true); fdoc.addEventListener('keyup', function (e) { if (e.code === 'Space') window._tsSpace = false; }, true); fdoc.defaultView.addEventListener('blur', function () { window._tsSpace = false; });
      fdoc.addEventListener('click', function (e) { if (testing()) return; if (panned || spaceOn()) { stop(e); panned = false; return; } stop(e); var n = nextPick(e.target); if (n) pick(n, n.same); }, true);
      if (picked) { var again = picked.cls ? screenEl.querySelector(picked.cls) : null; if (again) { again.classList.add('ts-picked'); picked.el = again; picked.node = null; picked.part = null; } }
      ['dark', 'light'].forEach(function (md) { setMode(md); readLive(screenEl, md); }); setMode(mode);
      if (FONT) live.font = firstFamily(fdoc.defaultView.getComputedStyle(screenEl).getPropertyValue(FONT.v));
      // The theme put on the new screen before it shows (its system's colours read above, without it).
      hideUnused();
      if (drawnOnce) paint();
      frame.style.visibility = '';
      fit();
    };
    var tokSaved = (brief.tokens && typeof brief.tokens === 'object') ? brief.tokens : {};   // a theme being edited keeps its own
    ['light', 'dark', 'all', 'text', 'bp', 'detached', 'alias'].forEach(function (k) { tokOver[k] = Object.assign({}, tokSaved[k] || {}); });
    var pickCard = root.querySelector('.cc-ts-pick');
    var tokKind = function (v) { var x = String((v.values || [])[0] == null ? '' : v.values[0]).trim(); return /^(true|false)$/i.test(x) ? 'bool' : hexOf(x) ? 'colour' : /^-?[\d.]+(px|rem|em)?$/.test(x) || v.fromCss ? 'size' : null; };
    var nowOf = function (v) { var raw = screenEl ? fdoc.defaultView.getComputedStyle(screenEl).getPropertyValue(v.var).trim() : ''; return raw || String((v.values || [])[v.fromCss ? 0 : modeIndex(mode)] || ''); };
    // A colour in light, and in dark: set by hand, else worked out from light when light was changed, else the system's.
    // What the preview draws each token as in a mode, the theme on it (its colours, the primary moved, each change by
    // hand): read from the frame once per mode and paint, so a component picked shows the values it has now, never
    // the system's from before the theme. The other mode is read with its own CSS in place for that moment.
    var THEMED = {};
    var themed = function (md) {
      if (THEMED[md]) return THEMED[md];
      var out = THEMED[md] = {}; if (!fdoc || !screenEl || !tstyle) return out;
      var was = tstyle.textContent, swap = md !== mode;
      // Nothing moves while the other mode is read: a colour with a transition would otherwise be seen changing to it and back.
      var still = swap && fdoc.head.appendChild(fdoc.createElement('style')); if (still) still.textContent = '*, *::before, *::after { transition: none !important; }';
      if (swap) { if (source === 'scratch') tstyle.textContent = themeCss(current(), '#ts-screen', md); setMode(md); }
      var cs = fdoc.defaultView.getComputedStyle(screenEl);
      VARS.forEach(function (v) { if (v.var) { var x = cs.getPropertyValue(v.var).trim(); if (x) out[v.var] = x; } });
      if (swap) { setMode(mode); tstyle.textContent = was; void fdoc.defaultView.getComputedStyle(screenEl).color; still.remove(); }
      return out;
    };
    var lightOf = function (v) { return tokOver.light[v.var] || hexOf(themed('light')[v.var]) || shown(v, 'light') || '#000000'; };
    var darkOf = function (v) { return tokOver.dark[v.var] || (tokOver.light[v.var] ? tokenDark({ v: v.var }, tokOver.light[v.var]) : hexOf(themed('dark')[v.var]) || shown(v, 'dark')) || lightOf(v); };
    // Every component an element sits in, the outermost first: a click picks the innermost, the others a click away.
    // The layer clicked inside a component: an icon (an svg or anything named icon), else a text (an element with words
    // of its own), else none (the component as a whole).
    // The element of that layer: the icon (its outermost icon part inside the component) or the text itself.
    var partEl = function (t, comp, part) {
      if (part === 'text') return t;
      var found = null; for (var n = t; n && n !== comp; n = n.parentElement) { if (n.tagName && /^(svg|img)$/i.test(n.tagName) || /(^|[\s-])icon/i.test(String(n.getAttribute && n.getAttribute('class') || ''))) found = n; }
      return found || t;
    };
    var partOf = function (t, comp) {
      if (!t || t === comp) return null;
      for (var n = t; n && n !== comp; n = n.parentElement) { if (n.tagName && /^(svg|use|path|img)$/i.test(n.tagName) || /(^|[\s-])icon/i.test(String(n.getAttribute && n.getAttribute('class') || ''))) return 'icon'; }
      return Array.prototype.some.call(t.childNodes || [], function (x) { return x.nodeType === 3 && x.textContent.trim(); }) ? 'text' : null;
    };
    // The tokens the picked element draws with: those its own rules (and its parts') name, its hover, focus and press
    // included (the preview reacts to them), so another variant's (a size, a type, a status it is not) stays out.
    // Nothing found: all of them.
    // The tokens the picked element really draws with, as the cascade decides: for it and its own parts (a part inside a
    // nested component is that component's), each property's winning rule (importance, specificity, order), and the
    // tokens it names, whichever component they belong to. Its hover, focus and press rules count as well (the preview
    // reacts to them), without hiding the value at rest. Another variant's or state's rules lose or do not match.
    // Nothing found: the component's own tokens.
    // Every shadow root under an element, those inside others too, and the styles each draws with. Roots that draw with the
    // same styles are read once.
    var rootsIn = function (el) { var out = []; (function go(n) { Array.prototype.forEach.call(n.querySelectorAll('*'), function (x) { if (x.shadowRoot) { out.push(x.shadowRoot); go(x.shadowRoot); } }); })(el); return out; };
    var insideOf = function (sr) {
      var own = Array.prototype.slice.call(sr.querySelectorAll('style')), key = own.map(function (s) { return s.getAttribute('data-dse-adopted') || s.textContent; }).join('\n');
      // Read in a sheet of its own: one just written into a root has none to read yet.
      return INSIDE[key] || (INSIDE[key] = { sheets: own.map(function (s) { if (s.sheet) return s.sheet; var x = new CSSStyleSheet(); x.replaceSync(s.textContent); return x; }).concat(Array.prototype.slice.call(sr.adoptedStyleSheets || [])) });
    };
    var tokRules = function () { return !fdoc ? [] : fdoc._tokRules || (fdoc._tokRules = READ.rulesOf(fdoc.styleSheets)); };   // nothing to preview, so no rule to read
    // The tokens the screen on show really draws with: those named by the rules that match something on it (and its
    // inline styles), followed through each custom property the page defines from another (--a: var(--b)).
    var usedOnScreen = function () {
      var used = {}, defs = {}, root = fdoc.documentElement;
      tokRules().forEach(function (r) {
        var on = false, glob = false;
        r.sels.forEach(function (x) { try { if (!on && (screenEl.matches(x.s) || screenEl.querySelector(x.s))) on = true; if (!glob && (root.matches(x.s) || fdoc.body.matches(x.s))) glob = true; } catch (e) { /* a selector this browser does not read */ } });
        // A property drawn (a colour, a size) uses its tokens; a custom property only defines one from others, which
        // counts only once something draws with it.
        r.decls.forEach(function (d) { var def = /^--/.test(d.prop); if (on && !def) d.vars.forEach(function (v) { used[v] = 1; }); if ((on || glob) && def) defs[d.prop] = (defs[d.prop] || []).concat(d.vars); });
      });
      // What draws in a shadow root draws with the tokens its own styles name, which no rule of the document says.
      ROOTS.forEach(function (sr) {
        var k = insideOf(sr); if (!k.tok) k.tok = READ.rulesOf(k.sheets).map(function (r) { return { r: r, on: false }; });
        k.tok.forEach(function (x) { if (!x.on) x.on = x.r.sels.some(function (y) { if (/^:host/.test(y.s)) return true; try { return !!sr.querySelector(y.s); } catch (e) { return false; } }); });
      });
      Object.keys(INSIDE).forEach(function (n) { (INSIDE[n].tok || []).forEach(function (x) { if (x.on) x.r.decls.forEach(function (d) { if (/^--/.test(d.prop)) defs[d.prop] = (defs[d.prop] || []).concat(d.vars); else d.vars.forEach(function (v) { used[v] = 1; }); }); }); });
      (screenEl.innerHTML.match(/var\((--[\w-]+)/g) || []).forEach(function (m) { used[m.slice(4)] = 1; });
      // A web component's own styles, kept in its shadow root: what each declaration draws with, and what it only passes on.
      var seenCss = {}, inShadow = function (r) { Array.prototype.forEach.call(r.querySelectorAll('*'), function (e) {
        if (!e.shadowRoot) return;
        Array.prototype.forEach.call(e.shadowRoot.querySelectorAll('style'), function (st) {
          var css = st.textContent; if (!css || seenCss[css]) return; seenCss[css] = 1;
          (css.match(/[\w-]+\s*:[^;{}]*var\([^;{}]*/g) || []).forEach(function (d) {
            var prop = d.slice(0, d.indexOf(':')).trim(), names = (d.match(/var\(\s*--[\w-]+/g) || []).map(function (m) { return m.replace(/var\(\s*/, ''); });
            if (/^--/.test(prop)) defs[prop] = (defs[prop] || []).concat(names); else names.forEach(function (n) { used[n] = 1; });
          });
        });
        inShadow(e.shadowRoot);
      }); };
      inShadow(screenEl);
      var todo = Object.keys(used);
      while (todo.length) { var v = todo.pop(); (defs[v] || []).forEach(function (w) { if (!used[w]) { used[w] = 1; todo.push(w); } }); }
      return used;
    };
    // The tokens the CSS reads that a value given here reaches: each is given one of its own, and counts only when something
    // drawn takes it. One a component sets on itself, or whose rule loses to another, changes nothing and is not offered.
    // All of a kind at once first, each its own value to be told apart by; what is left (drawn through a sum) one by one.
    var REACH = null, reaches = function () {
      var out = {}, W = fdoc.defaultView, st = screenEl.style, cand = READS.filter(function (v) { return USED[v.var]; }); if (!cand.length) return out;
      var els = Array.prototype.slice.call(screenEl.querySelectorAll('*')); ROOTS.forEach(function (sr) { els.push.apply(els, sr.querySelectorAll('*')); });
      var PROPS = { text: ['fontSize'], weight: ['fontWeight'], line: ['lineHeight'], letter: ['letterSpacing'], corner: ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'], height: ['height', 'minHeight', 'maxHeight'], padding: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'] };
      Object.keys(PROPS).forEach(function (kind) {
        // Kept in the order of their sizes, so a component's own limits still choose between them.
        var of = cand.filter(function (v) { return v.sets === kind; }).sort(function (x, y) { return inPx(x.values[0]) - inPx(y.values[0]); }), step = kind === 'weight' ? 2 : 16, from = kind === 'weight' ? 1 : 2000; if (!of.length) return;
        of.forEach(function (v, i) { st.setProperty(v.var, from + i * step + (kind === 'weight' ? '' : 'px')); });
        els.forEach(function (el) { var cs = W.getComputedStyle(el); PROPS[kind].forEach(function (p) { var i = Math.round((parseFloat(cs[p]) - from) / step), near = i >= 0 && i < of.length && Math.abs(parseFloat(cs[p]) - from - i * step) <= (kind === 'weight' ? 0 : 6); if (near) out[of[i].var] = 1; }); });
        of.forEach(function (v) { st.removeProperty(v.var); });
        var left = of.filter(function (v) { return !out[v.var]; }); if (!left.length) return;
        var says = function () { return els.map(function (el) { var cs = W.getComputedStyle(el); return PROPS[kind].map(function (p) { return cs[p]; }).join(); }); }, was = says();
        var moves = function (list) { list.forEach(function (v) { st.setProperty(v.var, kind === 'weight' ? '1' : '2000px'); }); var yes = says().some(function (x, i) { return x !== was[i]; }); list.forEach(function (v) { st.removeProperty(v.var); }); return yes; };
        if (moves(left)) left.forEach(function (v) { if (left.length === 1 || moves([v])) out[v.var] = 1; });
      });
      // One a web component here gives itself again (:host) stays as it is there, whatever a theme says: some parts would
      // change and the rest not (a field tighter than the button beside it), so it is not offered.
      var hosts = els.filter(function (el) { return el.shadowRoot; }), won = hosts.length ? cand.filter(function (v) { return out[v.var]; }) : [];   /* a part its component leaves out of the page says '' */
      won.forEach(function (v) { st.setProperty(v.var, '1234px'); });
      hosts.forEach(function (el) {
        var up = el.parentElement || el.getRootNode().host; if (!up) return; var cs = W.getComputedStyle(el), us = W.getComputedStyle(up);
        won.forEach(function (v) { var x = cs.getPropertyValue(v.var).trim(); if (x && x !== '1234px' && us.getPropertyValue(v.var).trim() === '1234px') delete out[v.var]; });   // where what holds it has the theme's: its own, not a part of the page kept in one look (a banner always dark)
      });
      won.forEach(function (v) { st.removeProperty(v.var); });
      return out;
    };
    // The theme's own settings, each shown only when the screen draws with its token: one nothing on the screen uses
    // (a menu's gradient on screens with no menu) is left out, so every setting shown changes something you see.
    var USED = {};   // the tokens the screen on show draws with (hideUnused)
    var hideUnused = function () {
      if (!screenEl || !fdoc) return;
      var used = USED = usedOnScreen(), any = function (vs) { return vs.some(function (v) { return v && used[v]; }); }; REACH = REACH || reaches();
      var rowOf = function (id) { var x = $(id) || root.querySelector('[data-sw="' + id + '"]'); return x && x.closest('.pg-ctl'); };
      var set = [['ts-primary', [PRIMARY && PRIMARY.v]], ['ts-secondary', [SECONDARY && SECONDARY.v]], ['ts-bg', [APP_BG && APP_BG.v]], ['ts-hbg', HEADER_BG ? HEADER_BG.vars : []], ['ts-btn-r', [BTN && BTN.v].concat(BTN ? followers(BTN.v).map(function (v) { return v.var; }) : [])], ['ts-card-r', [CARD && CARD.v].concat(CARD ? followers(CARD.v).map(function (v) { return v.var; }) : [], SURFACE_R)], ['ts-space', SPACES.map(function (v) { return v.var; })], ['ts-border', [BORDER && BORDER.v]], ['ts-blur', VARS.filter(function (v) { return v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma); }).map(function (v) { return v.var; })], ['shadows', SHADOW_ALL.concat(SHADOW_COLOURS.map(function (v) { return v.var; }), VARS.filter(function (v) { return v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma); }).map(function (v) { return v.var; }))], ['ts-shc', SHADOW_COLOURS.map(function (v) { return v.var; })]];   // the switch has no CSS of its own: shown with the shadows it turns on
      STOPS.forEach(function (st) { set.push([st.id, [st.v]]); });
      SCALES.forEach(function (s) { set.push([s.id, s.of.filter(function (v) { return REACH[v.var]; }).map(function (v) { return v.var; })]); });
      set.forEach(function (x) { var r = rowOf(x[0]); if (r) r.hidden = !any(x[1]); });
      if (BTN && BTN.read && !REACH[BTN.v]) rowOf('ts-btn-r').hidden = true;
      var fr = rowOf('ts-font'); if (fr) fr.hidden = !FONT;   // no token holds the family: choosing one would change nothing
      // What a theme cannot change here is said, so a short list never looks like a fault.
      var no = $('ts-not-here'), off = [['ts-font', 'font family'], ['ts-btn-r', 'roundness'], ['ts-space', 'spacing'], ['shadows', 'shadows']].filter(function (x) { var r = rowOf(x[0]); return (!r || r.hidden) && !(x[0] === 'ts-btn-r' && rowOf('ts-card-r') && !rowOf('ts-card-r').hidden); }).map(function (x) { return x[0] === 'ts-space' && rowOf('ts-density') && !rowOf('ts-density').hidden ? 'other spacing' : x[1]; });
      // The button's corners alone have a token: every other corner is the CSS's own.
      if (BTN && BTN.read && !rowOf('ts-btn-r').hidden && rowOf('ts-card-r').hidden) off.splice(off[0] === 'font family' ? 1 : 0, 0, 'other corners');
      if (no) { no.hidden = !off.length; if (off.length) { var list = off.length > 1 ? off.slice(0, -1).join(', ') + ' and ' + off[off.length - 1] : off[0]; no.textContent = (list.charAt(0).toUpperCase() + list.slice(1)) + (off.length > 1 || off[0] === 'shadows' ? ' are' : ' is') + ' fixed in this system\u2019s CSS. Change ' + (off.length > 1 || off[0] === 'shadows' ? 'them' : 'it') + ' in its code.' + (off[0] === 'font family' ? SASS() : ''); } }
    };
    var usedBy = function (c) {
      tokRules();
      if (c.key === '__app' || c.key === '__text') return null;   // a text of its own: its text style alone
      var root0 = c.part && c.node ? c.node : c.el;   // a layer picked: that layer alone
      var targets = [root0].concat(Array.prototype.filter.call(root0.querySelectorAll('*'), function (n) { var ch = compChain(n), last = ch[ch.length - 1]; return !last || last.el === c.el || last.key === c.key; }));   /* its own tag inside the part that carries its name is it too */
      var other = function (h) { var ch = compChain(h); if (ch.length && ch[ch.length - 1].el === h) return ch[ch.length - 1].key !== c.key; var k = SAID[h.localName]; return !!k && k !== c.key; };
      var got = READ.drawsWith(targets, fdoc._tokRules, function (sr) { var k = insideOf(sr); return k.rules || (k.rules = READ.rulesOf(k.sheets)); }, other);
      c.who = got.who;   // each token, the elements that draw with it: what a token's row outlines on the screen
      if (c.draws) got = c.draws;   // picked in a product: the one there draws with its own, another size or kind than the screen's
      c.units = got.units;
      var toks = got.vars.map(function (v) { return BYVAR[v]; }).filter(Boolean).sort(function (a, b) { return (OWNER[b.var] ? 1 : 0) - (OWNER[a.var] ? 1 : 0); });   // its own first, then those it shares
      return toks.length ? toks : null;
    };
    // What a click picks: the innermost component under the pointer, then, clicked again, its layers (its row, cell, icon
    // or text). The components it sits in are in the card's path.
    var SPEC = [['.cc-te-s-c-p', 'ts-primary-hex', 'Primary colour'], ['.cc-te-s-c-s', 'ts-secondary-hex', 'Secondary colour'], ['.cc-te-s-face', 'ts-font', 'Font family'], ['.cc-spec-blob.is-a', 'ts-primary-hex', 'Primary colour'], ['.cc-spec-blob.is-b', 'ts-secondary-hex', 'Secondary colour'], ['.cc-spec-title, .cc-spec-glyph', 'ts-font', 'Font family']];
    var SWATCH = { Primary: ['ts-primary-hex', 'Primary colour'], Secondary: ['ts-secondary-hex', 'Secondary colour'], Background: ['ts-bg-hex', 'App background'], 'Button corner': ['ts-btn-r', 'Button roundness'], 'Card corner': ['ts-card-r', 'Card roundness'] };
    var fieldPick = function (t) {
      if (!t || !t.closest) return null;
      var rp = t.closest('[data-ramp]'), rv = rp && VARS.filter(function (v) { return v.var === rp.getAttribute('data-ramp') && /\d$/.test(v.figma); })[0]; if (rv) return { el: rp, key: '__tok', v: rv, name: String(rv.figma).split('/').pop(), chain: [], cls: '', part: null };
      var sw = t.closest('.cc-spec-sw'), to = sw && SWATCH[sw.textContent.trim()]; if (to) return { el: sw, key: '__field', field: to[0], name: to[1], chain: [], cls: '', part: null };
      for (var i = 0; i < SPEC.length; i++) { var el = t.closest(SPEC[i][0]); if (el) return { el: el, key: '__field', field: SPEC[i][1], name: SPEC[i][2], chain: [], cls: '', part: null }; }
      return null;
    };
    var nextPick = function (t) {
      var fp = fieldPick(t); if (fp) return fp;
      var chain = compChain(t);
      if (!chain.length && t && t.closest) { var tile = t.closest('.cc-spec-stage') || t.closest('.cc-spec-tile'), inside = tile && Array.prototype.filter.call(tile.querySelectorAll('*'), function (x) { return compChain(x).length; })[0]; if (inside && !(picked && picked.el === inside)) return nextPick(inside); if (inside) return null; }
      // No component under the pointer: a text of its own is picked by its text style (the balance on a screen, a title);
      // anything else picks nothing (the app's background is the form's).
      if (!chain.length) { var tx = TEXT_STYLES.length && t && t.nodeType === 1 && ownText(t) ? t : null; return tx && !(picked && picked.el === tx) ? { el: tx, key: '__text', cls: '', chain: [], part: null } : null; }
      var at = picked ? chain.map(function (x) { return x.el; }).indexOf(picked.el) : -1;
      var mk = function (x, part) { return { el: x.el, key: x.key, cls: x.cls, chain: chain, part: part || null }; };
      // The innermost component under the pointer first (a button in a card is the button), the ones it sits in a click
      // away in the card's path; a click on the one picked goes into its layers.
      if (at < chain.length - 1) return mk(chain[chain.length - 1]);
      // The deepest component picked: each click goes one layer deeper toward what was clicked (a table, its row, the
      // cell, its text), as Figma's does. A wrapper the same size as the one layer inside it is passed through.
      var from = picked.node && picked.node.contains(t) ? picked.node : picked.el;
      if (t === from) return null;
      var step = t; while (step.parentElement && step.parentElement !== from) step = step.parentElement;
      if (!from.contains(step) || step === from) return null;
      while (step.children.length === 1 && step.children[0].contains(t) && !ownText(step) && sameBox(step, step.children[0])) step = step.children[0];
      var n = mk(chain[at], layerName(step)); n.same = true; n.node = step; return n;
    };
    var ownText = function (el) { return Array.prototype.some.call(el.childNodes || [], function (x) { return x.nodeType === 3 && x.textContent.trim(); }); };
    var sameBox = function (a, b) { var x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.abs(x.width - y.width) < 2 && Math.abs(x.height - y.height) < 2; };
    // A layer named for what it is: a row, a cell, an icon, a text…, else after its own class.
    var layerName = function (el) {
      var tag = String(el.tagName || '').toLowerCase(), cls = String(el.getAttribute('class') || '');
      var byTag = { tr: 'row', td: 'cell', th: 'header cell', thead: 'header', tbody: 'rows', tfoot: 'footer', li: 'item', label: 'label', button: 'button', a: 'link', input: 'field', textarea: 'field', select: 'field', svg: 'icon', img: 'image' };
      if (/(^|[\s-])icon/i.test(cls)) return 'icon';
      if (byTag[tag]) return byTag[tag];
      if (/(^|[\s_-])row([\s_-]|$)/i.test(cls)) return 'row';
      if (/(^|[\s_-])cell([\s_-]|$)/i.test(cls)) return 'cell';
      if (ownText(el)) return 'text';
      var first = cls.split(/\s+/).filter(function (x) { return x && !/^ts-/.test(x); }).pop();
      return first ? first.replace(/[-_]+/g, ' ') : tag;
    };
    var compChain = function (el) {
      var out = [];
      for (var n = el; n && n.nodeType === 1 && n.id !== 'ts-screen'; n = n.parentElement) {
        var fn = figNames(n), tag = /-/.test(n.localName) ? n.localName : '', said = String(n.getAttribute('class') || ''), cls = fn.concat(/(^|\s)cc-/.test(said) ? [] : said.split(/\s+/), tag || []);   // its Figma name first (a Showroom screen marks each component with it), then its classes (never those of the preview's own tiles), then a web component's own tag
        for (var i = 0; i < cls.length; i++) { var k = compKey(cls[i]); if (k && COMP_TOK[k] && !out.some(function (x) { return x.key === k; })) { out.unshift({ el: n, key: k, cls: i < fn.length ? '[data-figma="' + fn[0].replace(/"/g, '') + '"]' : cls[i] === tag ? tag : '.' + CSS.escape(cls[i]) }); break; } }
      }
      return out;
    };
    // What is being changed stays marked on the screen: its outline, and a label with its name (and the layer, an icon
    // or a text, when one is picked), placed at its top left and moved with it.
    // A name on the screen, at the top left of what it names, moved with it (inside the screen, so it scrolls with it).
    // A name label, in the panel over the preview, never inside the screen: it keeps its size at any zoom, and sits just
    // above what it names (just below where there is no room above), never over it.
    var tagLayer = function () { return box && box.parentNode; };
    var placeTag = function (lab, el) {
      var stage = tagLayer(); if (!stage || !frame || !el || !el.isConnected) return;
      var fr = frame.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = frame.offsetWidth ? fr.width / frame.offsetWidth : 1, r = el.getBoundingClientRect();
      var x0 = fr.left - sr.left + stage.scrollLeft, y0 = fr.top - sr.top + stage.scrollTop, gap = 4;
      var top = y0 + r.top * k - lab.offsetHeight - gap;
      if (top < stage.scrollTop) top = y0 + r.bottom * k + gap;
      lab.style.top = Math.round(top) + 'px'; lab.style.left = Math.round(Math.max(stage.scrollLeft, x0 + r.left * k)) + 'px';
    };
    // The dashed box over a part, drawn above the preview (as the names are), so a part's own paint never hides it:
    // key 'hover' the part under the pointer, 'tok' the parts a token's row draws with.
    var placeBox = function (b) {
      var stage = tagLayer(), el = b._for; if (!stage || !frame || !el || !el.isConnected) { b.hidden = true; return; }
      var fr = frame.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = frame.offsetWidth ? fr.width / frame.offsetWidth : 1, r = el.getBoundingClientRect();
      var x0 = fr.left - sr.left + stage.scrollLeft, y0 = fr.top - sr.top + stage.scrollTop;
      b.hidden = !(r.width && r.height);
      b.style.left = (x0 + r.left * k) + 'px'; b.style.top = (y0 + r.top * k) + 'px'; b.style.width = (r.width * k) + 'px'; b.style.height = (r.height * k) + 'px';
    };
    var boxes = function (key, els) {
      var stage = tagLayer(); if (!stage) return;
      Array.prototype.forEach.call(stage.querySelectorAll('.cc-ts-hitbox[data-box="' + key + '"]'), function (b) { b.remove(); });
      (els || []).forEach(function (el) { if (!el) return; var b = document.createElement('div'); b.className = 'cc-ts-hitbox' + (key === 'tok' ? ' is-tok' : ''); b.setAttribute('data-box', key); b.setAttribute('aria-hidden', 'true'); b._for = el; stage.appendChild(b); placeBox(b); });
    };
    var tokBoxes = function () { boxes('tok', fdoc ? Array.prototype.slice.call(fdoc.querySelectorAll('.ts-tok-hit')) : []); };
    var tagOn = function (id, el, text) {
      var stage = tagLayer(); if (!stage) return;
      var lab = document.getElementById(id);
      if (!el || !text) { if (lab) lab.remove(); return; }
      if (!lab) { lab = document.createElement('div'); lab.id = id; lab.className = 'cc-ts-tag'; lab.setAttribute('aria-hidden', 'true'); stage.appendChild(lab); }
      lab.textContent = text; lab._for = el; placeTag(lab, el);
    };
    // A pick's name: its component's, else (a text of its own) its text style's.
    var nameOf = function (c) { if (!c) return ''; if (c.key === '__field' || c.key === '__tok') return c.name; if (c.key === '__text') { var st = styleOf(c.el); return st ? st.scale : 'Text'; } return COMP_TOK[c.key] && c.key !== '__all' ? COMP_TOK[c.key].name : ''; };
    // A linked token shows what it follows, whenever that changes (its field is locked, so it is never being typed in).
    var refreshLinked = function () {
      if (!fdoc || !screenEl) return;
      Array.prototype.forEach.call(pickCard.querySelectorAll('.cc-ts-tok.is-linked[data-hit]'), function (row) {
        var cssVar = row.getAttribute('data-hit'), v = BYVAR[cssVar]; if (!v) return;
        var num = row.querySelector('input[data-kind="size"]');
        if (num) { var raw = fdoc.defaultView.getComputedStyle(screenEl).getPropertyValue(cssVar).trim(), sc = +num.getAttribute('data-scale') || 1, n = parseFloat(raw); if (!isNaN(n)) num.value = num.getAttribute('data-px') ? Math.round(n) : Math.round(n * sc * 100) / 100; }
        Array.prototype.forEach.call(row.querySelectorAll('input[data-kind="colour-hex"]'), function (h) { var md = h.getAttribute('data-mode'), val = md === 'dark' ? darkOf(v) : lightOf(v), sw = h.parentNode.querySelector('[data-kind="colour"]'); h.value = val; if (sw) sw.value = hex6(val); });
        Array.prototype.forEach.call(row.querySelectorAll('.cc-ts-chip-mode'), function (f) { var sw = f.querySelector('.cc-ts-chip-swatch'), val = f.getAttribute('data-mode') === 'dark' ? darkOf(v) : lightOf(v); if (sw) { sw.style.background = val; sw.title = hex6(val); } });
        var sw2 = row.querySelector('.pg-switch[data-kind="bool"]'); if (sw2) sw2.setAttribute('aria-checked', String(/^true$/i.test(fdoc.defaultView.getComputedStyle(screenEl).getPropertyValue(cssVar).trim())));
      });
    };
    var placeLabel = function () {
      if (!fdoc || !screenEl) return;
      Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-picked-part'), function (x) { if (!picked || x !== picked.node) x.classList.remove('ts-picked-part'); });
      if (!picked || !picked.el || !picked.el.isConnected) { tagOn('ts-pick-label', null, ''); return; }
      if (picked.part && picked.node) picked.node.classList.add('ts-picked-part');
      tagOn('ts-pick-label', (picked.part && picked.node) || picked.el, nameOf(picked) + (picked.part ? ' › ' + picked.part : ''));
      var hv = document.getElementById('ts-hover-label'); if (hv && hv._for) placeTag(hv, hv._for);
      var st = tagLayer(); if (st) Array.prototype.forEach.call(st.querySelectorAll('.cc-ts-hitbox'), placeBox);
    };
    // The text style a picked text is drawn in: the system's style whose own variables, read where the text is (so at the
    // screen's breakpoint), give its size, weight and line height; and a choice of the others, for this text in every
    // copy of the component.
    var textElOf = function (t) { if (ownText(t)) return t; var all = t.querySelectorAll('*'); for (var i = 0; i < all.length; i++) if (ownText(all[i])) return all[i]; return null; };
    var nodeSel = function (el) { var cl = Array.prototype.filter.call(el.classList, function (x) { return !/^ts-/.test(x); }); return cl.length ? cl.map(function (x) { return '.' + CSS.escape(x); }).join('') : el.tagName.toLowerCase(); };
    var styleOf = function (el) {
      var cs = fdoc.defaultView.getComputedStyle(el), px = function (v) { return Math.round(parseFloat(v) * 10) / 10; }, best = null, bestScore = 0;
      TEXT_STYLES.forEach(function (st) {
        var get = function (p) { return p ? (p.var ? cs.getPropertyValue(p.var).trim() : String(p.value)) : ''; };
        if (px(get(st.size)) !== px(cs.fontSize)) return;
        var sc = 1 + (st.weight && String(parseInt(get(st.weight), 10)) === String(parseInt(cs.fontWeight, 10)) ? 2 : 0) + (st.lh && px(get(st.lh)) === px(cs.lineHeight) ? 1 : 0);
        if (sc > bestScore) { best = st; bestScore = sc; }
      });
      return best;
    };
    // A token's unit as its rules use it (usedBy), else as its value is written (px when it says px, none when not).
    var unitOf = function (v, cur) { var u = picked && picked.units && picked.units[v.var], own = (v.fromCss ? /(rem|em|%)$/i : /\d(rem|em)$/i).exec(String(cur).trim()); return own ? { unit: own[1], scale: 1 } :  v.sets === 'weight' || v.sets === 'line' ? { unit: '', scale: 1 } : u || (/px$/.test(String(cur).trim()) ? { unit: 'px', scale: 1 } : { unit: '', scale: 1 }); };
    // The text style a picked text is drawn in (named, not changed: a text keeps its style), and that style's own tokens
    // to change: its size and its line height at each breakpoint the system gives them. A change is the token's, so it
    // reaches every text in that style, breakpoint by breakpoint.
    var textRow = function (c) {
      if (!TEXT_STYLES.length || c.key === '__app') return '';
      var el = textElOf(c.node || c.el); if (!el) return '';
      var st = styleOf(el); if (!st) return '<p class="cc-ts-tok-group">Text style</p><p class="cc-ts-hint cc-ts-pick-empty">Not one of the system\'s text styles.</p>';
      var field = function (p, label) {
        if (!p || !p.var) return '';
        // Only the breakpoints the screens on show are at (phones: Phone), so what is changed is what is seen.
        var onShow = {}; (CC.screens || []).forEach(function (sc) { Object.keys(sc.modes || {}).forEach(function (k) { onShow[String(sc.modes[k]).toLowerCase()] = 1; }); });
        // Its value at each breakpoint is the variable's own (a text style lists the variable, not its modes).
        var m = p.modes; if (!m) { var vv = BYVAR[p.var]; m = {}; if (vv && vv.modes && vv.values) vv.modes.forEach(function (k, i) { if (vv.values[i] != null) m[k] = vv.values[i]; }); }
        p = { var: p.var, value: p.value, modes: m };
        var bps = Object.keys(p.modes || {}), seen = bps.filter(function (bp) { return onShow[bp.toLowerCase()]; }); if (seen.length) bps = seen; if (!bps.length) bps = [''];
        return '<div class="pg-ctl cc-ts-tok" data-hit="' + esc(p.var) + '"><span class="cc-mode-label">' + esc(label) + '</span><div class="cc-ts-field cc-ts-tok-field cc-ts-bps">' + bps.map(function (bp) {
          var over = (tokOver.bp[p.var] || {})[bp], now = over != null ? over : (bp ? p.modes[bp] : p.value);
          return '<label class="cc-ts-num cc-input cc-ts-tok-num cc-ts-bp"><input type="number" class="cc-ts-hex" data-kind="bp" data-var="' + esc(p.var) + '" data-bp="' + esc(bp) + '" data-orig="' + esc(parseFloat(bp ? p.modes[bp] : p.value) || 0) + '" step="1" min="0" value="' + esc(parseFloat(now) || 0) + '" aria-label="' + esc(label + (bp ? ' at ' + bp : '') + ' in px') + '"><span class="cc-ts-mode-tag" aria-hidden="true">' + esc(bp ? bp.charAt(0).toUpperCase() + bp.slice(1) : 'All breakpoints') + '</span><button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-bp-reset="' + esc(p.var) + '" data-bp="' + esc(bp) + '" title="Back to the style\'s own" aria-label="' + esc(label + (bp ? ' at ' + bp : '')) + ' back to the style\'s own"' + (over != null ? '' : ' hidden') + '>' + RESET + '</button></label>';
        }).join('') + '</div></div>';
      };
      return '<p class="cc-ts-tok-group">Text style · ' + esc(st.scale) + '</p>' + field(st.size, 'Size') + field(st.lh, 'Line height');
    };
    var ALL = { key: '__all', name: '', chain: [], cls: '', part: null, g: '', q: '', cq: '', tab: 'all' }, allOn = false, holdScope = false;
    // The components the preview draws, by name: what the Components tab lists. A system with nothing to preview yet still
    // has its tokens to set, each listed the same.
    var compsIn = function () { var o = {}; if (screenEl) Array.prototype.forEach.call(screenEl.querySelectorAll('[class]'), function (n) { compChain(n).forEach(function (x) { var ar = (x.el.offsetWidth * x.el.offsetHeight || 0) + (rootsIn(x.el).length || x.el.shadowRoot ? 1e9 : 0);   /* a web component drawn whole before a bare example with its class */ if (COMP_TOK[x.key] && (!o[x.key] || ar > o[x.key].ar)) { x.ar = ar; o[x.key] = x; } }); }); return Object.keys(o).map(function (k) { return { k: k, name: COMP_TOK[k].name, x: o[k] }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }); }); };
    // A component with tokens of its own that the preview does not draw: listed with the others, its tokens opened alone.
    var unseen = function (seen) { var on = {}, o = {}; seen.forEach(function (d) { on[d.k] = 1; }); VARS.forEach(function (v) { var g = String(v.figma || '').split('/')[0], k = normN(g); if (v.var && NAMES[k] && !on[k]) o[k] = { k: k, g: g, name: NAMES[k] }; }); return Object.keys(o).map(function (k) { return o[k]; }); };
    var showAll = function (keep) { allOn = true; ALL.el = screenEl; ALL.part = ALL.node = null; pick(ALL, keep); };
    var groupName = function (g) { return prettyName(g).replace(/^General$/, 'General sizes'); };
    // The groups open or closed, and what a search leaves.
    var filterAll = function () {
      if (ALL.tab === 'comp') { var cq = ALL.cq.trim().toLowerCase(), some = false; Array.prototype.forEach.call(pickCard.querySelectorAll('.cc-te-comp'), function (b) { b.hidden = !!cq && b.textContent.toLowerCase().indexOf(cq) < 0; if (!b.hidden) some = true; }); pickCard.querySelector('.cc-te-none').hidden = some; return; }
      // Two levels, as the components are: the groups, then one group's tokens under its own parts. A search at the first
      // level finds in every group at once, each one's name over what was found.
      var q = ALL.q.trim().toLowerCase(), any = false, inG = ALL.g, how = inG ? 'in' : q ? 'find' : 'nav'; pickCard.setAttribute('data-how', how);
      Array.prototype.forEach.call(pickCard.querySelectorAll('.cc-te-tg'), function (h) {
        var g = h.getAttribute('data-g'), away = !inG && !!NAMES[normN(g)], hit = 0, fam = null, famHit = 0, shut = function () { if (fam) fam.hidden = how !== 'in' || !famHit; famHit = 0; };
        for (var r = h.nextElementSibling; r && !r.matches('.cc-te-tg, .cc-te-none, .cc-te-sec'); r = r.nextElementSibling) {
          if (r.classList.contains('cc-te-fam')) { shut(); fam = r; continue; }
          var ok = !away && (!inG || inG === g) && (!q || (r.getAttribute('data-name') || '').indexOf(q) >= 0); if (ok) { hit++; famHit++; } r.hidden = !ok || how === 'nav'; var lb = r.querySelector('.cc-mode-label'); if (lb) { if (!lb.dataset.full) lb.dataset.full = lb.textContent; var pre = fam ? fam.textContent + ' / ' : ''; lb.textContent = how === 'in' && pre && lb.dataset.full.indexOf(pre) === 0 ? lb.dataset.full.slice(pre.length) : lb.dataset.full; }   // under its part's name, the rest of its own
        }
        shut(); h.hidden = !hit || how === 'in'; if (hit) any = true; h.querySelector('.cc-te-tg-n').textContent = hit;
      });
      Array.prototype.forEach.call(pickCard.querySelectorAll('.cc-te-sec'), function (x) { x.hidden = how !== 'nav'; });
      var first = true; Array.prototype.forEach.call(pickCard.querySelectorAll('.cc-te-fam'), function (x) { x.classList.toggle('is-first', !x.hidden && first); if (!x.hidden) first = false; });
      pickCard.querySelector('.cc-te-none').hidden = any;
    };
    // The parts of the screen drawn with a token, through what follows it.
    var drawnWith = function (cssVar, every) {
      var reach = {}; reach[cssVar] = 1;
      for (var again = true; again;) { again = false; LISTED.forEach(function (v) { if (reach[v.var]) return; if ((v.aliases || []).some(function (a) { return a && BY[a] && reach[BY[a].var]; }) || ['light', 'dark'].some(function (m) { var l = linkIn(tokOver.alias[v.var], m); return l && reach[l]; })) { reach[v.var] = 1; again = true; } }); }
      var out = [], dynOnly = []; tokRules().forEach(function (r) { if (!r.decls.some(function (d) { return d.vars.some(function (v) { return reach[v]; }); })) return; r.sels.forEach(function (x) { if (x.dyn && !every) return; try { Array.prototype.forEach.call(screenEl.querySelectorAll(x.s), function (el) { if (every && x.dyn) { dynOnly.push(el); return; } if (out.indexOf(el) < 0) out.push(el); }); } catch (e) { /* a selector this browser does not read */ } }); });
      if (every) { out.live = !out.length && dynOnly.length > 0; if (out.live) dynOnly.live = true; return out.length ? out : dynOnly; }
      return out.slice(0, 60);
    };
    // The preview follows the token being changed: only the components drawn with it, larger, with everything a click away.
    // From All tokens it goes there by itself. In a component picked in the preview it stays where the person is.
    var SCOPE = { v: null, view: 'all', els: [] };
    // A component chosen in the list is drawn alone, in the middle of the preview, as large as reads well. A product
    // shown is only put aside meanwhile: Done brings it back.
    var SOLO = null;
    var soloFit = function () {
      if (!SOLO) return; var b = SOLO.box, h = SOLO.hold; h.style.zoom = 1;
      var w = h.offsetWidth || 1, t = h.offsetHeight || 1; h.style.zoom = Math.max(0.5, Math.min(Math.max(w, t) < 32 ? 4 : 2, b.clientWidth * 0.72 / w, b.clientHeight * 0.72 / t)).toFixed(3); placeLabel();
    };
    var easeIn = function (el) { if (el && el.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }); };
    var unsolo = function (now) {
      if (!SOLO) return; var old = SOLO.box, back = !!PROD.key && !!PROD.el; SOLO = null; root.classList.remove('cc-te-solo'); root.classList.toggle('cc-te-on-prod', back);
      var end = function () { old.remove(); if (SOLO) return; screenEl.classList.remove('cc-te-alone'); if (fdoc._dress) fdoc._dress(); zoom = 1; at.x = at.y = 0; fit(); scopeShow(); if (!back && !now) easeIn(screenEl.querySelector('.cc-spec')); };
      if (back && !now) setTimeout(end, FADE + 20); else end();   // the product fades back in over the component first
    };
    // A copy with everything a web component keeps in its own root, which cloneNode leaves behind.
    var copyOf = function (el) {
      var c = el.cloneNode(true), fill = function (a, b) {
        if (a.shadowRoot && !b.shadowRoot && b.attachShadow) try {
          var sr = b.attachShadow({ mode: 'open' }), kids = Array.prototype.slice.call(a.shadowRoot.childNodes); if (a.shadowRoot.adoptedStyleSheets && a.shadowRoot.adoptedStyleSheets.length) sr.adoptedStyleSheets = a.shadowRoot.adoptedStyleSheets;
          kids.forEach(function (k) { var x = k.cloneNode(true); sr.appendChild(x); fill(k, x); });
        } catch (e) { /* drawn as its tag alone */ }
        if (a.children) for (var i = 0; i < a.children.length; i++) if (b.children[i]) fill(a.children[i], b.children[i]);
      };
      fill(el, c); return c;
    };
    var solo = function (el, name) {
      unsolo(true); scopeTo(null);
      if (!fdoc.getElementById('cc-te-solo-css')) { var st = fdoc.createElement('style'); st.id = 'cc-te-solo-css'; st.textContent = '#ts-screen.cc-te-alone{position:relative}#ts-screen.cc-te-alone>:not(.cc-te-solo-box){display:none!important}.cc-te-solo-box{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}.cc-te-solo-hold{display:grid;max-width:none}'; fdoc.head.appendChild(st); }
      var cs = fdoc.defaultView.getComputedStyle(el), par = el.parentElement, fills = !/inline/.test(cs.display) && par && el.offsetWidth >= par.clientWidth - parseFloat(fdoc.defaultView.getComputedStyle(par).paddingLeft) * 2 - 2, wide = el.offsetWidth;
      var bx = fdoc.createElement('div'), h = fdoc.createElement('div'), c = copyOf(el); bx.className = 'cc-te-solo-box'; h.className = 'cc-te-solo-hold';
      c.classList.remove('ts-picked', 'ts-tok-hit'); c.style.margin = '0'; if (/absolute|fixed|sticky/.test(cs.position)) { c.style.position = 'relative'; c.style.inset = 'auto'; }
      // A group drawn empty in the screens is shown with two of what it holds.
      var slot = c.querySelector('[class$="-slot"]:empty'), one = slot && /Group$/.test(name) && compsIn().filter(function (y) { return y.name.toLowerCase() === name.slice(0, -5).toLowerCase(); })[0];
      if (one) { slot.appendChild(copyOf(one.x.el)); slot.appendChild(copyOf(one.x.el)); var sl = c.querySelector('[class$="-label"]'); if (sl && sl.textContent.trim().length < 2) sl.textContent = 'Label'; }
      if (fills && wide) h.style.width = Math.max(wide, 120) + 'px'; else h.style.justifyItems = 'center';
      h.appendChild(c); bx.appendChild(h); screenEl.appendChild(bx); screenEl.classList.add('cc-te-alone'); bx.style.marginLeft = -bx.getBoundingClientRect().left + 'px'; bx.style.width = '100%'; easeIn(h); SOLO = { el: c, box: bx, hold: h, name: name };
      root.classList.add('cc-te-solo'); root.classList.remove('cc-te-on-prod'); zoom = 1; at.x = at.y = 0; fit(); soloFit();
      return c;
    };
    var scopeShow = function () {
      var sp = screenEl && screenEl.querySelector('.cc-spec'), hd = root.querySelector('.cc-ts-preview-head'); if (!sp || !hd) return;
      if (!fdoc.getElementById('cc-te-only-css')) { var st = fdoc.createElement('style'); st.id = 'cc-te-only-css'; st.textContent = '.cc-spec-tile.cc-te-more:not(.cc-te-hit){display:none}.cc-spec:not(.cc-te-only) .cc-spec-tile.cc-te-more{display:none}.cc-spec.cc-te-only .cc-spec-hero.cc-spec-hero,.cc-spec.cc-te-only .cc-spec-tile:not(.cc-te-hit){display:none}.cc-spec.cc-te-only .cc-spec-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr))}.cc-spec.cc-te-only .cc-spec-tile{min-height:220px;justify-content:center}.cc-spec.cc-te-only .cc-spec-tile.is-wide{grid-column:auto}.cc-spec.cc-te-only .cc-spec-stage{zoom:1.35}'; fdoc.head.appendChild(st); }
      var tiles = [];
      Array.prototype.forEach.call(sp.querySelectorAll('.cc-spec-tile'), function (t) { var on = SCOPE.v && SCOPE.els.some(function (x) { return t !== x && t.contains(x); }); t.classList.toggle('cc-te-hit', !!on); if (on) tiles.push(t); });
      var only = !!SCOPE.v && SCOPE.view === 'only' && tiles.length > 0, was = sp.classList.contains('cc-te-only');
      sp.classList.toggle('cc-te-only', only);
      hd.querySelector('.cc-te-pv-n').textContent = SCOPE.v ? String(BYVAR[SCOPE.v].figma).split('/').slice(-2).join(' / ') + (!tiles.length ? ' · not drawn in this preview' : SCOPE.els.live ? ' · only on hover or focus' : '') : 'Preview';
      var sw = hd.querySelector('.cc-te-pv-s'); sw.hidden = !SCOPE.v || !tiles.length; hd.classList.toggle('cc-te-scoped', !!SCOPE.v);
      sw.querySelector('.cc-count').textContent = tiles.length;
      Array.prototype.forEach.call(sw.children, function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-te-scope') === 'only') === only)); });
      if (only !== was && fdoc._dress) fdoc._dress();
      if (only !== was) { var se = fdoc.scrollingElement; if (se) se.scrollTop = 0; screenEl.scrollTop = 0; at.x = at.y = 0; fit(); }
      placeLabel();
    };
    var scopeTo = function (cssVar) {
      if (cssVar === SCOPE.v || (cssVar && (SOLO || !BYVAR[cssVar]))) return;
      if (cssVar && !SCOPE.v) SCOPE.view = picked === ALL ? 'only' : 'all'; SCOPE.v = cssVar; SCOPE.els = cssVar ? drawnWith(cssVar, true) : []; scopeShow();
    };
    var modeOf = function (e) { var f = e.target.closest && e.target.closest('.cc-ts-colour'), g = f && f.querySelector('.cc-ts-mode-tag'), md = g && g.textContent.trim().toLowerCase(); if (md === 'light' || md === 'dark') showMode(md); };
    root.addEventListener('pointerdown', modeOf, true); root.addEventListener('focusin', modeOf, true);
    // A size's field, its − and + included, shows the breakpoint it is for, as a colour's shows its mode.
    var sizeName = function (t) { return String(t || '').trim().toLowerCase().replace('mobile', 'phone'); };
    var bpOf = function (e) {
      var f = e.target.closest && e.target.closest('.cc-ts-bp'), g = f && f.querySelector('.cc-ts-mode-tag'); if (!g || !SIZE_AXIS) return;
      var x = SIZE_AXIS.values.filter(function (y) { return sizeName(y.label) === sizeName(g.textContent); })[0]; if (x && x.value !== bpNow) setBp(x.value);
    };
    root.addEventListener('pointerdown', bpOf, true); root.addEventListener('focusin', bpOf, true);
    pickCard.addEventListener('focusin', function (e) { var r = e.target.closest('[data-hit]'); if (r && !holdScope) scopeTo(r.getAttribute('data-hit')); var bv = e.target.getAttribute('data-bpv'), md = e.target.getAttribute('data-mode'); if (bv !== null && bv !== bpNow) setBp(bv); if (md && md !== mode) showMode(md); });
    pickCard.addEventListener('click', function (e) { var r = e.target.closest('[data-hit]'); if (r) scopeTo(r.getAttribute('data-hit')); }, true);
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-te-scope]'); if (b) { SCOPE.view = b.getAttribute('data-te-scope'); scopeShow(); } if (e.target.closest('[data-te-view="base"], [data-te-view="comp"]')) scopeTo(null); }, true);
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-te-view]'); var to = b && b.getAttribute('data-te-view'); if (to && to !== 'base' && !(allOn && ALL.tab === to)) { ALL.tab = to; showAll(); var t = pickCard.querySelector('[data-te-view="' + to + '"]'); if (t) t.focus({ preventScroll: true }); }
      var gb = e.target.closest('[data-te-group]'); if (gb) { ALL.tab = 'all'; ALL.g = gb.getAttribute('data-te-group'); ALL.q = ''; ALL.back = 'comp'; showAll(); var gk = pickCard.querySelector('[data-tok-done]'); if (gk) gk.focus({ preventScroll: true }); return; }
      var cb = e.target.closest('[data-te-comp]'); if (cb) { var ck = cb.getAttribute('data-te-comp'), d = compsIn().filter(function (y) { return y.k === ck; })[0]; if (d) { var alone = solo(d.x.el, d.name); pick({ el: alone, key: ck, cls: d.x.cls, chain: null, part: null }); prodSoon(); var db = pickCard.querySelector('[data-tok-done]'); if (db) db.focus({ preventScroll: true }); } } }, true);   // before the card's own clicks, which stop there
    // The arrow keys move between the tabs, as on every row of tabs.
    root.addEventListener('keydown', function (e) { var b = e.target.closest && e.target.closest('.cc-te-views [role="tab"]'); if (!b || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return; e.preventDefault(); var o = Array.prototype.slice.call(b.parentNode.children), i = o.indexOf(b); o[e.key === 'Home' ? 0 : e.key === 'End' ? o.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + o.length) % o.length].click(); });
    pickCard.addEventListener('input', function (e) { if (!e.target.closest('.cc-te-find')) return; e.stopImmediatePropagation(); if (ALL.tab === 'comp') ALL.cq = e.target.value; else ALL.q = e.target.value; filterAll(); var sl = pickCard.querySelector('.pg-controls'); if (sl) sl.scrollTop = 0; }, true);
    pickCard.addEventListener('change', function (e) { if (e.target.closest('.cc-te-find')) e.stopImmediatePropagation(); }, true);
    // One level at a time: inside a component the foot holds what is done to that component (its changes undone, or kept
    // and back to the theme), and the theme's own Cancel and Save come back with the theme.
    var CAME = '', AT = '', level = function () {
      var ac = panel.el.querySelector('.cc-ts-actions'); if (!ac) return; var on = !!picked && (picked.key !== '__all' || ALL.tab !== 'comp' && !!ALL.g); if (!on) AT = ''; ac.classList.toggle('is-comp', on);
      var u = ac.querySelector('[data-te-undo]'); if (u) u.disabled = !on || JSON.stringify(tokOver) === CAME;
    };
    panel.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-te-back]')) { e.stopImmediatePropagation(); var dn = pickCard.querySelector('[data-tok-done]'); if (dn) dn.click(); level(); return; }
      if (e.target.closest('[data-te-undo]')) { e.stopImmediatePropagation(); var was = JSON.parse(CAME); Object.keys(tokOver).forEach(function (k) { delete tokOver[k]; }); Object.assign(tokOver, was); repaint(); setTimeout(function () { if (picked) pick(picked, true); level(); }, 80); return; }
      setTimeout(level, 120);
    }, true);
    panel.el.addEventListener('input', function () { setTimeout(level, 120); });
    var pick = function (c, keep) {
      var lv = c.key !== '__all' ? c.key : ALL.tab !== 'comp' && ALL.g ? 'g:' + ALL.g : ''; if (!keep && lv && lv !== AT) CAME = JSON.stringify(tokOver); if (!keep) AT = lv;
      setTimeout(level, 0);
      // A colour of the scale: its own field in Tokens, in the mode on screen, with the preview left as it is.
      if (c.key === '__tok') {
        ALL.tab = 'all'; ALL.g = String(c.v.figma).split('/')[0]; ALL.q = ''; ALL.back = ''; showAll();
        var tf = Array.prototype.filter.call(pickCard.querySelectorAll('input[data-tok="' + c.v.var + '"]'), function (x) { return x.offsetWidth && x.type !== 'color' && (x.getAttribute('data-mode') || mode) === mode; })[0] || pickCard.querySelector('input[data-tok="' + c.v.var + '"][data-mode="' + mode + '"]');
        if (tf) { holdScope = true; tf.focus({ preventScroll: true }); holdScope = false; setTimeout(function () { tf.scrollIntoView({ block: 'center' }); }, 60); }
        return;
      }
      if (c.key === '__field') { allOn = false; var dn = pickCard.querySelector('[data-tok-done]'); if (dn) dn.click(); var fd = (mode === 'dark' && $(c.field.replace(/-hex$/, '-d-hex'))) || $(c.field); if (fd) { var ctl = fd.closest('.pg-ctl'); if (ctl) ctl.scrollIntoView({ block: 'center' }); var f2 = fd.offsetWidth ? fd : ctl && ctl.querySelector('button, input:not([hidden])'); if (f2) f2.focus(); } return; }
      if (!keep) {
        if (SOLO && !SOLO.box.contains(c.el)) unsolo();
        if (fdoc) Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-picked'), function (x) { x.classList.remove('ts-picked'); }); if (c.key !== '__all') c.el.classList.add('ts-picked');
        if (!c.chain) c.chain = compChain(c.el);
        c.cls = c.cls || (c.chain.filter(function (x) { return x.el === c.el; })[0] || {}).cls || '';
      }
      picked = c; focusMode(true); boxes('hover', []);   // what is picked carries its name, not the dashed box
      var comp = COMP_TOK[c.key] || { name: nameOf(c), toks: [] }, groups = {}, all = c.key === '__all', used = all ? null : usedBy(c);
      // A whole component lists every token of its own, in the system's order: a state not on the screen now (selected,
      // disabled) is a token to set like the others. Those it shares come after, as they were.
      if (used && !(c.part && c.node)) { var ownT = comp.toks.filter(function (v) { return OWNER[v.var] === c.key; }); used = ownT.concat(used.filter(function (v) { return ownT.indexOf(v) < 0; })); }
      if (all) LISTED.forEach(function (v) { if (v.fromCss && REACH && !REACH[v.var]) return; var kind = v.var && tokKind(v); if (!kind) return; var p = String(v.figma).split('/'), g = v.group || p[0]; (groups[g] = groups[g] || []).push({ v: v, kind: kind, label: p.slice(1).join(' / ') || p[0] }); });
      // A layer picked (a card's text) shows only what that layer draws with, never its component's other tokens.
      (used || (c.part && c.node ? [] : comp.toks)).forEach(function (v) { var kind = tokKind(v); if (!kind) return; var p = String(v.figma).split('/'), mine = OWNER[v.var] || comp.semantic, rest = mine ? restOf(v) : p, g = !mine ? 'shared' : (OWNER[v.var] && OWNER[v.var] !== c.key ? COMP_TOK[OWNER[v.var]].name + ' · ' : '') + (rest.length > 1 ? rest[0] : 'other'); if (!mine) { (groups[g] = groups[g] || []).push({ v: v, kind: kind, label: p.join(' / ') }); return; } (groups[g] = groups[g] || []).push({ v: v, kind: kind, label: rest.slice(rest.length > 1 ? 1 : 0).join(' / ') || rest.join(' / ') }); });
      var colourOf = function (x, md) {
        var dark = md === 'dark', val = dark ? darkOf(x.v) : lightOf(x.v), hand = dark ? !!tokOver.dark[x.v.var] : !!tokOver.light[x.v.var];
        return '<label class="cc-ts-colour cc-input"><input type="color" style="--te-a:' + alphaOf(val) + '" data-alpha="' + alphaOf(val) + '" data-tok="' + esc(x.v.var) + '" data-kind="colour" data-mode="' + md + '" value="' + esc(hex6(val)) + '" aria-label="' + esc(x.label + (dark ? ' in dark' : CLASS_AXIS ? '' : ' in light')) + '"><input type="text" class="cc-ts-hex" data-tok="' + esc(x.v.var) + '" data-kind="colour-hex" data-mode="' + md + '" value="' + esc(val) + '" spellcheck="false" aria-label="' + esc(x.label + (dark ? ' in dark, hex' : ' in light, hex')) + '">' +
          '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-tok-reset="' + esc(x.v.var) + '" data-kind="colour" data-mode="' + md + '" title="' + (dark ? 'Back to automatic' : 'Back to the theme') + '" aria-label="' + (dark ? 'Back to the automatic dark colour' : 'Back to the theme\'s colour') + '"' + (hand ? '' : ' hidden') + '>' + RESET + '</button><span class="cc-ts-mode-tag">' + (dark ? 'Dark' : esc(firstSays())) + '</span></label>';
      };
      // What a token follows in a mode (light when none is named): the theme's own link for that mode, else the system's.
      var aliasOf = function (v, md) { var mine = linkIn(tokOver.alias[v.var], md || 'light'); if (mine && BYVAR[mine]) return BYVAR[mine]; var m = modeIndex(md || 'light'), to = v.aliases && v.aliases[m] && BY[v.aliases[m]]; return to && to.var ? to : null; };
      var shortName = function (v) { var p = String(v.figma).split('/'); return (OWNER[v.var] && restOf(v).length ? restOf(v) : p).join(' / '); };
      var bpOf = function (v) { return SIZE_AXIS && (v.modes || []).length > 1 && SIZE_AXIS.values.every(function (y) { return v.modes.some(function (m) { return m.toLowerCase() === y.label.toLowerCase(); }); }) && /^-?[\d.]+px$/.test(String(v.values[0]).trim()); };
      var bpFields = function (x) {
        return '<div class="cc-ts-bps cc-te-bps">' + SIZE_AXIS.values.map(function (y) {
          var i = x.v.modes.map(function (m) { return m.toLowerCase(); }).indexOf(y.label.toLowerCase()), bp = x.v.modes[i], orig = parseFloat(x.v.values[i]) || 0, over = (tokOver.bp[x.v.var] || {})[bp];
          return '<label class="cc-ts-num cc-input cc-ts-tok-num cc-ts-bp"><input type="number" class="cc-ts-hex" data-kind="bp" data-var="' + esc(x.v.var) + '" data-bp="' + esc(bp) + '" data-bpv="' + esc(y.value) + '" data-orig="' + orig + '" step="1" min="0" value="' + (over != null ? parseFloat(over) : orig) + '" aria-label="' + esc(x.label + ' at ' + bp + ' in px') + '"><span class="cc-ts-mode-tag" aria-hidden="true">' + esc(y.label) + '</span><button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-bp-reset="' + esc(x.v.var) + '" data-bp="' + esc(bp) + '" title="Back to the theme" aria-label="' + esc(x.label + ' at ' + bp) + ' back to the theme"' + (over != null ? '' : ' hidden') + '>' + RESET + '</button></label>';
        }).join('') + '</div>';
      };
      var rowOf = function (x) {
        var cur = nowOf(x.v), over = tokOver.all[x.v.var], ctl;
        if (x.kind === 'colour') ctl = '<div class="cc-ts-pair">' + colourOf(x, 'light') + (COLOUR_AXIS ? colourOf(x, 'dark') : '') + '</div>';
        else if (x.kind === 'size' && bpOf(x.v)) ctl = bpFields(x);
        else if (x.kind === 'size') { var u = unitOf(x.v, cur); ctl = '<label class="cc-ts-num cc-input cc-ts-tok-num"><input type="number" class="cc-ts-hex" data-tok="' + esc(x.v.var) + '" data-kind="size" data-scale="' + u.scale + '" data-px="' + (/px$/.test(String(cur).trim()) && x.v.sets !== 'letter' ? 1 : '') + '" data-unit="' + (x.v.fromCss || /^r?em$/i.test(u.unit) ? u.unit : '') + '" step="' + (x.v.sets === 'weight' ? 100 : x.v.sets === 'letter' ? 0.01 : u.unit === 'px' || u.scale === 100 ? 1 : 0.1) + '" value="' + esc(u.unit === 'px' && x.v.sets !== 'letter' ? Math.round(parseFloat(cur) || 0) : Math.round((parseFloat(cur) || 0) * u.scale * (x.v.fromCss ? 10000 : 100)) / (x.v.fromCss ? 10000 : 100)) + '" aria-label="' + esc(x.label + (u.unit ? ' in ' + (u.unit === '%' ? 'percent' : u.unit) : '')) + '">' + (u.unit ? '<span class="cc-ts-mode-tag" aria-hidden="true">' + esc(u.unit) + '</span>' : '') + '</label>'; }
        else ctl = toggle(' data-tok="' + esc(x.v.var) + '" data-kind="bool" aria-label="' + esc(x.label) + '"', /^true$/i.test(cur));
        // A token that takes its value from another shows, as Figma does, the name of what it follows in its field instead
        // of a value (a colour's with its swatch), and a button there to detach it; detached, it is set on its own, and the
        // button beside its name links it again. Setting a value detaches it too.
        var src = aliasOf(x.v), own = ['light', 'dark', 'all'].some(function (k) { return tokOver[k][x.v.var] != null; });
        if (src && own) tokOver.detached[x.v.var] = 1;
        var linked = src && !tokOver.detached[x.v.var];
        if (linked) {
          var sw = x.kind === 'colour' ? '' : x.kind === 'size' ? '<span class="cc-ts-chip-icon" aria-hidden="true">#</span>' : '';
          ctl = '<div class="cc-ts-chipfield cc-input">' + (x.kind === 'colour' ? '<button type="button" class="cc-ts-alias-chip" data-lib="' + esc(x.v.var) + '" title="' + esc(src.figma) + ': choose another of the system\'s colours">' : '<span class="cc-ts-alias-chip" title="' + esc(src.figma) + '">') + '<span class="cc-ts-chip">' + sw + '<span>' + esc(shortName(src)) + '</span></span>' + (x.kind === 'colour' ? '</button>' : '</span>') + '<button type="button" class="cc-btn cc-btn--icon cc-ts-link-btn" data-detach="' + esc(x.v.var) + '" title="Detach: set it on its own" aria-label="Detach ' + esc(x.label) + ' from ' + esc(shortName(src)) + '">' + UNLINK + '</button></div>';
          // A colour: its light and its dark apart, side by side as an own value's pair is, each the name it follows with
          // that mode's swatch and the mode under it; the detach button after them.
          if (x.kind === 'colour') {
            var modeChip = function (md) { var val = md === 'dark' ? darkOf(x.v) : lightOf(x.v), msrc = aliasOf(x.v, md) || src; return '<label class="cc-ts-colour cc-input cc-te-linked"><input type="color" style="--te-a:' + alphaOf(val) + '" data-alpha="' + alphaOf(val) + '" data-tok="' + esc(x.v.var) + '" data-kind="colour" data-mode="' + md + '" data-linked="' + esc(msrc.var) + '" value="' + esc(hex6(val)) + '" aria-label="' + esc(x.label + ' in ' + md + ', follows ' + msrc.figma) + '"><span class="cc-te-ln" title="' + esc(msrc.figma + ', ' + val) + '">' + esc(String(msrc.figma).split('/').slice(1).filter(function (p) { return !/^colou?r$/i.test(p.trim()); }).join(' / ') || shortName(msrc)) + '</span><span class="cc-ts-mode-tag">' + (md === 'dark' ? 'Dark' : 'Light') + '</span></label>'; };
            ctl = '<div class="cc-ts-pair">' + modeChip('light') + (COLOUR_AXIS ? modeChip('dark') : '') + '</div><button type="button" class="cc-btn cc-btn--icon cc-ts-link-btn" data-detach="' + esc(x.v.var) + '" title="Detach: set it on its own" aria-label="Detach ' + esc(x.label) + ' from ' + esc(shortName(src)) + '">' + UNLINK + '</button>';
          }
        }
        // Detached: its own value, and a reset in its field that links it again to what it followed. A colour also offers
        // the system's own colours to point at.
        var link = '';   // detached says nothing under its name: the reset in its field, titled with what it followed, is the way back
        if (src && !linked) ctl += '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-ts-relink" data-relink="' + esc(x.v.var) + '" title="Back to ' + esc(shortName(src)) + '" aria-label="' + esc(x.label) + ' back to ' + esc(shortName(src)) + '">' + RESET + '</button>';
        if (linked) over = null;
        var mixed = x.kind === 'colour' && MIXED_AWAY[x.v.var];
        var note = mixed ? '<p class="cc-ts-hint cc-ts-mixed">The code mixes this colour at 0% under <code>' + esc(mixed.other) + '</code>, so a change here never shows. A task for the code, on the Status page.</p>' : '';
        return '<div class="pg-ctl cc-ts-tok' + (linked ? ' is-linked' : '') + (mixed ? ' cc-ts-has-under' : '') + '" data-hit="' + esc(x.v.var) + '"><span class="cc-mode-label" title="' + esc(x.v.figma) + '">' + esc(x.label) + link + '</span><div class="cc-ts-field cc-ts-tok-field">' + ctl +
          (x.kind !== 'size' || (src && !linked) ? '' : '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-tok-reset="' + esc(x.v.var) + '" data-kind="' + x.kind + '" title="Back to the theme" aria-label="Back to the theme"' + (over != null ? '' : ' hidden') + '>' + RESET + '</button>') + '</div>' + note + '</div>';
      };
      // Its head stays in view: the components it sits in (each a click away), the one picked, and Done.
      // The path starts at the component picked: one clicked inside another (a tag in a table in a card) is the first
      // level, never under the ones it sits in. What follows it is its layers, picked by clicking again.
      var own = (c.chain || []).map(function (x) { return x.el; }).lastIndexOf(c.el);
      var trail = (own > -1 ? c.chain.slice(own) : [c]).map(function (x, i) { var name = nameOf(x.key === c.key ? c : x); return x.key === c.key && !c.part ? '<span class="cc-ts-trail-now" aria-current="true">' + esc(name) + '</span>' : x.key === c.key ? '<button type="button" class="cc-ts-trail" data-tok-part-clear>' + esc(name) + '</button>' : '<button type="button" class="cc-ts-trail" data-tok-chain="' + (i + Math.max(own, 0)) + '">' + esc(name) + '</button>'; }).join('<span class="cc-ts-trail-sep" aria-hidden="true">›</span>');
      // The layers from the component down to the one picked, each a click back to it (a pass-through wrapper left out).
      c.layers = [];
      if (c.part && c.node) { for (var q = c.node; q && q !== c.el; q = q.parentElement) if (!(q !== c.node && q.children.length === 1 && !ownText(q) && sameBox(q, q.children[0]))) c.layers.unshift(q); }
      trail += c.layers.map(function (q, i) { var sep = '<span class="cc-ts-trail-sep" aria-hidden="true">›</span>'; return sep + (i === c.layers.length - 1 ? '<span class="cc-ts-trail-now" aria-current="true">' + esc(layerName(q)) + '</span>' : '<button type="button" class="cc-ts-trail" data-tok-layer="' + i + '">' + esc(layerName(q)) + '</button>'); }).join('');
      // The path ends at the level picked: what is inside it is picked in the preview, not listed here.
      var n = 0, html = '<div class="pg-inspect-head cc-ts-pick-head">' + CC.sysButton('button', '', ' data-tok-done aria-label="Back to the theme" title="Back to the theme"', 'cc-btn--icon cc-te-back', null, '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10 4-4 4 4 4"/></svg>') + '<span class="cc-ts-pick-trail">' + trail + '</span></div><div class="pg-controls">';
      var list = all && ALL.tab === 'comp'; if (list) { groups = {}; var here = compsIn(); here = here.concat(unseen(here));   /* read once: the preview is walked for it */ html = '<div class="pg-inspect-head cc-ts-pick-head">' + viewTabs('comp') + '</div><div class="pg-controls"><div class="cc-te-find">' + CC.searchField({ say: 'Search components', cls: 'cc-te-s', value: ALL.cq }) + '</div><div class="cc-te-comps">' + here.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }); }).map(function (d) { n++; return '<button type="button" class="cc-te-comp" ' + (d.g ? 'data-te-group="' + esc(d.g) : 'data-te-comp="' + esc(d.k)) + '"><span>' + esc(d.name) + '</span><svg class="cc-area-chev" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 4 4-4 4"/></svg></button>'; }).join('') + '</div><p class="cc-ts-hint cc-te-none" hidden>No component has that name.</p>' + (function (x) { return x ? '<p class="cc-ts-hint">' + x + (x === 1 ? ' more component is' : ' more components are') + ' not listed: nothing of ' + (x === 1 ? 'it' : 'them') + ' could be drawn from the code.</p>' : ''; })((function (has) { return Object.keys(NAMES).filter(function (k) { return has.indexOf(k) < 0; }).length; })(here.map(function (d) { return d.k; }))); }
      else if (all) html = (ALL.g ? html.replace(/(<span class="cc-ts-pick-trail">)[\s\S]*$/, '$1<span class="cc-ts-trail-now" aria-current="true">' + esc(groupName(ALL.g)) + '</span></span></div>').replace(/Back to the theme/g, ALL.back ? 'Back to the components' : 'Back to the tokens') : '<div class="pg-inspect-head cc-ts-pick-head">' + viewTabs('all') + '</div>') + '<div class="pg-controls"><div class="cc-te-find">' + CC.searchField({ say: 'Search tokens', cls: 'cc-te-s', value: c.q }) + '</div>';
      var PART = { icon: /icon/i, text: /text|label|title|font|typo/i };
      var shownG = Object.keys(groups).filter(function (g) { return !c.part || (c.node && used) || !PART[c.part] || PART[c.part].test(g.split(' · ').pop()); });   // a layer's own rules already chose
      if (!shownG.length) shownG = Object.keys(groups);
      if (!all) html += textRow(c);
      if (list) { /* its list is drawn */ } else if (all) {
        // The primitives first, then what every component shares, then each component's own.
        var shared = function (g) { return NAMES[normN(g)] ? 1 : 0; }, first = ['primitives', 'semantic', 'typography'], at = function (g) { var i = first.indexOf(g); return i >= 0 ? i : READS.some(function (v) { return v.group === g; }) ? 3 : 9; };
        shownG.sort(function (x, y) { return shared(x) - shared(y) || at(x) - at(y) || x.localeCompare(y); }).forEach(function (g) {
          html += '<p class="cc-te-tg" data-g="' + esc(g) + '"><button type="button"><span>' + esc(groupName(g)) + '</span><span class="cc-count cc-te-tg-n"></span><svg class="cc-area-chev" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 4 4-4 4"/></svg></button></p>';
          // Its parts: the second level of its tokens' names, or a scale's own name (Neutral 100, 200…). One part has no heading.
          var famOf = function (x) { var p = String(x.v.figma || '').split('/'); return p.length > 2 ? p[1] : / \d+$/.test(p[p.length - 1]) ? p[p.length - 1].replace(/ \d+$/, '') : ''; }, fams = [], by = {};
          groups[g].forEach(function (x) { var f = famOf(x); if (!by[f]) { by[f] = []; fams.push(f); } by[f].push(x); });
          fams.sort(function (x, y) { return !x - !y; }).forEach(function (f) {
            if (fams.length > 1) html += '<p class="cc-ts-tok-group cc-te-fam">' + esc(f || 'Other') + '</p>';
            html += by[f].map(function (x) { n++; return rowOf(x).replace(/^<div /, '<div data-name="' + esc((x.v.figma + ' ' + x.v.var).toLowerCase()) + '" '); }).join('');
          });
        });
        html += '<p class="cc-ts-hint cc-te-none" hidden>No shared token has that name. A component\'s own are in Components.</p>';
      } else shownG.sort(function (x, y) { return (x === 'shared') - (y === 'shared') || x.localeCompare(y); }).forEach(function (g) { html += '<p class="cc-ts-tok-group">' + (g === 'shared' ? 'Shared tokens' : g === 'other' ? 'Own tokens' : esc(g)) + '</p>' + (g === 'shared' ? '<p class="cc-ts-hint cc-te-shared">Other components use these too, so they change with it.</p>' : '') + groups[g].map(function (x) { n++; return rowOf(x); }).join(''); });
      // Redrawn for the same pick (a reset, a link, a value), the panel stays where it was scrolled: its own list and the
      // panel round it alike. A new pick starts at the top.
      var scrolled = [], sc0 = pickCard.querySelector('.pg-controls'), inner = keep && sc0 ? sc0.scrollTop : 0;
      if (keep) for (var up = pickCard; up && up !== document.documentElement; up = up.parentElement) if (up.scrollTop) scrolled.push([up, up.scrollTop]);
      pickCard.innerHTML = html + (n || c.key === '__text' ? '' : '<p class="cc-ts-hint">Nothing to change here: its tokens are not colours, sizes or switches.</p>') + '</div>';
      if (!all) pickCard.removeAttribute('data-how');   // a component has no search over its groups: their names stick right under the head
      if (all) filterAll();
      if (keep) { var sc1 = pickCard.querySelector('.pg-controls'); if (sc1) sc1.scrollTop = inner; scrolled.forEach(function (x) { x[0].scrollTop = x[1]; }); }
      placeLabel(); dropdowns(pickCard); steppers(pickCard);
      // Its head stays just under the panel's own; picked, the panel scrolls to the card's top.
      var ph = panel.el.querySelector('.cc-panel-head'), col = root.querySelector('.cc-ts'), own = col && getComputedStyle(col).overflowY === 'auto', sc = own ? col : panel.el.querySelector('.cc-tk-detail'), off = own ? 0 : (ph ? ph.offsetHeight : 0);
      if (ph) root.style.setProperty('--ts-head', ph.offsetHeight + 'px');
      if (!keep && sc) sc.scrollTo({ top: Math.max(0, sc.scrollTop + pickCard.getBoundingClientRect().top - sc.getBoundingClientRect().top - off), behavior: 'smooth' });   // the column itself scrolls when side by side
    };
    // Focus: while a component is picked, its tokens alone in the form; Done brings the theme's options back.
    var focusMode = function (on) { var f = root.querySelector('.cc-ts'); if (f) f.classList.toggle('is-focus', on); };
    var showMode = function (md) { if (!COLOUR_AXIS || mode === md) return; mode = md; setMode(mode); Array.prototype.forEach.call(root.querySelectorAll('[data-seg="mode"] > button'), function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === mode)); }); };
    // A token changed (null: back as it was): colours per mode, the rest for both. The dark fields follow light until set.
    // A value set back to where it started is no change: dropped, its reset hidden (each value's start kept at its first change).
    var TOKBASE = {}, sameVal = function (a, b, kind) { return kind === 'colour' ? hex6(a) === hex6(b) && alphaOf(a) === alphaOf(b) : parseFloat(a) === parseFloat(b); };
    var setTok = function (cssVar, kind, val, md) {
      var bucket = kind === 'colour' ? tokOver[md || 'light'] : tokOver.all, bk = cssVar + '|' + (kind === 'colour' ? (md || 'light') : 'all'), vv = BYVAR[cssVar];
      if (val != null && !(bk in TOKBASE) && vv) TOKBASE[bk] = kind === 'colour' ? (md === 'dark' ? darkOf(vv) : lightOf(vv)) : nowOf(vv);
      if (val != null && bk in TOKBASE && bk in TOKBASE && sameVal(val, TOKBASE[bk], kind)) val = null;
      if (val == null) delete bucket[cssVar]; else bucket[cssVar] = val;
      var r = pickCard.querySelector('[data-tok-reset="' + cssVar + '"]' + (kind === 'colour' ? '[data-mode="' + (md || 'light') + '"]' : '')); if (r) r.hidden = val == null;
      if (kind === 'colour' && md !== 'dark' && !tokOver.dark[cssVar]) {
        var v = BYVAR[cssVar], d = v && darkOf(v), pk = pickCard.querySelector('[data-kind="colour"][data-mode="dark"][data-tok="' + cssVar + '"]');
        if (pk && d) { pk.value = hex6(d); pk.parentNode.querySelector('[data-kind="colour-hex"]').value = d; }
      }
      changed(); repaint();
    };
    // The system's own colours, to point a colour token at: every colour token that is not a component's own (its base,
    // semantic and primitive colours), with its swatch, searched by name.
    // The list opens as the guide's own dropdown list (cc-select-list), over the panel rather than in it: on the page's
    // top layer, so the panel never scrolls for it and only the list does; below its field, or above when there is more
    // room there. A click outside it, or Escape, closes it. Each swatch is the colour as this theme draws it now, read
    // from the preview itself.
    var libOpen = null;
    var closeLib = function () { if (!libOpen) return; var b = libOpen; libOpen = null; try { b.hidePopover(); } catch (e) {} b.remove(); };
    var nowColour = function (v) {
      if (!screenEl) return shown(v, 'light') || hexOf(v.values[0]);
      var pr = fdoc.createElement('span'); pr.style.color = 'var(' + v.var + ')'; pr.hidden = true; screenEl.appendChild(pr);
      var c = fdoc.defaultView.getComputedStyle(pr).color; pr.remove(); return c || shown(v, 'light');
    };
    // o: another list from the same box (a file's token to place): { row, key, say, none, vars, attrs(v) }.
    var openLib = function (btn, o) {
      var row = o ? o.row : btn.closest('.cc-ts-tok'), forVar = o ? o.key : btn.getAttribute('data-lib'), forMode = btn.getAttribute('data-lib-mode') || '', same = libOpen && libOpen._for === forVar && libOpen._mode === forMode;
      closeLib(); if (same) return;
      var lib = o ? o.vars : VARS.filter(function (v) { return v.var && !OWNER[v.var] && !/^(advanced|components?)\//i.test(v.figma) && !/shadow|statelayer/i.test(v.figma) && hexOf(v.values && v.values[0]); });
      var item = function (v) { return '<button type="button" class="cc-ts-lib-item" role="option"' + (o ? o.attrs(v) : ' data-pick-alias="' + esc(v.var) + '" data-for="' + esc(forVar) + '"' + (forMode ? ' data-for-mode="' + forMode + '"' : '')) + '>' + (o && tokKind(v) !== 'colour' ? '<span class="cc-ts-chip-icon" aria-hidden="true">#</span>' : '<span class="cc-ts-chip-swatch" style="background:' + esc(nowColour(v)) + '"></span>') + '<span>' + esc(v.figma) + '</span></button>'; };
      row.insertAdjacentHTML('afterend', '<div class="cc-select-list cc-ts-lib" popover="manual">' + CC.searchField({ say: o ? o.say : 'Search the system\'s colours', input: 'data-ts-lib-find' }) + '<div class="cc-ts-lib-list" role="listbox" aria-label="The system\'s ' + (o ? 'tokens' : 'colours') + '">' + lib.map(item).join('') + (o && !lib.length ? '<p class="cc-ts-hint">' + esc(o.none) + '</p>' : '') + '</div></div>');
      var box = row.nextElementSibling, q = box.querySelector('[data-ts-lib-find]'), clr = box.querySelector('.cc-search-clear'), field = row.querySelector('.cc-ts-tok-field') || row;
      box._for = forVar; box._mode = forMode; libOpen = box; box.showPopover();
      var place = function () {
        var r = field.getBoundingClientRect(), gap = parseFloat(getComputedStyle(field).paddingTop) || 4, below = innerHeight - r.bottom - gap * 2, above = r.top - gap * 2;
        box.style.left = r.left + 'px'; box.style.width = r.width + 'px';
        var up = below < Math.min(box.scrollHeight, innerHeight * 0.5) && above > below;
        box.style.maxHeight = Math.max(0, Math.min(innerHeight * 0.6, up ? above : below)) + 'px';
        box.style.top = up ? 'auto' : (r.bottom + gap) + 'px'; box.style.bottom = up ? (innerHeight - r.top + gap) + 'px' : 'auto';
        box.classList.toggle('is-up', up);
      };
      place();
      clr.addEventListener('click', function () { q.value = ''; q.dispatchEvent(new Event('input')); q.focus(); });
      q.addEventListener('input', function () { clr.hidden = !q.value; var t = q.value.toLowerCase(); Array.prototype.forEach.call(box.querySelectorAll('.cc-ts-lib-item'), function (it) { it.hidden = t && it.textContent.toLowerCase().indexOf(t) < 0; }); });
      CC.focusIn(q, box);
    };
    // Outside the list, a click closes it (its own button toggles it); Escape closes it and gives the focus back; the
    // panel scrolling moves its field away, so it closes too.
    // Wired once per editor opened: the last one's taken off first, so they never pile up.
    var libDown = function (e) { if (libOpen && !libOpen.contains(e.target) && !(e.target.closest && e.target.closest('[data-lib], [data-te-place]'))) closeLib(); };
    var libKey = function (e) { if (e.key === 'Escape' && libOpen) { var f = libOpen.previousElementSibling; e.preventDefault(); e.stopPropagation(); closeLib(); var b = f && f.querySelector('[data-lib], [data-te-place]'); if (b) b.focus(); } };
    if (window._tsLibOff) window._tsLibOff();
    document.addEventListener('pointerdown', libDown, true); document.addEventListener('keydown', libKey, true);
    window._tsLibOff = function () { closeLib(); document.removeEventListener('pointerdown', libDown, true); document.removeEventListener('keydown', libKey, true); };
    root.addEventListener('scroll', function (e) { if (libOpen && !libOpen.contains(e.target)) closeLib(); }, true);
    root.addEventListener('mouseover', function (e) {
      var li = e.target.closest && e.target.closest('.cc-ts-affects [data-hit]'); if (!fdoc) return;
      Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-tok-hit'), function (x) { x.classList.remove('ts-tok-hit'); });
      if (!li) { tokBoxes(); return; }
      var v = li.getAttribute('data-hit');
      tokRules().forEach(function (r) { if (!r.decls.some(function (d) { return d.vars.indexOf(v) >= 0 && !/^--/.test(d.prop); })) return; r.sels.forEach(function (x) { try { Array.prototype.forEach.call(screenEl.querySelectorAll(x.s), function (el) { el.classList.add('ts-tok-hit'); }); } catch (er) { /* a selector this browser does not read */ } }); }); tokBoxes();
    });
    pickCard.addEventListener('input', function (e) {
      e.stopPropagation();
      var t = e.target, v = t.getAttribute('data-tok'), k = t.getAttribute('data-kind'), md = t.getAttribute('data-mode'); if (!v) return;
      if (k === 'colour') {
        var full = withAlpha(t.value, +(t.getAttribute('data-alpha') || 1)), hb = t.parentNode.querySelector('[data-kind="colour-hex"]');
        if (hb) hb.value = full;
        else {   // it followed another token: from here on it has its own value, and its other mode keeps the one it had
          var nm = t.parentNode.querySelector('.cc-te-ln'), om = md === 'dark' ? 'light' : 'dark', vv = BYVAR[v]; if (nm) nm.textContent = full;
          if (!t._own) { t._own = 1; if (tokOver[om][v] == null) tokOver[om][v] = om === 'dark' ? darkOf(vv) : lightOf(vv); delete tokOver.alias[v]; tokOver.detached[v] = 1; }
        }
        showMode(md); setTok(v, 'colour', full, md);
      }
      else if (k === 'colour-hex') { var hx = hexOf(t.value); if (hx) { t.parentNode.querySelector('[data-kind="colour"]').value = hex6(hx); showMode(md); setTok(v, 'colour', hx, md); } }
      else if (k === 'size') { var n = parseFloat(t.value); if (!isNaN(n)) { if (t.getAttribute('data-px')) { n = Math.round(n); if (String(n) !== t.value) t.value = n; } n = n / (+t.getAttribute('data-scale') || 1); setTok(v, 'size', String(Math.round(n * 10000) / 10000) + (t.getAttribute('data-px') ? 'px' : t.getAttribute('data-unit') || '')); } }
    });
    // The colour picker's System list (03-b): a token's colour field links to the token picked, in that mode, as a pick from
    // this card's own list does; Esc puts back what the token had when the picker opened.
    var tokSnap = null, tokOf = function (t) { return t && t.getAttribute('data-kind') === 'colour' && t.getAttribute('data-tok'); };
    pickCard.addEventListener('cc-colour-open', function (e) { var tv = tokOf(e.target); tokSnap = tv ? { tv: tv, was: JSON.stringify(['alias', 'light', 'dark', 'all', 'detached'].map(function (k) { return tokOver[k][tv]; })) } : null; });
    pickCard.addEventListener('cc-colour-token', function (e) {
      var tv = tokOf(e.target); if (!tv || e.detail.v === tv) return; e.preventDefault();
      var pm = e.target.getAttribute('data-mode');
      tokOver.alias[tv] = linkSet(tokOver.alias[tv], pm, e.detail.v); (pm ? [pm] : ['light', 'dark', 'all']).forEach(function (k) { delete tokOver[k][tv]; }); delete tokOver.detached[tv];
      var hx = e.target.parentNode.querySelector('[data-kind="colour-hex"]'); if (hx) hx.value = e.detail.hex;
      changed(); repaint();
    });
    pickCard.addEventListener('cc-colour-revert', function (e) {
      var tv = tokOf(e.target); if (!tv || !tokSnap || tokSnap.tv !== tv) return; e.preventDefault();
      JSON.parse(tokSnap.was).forEach(function (x, i) { var k = ['alias', 'light', 'dark', 'all', 'detached'][i]; if (x === undefined || x === null) delete tokOver[k][tv]; else tokOver[k][tv] = x; });
      changed(); repaint(); setTimeout(function () { if (picked) pick(picked, true); }, 80);
    });
    pickCard.addEventListener('change', function (e) {
      e.stopPropagation();
      var t = e.target; if (t.getAttribute('data-kind') === 'colour' && picked) { var ts = '[data-kind="colour"][data-tok="' + t.getAttribute('data-tok') + '"][data-mode="' + t.getAttribute('data-mode') + '"]'; setTimeout(function () { if (!picked) return; pick(picked, true); var nf = pickCard.querySelector(ts); if (nf) nf.focus({ preventScroll: true }); }, 80); return; } if (t.getAttribute('data-kind') !== 'bp') return;
      var n = Math.round(parseFloat(t.value)); if (isNaN(n)) return;   // whole pixels only
      var v = t.getAttribute('data-var'), bpk = t.getAttribute('data-bp'), back = n === +t.getAttribute('data-orig');
      if (back) { if (tokOver.bp[v]) { delete tokOver.bp[v][bpk]; if (!Object.keys(tokOver.bp[v]).length) delete tokOver.bp[v]; } } else (tokOver.bp[v] = tokOver.bp[v] || {})[bpk] = Math.max(0, n) + 'px';
      var bpr = t.parentNode.querySelector('[data-bp-reset]'); if (bpr) bpr.hidden = back;
      changed(); repaint();
    });
    ['mouseover', 'mouseout', 'focusin', 'focusout'].forEach(function (t) { pickCard.addEventListener(t, function (e) {
      // A token's row: the parts of the screen drawn with it, outlined while the pointer (or the focus) is on the row.
      var row = e.target.closest && e.target.closest('[data-hit]');
      if (row && fdoc) { var on = t === 'mouseover' || t === 'focusin', els = picked === ALL ? (on ? drawnWith(row.getAttribute('data-hit')) : []) : (picked && picked.who && picked.who[row.getAttribute('data-hit')]) || [];
        Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-tok-hit'), function (x) { x.classList.remove('ts-tok-hit'); });
        if (on) (els.length || picked === ALL ? els : [picked && (picked.node || picked.el)]).forEach(function (x) { if (x) x.classList.add('ts-tok-hit'); }); tokBoxes(); }
    }); });
    pickCard.addEventListener('click', function (e) {
      e.stopPropagation();
      var br = e.target.closest('[data-bp-reset]'); if (br) { var bv = br.getAttribute('data-bp-reset'); if (tokOver.bp[bv]) { delete tokOver.bp[bv][br.getAttribute('data-bp')]; if (!Object.keys(tokOver.bp[bv]).length) delete tokOver.bp[bv]; } changed(); repaint(); setTimeout(function () { if (picked) pick(picked, true); }, 80); return; }
      var lb = e.target.closest('[data-lib]'); if (lb) { openLib(lb); return; }
      // A colour picked from the system's list: a mode's chip changes that mode only, any other both.
      var pa = e.target.closest('[data-pick-alias]'); if (pa) { var tv = pa.getAttribute('data-for'); closeLib(); var pm = pa.getAttribute('data-for-mode'); tokOver.alias[tv] = linkSet(tokOver.alias[tv], pm, pa.getAttribute('data-pick-alias')); (pm ? [pm] : ['light', 'dark', 'all']).forEach(function (k) { delete tokOver[k][tv]; }); delete tokOver.detached[tv]; changed(); repaint(); setTimeout(function () { if (picked) pick(picked, true); }, 80); return; }
      var dt = e.target.closest('[data-detach]'); if (dt) { tokOver.detached[dt.getAttribute('data-detach')] = 1; changed(); pick(picked, true); return; }
      var rl = e.target.closest('[data-relink]'); if (rl) { var rv = rl.getAttribute('data-relink'); delete tokOver.detached[rv]; delete tokOver.alias[rv]; ['light', 'dark', 'all'].forEach(function (k) { delete tokOver[k][rv]; }); changed(); repaint(); setTimeout(function () { if (picked) pick(picked, true); }, 80); return; }
      var tr = e.target.closest('[data-text-reset]'); if (tr) { delete tokOver.text[tr.getAttribute('data-text-reset')]; changed(); repaint(); setTimeout(function () { if (picked) pick(picked, true); }, 80); return; }
      var tg = e.target.closest('.cc-te-tg'); if (tg) { ALL.g = tg.getAttribute('data-g'); ALL.q = ''; showAll(); var bk = pickCard.querySelector('[data-tok-done]'); if (bk) bk.focus({ preventScroll: true }); return; }
      var vw = e.target.closest('[data-te-view]'); if (vw && vw.getAttribute('data-te-view') !== 'base') return; if (vw) allOn = false;
      if (vw || e.target.closest('[data-tok-done]')) { if (allOn) { var wasG = picked === ALL && ALL.g; if (wasG) { ALL.g = ''; ALL.q = ''; if (ALL.back) { ALL.tab = ALL.back; ALL.back = ''; } } showAll(); if (wasG) { var tb = pickCard.querySelector('.cc-te-tg[data-g="' + wasG + '"] button, [data-te-group="' + wasG + '"]'); if (tb) { tb.focus({ preventScroll: true }); tb.scrollIntoView({ block: 'center' }); } } return; } unsolo(); picked = null; focusMode(false); scopeTo(null); placeLabel(); Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-picked'), function (x) { x.classList.remove('ts-picked'); }); pickCard.innerHTML = ''; if (vw) { var bt = root.querySelector('[data-pane="scratch"] [data-te-view="base"]'); if (bt) bt.focus({ preventScroll: true }); } return; }
      var ch = e.target.closest('[data-tok-chain]'); if (ch && picked && picked.chain) { var ci = +ch.getAttribute('data-tok-chain'), x = picked.chain[ci]; if (x) pick({ el: x.el, key: x.key, cls: x.cls, chain: picked.chain.slice(0, ci + 1) }); return; }   /* that level becomes the end of the path: the ones below it go */
      if (e.target.closest('[data-tok-part-clear]') && picked) { picked.part = null; picked.node = null; pick(picked, true); return; }
      var ly = e.target.closest('[data-tok-layer]'); if (ly && picked && picked.layers) { var q = picked.layers[+ly.getAttribute('data-tok-layer')]; if (q) { picked.node = q; picked.part = layerName(q); pick(picked, true); } return; }
      var bt = e.target.closest('[data-kind="bool"]'); if (bt) { var to = bt.getAttribute('aria-checked') === 'true' ? 'false' : 'true'; bt.setAttribute('aria-checked', to); setTok(bt.getAttribute('data-tok'), 'bool', to); return; }
      var rs = e.target.closest('[data-tok-reset]'); if (rs) { e.preventDefault(); setTok(rs.getAttribute('data-tok-reset'), rs.getAttribute('data-kind'), null, rs.getAttribute('data-mode')); setTimeout(function () { if (picked) pick(picked, true); }, 60); }
    });
    // The system's colour under the pointer in the picker: drawn in the preview, never kept until chosen.
    var COLOUR_TRY = null;
    root.addEventListener('cc-colour-try', function (e) {
      var t = e.target, d = e.detail; COLOUR_TRY = d && { id: t.getAttribute('data-tok') ? '' : t.id, tok: t.getAttribute('data-tok'), mode: t.getAttribute('data-mode'), v: d.v, hex: d.hex }; repaint();
    });
    var withTry = function (c) {
      var y = COLOUR_TRY; if (!y) return c;
      if (y.tok) { if (y.v === y.tok) return c; var t = c.tokens; t.alias[y.tok] = linkSet(t.alias[y.tok], y.mode, y.v); (y.mode ? [y.mode] : ['light', 'dark', 'all']).forEach(function (k) { delete t[k][y.tok]; }); delete t.detached[y.tok]; return c; }
      var dark = /-d$/.test(y.id), at = { 'ts-primary': 'primary', 'ts-secondary': 'secondary', 'ts-bg': 'appBg', 'ts-hbg': 'headerBg', 'ts-shc': 'shadowColour' }[y.id.replace(/-d$/, '')], st = STOPS.filter(function (s) { return s.id === y.id.replace(/-d$/, ''); })[0], to = dark ? c.dark : c;
      if (at) to[at] = y.hex; else if (st) to.grad[st.v] = y.hex; return c;
    };
    var FONT_TRY = '';   // the family under the pointer in the list: drawn in the preview, never kept until chosen
    var lastSide = 'bg';   // the menu's background or its content (the colours drawn on it): which was edited last
    var byHand = function (id) { var f = $(id + '-hex'); return f && f.dataset.hand === '1' ? hexOf(f.value) : null; };
    // A percentage kept inside its slider's own ends: past them the components' text and lines run into each other.
    var pctOf = function (id) { var f = $(id + '-num'), r = $(id); return f ? Math.min(+r.max, Math.max(+r.min, +f.value || 100)) : 100; };
    var current = function () {
      var fam = FONT_TRY ? FONT_TRY : $('ts-font').value === 'other' ? $('ts-font-other').value.trim() : $('ts-font').value;
      return withTry({ fontFamily: fam || start.fontFamily, primary: hexOf($('ts-primary-hex').value) || start.primary, secondary: hexOf($('ts-secondary-hex').value) || start.secondary, appBg: ($('ts-bg-hex') && hexOf($('ts-bg-hex').value)) || start.appBg, headerBg: ($('ts-hbg-hex') && hexOf($('ts-hbg-hex').value)) || start.headerBg,
        buttonRadius: Math.max(0, Math.round(+$('ts-btn-r-num').value || 0)), cardRadius: Math.max(0, Math.round(+$('ts-card-r-num').value || 0)), spacing: $('ts-space-num') ? Math.max(0, +$('ts-space-num').value || 100) : 100, textScale: pctOf('ts-text'), density: pctOf('ts-density'), borderWidth: $('ts-border-num') ? Math.max(0, Math.round(+$('ts-border-num').value || 0)) : start.borderWidth, shadowColour: ($('ts-shc-hex') && hexOf($('ts-shc-hex').value)) || start.shadowColour, shadowBlur: $('ts-blur-num') ? Math.max(0, +$('ts-blur-num').value || 0) : start.shadowBlur,
        grad: STOPS.reduce(function (o, st) { var f = $(st.id + '-hex'); if (f && hexOf(f.value)) o[st.v] = hexOf(f.value); return o; }, {}),
        menuLead: lastSide, tokens: JSON.parse(JSON.stringify(tokOver)),
        dark: { primary: byHand('ts-primary-d'), secondary: byHand('ts-secondary-d'), appBg: byHand('ts-bg-d'), headerBg: byHand('ts-hbg-d'), shadowColour: byHand('ts-shc-d'), grad: STOPS.reduce(function (o, st) { var d = byHand(st.id + '-d'); if (d) o[st.v] = d; return o; }, {}) }, shadows: swVal('shadows') !== 'false' });
    };
    var paint = function () {
      if (!box) return;
      var on = source === 'scratch', b = current();
      if (on && b.fontFamily && fdoc) ensureFont(b.fontFamily, fdoc);
      if (tstyle) tstyle.textContent = on ? themeCss(b, '#ts-screen', mode) : '';
      THEMED = {};   // the theme changed: what each token is now is read again
      // No shadows, no blur to set: its slider is off with them.
      var noShadow = swVal('shadows') === 'false';
      ['ts-blur', 'ts-blur-num'].forEach(function (id) { var x = $(id); if (x) x.disabled = noShadow; });
      var blurRow = $('ts-blur') && $('ts-blur').closest('.pg-ctl'); if (blurRow) blurRow.classList.toggle('is-off', noShadow);
      // Nor a shadow colour: its fields are off with them too.
      ['ts-shc', 'ts-shc-hex', 'ts-shc-d', 'ts-shc-d-hex'].forEach(function (id) { var x = $(id); if (x) x.disabled = noShadow; });
      var shcRow = $('ts-shc') && $('ts-shc').closest('.pg-ctl'); if (shcRow) { shcRow.classList.toggle('is-off', noShadow); Array.prototype.forEach.call(shcRow.querySelectorAll('.cc-ts-auto'), function (x) { x.disabled = noShadow; }); }
      // Each colour's dark field shows the system's own dark value while its light one is unchanged, then the value worked
      // out from light, until it is set by hand.
      [['ts-primary', PRIMARY, b.primary], ['ts-secondary', SECONDARY, b.secondary], ['ts-bg', APP_BG, b.appBg]].forEach(function (x) {
        var f = $(x[0] + '-d-hex'), pick = $(x[0] + '-d'); if (!f || !x[1] || !x[2] || f.dataset.hand === '1') return;
        var own = BYVAR[x[1].v], same = own && hex6(shown(own, 'light')) === hex6(x[2]);
        var d = same ? shown(own, 'dark') : x[1] === APP_BG ? bgDark(x[2]) : inMode(x[1], x[2], 'dark'); if (!d) return;
        if (document.activeElement !== f) f.value = d; pick.value = hex6(d);
      });
      (function () { var f = $('ts-hbg-d-hex'), pk = $('ts-hbg-d'); if (!f || !HEADER_BG || !b.headerBg || f.dataset.hand === '1') return; var d = tokenDark({ v: HEADER_BG.v }, b.headerBg); if (document.activeElement !== f) f.value = d; pk.value = hex6(d); })();
      (function () { var f = $('ts-shc-d-hex'), pk = $('ts-shc-d'); if (!f || !SHADOW_COLOURS[0] || f.dataset.hand === '1') return; var d = tokenDark({ v: SHADOW_COLOURS[0].var }, b.shadowColour); if (document.activeElement !== f) f.value = d; pk.value = hex6(d); })();
      STOPS.forEach(function (st) { var f = $(st.id + '-d-hex'), pick = $(st.id + '-d'), hex = (b.grad || {})[st.v]; if (!f || !hex || f.dataset.hand === '1') return; var d = tokenDark(st, hex); if (document.activeElement !== f) f.value = d; pick.value = hex6(d); });
      // What the spacing percentage changes, token by token: each spacing token the screens draw with, its size now and at
      // the percentage chosen, so a general change is never blind.
      var affects = function (id, list, one, pct, now, to, on) {
        var aff = $(id + '-affects'); if (!aff) return;
        var moved = list.filter(function (v) { return to(v) !== now(v); }).length;
        aff.querySelector('summary').textContent = list.length + ' ' + one + (list.length === 1 ? '' : 's') + (on == null || on === list.length ? ' on these screens' : ', ' + on + ' on these screens') + (pct !== 100 ? ', ' + moved + ' changed' : '');
        aff.querySelector('.cc-ts-affects-list').innerHTML = list.map(function (v) { return '<li data-hit="' + esc(v.var) + '"><span class="cc-ts-affects-name" title="' + esc(v.var) + '">' + esc(v.figma) + '</span><span class="cc-ts-affects-val">' + now(v) + (to(v) !== now(v) ? ' → <b>' + to(v) + '</b>' : '') + '</span></li>'; }).join('');
      };
      affects('ts-space', SPACES.filter(function (v) { return USED[v.var] && SPACE_NOW[v.var]; }), 'spacing token', b.spacing || 100, function (v) { return SPACE_NOW[v.var].n + 'px'; }, function (v) { return Math.round(SPACE_NOW[v.var].n * (b.spacing || 100) / 100) + 'px'; });
      SCALES.forEach(function (x) { var on = x.of.filter(function (v) { return READ_NOW[v.var]; }); affects(x.id, on, x.one, b[x.key], function (v) { return READ_NOW[v.var].n + READ_NOW[v.var].unit; }, function (v) { return scaled(v, b[x.key]); }, on.filter(function (v) { return (REACH || {})[v.var]; }).length); });
      // A component picked shows its tokens as they are now: drawn again, unless one of its own fields is being typed in.
      if (picked && !pickCard.contains(document.activeElement) && !document.querySelector('.cc-cp:popover-open')) pick(picked, true);   // never under an open colour picker, whose field it would replace
      else if (picked) refreshLinked();   // the card is in use: only the linked tokens' values follow, its fields stay as typed
      fit(); placeLabel();
    };
    var drawnOnce = false;   // the first screen is themed by the opening's own paint, after its fields are filled
    var later = null, repaint = function () { clearTimeout(later); later = setTimeout(paint, 40); };
    // The colours the theme starts from, as the screen shows them; written into the fields when asked (a theme just
    // opened, or another one chosen to start from).
    var seed = function (fill) {
      live = { font: live.font, primary: PRIMARY && LIVE.light[PRIMARY.v], secondary: SECONDARY && LIVE.light[SECONDARY.v], appBg: APP_BG && LIVE.light[APP_BG.v], headerBg: HEADER_BG && LIVE.light[HEADER_BG.v], grad: STOPS.reduce(function (o, st) { if (LIVE.light[st.v]) o[st.v] = LIVE.light[st.v]; return o; }, {}) };
      if (fill) STOPS.forEach(function (st) { var x = live.grad[st.v]; if (x && $(st.id)) { $(st.id).value = hex6(x); $(st.id + '-hex').value = x; } });
      var FIELD = { primary: 'ts-primary', secondary: 'ts-secondary', appBg: 'ts-bg', headerBg: 'ts-hbg' };
      if (fill && live.font) {   // the font the screen draws: chosen, and offered when the system's list lacks it
        var fs = $('ts-font');
        if (fs && !Array.prototype.some.call(fs.options, function (o) { return o.value.toLowerCase() === live.font.toLowerCase(); })) { var op = document.createElement('option'); op.value = op.textContent = live.font; fs.insertBefore(op, fs.firstChild); }
        if (fs) { fs.value = Array.prototype.filter.call(fs.options, function (o) { return o.value.toLowerCase() === live.font.toLowerCase(); })[0].value; if (fs._dd) fs._dd.refresh(); $('ts-font-other').hidden = true; }
      }
      // The header background, still where it started: the colour the screen draws its header in (the header token it
      // uses, which the code may draw otherwise than the token's own value).
      (function () { var f = $('ts-hbg-hex'), sw = $('ts-hbg'); if (!f || !HEADER_BG || f.dataset.hand === '1' || hex6(f.value) !== hex6(start.headerBg || '')) return; var hv = HEADER_BG.vars.filter(function (v) { return USED[v]; })[0] || HEADER_BG.v, hc = hexOf(nowColour({ var: hv, values: [] })); if (!hc) return; live.headerBg = hc; f.value = hc; f.dataset.orig = hc; if (sw) sw.value = hex6(hc); start.headerBg = hc; })();
      if (fill) Object.keys(FIELD).forEach(function (k) { var id = FIELD[k]; if (live[k] && $(id)) { $(id).value = hex6(live[k]); $(id + '-hex').value = live[k]; } });
    };
    if (box) {
      draw(box.getAttribute('data-screen'));
      seed(like || editing ? !has : !draft.brief);   // a theme being edited keeps its own colours
      // Each light colour remembers where it started, so its reset arrow can take it back there.
      Array.prototype.forEach.call(root.querySelectorAll('[data-undo]'), function (u) { var hx = $(u.getAttribute('data-undo') + '-hex'), nm = $(u.getAttribute('data-undo') + '-num'); if (hx) hx.dataset.orig = hx.value; if (nm) nm.dataset.orig = nm.value; });
      paint(); drawnOnce = true; if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(box.parentNode); }
    panel.el.addEventListener('transitionend', fit, { once: true });
    // The preview stays in view while the form scrolls, just under the panel's own title (which stays too).
    var head = panel.el.querySelector('.cc-panel-head'), pv = root.querySelector('.cc-ts-preview');
    var under = function () {
      if (!head) return;
      // Stuck where it starts, level with the form's first card: never pushed lower than its own place.
      var scroller = panel.el.querySelector('.cc-tk-detail'), first = root.querySelector('.cc-ts > *:not([hidden])');
      var at = scroller && first ? first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop : head.offsetHeight + 16;
      root.style.setProperty('--ts-top', Math.round(Math.max(head.offsetHeight, at)) + 'px'); root.style.setProperty('--ts-head', head.offsetHeight + 'px');
      var acts = head.querySelector('.cc-ts-actions'), pvb = root.querySelector('.cc-ts-preview');
      if (acts && pvb) acts.style.right = Math.max(0, head.getBoundingClientRect().right - pvb.getBoundingClientRect().right) + 'px';
    };
    under(); if (head && typeof ResizeObserver !== 'undefined') new ResizeObserver(under).observe(head);

    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-seg] > button'); if (b) {
        Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var which = b.parentNode.getAttribute('data-seg');
        if (which === 'mode') { mode = b.getAttribute('data-v'); setMode(mode); }
        if (which === 'bp') { setBp(b.getAttribute('data-v')); return; }
        if (which === 'source') { source = b.getAttribute('data-v'); Array.prototype.forEach.call(root.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== source; }); root.querySelector('.cc-ts-done').hidden = true; }
        repaint(); return;
      }
      var sw = e.target.closest('[data-sw]'); if (sw) { sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); changed(); repaint(); return; }
      var un = e.target.closest('[data-undo]');
      if (un) { e.preventDefault(); var uid = un.getAttribute('data-undo'), hx = $(uid + '-hex'), sw = $(uid); if (hx && hx.dataset.orig) { hx.value = hx.dataset.orig; if (sw) sw.value = hex6(hx.dataset.orig); } var nu = $(uid + '-num'); if (nu && nu.dataset.orig != null) { nu.value = nu.dataset.orig; if (sw) sw.value = Math.max(+sw.min, Math.min(+nu.value, +sw.max)); } un.hidden = true; changed(); repaint(); return; }
      var au = e.target.closest('[data-auto]');
      if (au) { e.preventDefault(); var f = $(au.getAttribute('data-auto') + '-hex'), was = (FIELDS0 || []).filter(function (y) { return y.el === f; })[0]; f.dataset.hand = was && was.hand || ''; f.value = was && was.hand ? was.v : ''; if (f.value) $(au.getAttribute('data-auto')).value = hex6(f.value); au.hidden = true; paint(); changed(); return; }
      var a = e.target.closest('[data-ts]'); if (!a) return;
      if (a.getAttribute('data-ts') === 'cancel') { style.textContent = ''; return panel.close(); }
      create();
    });
    // A field corrected clears its message; a colour and its hex follow each other; a slider shows its size; Other…
    // shows its field. Every change shows in the preview at once.
    // A change wakes Save and Reset changes, both asleep until there is one to save or to undo.
    // What the theme says, name and all: Reset and Save wake only when it differs from how the editor opened. How it is
    // looked at (light or dark, a breakpoint, a product, the zoom) is no part of it.
    var says = function () { var c = current(); delete c.menuLead; var nm = root.querySelector('#ts-name'); return JSON.stringify([nm ? nm.value.trim() : '', c]); }, OPENED = null;
    setTimeout(function () { if (OPENED == null) { OPENED = says(); FIRST = JSON.stringify(tokOver); FIELDS0 = formNow(); } }, 0);
    // Reset puts every value back where it stands: the product, the screen, the mode, the zoom and the tab stay as they were.
    // A colour offers its way back only once it differs from what it started as: a theme made from another starts with
    // that theme's dark colours, and nothing there is to undo yet.
    var undoSync = function () { (FIELDS0 || []).forEach(function (f) { var b = f.el.id && root.querySelector('[data-auto="' + f.el.id.replace(/-hex$/, '') + '"]'); if (b && /-hex$/.test(f.el.id)) b.hidden = (f.el.dataset.hand || '') === (f.hand || '') && (!f.hand || f.el.value.trim().toLowerCase() === f.v.trim().toLowerCase()); }); root.querySelectorAll('[data-undo]').forEach(function (b) { var x = root.querySelector('#' + b.getAttribute('data-undo') + '-hex') || root.querySelector('#' + b.getAttribute('data-undo')), f = (FIELDS0 || []).filter(function (y) { return y.el === x; })[0]; if (f && f.el.value === f.v) b.hidden = true; }); };
    var FIRST = null, FIELDS0 = null, formEls = function () { return Array.prototype.filter.call(root.querySelectorAll('input[id^="ts-"],select[id^="ts-"],[data-sw]'), function (x) { return !pickCard.contains(x); }); };
    var formNow = function () { return formEls().map(function (x) { return { el: x, v: x.value, on: x.getAttribute('aria-checked'), hand: x.dataset.hand }; }); };
    var putBack = function () {
      FIELDS0.forEach(function (f) {
        var x = f.el; if (f.on != null) x.setAttribute('aria-checked', f.on); if (x.value !== f.v) x.value = f.v; if (f.hand == null) delete x.dataset.hand; else x.dataset.hand = f.hand;
        if (x._dd) x._dd.sync(); if (x.type === 'range' && window.ccRangeFill) window.ccRangeFill(x);
      });
      Object.keys(tokOver).forEach(function (k) { delete tokOver[k]; }); Object.assign(tokOver, JSON.parse(FIRST));
      if (!editing) { draft.brief = null; draft.base = null; keep(); }
      topSay(); undoSync(); repaint(); changed(); if (typeof prodSoon === 'function') prodSoon(); setTimeout(function () { if (allOn) showAll(); else if (picked) pick(picked, true); }, 80);
      return says() === OPENED;
    };
    var wake = function () {
      if (OPENED == null || FONT_TRY || COLOUR_TRY) return; var same = says() === OPENED, sb = pacts && pacts.querySelector('[data-ts="create"]'), rb = pacts && pacts.querySelector('[data-ts="reset"]');
      if (sb && editing) sb.disabled = same; if (rb) rb.disabled = same;
    };
    var changed = function () { [60, 400].forEach(function (t) { setTimeout(function () { level(); wake(); }, t); }); };
    root.addEventListener('change', changed); root.addEventListener('click', function (e) { if (e.target.closest('[data-seg] > button, [data-auto]')) changed(); });
    root.addEventListener('input', function (e) {
      changed();
      if (/^ts-g\d+/.test(e.target.id)) lastSide = 'bg'; else if (/^ts-(primary|secondary)/.test(e.target.id)) lastSide = 'content';
      var id = e.target.id; err(id.replace(/-(hex|other)$/, ''), ''); err(id, '');
      if (e.target.type === 'color') $(id + '-hex').value = e.target.value;
      if (/-d(-hex)?$/.test(id)) { var did = id.replace(/-hex$/, ''), hf = $(did + '-hex'); if (e.target.type === 'color') hf.value = e.target.value; hf.dataset.hand = hf.value.trim() ? '1' : ''; var rb = root.querySelector('[data-auto="' + did + '"]'); undoSync(); }
      // Editing a colour shows the mode it is for: light, or dark for a dark field.
      var forMode = /^ts-(primary|secondary|bg|shc|g\d+)-d(-hex)?$/.test(id) ? 'dark' : /^ts-(primary|secondary|bg|shc|g\d+)(-hex)?$/.test(id) ? 'light' : null;
      if (forMode && mode !== forMode) { mode = forMode; setMode(mode); Array.prototype.forEach.call(root.querySelectorAll('[data-seg="mode"] > button'), function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === mode)); }); }
      if (/-hex$/.test(id) && hexOf(e.target.value) && hexOf(e.target.value).length === 7) $(id.replace(/-hex$/, '')).value = hexOf(e.target.value);
      var base = id.replace(/-hex$/, ''), ub = root.querySelector('[data-undo="' + base + '"]'), bh = $(base + '-hex');
      if (ub && bh && bh.dataset.orig) ub.hidden = hex6(bh.value) === hex6(bh.dataset.orig);
      // A slider and its number follow each other: the number may go past the slider's end (the slider then stays there).
      if (e.target.type === 'range') $(id + '-num').value = e.target.value;
      if (/-num$/.test(id)) { var rng = $(id.replace(/-num$/, '')), n = Math.max(0, +e.target.value || 0); rng.value = Math.max(+rng.min, Math.min(n, +rng.max)); }
      // A slider's reset shows while its value is not the one it started from, and goes when it is back there.
      var sid = id.replace(/-num$/, ''), snum = $(sid + '-num'), sub = root.querySelector('[data-undo="' + sid + '"]'); if (snum && sub && snum.dataset.orig != null) sub.hidden = +snum.value === +snum.dataset.orig;
      repaint();
    });
    root.addEventListener('change', function (e) {
      var id = e.target.id;
      if (/^ts-(text|density)-num$/.test(id)) { e.target.value = pctOf(id.replace(/-num$/, '')); e.target.dispatchEvent(new Event('input', { bubbles: true })); }
      if (id === 'ts-font') { $('ts-font-other').hidden = e.target.value !== 'other'; if (e.target.value === 'other') $('ts-font-other').focus(); }
      if (id === 'ts-screen') { draft.screen = e.target.value; keep(); draw(e.target.value); }
      if (id === 'ts-base') { baseTheme = e.target.value; draft.base = baseTheme; keep(); draw(box.getAttribute('data-screen')); seed(true); }
      if (id === 'ts-refs') { var n = e.target.files ? e.target.files.length : 0; err('ts-refs', ''); var hr = e.target.parentNode.querySelector('.cc-ts-hint'); if (hr && n) hr.textContent = n + ' picture' + (n === 1 ? '' : 's') + ' chosen. Reading them into a theme comes next.'; }
      if (id === 'ts-file') { if (e.target.files && e.target.files.length) readChosen(e.target); return; }
      if (id === 'ts-read-theme') { CHOSEN.theme = e.target.value; CHOSEN.start = null; readAs(); var tq = $('ts-read-theme'), tb = tq && tq.parentNode.querySelector('button'); if (tb) tb.focus(); return; }
      if (id === 'ts-read-base') { CHOSEN.start = e.target.value; return; }
      repaint();
    });
    // Closed: the page is the system's again.
    if (!panel.el._tsWrapped) { var shut = panel.el._shut; panel.el._shut = function () { var st = document.getElementById('cc-ts-theme'); if (st) st.textContent = ''; shut(); }; panel.el._tsWrapped = true; }

    // ── A file read into the theme ──
    // The Figma link's command, as it is typed: the link's own words only, so what is copied is that command and nothing else.
    var figmaLink = function () { var m = /^https:\/\/(?:www\.)?figma\.com\/(?:design|file)\/[A-Za-z0-9]{10,}(?:\/[\w%.~-]+)*/.exec($('ts-url').value.trim()); return m ? m[0].replace(/\/$/, '') : null; };
    var command = function (link) { return 'rms-design-system-engine --export-tokens "' + link + '" --as theme --open "' + location.href.replace(/#.*$/, '').replace(/["$`\\]/g, encodeURIComponent) + '"'; };
    var sayCommand = function () {
      var link = figmaLink(), typed = !!$('ts-url').value.trim(); 
      err('ts-url', typed && !link ? 'That is not a Figma file\'s link (figma.com/design/…).' : '');
      Array.prototype.forEach.call(root.querySelectorAll('[data-te-copy], [data-te-ask]'), function (b) { b.disabled = !link; });
      var ask = root.querySelector('[data-te-ask]'); if (link) ask.setAttribute('data-copy', CC.engine + ' run this command as it is. It reads the variables of a Figma file and opens the theme editor filled in: ' + command(link)); else ask.removeAttribute('data-copy');
    };
    var CHOSEN = { files: null, theme: null, start: null, as: null, starts: [] }, openBtn = function (on) { var b = panel.el.querySelector('.cc-ts-actions [data-ts="create"]'); if (b) b.disabled = !on; return b; };
    if (source === 'figma') openBtn(false).hidden = true;   // nothing to open until the engine has read the file
    var readOut = function () { return root.querySelector('[data-pane="' + source + '"] .cc-te-read'); };
    var readChosen = function (input) {
      var id = input.id, list = Array.prototype.slice.call(input.files), says = root.querySelector('[data-te-chosen="' + id + '"]'); err(id, ''); CHOSEN.as = null; openBtn(false); readOut().innerHTML = ''; var turn = CHOSEN.turn = (CHOSEN.turn || 0) + 1;
      CHOSEN.name = list.length === 1 ? list[0].name : list.length + ' files'; says.textContent = list.length === 1 ? list[0].name : list.map(function (f) { return f.name; }).join(', ');
      Promise.all([CC.fileTokens.texts(list), CC.fileTokens.reader()]).then(function (x) {
        if (!root.isConnected || CHOSEN.turn !== turn) return;   // closed, or another chosen since
        if (!x[1]) return err(id, 'This page could not load what reads a file. Open the control center again and try once more.');
        if (!x[0].files.length) return err(id, 'No tokens file there. Choose .json, .css, .scss or a .zip of them.');
        CHOSEN.files = x[0].files; CHOSEN.refused = x[0].refused; CHOSEN.make = x[1]; CHOSEN.theme = null; CHOSEN.start = null; readAs();
      }).catch(function () { err(id, 'This file could not be read.'); });
    };
    var readAs = function () {
      var id = source === 'figma' ? 'ts-fig-read' : 'ts-file', r = CHOSEN.make(CHOSEN.files, systemSays(), { theme: CHOSEN.theme }), n = r.filled.length + r.unmatched.length + r.unread.length, out = readOut();
      if (!n) { CHOSEN.as = null; openBtn(false); out.innerHTML = ''; return err(id, 'No tokens could be read from ' + CHOSEN.name + '.'); }
      CHOSEN.as = r; CHOSEN.theme = r.theme; CHOSEN.starts = (CC.themeList ? CC.themeList() : []); if (!CHOSEN.starts.length) CHOSEN.starts = [{ name: ownName(), key: '', base: '' }];
      // Over the theme of the same name when the system has it, else the one the file says it is over, else the system's own.
      if (CHOSEN.start == null) { var has = function (k) { return CHOSEN.starts.some(function (x) { return x.key === k && !x.made; }); }; CHOSEN.start = r.theme && has(r.theme) ? r.theme : r.parent && has(r.parent) ? r.parent : ''; }
      var no = r.notRead.concat(CHOSEN.refused), by = function (k) { return CHOSEN.starts.filter(function (x) { return x.key === k; })[0]; };
      out.innerHTML = (r.themes.length > 1 ? row('Theme', 'ts-read-theme', select('ts-read-theme', r.themes.map(function (t) { return [t.key, t.name]; }), r.theme, 'Theme'), 'The file holds several. Only what the one chosen sets itself is read.') : '') +
        row('Starts from', 'ts-read-base', select('ts-read-base', CHOSEN.starts.map(function (t) { return [t.key, t.name]; }), (by(CHOSEN.start) || CHOSEN.starts[0]).key, 'Starts from'), 'What the file does not set stays as this theme has it.') +
        '<div class="pg-ctl"><span class="cc-mode-label">Found</span><div class="cc-ts-field"><dl class="cc-kv cc-te-found" role="status"><div><dt>Matched by name</dt><dd>' + r.filled.length + '</dd></div>' + (r.unmatched.length ? '<div><dt>For you to place</dt><dd>' + r.unmatched.length + '</dd></div>' : '') + (r.unread.length ? '<div><dt>Not read</dt><dd>' + r.unread.length + '</dd></div>' : '') + '</dl>' + (no.length ? '<p class="cc-ts-hint">' + esc('No tokens in ' + no.join(', ') + '.') + '</p>' : '') + '</div></div>';
      dropdowns(out); openBtn(true);
    };
    var loads = function (say) { return '<div class="cc-te-loading" role="status"><span class="cc-te-bar" aria-hidden="true"></span><p class="cc-ts-hint">' + esc(say) + '</p></div>'; };
    if (source === 'figma') {
      sayCommand();
      // Sent to the agent, or the command copied: the page says it is waiting, until another tab opens with what was read.
      var waits = function (how) { err('ts-fig-read', ''); readOut().innerHTML = loads(how); };
      root.addEventListener('cc-agent-sent', function (e) { waits(e.detail === 'copy' ? 'Waiting for Figma. Paste the request in your agent, and the editor opens filled in, in a new tab.' : 'Reading from Figma. Press Enter in your agent, and the editor opens filled in, in a new tab.'); });
      var heard = function (e) { if (!root.isConnected) { window.removeEventListener('storage', heard); return; } if (e.key === 'cc-theme-read' && root.querySelector('.cc-te-loading')) readOut().innerHTML = '<p class="cc-ts-hint" role="status">Read. The editor opened in a new tab.</p>'; };
      window.addEventListener('storage', heard);
    }
    // What the engine read from Figma and opened this page with: straight into the editor, or the theme asked for first when
    // the file holds several.
    if (source === 'figma' && arrived) {
      var came = arrived; arrived = null; try { localStorage.setItem('cc-theme-read', String(Date.now())); } catch (e) { /* the tab that asked goes on waiting */ }
      var asks = root.querySelector('.cc-te-ask'); asks.hidden = true;   // read already: only what was read is left to say
      readOut().innerHTML = loads('Opening ' + came.name + '.');
      CC.fileTokens.reader().then(function (make) { if (!root.isConnected) return; if (!make) throw new Error('no reader'); CHOSEN.files = [{ path: came.name + '.json', text: came.text }]; CHOSEN.refused = []; CHOSEN.make = make; CHOSEN.name = came.name; readAs(); openBtn(!!CHOSEN.as).hidden = false; if (CHOSEN.as && CHOSEN.as.themes.length < 2) create(); })
        .catch(function () { asks.hidden = false; readOut().innerHTML = ''; err('ts-fig-read', 'What was read from Figma could not be opened. Read it again.'); });
    }
    // ── What a person places ──
    var PLACED = {}, KEPT = ['alias', 'light', 'dark', 'all', 'detached'];
    // The theme's main settings a token can be one of: its own field takes the value, as typed there.
    var fieldOf = function (n) {
      var hit = [[PRIMARY, 'ts-primary'], [SECONDARY, 'ts-secondary'], [APP_BG, 'ts-bg'], [HEADER_BG, 'ts-hbg']].concat(STOPS.map(function (st) { return [st, st.id]; })).filter(function (x) { return x[0] && x[0].v === n && $(x[1] + '-hex'); })[0]; if (hit) return { light: $(hit[1] + '-hex'), dark: $(hit[1] + '-d-hex') };
      hit = [[BTN, 'ts-btn-r'], [CARD, 'ts-card-r'], [BORDER, 'ts-border']].filter(function (x) { return x[0] && x[0].v === n && $(x[1] + '-num'); })[0]; return hit ? { light: $(hit[1] + '-num') } : null;
    };
    var typeIn = function (f, x) { f.value = x; f.dispatchEvent(new Event('input', { bubbles: true })); };
    var showPlaces = function () { Array.prototype.forEach.call(root.querySelectorAll('[data-te-at]'), function (f) { var i = +f.getAttribute('data-te-at'); f.innerHTML = placeField(filled.read.unmatched[i], i, PLACED[i] && BYVAR[PLACED[i].v]); }); changed(); repaint(); if (picked) setTimeout(function () { if (picked) pick(picked, true); }, 80); };
    var unplace = function (i) {
      var p = PLACED[i]; if (!p) return; delete PLACED[i]; var was = JSON.parse(p.was), f = fieldOf(p.v);
      KEPT.forEach(function (k, n) { if (was.tok[n] == null) delete tokOver[k][p.v]; else tokOver[k][p.v] = was.tok[n]; }); if (was.bp) tokOver.bp[p.v] = was.bp; else delete tokOver.bp[p.v];
      if (f && was.f) { typeIn(f.light, was.f[0]); if (f.dark) { f.dark.dataset.hand = was.f[2] || ''; typeIn(f.dark, was.f[1]); } }
    };
    var place = function (i, n) {
      var u = filled.read.unmatched[i], v = BYVAR[n], t = u.place(n), h = heldAs(t, v), f = fieldOf(n), link = function (x) { return (String(x == null ? '' : x).match(/^var\((--[\w-]+)\)$/) || [])[1]; };
      unplace(i);
      PLACED[i] = { v: n, was: JSON.stringify({ tok: KEPT.map(function (k) { return tokOver[k][n]; }), bp: tokOver.bp[n], f: f && [f.light.value, f.dark && f.dark.value, f.dark && f.dark.dataset.hand] }) };
      var colour = tokKind(v) === 'colour';
      ['light', 'dark'].forEach(function (md) {
        var x = h[md]; if (x == null) return;
        if (link(x)) { tokOver.alias[n] = linkSet(tokOver.alias[n], md, link(x)); delete tokOver[md][n]; delete tokOver.all[n]; delete tokOver.detached[n]; }
        else if (f && f[md]) { if (md === 'dark') f.dark.dataset.hand = '1'; typeIn(f[md], colour ? x : parseFloat(x)); }
        else if (colour) { tokOver[md][n] = x; if (tokOver.alias[n]) delete tokOver.alias[n]; tokOver.detached[n] = 1; }
        else if (md === 'light') { tokOver.all[n] = x; tokOver.detached[n] = 1; }
      });
      if (Object.keys(h.bp).length) tokOver.bp[n] = Object.assign({}, tokOver.bp[n], h.bp);
    };
    var fileBox = root.querySelector('.cc-te-file');
    if (fileBox) fileBox.addEventListener('click', function (e) {
      var b = e.target.closest('[data-te-place]'), i;
      if (b) {
        i = +b.getAttribute('data-te-place'); var u = filled.read.unmatched[i], used = Object.keys(PLACED).filter(function (k) { return +k !== i; }).map(function (k) { return PLACED[k].v; });
        openLib(b, { row: b.closest('.cc-te-place'), key: 'place:' + i, say: 'Search the system\'s tokens', none: 'No token of the system can hold this value.', vars: LISTED.filter(function (v) { if (used.indexOf(v.var) >= 0 || !tokKind(v)) return false; var t = u.place(v.var); return t && (t.all != null || Object.keys(t.modes).length); }), attrs: function (v) { return ' data-te-put="' + esc(v.var) + '" data-for="' + i + '"'; } }); return;
      }
      b = e.target.closest('[data-te-put]'); if (b) { i = +b.getAttribute('data-for'); closeLib(); place(i, b.getAttribute('data-te-put')); showPlaces(); var un = fileBox.querySelector('[data-te-unplace="' + i + '"]'); if (un) un.focus(); return; }
      b = e.target.closest('[data-te-unplace]'); if (b) { i = +b.getAttribute('data-te-unplace'); unplace(i); showPlaces(); var ch = fileBox.querySelector('[data-te-place="' + i + '"]'); if (ch) ch.focus(); return; }
      b = e.target.closest('[data-te-more]'); if (b) { var rows = fileBox.querySelectorAll('.cc-te-place[hidden]'); Array.prototype.forEach.call(rows, function (x) { x.hidden = false; }); b.remove(); if (rows[0]) rows[0].querySelector('button').focus(); }
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-te-choose]'); if (b) { var ch = $(b.getAttribute('data-te-choose')); ch.value = ''; ch.click(); return; }   // emptied first, so the same file can be chosen again
      b = e.target.closest('[data-te-copy]'); if (b) { CC.copyText(command(figmaLink()), b, b.parentNode.querySelector('[role="status"]')); waits('Waiting for Figma. Run the command in a terminal, and the editor opens filled in, in a new tab.'); }
    });

    var create = function () {
      var req = { source: source, at: new Date().toISOString() }, ok = true;
      var need = function (id, text) { if (!String($(id).value || '').trim()) { err(id, text); ok = false; } return String($(id).value || '').trim(); };
      if (source === 'figma' || source === 'file') {
        if (!CHOSEN.as) return;
        draft = { source: source, name: '', url: $('ts-url').value.trim() || draft.url, brief: null, screen: draft.screen, base: null }; keep();
        return openFilled(CHOSEN.as, CHOSEN.starts.filter(function (x) { return x.key === CHOSEN.start; })[0] || CHOSEN.starts[0], CHOSEN.name, from);
      }
      if (source === 'references') {
        req.name = need('ts-ref-name', 'Give the theme a name.');
        var pics = $('ts-refs').files ? Array.prototype.slice.call($('ts-refs').files) : [];
        if (!pics.length) { err('ts-refs', 'Choose one or more pictures.'); ok = false; }
        req.pictures = pics.map(function (f) { return { name: f.name, size: f.size, type: f.type }; });
      } else {
        req.name = need('ts-name', 'Give the theme a name.');
                ['ts-primary', 'ts-secondary'].forEach(function (id) { var h = $(id + '-hex'); if (!h.value.trim()) h.value = start[id.slice(3)]; if (!hexOf(h.value)) { err(id, 'A colour as hex, like #1c1c1e.'); ok = false; } });
        req.brief = current(); req.base = baseTheme || null;
      }
      if (!ok) {
        // What is missing may be behind another level or tab: back to the Basics, where the field is, and into it
        var first = root.querySelector('[aria-invalid="true"]'); if (!first) return;
        for (var up = 0; up < 3 && !first.offsetWidth; up++) { var bs = pickCard.querySelector('[data-te-view="base"]') || pickCard.querySelector('[data-tok-done]'); if (!bs) break; bs.click(); }
        level(); first.focus({ preventScroll: true }); setTimeout(function () { first.focus({ preventScroll: true }); (first.closest('.pg-ctl') || first).scrollIntoView({ block: 'center' }); }, 60); return;
      }
      draft = { source: source, name: req.name, url: req.url || draft.url, brief: req.brief || draft.brief, screen: draft.screen, base: baseTheme }; keep();
      if (req.brief) brief = Object.assign({}, start, req.brief, { name: req.name });
      var done = root.querySelector('.cc-ts-done');
      if (source === 'scratch') {
        var saved = saveTheme(req.name, baseTheme, req.brief, editing && editing.id, editing && editing.of);
        if (saved) { panel.close(); return; }
        done.textContent = saved === '' ? 'Nothing to save: no token of this system takes what you changed.' : 'This browser could not keep the theme.';
      } else done.textContent = 'Saved as a draft: ' + req.name + '. Reading pictures comes next.';
      done.hidden = false;
      try { document.dispatchEvent(new CustomEvent('cc-theme-request', { detail: req })); } catch (e) { /* an old browser: the draft is kept */ }
    };
  };

  // Saved themes: kept in this browser, each listed in the guide's Theme choice after the file's own; chosen, it is the
  // theme it is based on with its changes over it, everywhere the guide draws the system.
  var SAVED_KEY = 'cc-ts-themes' + PER, ACTIVE_KEY = 'cc-ts-active' + PER;
  // The address names the theme in use (?theme=ocean), beside the system's own it is made over when there is one.
  var slugOf = function (t) { return String(t.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || t.id; };
  // Two themes of one name are told apart by the later one's id, and one named as a theme of the system is too, so a link opens the one it was copied from.
  var themeParam = function (t) { var own = t && ((CC.brands && CC.brands.list) || []).some(function (b) { return b.key === slugOf(t); }), first = t && savedThemes().filter(function (x) { return slugOf(x) === slugOf(t); })[0]; CC.sayTheme({ theme: !t ? '' : own || first && first.id !== t.id ? t.id : slugOf(t) }); };
  var savedThemes = function () { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); } catch (e) { return []; } };
  // Themes are kept as files in a themes folder of their own, apart from the engine and from the system's project: one
  // file each in its <system>/ subfolder, which the build puts into the page. This browser keeps a working copy: a file newer than it
  // replaces it, and a theme deleted here is not brought back by its file.
  var GONE_KEY = 'cc-ts-deleted' + PER, FILES = (EDITOR.files || []).filter(function (t) { return t && t.id && t.name; });
  var SYS = EDITOR.system || 'system', HOME = EDITOR.folder || '';   // the themes folder, as the setup writes it (controlCenter.themes)
  var gone = function () { try { return JSON.parse(localStorage.getItem(GONE_KEY) || '[]'); } catch (e) { return []; } };
  (function () {
    var list = savedThemes(), off = gone(), moved = false;
    FILES.forEach(function (t) {
      if (off.indexOf(t.id) >= 0) return;
      var at = list.map(function (x) { return x.id; }).indexOf(t.id), copy = Object.assign({}, t); delete copy.file;
      if (at < 0) { list.push(copy); moved = true; } else if (String(t.changed || '') > String(list[at].changed || '')) { list[at] = copy; moved = true; }
    });
    if (moved) try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { /* nothing kept */ }
  })();
  var fileOf = function (t) { return slugOf(t) + '.theme.json'; };
  // The folder: Chrome writes into it once it is chosen (the choice kept in this browser); elsewhere each theme is
  // downloaded, to be put there by hand.
  var idb = function (put) {
    return new Promise(function (ok, no) {
      if (!window.indexedDB) return no();
      var r = indexedDB.open('cc-ts-folder', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('h'); };
      r.onerror = no;
      r.onsuccess = function () { var st = r.result.transaction('h', put ? 'readwrite' : 'readonly').objectStore('h'), q = put ? st.put(put, SYS) : st.get(SYS); q.onsuccess = function () { ok(q.result); }; q.onerror = no; };
    });
  };
  var FOLDER = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12.5v-9h4l1.5 2H14v7z"/></svg>';
  var askFolder = function () {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'); d.className = 'cc-dialog'; d.setAttribute('aria-labelledby', 'cc-ts-folder-title');
      d.innerHTML = '<h2 class="cc-dialog-title" id="cc-ts-folder-title">Where are themes kept?</h2><p class="cc-dialog-text">Choose the <b>' + esc(HOME ? HOME.replace(/\/+$/, '') + '/' + SYS : SYS) + '</b> folder (make it first if it is not there). Each theme is saved there as a file, and the next build puts it into the control center. (In the folder picker, Cmd+Shift+. shows hidden folders.)</p>' +
        '<div class="cc-dialog-acts">' + CC.sysButton('button', 'Download instead', ' data-no') + CC.sysButton('button', 'Choose folder', ' data-yes data-tone="primary"', null, null, FOLDER) + '</div>';
      (document.querySelector('.cc-layout') || document.body).appendChild(d);
      var done = function (h) { d.close(); d.remove(); ok(h); };
      d.addEventListener('click', function (e) {
        if (e.target.closest('[data-no]')) return done('download');
        if (e.target.closest('[data-yes]')) window.showDirectoryPicker({ id: 'cc-ts-themes', mode: 'readwrite' }).then(function (h) { idb(h).catch(function () {}); done(h); }, function () { done(null); });
      });
      d.addEventListener('cancel', function (e) { e.preventDefault(); done(null); });
      d.showModal();
    });
  };
  var folder = function (ask) {
    if (!window.showDirectoryPicker) return Promise.resolve(null);
    return idb().catch(function () { return null; }).then(function (h) {
      if (!h) return ask ? askFolder() : null;
      return h.queryPermission({ mode: 'readwrite' }).then(function (p) { return p === 'granted' ? p : ask ? h.requestPermission({ mode: 'readwrite' }) : p; }).then(function (p) { return p === 'granted' ? h : ask ? askFolder() : null; });
    });
  };
  var download = function (t) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' })); a.download = fileOf(t); document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  var writeTo = function (h, t) { return h.getFileHandle(fileOf(t), { create: true }).then(function (fh) { return fh.createWritable(); }).then(function (w) { return w.write(JSON.stringify(t, null, 2)).then(function () { return w.close(); }); }); };
  // Kept: written to the folder (with every theme this browser holds that the folder lacks yet, the first time), else
  // downloaded. A theme renamed leaves its old file.
  var persist = function (t, was) {
    // Cancelled (the dialog closed, the picker dismissed): the theme stays in this browser and no file is written.
    // Only Download instead downloads it.
    folder(true).then(function (h) {
      if (h === 'download') return download(t);
      if (!h) return;
      var first = !FILES.length ? savedThemes().filter(function (x) { return x.id !== t.id; }) : [];
      return writeTo(h, t).then(function () { return Promise.all(first.map(function (x) { return writeTo(h, x); })); }).then(function () { if (was && fileOf(was) !== fileOf(t)) return h.removeEntry(fileOf(was)).catch(function () {}); });
    }).catch(function () { /* not written: the theme is still kept in this browser */ });
  };
  var unpersist = function (t) {
    if (!t) return;
    var off = gone(); if (off.indexOf(t.id) < 0) off.push(t.id); try { localStorage.setItem(GONE_KEY, JSON.stringify(off)); } catch (e) { /* nothing kept */ }
    folder(false).then(function (h) { if (h) return h.removeEntry(fileOf(t)); }).catch(function () {});
  };
  var PAGE_SCOPES = ':is(.cc-layout, .pg-preview, .pg-frame, .pg-frame-stage, .pg-variants, .pg-offstage, .pg-anat-wrap, .cc-thumb, .cc-showroom, .type-list, .cc-type-family, .cc-overlay-host)';
  var oldScope = function (id, mode) {   // the scope themes were saved with before an element's own mode counted
    var dark = COLOUR_AXIS && axisValue('dark'), at = 'html[data-ts-theme="' + id + '"][data-ts-theme]';
    return (dark ? at + (mode === 'dark' ? '[' + COLOUR_AXIS.attr + '="' + dark + '"]' : ':not([' + COLOUR_AXIS.attr + '="' + dark + '"])') : at) + ' ' + PAGE_SCOPES;
  };
  // Where a saved theme applies in a mode: the guide's drawing areas while the page is in that mode, and every element
  // that sets that mode itself (a component's own mode switch, the Identity page's tiles), which declares the system's
  // tokens again inside the page.
  var pageScope = function (id, mode) {
    if (!COLOUR_AXIS || !axisValue('dark')) return oldScope(id, mode);
    var at = 'html[data-ts-theme="' + id + '"][data-ts-theme]', own = axisValue(mode);
    return ':is(' + oldScope(id, mode) + (own ? ', ' + at + ' [' + COLOUR_AXIS.attr + '="' + own + '"]' : '') + ')';
  };
  var applied = document.createElement('style'); applied.id = 'cc-ts-applied'; document.head.appendChild(applied);
  var paintSaved = function () {
    savedThemes().forEach(function (t) { if (t.brief && t.brief.fontFamily) ensureFont(t.brief.fontFamily, document); }); applied.textContent = savedThemes().map(function (t) { var css = t.css || ''; if (css.indexOf(':is(html[') < 0) ['dark', 'light'].forEach(function (md) { css = css.split(oldScope(t.id, md)).join(pageScope(t.id, md)); }); return css; }).join('\n'); };
  CC.savedTheme = function () { var id = document.documentElement.getAttribute('data-ts-theme'); return savedThemes().filter(function (t) { return t.id === id; })[0] || null; };   // the saved theme in use, for the Tokens page's Export (11-brand-kit.js)
  var CHOICE = CC.brandChoice;
  var listSaved = function () {
    var drawAgain = function () { document.dispatchEvent(new CustomEvent('cc-themes')); };   // the Themes page draws its list again, once the choice has it, since both show the one tree
    if (!CHOICE) return drawAgain();
    Array.prototype.forEach.call(CHOICE.select.querySelectorAll('option[data-ts]'), function (o) { o.remove(); });
    var all = savedThemes();
    all.forEach(function (t) {
      var o = document.createElement('option'), up = t.of != null ? t.of : t.fromKey; o.value = 'ts:' + t.id; o.textContent = t.name + (t.of != null ? ' (changed here)' : ''); o.setAttribute('data-ts', '');
      // Under the theme it was started from, one made here or one of the system's, by its name where it was kept with no key.
      if (up == null && t.from) { var made = all.filter(function (x) { return x.id !== t.id && x.of == null && x.name === t.from; })[0]; if (made) up = 'ts:' + made.id; }
      if (up == null || (/^ts:/.test(up) && !all.some(function (x) { return 'ts:' + x.id === up; }))) up = t.base || '';
      if (up) o.setAttribute('data-up', up); CHOICE.select.appendChild(o);
    });
    var on = document.documentElement.getAttribute('data-ts-theme');   // the list drawn again keeps the theme in use chosen
    if (on && CHOICE.select.querySelector('option[value="ts:' + on + '"]')) CHOICE.select.value = 'ts:' + on;
    CHOICE.refresh(); drawAgain();
  };
  var FULL_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>';
  var EXIT_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>';
  var LINK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5l3-3"/><path d="M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1"/><path d="M9 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1"/></svg>';
  var UNLINK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1"/><path d="M9 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1"/><path d="M3 3l2 2M11 11l2 2"/></svg>';
  var LIB = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="5" cy="5" r="2.25"/><circle cx="11" cy="5" r="2.25"/><circle cx="5" cy="11" r="2.25"/><circle cx="11" cy="11" r="2.25"/></svg>';
  // Resetting asks first, as deleting does: every change since the editor opened goes.
  var confirmReset = function (back, yes) { CC.ask({ icon: RESET, title: 'Reset changes?', text: 'Everything you changed since you opened the editor goes back to how it was. This cannot be undone.', yes: 'Reset changes', danger: true, then: yes }, back); };
  var deleteTheme = function (id) {
    var t = savedThemes().filter(function (x) { return x.id === id; })[0];
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(savedThemes().filter(function (x) { return x.id !== id; }))); } catch (e) { return; }
    if (t) letGo(t, t.of != null ? 'discarded' : 'removed');
    if (!t || t.of == null) unpersist(t);
    var html = document.documentElement;
    if (html.getAttribute('data-ts-theme') === id) {   // the one in use: the page goes back to the theme it was based on
      html.removeAttribute('data-ts-theme'); try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {} themeParam(null);
      if (CHOICE) { CHOICE.set(t && t.base || ''); CHOICE.select.value = (t && t.base) || ''; }
    }
    paintSaved(); listSaved();
  };
  var useTheme = function (id) {
    var t = savedThemes().filter(function (x) { return x.id === id; })[0], html = document.documentElement;
    if (!t) { html.removeAttribute('data-ts-theme'); try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {} themeParam(null); return; }
    if (CHOICE) CHOICE.set(t.base || '');
    html.setAttribute('data-ts-theme', t.id);
    if (CC.redraw) CC.redraw();   // the pages drawn again with the theme over its brand (Identity reads its values)
    try { localStorage.setItem(ACTIVE_KEY, t.id); } catch (e) {}
    themeParam(t);
    if (CHOICE) { CHOICE.select.value = 'ts:' + t.id; CHOICE.sync(); }
  };
  if (CHOICE) CHOICE.select.addEventListener('change', function (e) {
    var v = CHOICE.select.value;
    if (/^ts:/.test(v)) { e.stopImmediatePropagation(); useTheme(v.slice(3)); }
    else { document.documentElement.removeAttribute('data-ts-theme'); try { localStorage.removeItem(ACTIVE_KEY); } catch (x) {} themeParam(null); }
  }, true);
  var MODE_COLS = function (table) { return Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) { var t = th.textContent.trim().toLowerCase(); return /^(light|dark)$/.test(t) ? t : null; }); };
  var probes = {};
  var probe = function (mode) {
    var p = probes[mode]; if (p && p.isConnected) return p;
    p = probes[mode] = document.createElement('div'); p.hidden = true; p.setAttribute('aria-hidden', 'true');
    var v = axisValue(mode); if (COLOUR_AXIS && v) p.setAttribute(COLOUR_AXIS.attr, v);
    (document.querySelector('.cc-main') || document.body).appendChild(p); return p;
  };
  // Read every value first, then write: a read after each write would make the page lay itself out again each time.
  // Identity's colour tiles name their value as text (a var() their colour follows, the hex written once): written
  // again with what the theme gives, back when it is left.
  var rewall = function () {
    var on = document.documentElement.hasAttribute('data-ts-theme'), jobs = [];
    Array.prototype.forEach.call(document.querySelectorAll('[style*="--bk:var(--"]'), function (el) {
      var m = /--bk:var\((--[\w-]+)/.exec(el.getAttribute('style')), b = el.querySelector('b'); if (!m || !b || !/^#?[0-9a-f]{3,8}$/i.test(b.textContent.trim().replace(/^#/, '#'))) return;
      jobs.push({ el: el, b: b, v: m[1] });
    });
    jobs.forEach(function (j) { if (on) j.val = hexOf(getComputedStyle(j.el).getPropertyValue(j.v)); });
    jobs.forEach(function (j) {
      var was = j.b.getAttribute('data-ts-was');
      if (!on) { if (was != null) { j.b.textContent = was; j.b.removeAttribute('data-ts-was'); } return; }
      if (was == null) j.b.setAttribute('data-ts-was', j.b.textContent);
      if (j.val) j.b.textContent = j.val.toUpperCase();
    });
  };
  var retable = function () {
    rewall();
    var on = document.documentElement.hasAttribute('data-ts-theme'), jobs = [];
    Array.prototype.forEach.call(document.querySelectorAll('table'), function (table) {
      var rows = table.querySelectorAll('tr[data-token]'); if (!rows.length) return;
      var cols = MODE_COLS(table);
      Array.prototype.forEach.call(rows, function (tr) {
        var v = BY[tr.getAttribute('data-token')]; if (!v || !v.var) return;
        Array.prototype.forEach.call(tr.children, function (td, i) { if (cols[i] && td.querySelector('.cc-token-swatch')) jobs.push({ td: td, mode: cols[i], v: v.var }); });
      });
    });
    if (!jobs.length) return;
    var cs = { light: on && getComputedStyle(probe('light')), dark: on && getComputedStyle(probe('dark')) };
    jobs.forEach(function (j) { if (on) { var raw = cs[j.mode].getPropertyValue(j.v).trim(); j.val = hexOf(raw) || raw; } });
    jobs.forEach(function (j) {
      var was = j.td.getAttribute('data-ts-was');
      if (!on) { if (was != null) { j.td.innerHTML = was; j.td.removeAttribute('data-ts-was'); } return; }
      if (was == null) j.td.setAttribute('data-ts-was', j.td.innerHTML);
      if (j.val) j.td.innerHTML = '<span class="cc-token-swatch" style="background:' + esc(j.val) + '"></span> ' + esc(j.val);
    });
  };
  var later2 = null, soon = function () { clearTimeout(later2); later2 = setTimeout(retable, 150); }, retableSoon = function () { soon(); };
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (list) { if (list.some(function (r) { return Array.prototype.some.call(r.addedNodes, function (n) { return n.nodeType === 1 && (n.matches('tr[data-token], table, section') || n.querySelector && n.querySelector('tr[data-token]')); }); })) soon(); }).observe(document.querySelector('.cc-main') || document.body, { childList: true, subtree: true });
  new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ts-theme', 'data-brand'] });
  paintSaved(); listSaved();
  setTimeout(function () { refreshOld(); }, 1500);   // defined further down: looked up when it runs
  // On load the link decides: the theme it names, by its name or its id, and a theme it names as a brand (as links did
  // before a theme was made here) when the system has no brand of that name. A link that names one of the system's own, or
  // nothing there is, that alone; a bare link, the theme last used here.
  (function () {
    var q = CC.linkAsked || {}, a = null, own = function (k) { return ((CC.brands && CC.brands.list) || []).some(function (b) { return b.key === k; }); };
    var made = function (k) { return k && !own(k) ? savedThemes().filter(function (x) { return x.id === k; })[0] || savedThemes().filter(function (x) { return slugOf(x) === slugOf({ name: k }); })[0] : null; };
    if (q.theme != null || q.brand != null) {
      var t = made(q.theme) || (own(q.theme) || own(q.brand) ? null : made(q.brand));
      if (t) useTheme(t.id); else { try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {} themeParam(null); }
      return;
    }
    try { a = localStorage.getItem(ACTIVE_KEY); } catch (e) {} if (a) useTheme(a);
  })();
  // The editor's way of working a theme out: a saved theme from an older one is worked out again from what it holds (its
  // choices), against its base read in a frame of its own (as the preview reads it), in the background on load.
  var THEME_V = 6;   // 6: the page drawn again once worked out; 5: every shadow switch set, on or off; 4: shadows off switch every shadow token off and keep the guide's own lines (drawn as inset shadows)
  //                       3: the chosen font drawn (compared with the one the brand draws, loaded when missing)
  var readBase = function (base, done, from) {
    var was = startKey; startKey = from || '';
    var f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;visibility:hidden;border:0;';
    document.body.appendChild(f);
    var d = f.contentDocument; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); d.close();
    Array.prototype.forEach.call(document.documentElement.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style' && a.name !== 'data-ts-theme') d.documentElement.setAttribute(a.name, a.value); }); classOn(d.documentElement);
    if (base) d.documentElement.setAttribute('data-brand', base); else d.documentElement.removeAttribute('data-brand');
    Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { if (n.id !== 'cc-ts-theme' && n.id !== 'cc-ts-applied') d.head.appendChild(d.importNode(n, true)); });
    var el = d.createElement('div'); el.className = 'cc-showroom cc-showroom-screen'; d.body.appendChild(el);
    ['dark', 'light'].forEach(function (md) { var v = axisValue(md); if (COLOUR_AXIS && v != null) d.documentElement.setAttribute(COLOUR_AXIS.attr, v); readLive(el, md); });
    live.font = FONT ? firstFamily(d.defaultView.getComputedStyle(el).getPropertyValue(FONT.v)) : null;
    live = { font: live.font, primary: PRIMARY && LIVE.light[PRIMARY.v], secondary: SECONDARY && LIVE.light[SECONDARY.v], appBg: APP_BG && LIVE.light[APP_BG.v], headerBg: HEADER_BG && LIVE.light[HEADER_BG.v], grad: STOPS.reduce(function (o, st) { if (LIVE.light[st.v]) o[st.v] = LIVE.light[st.v]; return o; }, {}) };
    try { done(); } finally { f.remove(); startKey = was; }
  };
  var refreshOld = function () {
    var list = savedThemes(), old = list.filter(function (t) { return t.v !== THEME_V && t.brief; }); if (!old.length) return;
    // Each worked out against its base (read in a frame, maybe later); once all are, kept, and the page drawn again.
    var left = old.length, done = function () {
      if (--left) return;
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { return; }
      paintSaved(); retableSoon();
      if (document.documentElement.getAttribute('data-ts-theme') && CC.redraw) CC.redraw();
    };
    old.forEach(function (t) { readBase(t.base, function () { t.css = ['light', 'dark'].map(function (md) { return themeCss(t.brief, pageScope(t.id, md), md); }).join('\n'); t.v = THEME_V; done(); }, startOf(t)); });
  };
  // of: the key of a theme the system has ('' its own), when this is that theme changed here and not one of its own. Its
  // changes stay in this browser until the code has them, and no theme file is written.
  var declsIn = function (css) { var o = {}; String(css).replace(/(--[\w-]+)\s*:\s*([^;}]+)/g, function (_, n, v) { o[n] = v.replace(/\s*!important\s*$/, '').trim(); }); return o; };
  // What happened to each theme, kept with it (and so in its file) for Activity: [{ at, by, change, from, items, total }].
  // Who did it is known only on the person's own computer, where the page was built: anywhere else nobody is named.
  // LOG_KEY holds the logs of the themes gone from here (deleted, their changes discarded, or the code caught up).
  var LOG_KEY = 'cc-ts-log' + PER, LOG_MAX = 100, ITEMS_MAX = 60;
  var ME = EDITOR.me && (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) ? EDITOR.me : null;
  var goneLogs = function () { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; } };
  var keepGone = function (list) { try { localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-LOG_MAX))); } catch (e) { /* nothing kept */ } };
  var happened = function (change, more) { return Object.assign({ at: new Date().toISOString() }, ME ? { by: ME } : {}, change ? { change: change } : {}, more || {}); };
  // One saved before its log was kept says the days it holds: made, and last changed.
  var logOf = function (t) { return t.log || [{ at: t.at, change: t.of != null ? undefined : 'added' }].concat(t.changed && t.changed !== t.at ? [{ at: t.changed }] : []).filter(function (e) { return e.at; }); };
  var withLog = function (t, l) { t.log = logOf(t).concat(l).slice(-LOG_MAX); return t; };
  var letGo = function (t, change) { keepGone(goneLogs().filter(function (x) { return x.id !== t.id; }).concat([{ id: t.id, name: t.name, base: t.base || '', of: t.of, log: logOf(t).concat(change ? [happened(change)] : []) }])); };
  // The tokens two versions of a theme say differently in each mode. One only one of them sets has, in the other, the
  // value its base draws it with. One that only follows another, as in the system, is no change of its own.
  var setsMoved = function (was, now) {
    var out = [];
    ['light', 'dark'].forEach(function (md) {
      var m = modeIndex(md), a = was ? declsIn(themeCss(was, 'x', md)) : {}, b = declsIn(themeCss(now, 'x', md)), names = Object.keys(b).concat(Object.keys(a).filter(function (n) { return !(n in b); }));
      var says = function (n, x) { return x == null ? null : String(x).replace(/^var\((--[\w-]+)\)$/, '$1'); }, drawn = function (n) { var v = BYVAR[n], x = v && (shown(v, md) || (v.values || [])[v.fromCss ? 0 : m]); return x == null ? null : String(x); };
      var follows = function (n, x) { var v = BYVAR[n], to = v && v.aliases && BY[v.aliases[m]]; return !!to && x === 'var(' + to.var + ')'; };
      names.forEach(function (n) {
        if ((!(n in a) || follows(n, a[n])) && (!(n in b) || follows(n, b[n]))) return;
        var from = n in a ? says(n, a[n]) : drawn(n), to = n in b ? says(n, b[n]) : drawn(n);
        if (String(from).toLowerCase() === String(to).toLowerCase()) return;
        out.push(Object.assign({ name: n, mode: md === 'light' ? 'Light' : 'Dark', change: from == null ? 'added' : to == null ? 'removed' : 'changed' }, from == null ? {} : { from: from }, to == null ? {} : { to: to }));
      });
    });
    return out;
  };
  var saveTheme = function (name, base, b, over, of) {
    var id = over || 'ts' + Date.now().toString(36), css = ['light', 'dark'].map(function (md) { return themeCss(b, pageScope(id, md), md); }).join('\n');
    var list = savedThemes(), at = list.map(function (t) { return t.id; }).indexOf(over), was = at >= 0 ? list[at] : null;
    var entry = { id: id, v: THEME_V, name: name, base: base || '', brief: b, css: css, at: (was && was.at) || new Date().toISOString(), changed: new Date().toISOString() };
    if ((was && was.from) || madeFrom) entry.from = (was && was.from) || madeFrom;   // the theme it was started from, said beside its name: it follows nothing of that theme
    if (was ? was.fromKey != null : madeKey != null) entry.fromKey = was ? was.fromKey : madeKey;   // so the menu lists it under that theme, whatever it is called by then
    if (of != null) { entry.of = of; entry.sets = { light: declsIn(themeCss(b, 'x', 'light')), dark: declsIn(themeCss(b, 'x', 'dark')) }; delete entry.from; delete entry.fromKey; if (!Object.keys(entry.sets.light).length && !Object.keys(entry.sets.dark).length) return ''; }
    var sets = setsMoved(briefOf(was), b), kept = sets.length ? { items: sets.slice(0, ITEMS_MAX), total: sets.length } : {}, plain = function (x) { return JSON.stringify(Object.assign({}, x, { name: '' })); }, news = [];
    if (was && was.name !== name) news.push(happened('renamed', { from: was.name }));
    if (!was) news.push(happened(of != null ? null : 'added', kept)); else if (sets.length || plain(briefOf(was)) !== plain(b)) news.push(happened(null, kept));
    entry.log = (was ? logOf(was) : []).concat(news).slice(-LOG_MAX);
    if (was) list[at] = entry; else list.push(entry);   // edited: in its own place in the list
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { return null; }
    if (of == null) persist(entry, was);
    paintSaved(); listSaved(); useTheme(id);
    return id;
  };

  // What the Themes page does with the themes made here (36-b-themes-page.js): reads them, starts one, edits, renames,
  // deletes and puts back a deleted one, each through this script's own ways, so a theme is kept one way.
  CC.themes = {
    starts: OFFERED.map(function (x) { return { key: x[0], label: x[1], icon: x[2] }; }),
    saved: savedThemes, use: useTheme,
    make: function (kind, from) { open(from, kind); },
    like: function (t, from) { open(from, 'scratch', null, t); },
    edit: function (id, from) { var t = savedThemes().filter(function (x) { return x.id === id; })[0]; if (t) open(from, 'scratch', t); },
    rename: function (id, name) {
      var list = savedThemes(), t = list.filter(function (x) { return x.id === id; })[0]; if (!t) return;
      var was = Object.assign({}, t); t.name = name; if (t.brief) t.brief.name = name; t.changed = new Date().toISOString(); if (was.name !== name) withLog(t, [happened('renamed', { from: was.name })]);
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { return; }
      persist(t, was); listSaved(); if (document.documentElement.getAttribute('data-ts-theme') === id) themeParam(t);
    },
    // A theme the system has, changed here: opened with the changes it already has, or with none yet.
    change: function (t, from) { var had = savedThemes().filter(function (x) { return x.of === t.key; })[0]; open(from, 'scratch', had || { name: t.name, base: t.key, of: t.key }); },
    // One the code has caught up with: it goes with nothing said, the theme being the same without it.
    settle: function (id) { var on = document.documentElement.getAttribute('data-ts-theme') === id, t = savedThemes().filter(function (x) { return x.id === id; })[0]; if (!t) return; if (on) { deleteTheme(id); letGo(t); return listSaved(); } try { localStorage.setItem(SAVED_KEY, JSON.stringify(savedThemes().filter(function (x) { return x.id !== id; }))); } catch (e) { return; } letGo(t); paintSaved(); listSaved(); },
    sheets: EDITOR.sheets || {},
    // What one of them asks of the system's own files (own-offer.mjs): the theme it is, or starts from, and what it sets in
    // each mode, a size of one breakpoint under that breakpoint's name. linked: the tokens a person pointed at another.
    asks: function (t) {
      var tk = (t.brief || {}).tokens || {}, sets = setsOf(String(t.css || '').replace(/[^{}]+\{[^{}]*\}/g, function (r) { return SIZE_AXIS && r.split('{')[0].indexOf('[' + SIZE_AXIS.attr) >= 0 ? '' : r; }));
      var out = { name: t.name, changes: { light: sets.light }, linked: { light: [] } }; if (t.of != null) out.key = t.of; else out.from = t.base || '';
      if (COLOUR_AXIS) { out.changes.dark = sets.dark; out.linked.dark = []; }
      Object.keys(out.linked).forEach(function (md) { out.linked[md] = Object.keys(tk.alias || {}).filter(function (k) { return linkIn(tk.alias[k], md); }); });
      Object.keys(tk.bp || {}).forEach(function (v) { Object.keys(tk.bp[v]).forEach(function (bp) { if (bp && SIZE_AXIS && SIZE_AXIS.values.some(function (x) { return String(x.label).toLowerCase() === bp.toLowerCase(); })) (out.changes[bp] = out.changes[bp] || {})[v] = tk.bp[v][bp]; }); });
      return out;
    },
    remove: function (id) { deleteTheme(id); },
    // What happened to the themes made or changed here, those gone included, each as Activity lists it.
    log: function () {
      return goneLogs().concat(savedThemes()).reduce(function (o, t) { return o.concat(logOf(t).map(function (e) { return Object.assign({}, e, { source: 'themes', kind: 'theme', made: t.id, name: t.name, base: t.base || '' }, t.of != null ? { of: t.of, key: t.of } : {}); })); }, []);
    },
    putBack: function (t, at) {
      keepGone(goneLogs().filter(function (x) { return x.id !== t.id; }));   // undone: it was never gone
      var list = savedThemes(); list.splice(at, 0, t);
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); localStorage.setItem(GONE_KEY, JSON.stringify(gone().filter(function (x) { return x !== t.id; }))); } catch (e) { return; }
      folder(false).then(function (h) { if (h) return writeTo(h, t); }).catch(function () { /* its file is written the next time it is saved */ });
      paintSaved(); listSaved();
    }
  };  if (CC.fileTokens && CC.fileTokens.sent) CC.fileTokens.sent.catch(function () { return null; }).then(function (x) {
    var go = function () { arrived = x || { name: 'Figma', text: '' }; open(null, 'figma'); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
  });

  document.dispatchEvent(new CustomEvent('cc-themes'));
})();
