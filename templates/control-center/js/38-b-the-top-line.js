/* ── The page's top line: its title, the i beside it and, on the pages a theme changes, the Theme choice, on one line
   that shrinks as the page scrolls. On a smaller screen it stands beside the menu button from the start. ─────────────────────────────────────────────────────────── */
(function () {
  if (document.documentElement.classList.contains('cc-embed')) return;   // a page inside a panel has the panel's own head
  var THEMED = /^(accessibility|identity|personality|tokens|components|templates|typography|prototypes|c-.+)$/, root = document.documentElement, set = function (k, v) { if (root.style.getPropertyValue(k) !== v) root.style.setProperty(k, v); };
  var flag = function (k, on) { if (root.classList.contains(k) !== !!on) root.classList.toggle(k, !!on); };
  var page = function () { return (location.hash.slice(1).split(/[?/]/)[0]) || 'status'; };
  var title = function () { var s = Array.prototype.find.call(document.querySelectorAll('#cc-main > section'), function (e) { return !e.hidden; }); return s && (s.querySelector(':scope > h2 .cc-title-words') || s.querySelector('h2 .cc-title-words') || s.querySelector('h2')); };
  var size = function () {
    var bar = document.getElementById('cc-controlbar'); if (!bar) return;
    var a = document.getElementById('mode-controls'), R = bar.getBoundingClientRect(), m = root.classList.contains('cc-top-more') && document.querySelector('.cc-more-ctl'), from = m && m.offsetWidth ? m.getBoundingClientRect().left : a.offsetWidth ? a.getBoundingClientRect().left : R.right + 8;
    set('--cc-top-w', Math.round(R.right - from) + 'px'); set('--cc-top-l', Math.round(document.getElementById('cc-main').getBoundingClientRect().left) + 'px');
    var h = title(), box = h && h.closest('h2'); if (!box) return;
    if (innerWidth > 1100 && scrollY < 2) { 
      // On the middle of the title's words, whatever holds them: the page's buttons stand there too, so all share one line.
      var words = document.createRange(), main = document.getElementById('cc-main'), t = Array.prototype.find.call(h.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); }); words.selectNodeContents(t || h);
      var r = words.getBoundingClientRect(); set('--cc-top-t', Math.round(r.top + r.height / 2 - main.getBoundingClientRect().top - parseFloat(getComputedStyle(main).paddingTop)) + 'px'); }
    move();
  };
  var move = function () {
    flag('cc-top-off', scrollY > 0 && innerWidth > 1100);   // the i goes as the title starts to shrink, before the gap between them can open
  };
  // What the page is belongs to its title: the i stands beside it, the page's own actions at the right
  var about = function () { document.querySelectorAll('#cc-main .cc-about-btn').forEach(function (b) { var h = b.closest('h2') || (b.closest('.pg-head') && b.closest('.pg-head').querySelector('h2')), w = h && h.querySelector('.cc-title-words'); if (w) { if (w.nextElementSibling !== b) w.after(b); } else if (h && b.parentNode !== h) h.appendChild(b); b.classList.add('cc-top-i'); });
    // A component's name too long for one line breaks between its words (segmentedControl, Segment), never inside one.
    document.querySelectorAll('#cc-main .pg-head > h2').forEach(function (h) { var n = h.firstChild; if (h.querySelector('wbr') || !n || n.nodeType !== 3) return; var w = n.nodeValue.split(/(?<=[a-z0-9])(?=[A-Z])/); w.slice(1).forEach(function (x) { h.insertBefore(document.createElement('wbr'), n); h.insertBefore(document.createTextNode(x), n); }); if (w.length > 1) { h.insertBefore(document.createTextNode(w[0]), h.firstChild); n.remove(); } });
  };
  // On a phone one button, More, holds what the line has no room for: the theme, About, and what the page downloads or
  // creates (the owner's, 26 December 2026). Each item is the page's own control, chosen for the person: nothing of its
  // own here. Every page has it, so About is in one place on all of them.
  var SMALL = window.matchMedia ? matchMedia('(max-width: 720px)') : { matches: false }, DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>',
    DROP = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8 2s4.5 4.6 4.5 7.6a4.5 4.5 0 0 1-9 0C3.5 6.6 8 2 8 2z"/></svg>';
  var shownPage = function () { return Array.prototype.find.call(document.querySelectorAll('#cc-main > section'), function (e) { return !e.hidden; }); };
  var acts = function () { var s = shownPage(), r = s && s.querySelector('h2 > .cc-section-actions'); return r && !r.hidden ? Array.prototype.filter.call(r.children, function (x) { return !x.hidden && (x.matches('.cc-menu-dd') || x.matches('button[aria-haspopup="dialog"]')); }) : []; };
  var held = {}, moreItems = function () {
    var out = []; held = {};
    var add = function (key, o, go) { held[key] = go; o.key = key; out.push(o); }, on = document.querySelector('.cc-brand-ctl [aria-selected="true"]');
    if (THEMED.test(page())) Array.prototype.forEach.call(document.querySelectorAll('.cc-brand-ctl .cc-dd-option[data-v]'), function (x) { add('theme:' + x.dataset.v, { label: x.getAttribute('aria-label') || x.textContent.trim(), fold: { name: document.querySelector('.cc-brand-ctl .cc-mode-label').textContent, icon: DROP, now: on ? on.getAttribute('aria-label') || on.textContent.trim() : '' } }, function () { x.click(); }); });
    var s = shownPage(), i = s && s.querySelector('h2 .cc-about-btn'); if (i) add('about', { label: 'About', icon: i.innerHTML }, function () { i.click(); });
    acts().forEach(function (x, n) {
      var b = x.matches('button') ? x : x.querySelector('[data-menu-open]'), said = b.getAttribute('aria-label');
      if (x === b) { add('act:' + n, { label: said, icon: (b.querySelector('svg') || { outerHTML: '' }).outerHTML }, function () { b.click(); }); return; }
      Array.prototype.forEach.call(x.querySelectorAll('[role="menuitem"]'), function (m, k) { var t = m.querySelector('.pg-par-status') || m, sub = m.querySelector('.pg-par-val'); add('act:' + n + ':' + k, { label: t.textContent.trim(), sub: sub ? sub.textContent.trim() : '', icon: (m.querySelector('svg') || { outerHTML: '' }).outerHTML, title: m.title, fold: { name: said, icon: (b.querySelector('svg') || { outerHTML: '' }).outerHTML } }, function () { m.click(); }); });
    });
    return out;
  };
  var more = function () {
    var bar = document.getElementById('cc-controlbar'); if (!bar || !window.CC || !window.CC.menuButton) return;
    if (!bar.querySelector('.cc-more-ctl')) bar.appendChild(window.CC.menuButton({ id: 'cc-more', aria: 'More', lead: DOTS, cls: 'cc-more-ctl', items: moreItems,
      current: function () { var o = document.querySelector('.cc-brand-ctl [aria-selected="true"]'); return THEMED.test(page()) && o ? 'theme:' + o.dataset.v : ''; }, onChoose: function (k) { if (held[k]) held[k](); } }));
    var a = acts(); document.querySelectorAll('.cc-in-more').forEach(function (x) { if (a.indexOf(x) < 0) x.classList.remove('cc-in-more'); }); a.forEach(function (x) { x.classList.add('cc-in-more'); });
    flag('cc-top-more', SMALL.matches && moreItems().length > 0);
  };
  var go = function () { about(); flag('cc-top-theme', THEMED.test(page())); more(); requestAnimationFrame(size); setTimeout(size, 300); setTimeout(about, 300); };
  document.addEventListener('cc-about-made', about); window.addEventListener('hashchange', go); window.addEventListener('scroll', function () { move(); requestAnimationFrame(move); if (scrollY < 2) requestAnimationFrame(size); }, { passive: true }); window.addEventListener('resize', function () { more(); setTimeout(size, 200); });
  // A menu open in the title: the class the page's look goes by
  var menus = function () { flag('cc-top-menu', document.querySelector('#cc-main .cc-section > h2 [aria-expanded="true"]:not(.cc-about-btn)')); };
  var start = function () { go(); new MutationObserver(menus).observe(document.getElementById('cc-main'), { attributes: true, attributeFilter: ['aria-expanded'], subtree: true }); menus(); setTimeout(go, 600); setTimeout(go, 1500); var was = null; new MutationObserver(function () { var f = root.classList.contains('cc-menu-folded'); if (f === was) return; was = f; size(); }).observe(root, { attributes: true, attributeFilter: ['class'] }); var ro = new ResizeObserver(size); ro.observe(document.getElementById('mode-controls')); window.addEventListener('cc:titled', size); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
