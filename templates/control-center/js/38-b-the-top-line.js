/* ── The page's top line: its title, the i beside it and, on the pages a theme changes, the Theme choice, on one line
   that shrinks as the page scrolls. ─────────────────────────────────────────────────────────── */
(function () {
  if (document.documentElement.classList.contains('cc-embed')) return;   // a page inside a panel has the panel's own head
  var THEMED = /^(accessibility|identity|personality|tokens|components|templates|typography|prototypes|c-.+)$/, root = document.documentElement, set = function (k, v) { if (root.style.getPropertyValue(k) !== v) root.style.setProperty(k, v); };
  var flag = function (k, on) { if (root.classList.contains(k) !== !!on) root.classList.toggle(k, !!on); };
  var page = function () { return (location.hash.slice(1).split(/[?/]/)[0]) || 'status'; };
  var title = function () { var s = Array.prototype.find.call(document.querySelectorAll('#cc-main > section'), function (e) { return !e.hidden; }); return s && (s.querySelector(':scope > h2 .cc-title-words') || s.querySelector('h2 .cc-title-words') || s.querySelector('h2')); };
  var size = function () {
    var bar = document.getElementById('cc-controlbar'); if (!bar) return;
    var a = document.getElementById('mode-controls'), R = bar.getBoundingClientRect(), from = a.offsetWidth ? a.getBoundingClientRect().left : R.right + 8;
    set('--cc-top-w', Math.round(R.right - from) + 'px'); set('--cc-top-l', Math.round(document.getElementById('cc-main').getBoundingClientRect().left) + 'px');
    var h = title(), box = h && h.closest('h2'); if (!box) return;
    if (innerWidth > 1100 && scrollY < 2) { var r = h.getBoundingClientRect(), main = document.getElementById('cc-main').getBoundingClientRect(); set('--cc-top-t', Math.round(r.top + r.height / 2 - main.top - 26.4) + 'px'); }
    move();
  };
  var move = function () {
    flag('cc-top-off', scrollY > 0);   // the i goes as the title starts to shrink, before the gap between them can open
    var h = title(), box = h && h.closest('h2'); if (!box) return;
    if (innerWidth > 1100) { set('--cc-top-x', '0px'); flag('cc-top-in', false); return; }
    var p = Math.max(0, Math.min(1, (56 - box.getBoundingClientRect().top) / 40)); set('--cc-top-x', Math.round(p * 52) + 'px');
    var k = h.offsetWidth ? h.getBoundingClientRect().width / h.offsetWidth : 1; flag('cc-top-in', p === 1); set('--cc-top-m', Math.round((box.offsetWidth - 52 - (parseFloat(root.style.getPropertyValue('--cc-top-w')) || 0) - 12) / (k || 1)) + 'px');
  };
  // What the page is belongs to its title: the i stands beside it, the page's own actions at the right
  var about = function () { document.querySelectorAll('#cc-main .cc-about-btn').forEach(function (b) { var h = b.closest('h2') || (b.closest('.pg-head') && b.closest('.pg-head').querySelector('h2')), w = h && h.querySelector('.cc-title-words'); if (w) { if (w.nextElementSibling !== b) w.after(b); } else if (h && b.parentNode !== h) h.appendChild(b); b.classList.add('cc-top-i'); }); };
  var go = function () { about(); flag('cc-top-theme', THEMED.test(page())); requestAnimationFrame(size); setTimeout(size, 300); setTimeout(about, 300); };
  document.addEventListener('cc-about-made', about); window.addEventListener('hashchange', go); window.addEventListener('scroll', function () { move(); requestAnimationFrame(move); }, { passive: true }); window.addEventListener('resize', function () { setTimeout(size, 200); });
  // A menu open in the title: the class the page's look goes by
  var menus = function () { flag('cc-top-menu', document.querySelector('#cc-main .cc-section > h2 [aria-expanded="true"]:not(.cc-about-btn)')); };
  var start = function () { go(); new MutationObserver(menus).observe(document.getElementById('cc-main'), { attributes: true, attributeFilter: ['aria-expanded'], subtree: true }); menus(); setTimeout(go, 600); setTimeout(go, 1500); var was = null; new MutationObserver(function () { var f = root.classList.contains('cc-menu-folded'); if (f === was) return; was = f; size(); }).observe(root, { attributes: true, attributeFilter: ['class'] }); var ro = new ResizeObserver(size); ro.observe(document.getElementById('mode-controls')); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
