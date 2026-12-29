  /* ── Brand kit: the system at a glance, every value its own token ───────────────────────────────────────────────── */
  // Its main hues and type in one card, the primitive ramps (the neutral one as a wall), semantic pairs with their
  // contrast, its type set large, its shapes, icons and motion. Every value is drawn through the token's
  // own variable, so the brand and mode chosen on the page show; Figma's value stands behind it where the code has no
  // variable. Drawn again when the brand or mode changes. A part with nothing in the system for it is left out.
  // (the brand kit is drawn when it shows: lazyDraw)
  if (ALL_TOKENS.some(function (t) { return t.modes && t.values; })) {
    hr(); foundationLink('identity');
    var bk = section('identity', 'Brand', 'Visuals', null);
    var bkOut = document.createElement('div'); bkOut.className = 'cc-bk'; bk.appendChild(bkOut);
    // Personality, a page of its own beside Visuals: drawn with it, from the same reading.
    foundationLink('personality'); var persSec = section('personality', 'Brand', 'Personality', null), persOut = document.createElement('div'); persOut.className = 'cc-bk'; persSec.appendChild(persOut);
    var BK_ALL = ALL_TOKENS.filter(function (t) { return t.modes && t.values; });
    // A colour is any token whose value is one, whatever Figma scopes it to (a ramp scoped to strokes too is still colour).
    var bkIsCol = function (t) { return (t.values || []).some(function (v) { return /^(#[0-9a-f]{3,8}|rgba?\()/i.test(String(v || '')); }); };
    var bkEvery = BK_ALL.filter(bkIsCol), bkCols = bkEvery;   // every theme's, and those the theme shown has a value for (bkDraw)
    var bkLeaf = function (n) { return String(n).split('/').pop(); };
    // A token's own name: the last part of its path that says what it is, never the kind it ends on (color, value).
    // A short name that still says whose it is: its last two telling parts (button/radius, card/all).
    var bkShort = function (n) { return String(n); };   // a token is named by its full name, as in Figma
    var bkName = function (n) { var p = String(n).split('/'), k = p.length - 1; while (k > 0 && /^(colou?r|value|default|base|fill)$/i.test(p[k])) k--; return p[k]; };
    // Figma's value for the mode the page shows: its dark one on a dark page, the widest screen for a size.
    var bkFig = function (t) {
      var m = t.modes || [], d = modeNow(m), i = m.length - 1;
      // A colour, or any token with a light and a dark mode (a switch on in light and off in dark), in the page's mode.
      if (bkIsCol(t) || d >= 0) i = Math.max(0, d);
      var v = t.values[Math.max(0, i)]; return v == null ? '' : String(v);
    };
    // A token's value as the brand chosen has it: its variable's value on the page (a brand or mode changes it), else
    // Figma's.
    // A token the code has no variable for (a shadow's display switch) is still read from the page when the chosen
    // theme writes it, under the variable named after it (base/shadow/anyDisplay → --base-shadow-anyDisplay).
    var bkNow = function (t) { var cs = getComputedStyle(bkOut), v = t.var ? cs.getPropertyValue(t.var).trim() : ''; if (!v && t.figma) v = cs.getPropertyValue('--' + String(t.figma).replace(/\//g, '-')).trim(); return v || bkFig(t); };
    // A token as CSS: its variable, Figma's value behind it.
    // A token as CSS: its code variable, else the one a theme writes for it under its Figma name (a shadow's offsets in a
    // theme that draws it as a line), Figma's own value behind either.
    var bkCss = function (t, unit) { var v = bkFig(t); if (unit && /^-?[\d.]+$/.test(v)) v += unit; var nm = t.var || (t.figma ? '--' + String(t.figma).replace(/\//g, '-').replace(/[^A-Za-z0-9_-]/g, '-') : ''); return nm ? 'var(' + nm + (v ? ', ' + v : '') + ')' : v; };
    // What a token draws now, read where it is drawn (the brand's and the mode's own value).
    var bkProbe = null;
    var bkMemo = {};   // each reading once per drawing: the same token is read many times over
    var bkRead = function (prop, css) { var key = prop + '|' + css; if (key in bkMemo) return bkMemo[key]; return (bkMemo[key] = bkReadNow(prop, css)); };
    var bkReadNow = function (prop, css) { if (!bkProbe) { bkProbe = document.createElement('span'); bkProbe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; bkOut.appendChild(bkProbe); } bkProbe.style[prop] = ''; bkProbe.style[prop] = css; return getComputedStyle(bkProbe)[prop]; };
    // A colour as #rrggbb(aa), whatever form the browser gives it in (rgb(), color(srgb r g b / a)).
    var bkHex = function (t) { return bkCssHex(bkCss(t)); };
    // A token's value read from its variable as the theme sets it, no probe: one style read for all of them, where a
    // probe per token made the browser work out the whole page's styles again each time (Identity took 15s on a
    // system of 1,800 tokens). The probe stays for what only the browser can work out (a color-mix(), a calc()).
    var bkVarNow = function (name) { return getComputedStyle(bkOut).getPropertyValue(name).trim(); };
    var bkPlain = function (css) {
      var m = /^var\((--[\w-]+)(?:,\s*([\s\S]*))?\)$/.exec(String(css || '').trim()); if (!m) return String(css || '').trim();
      return bkVarNow(m[1]) || (m[2] || '').trim();
    };
    var bkHexPlain = function (v) {
      var h = /^#([0-9a-f]{3,8})$/i.exec(v); if (!h) return /^rgba?\([^()]*\)$/i.test(v) ? hexOf(v) : null;
      var x = h[1].toLowerCase(); if (x.length === 3 || x.length === 4) x = x.split('').map(function (k) { return k + k; }).join('');
      if (x.length === 8 && x.slice(6) === 'ff') x = x.slice(0, 6);
      return x.length === 6 || x.length === 8 ? '#' + x : null;
    };
    var bkCssHex = function (css) {
      var key = 'hex|' + css; if (key in bkMemo) return bkMemo[key];
      var fast = bkHexPlain(bkPlain(css)); if (fast) return (bkMemo[key] = fast);
      return (bkMemo[key] = bkCssHexProbe(css));
    };
    var bkCssHexProbe = function (css) {
      var c = bkRead('color', css), m = String(c).match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
      if (m) c = 'rgba(' + [m[1], m[2], m[3]].map(function (x) { return Math.round(+x * 255); }).join(', ') + ', ' + (m[4] == null ? 1 : m[4]) + ')';
      return hexOf(c);
    };
    var bkPx = function (t) { var css = bkCss(t, 'px'), v = bkPlain(css); if (!v) return null; var n = /^-?[\d.]+(px)?$/.test(v) ? parseFloat(v) : parseFloat(bkRead('width', css)); return isFinite(n) ? Math.round(n * 10) / 10 : null; };   // a plain px value read straight, the probe only for what the browser works out
    var bkRgb = function (c) { var h = String(c).replace(/^#/, ''); if (!/^[0-9a-f]{6}/i.test(h)) return null; return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); };
    var bkLum = function (c) { var r = bkRgb(c); if (!r) return null; r = r.map(function (x) { return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2]; };
    var bkRatio = function (a, b) { var x = bkLum(a), y = bkLum(b); return x == null || y == null ? null : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    var bkChroma = function (c) { var r = bkRgb(c); return r ? Math.max.apply(null, r) - Math.min.apply(null, r) : 0; };
    var isPrim = function (t) { return !(t.aliases || []).some(Boolean); };
    var used = {}; BK_ALL.forEach(function (t) { (t.aliases || []).forEach(function (a) { if (a) used[a] = (used[a] || 0) + 1; }); });
    // The brand chosen in the page's switch, else the system's own title.
    var bkBrand = function () {
      // The theme chosen in the page's switch, by name; the system's own name on its default one.
      var sel = document.getElementById('cc-brand-select');
      return sel && sel.value && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].dataset.full || sel.options[sel.selectedIndex].text : (DATA.title || 'Design system');
    };
    // The exploded view's leader lines, from each plane's far corner to its callout, drawn where both are now.
    var dpLeads = function (iso, moving) {   // moving: the layers mid-animation; the names follow, nothing is centred or kept
      var svg = iso.querySelector('.cc-bk-dp-leads'); if (!svg) return;
      var box = iso.getBoundingClientRect(), out = '';
      if (!box.width) return;
      // Each name beside its layer's bottom right corner: just past the furthest corner, at the corner's height, pushed
      // down only as far as needed for the names not to touch, in the stack's order; a short elbow joins them.
      var f = function (n) { return n.toFixed(1); }, rows = [];
      Array.prototype.forEach.call(iso.querySelectorAll('.cc-bk-dp-call'), function (c) {
        var a = iso.querySelector('.cc-bk-dp-plane[data-z="' + c.getAttribute('data-z') + '"] > .cc-bk-dp-anchor'); if (!a) return;
        var p = a.getBoundingClientRect(); rows.push({ c: c, x: p.left - box.left, y: p.top - box.top, h: c.offsetHeight });
      });
      if (!rows.length) { svg.innerHTML = ''; return; }
      // The step in pixels: the token is in rem, and read as a bare number it was a quarter pixel, the names on the corners
      // with no line to see (the owner's, 7 December 2026).
      var gv = getComputedStyle(iso).getPropertyValue('--cc-space-xs').trim(), gap = (parseFloat(gv) || 0.25) * (/rem$/.test(gv) ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : /px$/.test(gv) ? 1 : 16);
      var x0 = Math.max.apply(null, rows.map(function (r) { return r.x; })) + gap * 12;
      // A layer picked lifts: the names keep the places they have at rest (only the leader lines follow the layer), and
      // the drawing is not centred again, so nothing moves under the pointer.
      // A layer is always picked: the places are kept per card size and spread (worked out once for each), never per pick.
      var restKey = Math.round(box.width) + 'x' + Math.round(box.height) + ':' + (iso.getAttribute('data-state') || '');
      var focused = iso._rest && iso._rest.key === restKey && !iso._centring && Math.max.apply(null, rows.map(function (r) { return r.x; })) + gap * 3 <= iso._rest.x0;
      if (focused) x0 = iso._rest.x0;
      else if (iso._centredKey === restKey && iso._rest && iso._rest.key === restKey) x0 = Math.max(x0, iso._rest.x0);   // a lifted layer only pushes the names right
      // Always in the stack's order, the top layer first, whatever the state lifts.
      rows.sort(function (a, b) { return +b.c.getAttribute('data-z') - +a.c.getAttribute('data-z'); });
      var last = -1e9;
      var ys = {};
      rows.forEach(function (r) {
        var z = r.c.getAttribute('data-z'), y = focused && iso._rest.ys[z] != null ? iso._rest.ys[z] : Math.max(r.y, last + r.h + gap); last = y; ys[z] = y;
        r.c.style.left = f(x0) + 'px'; r.c.style.top = f(y) + 'px';
        var x2 = x0 - gap * 3, mx = Math.max(r.x + 4, x2 - 10);   /* the line stops short of the name: room between them */
        out += '<g class="' + (r.c.getAttribute('data-z') === iso.getAttribute('data-focus') ? 'is-on' : '') + '"><polyline points="' + f(r.x) + ',' + f(r.y) + ' ' + f(mx) + ',' + f(r.y) + ' ' + f(x2) + ',' + f(y) + '"/><path d="M' + f(r.x - 4) + ' ' + f(r.y) + 'h8M' + f(r.x) + ' ' + f(r.y - 4) + 'v8"/></g>';
      });
      if (!focused && !moving) iso._rest = { key: restKey, x0: x0, ys: ys };
      // The stack and its names together centred across the card: moved by what the names add on the right. Once per card
      // size and spread (exploded or stacked): a layer picked, lifting, never moves the drawing.
      if (!iso._centring && !focused && !moving && iso._centredKey !== restKey) {
        var st = iso.querySelector('.cc-bk-dp-stack'), lo = 1e9, hi = -1e9;
        Array.prototype.forEach.call(iso.querySelectorAll('.cc-bk-dp-plane'), function (p) { var q = p.getBoundingClientRect(); lo = Math.min(lo, q.left - box.left); });
        rows.forEach(function (r) { hi = Math.max(hi, r.c.getBoundingClientRect().right - box.left); });
        var dx = box.width / 2 - (lo + hi) / 2;   /* the drawing and its names, one block, centred in the card */
        var room = box.width - gap * 8, span = hi - lo;
        if (st && span > room + 1) { iso._fit = Math.max(0.4, (iso._fit || 1) * room / span * 0.96); st.style.scale = iso._fit.toFixed(3); iso._centring = true; dpLeads(iso); iso._centring = false; iso._rest = null; dpLeads(iso); return; }   /* too wide with its names: smaller, then centred again */
        if (st && Math.abs(dx) > 1) { iso._dx = (iso._dx || 0) + dx; var ty = (getComputedStyle(st).translate || '').split(' ')[1] || '0px'; st.style.translate = Math.round(iso._dx) + 'px ' + ty;   /* across only: the height is dpPlace's */ iso._centring = true; dpLeads(iso); iso._centring = false; return; }
        iso._centredKey = restKey;   // centred: kept until the card's size or spread changes
      }
      svg.innerHTML = out;
    };
    // The frame round the preview at the drawing's scale (its header, 9% of the preview's height, is Figma's 80px one).
    var dpK = function (h) { return Math.min(1, h * 0.09 / 80).toFixed(3); };
    var dpFrame = function () {
      Array.prototype.forEach.call(bkOut.querySelectorAll('.cc-bk-t.cc-bk-dp'), function (b) { var sc = b.querySelector('.cc-bk-dp-scene'), h = sc ? sc.offsetHeight : 0; if (h) { b.style.setProperty('--dp-kn', dpK(h)); sc.style.setProperty('--dp-k', dpK(h)); } });
      Array.prototype.forEach.call(bkOut.querySelectorAll('.cc-bk-dp-plane'), function (p) { if (p.offsetHeight) p.style.setProperty('--dp-k', dpK(p.offsetHeight)); });
    };
    // Each drawing's names placed again whenever its card changes size or its planes finish moving: the drawing and its
    // names stay one block, centred, whatever laid the card out last (a font, the window, a panel).
    var dpWatch = function (iso) {
      if (iso._dpWatched) return; iso._dpWatched = true;
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { dpLeads(iso); }).observe(iso);
      // The layers spread with transitions of their own: the names follow once each has arrived (one placing per frame),
      // and once more after the longest, should a transition never end (a hidden tab).
      var queued = 0, again = function () { if (queued) return; queued = setTimeout(function () { queued = 0; dpLeads(iso); }, 16); };
      // While they move, the names move with them, frame by frame.
      var until = 0, follow = function () { var go = !until; until = performance.now() + 450; if (go) (function tick() { dpLeads(iso, true); if (performance.now() < until) requestAnimationFrame(tick); else until = 0; })(); };
      var mine = function (e) { return e.target === st || (e.target.classList && e.target.classList.contains('cc-bk-dp-plane')); };
      var st = iso.querySelector('.cc-bk-dp-stack');
      if (st) { st.addEventListener('transitionstart', function (e) { if (mine(e)) follow(); }); ['transitionend', 'transitioncancel'].forEach(function (t) { st.addEventListener(t, function (e) { if (mine(e)) again(); }); }); }
      setTimeout(again, 900);
    };
    var dpLeadsAll = function () { dpFrame(); Array.prototype.forEach.call(bkOut.querySelectorAll('.cc-bk-dp-iso'), function (iso) { dpWatch(iso); dpLeads(iso); }); };
    if (!bkOut._dpLeadsOn) { bkOut._dpLeadsOn = 1; window.addEventListener('resize', function () { dpLeadsAll(); }); }
    // ── How the icons are drawn, read from their pixels: the system's icons are outlined shapes, so the stroke, its ends
    // and its corners are measured, not read from attributes. Each icon is drawn ten times its size; its stroke is the
    // width most often crossed, row by row and column by column; its line, thinned to one pixel, gives an end (where
    // the line stops) and a corner (where it turns most sharply). An end or a corner is round when a disc of half the
    // stroke, rolled inside the shape, still covers it. → { id, w, end, corner, set } (units of the icon's own grid)
    // The magnified icon and its two lenses, drawn from iconAnatomy(): the icon on its grid at the left with a ring
    // where each lens looks and the stroke measured across its line; at the right each lens drawn large, the icon's own
    // pixel grid behind it, the cap's half-stroke circle and the corner's turn marked, named underneath.
    // narrow: a phone's arrangement, one above the other (the owner's, 7 December 2026: nothing on Identity scrolls
    // sideways): the squares and the lenses as they are, the icon's frame under them as wide as they are.
    function lensTile(an, sw, narrow) {
      var NS = narrow ? '-n' : '';
      var bx = an.box, z = Math.max(bx[2], bx[3]), big = 583 / z, VWd = narrow ? 760 : 1694, fL = narrow ? 52 : 815, fT = narrow ? 770 : 48, fW = narrow ? 656 : VWd - fL, fH = 583,   /* the frame: from beside the lenses to the drawing's right edge, the icon centred in it */
        frameX = fL + (fW - bx[2] * big) / 2, frameY = fT + (fH - bx[3] * big) / 2, ox = frameX - bx[0] * big, oy = frameY - bx[1] * big;
      var at = function (p) { return [ox + p[0] * big, oy + p[1] * big]; }, num = function (n) { return String(Math.round(n * 100) / 100); };
      // The icon's own drawing in the words' colour (its fills from a class would not reach a <use>).
      var body = String(document.getElementById(an.id).innerHTML).replace(/(fill|stroke)="(?!none)[^"]*"/gi, '$1="currentColor"').replace(/(fill|stroke):\s*(?!none)[^;"]+/gi, '$1:currentColor');
      // Drawn large, its stroke lighter than the icon's (read heavy at that size): 48% in the lenses, 62% in the big icon.
      // Each outline eaten into by a mask, square at its corners so an inside corner stays sharp, as drawn. The measures
      // below are of the stroke as drawn where they sit (cut and wd in the lenses, bigCut and bigWd on the big icon).
      var THIN = 0.48, cut = an.w * (1 - THIN) / 2, wd = an.w * THIN, BIG_THIN = 0.62, bigCut = an.w * (1 - BIG_THIN) / 2, bigWd = an.w * BIG_THIN;
      var icon = function (x, y, k, c) {
        if (c == null) c = cut;
        // One drawn with lines has no outline to eat into: its lines are drawn thinner, by as much.
        if (/stroke(="|:\s*)(?!none)/.test(body)) {
          var thin = 1 - 2 * c / an.w;
          return '<svg x="' + x + '" y="' + y + '" width="' + (bx[2] * k) + '" height="' + (bx[3] * k) + '" viewBox="' + bx.join(' ') + '" class="cc-bk-lens-icon" fill="currentColor" stroke-width="' + num(thin) + '" overflow="visible">' +
            body.replace(/(stroke-width(?:="|:\s*))([\d.]+)/g, function (all, at, n) { return at + num(n * thin); }) + '</svg>';
        }
        var m = 'cc-bk-lens-thin-' + (lensTile.n = (lensTile.n || 0) + 1);
        return '<svg x="' + x + '" y="' + y + '" width="' + (bx[2] * k) + '" height="' + (bx[3] * k) + '" viewBox="' + bx.join(' ') + '" class="cc-bk-lens-icon" fill="currentColor" overflow="visible">' +
          '<mask id="' + m + '" maskUnits="userSpaceOnUse" x="' + (bx[0] - bx[2]) + '" y="' + (bx[1] - bx[3]) + '" width="' + (bx[2] * 3) + '" height="' + (bx[3] * 3) + '"><g style="color:#fff">' + body + '</g><g class="cc-bk-lens-erode" style="color:#000;--bk-line-w:' + (c * 2) + 'px">' + body + '</g></mask>' +
          '<g mask="url(#' + m + ')">' + body + '</g></svg>';
      };
      var gridLines = function (x0, y0, x1, y1, step, cls) { var g = ''; for (var gx = x0; gx <= x1 + 0.1; gx += step) g += '<line x1="' + gx + '" y1="' + y0 + '" x2="' + gx + '" y2="' + y1 + '"/>'; for (var gy = y0; gy <= y1 + 0.1; gy += step) g += '<line x1="' + x0 + '" y1="' + gy + '" x2="' + x1 + '" y2="' + gy + '"/>'; return '<g class="' + cls + '">' + g + '</g>'; };
      // The stroke's edges and the gap's tips where the thinner stroke has them: each edge half the cut in, each tip half the cut back.
      var edgesAt = function (t) { return an.thick && [0, 1].map(function (k) { var e = k ? an.thick.e2 : an.thick.e1, o2 = k ? an.thick.e1 : an.thick.e2; return [e[0] + (o2[0] - e[0]) / 2 * (1 - t), e[1] + (o2[1] - e[1]) / 2 * (1 - t)]; }); }, thickAt = edgesAt(THIN);
      var gapAt = an.gap && (function () { var a = an.gap.a, b = an.gap.b, d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / d * cut, uy = (b[1] - a[1]) / d * cut; return [[a[0] - ux, a[1] - uy], [b[0] + ux, b[1] + uy]]; })();
      // The join's two outer edges, where they meet, moved in toward its curve's centre.
      var cornerEdge = function (c) {
        if (c == null) c = cut;
        var oo = an.corner.o, ta = an.corner.ta, tb = an.corner.tb, sideX = Math.abs(ta[0] - oo[0]) > Math.abs(ta[1] - oo[1]), p = [sideX ? ta[0] : tb[0], sideX ? tb[1] : ta[1]];
        return [p[0] + Math.sign(oo[0] - p[0]) * c, p[1] + Math.sign(oo[1] - p[1]) * c];
      };
      // The construction line tidied once, for the frame and the lenses: a scrap shorter than the stroke is wide (a
      // corner's pixel left by the thinning, drawn as a stray triangle) dropped, and a line that stops short of the turn it
      // runs into (the thinning breaks near a junction) carried on to the nearest line or turn within a stroke and a half.
      if (an.build && !an.build.tidy) {
        var bLen = function (ps) { var n = 0; for (var k = 1; k < ps.length; k++) n += Math.hypot(ps[k][0] - ps[k - 1][0], ps[k][1] - ps[k - 1][1]); return n; };
        var bPaths = an.build.paths.filter(function (ps) { return ps.length > 1 && bLen(ps) >= an.w; }).map(function (ps) { return ps.slice(); });
        var nearOf = function (p, skip) {
          var best = null, d0 = an.w * 1.5;
          an.build.turns.forEach(function (t) { var d = Math.hypot(t[0] - p[0], t[1] - p[1]); if (d > 1e-6 && d < d0) { d0 = d; best = t; } });
          bPaths.forEach(function (ps, j) { if (j === skip) return; ps.forEach(function (t) { var d = Math.hypot(t[0] - p[0], t[1] - p[1]); if (d > 1e-6 && d < d0) { d0 = d; best = t; } }); });
          return best;
        };
        var atEnd = function (p) { return an.build.ends.some(function (e) { return Math.hypot(e[0] - p[0], e[1] - p[1]) < an.w * 0.75; }); };
        bPaths.forEach(function (ps, j) {
          [0, 1].forEach(function (side) { var p = side ? ps[ps.length - 1] : ps[0]; if (atEnd(p)) return; var q = nearOf(p, j); if (q) { if (side) ps.push(q); else ps.unshift(q); } });
        });
        an.build.paths = bPaths; an.build.tidy = true;
      }
      // Two by two at the left, the icon at the right, as they sit on it: the corner and the open gap above, the stroke's thickness and the end below.
      // Four attributes for every icon: its join, its stroke (open where the line breaks, closed where it never does), its
      // weight and its cap. The closed stroke is shown on the middle of the icon's longest line.
      var longest = an.build && an.build.paths.slice().sort(function (a, b) { return b.length - a.length; })[0];
      var closedAt = !an.gap && longest && longest.length > 2 ? longest[Math.floor(longest.length / 2)] : null;
      var lenses = [an.corner && { p: an.corner.at, kind: 'corner', round: an.corner.round }, an.gap ? { p: an.gap.at, kind: 'gap' } : closedAt && { p: closedAt, kind: 'closed' }, an.thick && { p: an.thick.at, kind: 'thick' }, an.end && { p: an.end.at, kind: 'end', round: an.end.round }].filter(Boolean);
      var R = 55, LR = 95, out = '', caps = '', VW = VWd, VH = narrow ? fT + fH + 48 : 680;
      // The icon, large, on its pixel grid inside its own box.
      // Its frame is drawn by the page (lensFrame below), in the brand's own corner radius.
      out += icon(frameX, frameY, big, bigCut);
      // The construction line over it: the line each stroke is drawn on, a ring at each end, a dot at each turn.
      if (an.build) {
        // Drawn through its points as they are: a straight stays straight, a rounded turn is its many short steps.
        var curve = function (ps) { return ps.map(function (p, k) { var c = at(p); return (k ? 'L' : 'M') + c[0].toFixed(2) + ' ' + c[1].toFixed(2); }).join(''); };
        out += '<g class="cc-bk-lens-build">' + an.build.paths.map(function (ps) { return '<path d="' + curve(ps) + '"/>'; }).join('') + '</g>' +
          an.build.ends.map(function (p) { var c = at(p); return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (an.w * big * 0.3) + '" class="cc-bk-lens-end"/>'; }).join('') +
          an.build.turns.map(function (p) { var c = at(p); return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (an.w * big * 0.22) + '" class="cc-bk-lens-turn"/>'; }).join('');
      }
      lenses.forEach(function (l) { var c = at(l.p); out += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + R + '" class="cc-bk-lens-ring"/>'; });
      // Each lens, large, side by side beside the icon: the icon drawn so the point sits in the middle, clipped to the
      // circle, its name and what it shows under it.
      // One scale for all four, so the stroke is as thick in each: the one that holds both ends of the gap, if smaller.
      // A sharp join's point as the lens draws it (thinned by cut: a point moves in by cut / sin of half its angle, along
      // the bisector toward the turn), the lens centred just inside it, so the point itself is what it shows (the owner's,
      // 7 December 2026: on the bend's middle, the point sat at the lens's edge and its dot halfway in, on nothing).
      var sharpAt = an.corner && !an.corner.round && an.corner.tip && (function () { var t = an.corner.tip, a = an.corner.at, d = Math.hypot(a[0] - t[0], a[1] - t[1]) || 1, u = [(a[0] - t[0]) / d, (a[1] - t[1]) / d], m = Math.min(d, cut / Math.max(0.2, an.corner.sn || 0.7)); return { tip: [t[0] + u[0] * m, t[1] + u[1] * m], u: u }; })();
      var lensZoom = Math.min(LR * 2 / (an.w * 3.2), an.gap ? LR * 1.8 / (an.gap.gap + cut * 2 + wd) : Infinity);
      lenses.forEach(function (l, i) {
        // The group, lenses and their words, centred on the icon's frame.
        var colW = narrow ? LR * 2 + 40 : LR * 2 + 80, rowH = LR * 2 + 95 + 28 + (narrow ? 50 : 0), cx = (narrow ? 310 : 345) + (i % 2) * colW, cy = 57 + Math.max(0, 2 - Math.ceil(lenses.length / 2)) * rowH / 2 + LR + Math.floor(i / 2) * rowH, id = 'cc-bk-lens-' + i + NS;   // one row of lenses centred in the drawing's height, as two rows are: at the top, it left the bottom half empty (the owner's, 6 December 2026)
        var zoom = lensZoom;
        if (l.kind === 'corner' && sharpAt) { var inset = LR * 0.3 / zoom; l.p = [sharpAt.tip[0] + sharpAt.u[0] * inset, sharpAt.tip[1] + sharpAt.u[1] * inset]; }
        var on = function (p) { return [cx + (p[0] - l.p[0]) * zoom, cy + (p[1] - l.p[1]) * zoom]; };
        // The icon's own pixel grid: a line at each whole unit of its drawing.
        // The grid, half a stroke apart, laid on the stroke's own edges: a line runs along each edge of a straight stretch.
        // Anchored on the edge this lens shows: the cap's centre (its edges and tip half a stroke out), the gap's first tip
        // and the line's middle, the thickness's edge, the join's two outer edges.
        var step = wd / 2, anchor = l.p;
        if (l.kind === 'thick') anchor = thickAt[0];
        else if (l.kind === 'gap') anchor = gapAt[0];
        else if (l.kind === 'corner' && an.corner.ta) anchor = cornerEdge();
        var ga = on(anchor), gs = step * zoom, gx0 = ga[0] - Math.ceil((ga[0] - (cx - LR)) / gs) * gs, gy0 = ga[1] - Math.ceil((ga[1] - (cy - LR)) / gs) * gs;
        var g0 = gridLines(gx0, gy0, cx + LR, cy + LR, gs, 'cc-bk-lens-grid');
        var o = on([bx[0], bx[1]]);
        out += '<clipPath id="' + id + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + LR + '"/></clipPath>' +
          '<g clip-path="url(#' + id + ')"><rect x="' + (cx - LR) + '" y="' + (cy - LR) + '" width="' + (LR * 2) + '" height="' + (LR * 2) + '" class="cc-bk-lens-ground"/>' + g0 + icon(o[0], o[1], zoom) + '</g>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="' + LR + '" class="cc-bk-lens-ring"/>';
        // The cap: a circle as wide as the stroke on the cap's centre. The join: the circle its outer curve is drawn on.
        if (l.kind === 'end' && l.round) out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (((an.end.wid || an.w) / 2 - cut) * zoom) + '" class="cc-bk-lens-mark"/><circle cx="' + cx + '" cy="' + cy + '" r="8" class="cc-bk-lens-dot"/>';
        if (l.kind === 'corner') {
          if (an.corner.r > an.w * 0.1 && an.corner.ta) {
            // The outer curve itself, dashed over it from one arm's edge to the other's.
            // Drawn just outside the curve, on its centre, so the dashes are not lost on the edge.
            var oc = on(an.corner.o), rr = Math.max(an.corner.r - cut, 0) * zoom + 6, grow = function (p) { var q = on(p), k = rr / (Math.hypot(q[0] - oc[0], q[1] - oc[1]) || 1); return [oc[0] + (q[0] - oc[0]) * k, oc[1] + (q[1] - oc[1]) * k]; };
            var p1 = grow(an.corner.ta), p2 = grow(an.corner.tb), sw = ((p1[0] - oc[0]) * (p2[1] - oc[1]) - (p1[1] - oc[1]) * (p2[0] - oc[0])) > 0 ? 1 : 0;
            out += '<path d="M' + p1[0] + ' ' + p1[1] + ' A' + rr + ' ' + rr + ' 0 0 ' + sw + ' ' + p2[0] + ' ' + p2[1] + '" class="cc-bk-lens-mark"/>';
          } else { var tp0 = sharpAt ? on(sharpAt.tip) : [cx, cy]; out += '<circle cx="' + tp0[0] + '" cy="' + tp0[1] + '" r="8" class="cc-bk-lens-dot"/>'; }   // on the drawn point
        }
        if (l.kind === 'gap') {
          // The gap measured tip to tip.
          var t1 = on(gapAt[0]), t2 = on(gapAt[1]), gx = t2[0] - t1[0], gy = t2[1] - t1[1], gd = Math.hypot(gx, gy) || 1, vx = gx / gd, vy = gy / gd, nx = -vy * 20, ny = vx * 20;
          out += '<g class="cc-bk-lens-measure"><line x1="' + t1[0] + '" y1="' + t1[1] + '" x2="' + t2[0] + '" y2="' + t2[1] + '"/>' +
            '<line x1="' + (t1[0] - nx) + '" y1="' + (t1[1] - ny) + '" x2="' + (t1[0] + nx) + '" y2="' + (t1[1] + ny) + '"/><line x1="' + (t2[0] - nx) + '" y1="' + (t2[1] - ny) + '" x2="' + (t2[0] + nx) + '" y2="' + (t2[1] + ny) + '"/></g>';
        }
        if (l.kind === 'thick') {
          // The stroke measured edge to edge, across the line.
          var k1 = on(thickAt[0]), k2 = on(thickAt[1]), dx3 = an.thick.dir[0] * 28, dy3 = an.thick.dir[1] * 28;
          out += '<g class="cc-bk-lens-measure"><line x1="' + k1[0] + '" y1="' + k1[1] + '" x2="' + k2[0] + '" y2="' + k2[1] + '"/>' +
            '<line x1="' + (k1[0] - dx3) + '" y1="' + (k1[1] - dy3) + '" x2="' + (k1[0] + dx3) + '" y2="' + (k1[1] + dy3) + '"/><line x1="' + (k2[0] - dx3) + '" y1="' + (k2[1] - dy3) + '" x2="' + (k2[0] + dx3) + '" y2="' + (k2[1] + dy3) + '"/></g>';
        }
        if (l.kind === 'closed') {
          // The line's own centre, dashed through the lens: it runs on, with no break, from edge to edge.
          // Smoothed first: the thinned line steps pixel by pixel, and at the lens's zoom its stairs read as a crooked line.
          var sm = longest;
          for (var it = 0; it < 3; it++) sm = sm.map(function (p, k) { if (!k || k === sm.length - 1) return p; var a0 = sm[Math.max(0, k - 2)], a1 = sm[k - 1], a3 = sm[k + 1], a4 = sm[Math.min(sm.length - 1, k + 2)]; return [(a0[0] + a1[0] + p[0] + a3[0] + a4[0]) / 5, (a0[1] + a1[1] + p[1] + a3[1] + a4[1]) / 5]; });
          var sc = sm.map(on), dd = 'M' + sc[0][0].toFixed(1) + ' ' + sc[0][1].toFixed(1);
          for (var k4 = 1; k4 < sc.length - 1; k4++) dd += ' Q' + sc[k4][0].toFixed(1) + ' ' + sc[k4][1].toFixed(1) + ' ' + ((sc[k4][0] + sc[k4 + 1][0]) / 2).toFixed(1) + ' ' + ((sc[k4][1] + sc[k4 + 1][1]) / 2).toFixed(1);
          dd += ' L' + sc[sc.length - 1][0].toFixed(1) + ' ' + sc[sc.length - 1][1].toFixed(1);
          out += '<path clip-path="url(#' + id + ')" class="cc-bk-lens-mark" fill="none" d="' + dd + '"/>';
        }
        var title = l.kind === 'end' ? (l.round ? 'Round cap' : 'Flat cap') : l.kind === 'gap' ? 'Open stroke' : l.kind === 'closed' ? 'Closed stroke' : l.kind === 'thick' ? 'Even stroke' : (l.round ? 'Round join' : 'Sharp join');
        // Said in words, no measures: what a person sees.
        var sub = l.kind === 'end' ? (l.round ? 'the line ends, in a soft round tip' : 'the line ends, cut square')
          : l.kind === 'gap' ? 'the line breaks, then starts again'
          : l.kind === 'closed' ? 'the line runs on, unbroken'
          : l.kind === 'thick' ? (an.set.sameW === an.set.read ? 'one weight, on every icon' : 'one weight, all along the line')
          : (l.round ? 'turns in a curve, no sharp points' : 'turns to a point, no curve');
        // Its name and what it shows under it, in the page's own text sizes (laid over the drawing, not scaled with it).
        caps += '<div class="cc-bk-lens-cap" style="left:' + (cx / VW * 100) + '%;top:' + ((cy + LR + 20) / VH * 100) + '%"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>';
      });
      // The icon's frame, drawn by the page at its own size (so its dashes keep their spacing and its corner the brand's
      // radius), with a grid behind the icon half a stroke apart, laid on the icon's own outer edges, clipped to the frame.
      var gStep = bigWd / 2, gAt = an.thick ? edgesAt(BIG_THIN)[0] : an.end ? an.end.at : [bx[0], bx[1]];
      if (an.corner && an.corner.ta) gAt = cornerEdge(bigCut);
      var gLines = '', pct = function (v, o, n) { return ((v - o) / n * 100) + '%'; }, fb = [(fL - ox) / big, (fT - oy) / big, fW / big, fH / big];   /* the frame, in the icon's units */
      for (var gv = gAt[0] - Math.floor((gAt[0] - fb[0]) / gStep) * gStep; gv <= fb[0] + fb[2] + 1e-6; gv += gStep) gLines += '<line x1="' + pct(gv, fb[0], fb[2]) + '" y1="0" x2="' + pct(gv, fb[0], fb[2]) + '" y2="100%"/>';
      for (var gh = gAt[1] - Math.floor((gAt[1] - fb[1]) / gStep) * gStep; gh <= fb[1] + fb[3] + 1e-6; gh += gStep) gLines += '<line x1="0" y1="' + pct(gh, fb[1], fb[3]) + '" x2="100%" y2="' + pct(gh, fb[1], fb[3]) + '"/>';
      var lensFrame = '<div class="cc-bk-lens-frame" style="left:' + (fL / VW * 100) + '%;top:' + (fT / VH * 100) + '%;width:' + (fW / VW * 100) + '%;height:' + (fH / VH * 100) + '%">' +
        '<svg aria-hidden="true"><clipPath id="cc-bk-lens-clip' + NS + '"><rect width="100%" height="100%"/></clipPath><g clip-path="url(#cc-bk-lens-clip' + NS + ')" class="cc-bk-lens-fgrid">' + gLines + '</g><rect width="100%" height="100%" class="cc-bk-lens-fline"/></svg>' +
        '<span class="cc-bk-lens-name">' + esc(String(an.id).replace(/^(ic|icons?)[-_]/i, '').replace(/^[smlx]{1,2}-/i, '').replace(/-[smlx]{1,2}$/i, '') + ' icon') + '</span></div>';   // the icon's name, inside its frame, said as an icon's: alone ("reset") it read as a button (the owner's, 6 December 2026)
      // The colour squares, stacked at the left, the icon in each: drawn by the page, in the brand's corner radius.
      var sq = 105, sqGap = (583 - 117 * 4) / 3, sqTop = 48 + (583 - (sq * 4 + sqGap * 3)) / 2, squares = (sw || []).slice(0, 4).map(function (o, k) {
        return '<div class="cc-bk-lens-sw" style="left:' + ((105 - sq / 2) / VW * 100) + '%;top:' + ((sqTop + k * (sq + sqGap)) / VH * 100) + '%;width:' + (sq / VW * 100) + '%;height:' + (sq / VH * 100) + '%;background:' + esc(o.bg) + ';color:' + esc(o.fg) + '"><svg viewBox="' + bx.join(' ') + '" fill="currentColor" aria-hidden="true">' + body + '</svg></div>';
      }).join('');
      return '<div class="cc-bk-lens-wrap' + (narrow ? ' cc-bk-lens-wrap--narrow' : ' cc-bk-lens-wrap--wide') + '">' + squares + lensFrame + '<svg class="cc-bk-geo cc-bk-lens" viewBox="0 0 ' + VW + ' ' + VH + '" aria-hidden="true" data-stroke="' + an.w + '" data-cap="' + (an.end ? (an.end.round ? 'round' : 'flat') : '') + '" data-join="' + (an.corner ? (an.corner.round ? 'round' : 'sharp') : '') + '" data-gap="' + (an.gap ? num(an.gap.gap) : '') + '">' + out + '</svg>' + caps + '</div>';
    }
    var anatomyCache = {};
    function iconAnatomy(ids) {
      var key = ids.join('|'); if (anatomyCache[key] !== undefined) return anatomyCache[key];
      var S = 10, cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
      var read = function (id) {
        var sym = document.getElementById(id); if (!sym) return null;
        var vb = (sym.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number), W = Math.round(vb[2] * S), H = Math.round(vb[3] * S);
        if (!(W > 0 && H > 0) || W > 1200 || H > 1200) return null;
        cv.width = W; cv.height = H; ctx.clearRect(0, 0, W, H);
        var drawn = 0;
        Array.prototype.forEach.call(sym.querySelectorAll('path,circle,rect,ellipse,polygon,polyline,line'), function (el) {
          var attr = function (k) { for (var n = el; n && n !== sym.parentNode; n = n.parentNode) if (n.getAttribute && n.getAttribute(k) != null) return n.getAttribute(k); return null; };
          var fill = attr('fill'), stroke = attr('stroke'), sw = parseFloat(attr('stroke-width')) || 1, p = new Path2D(), g = function (k) { return parseFloat(el.getAttribute(k)) || 0; };
          var t = el.tagName.toLowerCase();
          if (t === 'path') p = new Path2D(el.getAttribute('d') || '');
          else if (t === 'circle') p.arc(g('cx'), g('cy'), g('r'), 0, 2 * Math.PI);
          else if (t === 'ellipse') p.ellipse(g('cx'), g('cy'), g('rx'), g('ry'), 0, 0, 2 * Math.PI);
          else if (t === 'rect') { if (p.roundRect) p.roundRect(g('x'), g('y'), g('width'), g('height'), g('rx') || g('ry')); else p.rect(g('x'), g('y'), g('width'), g('height')); }
          else if (t === 'line') { p.moveTo(g('x1'), g('y1')); p.lineTo(g('x2'), g('y2')); }
          else { var pts = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); for (var i = 0; i + 1 < pts.length; i += 2) p[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); if (t === 'polygon') p.closePath(); }
          ctx.setTransform(S, 0, 0, S, -vb[0] * S, -vb[1] * S);
          // Moved by its own transform and by each group's around it, the outermost first.
          var tfs = []; for (var up = el; up && up !== sym; up = up.parentNode) if (up.getAttribute('transform')) tfs.unshift(up.getAttribute('transform'));
          tfs.forEach(function (tf) { try { var m = new DOMMatrix(tf.replace(/(\d)\s+(?=[-\d.])/g, '$1,')); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f); } catch (e) { /* drawn without it */ } });
          ctx.fillStyle = ctx.strokeStyle = '#000';
          if (stroke && stroke !== 'none') { ctx.lineWidth = sw; ctx.lineCap = attr('stroke-linecap') || 'butt'; ctx.lineJoin = attr('stroke-linejoin') || 'miter'; ctx.stroke(p); drawn++; }
          if (fill !== 'none' || !stroke || stroke === 'none') { ctx.fill(p, attr('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero'); drawn++; }
        });
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (!drawn) return null;
        var px = ctx.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H), count = 0;
        for (var i = 0; i < W * H; i++) if (px[i * 4 + 3] > 127) { on[i] = 1; count++; }
        if (!count) return null;
        // The stroke: the run most often crossed (a filled area or a slanted line crosses wider, and less often).
        var runs = {}, tally = function (len) { if (len >= 3 && len < W / 4) runs[len] = (runs[len] || 0) + 1; };
        for (var y = 0; y < H; y++) { var r = 0; for (var x = 0; x <= W; x++) { if (x < W && on[y * W + x]) r++; else { tally(r); r = 0; } } }
        for (var x2 = 0; x2 < W; x2++) { var r2 = 0; for (var y2 = 0; y2 <= H; y2++) { if (y2 < H && on[y2 * W + x2]) r2++; else { tally(r2); r2 = 0; } } }
        var best = 0, bestN = 0;
        Object.keys(runs).forEach(function (k) { var n = (runs[k] || 0) + (runs[+k - 1] || 0) + (runs[+k + 1] || 0); if (n > bestN) { bestN = n; best = +k; } });
        if (!best) return null;
        // The stroke Figma gives it, else the one its code draws, else the one measured.
        var given = ((DATA.iconFigma || {})[id] || {}).stroke, line = sym.querySelector('[stroke-width]'), src = 'pixels', capIs = null, joinIs = null;
        var w = Math.round(best / S * 4) / 4;
        if (given) { w = given.weight; capIs = given.cap; joinIs = given.join; src = 'figma'; }
        else if (line && parseFloat(line.getAttribute('stroke-width')) > 0) { w = parseFloat(line.getAttribute('stroke-width')); capIs = line.getAttribute('stroke-linecap') || 'butt'; joinIs = line.getAttribute('stroke-linejoin') || 'miter'; src = 'code'; }
        // Thinned to one pixel (Zhang and Suen).
        var sk = on.slice(), nb = function (a, x, y) { return [a[(y - 1) * W + x], a[(y - 1) * W + x + 1], a[y * W + x + 1], a[(y + 1) * W + x + 1], a[(y + 1) * W + x], a[(y + 1) * W + x - 1], a[y * W + x - 1], a[(y - 1) * W + x - 1]]; };
        for (var it = 0, changed = true; changed && it < 60; it++) {
          changed = false;
          for (var pass = 0; pass < 2; pass++) {
            var del = [];
            for (var yy = 1; yy < H - 1; yy++) for (var xx = 1; xx < W - 1; xx++) {
              if (!sk[yy * W + xx]) continue;
              var P = nb(sk, xx, yy), B = P.reduce(function (a, v) { return a + v; }, 0); if (B < 2 || B > 6) continue;
              var A = 0; for (var k = 0; k < 8; k++) if (!P[k] && P[(k + 1) % 8]) A++; if (A !== 1) continue;
              if (pass === 0 ? (P[0] * P[2] * P[4] || P[2] * P[4] * P[6]) : (P[0] * P[2] * P[6] || P[0] * P[4] * P[6])) continue;
              del.push(yy * W + xx);
            }
            if (del.length) { changed = true; del.forEach(function (q) { sk[q] = 0; }); }
          }
        }
        var nbs = function (q) { var x = q % W, y = (q - x) / W, out = []; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; var X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && sk[Y * W + X]) out.push(Y * W + X); } return out; };
        // Walk k steps along the line from q, away from where it came: the point reached (or null at a fork).
        // Two next pixels side by side are one line turning (the thinning leaves a step); apart, a fork.
        var walk = function (q, from, k, least) {
          var prev = from, cur = q, dist = function (m, o) { return Math.hypot(m % W - o % W, Math.floor(m / W) - Math.floor(o / W)); };
          for (var s = 0; s < k; s++) {
            var n = nbs(cur).filter(function (m) { return m !== prev && nbs(prev).indexOf(m) < 0; });
            if (n.length > 1 && n.every(function (m) { return n.every(function (o) { return o === m || dist(m, o) < 1.5; }); })) n = [n.sort(function (x, y) { return dist(y, prev) - dist(x, prev); })[0]];
            if (n.length !== 1) return least && s >= least ? cur : null;   // a fork: far enough, where it is
            prev = cur; cur = n[0];
          }
          return cur;
        };
        // A turn is read two strokes along each way (a wide rounded corner only shows its turn from that far), or as far as
        // the line goes before a fork, a stroke at least.
        var stepK = Math.max(4, Math.round(best * 2)), ends = [], corners = [];
        for (var q = 0; q < W * H; q++) {
          if (!sk[q]) continue;
          var n0 = nbs(q);
          if (n0.length === 1) { var far = walk(n0[0], q, Math.round(best)); if (far != null) ends.push({ q: q, toward: far }); }   // a spur from a square corner is shorter than the stroke
          else if (n0.length === 2) {
            var a = walk(n0[0], q, stepK, best), b = walk(n0[1], q, stepK, best); if (a == null || b == null) continue;
            var qx = q % W, qy = (q - qx) / W, ax = a % W - qx, ay = (a - a % W) / W - qy, bx = b % W - qx, by = (b - b % W) / W - qy;
            var cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
            if (cos > -0.35) corners.push({ q: q, cos: cos, a: a, b: b });   // turns by more than about 70 degrees
          }
        }
        // Round where a disc of half the stroke, rolled inside the shape, covers what is near the point.
        var R = Math.max(2, best / 2 - 0.75), disc = [];
        for (var dy = -Math.ceil(R); dy <= Math.ceil(R); dy++) for (var dx = -Math.ceil(R); dx <= Math.ceil(R); dx++) if (dx * dx + dy * dy <= R * R) disc.push([dx, dy]);
        var round = function (q) {
          var cx = q % W, cy = (q - cx) / W, half = Math.round(best * 1.5), fits = {}, lost = 0;
          var at = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && on[y * W + x]; };
          var ok = function (x, y) { var k = y * W + x; if (fits[k] === undefined) fits[k] = at(x, y) && disc.every(function (d) { return at(x + d[0], y + d[1]); }); return fits[k]; };
          for (var y = cy - half; y <= cy + half; y++) for (var x = cx - half; x <= cx + half; x++) {
            if (!at(x, y)) continue;
            if (!disc.some(function (d) { return ok(x + d[0], y + d[1]); })) lost++;
          }
          return lost < 0.15 * R * R;   // a square corner loses about 0.2 R² each
        };
        var pt = function (q) { var x = q % W; return [(x + 0.5) / S + vb[0], ((q - x) / W + 0.5) / S + vb[1]]; };
        var toU = function (x, y) { return [x / S + vb[0], y / S + vb[1]]; }, cen = function (q) { return [q % W + 0.5, Math.floor(q / W) + 0.5]; };
        var unit = function (x, y) { var d = Math.hypot(x, y) || 1; return [x / d, y / d]; };
        // Sub-pixel: how much of a point the drawing covers (its edges are anti-aliased), and how far along a direction an
        // edge is crossed, so a mark lands on the stroke's real edge, not on the pixel next to it.
        var cover = function (x, y) {
          var x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
          var g = function (X, Y) { return X < 0 || Y < 0 || X >= W || Y >= H ? 0 : px[(Y * W + X) * 4 + 3] / 255; };
          return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy;
        };
        var cross = function (x, y, ux, uy, max) {
          var prev = cover(x, y), inside = prev >= 0.5;
          for (var t = 0.25; t <= max; t += 0.25) { var c = cover(x + ux * t, y + uy * t); if ((c >= 0.5) !== inside) return t - 0.25 + 0.25 * (prev - 0.5) / ((prev - c) || 1); prev = c; }
          return null;
        };
        // The middle of the stroke across a point inside it, and its width there.
        // Only a clean cross-section counts: one as wide as the stroke (not into a curve or a crossing line).
        var across = function (x, y, u) {
          if (cover(x, y) < 0.5) return null;
          var t1 = cross(x, y, -u[1], u[0], best * 2), t2 = cross(x, y, u[1], -u[0], best * 2);
          if (t1 == null || t2 == null || Math.abs(t1 + t2 - best) > best * 0.12) return null;
          return { x: x - u[1] * (t1 - t2) / 2, y: y + u[0] * (t1 - t2) / 2, w: t1 + t2 };
        };
        corners.sort(function (a, b) { return b.cos - a.cos; });
        // The cap's centre: half a stroke back from the tip, the tip found by going on along the line until the shape stops
        // (thinning stops the line short of it, by an amount that varies).
        var capAt = function (e) {
          var ex = e.q % W, ey = (e.q - ex) / W, tx = e.toward % W, ty = (e.toward - tx) / W, dx = ex - tx, dy = ey - ty, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, t = 0;
          while (t < best * 2) { var X = Math.round(ex + ux * (t + 0.5)), Y = Math.round(ey + uy * (t + 0.5)); if (X < 0 || Y < 0 || X >= W || Y >= H || !on[Y * W + X]) break; t += 0.5; }
          var c = t - best / 2;
          return [(ex + ux * c) / S + vb[0], (ey + uy * c) / S + vb[1]];
        };
        // An end, exactly: the line's middle read across it a stroke and two strokes back, its tip where the shape stops
        // along that middle, the cap's centre half its width back from the tip.
        var endAt = function (e) {
          var c0 = capAt(e), C = [(c0[0] - vb[0]) * S, (c0[1] - vb[1]) * S], tw = cen(e.toward), u = unit(C[0] - tw[0], C[1] - tw[1]);
          var m1 = across(C[0] - u[0] * best * 1.2, C[1] - u[1] * best * 1.2, u), m2 = across(C[0] - u[0] * best * 2.2, C[1] - u[1] * best * 2.2, u);
          if (m1 && m2) u = unit(m1.x - m2.x, m1.y - m2.y);
          var base = m1 || { x: C[0] - u[0] * best, y: C[1] - u[1] * best, w: best }, wid = m1 && m2 ? (m1.w + m2.w) / 2 : base.w;
          var t = cross(base.x, base.y, u[0], u[1], best * 4); if (t == null) t = best * 1.5;
          var T = [base.x + u[0] * t, base.y + u[1] * t];
          return { at: toU(T[0] - u[0] * wid / 2, T[1] - u[1] * wid / 2), tip: toU(T[0], T[1]), toward: toU(base.x, base.y), dir: u, wid: wid / S, mid: m1 };
        };
        // Each end once.
        var tips = [];
        ends.forEach(function (e) {
          var r = endAt(e);
          if (!tips.some(function (o) { return Math.hypot(o.at[0] - r.at[0], o.at[1] - r.at[1]) < w; })) { r.q = e.q; tips.push(r); }
        });
        // Where the line is open: two ends that face each other across a short gap (the nearest pair, the highest first).
        var gap = null;
        tips.forEach(function (a, i) { tips.slice(i + 1).forEach(function (b) {
          var dx = b.at[0] - a.at[0], dy = b.at[1] - a.at[1], d = Math.hypot(dx, dy) || 1;
          if (a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] > -0.8 || (dx * a.dir[0] + dy * a.dir[1]) / d < 0.8 || d > w * 6) return;
          // One line through both: its axis joins the two ends' middles, each tip found along it.
          var ta = a.tip, tb = b.tip;
          if (a.mid && b.mid) {
            var ax = unit(b.mid.x - a.mid.x, b.mid.y - a.mid.y), da = cross(a.mid.x, a.mid.y, ax[0], ax[1], best * 4), db = cross(b.mid.x, b.mid.y, -ax[0], -ax[1], best * 4);
            if (da != null && db != null) { ta = toU(a.mid.x + ax[0] * da, a.mid.y + ax[1] * da); tb = toU(b.mid.x - ax[0] * db, b.mid.y - ax[1] * db); }
          }
          var g = { a: a, b: b, ta: ta, tb: tb, mid: [(ta[0] + tb[0]) / 2, (ta[1] + tb[1]) / 2], gap: Math.round(Math.hypot(tb[0] - ta[0], tb[1] - ta[1]) * 4) / 4 };
          if (!gap || g.mid[1] < gap.mid[1] - w || (Math.abs(g.mid[1] - gap.mid[1]) <= w && g.gap < gap.gap)) gap = g;
        }); });
        // The cap: the lowest end not at the gap. The join: the turn nearest the top left, at its sharpest.
        var free = tips.filter(function (t) { return !gap || (t !== gap.a && t !== gap.b); });
        var low = (free.length ? free : tips).sort(function (a, b) { return b.at[1] - a.at[1]; })[0];
        var end = low ? { at: low.at, toward: low.toward, wid: low.wid, round: capIs ? capIs === 'round' : round(low.q) } : null;
        // The join shown is the icon's sharpest turn (an arrow's tip, not where its shaft bends into a curve), the one
        // furthest to the top left among turns as sharp: the top left alone once showed a gentle bend as a sharp join.
        var tl = corners.slice().sort(function (a, b) { if (Math.abs(b.cos - a.cos) > 0.1) return b.cos - a.cos; var p1 = pt(a.q), p2 = pt(b.q); return p1[0] + p1[1] - p2[0] - p2[1]; })[0], cq = null;
        if (tl) { var tp = pt(tl.q); cq = corners.filter(function (c) { var p2 = pt(c.q); return Math.hypot(p2[0] - tp[0], p2[1] - tp[1]) < w * 2; }).sort(function (a, b) { return b.cos - a.cos; })[0]; }
        // A turn, exactly: each arm's middle line read across it, where the two lines meet, the corner their outer edges
        // make, and how far in the drawing's outer curve starts from it along the turn's bisector: its radius, and centre.
        var turnAt = function (c) {
          // Each arm read at several distances out from the turn; the two farthest clean cross-sections give its line.
          var K = cen(c.q), arm = function (e) {
            var E = cen(e), u = unit(E[0] - K[0], E[1] - K[1]), ok = [];
            [1, 0.85, 0.7, 0.55, 0.4].forEach(function (f) { if (ok.length < 2) { var m = across(K[0] + (E[0] - K[0]) * f, K[1] + (E[1] - K[1]) * f, u); if (m) ok.push(m); } });
            if (ok.length === 2 && Math.hypot(ok[0].x - ok[1].x, ok[0].y - ok[1].y) > 2) u = unit(ok[0].x - ok[1].x, ok[0].y - ok[1].y);
            return ok[0] ? { x: ok[0].x, y: ok[0].y, u: u, w: ok[0].w } : null;
          };
          var A = arm(c.a), B = arm(c.b); if (!A || !B) return null;
          var den = A.u[0] * B.u[1] - A.u[1] * B.u[0]; if (Math.abs(den) < 0.2) return null;
          var tA = ((B.x - A.x) * B.u[1] - (B.y - A.y) * B.u[0]) / den, P = [A.x + A.u[0] * tA, A.y + A.u[1] * tA];
          var bis = unit(A.u[0] + B.u[0], A.u[1] + B.u[1]), half = Math.acos(Math.max(-1, Math.min(1, A.u[0] * B.u[0] + A.u[1] * B.u[1]))) / 2, sn = Math.sin(half) || 1, wid = (A.w + B.w) / 2;
          var Q = [P[0] - bis[0] * wid / 2 / sn, P[1] - bis[1] * wid / 2 / sn], d = cross(Q[0], Q[1], bis[0], bis[1], best * 6) || 0;
          var r = 1 / sn - 1 > 0.01 ? d / (1 / sn - 1) : 0, O = [Q[0] + bis[0] * r / sn, Q[1] + bis[1] * r / sn];
          // Where the curve meets each arm's outer edge (out from its centre, away from the other arm), and its middle.
          var out = function (u, v) { var k = u[0] * v[0] + u[1] * v[1]; return unit(-(v[0] - k * u[0]), -(v[1] - k * u[1])); }, nA = out(A.u, B.u), nB = out(B.u, A.u);
          var mr = Math.max(0, r - wid / 2);   // the lens on the middle of the stroke where it turns
          return { at: toU(O[0] - bis[0] * mr, O[1] - bis[1] * mr), tip: toU(Q[0], Q[1]), o: toU(O[0], O[1]), r: r / S, sn: sn, ta: toU(O[0] + nA[0] * r, O[1] + nA[1] * r), tb: toU(O[0] + nB[0] * r, O[1] + nB[1] * r), wid: wid / S };
        };
        var turn = cq ? turnAt(cq) : null;
        // A plain stretch of line, for its thickness: the straight point of the line farthest from every end and turn
        // whose cross-section is clean, read edge to edge.
        var keys = tips.map(function (t) { return t.at; }).concat(corners.map(function (c) { return pt(c.q); })), thick = null, far0 = 0;
        // Straight first; an icon with no straight stretch (all curves) is measured on its gentlest curve, so every icon
        // shows its weight (the owner's, 6 December 2026: four attributes for every icon).
        for (var pass3 = 0; pass3 < 2 && !thick; pass3++) for (var q3 = 0; q3 < W * H; q3++) {
          if (!sk[q3]) continue;
          var n3 = nbs(q3); if (n3.length !== 2) continue;
          var P3 = pt(q3), dmin = keys.reduce(function (m, k) { return Math.min(m, Math.hypot(k[0] - P3[0], k[1] - P3[1])); }, Infinity);
          if (dmin <= far0) continue;
          var a3 = walk(n3[0], q3, Math.round(best)), b3 = walk(n3[1], q3, Math.round(best)); if (a3 == null || b3 == null) continue;
          var K3 = cen(q3), A3 = cen(a3), B3 = cen(b3), ua3 = unit(A3[0] - K3[0], A3[1] - K3[1]), ub3 = unit(B3[0] - K3[0], B3[1] - K3[1]);
          if (ua3[0] * ub3[0] + ua3[1] * ub3[1] > (pass3 ? -0.9 : -0.985)) continue;   // straight there (or, on the second pass, gently curved)
          var u3 = unit(A3[0] - B3[0], A3[1] - B3[1]), m3 = across(K3[0], K3[1], u3); if (!m3) continue;
          far0 = dmin; thick = { at: toU(m3.x, m3.y), e1: toU(m3.x - u3[1] * m3.w / 2, m3.y + u3[0] * m3.w / 2), e2: toU(m3.x + u3[1] * m3.w / 2, m3.y - u3[0] * m3.w / 2), dir: u3, wid: m3.w / S };
        }
        // A sharp join's point, read from the icon's own shape: of the edge near the turn, the spot least filled round it
        // (an arrow's tip, where its shaft and both barbs meet, defeats any reading from two arms).
        var sharpTip = function (c) {
          var K = cen(c.q), R0 = Math.max(3, Math.round(best * 0.75)), R1 = Math.round(best * 2), bestF = 1, at = null;
          for (var yy = Math.max(1, Math.floor(K[1] - R1)); yy < Math.min(H - 1, K[1] + R1); yy++) for (var xx = Math.max(1, Math.floor(K[0] - R1)); xx < Math.min(W - 1, K[0] + R1); xx++) {
            var q = yy * W + xx; if (!on[q] || (on[q - 1] && on[q + 1] && on[q - W] && on[q + W])) continue;   // a filled pixel on the shape's edge
            var n = 0, f = 0;
            for (var dy = -R0; dy <= R0; dy++) for (var dx = -R0; dx <= R0; dx++) { if (dx * dx + dy * dy > R0 * R0) continue; var X = xx + dx, Y = yy + dy; n++; if (X >= 0 && Y >= 0 && X < W && Y < H && on[Y * W + X]) f++; }
            if (f / n < bestF) { bestF = f / n; at = [xx + 0.5, yy + 0.5]; }
          }
          return at && bestF < 0.3 ? toU(at[0], at[1]) : null;   // pointed: under a third of the disc round it filled (a straight edge fills half)
        };
        var cRound = cq ? (joinIs ? joinIs === 'round' : round(cq.q)) : false;   // a sharp join's dot on its point, where the arms' outer edges meet (the lens stays on the stroke's middle)
        var corner = cq ? { at: turn ? turn.at : pt(cq.q), tip: cRound ? null : (sharpTip(cq) || (turn && turn.tip)), r: turn ? turn.r : 0, sn: turn ? turn.sn : 0.7, o: turn && turn.o, ta: turn && turn.ta, tb: turn && turn.tb, round: cRound } : null;
        // The construction line: the thinned line traced into paths (a staircase pixel the thinning leaves is skipped),
        // a spur shorter than the stroke dropped, each end carried on to its cap's centre, and simplified to its corners
        // (Ramer-Douglas-Peucker, a twentieth of a unit). Its turns: one per corner, at its sharpest.
        // Only where the line sits a half stroke inside the shape (its exact distance to the outside, Felzenszwalb's
        // transform): the spurs thinning leaves toward a corner's outer point fall away.
        var INF = 1e9, dt = new Float64Array(W * H);
        for (var qd = 0; qd < W * H; qd++) dt[qd] = on[qd] ? INF : 0;
        var pass1 = function (f, n) {
          var d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
          for (var q = 1; q < n; q++) { var sx; do { var r = v[k]; sx = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); if (sx <= z[k]) k--; else break; } while (k >= 0); k++; v[k] = q; z[k] = sx; z[k + 1] = INF; }
          k = 0; for (var q2 = 0; q2 < n; q2++) { while (z[k + 1] < q2) k++; d[q2] = (q2 - v[k]) * (q2 - v[k]) + f[v[k]]; }
          return d;
        };
        for (var yy2 = 0; yy2 < H; yy2++) { var row = pass1(dt.subarray(yy2 * W, yy2 * W + W), W); for (var xx2 = 0; xx2 < W; xx2++) dt[yy2 * W + xx2] = row[xx2]; }
        for (var xx3 = 0; xx3 < W; xx3++) { var colv = new Float64Array(H); for (var yy3 = 0; yy3 < H; yy3++) colv[yy3] = dt[yy3 * W + xx3]; var cd = pass1(colv, H); for (var yy4 = 0; yy4 < H; yy4++) dt[yy4 * W + xx3] = cd[yy4]; }
        var deep2 = Math.pow(best * 0.42, 2), line = sk.slice();
        for (var qp = 0; qp < W * H; qp++) if (line[qp] && dt[qp] < deep2) line[qp] = 0;
        // One pixel wide everywhere: a pixel whose neighbours stay joined without it is dropped (a step, a two-pixel clump
        // on a slant), an end and a fork kept.
        for (var pass2 = 0, gone = 1; gone && pass2 < 8; pass2++) {
          gone = 0;
          for (var qs = 0; qs < W * H; qs++) {
            if (!line[qs]) continue;
            var xs = qs % W, ys = (qs - xs) / W, ring = [];
            for (var dy4 = -1; dy4 <= 1; dy4++) for (var dx4 = -1; dx4 <= 1; dx4++) { if (!dx4 && !dy4) continue; var rx4 = xs + dx4, ry4 = ys + dy4; if (rx4 >= 0 && ry4 >= 0 && rx4 < W && ry4 < H && line[ry4 * W + rx4]) ring.push([dx4, dy4]); }
            if (ring.length < 2) continue;
            var seen4 = [ring[0]], stack4 = [ring[0]];
            while (stack4.length) { var c4 = stack4.pop(); ring.forEach(function (o) { if (seen4.indexOf(o) < 0 && Math.abs(o[0] - c4[0]) <= 1 && Math.abs(o[1] - c4[1]) <= 1) { seen4.push(o); stack4.push(o); } }); }
            if (seen4.length === ring.length) { line[qs] = 0; gone = 1; }
          }
        }
        var lnb = function (q) { var x = q % W, y = (q - x) / W, o = []; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; var X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && line[Y * W + X]) o.push(Y * W + X); } return o; };
        var done = {}, runs = [];
        for (var qn = 0; qn < W * H; qn++) {
          if (!line[qn] || lnb(qn).length === 2) continue;
          lnb(qn).forEach(function (m) {
            if (done[qn + '>' + m]) return;
            var path = [qn, m], prev = qn, cur = m;
            while (lnb(cur).length === 2 && path.length < W * H) { var nx = lnb(cur).filter(function (o) { return o !== prev; })[0]; if (nx == null || nx === qn) break; path.push(nx); prev = cur; cur = nx; }
            done[qn + '>' + m] = done[cur + '>' + prev] = 1;
            runs.push(path);
          });
        }
        var tipOf = {}; tips.forEach(function (t) { tipOf[t.q] = t; });
        var simplify = function (pts, eps) {
          if (pts.length < 3) return pts;
          var a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9, far = 0, at = 0;
          for (var k = 1; k < pts.length - 1; k++) { var dd = Math.abs((pts[k][0] - a[0]) * dy - (pts[k][1] - a[1]) * dx) / L; if (dd > far) { far = dd; at = k; } }
          return far > eps ? simplify(pts.slice(0, at + 1), eps).slice(0, -1).concat(simplify(pts.slice(at), eps)) : [a, b];
        };
        // A spur (one free end, shorter than the stroke) is the thinning's, not the drawing's; a short stroke on its own is kept.
        var freeEnd = function (q) { return lnb(q).length === 1; }, endsAt = [];
        var stretch = function (r, k) { var q = r[k === 0 ? 0 : r.length - 1], deep = r[k === 0 ? Math.min(r.length - 1, Math.round(best)) : Math.max(0, r.length - 1 - Math.round(best))]; return tipOf[q] ? tipOf[q].at : endAt({ q: q, toward: deep }).at; };
        // Smoothed (the thinning steps a pixel at a time), then simplified.
        var smooth = function (pts) { return pts.map(function (p, k) { if (k < 2 || k > pts.length - 3) return p; var sx = 0, sy = 0; for (var j = -2; j <= 2; j++) { sx += pts[k + j][0]; sy += pts[k + j][1]; } return [sx / 5, sy / 5]; }); };
        var kept = runs.filter(function (r) {
          var fa = freeEnd(r[0]) && !tipOf[r[0]], fb = freeEnd(r[r.length - 1]) && !tipOf[r[r.length - 1]];
          return !((fa !== fb) && r.length < best);   // a piece between two forks stays, however short
        });
        // Each point is the stroke's true middle across it (sub-pixel), so a straight stretch is straight; where no clean
        // cross-section exists (at a fork), the line runs on straight to the fork.
        var rawPts = [], build = kept.map(function (r) {
          var pts = [];
          for (var k = 0; k < r.length; k++) {
            var A = cen(r[Math.max(0, k - 3)]), B = cen(r[Math.min(r.length - 1, k + 3)]), C = cen(r[k]), m = across(C[0], C[1], unit(B[0] - A[0], B[1] - A[1]));
            if (m) pts.push(toU(m.x, m.y));
          }
          if (pts.length < 2) pts = r.length > 4 ? smooth(r.map(pt)) : r.map(pt);
          var onTo = function (P, p0, p1) { var u = unit(p0[0] - p1[0], p0[1] - p1[1]), t = (P[0] - p0[0]) * u[0] + (P[1] - p0[1]) * u[1]; return t > 0 ? [p0[0] + u[0] * t, p0[1] + u[1] * t] : null; };
          // A free end: on the line itself, half a stroke back from where the line leaves the shape (the cap's centre).
          var capOn = function (a, b) {
            var u = unit(a[0] - b[0], a[1] - b[1]), ax = (a[0] - vb[0]) * S, ay = (a[1] - vb[1]) * S, t = cross(ax, ay, u[0], u[1], best * 4);
            return t == null ? null : toU(ax + u[0] * (t - best / 2), ay + u[1] * (t - best / 2));
          };
          var lineEnd = function (first) { var n = pts.length, a = first ? pts[0] : pts[n - 1], b = first ? pts[Math.min(n - 1, 4)] : pts[Math.max(0, n - 5)]; return n > 1 ? capOn(a, b) : null; };
          if (freeEnd(r[0])) { var e0 = lineEnd(true) || stretch(r, 0); pts.unshift(e0); endsAt.push(e0); } else if (pts.length > 1) { var f0 = onTo(pt(r[0]), pts[0], pts[1]); if (f0) pts.unshift(f0); }
          if (freeEnd(r[r.length - 1])) { var e1 = lineEnd(false) || stretch(r, 1); pts.push(e1); endsAt.push(e1); } else if (pts.length > 1) { var f1 = onTo(pt(r[r.length - 1]), pts[pts.length - 1], pts[pts.length - 2]); if (f1) pts.push(f1); }
          rawPts.push(pts.slice());
          return simplify(pts, 0.03);
        });
        // Where strokes meet (an arrow's tip, a bar into a side) they join where their middle lines cross: a T's bar runs
        // on to the side's own line, a tip sits where its two arms' lines meet (the thinning stops short of both).
        var meet = {}, joins = [];
        kept.forEach(function (r, k) { [[r[0], 0], [r[r.length - 1], 1]].forEach(function (e) { if (!freeEnd(e[0])) (meet[e[0]] = meet[e[0]] || []).push([k, e[1]]); }); });
        Object.keys(meet).forEach(function (n) {
          var m = meet[n]; if (m.length < 2) return;
          var N = pt(+n), near = m.length === 2 ? w * 1.5 : w;
          // Each arm's line read on the stroke's true middle, a stroke or so out from the meeting (near it, thinning bends it).
          var seg = function (e) {
            var ps = e[1] ? rawPts[e[0]].slice().reverse() : rawPts[e[0]], d = function (p) { return Math.hypot(p[0] - N[0], p[1] - N[1]); };
            var a = ps.filter(function (p) { return d(p) > near; })[0], b = ps.filter(function (p) { return d(p) > near + w * 2; })[0] || ps[ps.length - 1];
            return a && b && d(b) > d(a) ? [a, unit(a[0] - b[0], a[1] - b[1])] : null;
          };
          var arms = m.map(seg); if (arms.some(function (A) { return !A; })) return;
          var crossAt = function (A, P, u) { var den = A[1][0] * u[1] - A[1][1] * u[0]; if (Math.abs(den) < 0.2) return null; var t = ((P[0] - A[0][0]) * u[1] - (P[1] - A[0][1]) * u[0]) / den; return [A[0][0] + A[1][0] * t, A[0][1] + A[1][1] * t]; };
          var X;
          if (m.length === 2) X = crossAt(arms[0], arms[1][0], arms[1][1]);   // a tip: its two arms' lines cross
          else {
            // A T: the side is the two arms most nearly opposite, its line through their points either side of the meeting
            // (straight there, however it curves further on); each other arm runs on to it.
            var pi = 0, pj = 1, lo = 2;
            for (var i3 = 0; i3 < arms.length; i3++) for (var j3 = i3 + 1; j3 < arms.length; j3++) { var dd3 = arms[i3][1][0] * arms[j3][1][0] + arms[i3][1][1] * arms[j3][1][1]; if (dd3 < lo) { lo = dd3; pi = i3; pj = j3; } }
            var P0 = arms[pi][0], su = unit(arms[pj][0][0] - P0[0], arms[pj][0][1] - P0[1]), hits = [];
            arms.forEach(function (A, k3) { if (k3 !== pi && k3 !== pj) { var h = crossAt(A, P0, su); if (h) hits.push(h); } });
            if (hits.length) X = [hits.reduce(function (s3, h) { return s3 + h[0]; }, 0) / hits.length, hits.reduce(function (s3, h) { return s3 + h[1]; }, 0) / hits.length];
          }
          if (!X || Math.hypot(X[0] - N[0], X[1] - N[1]) > w * 1.5) return;
          // The bent part near the meeting goes; each arm runs straight to the crossing.
          m.forEach(function (e) {
            var ps = build[e[0]], keep = ps.filter(function (p) { return Math.hypot(p[0] - X[0], p[1] - X[1]) > near; });
            if (keep.length < 1) keep = [e[1] ? ps[0] : ps[ps.length - 1]];
            build[e[0]] = e[1] ? keep.concat([X]) : [X].concat(keep);
          });
          if (m.length === 2) joins.push(X);   // a tip is a turn; a T is not
        });
        // The turns: each corner once at its sharpest, and any point where the simplified line bends by more than 60 degrees.
        var turnDots = [], addTurn = function (p) { if (!turnDots.concat(endsAt).some(function (o) { return Math.hypot(o[0] - p[0], o[1] - p[1]) < w * (turnDots.indexOf(o) >= 0 ? 2 : 1.2); })) turnDots.push(p); };   // two strokes apart, never on an end
        // The cap lens shows the same end the construction line draws (read on the line itself).
        if (end) { var nearE = endsAt.slice().sort(function (a, b) { return Math.hypot(a[0] - end.at[0], a[1] - end.at[1]) - Math.hypot(b[0] - end.at[0], b[1] - end.at[1]); })[0]; if (nearE && Math.hypot(nearE[0] - end.at[0], nearE[1] - end.at[1]) < w) { end.at = nearE; end.wid = best / S; } }
        joins.forEach(addTurn);
        corners.slice().sort(function (a, b) { return b.cos - a.cos; }).forEach(function (c) { addTurn(pt(c.q)); });
        build.forEach(function (ps) { for (var k = 1; k < ps.length - 1; k++) { var u1 = unit(ps[k][0] - ps[k - 1][0], ps[k][1] - ps[k - 1][1]), u2 = unit(ps[k + 1][0] - ps[k][0], ps[k + 1][1] - ps[k][1]); if (u1[0] * u2[0] + u1[1] * u2[1] < 0.5) addTurn(ps[k]); } });
        return { id: id, w: w, src: src, box: vb, end: end, corner: corner, thick: thick, build: { paths: build, ends: endsAt, turns: turnDots }, gap: gap ? { at: gap.mid, a: gap.ta, b: gap.tb, gap: gap.gap } : null };
      };
      var all = ids.slice(0, 24).map(function (id) { try { return read(id); } catch (e) { return null; } }).filter(Boolean);
      var out = null;
      if (all.length) {
        var wCount = {}; all.forEach(function (a) { wCount[a.w] = (wCount[a.w] || 0) + 1; });
        var wSet = Number(Object.keys(wCount).sort(function (a, b) { return wCount[b] - wCount[a]; })[0]);
        var pick = all.filter(function (a) { return a.end && a.corner && a.gap && a.thick && a.w === wSet; })[0] || all.filter(function (a) { return a.end && a.corner && a.thick && a.w === wSet; })[0] || all.filter(function (a) { return a.end && a.corner && a.w === wSet; })[0] || all.filter(function (a) { return a.end || a.corner; })[0];
        if (pick) {
          var ends = all.filter(function (a) { return a.end; }), corners = all.filter(function (a) { return a.corner; });
          out = { id: pick.id, w: pick.w, src: pick.src, box: pick.box, end: pick.end, corner: pick.corner, gap: pick.gap, thick: pick.thick, build: pick.build,
            set: { read: all.length, sameW: wCount[wSet], w: wSet, ends: ends.length, roundEnds: ends.filter(function (a) { return a.end.round; }).length, corners: corners.length, roundCorners: corners.filter(function (a) { return a.corner.round; }).length } };
        }
      }
      anatomyCache[key] = out;
      return out;
    }
    // The brand's main colour and what it is told from: one reading for Visuals and for every square that stands for a theme.
    var bkMain = function (prim) {
      // Its two hues (named so in Figma, else its most used hues) colour the hero and every sample.
      // Its identity is the system's own colours: never one inside a component (promoBox/iconMuted/color, as a
      // published guide once showed in its two large cards, both the same grey), never a status colour (the swatches below show those),
      // and never one value twice. A token is a component's when, past its layer (its collection's own name, or a word for
      // a layer), one of its groups is a component's name (component/promoBox/accent/color), or begins with one and goes on
      // in a capital (promoBoxIcon/color). The layer is never the component, even where one shares its name: a system
      // whose first layer and one of its components had the same name lost its brand hue to that component.
      var compNames = COMPONENTS.map(function (c) { return String(c.name); }).filter(function (n) { return n.length > 2; });
      var LAYER = /^(base|primitives?|semantic|advanced|core|global|system|sys|brand|theme|tokens?|alias(es)?|ref(erence)?|foundations?)$/i;
      var ofComponent = function (t) {
        var parts = String(t.figma).split('/'); if (parts.length > 1 && (LAYER.test(parts[0]) || parts[0].toLowerCase() === String(t.collection || '').toLowerCase())) parts = parts.slice(1);
        return parts.slice(0, -1).some(function (g) { return compNames.some(function (n) { return g.toLowerCase() === n.toLowerCase() || (g.indexOf(n) === 0 && /^[A-Z]/.test(g.charAt(n.length))); }); });
      };
      var STATUS_HUE = /(^|[\/_-])(positive|success|accept|negative|error|danger|warning|alert|caution|pending|info|information|notice)([\/_-]|$)/i;
      var own = bkCols.filter(function (t) { return !ofComponent(t); });
      // A see-through colour (an overlay, a tinted border) is never one of its hues: it has no colour of its own.
      var solid = function (t) { var h = bkHex(t) || ''; return !/^#[0-9a-f]{8}$/i.test(h) || /ff$/i.test(h); };
      var hues = prim.filter(function (t) { return bkChroma(bkHex(t)) > 0.15 && solid(t) && !ofComponent(t) && !STATUS_HUE.test(t.figma); }).sort(function (a, b) { return (used[b.figma] || 0) - (used[a.figma] || 0); });
      var differs = function (t, from) { return from.every(function (f) { return !f || (t !== f && String(bkHex(t)).toLowerCase() !== String(bkHex(f)).toLowerCase()); }); };
      // A system whose colour lives only on its components (its primary button, what it marks as chosen) and nowhere of
      // its own: that colour, the most used, before a token named primary that is grey (panel/background/primary) - a
      // theme that turns those blue showed a grey Identity (the owner's, 2 December 2026).
      // Only a component colour whose name says it is the brand's (primary, chosen, accent, focus, active): a highlight's red is no brand.
      // The colour the components use as their primary, the same token in every mode (only its value changes): the primary
      // button's background first, then any other primary (an icon named primary is a primary only after it), then
      // what is chosen or the accent; a colour before a neutral, read across all its modes, never only the one showing. A
      // system whose primary is a neutral (the RMS DS: #2b2b2b, #f5f5f5 in Dark) shows that neutral, never the first hue
      // of its palette (its green, which is its positive) (the owner's, 2 December 2026). A palette's hue stands only
      // where no component names a primary.
      var primRank = function (t) { var n = String(t.figma); return /primary\/(background|bg|fill)|(^|\/)primary\/?$/i.test(n) ? 0 : /(^|\/)[a-z]*primary(\/|$)/i.test(n) && !/icon|text|label|border/i.test(n) ? 1 : /primary/i.test(n) ? 2 : 3; };
      var anyChroma = function (t) { return [bkHex(t)].concat((t.values || []).map(function (v) { return hexOf(v); })).some(function (h) { return h && bkChroma(h) > 0.15; }) ? 1 : 0; };
      var compHues = bkCols.filter(function (t) { return ofComponent(t) && solid(t) && /primary|selected|accent|focus|active/i.test(t.figma) && !STATUS_HUE.test(t.figma); }).sort(function (a, b) { return primRank(a) - primRank(b) || anyChroma(b) - anyChroma(a) || (used[b.figma] || 0) - (used[a.figma] || 0) || (a.figma < b.figma ? -1 : 1); });
      var colourOf = function (t) { return t && bkChroma(bkHex(t)) > 0.15; };
      var named = own.find(function (t) { return /(^|\/)(brand|primary)/i.test(t.figma); });
      // One that says so at its end (surface/tile-brand), when none is named so from its start.
      if (!colourOf(named)) named = own.find(function (t) { return solid(t) && colourOf(t) && /[_-]brand$/i.test(t.figma); }) || named;
      var hero = own.find(function (t) { return /primary-?hue/i.test(t.figma); }) || (colourOf(named) ? named : null) || compHues[0] || hues[0] || named;
      return { own: own, hues: hues, differs: differs, hero: hero, ofComponent: ofComponent, solid: solid, STATUS_HUE: STATUS_HUE, colourOf: colourOf };
    };
    var bkDraw = function () {
      if (bkProbe) { bkProbe.remove(); bkProbe = null; }
      bkMemo = {};
      // The brand's values apply where a theme is set: the kit carries the page's own, so it reads the brand chosen.
      var colAxis = AXES.filter(function (a) { return a.colour && a.attr && !a.classes; })[0];
      if (colAxis) { var tv = SGModes.effective(colAxis, document.documentElement); if (tv) bkOut.setAttribute(colAxis.attr, tv); else bkOut.removeAttribute(colAxis.attr); }
      // The page's layout stays put from theme to theme: its own spacing, read where no theme reaches (the root), so a
      // theme with more room moves nothing; the theme's spacing shows in its samples (the spacing card, the cards' pads).
      var rootCs = getComputedStyle(document.documentElement);
      ['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl'].forEach(function (k) { var v = rootCs.getPropertyValue('--cc-space-' + k).trim(); if (v) bkOut.style.setProperty('--cc-space-' + k, v); });
      ['--cc-card-gap', '--cc-radius'].forEach(function (n) { var v = rootCs.getPropertyValue(n).trim(); if (v) bkOut.style.setProperty(n, v); });
      var html = '';
      // One only another theme sets has nothing to draw here: asked of the browser, it answered with the page's own text colour,
      // and a ramp of such answers stood as the system's greys.
      bkCols = bkEvery.filter(function (t) { return !!bkPlain(bkCss(t)); });
      var prim = bkCols.filter(isPrim), sem = bkCols.filter(function (t) { return !isPrim(t); });
      // The lightest and darkest from the system's own ramp (its primitives and base colours, the ones a theme restyles),
      // never a component's own colour (a map's water) that keeps one value in every theme; words that need black or
      // white take these, so they follow the theme too.
      var ramp = prim.filter(function (t) { return /^(primitives?|base)\//i.test(t.figma); }); if (!ramp.length) ramp = prim;
      // A see-through colour (an overlay) is never a ground: only solid ones are ranked.
      var bkSolid = ramp.filter(function (t) { var h = bkHex(t) || ''; return !/^#[0-9a-f]{8}$/i.test(h) || /ff$/i.test(h); }); if (bkSolid.length) ramp = bkSolid;
      var lightest = ramp.slice().sort(function (a, b) { return (bkLum(bkHex(b)) || 0) - (bkLum(bkHex(a)) || 0); })[0];
      var darkestT = ramp.slice().sort(function (a, b) { return (bkLum(bkHex(a)) || 0) - (bkLum(bkHex(b)) || 0); })[0];
      var ink = darkestT ? bkHex(darkestT) : '#000000', paper = lightest ? bkHex(lightest) : '#ffffff';
      var INK = darkestT ? bkCss(darkestT) : ink, PAPER = lightest ? bkCss(lightest) : paper;
      // A system with no light-to-dark ramp of its own (its colours all one side): the page's own ground and text, which
      // always read on each other.
      if ((bkRatio(ink, paper) || 0) < 4.5) {
        // Read as the browser writes them, color(srgb 0.95 …) included: read as 0 to 255, a white page counted as dark
        // and its white was taken for the ink (a white bar on a light tile).
        var pgBg = bkCssHexProbe('var(--cc-bg)'), pgTx = bkCssHexProbe('var(--cc-text)');
        if (pgBg && pgTx) { var bgDark = (bkLum(pgBg) || 0) < (bkLum(pgTx) || 0); ink = bgDark ? pgBg : pgTx; paper = bgDark ? pgTx : pgBg; INK = bgDark ? 'var(--cc-bg)' : 'var(--cc-text)'; PAPER = bgDark ? 'var(--cc-text)' : 'var(--cc-bg)'; }
      }
      // Words on a colour: the theme's darkest or lightest, whichever reads better; when neither reaches 4.5:1 (#1c1c1e on
      // an orange of 4.36:1), pure black or white, whichever reads better (5.38:1 there), so small words always read.
      var inkOrPaper = function (h) {
        var ri = bkRatio(h, ink) || 0, rp = bkRatio(h, paper) || 0;
        if (Math.max(ri, rp) >= 4.5) return ri >= rp ? INK : PAPER;
        return (bkRatio(h, '#000000') || 0) >= (bkRatio(h, '#ffffff') || 0) ? '#000000' : '#ffffff';
      };
      // Words on a colour: the secondary hue when it reads on it (4.5:1 at least, in the brand and mode shown), else black
      // or white, whichever reads better.
      var onOf = function (h, min) { if (second && second !== hero) { var sh = bkHex(second); if ((bkRatio(h, sh) || 0) >= (min || 4.5)) return bkCss(second); } return inkOrPaper(h); };
      // On the main hue the words are the secondary hue whenever it reads as large type does (3:1): the brand's own pair.
      // In Light, the main tile's words white (the theme's lightest) whenever they read as large type does (3:1), as a theme
      // shows its primary (the owner's, 2 December 2026), else what reads best.
      var lightPage = document.documentElement.getAttribute('data-cc-scheme') !== 'dark';
      var paint = function (t) { var h = bkHex(t); return 'style="--bk:' + esc(bkCss(t)) + ';--bk-on:' + esc(t === second ? (bkRatio(h, bkHex(hero)) >= 3 ? bkCss(hero) : onOf(h)) : t === hero && lightPage && (bkRatio(h, paper) || 0) >= 3 ? PAPER : onOf(h, t === hero ? 3 : 4.5)) + '"'; };
      // The kit's own corners are the system's radius tokens: its middle one for a card, its smallest for a small part,
      // its largest for a pill.
      var RAD = [], hadR = {};
      BK_ALL.filter(function (t) { return t.type === 'radius' || /radius/i.test(bkLeaf(t.figma)); }).forEach(function (t) { var n = bkPx(t); if (n != null && !hadR[n]) { hadR[n] = 1; RAD.push({ t: t, n: n }); } });
      RAD.sort(function (a, b) { return a.n - b.n; });
      var radPos = RAD.filter(function (r) { return r.n > 0; });
      // A radius larger than any part (999px, or the largest number Figma takes) says fully round: a pill's, never a card's.
      var fullRound = function (n) { return n >= 999; }, radCut = radPos.filter(function (r) { return !fullRound(r.n); });
      // The kit's corners: the general card's own radius (card, cardDefault, cardPrimary), as its shadow is that card's.
      var cardRadT = BK_ALL.filter(function (t) { return /(^|\/)card(-?general|-?primary|-?default|-?base)?\/radius\/(all|top-?left)$/i.test(t.figma); }).sort(function (a, b) { return a.figma.split('/').length - b.figma.split('/').length || a.figma.length - b.figma.length; })[0];
      var radCard = cardRadT ? { t: cardRadT, n: bkPx(cardRadT) } : radCut.find(function (r) { return /(^|\/)(m|md|medium|card)$/i.test(r.t.figma); }) || radCut[Math.floor(radCut.length / 2)];
      // The buttons' corners (buttonPrimary's, else any button's): the kit's bars take them, as the system's controls do.
      var btnRadT = BK_ALL.filter(function (t) { return /(^|\/)button[^/]*\/radius\/(all|top-?left)$/i.test(t.figma); }).sort(function (a, b) { return (/buttonPrimary\//i.test(b.figma) ? 1 : 0) - (/buttonPrimary\//i.test(a.figma) ? 1 : 0) || a.figma.length - b.figma.length; })[0];
      if (btnRadT) bkOut.style.setProperty('--bk-btn-r', bkCss(btnRadT, 'px')); else bkOut.style.removeProperty('--bk-btn-r');
      if (radCard) { bkOut.style.setProperty('--bk-rad', bkCss(radCard.t, 'px')); bkOut.style.setProperty('--bk-rad-s', bkCss(radPos[0].t, 'px')); bkOut.style.setProperty('--bk-rad-l', bkCss(radPos[radPos.length - 1].t, 'px')); }
      else ['--bk-rad', '--bk-rad-s', '--bk-rad-l'].forEach(function (p) { bkOut.style.removeProperty(p); });
      if (!radCard && radPos.length) bkOut.style.setProperty('--bk-rad-l', bkCss(radPos[radPos.length - 1].t, 'px'));   // a system whose one radius is fully round: its pills take it
      // The kit's cards are drawn as the brand draws its own: its border thickness, and its shadow only when the brand
      // has shadows on (its "display" switch for all of them).
      var lineT = BK_ALL.filter(function (t) { return /(^|\/)border\/(all|left|top|width)$/i.test(t.figma) && bkPx(t) != null; }).sort(function (a, b) { return a.figma.split('/').length - b.figma.split('/').length; })[0];
      bkOut.style.setProperty('--bk-line-w', lineT ? 'max(1px, ' + bkCss(lineT, 'px') + ')' : 'var(--cc-line-width, 1px)');   // at least 1px: a card always has its edge
      var shOn = BK_ALL.filter(function (t) { return /(^|\/)shadow\/(all-?)?display$/i.test(t.figma); }).sort(function (a, b) { return a.figma.split('/').length - b.figma.split('/').length; })[0];
      // Shadows are on unless the brand switches them off; then none is drawn or named anywhere in the kit.
      var shadowsOn = !shOn || /^true$/i.test(bkNow(shOn));
      bkOut.style.setProperty('--bk-shadow', '0 0 #0000');   // set from the brand's card shadow below, when it has one on
      var bkM = bkMain(prim), own = bkM.own, hues = bkM.hues, differs = bkM.differs, hero = bkM.hero, ofComponent = bkM.ofComponent, solid = bkM.solid, STATUS_HUE = bkM.STATUS_HUE, colourOf = bkM.colourOf;
      var second = own.find(function (t) { return differs(t, [hero]) && /secondary-?hue/i.test(t.figma); }) || own.find(function (t) { return differs(t, [hero]) && /(^|\/)secondary/i.test(t.figma); }) || hues.filter(function (t) { return differs(t, [hero]); })[0];
      if (hero) { var h1 = bkHex(hero), h2 = second ? bkHex(second) : h1; bkOut.style.setProperty('--bk-1', bkCss(hero)); bkOut.style.setProperty('--bk-1-on', onOf(h1, 3)); bkOut.style.setProperty('--bk-2', second ? bkCss(second) : bkCss(hero)); bkOut.style.setProperty('--bk-2-on', second ? onOf(h2) : onOf(h1)); }
      // The family: the system's text style family (the brand's own), else a family token.
      var famT = BK_ALL.find(function (t) { return /font-?family/i.test(t.figma); }), TF = TOKENS.typeFamily;
      var famCss = TF && TF.var ? 'var(' + TF.var + ')' : famT ? bkCss(famT) : DATA.typeFromCode && DATA.typeFromCode.family || '';
      var famName = famCss ? String(bkRead('fontFamily', famCss)).split(',')[0].replace(/["']/g, '').trim() : '';
      var weights = BK_ALL.filter(function (t) { return /weight/i.test(bkLeaf(t.figma)) && /^(base|typography|font)/i.test(t.figma); });
      // Named as the system names each (bold), and by its value where its name says only that it is a weight (every text
      // style's own font-weight): each once.
      var weightName = function (w) { return bkLeaf(w.figma).replace(/[-_ ]*(font)?[-_ ]*weight$/i, '') || String(bkNow(w)); }, weightSaid = {};
      weights = weights.filter(function (w) { var n = weightName(w); return n && !weightSaid[n] && (weightSaid[n] = 1); }).slice(0, 3);
      var colls = {}; BK_ALL.forEach(function (t) { colls[t.collection || ''] = 1; });
      // 1. The hero: the brand's name, its type, its two hues and its third colour (the app's background, as Figma names it).
      var third = bkCols.find(function (t) { return t !== hero && t !== second && solid(t) && /app-?background/i.test(t.figma); }) || bkCols.find(function (t) { return t !== hero && t !== second && solid(t) && /tertiary/i.test(t.figma); }) ||
        prim.filter(solid).sort(function (a, b) { return (bkLum(bkHex(a)) || 0) - (bkLum(bkHex(b)) || 0); })[0];
      // The third card holds to the same: the system's own, a tertiary named as a role, never a value shown already.
      if (third && (ofComponent(third) || !differs(third, [hero, second]) || (/tertiary/i.test(third.figma) && !/(^|\/)tertiary/i.test(third.figma)))) third = own.find(function (t) { return differs(t, [hero, second]) && /(^|\/)tertiary/i.test(t.figma); }) ||
        prim.filter(function (t) { return solid(t) && !ofComponent(t) && differs(t, [hero, second]); }).sort(function (a, b) { return (bkLum(bkHex(a)) || 0) - (bkLum(bkHex(b)) || 0); })[0];
      // A line's grey is no brand colour: a card that would show a border or a divider shows another vivid colour, or is left out.
      var LINE = /(border|outline|divider|separator|stroke)([/_ -]|$)/i, more = function (o) { return prim.concat(own).find(function (t) { return solid(t) && !ofComponent(t) && !LINE.test(t.figma) && !STATUS_HUE.test(t.figma) && !/(^|[\/_-])(status|support)([\/_-]|$)/i.test(t.figma) && colourOf(t) && differs(t, [hero, o]); }); };
      if (second && LINE.test(second.figma)) second = more(third);
      if (third && LINE.test(third.figma)) third = more(second);
      if (hero) {
        var tile = function (t) { return '<div class="cc-bk-tile cc-bk-tile--small" ' + paint(t) + '><span>' + esc(tkCodeOf(t.figma)) + '</span><b>' + esc(bkHex(t).toUpperCase()) + '</b></div>'; };
        html += '<div class="cc-bk-hero"><div class="cc-bk-tile cc-bk-tile--hero" ' + paint(hero) + '><span class="cc-bk-hero-ghost" aria-hidden="true"' + (famCss ? ' style="font-family:' + esc(famCss) + '"' : '') + '>Aa</span><div class="cc-bk-tile-head"><b class="cc-bk-brand">' + esc(bkBrand()) + '</b><span>' +
          (DATA.version ? 'v' + esc(String(DATA.version).replace(/^v/, '')) + '  ·  ' : '') + plural(Object.keys(colls).length, 'collection', 'collections') + '  ·  ' + plural(BK_ALL.length, 'token', 'tokens') + '</span></div>' +
          '<div><div class="cc-bk-big"' + (famCss ? ' style="font-family:' + esc(famCss) + '"' : '') + '>Aa</div><div class="cc-bk-tile-sub">' + esc(famName) +
          weights.map(function (w) { return '<span class="cc-bk-weight" style="' + (famCss ? 'font-family:' + esc(famCss) + ';' : '') + 'font-weight:' + esc(bkCss(w)) + '">' + esc(weightName(w)) + '</span>'; }).join('') + '</div></div>' +
          '<div class="cc-bk-tile-foot"><span>' + esc(tkCodeOf(hero.figma)) + '</span><b>' + esc(bkHex(hero).toUpperCase()) + '</b></div></div>' +
          '<div class="cc-bk-side">' + (second ? tile(second) : '') + (third ? tile(third) : '') + '</div></div>';
      }
      // 2. Colour: the system's greys as a wall, and no other ramp (the owner's, 25 December 2026): its greyest ramp of
      // primitives, from Figma, else from the colour package of its own that Figma's names point at. No grey, no wall, and never
      // cut short: a ramp is shown whole, however many steps it has.
      var byKey = {}, GREY = 0.15;
      prim.forEach(function (t) { var k = t.figma.replace(/[-_\/ ]?\d+$/, ''); (byKey[k] = byKey[k] || []).push({ css: bkCss(t), hex: bkHex(t), name: bkLeaf(t.figma), code: tkCodeOf(t.figma) }); });
      var greyest = function (list) {
        var of = function (l) { return l.reduce(function (n, x) { return n + bkChroma(x.hex); }, 0) / l.length; };
        return list.filter(function (l) { return l.length >= 3 && of(l) <= GREY; }).sort(function (a, b) { return of(a) - of(b) || b.length - a.length; })[0];
      };
      var wall = greyest(Object.keys(byKey).map(function (k) { return byKey[k]; })) ||
        greyest((DATA.coloursFromPackage || []).map(function (r) { return r.steps.map(function (x) { var n = r.name + ' ' + x[0]; return { css: x[1], hex: x[1], name: n, code: n }; }); }));
      if (wall) html += '<div class="cc-bk-wall">' + wall.map(function (x) { return '<span style="--bk:' + esc(x.css) + ';--bk-on:' + esc(inkOrPaper(x.hex)) + '" title="' + esc(x.code + '  ' + x.hex) + '"><i>' + esc(x.name) + '<b>' + esc(x.hex.toUpperCase()) + '</b></i></span>'; }).join('') + '</div>';
      html += '%%BK-SW%%';   /* the status colours go here, under the greys (built just below) */
      html += '%%BK-RUN%%';   // the running values go here, above the colour cards (built further down, from the motion and shapes)   // a colour other tokens point at, never the hero's own   // a colour other tokens point at, or a hue: never a one-off
      var SWATCHES = '';   // placed under the greys
      // The system's status colours (positive, negative, warning, info…), one a role, its shortest name, and nothing in
      // their place when it names none.
      var STATUS = /(^|[\/_-])(positive|success|accept|negative|error|danger|warning|alert|caution|pending|info|information|notice)([\/_-]|$)/i, stSeen = {};
      var ROLE = { positive: 'positive', success: 'positive', accept: 'positive', negative: 'negative', error: 'negative', danger: 'negative', warning: 'warning', alert: 'warning', caution: 'warning', pending: 'pending', info: 'info', information: 'info', notice: 'info' };
      var ROLES = ['positive', 'negative', 'warning', 'pending', 'info'];
      var stCols = bkCols.filter(function (t) { return STATUS.test(t.figma) && bkHex(t); }).sort(function (a, b) { return a.figma.split('/').length - b.figma.split('/').length || a.figma.length - b.figma.length; })
        .filter(function (t) { var k = ROLE[(t.figma.match(STATUS) || [])[2].toLowerCase()]; if (stSeen[k]) return false; stSeen[k] = t; return true; })
        .sort(function (a, b) { return ROLES.indexOf(ROLE[(a.figma.match(STATUS) || [])[2].toLowerCase()]) - ROLES.indexOf(ROLE[(b.figma.match(STATUS) || [])[2].toLowerCase()]); });
      if (stCols.length) SWATCHES = '<div class="cc-bk-swatches">' + stCols.slice(0, 5).map(function (t) {
        return '<div class="cc-bk-swatch" title="' + esc(tkCodeOf(t.figma)) + '"><i ' + paint(t) + '></i><span><b>' + esc(tkCodeOf(t.figma)) + '</b>' + esc(bkHex(t).toUpperCase()) + '</span></div>';
      }).join('') + '</div>';
      html = html.replace('%%BK-SW%%', SWATCHES);
      // 3. Semantic pairs: a background and the text Figma names for it, its words on it, the contrast between them.
      var GEN = /^(background|surface|fill|bg|text|label|content|foreground|fg|color|colour|default)$/i;
      var bgs = sem.filter(function (t) { return /background|surface|fill|(^|\/)bg(\/|$)/i.test(t.figma); }), txts = sem.filter(function (t) { return /(^|\/)(text|label|content|foreground|fg)(\/|$)/i.test(t.figma); });
      var role = function (t) { return t.figma.split('/').filter(function (p) { return !GEN.test(p); }); };
      var pairs = [], seenP = {};
      bgs.forEach(function (b) {
        var r = role(b); if (!r.length || pairs.length >= 10) return;
        var tx = txts.find(function (t) { var q = role(t); return q.length && r.every(function (p) { return q.indexOf(p) >= 0; }) && q.length <= r.length + 1; });
        if (!tx) return; var bv = bkHex(b), tv = bkHex(tx); if (seenP[bv + tv] || !bkRgb(bv) || !bkRgb(tv)) return; seenP[bv + tv] = 1;
        pairs.push({ b: b, t: tx, r: bkRatio(bv, tv) });
      });
      // The spacing steps the bento draws, each value once, each drawn by its token.
      var GAPS = [], hadG = {};
      BK_ALL.filter(function (t) { return t.type === 'spacing'; }).forEach(function (t) { var n = bkPx(t); if (n > 0 && !hadG[n]) { hadG[n] = 1; GAPS.push({ t: t, n: n }); } });
      GAPS.sort(function (a, b) { return a.n - b.n; }); GAPS = GAPS.slice(0, 8);
      // The icons the bento samples, at sizes that vary.
      var icons = (DATA.icons || []).filter(function (id) { return document.getElementById(id); });
      if (icons.length) {
        // An icon drawn in the colour of the words around it: its own fills and strokes made the current colour, so an
        // icon and its label are one token.
        var use = function (id, z) {
          var sym = document.getElementById(id), body = String(sym.innerHTML).replace(/(fill|stroke)="(?!none)[^"]*"/gi, '$1="currentColor"').replace(/(fill|stroke):\s*(?!none)[^;"]+/gi, '$1:currentColor');
          return '<svg class="cc-bk-icon" style="width:' + z + 'px;height:' + z + 'px" viewBox="' + esc(sym.getAttribute('viewBox') || '0 0 24 24') + '" aria-hidden="true">' + body + '</svg>';
        };
      }
      // How the system moves: the samples the bento sets moving, each at its own duration and easing.
      // Only the system's own motion tokens (its Figma variables, or the custom properties its code declares), never a
      // value a component writes by hand: each easing with the duration named as it is (modal-easing-out with
      // modal-duration-out), and every other duration with the system's first easing.
      // The page decides how much of each it shows, never how much a system has (the owner's, 25 December 2026): what is past
      // these stays on the Tokens page.
      var MOST = { durations: 6, curves: 4 };
      var MOV = [], MOT = DATA.motion || {};
      var mvMs = function (v) { v = String(v).trim(); var n = parseFloat(v); return /ms$/i.test(v) ? n : /s$/i.test(v) ? n * 1000 : n; };
      var mvStem = function (n) { return String(n).replace(/^--/, '').replace(/duration|easing|ease|timing|curve/ig, '').replace(/[^a-z]/ig, '').toLowerCase(); };
      // A system that keeps them in a motion package of its own, and none as tokens, moves by that package's.
      if (MOT.fromPackage && !(MOT.durations || []).length && !(MOT.easings || []).length) MOT = MOT.fromPackage;
      var DTK = (MOT.durations || []).map(function (t) { return { name: t.figma || t.var || t.name, ms: Math.round(mvMs(t.value)) }; }).filter(function (x) { return x.ms > 0; });
      var ETK = (MOT.easings || []).map(function (t) { return { name: t.figma || t.var || t.name, ease: String(t.value).trim() }; }).filter(function (x) { return x.ease; });
      ETK.forEach(function (e) { var d = DTK.filter(function (x) { return mvStem(x.name) === mvStem(e.name); })[0] || DTK[Math.floor(DTK.length / 2)]; if (d && MOV.length < 6) MOV.push({ name: String(e.name).replace(/^--/, ''), ms: d.ms, ease: e.ease, kind: /out|exit|close|hide/i.test(e.name) ? 'fade' : 'slide' }); });
      DTK.forEach(function (d) { if (MOV.length < 6 && !MOV.some(function (m) { return m.ms === d.ms; })) MOV.push({ name: String(d.name).replace(/^--/, ''), ms: d.ms, ease: ETK.length ? ETK[0].ease : 'ease', kind: 'slide' }); });
      BK_ALL.filter(function (t) { return /duration/i.test(t.figma) && parseFloat(bkFig(t)) > 0; }).forEach(function (t) {
        var n = parseFloat(bkFig(t)), ms = Math.round(n < 10 ? n * 1000 : n); if (MOV.length >= 8) return;
        MOV.push({ name: t.figma.split('/').slice(0, -1).join(' · '), ms: ms, ease: 'ease-in-out', kind: 'slide' });
      });
      // 3. The rest as one bento: type set large, motion, shapes, icons and pairs mixed, each tile in the
      // brand's own hues, every value its token. Its words read on its colour in any mode (the secondary hue or black
      // or white); its type is the brand's family, set for effect rather than at the scale's sizes.
      var h1x = hero ? bkHex(hero) : ink, h2x = second ? bkHex(second) : paper;
      // A colour that reads on a background: the one wanted when it does (3:1 for large type, 4.5:1 for small), else
      // the theme's darkest or lightest.
      var readOn = function (bg, want, wantCss, min) { if (want && (bkRatio(bg, want) || 0) >= (min || 4.5)) return wantCss; return inkOrPaper(bg); };
      var HUE1 = hero ? bkCss(hero) : ink, HUE2 = second ? bkCss(second) : paper;
      var markOn = function (bg) { return (bkRatio(bg, h2x) || 0) >= 3 ? HUE2 : (bkRatio(bg, h1x) || 0) >= 3 ? HUE1 : readOn(bg); };
      var bg2x = bkCssHex('var(--bk-card)');
      var tileCss = function (bg, bgCss, fg) { return 'style="--t-bg:' + esc(bgCss) + ';--t-fg:' + esc(fg) + '"'; };
      var on1 = readOn(h1x, h2x, HUE2, 3), on2 = readOn(h2x, h1x, HUE1), onP = readOn(paper, h1x, HUE1, 3);
      var onIsmall = readOn(ink, paper, PAPER), onPsmall = readOn(paper, ink, INK);
      // The light tiles' ground: the theme's lightest in light, its darkest in dark, so none glares on a dark page; with
      // the hue that reads on it (onG) for a large word, a mark or a line.
      var darkPage = document.documentElement.getAttribute('data-cc-scheme') === 'dark';
      // Every card that is not a colour sample stands on one ground (the page's, a step up), so none glares or sinks.
      var GROUND = 'var(--bk-card)', onG = readOn(bg2x, h1x, HUE1, 3), groundTile = tileCss(bg2x, GROUND, 'var(--cc-muted)');
      var fam = famCss ? 'font-family:' + esc(famCss) + ', system-ui, sans-serif;' : '',   /* a computer without the family still draws a sans */ strong = weights.length ? 'font-weight:' + esc(bkCss(weights[weights.length - 1])) + ';' : '';
      var T = [];   // [classes, attributes, inner]
      var add = function (cls, attrs, inner) { T.push('<div class="cc-bk-t ' + cls + '" ' + attrs + '>' + inner + '</div>'); };
      var onC1big = readOn(h1x, h2x, HUE2, 3);
      // The ticker, right under the colours, across the whole width: the brand's values, each with its colour.
      var RUN = '', tick = [], hadN = {};
      bkCols.filter(solid).forEach(function (t) { var n = bkName(t.figma), v = String(bkHex(t)).toLowerCase(); if (!hadN[n] && !hadN[v] && tick.length < 14) { hadN[n] = hadN[v] = 1; tick.push(t); } });   // each name and each value once
      if (tick.length) {
        var vals = [];
        tick.slice(0, 6).forEach(function (t) { vals.push('<span class="cc-bk-tick-pill"><i class="cc-bk-tick-dot" style="background:' + esc(bkCss(t)) + '"></i>' + esc(bkHex(t).slice(0, 7).toUpperCase()) + '</span>'); });
        MOV.slice(0, 3).forEach(function (m) { vals.splice(vals.length - 2, 0, '<span class="cc-bk-tick-pill">' + m.ms + 'ms ' + esc(m.ease) + '</span>'); });
        if (radPos.length) vals.splice(2, 0, '<span class="cc-bk-tick-pill">' + esc(bkName(radPos[radPos.length - 1].t.figma)) + (fullRound(radPos[radPos.length - 1].n) ? ' = fully round' : ' ' + radPos[radPos.length - 1].n + 'px') + '</span>');
        if (GAPS.length) vals.splice(4, 0, '<span class="cc-bk-tick-pill">spacing ' + GAPS[0].n + ' → ' + GAPS[GAPS.length - 1].n + '</span>');
        if (hero && second) vals.splice(1, 0, '<span class="cc-bk-tick-pill">' + (bkRatio(h1x, h2x) || 0).toFixed(1) + ':1</span>');
        RUN = '<div class="cc-bk-ticker"><div class="cc-bk-tick-win"><div class="cc-bk-tick-row cc-bk-tick-small" style="' + fam + '">' + new Array(5).join(vals.join('')) + '</div></div></div>';   // its values on the page, four times over: half of it is wider than any page, so it runs without a gap
      }
      // Geometry and motion: the radii drawn with their construction lines, the depth of a shadow with its offsets, the
      // card's radius, the easings as curves with their handles (a dot running each, in its own time) and the durations
      // as bars that fill in theirs. Every number is the brand's token.
      // Two accents on these tiles' ground: the first the primary colour itself whenever it shows on it (2:1, as the type
      // card's letters), so what each tile picks out (the radius, the corner, the border, the personality) is in the
      // theme's own colour, as a theme shows it, else a hue that reads (3:1); the second another that reads.
      var bg2 = groundTile, ac1 = (bkRatio(bg2x, h1x) || 0) >= 2 ? HUE1 : markOn(bg2x);
      var ac2 = [[HUE2, h2x], [PAPER, paper], [INK, ink], [HUE1, h1x]].filter(function (c) { return c[0] !== ac1 && (bkRatio(bg2x, c[1]) || 0) >= 3; }).map(function (c) { return c[0]; })[0] || readOn(bg2x);
      // Radius and border, read as one: three cards in one language. A line is solid where the component has a border
      // (the theme's width) and dashed where it has none; only the component in focus is in the hue, the rest neutral.
      // One loop goes through the components people meet most: in the first card the outline glides to its height in
      // Figma and its radius (one scale), in the second its corner grows from square to its radius, in the third the hue
      // runs round its tiles' edges. Each card's caption names it. A shape, a corner or a tile picks a component and holds it.
      var crMi = function (t) { var m = t.modes || [], d = modeNow(m); return d < 0 ? m.length - 1 : d; };
      var crBy = {}; BK_ALL.forEach(function (t) { crBy[t.figma.toLowerCase()] = t; });
      var crEnd = function (t) { var cur = t, name = t.figma; for (var g = 0; cur && g < 8; g++) { var a = (cur.aliases || [])[crMi(cur)]; if (!a) break; name = a; cur = crBy[String(a).toLowerCase()]; } return name; };
      var crRad = BK_ALL.filter(function (t) { return /\/radius\//i.test(t.figma); });
      var crOf = function (re) {
        var own = crRad.filter(function (t) { return re.test(t.figma.split('/')[1] || ''); });
        own.sort(function (a, b) { var r = function (t) { return /(all|top-?left|left-?right)$/i.test(t.figma) ? 0 : 1; }; return r(a) - r(b) || a.figma.length - b.figma.length; });
        return own[0] || null;
      };
      var RH = DATA.figmaHeights || {}, SH = DATA.figmaShapes || {}, rlW = lineT ? (bkPx(lineT) || 1) : 1, rlDisp = {}, rlSeq = [];
      BK_ALL.forEach(function (t) { var m = t.figma.match(/^[^/]+\/([^/]+)\/border\/(?:default\/)?display$/i); if (m && !(m[1] in rlDisp)) { rlDisp[m[1]] = /^true$/i.test(bkNow(t)); rlSeq.push(m[1]); } });
      // A system with no border switch of its own: each component's border as Figma draws its default variant.
      if (!rlSeq.length) Object.keys(SH).forEach(function (n) { if (SH[n].stroke != null) { rlDisp[n] = SH[n].stroke; rlSeq.push(n); } });
      var rlExact = function (n) { return new RegExp('^' + String(n).replace(/[^\w-]/g, '') + '$', 'i'); };
      // A component's radius: its own radius token where the system names one per component, else the radius variable
      // Figma binds on its frame (or the radius it draws), whatever the system calls it.
      var rlVarPx = function (v) { if (!v) return null; var k = String(v).toLowerCase(), t = crBy[k] || BK_ALL.find(function (x) { return x.figma.toLowerCase().replace(/\/(all|value)$/, '') === k; }); return t ? bkPx(t) : null; };
      // A corner bound to no token, whose value is one of the system's own radii: named, and said not to be linked to it.
      var rlSame = function (r) { var x = r > 0 && (DATA.radiiFromPackage || []).filter(function (t) { return t.px === r; })[0]; return x ? 'same as ' + x.name + ', not linked to it' : ''; };
      var rlOf = function (n) { var t = crOf(rlExact(n)), sh = SH[n] || {}, vp = rlVarPx(sh.rVar), r = t ? (bkPx(t) || 0) : vp != null ? vp : sh.rPx != null ? sh.rPx : 0;
        return { name: n, r: r, token: t ? String(crEnd(t)).replace(/^(advanced|semantic|base)\//, '') : (sh.rVar || rlSame(r)), h: RH[n] || sh.h || 0, on: n in rlDisp ? rlDisp[n] : false }; };
      // The kit's pills have the corners of the system's own tag (a chip, a badge): fully round where it is, else its value.
      // A system with no such component keeps its radius tokens' (--bk-rad-l above). A part of another one is not it.
      var tagOf = function (n) { var w = String(n).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z]+/)[0].toLowerCase(), i = ['tag', 'chip', 'badge', 'pill'].indexOf(w.replace(/s$/, '')); return i < 0 ? 9 : i; };
      var tagN = Object.keys(SH).filter(function (n) { return tagOf(n) < 9 && (SH[n].rPx != null || SH[n].rVar || crOf(rlExact(n))); }).sort(function (a, b) { return tagOf(a) - tagOf(b) || a.length - b.length; })[0];
      if (tagN) { var tagC = rlOf(tagN); bkOut.style.setProperty('--bk-rad-l', tagC.r > 0 && tagC.r * 2 >= (tagC.h || 32) ? 'var(--cc-radius-pill)' : tagC.r + 'px'); }
      // How many components share each radius, and how many have their border on, for the captions.
      var rlNames = COMPONENTS.map(function (c) { return c.name; }); Object.keys(SH).forEach(function (n) { if (rlNames.indexOf(n) < 0) rlNames.push(n); });
      var rlCount = {}; rlNames.forEach(function (n) { var r = rlOf(n).r; rlCount[r] = (rlCount[r] || 0) + 1; });
      var rlOnN = rlSeq.filter(function (n) { return rlDisp[n]; }).length, rlAll = rlSeq.length;
      // The examples: the system's own components that have a radius, one for each radius and size they come in (a small
      // pill, a card, a modal…), from the smallest up, eight at most; square ones only when too few are round.
      var rlBucket = function (h) { return !h ? 0 : h <= 32 ? 1 : h <= 64 ? 2 : h <= 160 ? 3 : 4; };
      var rlGroups = {}, rlAllOf = rlNames.map(rlOf);
      rlAllOf.filter(function (c) { return c.r > 0; }).forEach(function (c) { var k = c.r + ':' + rlBucket(c.h), had = rlGroups[k], score = function (x) { return (/primary|default|base/i.test(x.name) ? 0 : 1) * 100 + x.name.length; }; if (!had || score(c) < score(had)) rlGroups[k] = c; });
      var crList = Object.keys(rlGroups).map(function (k) { return rlGroups[k]; });
      if (crList.length < 3) rlAllOf.filter(function (c) { return !c.r && c.h; }).forEach(function (c) { if (crList.length < 4 && !crList.some(function (x) { return rlBucket(x.h) === rlBucket(c.h) && x.r === c.r; })) crList.push(c); });
      // First the surfaces people meet most, whatever the system calls them (a panel, a modal, a toast, a card, a button, a
      // floating button), each its main one (primary, default, base, or the shortest name), round ones first.
      var rlMain = function (x) { return (x.r > 0 ? 0 : 1000) + (/primary|default|base/i.test(x.name) ? 0 : 100) + x.name.length; };
      var rlFirst = [/panel/i, /modal|dialog/i, /toast|snack/i, /card/i, /^(?!.*(float|fab)).*button/i, /float|fab/i].map(function (re) { return rlAllOf.filter(function (c) { return re.test(c.name) && c.h; }).sort(function (x, y) { return rlMain(x) - rlMain(y); })[0]; }).filter(function (c, i, all) { return c && all.indexOf(c) === i; });
      crList = crList.filter(function (c) { return rlFirst.indexOf(c) < 0 && !rlFirst.some(function (f) { return f.name === c.name; }); });
      // Then the rest, eight in all, spread across the sizes: one from each size in turn (small, medium, large…).
      var rlBy = {}; crList.forEach(function (c) { var k = rlBucket(c.h); (rlBy[k] = rlBy[k] || []).push(c); });
      Object.keys(rlBy).forEach(function (k) { rlBy[k].sort(function (a, b) { return b.r - a.r || (/primary|default|base/i.test(a.name) ? -1 : 1); }); });
      var rlSpread = rlFirst.slice(0, 8), rlKeys = Object.keys(rlBy).sort();
      for (var rr = 0; rlSpread.length < 8 && rlKeys.some(function (k) { return rlBy[k][rr]; }); rr++) rlKeys.forEach(function (k) { if (rlBy[k][rr] && rlSpread.length < 8) rlSpread.push(rlBy[k][rr]); });
      crList = rlSpread.sort(function (a, b) { return (a.h || 999) - (b.h || 999) || a.r - b.r; });
      var rlGhost = crList;
      // The texture: sixteen tiles, the components in the system's order, the ones in the loop among them, each shape
      // (its roundness, its border on or off) a few times at most.
      var rlRound = function (c) { return c.h ? Math.min(1, c.r / (c.h / 2)) : Math.min(1, c.r / 20); };
      var rlKey = function (c) { return Math.round(rlRound(c) * 5) + (c.on ? 'on' : 'off'); };
      var rlPick = crList.filter(function (c) { return c.name in rlDisp; }).map(function (c) { return c.name; }), rlKinds = {};
      rlSeq.forEach(function (n) { rlKinds[rlKey(rlOf(n))] = 1; });
      var rlCap = Math.max(2, Math.ceil(16 / Math.max(1, Object.keys(rlKinds).length))), rlSeen = {};
      rlPick.forEach(function (n) { var k = rlKey(rlOf(n)); rlSeen[k] = (rlSeen[k] || 0) + 1; });
      rlSeq.forEach(function (n) { if (rlPick.length >= 16 || rlPick.indexOf(n) >= 0) return; var k = rlKey(rlOf(n)); if ((rlSeen[k] || 0) >= rlCap) return; rlSeen[k] = (rlSeen[k] || 0) + 1; rlPick.push(n); });
      rlPick.sort(function (a, b) { return rlSeq.indexOf(a) - rlSeq.indexOf(b); });
      if (crList.length >= 3) {
        // Each component in the first card at its height in Figma and its radius, one scale; the widths are set by its
        // kind (Figma fixes none): a bar spans the drawing, a box is square, the rest grow with their height.
        var W = 360, H = 330, rlTall = Math.max.apply(null, rlGhost.map(function (c) { return c.h; }).filter(function (h) { return h <= 260; }).concat([1])), DS = Math.min(1.1, (H - 80) / rlTall);   /* one very tall panel does not shrink the rest */
        var rlBox = function (c) { var h = Math.min(Math.max(c.h || 40, 16) * DS, H - 30), w = /header|bar|nav|toast|banner/i.test(c.name) || h >= 150 ? W - 40 : /checkbox|radio|switch|toggle|avatar|icon/i.test(c.name) ? h : Math.min(W - 80, 120 + h * 2);
          return [Math.round((W - w) / 2), Math.round((H - h) / 2), Math.round(w), Math.round(h), Math.round(Math.min(c.r * DS, h / 2) * 10) / 10]; };
        var rlC = {};
        crList.concat(rlPick.map(rlOf)).concat(rlGhost).forEach(function (c) {
          if (rlC[c.name]) return;
          var same = rlCount[c.r] || 1;
          rlC[c.name] = { b: rlBox(c), r: c.r, on: c.on, cap: [
            [c.name + ' radius', c.r + 'px', c.r ? c.token : 'no radius, square'],
            [c.name + ' corner', String(same), (same === 1 ? 'component' : 'components') + ' with a ' + (c.r ? c.r + 'px' : 'square') + ' corner'],
            [c.name + ' border', c.on ? rlW + 'px' : 'none', c.on ? 'border on, as on ' + rlOnN + ' of ' + rlAll + ' components' + (lineT ? '  ·  ' + lineT.figma : '') : 'no border, as on ' + (rlAll - rlOnN) + ' of ' + rlAll + ' components']] };
        });
        var rlLoop = crList.map(function (c) { return c.name; }), c0 = rlC[rlLoop[0]], q0 = c0.b, cx0 = q0[0] + q0[4], cy0 = q0[1] + q0[4];
        var rlCapH = function (i) { var t = c0.cap[i]; return '<div class="cc-bk-rl-cap" data-i="' + i + '" style="--bk-cr:' + esc(ac1) + '"><span class="cc-bk-rl-t" style="' + fam + strong + '">' + esc(t[0]) + '</span><b style="' + fam + strong + '">' + esc(t[1]) + '</b><span class="cc-bk-rl-k">' + esc(t[2]) + '</span></div>'; };
        var rlLine = function (c, more) { return 'cc-bk-rl-line' + (c.on ? '' : ' is-off') + (more ? ' ' + more : ''); };
        var draw = '<div class="cc-bk-rl-stage"><svg class="cc-bk-rl-draw cc-bk-geo" viewBox="0 0 ' + W + ' ' + H + '" data-c="' + esc(JSON.stringify(rlC)) + '" data-loop="' + esc(JSON.stringify(rlLoop)) + '" data-ease="' + esc((EZ && EZ.length ? EZ[0].b : [0.42, 0, 0.58, 1]).join(',')) + '" data-ms="' + ((DU && DU.length ? DU.map(function (d) { return d.ms; }).filter(function (m) { return m <= 800; }).slice(-1)[0] : 0) || 500) + '" role="img" aria-label="' + esc('The radius of ' + rlLoop.join(', ')) + '">' +
          // every component in the loop drawn faint, the largest behind, each one an outline to click
          crList.slice().sort(function (a, b) { var p = rlC[a.name].b, r = rlC[b.name].b; return r[2] * r[3] - p[2] * p[3]; }).map(function (c) { var q = rlC[c.name].b, g = 'x="' + q[0] + '" y="' + q[1] + '" width="' + q[2] + '" height="' + q[3] + '" rx="' + q[4] + '"';
            return '<g class="cc-bk-rl cc-bk-rl-gh" data-k="' + esc(c.name) + '"><title>' + esc(c.name) + '</title><rect class="' + rlLine(c, 'cc-bk-rl-ghost') + '" ' + g + '/><rect class="cc-bk-rl-hit" ' + g + '/></g>'; }).join('') +
          '<g class="cc-bk-guide"><line class="cc-rv" x1="' + cx0 + '" y1="10" x2="' + cx0 + '" y2="' + (H - 10) + '"/><line class="cc-rh" x1="10" y1="' + cy0 + '" x2="' + (W - 10) + '" y2="' + cy0 + '"/><circle class="cc-rc" cx="' + cx0 + '" cy="' + cy0 + '" r="' + Math.max(0.01, q0[4]) + '"/></g>' +
          '<rect class="' + rlLine(rlC[rlLoop[0]], 'cc-bk-rl-lit') + '" x="' + q0[0] + '" y="' + q0[1] + '" width="' + q0[2] + '" height="' + q0[3] + '" rx="' + q0[4] + '"/>' +
          '<line class="cc-rl cc-bk-geo-ink" x1="' + cx0 + '" y1="' + cy0 + '" x2="' + (cx0 - q0[4] * 0.7071) + '" y2="' + (cy0 - q0[4] * 0.7071) + '"/><circle class="cc-rd cc-bk-geo-dot" cx="' + cx0 + '" cy="' + cy0 + '" r="3"/>' +
          '<text class="cc-rt cc-bk-geo-title" x="' + (cx0 + 10) + '" y="' + (cy0 + 20) + '">r = ' + c0.r + '</text></svg></div>';
        add('w2 h3 cc-bk-bare-pad cc-bk-rl-card', groundTile + ' data-rl="0"', draw.replace('<svg ', '<svg style="--bk-cr:' + esc(ac1) + ';--rl-w:' + rlW + 'px" ') + rlCapH(0));
        var crS = 3, crArc = function (r) { var R = Math.min(r * crS, 86); return 'M8 96 V' + (8 + R) + (R ? ' A' + R + ' ' + R + ' 0 0 1 ' + (8 + R) + ' 8' : '') + ' H96'; };
        add('w2 h3 cc-bk-bare-pad cc-bk-rl-card', groundTile + ' data-rl="1"', '<div class="cc-bk-rl-stage"><div class="cc-bk-corners" style="--bk-cr:' + esc(ac1) + ';--rl-w:' + rlW + 'px">' + crList.map(function (c, i) {
          return '<figure class="cc-bk-cr cc-bk-rl" data-k="' + esc(c.name) + '" data-r="' + c.r + '" title="' + esc(c.name) + '"><svg class="cc-bk-cr-svg" viewBox="0 0 104 104" aria-hidden="true"><path class="cc-bk-cr-g" d="M8 96 V8 H96"/><g class="cc-bk-cr-con"></g><path class="' + rlLine(c, 'cc-bk-cr-a') + '" pathLength="100" style="animation-delay:' + (i * 0.15).toFixed(2) + 's" d="' + crArc(c.r) + '"/></svg>' +
            '<figcaption class="cc-bk-cr-cap"><b style="' + fam + strong + '">' + esc(c.name).replace(/([a-z])([A-Z])/g, '$1<wbr>$2') + '</b><span>' + c.r + 'px</span></figcaption></figure>';
        }).join('') + '</div></div>' + rlCapH(1));
        add('w2 h3 cc-bk-bare-pad cc-bk-rl-card', groundTile + ' data-rl="2"', '<div class="cc-bk-rl-stage"><div class="cc-bk-rl-tex" role="img" aria-label="' + esc(rlOnN + ' of ' + rlAll + ' components bordered, ' + rlW + 'px') + '" style="--bk-cr:' + esc(ac1) + ';--rl-w:' + rlW + 'px">' + rlPick.map(function (n, i) {
          var c = rlOf(n), rx = Math.round(rlRound(c) * 49), g = 'x="1" y="1" width="98" height="98" rx="' + rx + '"';
          return '<svg class="cc-bk-tl cc-bk-rl" data-k="' + esc(n) + '" viewBox="0 0 100 100"><title>' + esc(n) + '</title><mask id="cc-bk-tm' + i + '" class="cc-bk-tl-mask" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120"><rect class="cc-bk-tl-m" pathLength="100" ' + g + '/></mask><rect class="' + rlLine(c, 'cc-bk-tl-base') + '" ' + g + '/><rect class="' + rlLine(c, 'cc-bk-tl-hl') + '" mask="url(#cc-bk-tm' + i + ')" ' + g + '/></svg>';
        }).join('') + '</div></div>' + rlCapH(2));
      }

      // The card's radius, large, with its corner drawn.
      // The radius card (its value large) is kept off the page for now: the radius drawing says it.
      if (false && radCard) add('w3 h1 cc-bk-radcard', tileCss(h1x, HUE1, onC1big), '<b style="' + fam + strong + '">' + radCard.n + '</b><span>' + esc(bkShort(radCard.t.figma)) + '<br>corner ' + radCard.n + 'px</span><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M4 56 V22 A18 18 0 0 1 22 4 H56" class="is-strong" style="fill:none;stroke:currentColor"/><path d="M4 22 H22 V4" style="fill:none;stroke:currentColor;stroke-dasharray:2 3"/></svg>');
      // Depth: the system's strongest shadow, its offsets drawn as dashed ghosts, its values beside it.
      var SH = null, SHS = [];
      BK_ALL.forEach(function (t) {
        if (!/(^|\/)blur$/i.test(t.figma)) return; var base = t.figma.replace(/\/blur$/i, ''), get = function (k) { return BK_ALL.find(function (x) { return x.figma.toLowerCase() === (base + '/' + k).toLowerCase(); }); };
        var x = get('x'), y = get('y'), b = bkPx(t), on = get('display'); if (!x || !y || !b) return;
        var live = on ? /^true$/i.test(bkNow(on)) : shadowsOn;   // its own switch, else the brand's switch for all
        SHS.push({ base: base, x: x, y: y, blur: t, b: b, spread: get('spread'), color: get('color'), on: on, live: live });
        // The strongest shadow that is on; with none on, the strongest there is, drawn flat.
        if (!SH || (live && !SH.live) || (live === SH.live && b > SH.b)) SH = { base: base, x: x, y: y, blur: t, b: b, spread: get('spread'), color: get('color'), on: on, live: live };
      });
      // The kit's cards: the brand's own card shadow when one is on (a card's, the shortest-named first), else none.
      // The general card first (card, cardPrimary, cardDefault), then any other card.
      var cardRank = function (g) { var n = g.base.split('/').slice(-2, -1)[0] || ''; return /^card$/i.test(n) ? 0 : /^card-?general$/i.test(n) ? 1 : /^card-?(primary|default|base)$/i.test(n) ? 2 : /card/i.test(n) ? 3 : 9; };
      var byCard = function (a, b) { return cardRank(a) - cardRank(b) || a.base.length - b.base.length; };
      // The general card decides: its shadow when its own switch is on, else none (another card's shadow never stands in).
      var genCard = SHS.filter(function (g) { return cardRank(g) < 3; }).sort(byCard)[0], cardSH = genCard && genCard.live ? genCard : null;
      if (cardSH) bkOut.style.setProperty('--bk-shadow', bkCss(cardSH.x, 'px') + ' ' + bkCss(cardSH.y, 'px') + ' ' + bkCss(cardSH.blur, 'px') + (cardSH.spread ? ' ' + bkCss(cardSH.spread, 'px') : '') + ' ' + (cardSH.color ? bkCss(cardSH.color) : 'rgba(0, 0, 0, .2)'));
      var anyCard = SHS.filter(function (g) { return cardRank(g) < 9; }).sort(byCard)[0];
      var general = SHS.filter(function (g) { return cardRank(g) < 3; }).sort(byCard)[0];
      if (general) cardSH = general.live ? general : null;   // the general card decides: its shadow on or off
      SH = general || cardSH || anyCard || SH;   // the card is the example: its shadow, on or off
      if (SH) {
        var sx = bkPx(SH.x) || 0, sy = bkPx(SH.y) || 0, sc = SH.color ? bkCss(SH.color) : 'rgba(0, 0, 0, .2)';
        var shadow = bkCss(SH.x, 'px') + ' ' + bkCss(SH.y, 'px') + ' ' + bkCss(SH.blur, 'px') + (SH.spread ? ' ' + bkCss(SH.spread, 'px') : '') + ' ' + sc;
        // Shadows off: the card all the same, flat, and the switch that turns them off named.
        var off = !SH.live, offBy = SH.on || shOn;
        // The depth of the card is shown by the exploded view below (its tile here is gone).
      }
      // The shapes (radii, border, depth) in their own rows, a little taller than the rest.
      var GEO = T.splice(0, T.length);
      // The easings as curves: their handles, a dot running each in its own duration, its numbers beside it.
      // One chart for each way the system moves (its easing and duration), up to four, sharing their tile's width; the
      // duration scale beside them.
      var CURVES = '', EZ = [], seenE = {}, seenEM = {}; MOV.forEach(function (m) { var b = bezierOf(m.ease), k = m.ease + m.ms; if (b && !seenEM[k] && EZ.length < MOST.curves) { seenEM[k] = 1; seenE[m.ease] = 1; EZ.push({ m: m, b: b }); } });
      if (EZ.length) {
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // A chart that fills its share of the tile: its lines scale (the stroke stays the same), its dots and words stay
        // crisp, and the running dot moves across in even time and up along the easing, as the value does.
        var plot = function (e) {
          var b = e.b, dur = Math.max(e.m.ms, 160) * 2, P = 'M0 100 C' + b[0] * 100 + ' ' + (1 - b[1]) * 100 + ' ' + b[2] * 100 + ' ' + (1 - b[3]) * 100 + ' 100 0';
          // Its name above the plot, never over it: an ease-out curve climbs through the plot's top left, where the name sat.
          return '<div class="cc-bk-curve"><span class="cc-bk-curve-name"><b>' + esc(e.m.name) + '</b><span>cubic-bezier(' + b.join(', ') + ')</span></span><div class="cc-bk-curve-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
            '<line x1="0" y1="100" x2="100" y2="100" class="cc-bk-geo-axis"/><line x1="0" y1="100" x2="0" y2="0" class="cc-bk-geo-axis"/><line x1="0" y1="0" x2="100" y2="0" class="cc-bk-guide-l"/>' +
            // The curve's handles, faint and without knobs: drawn to explain the curve, nothing to drag.
            '<line x1="0" y1="100" x2="' + b[0] * 100 + '" y2="' + (1 - b[1]) * 100 + '" class="cc-bk-handle-l"/><line x1="100" y1="0" x2="' + b[2] * 100 + '" y2="' + (1 - b[3]) * 100 + '" class="cc-bk-handle-l"/>' +
            '<path d="' + P + '" class="is-strong" style="fill:none;stroke:' + esc(ac1) + '"/></svg>' +
            '<i class="cc-bk-runner" style="animation-duration:' + dur + 'ms, ' + dur + 'ms;animation-timing-function:linear, ' + esc(e.m.ease) + '"></i>' +
            '</div>' +
            '<div class="cc-bk-curve-axis"><span>0ms</span><span>' + e.m.ms + 'ms</span></div></div>';
        };
        var CURVES = '<div class="cc-bk-curves">' + EZ.map(plot).join('') + '</div>';   // placed after the duration scale, on its right
      }
      // The durations as bars filling in their own time and easing.
      // Every duration the system names, those no curve is paired with among them.
      var DU = [], seenD = {}; MOV.concat(DTK.map(function (d) { return { name: d.name, ms: d.ms, ease: ETK.length ? ETK[0].ease : 'ease', kind: 'slide' }; })).forEach(function (m) { if (!seenD[m.ms]) { seenD[m.ms] = 1; DU.push(m); } }); DU.sort(function (a, b) { return a.ms - b.ms; });
      if (DU.length) add('w2 h2', groundTile, '<b class="cc-bk-dur-title" style="' + fam + strong + '">duration scale</b><div class="cc-bk-durs">' + DU.slice(0, MOST.durations).map(function (m, i) {
        return '<span>' + m.ms + 'ms</span><i style="background:' + esc(i === DU.length - 1 ? onG : 'var(--cc-muted)') + ';animation-duration:' + Math.max(m.ms, 100) + 'ms;animation-timing-function:' + esc(m.ease) + '"></i>';
      }).join('') + '</div><span class="cc-bk-dur-note">' + esc(Object.keys(seenE).concat(DU.map(function (m) { return m.ease; })).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 3).join('  ·  ')) + '</span>');
      if (CURVES) add('w4 h2', bg2, CURVES);
      // The pairs as one stripe across the width, running: each background with the text Figma names for it.
      var PAIRS = '', pn = {};
      // The system's own surfaces: each component's background with its text on it and its own radius (the toast's
      // variants first, then the buttons, then any other component that has all three), named; the semantic pairs when the
      // system has none. "Aa" in the text colour, the contrast between them, the radius drawn in the corner.
      var SURF_H = [7.4, 6, 8.2, 6.5, 7.8, 6, 6.9];   // heights in rows of 16px, alternating, so the stripe moves
      var STATE = /^(hover|press|pressed|active|focus|focused|selected|disabled|error|statelayer|appearance)$/i;
      var byComp = {};
      BK_ALL.forEach(function (t) {
        var p = t.figma.split('/'), at = p.indexOf('background'); if (at < 1 || !/colou?r$/i.test(p[p.length - 1]) || !bkIsCol(t)) return;
        var mid = p.slice(at + 1, -1); if (mid.some(function (x) { return STATE.test(x); })) return;
        var base = p.slice(0, at).join('/'), v = mid.filter(function (x) { return !/^default$/i.test(x); }).join('/');
        (byComp[base] = byComp[base] || { base: base, bgs: [] }).bgs.push({ t: t, v: v });
      });
      var findT = function (re) { return BK_ALL.find(function (x) { return re.test(x.figma); }); };
      var escRe = function (x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
      var compRank = function (n) { return /(^|\/)toast$/i.test(n) ? 0 : /button-?primary$/i.test(n) ? 1 : /button-?secondary$/i.test(n) ? 2 : /button-?(negative|danger|destructive)$/i.test(n) ? 3 : /button-?(positive|success)$/i.test(n) ? 4 : /button/i.test(n) ? 5 : /badge|tag|chip|alert|banner|snackbar/i.test(n) ? 6 : 7; };
      var SURF = [];
      Object.keys(byComp).sort(function (a, b) { return compRank(a) - compRank(b) || a.length - b.length; }).forEach(function (base) {
        var e = byComp[base], B = escRe(base);
        var rad = findT(new RegExp('^' + B + '/radius/(all|top-?left)$', 'i'));
        if (!rad) return;
        e.bgs.forEach(function (bg) {
          if (SURF.length >= 12) return;
          var V = bg.v ? escRe(bg.v) + '/' : '';
          var fg = findT(new RegExp('^' + B + '/(icon-?text|text|label|content)/' + V + '(default/)?colou?r$', 'i')) || (bg.v ? null : findT(new RegExp('^' + B + '/(icon-?text|text|label)/colou?r$', 'i')));
          if (!fg) return;
          var bh = bkHex(bg.t), fh = bkHex(fg); if (!bkRgb(bh) || !bkRgb(fh)) return;
          SURF.push({ name: base.split('/').filter(function (x) { return !/^(advanced|base|semantic)$/i.test(x); }).join('/') + (bg.v ? ' · ' + bg.v : ''), b: bg.t, t: fg, r: bkRatio(bh, fh), rad: rad, rn: bkPx(rad) });
        });
      });
      var surfaceHTML = function (o, i) {
        var rn = Math.min(o.rn || 0, 24);
        var corner = '<svg class="cc-bk-corner" viewBox="0 0 28 28" aria-hidden="true"><path d="M2 26 V' + (2 + rn) + (rn ? ' A' + rn + ' ' + rn + ' 0 0 1 ' + (2 + rn) + ' 2' : '') + ' H26"/></svg>';
        return '<span class="cc-bk-surface" style="--bk:' + esc(bkCss(o.b)) + ';--bk-on:' + esc(bkCss(o.t)) + ';height:calc(var(--cc-space-l) * ' + SURF_H[i % SURF_H.length] + ')' + (o.rad ? ';border-radius:' + esc(bkCss(o.rad, 'px')) : '') + '" title="' + esc(o.t.figma + ' on ' + o.b.figma + (o.rad ? ', ' + o.rad.figma : '')) + '">' + corner +
          '<span class="cc-bk-surface-top"><b style="' + fam + strong + '">Aa</b><span>' + (o.r ? o.r.toFixed(1) + ':1' : '') + '</span></span>' +
          '<span class="cc-bk-surface-meta">' + esc(tkCodeOf(o.b.figma)) + '</span></span>';   // its background's variable only (the rest in its title)
      };
      var pchips;
      if (SURF.length) pchips = SURF.map(surfaceHTML).join('');
      else pchips = pairs.filter(function (p) { var n = bkHex(p.b) + bkHex(p.t); if (pn[n]) return false; pn[n] = 1; return true; }).map(function (p, i) {
        var r = RAD.length ? RAD[i % RAD.length] : null;
        return surfaceHTML({ name: p.b.figma, b: p.b, t: p.t, r: p.r, rad: r ? r.t : null, rn: r ? r.n : 0 }, i);
      }).join('');
      if (pchips) PAIRS = '<div class="cc-bk-stripe"><div class="cc-bk-stripe-run">' + new Array(5).join(pchips) + '</div></div>';   // four times over, endless
      // Icons and charts: one icon magnified with two lenses (its end and its corner), and the system's own charts drawn
      // from their tokens (the pie's slices, the columns' bars).
      var ICON = '';
      var mono = icons.filter(function (id) { var el = document.getElementById(id), h = el ? el.innerHTML : ''; return !/(fill|stroke)="#(?!000|fff)[0-9a-f]{3,6}"/i.test(h) && !/(fill|stroke)="(?!none|currentColor)[a-z]+"/i.test(h); });
      if (!mono.length) mono = icons;
      // An icon's own size: the one Figma gives it, else its drawing's.
      var natOf = function (id) { var F = DATA.iconFigma || {}; if (F[id] && F[id].size) return F[id].size; var vb = (document.getElementById(id).getAttribute('viewBox') || '').split(/[\s,]+/); return Number(vb[3]) || Number(vb[2]) || 24; };   // its height: an icon drawn a little wider (26 × 24) is still 24
      // The icons at the size most of them have, for the cells and chips: an illustration-sized one stays out.
      var sizeCount = {}; mono.forEach(function (id) { var z = natOf(id); sizeCount[z] = (sizeCount[z] || 0) + 1; });
      var usual = Number(Object.keys(sizeCount).sort(function (a, b) { return sizeCount[b] - sizeCount[a]; })[0]), monoStd = mono.filter(function (id) { return natOf(id) === usual; });
      if (!monoStd.length) monoStd = mono;
      var nameOf = function (id) { return String(id).replace(/^(ic|icons?)[-_]/i, '').replace(/^[smlx]{1,2}-/i, '').replace(/-[smlx]{1,2}$/i, ''); };
      var IT = [], addI = function (cls, attrs, inner) { IT.push('<div class="cc-bk-t ' + cls + '" ' + attrs + '>' + inner + '</div>'); };
      if (mono.length) {
        // One icon, magnified on its grid, with two lenses: where its line ends and where it turns, each drawn again
        // large beside it, its pixel grid behind, with the stroke measured across it.
        var an = iconAnatomy(monoStd.slice(Math.floor(monoStd.length / 4)).concat(monoStd.slice(0, Math.floor(monoStd.length / 4))));
        // The icon in the system's own icon colours: the four used most (each value once), each on the brand ground it
        // reads best on (the primary, ink or paper, 3:1 at least; never the card's own ground, where the square would
        // vanish), the grounds varied.
        var swGrounds = [{ css: HUE1, hex: h1x }, { css: INK, hex: ink }, { css: PAPER, hex: paper }], swByHex = {};
        bkCols.filter(function (t) { return /icon/i.test(t.figma); }).forEach(function (t) { var swHx = bkHex(t); if (!bkRgb(swHx)) return; (swByHex[swHx] = swByHex[swHx] || { t: t, n: 0 }).n++; });
        var swUsed = {}, iconSw = [];
        Object.keys(swByHex).sort(function (a, b) { return swByHex[b].n - swByHex[a].n; }).forEach(function (swHx) {
          if (iconSw.length >= 4) return;
          var swOk = swGrounds.map(function (g, k) { return { g: g, k: k, r: bkRatio(swHx, g.hex) || 0 }; }).filter(function (o) { return o.r >= 3; })
            .sort(function (a, b) { return ((swUsed[a.k] || 0) - (swUsed[b.k] || 0)) || (b.r - a.r); })[0];
          if (!swOk) return;
          swUsed[swOk.k] = (swUsed[swOk.k] || 0) + 1; iconSw.push({ bg: swOk.g.css, fg: bkCss(swByHex[swHx].t) });
        });
        // Too few: the brand's own pairs fill it (on the primary, paper on ink, ink on paper).
        [{ bg: HUE1, fg: onC1big }, { bg: INK, fg: PAPER }, { bg: PAPER, fg: INK }, { bg: HUE1, fg: INK }].forEach(function (o) { if (iconSw.length < 4) iconSw.push(o); });
        // One is always on the primary, last: in an icon colour that reads on it (3:1), else the brand's colour for words on it.
        if (!iconSw.some(function (o) { return o.bg === HUE1; })) {
          var onHue = Object.keys(swByHex).filter(function (h) { return (bkRatio(h, h1x) || 0) >= 3; }).sort(function (a, b) { return swByHex[b].n - swByHex[a].n; })[0];
          iconSw[3] = { bg: HUE1, fg: onHue ? bkCss(swByHex[onHue].t) : onC1big };
        } else iconSw.push(iconSw.splice(iconSw.findIndex(function (o) { return o.bg === HUE1; }), 1)[0]);
        // One in the primary itself, third, linked to its token (not a component's that only shares its value in one
        // mode or brand), on the neutral ground it reads best on.
        var hueOn = [{ css: INK, hex: ink }, { css: PAPER, hex: paper }].sort(function (a, b) { return (bkRatio(h1x, b.hex) || 0) - (bkRatio(h1x, a.hex) || 0); })[0];
        iconSw = iconSw.filter(function (o) { return o.bg === HUE1 || String(bkCssHex(o.fg)).toLowerCase() !== String(h1x).toLowerCase(); });
        iconSw.splice(Math.min(2, iconSw.length - 1), 0, { bg: hueOn.css, fg: HUE1 });
        iconSw = iconSw.slice(0, 3).concat(iconSw.slice(-1));
        // The first two on the two neutrals, in every mode: the light one first, then the dark one with a light icon.
        // An icon colour of the system's on each is kept; a square missing is the neutrals' own pair.
        if (iconSw.length > 3) {
          var inkDark = (bkRatio(ink, '#ffffff') || 0) >= (bkRatio(paper, '#ffffff') || 0), LIGHT = inkDark ? PAPER : INK, DARK = inkDark ? INK : PAPER;
          if (iconSw[0].bg !== LIGHT && iconSw[1].bg === LIGHT) iconSw.splice(0, 2, iconSw[1], iconSw[0]);
          if (iconSw[0].bg !== LIGHT) iconSw[0] = { bg: LIGHT, fg: DARK };
          if (iconSw[1].bg !== DARK) iconSw[1] = { bg: DARK, fg: LIGHT };
        }
        if (an) addI('w6 h5 cc-bk-bare-pad cc-bk-lens-t', bg2, lensTile(an, iconSw) + lensTile(an, iconSw, true));   // both arrangements: the page shows the one its width takes
      }
      ICON = '<div class="cc-bk-bento">' + IT.join('') + '</div>'; IT = [];   // the charts follow, at the end of the kit
      // The charts, moving: the system's own chart tokens (the pie's slices and separator, the columns' bars, column,
      // labels and lines, the bars' tracks and fills), set moving in the brand's own motion. The values are a sample that
      // changes on a loop: each change eases in over one of the brand's durations, in its easing, one part after the
      // other a short duration apart. Still with reduced motion.
      var chTok = function (re) { return BK_ALL.find(function (t) { return re.test(t.figma); }); };
      var chEz = EZ && EZ.length ? EZ[0] : null, chEase = chEz ? 'cubic-bezier(' + chEz.b.join(', ') + ')' : (MOV[0] ? MOV[0].ease : 'ease-in-out');
      var chMsList = DU && DU.length ? DU.map(function (d) { return d.ms; }) : [200, 400];
      var chMs = chMsList.filter(function (m) { return m <= 800; }).slice(-1)[0] || chMsList[0], chStep = Math.max(40, Math.min(chMsList[0], 120));
      var chMotion = '<span class="cc-bk-ch-motion">' + chMs + 'ms  ·  ' + esc(chEase) + '</span>';
      // The pie: its slices, as a ring; its separator's thickness the gap between them; the first share in the middle.
      var slices = BK_ALL.filter(function (t) { return /chart-?pie\/slice\/[^/]+\/colou?r$/i.test(t.figma); }).slice(0, 5);
      if (!slices.length) slices = [hero, second, third].filter(Boolean);
      if (slices.length) {
        var sep = chTok(/chart-?pie\/separator\/static\/thickness$/i), SHARE = [35, 25, 20, 20, 15].slice(0, slices.length), tot = SHARE.reduce(function (a, b) { return a + b; }, 0), C = 2 * Math.PI * 70, acc = 0;
        var arcs = slices.map(function (t, i) { var len = C * SHARE[i] / tot, a = '<circle cx="100" cy="100" r="70" style="stroke:' + esc(bkCss(t)) + ';stroke-dasharray:' + len.toFixed(1) + ' ' + C.toFixed(1) + ';stroke-dashoffset:' + (-acc).toFixed(1) + ';--i:' + i + '"/>'; acc += len; return a; }).join('');
        var gaps = sep ? slices.map(function (t, i) { var at = SHARE.slice(0, i).reduce(function (x, y) { return x + y; }, 0) / tot * 360; return '<line x1="100" y1="100" x2="190" y2="100" style="stroke:' + esc(INK) + ';stroke-width:' + esc(bkCss(sep, 'px')) + ';transform:rotate(' + at.toFixed(1) + 'deg);--i:' + i + '"/>'; }).join('') : '';
        addI('w2 h3 cc-bk-ch-pie-t', groundTile, '<span class="cc-bk-geo-note">' + esc(bkShort(slices[0].figma.replace(/\/[^/]+\/[^/]+$/, ''))) + '</span>' +
          '<div class="cc-bk-ch-ring"><svg viewBox="0 0 200 200" class="cc-bk-pie" data-c="' + C.toFixed(1) + '" aria-hidden="true">' + arcs + gaps + '</svg><b class="cc-bk-ch-mid" style="' + fam + strong + 'color:' + esc(bkCss(slices[0])) + '">' + Math.round(SHARE[0] / tot * 100) + '%</b></div>' +
          '<span class="cc-bk-geo-note">' + (sep ? 'separator ' + bkPx(sep) + 'px  ·  ' : '') + plural(slices.length, 'slice', 'slices') + '</span>');
      }
      // The columns: the bars idle, the tallest selected with its column behind it, the labels idle and selected, the
      // lines across at their own thickness and colour.
      var barSel = chTok(/chart-?column\/bar\/background\/selected\/colou?r$/i), barIdle = chTok(/chart-?column\/bar\/background\/idle\/colou?r$/i), barR = chTok(/chart-?column\/bar\/radius\/top-?left$/i);
      var colSel = chTok(/chart-?column\/column\/background\/selected\/colou?r$/i), colR = chTok(/chart-?column\/column\/radius\/selected\/top-?left$/i);
      var labIdle = chTok(/chart-?column\/bar\/label\/idle\/colou?r$/i), labSel = chTok(/chart-?column\/bar\/label\/selected\/colou?r$/i);
      var lineC = chTok(/chart-?column\/lines\/background\/colou?r$/i), lineW = chTok(/chart-?column\/lines\/thickness$/i);
      if (barSel || barIdle) {
        var HTS = [40, 72, 55, 90, 30, 64], DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bR = barR ? bkCss(barR, 'px') : 'var(--bk-rad-s)';
        var colVars = '--c-idle:' + (barIdle ? bkCss(barIdle) : HUE2) + ';--c-sel:' + (barSel ? bkCss(barSel) : HUE1) + ';--c-col:' + (colSel ? bkCss(colSel) : 'transparent') + ';--c-col-r:' + (colR ? bkCss(colR, 'px') : bR) + ';--c-bar-r:' + bR +
          ';--c-lab:' + (labIdle ? bkCss(labIdle) : 'inherit') + ';--c-lab-sel:' + (labSel ? bkCss(labSel) : 'inherit') + ';--c-line:' + (lineC ? bkCss(lineC) : 'currentColor') + ';--c-line-w:' + (lineW ? bkCss(lineW, 'px') : 'var(--bk-line-w, 1px)');
        addI('w4 h3 cc-bk-ch-col-t', groundTile, '<div class="cc-bk-col-head"><b style="' + fam + strong + '">' + esc(bkShort((barSel || barIdle).figma.split('/').slice(0, 2).join('/'))) + '</b>' + chMotion + '</div>' +
          '<div class="cc-bk-ch-cols" style="' + esc(colVars) + '">' + HTS.map(function (h, i) { return '<span class="' + (i === 3 ? 'is-sel' : '') + '" style="--i:' + i + '"><span class="cc-bk-ch-bar"><i style="height:' + h + '%"></i></span><small>' + DAYS[i] + '</small></span>'; }).join('') + '</div>');
      }
      // The bars: one for each state the system has a track and a fill for, each filling to its share.
      var hStates = ['positive', 'informative', 'neutral', 'warning', 'negative'].map(function (st) { var tr = chTok(new RegExp('chart-?bar\\/track\\/' + st + '\\/colou?r$', 'i')), fi = chTok(new RegExp('chart-?bar\\/percentage\\/' + st + '\\/colou?r$', 'i')); return tr && fi ? { st: st, tr: tr, fi: fi } : null; }).filter(Boolean);
      if (hStates.length) {
        var hBg = chTok(/chart-?bar\/background\/colou?r$/i), hLab = chTok(/chart-?bar\/label\/colou?r$/i), hR = chTok(/chart-?bar\/radius\/all$/i), PCT = [72, 48, 60, 35, 20];
        var hbg = hBg ? bkHex(hBg) : paper;
        addI('w6 h2 cc-bk-ch-bar-t', tileCss(hbg, hBg ? bkCss(hBg) : PAPER, hLab ? bkCss(hLab) : readOn(hbg)), '<div class="cc-bk-col-head"><b style="' + fam + strong + '">' + esc(bkShort(hStates[0].tr.figma.split('/').slice(0, 2).join('/'))) + '</b>' + chMotion + '</div>' +
          '<div class="cc-bk-ch-bars">' + hStates.map(function (h, i) { return '<span style="--i:' + i + '"><small>' + esc(h.st) + '</small><span class="cc-bk-ch-track" style="background:' + esc(bkCss(h.tr)) + ';border-radius:' + esc(hR ? bkCss(hR, 'px') : 'var(--bk-rad-s)') + '"><i style="width:' + PCT[i] + '%;background:' + esc(bkCss(h.fi)) + ';border-radius:inherit"></i></span><b>' + PCT[i] + '%</b></span>'; }).join('') + '</div>');
      }
      // The order on the page: the bars, full width, then the pie beside the columns.
      if (hStates.length) IT.unshift(IT.pop());
      var CHARTS = IT.length ? '<div class="cc-bk-bento cc-bk-charts" style="--ch-ms:' + chMs + 'ms;--ch-ease:' + esc(chEase) + ';--ch-step:' + chStep + 'ms" data-loop="' + Math.max(2400, chMs * 6) + '">' + IT.join('') + '</div>' : '';
      html = html.replace('%%BK-RUN%%', RUN);
      // Under the colours: geometry and motion, the pairs, the icons and charts, and the numbers to close.
      // Numbers: the brand's own values set huge, cropped by their tiles, in its hues: how many tokens (counting up),
      // its largest radius, its durations sliding, its contrast, its icon sizes rolling, its spacing, its values running.
      var NT = [], addN = function (cls, attrs, inner) { NT.push('<div class="cc-bk-t cc-bk-num ' + cls + '" ' + attrs + '>' + inner + '</div>'); };
      var lbl = function (t, side) { return '<span class="cc-bk-num-label' + (side ? ' is-right' : '') + '">' + esc(t) + '</span>'; };
      addN('w4 h3', groundTile, lbl(plural(Object.keys(colls).length, 'collection', 'collections') + ' · tokens') + '<b class="cc-bk-num-xl" style="' + fam + strong + 'color:' + esc(onG) + '" data-bk-count="' + BK_ALL.length + '">' + BK_ALL.length + '</b>');
      if (radPos.length) { var rl = radPos[radPos.length - 1]; addN('w2 h2', groundTile, lbl(bkShort(rl.t.figma)) + '<b class="cc-bk-num-l is-right" style="' + fam + strong + 'color:' + esc(onG) + '">' + rl.n + '</b>'); }
      var msList = DU.map(function (m) { return m.ms; });
      if (msList.length) addN('w2 h1 cc-bk-num-run', groundTile, '<b class="cc-bk-num-slide" style="' + fam + strong + '">' + msList.map(function (v) { return v + '<em style="color:' + esc(onG) + '">ms</em>'; }).join(' ') + '</b>');
      if (hero && second) addN('w2 h2', tileCss(h2x, HUE2, on2), lbl('contrast · ' + second.figma + ' on ' + hero.figma) + '<b class="cc-bk-num-m" style="' + fam + strong + 'color:' + esc(readOn(h2x, h1x, HUE1, 3)) + '">' + (bkRatio(h1x, h2x) || 0).toFixed(1) + '<small>:1</small></b>');
      var izs = mono.length ? Object.keys(sizeCount).map(Number).sort(function (a, b) { return a - b; }).slice(0, 4) : [];
      if (izs.length > 1) addN('w2 h2', bg2, lbl('icon sizes') + '<div class="cc-bk-num-roll" style="' + fam + strong + '"><div style="--n:' + izs.length + '">' + izs.concat([izs[0]]).map(function (z, i) { return '<span' + (i % 2 ? ' style="color:' + esc(ac1) + '"' : '') + '>' + z + '</span>'; }).join('') + '</div></div>');
      if (GAPS.length) addN('w2 h2', groundTile, lbl('spacing · ' + GAPS[0].n + ' → ' + GAPS[GAPS.length - 1].n, true) + '<b class="cc-bk-num-l" style="' + fam + strong + 'color:' + esc(onG) + '">' + GAPS[GAPS.length - 1].n + '</b><b class="cc-bk-num-s" style="' + fam + '">' + GAPS[0].n + '</b>');
      var NUMS = '<div class="cc-bk-bento">' + NT.join('') + '</div>';
      // Regular to Display, and the scale: the body style (the regular one nearest 16px) turning into the largest, its
      // cap height, x-height, baseline and line height measured in the brand's own family; every size the brand has,
      // each set in its own tokens; and the sizes as bars. Every number is the brand's.
      var MORPH = '';
      var tv = function (o) { return o && o.var ? 'var(' + o.var + (o.said ? ', ' + o.said : '') + ')' : ''; };   // `said`: what the CSS gives it, for a variable set only inside a component
      // A line height said as a number of times the size (1.25) is that many of its own size's pixels.
      // What a size that follows its box says: the ends of its clamp(), a share of the box as a percentage and the rest in px.
      var fluidSay = function (v) {
        var end = function (s) { var m = /^\s*(-?[\d.]+)(cq\w+|rem|px)\s*$/.exec(s || ''); return !m ? null : /^cq/.test(m[2]) ? { n: +m[1], u: '%' } : { n: Math.round(m[1] * (m[2] === 'rem' ? 16 : 1)), u: 'px' }; };
        var one = end(v); if (one) return one.n + one.u + ' of its container';
        var m = /^\s*clamp\(([\s\S]*)\)\s*$/.exec(v), at = [], d = 0, from = 0, body = m ? m[1] : '';
        for (var i = 0; i <= body.length; i++) { var c = body[i]; if (c === '(') d++; else if (c === ')') d--; else if ((c === ',' && !d) || i === body.length) { at.push(body.slice(from, i)); from = i + 1; } }
        var a = end(at[0]), b = at.length === 3 ? end(at[2]) : null, mid = at.length === 3 ? end(at[1]) : null;
        if (!a || !b) return 'set by its container';
        var range = a.u === b.u ? a.n + '–' + b.n + b.u : a.n + a.u + '–' + b.n + b.u;
        return a.u === '%' && b.u === '%' ? range + ' of its container' : range + (mid && mid.u === '%' ? ', ' + mid.n + '% of its container' : ', set by its container');
      };
      var lhIn = function (n, px) { return n > 0 && n < 4 ? Math.round(n * px * 10) / 10 : n; };
      var stySized = (TOKENS.typography || []).filter(function (st) { return st.size && st.size.var; });
      // None in Figma: the styles its CSS variables name, the shortest name first, so it is the one kept for a size several share.
      var styCode = !stySized.length && !!DATA.typeFromCode;
      if (styCode) stySized = DATA.typeFromCode.styles.map(function (st) {
        var out = { scale: st.scale, at: st.at };
        ['size', 'weight', 'lh', 'ls', 'family'].forEach(function (k) { if (st[k]) out[k] = { var: st[k].var, value: st[k].value, said: st[k].value }; });
        return out;
      }).sort(function (a, b) { return a.scale.length - b.scale.length; });
      var STY = stySized.map(function (st) {
        var px = parseFloat(bkRead('fontSize', tv(st.size))) || parseFloat(st.size.value) || 0;
        var w = st.weight ? (parseFloat(bkRead('fontWeight', tv(st.weight))) || parseFloat(st.weight.value) || 400) : 400;
        var lh = st.lh ? (parseFloat(st.lh.value) < 4 ? lhIn(parseFloat(st.lh.value), px) : parseFloat(bkRead('lineHeight', tv(st.lh))) || 0) : 0;
        var lsPx = st.ls ? parseFloat(bkRead('letterSpacing', tv(st.ls))) || 0 : 0;
        return { st: st, name: st.scale || st.size.figma, px: px, w: w, lh: lh, ls: px ? lsPx / px : 0 };
      }).filter(function (x) { return x.px; });
      // A size that follows the box it is in (10cqi) has none of its own: measured here it said this page's width. It leaves
      // the scale for a line of its own under it, which says its range, unless too few sizes would be left to draw one.
      var FLUID = [], fluidOf = function (x) { return [x.st.size.value, x.st.size.var ? bkVarNow(x.st.size.var) : ''].map(String).find(function (v) { return /\dcq(?:[wihb]|min|max)\b/.test(v); }); };
      (function () { var fixed = STY.filter(function (x) { return !fluidOf(x); }); if (fixed.length < 2 || fixed.length === STY.length) return; FLUID = STY.filter(fluidOf).map(function (x) { return { name: x.name, say: fluidSay(fluidOf(x)) }; }); STY = fixed; })();
      var near16 = function (list) { return list.slice().sort(function (a, b) { return Math.abs(a.px - 16) - Math.abs(b.px - 16) || a.w - b.w; })[0]; };
      var reg = near16(STY.filter(function (x) { return /regular|body|book|normal/i.test(x.name); })) || near16(STY);
      var disp = STY.slice().sort(function (a, b) { return b.px - a.px || b.w - a.w; })[0];
      // A small scale whose body style is also its largest (13, 11 and 9px): the next style is the one compared with.
      if (reg && disp === reg && STY.length > 1) reg = near16(STY.filter(function (x) { return x !== disp; }));
      if (reg && disp && disp !== reg) {
        // The family's own proportions, measured at the display size: its cap height and x-height.
        var famFont = String(bkRead('fontFamily', famCss || 'inherit'));
        var cv = document.createElement('canvas').getContext('2d'), metric = function (ch) { cv.font = disp.w + ' 100px ' + famFont; var m = cv.measureText(ch); return (m.actualBoundingBoxAscent || 0) / 100; };
        // Measured in the family itself: when it has not loaded yet (a fallback's letters measured), drawn again once it has.
        var fontStr = disp.w + ' 100px ' + famFont;
        if (document.fonts && !document.fonts.check(fontStr) && bkOut._fontWait !== fontStr) { bkOut._fontWait = fontStr; document.fonts.load(fontStr).then(function () { if (document.fonts.check(fontStr)) bkDraw(); }); }   // waited for once per family: a theme with a family of its own was measured in a fallback's letters, its cap height and x-height off the letters
        var capR = metric('A') || metric('H') || 0.7, xR = metric('a') || metric('x') || 0.5;   // measured on the letters drawn (Aa): on H and x, an A's point and an a's round top rose past their lines in a serif (the owner's, 6 December 2026)
        var F = 250, BASE = 250, W2 = 480, aaX = W2 - 4;   // the drawing: letters 250 units tall on a baseline at 250, wide enough that the guides' names (on the left) never reach the letters (on the right)
        // The weights the text styles use, each named as the styles name it (m/regular: regular): the letters and the
        // scale step through them together, one after the other.
        var WTS = [], wName = {}; STY.forEach(function (x) { if (WTS.indexOf(x.w) < 0) WTS.push(x.w); var nm = String(x.name).split('/').slice(-1)[0]; if (!wName[x.w] && nm !== String(x.name)) wName[x.w] = nm; }); WTS.sort(function (a, b) { return a - b; });
        var wChips = WTS.length > 1 ? '<span class="cc-bk-tm-ws">' + WTS.map(function (w) { return '<i>' + w + (wName[w] ? '  ·  ' + esc(wName[w]) : '') + '</i>'; }).join('') + '</span>' : '';
        var lhPx = disp.lh || Math.round(disp.px * 1.2);
        // The scale: one line for each size the brand has (its regular style where there is one), largest first.
        var bySize = {}; STY.forEach(function (x) { var k = Math.round(x.px); if (!bySize[k] || (x === reg) || (/regular/i.test(x.name) && bySize[k] !== reg)) bySize[k] = x; });
        var scale = Object.keys(bySize).map(Number).sort(function (a, b) { return b - a; }).map(function (k) { return bySize[k]; });
        // Eight at most, the body size always one of them: what every other is compared with.
        scale = scale.indexOf(reg) >= 8 ? scale.slice(0, 7).concat([reg]) : scale.slice(0, 8);
        // Every breakpoint's sizes in the theme chosen, read from its own variables (a probe in each mode): the tile steps
        // through them, each in each weight, the letters, the scale and the bars together. Starts at the page's own.
        var bpMode = (DATA.modes || []).find(function (m) { return m.attr === 'data-size'; }), bpEl = bkOut.closest('[data-size]'), bpVal = bpEl ? bpEl.getAttribute('data-size') : '';
        var bpList = bpMode && (bpMode.values || []).length ? bpMode.values : [{ label: '', value: '' }];
        var tmProbe = document.createElement('div'); tmProbe.hidden = true; bkOut.appendChild(tmProbe);
        var BPV = bpList.map(function (m) {
          if (m.value) tmProbe.setAttribute('data-size', m.value); else tmProbe.removeAttribute('data-size');
          var cs = getComputedStyle(tmProbe), at = function (v, dflt, px) { var said = cs.getPropertyValue(v), n = parseFloat(said) * (/rem\s*$/.test(said) ? 16 : 1); return isFinite(n) && n > 0 ? Math.round(px ? lhIn(n, px) : n) : dflt; };
          return { label: m.label, px: scale.map(function (x) { return at(x.st.size.var, Math.round(x.px)); }), lh: disp.st.lh && disp.st.lh.var ? at(disp.st.lh.var, Math.round(lhPx), at(disp.st.size.var, Math.round(disp.px))) : Math.round(lhPx) };
        });
        tmProbe.remove();
        // Its code's own type package says each size at each breakpoint: those, whatever the variables hold.
        if (styCode && DATA.typeFromCode.widths) {
          var remPx = function (v) { return parseFloat(v) * (/rem\s*$/.test(v) ? 16 : 1); };
          bpList = DATA.typeFromCode.widths.map(function (w) { return { label: /^[a-z]{1,3}$/.test(w.label) ? w.label.toUpperCase() : capital(w.label), value: w.value }; });
          BPV = bpList.map(function (m) {
            var px = scale.map(function (x) { var a = x.st.at && x.st.at[m.value]; var v = a && a.size ? remPx(a.size) : 0; return v ? Math.round(v) : Math.round(x.px); }), d = disp.st.at && disp.st.at[m.value];
            return { label: m.label, px: px, lh: Math.round(d && d.lh ? lhIn(remPx(d.lh), px[0]) : lhPx) };
          });
        }
        // A choice of breakpoints that changes no size is none.
        if (BPV.every(function (b) { return b.lh === BPV[0].lh && b.px.join() === BPV[0].px.join(); })) { bpList = [bpList[0]]; BPV = [BPV[0]]; }
        var bpAt = Math.max(0, bpList.findIndex(function (m) { return m.value === bpVal; }));
        var maxAll = Math.max.apply(null, BPV.map(function (b) { return Math.max.apply(null, b.px); })), now = BPV[bpAt];
        var regAt = scale.indexOf(reg), xxlNow = now.px[0];
        // The drawing at this breakpoint's largest size, relative to the largest of all, so a smaller one draws smaller.
        var fNow = F * xxlNow / maxAll, guide = function (cls, y, label, muted) { return '<g class="' + cls + '" style="transform:translateY(' + Math.round(y) + 'px)"><line x1="0" y1="0" x2="' + W2 + '" y2="0" class="' + (muted ? 'is-mute is-dash' : cls === 'cc-tm-x' ? 'is-acc is-dash' : 'is-acc') + '"/><text x="4" y="-6" class="' + (muted ? 'is-mute' : 'is-acc') + '">' + label + '</text></g>'; };
        var lhY = function (b, f) { return BASE + (b.lh / b.px[0] - 1) * f + f * 0.22; };
        // Tall enough for its lowest guide at every breakpoint: a line height below the drawing (17px on 13px letters) spilled
        // out of it, over the weights under it.
        var tmH = Math.max(330, Math.ceil(Math.max.apply(null, BPV.map(function (b) { return lhY(b, F * b.px[0] / maxAll); })) + 12));
        var bpChips = bpList.length > 1 ? '<span class="cc-bk-tm-ws cc-bk-tm-bps">' + bpList.map(function (m, i) { return '<i data-bp="' + i + '" role="button" tabindex="0" class="' + (i === bpAt ? 'is-on' : '') + '">' + esc(m.label) + '</i>'; }).join('') + '</span>' : '';
        var wChips = WTS.length > 1 ? '<span class="cc-bk-tm-ws cc-bk-tm-wts">' + WTS.map(function (w) { return '<i data-w="' + w + '" role="button" tabindex="0">' + w + (wName[w] ? '  ·  ' + esc(wName[w]) : '') + '</i>'; }).join('') + '</span>' : '';
        var left = '<div class="cc-bk-tm-left">' + bpChips +
          '<svg class="cc-bk-tm-svg" viewBox="0 0 ' + W2 + ' ' + tmH + '" preserveAspectRatio="xMinYMid meet" aria-hidden="true">' +
          '<text x="4" y="22" class="is-mute cc-tm-size">' + esc(String(disp.name).split('/')[0]) + '  ·  ' + xxlNow + 'px</text>' +
          guide('cc-tm-cap', BASE - capR * fNow, 'cap height  ·  ' + Math.round(capR * xxlNow) + 'px') +
          guide('cc-tm-x', BASE - xR * fNow, 'x-height  ·  ' + Math.round(xR * xxlNow) + 'px') +
          guide('cc-tm-base', BASE, 'baseline') +
          guide('cc-tm-lh', lhY(now, fNow), 'line height  ·  ' + now.lh + 'px', true) +
          '<text x="' + aaX + '" y="' + BASE + '" text-anchor="end" class="cc-bk-tm-aa" style="font-size:' + Math.round(fNow) + 'px;' + (famCss ? 'font-family:' + esc(famCss) + ';' : '') + 'font-weight:var(--tm-w, ' + disp.w + ');letter-spacing:' + disp.ls + 'em">Aa</text></svg>' + wChips + '</div>';
        // The system talking about itself, one line a size, largest first: its own counts, family and sizes, so no row
        // claims a role (a size is a heading in one product and a number in another); one line each, cut where the tile ends.
        var nComp = typeof COMPONENTS !== 'undefined' ? menuCount() : 0,   // as the menu counts them: no parts (a family once), the same number as the Code card's Built
          nCol = Object.keys(colls).length;
        var nTok = typeof tkRows !== 'undefined' && tkRows ? tkRows.length : BK_ALL.length;   // as the Tokens page counts them: every collection
        var SAYS = ['100% system', nTok.toLocaleString('en') + ' tokens', plural(nCol, 'collection', 'collections') + (nComp ? ', ' + plural(nComp, 'component', 'components') : ''),
          (famName ? 'Set in ' + famName + ', ' : '') + plural(scale.length, 'size', 'sizes') + ' and ' + plural(WTS.length, 'weight', 'weights'),
          'Every value here is a token', 'Read from design and code', 'One name for each value, in every theme', 'Change it once, it changes everywhere'];
        // The primary hue on the largest only: large text reads at 3:1, where small text needs 4.5. Each sample set at the
        // breakpoint shown (its size in px), in the weight shown (--tm-w), its other values its own tokens.
        var rows = scale.map(function (x, i) {
          var css = 'font-size:' + now.px[i] + 'px;font-weight:var(--tm-w, ' + (x.st.weight ? tv(x.st.weight) : x.w) + ');' + (x.st.lh ? 'line-height:' + tv(x.st.lh) + ';' : '') + (x.st.ls ? 'letter-spacing:' + tv(x.st.ls) + ';' : '') + (famCss ? 'font-family:' + famCss + ';' : '') + (i === 0 ? 'color:var(--bk-1);' : '');   /* the largest in the tile's accent, which reads on its ground */
          return '<div class="cc-bk-tm-row' + (x === reg ? ' is-reg' : '') + '"><span class="cc-bk-tm-size">' + esc(String(x.name).split('/')[0]) + '  ·  <span class="cc-tm-px">' + now.px[i] + '</span><small class="cc-tm-shown" hidden></small></span><span class="cc-bk-tm-say" style="' + esc(css + (tv(x.st.family) ? ';font-family:' + tv(x.st.family) + ', system-ui, sans-serif' : '')) + '">' + esc(SAYS[i] || SAYS[SAYS.length - 1]) + '</span></div>';
        }).join('');
        var howOf = function (b) { var r = b.px[regAt] || reg.px; return '<b>' + Math.round(b.px[0] / r * 10) / 10 + '×</b> the size' + (disp.w !== reg.w ? ', <b>' + (disp.w > reg.w ? '+' : '') + (disp.w - reg.w) + '</b> weight' : ''); };
        var mid = '<div class="cc-bk-tm-mid"><span class="cc-bk-tm-kicker">The scale  ·  ' + plural(scale.length, 'size', 'sizes') + '</span><div class="cc-bk-tm-rows' + (styCode ? ' is-named' : '') + '">' + rows + '</div>' +
          FLUID.map(function (x) { return '<p class="cc-bk-tm-fluid"><span class="cc-bk-tm-size">' + esc(String(x.name).split('/')[0]) + (/fluid/i.test(x.name) ? '' : '  ·  fluid') + '</span><span>' + esc(x.say) + '</span></p>'; }).join('') +
          '<p class="cc-bk-tm-note" style="' + fam + '">' + esc(String(reg.name).split('/')[0]) + ' → ' + esc(String(disp.name).split('/')[0]) + ': <span class="cc-tm-how">' + howOf(now) + '</span></p></div>';
        // The sizes as bars, smallest to largest, none singled out; a dotted mark on each at that size in every other
        // breakpoint, so a change shows at a glance.
        var onHue = readOn(h1x, paper, PAPER, 3), nS = scale.length;
        var bars = '<div class="cc-bk-tm-bars" style="background:' + esc(HUE1) + ';color:' + esc(onHue) + '"><span class="cc-bk-tm-kicker">Size  ·  px</span><div class="cc-bk-tm-cols">' +
          scale.slice().reverse().map(function (x, i) { var k = nS - 1 - i; return '<span data-k="' + k + '" title="' + esc(x.name) + '"><i style="height:' + Math.round(now.px[k] / maxAll * 100) + '%;background:currentColor;opacity:' + (0.5 + 0.5 * i / Math.max(1, nS - 1)).toFixed(2) + ';transition-delay:' + i * 45 + 'ms"></i>' +
            BPV.map(function (b, j) { return '<s data-bp="' + j + '" style="bottom:' + Math.round(b.px[k] / maxAll * 100) + '%"' + (j === bpAt ? ' hidden' : '') + '></s>'; }).join('') + '</span>'; }).join('') +
          '</div><span class="cc-bk-tm-ends"><span class="cc-tm-min">' + now.px[nS - 1] + '</span><span class="cc-tm-max">' + now.px[0] + '</span></span></div>';
        var tmData = { bp: BPV.map(function (b) { return { px: b.px, lh: b.lh }; }), at: bpAt, max: maxAll, w: WTS, cap: capR, x: xR, F: F, base: BASE, reg: regAt, dw: disp.w - reg.w };
        MORPH = '<div class="cc-bk-bento"><div class="cc-bk-t w6 h5 cc-bk-block cc-bk-tm" data-weights="' + WTS.join(',') + '" data-tm="' + esc(JSON.stringify(tmData)) + '" ' + groundTile.replace('style="', 'style="--bk-1:' + esc((bkRatio(bg2x, h1x) || 0) >= 2 ? HUE1 : markOn(darkPage ? ink : paper)) + ';') + ' >'   /* the letters, guides and chosen chips in the primary colour itself, as a theme shows it (a specimen, set large), unless it all but vanishes on this ground (under 2:1, a white primary): then a hue that reads */ + left + mid + bars + '</div></div>';
      }
      // Depth: the system's surfaces, each only its background, its border where it has one and its shadow, lifted only
      // where its own switch is on (a shadow's values do not lift it, its display does). A stacked preview of a page built
      // from them, the modal on top and see-through, beside every surface the system gives a shadow, one size each.
      var DEPTH = '', shBases = [];
      BK_ALL.forEach(function (t) { var m = /^(.*)\/shadow\/blur$/i.exec(t.figma); if (m && shBases.indexOf(m[1]) < 0) shBases.push(m[1]); });
      // The surfaces without a shadow of their own follow, drawn flat: a system with no shadow tokens still shows its
      // layers, each in its own background, corner and border, none lifted (no shadow is made up).
      BK_ALL.forEach(function (t) { var m = /^(.*)\/background(\/default|\/idle|\/primary)?\/colou?r$/i.exec(t.figma); if (m && shBases.indexOf(m[1]) < 0) shBases.push(m[1]); });
      // None named by component among its tokens: the surfaces its own CSS stacks (depth-layers.mjs), in the order it does.
      var dpCode = shBases.length ? null : DATA.depthLayers;
      if (shBases.length || dpCode) {
        var dpBy = {}; BK_ALL.forEach(function (t) { dpBy[t.figma.toLowerCase()] = t; });
        // A surface's radius in the system's own radius set (radii/modal): its name, else the longest radius name it starts with.
        var dpRadOf = function (base) { var n = base.split('/').pop().toLowerCase(), best = null; Object.keys(dpBy).forEach(function (k) { var m = k.match(/^radi(?:i|us)\/([^\/]+)$/); if (m && n.indexOf(m[1]) === 0 && (!best || m[1].length > best.n)) best = { n: m[1].length, t: dpBy[k] }; }); return best ? best.t : null; };
        var dpTk = function (base, rest) { for (var i = 0; i < rest.length; i++) { var t = dpBy[(base + '/' + rest[i]).toLowerCase()]; if (t) return t; } return null; };
        var BG = ['background/default/color', 'background/color', 'background/idle/color', 'background/primary/color'];
        var dpSurf = function (base, bgT) {
          var on = dpTk(base, ['shadow/display']);
          var x = dpTk(base, ['shadow/X']), y = dpTk(base, ['shadow/Y']), b = dpTk(base, ['shadow/blur']), sp = dpTk(base, ['shadow/spread']), c = dpTk(base, ['shadow/color']);
          // Lifted where its switch is on; a system with no switch lifts every surface its shadow tokens draw (the owner's,
          // 7 December 2026: shadow tokens with no display token).
          var lifted = on ? /^true$/i.test(bkNow(on)) : !!((b || y || x || sp) && c);
          // A background with a switch of its own (a header that has none in dark) is drawn only where it is on; where it
          // is off the page shows through, so it takes the page's own background.
          var bgOn = bgT ? null : dpTk(base, ['background/default/display', 'background/display']);
          var bg = bgT || (bgOn && !/^true$/i.test(bkNow(bgOn)) ? dpBy['base/appbackground/color'] || null : dpTk(base, BG)), r = dpTk(base, ['radius/all', 'radius/topLeft', 'radius/leftRight']) || dpRadOf(base);   // its own radius, else the system's radius named after it (radii/modal, radii/tooltip for tooltipPopover)
          var bd = dpTk(base, ['border/default/color', 'border/color']), bw = dpTk(base, ['border/default/all', 'border/all']) || (bd ? dpBy['general/thickness'] || dpBy['border/width'] || null : null), bdOn = dpTk(base, ['border/display', 'border/default/display']);
          // A border colour with no width of its own takes the system's line (general/thickness), as the code draws it:
          // a secondary button as light as the modal shows by its border.
          var border = bd && bw && (!bdOn || /^true$/i.test(bkNow(bdOn))) && parseFloat(bkNow(bw)) > 0;
          var num = function (t) { return String(Math.round((parseFloat(bkNow(t)) || 0) * 10) / 10); };
          return { name: base, shadowed: !!b, lifted: lifted, bare: !bg && !border, rad: r ? num(r) : null, fx: lifted && x && y && b ? [x, y, b, sp].map(function (t) { return t ? num(t) : '0'; }).join(' ') + (c ? ' · ' + bkHex(c) : '') : null, bgHex: bg ? bkHex(bg) : null, line: border ? '--dp-line:' + bkCss(bd) + ';--dp-line-w:' + bkCss(bw, 'px') + ';' : '',
            css: 'background:' + (bg ? bkCss(bg) : 'transparent') + ';' + (r ? 'border-radius:calc(' + bkCss(r, 'px') + ' * var(--dp-k, 1));' : '') + (border ? 'border:calc(' + bkCss(bw, 'px') + ' * var(--dp-k, 1)) solid ' + bkCss(bd) + ';' : '') +
              'box-shadow:' + (lifted && x && y && b ? [x, y, b].concat(sp ? [sp] : []).map(function (t) { return 'calc(' + bkCss(t, 'px') + ' * var(--dp-k, 1))'; }).join(' ') + ' ' + (c ? bkCss(c) : 'currentColor') : 'none') + ';' +
              // How far its shadow reaches past it on any side: a bar on the page's edge runs that far past it (dpPlace).
              (lifted && x && y && b ? '--dp-reach:calc((' + [x, y].map(function (t) { var v = bkCss(t, 'px'); return 'max(' + v + ', ' + v + ' * -1)'; }).concat([bkCss(b, 'px')], sp ? ['max(' + bkCss(sp, 'px') + ', 0px)'] : []).join(' + ') + ') * var(--dp-k, 1));' : '') };   /* all at the drawing's scale */
        };
        // A surface with a background for each status (a toast: positive, info, alert, negative) is one sample each.
        var dpList = [];
        shBases.forEach(function (base) {
          var st = ['info', 'positive', 'alert', 'negative'].map(function (k) { return dpTk(base, ['background/' + k + '/color']); }).filter(Boolean);
          if (!dpTk(base, BG) && st.length) st.forEach(function (t) { var x = dpSurf(base, t); x.status = String(t.figma).split('/').slice(-2, -1)[0]; dpList.push(x); }); else dpList.push(dpSurf(base));
        });
        var dpRank = function (n) { return /header|panel|navigation|menu/i.test(n) ? 0 : /card|pop|drop/i.test(n) ? 1 : /button/i.test(n) ? 2 : /toast/i.test(n) ? 3 : 4; };
        dpList = dpList.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return dpRank(a[0].name) - dpRank(b[0].name) || a[1] - b[1]; }).map(function (p) { return p[0]; });
        var dpFind = function (re) { return dpList.find(function (x) { return re.test(x.name); }); };
        var dpCard = dpFind(/cardPrimary$/i) || dpFind(/card/i);
        var dpP = { card: dpCard, card2: dpCard, card3: dpCard, card4: dpCard, header: dpFind(/^header/i) || dpFind(/header/i) || dpFind(/(app|top|title)-?bar$|window-?chrome$/i), button: dpFind(/buttonPrimary$/i) || dpFind(/button/i), button2: dpFind(/buttonSecondary$/i), drop: dpFind(/drop$/i) || dpFind(/pop-?over$/i), toast: dpList.find(function (x) { return /toast/i.test(x.name) && x.status === 'positive'; }) || dpFind(/toast/i), panel: dpFind(/^\w*panel$/i) || dpFind(/panel/i),   // the action bar's own panel
          fab: dpFind(/floating.*primary$/i) || dpFind(/floating/i), modal: dpFind(/modal$/i) || dpFind(/modal/i) };
        // A surface as the system's CSS says it, its lengths at the drawing's scale.
        var dpK1 = function (v) { return String(v).replace(/-?\d*\.?\d+(px|rem)\b/g, function (n) { return 'calc(' + n + ' * var(--dp-k, 1))'; }); };
        if (dpCode) {
          var dpCs = {}; dpCode.layers.forEach(function (l) {
            dpCs[l.role] = { name: l.name, shadowed: !!l.shadow, lifted: !!l.shadow, rad: l.radius && String(l.radius).replace(/^var\([^,]+,\s*(.+)\)$/, '$1'), fx: l.shadow, said: l.shadow || '', line: '',
              css: 'background:' + l.background + ';' + (l.radius ? 'border-radius:' + dpK1(l.radius) + ';' : '') + (l.border ? 'border:' + dpK1(l.border) + ';' : '') + 'box-shadow:' + (l.shadow ? dpK1(l.shadow) : 'none') + ';' };
          });
          dpP = { card: dpCs.card, card2: dpCs.card, card3: dpCs.card, card4: dpCs.card, card5: dpCs.card, card6: dpCs.card, card7: dpCs.card, card8: dpCs.card, header: dpCs.header, drop: dpCs.drop, toast: dpCs.toast, panel: dpCs.panel, fab: dpCs.fab, modal: dpCs.modal };
          dpList = Object.keys(dpCs).map(function (k) { return dpCs[k]; }); dpCard = dpCs.card;
        }
        // Each in proportion to the header as Figma draws them (header 80, button 40, floating button 64), the toast a little lower.
        // Drawn back to front: the page's cards (two columns in two rows, one margin from the sides and between them, running
        // under the header and the action bar), the header, the floating button in the second row's bottom
        // right corner, a drop-down panel open from the header over them, the action bar, then the toast one
        // margin and a step above the bottom, over the bar's top edge (centred, a layer above it), the modal last, solid, its secondary and primary buttons
        // side by side along its foot. The margin is the scene's width (cqw),
        // so it is the same across and down.
        var dpM = '2cqw', dpIn = 'calc(' + dpM + ' + var(--cc-space-l))', dpLow = 'calc(14% + var(--cc-space-l))';
        var dpCol = function (side, top, bottom) { return side + ':' + dpM + ';width:calc((100% - ' + dpM + ' * 3) / 2);top:' + top + ';bottom:' + bottom; };
        // The rows run past the drawing's top and bottom (clipped there): only the corners between them show, as a page
        // that scrolls on past what is in view. A bar on the page's edge runs past it by as far as its shadow reaches, as a
        // window's edge cuts an app's header: the edge cuts the bar and its shadow together, never the shadow alone.
        var dpOut = 'calc(var(--dp-reach, 0px) * -1)', dpPast = function (size) { return 'calc(' + size + ' + var(--dp-reach, 0px))'; };
        var dpRow = [['-12%', 'calc(50% + ' + dpM + ' / 2)'], ['calc(50% + ' + dpM + ' / 2)', '-12%']];
        var dpPlace = { card: dpCol('left', dpRow[0][0], dpRow[0][1]), card2: dpCol('right', dpRow[0][0], dpRow[0][1]), card3: dpCol('left', dpRow[1][0], dpRow[1][1]),
          card4: dpCol('right', dpRow[1][0], dpRow[1][1]), header: 'left:' + dpOut + ';top:' + dpOut + ';right:' + dpOut + ';height:' + dpPast('9%'),
          side: 'left:' + dpOut + ';top:9%;bottom:9%;width:' + dpPast('24%'), drop: 'left:8%;top:4%;width:30%;height:20%', panel: 'left:' + dpOut + ';right:' + dpOut + ';bottom:' + dpOut + ';height:' + dpPast('9%'), fab: 'right:' + dpIn + ';bottom:' + dpLow + ';height:7.2%;aspect-ratio:1',
          toast: 'left:50%;bottom:calc(' + dpM + ' + var(--cc-space-s));width:50%;height:7.2%;transform:translateX(-50%)',
          modal: 'left:50%;top:50%;width:52%;height:34%;transform:translate(-50%,-50%)' };
        // Where the system's products usually put them (depth-scene.mjs), the drawing takes their arrangement: two rows of
        // cards in as many columns as they usually have, and the bar as deep, along the top or down the side. What no page
        // shows keeps the place above.
        var dpSc = dpCode && dpCode.scene, dpPc = function (n) { return Math.round(n * 1000) / 10 + '%'; };
        if (dpSc && dpSc.bar) dpPlace.header = dpSc.bar.at === 'side' ? 'left:' + dpOut + ';top:' + dpOut + ';bottom:' + dpOut + ';width:' + dpPast(dpPc(dpSc.bar.size))
          : 'left:' + dpOut + ';top:' + dpOut + ';right:' + dpOut + ';height:' + dpPast(dpPc(dpSc.bar.size));
        if (dpSc && dpSc.bar && dpSc.bar.at === 'top') dpPlace.side = 'left:' + dpOut + ';top:' + dpPc(dpSc.bar.size) + ';bottom:9%;width:' + dpPast('24%');
        if (dpSc && dpSc.cards) {
          var dpG = dpSc.cards, dpW = (1 - dpG.left - dpG.right - dpG.gap * (dpG.columns - 1)) / dpG.columns;
          ['card', 'card2', 'card3', 'card4'].forEach(function (k) { delete dpPlace[k]; });
          var dpCards = {}; for (var dpI = 0; dpI < dpG.columns * 2; dpI++) dpCards['card' + (dpI ? dpI + 1 : '')] = 'left:' + dpPc(dpG.left + (dpI % dpG.columns) * (dpW + dpG.gap)) + ';width:' + dpPc(dpW) + ';top:calc(' + dpPc(dpG.top + (dpI < dpG.columns ? 0 : dpG.height)) + (dpI < dpG.columns ? '' : ' + ' + dpPc(dpG.gap).replace('%', 'cqw')) + ');height:' + dpPc(dpG.height);
          dpPlace = Object.assign(dpCards, dpPlace);   // the cards first: the other surfaces are drawn over them
        }
        // A toast holds its buttons at its end: the system's quietest button (its fourth level, else its third), in that
        // button's own tokens.
        var dpQuiet = ['quaternary', 'tertiary'].map(function (lvl) { var t = BK_ALL.find(function (x) { return new RegExp('(^|/)button' + lvl + '/background/default/color$', 'i').test(x.figma); }); return t ? t.figma.replace(/\/background\/default\/color$/i, '') : null; }).filter(Boolean)[0];
        var dpQ = dpQuiet ? dpSurf(dpQuiet) : null;
        var dpInner = { toast: dpQ ? '<b style="right:2%;' + dpQ.css + '"></b><b style="right:17.5%;' + dpQ.css + '"></b>' : '' };
        // Each surface named on hover (its component, and its status where it has one).
        var dpTitle = function (x) { return esc(String(x.name).replace(/^(advanced|semantic|base)\//, '') + (x.status ? ' · ' + x.status : '')); };
        var appBgT = dpBy['base/appbackground/color'], dpBg = appBgT ? bkHex(appBgT) : dpCode && dpCode.page || paper, dpGround = appBgT ? bkCss(appBgT) : dpCode && dpCode.page || '';
        var dpBtn = function (x, side) { return x ? '<i title="' + dpTitle(x) + '" style="bottom:var(--cc-space-l);' + side + ':var(--cc-space-l);width:calc((100% - var(--cc-space-l) * 2 - var(--cc-space-s)) / 2);height:13%;' + x.css + '"></i>' : ''; };
        dpInner.modal = dpBtn(dpP.button2, 'left') + dpBtn(dpP.button, 'right');
        var dpModalBtns = [dpP.button2, dpP.button].filter(Boolean);
        delete dpP.button; delete dpP.button2;
        // The bar along the foot is the system's action bar when it has one: in its own tokens, else in the panel's that
        // Figma paints it with, under its own name.
        var dpBarC = (typeof COMPONENTS !== 'undefined' ? COMPONENTS : []).find(function (c) { return /^action-?bar$/i.test(c.name); });
        if (dpBarC && !dpCode) { var dpBarB = shBases.find(function (b) { return /(^|\/)action-?bar$/i.test(b); }); dpP.panel = dpBarB ? dpSurf(dpBarB) : dpP.panel ? Object.assign({}, dpP.panel, { name: dpBarC.name, css: dpP.panel.css.replace(/border-radius:[^;]*;/, 'border-radius:0;') }) : null;   /* the panel's colours, not its corners: the bar itself has none */ }
        // A side panel along the left edge, between the header and the bar: one named so (a sidebar, drawer or sheet), else
        // the system's panel when the bar along the foot has its own tokens and leaves it free.
        var dpPanelOwn = dpFind(/^\w*panel$/i);
        dpP.side = dpFind(/side-?(bar|panel|nav)|drawer|sheet/i) || (dpBarC && dpBarB && dpPanelOwn && dpPanelOwn !== dpP.panel ? dpPanelOwn : null);
        if (dpCode) dpP.side = dpCs.side;
        // The bars run along the page's edges: their corners on the edge are square.
        var dpEdge = { side: 'border-top-left-radius:0;border-bottom-left-radius:0;', header: 'border-top-left-radius:0;border-top-right-radius:0;', panel: 'border-bottom-left-radius:0;border-bottom-right-radius:0;' };
        if (dpSc && dpSc.bar && dpSc.bar.at === 'side') dpEdge.header = 'border-top-left-radius:0;border-bottom-left-radius:0;';
        var dpZ = { card: 1, card2: 1, card3: 1, card4: 1, card5: 1, card6: 1, card7: 1, card8: 1, header: 2, side: 2, panel: 2, fab: 3, drop: 4, toast: 5, modal: 6 };   /* the floating button, then the drop-down panel over it */
        // Its own order, where its CSS gives one (a menu over a dialog, or under the header).
        var dpNames = ['Page', 'Cards', 'Bars', 'Floating', 'Panel', 'Toast', 'Modal'];
        if (dpCode) {
          var dpBar = function (r) { return r === 'side' || r === 'panel' ? 'header' : r; }, dpSeq = dpCode.layers.map(function (l) { return dpBar(l.role); }).filter(function (r, i, a) { return a.indexOf(r) === i; });
          var dpWord = { card: 'Cards', header: 'Bars', fab: 'Floating', drop: 'Panel', toast: 'Toast', modal: 'Modal' };
          dpNames = ['Page'].concat(dpSeq.map(function (r) { return dpWord[r]; }));
          Object.keys(dpZ).forEach(function (k) { dpZ[k] = dpSeq.indexOf(dpBar(k.replace(/\d$/, ''))) + 1; });
        }
        // Only the heights the system has a surface for: one with none (no toast, no cards) is left out, not drawn empty,
        // and the rest close up, numbered from the page.
        var dpLevelAll = dpNames;
        var dpUsed = [0].concat([1, 2, 3, 4, 5, 6].filter(function (z) { return Object.keys(dpPlace).some(function (k) { return dpP[k] && dpZ[k] === z; }); }));
        Object.keys(dpZ).forEach(function (k) { dpZ[k] = dpUsed.indexOf(dpZ[k]); });
        var dpN = dpUsed.length, dpTop = dpN - 1, dpModalZ = dpP.modal ? dpZ.modal : -1;
        bkOut._dpN = dpN; if (bkOut._dpFocus != null && bkOut._dpFocus >= dpN) bkOut._dpFocus = dpTop;
        var dpScene = Object.keys(dpPlace).map(function (k) { return dpP[k] ? '<i data-z="' + dpZ[k] + '" title="' + dpTitle(dpP[k]) + '" style="' + dpPlace[k] + ';' + dpP[k].css + (dpEdge[k] || '') + '">' + (dpInner[k] || '') + '</i>' : ''; }).join('');
        var dpOn = dpList.filter(function (x) { return x.lifted; }).length;
        // The same stack pulled apart, one plane per height: the page, the cards on it, the bars, what floats (a drop-down
        // panel, the floating button), the toast, the modal on top; each surface where it is in the stack, in its own
        // tokens and shadow, so what casts onto what shows.
        // How far apart, as the slider left it (kept when a theme or a mode draws the page again).
        var dpEx = bkOut._dpEx != null ? bkOut._dpEx : 1.5;
        if (!bkOut._dpExOn) { bkOut._dpExOn = 1; bkOut.addEventListener('input', function (e) { var r = e.target; if (!r.hasAttribute || !r.hasAttribute('data-dp-ex')) return; bkOut._dpEx = r.value; var iso = r.closest('.cc-bk-dp-iso'); if (iso) { iso.style.setProperty('--dp-ex', r.value); dpLeads(iso); clearTimeout(iso._leads); iso._leads = setTimeout(function () { dpLeads(iso); }, 450); } }); }
        var dpT = bkOut._dpT != null ? bkOut._dpT : 0;
        if (!bkOut._dpmOn) {
          bkOut._dpmOn = 1;
          var dpmSet = function (stage, v) { bkOut._dpT = v; stage.style.setProperty('--t', v); var r = stage.querySelector('[data-dpm]'); if (r) r.value = v; };
          bkOut.addEventListener('input', function (e) { var r = e.target; if (!r.hasAttribute || !r.hasAttribute('data-dpm')) return; var st = r.closest('.cc-bk-dpm-stage'); if (st) dpmSet(st, r.value); });
          bkOut.addEventListener('click', function (e) {
            var b = e.target.closest && e.target.closest('[data-dpm-play]'); if (!b) return;
            var st = b.closest('.cc-bk-dpm-stage'), from = +(bkOut._dpT || 0), to = from > .5 ? 0 : 1, a = performance.now();
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) { dpmSet(st, to); return; }
            (function step(n) { var k = Math.min(1, (n - a) / 1400), ease = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; dpmSet(st, (from + (to - from) * ease).toFixed(3)); if (k < 1) requestAnimationFrame(step); })(a);
          });
        }
        var dpPlanesOf = function (place) { return dpUsed.map(function (_, z) {
          var own = Object.keys(place).filter(function (k) { return dpP[k] && dpZ[k] === z; });
          return '<div class="cc-bk-dp-plane" data-z="' + z + '"' + (own.some(function (k) { return dpP[k].lifted; }) || (z === dpModalZ && dpModalBtns.some(function (x) { return x.lifted; })) ? ' data-lifts' : '') + ' style="--z:' + z + (z ? '' : ';background:' + esc(dpGround || dpBg)) + '">' + own.map(function (k) { return '<i title="' + dpTitle(dpP[k]) + '" style="' + place[k] + ';' + dpP[k].css + (dpEdge[k] || '') + '">' + (dpInner[k] || '') + '</i>'; }).join('') + '<i class="cc-bk-dp-anchor"></i></div>';
        }).join(''); };
        var dpPlanes = dpPlanesOf(dpPlace);
        // Each height named (what sits there and its depth on hover: the shadow, x y blur spread · colour, of the first
        // that casts one, else flat, and the radius).
        var dpLevel = dpUsed.map(function (z) { return dpLevelAll[z]; });
        var dpShort = function (x) { return String(x.name).replace(/^(advanced|semantic|base)\//, '') + (x.status ? ' · ' + x.status : ''); };
        var dpCalls = dpLevel.map(function (label, z) {
          var on = Object.keys(dpPlace).filter(function (k) { return dpP[k] && dpZ[k] === z; }).map(function (k) { return dpP[k]; }).concat(z === dpModalZ ? dpModalBtns : []);
          var names = on.map(dpShort).filter(function (n, i, a) { return a.indexOf(n) === i; });
          var cast = on.find(function (x) { return x.fx; }), rad = on.find(function (x) { return x.rad != null; });
          var spec = z ? (cast ? 'shadow ' + cast.fx : 'flat') + (rad ? ' · r ' + rad.rad : '') : (appBgT ? bkHex(appBgT) : '');
          return '<div class="cc-bk-dp-call" role="button" tabindex="0" data-z="' + z + '" title="' + esc(names.join(' · ') + (spec ? ' · ' + spec : '')) + '"><span class="cc-bk-dp-idx">0' + z + '</span>' + esc(label) + '</div>';
        }).reverse().join('');
        // Each layer's shadow as its tokens: x y blur spread and the colour, each with the token it is read from and,
        // after an arrow, every alias it follows down to the primitive, in this theme and mode; a layer whose shadow is
        // off says so, the page has none.
        var dpMi = function (t) { var m = t.modes || [], d = modeNow(m); return d < 0 ? m.length - 1 : d; };
        var dpChain = function (t) { var out = [t.figma], cur = t; for (var g = 0; cur && g < 8; g++) { var a = (cur.aliases || [])[dpMi(cur)]; if (!a) break; out.push(a); cur = dpBy[String(a).toLowerCase()]; } return out; };
        var dpTkName = function (n) { return esc(String(n).replace(/^(advanced|semantic|base)\//, '')); };
        var dpChainHtml = function (t) { var c = dpChain(t); return dpTkName(c[0]) + (c.length > 1 ? ' <span>→ ' + c.slice(1).map(dpTkName).join(' → ') + '</span>' : ''); };
        var dpNum = function (t) { return t ? String(Math.round((parseFloat(bkNow(t)) || 0) * 10) / 10) : '0'; };
        var dpSpecs = dpLevel.map(function (label, z) {
          var main = Object.keys(dpPlace).filter(function (k) { return dpP[k] && dpZ[k] === z; }).map(function (k) { return dpP[k]; })[0];
          var row = function (k, v, t) { return '<tr><td>' + k + '</td><td class="cc-bk-dp-v">' + v + '</td><td>' + (t || '') + '</td></tr>'; };
          var rows = '';
          if (!z || !main) rows = row('shadow', '<b style="' + strong + '">no shadow</b>');
          else if (!main.lifted) rows = row('shadow', '<b style="' + strong + '">' + (main.shadowed ? 'switched off' : 'no shadow') + '</b>');
          else if (main.said) {   // a shadow that is one token: its value, and the token as the link it is everywhere
            var dpVar = (/^var\(\s*(--[\w-]+)\s*(?:,[^]*)?\)$/.exec(main.said) || [])[1], dpVal = dpVar && getComputedStyle(bkOut).getPropertyValue(dpVar).trim();
            rows = row('shadow', '<b style="' + strong + '">' + esc(dpVal || main.said) + '</b>') + (dpVal ? row('token', window.CC_TK && window.CC_TK.has(dpVar) ? namePills([dpVar], 'data-tk-var') : '<code class="cc-name">' + esc(dpVar) + '</code>') : '');
          }
          else {
            var b = main.name, part = { x: dpTk(b, ['shadow/X']), y: dpTk(b, ['shadow/Y']), blur: dpTk(b, ['shadow/blur']), spread: dpTk(b, ['shadow/spread']) }, col = dpTk(b, ['shadow/color']);
            var vals = ['x', 'y', 'blur', 'spread'].map(function (k) { return k + ' <b style="' + strong + '">' + dpNum(part[k]) + '</b>'; }).join(' ');
            var aliased = ['x', 'y', 'blur', 'spread'].filter(function (k) { return part[k] && dpChain(part[k]).length > 1; }).map(function (k) { var c = dpChain(part[k]); return k + ' <span>→ ' + c.slice(1).map(dpTkName).join(' → ') + '</span>'; });
            rows = row('shadow', vals, dpTkName(b) + '/shadow/{X, Y, blur, spread}' + (aliased.length ? '  ·  ' + aliased.join('  ·  ') : '')) +
              (col ? row('color', '<i class="cc-bk-dp-sw" style="background:' + esc(bkCss(col)) + '"></i><b style="' + strong + '">' + esc(bkHex(col) || '') + '</b>', dpChainHtml(col)) : '');
          }
          return '<table class="cc-bk-dp-spec" data-z="' + z + '"' + (z === (bkOut._dpFocus != null ? bkOut._dpFocus : dpTop) ? '' : ' hidden') + '><caption class="cc-bk-dp-name" style="' + fam + strong + '">' + esc(label) + '</caption>' + rows + '</table>';
        }).join('');
        // The full-width view: the page wider, its modal as wide as in the preview (52% of a 5:8 stack's width, by height).
        var dpWide = Object.assign({}, dpPlace, { modal: 'left:50%;top:50%;width:32.5cqh;height:34%;transform:translate(-50%,-50%)' });
        // No card behind the block: the surfaces sit on the page; the stacked preview alone is a card, on the theme's app
        // background, as a page built from those surfaces would be.
        DEPTH = '<div class="cc-bk-bento"><div class="cc-bk-t w6 h5 cc-bk-block cc-bk-dp" style="' + esc(dpCard ? dpCard.line : '') + '" role="img" aria-label="' + esc(dpOn + ' of ' + dpList.length + ' surfaces cast a shadow') + '">' +
          '<div class="cc-bk-dp-scene" style="' + esc((dpGround ? 'background:' + dpGround + ';' : '') + (dpCard ? dpCard.line : '') + '--dp-hue:' + onG + ';') + '">' + dpScene + '</div>' +
          '<div class="cc-bk-dp-iso" data-state="exploded" data-focus="' + (bkOut._dpFocus != null ? bkOut._dpFocus : dpTop) + '" style="' + esc((dpCard ? dpCard.line : '') + 'background-color:var(--bk-card);--t-fg:var(--cc-text);color:var(--cc-text);--dp-hue:' + onG + ';--bk-hue:' + onG + ';') + '">' +
          '<div class="cc-bk-dp-stack">' + dpPlanes + '</div><svg class="cc-bk-dp-leads" aria-hidden="true"></svg><div class="cc-bk-dp-calls">' + dpCalls + '</div>' +
          dpSpecs + '</div></div></div>';
      }
      // At the foot, the brand's personality, read from what its tokens draw in this theme and mode: eight axes of
      // opposites (each pole across the circle from its opposite), the dashed ring the balance between them, the shape
      // reaching as far towards a pole as the tokens lean to it. Each axis says what it was read from.
      var PMAP = '';
      // The personality is the brand's, not the mode's: every token is read in light (colour in each mode, averaged), so
      // the words and the shape are the same in light and dark.
      (function () {
        var fx = AXES.filter(function (a) { return a.colour && a.attr && !a.classes; })[0], fxL = fx && fx.values.filter(function (v) { return !(v.value && v.dark); })[0];
        var fxWas = fx ? bkOut.getAttribute(fx.attr) : null;
        if (fx && fxL) { bkOut.setAttribute(fx.attr, fxL.value || 'light'); bkMemo = {}; }
        try { return (function () {
        var cl = function (v) { return isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }, med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : null; };
        var px = function (t) { var n = parseFloat(bkNow(t)); return isFinite(n) ? n : null; };
        if (!hero) return;
        // Colour is read in each colour mode the system has: a brand vivid in light and grey in dark reads as both. Its hue
        // reads warm or cool (that is mostly what it moves); a vivid primary adds a little intensity; the text's contrast
        // on the app's background reads safe and present when it is the strongest; grounds of pure white (in dark, pure
        // black) read distant.
        // Warmth by hue: reds, oranges and yellows (around 35°) warm; from 70° away (greens, purples) neutral; blues cool.
        var warmOf = function (h, sat) { var d = Math.abs(((h - 35) % 360 + 540) % 360 - 180); return cl(1 - (d - 35) / 35) * Math.min(1, sat * 1.4); };
        // How much a component is seen: 1 + the screens that hold it. Grounds, hues and shadows weigh by it, so what the
        // interface shows most counts most.
        var norm = function (n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }, compUse = {};
        COMPONENTS.forEach(function (c) { compUse[norm(c.name)] = 1 + (c.usage || []).length; });
        var useOf = function (t) { var p = t.figma.split('/'); for (var i = 0; i < p.length; i++) { var w = compUse[norm(p[i])]; if (w) return w; } return /app-?background|base\//i.test(t.figma) ? 20 : 1; };
        var mAx = AXES.filter(function (a) { return a.colour && a.attr && !a.classes; })[0];
        var mDark = mAx && mAx.values.filter(function (v) { return v.value && v.dark; })[0], mLight = mAx && mAx.values.filter(function (v) { return !v.dark; })[0];
        var MODES = mDark && mLight ? [['light', mLight.value || 'light'], ['dark', mDark.value]] : [['', null]];
        var txT = bkCols.filter(function (t) { return /(^|\/)text\/(primary|default|main)|text-?(primary|default|main)/i.test(t.figma) && !/button|link|chip|tag|badge|input/i.test(t.figma); })[0];
        var bgT = bkCols.filter(function (t) { return /app-?background/i.test(t.figma); })[0];
        var grounds = bkCols.filter(function (t) { return /(background|surface|container|app-?bg|canvas)/i.test(t.figma) && !/text|icon|border|stroke|shadow|state-?layer/i.test(t.figma); });
        var colourIn = function (m) {
          var was = mAx ? bkOut.getAttribute(mAx.attr) : null;
          if (m[1] != null) { bkOut.setAttribute(mAx.attr, m[1]); bkMemo = {}; }
          var h = bkHex(hero), rgb = h && bkRgb(h), c = { mode: m[0] };
          if (rgb) {
            var mx = Math.max.apply(null, rgb), mn = Math.min.apply(null, rgb), hu = 0; c.sat = mx - mn;
            if (c.sat > 0) { hu = mx === rgb[0] ? ((rgb[1] - rgb[2]) / c.sat) % 6 : mx === rgb[1] ? (rgb[2] - rgb[0]) / c.sat + 2 : (rgb[0] - rgb[1]) / c.sat + 4; hu = (hu * 60 + 360) % 360; }
            c.hue = hu; c.warmth = warmOf(hu, c.sat); c.vivid = Math.min(1, c.sat * 1.3);
            var g2 = second && second !== hero ? bkRgb(bkHex(second) || '') : null;   // the secondary counts too, a third as much
            if (g2) { var x2 = Math.max.apply(null, g2), n2 = Math.min.apply(null, g2), d2 = x2 - n2; if (d2 > 0.15) { var hu2 = x2 === g2[0] ? ((g2[1] - g2[2]) / d2) % 6 : x2 === g2[1] ? (g2[2] - g2[0]) / d2 + 2 : (g2[0] - g2[1]) / d2 + 4; c.warmth = c.warmth * 0.7 + warmOf((hu2 * 60 + 360) % 360, d2) * 0.3; } }
          } else { c.sat = 0; c.hue = 0; c.warmth = 0; c.vivid = 0; }
          c.cr = (txT && bgT && bkRatio(bkHex(txT), bkHex(bgT))) || bkRatio(ink, paper) || 12; c.crK = cl((c.cr - 9) / 6);
          var pure = m[0] === 'dark' ? /^0{6}(ff)?$/i : /^f{6}(ff)?$/i;
          c.pure = grounds.length ? grounds.filter(function (t) { return pure.test(String(bkHex(t) || '').replace(/^#/, '')); }).length / grounds.length : 0;
          c.say = (c.sat > 0.45 ? 'a vivid' : c.sat > 0.2 ? 'a muted' : 'a grey') + ' primary';
          // Blue reads corporate; grounds of plain white and grey (untinted) read neutral, uncommitted, corporate.
          c.blue = Math.pow(Math.max(0, Math.cos((c.hue - 220) * Math.PI / 180)), 2) * Math.min(1, c.sat * 1.4);
          // Grounds, each weighed by how much its component is seen: in a colour (a brand that dares), neutral (no tint).
          var gW = 0, gTint = 0, gNeu = 0; grounds.forEach(function (t) { var g = bkRgb(bkHex(t) || ''); if (!g) return; var w = useOf(t), d = Math.max.apply(null, g) - Math.min.apply(null, g); gW += w; if (d > 0.12) gTint += w; if (d < 0.04) gNeu += w; });
          c.tinted = gW ? gTint / gW : 0; c.neutral = gW ? gNeu / gW : 0;
          if (m[1] != null) { if (was == null) bkOut.removeAttribute(mAx.attr); else bkOut.setAttribute(mAx.attr, was); bkMemo = {}; }
          return c;
        };
        var COL = MODES.map(colourIn);
        // The palette: how many hue families the primitives hold (status colours aside). Greys, one primary and one
        // contrast colour read corporate; many hues read friendly.
        var hueBins = {}; (sem.length ? sem : prim).forEach(function (t) { var w = useOf(t); if (/error|danger|success|warning|info|alert|positive|negative|critical/i.test(t.figma)) return; var g = bkRgb(bkHex(t) || ''); if (!g) return; var x = Math.max.apply(null, g), y = Math.min.apply(null, g), d = x - y; if (d < 0.25) return; var hh = x === g[0] ? ((g[1] - g[2]) / d) % 6 : x === g[1] ? (g[2] - g[0]) / d + 2 : (g[0] - g[1]) / d + 4; var bin = Math.round(((hh * 60 + 360) % 360) / 30) % 12; hueBins[bin] = (hueBins[bin] || 0) + w; });
        var binSum = Object.keys(hueBins).reduce(function (n, k) { return n + hueBins[k]; }, 0); Object.keys(hueBins).forEach(function (k) { if (hueBins[k] < binSum * 0.1) delete hueBins[k]; });
        var hueN = Object.keys(hueBins).length, palK = hueN <= 2 ? 1 : hueN >= 5 ? -1 : (3.5 - hueN) / 1.5;
        // Corners: the controls' radius in px (a pill counts as half its height), else the radii's middle. Up to 2px reads
        // square (cold, direct, pragmatic); from there the corners invite, and from 16px they read warm.
        var H = DATA.figmaHeights || {}, ctl = [];
        BK_ALL.forEach(function (t) { var p = t.figma.split('/'), comp = p[1] || ''; if (!/\/radius\/(all|top-?left)$/i.test(t.figma) || !/^(button|chip|tag|badge|checkbox|tab|toggle|switch|input)/i.test(comp) || !H[comp]) return; var r = px(t); if (r != null) ctl.push(Math.min(r, H[comp] / 2)); });
        var radAll = BK_ALL.filter(function (t) { return /radius/i.test(t.figma) && !/display/i.test(t.figma); }).map(px).filter(function (n) { return n != null && n >= 0 && n < 200; });
        var rPx = ctl.length ? med(ctl) : radAll.length ? med(radAll) : 8;
        var soft = Math.max(0, Math.min(1, (rPx - 2) / 14)), rWarm = cl((rPx - 12) / 12);   // warm from about 24px
        // Lines: the border width most tokens follow; over 1px reads graphic, bold, technical, retro.
        var follow = {}; BK_ALL.forEach(function (t) { (t.aliases || []).forEach(function (a) { if (a) follow[a] = (follow[a] || 0) + 1; }); });
        var lineT = BK_ALL.filter(function (t) { return /border|stroke/i.test(t.figma) && !/colou?r|radius|display|appearance/i.test(t.figma) && isPrim(t) && px(t) != null; }).sort(function (a, b) { return (follow[b.figma] || 0) - (follow[a.figma] || 0); })[0];
        var line = lineT ? px(lineT) : 1, thick = line > 1 ? Math.min(1, line - 1) : 0;   // 2px already reads thick
        // Shadows: how many are on, how blurred, how dark. A marked one (little blur, dark) reads graphic, technical,
        // retro; a faded one (wide blur, faint) refined; none at all direct, flat, without distraction.
        // Each part with a shadow: its own switch when it has one, else on when the shadow draws something (an offset,
        // a blur or a spread, and a colour). A shadow without a switch is as much a shadow as one with.
        var shD = [], shSeen = {};
        BK_ALL.forEach(function (t) {
          var m = t.figma.match(/^(.*\/shadow)\/(?:.*\/)?(display|blur|x|y|spread|colou?r)$/i); if (!m || shSeen[m[1].toLowerCase()]) return; shSeen[m[1].toLowerCase()] = 1;
          var get = function (k) { return BK_ALL.find(function (x) { return x.figma.toLowerCase() === (m[1] + '/' + k).toLowerCase(); }); };
          var sw = get('display'), n = function (k) { var g = get(k); return g ? Math.abs(px(g) || 0) : 0; };
          var on = sw ? /^true$/i.test(bkNow(sw)) : !!((n('blur') || n('x') || n('y') || n('spread')) && (get('color') || get('colour')));
          shD.push({ figma: m[1], on: on });
        });
        // A shadow kept whole in one token (0 4px 0 -2px rgb(…)) is a shadow too, read as the browser draws it.
        var whole = [], shProbe = document.createElement('i'); shProbe.hidden = true; bkOut.appendChild(shProbe);
        BK_ALL.forEach(function (t) {
          if (!/shadow/i.test(t.figma) || shSeen[t.figma.toLowerCase()] || /\/shadow\/[^/]+$/i.test(t.figma) && shSeen[t.figma.replace(/\/[^/]+$/, '').toLowerCase()]) return;
          var v = String(bkNow(t)).trim(); if (!/\d\S*\s+-?[\d.]/.test(v)) return;
          shProbe.style.boxShadow = ''; shProbe.style.boxShadow = v; if (!shProbe.style.boxShadow) return;
          var drawn = getComputedStyle(shProbe).boxShadow, l = drawn.replace(/(rgba?|color|oklch|oklab|lab|lch)\([^)]*\)/g, '').match(/-?[\d.]+px/g) || [], ink = /rgba?\([^)]*\)/.exec(drawn), q = ink ? ink[0].match(/[\d.]+/g) : [];
          var a = q.length > 3 ? parseFloat(q[3]) : 1;
          shSeen[t.figma.toLowerCase()] = 1; whole.push({ blur: Math.abs(parseFloat(l[2]) || 0), alpha: a });
          shD.push({ figma: t.figma, on: a > 0 && l.slice(0, 4).some(function (x) { return parseFloat(x); }) });
        });
        shProbe.remove();
        var shOn = shD.filter(function (t) { return t.on; }).length;
        // Prevalence: a shadow counts as much as its component is used across the interface (the screens that hold it),
        // so a card shadow seen everywhere weighs more than a pop-over's.
        var shW = function (t) { var p = t.figma.split('/'), i = p.map(function (x) { return x.toLowerCase(); }).indexOf('shadow'); return compUse[norm(i > 0 ? p[i - 1] : p[0])] || 1; };
        var shAll = shD.reduce(function (n, t) { return n + shW(t); }, 0), shOnW = shD.filter(function (t) { return t.on; }).reduce(function (n, t) { return n + shW(t); }, 0);
        var share = shAll ? shOnW / shAll : 0, blur = med(BK_ALL.filter(function (t) { return /shadow\/blur$/i.test(t.figma); }).map(px).concat(whole.map(function (w) { return w.blur; })).filter(function (n) { return n != null; })) || 0;
        var alpha = med(whole.map(function (w) { return w.alpha; }).concat(BK_ALL.filter(function (t) { return /shadow\/colou?r$/i.test(t.figma); }).map(function (t) { var v = String(bkNow(t)).trim(), m = v.match(/rgba?\(([^)]+)\)/); if (m) { var q = m[1].split(/[\s,\/]+/).filter(Boolean); return q.length > 3 ? parseFloat(q[3]) * (/%/.test(q[3]) ? 0.01 : 1) : 1; } m = v.match(/^#?([0-9a-f]{8})$/i); return m ? parseInt(m[1].slice(6), 16) / 255 : /^#?[0-9a-f]{6}$/i.test(v) ? 1 : null; }).filter(function (n) { return n != null && isFinite(n); })));
        if (alpha == null) alpha = 0.15;
        var marked = share ? (1 - Math.min(1, blur / 16)) * 0.6 + Math.min(1, alpha / 0.35) * 0.4 : 0, faded = share ? 1 - marked : 0;
        // Flat colours: a fill with no gradient reads flat, a gradient gives depth (the owner's, 6 December 2026).
        var grads = BK_ALL.filter(function (t) { return /gradient\(/i.test(String(bkNow(t))); }).length, gradK = Math.min(1, grads / 3);
        var dim = Math.min(1, share * 1.6) * (0.4 + 0.6 * Math.min(1, blur / 24)), mk   /* shadows on half of what is seen already read deep */ = marked * share, fd = faded * share;   // as much as the shadows are on
        // Softness is subtlety, not corners alone: round corners, faded shadows, thin type, fine lines. No shadow, heavy
        // type and thick lines keep a round interface from reading soft.
        var shSoft = share ? (faded * 2 - 1) * Math.min(1, share * 2) - (1 - Math.min(1, share * 2)) : -1;
        // Type: the family's kind; thin type reads premium, soft, serene; heavy type heavy, graphic, present.
        var famLow = String(famName || '').toLowerCase();   // its own name: the outer fam is the family as a style, used by the claim below
        var kind = /mono|code|courier/.test(famLow) ? ['monospace', 1] : /serif|times|georgia|garamond|playfair|merriweather|lora|baskerville|caslon|didot|bodoni|fraunces|crimson|cormorant|spectral|tiempos|freight|canela|ivar|recoleta|minion|sabon|bembo|cardo/.test(famLow) && !/sans/.test(famLow) ? ['serif', -0.7] : /rounded|nunito|quicksand|varela|comfortaa/.test(famLow) ? ['rounded sans', -0.9] : /futura|poppins|montserrat|avenir|gotham|circular|manrope|outfit|geometric|product sans|urbanist/.test(famLow) ? ['geometric sans', 0.4] : /open sans|source sans|fira sans|lato|segoe|frutiger|myriad|noto sans|calibri|gill/.test(famLow) ? ['humanist sans', -0.4] : ['grotesque sans', 0.3];
        var wNums = weights.map(function (t) { var n = parseFloat(bkNow(t)); return isFinite(n) && n >= 100 && n <= 1000 ? n : null; }).filter(function (n) { return n != null; });
        var wMax = wNums.length ? Math.max.apply(null, wNums) : 400, wMin = wNums.length ? Math.min.apply(null, wNums) : 400, typeW = cl((wMax - 500) / 200);   // 400 thin-ish, 600 already thick
        // Motion: slow reads premium, fast reads a startup's agility; an overshoot adds speed.
        var ms = med(MOV.map(function (m) { return m.ms; })), over = MOV.some(function (m) { var c = String(m.ease).match(/cubic-bezier\(([^)]+)\)/); return c && c[1].split(',').map(parseFloat).some(function (n, k) { return (k === 1 || k === 3) && (n > 1 || n < 0); }); });
        var speed = ms ? cl((260 - ms) / 160) : 0;
        // Space: the middle gap and padding, against 12px; more room breathes, reads premium.
        var sp = med(BK_ALL.filter(function (t) { return /(^|\/)(spacing|gap|padding)(\/|$)/i.test(t.figma) && !/radius/i.test(t.figma); }).map(px).filter(function (n) { return n != null && n > 0 && n < 200; }));
        var airy = sp ? cl((sp / 12 - 1) * 1.5) : 0;
        var shSay = !shD.length ? 'no shadows in the system' : !shOn ? 'no shadow on' : (marked >= 0.5 ? 'marked' : 'faded') + ' shadows (blur ' + blur + 'px)';
        // Safe is the standard that commits to nothing: bold choices (thick lines, marked shadows, the heaviest type) are
        // not safe, so they take back as much of a lean to Safe as they are bold.
        var boldPick = Math.min(1, thick * 0.45 + mk * 0.45 + Math.max(0, typeW - 0.5) * 0.4), safeCut = function (v) { return v < 0 ? v * (1 - boldPick) : v; };
        // The proof in plain words: each signal on a simple scale (vivid colours, high contrast, subtle shadows), not its value.
        var P = {
          colour: function (c) { return c.sat > 0.6 ? 'vivid colours' : c.sat > 0.3 ? 'soft colours' : 'muted colours'; },
          contrast: function (c) { return c.cr >= 12 ? 'very high contrast' : c.cr >= 7 ? 'high contrast' : c.cr >= 4.5 ? 'moderate contrast' : 'low contrast'; },
          grounds: function (c) { return c.tinted > 0.25 ? 'coloured backgrounds' : c.neutral >= 0.5 ? 'neutral backgrounds' : 'tinted backgrounds'; },
          hue: function (c) { return c.warmth > 0.3 ? 'a warm hue' : c.warmth < -0.3 ? 'a cool hue' : 'a neutral hue'; },
          corners: rPx <= 2 ? 'square corners' : rPx <= 8 ? 'subtle rounding' : rPx <= 16 ? 'rounded corners' : 'very rounded corners',
          lines: line <= 1 ? 'fine lines' : line < 3 ? 'firm lines' : 'thick lines',
          fills: grads ? (grads === 1 ? 'a gradient' : 'gradients') : 'flat colours, no gradients',
          shadows: !shD.length || !shOn ? 'no shadows' : marked >= 0.5 ? 'hard shadows' : share < 0.35 ? 'few, subtle shadows' : 'subtle shadows',
          type: (wMax >= 700 ? 'heavy' : wMax >= 600 ? 'strong' : wMax <= 400 ? 'light' : 'regular') + ', ' + ({ monospace: 'code-like', 'grotesque sans': 'neutral', 'geometric sans': 'geometric', 'humanist sans': 'friendly', serif: 'classic', 'rounded sans': 'rounded' }[kind[0]] || 'plain') + ' type',
          motion: !ms ? '' : over ? 'bouncy motion' : ms <= 150 ? 'quick motion' : ms <= 300 ? 'steady motion' : 'slow motion',
          space: airy > 0.3 ? 'generous space' : airy < -0.3 ? 'tight space' : 'regular space',
          palette: hueN <= 2 ? 'one accent colour' : 'a colourful palette',
          blue: function (c) { return c.blue > 0.5 ? 'a blue hue' : ''; } };
        var axes = function (c) {
          // Safe first: the standard (whites and greys, one accent, strong contrast, regular weights) commits to nothing.
          var safeV = safeCut(cl(airy * 0.25 - typeW * 0.3 - speed * 0.2 + (thick ? -thick * 0.3 : 0.05) + fd * 0.25 - mk * 0.15 + (0.5 - c.vivid) * 0.1 + (kind[0] === 'serif' ? 0.3 : kind[0] === 'geometric sans' ? 0.1 : 0) + (wMin < 400 ? 0.15 : 0) - c.crK * 0.35 - (c.pure - 0.2) * 0.4 - (c.neutral - 0.5) * 0.5 + c.tinted * 0.6 - palK * 0.2 - c.blue * 0.15 - 0.1));   // blue reads safe
          // Bold is daring: heavy outlines, hard shadows, colour on the grounds, a vivid hue; heavy type a little. A brand
          // that reads safe is not bold.
          var boldV = cl((c.vivid * 2 - 1) * 0.15 + typeW * 0.2 + thick * 0.45 + (shD.length && !shOn ? 0.1 : 0) + mk * 0.3 + c.tinted * 0.6 + c.crK * 0.1 - 0.1 + (safeV < 0 ? safeV * 0.9 : 0));
          if (safeV < 0 && boldV > 0) safeV *= 1 - boldV;
          return [
          ['Bold', 'Quiet', boldV, 'weight ' + wMax + ', ' + line + 'px lines', c.say + ', contrast ' + c.cr.toFixed(1) + ':1', [P.colour(c), P.contrast(c), P.lines, P.type, P.shadows, P.grounds(c)]],
          ['Flat', 'Dimensional', cl(1 - 2 * dim + (grads ? -gradK * 0.8 : 0.15)), (shD.length ? (shOn ? 'shadows on ' + shOn + ' of ' + shD.length + ' parts, ' + Math.round(share * 100) + '% of where they are used, blur ' + blur + 'px' : 'no shadow on any of ' + shD.length + ' parts') : 'no shadows in the system') + ', ' + (grads ? grads + ' gradient' + (grads === 1 ? '' : 's') : 'no gradients'), '', [P.shadows, P.fills]],
          // Flat reads technical, and so does blue; flat with lines over 1px reads a little sharp too.
          ['Technical', 'Human', cl(kind[1] * 0.4 + (1 - 2 * soft) * 0.25 + thick * 0.25 + typeW * 0.15 + mk * 0.3 - fd * 0.15 + (1 - Math.min(1, share * 2)) * 0.15 + Math.max(0, 1 - 2 * dim) * 0.3 + c.blue * 0.15), (famName || 'its type') + ' (' + kind[0] + '), ' + line + 'px lines, ' + shSay, '', [P.type, P.shadows, P.corners, P.lines, P.blue(c)]],
          ['Sharp', 'Soft', cl(-((soft * 2 - 1) * 0.25 + shSoft * 0.3 - typeW * 0.2 + (thick ? -thick : 0.3) * 0.25) + Math.max(0, 1 - 2 * dim) * thick * 0.25), rPx + 'px corners, ' + shSay + ', weight ' + wMax + ', ' + line + 'px lines', '', [P.lines, P.shadows, P.corners, P.type]],
          ['Corporate', 'Friendly', cl(-(soft * 2 - 1) * 0.3 + c.blue * 0.15 - (over ? 0.15 : 0) + (c.pure - 0.2) * 0.5 + (c.neutral - 0.5) * 0.5 - c.tinted * 0.6 + palK * 0.25 + c.crK * 0.2 + 0.1), rPx + 'px corners, ' + hueN + (hueN === 1 ? ' hue' : ' hues') + ' in the palette', 'hue ' + Math.round(c.hue) + '°, contrast ' + c.cr.toFixed(1) + ':1, ' + Math.round(c.neutral * 100) + '% of grounds neutral, ' + Math.round(c.pure * 100) + '% pure ' + (c.mode === 'dark' ? 'black' : 'white'), [P.grounds(c), P.corners, P.palette, P.contrast(c)]],
          ['Fast', 'Calm', cl(speed * 0.6 + (c.vivid - 0.5) * 0.2 + typeW * 0.15 + thick * 0.2 + mk * 0.2 + (over ? 0.15 : 0) + c.crK * 0.2 - (kind[0] === 'serif' ? 0.1 : 0)), (ms ? 'transitions ' + ms + 'ms' + (over ? ', overshoot' : '') : 'no motion tokens') + ', weight ' + wMax, 'contrast ' + c.cr.toFixed(1) + ':1', [P.motion, P.contrast(c), P.colour(c), P.lines]],
          // Premium is elegance: room, thin type, slow motion, faded shadows, hairlines, a softer contrast, quiet colour.
          // Safe is the standard that commits to nothing: the strongest contrast, regular weights and lines, the usual speed.
          ['Premium', 'Safe', safeV,
            'type ' + wMin + '–' + wMax + (sp ? ', spacing ' + sp + 'px' : '') + (ms ? ', ' + ms + 'ms' : '') + ', ' + shSay, 'contrast ' + c.cr.toFixed(1) + ':1', [P.grounds(c), P.type, P.contrast(c), P.space, P.shadows, P.motion, P.blue(c)]],
          ['Warm', 'Cool', cl(c.warmth * 0.45 + rWarm * 0.3 + shSoft * 0.25), rPx + 'px corners, ' + shSay, 'primary hue ' + Math.round(c.hue) + '°', [P.hue(c), P.corners, P.shadows]]   // colour helps, but corners and soft shadows warm as much
        ]; };
        // Each axis's reasons in the order they weigh in its lean (the largest share of the formula first): the three
        // shown beside a lean are the three that move it most.
        var AXM = COL.map(axes), two = AXM.length > 1;
        // Each axis leans as the modes do together; the evidence says each mode's colour where they differ.
        var AX = AXM[0].map(function (ax, k) {
          var lean = AXM.reduce(function (n, m) { return n + m[k][2]; }, 0) / AXM.length;
          var cs = AXM.map(function (m) { return m[k][4]; }), col = !cs[0] ? '' : two && cs[0] !== cs[1] ? 'in light ' + cs[0] + ', in dark ' + cs[1] : cs[0];
          var pl = AXM.map(function (m) { return m[k][5] || []; }), bits = pl[0].filter(Boolean).filter(function (b, i, a) { return a.indexOf(b) === i; });
          if (two) pl[1].forEach(function (b) { if (b && bits.indexOf(b) < 0) bits.push(b + ' in dark'); });
          return [ax[0], ax[1], lean, ax[3] + (col ? ', ' + col : ''), bits.filter(Boolean)];
        });
        // The shape: each pole 0.5 ± half its lean (opposites sum to the whole), sixteen points round the circle.
        var n = AX.length, R = 130, C = 170, lab = '', grid = '';
        [1 / 3, 2 / 3, 1].forEach(function (k) { grid += '<circle cx="' + C + '" cy="' + C + '" r="' + (R * k).toFixed(1) + '" fill="none" stroke="currentColor" stroke-opacity=".15"/>'; });
        grid += '<circle cx="' + C + '" cy="' + C + '" r="' + R / 2 + '" fill="none" stroke="currentColor" stroke-opacity=".35" class="cc-bk-pers-ring"/>';
        for (var k = 0; k < n; k++) { var a0 = (k * 180 / n - 90) * Math.PI / 180; grid += '<line x1="' + (C + Math.cos(a0) * R).toFixed(1) + '" y1="' + (C + Math.sin(a0) * R).toFixed(1) + '" x2="' + (C - Math.cos(a0) * R).toFixed(1) + '" y2="' + (C - Math.sin(a0) * R).toFixed(1) + '" stroke="currentColor" stroke-opacity=".15"/>'; }
        var topPoles = AX.map(function (ax) { return { pole: ax[2] >= 0 ? ax[0] : ax[1], k: Math.abs(ax[2]) }; }).sort(function (x, y) { return y.k - x.k; }).slice(0, 3).filter(function (x) { return x.k >= 0.1; }).map(function (x) { return x.pole; });
        var ptsOf = function (A) { var p = []; [0, 1].forEach(function (side) { A.forEach(function (ax, k) { var a = ((k * 180 / n) + side * 180 - 90) * Math.PI / 180, str = side ? 0.5 - ax[2] / 2 : 0.5 + ax[2] / 2; p.push([C + Math.cos(a) * R * str, C + Math.sin(a) * R * str]); }); }); return p; };
        [0, 1].forEach(function (side) { AX.forEach(function (ax, k) {
          var a = ((k * 180 / n) + side * 180 - 90) * Math.PI / 180, str = side ? 0.5 - ax[2] / 2 : 0.5 + ax[2] / 2;
          var lx = (C + Math.cos(a) * (R + 22)) / 340 * 100, ly = (C + Math.sin(a) * (R + 22)) / 340 * 100, lead = topPoles.indexOf(ax[side]) >= 0;
          lab += '<span class="cc-bk-pers-l' + (lead ? ' is-lead' : str >= 0.5 ? '' : ' is-faint') + '" style="left:' + lx.toFixed(1) + '%;top:' + ly.toFixed(1) + '%' + (lead ? ';color:' + esc(ac1) : '') + '">' + esc(ax[side]) + '</span>';
        }); });
        // Light: filled in the accent, solid, its points filled. Dark: on top of it, in the words' colour (never the
        // accent, which may be the same in both), dashed, its points hollow, so it shows even where the two lie close.
        var poly = function (p, dark) { var ink = dark ? 'currentColor' : esc(ac1); return '<polygon points="' + p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + (dark ? 'none' : ink) + '" fill-opacity="' + (dark ? '0' : '.2') + '" stroke="' + ink + '" class="cc-bk-pers-shape' + (dark ? ' is-dark' : '') + '" vector-effect="non-scaling-stroke" stroke-linejoin="round"' + '/>' +
          p.map(function (q) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="2.5" class="cc-bk-pers-dot' + (dark ? ' is-dark' : '') + '" fill="' + (dark ? 'var(--bk-card, var(--cc-bg))' : ink) + '"' + (dark ? ' stroke="currentColor" vector-effect="non-scaling-stroke"' : '') + '/>'; }).join(''); };
        // The two readings the same (no point a pixel apart): one shape, and the key says so.
        var same = two && ptsOf(AXM[0]).every(function (q, i) { var d = ptsOf(AXM[1])[i]; return Math.abs(q[0] - d[0]) < 1 && Math.abs(q[1] - d[1]) < 1; });
        var shape = two && !same ? poly(ptsOf(AXM[0])) + poly(ptsOf(AXM[1]), true) : poly(ptsOf(AXM[0]));
        var keyLine = function (dark) { return '<svg class="cc-bk-pers-kl' + (dark ? ' is-dark' : '') + '" aria-hidden="true"><line x1="0" y1="50%" x2="100%" y2="50%" stroke="' + (dark ? 'currentColor' : esc(ac1)) + '"/></svg>'; };
        var key = two ? '<div class="cc-bk-pers-h cc-bk-pers-key">' + (same ? keyLine() + 'Light and dark read the same' : keyLine() + 'Light' + keyLine(true) + 'Dark') + '</div>' : '';
        // In words: one claim (the strongest leaning, as a person would say it), the three strongest in plain words (each
        // as heavy as it leans), then the proof: each one's tokens.
        var lean = AX.map(function (ax) { return { pole: ax[2] >= 0 ? ax[0] : ax[1], k: Math.abs(ax[2]), why: ax[3], bits: ax[4] || [] }; }).sort(function (x, y) { return y.k - x.k; });
        var lc = function (w) { return w.toLowerCase(); }, list = function (xs) { return xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs.join(''); };
        // Said in the chart's own order (Bold before Friendly before Warm), so the same three read the same in every theme.
        var order = function (x) { for (var k = 0; k < AX.length; k++) if (AX[k][0] === x.pole || AX[k][1] === x.pole) return k; return 0; };
        var top3 = lean.slice(0, 3).filter(function (x) { return x.k >= 0.1; }).sort(function (x, y) { return order(x) - order(y); });
        var head = list(top3.map(function (x, i) { return i ? lc(x.pole) : x.pole; }));
        // The title: the brand defined as one would describe it (a warm and bold brand, with a retro touch and a
        // technological feel).
        var c0 = COL[0], t3 = lean.filter(function (x) { return x.k >= 0.1; }).slice(0, 3), flat = 1 - 2 * dim;
        var ADJ = { Bold: 'bold', Quiet: 'understated', Flat: 'flat', Dimensional: 'tactile', Technical: 'technical', Human: 'human', Sharp: 'sharp', Soft: 'soft',
          Corporate: 'corporate', Friendly: 'friendly', Fast: 'energetic', Calm: 'calm', Premium: 'premium', Safe: 'safe', Warm: 'warm', Cool: 'cool' };
        var FEEL = { Bold: 'bold', Quiet: 'quiet', Flat: 'clean', Dimensional: 'tactile', Technical: 'technological', Human: 'human', Sharp: 'sharp', Soft: 'soft',
          Corporate: 'corporate', Friendly: 'friendly', Fast: 'energetic', Calm: 'calm', Premium: 'premium', Safe: 'reassuring', Warm: 'warm', Cool: 'cool' };
        // Its character, from the tokens: a serif reads classic and traditional; thick lines or hard shadows read retro; soft far shadows and room, luxurious; very
        // round corners on a warm hue, playful; white and grey with one accent, polished; colour on the grounds, colourful.
        var touch = kind[0] === 'serif' ? 'with a classic, traditional touch' : mk >= 0.25 || thick >= 0.5 ? 'with a retro touch' : fd >= 0.3 && airy > 0.2 ? 'with a touch of luxury' : rPx > 16 && c0.warmth > 0.3 ? 'with a playful touch' :
          c0.tinted > 0.25 ? 'with colour to spare' : c0.neutral >= 0.5 && hueN <= 2 ? 'with a polished finish' : line <= 1 ? 'with a light hand' : '';
        var adjs = t3.slice(0, 2).map(function (x) { return ADJ[x.pole]; });
        // Simple: its two strongest leanings, the character its tokens give it, and the feel of the third.
        var feel = t3[2] ? 'a ' + FEEL[t3[2].pole] + ' feel' : '';
        var claim = !adjs.length ? 'A balanced brand' + (touch ? ', ' + touch : '') + '.' :
          (/^[aeiou]/.test(adjs[0]) ? 'An ' : 'A ') + adjs.join(' and ') + ' brand' + (touch && feel ? ', ' + touch + ' and ' + feel : touch ? ', ' + touch : feel ? ' with ' + feel : '') + '.';
        // The brand's weights, heaviest for the strongest.
        var wAt = function (i) { return weights.length ? 'font-weight:' + esc(bkCss(weights[Math.max(0, weights.length - 1 - i)])) + ';' : ''; };
        var chips = function (x) { return x.bits.slice(0, 3).map(function (t) { return '<span class="cc-dep-tag">' + esc(t) + '</span>'; }).join(''); };   // the page's own tag and counter, not styles of their own (the owner's, 7 December 2026)
        var proof = top3.slice().sort(function (x, y) { return y.k - x.k; }).map(function (x, i) { return '<b style="' + fam + wAt(i) + '">' + esc(x.pole) + '</b>' + countHTML(Math.round(x.k * 100) + '%') + '<div class="cc-bk-pers-chips">' + chips(x) + '</div>'; }).join('');
        var DOES = { Bold: 'speaks up', Quiet: 'lowers its voice', Flat: 'keeps it simple', Dimensional: 'gives things weight', Technical: 'sweats the details', Human: 'tells you a story', Sharp: 'gets to the point', Soft: 'takes the edge off',
          Corporate: 'means business', Friendly: 'holds the door open', Fast: 'never keeps you waiting', Calm: 'takes its time', Premium: 'cares about the finish', Safe: 'plays it safe', Warm: 'makes you feel at home', Cool: 'keeps a cool head' };
        var said = top3.slice().sort(function (x, y) { return y.k - x.k; }).map(function (x) { return esc(DOES[x.pole] || lc(x.pole)); });   // one weight: a sentence, not a ranking
        var words = said.length ? 'It ' + (said.length > 1 ? said.slice(0, -1).join(', ') + ' and ' + said[said.length - 1] : said[0]) + '.' : '';
        PMAP = '<div class="cc-bk-bento cc-bk-bento--fit"><div class="cc-bk-t w6 cc-bk-pers" ' + bg2 + ' role="group" aria-label="' + esc('Personality: ' + (head || 'balanced')) + '" data-axes="' + esc(JSON.stringify(AX.map(function (ax) { return [ax[0], ax[1], Math.round(ax[2] * 100), ax[3]]; }))) + '">' +
          '<div class="cc-bk-pers-top"><span class="cc-bk-pers-h">Personality · read from ' + BK_ALL.length + ' tokens' + (two ? ', in light and dark' : '') + '</span></div>' +
          '<div class="cc-bk-pers-body"><div class="cc-bk-pers-words">' +
          '<p class="cc-bk-pers-t" style="' + fam + 'color:' + esc(ac1) + '">' + esc(claim) + '</p>' +
          (words ? '<p class="cc-bk-pers-w" style="' + fam + '">' + words + '</p>' : '') +
          '<div class="cc-bk-pers-ev">' + proof + '</div></div>' +
          '<div class="cc-bk-pers-chart" role="img" aria-label="' + esc('Personality: ' + lean.map(function (x) { return x.pole + ' ' + Math.round(x.k * 100) + '%'; }).join(', ')) + '"><svg class="cc-bk-pers-svg" viewBox="0 0 340 340" aria-hidden="true">' + grid + shape + '</svg><div class="cc-bk-pers-labs" aria-hidden="true">' + lab + '</div></div></div>' +
          key + '</div></div>';
      })(); } finally { if (fx && fxL) { if (fxWas == null) bkOut.removeAttribute(fx.attr); else bkOut.setAttribute(fx.attr, fxWas); bkMemo = {}; } }
      })();
      html += (GEO.length ? '<div class="cc-bk-bento cc-bk-bento--geo">' + GEO.join('') + '</div>' : '') + MORPH + '<div class="cc-bk-bento">' + T.join('') + '</div>' + DEPTH + ICON;   /* typography above motion */   // the contrast pairs (PAIRS) and the charts (CHARTS) are built, kept off the page for now   // the numbers (NUMS) are built, kept off the page for now   // motion, then type, icons, surfaces, numbers and charts
      bkOut.innerHTML = html;
      // The page is these blocks, in this order, for every system (the owner's own page is the measure, 25 December 2026):
      // one whose values the system does not have is left out, and nothing else is ever drawn to fill the page.
      var SHOWS = [['colours', '.cc-bk-hero'], ['greys', '.cc-bk-wall'], ['status', '.cc-bk-swatches'], ['values', '.cc-bk-ticker'], ['corners', '.cc-bk-bento--geo'],
        ['type', '.cc-bk-bento:has(> .cc-bk-tm)'], ['motion', '.cc-bk-bento:has(> .cc-bk-t .cc-bk-durs, > .cc-bk-t .cc-bk-curves)'], ['depth', '.cc-bk-bento:has(> .cc-bk-dp)'], ['icon', '.cc-bk-bento:has(> .cc-bk-lens-t)']];
      Array.prototype.slice.call(bkOut.children).forEach(function (e) { var b = SHOWS.filter(function (x) { return e.matches(x[1]); })[0]; if (b) e.setAttribute('data-bk-block', b[0]); else e.remove(); });
      // The same look its own page gives: the kit's values and theme.
      persOut.setAttribute('style', bkOut.getAttribute('style') || ''); if (colAxis) { if (bkOut.hasAttribute(colAxis.attr)) persOut.setAttribute(colAxis.attr, bkOut.getAttribute(colAxis.attr)); else persOut.removeAttribute(colAxis.attr); }
      persOut.innerHTML = PMAP;
      dpLeadsAll(); setTimeout(dpLeadsAll, 500);
      // The type tile steps through every breakpoint, each in every weight (regular, then strong, then the next
      // breakpoint): the letters, the scale and the bars together. A breakpoint or a weight clicked holds it. Still, with
      // reduced motion: the page's own breakpoint and each sample in its own weight.
      clearInterval(bkOut._tmTimer); clearInterval(bkOut._chTimer); clearInterval(bkOut._radTimer);
      var tmT = bkOut.querySelector('.cc-bk-tm[data-tm]');
      if (tmT) {
        var TD = JSON.parse(tmT.getAttribute('data-tm')), nW = Math.max(1, TD.w.length), nB = TD.bp.length, tmHold = false;
        var tmQ = function (sel) { return tmT.querySelectorAll(sel); }, tmSet = function (sel, txt) { var e = tmT.querySelector(sel); if (e) e.textContent = txt; };
        // Each sample whole. The sizes too tall together for the tile are drawn smaller from the largest down, so a larger
        // one never reads smaller than the next, and a row drawn smaller says so. Words too long for a size give way to
        // shorter ones (the family's name, then two letters) before the size does.
        var tmRowsEl = tmT.querySelector('.cc-bk-tm-rows'), tmPx = TD.bp[TD.at].px;
        // How wide words are at 1px in a row's own look, measured on the page: a canvas can take another face than the page
        // does where the system's font is not on the computer, and the words were cut.
        var tmWord = document.createElement('span'), tmBox = document.createElement('span'), tmWide = {};
        tmBox.setAttribute('aria-hidden', 'true'); tmBox.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden'; tmBox.appendChild(tmWord); tmT.appendChild(tmBox);
        var tmWidth = function (cs, ls, w, s) {
          var key = [cs.fontFamily, cs.fontStyle, cs.textTransform, ls, w, s].join('|');
          if (key in tmWide) return tmWide[key];
          tmWord.style.cssText = 'display:inline-block;white-space:nowrap;transition:none;font-size:100px'; tmWord.style.fontFamily = cs.fontFamily; tmWord.style.fontStyle = cs.fontStyle; tmWord.style.fontWeight = w; tmWord.style.textTransform = cs.textTransform; tmWord.style.letterSpacing = ls + 'em';
          tmWord.textContent = s;
          var wide = tmWord.getBoundingClientRect().width / 100; tmWord.textContent = '';
          return (tmWide[key] = wide);
        };
        var tmFit = function (list) {
          tmPx = list;
          // A scale whose words all fit at their own sizes stands as it always has. Only one that does not makes its room.
          tmT.classList.remove('is-tall'); tmRowsEl.style.minHeight = '';
          var side = getComputedStyle(tmT).gridTemplateColumns.split(' ').length > 1;
          var read = function () { return Array.prototype.map.call(tmQ('.cc-bk-tm-say'), function (e, k) {
            if (e._say === undefined) { e._say = e.textContent; e._lh = e.style.lineHeight; }
            e.style.lineHeight = e._lh;
            var cs = getComputedStyle(e), now = parseFloat(cs.fontSize) || 1, ls = (parseFloat(cs.letterSpacing) || 0) / now;
            // How wide the words are at 1px, in the widest weight the tile steps through.
            var wide = function (s) { return Math.max.apply(null, (TD.w.length ? TD.w : [cs.fontWeight]).map(function (w) { return tmWidth(cs, ls, w, s); })); };
            return { e: e, k: k, wide: wide, fam: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), room: Math.max(0, e.clientWidth - 1), lh: Math.max(1, (parseFloat(cs.lineHeight) || now * 1.2) / now) };
          }); };
          var says = read();
          if (!says.length || !says[0].room) return;
          var gap = (parseFloat(getComputedStyle(tmRowsEl).rowGap) || 0) * (says.length - 1);
          // What each row is drawn at for a breakpoint's sizes, and how tall they stand together.
          var plan = function (px) {
            var cap = Math.max.apply(null, px);
            var tall = function () { return gap + says.reduce(function (n, x) { var p = px[x.k]; return n + Math.max(Math.min(p, cap) * x.lh, p > cap ? 40 : 20); }, 0); };   // never under its label, two lines where it is drawn smaller
            // Beside the drawing the rows stand no taller than this. Under it, on a phone, they take what they need.
            if (side) while (cap > 24 && tall() > 720) cap--;
            var rows = says.map(function (x) {
              var at = Math.min(px[x.k], cap), can = [x.e._say, /^(system-ui|(ui-)?(sans-serif|serif|monospace|rounded)|cursive|fantasy)$/.test(x.fam) ? '' : x.fam, 'Aa'].filter(Boolean), fits = can.find(function (s) { return x.wide(s) * at <= x.room; });
              if (!fits) { fits = 'Aa'; at = Math.floor(x.room / x.wide(fits)); cap = Math.min(cap, at); }
              return { x: x, px: px[x.k], at: at, words: fits };
            });
            return { rows: rows, tall: Math.ceil(tall()) };
          };
          var most = TD.bp.map(function (b) { return plan(b.px); });
          var fitsAll = most.every(function (m) { return m.rows.every(function (r) { return r.words === r.x.e._say && r.at >= r.px - 0.5; }) && (!side || m.tall <= tmRowsEl.clientHeight + 1); });
          if (!fitsAll) { tmT.classList.add('is-tall'); says = read(); }
          // The room of the tallest breakpoint, whichever is shown: the page under it stays still as they step.
          if (!fitsAll) tmRowsEl.style.minHeight = Math.max.apply(null, TD.bp.map(function (b) { return plan(b.px).tall; })) + 'px';
          plan(list).rows.forEach(function (r) {
            var e = r.x.e, small = r.at < r.px - 0.5, note = e.parentNode.querySelector('.cc-tm-shown');
            if (e.textContent !== r.words) e.textContent = r.words;
            e.style.fontSize = r.at + 'px'; e.style.lineHeight = String(Math.round(r.x.lh * 100) / 100);
            if (note) { note.hidden = !small; note.textContent = small ? 'shown at ' + Math.round(r.at / r.px * 100) + '%' : ''; }
          });
        };
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { tmWide = {}; if (tmT.isConnected) tmFit(tmPx); });   // measured again in the system's own font once it is in
        if (typeof ResizeObserver === 'function' && tmRowsEl) { var tmLast = 0; if (bkOut._tmRO) bkOut._tmRO.disconnect(); bkOut._tmRO = new ResizeObserver(function () { var w = tmRowsEl.clientWidth; if (w && w !== tmLast) { tmLast = w; tmFit(tmPx); } }); bkOut._tmRO.observe(tmRowsEl); }
        var tmShow = function (s) {
          var bi = Math.floor(s / nW) % nB, wi = s % nW, b = TD.bp[bi], xxl = b.px[0], f = TD.F * xxl / TD.max;
          if (TD.w.length > 1) tmT.style.setProperty('--tm-w', TD.w[wi]);
          tmQ('.cc-bk-tm-bps i').forEach(function (c) { c.classList.toggle('is-on', +c.getAttribute('data-bp') === bi); });
          tmQ('.cc-bk-tm-wts i').forEach(function (c, k) { c.classList.toggle('is-on', k === wi); });
          // The letters at this breakpoint's largest size, the guides eased to where they fall.
          var aa = tmT.querySelector('.cc-bk-tm-aa'); if (aa) aa.style.fontSize = Math.round(f) + 'px';
          var put = function (cls, y, label) { var g = tmT.querySelector(clsSel(cls)); if (!g) return; g.style.transform = 'translateY(' + Math.round(y) + 'px)'; if (label) g.querySelector('text').textContent = label; };
          put('cc-tm-cap', TD.base - TD.cap * f, 'cap height  ·  ' + Math.round(TD.cap * xxl) + 'px');
          put('cc-tm-x', TD.base - TD.x * f, 'x-height  ·  ' + Math.round(TD.x * xxl) + 'px');
          put('cc-tm-lh', TD.base + (b.lh / xxl - 1) * f + f * 0.22, 'line height  ·  ' + b.lh + 'px');
          var sz = tmT.querySelector('.cc-tm-size'); if (sz) sz.textContent = sz.textContent.replace(/\d+px$/, xxl + 'px');
          // The scale at this breakpoint, a size that differs from the page's own in the hue.
          tmQ('.cc-bk-tm-row').forEach(function (r, k) { var px = r.querySelector('.cc-tm-px'); if (px) { px.textContent = b.px[k]; px.classList.toggle('is-diff', b.px[k] !== TD.bp[TD.at].px[k]); } });
          tmFit(b.px);
          var r = b.px[TD.reg], how = tmT.querySelector('.cc-tm-how'); if (how && r) how.innerHTML = '<b>' + Math.round(xxl / r * 10) / 10 + '×</b> the size' + (TD.dw ? ', <b>' + (TD.dw > 0 ? '+' : '') + TD.dw + '</b> weight' : '');
          // The bars grow to it; the marks show the same size in the other breakpoints.
          tmQ('.cc-bk-tm-cols > span').forEach(function (col) { var k = +col.getAttribute('data-k'), i = col.querySelector('i'); if (i) i.style.height = Math.round(b.px[k] / TD.max * 100) + '%'; col.querySelectorAll('s').forEach(function (m) { m.hidden = +m.getAttribute('data-bp') === bi; }); });
          tmSet('.cc-tm-min', b.px[b.px.length - 1]); tmSet('.cc-tm-max', xxl);
        };
        var tmStep = TD.at * nW;
        tmFit(TD.bp[TD.at].px);
        tmQ('.cc-bk-tm-bps i').forEach(function (c) { var go = function () { tmHold = true; tmStep = +c.getAttribute('data-bp') * nW + tmStep % nW; tmShow(tmStep); }; c.addEventListener('click', go); c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
        tmQ('.cc-bk-tm-wts i').forEach(function (c, k) { var go = function () { tmHold = true; tmStep = Math.floor(tmStep / nW) * nW + k; tmShow(tmStep); }; c.addEventListener('click', go); c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { tmShow(tmStep); if (nB * nW > 1) bkOut._tmTimer = setInterval(function () { if (tmHold || ccQuiet()) return; tmStep = (tmStep + 1) % (nB * nW); tmShow(tmStep); }, 1800); }
      }
      // The depth view, always exploded, steps through its layers as the type drawing steps: the one in focus lit, its
      // name and line in the hue, its shadow's tokens below; a name picked holds it. Still, with reduced motion: the top.
      clearInterval(bkOut._dpTimer);
      var dpIso = bkOut.querySelector('.cc-bk-dp-iso');
      // Where the stack sits: centred in what the tallest layer's text below leaves, focus or none, so it never moves
      // as the focus does (the owner's, 7 December 2026). Measured from the planes as drawn, moved by the difference.
      var dpPlace = function () {
        var st = dpIso && dpIso.querySelector('.cc-bk-dp-stack'); if (!st) return;
        var ir = dpIso.getBoundingClientRect(); if (!ir.height) return;
        var ps = Array.prototype.map.call(dpIso.querySelectorAll('.cc-bk-dp-plane'), function (x) { return x.getBoundingClientRect(); }).filter(function (r) { return r.height; });
        if (!ps.length) return;
        var top = Math.min.apply(null, ps.map(function (r) { return r.top; })), bot = Math.max.apply(null, ps.map(function (r) { return r.bottom; }));
        var tr = getComputedStyle(st).translate, cur = tr && tr !== 'none' ? parseFloat(tr.split(' ')[1] || '0') || 0 : 0;
        // The room is the tallest layer's text, whichever is in focus: the stack stays put as the focus moves.
        var specH = 0; Array.prototype.forEach.call(dpIso.querySelectorAll('.cc-bk-dp-spec'), function (t) { var was = t.hidden; t.hidden = false; specH = Math.max(specH, t.getBoundingClientRect().height); t.hidden = was; });
        var room = specH ? specH + (function () { var v = getComputedStyle(dpIso).getPropertyValue('--cc-space-l').trim(); return (parseFloat(v) || 0) * (/rem$/.test(v) ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : 1); })() : 0;
        var want = Math.max(ir.top, ir.top + (ir.height - room - (bot - top)) / 2);   // never cut at the top, where the view is too short for both
        var tx = tr && tr !== 'none' ? tr.split(' ')[0] : '0px';
        var dy = Math.round(want - top); if (!dy) return;
        st.style.translate = tx + ' ' + Math.round(cur + dy) + 'px';   // up and down only: across is the centring's
        // The names' resting places move with the stack, and the leader lines are drawn again from where it now is.
        if (dpIso._rest && dpIso._rest.ys) Object.keys(dpIso._rest.ys).forEach(function (z) { dpIso._rest.ys[z] += dy; });
        dpLeads(dpIso);
      };
      if (dpIso && typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { dpPlace(); }).observe(dpIso);
      // The personality chart's poles' names reach past its square: by how much on the right, so they end on the margin.
      var persFit = function () {
        var persC = document.querySelector('.cc-bk-pers-chart'); if (!persC || !persC.offsetWidth || !persC.querySelector('.cc-bk-pers-l')) return;
        // How far the poles' names reach past the square on each side (above and below, how far short of it they stop too: the square grows into that room), as a share of its width: the square shrinks by that much.
        var host = persC.closest('.cc-bk') || persC; ['--pers-over', '--pers-ol', '--pers-ot', '--pers-ob', '--pers-up', '--pers-down'].forEach(function (k) { host.style.removeProperty(k); });   // on the kit, so a chart drawn again keeps them
        var cr = persC.getBoundingClientRect(), r = -Infinity, l0 = Infinity, t0 = Infinity, b0 = -Infinity;
        Array.prototype.forEach.call(persC.querySelectorAll('.cc-bk-pers-l'), function (l) { var q = l.getBoundingClientRect(); r = Math.max(r, q.right); l0 = Math.min(l0, q.left); t0 = Math.min(t0, q.top); b0 = Math.max(b0, q.bottom); });
        host.style.setProperty('--pers-over', Math.ceil(r - cr.right) + 'px'); host.style.setProperty('--pers-ol', Math.ceil(cr.left - l0) + 'px'); var blk = persC.closest('.cc-bk-pers'), bodyR = persC.parentNode.getBoundingClientRect(), bs = blk ? getComputedStyle(blk) : null;   // the chart reaches up beside the heading and down beside the key, to the block's own margins (the owner's, 6 December 2026)
        if (blk) { var br = blk.getBoundingClientRect(); host.style.setProperty('--pers-up', Math.max(0, Math.floor(bodyR.top - br.top - parseFloat(bs.paddingTop))) + 'px'); host.style.setProperty('--pers-down', Math.max(0, Math.floor(br.bottom - parseFloat(bs.paddingBottom) - bodyR.bottom)) + 'px'); }
        host.style.setProperty('--pers-ot', Math.ceil(cr.top - t0) + 'px'); host.style.setProperty('--pers-ob', Math.ceil(b0 - cr.bottom) + 'px');
      };
      if (typeof ResizeObserver !== 'undefined' && !bkOut._persRO) { bkOut._persRO = new ResizeObserver(function () { requestAnimationFrame(persFit); }); bkOut._persRO.observe(persOut); }
      requestAnimationFrame(persFit); setTimeout(persFit, 300);
      if (dpIso) {
        var dpFocus = function (z) {
          bkOut._dpFocus = z;
          if (z == null || z < 0) dpIso.removeAttribute('data-focus'); else dpIso.setAttribute('data-focus', z);
          dpIso.querySelectorAll('.cc-bk-dp-plane').forEach(function (p) { p.classList.toggle('is-on', +p.getAttribute('data-z') === z); });
          dpIso.querySelectorAll('.cc-bk-dp-call').forEach(function (c) { c.classList.toggle('is-on', +c.getAttribute('data-z') === z); });
          dpIso.querySelectorAll('.cc-bk-dp-spec').forEach(function (t) { t.hidden = +t.getAttribute('data-z') !== z; });
          if (dpSc) { if (z == null || z < 0) dpSc.removeAttribute('data-focus'); else dpSc.setAttribute('data-focus', z); dpSc.querySelectorAll(':scope > i').forEach(function (i) { i.classList.toggle('is-on', +i.getAttribute('data-z') === z); }); }
          dpLeads(dpIso);
          dpPlace();
        };
        // The preview and the exploded view are one: a surface clicked in either picks its layer in both (the page
        // itself, a click on the preview between its surfaces), and holds it.
        var dpSc = bkOut.querySelector('.cc-bk-dp-scene');
        var dpPick = function (z) { var again = bkOut._dpHold && bkOut._dpFocus === z; bkOut._dpHold = true; dpFocus(again ? -1 : z); };   /* the same one again lets it go: every layer shown */
        if (dpSc) dpSc.addEventListener('click', function (e) { var i = e.target.closest && e.target.closest('.cc-bk-dp-scene > i'); dpPick(i ? +i.getAttribute('data-z') : 0); });
        // A click anywhere but on a name shows every layer at once, and holds it so.
        dpIso.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.cc-bk-dp-call')) return; var i = e.target.closest && e.target.closest('.cc-bk-dp-plane > i'); if (i) { dpPick(+i.parentNode.getAttribute('data-z')); return; } bkOut._dpHold = true; dpFocus(-1); });
        dpIso.querySelectorAll('.cc-bk-dp-call').forEach(function (c) { var go = function () { bkOut._dpHold = true; dpFocus(+c.getAttribute('data-z')); }; c.addEventListener('click', go); c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
        var dpNn = bkOut._dpN || 7;
        dpFocus(bkOut._dpFocus != null ? bkOut._dpFocus : dpNn - 1);
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) bkOut._dpTimer = setInterval(function () { if (bkOut._dpHold || ccQuiet()) return; dpFocus(((bkOut._dpFocus != null ? bkOut._dpFocus : dpNn - 1) + dpNn - 1) % dpNn); }, 1800);
      }
      // The type drawing's scale, kept as it is resized, so its labels stay the kit's label size however large the letters.
      var tmSvg = bkOut.querySelector('.cc-bk-tm-svg');
      if (bkOut._tmRO) bkOut._tmRO.disconnect();
      if (tmSvg) {
        var tmK = function () { var c = tmSvg.getScreenCTM && tmSvg.getScreenCTM(); if (c && c.a > 0) tmSvg.style.setProperty('--tm-k', c.a.toFixed(3)); };
        tmK(); if (window.ResizeObserver) { bkOut._tmRO = new ResizeObserver(tmK); bkOut._tmRO.observe(tmSvg); }
      }
      // Radius and border: one loop through the components, the three cards following it (still, with reduced motion,
      // until a corner or a tile is picked). In the first card the outline glides to the component's size and radius,
      // its corner's lines and r following; in the second its corner grows from square to its radius, its construction
      // drawn while it moves and drawn back after; in the third the hue runs round its tiles' edges, one after another.
      var rlSvg = bkOut.querySelector('.cc-bk-rl-draw');
      if (rlSvg) {
        var rlC = JSON.parse(rlSvg.getAttribute('data-c') || '{}'), rlLoop = JSON.parse(rlSvg.getAttribute('data-loop') || '[]'), rz = rlSvg.getAttribute('data-ease').split(',').map(Number), rms = Number(rlSvg.getAttribute('data-ms')) || 500, rlStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
        // The easing's curve solved for its progress at a time (the cubic-bezier the brand writes).
        var bez = function (t) { var cx = 3 * rz[0], bx = 3 * (rz[2] - rz[0]) - cx, ax = 1 - cx - bx, cy = 3 * rz[1], by = 3 * (rz[3] - rz[1]) - cy, ay = 1 - cy - by, u = t, k;
          for (k = 0; k < 8; k++) { var xu = ((ax * u + bx) * u + cx) * u - t, d = (3 * ax * u + 2 * bx) * u + cx; if (Math.abs(xu) < 1e-4 || !d) break; u -= xu / d; }
          return ((ay * u + by) * u + cy) * u; };
        var q = function (s) { return rlSvg.querySelector(s); }, lit = q('.cc-bk-rl-lit'), rv = q('.cc-rv'), rh = q('.cc-rh'), rc = q('.cc-rc'), rl = q('.cc-rl'), rd = q('.cc-rd'), rt = q('.cc-rt');
        var set = function (el, o) { if (el) for (var k in o) el.setAttribute(k, o[k]); };
        var rDraw = function (b) { var cx = b[0] + b[4], cy = b[1] + b[4];
          set(lit, { x: b[0], y: b[1], width: b[2], height: b[3], rx: b[4] }); set(rv, { x1: cx, x2: cx }); set(rh, { y1: cy, y2: cy }); set(rc, { cx: cx, cy: cy, r: Math.max(0.01, b[4]) });
          set(rl, { x1: cx, y1: cy, x2: cx - b[4] * 0.7071, y2: cy - b[4] * 0.7071 }); set(rd, { cx: cx, cy: cy }); set(rt, { x: cx + 10, y: cy + 20 }); };
        var rCur = (rlC[rlLoop[0]] || {}).b.slice(), tween = function (ms, step, done) { if (rlStill) { step(1); if (done) done(); return; } var t0 = performance.now(); (function f(now) { var p = Math.min(1, (now - t0) / ms); step(bez(p)); if (p < 1) requestAnimationFrame(f); else if (done) done(); })(t0); };
        var crArc = function (R) { return 'M8 96 V' + (8 + R) + (R ? ' A' + R + ' ' + R + ' 0 0 1 ' + (8 + R) + ' 8' : '') + ' H96'; };
        var conAt = function (con, R, k, a) { var c = 8 + R, e = R * 0.7071 * k; con.innerHTML = R > 1 ? '<line class="cc-bk-geo-ink" x1="' + c + '" y1="' + c + '" x2="' + (c - e) + '" y2="' + (c - e) + '"/><circle class="cc-bk-geo-dot" cx="' + c + '" cy="' + c + '" r="2"/><circle class="cc-bk-geo-dot" cx="' + (c + Math.cos(a) * R * (k < 1 ? k : 1)) + '" cy="' + (c + Math.sin(a) * R * (k < 1 ? k : 1)) + '" r="' + (2.4 * k) + '"/>' : ''; };
        var grow = function (fig) { var path = fig.querySelector('.cc-bk-cr-a'), con = fig.querySelector('.cc-bk-cr-con'), R = Math.min(Number(fig.getAttribute('data-r')) * 3, 86);
          path.style.animation = 'none';
          tween(900, function (e) { path.setAttribute('d', crArc(R * e)); if (!rlStill) conAt(con, R * e, 1, Math.PI * (1 + 0.25 * e)); }, function () {
            if (rlStill) return; setTimeout(function () { var t0 = performance.now(); (function f(now) { var p = Math.min(1, (now - t0) / 700), k = 1 - bez(p); con.style.opacity = k; conAt(con, R, k, Math.PI * 1.25); if (p < 1) requestAnimationFrame(f); else { con.innerHTML = ''; con.style.opacity = ''; } })(t0); }, 500); }); };
        // Shown at once (now: the page drawn again for another theme or mode, so the change between them reads), or moved to.
        var show = function (n, now) { var c = rlC[n]; if (!c) return;
          var from = rCur.slice(); if (rt) rt.textContent = 'r = ' + c.r; lit.setAttribute('class', 'cc-bk-rl-line cc-bk-rl-lit' + (c.on ? '' : ' is-off'));
          if (now) { rCur = c.b.slice(); rDraw(rCur); bkOut.classList.add('cc-bk-rl-now'); setTimeout(function () { bkOut.classList.remove('cc-bk-rl-now'); }, 60); }
          else tween(rms + 200, function (e) { for (var k = 0; k < 5; k++) rCur[k] = from[k] + (c.b[k] - from[k]) * e; rDraw(rCur); });
          bkOut.querySelectorAll('.cc-bk-cr[data-k]').forEach(function (f) { var on = f.getAttribute('data-k') === n; f.classList.toggle('is-lit', on); if (on && !now) grow(f); });
          bkOut.querySelectorAll('.cc-bk-rl-gh').forEach(function (g) { g.classList.toggle('is-lit', g.getAttribute('data-k') === n); });
          var k = 0; bkOut.querySelectorAll('.cc-bk-tl').forEach(function (t) { var on = t.getAttribute('data-k') === n; t.style.setProperty('--d', on ? (k++ * 0.12) + 's' : '0s'); t.classList.toggle('is-lit', on); });
          bkOut.querySelectorAll('.cc-bk-rl-cap').forEach(function (cap) { var v = c.cap[Number(cap.getAttribute('data-i'))]; cap.children[0].textContent = v[0]; cap.children[1].textContent = v[1]; cap.children[2].textContent = v[2]; });
        };
        var rAt = Math.max(0, rlLoop.indexOf(bkOut._rlNow)); if (bkOut._rlHold && !rlC[bkOut._rlHold]) bkOut._rlHold = null;
        bkOut.querySelectorAll('.cc-bk-cr[data-k], .cc-bk-tl, .cc-bk-rl-gh').forEach(function (el) { el.addEventListener('click', function () { var n = el.getAttribute('data-k'); bkOut._rlHold = bkOut._rlHold === n ? null : n; if (bkOut._rlHold) show(n); }); });
        show(bkOut._rlHold || rlLoop[rAt], true); bkOut._rlNow = rlLoop[rAt];
        if (!rlStill) bkOut._radTimer = setInterval(function () { if (bkOut._rlHold || ccQuiet()) return; rAt = (rAt + 1) % rlLoop.length; bkOut._rlNow = rlLoop[rAt]; show(rlLoop[rAt]); }, Math.max(2600, rms * 5));
      }
      // The charts take a new sample on a loop, each part easing to it in the brand's motion (still, with reduced motion).
      var chRoot = bkOut.querySelector('.cc-bk-charts');
      if (chRoot && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var chRand = function (n, lo) { var r = [], i; for (i = 0; i < n; i++) r.push(lo + Math.random() * (100 - lo)); return r; };
        var chCycle = function () {
          var pie = chRoot.querySelector('.cc-bk-pie');
          if (pie) {
            var cs = pie.querySelectorAll('circle'), ls = pie.querySelectorAll('line'), w = chRand(cs.length, 30), sum = w.reduce(function (a, b) { return a + b; }, 0), C = Number(pie.getAttribute('data-c')), acc = 0;
            cs.forEach(function (c, i) { var len = C * w[i] / sum; c.style.strokeDasharray = len.toFixed(1) + ' ' + C.toFixed(1); c.style.strokeDashoffset = (-acc).toFixed(1); if (ls[i]) ls[i].style.transform = 'rotate(' + (acc / C * 360).toFixed(1) + 'deg)'; acc += len; });
            var mid = chRoot.querySelector('.cc-bk-ch-mid'); if (mid) mid.textContent = Math.round(w[0] / sum * 100) + '%';
          }
          var cols = chRoot.querySelectorAll('.cc-bk-ch-cols > span');
          if (cols.length) { var hs = chRand(cols.length, 20), top = hs.indexOf(Math.max.apply(null, hs)); cols.forEach(function (c, i) { c.querySelector('i').style.height = Math.round(hs[i]) + '%'; c.classList.toggle('is-sel', i === top); }); }
          chRoot.querySelectorAll('.cc-bk-ch-bars > span').forEach(function (r) { var v = Math.round(10 + Math.random() * 85); r.querySelector('i').style.width = v + '%'; r.querySelector('b').textContent = v + '%'; });
        };
        bkOut._chTimer = setInterval(function () { if (!ccQuiet()) chCycle(); }, Number(chRoot.getAttribute('data-loop')) || 3000);
      }
      if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) Array.prototype.forEach.call(bkOut.querySelectorAll('[data-bk-count]'), function (el) {
        var end = +el.getAttribute('data-bk-count'), t0 = null, step = function (t) { t0 = t0 || t; var p = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    };
    var bkRun = lazyDraw(bk, bkDraw); DRAWERS.push(bkRun); bkRun();
    // Opened first, Personality needs the kit measured: it is laid out for as long as it takes to draw.
    var persRun = lazyDraw(persSec, function () { var was = bk.hidden, y = window.scrollY; bk.hidden = false; try { bkDraw(); } finally { bk.hidden = was; if (window.scrollY !== y) window.scrollTo(0, y); } }); DRAWERS.push(persRun); persRun();
  }
  if (!document.getElementById('personality')) emptyPage('personality', null, 'Brand', 'Personality', 'No personality yet', 'What your brand looks and feels like, read from its tokens, shows here once the system has them.', askHTML(ENGINE + ' refresh the Figma data', 'Copy the request').replace('…</code>', '</code>'), true);
  if (!document.getElementById('identity')) emptyPage('identity', null, 'Brand', 'Visuals', 'No visuals yet', 'The system at a glance, its colours, type, shapes, icons and motion, shows here once the system has its tokens.', askHTML(ENGINE + ' refresh the Figma data', 'Copy the request').replace('…</code>', '</code>'), true);
  // Themes, last in Brand: its list is drawn after the theme editor (36-b-themes-page.js).
  // A system with no token has nothing a theme could change: it says so, and no theme is listed or made (data-none).
  if (ALL_TOKENS.length || ['colors', 'spacing', 'radii', 'sizing', 'typography'].some(function (k) { return (TOKENS[k] || []).length; })) { hr(); foundationLink('themes'); section('themes', 'Brand', 'Themes', null); }
  else { emptyPage('themes', null, 'Brand', 'Themes', 'No themes yet', 'Every theme of your system, and the ones you make from it, shows here once the system has its tokens.', askHTML(ENGINE + ' refresh the Figma data', 'Copy the request').replace('…</code>', '</code>'), true); document.getElementById('themes').setAttribute('data-none', ''); }
  // Typography, after Tokens (the owner's, 3 December 2026): every text style the system has, largest first, each
  // drawn in its own tokens, with what it is made of; its family above. With no text style read yet, Coming soon.
  var typoSoon = function () {
    var STYLES = (TOKENS.typography || []).filter(function (st) { return st.size; });
    // None in Figma's: the ones its code names, each part with its value from each breakpoint up where they differ.
    var TC = !STYLES.some(function (st) { return st.size.var; }) && DATA.typeFromCode, WID = (TC && TC.widths || []).slice().reverse();   // the widest first
    if (TC) STYLES = TC.styles.map(function (st) {
      var out = { scale: st.scale };
      ['size', 'weight', 'lh', 'ls', 'family', 'textTransform'].forEach(function (k) { if (st[k]) out[k] = { var: st[k].var, value: st[k].value, at: st.at && WID.map(function (w) { return (st.at[w.value] || {})[k] || st[k].value; }) }; });
      return out;
    });
    hr(); foundationLink('typography'); if (STYLES.length) navCount('typography', STYLES.length);
    var sec = section('typography', 'Foundations', 'Typography', null);
    if (!STYLES.length) { sec.insertAdjacentHTML('beforeend', soonPage('typography', 'Every text style of your system in one place', ['Styles read|From design and code', 'Styles matched|Each one to its tokens', 'Styles checked|Size, line and contrast'], 'Each text style your system offers, drawn in its own font, with the tokens it is made of' + (DATA.noFigma ? '.' : ' and where Figma and the code differ.'))); return; }
    var TF = TOKENS.typeFamily || {}, f0 = STYLES[0].family || {}, famVar = TF.var || f0.var || '', famName = TF.value || f0.value || (TC && TC.family ? TC.family.split(',')[0].replace(/["']/g, '').trim() : '');
    // By its token, so a theme changes it, with the value it was read with behind it: a token this page does not define (named
    // only where a component uses it) left the page's own typeface there, and its name was said as the system's.
    var famOf = function (st) { var o = st.family || {}, v = o.var || famVar, back = o.value || TF.value || f0.value || (TC && TC.family) || ''; return (v ? 'var(' + v + (back ? ', ' + back : '') + '), ' : TC && TC.family ? TC.family + ', ' : '') + 'system-ui, sans-serif'; };
    var px = function (o) { var v = String(o && (o.at && o.at[0] || o.value) || '');   // the widest, as the sample is drawn
      if (/^clamp\(/.test(v)) v = (v.match(/[\d.]+(?:px|rem)(?=\)$)/) || [''])[0];   // one that grows with the screen: the most it reaches
      return (parseFloat(v) || 0) * (/rem$/.test(v) ? 16 : 1); };
    var sorted = STYLES.slice().sort(function (a, b) { return px(b.size) - px(a.size) || px(b.weight) - px(a.weight); });
    // Only the parts some style sets: a system with no letter spacing has no column of dashes.
    var PARTS = [['Size', 'size', 'font-size'], ['Line height', 'lh', 'line-height'], ['Weight', 'weight', 'font-weight'], ['Letter spacing', 'ls', 'letter-spacing'], ['Case', 'textTransform', 'text-transform']].filter(function (p) { return STYLES.some(function (st) { return st[p[1]]; }); });
    // A part's value at a breakpoint: its token's value in that mode when the token has one per screen (Desktop, Phone),
    // else the value the style was read with (the owner's, 3 December 2026: the sizes as each breakpoint sets them).
    var TOK = {}; ALL_TOKENS.forEach(function (t) { if (t.var) TOK[t.var] = t; });
    var isScreen = function (m) { return TK_SCREEN.indexOf(String(m).toLowerCase()) >= 0; };
    var BPS = [];
    STYLES.forEach(function (st) { PARTS.forEach(function (p) { var t = st[p[1]] && TOK[st[p[1]].var]; if (t && t.modes && t.modes.every(isScreen)) t.modes.forEach(function (m) { if (BPS.indexOf(m) < 0) BPS.push(m); }); }); });
    if (WID.length) BPS = WID.map(function (w) { return w.label; });
    else BPS.sort(function (x, y) { return TK_SCREEN.indexOf(String(y).toLowerCase()) - TK_SCREEN.indexOf(String(x).toLowerCase()); });   // the widest first
    var at = function (o, bp) {
      if (WID.length) { var wi = BPS.indexOf(bp); return { v: o ? String(o.at && wi >= 0 ? o.at[wi] : o.value) : '' }; }
      var t = o && o.var && TOK[o.var], i = t && t.modes ? t.modes.indexOf(bp) : -1;
      return i >= 0 ? { v: String(t.values[i]), alias: t.aliases && t.aliases[i] } : { v: o ? String(o.value) : '' };
    };
    // A bare line height in the code is so many times the letters (1.19), as CSS has it.
    // A size Figma gives as a bare number is in pixels: drawn as one, or CSS drops the size and reads the line height as
    // that many lines (37 → 37 × the font, a row 500px tall). Weight and case have no unit.
    var UNIT = { 'font-size': 1, 'line-height': 1, 'letter-spacing': 1 };
    var cssOf = function (prop, v) { if (TC && prop === 'line-height' && parseFloat(v) < 4) return v; return UNIT[prop] && /^-?[\d.]+$/.test(String(v).trim()) ? String(v).trim() + 'px' : v; };
    // Its slant and its line (italic, underline) as Figma has them, after its parts.
    var styleOf = function (st, bp) { return 'font-family:' + famOf(st) + ';' + PARTS.map(function (p) { var o = st[p[1]]; return o ? p[2] + ':' + cssOf(p[2], at(o, bp).v) + ';' : ''; }).join('') + (st.fontStyle ? 'font-style:' + st.fontStyle.value + ';' : '') + (st.textDecoration ? 'text-decoration-line:' + st.textDecoration.value + ';' : ''); };
    // One column per part, its value from the widest breakpoint to the narrowest, and one line of heads (the owner's,
    // 9 December 2026: a column per part and breakpoint, under two lines of heads, was too wide to read). A row opens
    // its style in full: drawn at each breakpoint, its values at each, and the tokens they come from.
    var SAMPLE = 'The quick brown fox jumps over the lazy dog';
    // A system whose styles name more than one family shows each side by side, the one most styles use first, with how many
    // use it. A style that names none is in the system's own family, counted there.
    var fams = []; STYLES.forEach(function (st) { var n = String((st.family && st.family.value) || famName).split(',')[0].replace(/["']/g, '').trim(); if (!n) return; var f = fams.find(function (x) { return x.name === n; }); if (f) f.n++; else fams.push({ name: n, st: st, n: 1 }); });
    fams.sort(function (a, b) { return b.n - a.n; });
    var fam = fams.length > 1 ? '<div class="cc-ty-fams">' + fams.map(function (f) { return '<div class="cc-ty-family"><span class="cc-ty-aa" style="' + esc('font-family:' + famOf(f.st)) + '" aria-hidden="true">Aa</span><div><p class="cc-ty-fam-name">' + esc(f.name) + '</p><p class="cc-ty-var">' + f.n + ' text style' + (f.n === 1 ? '' : 's') + '</p></div></div>'; }).join('') + '</div>'
      : famName ? '<div class="cc-ty-family"><span class="cc-ty-aa" style="' + esc('font-family:' + famOf(STYLES[0])) + '" aria-hidden="true">Aa</span><div><p class="cc-ty-fam-name">' + esc(famName) + '</p>' + (famVar ? '<p class="cc-ty-var">' + esc(famVar) + '</p>' : '') + '</div></div>' : '';
    var nameOf = function (st) { return st.scale || st.size.figma; };
    var rowsAt = function (bp) {
      return sorted.map(function (st, i) {
        return '<tr class="cc-row-open" tabindex="0" data-ty-row="' + i + '"><td><strong>' + esc(nameOf(st)) + '</strong></td><td class="cc-ty-sample"><div class="cc-ty-room"><span style="' + esc(styleOf(st, bp)) + '">' + SAMPLE + '</span></div></td>'
          + PARTS.map(function (p) { var o = st[p[1]]; return o ? '<td' + (p[1] === 'size' ? ' data-sort-value="' + px(o) + '"' : '') + '>' + spanOf(o) + '</td>' : '<td class="pg-dim">—</td>'; }).join('')
          + '<td class="cc-row-go">' + rowMark() + '</td></tr>';
      }).join('');
    };
    // A part's value from the widest breakpoint to the narrowest, said once when every breakpoint has the same (the
    // owner's, 9 December 2026: no breakpoint to choose, as Tokens has none): 19px → 17px. Each breakpoint's own is in
    // the row's panel.
    var spanOf = function (o) {
      var vs = (BPS.length ? BPS : ['']).map(function (m) { return at(o, m).v; }), wide = vs[0], narrow = vs[vs.length - 1];
      // One that grows with the screen (clamp) reads the same way: the most it reaches, then the least.
      var grows = vs.length && /^clamp\((.+)\)$/.exec(wide), ends = [], deep = 0, from = 0;
      if (grows) { for (var i = 0; i <= grows[1].length; i++) { var ch = grows[1][i]; if (ch === '(') deep++; else if (ch === ')') deep--; else if (!ch || (ch === ',' && !deep)) { ends.push(grows[1].slice(from, i).trim()); from = i + 1; } } if (ends.length === 3 && vs.every(function (v) { return v === wide; })) { wide = ends[2]; narrow = ends[0]; return esc(wide) + '<span class="cc-ty-to"> → </span>' + esc(narrow); } }
      return vs.every(function (v) { return v === wide; }) ? esc(wide) : esc(wide) + '<span class="cc-ty-to"> → </span>' + esc(narrow);
    };
    var bp = BPS[0] || '';   // the sample drawn at the widest breakpoint
    sec.insertAdjacentHTML('beforeend', fam + '<div class="pg-par-card cc-ty-table"><div class="pg-par-scroll"><table class="pg-par-table cc-issues"><thead><tr><th>Style</th><th>Preview</th>' + PARTS.map(function (p) { return '<th>' + esc(p[0]) + '</th>'; }).join('') + '<th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + rowsAt(bp) + '</tbody></table></div></div>');
    // A style's panel: its letters at each breakpoint, its values at each (a part with one value says it once), and each
    // part's token, which opens that token's own panel.
    var tyPanel = function (i, from) {
      var st = sorted[i]; if (!st) return;
      var m = panelShell('cc-ty-panel', 'Text style'); m._key = 'ty:' + nameOf(st);
      if (!m._tyWired) {
        m._tyWired = true;
        m.addEventListener('click', function (e) { var b = e.target.closest('[data-ty-token]'); if (b && window.CC_TK) window.CC_TK.open(b.getAttribute('data-ty-token'), b); });
      }
      var list = BPS.length ? BPS : [''];
      var label = function (m) { return m ? capital(m) : 'Value'; };
      var preview = '<div class="cc-users-grid cc-tk-vgrid">' + list.map(function (m) { return '<div class="cc-users-row"><span class="cc-tk-mode-name">' + esc(label(m)) + '</span><span class="cc-ty-sample"><span style="' + esc(styleOf(st, m)) + '">' + SAMPLE + '</span></span></div>'; }).join('') + '</div>';
      var parts = PARTS.filter(function (p) { return st[p[1]]; });
      // Its values at each breakpoint in the panels' own grid, each part named once above (as a token's users are).
      var values = '<div class="cc-users-grid cc-ty-values" role="table" style="grid-template-columns: repeat(' + (parts.length + 1) + ', minmax(0, 1fr))"><div class="cc-users-head" role="row"><span role="columnheader">' + (BPS.length ? 'Breakpoint' : '') + '</span>' + parts.map(function (p) { return '<span role="columnheader">' + esc(p[0]) + '</span>'; }).join('') + '</div>'
        + list.map(function (m) { return '<div class="cc-users-row" role="row"><span role="rowheader"><span class="cc-tk-mode-name">' + esc(label(m)) + '</span></span>' + parts.map(function (p) { return '<span role="cell">' + esc(at(st[p[1]], m).v) + '</span>'; }).join('') + '</div>'; }).join('') + '</div>';
      // Each part's token by its name in the code, a button when the Tokens page has it, with what it points at.
      var tokens = '<div class="cc-users-grid cc-tk-vgrid">' + parts.map(function (p) {
        var o = st[p[1]], t = o.var && TOK[o.var], nm = o.var && window.CC_TK ? window.CC_TK.name(o.var) : o.var;
        var said = !o.var ? '<span class="pg-dim">' + esc(o.value) + ', no token</span>'
          : (t ? '<button type="button" class="cc-btn cc-btn--s cc-btn--table" data-ty-token="' + esc(o.var) + '">' + esc(nm) + '</button>' : '<code class="cc-name">' + esc(nm) + '</code>');
        var al = []; (t && t.aliases || []).forEach(function (x) { if (x && al.indexOf(x) < 0) al.push(x); });
        return '<div class="cc-users-row"><span class="cc-tk-mode-name">' + esc(p[0]) + '</span><span class="cc-il-codes">' + said + (al.length ? '<span class="cc-ty-var">→ ' + esc(al.join(' · ')) + '</span>' : '') + '</span></div>';
      }).join('') + '</div>';
      var body = panelCard('Preview', preview, { bare: true })
        + panelCard(BPS.length ? 'Values by breakpoint' : 'Values', values)
        + panelCard('Tokens', tokens, { bare: true });
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: trailHere(from), title: nameOf(st), sub: famName ? [st.family && st.family.value ? st.family.value.split(',')[0].replace(/["']/g, '').trim() : famName, st.weight ? at(st.weight, bp).v : '', st.fontStyle && st.fontStyle.value, st.textDecoration && st.textDecoration.value].filter(Boolean).join(' · ') : '', body: body });
      panelShow(m, from);
    };
    sec.addEventListener('click', function (e) {
      if (e.target.closest('a, button, input, select, textarea') || String(window.getSelection && window.getSelection()).length) return;
      var tr = e.target.closest('tr[data-ty-row]'); if (tr) tyPanel(+tr.getAttribute('data-ty-row'), tr);
    });
    sec.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-ty-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); tyPanel(+tr.getAttribute('data-ty-row'), tr); } });
    sec._openKey = function (key) { if (key.indexOf('ty:') !== 0) return false; var i = sorted.findIndex(function (st) { return 'ty:' + nameOf(st) === key; }); if (i >= 0) tyPanel(i, null); return i >= 0; };
    // The family's name as the theme in use sets it (the owner's, 3 December 2026: Classic and Retro have their own), read
    // from the letters drawn, again whenever the theme or mode changes.
    var famNow = function () { sec.querySelectorAll('.cc-ty-family').forEach(function (b) { var aa = b.querySelector('.cc-ty-aa'), nm = b.querySelector('.cc-ty-fam-name'); if (!aa || !nm) return; var f = String(getComputedStyle(aa).fontFamily).split(',')[0].replace(/["']/g, '').trim(); if (f && !/^(system-ui|sans-serif)$/i.test(f)) nm.textContent = f; }); };
    var famRun = lazyDraw(sec, famNow); DRAWERS.push(famRun); famRun();
  };
  if (ALL_TOKENS.length) {
    hr(); foundationLink('tokens'); navCount('tokens', ALL_TOKENS.length);
    var tk = section('tokens', 'Foundations', 'Tokens', null);
    // Only the collections Figma has: a token whose collection the capture did not keep is in none (All collections lists it).
    var tkCollOf = function (t) { return t.collection || ''; };
    // Each token's modes and values: Figma's own when the page has them (breakpoints from the smallest screen up), else
    // read where they are drawn (a colour in each colour mode, any other at each breakpoint).
    var tkRows = (function () {
      var cm = colourModes(), sm = sizeModes(), one = [{ label: 'Value', set: function (el) { return el; } }];
      if (!cm.length) cm = one; if (!sm.length) sm = one;
      var probe = document.createElement('div'); tk.appendChild(probe);
      var rows = ALL_TOKENS.map(function (t) {
        var labels, values;
        if (t.modes) {
          var idx = t.modes.map(function (m, i) { return i; });
          if (t.modes.every(function (m) { return TK_SCREEN.indexOf(String(m).toLowerCase()) >= 0; })) idx.sort(function (x, y) { return TK_SCREEN.indexOf(String(t.modes[x]).toLowerCase()) - TK_SCREEN.indexOf(String(t.modes[y]).toLowerCase()); });
          labels = idx.map(function (i) { return t.modes[i]; }); values = idx.map(function (i) { return t.values[i]; });
          var aliases = t.aliases ? idx.map(function (i) { return t.aliases[i]; }) : null;
          if (labels.length === 1 && /^Mode \d+$/i.test(String(labels[0]))) labels = ['Value'];   // Figma's default name for a collection's only mode: its value, plainly
        } else {
          var modes = t.type === 'colour' ? cm : sm;
          labels = modes.map(function (m) { return m.label; });
          values = modes.map(function (m) { return t.type === 'colour' ? hexOf(backgroundIn(probe, m, t.var)) : (sizedValue(probe, m.set, t.var) || t.value || ''); });
        }
        // A system with only code (the owner's, 1 December 2026): its collections are what switches together, as the export
        // writes them (a token whose value changes under the code's colour switch is that switch's, one that changes with
        // the screen is the sizes', one that never changes is Base, its one value said once), and its groups are the
        // token's own keys, as the standard writes a token (--color-surface-primary: color › surface › primary).
        var coll = tkCollOf(t), path = String(t.figma).split('/');
        if (!t.modes && !(DATA.allVars || []).length) {
          var AX = DATA.modes || [], same = values.every(function (v) { return String(v) === String(values[0]); });
          if (labels.length < 2 || same) { coll = 'Base'; labels = ['Value']; values = [values[0]]; }
          else { var ax = AX.filter(function (a) { return t.type === 'colour' ? a.colour : !a.colour; })[0]; coll = (ax && ax.label) || (t.type === 'colour' ? 'Theme' : 'Breakpoint'); }
          path = String(t.var || t.figma).replace(/^--/, '').split('-').filter(Boolean);
        }
        return { t: t, coll: coll, path: path, labels: labels, values: values, aliases: (t.modes && aliases) || null };
      });
      probe.remove(); return rows;
    })();
    // A component's own tokens (emptyState/icon/positive), which the list leaves to the component's page: found too, so
    // a pill in a Playground opens their panel as any token's (the owner's, 1 December 2026). Read once, when first asked.
    // tkByVar: every row by its code's variable, made with them, so naming or opening one never scans the list.
    var tkOwnRows = null, tkAllRows = null, tkByVar = null, tkAll = function () {
      if (!tkOwnRows) {
        tkOwnRows = [];
        var cm = colourModes(), sm = sizeModes(), one = [{ label: 'Value', set: function (el) { return el; } }], probe = document.createElement('div'), seen = {};
        if (!cm.length) cm = one; if (!sm.length) sm = one;
        tkRows.forEach(function (r) { seen[r.t.var] = 1; });
        tk.appendChild(probe);
        COMPONENTS.forEach(function (c) { ['colors', 'sizes'].forEach(function (k) { ((c.ownTokens && c.ownTokens[k]) || []).forEach(function (o) {
          if (!o || !o.var || seen[o.var]) return; seen[o.var] = 1;
          var colour = k === 'colors', modes = colour ? cm : sm, t = { var: o.var, figma: o.figma || o.var.replace(/^--/, ''), type: colour ? 'colour' : 'size', description: o.description, value: o.value };
          var values = modes.map(function (m) { return colour ? hexOf(backgroundIn(probe, m, o.var)) : (sizedValue(probe, m.set, o.var) || o.value || ''); });
          var labels = modes.map(function (m) { return m.label; });
          if (values.every(function (v) { return String(v) === String(values[0]); })) { labels = ['Value']; values = [values[0]]; }
          var own = String(t.figma).split('/'); if (own.length > 1 && own[0] === c.name) own.shift(); tkOwnRows.push({ t: t, coll: c.name, path: own, labels: labels, values: values, aliases: null });
        }); }); });
        probe.remove();
        tkAllRows = tkRows.concat(tkOwnRows); tkByVar = {};
        // A variable's own token first, the one whose name it is (primitives/neutral000 for --primitives-neutral000), then any
        // other row that shows it (an alias row resolved to it), so a panel titled by its variable names the right token
        // (21 December 2026: neutral000's Edit value was titled as a button's border colour).
        var ownVar = function (x) { return String(x.t.var || '').toLowerCase().replace(/[^a-z0-9]/g, '') === ('--' + String(x.t.figma || x.t.name || '')).toLowerCase().replace(/[^a-z0-9]/g, ''); };
        tkAllRows.forEach(function (x) { if (x.t.var && !tkByVar[x.t.var] && ownVar(x)) tkByVar[x.t.var] = x; });
        tkAllRows.forEach(function (x) { if (x.t.var && !tkByVar[x.t.var]) tkByVar[x.t.var] = x; });
      }
      return tkAllRows;
    };
    var tkOfVar = function (v) { tkAll(); return Object.prototype.hasOwnProperty.call(tkByVar, v) ? tkByVar[v] : null; };
    // A token the Playground names by its code's variable, found here: its exported name, and its panel (CC_TK).
    window.CC_TK = { main: function () { var h = bkMain(bkEvery.filter(isPrim)).hero; return h && h.var || null; }, go: function () { return TK_GO; }, has: function (v) { return !!tkOfVar(v); }, name: function (v) { var r = tkOfVar(v); return r && typeof tkExportName === 'function' ? tkExportName(r) : v; }, open: function (v, from) { var r = tkOfVar(v); if (!r) return false; openTokenPanel(r.t.figma, from); return true; } };
    var TK_COLLS = []; tkRows.forEach(function (r) { if (r.coll && TK_COLLS.indexOf(r.coll) < 0) TK_COLLS.push(r.coll); });
    // A collection's columns: the modes its tokens have (one with a single value shows it under each).
    // A collection's columns: its modes by name, one mode named too (fr-FR); "Value" only for tokens with no mode at all.
    var tkModesOf = function (rows) { var m = rows.reduce(function (m, r) { return r.labels.length > m.length ? r.labels : m; }, []); return m.length ? m : ['Value']; };
    // What kind of token it is, as Figma marks it: a colour, a number, a string, a boolean, a timing or an easing.
    var tkKind = function (r) {
      var first = r.values.filter(function (x) { return x != null && x !== ''; })[0], v = String(first == null ? '' : first).trim(), n = String(r.t.figma || '');   // a token only other modes set is still of its kind
      if (/^(true|false)$/i.test(v)) return 'boolean';
      if (/^(#[0-9a-f]{3,8}|rgba?\(.+\))$/i.test(v)) return 'colour';
      if (/easing|timing-?function|timming-?function|bezier/i.test(n) || /cubic-bezier|^\[object/i.test(v)) return 'easing';
      if (/duration|delay/i.test(n) || /^[\d.]+m?s$/.test(v)) return 'timing';
      return /^-?[\d.]+(px|%|rem|em)?$/.test(v) ? 'number' : 'text';
    };
    var tkIcon = function (body) { return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>'; };
    var TK_MARK = {
      number: tkIcon('<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M7 5.2 6.2 10.8M9.8 5.2 9 10.8M5.2 7h5.8M4.9 9h5.8"/>'),
      text: tkIcon('<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M5.5 5.5h5M8 5.5v5.2M7 10.7h2"/>'),
      boolean: tkIcon('<rect x="1.5" y="4.5" width="13" height="7" rx="3.5"/><circle cx="5" cy="8" r="1.8"/>'),
      timing: tkIcon('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2.2 1.4"/>'),
      easing: tkIcon('<path d="M3 13c4.5 0 4-10 10-10"/>')
    };
    var TK_PALETTE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5a5.5 5.5 0 0 0 0 11c.8 0 1.2-.6 1.2-1.2 0-.7-.5-1-.5-1.6 0-.6.5-1.1 1.1-1.1h1.3a2.9 2.9 0 0 0 2.9-2.9C14 4.7 11.3 2.5 8 2.5Z"/><circle cx="5.2" cy="7.6" r=".6"/><circle cx="6.8" cy="5.2" r=".6"/><circle cx="9.6" cy="5.2" r=".6"/></svg>';
    // A token's kind as its mark, for a page that draws tokens elsewhere (Dependencies): the very mark the Tokens table shows.
    window.CC_TK.mark = function (name) { var r = tkAll().find(function (x) { return x.t.figma === name; }) || tkOfVar(name); if (!r) return ''; var k = tkKind(r); return k === 'colour' ? TK_PALETTE : TK_MARK[k] || ''; };
    // The Status table's own arrow (it opens what it points at).
    var TK_GO = '<svg class="cc-link-go" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 11 5M6 5h5v5"/></svg>';
    // A token's details in a panel from the right, as the Status table opens a component: what it is, its code name, its
    // values in each mode, and the components that use it. Simple, one screen.
    var openTokenPanel = function (name, from) {
      var r = tkAll().find(function (x) { return x.t.figma === name; }); if (!r) return;
      openTokenPanel._name = name;
      var m = document.getElementById('cc-tk-panel');
      // Its own address (panel=tk:<its Figma name>), as every panel has, written as it opens and taken off as it closes.
      var key = 'tk:' + name;
      if (!m) {
        m = document.createElement('div'); m.id = 'cc-tk-panel'; m.className = 'cc-comp-panel cc-comp-panel--narrow'; m.hidden = true;
        m.innerHTML = '<div class="cc-comp-panel-scrim" data-panel-close></div><div class="cc-comp-panel-box" role="dialog" aria-modal="true" aria-label="Token details" tabindex="-1">' + panelBack() + '<div class="cc-tk-detail"></div></div>';
        (document.querySelector('.cc-layout') || document.body).appendChild(m);
        var shut = function () { if (m._key && new URLSearchParams(location.hash.split('?')[1] || '').get('panel') === m._key) setHashQuery({ panel: null }); m._open = false; m.classList.remove('is-open'); document.documentElement.classList.remove('cc-panel-open'); setTimeout(function () { if (!m._open) m.hidden = true; }, 200); if (m._from && document.contains(m._from)) m._from.focus({ preventScroll: true }); };   // back where it was opened from, the list left where it was scrolled (the owner's, 6 December 2026)
        m.addEventListener('click', function (e) {
          var cp = e.target.closest('.cc-tk-copy'); if (cp) { copyText(cp.getAttribute('data-copy-text'), cp, null); return; }
          var wi = e.target.closest('.cc-tk-whatif'); if (wi) { if (tkMapHost && tkMapHost.whatIf) tkMapHost.whatIf(openTokenPanel._name, wi); return; }
          // A component's whole row opens it, as a Status row does.
          var alias = e.target.closest('.cc-tk-detail [data-alias]'); if (alias) { openTokenPanel(alias.getAttribute('data-alias'), m._from); return; }
          var onMap = e.target.closest('[data-tk-map]'); if (onMap) { var to = onMap.getAttribute('data-tk-map'); shut(); if (location.hash.indexOf('#tokens') !== 0) location.hash = '#tokens'; tkMapHost.show('t:' + to); window.scrollTo(0, 0); return; }
          // A component that uses the token opens its page, and the panel closes behind it.
          if (e.target.closest('.cc-tk-users a.cc-uses-link')) { shut(); return; }
          if (e.target.closest('[data-panel-close]') || e.target.closest('.cc-tk-detail a[href^="#c-"]')) shut();
        });
        m.addEventListener('keydown', function (e) { if (e.key === 'Escape' && e.isTrusted) { e.stopPropagation(); shut(); } });
      }
      var u = usesOf(r.t.var, r.t.figma), comps = [];
      (u.direct || []).forEach(function (n) { if (comps.indexOf(n) < 0) comps.push(n); });
      (u.via || []).forEach(function (x) { if (comps.indexOf(x.name) < 0) comps.push(x.name); });
      comps.sort();
      var row = function (k, v) { return v ? '<div><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>' : ''; };
      // Its values as the main table shows them, each mode a column there and so a card of its own here, by the mode's
      // name (the owner's rule, 29 November 2026): the main table's cell without its cell.
      // Its values in one card, side by side, each mode's name over its value (the owner's, 1 December 2026: a card a
      // mode read as a long list); one value alone is said under the card's name.
      // Edit value: the value tried on every component it changes, in a panel of its own (the map's, whatIf), with the
      // page's edit mark, as everywhere a value is edited (the owner's, 8 December 2026).
      var tryIt = tkMapHost && tkMapHost.canTry && tkMapHost.canTry(name) ? '<p class="cc-tk-try"><button type="button" class="cc-btn cc-btn--s cc-tk-whatif" aria-haspopup="dialog">' + EDIT_SVG + 'Edit value</button></p>' : '';
      var vals = r.labels.length > 1
        ? panelCard('Values', '<div class="cc-users-grid cc-tk-vgrid">' + r.labels.map(function (l, i) { return '<div class="cc-users-row"><span class="cc-tk-mode-name">' + esc(l) + '</span><div class="cc-tk-vals">' + tkCell(r, l, i).replace(/^<td[^>]*>/, '').replace(/<\/td>$/, '') + '</div></div>'; }).join('') + '</div>', { see: tryIt })
        : r.labels.map(function (l, i) { return panelCard('Value', '<div class="cc-tk-vals">' + tkCell(r, l, i).replace(/^<td[^>]*>/, '').replace(/<\/td>$/, '') + '</div>', { see: i ? '' : tryIt }); }).join('');
      // What it points at and what points at it, each name opening its own panel, and the map on it (the owner's,
      // 6 December 2026): the map's first step either way, in the panel.
      var pointsAt = [], aliasedBy = [];
      (r.t.aliases || []).forEach(function (a) { if (a && pointsAt.indexOf(a) < 0) pointsAt.push(a); });
      ALL_TOKENS.forEach(function (t) { if (t.figma && t.figma !== r.t.figma && (t.aliases || []).some(function (a) { return a === r.t.figma || (r.t.var && a === r.t.var); }) && aliasedBy.indexOf(t.figma) < 0) aliasedBy.push(t.figma); });
      // Its links in the map's own order and words, a card for each column (the owner's, 6 December 2026): what it points
      // at, the alias tokens that point at it however far, the components and the products that reach takes in.
      var R = tkMapHost && tkMapHost.reach ? tkMapHost.reach(r.t.figma) : null, mapGo = tkMapHost && tkMapHost.draw ? (pointsAt.length || aliasedBy.length || !tkMapHost.linked || tkMapHost.linked(r.t.figma || r.t.var) ? '<p class="cc-tk-deps-go"><button type="button" class="cc-btn cc-btn--s" data-tk-map="' + esc(r.t.figma) + '"><svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + VIEW_MARK.map + '</svg>Open in the map</button></p>' : '') : '';   // no button when the map would show it alone
      var aliasesAll = R ? R.aliases : aliasedBy, compsAll = R ? R.components : comps;
      // Every token named as the table names it, the exported name, never Figma's path beside it (the owner's, 6 December 2026).
      var codeOf = function (f) { return tkExportOfPath(f); };
      var depCard = panelCard('Points at', pointsAt.length ? namePills(pointsAt, 'data-alias', codeOf) : '<p><span class="pg-dim">Nothing</span></p>')
        + panelCard({ html: 'Alias tokens ' + countHTML(aliasesAll.length) }, aliasesAll.length ? namePills(aliasesAll, 'data-alias', codeOf) : '<p><span class="pg-dim">None</span></p>')
        + panelCard({ html: 'Affected components ' + countHTML(compsAll.length) }, compsAll.length ? usersTable(compsAll) : '<p><span class="pg-dim">None</span></p>', { bare: true })   // None, as the other cards say it (the owner's, 6 December 2026)
        + (R && R.hasProducts ? panelCard({ html: 'Affected products ' + countHTML(R.products.length) }, R.products.length ? '<div class="cc-users-grid cc-tk-products" role="list"><div class="cc-users-head" aria-hidden="true"><span>Product</span><span>Places</span></div>' + R.products.map(function (x) { return '<div class="cc-users-row" role="listitem"><span>' + esc(x.name) + '</span><span>' + countHTML(x.places) + '</span></div>'; }).join('') + '</div>' : '<p><span class="pg-dim">None</span></p>', { bare: true }) : '')
        + mapGo;
      var det = m.querySelector('.cc-tk-detail');
      det.innerHTML = sidePanelPage({ crumbs: trailHere(from).concat([r.coll || 'Tokens']).concat(r.path.slice(0, -1)), title: tkExportName(r), sub: TK_HAS_FIGMA ? r.t.figma : '', body:   /* named as the table names it, the exported name, Figma's path under it (the owner's, 1 December 2026) */
        // What it is, a label over each value: what it styles, its name in the code, what it is for.
        // Its facts side by side, each name over its value, as its values are (the owner's, 1 December 2026); what it is
        // for a section of its own, only when it is written.
        // Its type, then its name in the code only where that differs from the exported name the title already says
        // (the owner's, 1 December 2026: the same name said three times read as different things).
        panelCard('Type', '<p><code>' + esc(tkDtcgType(r)) + '</code>' + (/^(string|boolean)$/.test(tkDtcgType(r)) ? ' <span class="pg-dim">· no DTCG type, exported as it is</span>' : '') + '</p>') +
        panelCard('In the code', !r.t.var ? '<p><span class="pg-missing">Not in the code</span></p>' : r.t.var !== tkExportName(r) ? '<p class="cc-tk-code-line"><code>' + esc(r.t.var) + '</code><button type="button" class="cc-btn cc-btn--s cc-tk-copy" data-copy-text="' + esc(r.t.var) + '">Copy</button></p>' : '') +
        panelCard('What it is for', r.t.description ? '<p>' + esc(r.t.description) + '</p>' : '') +
        // What the team decided about it, here and not on its row of the list (the owner's, 14 December 2026): each
        // decision that names it in plain words, with a button that opens its card (DEC_MARK.panel).
        panelCard('Decisions', DEC_MARK.panel(DEC_MARK.forToken(r.t))) +
        vals +
        depCard });
      m._from = from || null; m.hidden = false; m._open = true; panelLock();
      Array.prototype.forEach.call(document.querySelectorAll('.cc-comp-panel'), function (p) { p.classList.toggle('is-top', p === m); });   // over the panel it was opened from (a text style's), as panelShow sets it
      m._key = key; setHashQuery({ panel: key });
      var td = m.querySelector('.cc-tk-detail'); if (td) td.scrollTop = 0;
      m.classList.remove('cc-panel-scrolled');
      panelBackTo(m);
      panelHeads(m);   // its tables' heads stuck under the panel's head as it scrolls
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (m._open) m.classList.add('is-open'); }); });
      m.querySelector('.cc-comp-panel-box').focus({ preventScroll: true });
    };
    var state = { coll: '', group: '', kind: '', q: '', mod: null, view: '', list: 'tokens' };   // mod: null until the page opens on its biggest modifier · view: '' the table, 'map' the map · list: what the map's first column lists, tokens or components
    // From the address: #tokens?collection=Theme&group=advanced/button&show=colour&q=gap.
    (function () { var i = location.hash.indexOf('?'); if (location.hash.indexOf('#tokens') !== 0 || i < 0) return; var q = new URLSearchParams(location.hash.slice(i + 1)); state.coll = q.get('collection') || ''; if (q.get('modifier')) state.mod = q.get('modifier'); state.group = q.get('group') || ''; state.kind = q.get('show') || ''; state.q = q.get('q') || ''; state.view = q.get('view') === 'map' ? 'map' : ''; state.list = q.get('list') === 'components' ? 'components' : 'tokens'; state.sort = q.get('sort') === 'az' ? 'az' : ''; state.mapAt = q.get('token') ? 't:' + q.get('token') : q.get('component') ? 'c:' + q.get('component') : null; })();   // the map's pick, kept until the map is in
    var tkLink = function () {
      if (location.hash.indexOf('#tokens') !== 0) return;
      var q = [state.view === 'map' ? 'view=map' : 'view=table']; if (state.view === 'map') { var mk = tkMapHost && tkMapHost.key ? tkMapHost.key() : state.mapAt ? (state.mapAt[0] === 't' ? 'token=' + encodeURIComponent(state.mapAt.slice(2)).replace(/%2F/g, '/') : 'component=' + encodeURIComponent(state.mapAt.slice(2))) : ''; if (mk) q.push(mk); if (state.list === 'components') q.push('list=components'); if (state.sort) q.push('sort=' + state.sort); }
      if (state.mod) q.push('modifier=' + encodeURIComponent(state.mod)); if (state.group) q.push('group=' + encodeURIComponent(state.group)); if (state.kind) q.push('show=' + encodeURIComponent(state.kind)); if (state.q) q.push('q=' + encodeURIComponent(state.q));
      var pk = new URLSearchParams(location.hash.split('?')[1] || '').get('panel'); if (pk) q.push('panel=' + encodeURIComponent(pk).replace(/%2F/g, '/').replace(/%3A/g, ':'));   // an open panel's address stays
      var h = '#tokens' + (q.length ? '?' + q.join('&') : ''); if (h !== location.hash) history.replaceState(null, '', h);
    };
    var box = document.createElement('div'); box.className = 'cc-tk';
    box.innerHTML = '<div class="cc-tk-main"><div class="cc-todo-head"><p class="pg-par-sum cc-tk-filter"></p></div><div class="cc-tk-tables"></div><div class="cc-tk-map" hidden></div></div>';   // the table or the map, under one filters line
    tk.appendChild(box);   // the filter chips over the table; the foundations have their own pages
    var tables = box.querySelector('.cc-tk-tables'), mapBox = box.querySelector('.cc-tk-map');
    // The map's place, filled by 12-dependencies.js (draw, pick, key): it draws in mapBox while the page shows it, and its
    // choice goes in the page's address beside the view.
    tkMapHost = { box: mapBox, shown: function () { return !tk.hidden && !mapBox.hidden; }, link: function () { tkLink(); }, show: function (id) { state.view = 'map'; if (tkMapHost.pick) tkMapHost.pick(id); draw(); }, draw: null, pick: null, key: null, counts: null, list: function () { return state.list; }, sort: function () { return state.sort === 'az' ? 'az' : 'impact'; }, setList: function (v) { state.list = v; draw(); }, ready: function () { if (state.mapAt) { tkMapHost.pick(state.mapAt); state.mapAt = null; } if (!tk.hidden) draw(); } };   // the map's part runs after this page drew: once it is in, the line gains the switch and the map its pick from the address
    // A token in the pill the token panel shows an alias in (its swatch, or its type's mark, and its exported name), for
    // a list of tokens drawn elsewhere (the token editor's What changes); data-alias opens its panel.
    tkMapHost.pill = function (name) {
      var r = tkAll().find(function (x) { return x.t.figma === name; }); if (!r) return '<code>' + esc(name) + '</code>';
      var v = (r.t.var && getComputedStyle(document.documentElement).getPropertyValue(r.t.var).trim()) || String(r.values[0] == null ? '' : r.values[0]), c = tkKind(r) === 'colour' || CSS.supports('color', v) && /^(#|rgb|hsl|color\()/i.test(v);
      var sw = c ? '<span class="cc-token-swatch" style="background:' + esc(v) + '"></span>' : '<span class="cc-tk-mark" aria-hidden="true">' + (TK_MARK[tkKind(r)] || '') + '</span>';
      return '<button type="button" class="cc-btn cc-btn--s cc-tk-alias" data-alias="' + esc(name) + '" title="' + esc(name + (v ? '\n' + v : '')) + '">' + sw + '<span class="cc-link-words cc-trunc-start"><bdi>' + esc(tkExportOfPath(name)) + '</bdi></span>' + TK_GO + '</button>';
    };
    var matches = function (r, ignore) {
      if (ignore !== 'mod' && state.mod && state.mod !== 'all' && (tkModOf(r) || 'none') !== state.mod) return false;
      if (ignore !== 'group' && state.group && (r.path.slice(0, -1).join('/') + '/').indexOf(state.group + '/') !== 0) return false;
      if (ignore !== 'kind' && state.kind && tkDtcgType(r) !== state.kind) return false;
      if (state.q && !findsIn(r.t.figma + ' ' + (r.t.var || '') + ' ' + tkExportName(r), state.q)) return false;   // its code name or its Figma name alike
      return true;
    };
    // The tables of a list of tokens: one a collection, its modes as columns, its tokens under a row naming their group
    // (spacing / gap). The Tokens page and every foundation page show them so.
    // Figma's own order: its groups in the order Figma lists them (where each first appears), level by level, and the
    // tokens in each as Figma lists them (neutral1000 to neutral000 stays so). Never alphabetical.
    // How tall the modes' row is, so a group's row sticks right under it.
    var tkHeadRoom = function (root) {
      var set = function () { Array.prototype.forEach.call(root.querySelectorAll('.cc-tk-table'), function (t) { var h = t.querySelector('thead tr'); if (h && h.offsetHeight) t.style.setProperty('--tk-colhead-h', stuckH(h) + 'px'); }); };
      set(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
    };
    var tkFigmaOrder = function (paths) {
      var first = {};
      paths.forEach(function (p, n) { for (var d = 1; d <= p.length; d++) { var k = p.slice(0, d).join('/'); if (!(k in first)) first[k] = n; } });
      var key = function (p) { var k = []; for (var d = 1; d <= p.length; d++) k.push(first[p.slice(0, d).join('/')]); return k; };
      return function (a, b) { var x = key(a), y = key(b); for (var i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; };
    };
    // A token's value for the brand chosen in the page's switch, in a mode (Light, Phone…): read where the brand's values
    // apply, on a probe carrying that mode. With the system's own values (no brand), Figma's stand.
    var tkProbes = {};   // one probe for each mode, its computed style read for every token (one style pass a mode)
    // One value cell, as the main table and a token's details both draw it: its value in the chosen theme (Figma's own
    // where it has none), a colour's swatch, and a token that points at another shows it, as Figma does (its name in a
    // pill, its value as its title).
    var tkCell = function (r, label, at, attrs) {
      var v = tkBrandValue(r, label) || r.values[at], al = r.aliases && r.aliases[at];
      v = v == null ? '' : String(v);
      var sw = /^(#[0-9a-f]{3,8}|rgba?\(.+\))$/i.test(v) ? '<span class="cc-token-swatch" style="background:' + esc(v) + '"></span>' : '';
      if (al) return '<td class="cc-token-value"' + (attrs || '') + '><button type="button" class="cc-btn cc-btn--s cc-tk-alias" data-alias="' + esc(al) + '" title="' + esc(al + (v ? '\n' + v : '')) + '">' + (sw || '<span class="cc-tk-mark" aria-hidden="true">' + (TK_MARK[tkKind(r)] || '') + '</span>') + '<span class="cc-link-words cc-trunc-start"><bdi>' + esc(tkExportOfPath(al)) + '</bdi></span>' + TK_GO + '</button></td>';   /* the token it points at, by its exported name (the owner's, 1 December 2026) */
      return '<td class="cc-token-value"' + (attrs || '') + '>' + (sw ? sw + ' ' : '') + esc(v) + '</td>';
    };
    // Whether the page is in a theme: one of the system's, or one a person saved in this browser (36-theme-editor.js).
    var tkThemed = function () { var h = document.documentElement; return h.hasAttribute('data-brand') || h.hasAttribute('data-ts-theme'); };
    var tkBrandValue = function (r, label) {
      if (!r.t.var || !tkThemed()) return null;
      var pr = tkProbe(label);
      var raw = pr.cs.getPropertyValue(r.t.var).trim(); if (!raw) return null;
      return tkRead(pr, raw, /^(#[0-9a-f]{3,8}|rgba?\()/i.test(String((r.values || [])[0] || '')));
    };
    var tkProbe = function (label) {
      var pr = tkProbes[label];
      if (!pr) {
        var el = document.createElement('span'); el.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
        AXES.forEach(function (a) { if (!a.attr || a.classes) return; var v = (a.values || []).filter(function (x) { return String(x.label).toLowerCase() === String(label).toLowerCase(); })[0]; if (v && v.value) el.setAttribute(a.attr, v.value); });
        tk.appendChild(el); pr = tkProbes[label] = { el: el, cs: getComputedStyle(el) };
      }
      return pr;
    };
    // A variable's value as the browser has it, said as the table says it: a colour as hex, its opacity with it.
    var tkRead = function (pr, raw, colour) {
      if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw.toLowerCase();
      if (/^rgba?\(/i.test(raw)) return hexOf(raw);
      if (colour) { pr.el.style.color = raw; var c = getComputedStyle(pr.el).color; pr.el.style.color = ''; return hexOf(c); }   // a colour written otherwise (color-mix…): the browser's reading
      return raw;
    };
    // A token named as the export writes it (token-exports.mjs: -- and its path, each part lower case, joined by -), so the
    // table shows what is exported (the owner's, 1 December 2026); a token only the code has keeps the code's own name.
    var TK_HAS_FIGMA = !!(DATA.allVars || []).length;
    // The Tokens page in the standard's own words (DTCG 2025.10, the owner's choice, 1 December 2026): one table, and
    // above it three filters, Group (the levels of a token's name), Type ($type) and Modifier (what its values vary by,
    // each of its contexts a column). A modifier is a collection of more than one mode, named as the export switches it
    // (data-theme: theme); a collection of one value has none.
    var tkSlug = function (c) { return String(c || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); };
    // A token's $type as the DTCG export writes it (token-exports.mjs fromVariables, the same rule in the page's
    // words): from its value, never a guess from its name's group. A word or a yes or no has no DTCG type, said so.
    var tkDtcgType = function (r) {
      var raw = (r.values || [])[0], v = String(raw == null ? '' : raw).trim(), n = String(r.t.figma).toLowerCase(), type = r.t.type;
      if (raw === true || raw === false || /^(true|false)$/i.test(v)) return 'boolean';
      if (type === 'colour' || /^(#[0-9a-f]{3,8}|rgba?\(.+\)|transparent)$/i.test(v)) return 'color';
      if (/cubic-bezier\(/i.test(v)) return 'cubicBezier';
      if (/^-?[\d.]+m?s$/i.test(v) || (type === 'motion' && /duration|delay/.test(n) && /^-?[\d.]+$/.test(v))) return 'duration';
      if (/^-?[\d.]+(px|rem)?$/i.test(v) || typeof raw === 'number') {
        if (type === 'typography' && /weight/.test(n)) return 'fontWeight';
        if (/px|rem/i.test(v) || ['spacing', 'radius', 'border', 'size', 'shadow'].indexOf(type) >= 0 || (type === 'typography' && !/line-?height|weight/.test(n))) return 'dimension';
        return 'number';
      }
      if (/family|^font$|\/font$/.test(n)) return 'fontFamily';
      return 'string';
    };
    var tkModOf = function (r) { return r.labels.length > 1 ? tkSlug(r.coll) || 'mode' : ''; };
    // A path (an alias's, base/radius/cardTile) named as the export names it: --base-radius-card-tile. A system with
    // only code keeps the name as it is.
    // A token the code has goes by the code's own name (--base-radius-shelfItem when the code writes it so), never a
    // name the export would make that the code does not use (the owner's, 15 December 2026).
    var tkExportOfPath = function (p) { if (!(DATA.allVars || []).length) return String(p); var own = tkAll().find(function (x) { return x.t.figma === p; }); if (own && tkOwnVar(own)) return own.t.var; return '--' + String(p).split('/').map(function (x) { return String(x).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-'); };
    // A token's own variable in the code: one that says its Figma path in the code's own case and joins, never another
    // token's the code uses for it (--base-accentHue-color for base/login/background/color).
    var tkWords = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); };
    var tkOwnVar = function (r) { return /^--/.test(r.t.var || '') && tkWords(r.t.var) === tkWords(r.t.figma); };
    var tkExportName = function (r) {
      if (!TK_HAS_FIGMA || tkOwnVar(r)) return r.t.var || r.t.figma;
      return '--' + String(r.t.figma).split('/').map(function (p) { return String(p).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-');
    };
    // The modes chosen in the page's own menu, however few (the owner's, 28 December 2026: a mode is chosen, so the table is
    // in it), and any others there are too many of for a table: one column with the values of the mode the page is in, and
    // one that says whether the others differ. A choice the page does not have (a breakpoint, a density) keeps a column
    // for each. A token's panel lists them all.
    var TK_MODES_MAX = 4;
    var tkShort = function (ctx) {
      if (ctx.length < 2) return null;
      var lower = function (x) { return String(x).toLowerCase(); }, has = function (l) { return ctx.filter(function (c) { return lower(c) === lower(l); })[0]; };
      var axis = AXES.filter(function (a) { return (a.values || []).filter(function (v) { return has(v.label); }).length > 1; })[0];
      if (ctx.length <= TK_MODES_MAX && !(axis && axis.colour)) return null;
      var now = axis && SGModes.effective(axis, document.documentElement), v = axis && axis.values.filter(function (x) { return x.value === now; })[0];
      // By the team's own word for them where it is one that can be counted (themes, modes, brands).
      var what = axis && (!axis.colour || /^(theme|mode|brand|scheme|palette|skin|appearance)s?$/i.test(axis.label)) ? lower(axis.label) : axis && axis.kind === 'themes' ? 'theme' : 'mode';
      if (ctx.length === 2) return { now: (v && has(v.label)) || ctx[0], others: 'Other ' + what.replace(/s$/, '') };
      return { now: (v && has(v.label)) || ctx[0], others: 'Other ' + (/s$/.test(what) ? what : what + 's') };
    };
    // What a token is in one of its modes, by its place among them: its value, else the token it points at, else nothing.
    var tkSet = function (r, i) { var v = tkBrandValue(r, r.labels[i]) || r.values[i]; return String(v == null || v === '' ? (r.aliases || [])[i] || '' : v).toLowerCase(); };
    var tkOthers = function (r, now, attrs) {
      attrs = attrs || ''; if (r.labels.length < 2) return '<td' + attrs + '></td>';
      var at = r.labels.indexOf(now), all = r.labels.map(function (l, i) { return tkSet(r, i); }), set = all.filter(Boolean).length;
      var two = all.length === 2;   // one other: no number to say
      if (at < 0 || !all[at]) return '<td' + attrs + '>' + (two ? set ? 'Set' : 'Not set' : 'Set in ' + set) + '</td>';
      var n = all.filter(function (x) { return x !== all[at]; }).length;
      if (two) return '<td' + attrs + '>' + (!n ? 'Same' : set < 2 ? 'Not set' : 'Differs') + '</td>';
      return '<td' + attrs + '>' + (!n ? 'Same in all ' + all.length : n === all.length - set ? 'Not set in ' + n : 'Differs in ' + n) + '</td>';
    };
    var tkTablesHTML = function (shown, total, flat) {
      var colls = flat ? ['\u0000all'] : TK_COLLS.concat(['']).filter(function (c) { return shown.some(function (r) { return r.coll === c; }); });
      // One table: each collection opens on a row naming it and its modes, the widest collection setting the columns.
      // A collection's columns are all of its modes, from every one of its tokens, never only the rows drawn (the first
      // rows of one system's Theme have Light alone, and its Dark was left out) (the owner's, 1 December 2026).
      // Every modifier at once (the owner's, 1 December 2026): each one's contexts as columns, the biggest first (theme's
      // light and dark, then breakpoint's phone to desktop); a token fills its own modifier's, and one with none spans
      // them all with its one value.
      var MODS = [];
      if (flat) { var seen = {}; shown.forEach(function (r) { var m = tkModOf(r); if (!m) return; if (!seen[m]) { seen[m] = { m: m, ctx: r.labels.slice(), n: 0 }; MODS.push(seen[m]); } seen[m].n++; if (r.labels.length > seen[m].ctx.length) seen[m].ctx = r.labels.slice(); }); MODS.sort(function (a, b) { return b.n - a.n; }); }
      var FLAT_COLS = []; MODS.forEach(function (x) { var s = tkShort(x.ctx); if (s) { FLAT_COLS.push({ m: x.m, c: s.now, first: true }, { m: x.m, c: s.others, now: s.now }); return; } x.ctx.forEach(function (c, i) { FLAT_COLS.push({ m: x.m, c: c, first: i === 0 }); }); });
      if (flat && !FLAT_COLS.length) FLAT_COLS = [{ m: '', c: 'Value', first: true }];
      var modesOfColl = function (c) { return flat ? FLAT_COLS.map(function (x) { return x.c; }) : tkModesOf(tkRows.filter(function (r) { return r.coll === c; })); };
      var cols = colls.reduce(function (n, c) { var l = modesOfColl(c); return Math.max(n, !flat && tkShort(l) ? 2 : l.length); }, 1);
      var many = colls.length > 1;
      var sections = colls.map(function (c, ci) {
        var rows = flat ? shown.slice() : shown.filter(function (r) { return r.coll === c; }), modes = modesOfColl(c), body = '', few = flat ? null : tkShort(modes);
        if (few) modes = [few.now, few.others];
        // A collection with fewer modes spreads them over the columns, so its values get the same room.
        var span = function (i) { var n = Math.floor(cols / modes.length) + (i < cols % modes.length ? 1 : 0); return n > 1 ? ' colspan="' + n + '"' : ''; };
        var byFigma = tkFigmaOrder(rows.map(function (r) { return r.path; }));
        rows.slice().sort(function (x, y) { return byFigma(x.path, y.path); }).forEach(function (r) {
          // No group rows (the owner's, 3 December 2026): every row is a token that opens; its Figma path carries its group,
          // dimmed, and the folder filter above picks a group.
          // Before its name, what kind of token it is, as Figma marks it (a colour's swatches are in its modes' columns).
          var kind = tkKind(r), mark = '<span class="cc-tk-mark" aria-hidden="true">' + (kind === 'colour' ? TK_PALETTE : TK_MARK[kind]) + '</span>';
          body += '<tr data-token="' + esc(r.t.figma) + '"><td><span class="cc-tk-name">' + mark + '<span class="cc-tk-names"><span class="cc-tk-export cc-trunc-start"><bdi>' + esc(tkExportName(r)) + '</bdi></span>' + (TK_HAS_FIGMA ? '<span class="cc-tk-figma cc-trunc-start"><bdi>' + esc(r.t.figma).replace(/^(.*\/)/, '<span class="cc-tk-figma-g">$1</span>') + '</bdi></span>' : '') + '</span></span>' + '</td>' + modes.map(function (m, i) {
            // A token with one value shows it whatever the mode, as it does under each column of a smaller collection.
            if (few) { if (i) return tkOthers(r, few.now, span(i)); var fa = r.labels.indexOf(few.now); return r.labels.length > 1 && (fa < 0 || !tkSet(r, fa)) ? '<td' + span(i) + '>Not set</td>' : tkCell(r, few.now, Math.max(fa, 0), span(i)); }
            if (!flat) return tkCell(r, modes[i], r.labels.length === modes.length ? i : 0, span(i));
            var fc = FLAT_COLS[i], mine = tkModOf(r);
            if (!mine) return i === 0 ? tkCell(r, r.labels[0], 0, ' colspan="' + FLAT_COLS.length + '"') : '';
            if (fc.m !== mine) return '<td class="cc-tk-na"' + (fc.first ? ' data-mod-start' : '') + '></td>';
            if (fc.now) return tkOthers(r, fc.now);
            var at = r.labels.indexOf(fc.c); if (FLAT_COLS[i + 1] && FLAT_COLS[i + 1].now === fc.c && FLAT_COLS[i + 1].m === fc.m && (at < 0 || !tkSet(r, at))) return '<td' + (fc.first ? ' data-mod-start' : '') + '>Not set</td>'; return at < 0 ? '<td></td>' : tkCell(r, fc.c, at, fc.first ? ' data-mod-start' : '');
          }).join('') + '<td class="cc-tk-open-cell">' + cellActsHTML((tkMapHost && tkMapHost.canTry && tkMapHost.canTry(r.t.figma) ? [{ icon: EDIT_SVG, label: 'Edit the value of ' + r.t.figma, title: 'Edit value', attrs: ' data-tk-edit="' + esc(r.t.figma) + '" aria-haspopup="dialog"' }] : []).concat([{ icon: USERS_ARROW, label: 'Details of ' + r.t.figma, title: 'Details', attrs: ' data-detail="' + esc(r.t.figma) + '"' }])) + '</td></tr>';
        });
        var headRow = '<tr' + (ci ? ' class="cc-tk-collhead"' : '') + '><th scope="col" class="cc-token-name-col"' + (ci ? '' : ' data-sort-default') + '>' + (many ? '<b>' + esc(c || 'No collection read yet') + '</b> <span class="cc-tk-n">' + rows.length + '</span>' : 'Name') + '</th>' +
          modes.map(function (m, i) { var fc = flat && FLAT_COLS[i]; return '<th scope="col"' + span(i) + (fc && fc.first && fc.m ? ' class="cc-tk-mod-start"' : '') + '>' + (fc && fc.first && fc.m ? '<span class="cc-tk-th-mod">' + esc(fc.m) + '</span>' : '') + esc(m) + '</th>'; }).join('') + '<th scope="col" class="cc-tk-open-cell"><span class="cc-hidden-text">Details</span></th></tr>';
        return { head: headRow, body: body };
      });
      var nAll = total || shown.length;   // the whole view's count, when only its first rows are drawn
      var title = many ? plural(nAll, 'token', 'tokens') + '  ·  ' + plural(colls.length, 'collection', 'collections') : (flat ? 'One value in every mode' : esc(colls[0] || 'No collection read yet')) + '  ·  ' + plural(nAll, 'token', 'tokens');   // the tokens no modifier changes, named so, never by the list's inner key
      // How the code switches this collection's modes, as the export writes it (token-exports.mjs modeAttribute): an
      // attribute named after the collection, data-theme="dark" (the owner's, 1 December 2026). Only with modes to switch.
      var c0 = colls[0], nModes = !many && c0 ? tkModesOf(shown.filter(function (r) { return r.coll === c0; })).length : 0;
      if (nModes > 1) title += '  ·  switched by <code class="cc-tk-switch">data-' + esc(String(c0).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'mode') + '</code>';
      return '<div class="pg-inspect cc-token-card cc-tk-table"><div class="pg-inspect-head">' + title + '</div><table><thead>' + sections[0].head + '</thead>' +
        sections.map(function (x, i) { return '<tbody>' + (i ? x.head : '') + x.body + '</tbody>'; }).join('') + '</table></div>';
    };
    // The three filters, as every table's filters are: the same chips, each opening a list with how many tokens each
    // value holds beside the other two filters' choices (mxMenu). Group goes one level at a time, with a search, so it
    // stays small however many groups a system has.
    var tkBar = box.querySelector('.cc-tk-filter'), tkLevel = '';
    var tkTypeWord = function (t) { return TYPE_LABEL[t] || t; };
    // A chosen filter says how many tokens it leaves, on the chip, as every page's filters do (the owner's, 1 December
    // 2026); the modifier, always chosen, so says how many the table holds.
    var tkChip = function (key, label, word, list, n) { var id = 'cc-tk-dd-' + key; return '<span class="cc-chip-dd"><button type="button" class="cc-chip cc-chip--menu" data-tkf="' + key + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="' + (word ? 'true' : 'false') + '"><span class="cc-chip-label">' + esc(label) + '</span><span class="cc-chip-word">' + esc(word || 'All') + '</span><span class="cc-chip-n">' + (word && n != null ? countHTML(n) : '') + '</span>' + FILTER_MARK + '</button><span class="cc-select-list" id="' + id + '" role="listbox" aria-label="' + esc(label) + '" tabindex="-1" hidden>' + list + '</span></span>'; };
    var tkOpt = function (key, val, word, n, on, more, sub) { return '<span class="cc-dd-option" role="option" data-tko="' + key + '" data-v="' + esc(val) + '" aria-selected="' + (on ? 'true' : 'false') + '"><span>' + esc(word) + (more ? ' \u203a' : '') + (sub ? '<small class="cc-tk-opt-sub">' + esc(sub) + '</small>' : '') + '</span>' + (n == null ? '' : countHTML(n)) + '</span>'; };
    var tkGroupOf = function (r, d) { return r.path.slice(0, d).join('/'); };
    var tkPaintFilters = function () {
      var nIn = function (ignore, test) { return tkRows.filter(function (r) { return matches(r, ignore) && test(r); }).length; };
      // Modifier: All, then each one the tokens have, with its contexts.
      var mods = []; tkRows.forEach(function (r) { var m = tkModOf(r); if (m && mods.indexOf(m) < 0) mods.push(m); });
      var hasNone = tkRows.some(function (r) { return !tkModOf(r); });
      var modList = (mods.length + (hasNone ? 1 : 0) > 1 ? tkOpt('mod', 'all', 'All modifiers', nIn('mod', function () { return true; }), state.mod === 'all', false, 'a table each, one under the other') : '') + mods.map(function (m) { var r0 = tkRows.filter(function (r) { return tkModOf(r) === m; })[0]; return tkOpt('mod', m, m, nIn('mod', function (r) { return tkModOf(r) === m; }), state.mod === m, false, 'data-' + m + ' \u00b7 ' + r0.labels.join(', ')); }).join('') + (hasNone ? tkOpt('mod', 'none', 'none', nIn('mod', function (r) { return !tkModOf(r); }), state.mod === 'none', false, 'one value') : '');
      // Type: each $type the tokens have.
      var types = []; tkRows.forEach(function (r) { var t = tkDtcgType(r); if (types.indexOf(t) < 0) types.push(t); }); types.sort();
      var typeList = tkOpt('kind', '', 'All', nIn('kind', function () { return true; }), !state.kind) + types.map(function (t) { return tkOpt('kind', t, t, nIn('kind', function (r) { return tkDtcgType(r) === t; }), state.kind === t); }).join('');
      // Group: a search, where it stands, All in it, then the groups one level under it.
      var at = tkLevel ? tkLevel.split('/') : [], kids = {};
      tkRows.forEach(function (r) { if (!matches(r, 'group')) return; if (at.length && tkGroupOf(r, at.length) !== tkLevel) return; if (r.path.length > at.length + 1) { var k = tkGroupOf(r, at.length + 1); kids[k] = (kids[k] || 0) + 1; } });
      // The page's own search field (its icon, its field, its clear button), as the menu reuses it (the owner's,
      // 1 December 2026: never a field of its own).
      var groupList = '<span class="cc-tk-find">' + searchField({ say: 'Find a group', input: 'data-tk-find', clear: 'data-tk-find-clear' }) + '</span>'
        + (tkLevel ? '<span class="cc-dd-option cc-tk-up" role="option" data-tko="up" data-v="" aria-selected="false"><span>\u2039 ' + esc(at.slice(0, -1).join(' \u203a ') || 'All groups') + '</span></span>' : '')
        + tkOpt('group', tkLevel, tkLevel ? 'All in ' + at[at.length - 1] : 'All', nIn('group', function (r) { return !tkLevel || tkGroupOf(r, at.length) === tkLevel; }), state.group === tkLevel)
        + Object.keys(kids).map(function (k) { var deeper = tkRows.some(function (r) { return r.path.length > k.split('/').length + 1 && tkGroupOf(r, k.split('/').length) === k; }); return tkOpt('group', k, k.split('/').pop(), kids[k], state.group === k, deeper); }).join('');
      var on = !!(state.kind || state.group || (state.mod && state.mod !== 'all')), nShown = tkRows.filter(function (r) { return matches(r); }).length;
      // The view first on the line, an icon each, as tall as the chips (the owner's, 6 December 2026); the filters are the
      // table's alone, so the map hides them and keeps the line.
      var viewSwitch = viewSwitchHTML([{ v: '', label: 'Table', mark: 'table' }, { v: 'map', label: 'Map', mark: 'map' }], 'View', state.view, 'data-tk-view');   // the template's one view switch, as Components' list and bento
      var mapN = tkMapHost.counts ? tkMapHost.counts() : {};
      // The map's line: its Sort first (the owner's, 7 December 2026), then where it starts.
      // The map's first column by reach (named Most used, the owner's, 6 December 2026) as an impact plugin for Figma ranks it, first of all, or in name order (the owner's, 6 December 2026).
      // Then where it starts, its first column: Tokens or Components, a chip with its menu as Sort is (the owner's,
      // 7 December 2026: "Start from", the map's origin).
      var listChip = state.view === 'map' && tkMapHost.draw ? '<span class="cc-chips" role="group" aria-label="Map">' + tkChip('list', 'Start from', state.list === 'components' ? 'Components' : 'Tokens', tkOpt('list', 'tokens', 'Tokens', mapN.tokens, state.list !== 'components') + tkOpt('list', 'components', 'Components', mapN.components, state.list === 'components')).replace('aria-pressed="true"', 'aria-pressed="false"')
        + tkChip('sort', 'Sort', state.sort === 'az' ? 'A\u2013Z' : 'Most used', tkOpt('sort', '', 'Most used', null, state.sort !== 'az') + tkOpt('sort', 'az', 'A\u2013Z', null, state.sort === 'az')).replace('aria-pressed="true"', 'aria-pressed="false"') + '</span>' : '';
      tkBarPut((tkMapHost.draw ? viewSwitch : '') + listChip + '<span class="cc-chips" role="group" aria-label="Filter"' + (state.view === 'map' ? ' hidden' : '') + '>'
        + tkChip('mod', 'Modifier', state.mod === 'all' ? '' : state.mod, modList, nShown)   // All is where it starts, so not shown as a choice made (the owner's, 3 December 2026)
        + tkChip('group', 'Group', state.group ? state.group.split('/').join(' \u203a ') : '', groupList, nShown)
        + tkChip('kind', 'Type', state.kind || '', typeList, nShown)
        + '<button type="button" class="cc-mx-clear" data-tkf-clear' + (on ? '' : ' hidden') + '>Clear filters</button></span>'
        );   // how the code switches a modifier is said in its list, under its name, not beside the bar
    };
    // The bar written part by part, a part put in again only when what it says has changed: typing in the Name search
    // changes the chips' counts, never the view switch, and rewriting the whole bar on every key made the switch blink
    // (the owner's, 10 December 2026).
    var tkBarPut = function (html) {
      var box = document.createElement('div'); box.innerHTML = html;
      var news = Array.prototype.slice.call(box.children), olds = Array.prototype.slice.call(tkBar.children);
      if (news.length !== olds.length || olds.some(function (o) { return o._tkHTML == null; })) {
        tkBar.innerHTML = html; Array.prototype.forEach.call(tkBar.children, function (c, i) { c._tkHTML = news[i].outerHTML; }); return;
      }
      news.forEach(function (n, i) { var html1 = n.outerHTML; if (olds[i]._tkHTML === html1) return; n._tkHTML = html1; tkBar.replaceChild(n, olds[i]); });
    };
    tkBar.addEventListener('click', function (e) {
      var vb = e.target.closest('[data-tk-view]'); if (vb) { var v = vb.getAttribute('data-tk-view'); if (v !== state.view) { state.view = v; if (v === 'map' && tkMapHost.pick) tkMapHost.pick(null); draw(); } return; }   // the map always opens on its start, nothing chosen (the owner's, 6 December 2026)
      var m = e.target.closest('.cc-chip--menu'); if (m) { mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); if (m.getAttribute('data-tkf') === 'group') { var f = tkBar.querySelector('[data-tk-find]'); if (f) setTimeout(function () { focusIn(f, f.closest('[role="listbox"], .cc-select-list')); }, 0); } return; }
      if (e.target.closest('[data-tkf-all], [data-tkf-clear]')) { state.kind = ''; state.group = ''; state.mod = 'all'; tkLevel = ''; draw(); return; }   // every filter back to where it starts, the modifier too (the owner's, 3 December 2026)
      if (e.target.closest('[data-tk-find-clear]')) { tkPaintFilters(); var gc = tkBar.querySelector('[data-tkf="group"]'); if (gc) { mxMenu(gc, true); var fc = tkBar.querySelector('[data-tk-find]'); if (fc) focusIn(fc, fc.closest('[role="listbox"], .cc-select-list')); } return; }
      var o = e.target.closest('[data-tko]'); if (!o) return;
      var k = o.getAttribute('data-tko'), v = o.getAttribute('data-v');
      if (k === 'up') { tkLevel = tkLevel.split('/').slice(0, -1).join('/'); draw(); var gb = tkBar.querySelector('[data-tkf="group"]'); if (gb) mxMenu(gb, true); return; }
      if (k === 'group') { var deeper = / \u203a$/.test(o.textContent.trim()) && v !== tkLevel; state.group = v; if (deeper) { tkLevel = v; draw(); var gb2 = tkBar.querySelector('[data-tkf="group"]'); if (gb2) mxMenu(gb2, true); return; } }
      else { state[k] = v; if (k === 'mod') { state.group = ''; state.kind = ''; tkLevel = ''; } }
      draw();
    });
    // Typing in the group search finds a group at any depth, its path said in full.
    // From the group search, the arrows move through the groups it lists and Enter picks one; Escape closes the list
    // (the owner's, 1 December 2026). The list's own keys stay out of the way while typing.
    tkBar.addEventListener('keydown', function (e) {
      if (!e.target.matches('[data-tk-find]')) return;
      e.stopPropagation();
      var list = e.target.closest('.cc-select-list'), opts = Array.prototype.slice.call(list.querySelectorAll('[data-tko]')), i = opts.findIndex(function (o) { return o.classList.contains('is-active'); });
      var go = function (n) { opts.forEach(function (o, k) { o.classList.toggle('is-active', k === n); }); if (opts[n]) keepInView(list, opts[n]); };
      if (e.key === 'ArrowDown') { e.preventDefault(); go(Math.min(opts.length - 1, i + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(Math.max(0, i - 1)); }
      else if (e.key === 'Enter') { e.preventDefault(); if (opts[i]) opts[i].click(); }
      else if (e.key === 'Escape') { e.preventDefault(); var gb = tkBar.querySelector('[data-tkf="group"]'); if (gb) { mxMenu(gb, false, true); } }
    });
    tkBar.addEventListener('input', function (e) {
      if (!e.target.matches('[data-tk-find]')) return;
      var q = e.target.value.trim().toLowerCase(), list = e.target.closest('.cc-select-list'), seen = {}, hits = [];
      var clr = list.querySelector('[data-tk-find-clear]'); if (clr) clr.hidden = !q;
      if (!q) { tkPaintFilters(); var gb = tkBar.querySelector('[data-tkf="group"]'); if (gb) { mxMenu(gb, true); var f = tkBar.querySelector('[data-tk-find]'); if (f) focusIn(f, f.closest('[role="listbox"], .cc-select-list')); } return; }
      tkRows.forEach(function (r) { for (var d = 1; d < r.path.length; d++) { var g = tkGroupOf(r, d); if (!seen[g] && g.toLowerCase().indexOf(q) >= 0) { seen[g] = 0; hits.push(g); } if (g in seen) seen[g]++; } });
      Array.prototype.forEach.call(list.querySelectorAll('[data-tko]'), function (x) { x.remove(); });
      list.insertAdjacentHTML('beforeend', q ? hits.slice(0, 40).map(function (g) { return tkOpt('group', g, g.split('/').join(' \u203a '), seen[g], state.group === g); }).join('') : '');
    });
    var draw = function () {
      if (tkNameFind._f && tkNameFind._open) tkNameFind._f.hush();   // the open search held still while the page is drawn again (columnFind)
      if (!state.coll || TK_COLLS.indexOf(state.coll) < 0) state.coll = TK_COLLS[0] || '';   // always one collection, as in Figma
      // A table a collection, its modes as columns, its tokens under a row naming their group (spacing / gap).
      // Modes as columns (the owner's, 1 December 2026): tokens of different modifiers never share one table, so each
      // modifier is its own; tokens with one value are their own choice, none.
      // Every modifier at once, a table each, one under the other (the owner's, 3 December 2026): the page opens on them all.
      if (state.mod === null || state.mod === '') state.mod = 'all';
      tkPaintFilters();
      var shown = tkRows.filter(function (r) { return matches(r); });
      // The first rows of a long collection, and one "N more" for the rest, as every long table opens (the owner's,
      // 1 December 2026: a collection of 1,782 tokens drew every row and the page waited on it). A new view starts again.
      var viewKey = [state.coll, state.group, state.kind, state.q].join('\u0000');
      if (draw._view !== viewKey) { draw._view = viewKey; draw._all = false; }
      var cut = draw._all ? shown : shown.slice(0, ROWS_SHOWN);
      var allMods = function () {
        var order = []; shown.forEach(function (r) { var m = tkModOf(r) || 'none'; if (order.indexOf(m) < 0) order.push(m); });
        order.sort(function (a, b) { return (a === 'none') - (b === 'none'); });   // the tokens with one value last
        return order.map(function (m) { var mine = shown.filter(function (r) { return (tkModOf(r) || 'none') === m; }); return tkTablesHTML(draw._all ? mine : mine.slice(0, ROWS_SHOWN), mine.length, m === 'none'); }).join('');
      };
      if (state.mod === 'all') cut = draw._all ? shown : (function () { var n = {}; return shown.filter(function (r) { var m = tkModOf(r) || 'none'; n[m] = (n[m] || 0) + 1; return n[m] <= ROWS_SHOWN; }); })();
      var onMap = state.view === 'map' && !!tkMapHost.draw;
      tables.hidden = onMap; mapBox.hidden = !onMap;
      if (onMap) { tkMapHost.draw(); tkLink(); stickHeight(tk); return; }   // the map draws itself, the table waits
      // Nothing found keeps the Name head as wide as it was, an empty head beside it taking the rest, so the search in it
      // never spreads across the page (the owner's, 10 December 2026).
      var finder = tkNameFind._f, typing = !!finder && document.activeElement === finder.q, wasName = tables.querySelector('th.cc-token-name-col'), nameW = tkNameFind._open && wasName ? Math.round(wasName.getBoundingClientRect().width) : 0;
      tables.innerHTML = !shown.length ? (tkNameFind._open ? '<div class="pg-inspect cc-token-card cc-tk-table cc-tk-none-head"><table><thead><tr><th scope="col" class="cc-token-name-col"' + (nameW ? ' style="width:' + nameW + 'px"' : '') + '>Name</th><th aria-hidden="true"></th></tr></thead></table></div><div class="cc-cards-none">' + searchEmptyHTML('tokens') + '</div>' : '<p class="cc-info cc-area-na">No token matches.</p>') : (state.mod === 'all' ? allMods() : tkTablesHTML(cut, shown.length, state.mod === 'none')) + (shown.length > cut.length ? '<div class="cc-tk-more">' + pillsMore(shown.length - cut.length, 'data-tk-more') + '</div>' : '');
      tkHeadRoom(tables);
      // Once the page's sorter has made Name a button (35), its search mark beside it, as Components'. While it finds, the
      // sorter is run at once and the open search carried into the new head in the same moment, so nothing blinks as it narrows.
      if (finder && tkNameFind._open && typeof sortTables === 'function') { sortTables(tables); tkNameFind(typing); } else setTimeout(tkNameFind, 0);
      tkLink(); stickHeight(tk);
    };
    // Name finds, as Components' does (the owner's, 7 December 2026): the search mark in the first table's Name head,
    // what is typed narrowing every table by a token's name (state.q, every row, not only those drawn). The tables are
    // drawn again as it narrows, the field open again over them where it was, with what was typed.
    // One search, made once and carried into each Name head drawn after (columnFind's move). A press on what it found (a
    // row, the token's panel it opens) keeps it, as Components' does: the row stays to be chosen.
    var tkNameFind = function (typing) {
      var th = tables.querySelector('th.cc-token-name-col'); if (!th || th.querySelector('.cc-col-find-btn') || typeof columnFind !== 'function') return;
      if (tkNameFind._f) { tkNameFind._f.move(th, typing === true); return; }
      var later = null, f = tkNameFind._f = columnFind(th, 'Find a token', {
        hold: function (on) { tkNameFind._open = on; },
        // The tables drawn again once typing pauses, never on every key: a large system's took a second a key, the page
        // still while it drew (the owner's, 10 December 2026).
        input: function (w) { if (w === (state.q || '').toLowerCase()) return; state.q = w; clearTimeout(later); later = setTimeout(draw, w ? 150 : 0); },
        fixed: true,
        keep: function (t) { return !!t.closest && (tables.contains(t) || !!t.closest('#cc-tk-panel')); }
      });
      if (!tkNameFind._open) return;
      th.querySelector('.cc-col-find-btn').click();
      f.q.value = state.q || ''; f.clr.hidden = !f.q.value; f.q.setSelectionRange(f.q.value.length, f.q.value.length);
    };
    // The brand or mode changed: its values again, when it shows, and an open token's details with them.
    var tkRun = lazyDraw(tk, function () { draw(); var m = document.getElementById('cc-tk-panel'); if (m && m._open && openTokenPanel._name) openTokenPanel(openTokenPanel._name, m._from); }); DRAWERS.push(tkRun);
    // Another page sends someone here (#tokens?collection=…&group=…&token=…): that view, the token's row in view.
    var tkFocus = function (name) { var find = function () { return Array.prototype.find.call(tables.querySelectorAll('tr[data-token]'), function (tr) { return tr.getAttribute('data-token') === name; }); }, row = find();
      if (!row && !draw._all) { draw._all = true; draw(); row = find(); }   // further down than the first rows shown: every row, then it
      if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('is-target'); setTimeout(function () { row.classList.remove('is-target'); }, 1600); openTokenPanel(name, row.querySelector('[data-detail]')); } };   // chosen: its details open beside it
    window.addEventListener('hashchange', function () {
      // The page itself, from the menu or a plain link, always opens on the table (the owner's, 6 December 2026): only an
      // address that asks for the map opens it.
      // Any other page: the Tokens page goes back to how it opens (the owner's, 7 December 2026), the table with every
      // filter at its start and nothing chosen on the map, so it never comes back as it was left.
      if (location.hash.indexOf('#tokens') !== 0) {
        var fresh = { coll: '', group: '', kind: '', q: '', mod: null, view: '', list: 'tokens', sort: '' };
        var moved = Object.keys(fresh).some(function (k) { return (state[k] || '') !== (fresh[k] || ''); }) || !!tkLevel || !!state.mapAt || !!(tkMapHost && tkMapHost.focusId && tkMapHost.focusId());
        if (!moved) return;
        Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; }); state.mapAt = null; tkLevel = ''; tkNameFind._open = false; if (tkNameFind._f) tkNameFind._f.shut(false);
        if (tkMapHost && tkMapHost.pick) tkMapHost.pick(null);
        tkRun(); return;   // drawn when the page next shows
      }
      if (location.hash === '#tokens') { if (state.view === 'map') { state.view = ''; draw(); } return; }
      if (location.hash.indexOf('#tokens?') !== 0) return;
      var q = new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1)); state.coll = q.get('collection') || ''; state.group = q.get('group') || ''; state.kind = q.get('show') || ''; if (q.get('modifier')) state.mod = q.get('modifier'); tkLevel = '';
      var was = [state.view, state.list, state.sort].join('|');
      state.view = q.get('view') === 'map' ? 'map' : ''; state.list = q.get('list') === 'components' ? 'components' : 'tokens'; state.sort = q.get('sort') === 'az' ? 'az' : '';
      var wantId = q.get('token') ? 't:' + q.get('token') : q.get('component') ? 'c:' + q.get('component') : null;
      if (state.view === 'map' && tkMapHost.draw && tkMapHost.shown() && was === [state.view, state.list, state.sort].join('|') && tkMapHost.focusId && tkMapHost.focusId() === wantId) return;   // only a panel opened or shut: the map stays as it is, every column where it was scrolled (the owner's, 6 December 2026)
      if (state.view === 'map' && tkMapHost.draw) { tkMapHost.pick(q.get('token') ? 't:' + q.get('token') : q.get('component') ? 'c:' + q.get('component') : null); draw(); return; }
      draw(); var want = q.get('token'); if (want) setTimeout(function () { tkFocus(want); }, 60);
    });
    // Every foundation page shows its own tokens in the same tables (colours on Colors, and so on): an alias or a group's
    // path there opens it on this page; the arrow opens the same details. → the tables, or null with none of that kind.
    // A token's panel the address names (panel=tk:<name>), on whichever page it was opened from.
    tkPanelOpen = function (key) { var name = String(key).replace(/^tk:/, ''); if (!tkRows.some(function (r) { return r.t.figma === name; })) return false; openTokenPanel(name, null); return true; };
    tkFoundation = function (sec, type) {
      var rows = tkRows.filter(function (r) { return r.t.type === type; }); if (!rows.length) return null;
      var box = document.createElement('div'); box.className = 'cc-tk-tables cc-tk-found'; sec.appendChild(box);
      var fill = lazyDraw(sec, function () { box.innerHTML = tkTablesHTML(rows); tkHeadRoom(box); }); fill(); DRAWERS.push(fill);   // drawn when its page shows, again on a brand change
      var go = function (coll, group, token) { location.hash = '#tokens?' + (coll ? 'collection=' + encodeURIComponent(coll) + '&' : '') + (group ? 'group=' + encodeURIComponent(group) + '&' : '') + (token ? 'token=' + encodeURIComponent(token) : '').replace(/&$/, ''); };
      box.addEventListener('click', function (e) {
        var ed = e.target.closest('[data-tk-edit]'); if (ed) { tkMapHost.whatIf(ed.getAttribute('data-tk-edit'), ed); return; } var dt = e.target.closest('[data-detail]'); if (dt) { openTokenPanel(dt.getAttribute('data-detail'), dt); return; }
        var tr = !e.target.closest('button, a') && e.target.closest('tr[data-token]'); if (tr) { openTokenPanel(tr.getAttribute('data-token'), tr.querySelector('[data-detail]')); return; }
        var a = e.target.closest('.cc-tk-alias'); if (a) { var name = a.getAttribute('data-alias'), to = tkRows.find(function (r) { return r.t.figma === name; }); if (to) go(to.coll, to.path.slice(0, -1).join('/'), name); return; }
      });
      return rows;
    };
    // An alias opens the token it points at: its collection and group, the row in view and marked a moment.
    tables.addEventListener('click', function (e) {
      if (e.target.closest('[data-tk-more]')) { draw._all = true; draw(); return; }
      var ed = e.target.closest('[data-tk-edit]'); if (ed) { tkMapHost.whatIf(ed.getAttribute('data-tk-edit'), ed); return; } var dt = e.target.closest('[data-detail]'); if (dt) { openTokenPanel(dt.getAttribute('data-detail'), dt); return; }
      var tr = !e.target.closest('button, a') && e.target.closest('tr[data-token]'); if (tr) { openTokenPanel(tr.getAttribute('data-token'), tr.querySelector('[data-detail]')); return; }
      var a = e.target.closest('.cc-tk-alias'); if (!a) return;
      var name = a.getAttribute('data-alias'), to = tkRows.find(function (r) { return r.t.figma === name; }); if (!to) return;
      // A step of its own in the browser's history, so Back returns to the token it was opened from (the owner's,
      // 1 December 2026); the address then says the new view.
      history.pushState(null, '', location.href);
      state.coll = to.coll; state.mod = tkModOf(to) || 'none'; state.group = to.path.slice(0, -1).join('/'); state.kind = ''; tkLevel = ''; draw();
      var row = Array.prototype.find.call(tables.querySelectorAll('tr[data-token]'), function (tr) { return tr.getAttribute('data-token') === name; });
      if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('is-target'); setTimeout(function () { row.classList.remove('is-target'); }, 1600); }
    });
    tkRun();
    // Every token in the formats people's own tools read, made at the build from Figma's variables, else from the code's
    // own token files for a system with no Figma (token-exports.mjs):
    // DTCG, the standard every other is made from, CSS and SCSS, Style Dictionary, Tokens Studio with each mode a set and
    // a theme, and a WordPress theme.json: the formats --export-tokens writes, in one Export menu. The page saves the
    // files, it never makes them.
    var TF = DATA.tokenFiles;
    // The theme chosen in the page, by the name its Theme choice gives it: one of the system's, or one saved in this
    // browser. → { name, slug } | null (the system's own values)
    var tkTheme = function () {
      if (!tkThemed()) return null;
      var h = document.documentElement, own = h.hasAttribute('data-ts-theme') && window.CC && CC.savedTheme ? CC.savedTheme() : null, key = h.getAttribute('data-brand'), name = own && own.name;
      return tkThemeNamed(name, key);
    };
    var tkThemeNamed = function (name, key) {
      if (!name) { var list = (DATA.brands && DATA.brands.list) || [], b = list.filter(function (x) { return x.key === key; })[0], up = b && b.parent && list.filter(function (x) { return x.key === b.parent; })[0]; name = b ? (up ? up.name + ' · ' : '') + b.name : key || 'Theme'; }
      return { name: name, slug: name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || tkSlug(key) || 'theme' };
    };
    // Every token with the chosen theme's values, in each mode. A theme is CSS over the code's variables, so what it
    // changes is what a variable reads with it and without it (its stylesheets off for the one reading): that value is
    // the theme's, and everything else stays as the system has it, Figma's own words included. A token that points at
    // another still does where the two still agree, so a file keeps its references, and one the code has no variable for
    // follows what it points at.
    // The tokens the CSS reads that the list does not hold (36-theme-editor.js) are in a theme's files once it sets them, under
    // the name the CSS has; the system's own files, and a theme's that sets none, are as they were.
    var tkListed = function () { return (DATA.allVars || []).concat((window.CC && CC.readVars) || []); };
    var tkThemeVars = function () {
      var all = tkListed(), sheets = ['cc-brand-css', 'cc-ts-applied'].map(function (id) { var s = document.getElementById(id); return s && s.sheet; }).filter(Boolean);
      var read = function () { return all.map(function (v) { return !v.var ? null : (v.modes || []).map(function (m) { return tkProbe(m).cs.getPropertyValue(v.var).trim(); }); }); };
      var themed = read(), plain; sheets.forEach(function (s) { s.disabled = true; }); try { plain = read(); } finally { sheets.forEach(function (s) { s.disabled = false; }); }
      var out = all.map(function (v, n) {
        var changed = [], values = (v.values || []).map(function (was, i) {
          var now = themed[n] && themed[n][i]; if (!now || now === plain[n][i]) return was;
          changed[i] = true; return tkAs(tkProbe(v.modes[i]), now, was, v.type);
        });
        return Object.assign({}, v, { values: values, _changed: changed });
      });
      var at = {}; out.forEach(function (v) { at[v.figma] = v; });
      var valueIn = function (v, m, i, deep) {   // a token's value in a mode, by the mode's name, else the first
        var k = (v.modes || []).indexOf(m); if (k < 0) k = (v.modes || []).length === 1 ? 0 : i; if (k >= v.values.length) k = 0;
        var to = !v._changed[k] && !v.var && v.aliases && at[v.aliases[k]];
        return to && deep < 12 ? valueIn(to, m, k, deep + 1) : v.values[k];
      };
      return out.map(function (v) {
        var o = Object.assign({}, v); delete o._changed; if (v.fromCss && v._changed.some(Boolean)) o._set = true;
        o.values = v.values.map(function (x, i) { return valueIn(v, (v.modes || [])[i], i, 0); });
        if (v.aliases) o.aliases = v.aliases.map(function (a, i) { return a && v._changed[i] && at[a] && String(valueIn(at[a], v.modes[i], i, 0)).toLowerCase() !== String(o.values[i]).toLowerCase() ? null : a; });
        return o;
      });
    };
    // A theme's value written as the system's own is: a colour as hex, a sum worked out, and an opacity kept in per cent
    // where Figma's is.
    var tkAs = function (pr, now, was, type) {
      var w = String(was == null ? '' : was), v = tkRead(pr, now, type === 'colour' || /^(#[0-9a-f]{3,8}|rgba?\()/i.test(w));
      if (/^(calc|min|max|clamp)\(/i.test(v)) { pr.el.style.marginLeft = v; var px = getComputedStyle(pr.el).marginLeft; pr.el.style.marginLeft = ''; if (/^-?[\d.]+px$/.test(px)) v = px; }
      if (/%$/.test(w) && /^[\d.]+$/.test(v)) v = Math.round((+v <= 1 ? +v * 100 : +v) * 1000) / 1000 + '%';
      return v;
    };
    // The files of the chosen theme, made by the engine's own code (token-maker.mjs), loaded the first time.
    var tkMake = null, tkThemeFiles = function (theme) {
      var M = DATA.tokenMaker; if (!M || !M.code) return null;
      tkMake = tkMake || new Function(M.code)();
      var own = tkListed(), now = tkThemeVars(), said = now.map(function (v) { return !v.fromCss || v._set; });
      return tkMake(now.filter(function (v, i) { return said[i]; }), Object.assign({}, M.opts, { name: (M.opts.name ? M.opts.name + ' ' : '') + theme.name }), own.filter(function (v, i) { return said[i]; }));
    };
    if (TF) {
      // Each format's mark, as the README's badges draw it (Tabler's outline icons, and DTCG's and Tokens Studio's own), and
      // Style Dictionary's chameleon in the same outline, its quarter circles as its logo draws them.
      var TK_ICONS = {
        dtcg: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="16.4 12.1 20.8 12.4" fill="currentColor"><g transform="matrix(0.07996632,0,0,0.07996632,12.611085,3.6060612)"><path d="m 267.09907,217.5246 c -4.57978,-3.63798 -11.26621,-2.86437 -14.90159,1.71883 -4.50272,5.68128 -8.59249,9.10095 -13.2548,11.09133 -8.59848,3.66165 -15.887,2.11411 -22.9334,-4.87242 -6.90489,-6.84502 -13.63254,-14.30405 -20.15969,-21.53308 -3.19277,-3.53761 -6.39122,-7.08111 -9.63119,-10.58337 -5.53565,-5.98261 -11.10063,-11.94175 -16.66004,-17.90678 l -0.49002,-0.52574 c -12.09214,-12.95156 -24.59156,-26.34627 -36.64837,-39.8 -9.56044,-10.67206 -24.33198,-15.95796 -38.54296,-13.81997 -14.52385,2.17344 -26.26789,11.47534 -33.07228,26.18698 -6.55649,14.16832 -4.33756,30.2679 5.78345,42.01469 17.80504,20.66498 32.82459,37.7507 50.41684,53.82092 7.19411,6.56726 15.89898,10.06353 25.1701,10.11076 6.01379,0.0297 15.07843,-0.64947 24.3262,-6.88037 4.04855,-2.72833 7.81955,-5.53388 9.47791,-9.81565 1.6879,-4.38203 0.11207,-9.41974 -3.84186,-12.26054 -3.83608,-2.76399 -8.87003,-2.56925 -12.52896,0.4724 -0.46048,0.38371 -0.96217,0.82685 -1.51076,1.30535 -5.74812,5.03771 -12.90102,11.30964 -27.48375,0.83243 -13.36088,-9.60301 -23.70613,-22.18855 -35.69229,-36.76425 -3.90683,-4.74858 -7.94939,-9.66225 -12.26928,-14.68238 -4.61511,-5.3565 -5.6125,-12.72704 -2.60266,-19.24138 2.62631,-5.6696 7.6956,-12.72136 16.97291,-14.10909 7.02854,-1.05737 14.90717,1.75376 19.6108,6.99852 12.15721,13.57178 24.75104,27.07265 36.9317,40.11879 5.70691,6.11275 11.41351,12.23118 17.09087,18.3676 3.1811,3.43734 6.32067,6.91562 9.50745,10.44744 6.69242,7.4121 13.60888,15.07208 20.91507,22.31869 13.18993,13.08139 29.5843,16.39469 46.18546,9.32536 7.97304,-3.40778 14.82474,-8.94166 21.55238,-17.42839 3.62928,-4.57699 2.86223,-11.26271 -1.71724,-14.90669 z"/><path d="m 283.69341,158.56819 c 6.85759,-3.25427 12.25172,-9.37881 12.76509,-16.80848 1.30427,-12.89833 -9.30675,-25.24177 -24.91641,-27.14955 -9.58399,-1.21645 -18.47768,1.62435 -24.78038,6.85112 -3.36971,2.80524 -4.27868,7.99665 -1.35747,11.65831 3.19267,3.80926 6.87525,4.47641 12.90092,1.16353 2.15985,-1.22844 5.40581,-2.25025 8.97622,-2.00237 6.73364,0.46682 8.66334,6.53801 8.47453,9.29601 -0.0296,0.40759 0.0119,9.80965 -9.47192,9.15418 l -3.5764,-0.24788 c -3.98347,-0.27186 -7.96715,3.45491 -8.26205,7.7188 -0.31886,4.53605 2.99796,8.49872 7.12294,8.78826 l 4.39664,0.30111 c 12.09844,0.83874 10.83538,11.11489 10.58169,12.75692 -0.23602,4.7247 -7.81376,12.73893 -21.32824,3.62599 -4.58557,-3.08868 -37.29188,-44.19992 -37.29188,-44.19992 -15.49728,-20.05056 -41.83004,-23.58238 -62.60938,-8.39225 -2.2838,1.67128 -3.78887,4.13405 -4.22549,6.9396 -0.43083,2.79924 0.2478,5.60469 1.91804,7.89018 1.67003,2.2855 4.13108,3.79169 6.92844,4.22863 2.81482,0.43715 5.6063,-0.24798 7.8903,-1.91947 14.17544,-10.36474 26.81059,-4.18739 33.3081,4.22285 0,0 35.11437,45.19805 44.15546,49.98767 5.86619,3.10666 11.99205,4.90198 18.218,5.33324 19.10931,1.32282 30.74696,-9.21342 33.88685,-23.6474 2.05934,-9.4613 -4.05454,-21.28489 -13.7036,-25.54908 z"/></g></svg>',
        css: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4l-2 14.5l-6 2l-6 -2l-2 -14.5z" /><path d="M8.5 8h7l-4.5 4h4l-.5 3.5l-2.5 .75l-2.5 -.75l-.1 -.5" /></svg>',
        scss: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /><path d="M12 10.523c2.46 -.826 4 -.826 4 -2.155c0 -1.366 -1.347 -1.366 -2.735 -1.366c-1.91 0 -3.352 .49 -4.537 1.748c-.848 .902 -1.027 2.449 -.153 3.307c.973 .956 3.206 1.789 2.884 3.493c-.233 1.235 -1.469 1.823 -2.617 1.202c-.782 -.424 -.454 -1.746 .626 -2.512s2.822 -.992 4.1 -.24c.98 .575 1.046 1.724 .434 2.193" /></svg>',
        studio: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="38 54 134 106" fill="none" stroke="currentColor" stroke-width="11.2" stroke-linejoin="round" stroke-linecap="round"><path d="M97.0875 138.991C96.8436 137.543 96.3873 136.127 95.8209 134.757C94.0429 130.627 90.8252 127.165 86.9074 124.954C84.445 123.506 81.6128 122.75 78.8672 122.027C76.6093 121.279 74.5402 120.185 72.8095 118.73C65.5481 112.954 65.5481 101.05 72.8095 95.2743C74.5402 93.8187 76.6093 92.725 78.8672 91.9775C81.6049 91.2536 84.445 90.5061 86.9074 89.0505C92.1233 86.1392 96.0647 80.9304 97.0875 75.0134C97.7719 69.8204 100.722 65.241 105.088 62.2432C94.334 56.6095 78.3558 60.6931 75.1696 74.5099C73.5175 81.6858 67.4441 87.2959 59.6635 88.8223C38.4064 92.9925 38.4064 121.004 59.6635 125.174C67.4362 126.7 73.5175 132.31 75.1696 139.486C78.3479 153.303 94.3261 157.395 105.088 151.753C100.722 148.747 97.7719 144.168 97.0875 138.983V138.991Z"/><path d="M150.513 88.8238C142.733 87.2974 136.659 81.6877 135.007 74.5123C131.829 60.6965 115.851 56.6053 105.088 62.2465C109.455 65.252 112.405 69.831 113.089 75.0159C113.333 76.4635 113.789 77.8797 114.356 79.2487C116.134 83.3793 119.352 86.8411 123.269 89.052C125.732 90.4996 128.564 91.2549 131.31 91.9788C133.567 92.7262 135.636 93.8198 137.367 95.2754C144.629 101.05 144.629 112.954 137.367 118.729C135.636 120.185 133.567 121.278 131.31 122.026C128.572 122.75 125.732 123.497 123.269 124.953C118.053 127.864 114.112 133.072 113.089 138.989C112.405 144.181 109.455 148.76 105.088 151.758C115.843 157.391 131.821 153.3 135.007 139.492C136.659 132.317 142.733 126.707 150.513 125.181C171.77 121.011 171.77 93.0016 150.513 88.8317V88.8238Z"/></svg>',
        own: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4" /><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z" /><path d="M9 15l2 2l4 -4" /></svg>',
        wordpress: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M9.5 9h3" /><path d="M4 9h2.5" /><path d="M11 9l3 11l4 -9" /><path d="M5.5 9l3.5 11l3 -7" /><path d="M18 11c.177 -.528 1 -1.364 1 -2.5c0 -1.78 -.776 -2.5 -1.875 -2.5c-.898 0 -1.125 .812 -1.125 1.5c0 1.5 1 2.5 1 4c0 1.5 -.5 2.5 -1 3.5" /><path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" /></svg>',
        sd: '<svg class="cc-fmt-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 14a12 12 0 0 1 12 -12v4a8 8 0 0 1 8 8a8 8 0 0 1 -8 8a4 4 0 0 1 -4 -4a4 4 0 0 1 4 -4z"/><path d="M14 16a2 2 0 1 1 -2 2"/><path d="M7 10.5h.01"/></svg>'
      };
      // [key, label, what it is, file name, its content, its type]: in the order --export-tokens lists them, each file named
      // as that command names it, so the page and the command give the same files.
      var tkJson = function (x) { return x ? JSON.stringify(x, null, 2) + '\n' : null; };
      var tkFiles = function (TF) { return [
        ['dtcg', 'DTCG', 'The tokens as W3C DTCG, every mode kept', 'tokens.json', tkJson(TF.dtcg), 'application/json'],
        ['css', 'CSS', 'CSS custom properties, each other mode a block of its own', 'tokens.css', TF.css, 'text/css'],
        ['scss', 'SCSS', 'SCSS variables, and every mode in a map', '_tokens.scss', TF.scss, 'text/x-scss'],
        ['sd', 'Style Dictionary', 'The source file Style Dictionary builds your platforms from, in its own token shape' + (TF.modes ? ', the first mode of each token' : '') + '. Style Dictionary 4 reads DTCG JSON too', 'style-dictionary.json', tkJson(TF.styleDictionary), 'application/json'],
        ['studio', 'Tokens Studio', 'Tokens Studio, each mode a set and a theme', 'tokens-studio.json', tkJson(TF.tokensStudio), 'application/json'],
        ['wordpress', 'WordPress', 'A WordPress theme.json' + (TF.modes ? ', the first mode of each token' : ''), 'theme.json', tkJson(TF.wordpress), 'application/json'],
      ].filter(function (f) { return f[4]; }); };
      // A theme's file has the theme's name in its own (tokens-classic.css), so two themes' files sit side by side.
      var tkNamed = function (file, theme) { return theme ? file.replace(/(\.\w+)$/, '-' + theme.slug + '$1') : file; };
      var TK_FILES = tkFiles(TF);
      // Two tokens at one name cannot both be in a file: the ones left out are said on each format, never lost in silence.
      var tkLeft = (TF.dropped || []).length ? '. ' + TF.dropped.length + ' left out, another token having the same name: ' + TF.dropped.join(' · ') : '';
      // One that pointed at a token left out holds the value itself, in every format. The two stylesheets leave out more,
      // since two names can come out as one there (sheetNotes, in the words --export-tokens says).
      if ((TF.valued || []).length) tkLeft += '. Written with the value itself, the token pointed at being left out: ' + TF.valued.map(function (v) { return v.token; }).join(' · ');
      // One with no value the engine could read is in no file, said the same way.
      if ((TF.unread || []).length) tkLeft += '. ' + TF.unread.length + ' left out, with no value that could be read: ' + TF.unread.join(' · ');
      var tkNotes = function (key) { return key === 'css' || key === 'scss' ? (TF.sheetNotes || []).map(function (n) { return '. ' + n; }).join('') : TF.valueNote && (key === 'sd' || key === 'studio') ? '. ' + TF.valueNote : ''; };
      var tkActs = document.createElement('div'); tkActs.className = 'cc-section-actions';
      // The menu names the files of the theme chosen, and is drawn again when another is.
      var tkMenuOf = null, tkMenu = function () {
        var theme = tkTheme(), key = theme ? theme.name : ''; if (tkMenuOf === key) return; tkMenuOf = key;
        tkActs.replaceChildren(menuButton({ id: 'cc-tk-files', aria: theme ? 'Export the tokens of ' + theme.name : 'Export the tokens', lead: DOWNLOAD_SVG, cls: 'cc-tk-dl', menuCls: 'cc-tk-menu',
          items: function () { return tkItems(tkTheme(), tkAsk()); },
          onChoose: function (k) { tkSave(k, tkTheme(), null, tkAsk()); } }));
      };
      // The formats a theme's tokens come in, and one of them saved. as(fn) runs fn with the theme on the page, for one that
      // is not the one chosen (the Themes page's).
      var tkItems = function (theme, ask) { return tkOwnItem(theme, ask).concat(TK_FILES.map(function (f) { return { key: f[0], label: f[1], sub: tkNamed(f[3], theme), icon: TK_ICONS[f[0]], title: f[2] + tkLeft + tkNotes(f[0]) }; })); };
      // The theme as the system's own files know it: the one chosen in the page (the Themes page says its own).
      var tkAsk = function () { var h = document.documentElement, own = h.hasAttribute('data-ts-theme') && tkMade() && window.CC.savedTheme ? window.CC.savedTheme() : null; return own ? tkMade().asks(own) : { key: h.getAttribute('data-brand') || '' }; };
      var tkMade = function () { return window.CC && window.CC.themes; };
      // First of all, the file the system keeps the theme in, by its real name: with what was changed here in it, ready to
      // take the old one's place. Where it cannot be given back the menu says why, and it is not to be chosen.
      var tkOwnItem = function (theme, ask) {
        var all = (DATA.tokenMaker || {}).files, isNew = ask && ask.key == null, f = all && ask && all[isNew ? ask.from || '' : ask.key]; if (!f) return [];
        if (isNew && f.why && all[''] && !all[''].why) f = all[''];
        var item = { key: 'own', label: 'Your own file', icon: TK_ICONS.own }; if (f.why) return [Object.assign(item, { off: f.why })];
        var zip = tkOwnZip(theme);
        return [Object.assign(item, isNew ? { sub: f.fresh ? f.fresh.split('{slug}').join(theme.slug) : zip, title: 'A file of its own, written like the ones you have' } : { sub: f.path ? f.path.split('/').pop() : zip, title: (f.path ? f.path : f.many + ' files, each by its own name, in a .zip') + '. Your names, order and comments, with only what changed here different' })];
      };
      var tkOwnZip = function (theme) { return (theme ? theme.slug : 'theme') + '-tokens.zip'; };
      // Made and read back by the engine's own code (own-offer.mjs). Nothing is saved where a value would come out wrong.
      var tkSaveOwn = function (now, ask, as) {
        var M = DATA.tokenMaker, named = {}, held = {}; if (!M || !M.code) return;
        try { held = (JSON.parse((document.getElementById('cc-theme-editor-data') || {}).textContent || '{}') || {}).sheets || {}; } catch (e) { held = {}; }
        (DATA.allVars || []).forEach(function (v) { if (v.var) named[v.var] = v.figma; });
        // What was set here is checked as it is for every other format: a value that is none is named, never written.
        var t = now && ask.changes ? (as ? as(function () { return tkThemeFiles(now); }) : tkThemeFiles(now)) : null, bad = ((t || {}).faults || []).filter(function (x) { return x.every; });
        if (bad.length) return notSaved(tkOwnItem(now, ask)[0].sub, 'own', bad);
        tkMake = tkMake || new Function(M.code)();
        var r = tkMake.own(Object.assign({ names: named, slug: now ? now.slug : '' }, ask), held), list = function (l) { return namePills(l.map(function (n) { return named[n] || n; })); };
        var name = esc(now ? now.name : 'The theme');
        if (!r.files) return fileNote(r.why === 'same' ? ['<b>' + name + '</b> has no file yet: it changes nothing.'] : ['Your own file of <b>' + name + '</b> was not saved.', r.why === 'mode' ? 'Your files have no ' + esc(r.names[0]) + ' mode to hold its values.' : r.why === 'value' ? 'No file says these values, a script works them out: ' + list(r.names) : r.why === 'place' ? 'Your files have no place for: ' + list(r.names) : r.why === 'read' ? 'Read back, the value was not the one set: ' + list(r.names) : 'It could not be made from your files.']);
        var css = function (p) { return /\.json$/i.test(p) ? 'application/json' : 'text/css'; }, one = r.files.length === 1 && r.files[0];
        if (one) saveFile(one.path.split('/').pop(), css(one.path), one.text); else saveFile(tkOwnZip(now), 'application/zip', zipOf(r.files.map(function (f) { return [f.path, f.text]; })));
        if (r.absent) fileNote(['Saved without what your files do not have: ' + list(r.absent)]);
      };
      var tkSave = function (k, now, as, ask) {
        if (k === 'own') { var go = function () { tkSaveOwn(now, ask, as); }; if (!needLater('tokenMaker', go)) go(); return; }
        var save = function (files) { var f = files.filter(function (x) { return x[0] === k; })[0]; if (f) saveFile(tkNamed(f[3], now), f[5], f[4]); };
        if (!now) return save(TK_FILES);
        // Each file of a theme is checked as it is made (export-check.mjs), and one with a value wrong in it is not saved:
        // the tokens are named instead, as a build stops for the system's own files.
        var made = function () {
          var t = as ? as(function () { return tkThemeFiles(now); }) : tkThemeFiles(now); if (!t) return;
          var f = tkFiles(t).filter(function (x) { return x[0] === k; })[0], bad = f && (t.faults || []).filter(function (x) { return x.every || x.file.split('/').pop() === f[3]; });
          if (bad && bad.length) return notSaved(tkNamed(f[3], now), f[1], bad); save(tkFiles(t));
        };
        if (!needLater('tokenMaker', made)) made();
      };
      if (window.CC_TK) window.CC_TK.exports = { items: function (name, ask) { return tkItems(name ? tkThemeNamed(name) : null, ask); }, save: function (k, name, as, ask) { tkSave(k, name ? tkThemeNamed(name) : null, as, ask); } };
      tkMenu();
      if (typeof MutationObserver !== 'undefined') new MutationObserver(tkMenu).observe(document.documentElement, { attributes: true, attributeFilter: ['data-brand', 'data-ts-theme'] });
      (tk.querySelector(':scope > h2') || tk).appendChild(tkActs);
    }
  }
  if (!document.getElementById('tokens')) emptyPage('tokens', null, 'Foundations', 'Tokens', 'No tokens yet', 'Every token of the system, in every mode, shows here once the system has them.', askHTML(ENGINE + ' refresh the Figma data', 'Copy the request').replace('…</code>', '</code>'), true);
  typoSoon();

