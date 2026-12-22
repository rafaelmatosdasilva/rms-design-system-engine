  // The bell: what the team should know about the page itself, at the right end of the bar on every page, small enough
  // for a phone (the owner's choice, 22 December 2026). Today it holds the sources read since their last scan: each
  // one changed since, or past its age, with its request to read it again. A dot says something is waiting. Every
  // source says how it knows (scan-status.mjs): Figma's own date with a token, a comparison through the agent's Figma
  // connection without one, the intent layer's commit, the contracts' stamp, else only the scan's day.
  (function () {
    var S = DATA.scanStatus; var bar = document.getElementById('cc-controlbar');
    if (!S || !S.sources || !S.sources.length || !bar) return;
    var BELL = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5a4 4 0 1 1 8 0c0 4.25 1.75 5.5 1.75 5.5H2.25S4 10.75 4 6.5"/><path d="M6.75 14a1.35 1.35 0 0 0 2.5 0"/></svg>';
    var old = S.sources.filter(function (x) { return x.old; });
    var item = function (x) {
      return '<li class="cc-bell-item' + (x.old ? ' is-old' : '') + '">' + (x.old ? '<span class="cc-bell-dot" aria-hidden="true"></span>' : '')
        + '<div><p class="cc-bell-what">' + esc(x.says) + '</p>'
        + (x.waits && x.waits.length ? '<p class="cc-bell-how">' + esc('Waiting: ' + x.waits.map(function (w) { return w.what; }).join(' · ')) + '</p>' : '')
        + (x.ask ? '<div class="cc-bell-act">' + copyAction('Send to your agent', x.ask, 'approve') + SAID + '</div>' : '')
        + '</div></li>';
    };
    var box = document.createElement('div'); box.className = 'cc-bell';
    box.innerHTML = '<button type="button" class="cc-btn cc-btn--icon cc-bell-btn" aria-expanded="false" aria-controls="cc-bell-list">' + BELL
      + (old.length ? '<span class="cc-bell-dot" aria-hidden="true"></span>' : '')
      + '<span class="cc-hidden-text">' + esc(old.length ? old.length + ' source' + (old.length === 1 ? '' : 's') + ' to scan again' : 'Every source is up to date') + '</span></button>'
      + '<div class="cc-select-list cc-bell-list" id="cc-bell-list" role="region" aria-label="Notifications" hidden>'
      + '<p class="cc-label">Notifications</p><ul>' + old.concat(S.sources.filter(function (x) { return !x.old; })).map(item).join('') + '</ul></div>';
    bar.appendChild(box);
    var btn = box.querySelector('.cc-bell-btn'), list = box.querySelector('.cc-bell-list');
    var show = function (on) { list.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
    btn.addEventListener('click', function () { show(list.hidden); });
    document.addEventListener('click', function (e) { if (!list.hidden && !box.contains(e.target)) show(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { show(false); btn.focus(); } });
  })();
