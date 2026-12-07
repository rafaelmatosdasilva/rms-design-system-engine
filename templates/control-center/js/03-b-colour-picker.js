  /* ── The page's own colour picker (the owner's, 7 December 2026): the browser's own picker cannot take the page's look,
     so a colour field (input type=color) opens this one instead. The field stays the value's home: what is picked here is
     written into it and announced with the events the browser's picker sends (input while picking, change when it
     closes), so every editor that reads a colour field works unchanged. First the system's own colours, grouped as its
     Colors page, each in the mode the field is for; then a square for saturation and brightness, a strip for hue, the
     hex, and the browser's eyedropper where it has one. ─────────────────────────────────────────────────────────── */
  (function () {
    if (typeof document === 'undefined' || typeof window === 'undefined' || !document.addEventListener) return;   // a page with no browser around it (the tests' own) has no picker to open
    var escC = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
    var HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
    var norm = function (h) { var m = HEX.exec(String(h || '').trim()); if (!m) return null; var s = m[1]; if (s.length === 3) s = s.replace(/./g, '$&$&'); return '#' + s.toLowerCase(); };
    var toHsv = function (hex) {
      var n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
      if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
    };
    var toHex = function (c) {
      var f = function (k) { var x = (k + c.h / 60) % 6; return c.v - c.v * c.s * Math.max(0, Math.min(x, 4 - x, 1)); };
      return '#' + [f(5), f(3), f(1)].map(function (x) { return ('0' + Math.round(x * 255).toString(16)).slice(-2); }).join('');
    };
    // The system's colours (its Colors page's groups), each with its value in the mode asked for.
    var groups = function (dark) {
      var cols = (typeof TOKENS !== 'undefined' && TOKENS && TOKENS.colors) || (window.CC && CC.tokens && CC.tokens.colors) || [];
      return cols.map(function (g) {
        var items = (g.items || []).map(function (t) { var v = t.values || {}, val = norm(dark ? v.dark || v.light || t.value : v.light || t.value || v.dark); return val ? { name: t.figma || String(t.var || '').replace(/^--/, ''), hex: val } : null; }).filter(Boolean);
        return { name: g.group || g.name || '', items: items };
      }).filter(function (g) { return g.items.length; });
    };
    var pop = null, field = null, hsv = { h: 0, s: 0, v: 0 }, started = '';
    var build = function () {
      pop = document.createElement('div');
      pop.className = 'cc-cp'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Colour');
      if ('popover' in pop) pop.setAttribute('popover', 'auto');   // the top layer: over any panel, shut by Esc or a click outside
      pop.innerHTML = '<div class="cc-cp-swatches"></div>'
        + '<div class="cc-cp-sv" tabindex="0" role="slider" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100"><span class="cc-cp-sv-thumb"></span></div>'
        + '<div class="cc-cp-hue" tabindex="0" role="slider" aria-label="Hue" aria-valuemin="0" aria-valuemax="360"><span class="cc-cp-hue-thumb"></span></div>'
        + '<div class="cc-cp-row">' + (window.EyeDropper ? '<button type="button" class="cc-btn cc-btn--icon cc-cp-drop" aria-label="Pick a colour from the screen" title="Pick from the screen"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 4.5 2 2M3 13l1-3 5.5-5.5 2 2L6 12z"/><path d="m10.5 3.5 1-1a1.4 1.4 0 0 1 2 2l-1 1"/></svg></button>' : '')
        + '<span class="cc-cp-now" aria-hidden="true"></span><input type="text" class="cc-input cc-cp-hex" spellcheck="false" aria-label="Hex"></div>';
      document.body.appendChild(pop);
      // Its own hex field's events stay inside it: an editor around it (a dialog it sits in) hears only the colour field's.
      ['input', 'change'].forEach(function (t) { pop.addEventListener(t, function (e) { e.stopPropagation(); }); });
      var sv = pop.querySelector('.cc-cp-sv'), hue = pop.querySelector('.cc-cp-hue'), hexIn = pop.querySelector('.cc-cp-hex');
      var drag = function (el, at) {
        el.addEventListener('pointerdown', function (e) {
          e.preventDefault(); el.focus(); el.setPointerCapture(e.pointerId);
          var go = function (ev) { var r = el.getBoundingClientRect(); at(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); };
          go(e);
          var mv = function (ev) { go(ev); }, up = function () { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
          el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
        });
      };
      drag(sv, function (x, y) { hsv.s = x; hsv.v = 1 - y; send(); });
      drag(hue, function (x) { hsv.h = x * 360; send(); });
      sv.addEventListener('keydown', function (e) {
        var st = e.shiftKey ? 0.1 : 0.01, k = e.key;
        if (k === 'ArrowLeft') hsv.s -= st; else if (k === 'ArrowRight') hsv.s += st; else if (k === 'ArrowUp') hsv.v += st; else if (k === 'ArrowDown') hsv.v -= st; else return;
        e.preventDefault(); hsv.s = clamp(hsv.s, 0, 1); hsv.v = clamp(hsv.v, 0, 1); send();
      });
      hue.addEventListener('keydown', function (e) {
        var st = e.shiftKey ? 10 : 1, k = e.key;
        if (k === 'ArrowLeft' || k === 'ArrowDown') hsv.h -= st; else if (k === 'ArrowRight' || k === 'ArrowUp') hsv.h += st; else if (k === 'Home') hsv.h = 0; else if (k === 'End') hsv.h = 359; else return;
        e.preventDefault(); hsv.h = clamp(hsv.h, 0, 359.9); send();
      });
      hexIn.addEventListener('input', function () { var h = norm(hexIn.value); if (h) { hsv = toHsv(h); send(true); } });
      hexIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); close(true); } });
      pop.querySelector('.cc-cp-swatches').addEventListener('click', function (e) { var b = e.target.closest('[data-hex]'); if (!b) return; hsv = toHsv(b.getAttribute('data-hex')); send(); });
      var drop = pop.querySelector('.cc-cp-drop');
      if (drop) drop.addEventListener('click', function () { new window.EyeDropper().open().then(function (r) { var h = norm(r.sRGBHex); if (h) { hsv = toHsv(h); send(); } }).catch(function () {}); });
      pop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } });
      pop.addEventListener('toggle', function (e) { if (e.newState === 'closed' && field) finish(); });
      document.addEventListener('pointerdown', function (e) { if (field && !pop.contains(e.target) && !('popover' in pop)) close(true); }, true);
      window.addEventListener('resize', function () { if (field) place(); });
    };
    // What is picked: drawn here, written into the field and announced as the browser's picker does while it is open.
    var send = function (fromHex) {
      var h = toHex(hsv), sv = pop.querySelector('.cc-cp-sv'), hue = pop.querySelector('.cc-cp-hue');
      sv.style.setProperty('--cc-cp-hue', 'hsl(' + Math.round(hsv.h) + ' 100% 50%)');
      pop.querySelector('.cc-cp-sv-thumb').style.cssText = 'left:' + (hsv.s * 100) + '%;top:' + ((1 - hsv.v) * 100) + '%;background:' + h;
      pop.querySelector('.cc-cp-hue-thumb').style.cssText = 'left:' + (hsv.h / 360 * 100) + '%;background:hsl(' + Math.round(hsv.h) + ' 100% 50%)';
      pop.querySelector('.cc-cp-now').style.background = h;
      sv.setAttribute('aria-valuenow', Math.round(hsv.s * 100)); sv.setAttribute('aria-valuetext', 'Saturation ' + Math.round(hsv.s * 100) + '%, brightness ' + Math.round(hsv.v * 100) + '%');
      hue.setAttribute('aria-valuenow', Math.round(hsv.h)); hue.setAttribute('aria-valuetext', Math.round(hsv.h) + ' degrees');
      if (!fromHex) pop.querySelector('.cc-cp-hex').value = h;
      Array.prototype.forEach.call(pop.querySelectorAll('[data-hex]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-hex') === h)); });
      if (field && field.value !== h) { field.value = h; field.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    var place = function () {
      var r = (field.closest('.cc-ts-colour') || field).getBoundingClientRect(), w = pop.offsetWidth, ht = pop.offsetHeight, gap = 6;
      var top = r.bottom + gap; if (top + ht > innerHeight - 8 && r.top - gap - ht > 8) top = r.top - gap - ht;
      pop.style.left = clamp(r.left, 8, innerWidth - w - 8) + 'px'; pop.style.top = clamp(top, 8, innerHeight - ht - 8) + 'px';
    };
    var open = function (input) {
      if (!pop) build();
      if (field) finish();
      field = input; started = norm(input.value) || '#000000'; hsv = toHsv(started);
      var host = input.closest('dialog[open]') || document.body; if (pop.parentNode !== host) host.appendChild(pop);   // inside a modal dialog, or it would be inert
      // The mode the field is for: its own (data-mode, or its tag's word), else the page's.
      var box = input.closest('.cc-ts-colour'), tag = box && box.querySelector('.cc-ts-mode-tag');
      var mode = (input.getAttribute('data-mode') || (tag && tag.textContent) || '').toLowerCase();
      var dark = mode ? /dark|night/.test(mode) : document.documentElement.getAttribute('data-cc-scheme') === 'dark';
      pop.querySelector('.cc-cp-swatches').innerHTML = groups(dark).map(function (g) {
        return '<div class="cc-cp-group">' + (g.name ? '<span class="cc-cp-group-name">' + escC(g.name) + '</span>' : '') + '<div class="cc-cp-grid">'
          + g.items.map(function (t) { return '<button type="button" class="cc-cp-swatch" data-hex="' + t.hex + '" style="--cc-cp-c:' + t.hex + '" title="' + escC(t.name + ' · ' + t.hex) + '" aria-label="' + escC(t.name + ', ' + t.hex) + '" aria-pressed="false"></button>'; }).join('')
          + '</div></div>';
      }).join('');
      if ('popover' in pop) { try { pop.showPopover(); } catch (e) {} } else pop.style.display = 'flex';
      place(); send();
      var on = pop.querySelector('.cc-cp-swatch[aria-pressed="true"]');
      (on || pop.querySelector('.cc-cp-sv')).focus({ preventScroll: true });
    };
    // Shut: kept (change sent) or, with Esc, back to the colour it opened on.
    var finish = function () {
      var f = field; field = null; if (!f) return;
      f.dispatchEvent(new Event('change', { bubbles: true }));
      if (document.activeElement === document.body || (pop && pop.contains(document.activeElement))) f.focus({ preventScroll: true });
    };
    var close = function (keep) {
      if (!field) return;
      if (!keep && field.value !== started) { field.value = started; field.dispatchEvent(new Event('input', { bubbles: true })); }
      if ('popover' in pop) { try { pop.hidePopover(); } catch (e) {} finish(); } else { pop.style.display = 'none'; finish(); }
    };
    var mine = function (t) { return t && t.tagName === 'INPUT' && t.type === 'color' && !t.disabled && !t.hasAttribute('data-native'); };
    // The field's own click (a label's click reaches it too) and the keys that open the browser's picker open this one.
    document.addEventListener('click', function (e) { if (!mine(e.target)) return; e.preventDefault(); if (field === e.target) close(true); else open(e.target); }, true);
    document.addEventListener('keydown', function (e) { if (!mine(e.target) || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); open(e.target); }, true);
    if (window.CC) CC.colourPicker = { open: open, close: close };
  })();
