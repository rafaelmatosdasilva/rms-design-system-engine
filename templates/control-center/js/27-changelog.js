  // ── Changelog: when Figma was last read for it, then every commit that changed it, by the release it shipped in ───
  // Its changelog in the Playground's tables: when Figma was last read, then one table per release, each commit a row
  // (its commit and pull request, what it says, its date).
  // Its Do and Don't: each example from Figma (or its references) with what it shows, the do's beside the don'ts.
  function examplesGrid(c) {
    var ex = c.examples || [];
    if (!ex.length) return '';
    return '<div class="pg-examples">' + ex.map(function (e) {
      return '<div class="pg-example"><div class="pg-ctl-label">' + (e.kind === 'do' ? 'Do' : 'Don\'t') + '</div><div class="pg-example-stage"><img loading="lazy" alt="' + esc((e.kind === 'do' ? 'Do: ' : 'Don\'t: ') + (e.caption || c.name)) + '" src="' + esc(e.src) + '" width="' + Math.round(e.w) + '" height="' + Math.round(e.h) + '"></div>' + (e.caption ? '<p class="pg-example-caption">' + esc(e.caption) + '</p>' : '') + '</div>';
    }).join('') + '</div>';
  }
  // A component's Activity is the Activity page's own table, filtered to the changes that affect it (historyTable,
  // 07-second-in-the-list.js), drawn once its page is (33). Nothing under it: the table already says the latest change,
  // so a Now card under it said nothing more (the owner's, 1 December 2026). With nothing known to have changed it,
  // the area and its tab are left out: the page shows what it knows.
  function fillHistoryArea(sec, c) {
    var area = sec.querySelector('.pg-area[data-area="log"]'), box = area && area.querySelector('.pg-doc'); if (!box) return;
    if (!historyTable(box, c.name, box.firstChild)) {
      tabItemRemove(sec.querySelector('.pg-areas'), 'log');   // out of Activity's list, or its tab, as nothing else is left there
      area.parentNode.removeChild(area);
    }
  }
  // Each card's preview, drawn once its area is on screen (a hidden card has no size to fit), never with ?all.
  function builtThumbs(sec) {
    if (ALL) return;
    Array.prototype.forEach.call(sec.querySelectorAll('[data-thumb]'), function (at) {
      if (at.firstChild) { fitThumb(at); return; }
      var o = COMPONENTS.find(function (k) { return k.name === at.getAttribute('data-thumb'); }); if (!o) return;
      try { var e = baseElement(o); e.classList.add('cc-thumb-live'); e.setAttribute('inert', ''); at.appendChild(e); fitThumb(at); } catch (x) {}
    });
  }
  // A text copied, the button says so for a moment and a screen reader hears it.
  // The address of a view, the area of a component after a / (#c-chip/accessibility), and after a ? the props of the
  // variant it shows (#c-chip?Size=L&Label=Save): each area has its own link to send someone to.
  var AREA_SLUG = { play: 'playground', variants: 'variants', rules: 'rules', docs: 'documentation', api: 'code', motion: 'motion', a11y: 'accessibility', parity: 'parity', built: 'built-with', deps: 'dependencies', parts: 'parts', used: 'used-in', requests: 'requests', decisions: 'decisions', log: 'history', protos: 'prototypes', products: 'products' };   // products: an old address only, its area now in Rules (AREA_MOVED)
  if (CSEC && CSEC._mapReady) CSEC._mapReady();   // the Components page's map, opened by its address: its nodes open a component's Dependencies, whose address is named here
  // What a page shows is in its address, so a link opens it as it is: each filter chosen (show, st, the Tokens page's
  // coll, group, kind and q, a Showroom screen's kind) and the side panel open (panel=doc:<file> | row:<area>:<row>).
  // Written in place (no new history entry); a filter at its All and a panel closed leave nothing.
  function setHashQuery(o) {
    if (ALL) return;
    var h = location.hash.slice(1), i = h.indexOf('?'), path = i < 0 ? h : h.slice(0, i), q = new URLSearchParams(i < 0 ? '' : h.slice(i + 1));
    Object.keys(o).forEach(function (k) { if (o[k] == null || o[k] === '' || o[k] === 'all') q.delete(k); else q.set(k, o[k]); });
    var str = q.toString().replace(/%2F/g, '/').replace(/%3A/g, ':'), nh = '#' + path + (str ? '?' + str : '');
    // A panel opened is a step of its own in the browser's history, so Back closes it and goes to what was open before
    // (the owner's, 1 December 2026); every other change of the address (a filter, a panel closing) rewrites this step.
    var was = new URLSearchParams(i < 0 ? '' : h.slice(i + 1)).get('panel');
    if (nh !== location.hash) { if (o.panel && o.panel !== was) history.pushState(null, '', location.search + nh); else history.replaceState(null, '', location.search + nh); }
  }
  // Something the address names that is drawn a moment later (a table's rows, an area's chips): tried again until it is.
  function whenThere(find, act, n) { var x = find(); if (x) act(x); else if ((n || 0) < 40) setTimeout(function () { whenThere(find, act, (n || 0) + 1); }, 100); }
  function hashParts() {
    var h = location.hash.slice(1), i = h.indexOf('?'), path = decodeURIComponent(i < 0 ? h : h.slice(0, i)), j = path.indexOf('/');
    var slug = j < 0 ? '' : path.slice(j + 1), area = slug === 'changelog' ? 'log' : Object.keys(AREA_SLUG).find(function (k) { return AREA_SLUG[k] === slug; }) || null;   // a component's Activity was once its Changelog
    var id = j < 0 ? path : path.slice(0, j);
    // Documentation was once Coverage, then the Intent layer page: their links open it; with no page of its own (no
    // intent layer), the Status page's Documentation.
    if (id === 'documentation' || id === 'coverage' || id === 'intent-layer' || id === 'for-agents') { if (!document.getElementById('documentation')) return { id: 'status', area: null, slug: 'documentation', q: null }; id = 'documentation'; }
    if (id === 'overview') return { id: 'index', area: null, slug: '', q: null };   // the index was once Overview
    // The Decisions page is part of Activity: its address opens Activity on the decisions, a link to one opens its card.
    if (id === 'decisions') { var dq = new URLSearchParams(i < 0 ? '' : h.slice(i + 1)), dn = new URLSearchParams(dq.get('panel') ? { panel: dq.get('panel') } : { show: 'decisions' }); history.replaceState(null, '', location.search + '#history?' + dn.toString().replace(/%3A/g, ':')); return hashParts(); }
    if (id === 'brand-kit' || id === 'visuals' || id === 'brand') id = 'identity';   // the menu's own words open their page too
    if (id === 'activity') id = 'history';
    if (id === 'icons') id = 'iconography';   // Iconography was once Icons
    if (id === 'construction') id = 'rules';   // Rules was once Construction
    if (id === 'todo' || id === 'tasks' || id === 'health') return { id: 'status', area: null, slug: slug, q: i < 0 ? null : new URLSearchParams(h.slice(i + 1)) };   // the page was once To do, then Tasks and Health
    return { id: id === 'whats-new' || id === 'changelog' ? 'history' : id, area: area, slug: slug, q: i < 0 ? null : new URLSearchParams(h.slice(i + 1)) };
  }
  function copyText(text, btn, said, saidText, doneWord, back) {
    // Its words only. A button of this page can carry a mark of its own (a tick before them, an arrow after), and
    // writing over the whole of its label drops that mark for good: what changes here is the one text node the words
    // are in, inside the label part when the system's button has one, else the button itself.
    var holder = function (e) {
      for (var i = 0; i < e.children.length; i++) { var h = holder(e.children[i]); if (h) return h; }
      for (var j = 0; j < e.childNodes.length; j++) if (e.childNodes[j].nodeType === 3 && e.childNodes[j].nodeValue.trim()) return e;
      return null;
    };
    var leaf = holder(btn) || btn;
    var words = (function () {
      for (var i = leaf.childNodes.length - 1; i >= 0; i--) { var k = leaf.childNodes[i]; if (k.nodeType === 3 && k.nodeValue.trim()) return k; }
      return leaf.appendChild(document.createTextNode(''));
    })();
    var label = function (t) { words.nodeValue = t; }, was = words.nodeValue;
    var done = function () { label(doneWord || 'Copied'); if (said) said.textContent = saidText || 'Copied'; setTimeout(function () { label(was); if (said) said.textContent = ''; if (back) back(); }, saidText ? 3000 : 1500); };
    // Where the browser lets no page write to the clipboard, the text beside the button is selected instead, and the
    // button says which keys copy it: the person is never left with a Copy that did nothing.
    var keys = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? 'Press \u2318C' : 'Press Ctrl+C';
    var refused = function () {
      var code = btn.parentNode && btn.parentNode.querySelector('code, pre');
      if (code && window.getSelection) { var r = document.createRange(); r.selectNodeContents(code); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }
      label(keys); if (said) said.textContent = code ? 'Selected: ' + keys : keys;
      setTimeout(function () { label(was); if (said) said.textContent = ''; if (back) back(); }, 4000);
    };
    var fallback = function () { var ta = document.createElement('textarea'), ok = false; ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (x) {} ta.remove(); if (ok) done(); else refused(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  // Where a request for the person's agent goes (the owner's, 8 December 2026): a button that asks the agent for
  // something opens it with the request written in, where Claude Code takes a link that does (claude:// in its app,
  // claude-cli:// in a terminal); the person reads it and presses Enter there. Nothing is sent by itself. Copy only
  // copies the request, as before. Only the agents the engine supports in full are offered (the README's badges:
  // Claude Code today); Codex and Cursor join when they run every feature (the owner's, 8 December 2026). The first such click
  // asks which (the team's controlCenter.agent answers for it); the choice is kept in this browser, shown under the
  // buttons with Switch (agentLine), and asked again on an \u2325-click.
  var AGENT_KEY = 'cc-agent', AGENT = DATA.agentSend || {};
  var AGENT_WAYS = [
    { id: 'claude', of: 'claude', name: 'Claude Code', say: 'Opens the Claude app with the request written in: press Enter there to send it.', link: 'claude', max: 14000 },
    { id: 'claude-terminal', of: 'claude', name: 'Claude Code in a terminal', say: 'Opens a terminal with the request written in. Press Enter to send it.', link: 'claude-cli', max: 5000 },
    { id: 'copy', of: null, name: 'Copy only', say: 'Copies the request: paste it in any agent.' }
  ];
  function agentWay(id) { return AGENT_WAYS.filter(function (w) { return w.id === id; })[0] || null; }
  function agentChosen() { var k = null; try { k = localStorage.getItem(AGENT_KEY); } catch (e) {} return agentWay(k) || agentWay(AGENT.use); }
  // The project's folder, for a page opened from its file: the page's own folder less the part of it the project
  // keeps the page in (pageDir). Served from anywhere else, the folder of the computer reading it is not known.
  function agentFolder() {
    if (location.protocol !== 'file:' || AGENT.pageDir == null) return null;
    var dir = decodeURIComponent(location.pathname).replace(/\/[^/]*$/, ''), down = String(AGENT.pageDir).split('/').filter(function (p) { return p && p !== '.'; });
    for (var i = 0; i < down.length; i++) { if (dir.slice(dir.lastIndexOf('/') + 1) !== down[down.length - 1 - i]) return null; dir = dir.slice(0, dir.lastIndexOf('/')); }
    if (/^\/[A-Za-z]:/.test(dir)) dir = dir.slice(1).replace(/\//g, '\\');   // Windows: C:\…
    return dir || '/';
  }
  function agentLink(way, text) {
    var q = encodeURIComponent(text), dir = agentFolder();
    if (way.link === 'claude') return 'claude://code/new?q=' + q + (dir ? '&folder=' + encodeURIComponent(dir) : '');
    return 'claude-cli://open?q=' + q + (dir ? '&cwd=' + encodeURIComponent(dir) : AGENT.repo ? '&repo=' + encodeURIComponent(AGENT.repo) : '');
  }
  // Each agent's own mark (the owner's, 8 December 2026): Claude's as on the README's Claude Code badge, OpenAI's for
  // Codex and Cursor's from the same set of brand marks that badge draws from (Simple Icons); those two kept for when
  // they join Send to. Copy only keeps the page's line copy mark, drawn 2px larger in its box so it sits as large as
  // the brand marks beside it.
  var AGENT_MARKS = {
    claude: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>',
    'claude-terminal': '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>',
    codex: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>',
    cursor: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23"/></svg>',
    copy: '<svg viewBox="0.89 0.89 14.22 14.22" fill="none" stroke="currentColor" stroke-width="1.33" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>'
  };
  // The question, asked at the button itself (the owner's, 8 December 2026: no modal): the page's own menu (the
  // markup of menuButton's, 18-…js), "Send to", under the button clicked, each agent with its mark, the agents set up on
  // the computer that built the page first, the one in use ticked. The arrow keys, Home and End move, Enter picks,
  // Escape or a click outside closes.
  var AGENT_MENU = null;
  function chooseAgent(btn, then) {
    if (AGENT_MENU) { var was = AGENT_MENU.btn; AGENT_MENU.shut(false); if (was === btn) return; }
    var set = AGENT.agents || [], here = function (w) { return !!w.of && set.indexOf(w.of) >= 0; };
    var ways = AGENT_WAYS.filter(here).concat(AGENT_WAYS.filter(function (w) { return !here(w); })), now = agentChosen();
    // Over everything, where the button is: inside the panel or modal the button is in (the top layer), else the page's
    // layout, so no box around the button cuts it. A scroll closes it: it would be left where the button was.
    var host = btn.closest('dialog, [role="dialog"]') || document.querySelector('.cc-layout') || document.body;
    var m = document.createElement('div'); m.className = 'cc-select-list cc-menu cc-agent-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Send to'); m.tabIndex = -1;
    m.innerHTML = '<div class="cc-agent-menu-head" aria-hidden="true">Send to</div>' + ways.map(function (w) {
      var on = now && now.id === w.id;
      return '<div class="cc-dd-option cc-menu-item" role="menuitemradio" aria-checked="' + on + '" tabindex="-1" data-way="' + esc(w.id) + '" title="' + esc(w.say) + '">' + AGENT_MARKS[w.id].replace('<svg', '<svg aria-hidden="true"') + '<span class="cc-agent-menu-name">' + esc(w.name) + '</span>' +
        (on ? '<svg class="cc-agent-menu-key" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>' : '') + '</div>';
    }).join('');
    host.appendChild(m);
    var place = function () {
      var r = btn.getBoundingClientRect(), gap = 4, h = m.offsetHeight, w = m.offsetWidth;
      var top = r.bottom + gap + h > window.innerHeight && r.top - gap - h > 0 ? r.top - gap - h : r.bottom + gap;
      var left = Math.max(gap, Math.min(r.left, window.innerWidth - w - gap));
      m.style.position = 'fixed'; m.style.top = top + 'px'; m.style.left = left + 'px';
      // Where a box around it moves what fixed means (a transform, a filter), the difference is taken back.
      var at = m.getBoundingClientRect(); m.style.top = (top - (at.top - top)) + 'px'; m.style.left = (left - (at.left - left)) + 'px';
    };
    place();
    var items = Array.prototype.slice.call(m.querySelectorAll('[data-way]')), at = 0;
    var mark = function (i) { at = (i + items.length) % items.length; items.forEach(function (x, k) { x.classList.toggle('is-active', k === at); }); if (byKeys()) keepInView(m, items[at]); };
    var outside = function (e) { if (!m.contains(e.target) && !btn.contains(e.target)) shut(false); };
    var scrolled = function () { shut(false); };
    var shut = function (back) { m.remove(); AGENT_MENU = null; document.removeEventListener('mousedown', outside, true); window.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', scrolled); if (back) btn.focus(); };
    var pick = function (i) { var w = agentWay(items[i].getAttribute('data-way')); try { localStorage.setItem(AGENT_KEY, w.id); } catch (x) {} shut(true); paintAgentLines(); then(w); };
    m.addEventListener('click', function (e) { var x = e.target.closest('[data-way]'); if (x) pick(items.indexOf(x)); });
    m.addEventListener('mousemove', function (e) { var x = e.target.closest('[data-way]'); if (x) mark(items.indexOf(x)); });
    m.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(at + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(at < 0 ? -1 : at - 1); }
      else if (e.key === 'Home') { e.preventDefault(); mark(0); }
      else if (e.key === 'End') { e.preventDefault(); mark(items.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (at >= 0) pick(at); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); }   // the menu only, never the panel it is in
      else if (e.key === 'Tab') shut(false);
    });
    AGENT_MENU = { btn: btn, shut: shut };
    if (now || byKeys()) mark(Math.max(0, now ? ways.indexOf(now) : 0)); else at = -1; m.focus({ preventScroll: true }); document.addEventListener('mousedown', outside, true);
    window.addEventListener('scroll', scrolled, true); window.addEventListener('resize', scrolled);
  }
  // The line under a request's buttons (the owner's, 8 December 2026): once an agent is chosen, what a click does, as the
  // button then says it (Opened, Copied): "Opens in Claude Code" or "Copies the request", with its mark, in the page's label face, quieter than the buttons, and Switch (never Change: a decision's button is named that), underlined as the filters' Clear, which
  // asks again (so does an ⌥-click on a request's button). A button with no such line under it asks every time, so the
  // agent is always seen before a request goes.
  function agentLine() {
    var w = agentChosen();
    return w ? '<span class="cc-agent-now"><span class="cc-dd-icon" aria-hidden="true">' + AGENT_MARKS[w.id] + '</span>' + (w.link ? 'Opens in ' + esc(w.name) : 'Copies the request') + '</span>' +
      '<button type="button" class="cc-mx-clear" data-agent-change aria-label="Switch the agent for requests">Switch</button>'
      // A request opened by a link: the agent asks for it to be checked before it runs, as it does for any page's. Said
      // here first, so nobody is alarmed (the owner's, 11 December 2026).
      + (w.link ? '<span class="cc-agent-note">' + esc(w.name) + ' will ask you to check it first. That\'s expected.</span>' : '') : '';   // the filters' Clear, a quiet underlined word
  }
  function paintAgentLines(root) { Array.prototype.forEach.call((root || document).querySelectorAll('.cc-decide-said'), function (s) { s.innerHTML = agentLine(); }); }
  var watchAgentLines = function () {
    paintAgentLines();
    if (typeof MutationObserver !== 'undefined') new MutationObserver(function (ms) {
      ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType !== 1) return; if (n.classList.contains('cc-decide-said')) n.innerHTML = agentLine(); else if (n.querySelector('.cc-decide-said')) paintAgentLines(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) watchAgentLines(); else document.addEventListener('DOMContentLoaded', watchAgentLines);
  document.addEventListener('click', function (e) { var c = e.target.closest && e.target.closest('[data-agent-change]'); if (c) chooseAgent(c, function () {}); });
  // Sent: copied every time (a link the computer does not open still leaves it at hand); the button says Opened or
  // Copied for a moment (copyText), the line under it stays as it is.
  // A request sent, shown on its button (the owner's, 8 December 2026, option D of five): the button's own mark turns
  // away and the agent's mark turns in where it was, and stays while the button says Opened or Copied; then the two
  // turn back. A person who asks for less motion sees the marks change in place.
  function agentMark(btn, way) {
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var turn = function (el, out, ms, then) {
      if (!el.animate || still) { if (then) then(); return; }
      var a = el.animate(out
        ? [{ transform: 'none', opacity: 1 }, { transform: 'scale(0.4) rotate(90deg)', opacity: 0 }]
        : [{ transform: 'scale(0.4) rotate(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: ms, easing: out ? 'cubic-bezier(0.4, 0, 1, 1)' : 'cubic-bezier(0.2, 0.8, 0.3, 1.2)' });
      if (then) a.onfinish = then;
    };
    var old = btn.querySelector('.cc-agent-swap'); if (old) old.remove();
    var own = btn.firstElementChild && btn.firstElementChild.tagName.toLowerCase() === 'svg' && !btn.firstElementChild.classList.contains('cc-agent-swap') ? btn.firstElementChild : null;
    var holder = document.createElement('span'); holder.innerHTML = AGENT_MARKS[way.id];
    var mark = holder.firstElementChild; mark.setAttribute('aria-hidden', 'true'); mark.classList.add('cc-agent-swap');
    var put = function () { if (own) own.style.display = 'none'; btn.insertBefore(mark, btn.firstChild); turn(mark, false, 380); };
    if (own) turn(own, true, 220, put); else put();
    return function () {
      turn(mark, true, 200, function () { mark.remove(); if (own) { own.style.display = ''; turn(own, false, 300); } });
    };
  }
  function agentSend(way, text, btn) {
    btn.dispatchEvent(new CustomEvent('cc-agent-sent', { bubbles: true, detail: way.id }));   // for a page that waits for the answer (36-theme-editor.js)
    var back = agentMark(btn, way);
    if (!way.link || text.length > way.max) { copyText(text, btn, null, null, null, back); return; }
    copyText(text, btn, null, null, 'Opened', back);
    try { window.location.href = agentLink(way, text); } catch (e) { /* the copy is at hand */ }
  }
  // Every button that asks the person's agent for something comes here (00-start.js's [data-copy], the intent layer's
  // decisions); copyText stays the page's plain Copy.
  // ⌥-click (Alt) asks again.
  function toAgent(text, btn, said, ev) {
    var way = agentChosen();
    if (way && said && !(ev && ev.altKey)) agentSend(way, text, btn); else chooseAgent(btn, function (w) { agentSend(w, text, btn); });
  }
  // A file handed to the person, every download of the page through here. Shown inside another page (a shared viewer, a
  // sandboxed frame), a download may do nothing and say nothing: a note says so, with the page's own address to open it
  // alone, and, for a text file, the text to copy instead.
  function framedPage() { try { return window.self !== window.top; } catch (e) { return true; } }
  function saveFile(name, type, content) {
    var url = URL.createObjectURL(new Blob([].concat(content), { type: type })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    if (framedPage()) saveNote(name, typeof content === 'string' ? content : null);
  }
  // A .zip whose files are stored as they are (no compression), which every system opens.
  function crcTable() { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
  function crc32(b) { var CRC = crc32.table = crc32.table || crcTable(); var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  // files: [[name, text]]
  function zipOf(files) {
    var enc = new TextEncoder(), parts = [], dir = [], off = 0;
    var le = function (n, w) { var a = new Uint8Array(w); for (var i = 0; i < w; i++) a[i] = (n >>> (8 * i)) & 0xFF; return a; };
    var cat = function (arr) { var len = arr.reduce(function (s, a) { return s + a.length; }, 0), out = new Uint8Array(len), p = 0; arr.forEach(function (a) { out.set(a, p); p += a.length; }); return out; };
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var common = [le(20, 2), le(0x0800, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2)];
      var head = cat([le(0x04034b50, 4)].concat(common, [name]));
      dir.push(cat([le(0x02014b50, 4), le(20, 2)].concat(common, [le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), name])));
      parts.push(head, data); off += head.length + data.length;
    });
    var cd = cat(dir);
    return cat(parts.concat([cd, cat([le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cd.length, 4), le(off, 4), le(0, 2)])]));
  }
  function saveNote(name, text) {
    var had = document.querySelector('.cc-save-note'); if (had) had.remove();
    var n = document.createElement('div'); n.className = 'cc-info cc-save-note'; n.setAttribute('role', 'status');
    n.innerHTML = '<p class="cc-save-line"><b>' + esc(name) + '</b>: this page is shown inside another one, which may not hand files over. If nothing was saved, open the page on its own and download it there' + (text ? ', or copy it' : '') + '.</p><p class="cc-save-line cc-save-acts">'
      + sysButton('a', 'Open the page on its own', ' href="' + esc(location.href) + '" target="_blank" rel="noopener"') + (text ? sysButton('button', 'Copy it', ' data-save-copy') : '') + sysButton('button', 'Close', ' data-save-close') + '</p>';
    document.body.appendChild(n);
    n.addEventListener('click', function (e) { if (e.target.closest('[data-save-close]')) n.remove(); var b = e.target.closest('[data-save-copy]'); if (b) copyText(text, b); });
  }
  // A file of tokens that was not saved, a value of it being wrong: which tokens, and what each holds, in the same note.
  function notSaved(name, format, faults) {
    var few = faults.slice(0, 3);
    fileNote(['<b>' + esc(name) + '</b> was not saved: ' + (faults.length === 1 ? 'one value' : faults.length + ' values') + ' would be wrong in the ' + esc(format) + ' file.']
      .concat(few.map(function (f) { return (f.token ? '<code>' + esc(f.token) + '</code> ' : '') + esc(f.says) + '.'; }), faults.length > few.length ? ['And ' + (faults.length - few.length) + ' more.'] : []));
  }
  // What a person must know of a file asked for, in that same note, a line each.
  function fileNote(lines) {
    var had = document.querySelector('.cc-save-note'); if (had) had.remove();
    var n = document.createElement('div'); n.className = 'cc-info cc-save-note'; n.setAttribute('role', 'status');
    n.innerHTML = lines.map(function (l) { return '<p class="cc-save-line">' + l + '</p>'; }).join('') + '<p class="cc-save-line cc-save-acts">' + sysButton('button', 'Close', ' data-save-close') + '</p>';
    document.body.appendChild(n);
    n.addEventListener('click', function (e) { if (e.target.closest('[data-save-close]')) n.remove(); });
  }
  // A component's own file, saved as it is in the code.
  function download(name) {
    var o = COMPONENTS.find(function (k) { return k.name === name; }); if (!o || !o.source) return;
    saveFile(o.source.file.split('/').pop(), 'text/plain', o.source.text);
  }
  // The areas of a component's page, and the one last opened (kept from one component to the next).
  // The widths the playground shows a component at: as it fits (live), or in a frame of a phone's, tablet's or desktop's
  // width, where the system's own media queries apply. The one chosen stays for the next component.
  // The widths Figma sets for each breakpoint mode (a viewport width variable), else the breakpoints the code names, else
  // the common phone, tablet and desktop.
  var WIDTHS = [['fit', 'Fit']].concat((DATA.widths || []).length ? DATA.widths.map(function (w) { return [w.value, w.label, w.px]; }) : [['phone', 'Phone', 375], ['tablet', 'Tablet', 768], ['desktop', 'Desktop', 1280]]), WIDTH = 'fit';
  // A width dragged to with the component's handles: its pixels, kept as one more width (the owner's, 8 December 2026).
  var CUSTOM_W = ['custom', 'Custom', 0];
  // The width the size chosen on a preview drew it at (SM's 320px), beside one the person set: null when none did.
  var SIZE_W = null;
  // The width a size mode stands for: the breakpoint its name gives (LG (1056px)), else the one of the same name. → [value, label, px] | null
  function sizeWidth(axis, value) {
    var sq = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }, m = (axis && axis.values || []).find(function (v) { return v.value === value; });
    if (!m || !(DATA.widths || []).length) return null;
    var px = (/(\d{3,4})\s*px|\((\d{3,4})/.exec(m.label) || []).slice(1).filter(Boolean)[0];
    return WIDTHS.find(function (w) { return w[2] && (px ? w[2] === +px : sq(w[1]) === sq(m.label) || sq(w[0]) === sq(m.label)); }) || null;
  }
  // Whether something drawn is laid out by how wide the window is: a width media query of the system's own reaches it, in
  // the page's sheets or in its shadow root's. Such a one is right only in a window as wide as the size it is shown at.
  var WIDE_RULES = null, WIDE_OF = 0;
  function wideRules(sheets) {
    var out = [], walk = function (rules, on) { Array.prototype.forEach.call(rules || [], function (r) {
      if (r.selectorText) { if (on && !/\.(cc|pg)-|#cc-/.test(r.selectorText)) out.push(r.selectorText); }
      else if (r.cssRules) walk(r.cssRules, on || !!r.media && /width/.test(r.media.mediaText));
    }); };
    Array.prototype.forEach.call(sheets || [], function (s) { try { walk(s.cssRules, false); } catch (e) {} });
    return out;
  }
  function answersWidth(els) {
    if (!WIDE_RULES || WIDE_OF !== document.styleSheets.length) { WIDE_OF = document.styleSheets.length; WIDE_RULES = wideRules(document.styleSheets); }
    var hits = function (root, sel) { try { return !!root.querySelector(sel); } catch (e) { return false; } };
    var inside = function (root) { return Array.prototype.some.call(root.querySelectorAll('*'), function (n) { return n.shadowRoot && shadowed(n.shadowRoot); }); };
    var shadowed = function (sr) { return wideRules(Array.prototype.slice.call(sr.styleSheets).concat(Array.prototype.slice.call(sr.adoptedStyleSheets || []))).some(function (s) { return /:host/.test(s) || hits(sr, s); }) || inside(sr); };
    return Array.prototype.some.call(els, function (e) { return WIDE_RULES.some(function (s) { try { return e.matches(s) || hits(e, s); } catch (x) { return false; } }) || !!e.shadowRoot && shadowed(e.shadowRoot) || inside(e); });
  }
  function widthNow() { return WIDTH === 'fit' ? null : WIDTH === 'custom' ? CUSTOM_W : WIDTHS.find(function (x) { return x[0] === WIDTH; }) || null; }
  // What it is built with is said in its Parts, and a product's near copies of it are rows of its Rules (the owner's,
  // 12 December 2026): neither is an area of its own now, and an old address to either opens where it went (AREA_MOVED).
  var AREAS = [['play', 'Playground'], ['variants', 'Variants'], ['parity', 'Parity'], ['rules', 'Rules'], ['a11y', 'Accessibility'], ['docs', 'Documentation'], ['motion', 'Motion'], ['api', 'Code'], ['deps', 'Dependencies'], ['parts', 'Parts'], ['used', 'Products'], ['protos', 'Prototypes'], ['requests', 'Requests'], ['log', 'Activity']], AREA = 'play';
  var AREA_MOVED = { decisions: 'log', built: 'parts', products: 'rules' };
  // The row over a component's areas: five tabs, each the areas of one kind (the owner's, 12 December 2026), named as the
  // menu's areas where its areas are those pages', each in the order it is read in. A tab whose list holds one area is a
  // plain tab, and one with none is left out.
  var AREA_GROUPS = [['play', 'Playground', ['play', 'variants']], ['audit', 'Audit', ['parity', 'rules', 'a11y', 'docs']], ['build', 'Build', ['deps', 'parts', 'motion', 'api']], ['activity', 'Activity', ['log']], ['adoption', 'Adoption', ['used', 'protos', 'requests']]];
  function areaTabs(items) {
    var by = {}; items.forEach(function (o) { by[o.v] = o; });
    return AREA_GROUPS.map(function (g) {
      var list = g[2].filter(function (v) { return by[v]; }).map(function (v) { return by[v]; });
      if (!list.length) return null;
      // A group of one area: no list to open, its area said after its name once chosen ("Adoption Products": the owner's, 13 December 2026).
      if (list.length === 1) return { v: list[0].v, label: g[1], state: list[0].state, one: list[0].label === g[1] ? '' : list[0].label };
      return { v: 'g-' + g[0], label: g[1], list: list, state: worstState(list) };
    }).filter(Boolean);
  }
  // What the column beside the Playground's stage shows (its properties, its tokens or its code), kept for the next component.
  var PANE = 'tokens', PANE_PROPS = true;   // Tokens first and open at first (the owner's, 9 December 2026)   // PANE_PROPS: on a narrow page the properties are one of the column's panes, open at first (the owner's, 8 December 2026)   // the properties have a column of their own (the owner's, 8 December 2026)
  // The props whose options are its variants (two or more built), in Figma's order.
  function variantProps(c) { return (c.controls || []).filter(function (p) { return p.type === 'VARIANT' && (p.options || []).filter(function (o) { return !o.unbuilt; }).length > 1; }); }
  // An option whose value is no text at all (a code's own plain one): said, never an empty line in a menu.
  function optionName(v) { return String(v == null ? '' : v).trim() === '' ? 'Not set' : v; }
  // What the Variants area shows: each variant prop's options, and each on/off prop the code builds as off and on.
  function variantRows(c) {
    return (c.controls || []).filter(function (p) { return p.type === 'BOOLEAN' ? !!(p.on || p.off || p.part) : variantProps(c).indexOf(p) >= 0; })
      .map(function (p) { return p.type === 'BOOLEAN' ? { label: p.label, options: [{ label: 'false', value: false }, { label: 'true', value: true }] } : p; });
  }
