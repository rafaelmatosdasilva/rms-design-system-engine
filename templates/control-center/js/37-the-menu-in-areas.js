/* ── The menu in areas (the owner's, taken up 1 December 2026): one list of every area, and a rail of icons
   that are shortcuts into it. Built from the menu the page already wrote (#cc-nav: its group names and links), once every page is in,
   so every page, link and address stays as it is. ─────────────────────────────────────────────────────────── */
(function () {
  var side = document.getElementById('cc-sidebar'), nav = document.getElementById('cc-nav');
  // A page opened inside a side panel (?embed) shows the page alone: no menu, no rail.
  if (!side || !nav || side.querySelector('.cc-rail') || document.documentElement.classList.contains('cc-embed')) return;
  var esc = CC.esc;   // the page's own (00-start.js, through window.CC): this script runs outside the page's one scope
  // The six areas (the owner's, 3 December 2026): Audit, what the engine finds in the system · Foundations · Components ·
  // Templates, a page each · Activity, what changed and what was decided · Adoption, what is made with the system and
  // what it is asked for.
  var ICON = {
    audit: '<circle cx="12" cy="12" r="9.5" stroke-dasharray="5.1 2.36"/><path d="m8.2 12.2 2.7 2.7 5.1-5.5"/>',   // a check in a dashed ring: every check the system runs; long dashes, so it weighs as the other marks do (eight of them round the ring), 2px wider than the other rings, as it reads smaller (the owner's, 3 December 2026: no shield, that reads as security)
    brand: '<path d="M6.5 4h11L21 9l-9 11L3 9Z"/><path d="M3 9h18"/><path d="M9.5 4 8 9l4 11 4-11-1.5-5"/>',   // a cut gem: the system as a brand, its own mark apart from Identity's (the owner's, 3 December 2026)
    foundations: '<path d="M12 3 21 7.5 12 12 3 7.5Z"/><path d="M3 12l9 4.5 9-4.5"/><path d="M3 16.5l9 4.5 9-4.5"/>',
    components: '<path d="M12 2.5l3.3 3.3L12 9.1 8.7 5.8zM5.8 8.7 9.1 12l-3.3 3.3L2.5 12zM18.2 8.7 21.5 12l-3.3 3.3L14.9 12zM12 14.9l3.3 3.3-3.3 3.3-3.3-3.3z"/>',
    activity: '<circle cx="6" cy="6.75" r="2.25"/><circle cx="6" cy="17.25" r="2.25"/><path d="M11.25 6.75h9M11.25 17.25h9M11.25 12h6"/>',   // who changed what: History's mark until 3 December 2026, the area's since (the owner's)
    adoption: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>'   // a target: the system reaching the products it is for (the owner's, 3 December 2026)
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>'; };
  var AREAS = [
    { id: 'audit', label: 'Audit' }, { id: 'foundations', label: 'Foundations' }, { id: 'brand', label: 'Brand' }, { id: 'activity', label: 'Activity' }, { id: 'adoption', label: 'Adoption' }
  ];
  var BY = {}; AREAS.forEach(function (a) { BY[a.id] = a; a.links = []; a.count = ''; });
  // The pages that belong to an area by their address, in the area's order; every other link follows the group name
  // above it (Foundations, Components, Templates). A page not built for this system is simply not there.
  var PAGE_AREA = {}, PAGE_ORDER = {};
  [['audit', ['index', 'status', 'rules', 'accessibility', 'documentation']], ['foundations', ['identity', 'tokens', 'components', 'templates', 'typography', 'iconography', 'motion']], ['brand', ['themes']],   // Foundations in the owner's order, Identity first: the whole system at a glance (6 December 2026), then Brand
    ['activity', ['decisions', 'history']], ['adoption', ['prototypes', 'requests', 'usage']]].forEach(function (p) {
    p[1].forEach(function (id, i) { PAGE_AREA[id] = p[0]; PAGE_ORDER[id] = i; });
  });
  var at = BY.audit;
  Array.prototype.slice.call(nav.children).forEach(function (el) {
    if (el.classList.contains('cc-nav-label')) {
      var t = el.textContent.trim(), m = /\((\d+)\)\s*$/.exec(t), name = t.replace(/\s*\(\d+\)\s*$/, '').toLowerCase();
      if (BY[name]) { at = BY[name]; if (m) at.count = m[1]; }   // a group with no area of its own (Components) counts nothing here
      el.remove(); return;
    }
    if (el.tagName !== 'A') return;
    var id = (el.getAttribute('href') || '').slice(1);
    // A component's and a template's page open from the cards of Components and Templates, so they have no link of
    // their own in the menu (the owner's, 3 December 2026): theirs is kept off it, for the router.
    if (/^(c|template)-/.test(id)) return;
    (PAGE_AREA[id] ? BY[PAGE_AREA[id]] : at).links.push(el);
  });
  AREAS.forEach(function (a) {
    var o = function (l) { var k = PAGE_ORDER[(l.getAttribute('href') || '').slice(1)]; return k == null ? 1e3 : k; };
    a.links = a.links.map(function (l, i) { return [l, i]; }).sort(function (x, y) { return o(x[0]) - o(y[0]) || x[1] - y[1]; }).map(function (x) { return x[0]; });
  });
  var shown = AREAS.filter(function (a) { return a.links.length; });
  if (shown.length < 2) return;
  // The layout: the rail at the menu's left, the list column beside it holding the menu's head and the area's list.
  var rail = document.createElement('div'); rail.className = 'cc-rail'; rail.setAttribute('role', 'tablist'); rail.setAttribute('aria-label', 'Areas');
  var col = document.createElement('div'); col.className = 'cc-areas-col';
  var head = side.querySelector('.cc-sidebar-header');
  // The menu's head is one stripe across the whole menu, over the rail and the list, its title where the list's words
  // start (the owner's, 1 December 2026); the rail and the list sit side by side under it.
  var body = document.createElement('div'); body.className = 'cc-side-body';
  body.appendChild(rail); body.appendChild(col);
  if (head) { side.insertBefore(head, side.firstChild); side.insertBefore(body, head.nextSibling); } else side.insertBefore(body, side.firstChild);
  // The title's fit to one line measured again now it has its place (00-start.js fits it on every resize).
  // The page's top bar is as tall as the menu's head, so the line under the search runs on from the head's line as one
  // (the owner's, 1 December 2026).
  var stripeH = null, syncBar = function () { if (!head || !head.offsetParent || head.matches('.is-mono')) return; var v = head.getBoundingClientRect().height + 'px'; if (v !== stripeH) { stripeH = v; document.documentElement.style.setProperty('--cc-stripe-h', v); } };   // set only when it changed
  syncBar(); addEventListener('resize', syncBar); addEventListener('cc:bars', syncBar);
  // Heard as cc:bars, where the bars and the menu's name are measured (never a resize, which runs every resize listener).
  var refit = function () { window.dispatchEvent(new Event('cc:bars')); };
  requestAnimationFrame(refit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit); addEventListener('load', refit);
  // The page's light and dark button belongs to the menu: at the top of the rail, above the areas (the owner's,
  // 1 December 2026). Moved as it is, so it keeps its own behaviour.
  var scheme = document.querySelector('#mode-controls .cc-mode-ctl--toggle');
  // One list, as the menu always was, in today's order: each area a section whose title stays at the top while it
  // scrolls, a page of one area listed as itself. The rail's icons
  // are shortcuts into it, the icon of the section in view lit (the owner's, 1 December 2026: the areas in their own
  // lists and the hover previews made the menu hard to find one's way in).
  // An area folded or unfolded, kept on this device.
  var SHUT_KEY = 'cc-menu-shut', SHUT = (function () { try { return JSON.parse(localStorage.getItem(SHUT_KEY) || '[]') || []; } catch (e) { return []; } })();
  var CHEV_DOWN = '<svg class="cc-area-chev" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
  // Folding and unfolding ease the list's height (the owner's, 3 December 2026), at once with reduced motion.
  var calm = function () { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var fold = function (list, on, ease) {
    clearTimeout(list._t); if (list._end) list.removeEventListener('transitionend', list._end);
    var done = function () { if (list._end) list.removeEventListener('transitionend', list._end); list._end = null; clearTimeout(list._t); list.hidden = on; list.style.height = ''; list.classList.remove('is-folding'); list.style.paddingBottom = ''; list.style.overflow = ''; room(); };
    if (!ease || calm() || !list.offsetParent && on) { done(); return; }
    list.hidden = false; list.style.height = ''; list.style.paddingBottom = '';
    var full = list.offsetHeight;
    list.classList.add('is-folding'); list.style.overflow = 'hidden';
    list.style.height = (on ? full : 0) + 'px'; if (!on) list.style.paddingBottom = '0px';
    void list.offsetHeight;
    list.style.height = (on ? 0 : full) + 'px'; list.style.paddingBottom = on ? '0px' : '';
    list._end = function (e) { if (e.target === list && e.propertyName === 'height') done(); };
    list.addEventListener('transitionend', list._end); list._t = setTimeout(done, 450);   // in case the transition never ends (a hidden tab)
  };
  var shut = function (a, on, keep) {
    a.box.classList.toggle('is-shut', on); fold(a.list, on, keep); a.box.querySelector('.cc-area-toggle').setAttribute('aria-expanded', String(!on));
    var i = SHUT.indexOf(a.id); if (on && i < 0) SHUT.push(a.id); if (!on && i >= 0) SHUT.splice(i, 1);
    if (keep) try { if (SHUT.length) localStorage.setItem(SHUT_KEY, JSON.stringify(SHUT)); else localStorage.removeItem(SHUT_KEY); } catch (e) {}
  };
  // Room after the last area, so any area's title can reach the top of the list when its icon is clicked (the
  // owner's, 3 December 2026: the last areas stopped short, their title halfway down).
  var room = function () {
    if (!shown.length || !shown[shown.length - 1].box) return;
    var need = Math.max(0, col.clientHeight - shown[shown.length - 1].box.offsetHeight + 1);   // +1: the icon scrolls 1px past an area's line, the last one's too
    var v = need ? need + 'px' : ''; if (stack.style.paddingBottom !== v) stack.style.paddingBottom = v;
  };
  var stack = document.createElement('div'); stack.className = 'cc-areas'; col.appendChild(stack); col.appendChild(nav); nav.hidden = true;
  shown.forEach(function (a, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cc-rail-btn'; b.dataset.area = a.id; b.setAttribute('aria-label', a.label); b.title = a.label;
    b.innerHTML = '<span class="cc-rail-ic">' + svg(a.id) + '</span><span class="cc-rail-lb" aria-hidden="true">' + esc(a.label) + '</span>';
    a.btn = b; a.i = i; rail.appendChild(b);
    // Every area folds and unfolds from its name, kept on this device (the owner's, 3 December 2026). No list has a
    // search of its own: the page's search finds every component (the owner's, 1 December 2026).
    var box = document.createElement('div'); box.className = 'cc-area'; box.dataset.area = a.id;
    box.innerHTML = '<div class="cc-area-head"><button type="button" class="cc-area-title cc-area-toggle" aria-expanded="true" aria-controls="cc-area-list-' + a.id + '">' + CHEV_DOWN + '<span class="cc-area-name">' + esc(a.label) + '</span><span class="cc-area-end">' + (a.count ? '<span class="cc-area-count">' + esc(a.count) + '</span>' : '') + '</span></button></div>';
    var list = document.createElement('div'); list.className = 'cc-area-list cc-nav'; list.id = 'cc-area-list-' + a.id;
    // Every link as the page wrote it: one it keeps hidden (a page it has no content for) stays hidden, never invented.
    a.links.forEach(function (l) { if (l.hidden) l.dataset.menuKept = '1'; list.appendChild(l); }); box.appendChild(list);
    a.box = box; a.list = list; stack.appendChild(box);
    box.querySelector('.cc-area-toggle').addEventListener('click', function () { shut(a, !box.classList.contains('is-shut'), true); });
  });
  shown.forEach(function (a) { if (SHUT.indexOf(a.id) >= 0) shut(a, true, false); });
  room(); addEventListener('resize', room); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(room).observe(col);
  // The light and dark choice at the rail's foot, as one of the rail's own buttons, named Mode under its icon when the
  // names show (the owner's, 1 December 2026). It presses the page's own light and dark button, which stays, hidden.
  if (scheme) {
    var sb = scheme.querySelector('button');
    var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'cc-rail-btn cc-rail-mode';
    mb.innerHTML = '<span class="cc-rail-ic">' + (sb ? sb.innerHTML : '') + '</span><span class="cc-rail-lb" aria-hidden="true">Mode</span>';
    // Its icon follows the page's button, which says the mode a click goes to (a sun or a moon, the owner's, 7 December 2026).
    var say = function () { var l = sb && sb.getAttribute('aria-label') || 'Mode'; mb.setAttribute('aria-label', l); mb.title = l; var ic = mb.querySelector('.cc-rail-ic'); if (sb && ic && ic.innerHTML !== sb.innerHTML) ic.innerHTML = sb.innerHTML; };
    mb.addEventListener('click', function () { if (sb) { sb.click(); say(); } });
    if (sb) new MutationObserver(say).observe(sb, { attributes: true, attributeFilter: ['aria-label'] });
    say(); scheme.hidden = true; rail.appendChild(mb);
  }
  // The open page: its area's Components opened when it is a component, its link brought into view.
  var pageId = function () { return decodeURIComponent(location.hash.slice(1).split(/[\/?]/)[0] || 'status'); };
  // A component's page is under Components, a template's under Templates: their link is lit while it is open.
  var parentOf = function (id) { return /^c-/.test(id) ? 'components' : /^template-/.test(id) ? 'templates' : null; };
  var litParent = function () {
    var p = parentOf(pageId());
    Array.prototype.forEach.call(col.querySelectorAll('a[href="#components"], a[href="#templates"]'), function (l) {
      var on = !!p && l.getAttribute('href') === '#' + p;
      if (on) { l.classList.add('active'); l.setAttribute('aria-current', 'page'); } else if (p) { l.classList.remove('active'); l.removeAttribute('aria-current'); }
    });
  };
  // The router marks the menu's links as it opens a page, a component's page later than the others (it is drawn when
  // first opened): the parent's mark is put back whenever the router takes it off.
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function () { var p = parentOf(pageId()), l = p && col.querySelector('a[href="#' + p + '"]'); if (l && !l.classList.contains('active')) litParent(); })
    .observe(col, { subtree: true, attributes: true, attributeFilter: ['class'] });
  var areaOf = function (id) {
    id = parentOf(id) || id;
    for (var i = 0; i < shown.length; i++) { var a = shown[i]; if (a.links.some(function (l) { return l.getAttribute('href') === '#' + id; })) return a; }
    return null;
  };
  // A page opened from the menu itself leaves the menu where it was scrolled: only the page opens at its top (the
  // owner's, 1 December 2026). Opened from anywhere else, the menu brings its link into view.
  var fromMenu = false; col.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) fromMenu = true; }, true);
  // A page opened from elsewhere unfolds its area, so its link shows.
  var reveal = function () { litParent(); var a = areaOf(pageId()); if (!a) return; aimed = a; if (fromMenu) { fromMenu = false; lit(); return; } if (a.box.classList.contains('is-shut')) shut(a, false, true); var l = a.box.querySelector('a.active'); if (l) { var lr = l.getBoundingClientRect(), cr = col.getBoundingClientRect(); var head = a.box.querySelector('.cc-area-head'), under = cr.top + (head ? head.getBoundingClientRect().height : 0); if (lr.bottom <= under || lr.top >= cr.bottom) col.scrollTop += lr.top - cr.top - cr.height / 3; } lit(); };   // moved only when its link is out of sight (under its area's stuck title, or below the list), never when it shows
  // The section in view lights its icon on the rail.
  // The section an icon scrolled to, kept until the list is scrolled by hand; lit again once its smooth scroll ends.
  var aimed = null, aimTimer = 0;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (ev) { col.addEventListener(ev, function () { aimed = null; }, { passive: true }); });   // scrolled by hand, its scroll bar dragged included
  var lit = function () {
    var top = col.getBoundingClientRect().top + 8, on = shown[0];
    shown.forEach(function (a) { if (a.box.getBoundingClientRect().top <= top) on = a; });
    // At the end of the list the last sections can never reach the top: the one an icon was clicked for stays lit,
    // else the last one (the owner's, 1 December 2026: the last item never flicks back to the first).
    // Folded, the list is not there to scroll: the icon lit is the open page's area (the owner's, 1 December 2026).
    // After a page is opened or an icon clicked, that area stays lit until the list is scrolled by hand.
    if (!col.clientHeight) { on = areaOf(pageId()) || on; }
    else if (aimed) on = aimed;
    else if (col.scrollTop > 0 && col.scrollTop + col.clientHeight >= col.scrollHeight - 2) on = shown[shown.length - 1];
    shown.forEach(function (a) { a.btn.classList.toggle('is-on', a === on); a.btn.setAttribute('aria-current', a === on ? 'true' : 'false'); });
  };
  var litQueued = false; col.addEventListener('scroll', function () { if (!litQueued) { litQueued = true; requestAnimationFrame(function () { litQueued = false; lit(); }); } }, { passive: true });
  // The label over every page's title is its area's name, as the menu lists it: Status says System, a component
  // Components (the owner's, 1 December 2026). A page drawn later is labelled as it appears.
  var labelPage = function () {
    var a = areaOf(pageId()), main = document.getElementById('cc-main'); if (!a || !main) return;
    // A component's or a template's page says where it sits, Foundations / Components, its last step a link back to
    // the cards (the owner's, 3 December 2026).
    var p = parentOf(pageId()), pl = p === 'components' ? 'Components' : p === 'templates' ? 'Templates' : '';
    var said = p ? a.label + '/' + pl : a.label;
    var html = p ? esc(a.label) + '<span class="cc-crumb-sep" aria-hidden="true">/</span><a class="cc-crumb-link" href="#' + p + '">' + esc(pl) + '</a>' : esc(a.label);
    Array.prototype.forEach.call(main.querySelectorAll(':scope > section:not([hidden]) .cc-section-badge'), function (b) { if (!b.closest('.cc-panel-head') && b.textContent !== said) b.innerHTML = html; });
  };
  // Labelled the moment the page shows, before it is drawn, so its old label never shows for a frame. A row parked or
  // sorted, a list or a chip drawn again, labels nothing: those are passed over.
  (function () { var main = document.getElementById('cc-main'); if (main && typeof MutationObserver !== 'undefined') new MutationObserver(function (rs) { if (rs.some(function (r) { return !(r.target.nodeType === 1 && r.target.closest('tbody, .cc-select-list, .cc-chips')); })) labelPage(); }).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); })();
  // The scroll is the page's router's (34-a-component-the-system-defines-by-its-id.js): another page opens at its top,
  // and Back puts back where the page was left. The menu only follows the page that opens.
  window.addEventListener('hashchange', function () { setTimeout(reveal, 0); labelPage(); });
  labelPage();
  // The menu unfolded (the open page's link brought into view), or the window changed: once a frame however many come.
  var revealQueued = false;
  // A real change of the window's size only: the resize a page sends itself to measure again (the Playground's nudge)
  // never moves the menu (the owner's, 1 December 2026: opening Identity from the menu scrolled the menu).
  window.addEventListener('resize', function (e) { if (!e.isTrusted || revealQueued) return; revealQueued = true; requestAnimationFrame(function () { revealQueued = false; reveal(); }); });
  requestAnimationFrame(reveal);
  // An icon is a shortcut: it scrolls the list to its section (opening Components, and the menu itself if folded).
  var scrollTo = function (a) {
    if (a.box.classList.contains('is-shut')) shut(a, false, true);   // an icon opens its area, folded or not
    // 1px further for a section after the first: its top line (the area's own, not its sticky head's) leaves the view.
    var y = a.box.getBoundingClientRect().top - col.getBoundingClientRect().top + col.scrollTop + (a.i > 0 ? 1 : 0);
    col.scrollTo({ top: y, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    aimed = a; clearTimeout(aimTimer); aimTimer = setTimeout(lit, 900);
    shown.forEach(function (x) { x.btn.classList.toggle('is-on', x === a); });
  };
  rail.addEventListener('click', function (e) {
    var b = e.target.closest('.cc-rail-btn[data-area]'); if (!b) return; var a = BY[b.dataset.area];
    // An area of one page opens that page at once, rather than scrolling to it (the owner's, 1 December 2026).
    var only = a.links.filter(function (l) { return l.dataset.menuKept !== '1'; });
    if (only.length === 1) { closeFly(true); if (document.body.classList.contains('cc-nav-open')) { var shut = document.querySelector('.cc-nav-close'); if (shut) shut.click(); } location.hash = only[0].getAttribute('href'); return; }   // a phone's menu closes as a link in it does
    if (document.documentElement.classList.contains('cc-menu-folded') && unfoldMenu) { closeFly(true); unfoldMenu(); setTimeout(function () { scrollTo(a); }, 240); } else scrollTo(a);
  });
  var unfoldMenu = null;
  // Folded, hovering an icon (or reaching it with Tab) shows its section beside the rail as a floating card; open, the
  // icons are shortcuts only (the owner's, 1 December 2026). The card slides out from behind the rail, swaps at once from
  // icon to icon, its contents easing in from the side the pointer came from, and waits a moment as the pointer crosses.
  var fly = document.createElement('div'); fly.className = 'cc-area-fly'; fly.setAttribute('role', 'region'); body.appendChild(fly);
  var HOVER = window.matchMedia ? window.matchMedia('(hover: hover)') : { matches: true };
  var flyA = null, flyTimer = 0;
  var foldedNow = function () { return document.documentElement.classList.contains('cc-menu-folded'); };
  var openFly = function (a) {
    clearTimeout(flyTimer);
    if (!HOVER.matches || !foldedNow() || !a) return;
    if (flyA === a) return;
    var warm = !!flyA, dir = flyA && a.i < flyA.i ? 'up' : 'down';
    var c = a.box.cloneNode(true); c.classList.remove('is-shut'); Array.prototype.forEach.call(c.querySelectorAll('[hidden]:not([data-menu-kept])'), function (x) { if (x.classList.contains('cc-area-list')) x.hidden = false; }); c.removeAttribute('id'); Array.prototype.forEach.call(c.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
    fly.innerHTML = ''; fly.appendChild(c); fly.setAttribute('aria-label', a.label);
    fly.classList.remove('is-in', 'is-out', 'is-swap-up', 'is-swap-down'); void fly.offsetWidth;
    fly.classList.add('is-open', warm ? 'is-swap-' + dir : 'is-in');
    shown.forEach(function (x) { x.btn.classList.toggle('is-peeked', x === a); });
    flyA = a; side.classList.add('is-peeking');
  };
  // It leaves the way it came, sliding back behind the rail (every open animation has its closing one, the owner's rule,
  // 1 December 2026); at once only when the menu unfolds over it, or with reduced motion.
  var STILL = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var gone = function () { fly.classList.remove('is-open', 'is-in', 'is-out', 'is-swap-up', 'is-swap-down'); fly.innerHTML = ''; };
  var closeFly = function (now) {
    clearTimeout(flyTimer); if (!flyA) { if (now === true) gone(); return; }
    flyA = null; side.classList.remove('is-peeking'); shown.forEach(function (x) { x.btn.classList.remove('is-peeked'); });
    if (now === true || STILL.matches) { gone(); return; }
    fly.classList.remove('is-in', 'is-swap-up', 'is-swap-down'); void fly.offsetWidth; fly.classList.add('is-out');
    flyTimer = setTimeout(function () { if (fly.classList.contains('is-out')) gone(); }, 260);   // in case the animation never ends (a hidden tab)
  };
  var later = function () { clearTimeout(flyTimer); flyTimer = setTimeout(closeFly, 250); };
  var inFly = function (n) { return n && (rail.contains(n) || fly.contains(n)); };
  rail.addEventListener('mouseover', function (e) { var b = e.target.closest('.cc-rail-btn[data-area]'); if (b) openFly(BY[b.dataset.area]); else if (flyA) later(); });
  side.addEventListener('mouseout', function (e) { if (flyA && !inFly(e.relatedTarget)) later(); });
  fly.addEventListener('mouseover', function () { if (flyA) clearTimeout(flyTimer); });
  fly.addEventListener('animationend', function (e) { if (e.target !== fly) return; if (fly.classList.contains('is-out')) gone(); else fly.classList.remove('is-in'); });
  fly.addEventListener('click', function (e) { if (e.target.closest('a')) closeFly(); });
  rail.addEventListener('focusin', function (e) { var b = e.target.closest('.cc-rail-btn[data-area]'); if (b) openFly(BY[b.dataset.area]); });
  side.addEventListener('focusout', function (e) { if (flyA && !inFly(e.relatedTarget)) closeFly(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && flyA) closeFly(); });
  // The menu's width, dragged at its right edge with the page's own grip (the Playground's), or with the arrow keys on
  // it; a double click gives back 304px (280px and 24 more, the owner's, 1 December 2026). Kept on this device only. A phone's menu is a drawer, with no grip.
  (function () {
    var MIN = 220, MAX = 480, BASE = 304, KEY = 'cc-menu-w';
    var grip = document.createElement('div'); grip.className = 'pg-panel-grip cc-side-grip'; grip.tabIndex = 0;
    grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'vertical'); grip.setAttribute('aria-label', 'Menu width');
    grip.setAttribute('aria-valuemin', MIN); grip.setAttribute('aria-valuemax', MAX); grip.title = 'Drag to resize the menu. Double-click for its usual width.';
    side.appendChild(grip);
    var set = function (w, keep) {
      w = Math.round(Math.max(MIN, Math.min(MAX, w)));
      side.style.setProperty('--cc-side-w', w + 'px'); grip.setAttribute('aria-valuenow', w);
      if (keep) try { if (w === BASE) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(w)); } catch (e) {}
    };
    var saved = BASE; try { saved = parseInt(localStorage.getItem(KEY), 10) || BASE; } catch (e) {}
    set(saved, false);
    grip.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return; e.preventDefault();
      var x0 = e.clientX, w0 = side.getBoundingClientRect().width;
      grip.setPointerCapture(e.pointerId); grip.classList.add('is-dragging'); document.documentElement.classList.add('cc-side-resizing');
      var move = function (ev) { set(w0 + ev.clientX - x0, false); };
      var up = function (ev) { set(w0 + ev.clientX - x0, true); grip.classList.remove('is-dragging'); document.documentElement.classList.remove('cc-side-resizing'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('dblclick', function () { set(BASE, true); });
    grip.addEventListener('keydown', function (e) {
      var w = side.getBoundingClientRect().width, step = e.shiftKey ? 40 : 10;
      if (e.key === 'ArrowLeft') { e.preventDefault(); set(w - step, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); set(w + step, true); }
      else if (e.key === 'Home') { e.preventDefault(); set(MIN, true); }
      else if (e.key === 'End') { e.preventDefault(); set(MAX, true); }
    });
  })();
  // The rail's edge, dragged with the page's grip: to the left it keeps the icons alone, to the right it gives their
  // names back; Enter or Space on it does the same. Kept on this device only (the owner's, 1 December 2026).
  (function () {
    var KEY = 'cc-rail-compact';
    var grip = document.createElement('div'); grip.className = 'pg-panel-grip cc-rail-grip'; grip.tabIndex = 0;
    grip.setAttribute('role', 'button'); grip.title = 'Drag left for icons alone, right for icons with their names';
    rail.appendChild(grip);
    var set = function (compact, keep) {
      side.classList.toggle('is-rail-compact', compact);
      grip.setAttribute('aria-label', compact ? 'Show the areas\' names' : 'Show the icons alone');
      grip.setAttribute('aria-pressed', String(compact));
      if (keep) try { if (compact) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {}
    };
    var saved = false; try { saved = localStorage.getItem(KEY) === '1'; } catch (e) {}
    set(saved, false);
    grip.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return; e.preventDefault(); e.stopPropagation();
      var x0 = e.clientX; grip.setPointerCapture(e.pointerId); grip.classList.add('is-dragging'); document.documentElement.classList.add('cc-side-resizing');
      var move = function (ev) { var d = ev.clientX - x0; if (d < -16) set(true, false); else if (d > 16) set(false, false); };
      var up = function (ev) { move(ev); set(side.classList.contains('is-rail-compact'), true); grip.classList.remove('is-dragging'); document.documentElement.classList.remove('cc-side-resizing'); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(!side.classList.contains('is-rail-compact'), true); } else if (e.key === 'ArrowLeft') set(true, true); else if (e.key === 'ArrowRight') set(false, true); });
  })();
  // The whole menu folds away with a button at its head's right, and the page's own Menu button brings it back; kept on
  // this device only (the owner's, 1 December 2026). A phone's menu is a drawer already.
  (function () {
    var KEY = 'cc-menu-folded', html = document.documentElement, menuBtn = document.getElementById('cc-menu');
    var fold = document.createElement('button'); fold.type = 'button'; fold.className = 'cc-btn cc-btn--icon cc-side-fold';
    fold.setAttribute('aria-label', 'Hide the menu'); fold.title = 'Hide the menu';
    // The side panels' own mark, its chevrons pointing the way the menu goes: left to hide it, right to show it (the
    // owner's, 1 December 2026).
    var CHEV = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="0.75" y="0.75" width="14.5" height="14.5" rx="2.5"/><path d="M5.25 5.5 7.5 8l-2.25 2.5M8.5 5.5 10.75 8 8.5 10.5"/></svg>';
    fold.innerHTML = CHEV.replace('<svg ', '<svg class="cc-chev-back" ');
    if (head) head.appendChild(fold);
    var wide = window.matchMedia('(min-width: 1101px)');
    // Folded, the rail stays: the areas' icons, and at its top a button that opens the menu again (the owner's,
    // 1 December 2026).
    var unfold = document.createElement('button'); unfold.type = 'button'; unfold.className = 'cc-rail-btn cc-rail-unfold';
    unfold.setAttribute('aria-label', 'Show the menu'); unfold.title = 'Show the menu';
    unfold.innerHTML = '<span class="cc-rail-ic">' + CHEV + '</span>';
    // Folded, the head holds only this button, where the name was (the owner's, 1 December 2026).
    if (head) head.appendChild(unfold); else rail.insertBefore(unfold, rail.firstChild);
    // The system's name is fitted to its line again once the menu has finished widening, not while it grows.
    var foldTimer = 0;
    var set = function (on, keep, first) { if (first) { html.classList.toggle('cc-menu-folded', on); return; } side.classList.add('is-folding'); side.classList.toggle('is-unfolding', !on); clearTimeout(foldTimer); foldTimer = setTimeout(function () { side.classList.remove('is-folding', 'is-unfolding'); window.dispatchEvent(new Event('resize')); }, 340); html.classList.toggle('cc-menu-folded', on); if (keep) try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {} };   // the name is fitted again once it has settled (the timer above), never while it moves
    var saved = false; try { saved = localStorage.getItem(KEY) === '1'; } catch (e) {}
    set(saved && wide.matches, false, true);   // as the page opens: already in place (the page's first script folded it), never animated
    // On a phone or tablet the menu is a drawer: the same fold button closes it, and the page's menu button carries the
    // same unfold mark, so opening and closing the menu look alike everywhere (the owner's, 1 December 2026).
    fold.addEventListener('click', function () { if (!wide.matches) { var shut = document.getElementById('cc-nav-close'); if (shut) shut.click(); return; } set(true, true); unfold.focus(); });
    if (menuBtn) { var mm = menuBtn.querySelector('.cc-menu-mark'), um = unfold.querySelector('svg'); if (mm && um) { var c2 = um.cloneNode(true); c2.setAttribute('class', 'cc-menu-mark'); mm.replaceWith(c2); } menuBtn.setAttribute('aria-label', 'Show the menu'); menuBtn.title = 'Show the menu'; }
    unfold.addEventListener('click', function () { set(false, true); fold.focus(); closeFly(true); });
    unfoldMenu = function () { set(false, true); };
  })();
})();
