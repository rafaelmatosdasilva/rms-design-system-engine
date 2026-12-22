  /* ── The page's own colour picker (the owner's, 7 December 2026): the browser's own picker cannot take the page's look,
     so a colour field (input type=color) opens this one instead. The field stays the value's home: what is picked here is
     written into it and announced with the events the browser's picker sends (input while picking, change when it
     closes), so every editor that reads a colour field works unchanged. First the system's own colours, grouped as its
     Two tabs, as Figma's own (the owner's, 7 December 2026): Custom, a square for saturation and brightness, a strip
     for hue, the hex and the browser's eyedropper where it has one; System, every colour token of the system, found
     by a search and listed by collection and group, each in the mode the field is for, since nobody knows which one
     a person means to link to. ─────────────────────────────────────────────────────────── */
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
    // Every colour token of the system with a variable the code declares: Figma's (CC.allVars), by collection and group,
    // and the Colors page's primitives Figma does not list (each name once), each with its value in the mode asked for.
    var tokenList = function (dark) {
      var out = [], seen = {};
      var pickMode = function (modes, values) { if (!values || !values.length) return null; var i = (modes || []).findIndex(function (m) { return /dark|night/i.test(m) === dark; }); return values[i < 0 ? 0 : i]; };
      var add = function (col, name, v, hex) { hex = norm(hex); if (!v || !hex || seen[name]) return; seen[name] = 1; var p = String(name).split('/'); out.push({ col: col, group: p.slice(0, -1).join('/'), leaf: p[p.length - 1], name: name, v: v, hex: hex }); };
      ((window.CC && CC.allVars) || []).forEach(function (t) { if (/colou?r/i.test(t.type || '')) add(t.collection || 'Tokens', t.figma, t.var, pickMode(t.modes, t.values)); });
      var cols = (typeof TOKENS !== 'undefined' && TOKENS && TOKENS.colors) || (window.CC && CC.tokens && CC.tokens.colors) || [];
      cols.forEach(function (g) { (g.items || []).forEach(function (t) { if (!t.primitive) return; var vs = t.values || {}; add('Primitives', (g.group ? g.group + '/' : '') + (t.figma || String(t.var).replace(/^--/, '')), t.var, dark ? vs.dark || vs.light || t.value : vs.light || t.value || vs.dark); }); });
      return out;
    };
    // A row a token, named as the Tokens table names it: its name in the code over its Figma name, each one line, cut
    // at its start so the end of the name, its own part, stays in view (the owner's, 7 December 2026).
    // The table's rule (tkExportOfPath, 11): each part of the Figma name in lower case, its words joined by dashes.
    var codeName = function (r) { if (!((window.CC && CC.allVars) || []).length) return r.v; return '--' + String(r.name).split('/').map(function (x) { return String(x).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }).filter(Boolean).join('-'); };
    var listHTML = function (rows) {
      var html = '', col = null, loops = ' ' + ((field && field.getAttribute('data-loops')) || '') + ' ';   // the tokens its editor says read this field's own (a link back would be a loop)
      rows.forEach(function (r) {
        if (r.col !== col) { col = r.col; html += '<div class="cc-cp-col">' + escC(col) + '</div>'; }
        var code = codeName(r), fig = escC(r.name).replace(/^(.*\/)/, '<span class="cc-tk-figma-g">$1</span>');
        var loop = loops.indexOf(' ' + r.v + ' ') >= 0;
        html += '<button type="button" class="cc-cp-tok' + (loop ? ' is-loop" disabled' : '"') + ' data-hex="' + r.hex + '" data-var="' + escC(r.v) + '" data-name="' + escC(r.name) + '" data-find="' + escC((r.col + ' ' + r.name + ' ' + code).toLowerCase()) + '" title="' + escC(code + '\n' + r.name + ' · ' + r.hex + (loop ? '\nIt reads this token in this mode: linked back, the two would loop' : '')) + '" aria-pressed="false"><span class="cc-cp-chip" style="background:' + r.hex + '"></span>'
          + '<span class="cc-tk-names"><span class="cc-tk-export cc-trunc-start"><bdi>' + escC(code) + '</bdi></span>' + (code !== r.name ? '<span class="cc-tk-figma cc-trunc-start"><bdi>' + fig + '</bdi></span>' : '') + (loop ? '<span class="cc-cp-loop">Reads this token</span>' : '') + '</span></button>';
      });
      return html || '<p class="cc-cp-none">The system has no colour tokens.</p>';
    };
    var lastTab = 'system';
    // The page's own search field (its mark and its clear button, as the Tokens page's group search draws them).
    var findHTML = function () {
      var ps = document.getElementById('cc-search'), smark = (ps && ps.querySelector('.cc-search-mark') || {}).outerHTML || '', cmark = (ps && ps.querySelector('.cc-search-clear') || {}).innerHTML || '';
      return '<span class="cc-search-field cc-cp-search" role="search">' + smark + '<input type="search" class="cc-input cc-cp-find" placeholder="Find a colour token" aria-label="Find a colour token" autocomplete="off" spellcheck="false"><button type="button" class="cc-btn cc-search-clear" aria-label="Clear the search" hidden>' + cmark + '</button></span>';
    };
    var pop = null, field = null, hsv = { h: 0, s: 0, v: 0 }, started = '';
    var build = function () {
      pop = document.createElement('div');
      pop.className = 'cc-cp'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Colour');
      if ('popover' in pop) pop.setAttribute('popover', 'auto');   // the top layer: over any panel, shut by Esc or a click outside
      // Its two tabs are the page's own segmented control (the system's, else the page's default), as every switch is.
      pop.innerHTML = '<div class="cc-cp-head">' + segHTML([{ v: 'system', label: 'System' }, { v: 'custom', label: 'Custom' }], 'Colour from') + '</div>'
        + '<div class="cc-cp-pane cc-cp-system" hidden>' + findHTML()
        + '<div class="cc-cp-list" role="group" aria-label="The system\'s colours"></div><p class="cc-cp-none" hidden>No colour token matches.</p></div>'
        + '<div class="cc-cp-pane cc-cp-custom">'
        + '<div class="cc-cp-sv" tabindex="0" role="slider" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100"><span class="cc-cp-sv-thumb"></span></div>'
        + '<div class="cc-cp-hue" tabindex="0" role="slider" aria-label="Hue" aria-valuemin="0" aria-valuemax="360"><span class="cc-cp-hue-thumb"></span></div>'
        + '<div class="cc-cp-row">' + (window.EyeDropper ? '<button type="button" class="cc-btn cc-btn--icon cc-cp-drop" aria-label="Pick a colour from the screen" title="Pick from the screen"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 4.5 2 2M3 13l1-3 5.5-5.5 2 2L6 12z"/><path d="m10.5 3.5 1-1a1.4 1.4 0 0 1 2 2l-1 1"/></svg></button>' : '')
        + '<span class="cc-cp-now" aria-hidden="true"></span><input type="text" class="cc-input cc-cp-hex" spellcheck="false" aria-label="Hex"></div></div>';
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
      // A colour of the system's: offered to the field's editor as that token (cc-colour-token), so it links to it rather
      // than copy its hex (the owner's, 7 December 2026). An editor that takes it says so (preventDefault); one that
      // does not gets the hex, as from the square.
      pop.querySelector('.cc-cp-list').addEventListener('click', function (e) {
        var b = e.target.closest('[data-hex]'); if (!b || !field) return;
        var h = b.getAttribute('data-hex'), ev = new CustomEvent('cc-colour-token', { bubbles: true, cancelable: true, detail: { v: b.getAttribute('data-var'), name: b.getAttribute('data-name'), hex: h } });
        field.dispatchEvent(ev); hsv = toHsv(h);
        if (ev.defaultPrevented) { field.value = h; field.setAttribute('data-linked', b.getAttribute('data-var')); send(false, true); }
        else send();
        close(true);   // a token picked, the picker done: it shuts, keeping it (the owner's, 9 December 2026)
      });
      Array.prototype.forEach.call(pop.querySelectorAll('.cc-cp-head [data-v]'), function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-v')); }); });
      var find = pop.querySelector('.cc-cp-find');
      find.addEventListener('input', function () {
        var q = find.value.trim().toLowerCase(), any = false;
        Array.prototype.forEach.call(pop.querySelectorAll('.cc-cp-tok'), function (b) { var hit = !q || b.getAttribute('data-find').indexOf(q) >= 0; b.hidden = !hit; any = any || hit; });
        // A collection's or group's name only over a token it still shows.
        var col = null;
        Array.prototype.forEach.call(pop.querySelector('.cc-cp-list').children, function (x) {
          if (x.classList.contains('cc-cp-col')) { col = x; x.hidden = true; } else if (!x.hidden && col) col.hidden = false;
        });
        pop.querySelector('.cc-cp-search .cc-search-clear').hidden = !find.value;
        pop.querySelector('.cc-cp-system > .cc-cp-none').hidden = any;
      });
      pop.querySelector('.cc-cp-search .cc-search-clear').addEventListener('click', function () { find.value = ''; find.dispatchEvent(new Event('input')); find.focus(); });
      find.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { var f = pop.querySelector('.cc-cp-tok:not([hidden])'); if (f) { e.preventDefault(); f.focus(); } } });
      pop.querySelector('.cc-cp-list').addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        var all = Array.prototype.filter.call(pop.querySelectorAll('.cc-cp-tok'), function (b) { return !b.hidden; }), i = all.indexOf(document.activeElement); if (i < 0) return;
        e.preventDefault(); if (e.key === 'ArrowUp' && i === 0) find.focus(); else (all[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, all.length - 1)]).focus();
      });
      var drop = pop.querySelector('.cc-cp-drop');
      if (drop) drop.addEventListener('click', function () { new window.EyeDropper().open().then(function (r) { var h = norm(r.sRGBHex); if (h) { hsv = toHsv(h); send(); } }).catch(function () {}); });
      pop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } });
      pop.addEventListener('toggle', function (e) { if (e.newState === 'closed' && field) finish(); });
      document.addEventListener('pointerdown', function (e) { if (field && !pop.contains(e.target) && !('popover' in pop)) close(true); }, true);
      window.addEventListener('resize', function () { if (field) place(); });
    };
    // What is picked: drawn here, written into the field and announced as the browser's picker does while it is open.
    var send = function (fromHex, quiet) {
      var h = toHex(hsv), sv = pop.querySelector('.cc-cp-sv'), hue = pop.querySelector('.cc-cp-hue');
      sv.style.setProperty('--cc-cp-hue', 'hsl(' + Math.round(hsv.h) + ' 100% 50%)');
      pop.querySelector('.cc-cp-sv-thumb').style.cssText = 'left:' + (hsv.s * 100) + '%;top:' + ((1 - hsv.v) * 100) + '%;background:' + h;
      pop.querySelector('.cc-cp-hue-thumb').style.cssText = 'left:' + (hsv.h / 360 * 100) + '%;background:hsl(' + Math.round(hsv.h) + ' 100% 50%)';
      pop.querySelector('.cc-cp-now').style.background = h;
      sv.setAttribute('aria-valuenow', Math.round(hsv.s * 100)); sv.setAttribute('aria-valuetext', 'Saturation ' + Math.round(hsv.s * 100) + '%, brightness ' + Math.round(hsv.v * 100) + '%');
      hue.setAttribute('aria-valuenow', Math.round(hsv.h)); hue.setAttribute('aria-valuetext', Math.round(hsv.h) + ' degrees');
      if (!fromHex) pop.querySelector('.cc-cp-hex').value = h;
      if (!quiet && field) { field.removeAttribute('data-linked'); if (field.value !== h) { field.value = h; field.dispatchEvent(new Event('input', { bubbles: true })); } }
      var link = field && field.getAttribute('data-linked');   // the token the field links to, as its editor marks it
      Array.prototype.forEach.call(pop.querySelectorAll('.cc-cp-tok'), function (b) { b.setAttribute('aria-pressed', String(!!link && b.getAttribute('data-var') === link)); });
    };
    var tab = function (t) {
      lastTab = t;
      Array.prototype.forEach.call(pop.querySelectorAll('.cc-cp-head [data-v]'), function (b) { segSelect(b, b.getAttribute('data-v') === t); });
      pop.querySelector('.cc-cp-system').hidden = t !== 'system'; pop.querySelector('.cc-cp-custom').hidden = t !== 'custom';
      if (field) place();
    };
    var place = function () {
      var r = (field.closest('.cc-ts-colour') || field).getBoundingClientRect(), gap = 6;
      // As wide as its field, never narrower than 20rem (the owner's, 7 December 2026), inside the window.
      pop.style.width = Math.min(Math.max(r.width, 20 * parseFloat(getComputedStyle(document.documentElement).fontSize || 16)), innerWidth - 16) + 'px';
      // The token list as tall as the window lets it be (the owner's, 7 December 2026): up to 32rem, on whichever side of
      // the field has more room, the rest of the picker kept whole.
      var list = pop.querySelector('.cc-cp-list'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize || 16);
      if (list) { list.style.maxHeight = ''; var rest = pop.offsetHeight - list.offsetHeight, room = Math.max(innerHeight - r.bottom, r.top) - gap - 16; list.style.maxHeight = Math.max(10 * rem, Math.min(32 * rem, room - rest)) + 'px'; }
      var w = pop.offsetWidth, ht = pop.offsetHeight;
      var top = r.bottom + gap; if (top + ht > innerHeight - 8 && r.top > innerHeight - r.bottom) top = r.top - gap - ht;   /* above when the room is there */
      pop.style.left = clamp(r.left, 8, innerWidth - w - 8) + 'px'; pop.style.top = clamp(top, 8, innerHeight - ht - 8) + 'px';
    };
    var open = function (input) {
      if (!pop) build();
      if (field) finish();
      field = input; started = norm(input.value) || '#000000'; hsv = toHsv(started);
      input.dispatchEvent(new CustomEvent('cc-colour-open', { bubbles: true }));   // its editor keeps what it had, for Esc
      var modal = null; try { modal = input.closest('dialog:modal'); } catch (e) { /* a browser without :modal */ }
      var host = modal || document.querySelector('.cc-layout') || document.body;   // in the page's chrome, so it takes its face and sizes as every popup of the page does if (pop.parentNode !== host) host.appendChild(pop);   // inside a modal dialog (or it would be inert), never inside a panel, whose own rules it would take
      // The mode the field is for: its own (data-mode, or its tag's word), else the page's.
      var box = input.closest('.cc-ts-colour'), tag = box && box.querySelector('.cc-ts-mode-tag');
      var mode = (input.getAttribute('data-mode') || (tag && tag.textContent) || '').toLowerCase();
      var dark = mode ? /dark|night/.test(mode) : document.documentElement.getAttribute('data-cc-scheme') === 'dark';
      pop.querySelector('.cc-cp-list').innerHTML = listHTML(tokenList(dark));
      var find = pop.querySelector('.cc-cp-find'); find.value = ''; find.dispatchEvent(new Event('input'));
      // On System when the field links to a token already, else the tab last used.
      // It always opens on the system's colours, first of its tabs (the owner's, 21 December 2026): a colour of the
      // system is the one meant, a custom one the exception.
      tab('system');
      if ('popover' in pop) { try { pop.showPopover(); } catch (e) {} } else pop.style.display = 'flex';
      place(); send(false, true);
      var on = pop.querySelector('.cc-cp-tok[aria-pressed="true"]');
      if (lastTab === 'system') { if (on) on.scrollIntoView({ block: 'center' }); (on || find).focus({ preventScroll: true }); }
      else pop.querySelector('.cc-cp-sv').focus({ preventScroll: true });
    };
    // Shut: kept (change sent) or, with Esc, back to the colour it opened on.
    var finish = function () {
      var f = field; field = null; if (!f) return;
      f.dispatchEvent(new Event('change', { bubbles: true }));
      if (document.activeElement === document.body || (pop && pop.contains(document.activeElement))) f.focus({ preventScroll: true });
    };
    var close = function (keep) {
      if (!field) return;
      if (!keep) {
        // Back to what it opened on: its editor's own (a link it had included) when it keeps one, else the colour.
        var back = new CustomEvent('cc-colour-revert', { bubbles: true, cancelable: true });
        field.dispatchEvent(back);
        if (back.defaultPrevented) field.value = started;
        else if (field.value !== started) { field.value = started; field.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      if ('popover' in pop) { try { pop.hidePopover(); } catch (e) {} finish(); } else { pop.style.display = 'none'; finish(); }
    };
    var mine = function (t) { return t && t.tagName === 'INPUT' && t.type === 'color' && !t.disabled && !t.hasAttribute('data-native'); };
    // The field's own click (a label's click reaches it too) and the keys that open the browser's picker open this one.
    document.addEventListener('click', function (e) { if (!mine(e.target)) return; e.preventDefault(); if (field === e.target) close(true); else open(e.target); }, true);
    document.addEventListener('keydown', function (e) { if (!mine(e.target) || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); open(e.target); }, true);
    if (window.CC) CC.colourPicker = { open: open, close: close };
  })();
