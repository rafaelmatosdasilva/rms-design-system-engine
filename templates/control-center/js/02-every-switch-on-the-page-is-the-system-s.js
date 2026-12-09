  /* ── Every switch on the page is the system's own segmented control (DATA.ui.segmented, read from its markup). With
     none (or none read yet), the page's default one (.cc-switch--default); DATA.ui.gaps says so, on the overview and in the
     Status page. ─────────────────────────────────────────────── */
  // The tokens no component uses yet: a white-label system's, kept for a brand or a component to come.
  var NOT_USED_YET = {}; (DATA.notUsedYet || []).forEach(function (n) { NOT_USED_YET[n] = true; });
  var SEG = DATA.ui && DATA.ui.segmented, RADIO = SEG && SEG.item.radio, RADIO_NO = 0;

  // A segmented control's choice slides from the option it was on to the one chosen, in every segmented control on the
  // page, the system's or the page's own (the owner's, 8 December 2026). Measured as the click lands, found again after
  // it (many controls are drawn anew on a choice), and carried across by a copy of the chosen look, on the page's quick
  // ease; never when motion is turned down.
  (function () {
    var SEGS = '.cc-switch, [data-cc-seg]';
    var opts = function (sw) { return Array.prototype.filter.call(sw.children, function (x) { return x.matches('button, label, a, [role="radio"], [role="tab"]'); }); };
    var isOn = function (x) { return x.getAttribute('aria-pressed') === 'true' || x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true' || x.classList.contains('selected') || !!x.querySelector('input:checked'); };
    var keyOf = function (sw) { return sw.getAttribute('aria-label') || sw.getAttribute('data-seg') || ''; };
    var slide = function (sw, from, to) {
      if (!to.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      var still = getComputedStyle(sw).position === 'static'; if (still) sw.style.position = 'relative';   // its own box the copy's frame, only while it glides
      // Its options at their new sizes at once (a chosen one's name opens beside its icon), so the copy glides to where the
      // choice ends, never to a size still growing, which would snap at the end (the owner's, 9 December 2026: it flickered).
      sw.classList.add('is-settled'); void sw.offsetWidth;
      var box = sw.getBoundingClientRect(), b = to.getBoundingClientRect(), cs = getComputedStyle(to);
      if (!b.width || Math.abs(from.left - b.left) < 1) { if (still) sw.style.position = ''; sw.classList.remove('is-settled'); return; }
      var g = document.createElement('span'); g.className = 'cc-switch-glide'; g.setAttribute('aria-hidden', 'true');
      g.style.cssText = 'left:' + (b.left - box.left - sw.clientLeft) + 'px;top:' + (b.top - box.top - sw.clientTop) + 'px;width:' + b.width + 'px;height:' + b.height + 'px;box-shadow:' + cs.boxShadow + ';background:' + cs.backgroundColor + ';border-radius:' + cs.borderRadius + ';';
      sw.appendChild(g); sw.classList.add('is-gliding'); to.classList.add('is-glide-to');
      var mv = (getComputedStyle(document.documentElement).getPropertyValue('--cc-move-quick') || '0.2s ease').trim(), ms = parseFloat(mv) * (/ms/.test(mv.split(' ')[0]) ? 1 : 1000) || 200, ease = mv.replace(/^\S+\s*/, '') || 'ease';
      var a = g.animate([{ translate: (from.left - b.left) + 'px ' + (from.top - b.top) + 'px', width: from.width + 'px' }, { translate: '0 0', width: b.width + 'px' }], { duration: ms, easing: ease });
      // The chosen one takes its look back at once, transitions still off, then they come back: else its outline fades in
      // again after the copy has gone, a blink at the end (the owner's, 9 December 2026).
      var done = function () { g.remove(); if (still) sw.style.position = ''; sw.classList.remove('is-gliding'); to.classList.remove('is-glide-to'); void sw.offsetWidth; sw.classList.remove('is-settled'); };
      a.onfinish = done; a.oncancel = done;
      // Drawn anew again while it glides (Tokens draws its head twice going back to its table): the glide goes on in the
      // new switch from where it had got to, never dropped halfway.
      g.__last = { left: from.left, top: from.top, width: from.width };   // drawn anew before its first frame: it starts where it began
      var key = keyOf(sw), watch = function () {
        if (!g.isConnected && !sw.isConnected) {
          var at = g.__last; var nw = Array.prototype.filter.call(document.querySelectorAll(SEGS), function (x) { return key && keyOf(x) === key && x.offsetParent; })[0];
          var on2 = nw && opts(nw).filter(isOn)[0]; if (at && on2) slide(nw, at, on2);
          return;
        }
        if (!g.isConnected) return;
        var r = g.getBoundingClientRect(); g.__last = { left: r.left, top: r.top, width: r.width };
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    };
    // The choice already made takes no click: nothing is drawn again, nothing glides or fades (the owner's, 9 December
    // 2026: choosing it again flickered). Caught first, on the document, before any switch's own handler.
    document.addEventListener('click', function (e) {
      var opt = e.target.closest && e.target.closest(':is(' + SEGS + ', .cc-view-switch) > *'); if (!opt || !opt.parentElement.matches(SEGS + ', .cc-view-switch')) return;
      if (isOn(opt)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    document.addEventListener('click', function (e) {
      var opt = e.target.closest && e.target.closest(':is(' + SEGS + ') > *'), sw = opt && opt.parentElement; if (!sw || !sw.matches(SEGS)) return;
      var list = opts(sw), was = list.filter(isOn)[0]; if (!was || was === opt) return;
      var from = was.getBoundingClientRect(), at = list.indexOf(was), key = keyOf(sw), sb = sw.getBoundingClientRect();
      // Glided as soon as the click's own handlers have run, in the same frame, before anything is painted: a frame later
      // the new choice would show at its place first and the glide jump it back (the owner's, 9 December 2026: it
      // flickered). A switch drawn anew only later is found on the next frame.
      var done = false;
      var go = function () {
        if (done) return true;
        var now = sw.isConnected ? sw : Array.prototype.filter.call(document.querySelectorAll(SEGS), function (x) { return key && keyOf(x) === key && x.offsetParent; })[0];
        if (!now) return false;
        var l2 = opts(now), on = l2.filter(isOn)[0]; if (!on || l2.indexOf(on) === at) return false;
        done = true;
        var nb = now.getBoundingClientRect();   // drawn anew, it may sit elsewhere: the choice moves with it
        slide(now, { left: from.left + nb.left - sb.left, top: from.top + nb.top - sb.top, width: from.width }, on);
        return true;
      };
      document.addEventListener('click', go, { once: true });
      requestAnimationFrame(function () { document.removeEventListener('click', go); go(); });
    }, true);
  })();
