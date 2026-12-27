  /* ── The frame the theme editor and the token editor share: the preview at the left and what is edited in a column at the
     right, resized by its edge. A name is never cut, a level slides in from the side it is on, and the breakpoint and the
     mode are the Playground's own two controls. ───────────────────────────────────────────────────────────── */
  var FRAME_COL = 352, FRAME_KEY = 'cc-te-col', FRAMES = [];
  // The column's width, between what holds its buttons on one line and what leaves the preview 480px. Kept in this browser.
  function frameCol(n, box) {
    var max = Math.max(FRAME_COL, Math.min(640, (box ? box.clientWidth : innerWidth) - 560));
    n = Math.round(Math.max(FRAME_COL, Math.min(max, n || FRAME_COL)));
    document.documentElement.style.setProperty('--te-col', n + 'px');
    try { localStorage.setItem(FRAME_KEY, String(n)); } catch (e) { /* private window */ }
    Array.prototype.forEach.call(document.querySelectorAll('.cc-te-grip'), function (g) { g.setAttribute('aria-valuenow', n); g.setAttribute('aria-valuemax', max); });
  }
  function frameGrip(d) {
    if (!d.querySelector('.cc-ts-split') || d.querySelector(':scope > .cc-te-grip')) return;
    var g = document.createElement('div'); g.className = 'pg-panel-grip cc-te-grip'; g.tabIndex = 0; g.title = 'Drag to resize the fields. Double-click to reset.';
    g.setAttribute('role', 'separator'); g.setAttribute('aria-orientation', 'vertical'); g.setAttribute('aria-label', 'Fields width'); g.setAttribute('aria-valuemin', String(FRAME_COL));
    d.appendChild(g);
    var now = function () { return parseFloat(document.documentElement.style.getPropertyValue('--te-col')) || FRAME_COL; }, told = 0;
    var move = function (n) { frameCol(n, d); cancelAnimationFrame(told); told = requestAnimationFrame(function () { window.dispatchEvent(new Event('resize')); }); };
    g.addEventListener('pointerdown', function (e) {
      if (e.button) return; e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); g.classList.add('is-dragging'); document.documentElement.classList.add('cc-panel-dragging');
      var x = e.clientX, w = now(), go = function (v) { move(w + x - v.clientX); };
      g.addEventListener('pointermove', go);
      g.addEventListener('lostpointercapture', function () { g.removeEventListener('pointermove', go); g.classList.remove('is-dragging'); document.documentElement.classList.remove('cc-panel-dragging'); }, { once: true });
    });
    g.addEventListener('dblclick', function () { move(FRAME_COL); });
    g.addEventListener('keydown', function (e) { var k = { ArrowLeft: 16, ArrowRight: -16 }[e.key]; if (k) { e.preventDefault(); move(now() + k); } else if (e.key === 'Home') { e.preventDefault(); move(FRAME_COL); } });
    var kept = 0; try { kept = +localStorage.getItem(FRAME_KEY); } catch (e) { /* private window */ }
    frameCol(kept, d);
  }
  // A name takes the size its words have room for, from the largest down to the smallest, then runs onto a second line. Its
  // box keeps its height, so the line above it never moves.
  var FRAME_NAMES = [['#cc-theme-panel .cc-panel-head h2', 24, 16, 28], ['#cc-theme-panel .cc-ts-pick-trail', 16, 14, 22], ['#cc-whatif-panel .cc-panel-head h2', 20, 14, 28]], FRAME_PEN = null;
  function frameNames() {
    FRAME_NAMES.forEach(function (x) { Array.prototype.forEach.call(document.querySelectorAll(x[0]), function (h) {
      if (!h.offsetWidth) return;
      var set = function (k, v) { if (h.style.getPropertyValue(k) !== v) h.style.setProperty(k, v); }, trail = h.classList.contains('cc-ts-pick-trail');
      var room = trail ? h.clientWidth : h.parentNode.clientWidth, c = getComputedStyle(h), pen = FRAME_PEN || (FRAME_PEN = document.createElement('canvas').getContext('2d'));
      pen.font = c.fontWeight + ' 100px ' + c.fontFamily;
      var wide = pen.measureText(h.textContent).width / 100 + 0.02, n = Math.min(x[1], Math.floor(room / wide * 10) / 10), two = n < x[2]; if (two) n = x[2];
      set('font-size', n + 'px'); set('line-height', (two ? 20 : x[3]) + 'px'); set('white-space', two ? 'normal' : 'nowrap');
      if (!trail) set('margin-top', two ? '0px' : '2px');
    }); });
  }
  // The Playground's own two controls: a button that opens the breakpoints, and one for the mode, that turns light or dark, or
  // opens a list where both can be seen side by side. Each works the switch it stands for, which keeps the choice unseen.
  function frameSwitch(sw) {
    if (sw._stood) return; sw._stood = true;
    var bs = Array.prototype.slice.call(sw.querySelectorAll('button[data-v]')); if (bs.length < 2) return;
    var word = function (b) { return b.getAttribute('aria-label') || b.textContent.trim(); }, on = function () { return bs.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })[0]; };
    var mark = function (b) { var s = b.querySelector('svg'); if (!s) return markOf('', word(b)); s = s.cloneNode(true); s.setAttribute('class', 'cc-link-mark'); return s.outerHTML; };
    var one = function (re) { return bs.filter(function (b) { return re.test(word(b)); })[0]; }, light = one(/^light$/i), dark = one(/^dark$/i), box = document.createElement('span'), sync;
    box.className = 'cc-te-ctl';
    if (light && dark && bs.length === 2) {
      box.innerHTML = toolButton('', '');
      var t = box.firstChild; t.addEventListener('click', function () { (on() === light ? dark : light).click(); });
      sync = function () { var to = on() === light ? dark : light, say = 'Switch to ' + word(to).toLowerCase(); t.innerHTML = mark(to); t.title = say; t.setAttribute('aria-label', say); };
    } else {
      var fly = toolFlyout(light && dark ? 'Mode' : 'Breakpoint', bs.map(function (b) { return { v: b.getAttribute('data-v'), label: word(b) === 'Both' ? 'Split' : word(b), mark: mark(b) }; }), (on() || bs[0]).getAttribute('data-v'), function (v) { bs.filter(function (b) { return b.getAttribute('data-v') === v; })[0].click(); });
      box.appendChild(fly); sync = function () { var o = on(); if (o) fly._set(o.getAttribute('data-v')); };
    }
    sw.classList.add('cc-te-under'); sw.insertAdjacentElement('afterend', box); sync();
    new MutationObserver(sync).observe(sw, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
  }
  // Going into a group or a component, its level comes in from the right as the list leaves to the left, and back on the way out.
  function frameSlides(card) {
    if (card._slides) return; card._slides = true;
    var MOVE = { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' }, col = card.parentNode, tops = new WeakMap(), how = null, high = 0;
    var inside = function (l) { return Array.prototype.some.call(l, function (n) { return n.nodeType === 1 && !!n.querySelector('.cc-te-back'); }); };
    card.addEventListener('scroll', function (e) { tops.set(e.target, e.target.scrollTop); }, true);
    new MutationObserver(function (ms) {
      var out = Array.prototype.slice.call(ms[0].removedNodes), was = inside(out), now = inside(card.childNodes);
      if (was === now || !col.offsetWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) { how = card.getAttribute('data-how'); return; }
      var go = now ? 1 : -1, w = col.getBoundingClientRect().width, old = col.querySelector(':scope > .cc-te-ghost'); if (old) old.remove();
      col.classList.add('is-sliding'); clearTimeout(col._slid); col._slid = setTimeout(function () { var g = col.querySelector(':scope > .cc-te-ghost'); if (g) g.remove(); col.classList.remove('is-sliding'); }, MOVE.duration + 40);   // what left goes with the clip that held it, so a late frame never shows it over the preview
      if (out.length) {
        var g = document.createElement('div'); g.className = card.className + ' cc-te-ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true'); if (how) g.setAttribute('data-how', how);
        out.forEach(function (n) { g.appendChild(n); }); Array.prototype.forEach.call(g.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
        g.style.height = (high || col.offsetHeight) + 'px'; col.appendChild(g);
        Array.prototype.forEach.call(g.querySelectorAll('.pg-controls'), function (n) { n.scrollTop = tops.get(n) || 0; });
        g.animate([{ transform: 'none' }, { transform: 'translateX(' + -go * w + 'px)' }], MOVE).onfinish = function () { g.remove(); };
      }
      var into = card.childNodes.length ? card.children : col.querySelectorAll(':scope > .pg-inspect:not(.cc-te-ghost):not([hidden]) > *');
      Array.prototype.forEach.call(into, function (n) { n.animate([{ transform: 'translateX(' + go * w + 'px)' }, { transform: 'none' }], MOVE); });
      how = card.getAttribute('data-how');
    }).observe(card, { childList: true });
    new ResizeObserver(function () { if (card.offsetHeight) high = card.offsetHeight; }).observe(card);
  }
  // Put on a panel once it is drawn, and kept as what it holds changes.
  function editorFrame(panel) {
    var d = panel && panel.querySelector('.cc-tk-detail'); if (!d || d._frame) return; d._frame = true;
    var due = 0, look = function () {
      due = 0; if (!d.isConnected) return;
      frameGrip(d); frameNames();
      Array.prototype.forEach.call(d.querySelectorAll('.cc-ts-preview-head .cc-view-switch, .cc-wi-head .cc-view-switch'), frameSwitch);
      var card = d.querySelector('.cc-ts-pick:not(.cc-te-ghost)'); if (card) frameSlides(card);
    };
    var soon = function () { if (!due) due = requestAnimationFrame(look); };
    new MutationObserver(soon).observe(d, { childList: true, subtree: true, characterData: true });
    look(); [60, 400].forEach(function (t) { setTimeout(soon, t); });   // the panel settles before its name can be measured
    if (!FRAMES.length) { window.addEventListener('resize', frameNames); if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', frameNames); }
    FRAMES.push(1);
    // Escape on an open list closes the list, never the panel it is in.
    panel.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; var f = e.target.closest && e.target.closest('.cc-te-ctl .cc-flyout'), b = f && f.querySelector('.cc-flyout-btn[aria-expanded="true"]'); if (!b) return; e.preventDefault(); e.stopImmediatePropagation(); b.click(); }, true);
  }
