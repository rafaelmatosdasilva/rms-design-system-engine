// The theme editor: the control center's editor for new themes of the system. Create new theme… in the Theme choice (or a
// button beside it, for a system with no brands) opens a panel: the form on the left (from scratch today; from a Figma
// file, a file of tokens or pictures next), a Showroom screen on the right that takes the theme live while it is set,
// and a component clicked in it shows its own tokens to change. A theme is kept in this browser and as a file in the
// person's themes folder (controlCenter.themes: <folder>/<system>/), which the next build puts into the page; the team's
// themes store adds the ones others made. It changes no code: a theme is tokens over the system, never the system.
// Its own script, after the page's (which it builds on: window.CC); its themes are in #cc-theme-editor-data.
(function () {
  var CC = window.CC; if (!CC || !CC.themeBar) return;
  // A token's link to one of the system's colours, as a theme keeps it: one name for every mode (as themes saved it
  // before), or one per mode, so Light and Dark are pointed apart (the owner's, 17 November 2026).
  function linkIn(a, mode) { return typeof a === 'string' ? a : a ? a[mode === 'dark' ? 'dark' : 'light'] : undefined; }
  function linkSet(a, mode, to) { if (!mode) return to; var both = typeof a === 'string' ? { light: a, dark: a } : Object.assign({}, a || {}); both[mode] = to; return both; }
  var DATA_EL = document.getElementById('cc-theme-editor-data'), EDITOR = (function () { try { return JSON.parse((DATA_EL && DATA_EL.textContent) || '{}') || {}; } catch (e) { return {}; } })();
  // What this browser keeps is kept per system: every control center opened from disk shares one storage, so a theme made
  // on one guide never shows on another's Theme list. (What the keys held before, for every system at once, is left as
  // it was and read by none.)
  var ICON = function (d) { return '<svg class="cc-ts-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var STARTS = [
    ['figma', 'From a Figma file', CC.icons && CC.icons.figma ? CC.icons.figma.replace(/class="[^"]*"/, 'class="cc-ts-icon"') : ICON('<path d="M6 2h4a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4Z"/>')],   // the guide's own Figma mark
    ['file', 'Upload tokens', ICON('<path d="M8 10V2.5M5 5.5l3-3 3 3"/><path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"/>')],
    ['scratch', 'From scratch', ICON('<path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z"/><path d="M9 4l3 3"/>')],
    ['references', 'From references', ICON('<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="6" cy="6.5" r="1.2"/><path d="M14 10.5l-3.5-3.5L4 13"/>')]
  ];
  var PLUS_ICON = '<svg class="cc-ts-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
  // Create new theme… in the Theme choice, last, under a line: one row, no unfolding, that closes the list and opens the
  // side panel, start(trigger) (the owner's, 7 December 2026). With the editor off (Coming soon) the panel says what is
  // coming; themes live in the Theme choice only, not in the menu.
  function newThemeOption(select) { var nw = document.createElement('option'); nw.value = '__ts-new'; nw.textContent = EDITOR.enabled === true ? 'Create new theme…' : 'Manage themes'; nw.setAttribute('data-ts', ''); select.appendChild(nw); }
  function newThemeList(choice, start) {
    var esc = CC.esc, list = choice.select.parentElement.querySelector('.cc-select-list'); if (!list) return;
    var o = list.querySelector('.cc-dd-option[data-v="__ts-new"]');
    if (o && !o.classList.contains('cc-ts-new-row')) { o.classList.add('cc-ts-new-row'); var pg = EDITOR.enabled !== true && document.querySelector('#cc-nav a[href="#themes"] svg, .cc-sidebar a[href="#themes"] svg'); o.innerHTML = (pg ? pg.outerHTML : PLUS_ICON) + '<span>' + esc(o.textContent) + '</span>'; if (!(o.previousElementSibling && o.previousElementSibling.classList.contains('cc-ts-sep'))) o.insertAdjacentHTML('beforebegin', '<div class="cc-ts-sep" role="separator"></div>'); }
    if (list._tsStarts) return; list._tsStarts = true;
    // Create new theme…, by the pointer or by Enter, closes the list and opens the panel.
    var trigOf = function () { return list.parentElement.querySelector('.cc-select-trigger'); };
    var shut = function () { list.hidden = true; var t = trigOf(); if (t) t.setAttribute('aria-expanded', 'false'); };
    var act = function (o) {
      if (!o) return false;
      if (o.dataset.v !== '__ts-new') return false;
      var t = trigOf(); shut(); start(t); return true;
    };
    ['mousedown', 'click'].forEach(function (type) { list.addEventListener(type, function (e) {
      var o = e.target.closest('.cc-dd-option'); if (!o || !/^__ts-/.test(o.dataset.v || '')) return;
      e.preventDefault(); e.stopPropagation();
      if (type === 'click') act(o);
    }, true); });
    list.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var o = list.querySelector('.cc-dd-option.is-active'); if (!o || !/^__ts-/.test(o.dataset.v || '')) return;
      e.preventDefault(); e.stopImmediatePropagation(); act(o);   // before the list's own Enter, which would choose it
    }, true);
  }
  if (EDITOR.enabled !== true) {   // Coming soon: on only where the page's data turns it on (the demo)
    var SOON = CC.brandChoice; if (!SOON) return;
    // Manage themes goes to the Themes page and never becomes the theme chosen (the owner's, 24 December 2026).
    var toThemes = function () { location.hash = '#themes'; };
    newThemeOption(SOON.select); SOON.refresh(); newThemeList(SOON, toThemes);
    var was = SOON.select.value;   // chosen by the native list (no script list): the choice before stays, the page opens
    SOON.select.addEventListener('change', function (e) { if (SOON.select.value !== '__ts-new') { was = SOON.select.value; return; } e.stopImmediatePropagation(); SOON.select.value = was; SOON.sync(); toThemes(SOON.select.parentElement.querySelector('.cc-select-trigger')); }, true);
    return;
  }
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

  // The system's own choices, to start from: its families, its radii, its primary and secondary colours.
  var WEB_FONTS = ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'DM Sans', 'Manrope', 'Work Sans', 'IBM Plex Sans', 'Source Sans 3', 'Space Grotesk', 'Nunito', 'Playfair Display', 'Merriweather', 'JetBrains Mono'];
  var firstFamily = function (css) { return String(css || '').split(',')[0].replace(/["']/g, '').trim(); };
  var families = (function () {
    var out = [], add = function (f) { f = firstFamily(f); if (f && !out.some(function (x) { return x.toLowerCase() === f.toLowerCase(); })) out.push(f); };
    if (T.typeFamily) add(T.typeFamily.value || T.typeFamily.css || T.typeFamily.family);
    (T.typography || []).forEach(function (t) { if (t.family) add(t.family.value || t.family.css); });
    WEB_FONTS.forEach(add);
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
  // The themes the file has (its extended collections: the brands the guide's Theme choice lists), each named with the
  // theme it extends; a theme others are built on is listed too, as one can start from it.
  var THEMES = (function () {
    var list = (CC.brands && CC.brands.list) || [], byKey = {};
    list.forEach(function (b) { byKey[b.key] = b; });
    return [['', 'Standard']].concat(list.map(function (b) { var up = b.parent && byKey[b.parent]; return [b.key, up ? up.name + ' · ' + b.name : b.name]; }));
  })();
  var PRIMARY = colourToken(/primary/i), SECONDARY = colourToken(/secondary/i);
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
    return v ? { v: v.var, hex: hexOf(v.values[0]) } : null;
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
  var BTN = radiusNamed(/button/i) || radiusNamed(/control/i) || radii[0] || null, CARD = radiusNamed(/card/i) || radiusNamed(/container|surface/i) || radii[radii.length - 1] || null;
  // The other surfaces' own corners: a bar, a panel, a sheet, a modal (the navigation bar, say), with a radius of their
  // own that follows no token. The card's roundness reaches them too, as the surfaces they are.
  var SURFACE_R = CARD ? VARS.filter(function (v) { return v.var && v.var !== CARD.v && /\/radius(\/|$)/i.test(v.figma) && !(v.aliases && v.aliases.some(Boolean)) && /(bar|panel|sheet|modal|dialog|drawer|navigation)/i.test(v.figma) && !/button|tab|badge|input|chip|toggle|switch|scroll|progress|loader|card/i.test(v.figma); }).map(function (v) { return v.var; }) : [];
  var start = {
    name: '', fontFamily: families[0] || '', primary: PRIMARY ? PRIMARY.hex : '#1c1c1e', secondary: SECONDARY ? SECONDARY.hex : '#6e6e73', appBg: APP_BG ? APP_BG.hex : '#ffffff', headerBg: HEADER_BG ? HEADER_BG.hex : '#ffffff',
    shadowColour: SHADOW_COLOURS[0] ? (hex6(SHADOW_COLOURS[0].values && SHADOW_COLOURS[0].values[0]) || '#000000') : '#000000',
    buttonRadius: BTN ? BTN.px : 8, cardRadius: CARD ? CARD.px : 16, borderWidth: BORDER ? BORDER.px : 1, shadowBlur: BLUR ? BLUR.px : 16, spacing: 100, shadows: shadowsOn
  };
  var asPx = function (v) { return v && typeof v === 'object' ? v.px : v; };   // a draft kept before the sliders held { token, px }
  var brief = Object.assign({}, start, draft.brief || {});
  brief.buttonRadius = asPx(brief.buttonRadius); brief.cardRadius = asPx(brief.cardRadius);
  var source = draft.source || 'scratch';
  var START_SAYS = { figma: 'Read the variables of another Figma file and match them to these tokens.', file: 'Bring tokens as JSON (DTCG or a theme), CSS variables, or a .zip of them.', scratch: 'Set the colours, the type, the corners and the spacing yourself.', references: 'Upload pictures (screens, moodboards) to build a theme from them.' };

  // The specimen: a screen of the system's own components, so every system has one to preview, Showroom or not. What it
  // places is planned by the build (specimen.mjs) and held to the guardrail every composition is (the catalog's check):
  // the page only draws it, each tile the component as its code renders it, never a drawing.
  var PLAN = EDITOR.specimen || null;
  var codeMarkups = function (c) {
    var r = (c.renders || []).map(function (x) { return x && x.markup; }).filter(Boolean);
    if (!r.length && c.markup) r = [c.markup].concat(c.markups || []);
    var seen = {}; return r.filter(function (m) { if (seen[m]) return false; seen[m] = 1; return true; });
  };
  var specText = (function () { var v = VARS.filter(function (x) { return x.var && /(text|content|foreground)[^/]*\/?(primary|default|main)?[^/]*colou?r?$/i.test(x.figma) && !/(button|disabled|inverse|on[A-Z]|link|placeholder)/i.test(x.figma) && hexOf(x.values && x.values[0]); }).sort(function (a, b) { return a.figma.length - b.figma.length; })[0]; return v ? v.var : null; })();
  var prettyName = function (n) { return String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_/]+/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }); };
  var stripIds = function (m) { return String(m).replace(/\s(id|for|aria-controls|aria-labelledby|aria-describedby)="[^"]*"/g, ''); };
  var specimen = function () {
    if (!PLAN || !(PLAN.sections || []).length) return null;
    var byName = {}; (CC.components || []).forEach(function (c) { byName[c.name] = c; });
    var marks = function (name) { var c = byName[name]; return c ? codeMarkups(c) : []; };
    var placed = [];
    // One grid, no headings: each component a tile, its name only on hover. A button shows the variants its code renders;
    // what reads in a row (navigation, tables, charts) and a text area take two columns; an overlay stays in its tile.
    var tile = function (name, list, cls) { if (!list.length) return ''; placed.push(name); return '<figure class="cc-spec-tile' + (cls ? ' ' + cls : '') + '" title="' + esc(prettyName(name)) + '">' + list.map(function (m) { return '<div class="cc-spec-stage">' + stripIds(m) + '</div>'; }).join('') + '</figure>'; };
    var body = '<div class="cc-spec-grid">' + (PLAN.sections || []).map(function (sec) {
      return sec.components.map(function (c) {
        var m = marks(c), wide = /^(navigation|data)$/.test(sec.key) || /text ?area/i.test(c);
        return sec.key === 'actions' ? tile(c, m.slice(0, 4), 'is-buttons') : tile(c, m.slice(0, 1), (sec.overlays || []).indexOf(c) >= 0 ? 'is-overlay' : wide ? 'is-wide' : '');
      }).join('');
    }).join('') + '</div>';
    if (!placed.length) return null;
    var colourVar = function (t) { return t && t.v ? 'var(' + t.v + ')' : null; };
    var swatch = function (label, v) { return v ? '<div class="cc-spec-sw"><span class="cc-spec-dot" style="background:' + v + '"></span><span>' + esc(label) + '</span></div>' : ''; };
    var lead = ((PLAN.sections[0] || {}).key === 'actions' ? PLAN.sections[0].components : []).slice(0, 2);
    var hero = '<section class="cc-spec-hero"><div class="cc-spec-hero-text"><p class="cc-spec-title">' + esc(CC.title || 'Your system') + '</p><div class="cc-spec-hero-acts">' + lead.map(function (x) { var m = marks(x); return m.length ? '<div class="cc-spec-stage">' + stripIds(m[0]) + '</div>' : ''; }).join('') + '</div></div>' +
      '<div class="cc-spec-hero-art" aria-hidden="true"><span class="cc-spec-blob is-a" style="background:' + (colourVar(PRIMARY) || 'currentColor') + '"></span><span class="cc-spec-blob is-b" style="background:' + (colourVar(SECONDARY) || 'currentColor') + '"></span><span class="cc-spec-glyph">Aa</span></div>' +
      '<div class="cc-spec-swatches">' + swatch('Primary', colourVar(PRIMARY)) + swatch('Secondary', colourVar(SECONDARY)) + swatch('Background', APP_BG ? 'var(' + APP_BG.v + ')' : null) +
      '<div class="cc-spec-sw"><span class="cc-spec-shape" style="border-radius:' + (BTN && BTN.v ? 'var(' + BTN.v + ')' : '8px') + '"></span><span>Button corner</span></div><div class="cc-spec-sw"><span class="cc-spec-shape" style="border-radius:' + (CARD && CARD.v ? 'var(' + CARD.v + ')' : '16px') + '"></span><span>Card corner</span></div></div></section>';
    return { key: 'cc-specimen', title: 'Specimen · every component', size: [1280, 900], flow: true, uses: placed,
      markup: '<div class="cc-spec" style="' + (PRIMARY && PRIMARY.v ? '--spec-accent:var(' + PRIMARY.v + ');' : '') + (SECONDARY && SECONDARY.v ? '--spec-accent-2:var(' + SECONDARY.v + ');' : '') + (CARD && CARD.v ? '--spec-r:var(' + CARD.v + ');' : '') + (APP_BG ? 'background:var(' + APP_BG.v + ');' : '') + (specText ? 'color:var(' + specText + ');' : '') + (T.typeFamily && T.typeFamily.var ? 'font-family:var(' + T.typeFamily.var + '), inherit;' : '') + '">' + hero + body + '</div>' };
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
  var BY = {}, BYVAR = {}; VARS.forEach(function (v) { BY[v.figma] = v; if (v.var) BYVAR[v.var] = v; });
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
  // The component an element of a screen belongs to: the nearest one whose class names it (card-primary, has-card-primary…).
  // A class names its component with what is around the name taken off (has-, is-, data-; -wrapper, -container…):
  // data-table-wrapper is the table's.
  var compKey = function (c) { var a = String(c).replace(/^(has|is)-/, '').replace(/-(wrapper|container|styles|root|wrap)$/, ''), k = normN(a); if (COMP_TOK[k]) return k; var b = normN(a.replace(/^(data|ds|ui|app|c)-/, '')); return COMP_TOK[b] ? b : k; };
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
  var modeIndex = function (mode) { var i = MODES.map(function (x) { return String(x).toLowerCase(); }).indexOf(mode); return i < 0 ? (mode === 'dark' ? Math.min(1, MODES.length - 1) : 0) : i; };
  var COLOUR_AXIS = (CC.axes || []).filter(function (a) { return a.colour && a.attr; })[0] || null;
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
  };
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
    var rootL = rootOf(tok.v, 'light'), n = toLch(hex), cL = toLch(shown(rootL, 'light')), d = toLch(shown(rootOf(tok.v, mode), mode));   // no ramp to go by: the system's own dark lightness
    return fromLch(d.l, d.c * (n.c / Math.max(cL.c, 0.001)), n.h);
  };
  var recolour = function (tok, hex, mode, out, not, darkHex) {
    var root = rootOf(tok.v, mode); if (!root) return [];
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
  var themeCss = function (b, scope, mode) {
    var set = {}, prim = [], m = modeIndex(mode);
    if (PRIMARY && b.primary && (b.primary !== (live.primary || PRIMARY.hex) || (mode !== 'light' && (b.dark || {}).primary))) prim = recolour(PRIMARY, b.primary, mode, set, null, (b.dark || {}).primary);
    if (SECONDARY && b.secondary && (b.secondary !== (live.secondary || SECONDARY.hex) || (mode !== 'light' && (b.dark || {}).secondary))) recolour(SECONDARY, b.secondary, mode, set, prim, (b.dark || {}).secondary);
    // The neutrals from the primary: each step of the system's neutral ramp at its own lightness, in the primary's hue.
    // A ramp the brand already tints keeps its tint, as strong next to the new colour as it was next to the old one; a
    // pure grey takes a faint tint, strongest mid-ramp, none at white or black.
    if (REF && PRIMARY && b.primary && b.primary !== (live.primary || PRIMARY.hex)) {
      var pr = rootOf(PRIMARY.v, mode), p0 = pr && toLch(shown(pr, mode)), pn = toLch(inMode(PRIMARY, b.primary, mode));
      REF.steps.forEach(function (st) {
        var was = shown(st.v, mode); if (!was || set[st.v.var]) return;
        var c = toLch(was), mid = Math.max(0, 1 - Math.abs(c.l - 0.55) / 0.45);
        var chroma = c.c > 0.004 && p0 && p0.c > 0.01 ? c.c * (pn.c / p0.c) : pn.c * 0.06 * mid;
        set[st.v.var] = withAlpha(fromLch(c.l, Math.min(chroma, 0.04), pn.h), alphaOf(was));
      });
    }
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
    var changed = {}; VARS.forEach(function (v) { if (set[v.var]) changed[v.figma] = 1; });
    var lines = [], grew = true;
    // One the brand shown writes its own way (a mix of the primary, its own colour) keeps the brand's: declared again
    // here it would lose it.
    var brandOwn = function (v) { return (MIXED[mode] || {})[v.var] || ((LIVE[mode] || {})[v.var] && hexOf(v.values && v.values[m]) && LIVE[mode][v.var] !== hexOf(v.values[m])); };
    while (grew) { grew = false; VARS.forEach(function (v) { var to = v.aliases && v.aliases[m]; if (to && changed[to] && !changed[v.figma] && BY[to] && BY[to].var && !brandOwn(v)) { changed[v.figma] = 1; lines.push(v.var + ': var(' + BY[to].var + ')'); grew = true; } }); }
    SHADOW_ALL.forEach(function (v) { set[v] = b.shadows ? 'true' : 'false'; });   // every switch, whatever the default
    applyTok();   // a component's own change wins over the theme's wider ones (its shadow on, say)
    var decl = Object.keys(set).map(function (k) { return k + ': ' + set[k]; }).concat(lines);
    // A text style's token at a breakpoint: declared where the screen is at that breakpoint (its mode's attribute, on
    // the screen or inside it), so each breakpoint keeps its own size.
    var BP_AXIS = (CC.axes || []).filter(function (a) { return !a.colour && a.attr && (a.values || []).some(function (x) { return /^(desktop|laptop|tablet|phone|mobile)$/i.test(x.label); }); })[0] || null;
    Object.keys(tk.bp || {}).forEach(function (v) {
      Object.keys(tk.bp[v]).forEach(function (bp) {
        var val = tk.bp[v][bp], av = bp && BP_AXIS && (BP_AXIS.values || []).filter(function (x) { return String(x.label).toLowerCase() === bp.toLowerCase(); })[0];
        if (!bp || !av) { extra += '\n' + scope + ' { ' + v + ': ' + val + '; }'; return; }
        extra += '\n' + scope + '[' + BP_AXIS.attr + '="' + av.value + '"], ' + scope + ' [' + BP_AXIS.attr + '="' + av.value + '"] { ' + v + ': ' + val + '; }';
      });
    });
    // Only the system's own tokens, never a rule of the editor's: everything a theme says is a token's value.
    return scope + ' { ' + decl.join('; ') + (decl.length ? ';' : '') + ' }' + extra;
  };

  // The controls, in the page's own rows (a name on the left, its control on the right).
  // under: what goes below the row's label and field, across its whole width (the spacing's list of tokens).
  var row = function (label, id, control, hint, under) { return '<div class="pg-ctl' + (under ? ' cc-ts-has-under' : '') + '"><label class="cc-mode-label" for="' + id + '">' + esc(label) + '</label><div class="cc-ts-field">' + control + (hint ? '<p class="cc-ts-hint">' + esc(hint) + '</p>' : '') + '<p class="cc-ts-error" id="' + id + '-error" hidden></p></div>' + (under || '') + '</div>'; };
  // On or off: the playground's own switch (pg-switch), so a switch reads the same everywhere on the page.
  var toggle = function (attrs, on) { return '<button type="button" class="pg-switch" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"' + attrs + '></button>'; };
  var seg = function (name, opts, on) { return '<div class="cc-switch cc-switch--default cc-ts-seg" role="group" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(o[0]) === String(on)) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; };
  // A choice: the guide's own dropdown (as its Theme choice), drawn over a select that keeps the value.
  var select = function (id, opts, on, label) { return '<span class="cc-hidden-text" id="' + id + '-label">' + esc(label) + '</span><span class="cc-dd cc-ts-dd"><select id="' + id + '" class="cc-input cc-select-native" tabindex="-1" aria-hidden="true">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(on) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></span>'; };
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
      (dark ? '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-auto="' + esc(id) + '" title="Back to automatic" aria-label="Back to the automatic dark colour"' + (hand ? '' : ' hidden') + '>' + RESET + '</button>' : '') +
      '<span class="cc-ts-mode-tag">' + esc(mode) + '</span></label>';
  };
  // A colour in light and in dark: dark is worked out from light, and can be set by hand (emptied, it is worked out again).
  var colour = function (id, v, d) { return '<div class="cc-ts-pair">' + colourField(id, v, 'Light') + (COLOUR_AXIS ? colourField(id + '-d', d || '', 'Dark') : '') + '</div>'; };
  var rampHTML = function (r, label) { return '<div class="cc-ts-ramp" role="img" aria-label="' + esc(label) + '"><span class="cc-ts-ramp-label">' + esc(label) + '</span>' + r.map(function (x) { return '<span class="cc-ts-step' + (x.key ? ' is-key' : '') + '" style="background:' + x.hex + '" title="' + esc(x.step + ' · ' + x.hex) + '"></span>'; }).join('') + '</div>'; };
  // A radius: a slider from square to round, its size beside it, the system's own sizes marked under it.
  var slider = function (id, v, label, max, step, unit, min) {
    max = max || 40; step = step || 1; unit = unit || 'px'; min = min || 0;
    if (unit === 'px') v = Math.round(+v || 0);   // whole pixels, as every px field is
    var marks = (max === 40 && /-r$/.test(id) ? radii : []).filter(function (r) { return r.px <= max; }).map(function (r) { return '<option value="' + r.px + '" label="' + esc(r.px + 'px') + '"></option>'; }).join('');
    return '<span class="cc-ts-range"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(v) + '" list="' + id + '-marks" aria-label="' + esc(label) + '"><label class="cc-ts-num cc-input"><input type="number" class="cc-ts-hex" id="' + id + '-num" min="0" max="999" step="' + step + '" value="' + esc(v) + '" aria-label="' + esc(label) + ' in ' + unit + '"><span class="cc-ts-mode-tag" aria-hidden="true">' + unit + '</span></label><button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-undo="' + id + '" title="Back to where it started" aria-label="' + esc(label) + ' back to where it started" hidden>' + RESET + '</button></span><datalist id="' + id + '-marks">' + marks + '</datalist>';
  };

  var body = function () {
    var famIdx = families.map(function (f) { return f.toLowerCase(); }).indexOf(String(brief.fontFamily || '').toLowerCase()), famKnown = famIdx >= 0; if (famKnown) brief.fontFamily = families[famIdx];
    var screens = previewScreens();
    var screenKey = (screens.filter(function (s) { return s.key === draft.screen; })[0] || screens[0] || {}).key;
    var form = '<div class="cc-ts">' +
      '<div class="pg-inspect cc-token-card" data-pane="figma"' + (source === 'figma' ? '' : ' hidden') + '><div class="pg-controls">' +
        row('Name', 'ts-fig-name', '<input type="text" class="cc-input" id="ts-fig-name" value="' + esc(draft.name || '') + '" placeholder="Ocean">') +
        row('Figma link', 'ts-url', '<input type="url" class="cc-input" id="ts-url" value="' + esc(draft.url || '') + '" placeholder="https://www.figma.com/design/…">', 'Its variables are read and matched to this system\'s tokens.') +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="file"' + (source === 'file' ? '' : ' hidden') + '><div class="pg-controls">' +
        row('Name', 'ts-file-name', '<input type="text" class="cc-input" id="ts-file-name" value="' + esc(draft.name || '') + '" placeholder="Ocean">') +
        row('File', 'ts-file', '<input type="file" class="cc-input" id="ts-file" accept=".json,.css,.zip,application/json,text/css,application/zip">', 'Tokens as JSON (DTCG or a theme), CSS variables, or a .zip of them.') +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="references"' + (source === 'references' ? '' : ' hidden') + '><div class="pg-controls">' +
        row('Name', 'ts-ref-name', '<input type="text" class="cc-input" id="ts-ref-name" value="' + esc(draft.name || '') + '" placeholder="Ocean">') +
        row('Pictures', 'ts-refs', '<input type="file" class="cc-input" id="ts-refs" accept="image/*" multiple>', 'Screens, moodboards or brand pictures. Reading them into a theme comes next.') +
      '</div></div>' +
      '<div class="pg-inspect cc-token-card cc-ts-pick" data-pane="scratch"' + (source === 'scratch' ? '' : ' hidden') + '></div>' +
      '<div class="pg-inspect cc-token-card" data-pane="scratch"' + (source === 'scratch' ? '' : ' hidden') + '><div class="pg-inspect-head cc-ts-pick-head"><span>Base customization</span></div><div class="pg-controls">' +
        row('Name', 'ts-name', '<input type="text" class="cc-input" id="ts-name" value="' + esc(brief.name || (madeFrom ? '' : draft.name) || '') + '" placeholder="Ocean">') +
        row('Font family', 'ts-font', select('ts-font', families.slice().sort(function (x, y) { return x.localeCompare(y, 'en', { sensitivity: 'base' }); }).map(function (f) { return [f, f]; })   /* A to Z (the owner's, 16 November 2026), Other… after them all */.concat([['other', 'Other…']]), famKnown ? brief.fontFamily : 'other', 'Font family') +
          '<input type="text" class="cc-input" id="ts-font-other" value="' + esc(famKnown ? '' : brief.fontFamily) + '" placeholder="Family name"' + (famKnown ? ' hidden' : '') + '>') +
        row('Primary colour', 'ts-primary', colour('ts-primary', brief.primary, (brief.dark || {}).primary)) +
        row('Secondary colour', 'ts-secondary', colour('ts-secondary', brief.secondary, (brief.dark || {}).secondary)) +
        (APP_BG ? row('App background', 'ts-bg', colour('ts-bg', brief.appBg, (brief.dark || {}).appBg)) : '') +
        (HEADER_BG ? row('Header background', 'ts-hbg', colour('ts-hbg', brief.headerBg || start.headerBg, (brief.dark || {}).headerBg)) : '') +
        STOPS.map(function (st) { return row(st.label, st.id, colour(st.id, (brief.grad || {})[st.v] || st.hex, ((brief.dark || {}).grad || {})[st.v])); }).join('') +
        row('Button roundness', 'ts-btn-r', slider('ts-btn-r', brief.buttonRadius, 'Button roundness')) +
        row('Card roundness', 'ts-card-r', slider('ts-card-r', brief.cardRadius, 'Card roundness')) +
        (SPACES.length ? row('Spacing', 'ts-space', slider('ts-space', brief.spacing || 100, 'Spacing', 200, 5, '%', 50), null, '<details class="cc-ts-affects" id="ts-space-affects"><summary></summary><ul class="cc-ts-affects-list"></ul></details>') : '') +
        (BORDER ? row('Border thickness', 'ts-border', slider('ts-border', brief.borderWidth, 'Border thickness', 8, 1)) : '') +
        '<div class="pg-ctl"><span class="cc-mode-label" id="ts-shadows-label">Shadows</span><div class="cc-ts-field">' + toggle(' data-sw="shadows" aria-labelledby="ts-shadows-label"', brief.shadows !== false) + '</div></div>' +
        (BLUR ? row('Shadow blur', 'ts-blur', slider('ts-blur', brief.shadowBlur, 'Shadow blur', 40, 1)) : '') +
        (SHADOW_COLOURS.length ? row('Shadow colour', 'ts-shc', colour('ts-shc', brief.shadowColour || start.shadowColour, (brief.dark || {}).shadowColour)) : '') +
      '</div></div>' +
      '<p class="cc-info cc-ts-done" role="status" hidden></p>' +
    '</div>';
    var preview = screens.length ? '<div class="cc-ts-preview pg-inspect cc-token-card"><div class="pg-inspect-head cc-ts-preview-head"><span>Preview</span>' +
        (screens.length > 1 ? select('ts-screen', screens.map(function (s) { return [s.key, s.title || s.key]; }), screenKey, 'Screen') : screens[0].key === 'cc-row' ? '' : '<span>' + esc(screens[0].title || screens[0].key) + '</span>') +
        '<label class="cc-ts-num cc-input cc-ts-zoom"><input type="number" class="cc-ts-hex" id="ts-zoom" min="10" max="400" step="1" data-by="10" value="100" aria-label="Zoom in percent"><span class="cc-ts-mode-tag" aria-hidden="true">%</span></label><button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-zoom="reset" title="Back to fit" aria-label="Zoom back to fit" hidden>' + RESET + '</button>' +
        (COLOUR_AXIS ? seg('mode', [['light', 'Light'], ['dark', 'Dark']], 'light') : '') + (document.fullscreenEnabled ? CC.sysButton('button', '', ' data-ts-full aria-pressed="false" aria-label="Full screen" title="Full screen"', 'cc-ts-full', null, FULL_ICON) : '') + '</div><div class="cc-ts-stage"><div class="cc-ts-screen" data-screen="' + esc(screenKey) + '"></div></div></div>' : '';
    return '<div class="cc-ts-split">' + form + preview + '</div>';
  };

  // Creating a theme starts with where it comes from: the four starts, each a card, in the panel.
  var choose = function (from) {
    var panel = CC.openPanel({ id: 'cc-theme-panel', purpose: 'Theme', title: 'Create new theme', crumbs: ['Theme'], from: from,
      body: '<div class="cc-ts-starts">' + STARTS.map(function (x) { return '<button type="button" class="cc-card cc-card--own cc-ts-start-card" data-start="' + x[0] + '">' + x[2] + '<span class="cc-ts-start-name">' + esc(x[1]) + '</span><span class="cc-ts-start-says">' + esc(START_SAYS[x[0]] || '') + '</span></button>'; }).join('') + '</div>' });
    var b = panel.el.querySelector('.cc-ts-starts');
    b.addEventListener('click', function (e) { var c = e.target.closest('[data-start]'); if (c) open(from, c.getAttribute('data-start')); });
    var first = b.querySelector('[data-start]'); if (first) first.focus({ preventScroll: true });
  };
  var editing = null;   // the saved theme being edited, else null (a new one)
  var madeFrom = null;   // the name of the theme a new one was started from, kept with it
  // like: a theme to start a new one from ({ base, brief }, what it is over and what it sets); its name is left to be given.
  var open = function (from, kind, theme, like) {
    editing = theme || null;
    var tokOver = { light: {}, dark: {}, all: {}, text: {}, bp: {}, detached: {}, alias: {} }, picked = null;
    if (theme) { source = 'scratch'; brief = Object.assign({}, start, theme.brief || {}, { name: theme.name }); baseTheme = theme.base || ''; }
    else {
      if (kind) source = kind;
      brief = Object.assign({}, start, like ? JSON.parse(JSON.stringify(like.brief || {})) : draft.brief || {}, like ? { name: '' } : {}); brief.buttonRadius = asPx(brief.buttonRadius); brief.cardRadius = asPx(brief.cardRadius);
      if (like) source = 'scratch';
      baseTheme = like ? like.base || '' : document.documentElement.getAttribute('data-brand') || '';
      madeFrom = like ? like.name || null : null;
    }
    var panel = CC.openPanel({ id: 'cc-theme-panel', purpose: theme ? 'Edit theme' : 'New theme', title: theme ? theme.name : madeFrom ? 'From ' + madeFrom : startName(source), crumbs: theme ? ['Theme', 'Edit theme'] : ['Theme', 'New theme'], body: body(), from: from });
    var root = panel.el.querySelector('.cc-ts-split'), $ = function (id) { return root.querySelector('#' + id); };
    dropdowns(root); steppers(root);
    var phead = panel.el.querySelector('.cc-panel-head');
    if (phead && !phead.querySelector('.cc-ts-actions')) phead.insertAdjacentHTML('beforeend', '<div class="cc-ts-actions"><button type="button" class="cc-ts-reset" data-ts="reset" disabled>Reset changes</button>' + CC.sysButton('button', 'Cancel', ' data-ts="cancel"') + CC.sysButton('button', editing ? 'Save changes' : 'Create theme', ' data-ts="create" data-tone="primary"' + (editing ? ' disabled' : '')) + '</div>');
    // Reset changes: the editor as it opened (a new theme from the system's own values, a saved one as it was saved),
    // every setting and every token changed since put back.
    phead.querySelector('.cc-ts-actions').onclick = function (e) {
      var a = e.target.closest('[data-ts]'); if (!a) return;
      var what = a.getAttribute('data-ts');
      if (what === 'cancel') return panel.close();
      if (what === 'reset') { confirmReset(a, function () { if (!editing) { draft.brief = null; draft.base = null; keep(); } var st = document.getElementById('cc-ts-theme'); if (st) st.textContent = ''; open(from, source, editing, like); }); return; }
      create();
    };
    var err = function (id, text) { var e = $(id + '-error'); if (!e) return; e.textContent = text || ''; e.hidden = !text; var f = $(id); if (f) { if (text) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid'); } };
    var swVal = function (name) { var b = root.querySelector('[data-sw="' + name + '"]'); return b ? (b.getAttribute('aria-checked') === 'true' ? 'true' : 'false') : null; };
    var segVal = function (name) { var b = root.querySelector('[data-seg="' + name + '"] [aria-pressed="true"]'); return b ? b.getAttribute('data-v') : null; };

    // The preview's box, and the page's own style for the theme (kept empty: the theme goes in the preview's frame).
    var box = root.querySelector('.cc-ts-screen'), drawn = null, style = document.getElementById('cc-ts-theme');
    if (!style) { style = document.createElement('style'); style.id = 'cc-ts-theme'; document.head.appendChild(style); }
    var mode = 'light';
    // The preview: one Showroom screen in a frame of its own, made of the page's own styles, with the page's brand and
    // the mode chosen on its own <html>, so it reads in light or in dark exactly as the Showroom draws it then (inside
    // the guide's page, a screen would take the page's mode for the brand's colours); the theme's CSS is in it alone.
    var frame = null, fdoc = null, screenEl = null, tstyle = null, size = [1280, 800], zoom = 1, lastFit = 1;   // zoom: times what fits
    var setMode = function (md) {
      if (!fdoc) return;
      var html = fdoc.documentElement, v = axisValue(md);
      if (COLOUR_AXIS && v != null) html.setAttribute(COLOUR_AXIS.attr, v);
      html.setAttribute('data-cc-scheme', md); html.style.colorScheme = md;
    };
    var fit = function () {
      var phd = panel.el.querySelector('.cc-panel-head'); if (phd) root.style.setProperty('--ts-head', phd.offsetHeight + 'px');   // where the cards' heads stay
      var stage = box && box.parentNode; if (!frame || !stage || !stage.clientWidth) return;
      var cs = getComputedStyle(stage), w = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var sc = box.closest('.cc-tk-detail'), pvEl = box.closest('.cc-ts-preview'), headEl = pvEl && pvEl.querySelector('.cc-ts-preview-head');
      var top = parseFloat(getComputedStyle(root).getPropertyValue('--ts-top')) || 0;
      var oneScroll = getComputedStyle(root.querySelector('.cc-ts')).overflowY === 'auto';   // side by side: the split is the room
      var full = pvEl && document.fullscreenElement === pvEl;   // full screen: the whole screen is the room
      var h = full ? pvEl.clientHeight - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) : oneScroll ? root.clientHeight - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 8 :
        sc ? sc.clientHeight - top - (headEl ? headEl.offsetHeight : 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 8 : Infinity;
      // Fluid: the screen laid out in all the room there is (its own width at least, scaled down to fit when the room
      // is narrower), so it fills the stage's width and the panel's height.
      // Zoom (the bar's − and +) scales what fits: in, the screens keep their own size and the stage scrolls; out, they
      // are laid out in the room there is, as at fit.
      var kFit = Math.max(0.2, Math.min(1, w / size[0])), k = Math.max(0.1, kFit * zoom), roomH = h > 160 ? h : size[1] * kFit;
      var lw = Math.max(zoom > 1 ? size[0] : 0, Math.round(w / k)), lh = Math.max(zoom > 1 ? size[1] : 0, Math.round(roomH / k));
      // Zoom is the page's own number field (− the value % reset +), its value the scale the screens are drawn at.
      lastFit = kFit;
      var zv = $('ts-zoom'); if (zv && document.activeElement !== zv) zv.value = Math.round(k * 100);
      var zr = root.querySelector('[data-zoom="reset"]'); if (zr) zr.hidden = zoom === 1;
      frame.style.width = lw + 'px'; frame.style.height = lh + 'px'; frame.style.transform = 'scale(' + k + ')';
      // Every screen scrolls in its frame: the specimen as long as it runs, a Showroom screen at its own height at least.
      if (screenEl) { screenEl.style.width = lw + 'px'; screenEl.style.minHeight = lh + 'px'; screenEl.style.height = screenEl._flow ? 'auto' : Math.max(lh, size[1]) + 'px'; }
      box.style.width = Math.floor(lw * k) + 'px'; box.style.height = Math.floor(lh * k) + 'px'; box.style.marginInline = 'auto';
      // Zoomed in, the stage keeps the size it has at fit and scrolls: the zoom is the preview's alone, and never grows the
      // panel around it, whose own scroll it would take over.
      var bs = getComputedStyle(stage).boxSizing === 'border-box' ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0;
      stage.style.height = zoom > 1 ? Math.floor(Math.round(roomH / kFit) * kFit) + bs + 'px' : '';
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
      zoom = 1; fit();
      if (d === 'reset' || d === 'fit') { var stg = root.querySelector('.cc-ts-stage'); if (stg) stg.scrollTo(0, 0); }
    });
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
    var draw = function (key) {
      if (!box) return;
      var s = previewScreens().filter(function (x) { return x.key === key; })[0]; if (!s) return;
      box.setAttribute('data-screen', key); size = [(s.size && s.size[0]) || 1280, (s.size && s.size[1]) || 800];
      box.innerHTML = ''; frame = document.createElement('iframe'); frame.className = 'cc-ts-frame'; frame.style.visibility = 'hidden'; /* shown once the theme is on it, never the brand under it first */ frame.title = 'Preview: ' + (s.title || s.key); frame.tabIndex = -1; box.appendChild(frame);
      fdoc = frame.contentDocument; fdoc.open(); fdoc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); fdoc.close();
      Array.prototype.forEach.call(document.documentElement.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style') fdoc.documentElement.setAttribute(a.name, a.value); });
      if (baseTheme) fdoc.documentElement.setAttribute('data-brand', baseTheme); else fdoc.documentElement.removeAttribute('data-brand');
      fdoc.documentElement.removeAttribute('data-ts-theme');   // the theme being made starts from its base, never from a saved theme applied to the page
      Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { if (n.id !== 'cc-ts-theme') fdoc.head.appendChild(fdoc.importNode(n, true)); });
      tstyle = fdoc.createElement('style'); fdoc.head.appendChild(tstyle);
      fdoc.body.style.margin = '0'; fdoc.body.style.background = 'transparent';
      screenEl = fdoc.createElement('div'); screenEl.id = 'ts-screen'; screenEl.className = 'cc-showroom cc-showroom-screen'; screenEl.setAttribute('aria-hidden', 'true');
      screenEl.style.cssText = 'position: relative; width: ' + size[0] + 'px; height: ' + size[1] + 'px;';
      screenEl._flow = !!s.flow;   // the specimen runs as long as the system has components: the frame scrolls it
      screenEl.innerHTML = s.markup;
      // The screen's own other modes (its breakpoint, its language), as the Showroom sets them.
      var named = Object.keys(s.modes || {}).map(function (k) { return String(s.modes[k]).toLowerCase(); });
      (CC.axes || []).forEach(function (a) { if (a.colour || !a.attr) return; var v = (a.values || []).filter(function (x) { return named.indexOf(String(x.label).toLowerCase()) >= 0; })[0]; if (v && v.value) screenEl.setAttribute(a.attr, v.value); });
      fdoc.body.appendChild(screenEl);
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
      fdoc.addEventListener('mouseover', function (e) { if (testing()) return; var n = nextPick(e.target); if (hovered) hovered.classList.remove('ts-hover'); hovered = !n ? null : n.node || n.el; if (hovered) hovered.classList.add('ts-hover'); boxes('hover', hovered && !hovered.classList.contains('ts-picked') && !hovered.classList.contains('ts-picked-part') ? [hovered] : []); tagOn('ts-hover-label', hovered, n ? nameOf(n) + (n.part ? ' › ' + n.part : '') : ''); }, true);
      // Scrolled (the screen in its frame, or the stage around it): the labels move with what they name.
      fdoc.defaultView.addEventListener('scroll', function () { placeLabel(); }, { passive: true });
      if (box.parentNode && !box.parentNode._tagScroll) { box.parentNode._tagScroll = true; box.parentNode.addEventListener('scroll', function () { placeLabel(); }, { passive: true }); }
      tagOn('ts-hover-label', null, '');
      fdoc.addEventListener('mouseleave', function () { if (hovered) hovered.classList.remove('ts-hover'); hovered = null; boxes('hover', []); tagOn('ts-hover-label', null, ''); }, true);
      // Panning: the space bar held (never while typing in the form) or the middle button, and a drag moves the stage;
      // a drag never picks.
      var pan = null, panned = false, stageEl = box.parentNode;
      var spaceOn = function () { return !!window._tsSpace && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)); };
      fdoc.addEventListener('mousedown', function (e) { if (!(spaceOn() || e.button === 1) || !stageEl) return; pan = { x: e.screenX, y: e.screenY, l: stageEl.scrollLeft, t: stageEl.scrollTop }; panned = false; screenEl.style.cursor = 'grabbing'; }, true);
      var move = function (e) { if (!pan) return; var dx = e.screenX - pan.x, dy = e.screenY - pan.y; if (Math.abs(dx) + Math.abs(dy) > 3) panned = true; stageEl.scrollLeft = pan.l - dx; stageEl.scrollTop = pan.t - dy; };
      var end = function () { if (pan) { pan = null; screenEl.style.cursor = ''; } };
      fdoc.addEventListener('mousemove', move, true); document.addEventListener('mousemove', move, true);
      fdoc.addEventListener('mouseup', end, true); document.addEventListener('mouseup', end, true);
      fdoc.addEventListener('keydown', function (e) { if (e.code === 'Space') window._tsSpace = true; }, true); fdoc.addEventListener('keyup', function (e) { if (e.code === 'Space') window._tsSpace = false; }, true);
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
    var tokKind = function (v) { var x = String((v.values || [])[0] == null ? '' : v.values[0]).trim(); return /^(true|false)$/i.test(x) ? 'bool' : hexOf(x) ? 'colour' : /^-?[\d.]+(px)?$/.test(x) ? 'size' : null; };
    var nowOf = function (v) { var raw = screenEl ? fdoc.defaultView.getComputedStyle(screenEl).getPropertyValue(v.var).trim() : ''; return raw || String((v.values || [])[modeIndex(mode)] || ''); };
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
    var specOf = function (sel) {
      sel = sel.replace(/:where\([^)]*\)/g, '');
      var ids = (sel.match(/#[\w-]+/g) || []).length;
      var cls = (sel.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)(?!is\(|not\(|where\(|has\()[\w-]+(\([^)]*\))?/g) || []).length;
      var els = (sel.replace(/\[[^\]]*\]|\([^)]*\)/g, '').match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) || []).length;
      return ids * 10000 + cls * 100 + els;
    };
    var DYN = /:(hover|focus|focus-visible|focus-within|active)\b/g;
    // Every rule of the preview that names a token, read once per screen: what draws with which token.
    var tokRules = function () {
      if (!fdoc._tokRules) {
        var all = [], walk = function (rs) { Array.prototype.forEach.call(rs || [], function (r) { if (r.cssRules && !r.selectorText) walk(r.cssRules); else if (r.selectorText && r.style) all.push(r); }); };
        Array.prototype.forEach.call(fdoc.styleSheets, function (sh) { try { walk(sh.cssRules); } catch (e) { /* another origin's sheet */ } });
        fdoc._tokRules = [];
        all.forEach(function (r, order) {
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
            var pe = /::?(before|after|placeholder|marker)\b/.exec(sel), dyn = DYN.test(sel); DYN.lastIndex = 0;
            return { s: sel.replace(/::?(before|after|placeholder|marker)\b/g, '').replace(DYN, '').trim() || '*', pe: pe ? pe[1] : '', dyn: dyn, spec: specOf(sel) };
          });
          fdoc._tokRules.push({ order: order, sels: sels, decls: decls });
        });
      }
      return fdoc._tokRules;
    };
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
      (screenEl.innerHTML.match(/var\((--[\w-]+)/g) || []).forEach(function (m) { used[m.slice(4)] = 1; });
      var todo = Object.keys(used);
      while (todo.length) { var v = todo.pop(); (defs[v] || []).forEach(function (w) { if (!used[w]) { used[w] = 1; todo.push(w); } }); }
      return used;
    };
    // The theme's own settings, each shown only when the screen draws with its token: one nothing on the screen uses
    // (a menu's gradient on screens with no menu) is left out, so every setting shown changes something you see.
    var USED = {};   // the tokens the screen on show draws with (hideUnused)
    var hideUnused = function () {
      if (!screenEl || !fdoc) return;
      var used = USED = usedOnScreen(), any = function (vs) { return vs.some(function (v) { return v && used[v]; }); };
      var rowOf = function (id) { var x = $(id) || root.querySelector('[data-sw="' + id + '"]'); return x && x.closest('.pg-ctl'); };
      var set = [['ts-primary', [PRIMARY && PRIMARY.v]], ['ts-secondary', [SECONDARY && SECONDARY.v]], ['ts-bg', [APP_BG && APP_BG.v]], ['ts-hbg', HEADER_BG ? HEADER_BG.vars : []], ['ts-btn-r', [BTN && BTN.v].concat(BTN ? followers(BTN.v).map(function (v) { return v.var; }) : [])], ['ts-card-r', [CARD && CARD.v].concat(CARD ? followers(CARD.v).map(function (v) { return v.var; }) : [], SURFACE_R)], ['ts-space', SPACES.map(function (v) { return v.var; })], ['ts-border', [BORDER && BORDER.v]], ['ts-blur', VARS.filter(function (v) { return v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma); }).map(function (v) { return v.var; })], ['shadows', SHADOW_ALL.concat(SHADOW_COLOURS.map(function (v) { return v.var; }), VARS.filter(function (v) { return v.var && /shadow/i.test(v.figma) && /blur$/i.test(v.figma); }).map(function (v) { return v.var; }))], ['ts-shc', SHADOW_COLOURS.map(function (v) { return v.var; })]];   // the switch has no CSS of its own: shown with the shadows it turns on
      STOPS.forEach(function (st) { set.push([st.id, [st.v]]); });
      set.forEach(function (x) { var r = rowOf(x[0]); if (r) r.hidden = !any(x[1]); });
    };
    var usedBy = function (c) {
      tokRules();
      if (c.key === '__app' || c.key === '__text') return null;   // a text of its own: its text style alone
      var root0 = c.part && c.node ? c.node : c.el;   // a layer picked: that layer alone
      var targets = [root0].concat(Array.prototype.filter.call(root0.querySelectorAll('*'), function (n) { var ch = compChain(n); return !ch.length || ch[ch.length - 1].el === c.el; }));
      // How each token is used, read from the rules that name it: calc(var(--x) * 1%) is a percentage, * 1px pixels, an
      // opacity a fraction shown as a percentage; a token is never given a unit its rules do not give it.
      var units = c.units = {}, unitIn = function (d, v) {
        if (units[v]) return;
        var m = new RegExp('var\\(' + v.replace(/[-]/g, '\\-') + '[^)]*\\)\\s*\\*\\s*1(%|px|rem|em|deg|ms|s)(?![a-z])').exec(d.val || '');
        if (m) units[v] = { unit: m[1], scale: 1 };
        else if (/(^|-)opacity$/.test(d.prop)) units[v] = { unit: '%', scale: 100 };
        else if (/radius|width|height|gap|padding|margin|inset|top|left|right|bottom|size|spacing|blur|offset/.test(d.prop)) units[v] = { unit: 'px', scale: 1 };
      };
      var win = {}, states = {}, who = {}, hit = function (v, el) { (who[v] = who[v] || []).indexOf(el) < 0 && who[v].push(el); };
      fdoc._tokRules.forEach(function (r) {
        targets.forEach(function (t, ti) {
          r.sels.forEach(function (x) {
            var ok = false; try { ok = t.matches(x.s); } catch (e) { ok = false; } if (!ok) return;
            r.decls.forEach(function (d) {
              d.vars.forEach(function (v) { unitIn(d, v); });
              if (x.dyn) { d.vars.forEach(function (v) { states[v] = 1; hit(v, t); }); return; }
              var key = ti + '|' + x.pe + '|' + d.prop, w = win[key], rank = [d.imp ? 1 : 0, x.spec, r.order];
              if (!w || rank[0] > w.rank[0] || (rank[0] === w.rank[0] && (rank[1] > w.rank[1] || (rank[1] === w.rank[1] && rank[2] >= w.rank[2])))) win[key] = { rank: rank, vars: d.vars, t: t };
            });
          });
        });
      });
      // The winners' tokens, followed through the custom properties they set (a part's own --x: var(--token)).
      var out = {};
      Object.keys(win).forEach(function (k) { win[k].vars.forEach(function (v) { out[v] = 1; hit(v, win[k].t); }); });
      c.who = who;   // each token, the elements that draw with it: what a token's row outlines on the screen
      Object.keys(states).forEach(function (v) { out[v] = 1; });
      var toks = Object.keys(out).filter(function (v) { return OWNER[v]; }).map(function (v) { return BYVAR[v]; }).filter(Boolean);
      return toks.length ? toks : null;
    };
    // What a click picks: the innermost component under the pointer, then, clicked again, its layers (its row, cell, icon
    // or text). The components it sits in are in the card's path.
    var nextPick = function (t) {
      var chain = compChain(t);
      // No component under the pointer: a text of its own is picked by its text style (the balance on a screen, a title);
      // anything else picks nothing (the app's background is the form's).
      if (!chain.length) { var tx = t && t.nodeType === 1 && ownText(t) ? t : null; return tx && !(picked && picked.el === tx) ? { el: tx, key: '__text', cls: '', chain: [], part: null } : null; }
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
        var fn = figNames(n), cls = fn.concat(String(n.getAttribute('class') || '').split(/\s+/));   // its Figma name first (a Showroom screen marks each component with it), then its classes
        for (var i = 0; i < cls.length; i++) { var k = compKey(cls[i]); if (k && COMP_TOK[k] && !out.some(function (x) { return x.key === k; })) { out.unshift({ el: n, key: k, cls: i < fn.length ? '[data-figma="' + fn[0].replace(/"/g, '') + '"]' : '.' + CSS.escape(cls[i]) }); break; } }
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
    var nameOf = function (c) { if (!c) return ''; if (c.key === '__text') { var st = styleOf(c.el); return st ? st.scale : 'Text'; } return COMP_TOK[c.key] ? COMP_TOK[c.key].name : ''; };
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
    var unitOf = function (v, cur) { var u = picked && picked.units && picked.units[v.var]; return u || (/px$/.test(String(cur).trim()) ? { unit: 'px', scale: 1 } : { unit: '', scale: 1 }); };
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
    var pick = function (c, keep) {
      if (!keep) {
        Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-picked'), function (x) { x.classList.remove('ts-picked'); }); c.el.classList.add('ts-picked');
        if (!c.chain) c.chain = compChain(c.el);
        c.cls = c.cls || (c.chain.filter(function (x) { return x.el === c.el; })[0] || {}).cls || '';
      }
      picked = c; focusMode(true); boxes('hover', []);   // what is picked carries its name, not the dashed box
      var comp = COMP_TOK[c.key] || { name: nameOf(c), toks: [] }, groups = {}, used = usedBy(c);
      // A layer picked (a card's text) shows only what that layer draws with, never its component's other tokens.
      (used || (c.part && c.node ? [] : comp.toks)).forEach(function (v) { var kind = tokKind(v); if (!kind) return; var p = String(v.figma).split('/'), rest = p.slice(2), g = (OWNER[v.var] !== c.key ? p[1] + ' · ' : '') + (rest.length > 1 ? rest[0] : 'other'); (groups[g] = groups[g] || []).push({ v: v, kind: kind, label: rest.slice(rest.length > 1 ? 1 : 0).join(' / ') || rest.join(' / ') }); });
      var colourOf = function (x, md) {
        var dark = md === 'dark', val = dark ? darkOf(x.v) : lightOf(x.v), hand = dark ? !!tokOver.dark[x.v.var] : !!tokOver.light[x.v.var];
        return '<label class="cc-ts-colour cc-input"><input type="color" data-tok="' + esc(x.v.var) + '" data-kind="colour" data-mode="' + md + '" value="' + esc(hex6(val)) + '" aria-label="' + esc(x.label + (dark ? ' in dark' : ' in light')) + '"><input type="text" class="cc-ts-hex" data-tok="' + esc(x.v.var) + '" data-kind="colour-hex" data-mode="' + md + '" value="' + esc(val) + '" spellcheck="false" aria-label="' + esc(x.label + (dark ? ' in dark, hex' : ' in light, hex')) + '">' +
          '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto" data-tok-reset="' + esc(x.v.var) + '" data-kind="colour" data-mode="' + md + '" title="' + (dark ? 'Back to automatic' : 'Back to the theme') + '" aria-label="' + (dark ? 'Back to the automatic dark colour' : 'Back to the theme\'s colour') + '"' + (hand ? '' : ' hidden') + '>' + RESET + '</button><span class="cc-ts-mode-tag">' + (dark ? 'Dark' : 'Light') + '</span></label>';
      };
      // What a token follows in a mode (light when none is named): the theme's own link for that mode, else the system's.
      var aliasOf = function (v, md) { var mine = linkIn(tokOver.alias[v.var], md || 'light'); if (mine && BYVAR[mine]) return BYVAR[mine]; var m = modeIndex(md || 'light'), to = v.aliases && v.aliases[m] && BY[v.aliases[m]]; return to && to.var ? to : null; };
      var shortName = function (v) { var p = String(v.figma).split('/'); return (p.length > 2 && OWNER[v.var] ? p.slice(2) : p).join(' / '); };
      var rowOf = function (x) {
        var cur = nowOf(x.v), over = tokOver.all[x.v.var], ctl;
        if (x.kind === 'colour') ctl = '<div class="cc-ts-pair">' + colourOf(x, 'light') + (COLOUR_AXIS ? colourOf(x, 'dark') : '') + '</div>';
        else if (x.kind === 'size') { var u = unitOf(x.v, cur); ctl = '<label class="cc-ts-num cc-input cc-ts-tok-num"><input type="number" class="cc-ts-hex" data-tok="' + esc(x.v.var) + '" data-kind="size" data-scale="' + u.scale + '" data-px="' + (/px$/.test(String(cur).trim()) ? 1 : '') + '" step="' + (u.unit === 'px' || u.scale === 100 ? 1 : 0.1) + '" value="' + esc(u.unit === 'px' ? Math.round(parseFloat(cur) || 0) : Math.round((parseFloat(cur) || 0) * u.scale * 100) / 100) + '" aria-label="' + esc(x.label + (u.unit ? ' in ' + (u.unit === '%' ? 'percent' : u.unit) : '')) + '">' + (u.unit ? '<span class="cc-ts-mode-tag" aria-hidden="true">' + esc(u.unit) + '</span>' : '') + '</label>'; }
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
            var modeChip = function (md) { var val = md === 'dark' ? darkOf(x.v) : lightOf(x.v), msrc = aliasOf(x.v, md) || src; return '<div class="cc-ts-chipfield cc-input cc-ts-chip-mode" data-mode="' + md + '"><button type="button" class="cc-ts-alias-chip" data-lib="' + esc(x.v.var) + '" data-lib-mode="' + md + '" title="' + esc(msrc.figma) + ': choose another of the system\'s colours for ' + md + '"><span class="cc-ts-chip"><span class="cc-ts-chip-swatch" style="background:' + esc(val) + '" title="' + esc(hex6(val)) + '"></span><span>' + esc(shortName(msrc)) + '</span></span></button><span class="cc-ts-mode-tag">' + (md === 'dark' ? 'Dark' : 'Light') + '</span></div>'; };
            ctl = '<div class="cc-ts-pair">' + modeChip('light') + (COLOUR_AXIS ? modeChip('dark') : '') + '</div><button type="button" class="cc-btn cc-btn--icon cc-ts-link-btn" data-detach="' + esc(x.v.var) + '" title="Detach: set it on its own" aria-label="Detach ' + esc(x.label) + ' from ' + esc(shortName(src)) + '">' + UNLINK + '</button>';
          }
        }
        // Detached: its own value, and a reset in its field that links it again to what it followed. A colour also offers
        // the system's own colours to point at.
        var link = '';   // detached says nothing under its name: the reset in its field, titled with what it followed, is the way back
        if (src && !linked) ctl += '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-ts-relink" data-relink="' + esc(x.v.var) + '" title="Back to ' + esc(shortName(src)) + '" aria-label="' + esc(x.label) + ' back to ' + esc(shortName(src)) + '">' + RESET + '</button>';
        if (!linked && x.kind === 'colour') ctl += '<button type="button" class="cc-btn cc-btn--icon cc-ts-auto cc-ts-lib-btn" data-lib="' + esc(x.v.var) + '" title="Use one of the system\'s colours" aria-label="Use one of the system\'s colours for ' + esc(x.label) + '">' + LIB + '</button>';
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
      var n = 0, html = '<div class="pg-inspect-head cc-ts-pick-head"><span class="cc-ts-pick-trail">' + trail + '</span>' + CC.sysButton('button', 'Done', ' data-tok-done') + '</div><div class="pg-controls">';
      var PART = { icon: /icon/i, text: /text|label|title|font|typo/i };
      var shownG = Object.keys(groups).filter(function (g) { return !c.part || (c.node && used) || !PART[c.part] || PART[c.part].test(g.split(' · ').pop()); });   // a layer's own rules already chose
      if (!shownG.length) shownG = Object.keys(groups);
      html += textRow(c);
      shownG.sort().forEach(function (g) { html += '<p class="cc-ts-tok-group">' + esc(g) + '</p>' + groups[g].map(function (x) { n++; return rowOf(x); }).join(''); });
      // Redrawn for the same pick (a reset, a link, a value), the panel stays where it was scrolled: its own list and the
      // panel round it alike. A new pick starts at the top.
      var scrolled = [], sc0 = pickCard.querySelector('.pg-controls'), inner = keep && sc0 ? sc0.scrollTop : 0;
      if (keep) for (var up = pickCard; up && up !== document.documentElement; up = up.parentElement) if (up.scrollTop) scrolled.push([up, up.scrollTop]);
      pickCard.innerHTML = html + (n || c.key === '__text' ? '' : '<p class="cc-ts-hint">Nothing to change here: its tokens are not colours, sizes or switches.</p>') + '</div>';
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
    var openLib = function (btn) {
      var row = btn.closest('.cc-ts-tok'), forVar = btn.getAttribute('data-lib'), forMode = btn.getAttribute('data-lib-mode') || '', same = libOpen && libOpen._for === forVar && libOpen._mode === forMode;
      closeLib(); if (same) return;
      var lib = VARS.filter(function (v) { return v.var && !OWNER[v.var] && !/^(advanced|components?)\//i.test(v.figma) && !/shadow|statelayer/i.test(v.figma) && hexOf(v.values && v.values[0]); });
      var item = function (v) { return '<button type="button" class="cc-ts-lib-item" role="option" data-pick-alias="' + esc(v.var) + '" data-for="' + esc(forVar) + '"' + (forMode ? ' data-for-mode="' + forMode + '"' : '') + '><span class="cc-ts-chip-swatch" style="background:' + esc(nowColour(v)) + '"></span><span>' + esc(v.figma) + '</span></button>'; };
      row.insertAdjacentHTML('afterend', '<div class="cc-select-list cc-ts-lib" popover="manual">' + CC.searchField({ say: 'Search the system\'s colours', input: 'data-ts-lib-find' }) + '<div class="cc-ts-lib-list" role="listbox" aria-label="The system\'s colours">' + lib.map(item).join('') + '</div></div>');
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
      q.focus({ preventScroll: true });
    };
    // Outside the list, a click closes it (its own button toggles it); Escape closes it and gives the focus back; the
    // panel scrolling moves its field away, so it closes too.
    // Wired once per editor opened: the last one's taken off first, so they never pile up.
    var libDown = function (e) { if (libOpen && !libOpen.contains(e.target) && !(e.target.closest && e.target.closest('[data-lib]'))) closeLib(); };
    var libKey = function (e) { if (e.key === 'Escape' && libOpen) { var f = libOpen.previousElementSibling; e.preventDefault(); e.stopPropagation(); closeLib(); var b = f && f.querySelector('[data-lib]'); if (b) b.focus(); } };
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
      if (k === 'colour') { t.parentNode.querySelector('[data-kind="colour-hex"]').value = t.value; showMode(md); setTok(v, 'colour', t.value, md); }
      else if (k === 'colour-hex') { var hx = hexOf(t.value); if (hx) { t.parentNode.querySelector('[data-kind="colour"]').value = hex6(hx); showMode(md); setTok(v, 'colour', hx, md); } }
      else if (k === 'size') { var n = parseFloat(t.value); if (!isNaN(n)) { if (t.getAttribute('data-px')) { n = Math.round(n); if (String(n) !== t.value) t.value = n; } n = n / (+t.getAttribute('data-scale') || 1); setTok(v, 'size', String(Math.round(n * 10000) / 10000) + (t.getAttribute('data-px') ? 'px' : '')); } }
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
      var t = e.target; if (t.getAttribute('data-kind') !== 'bp') return;
      var n = Math.round(parseFloat(t.value)); if (isNaN(n)) return;   // whole pixels only
      var v = t.getAttribute('data-var'), bpk = t.getAttribute('data-bp'), back = n === +t.getAttribute('data-orig');
      if (back) { if (tokOver.bp[v]) { delete tokOver.bp[v][bpk]; if (!Object.keys(tokOver.bp[v]).length) delete tokOver.bp[v]; } } else (tokOver.bp[v] = tokOver.bp[v] || {})[bpk] = Math.max(0, n) + 'px';
      var bpr = t.parentNode.querySelector('[data-bp-reset]'); if (bpr) bpr.hidden = back;
      changed(); repaint();
    });
    ['mouseover', 'mouseout', 'focusin', 'focusout'].forEach(function (t) { pickCard.addEventListener(t, function (e) {
      // A token's row: the parts of the screen drawn with it, outlined while the pointer (or the focus) is on the row.
      var row = e.target.closest && e.target.closest('[data-hit]');
      if (row && fdoc) { var on = t === 'mouseover' || t === 'focusin', els = (picked && picked.who && picked.who[row.getAttribute('data-hit')]) || [];
        Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-tok-hit'), function (x) { x.classList.remove('ts-tok-hit'); });
        if (on) (els.length ? els : [picked && (picked.node || picked.el)]).forEach(function (x) { if (x) x.classList.add('ts-tok-hit'); }); tokBoxes(); }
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
      if (e.target.closest('[data-tok-done]')) { picked = null; focusMode(false); placeLabel(); Array.prototype.forEach.call(fdoc.querySelectorAll('.ts-picked'), function (x) { x.classList.remove('ts-picked'); }); pickCard.innerHTML = ''; return; }
      var ch = e.target.closest('[data-tok-chain]'); if (ch && picked && picked.chain) { var ci = +ch.getAttribute('data-tok-chain'), x = picked.chain[ci]; if (x) pick({ el: x.el, key: x.key, cls: x.cls, chain: picked.chain.slice(0, ci + 1) }); return; }   /* that level becomes the end of the path: the ones below it go */
      if (e.target.closest('[data-tok-part-clear]') && picked) { picked.part = null; picked.node = null; pick(picked, true); return; }
      var ly = e.target.closest('[data-tok-layer]'); if (ly && picked && picked.layers) { var q = picked.layers[+ly.getAttribute('data-tok-layer')]; if (q) { picked.node = q; picked.part = layerName(q); pick(picked, true); } return; }
      var bt = e.target.closest('[data-kind="bool"]'); if (bt) { var to = bt.getAttribute('aria-checked') === 'true' ? 'false' : 'true'; bt.setAttribute('aria-checked', to); setTok(bt.getAttribute('data-tok'), 'bool', to); return; }
      var rs = e.target.closest('[data-tok-reset]'); if (rs) { e.preventDefault(); setTok(rs.getAttribute('data-tok-reset'), rs.getAttribute('data-kind'), null, rs.getAttribute('data-mode')); setTimeout(function () { if (picked) pick(picked, true); }, 60); }
    });
    var lastSide = 'bg';   // the menu's background or its content (the colours drawn on it): which was edited last
    var byHand = function (id) { var f = $(id + '-hex'); return f && f.dataset.hand === '1' ? hexOf(f.value) : null; };
    var current = function () {
      var fam = $('ts-font').value === 'other' ? $('ts-font-other').value.trim() : $('ts-font').value;
      return { fontFamily: fam || start.fontFamily, primary: hexOf($('ts-primary-hex').value) || start.primary, secondary: hexOf($('ts-secondary-hex').value) || start.secondary, appBg: ($('ts-bg-hex') && hexOf($('ts-bg-hex').value)) || start.appBg, headerBg: ($('ts-hbg-hex') && hexOf($('ts-hbg-hex').value)) || start.headerBg,
        buttonRadius: Math.max(0, Math.round(+$('ts-btn-r-num').value || 0)), cardRadius: Math.max(0, Math.round(+$('ts-card-r-num').value || 0)), spacing: $('ts-space-num') ? Math.max(0, +$('ts-space-num').value || 100) : 100, borderWidth: $('ts-border-num') ? Math.max(0, Math.round(+$('ts-border-num').value || 0)) : start.borderWidth, shadowColour: ($('ts-shc-hex') && hexOf($('ts-shc-hex').value)) || start.shadowColour, shadowBlur: $('ts-blur-num') ? Math.max(0, +$('ts-blur-num').value || 0) : start.shadowBlur,
        grad: STOPS.reduce(function (o, st) { var f = $(st.id + '-hex'); if (f && hexOf(f.value)) o[st.v] = hexOf(f.value); return o; }, {}),
        menuLead: lastSide, tokens: JSON.parse(JSON.stringify(tokOver)),
        dark: { primary: byHand('ts-primary-d'), secondary: byHand('ts-secondary-d'), appBg: byHand('ts-bg-d'), headerBg: byHand('ts-hbg-d'), shadowColour: byHand('ts-shc-d'), grad: STOPS.reduce(function (o, st) { var d = byHand(st.id + '-d'); if (d) o[st.v] = d; return o; }, {}) }, shadows: swVal('shadows') !== 'false' };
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
      var aff = $('ts-space-affects');
      if (aff) {
        var pct = b.spacing || 100, list = SPACES.filter(function (v) { return USED[v.var] && SPACE_NOW[v.var]; });
        var moved = list.filter(function (v) { var x = SPACE_NOW[v.var]; return Math.round(x.n * pct / 100) !== x.n; }).length;
        aff.querySelector('summary').textContent = list.length + ' spacing token' + (list.length === 1 ? '' : 's') + ' on these screens' + (pct !== 100 ? ', ' + moved + ' changed' : '');
        aff.querySelector('.cc-ts-affects-list').innerHTML = list.map(function (v) { var x = SPACE_NOW[v.var], to = Math.round(x.n * pct / 100); return '<li data-hit="' + esc(v.var) + '"><span class="cc-ts-affects-name">' + esc(v.figma) + '</span><span class="cc-ts-affects-val">' + x.n + 'px' + (to !== x.n ? ' → <b>' + to + 'px</b>' : '') + '</span></li>'; }).join('');
      }
      // A component picked shows its tokens as they are now: drawn again, unless one of its own fields is being typed in.
      if (picked && !pickCard.contains(document.activeElement)) pick(picked, true);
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
      seed(like ? !like.brief : !draft.brief && !editing);   // a theme being edited keeps its own colours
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
        if (which === 'source') { source = b.getAttribute('data-v'); Array.prototype.forEach.call(root.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== source; }); root.querySelector('.cc-ts-done').hidden = true; }
        repaint(); return;
      }
      var sw = e.target.closest('[data-sw]'); if (sw) { sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); changed(); repaint(); return; }
      var un = e.target.closest('[data-undo]');
      if (un) { e.preventDefault(); var uid = un.getAttribute('data-undo'), hx = $(uid + '-hex'), sw = $(uid); if (hx && hx.dataset.orig) { hx.value = hx.dataset.orig; if (sw) sw.value = hex6(hx.dataset.orig); } var nu = $(uid + '-num'); if (nu && nu.dataset.orig != null) { nu.value = nu.dataset.orig; if (sw) sw.value = Math.max(+sw.min, Math.min(+nu.value, +sw.max)); } un.hidden = true; changed(); repaint(); return; }
      var au = e.target.closest('[data-auto]');
      if (au) { e.preventDefault(); var f = $(au.getAttribute('data-auto') + '-hex'); f.dataset.hand = ''; f.value = ''; au.hidden = true; paint(); return; }
      var a = e.target.closest('[data-ts]'); if (!a) return;
      if (a.getAttribute('data-ts') === 'cancel') { style.textContent = ''; return panel.close(); }
      create();
    });
    // A field corrected clears its message; a colour and its hex follow each other; a slider shows its size; Other…
    // shows its field. Every change shows in the preview at once.
    // A change wakes Save and Reset changes, both asleep until there is one to save or to undo.
    var changed = function () { var sb = phead && phead.querySelector('[data-ts="create"]'); if (sb && sb.disabled) sb.disabled = false; var rb = phead && phead.querySelector('[data-ts="reset"]'); if (rb) rb.disabled = false; };
    root.addEventListener('change', changed); root.addEventListener('click', function (e) { if (e.target.closest('[data-seg] > button, [data-auto]')) changed(); });
    root.addEventListener('input', function (e) {
      changed();
      if (/^ts-g\d+/.test(e.target.id)) lastSide = 'bg'; else if (/^ts-(primary|secondary)/.test(e.target.id)) lastSide = 'content';
      var id = e.target.id; err(id.replace(/-(hex|other)$/, ''), ''); err(id, '');
      if (e.target.type === 'color') $(id + '-hex').value = e.target.value;
      if (/-d(-hex)?$/.test(id)) { var did = id.replace(/-hex$/, ''), hf = $(did + '-hex'); if (e.target.type === 'color') hf.value = e.target.value; hf.dataset.hand = hf.value.trim() ? '1' : ''; var rb = root.querySelector('[data-auto="' + did + '"]'); if (rb) rb.hidden = hf.dataset.hand !== '1'; }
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
      if (id === 'ts-font') { $('ts-font-other').hidden = e.target.value !== 'other'; if (e.target.value === 'other') $('ts-font-other').focus(); }
      if (id === 'ts-screen') { draft.screen = e.target.value; keep(); draw(e.target.value); }
      if (id === 'ts-base') { baseTheme = e.target.value; draft.base = baseTheme; keep(); draw(box.getAttribute('data-screen')); seed(true); }
      if (id === 'ts-refs') { var n = e.target.files ? e.target.files.length : 0; err('ts-refs', ''); var hr = e.target.parentNode.querySelector('.cc-ts-hint'); if (hr && n) hr.textContent = n + ' picture' + (n === 1 ? '' : 's') + ' chosen. Reading them into a theme comes next.'; }
      if (id === 'ts-file') { var f = e.target.files && e.target.files[0]; err('ts-file', ''); var h = e.target.parentNode.querySelector('.cc-ts-hint'); if (f && h) h.textContent = f.name + ' · ' + (f.size < 1024 ? f.size + ' B' : Math.round(f.size / 1024) + ' KB'); }
      repaint();
    });
    // Closed: the page is the system's again.
    if (!panel.el._tsWrapped) { var shut = panel.el._shut; panel.el._shut = function () { var st = document.getElementById('cc-ts-theme'); if (st) st.textContent = ''; shut(); }; panel.el._tsWrapped = true; }

    var create = function () {
      var req = { source: source, at: new Date().toISOString() }, ok = true;
      var need = function (id, text) { if (!String($(id).value || '').trim()) { err(id, text); ok = false; } return String($(id).value || '').trim(); };
      if (source === 'figma') {
        req.name = need('ts-fig-name', 'Give the theme a name.');
        var url = need('ts-url', 'Paste the Figma file\'s link.');
        if (url && !/^https:\/\/(www\.)?figma\.com\/(design|file)\/[A-Za-z0-9]{10,}/.test(url)) { err('ts-url', 'That is not a Figma file\'s link (figma.com/design/…).'); ok = false; }
        req.url = url;
      } else if (source === 'references') {
        req.name = need('ts-ref-name', 'Give the theme a name.');
        var pics = $('ts-refs').files ? Array.prototype.slice.call($('ts-refs').files) : [];
        if (!pics.length) { err('ts-refs', 'Choose one or more pictures.'); ok = false; }
        req.pictures = pics.map(function (f) { return { name: f.name, size: f.size, type: f.type }; });
      } else if (source === 'file') {
        req.name = need('ts-file-name', 'Give the theme a name.');
        var f = $('ts-file').files && $('ts-file').files[0];
        if (!f) { err('ts-file', 'Choose a .json, .css or .zip file.'); ok = false; }
        else if (!/\.(json|css|zip)$/i.test(f.name)) { err('ts-file', 'Only .json, .css or .zip.'); ok = false; }
        else req.file = { name: f.name, size: f.size, type: f.type };
      } else {
        req.name = need('ts-name', 'Give the theme a name.');
        if ($('ts-font').value === 'other') need('ts-font-other', 'Name the font family.');
        ['ts-primary', 'ts-secondary'].forEach(function (id) { if (!hexOf($(id + '-hex').value)) { err(id, 'A colour as hex, like #1c1c1e.'); ok = false; } });
        req.brief = current(); req.base = baseTheme || null;
      }
      if (!ok) { var first = root.querySelector('[aria-invalid="true"]'); if (first) first.focus(); return; }
      draft = { source: source, name: req.name, url: req.url || draft.url, brief: req.brief || draft.brief, screen: draft.screen, base: baseTheme }; keep();
      if (req.brief) brief = Object.assign({}, start, req.brief, { name: req.name });
      var done = root.querySelector('.cc-ts-done');
      if (source === 'scratch') {
        var saved = saveTheme(req.name, baseTheme, req.brief, editing && editing.id);
        if (saved) { panel.close(); return; }
        done.textContent = 'This browser could not keep the theme.';
      } else done.textContent = 'Saved as a draft: ' + req.name + '. Reading ' + (source === 'figma' ? 'a Figma file' : source === 'references' ? 'pictures' : 'a file') + ' comes next.';
      done.hidden = false;
      try { document.dispatchEvent(new CustomEvent('cc-theme-request', { detail: req })); } catch (e) { /* an old browser: the draft is kept */ }
    };
  };

  // Saved themes: kept in this browser, each listed in the guide's Theme choice after the file's own; chosen, it is the
  // theme it is based on with its changes over it, everywhere the guide draws the system.
  var SAVED_KEY = 'cc-ts-themes' + PER, ACTIVE_KEY = 'cc-ts-active' + PER;
  // The link names the theme in use beside its base (?brand=retail&theme=ocean), so it opens the same page.
  var slugOf = function (t) { return String(t.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || t.id; };
  var themeParam = function (t) { try { var u = new URL(location.href); if (t) u.searchParams.set('theme', slugOf(t)); else u.searchParams.delete('theme'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* a page opened as a file */ } };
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
  var askFolder = function () {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'); d.className = 'cc-dialog'; d.setAttribute('aria-labelledby', 'cc-ts-folder-title');
      d.innerHTML = '<h2 class="cc-dialog-title" id="cc-ts-folder-title">Where are themes kept?</h2><p class="cc-dialog-text">Choose the <b>' + esc(HOME ? HOME.replace(/\/+$/, '') + '/' + SYS : SYS) + '</b> folder (make it first if it is not there). Each theme is saved there as a file, and the next build puts it into the control center. (In the folder picker, Cmd+Shift+. shows hidden folders.)</p>' +
        '<div class="cc-dialog-acts">' + CC.sysButton('button', 'Download instead', ' data-no') + CC.sysButton('button', 'Choose folder', ' data-yes data-tone="primary"') + '</div>';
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
    document.dispatchEvent(new CustomEvent('cc-themes'));   // the Themes page draws its list again
    if (!CHOICE) return;
    Array.prototype.forEach.call(CHOICE.select.querySelectorAll('option[data-ts]'), function (o) { o.remove(); });
    savedThemes().forEach(function (t) { var o = document.createElement('option'); o.value = 'ts:' + t.id; o.textContent = t.name; o.setAttribute('data-ts', ''); CHOICE.select.appendChild(o); });
    newThemeOption(CHOICE.select);
    var on = document.documentElement.getAttribute('data-ts-theme');   // the list drawn again keeps the theme in use chosen
    if (on && CHOICE.select.querySelector('option[value="ts:' + on + '"]')) CHOICE.select.value = 'ts:' + on;
    CHOICE.refresh();
    var list = CHOICE.select.parentElement.querySelector('.cc-select-list'); if (!list) return;
    Array.prototype.forEach.call(list.querySelectorAll('.cc-dd-option'), function (o) {
      var id = /^ts:/.test(o.dataset.v || '') ? o.dataset.v.slice(3) : null; if (!id) return;
      var name = o.textContent; o.classList.add('cc-ts-saved');
      o.innerHTML = '<span class="cc-ts-saved-name">' + esc(name) + '</span><span class="cc-ts-saved-acts">' +
        CC.sysButton('button', '', ' data-ts-edit="' + esc(id) + '" data-size="s" title="Edit" aria-label="Edit ' + esc(name) + '"', 'cc-ts-act', null, PENCIL) +
        CC.sysButton('button', '', ' data-ts-delete="' + esc(id) + '" data-size="s" title="Delete" aria-label="Delete ' + esc(name) + '"', 'cc-ts-act', null, TRASH) + '</span>';
    });
    newThemeList(CHOICE, function (t) { choose(t); });   // the panel opens on the four starts
    if (!list._tsActs) {
      list._tsActs = true;
      // A pencil or a trash acts on its theme, never choosing it: its press stops before the list's own choice.
      ['mousedown', 'click'].forEach(function (type) { list.addEventListener(type, function (e) {
        var b = e.target.closest('[data-ts-edit], [data-ts-delete]'); if (!b) return;
        e.preventDefault(); e.stopPropagation();
        if (type !== 'click') return;
        var t = savedThemes().filter(function (x) { return x.id === (b.getAttribute('data-ts-edit') || b.getAttribute('data-ts-delete')); })[0]; if (!t) return;
        list.hidden = true; var trig = list.parentElement.querySelector('.cc-select-trigger'); if (trig) trig.setAttribute('aria-expanded', 'false');
        if (b.hasAttribute('data-ts-edit')) open(trig, 'scratch', t); else confirmDelete(t, trig);
      }, true); });
    }
  };
  var FULL_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>';
  var EXIT_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/></svg>';
  var LINK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5l3-3"/><path d="M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1"/><path d="M9 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1"/></svg>';
  var UNLINK = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1"/><path d="M9 11.5l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1"/><path d="M3 3l2 2M11 11l2 2"/></svg>';
  var LIB = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="5" cy="5" r="2.25"/><circle cx="11" cy="5" r="2.25"/><circle cx="5" cy="11" r="2.25"/><circle cx="11" cy="11" r="2.25"/></svg>';
  var PENCIL = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z"/><path d="M9 4l3 3"/></svg>';
  var TRASH = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.5a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9L12 4.5"/></svg>';
  // Resetting asks first, as deleting does: every change since the editor opened goes.
  var confirmReset = function (back, yes) { CC.ask({ title: 'Reset changes?', text: 'Every change made since the editor opened is undone. This cannot be undone.', yes: 'Reset changes', danger: true, then: yes }, back); };
  var confirmDelete = function (t, back) { CC.ask({ title: 'Delete ' + t.name + '?', text: 'It is removed from the Theme list and from its theme file. This cannot be undone.', yes: 'Delete theme', icon: TRASH, danger: true, then: function () { deleteTheme(t.id); } }, back); };
  var deleteTheme = function (id) {
    var t = savedThemes().filter(function (x) { return x.id === id; })[0];
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(savedThemes().filter(function (x) { return x.id !== id; }))); } catch (e) { return; }
    unpersist(t);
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
    if (CHOICE) { CHOICE.select.value = 'ts:' + t.id; lastChoice = CHOICE.select.value; CHOICE.sync(); }
  };
  var lastChoice = CHOICE ? CHOICE.select.value : '';
  if (CHOICE) CHOICE.select.addEventListener('change', function (e) {
    var v = CHOICE.select.value;
    if (v === '__ts-new') { e.stopImmediatePropagation(); CHOICE.select.value = lastChoice; CHOICE.sync(); choose(CHOICE.select.parentElement.querySelector('.cc-select-trigger')); return; }
    lastChoice = v;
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
  // On load the link decides: its theme when it names one; a link with a brand and no theme, that brand alone; a bare
  // link, the theme last used here.
  (function () {
    var q = new URLSearchParams(location.search), want = q.get('theme'), a = null;
    if (want) { var t = savedThemes().filter(function (x) { return slugOf(x) === want || x.id === want; })[0]; if (t) useTheme(t.id); else themeParam(null); return; }
    if (q.has('brand')) { try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {} return; }
    try { a = localStorage.getItem(ACTIVE_KEY); } catch (e) {} if (a) useTheme(a);
  })();
  // The editor's way of working a theme out: a saved theme from an older one is worked out again from what it holds (its
  // choices), against its base read in a frame of its own (as the preview reads it), in the background on load.
  var THEME_V = 6;   // 6: the page drawn again once worked out; 5: every shadow switch set, on or off; 4: shadows off switch every shadow token off and keep the guide's own lines (drawn as inset shadows)
  //                       3: the chosen font drawn (compared with the one the brand draws, loaded when missing)
  var readBase = function (base, done) {
    var f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;visibility:hidden;border:0;';
    document.body.appendChild(f);
    var d = f.contentDocument; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); d.close();
    Array.prototype.forEach.call(document.documentElement.attributes, function (a) { if (a.name !== 'class' && a.name !== 'style' && a.name !== 'data-ts-theme') d.documentElement.setAttribute(a.name, a.value); });
    if (base) d.documentElement.setAttribute('data-brand', base); else d.documentElement.removeAttribute('data-brand');
    Array.prototype.forEach.call(document.querySelectorAll('style, link[rel="stylesheet"]'), function (n) { if (n.id !== 'cc-ts-theme' && n.id !== 'cc-ts-applied') d.head.appendChild(d.importNode(n, true)); });
    var el = d.createElement('div'); el.className = 'cc-showroom cc-showroom-screen'; d.body.appendChild(el);
    ['dark', 'light'].forEach(function (md) { var v = axisValue(md); if (COLOUR_AXIS && v != null) d.documentElement.setAttribute(COLOUR_AXIS.attr, v); readLive(el, md); });
    live.font = FONT ? firstFamily(d.defaultView.getComputedStyle(el).getPropertyValue(FONT.v)) : null;
    live = { font: live.font, primary: PRIMARY && LIVE.light[PRIMARY.v], secondary: SECONDARY && LIVE.light[SECONDARY.v], appBg: APP_BG && LIVE.light[APP_BG.v], headerBg: HEADER_BG && LIVE.light[HEADER_BG.v], grad: STOPS.reduce(function (o, st) { if (LIVE.light[st.v]) o[st.v] = LIVE.light[st.v]; return o; }, {}) };
    try { done(); } finally { f.remove(); }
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
    old.forEach(function (t) { readBase(t.base, function () { t.css = ['light', 'dark'].map(function (md) { return themeCss(t.brief, pageScope(t.id, md), md); }).join('\n'); t.v = THEME_V; done(); }); });
  };
  var saveTheme = function (name, base, b, over) {
    var id = over || 'ts' + Date.now().toString(36), css = ['light', 'dark'].map(function (md) { return themeCss(b, pageScope(id, md), md); }).join('\n');
    var list = savedThemes(), at = list.map(function (t) { return t.id; }).indexOf(over), was = at >= 0 ? list[at] : null;
    var entry = { id: id, v: THEME_V, name: name, base: base || '', brief: b, css: css, at: (was && was.at) || new Date().toISOString(), changed: new Date().toISOString() };
    if ((was && was.from) || madeFrom) entry.from = (was && was.from) || madeFrom;   // the theme it was started from, said beside its name: it follows nothing of that theme
    if (was) list[at] = entry; else list.push(entry);   // edited: in its own place in the list
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { return null; }
    persist(entry, was);
    paintSaved(); listSaved(); useTheme(id);
    return id;
  };

  // What the Themes page does with the themes made here (36-b-themes-page.js): reads them, starts one, edits, renames,
  // deletes and puts back a deleted one, each through this script's own ways, so a theme is kept one way.
  CC.themes = {
    starts: STARTS.map(function (x) { return { key: x[0], label: x[1], icon: x[2] }; }),
    saved: savedThemes, use: useTheme,
    make: function (kind, from) { open(from, kind, null, kind === 'scratch' ? { base: '' } : null); },
    like: function (t, from) { open(from, 'scratch', null, t); },
    edit: function (id, from) { var t = savedThemes().filter(function (x) { return x.id === id; })[0]; if (t) open(from, 'scratch', t); },
    rename: function (id, name) {
      var list = savedThemes(), t = list.filter(function (x) { return x.id === id; })[0]; if (!t) return;
      var was = Object.assign({}, t); t.name = name; if (t.brief) t.brief.name = name; t.changed = new Date().toISOString();
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) { return; }
      persist(t, was); listSaved(); if (document.documentElement.getAttribute('data-ts-theme') === id) themeParam(t);
    },
    remove: function (id) { deleteTheme(id); },
    putBack: function (t, at) {
      var list = savedThemes(); list.splice(at, 0, t);
      try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); localStorage.setItem(GONE_KEY, JSON.stringify(gone().filter(function (x) { return x !== t.id; }))); } catch (e) { return; }
      folder(false).then(function (h) { if (h) return writeTo(h, t); }).catch(function () { /* its file is written the next time it is saved */ });
      paintSaved(); listSaved();
    }
  };
  document.dispatchEvent(new CustomEvent('cc-themes'));

  // The button, beside the Theme choice: an icon, and a menu of the three starts in the Theme choice's own dropdown.
  if (CHOICE) return;   // the Theme choice holds Create new theme…
  var bar = CC.themeBar(); if (!bar) return;
  bar.appendChild(CC.menuButton({ id: 'cc-ts-menu', aria: 'New theme', lead: PLUS, cls: 'cc-ts-new', btnCls: 'cc-ts-open', menuCls: 'cc-ts-menu', itemCls: 'cc-ts-start',
    items: STARTS.map(function (x) { return { key: x[0], label: x[1], icon: x[2] }; }), current: function () { return source; }, onChoose: function (k, btn) { open(btn, k); } }));
})();
