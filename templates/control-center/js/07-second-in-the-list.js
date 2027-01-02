  // Second in the list, under the index: where someone looks first after the system itself.
  (function () { var a = nav.querySelector('a[href="#status"]'), o = nav.querySelector('a[href="#index"]'); if (a && o) o.insertAdjacentElement('afterend', a); })();
  var td = section('status', 'Status', 'How the system is doing', '');   // no line under its title: the cards say it
  var hl = td, hlBox = document.createElement('div'); hlBox.className = 'cc-health-box'; td.appendChild(hlBox);
  // The decisions the team made (DATA.decisions, decisions.mjs), shared by the Decisions page below and by every mark
  // that opens one of its cards: the Rules page, drawn first, carries its marks too.
  var DEC_PAGE = null, RULE_ROWS = null;   // RULE_ROWS: the Rules page's rows, for the search
  // The kinds in the words a person says them (the owner's, 14 December 2026: "Choice" and "Ruled out" told nobody
  // what they meant). The team's own decision files keep their words (Kind: Ruled out), read as before.
  // The column that says it is named Outcome (the owner's, 14 December 2026: "Kind" said nothing): what came of the
  // decision, in a few words.
  var DEC_KIND = { choice: 'We do this', ruledOut: 'We don\'t do this', exception: 'Exception', confirmed: 'Confirmed' };
  var DEC_KIND_ORDER = ['choice', 'ruledOut', 'exception', 'confirmed'];
  // An answer on a rule of the intent layer says its kind in plain words (the owner's, 14 December 2026): whether the
  // engine checks the rule by itself or not, or whether it is rewritten, never "Ruled out" beside a rule that stands.
  var DEC_RULE_KIND = { guard: { choice: 'Checked on every change', ruledOut: 'Not checked automatically' }, rewrite: { choice: 'Rewritten', ruledOut: 'Not rewritten' } };
  var decKind = function (d) { return (d.ofRule && d.rule && DEC_RULE_KIND[d.ruleKind] && DEC_RULE_KIND[d.ruleKind][d.reads]) || DEC_KIND[d.reads]; };
  var decKey = function (d) { return 'dec:' + d.key; };
  // The areas a decision answers to, in the page's order (decisions.mjs → AREAS).
  var DEC_AREAS = ['Rules', 'Documentation', 'Accessibility', 'Components', 'Prototypes', 'Requests', 'Team records'];
  // The address of a decision's card, for Activity's row and every other place that names one.
  var decHref = function (d) { return '#history?panel=' + encodeURIComponent(decKey(d)); };
  var DEC_ALL = (DATA.decisions || []).filter(function (d) { return d.reads && DEC_KIND[d.reads] && d.key; });
  // The component a decision is about: its own, or the component its page of the intent layer documents.
  var decComp = function (d) { return d.component && COMPONENTS.some(function (c) { return c.name === d.component; }) ? d.component : !d.component && d.page && COMPONENTS.some(function (c) { return c.name === d.page; }) ? d.page : null; };
  // A decision's title says what was decided and never names the component again: Affects names it, beside it. Its
  // words open with a capital, unless they open on a name of the system, written as the system names it.
  var NAMES = {}; COMPONENTS.forEach(function (c) { NAMES[c.name] = 1; });
  var reEsc = function (t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var cap = function (t) { var w = String(t || '').split(/[\s:]/)[0]; return NAMES[w] ? String(t) : capital(t); };
  // A decision's words without the component it is about, at their start or their end ("… in switch").
  // An answer on a rule whose check names the part it is about keeps its subject: the title is what holds, subject
  // first ("tile always has its label set", the owner's, 15 December 2026), and Affects says the same part.
  var withoutComp = function (t, d) {
    if (d && d.ofRule && d.part) return cap(String(t || '').trim());
    var c = decComp(d); t = String(t || '');
    if (c) t = t.replace(new RegExp('^' + reEsc(c) + '(?:\\s*:\\s*|\\s+)', 'i'), '').replace(new RegExp('\\s+(?:to|for|in|on|of)\\s+(?:the\\s+)?' + reEsc(c) + '\\.?$', 'i'), '');
    return cap(t.trim());
  };
  // A decision a person declined is a Ruled out one, and its kind already says so: the old "Declined:" its title once
  // carried is left off, so the page uses one word for it (the owner's, 1 December 2026).
  // A title that opens on a name of the system, or on a code name its check uses, keeps that name as it is written.
  var titleOf = function (d) { var t = String((d.lesson && d.title ? d.title : withoutComp(d.title || d.what, d)) || '').replace(/^Declined:\s*/i, function () { return ''; }), w = t.split(/\s/)[0]; return NAMES[w] || (d.part && (w === d.part.name || w === d.part.component)) ? t : t.replace(/^./, function (c) { return c.toUpperCase(); }); };
  // A decision's name, short enough to read as a title (the owner's, 1 December 2026): a quoted rule is named by its
  // first words (its name, before its colon), and the detail after the quote's last colon is left to the panel, which
  // says the whole decision. A short one is said as written.
  var shortOf = function (d) {
    // An answer on a rule is titled by its outcome and its check, short already and its own (decisions.mjs): cut at
    // its colon, every such row would read the same.
    var t = titleOf(d); if (String(t).length <= 56 || (d.ofRule && d.rule)) return t;
    var s = String(t).replace(/[\u201c"]([^\u201d"]+)[\u201d"]/g, function (m, q) { var h = q.split(/:\s/)[0]; if (h.length > 40) h = h.split(/\s+/).slice(0, 5).join(' ') + '\u2026'; return '\u201c' + h + '\u201d'; });
    var i = s.lastIndexOf(': '), q = Math.max(s.lastIndexOf('\u201d'), s.lastIndexOf('"'));
    if (s.length > 56 && i > q && i > 20) s = s.slice(0, i);
    return s;
  };
  // A decision shown where it applies: beside the prop or option of its component's Playground it names, on the row of
  // the token it names and of the rule whose words it repeats, each a mark that opens its card on the Decisions page. A
  // name only counts as a whole word of the decision's own words (its title, what it said, what it ruled out), and a
  // replaced decision marks nothing: only what holds now is said where people look.
  var decWords = function (t) { return ' ' + String(t || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; };
  // A check answered on several pages is one decision (also): it repeats every rule it came from, so each rule's row is marked.
  var decText = function (d) { return d._words || (d._words = decWords([d.title, d.what].concat(d.ruledOut || [], (d.also || []).map(function (x) { return x.what; })).join(' '))); };
  var decSays = function (d, name) { var w = decWords(name); return w.trim().length > 1 && decText(d).indexOf(w) >= 0; };
  // An option's word too common to point at one (an on/off value) never counts on its own.
  var DEC_PLAIN = { 'true': 1, 'false': 1, on: 1, off: 1, yes: 1, no: 1, none: 1, 'default': 1 };
  var decHolds = function (d) { return d.status !== 'replaced'; };
  // The question a mark asks, in the decision's own words: what it ruled out ("Why no Large size?"), else what it chose
  // ("Why the code's corner radius?"), never naming the component it sits on.
  var decAsk = function (d) {
    var t = String(d.reads === 'ruledOut' && (d.ruledOut || []).length ? d.ruledOut[0] : titleOf(d));
    t = withoutComp(t, d);
    // Its verb goes ("Keeps", "Don't add"), and for what was ruled out its article too ("a Large size" → "Large size").
    for (var k = 0; k < 3; k++) { t = t.replace(/^(?:don't|do not|never|add|adds|keep|keeps|use|uses|matches|make|makes|give|gives|have|has)\s+/i, ''); if (d.reads === 'ruledOut') t = t.replace(/^(?:a|an|the)\s+/i, ''); }
    t = t.replace(/[.!?]+$/, '').trim();
    if (t.length > 40) t = t.slice(0, 39).replace(/\s+\S*$/, '') + '…';
    // Its words keep their case: a prop's or a component's name is written as the system writes it.
    return 'Why ' + (d.reads === 'ruledOut' ? 'no ' : '') + t + '?';
  };
  var DEC_MARK_SVG = navMark('decisions').replace('class="cc-nav-mark"', 'class="cc-dec-mark-icon"');
  var DEC_MARK = {
    // The decisions about a component that name one of its props, by its label or its code name, or one of its options.
    // Never an answer on a rule (ofRule), as for a token: it is about the component whose page the rule is on, and only
    // quotes what the rule names, so it would mark every prop the rule happens to say.
    forProp: function (comp, p) { return DEC_ALL.filter(function (d) { return decHolds(d) && !d.ofRule && decComp(d) === comp && ([p.label, p.prop].some(function (n) { return n && decSays(d, n); }) || (p.options || []).some(function (o) { var l = String(o.label || ''); return l.length > 2 && !DEC_PLAIN[l.toLowerCase()] && decSays(d, l); })); }); },
    // The decisions that name a token by its name in the code or in Figma: a name of one word is too common to count.
    // Only a decision about the token itself (the owner's, 14 December 2026): never an answer on a rule (ofRule), which
    // only quotes what the rule names, and never a name that stands only inside words the decision quotes (“…”, a quote cut short included).
    forToken: function (t) { var ns = [t.var && String(t.var).replace(/^--/, ''), t.figma].filter(function (n) { return n && /[\/._ -]/.test(n); }); return DEC_ALL.filter(function (d) { if (!decHolds(d) || d.ofRule) return false; var own = d._own || (d._own = decWords([d.title, d.what].concat(d.ruledOut || []).map(function (x) { return String(x || '').replace(/“[^”]*(”|$)/g, ' '); }).join(' '))); return ns.some(function (n) { var w = decWords(n); return w.trim().length > 1 && own.indexOf(w) >= 0; }); }); },
    // The decisions that repeat a rule's own words, or name it by its id.
    forRule: function (r) { return DEC_ALL.filter(function (d) { return decHolds(d) && ((r.says && decWords(r.says).trim().split(' ').length > 2 && decSays(d, r.says)) || (r.id && decSays(d, r.id))); }); },
    // ask: the question in place of the decision's own words, where the row already names what it is about (a rule's
    // row, "Why this rule?"). A token's decisions are in its details panel, never on its row of the list.
    // In a details panel (a token's): each decision as plain words, what was decided, why when it was said, who and
    // when, and one small button that opens its card. Never the whole text as a link, and no column of labels (the
    // owner's, 14 December 2026).
    panel: function (list) { return (list || []).map(function (d) { var by = [d.by, d.at ? dayShort(d.at) : null].filter(Boolean).join(' · '); return '<div class="cc-dec-said"><p class="cc-dec-said-line">' + esc(titleOf(d)) + '</p>' + (d.why ? '<p class="cc-dec-said-line">' + esc(d.why) + '</p>' : '') + (by ? '<p class="cc-dec-said-line pg-dim">' + esc(by) + '</p>' : '') + '<p class="cc-dec-said-go"><button type="button" class="cc-btn cc-btn--s" data-dec-open="' + esc(decKey(d)) + '">' + DEC_MARK_SVG.replace('cc-dec-mark-icon', 'cc-link-mark') + 'Open decision</button></p></div>'; }).join(''); },
    html: function (list, ask) { return (list || []).map(function (d) { return '<button type="button" class="cc-dec-mark" data-dec-open="' + esc(decKey(d)) + '" title="' + esc(titleOf(d)) + '">' + DEC_MARK_SVG + esc(ask || decAsk(d)) + '</button>'; }).join(''); }
  };
  // A mark opens the decision's card, wherever it is (a component's page in a side panel included).
  document.addEventListener('click', function (e) {
    var m = e.target.closest && e.target.closest('[data-dec-open]'); if (!m) return;
    e.preventDefault(); e.stopPropagation();
    if (DEC_PAGE) DEC_PAGE.open(m.getAttribute('data-dec-open'));
  }, true);
  // Rules: how the system is built, in Figma and in the code (DATA.construction, construction-page.mjs). One table,
  // a row a rule: in Figma the rules it builds a component by (construction-grammar.mjs), the Figma file's own hygiene,
  // the components of one type compared with each other and the tokens; in the code what the code linting finds. Each
  // row says its side and who fixes it, its status (a rule once every component follows it; to fix when most do, the
  // team decided it, or it is the system's own rule; to decide otherwise) and how many follow it. Every column head
  // sorts by it, again for the other way round. A row opens in the side panel: what is suggested, every component or
  // place it changes and the decision under them, in one card; each fix is copied for the person's agent (renames are made by the engine's script,
  // --figma-fix; a name to give, layout and bindings are a person's; the code's change is a patch handed back). No
  // exceptions: a component follows it or is to fix. In the menu, unless the team leaves it out (controlCenter.construction).
  // The page lives at #rules; #construction, the address it had, opens it still.
  // The kind of rule each is, by the page's Area filter: the Rules page and a component's Rules area say it alike.
  var RULE_AREA = {
    naming: 'Naming',
    layout: 'Structure', layers: 'Structure', nesting: 'Structure', placement: 'Structure', wiring: 'Structure', interactions: 'Structure',
    architecture: 'Properties', products: 'Properties',
    variables: 'Tokens', tokens: 'Tokens', styles: 'Tokens',
    documentation: 'Documentation', code: 'Documentation'
  };
  // A sentence with each name in it a pill, as every name in the guide is (the owner's, 14 November 2026): a `name`
  // in backticks, and each of the names given where it stands as a word of its own. Only those names: a word like
  // "table" in a sentence stays a word. Documentation and Rules say their names the same way.
  var pillNamesIn = function (t, names) {
    names = (names || []).slice().sort(function (a, b) { return b.length - a.length; });
    var s = String(t || ''), out = [], i = 0, word = /[A-Za-z0-9_-]/;
    next: while (i < s.length) {
      if (s.charAt(i) === '`') { var e = s.indexOf('`', i + 1); if (e > i) { out.push('<code class="cc-name">' + esc(s.slice(i + 1, e)) + '</code>'); i = e + 1; continue; } }
      for (var k = 0; k < names.length; k++) {
        var n = names[k];
        if (s.substr(i, n.length) === n && !word.test(s.charAt(i - 1) || '') && !word.test(s.charAt(i + n.length) || '')) { out.push('<code class="cc-name">' + esc(n) + '</code>'); i += n.length; continue next; }
      }
      out.push(esc(s.charAt(i))); i++;
    }
    return out.join('');
  };
  // The Rules page's own table and panel, for a component's Rules area (33): the same rows, filters, sorting and panel,
  // filtered to the rules that change that component (the owner's, 16 November 2026). Set by the page below, null with
  // no rules. of(name): the rows that change it, to fix or to decide · tableHTML(rows) · wire(scope, rows) · open(key).
  var RULES_PAGE = null;
  if (DATA.construction) (function () {
    var G = DATA.construction, RULES = G.rules || [];
    hr(); if (G.listed) navLink('rules');
    var sec = section('rules', 'System', 'Rules', '');
    // The kind of rule each is, in five: how things are named, whatever is named; how a component is built inside; its
    // properties (its axes, its options and the shape its family shares); the values it binds, a Figma variable and a
    // style alike, which are one thing to a design system; and what says what it is for. Each rule keeps the finer kind
    // the engine judged it by (layers, nesting, wiring, placement) - this is how the page groups them, so no filter
    // offers one row and no word stands in two columns. Side says whether a rule is Figma's or the code's; an area
    // never does.
    var AREA = RULE_AREA;
    // Read in the order a person meets them, never A to Z: what things are called, what a component takes, how it is
    // built, what it binds, what says what it is for.
    var AREA_ORDER = ['Naming', 'Properties', 'Structure', 'Tokens', 'Documentation'];
    // Not run is grey, never Decide's amber: a check that has not run asks nothing of anyone yet (the owner's, 23 December 2026).
    var ST = { fix: ['differs', 'Fix'], decide: ['figma', 'Decide'], notrun: ['none', 'Not run'], rule: ['match', 'Done'] };
    var ORDER = { fix: 0, decide: 1, notrun: 2, rule: 3 };
    // Where each rule is, and who fixes it, as the Status page's To do says it.
    var SIDE = { figma: 'Figma', code: 'Code' };   // where a rule was read from, as the column head and the crumbs say it
    var OWNER = { figma: 'Design', code: 'Engineering', both: 'Design · Engineering' };   // two owners as any two values in a table cell: joined by " · " (the owner's, 1 December 2026)
    var rows = RULES.slice().sort(function (a, b) { return (a.side === 'code') - (b.side === 'code') || ORDER[a.status] - ORDER[b.status] || b.toFix.length - a.toFix.length; });
    var dot = parDot;
    var known = {}; COMPONENTS.forEach(function (c) { known[c.name] = 1; });
    var FIGMA_URLS = G.figmaUrls || {};
    var compHTML = function (n) { return known[n] ? '<a class="cc-uses-link" href="#' + esc(cid(n)) + '">' + esc(n) + '</a>' : esc(n); };
    // What a rule breaks at: a component, or a place (a file and line, a token, a brand) when it is not one.
    var atOf = function (t) { return t.component || t.where || ''; };
    var comps = function (r) { var seen = {}, out = []; r.toFix.forEach(function (t) { var a = atOf(t); if (!seen[a]) { seen[a] = 1; out.push(a); } }); return out; };
    var byComponent = function (r) { return r.toFix.every(function (t) { return !!t.component; }); };
    var unit = function (r, n) { return byComponent(r) ? (n === 1 ? 'component' : 'components') : (n === 1 ? 'place' : 'places'); };
    var plural2 = function (n) { return n === 1 ? 'component' : 'components'; };
    var followHTML = function (r) {
      if (r.status === 'notrun') return '<span class="pg-missing">Not checked yet</span>';   // a check that has not run counts nobody, never 0 of 0
      if (r.of == null) { var n = comps(r).length; return n ? n + ' ' + unit(r, n) + ' to change' : '<span class="pg-missing">Nothing breaks it</span>'; }
      var p = Math.round(r.follows / (r.of || 1) * 100);
      return '<span class="cc-cx-follow">' + r.follows + ' of ' + r.of + ' <span class="pg-par-val cc-cx-share">(' + p + '%)</span></span><span class="cc-cx-follow-bar">' + healthBar(p) + '</span>';   // how many and the share on one line, the bar under them
    };
    var cmd = 'rms-design-system-engine';
    // The one change for every component a rule has to fix, as it is copied for the person's agent: renames the engine writes,
    // names for unnamed layers Claude proposes as one list, layout and bindings Claude walks through; the code's change
    // handed back as a patch, never written over the code people wrote.
    // A change the team does not make: each component keeps its own, on purpose and with the reason the person gives in
    // their own words (--keep), and the advice leaves it out from then on. Never a reason written for them.
    // A place no component owns (a custom property in the theme) is kept by its name alone, all of them in one run.
    var keepAll = function (r) {
      var owned = r.keep.filter(function (k) { return k.component; }), loose = r.keep.filter(function (k) { return !k.component && k.match; });
      var runs = owned.map(function (k) { return cmd + ' --keep --component ' + k.component + (k.match ? ' --match "' + k.match + '"' : '') + ' --reason "<my words>"'; });
      if (loose.length) runs.push(cmd + ' --keep --match "' + loose.map(function (k) { return k.match; }).join(',') + '" --reason "<my words>"');
      return 'Keep ' + r.keep.map(function (k) { return k.component || k.match; }).join(', ') + ' as ' + (r.keep.length === 1 ? 'it is' : 'they are') + ', on purpose: "' + r.says + '" does not apply to ' + (r.keep.length === 1 ? 'it' : 'them') + '. Ask me why, in my own words, then run '
        + runs.join(' and ') + '.';
    };
    // A state a kind usually has is also answered for one component alone (usual-states.mjs): one that never needs it is
    // left out, and the rule holds for the rest. With one component asked about, its No is that component's own.
    var noneOf = function (r) {
      var cs = comps(r), run = function (c) { return cmd + ' --construction ' + r.id + ' no --component ' + c; };
      return cs.length === 1 ? cs[0] + ' needs none, on purpose: "' + r.says + '" does not apply to it. Run ' + run(cs[0]) + '.'
        : 'Some of these need none, on purpose: "' + r.says + '" (' + cs.join(', ') + '). Ask me which ones, then for each run ' + run('<name>') + '.' + (r.status === 'decide' ? ' Then ask me if the rest should have it, and run ' + cmd + ' --construction ' + r.id + ' yes or no.' : '');
    };
    var applyAll = function (r) {
      var cs = comps(r), n = cs.length, f = (r.toFix[0] || {}).fix || {};
      var lead = 'Make every ' + (byComponent(r) ? 'component' : 'place') + ' follow the system\'s construction rule "' + r.says + '" (' + n + ' ' + unit(r, n) + ' to change: ' + cs.join(', ') + '). ';
      if (r.side === 'code') return lead + (r.status === 'decide' ? 'Give me one list with each one and the choice it takes, for me to decide, and change no code.' : 'Hand each change back as a patch for a person to apply, and change no code yourself.');
      if (f.what) return lead + 'Run ' + cmd + ' --figma-fix --rule ' + r.id + ', then apply the script it writes.';
      if (f.layers) return lead + 'Run ' + cmd + ' --figma-fix --rule ' + r.id + ': read in Figma what each unnamed layer holds, propose one list of names, and once I approve it run it again with --names and apply the script it writes.';
      if (r.status === 'decide') return lead + 'Give me one list with each one and the choice it takes, for me to decide, and change nothing in Figma yet.';
      return lead + 'The engine does not change layout or variable bindings: give me one list of what to change in Figma, component by component, in the order to do it.';
    };
    // A decision's buttons, as Documentation's are: the same buttons in a row under the task, each copying its decision
    // for the person's agent (copyAction), and one line under them that says it was copied.
    // See in Figma for a Figma task: one component opens its node, several open the file their nodes are in (a node's
    // link without its node). Nothing when Figma gave no link.
    var seeInFigma = function (r) {
      var cs = comps(r), urls = cs.map(function (c) { return FIGMA_URLS[c]; }).filter(Boolean);
      if (!urls.length) return '';
      var one = cs.length === 1, u = one ? urls[0] : urls[0].replace(/([?&])node-id=[^&#]*&?/, '$1').replace(/[?&]$/, '');
      return '<p class="cc-see">' + sysButton('a', 'See in Figma', ' href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc(one ? 'Open ' + cs[0] + ' in Figma' : 'Open the Figma file') + '" data-see="cc-cx-figma"', null, null, FIGMA_SVG) + '</p>';
    };
    var copyBtn = function (k, head, text) { return copyAction(head, text, k, 'Sends the decision to your agent'); };
    var decideRow = function (btns) { return '<div class="cc-il-group-actions" role="group" aria-label="Decision">' + btns + SAID + '</div>'; };
    // A rule read in Figma and in the code is two rows of the same name, each side with a status and a panel of its own.
    // Where the Source column has no room (a phone), the side is said under the name, on those rows alone (the owner's,
    // 29 December 2026).
    var sideOf = function (r) { return r.side || 'figma'; }, IN = { figma: 'In Figma', code: 'In the code' };
    var sideHTML = function (r) { return rows.some(function (x) { return x.says === r.says && sideOf(x) !== sideOf(r); }) ? ' <span class="pg-par-val cc-cx-in">' + IN[sideOf(r)] + '</span>' : ''; };
    var rowHTML = function (r, i) {
      return '<tr class="cc-row-open" tabindex="0" data-cx-row="' + i + '" data-chip="' + r.status + '" data-f data-f-area="' + esc(AREA[r.area] || capital(r.area)) + '" data-f-source="' + esc(SIDE[r.side] || SIDE.figma) + '" data-f-status="' + esc(ST[r.status][1]) + '"><td><strong>' + esc(r.says) + '</strong>' + DEC_MARK.html(DEC_MARK.forRule(r), 'Why this rule?') + sideHTML(r) + '</td><td>' + esc(AREA[r.area] || capital(r.area)) + '</td><td>' + esc(SIDE[r.side] || SIDE.figma) + '</td><td>' + followHTML(r) + '</td><td>' + esc(OWNER[r.who] || OWNER.figma) + '</td><td>' + dot(ST[r.status][0], ST[r.status][1]) + '</td><td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    // A column head sorts by it; clicked again, the other way round. A name A to Z, a share and a status with what is
    // most open first; rules of the same value keep the page's own order. A row keeps its number (data-cx-row), so it
    // opens the rule it opened before however the table is sorted.
    var SORT = [
      ['Rule', function (r) { return r.says.toLowerCase(); }],
      ['Area', function (r) { return (AREA[r.area] || capital(r.area)).toLowerCase(); }],
      ['Source', function (r) { return (SIDE[r.side] || SIDE.figma).toLowerCase(); }],
      ['Follow it', function (r) { return r.of ? r.follows / r.of : comps(r).length ? 0 : 1; }],
      ['Owned by', function (r) { return (OWNER[r.who] || OWNER.figma).toLowerCase(); }],
      ['Status', function (r) { return ORDER[r.status]; }]
    ];
    var sortOf = {}; SORT.forEach(function (c) { sortOf[c[0]] = c[1]; });
    var cxKey = function (r) { return 'cx:' + r.id; };
    RULE_ROWS = function () { return rows.map(function (r) { return { says: r.says, area: AREA[r.area] || capital(r.area), key: cxKey(r) }; }); };
    var panel = function (i, from) {
      var r = rows[i]; if (!r) return;
      var m = panelShell('cc-cx-panel', 'Rules'); m._key = cxKey(r);
      var card = panelCard;
      var cs = comps(r), byC = {}, n = cs.length;
      r.toFix.forEach(function (t) { var a = atOf(t); (byC[a] = byC[a] || []).push(t); });
      var WAY_HEAD = { own: 'Variables made for each component', shared: 'Shared variables' };
      var lower = function (x) { return String(x).replace(/^\w/, function (c) { return c.toLowerCase(); }); };
      var pct = r.of ? Math.round(r.follows / r.of * 100) : null;
      // The names a change says (what it renames, to what, the property an option is of, the layers to name, the
      // component), each a pill wherever it is said.
      var namesOf = function (t) { var f = t.fix || {}; return [f.from, f.to, f.prop, t.component].concat(f.layers || []).filter(function (x) { return x && String(x).length > 1; }); };
      var allNames = []; r.toFix.forEach(function (t) { allNames = allNames.concat(namesOf(t)); });
      // One action a line: a change that also offers another ("…, or delete it", "…. Otherwise make it a variant") says
      // its action, and the other way on a quieter line under it, never both in one sentence.
      var actionOf = function (x) {
        var s = String(x || ''), m = s.match(/^(.*?)\.? Otherwise (.+)$/) || s.match(/^(.*), or ([^,]+)$/);
        return m ? { main: m[1], or: (/Otherwise/.test(s) ? 'Otherwise ' : 'Or ') + m[2] } : { main: s, or: '' };
      };
      // A fix that names its place's details after the action ("Bind each state's own token: label in Disabled…") splits
      // there: the action, and what this place does. A colon inside brackets ("(Theme: Dark)") is part of the details.
      var headOf = function (x) {
        var t = String(x || ''), depth = 0;
        for (var i = 0; i < t.length - 1; i++) {
          var ch = t.charAt(i);
          if (ch === '(' || ch === '[') depth++;
          else if ((ch === ')' || ch === ']') && depth) depth--;
          else if (ch === ':' && t.charAt(i + 1) === ' ' && !depth) return { head: t.slice(0, i), rest: t.slice(i + 2) };
        }
        return null;
      };
      // The action every change shares, said once under What to do, so a rule with one place never says its line twice
      // (above and on its row): each row then says only what its place does.
      var sharedHead = '';
      // What every change shares is said once, above them (the owner's rule, 10 November 2026): the other way, when every
      // one offers the same.
      var ors = {}; r.toFix.forEach(function (t) { ors[actionOf((t.fix && t.fix.say) || t.value).or] = 1; });
      var sharedOr = Object.keys(ors).length === 1 ? Object.keys(ors)[0] : '';
      // The same condition on every change (", if it shows or hides a layer") is said once too, with the other way.
      var conds = {}; r.toFix.forEach(function (t) { var c = actionOf((t.fix && t.fix.say) || t.value).main.match(/, (if .+)$/); conds[c ? c[1] : ''] = 1; });
      var sharedIf = Object.keys(conds).length === 1 ? Object.keys(conds)[0] : '';
      var bare = function (x) { return sharedIf ? x.replace(', ' + sharedIf, '') : x; };
      var sentence = function (t) { return '<p class="cc-il-line">' + pillNamesIn(t, allNames) + '</p>'; };
      var noteOf = function (t) { return t ? '<span class="cc-il-source">' + pillNamesIn(t, allNames) + '</span>' : ''; };
      var u = byComponent(r) ? plural2(n) : (n === 1 ? 'place' : 'places');
      // What to do comes first, says only what to do, and holds the decision: one task, one decision, for every
      // component the rule changes. Why says how much of the system already follows it.
      var lead = '', why = '', see = '', actions = '', ifYes = '';
      // One card a decision or task (the owner's, 14 December 2026): its question or task as the heading, one line
      // under it, the buttons after, See in Figma under the card.
      var wtd = function (head, text) { return '<div class="cc-wtd"><span class="wtd-head">' + head + '</span>' + (text ? '<span class="wtd-part"><span class="wtd-text">' + text + '</span></span>' : '') + '</div>'; };
      // How many follow it is its own card, Follow it, as the table's column is. Why keeps the rest.
      if (r.status === 'rule') why = '';
      else if (r.ways) {
        var best = r.ways[0], other = r.ways[1];
        lead = wtd('Which way should every component be built?', esc('The others then change to match.'));
        actions = decideRow(r.ways.map(function (w, k) { return copyBtn(k ? 'change' : 'approve', WAY_HEAD[w.way] + (k ? '' : ' (suggested)'), 'The system\'s construction rule: "' + w.says + '". Run ' + cmd + ' --construction ' + r.id + ' ' + w.way + '.'); }).join(''));
        why = '<p>' + esc(best.follows + ' of ' + r.of + ' components ' + lower(best.says) + '.') + '</p><p class="pg-par-val">' + esc(other.follows + ' ' + lower(other.says) + '.') + '</p>';
      }
      else if (r.status === 'decide') {
        // A Figma rule to decide: See in Figma too, to check there before deciding. Deciding writes nothing in Figma.
        // What is approved, then what it changes, then the answer (the owner's, 15 December 2026): a person sees what
        // they accept and which components it reaches before the buttons. The question already says how many, so the
        // list needs no line of its own over it (the owner's, 20 December 2026).
        // The change every place takes, said once under the question, so each row says only what its place does.
        var dHeads = {}; r.toFix.forEach(function (t) { var h = headOf(actionOf((t.fix && t.fix.say) || t.value).main); dHeads[h ? h.head : '\u0000'] = 1; });
        var dh = Object.keys(dHeads);
        if (n > 1 && dh.length === 1 && dh[0] !== '\u0000') sharedHead = dh[0];
        lead = wtd('Make this a system rule for ' + (n === 1 ? cs[0] : 'these ' + n + ' ' + u) + '?', sharedHead ? pillNamesIn(sharedHead.replace(/\.?$/, '.'), allNames) : '');
        actions = decideRow(copyBtn('approve', 'Yes', 'Make it a construction rule of the system: "' + r.says + '". Run ' + cmd + ' --construction ' + r.id + ' yes.') + (r.perComponent && n > 1 ? copyBtn('change', 'Only some', noneOf(r)) : '') + copyBtn('drop', 'No', r.perComponent && n === 1 ? noneOf(r) : 'It is not a construction rule of the system: "' + r.says + '". Run ' + cmd + ' --construction ' + r.id + ' no.'));
        see = r.side === 'code' ? '' : seeInFigma(r);
        why = (pct < 50 ? '<p class="pg-par-val">' + esc('Fewer than half do. Make it the rule only if it is how the system should be built.') + '</p>' : '');
      }
      else {
        // Every change the same action (its names aside): that action is the task, else the count of what changes.
        var mains = {}; r.toFix.forEach(function (t) { mains[actionOf((t.fix && t.fix.say) || t.value).main] = 1; });
        var one = Object.keys(mains).length === 1 ? Object.keys(mains)[0] : '';
        var heads = {}; r.toFix.forEach(function (t) { var h = headOf(actionOf((t.fix && t.fix.say) || t.value).main); heads[h ? h.head : '\u0000'] = 1; });
        var hs = Object.keys(heads);
        if (hs.length === 1 && hs[0] !== '\u0000' && !(r.kind === 'break' && r.todo)) { sharedHead = hs[0]; one = sharedHead; }
        var orLine = sharedIf && sharedOr ? 'Only ' + sharedIf.replace(/^if /, 'where ') + '. Otherwise ' + sharedOr.replace(/^(Or|Otherwise) /, '').replace(/\.?$/, '.') : sharedOr ? 'If that does not fit, ' + sharedOr.replace(/^(Or|Otherwise) /, '').replace(/\.?$/, '.') : '';
        lead = wtd(pillNamesIn(r.kind === 'break' && r.todo ? r.todo : r.perComponent ? 'Give ' + (n === 1 ? cs[0] : 'each of these ' + n + ' components') + (/^[aeiou]/i.test(r.state) ? ' an ' : ' a ') + r.state + ' state.' : one ? one.replace(/\.?$/, '.') : 'Change the ' + n + ' ' + u + ' that don\'t follow it, as listed below.', allNames), orLine ? pillNamesIn(orLine, allNames) : '')
          // The page never writes in Figma itself: a Figma task sends its fix to the person's agent, who shows each change
          // and asks before writing there, beside See in Figma (the owner's, 21 December 2026). The code's change is
          // handed back as a patch, so its task keeps the button that asks for one.
          ;
        // A Figma task is sent to the person's agent, who shows the change and asks before writing anything there.
        actions = r.side === 'code' ? decideRow(copyBtn('approve', n === 1 ? 'Apply it' : 'Apply to all ' + n, applyAll(r)) + (r.keep && r.keep.length ? copyBtn('drop', r.keep.every(function (k) { return !k.component; }) ? (r.keep.length === 1 ? 'Keep it as it is' : 'Keep them as they are') : r.keep.length === 1 ? 'Keep its own code' : 'Keep their own code', keepAll(r)) : r.perComponent ? copyBtn('drop', n === 1 ? 'Not needed' : 'Not all need it', noneOf(r)) : ''))
          : '<div class="cc-il-group-actions" role="group" aria-label="Fix">' + copyAction('Send to your agent', 'In Figma, make ' + (n === 1 ? 'this component' : 'these ' + n + ' ' + u) + ' follow the construction rule "' + r.says + '": ' + r.toFix.map(function (t) { return atOf(t) + ': ' + ((t.fix && t.fix.say) || t.value); }).join('. ') + '. Use the figma-edits recipe of rms-design-system-engine: show me each change and ask me before writing anything in Figma.', 'approve', 'Sends the task to your agent') + SAID + '</div>';
        // A state one component never needs is left out from here too, on Figma's side as on the code's.
        if (r.side !== 'code' && r.perComponent) actions = actions.replace(SAID, function () { return copyBtn('drop', n === 1 ? 'Not needed' : 'Not all need it', noneOf(r)) + SAID; });
        see = r.side === 'code' ? '' : seeInFigma(r);
      }
      // The draft: every component or place the task changes, as labelled values (kvOne): the components on the
      // left, what they take on the right, one change a line. Components that take the same changes share one entry, so
      // what they share is said once. Never a table and never a box drawn as one (a border, a head, lines between rows):
      // the draft sits in a row of the rules' own table, in a card of its panel (the owner's choice, 11 November 2026). Only a
      // Figma task links to Figma, so the person can check there whether it holds and what it is about; any other opens
      // the component's page.
      var saysOf = function (c) { return byC[c].map(function (t) { return (t.fix && t.fix.say) || t.value; }); };
      var groups = [], at = {};
      cs.forEach(function (c) { var says = saysOf(c), k = says.join('\u0000'); if (!(k in at)) { at[k] = groups.length; groups.push({ says: says, cs: [] }); } groups[at[k]].cs.push(c); });
      var pill = function (c) { var u = r.side === 'figma' && FIGMA_URLS[c]; return u ? '<a class="cc-uses-link cc-cx-figma" href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc('Open ' + c + ' in Figma') + '">' + FIGMA_SVG + esc(c) + '</a>' : byComponent(r) ? compHTML(c) : '<code class="cc-name">' + slashes(c) + '</code>'; };
      var detailOf = function (m) { var h = sharedHead && headOf(m); return h && h.head === sharedHead ? h.rest.replace(/^\w/, function (c) { return c.toUpperCase(); }) : m; };
      var sayHTML = function (x) { var a = actionOf(x); return '<span class="cc-cx-say">' + pillNamesIn(detailOf(sharedOr ? bare(a.main) : a.main), allNames) + (a.or && a.or !== sharedOr ? noteOf(a.or) : '') + '</span>'; };
      // What to do is said once, by the task above (the owner's, 15 December 2026): the list's column says the change each
      // row takes, and on a rule still to decide, what would change if the team says yes, never a second What to do.
      // A list of items, one change a row, in columns, with a line between rows, so which component or token each change
      // is for is read on its row (the owner's, 16 November 2026). A rename says the name now and the name it takes, each
      // in its own column, the labels said once above them. Any other change says what to do beside what takes it.
      var renames = r.toFix.every(function (t) { return t.fix && t.fix.from && t.fix.to; });
      // Places that share an action, where not all of them do: each action said once, over the places that take it, and
      // each place then says only its own part (the owner's, 20 December 2026: the same action on every row read as a
      // wall). Only where every change has an action to share and at least one is shared.
      var groupedRows = function () {
        if (sharedHead || n < 2) return '';
        var by = {}, order = [];
        var ok = cs.every(function (c) { var raw = saysOf(c), h = raw.length === 1 && headOf(actionOf(raw[0]).main); if (!h || actionOf(raw[0]).or) return false; if (!(h.head in by)) { by[h.head] = []; order.push(h.head); } by[h.head].push([c, h.rest]); return true; });
        if (!ok || order.length === cs.length) return '';
        return order.map(function (h) {
          return '<li class="cc-cx-row cc-cx-row--group"><p>' + pillNamesIn(h.replace(/\.?$/, '.'), allNames) + '</p></li>'
            + by[h].map(function (x) { return '<li class="cc-cx-row"><span>' + pill(x[0]) + '</span><span><span class="cc-cx-say">' + pillNamesIn(x[1].replace(/^\w/, function (ch) { return ch.toUpperCase(); }), allNames) + '</span></span></li>'; }).join('');
        }).join('');
      };
      var slashes = function (x) { return String(x).split('/').map(function (p) { return '<span class="cc-nw">' + esc(p) + '</span>'; }).join('/<wbr>'); };   // a long name breaks only between its parts, never at a hyphen inside one
      var nameCode = function (x) { return '<code class="cc-name">' + slashes(x) + '</code>'; };
      var head = function (cells) { return '<li class="cc-cx-row cc-cx-row--head" aria-hidden="true">' + cells.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</li>'; };
      // A name renamed whole (a token: its name is the place) is two columns, what it is now and the name it takes. A part
      // of it renamed (a property, an option) is three: what holds it, the name now and the name it takes.
      var whole = renames && r.toFix.every(function (t) { return t.fix.from === atOf(t); });
      var three = renames && !whole;
      // Each component or place, its change under it: one item a row, stacked, so what it is and what it takes read
      // together (the owner's, 15 December 2026), never two columns to read across.
      var changeRows = whole
        ? r.toFix.map(function (t) { return '<li class="cc-cx-row"><span>' + pill(atOf(t)) + '</span><span class="cc-cx-say">Rename to ' + nameCode(t.fix.to) + '</span></li>'; }).join('')
        : three
        ? r.toFix.map(function (t) { return '<li class="cc-cx-row"><span>' + pill(atOf(t)) + '</span><span class="cc-cx-say">Rename ' + nameCode(t.fix.from) + ' to ' + nameCode(t.fix.to) + '</span></li>'; }).join('')
        : groupedRows() || cs.map(function (c) { var raw = saysOf(c); return raw.join(' ').indexOf(' ' + c + ' ') >= 0 ? '<li class="cc-cx-row"><p>' + raw.map(esc).join(' ') + '</p></li>'   /* a change that names its component is a plain sentence, without its pill (the owner's, 15 December 2026) */
          : '<li class="cc-cx-row"><span>' + pill(c) + '</span><span>' + raw.map(sayHTML).join('') + '</span></li>'; }).join('');
      var list = n ? '<div class="cc-cx-changes">' + (ifYes ? '<p class="cc-cx-changes-head">' + esc(ifYes + ' (' + n + ' ' + unit(r, n) + ')') + '</p>' : '') + '<ul class="cc-cx-rows cc-cx-rows--stack">' + changeRows + '</ul></div>' : '';
      // A family's rule: every way its components are built, how many each, so the choice is seen whole.
      var fam = /^family-/.test(r.id) ? (G.families || []).filter(function (x) { return 'family-' + x.family === r.id; })[0] : null;
      // Labelled values, as the draft is: the panel opens from a row of the rules' table.
      var ways = fam ? '<div class="cc-cx-changes">' + kvOne(fam.shapes.map(function (x) { return [x[0], esc(x[1] + (x[1] === 1 ? ' component' : ' components'))]; }), 'cc-cx-kv') + '</div>' : '';
      // A rule the team already wrote into its linter (lint-config.mjs): where, the setting, and what the linter itself
      // reports for it, so its findings and the engine's are one list. Labelled values, as the draft is.
      var dl = r.decidedIn, TOOL = { eslint: 'ESLint', stylelint: 'stylelint' };
      var decidedCard = dl ? card('Decided in the team\'s ' + (TOOL[dl.tool] || dl.tool) + ' config', kvOne([['Where', '<code>' + esc(dl.file + ':' + dl.line) + '</code>'], ['Setting', '<code>' + esc(dl.setting + ' ' + JSON.stringify(dl.value)) + '</code>']]
        .concat(dl.reported != null ? [[(TOOL[dl.tool] || dl.tool) + ' reports', esc(dl.reported === 0 ? 'Nothing for this setting' : dl.reported + (dl.reported === 1 ? ' finding' : ' findings') + ' for this setting')]] : []), 'cc-cx-kv')) : '';
      // What to do first, then the facts: its status, who owns it, why, and every component it changes.
      // A token order rule's detail, under what to do (token-grammar.mjs, places): each part where most names put it,
      // with one of the system's own names that does. Labelled values, as the draft is.
      var placesCard = (r.places || []).length ? card('Where most names put it', kvOne(r.places.map(function (p) { return [p.what, esc(p.at) + (p.example ? '<span class="pg-par-val">Like ' + namePill(p.example) + '</span>' : '')]; }), 'cc-cx-kv')) : '';
      // A task said whole in What to do (one component: which, where and what to use, construction-page.mjs saidWhole)
      // lists nothing under it, which would only say it again.
      // Each column of the table a card of its own, by its name (the owner's rule, 29 November 2026): Area, Source,
      // Follow it, Owned by and Status, the rule itself being the title.
      var follow = r.status === 'notrun' ? 'Not checked yet: it waits on a fresh scan of Figma.' : r.status === 'rule' ? (r.of == null ? 'Nothing found that breaks it.' : 'Every one follows it.') : r.of != null ? r.follows + ' of ' + r.of + ' ' + (r.kind === 'break' ? '' : unit(r, r.of) + ' ') + '(' + pct + '%) already follow it.' : n + ' ' + unit(r, n) + ' to change.';
      // A rule's longer description, when its short name in the table leaves something to say (the owner's, 1 December
      // 2026): the table keeps the plain name, the panel says the rest.
      // The top of the panel is one What to do (the owner's, 15 December 2026): what is approved or done, every component
      // it changes with its change beside it, why in one line, then the buttons; never a Description and a list
      // of components apart. Below it, each column of the table a card of its own, as everywhere in the control center.
      // Why goes under the question or task it explains, before the places it lists (the owner's, 20 December 2026).
      // A check that has not run (the last scan did not keep what it reads): what to do is to scan again, and it says
      // why, with the request the Figma card's button sends too (doneCard). Nothing else is known, so nothing else is said.
      if (r.status === 'notrun') {
        lead = '<p class="cc-il-line">' + esc('Read Figma again to run this check. It looks at ' + r.waits + ', which the last scan did not include.') + '</p>';
        actions = '<div class="cc-il-group-actions" role="group" aria-label="Scan">' + copyAction('Rescan with your agent', ENGINE + ' refresh the Figma data', 'approve') + SAID + '</div>';
        list = ''; see = ''; follow = 'Not checked yet';
      }
      var body = card('What to do', lead + (r.detail ? '<p class="cc-cx-why-line">' + pillNamesIn('Why? ' + r.detail) + '</p>' : '') + (r.status === 'rule' || r.saidWhole ? '' : list) + actions) + placesCard
        + card('Area', '<p>' + esc(AREA[r.area] || capital(r.area)) + '</p>') + card('Source', '<p>' + esc(SIDE[r.side] || SIDE.figma) + '</p>', see ? { see: see } : null) + card('Follow it', '<p>' + esc(follow) + '</p>' + (r.of ? '<span class="cc-cx-follow-bar">' + healthBar(pct) + '</span>' : ''))   /* the table's bar too (the owner's, 1 December 2026) */
        + card('Owned by', '<p>' + esc(OWNER[r.who] || OWNER.figma) + '</p>') + card('Status', '<p>' + dot(ST[r.status][0], ST[r.status][1]) + '</p>')
        + decidedCard + card('Why', why)
        + (fam ? card('How the ' + fam.components + ' in the family are built', ways) : '');
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Rules'], title: r.says, body: body });
      panelShow(m, from);
    };
    // A check that waits on a fresh read of Figma is Not run in the table, never Done on nothing, and the Figma card asks
    // for the scan (capture-waits.mjs, doneCard): no banner above the table.
    // The library's health: one number from the rules the team keeps, each kind's beside it, and the change since the
    // last day it was built (library-score.mjs). A list, as everything around the rules' table is.
    // One card a side (doneCard, 00-start.js): every rule in the colour of its state, the share done in the middle.
    // Done is green, to decide amber and to fix red, as the filters' dots under them say.
    var RULE_STATE = { rule: 'done', decide: 'check', fix: 'fix' };   // a check Not run counts nowhere: it has said nothing yet
    // What a side's card counts, said in its tip.
    var RULES_HOW = function (name) { return 'The rules read from ' + (name === 'Code' ? 'the code' : name) + ' that every component already follows, out of all of them.'; };
    var sideCard = function (side, name) { return doneCard(name, RULES.filter(function (r) { return (r.side || 'figma') === side && r.status !== 'notrun'; }).map(function (r) { return { state: RULE_STATE[r.status] || 'fix' }; }), RULES_HOW(name), ['Done', 'Decide', 'Fix'], { rules: true }); };
    var cards = sideCard('figma', 'Figma') + sideCard('code', 'Code');
    // The table, for this page and for a component's Rules area alike: the rows given, each keeping its number in the
    // page's own list (data-cx-row), so it opens the same panel wherever it is.
    var tableHTML = function (list) { return '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-cx-table"><colgroup><col class="cc-cx-rule"><col class="cc-cx-col"><col class="cc-cx-col"><col class="cc-cx-follow-col"><col class="cc-cx-owner-col"><col class="cc-cx-col"><col></colgroup><thead><tr>' + SORT.map(function (c) { return '<th data-sort="' + esc(c[0]) + '" aria-sort="none"><button type="button" class="cc-mx-sort">' + esc(c[0]) + MX_TRI + '</button></th>'; }).join('') + '<th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + list.map(function (r) { return rowHTML(r, rows.indexOf(r)); }).join('') + '</tbody></table></div></div>'; };
    var open = function (tr) { if (tr) panel(+tr.getAttribute('data-cx-row'), tr); };
    // Sorted in place: the rows are moved, never built again, so a row the filter hid stays hidden and the panel still
    // finds it. Each table keeps its own order.
    var sortBy = function (table, key) {
      var val = sortOf[key]; if (!val || !table) return;
      table._sortDir = table._sortKey === key ? -table._sortDir : 1; table._sortKey = key;
      var tb = table.tBodies[0], dir = table._sortDir;
      // Every row, those the filters parked outside the table too, and the order they are kept in: sorting only the rows
      // in the table, the filters drew them again in the order they kept, and nothing moved (the owner's, 2 December
      // 2026). As the Accessibility table sorts.
      var sorted = allRows(tb).sort(function (a, b) {
        var x = rows[+a.getAttribute('data-cx-row')], y = rows[+b.getAttribute('data-cx-row')], u = val(x), v = val(y);
        return (u < v ? -1 : u > v ? 1 : 0) * dir || ORDER[x.status] - ORDER[y.status];
      });
      if (tb._order) { tb._order = sorted; sorted.forEach(function (tr) { if (tr.parentNode === tb) tb.appendChild(tr); }); } else sorted.forEach(function (tr) { tb.appendChild(tr); });
      rowsMoved(tb);
      Array.prototype.forEach.call(table.querySelectorAll('th[data-sort]'), function (th) { th.setAttribute('aria-sort', th.getAttribute('data-sort') === key ? (dir > 0 ? 'ascending' : 'descending') : 'none'); });
    };
    // A head sorts, a row opens its panel on a click or Enter, and the filters above the table: scoped to where the
    // table is (this page, or a component's area).
    // All, then a chip a status with its own dot, read at a glance, then the area and the side as lists. They combine,
    // and each says how many rows it would leave beside the others.
    var cxStatusChips = ['fix', 'decide', 'notrun', 'rule'].filter(function (k) { return k !== 'notrun' || RULES.some(function (r) { return r.status === 'notrun'; }); }).map(function (k) { return { key: k, label: ST[k][1], dot: ST[k][0], col: 'status', word: ST[k][1] }; });
    var wire = function (scope, list) {
      scope.addEventListener('click', function (e) {
        var th = e.target.closest('.cc-cx-table th[data-sort]'); if (th) { sortBy(th.closest('table'), th.getAttribute('data-sort')); return; }
        if (e.target.closest('a, button')) return; open(e.target.closest('tr[data-cx-row]'));
      });
      scope.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-cx-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
      filterBar(scope, { total: list.length, said: 'rules', chips: cxStatusChips, cols: [{ key: 'status' }, { key: 'source', label: 'Source' }, { key: 'area', label: 'Area', order: AREA_ORDER }] });
    };
    var openKey = function (key) { var i = rows.findIndex(function (r) { return cxKey(r) === key; }); if (i >= 0) panel(i, null); return i >= 0; };
    sec.insertAdjacentHTML('beforeend', tableHTML(rows));
    tableNone(sec.querySelector('.cc-cx-table'), 'rules', { head: 'No rule has been mined yet', say: 'A rule is read from what most components already do. The next run that reads the library fills this table.' });
    sec._openKey = openKey;
    wire(sec, rows);
    // A component's Rules area: the rules that change it, on either side, to fix or to decide.
    RULES_PAGE = {
      of: function (name) { return rows.filter(function (r) { return r.status !== 'rule' && r.toFix.some(function (t) { return t.component === name; }); }); },
      tableHTML: tableHTML, wire: wire, open: openKey
    };
    // The health above the filters: it says where the system stands; the filters, under it, stay as the table scrolls.
    doneCards(sec, cards);
  })();
  if (!document.getElementById('rules')) emptyPage('rules', null, 'System', 'Rules', 'No rules yet', 'The rules every component follows show here once the engine has read Figma and the code together.', null);
  // The changes made in Figma: each change made to a component in Figma through the engine (DATA.figmaChanges,
  // component-change.mjs). They are rows of the Activity table below, a row a change: what was asked, its steps and its
  // status (waiting to be made, made as said, not as said). A row opens its before and after in the side panel: what
  // the change said it would do (the read before beside the same once changed), what Figma shows once read again, and
  // where it is not what was said; where the component is used, what it breaks, what it adds and who signed it off,
  // and the faults it already had.
  var FCH = DATA.figmaChanges || [];
  var fcKey = function (x) { return 'doc:fc:' + x.component + ':' + x.at; };
  // Its rows and its panel, built here and read in the Activity table below: a change made in Figma is a change to the
  // system, so it is read where every other change is (the owner's, 23 November 2026, when it stopped being a page of
  // its own). fcWhat: what the row says; fcWho: who stands behind it; fcOpen: its before and after in the side panel.
  var fcWhat = null, fcWho = null, fcOpen = null;
  if (FCH.length) (function () {
    var ST = { waiting: ['figma', 'Waiting to be made'], made: ['match', 'Made as said'], 'not as said': ['differs', 'Not as said'], 'taken back': ['figma', 'Taken back'] };
    var dot = parDot;
    var known = {}; COMPONENTS.forEach(function (c) { known[c.name] = 1; });
    var compHTML = function (n) { return known[n] ? '<a class="cc-uses-link" href="#' + esc(cid(n)) + '/history">' + esc(n) + '</a>' : esc(n); };
    var SIGN = { added: '+', removed: '−', renamed: '↻', moved: '→', changed: '~' };
    var SECT = { skeleton: 'Its layers', architecture: 'Axes, options and properties', variables: 'Variables' };
    var diffTable = function (d) {
      var items = [];
      ['skeleton', 'architecture', 'variables'].forEach(function (k) { (d && d[k] || []).forEach(function (x) { items.push([['Part', esc(SECT[k])], ['What', '<span aria-hidden="true">' + esc(SIGN[x.change] || '·') + '</span> ' + esc(capital(x.change)) + ' ' + esc(x.what)],
        ['Before → after', (x.from != null ? '<code>' + esc(x.from) + '</code>' : '') + (x.from != null && x.to != null ? ' → ' : '') + (x.to != null ? '<code>' + esc(x.to) + '</code>' : '')]]); }); });
      // A list: the panel opens from a row of the Changes in Figma table.
      return items.length ? kvList(items) : '<p class="cc-il-line">Nothing changes.</p>';
    };
    var panel = function (i, from) {
      var x = FCH[i]; if (!x) return;
      var m = panelShell('cc-fc-panel', 'Changes in Figma'); m._key = fcKey(x);
      var card = panelCard;
      var lines = function (l) { return (l || []).map(function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; }).join(''); };
      var u = x.usedBy, lib = u && u.library;
      var used = u ? (u.products.length ? '<p class="cc-il-line">The code of ' + namePills(u.products) + '</p>' : '') + (u.inside.length ? '<p class="cc-il-line">Inside ' + namePills(u.inside) + '</p>' : '') + lines([u.screens ? u.screens + ' Figma screen' + (u.screens === 1 ? '' : 's') : '',
        lib && lib.instances != null ? lib.instances + ' instance' + (lib.instances === 1 ? '' : 's') + ' in ' + lib.files + ' team file' + (lib.files === 1 ? '' : 's') + ' (Figma\'s library analytics)' : 'Team files the engine does not read are not counted' + (lib && lib.unseen ? ': ' + lib.unseen : '') + '.'].filter(Boolean)) : '';
      var after = x.status === 'waiting' ? '<p class="cc-il-line">Not made yet: once the script runs and Figma is read again, rms-design-system-engine --change-report ' + esc(x.component) + ' fills this in.</p>'
        : diffTable(x.real) + (x.mismatch.length ? '<p class="cc-il-line"><strong>' + esc('Not what the change said (' + x.mismatch.length + ')') + '</strong></p>' + lines(x.mismatch.map(function (y) { return capital(y.change) + ' ' + y.what + (y.from != null || y.to != null ? ': ' + [y.from, y.to].filter(function (z) { return z != null; }).join(' → ') : ''); })) : '<p class="cc-il-line">It is what the change said.</p>');
      // What to do, from its status: a person makes the change in Figma (the control center never writes there), then Figma
      // is read again. Its See in Figma opens the component's node, as every Figma task's does. Made or taken back: nothing.
      var fcComp = HAS_PAGE[x.component], fcUrl = fcComp ? figmaUrlOf(fcComp) : null;
      var fcTodo = x.status === 'waiting' ? 'Make its steps in Figma, then read Figma again.'
        : x.status === 'not as said' ? 'Make in Figma what is not as said' + (x.mismatch.length ? ' (' + x.mismatch.length + ')' : '') + ', then read Figma again.' : '';
      var fcSee = fcUrl ? '<p class="cc-see">' + sysButton('a', 'See in Figma', ' href="' + esc(fcUrl) + '" target="_blank" rel="noopener" title="' + esc('Open ' + x.component + ' in Figma') + '" data-see="cc-cx-figma"', null, null, FIGMA_SVG) + '</p>' : '';
      // Every panel's one order (panelCard, 00-start.js): what to do, what it changes and where, its status, the rest.
      // Activity's columns, each a card by its name (the owner's rule, 29 November 2026): Date, Source, Affects and Done
      // by, What being the title and its steps.
      var who = fcWho(x);
      var body = card('What to do', fcTodo ? '<p class="cc-il-line">' + esc(fcTodo) + '</p>' : '')
        + card('Date', x.at ? '<p class="cc-il-line">' + esc(when(x.at)) + '</p>' : '')
        + card('Source', lines(['Figma']), { see: fcSee })
        + card('Affects', '<p class="cc-il-line">' + (HAS_PAGE[x.component] ? '<a class="cc-uses-link" href="#' + esc(cid(x.component)) + '">' + esc(x.component) + '</a>' : esc(x.component)) + '</p>')
        + card('Author', who.length ? lines(who) : '<p class="cc-il-line"><span class="pg-dim">Not known</span></p>')
        + card('Its steps', lines(x.steps))
        + card('What the change said it does', diffTable(x.report))
        + card('Where it is used', used)
        + card('Status', '<p>' + dot(ST[x.status][0], ST[x.status][1]) + '</p>' + (x.readAt ? '<p class="cc-il-line"><span class="pg-dim">' + esc('Figma read again ' + dayShort(x.readAt)) + '</span></p>' : ''))
        + card('What Figma shows once it was made', after)
        + card('What it breaks', lines(x.breaking.map(function (b) { return b.what; })))
        + card('What it adds to the system', lines(x.held.map(function (h) { return h.what; })))
        + card('Local or shared', x.scope ? lines([x.scope.reason]) : '')
        + card('Signed off', x.signedOff ? lines([(x.signedOff.reviewerSaid || x.signedOff.by) + ', ' + dayShort(x.signedOff.at || '')].concat(x.authorSaid ? ['Made by ' + x.authorSaid + ', reviewed by ' + (x.signedOff.reviewerSaid || x.signedOff.by) + '.'] : []).concat(x.signedOff.notOwner && x.decider ? [x.decider.name + ' decides it: the sign-off stands, and they should hear of it.'] : [])) : x.decider ? lines(['Waits on ' + x.decider.name + '.']) + (x.authorSaid ? lines(['Made by ' + x.authorSaid + ': someone else reviews it.']) : '') : '')
        + card('Faults it already had, not fixed by this change', lines(x.faults.map(function (f) { return f.says + (f.value ? ': ' + f.value : ''); })));
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Activity'], title: x.asked || x.steps[0] || x.component, body: body });
      panelShow(m, from);
    };
    // What its Activity row says: what was asked, then its status and how many steps it has.
    fcWhat = function (x) {
      var p = function (h) { return '<p class="cc-il-line">' + h + '</p>'; };
      return p('<strong>' + esc(x.asked || x.steps[0] || x.component) + '</strong>') +
        p(dot(ST[x.status][0], ST[x.status][1]) + '<span class="pg-par-val">' + esc(x.steps.length + ' step' + (x.steps.length === 1 ? '' : 's')) + '</span>');
    };
    // Who stands behind it: whoever signed it off, else whoever made it (every change has a person behind it).
    fcWho = function (x) { return [x.signedOff ? (x.signedOff.reviewerSaid || x.signedOff.by) : x.authorSaid].filter(Boolean); };
    fcOpen = panel;
  })();
  // One change's before and after, opened by its row in Activity and by a link that names it (panel=doc:fc:…). A
  // decision's row opens the decision's own card, the Decisions page's (panel=dec:…).
  var fcOpenKey = function (key, from) {
    if (/^dec:/.test(key)) return !!(DEC_PAGE && DEC_PAGE.open(key));
    var i = FCH.findIndex(function (x) { return fcKey(x) === key; });
    if (i >= 0 && fcOpen) fcOpen(i, from || null);
    return i >= 0;
  };
  // Requests: what teams ask the system for (requests.mjs), one row a need however many prototypes ask for it, the
  // most asked first. Status is what the system owes itself, this is what others ask it for. A row opens its panel:
  // what to do, who asked, what it uses meanwhile, the team's decision and the tracker's ticket. The decision is the
  // team's, made with the command the panel names, never a button here.
  var REQ = DATA.requests || [], REQ_PAGE = null;
  // A decision that already ruled out what a prototype lacks or a request asks for (decisions.mjs): agents are told it
  // before they build, and now a person sees it too, first in the panel, with its why. Found by the words the need and
  // the decision share (half of the need's, two at least, or every word of a need that has fewer), on the same component
  // when both name one. That nothing fitted the need is the request itself, never a decision on it.
  var RULED_STOP = /^(the|and|for|with|that|this|from|into|its|not|system|component|asking|stays|out|add|dont|don|declined|keep|kept|use)$/;
  var ruledWords = function (t) { return (String(t || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(function (w) { return !RULED_STOP.test(w); }).map(function (w) { return w.replace(/(?<=[a-z]{3})s$/, ''); }); };
  var ruledBefore = function (needs, component, skip) {
    return DEC_ALL.filter(function (d) {
      if (d.reads !== 'ruledOut' || !decHolds(d) || (skip && skip(d))) return false;
      if (component && d.component && d.component !== component) return false;
      var dw = ruledWords([d.title, d.what].concat(d.ruledOut || []).join(' '));
      return needs.some(function (n) { var nw = ruledWords(n).filter(function (w, i, a) { return a.indexOf(w) === i; }); return nw.length && (d.title || '') !== 'Nothing in the system fits "' + n + '"' && nw.filter(function (w) { return dw.indexOf(w) >= 0; }).length >= Math.min(nw.length, Math.max(2, Math.ceil(nw.length / 2))); });
    });
  };
  // The card that says it: each decision by its title, as the mark that opens its card (DEC_MARK), with why and who.
  var ruledCard = function (list) {
    return list.length ? kvList(list.map(function (d) { return [['Decision', DEC_MARK.html([d], titleOf(d))], ['Why', d.why ? esc(d.why) : '<span class="pg-dim">Not given</span>'], ['Decided', esc([d.by, d.at ? dayShort(d.at) : null].filter(Boolean).join(', '))]]; })) : '';
  };
  var reqKey = function (x) { return 'req:' + x.key; };
  // Prototypes: each one a part of its own (prototype-pages.mjs), as the owner designed the page (22 November 2026). One
  // list, seen as a grid of cards (each its screen in small) or as a table, switched beside the title. The same filters
  // over both, the Rules page's own (filterBar): a chip a status, in the page's words (Fix, Missing, Not checked, Done),
  // and Product as a list chip. The grid follows the table: what its filters hide and the order its columns sort, so
  // the two never disagree. A row or a card opens the prototype's page in the side panel: what to do (with Continue),
  // what was asked and by whom, what its check found (each with Copy fix), its status and the version it was checked
  // against, then its screens, what the system lacks, its handoff, notes and comments. The page reads what is kept
  // beside each prototype and changes nothing of it: its buttons copy a request to paste in the person's agent.
  // With no prototype yet, the page says so and copies the request that makes the first.
  var PROTO = (DATA.prototypes || []).slice();
  var protoKey = function (x) { return 'proto:' + x.name; };
  var PROTO_ST = { fix: ['differs', 'Fix', 0], missing: ['differs', 'Missing', 1], 'not checked': ['figma', 'Not checked', 2], done: ['match', 'Done', 3] };
  // A problem's grade and its dot: red stops the task, amber is real trouble, grey reads less well (review-severity.mjs).
  var GRADE_ORDER = ['Blocker', 'Major', 'Minor'], GRADE_DOT = { Blocker: 'differs', Major: 'figma', Minor: 'none' };
  var protoSt = function (x) { return PROTO_ST[x.state] || PROTO_ST['not checked']; };
  var protoDot = function (x) { var s = protoSt(x); return parDot(s[0], s[1]); };
  // What needs doing first, then by name: the order the page opens in, before any column is sorted (once the Figma
  // prototypes have joined, below).
  // A page seen as a grid of cards or as a table, one switch for every page that has both (Prototypes, Products): the
  // template's view switch, first on the page's filter line before its chips, as Components and Tokens have it (the
  // owner's, 9 December 2026), after the title when the page has no filters. Kept in the address so a link opens the
  // view it was sent in, the grid first. Called once the page's filter line is made. The grid follows
  // the table: the cards in the rows' order, a card hidden with its row, so its filters and sorting hold for both.
  // o: { table, tableCard, grid, row: the rows' attribute, card: the cards' attribute (the same number), onGrid }
  // A system's brands and themes, by key ('' the system's own), said the same wherever they stand: the choice beside the
  // title, the Themes page, a product's theme. brand-tree.mjs says which theme is whose.
  function brandGroups() { return (DATA.brands && DATA.brands.tree && DATA.brands.tree.brands) || []; }
  function brandGroupOf(k) { return brandGroups().filter(function (g) { return (g.pick && g.key === k) || g.themes.some(function (t) { return t.key === k; }); })[0] || null; }
  // What a theme is called where it stands alone: its brand first (Acme · Summer), and the system's own by what it is.
  function themeName(k) {
    if (!k) return brandGroups().length ? 'Base system' : 'Standard';
    var g = brandGroupOf(k), b = ((DATA.brands && DATA.brands.list) || []).filter(function (x) { return x.key === k; })[0];
    return !g ? (b ? b.name : k) : g.name + ' · ' + (g.key === k ? 'Standard' : g.themes.filter(function (t) { return t.key === k; })[0].name);
  }
  // The brand a theme counts under in a filter: its brand, else itself (one of no brand, or the system's own, 'base').
  function brandKey(k) { var g = k && brandGroupOf(k); return g ? g.key : k || 'base'; }
  // The theme a record names, by its key where it says it, else by a name only one theme has (an older record, or Figma's own past).
  function themeKeyIn(b) { var l = ((DATA.brands && DATA.brands.list) || []).filter(function (x) { return b.key ? x.key === b.key : x.name === b.name; }); return l.length === 1 ? l[0].key : null; }
  // The theme a record of Activity is of: { label: as themeName says it, brand: what it counts under in a Brand filter,
  // itself: its brand's name when the record is of a brand }. One made in the control center (made) stands beside the themes
  // of the one it starts from, and one the system has no more is named as the record kept it.
  function themeOf(b) {
    var made = b.made && b.of == null, k = made ? b.base || '' : b.key === '' ? '' : themeKeyIn(b), g = k ? brandGroupOf(k) : null, t = b.brand;
    if (b.kind === 'brand') return { label: b.name, brand: b.key, itself: b.name };
    if (made) return { label: (g ? g.name + ' · ' : '') + b.name, brand: brandKey(k) };
    if (k != null) return { label: themeName(k), brand: brandKey(k), itself: g && g.key === k ? g.name : null };
    return { label: t && t.key !== b.key ? t.name + ' · ' + b.name : b.name, brand: t ? t.key : b.key || null, itself: t && t.key === b.key ? t.name : null };
  }
  // What happened to a theme or a brand whole, in a sentence.
  function themeSaid(b) {
    var t = themeOf(b), one = function (n) { return 'The ' + n + (t.itself ? ' brand' : ' theme'); }, name = t.itself || t.label;
    if (b.change === 'renamed') return one(b.from) + ' renamed ' + (t.itself || b.name);
    if (b.change === 'moved') return one(b.name) + ' moved' + (b.from ? ' from ' + b.from : '') + (b.to ? ' to ' + b.to : ', of no brand now');
    if (b.change === 'discarded') return 'Changes to the ' + t.label + ' theme discarded';
    return one(name) + ' ' + b.change;
  }
  // The themes a product uses that the system has (it may be drawn in themes of two brands).
  function themesUsed(x) { return x.usesTheme ? (x.usesTheme.keys || []).filter(function (k) { return k != null; }) : []; }
  // The Brand filter of a page's list (pageBar's o.list), in a system with several: every brand something is listed for,
  // in the order the choice beside the title has them. rows: each row's themes, by key. gone: { key: name } of the brands
  // the rows name that the system has no more, listed last.
  function brandFilter(rows, attr, gone) {
    if (!brandGroups().length) return null;
    var n = {}; rows.forEach(function (ks) { var seen = {}; ks.forEach(function (k) { var b = brandKey(k); if (!seen[b]) { seen[b] = 1; n[b] = (n[b] || 0) + 1; } }); }); gone = gone || {};
    var order = ['base'].concat(brandGroups().map(function (g) { return g.key; }), ((DATA.brands && DATA.brands.list) || []).filter(function (b) { return !brandGroupOf(b.key); }).map(function (b) { return b.key; })); order = order.concat(Object.keys(gone).filter(function (k) { return order.indexOf(k) < 0; }).sort());
    return { label: 'Brand', attr: attr, named: 'in', total: rows.length, options: order.filter(function (k) { return n[k]; }).map(function (k) { var g = brandGroups().filter(function (x) { return x.key === k; })[0]; return { key: k, label: g ? g.name : gone[k] || themeName(k === 'base' ? '' : k), n: n[k] }; }) };
  }
  function gridOrTable(sec, o) {
    var h2 = sec.querySelector(':scope > h2'), line = sec.querySelector(':scope > .cc-todo-head .pg-par-sum');
    var sw = viewSwitchHTML([{ v: 'grid', label: 'Grid', mark: 'bento' }, { v: 'table', label: 'Table', mark: 'table' }], 'View'), bar;
    if (line) { line.insertAdjacentHTML('afterbegin', sw); bar = line.firstElementChild; }
    else { bar = document.createElement('div'); bar.className = 'cc-todo-head'; bar.innerHTML = '<p class="pg-par-sum cc-todo-sum">' + sw + '</p>'; if (h2)   /* the row a page's filters stand on, with none here: the switch starts it on every page (the owner's, 28 December 2026) */ h2.insertAdjacentElement('afterend', bar); else sec.prepend(bar); }
    var follow = function () { Array.prototype.forEach.call(o.table.tBodies[0].rows, function (tr) { var card = o.grid.querySelector('[' + o.card + '="' + tr.getAttribute(o.row) + '"]'); if (card) { o.grid.appendChild(card); card.hidden = tr.hidden; } }); };
    if (typeof MutationObserver !== 'undefined') new MutationObserver(follow).observe(o.table.tBodies[0], { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    var setView = function (v, kept) {
      Array.prototype.forEach.call(bar.querySelectorAll('[data-v]'), function (b) { sayChoice(b, b.getAttribute('data-v') === v); });
      o.tableCard.hidden = v !== 'table'; o.grid.hidden = v !== 'grid';
      if (v === 'grid' && o.onGrid) o.onGrid();
      if (!kept) setHashQuery({ view: v === 'grid' ? null : v });
    };
    bar.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) setView(b.getAttribute('data-v')); });
    var asked = (function () { try { return new URLSearchParams((location.hash.split('?')[1] || '')).get('view'); } catch (e) { return null; } })();
    setView(asked === 'table' ? 'table' : 'grid', true);
    follow();
    return setView;
  }
  // Products: every product that uses the system (product-list.mjs), the first page of Adoption (the owner's,
  // 9 December 2026: there was no place to see them, and Usage is kept for what the numbers say across the system).
  // A row a product: its theme and the release it builds with. A row opens its panel: what to do, then a card for each
  // column, the components it uses and what stands in its files, then its page as it opens and its folder. A prototype is never a
  // product here: it has its own page.
  (function () {
    hr();   // its group's rule: Products, Prototypes, then the Requests they lead to
    navLink('products');
    var sec = section('products', 'Adoption', 'Products', '');
    var LIST = DATA.productList || [];
    // Add a product (the owner's, 10 December 2026): a product named by its repository's address, which the engine adds
    // to products.json and fetches (product-repos.mjs). The page's one filled button, in the empty page's middle, else
    // beside the title's About. It opens a box for the repository's link, checked as it is typed, and sends the request
    // with the link in it to the person's agent: nothing to edit by hand.
    var addHTML = function () { return sysButton('button', 'Add a product', ' data-prod-add aria-haspopup="dialog"', 'cc-btn--fill', null, '<svg class="cc-link-mark cc-add-plus" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>'); };
    // What the engine reads as a repository (product-repos.mjs repoOf): owner/name, or a GitHub or GitLab link.
    var REPO = /^(?:(?:https?:\/\/)?(?:www\.)?(?:github\.com|gitlab\.[\w.-]+)\/[\w.-]+\/[\w.-]+(?:\/[^\s]*)?|git@(?:github\.com|gitlab\.[\w.-]+):[\w.-]+\/[\w.-]+(?:\.git)?|[\w.-]+\/[\w.-]+)$/i;
    // The side panel Add a product opens (the owner's, 10 December 2026: a panel, with room for what a product may be
    // given later): its repository's link, checked as it is typed, and a name of its own when the team wants one. Send
    // to agent sends the request as every request on the page does (toAgent, the agent line under it).
    var addPanel = function (from) {
      var m = panelShell('cc-prod-add-panel', 'Add a product'); m._key = 'prod:add';
      var field = function (id, label, ph, say, req) { return '<div class="cc-add-field"><label class="cc-add-label" for="' + id + '">' + esc(label) + (req ? '<span class="cc-add-req" aria-hidden="true">*</span>' : '') + '</label><input type="text" class="cc-input" id="' + id + '"' + (req ? ' aria-required="true"' : '') + ' autocomplete="off" spellcheck="false" placeholder="' + esc(ph) + '" aria-describedby="' + id + '-say"><p class="cc-add-say" id="' + id + '-say">' + esc(say) + '</p></div>'; };
      // Its parts straight in the panel's body, so they are drawn as every panel's are: plain sections between lines,
      // never boxed cards (the owner's, 10 December 2026). The name stays out of the way until someone wants one.
      var body = '<div class="cc-add-first">' + field('cc-add-repo', 'Repository link', 'Paste a link', 'On GitHub or GitLab, like github.com/acme/gallery-app or acme/gallery-app.', true)   // an instruction for a placeholder, never an example that reads as typed; the example in the help text, which stays (the owner's, 10 December 2026) + '</div>'   // no label over it: the title already says what it is (the owner's, 10 December 2026)
        // The name it will show under, once the link is in, as the link's own words made readable; Rename for another
        // (the owner's, 10 December 2026: one field in front of everyone, the name seen before it is sent).
        + '<div class="cc-add-shows" hidden><span class="cc-add-mark">' + navMark('products') + '</span><span class="cc-hidden-text">Shows as </span><b class="cc-add-guess"></b><button type="button" class="cc-mx-clear cc-add-rename" aria-controls="cc-add-name-field">Rename</button></div>'   // the product as it will be: the Products page's own mark, its name, Rename
        + '<div class="cc-add-name" id="cc-add-name-field" hidden>' + field('cc-add-name', 'Name', '', 'Its name on the Products page.') + '</div>'
        + '<div class="cc-add-end"><div class="cc-add-acts">' + sysButton('button', 'Cancel', ' data-panel-close') + (PROJECT_FOLDER ? sysButton('button', PROJECT_FOLDER.can() ? 'Save to project' : 'Download file', ' data-add-save') : '') + sysButton('button', 'Send to agent', ' data-add-send', 'cc-btn--fill') + '</div><p class="cc-add-say cc-add-kept" role="status"></p>' + SAID + '</div>';
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: [], title: 'Add a product', purpose: '', body: body });
      var box = m.querySelector('.cc-row-detail'), repo = box.querySelector('#cc-add-repo'), name = box.querySelector('#cc-add-name'), send = box.querySelector('[data-add-send]'), say = box.querySelector('#cc-add-repo-say'), SAY0 = say.textContent;
      var linkOf = function () { return repo.value.trim().replace(/[?#].*$/, ''); };   // without what a browser's address adds to it (?tab=readme)
      var good = function () { return REPO.test(linkOf()); };
      // Send to agent always active: a click with no link, or a wrong one, says so on the field and puts the cursor
      // there (the owner's, 10 December 2026: a disabled button never says why). Until that first try, no complaints.
      var tried = false;
      var check = function () {
        var v = repo.value.trim(), ok = good();
        repo.setAttribute('aria-invalid', String(!ok));
        say.classList.toggle('cc-add-say--error', !ok);
        say.textContent = ok ? SAY0 : !v ? 'Add the repository\'s link.' : 'Not a repository link: give it as github.com/owner/name, or owner/name.';
        return ok;
      };
      var shows = box.querySelector('.cc-add-shows'), guessEl = box.querySelector('.cc-add-guess'), nameBox = box.querySelector('#cc-add-name-field'), guess = '';
      // A repository's name made readable, as the engine makes it: gallery-app is Gallery App
      var readable = function (v) { var last = v.replace(/[?#].*$/, '').replace(/\/(-\/)?tree\/.*$|\/-\/.*$/, '').replace(/\.git$/, '').replace(/\/+$/, '').split(/[\/:]/).pop() || ''; return last.split(/[-_.\s]+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); };
      repo.addEventListener('input', function () {
        if (tried) check();
        var ok = good(); guess = ok ? readable(repo.value.trim()) : '';
        guessEl.textContent = guess; shows.hidden = !ok || !nameBox.hidden;
        if (!nameBox.hidden && !name.value) name.placeholder = guess;
      });
      box.querySelector('.cc-add-rename').addEventListener('click', function () {
        shows.hidden = true; nameBox.hidden = false; name.value = guess; name.focus(); name.select();
      });
      // What is asked, once the link is one: the repository, and the name it showed, or the one given: what was seen is what
      // shows.
      var asked = function () {
        tried = true;
        if (!check()) { repo.focus(); return null; }
        var n = ((nameBox.hidden ? '' : name.value.trim()) || guess).replace(/"/g, '\'');
        return Object.assign({ repo: linkOf() }, n ? { name: n } : {});
      };
      var go = function (e) {
        var a = asked(); if (!a) return;
        toAgent(ENGINE + ' add a product from its repository: ' + a.repo + (a.name ? ', named "' + a.name + '"' : ''), send, box.querySelector('.cc-decide-said'), e);
        writtenDraft('product', null);
      };
      send.addEventListener('click', go);
      // Saved into the project instead, for whoever runs the engine next: nothing is asked of an agent now.
      var save = box.querySelector('[data-add-save]'), said = box.querySelector('.cc-add-kept');
      if (save) save.addEventListener('click', function () {
        var a = asked(); if (!a) return;
        said.textContent = '';
        saveWritten('product', a.repo.toLowerCase().replace(/^(https?:\/\/)?(www\.)?|\.git$|\/+$/g, ''), a, save).then(function (r) { said.classList.toggle('cc-add-say--error', r.how === 'failed'); said.textContent = r.say; });
      });
      // One written before and never saved is back in its fields.
      var left = writtenDraft('product');
      if (left && typeof left.repo === 'string') { repo.value = left.repo; repo.dispatchEvent(new Event('input')); if (typeof left.name === 'string' && left.name !== guess) { shows.hidden = true; nameBox.hidden = false; name.value = left.name; } }
      [repo, name].forEach(function (f) { f.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(e); } }); });
      panelShow(m, from);   // its field left as every field rests, unfocused, so an empty one never reads as filled (the owner's, 10 December 2026)
    };
    sec.addEventListener('click', function (e) { var b = e.target.closest('[data-prod-add]'); if (b) { e.preventDefault(); addPanel(b); } });
    // A product listed by its repository that could not be fetched, said with why (product-repos.mjs fetchFailures).
    var failedHTML = (DATA.productFetch || []).map(function (f) { return '<p class="cc-il-line">' + esc(f.key + ' (' + f.repo + ') could not be read: ' + f.why + '.') + '</p>'; }).join('');
    if (!LIST.length) {
      sec.insertAdjacentHTML('beforeend', pageNone('products', 'No products yet', 'Products that use this design system show up here once you add their repository link', '<div class="cc-page-none-links">' + addHTML() + '</div>' + failedHTML));   // its menu mark, on the Coming soon lines (the owner's, 10 December 2026)
      return;
    }
    var prodActs = document.createElement('div'); prodActs.className = 'cc-section-actions'; prodActs.innerHTML = addHTML();
    (sec.querySelector(':scope > h2') || sec).appendChild(prodActs);
    if (failedHTML) sec.insertAdjacentHTML('beforeend', failedHTML);
    navCount('products', LIST.length);
    productsView(sec, LIST);
  })();
  // A product's own versions of the system's components, that nobody wrote a reason for (unrecorded.mjs). Said where the
  // reader already looks at the product or at the component, never as a list of their own (the owner's, 24 December 2026:
  // a list of components under the list of products read as two pages in one). None is a finding, and none is counted as one.
  // A version is a product's by its name, else by the folder it sits in.
  function ownVersions(p) {
    return [].concat.apply([], (DATA.unrecorded || []).map(function (x) {
      return x.copies.filter(function (c) { return c.product === p.key || !!p.folder && c.file.indexOf(p.folder + '/') === 0; }).map(function (c) { return { component: x.component, copy: c }; });
    }));
  }
  // A file of a product the engine fetched from its repository, by its place in that product: the copy it was read in is the
  // engine's own folder, and means nothing to a reader. Any other product's stays as it is reached from the system.
  function placeIn(p, text) { return p.fetched && p.folder ? String(text).split(p.folder + '/').join('') : String(text); }
  // The section of its panel: each one with what it stands in for, where it is, since when, and the two choices. A fetched
  // product has no choices: its code here is a copy the engine replaces, so there is nothing to change in it from this page
  // (the owner's, 31 December 2026).
  function ownVersionsCard(list, p) {
    if (!list.length) return '';
    return panelCard('Its own versions of system components (' + list.length + ')', '<p class="cc-il-line">' + esc('Built in the product and nearly the same as the system\'s, so a fix made in the system does not reach ' + (list.length === 1 ? 'it' : 'them') + '. Nobody wrote down why ' + (list.length === 1 ? 'it exists' : 'they exist') + '.') + '</p>' + kvList(list.map(function (o) {
      var c = o.copy, n = o.component;
      var record = 'Record that ' + c.file + ' is kept on purpose as the product\'s own version of the system\'s ' + n + '. Ask me why, in my own words, then run ' + ENGINE + ' --keep --component ' + n + ' --match "' + c.file + '" --reason "<my words>".';
      var swap = 'Use the system\'s ' + n + ' in place of ' + c.file + '. Show me what it does that the system\'s does not before you change anything, then remove it.';
      return [['Own version', namePill(c.name)], ['Instead of', HAS_PAGE[n] ? namePills([n], 'data-prod-comp') : namePill(n)], ['File', '<code>' + esc(placeIn(p, c.file)) + '</code>']]
        .concat(p.fetched && !c.since && !c.fresh ? [] : [['Since', esc(c.fresh ? 'Not committed yet' : c.since ? dayShort(c.since) : 'Not known')]], [['Why it matches', esc(capital(c.why.join(', ')))]], p.fetched ? [] : [['Your choice', '<div class="cc-il-group-actions">' + copyAction('Record why', record, 'approve', 'Sends the request to your agent, which asks you why') + copyAction('Use the system\'s', swap, 'drop', 'Sends the request to your agent') + SAID + '</div>']]);
    })), { bare: true });
  }
  // The Products page's view, its table and its grid with the switch between them, its chips, its panel and its Open
  // window: one implementation, the page's and a component's Products area alike (the owner's, 13 December 2026: the
  // area the same view as the page, in both ways of seeing it). LIST: the products shown. comp: the component whose area it
  // is, null on the page.
  function productsView(sec, LIST, comp) {
    var stateOf = function (x) { return x.installs && x.installs.live ? 'current' : !x.uses || !x.latest || x.latestStale ? 'unknown' : x.behind ? 'behind' : 'current'; };
    var RELEASE = { behind: ['differs', 'Behind'], current: ['match', 'Up to date'], unknown: ['figma', 'Not known'] };
    var line = function (t) { return '<p class="cc-il-line">' + t + '</p>'; };
    var used = function (x) { return x.components.filter(function (c) { return !c.figmaOnly; }); };
    var releaseHTML = function (x) { var st = stateOf(x); return parDot(RELEASE[st][0], RELEASE[st][1]); };
    // Its files the usage counts could not read (files-read.mjs), beside every count of what it uses: a product with some
    // of them unread may use more than the page says.
    var unreadOf = function (x) { return x.reading && x.reading.unread ? plural(x.reading.unread, 'file', 'files') + ' not read' : ''; };
    // Its own versions of system components: how many, or on a component's page which ones stand in for it.
    var ownOf = function (x) {
      var l = ownVersions(x).filter(function (o) { return !comp || o.component === comp; }); if (!l.length) return '';
      return comp ? 'Has its own: ' + l.map(function (o) { return o.copy.name; }).filter(function (n, i, all) { return all.indexOf(n) === i; }).join(', ') : plural(l.length, 'own version', 'own versions');
    };
    var readLine = function (x) {
      var r = x.reading; if (!r) return '';
      var all = r.read + r.unread;
      return line(esc(r.unread ? r.read + ' of its ' + plural(all, 'file', 'files') + ' that can use a component ' + (r.read === 1 ? 'was' : 'were') + ' read, so it may use more than this.' : all === 1 ? 'Its one file that can use a component was read.' : 'All of its ' + all + ' files that can use a component were read.'));
    };
    // What to change for each reason, then the reasons with the files each one keeps out.
    var readFixes = function (x) { return x.reading ? x.reading.causes.map(function (c) { return c.fixes.map(function (f) { return line(pillNamesIn(placeIn(x, f.fix)) + '.'); }).join(''); }).join('') : ''; };
    var readCard = function (x) {
      var r = x.reading; if (!r || !r.unread) return '';
      return kvList(r.causes.map(function (c) {
        var where = [].concat.apply([], c.fixes.map(function (f) { return f.where.map(function (w) { return placeIn(x, w); }); }));
        return [['Why', esc(c.says)], ['Files', namePills(where) + (c.files > where.length ? '<br>' + esc('And ' + (c.files - where.length) + ' more.') : '')]];
      }));
    };
    // The newest release, for a product behind it: said under its state, dimmed, never beside the version it uses (the
    // owner's, 28 December 2026).
    var newerSaid = function (x) { return x.latestStale ? 'From an earlier read of the releases: a newer one may be out' : x.behind ? 'v' + String(x.latest).replace(/^v/, '') + ' is out' : ''; };
    var newerHTML = function (x) { var more = newerSaid(x); return more ? '<span class="cc-under">' + esc(more) + '</span>' : ''; };
    // The release it builds with, or what it installs when it names none (system-install.mjs).
    var versionHTML = function (x) { return x.uses ? releaseTag(x.uses) || esc(x.uses) : x.installs ? esc(x.installs.short) : '<span class="pg-dim">Not known</span>'; };
    // Open it, as an icon beside the arrow, on a row and on a card alike (the owner's, 9 December 2026).
    // The open icon and the arrow, one set for a row and a card alike: the row's own actions, lit as a row's are.
    var actsHTML = function (x, i) { return '<span class="cc-cell-acts">' + previewHTML(x, i) + '<span class="cc-btn cc-btn--icon" aria-hidden="true">' + USERS_ARROW + '</span></span>'; };
    // Its thumbnail: the picture kept of its hosted page, in the page's own mode when it was pictured in both (light and dark,
    // the page showing the one it is in) (product-hosted.mjs). A product with no hosted link: its own web page as it opens,
    // built from its source, the same way. Never a picture the product keeps of itself (a cover in its docs): those are old
    // and are not the app (the owner's, 13 December 2026), so a product with neither has no thumbnail, unless the team chose
    // a picture for it in products.json (28 December 2026).
    var shotOf = function (x) {
      var p = DATA.productHosted && DATA.productHosted[x.key];
      if (p && (p.light || p.dark)) return { light: p.light, dark: p.dark, framed: true };
      var l = !x.url && DATA.productPreviews && DATA.productPreviews[x.key];
      if (l && (l.light || l.dark)) return { light: l.light, dark: l.dark, framed: true };
      return null;
    };
    var NO_PICTURE = '<span class="cc-thumb-none"><svg class="cc-thumb-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 5.5h13M3.5 4h.01M5 4h.01"/></svg></span>';
    var shotHTML = function (s, alt, lazy) {
      var img = function (src, k) { return '<img' + (lazy ? ' loading="lazy"' : '') + (k ? ' class="cc-prod-shot cc-prod-shot--' + k + '"' : '') + ' src="' + esc(src) + '" alt="' + esc(alt) + '">'; };
      return s.light && s.dark ? img(s.light, 'light') + img(s.dark, 'dark') : img(s.light || s.dark);
    };
    // Its picture on its stage, the same in its card and at the top of its panel.
    var thumbCls = function (shot) { return 'cc-prod-thumb' + (shot && shot.framed ? ' cc-prod-stage' : ''); };
    // Open: the product itself in a tab of its own, at the address it is hosted at, else at its own address on this page
    // (?product=, 00-start.js), so it reloads, is kept and is sent like any other (the owner's, 26 December 2026). The same button as every
    // other link on this page (linkBtn), on a row, a card and its panel alike. Open, never Preview, since it is the product and not a picture of it (the owner's,
    // 10 December 2026).
    // One button for all that opens something here, a theme, a link, the product (the owner's, 26 December 2026): the small
    // button, its words then its mark (the arrow, or a play mark on Open), one height and one padding wherever it is.
    var linkBtn = function (words, href, attrs, mark) { return '<a class="cc-btn cc-btn--s cc-btn--table" href="' + esc(href) + '"' + attrs + '><span class="cc-link-words">' + esc(words) + '</span>' + (mark || LINK_GO) + '</a>'; };
    var previewHTML = function (x, i) {
      return x.url || x.page != null ? linkBtn('Open', x.url || '?product=' + encodeURIComponent(x.key), ' target="_blank" rel="noopener" data-prod-open="' + i + '" aria-label="' + esc('Open ' + x.name + ' in a new tab') + '" title="Open the app in a new tab"', PLAY_SVG.replace('cc-link-mark', 'cc-link-go')) : '';
    };
    // When its own code last changed, said as every date on the page is (the owner's, 10 December 2026: the table's last column).
    var updatedHTML = function (x) { return x.updated ? esc(dayShort(x.updated)) : '<span class="pg-dim">Not known</span>'; };
    var THEMED = LIST.some(function (x) { return x.usesTheme; });   // a system with one theme has none to name
    // A theme by its name, a link to the system drawn in it (Visuals, with that theme chosen). One the system does not have
    // (a name only products.json says) is its name alone.
    var themesOf = function (x) { return x.usesTheme.names.map(function (n, i) { var k = (x.usesTheme.keys || [])[i]; return { key: k, name: k == null ? n : themeName(k) }; }); };
    var themesHTML = function (x) {
      return '<span class="cc-il-codes">' + themesOf(x).map(function (t) {
        var n = t.name, k = t.key === '' ? 'default' : t.key;
        return k ? linkBtn(n, '?brand=' + encodeURIComponent(k) + '#identity', ' data-prod-theme="' + esc(k) + '" aria-label="' + esc('See the ' + n + ' theme') + '"') : esc(n);
      }).join('') + '</span>';
    };
    var openTheme = function (e) {
      var a = e.target.closest('[data-prod-theme]'), c = window.CC && window.CC.brandChoice; if (!a || !c || e.metaKey || e.ctrlKey || e.shiftKey) return;   // the link itself, in a tab of its own when asked
      e.preventDefault();
      c.select.value = a.getAttribute('data-prod-theme') === 'default' ? '' : a.getAttribute('data-prod-theme');
      c.select.dispatchEvent(new Event('change'));
      var m = document.getElementById('cc-prod-panel'); if (m && !m.hidden) m._shut();
      location.hash = '#identity';
    };
    document.addEventListener('click', openTheme);   // the page's and its panel's
    var rowHTML = function (x, i) {
      return '<tr class="cc-row-open" tabindex="0" data-prod-row="' + i + '" data-in="' + esc(themesUsed(x).map(brandKey).join(' ')) + '" data-chip="' + stateOf(x) + '"><td><strong>' + esc(x.name) + '</strong></td>' +
        (THEMED ? '<td>' + (x.usesTheme ? themesHTML(x) : '<span class="pg-dim">Not known</span>') + '</td>' : '') +
        '<td>' + releaseHTML(x) + newerHTML(x) + '</td>' +
        '<td>' + versionHTML(x) + '</td>' +
        // What stands in its files (findings, its own versions, files not read) and how many components it uses are its
        // panel's to say: the list is no audit (the owner's, 26 December 2026).
        '<td>' + updatedHTML(x) + '</td>' +
        '<td class="cc-row-go">' + actsHTML(x, i) + '</td></tr>';
    };
    // What a product that carries a copy of the system's files says of it, and which release the copy is from.
    var copyLines = function (x) {
      var c = x.copy; if (!c) return '';
      var r = c.release, out = [line(esc(plural(c.same, 'file is', 'files are') + ' the same as the system\'s in ' + c.folder + (c.changed ? ', ' + plural(c.changed, 'is a changed copy', 'are changed copies') : '') + (c.missing ? ', and ' + plural(c.missing, 'file is', 'files are') + ' not in the copy' : '') + '.'))];
      out.push(line(esc(r && r.from === 'tags' ? 'Copied from ' + r.tag + (r.differ ? ', ' + plural(r.differ, 'file differs', 'files differ') + ' from it.' : ', exactly.')
          + (r.behind && r.newest ? ' The system\'s newest release is ' + r.newest + '.' : '')
          + (r.remote ? (r.stale ? ' Its releases are as last read from the system\'s remote, which could not be reached now.' : ' Its releases were read from the system\'s remote.') : '')
        : r && r.from === 'package.json' ? 'Its package.json records release ' + r.version + '.'
        : r && r.from === 'system' ? 'It is the same as the system\'s current files.'
        : c.noTags && c.remoteWhy ? 'The system\'s remote could not be read (' + c.remoteWhy + '), so which release it was copied from is not known.'
        : c.noTags ? 'The system has no tagged releases, so which release it was copied from is not known.' : 'Which release it was copied from is not known.')));
      return out.join('');
    };
    // Whether the theme a product carries is behind the system's (product-theme.mjs), in the page's own words: counts and the first
    // names, and what it means for a person. Said only for a product that has a copy and a theme of its own.
    var usesThemeLine = function (x) {
      var t = x.usesTheme; if (!t) return THEMED ? line(esc('Which of the system\'s themes it uses is not known. Write it as theme beside its repository in products.json.')) : '';
      return themesHTML(x) + line(esc(t.from === 'values' ? 'Told by the values it was built with.' : t.from === 'code' ? 'Named in its code.' : 'Written in products.json.'));
    };
    var themeLines = function (x) {
      var t = x.theme; if (!t) return '';
      var out = [], behind = t.behind.count + t.renamed.count;
      out.push(line(esc((t.fileCount === 1 ? 'Its theme file' : 'Its ' + t.fileCount + ' theme files') + ' declare' + (t.fileCount === 1 ? 's ' : ' ') + plural(t.declared, 'custom property', 'custom properties') + ', and the system\'s theme declares ' + t.system + '.')) + namePills(t.files));
      if (behind) out.push(line(esc('Its theme is behind the system\'s. A change to those tokens in the system does not reach this product until its theme is generated again.')));
      else out.push(line(esc('Every custom property of the system\'s theme is in its theme too.')));
      if (t.behind.count) out.push(line(esc(plural(t.behind.count, 'token is', 'tokens are') + ' in the system and not in its theme:')) + namePills(t.behind.names) + (t.behind.count > t.behind.names.length ? line(esc('And ' + (t.behind.count - t.behind.names.length) + ' more.')) : ''));
      if (t.renamed.count) out.push(line(esc(plural(t.renamed.count, 'token is', 'tokens are') + ' written another way in its theme, differing only by letter case or a separator, which CSS treats as different tokens:')) + t.renamed.pairs.map(function (r) { return line(namePills([r.system]) + ' ' + esc('in the system, and') + ' ' + namePills([r.product]) + ' ' + esc('in its theme')); }).join('') + (t.renamed.count > t.renamed.pairs.length ? line(esc('And ' + (t.renamed.count - t.renamed.pairs.length) + ' more.')) : ''));
      if (t.ahead.count) out.push(line(esc(plural(t.ahead.count, 'token is', 'tokens are') + ' in its theme and not in the system\'s:')) + namePills(t.ahead.names) + (t.ahead.count > t.ahead.names.length ? line(esc('And ' + (t.ahead.count - t.ahead.names.length) + ' more.')) : ''));
      if (t.undeclared.count) out.push(line(esc(plural(t.undeclared.count, 'custom property its code uses is', 'custom properties its code uses are') + ' not declared by the theme files read. Some are set in scripts or per component, so this is not an error:')) + namePills(t.undeclared.names) + (t.undeclared.count > t.undeclared.names.length ? line(esc('And ' + (t.undeclared.count - t.undeclared.names.length) + ' more.')) : ''));
      return out.join('');
    };
    // What moving it takes, in a sentence after the move itself: how many uses to change and to check, or none.
    var upgradeCount = function (u) { return u.touched ? plural(u.touched, 'use', 'uses') + ' to change' + (u.unsure ? ' and ' + u.unsure + ' to check by hand' : '') : plural(u.unsure, 'use', 'uses') + ' to check by hand'; };
    var upgradeSays = function (x) {
      var u = x.upgrade; if (!u) return '';
      return u.touched || u.unsure ? ' Its code has ' + upgradeCount(u) + ', listed below.' : u.unread ? '' : ' Nothing in its code has to change.';
    };
    // What the releases since its version change in its code, release by release (releases.mjs upgradeView): one row for
    // each thing to do, why under it, and beside it every place it is for. The ones to check by hand come after.
    var upgradeLines = function (x) {
      var u = x.upgrade; if (!u) return '';
      if (!u.touched && !u.unsure) return line(esc(u.unread ? 'No use was found that the releases since ' + u.from + ' change, but ' + u.unread + ', so it is not known.' : 'Nothing. No use in its files changes, so it can move to ' + (x.latest || u.to) + ' as it is.'));
      var where = function (t) { return t.places.map(function (p) { return '<span class="cc-cx-say">' + esc(p[0] + ', ' + (p[1].length === 1 ? 'line ' : 'lines ') + p[1].join(', ')) + '</span>'; }).join('') + (t.count > t.shown ? '<span class="cc-cx-say">' + esc('And ' + (t.count - t.shown) + ' more.') + '</span>' : ''); };
      var rows = function (head, list) {
        return !list.length ? '' : '<ul class="cc-cx-rows cc-cx-rows--where"><li class="cc-cx-row cc-cx-row--head"><span>' + esc(head) + '</span><span>Where</span></li>' + list.map(function (t) {
          return '<li class="cc-cx-row"><span><span class="cc-cx-say">' + pillNamesIn(t['do']) + '</span><span class="cc-cx-say cc-cx-why">' + esc(t.why) + '</span></span><span>' + where(t) + '</span></li>';
        }).join('') + '</ul>';
      };
      return (x.behind ? '' : line(esc('Its code has ' + upgradeCount(u) + '.'))) + (u.unread ? line(esc('There may be more: ' + u.unread + '.')) : '') + u.releases.map(function (r) {
        return '<p class="cc-cx-release"><strong>' + esc('Release ' + r.version) + '</strong>' + (r.moveBy ? esc((r.late ? ', was to be taken by ' : ', to be taken by ') + dayShort(r.moveBy)) : '') + '</p>' +
          (r.change.length || r.check.length ? rows('To change', r.change) + rows('To check by hand', r.check) : line(esc('Changes nothing here.')));
      }).join('');
    };
    // Its thumbnail, in the page's own words: where it comes from, and when the page did not answer, that and the picture kept.
    var hostedLines = function (x) {
      var own = 'picture in products.json, an image in its repository or the address of one';
      if (!x.url && !x.chosen) { var l = DATA.productPreviews && DATA.productPreviews[x.key]; return line(esc((l && (l.light || l.dark) ? 'Taken from its own web page, built from its source. ' : 'It has no hosted link and no web page of its own to picture, so it has no thumbnail. ') + 'Give the link of the page the team hosts for it as url in products.json, or with --url when adding it, and the thumbnail is taken from that page instead. With no page to show, give it a ' + own + '.')); }
      var h = x.hosted || { state: 'waiting' }, kept = h.kept ? ' The picture kept is from ' + dayShort(h.at) + '.' : '';
      if (x.chosen && h.state === 'pictured') return line(esc('A picture the team chose for it in products.json, not taken from the product as it is now.'));
      if (x.chosen) return line(esc('The picture chosen for it could not be shown' + (h.why ? ': ' + h.why : '') + '.' + (h.state === 'waiting' ? ' The next full build of the control center takes it.' : kept)));
      if (h.state === 'pictured') return line(esc('Taken from its hosted page on ' + dayShort(h.at) + '.'));
      if (h.state === 'unanswered') return line(esc('The page did not answer' + (h.why ? ': ' + h.why : '') + '.' + (kept || ' There is no picture of it yet.')));
      if (h.state === 'unpictured') return line(esc('The page answered but could not be pictured.' + (kept || ' There is no picture of it yet.')));
      return line(esc('Its hosted page has not been pictured yet. The next full build of the control center takes it.'));
    };
    // Everywhere else it lives (product-links.mjs): its repository, a store, its documentation, each a link to it by name.
    var linksHTML = function (x) {
      var l = x.links || (x.href ? [{ name: 'Repository', url: x.href }] : []);
      return l.length ? '<span class="cc-il-codes">' + l.map(function (k) { return linkBtn(k.name, k.url, ' target="_blank" rel="noopener" title="' + esc(k.url) + '" data-prod-link'); }).join('') + '</span>' : '';
    };
    var panel = function (i, from) {
      var x = LIST[i]; if (!x) return;
      var m = panelShell('cc-prod-panel', 'Products'); m._key = 'prod:' + x.key;
      var card = panelCard, comps = used(x), byHand = x.components.filter(function (c) { return c.figmaOnly; });
      var todo = (x.behind ? line(esc('Move it from ' + x.uses + ' to ' + x.latest + '.' + upgradeSays(x))) : x.installs && x.installs.kind === 'path' ? line(esc('Install a release of the system in place of the copy, before it ships.')) : '') + readFixes(x);
      // Its picture first, right under its name, the one its card shows (the owner's, 26 December 2026), then the product
      // itself, by the same Open button as its card and row (the owner's, 10 December 2026). With no picture, Open leads.
      // What it is in its own words (its README's tagline and opening, product-list.mjs), under Open (the owner's, 10 December 2026).
      var shot = shotOf(x);
      var body = (shot ? '<div class="cc-cgrid-stage cc-prod-panel-thumb ' + thumbCls(shot) + '" aria-hidden="true">' + shotHTML(shot, '') + '</div>' : '') + (previewHTML(x, i) ? '<p class="cc-prod-panel-open">' + previewHTML(x, i) + '</p>' : '') + (x.about ? card('About', (x.about.line ? '<p class="cc-il-line"><strong>' + esc(x.about.line) + '</strong></p>' : '') + (x.about.text ? line(esc(x.about.text)) : '')) : '')
        + card('Links', linksHTML(x)) + card('What to do', todo)
        + card('What the upgrade changes', upgradeLines(x))
        + card('Components', (comps.length ? namePills(comps.map(function (c) { return c.name; }), 'data-prod-comp') + line(esc(comps.some(function (c) { return c.copied; }) ? 'Most used first. Those copied from the system\'s files are in the list too.' : 'Most used first, by the places its code puts each.')) : x.upgrade && (x.upgrade.touched || x.upgrade.unsure) ? '' : line(esc(unreadOf(x) ? 'None found in the files that were read.' : 'Its code uses none of the system\'s components.'))) + readLine(x))
        + card('Files not read' + (unreadOf(x) ? ' (' + x.reading.unread + ')' : ''), readCard(x))
        + ownVersionsCard(ownVersions(x), x)
        + card('Copy of the system', copyLines(x))
        + card('Theme', usesThemeLine(x) + themeLines(x))
        + card('Built by hand', byHand.length ? namePills(byHand.map(function (c) { return c.name; }), 'data-prod-comp') + line(esc('Its screens use these in Figma, but its code draws its own.')) : '')
        + card('Thumbnail', hostedLines(x))
        + card('Release', line(releaseHTML(x)))
        + card('Findings', x.findings ? line(esc(plural(x.findings, 'finding stands', 'findings stand') + ' in its files, from the edits checked there.')) : '')
        + card('Version', line(versionHTML(x) + newerHTML(x)) + (x.uses || x.copy ? '' : line(x.installs ? pillNamesIn(x.installs.says) : esc('Its package.json names no release of the system.'))))
        + card('Last updated', line(updatedHTML(x)));
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Products'], title: x.name, body: body });
      m.querySelector('.cc-row-detail').addEventListener('click', function (e) {
        // A component's chip opens that component's page in the side panel, as a name does on Decisions.
        var c = e.target.closest('[data-prod-comp]'); if (c) { e.preventDefault(); openComponentPanel(c.getAttribute('data-prod-comp'), '#' + cid(c.getAttribute('data-prod-comp')), '', '', c); }
      });
      panelShow(m, from);
    };
    // A card a product: its page as it opens, then its name, its release and its version, and its Open button.
    // A tile of the component grid (cgridItemHTML), as Components' are: its web app framed on a plain, neutral ground (the
    // owner's, 10 December 2026), else the picture it keeps of itself; its name, its release and version, and its Open button. A box, not a link, since it holds a button: its name is the link, a click elsewhere opens it too.
    var cardHTML = function (x, i) {
      var shot = shotOf(x);
      return cgridItemHTML({ box: true, href: '#products?panel=' + esc(encodeURIComponent('prod:' + x.key)), cls: 'cc-prod-card', attrs: ' data-prod-card="' + i + '" data-name="' + esc(x.name.toLowerCase()) + '"',
        stageCls: thumbCls(shot), stageAttrs: ' aria-hidden="true"', stage: shot ? shotHTML(shot, '') : NO_PICTURE,   // a mark, never an empty tile and never a promise of one to come (the owner's, 28 December 2026)
        name: esc(x.name),
        // One quiet line (the owner's, 9 December 2026): its version. Whether it is up to date is the table's and the panel's to say (26 December 2026).
        // On a component's own page, which versions of that component it has of its own is what the card is there for.
        after: '<p class="cc-prod-meta">' + releaseTag(x.uses, true) + ' <span class="pg-dim">' + esc([x.usesTheme ? themesOf(x).map(function (t) { return t.name; }).join(', ') + (x.usesTheme.names.length > 1 ? ' themes' : ' theme') : null, /\d/.test(x.uses || '') ? null : x.uses || (x.installs ? x.installs.short : ownOf(x) ? 'Release not known' : null), comp ? ownOf(x) || null : null].filter(Boolean).join(' · ')) + '</span></p>'
          // Open over its picture's lower right corner, apart from the name's arrow (the owner's, 10 December 2026).
          + (previewHTML(x, i) ? '<p class="cc-prod-preview">' + previewHTML(x, i) + '</p>' : '') });
    };
    sec.insertAdjacentHTML('beforeend', '<div class="pg-par-card cc-prod-tablecard"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-prod-table"><thead><tr><th>Product</th>' + (THEMED ? '<th>Theme</th>' : '') + '<th>Release</th><th>Version</th><th>Last updated</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + LIST.map(rowHTML).join('') + '</tbody></table></div></div>'
      + '<div class="cc-card-grid cc-cgrid cc-prod-grid">' + LIST.map(cardHTML).join('') + '</div>');   // the component grid, as Components'
    var open = function (tr) { if (tr) panel(+tr.getAttribute('data-prod-row'), tr); };
    sec.addEventListener('click', function (e) {
      if (e.target.closest('[data-prod-open]')) return;   // a link, to the product's own address
      var card = e.target.closest('[data-prod-card]'); if (card) { e.preventDefault(); panel(+card.getAttribute('data-prod-card'), card); return; }
      if (e.target.closest('a, button')) return; open(e.target.closest('tr[data-prod-row]'));
    });
    sec.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-prod-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
    var nOf = function (st) { return LIST.filter(function (x) { return stateOf(x) === st; }).length; };
    pageBar(sec, { said: 'products', chips: [{ key: 'behind', label: 'Behind', n: nOf('behind'), dot: 'differs' }, { key: 'current', label: 'Up to date', n: nOf('current') }, { key: 'unknown', label: 'Not known', n: nOf('unknown'), dot: 'figma' }].filter(function (c) { return c.n; }), list: brandFilter(LIST.map(themesUsed), 'data-in') });
    var prodGrid = sec.querySelector('.cc-prod-grid');
    gridOrTable(sec, { table: sec.querySelector('.cc-prod-table'), tableCard: sec.querySelector('.cc-prod-tablecard'), grid: prodGrid, row: 'data-prod-row', card: 'data-prod-card' });
    sec._openKey = function (key, from) { var i = LIST.findIndex(function (x) { return 'prod:' + x.key === key; }); if (i >= 0) panel(i, from || null); return i >= 0; };
  }
  (function () {
    navLink('prototypes');
    // The section the Figma prototypes' screen pages were built in (PROTO_HOST, 06-overview.js), put in its place here:
    // one page, its list and each screen's page. Without screens from Figma, a section of its own.
    var sec = PROTO_HOST || section('prototypes', 'Prototypes', 'Prototypes', '');
    if (PROTO_HOST) main.appendChild(sec);
    // Every prototype with where it came from (the owner's, 23 November 2026): Figma (a screen the design team drew,
    // shown on a page of its own), a prompt (words a person asked an agent for) or a page rebuilt from the system. The
    // Showroom's screens are the Figma ones, each in the same list as the rest.
    var SOURCE = { figma: 'Figma', prompt: 'Prompt', page: 'Page' };
    (DATA.showroom || []).forEach(function (sc) {
      PROTO.push({ name: sc.title || sc.key, screen: sc, product: sc.product || (sc.brand && typeof brandNameOf === 'function' ? brandNameOf(sc.brand) : null), state: SCREEN_STATE ? SCREEN_STATE(sc) : 'not checked', made: { kind: 'figma', from: sc.title || sc.key }, screens: [], states: [], lacked: [], versions: [], comments: [], asks: [] });
    });
    PROTO.sort(function (a, b) { return protoSt(a)[2] - protoSt(b)[2] || a.name.localeCompare(b.name); });
    var sourceOf = function (x) { return SOURCE[(x.made && x.made.kind) || 'prompt']; };
    var screenHref = function (x) { return '#prototypes/' + encodeURIComponent(x.screen.key); };
    if (!PROTO.length) {
      sec.insertAdjacentHTML('beforeend', soonPage('prototypes', 'Prototypes your system stands behind', ['Describe screen|Built from your components', 'Engine checks|Against your own rules', 'Gaps filled|Docs written, requests raised'], 'Unlike an AI agent on its own, the engine knows your system and checks every screen it builds against it.'));
      return;
    }
    var day = function (iso) { return iso ? '<span data-at="' + esc(iso) + '">' + esc(dayShort(iso)) + '</span>' : '<span class="pg-dim">Not known</span>'; };
    var line = function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; };
    var versionOf = function (x) { return x.check && x.check.system ? x.check.system : null; };
    var rowHTML = function (x, i) {
      var s = protoSt(x);
      return '<tr class="cc-row-open" tabindex="0" data-proto-row="' + i + '" data-chip="' + esc(x.state) + '" data-f="1" data-f-status="' + esc(s[1]) + '" data-f-source="' + esc(sourceOf(x)) + '"' + (x.product ? ' data-f-product="' + esc(x.product) + '"' : '') + '>'
        + '<td><strong>' + esc(x.name) + '</strong></td>'
        + '<td>' + esc(sourceOf(x)) + '</td>'
        + '<td>' + (x.product ? esc(x.product) : '<span class="pg-dim">None</span>') + '</td>'
        + '<td>' + (versionOf(x) ? esc(versionOf(x)) : '<span class="pg-dim">' + (x.screen ? 'This build' : 'Not checked') + '</span>') + '</td>'
        + '<td>' + (x.screen ? '<span class="pg-dim">Designed in Figma</span>' : x.asked && x.asked.by ? esc(x.asked.by) : '<span class="pg-dim">Not known</span>') + '</td>'
        + '<td>' + (x.screen ? '<span class="pg-dim">Not known</span>' : day(x.asked && x.asked.at)) + '</td>'
        + '<td data-sort-value="' + s[2] + '">' + protoDot(x) + '</td><td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    // A card: its widest screen in small, its name, its product with who asked and when, its status.
    var cardHTML = function (x, i) {
      if (x.screen) return '<span data-proto-card="' + i + '" data-screen-card hidden></span>';   // its drawing, put in below (SHOWROOM_CARD)
      var shot = x.screens.length ? x.screens[x.screens.length - 1] : null;
      return '<a class="cc-card cc-proto-card' + (DATA.ui && DATA.ui.card ? ' ' + DATA.ui.card.cls : ' cc-card--own') + '" href="#prototypes?panel=' + esc(encodeURIComponent(protoKey(x))) + '" data-proto-card="' + i + '">'
        + '<div class="cc-thumb cc-proto-thumb" aria-hidden="true">' + (shot ? '<img src="' + esc(shot.src) + '" alt="">' : '') + '</div>'
        + '<h3>' + esc(x.name) + '</h3>'
        // One line under its name, as every card has: its status, then its product and who asked when.
        + '<p>' + protoDot(x) + '<br><span class="pg-dim">' + esc([sourceOf(x), x.product, [x.asked && x.asked.by, x.asked && x.asked.at ? dayShort(x.asked.at) : null].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + '</span></p></a>';
    };
    var protoPanel = function (i, from) {
      var x = PROTO[i]; if (!x) return;
      if (x.screen) { location.hash = screenHref(x); return; }   // a Figma prototype has a page of its own
      var m = panelShell('cc-proto-panel', 'Prototypes'); m._key = protoKey(x);
      var c = x.check, v = versionOf(x);
      var todo = (x.state === 'fix' ? line('Fix what its check found, one by one below, or continue it with a change of your own.')
        : x.state === 'missing' ? line('Decide on the Requests page what the system lacks for it, or continue it.')
        : x.state === 'not checked' ? line('It is checked at the next build. Continue it meanwhile if it needs a change.')
        : line(c && c.review && c.review.length ? 'Its check found nothing to fix. Continue it when it needs a change.' : 'Nothing to fix. Continue it when it needs a change.'))
        + '<p class="cc-il-line">' + soonLabel() + '</p>';   // Continue, coming soon
      // Who asked first and when are the table's Asked by and Asked on, cards of their own: each change asked since says
      // who asked it here.
      var asks = (x.asks || []).map(function (a, j) { return [['Asked', esc(a.request)], ['Changed by', j && a.by ? esc(a.by) : ''], ['When', j && a.at ? esc(dayShort(a.at)) : '']]; });
      // Its pictures, one at a time: each width, narrowest first, then each state it was pictured in.
      var pics = x.screens.concat((x.states || []).map(function (s) { return { label: s.label, src: s.src, w: s.w, h: s.h, state: true }; }));
      var screens = pics.length ? '<div class="cc-proto-screens">' + (pics.length > 1 ? segHTML(pics.map(function (s, j) { return { v: String(j), label: capital(s.label) }; }), 'Screen') : '')
        + pics.map(function (s, j) { return '<figure class="cc-proto-screen" data-w="' + j + '"' + (j ? ' hidden' : '') + '><img src="' + esc(s.src) + '" width="' + s.w + '" height="' + s.h + '" alt="' + esc(x.name + (s.state ? ', ' + s.label : ', at ' + s.label + ' width')) + '"></figure>'; }).join('') + '</div>' : line('Not drawn yet. Its screens show here once the engine has drawn it.');
      var found = c && (c.items.length || c.owes.length) ? kvList(c.items.map(function (it) {
        return [['Component', it.component ? namePills([it.component]) : ''], ['Found', esc(it.message)], ['', soonLabel()]];   // Copy fix, coming soon
      }).concat(c.owes.length ? [[['States it owes', esc(c.owes.map(capital).join(' · '))]]] : [])) : '';
      // Its UX grades: each problem the review found, at the grade a reviewer gave it, else the one the engine proposed
      // with why (review-severity.mjs). The grade is a person's call: confirming or changing one is coming soon here.
      var review = c && c.review ? c.review : [];
      var gradeOf = function (p) { return (p.grade || p.proposed || {}).grade || 'Minor'; };
      var counts = { Blocker: 0, Major: 0, Minor: 0 }, confirmed = 0;
      review.forEach(function (p) { counts[gradeOf(p)] = (counts[gradeOf(p)] || 0) + 1; if (p.grade) confirmed++; });
      // The counts go in the card's title, as every counted card has them: a bare card holds its list only.
      var said = GRADE_ORDER.filter(function (g) { return counts[g]; }).map(function (g) { return counts[g] + ' ' + g; }).join(', ');
      var gradesTitle = 'Its UX grades' + (review.length ? ' (' + said + ', ' + confirmed + ' of ' + review.length + ' confirmed by a reviewer)' : '');
      var grades = review.length ? kvList(review.slice().sort(function (a, b) { return GRADE_ORDER.indexOf(gradeOf(a)) - GRADE_ORDER.indexOf(gradeOf(b)); }).map(function (p) {
          var g = p.grade, changed = g && p.proposed && g.grade !== p.proposed.grade;
          return [['Grade', parDot(GRADE_DOT[gradeOf(p)], gradeOf(p))],
            ['Found', esc(capital(p.message))],
            ['Why', esc(g ? g.why || '' : p.proposed ? capital(p.proposed.why) : '')],
            ['Graded by', g ? esc(g.by + (g.at ? ', ' + dayShort(g.at) : '') + (changed ? ', proposed ' + p.proposed.grade : '')) : '<span class="pg-dim">Proposed by the engine</span>'],
            ['', g ? '' : soonLabel()]];   // Confirm or change, coming soon
        })) : '';
      var status = '<p>' + protoDot(x) + '</p>' + (c ? kvOne([['Checked', esc(when(c.at))], ['At its commit', c.commit ? '<code>' + esc(String(c.commit).slice(0, 8)) + '</code>' : ''], ['At its tag', c.tag ? '<code>' + esc(c.tag) + '</code>' : ''], ['Each width', (c.widths || []).length ? esc(c.widths.map(function (w) { return w.width + ' ' + (w.fits ? 'fits' : w.problems + (w.problems === 1 ? ' problem' : ' problems')); }).join(' · ')) : '']]) : '');
      var lacked = x.lacked.length ? x.lacked.map(function (g) { return line(g.need + (g.times > 1 ? ' (in ' + g.times + ' places)' : '')); }).join('') : '';
      var used = c && Object.keys(c.used).length ? '<p class="cc-il-line">' + namePills(Object.keys(c.used)) + '</p>' : '';
      var handoff = x.versions.length ? kvList(x.versions.slice().reverse().map(function (hv) { return [['Version', '<code>' + esc(hv.version || 'Draft') + '</code>'], ['Given', hv.at ? esc(dayShort(hv.at)) : ''], ['What changed', hv.since.length ? hv.since.map(esc).join(' · ') : '']]; })) : '';
      var notes = x.notes ? kvList(x.notes.map(function (p) { return [['Part', esc(p.title)], ['Owner', esc(p.owner || 'Not assigned')], ['Says', p.empty ? '<span class="pg-dim">Empty</span>' : esc(p.body)]]; })) : '';
      var open = x.comments.filter(function (k) { return !k.done; }), closed = x.comments.filter(function (k) { return k.done; });
      var saidBy = x.comments.length ? kvList(open.concat(closed).map(function (k) { return [['Said', esc(k.says)], ['By', k.by ? esc(k.by) : ''], ['On', k.on && k.on.component ? namePills([k.on.component]) : ''], ['When', k.at ? esc(dayShort(k.at)) : ''], ['Answered', k.done ? esc(k.answer || 'Closed') : '']]; })) : '';
      // Every panel's one order (panelCard, 00-start.js): what to do, what it is about, its status, the rest.
      // Made from: where it came from, the page it was rebuilt from or the words that asked for it, and what it is held to.
      var made = x.made || { kind: 'prompt' };
      var madeFrom = kvOne([[made.kind === 'page' ? 'Page' : 'Asked', made.kind === 'page' ? esc(made.from) : x.asks && x.asks[0] ? esc(x.asks[0].request) : ''], ['Held to', esc(made.kind === 'page' ? 'The system\'s components, tokens and rules, with what the page was wired to' : 'The system\'s components, tokens and rules')]]);
      // What to do says the grades too: a page with nothing to fix can still have a Major problem its review found.
      var ungraded = review.filter(function (p) { return !p.grade; }).length;
      if (ungraded) todo = line('Its review proposes ' + said + ': a reviewer confirms or changes each grade, below.') + todo;
      // Each column of the table a card of its own, by its name (the owner's rule, 29 November 2026), its name the title.
      var dimP = function (t) { return '<p class="cc-il-line"><span class="pg-dim">' + esc(t) + '</span></p>'; };
      // What the system lacks for it that a decision already ruled out comes right after What to do.
      var ruled = ruledBefore(x.lacked.map(function (g) { return g.need; }), null);
      var body = panelCard('What to do', todo)
        + panelCard('Ruled out before', ruledCard(ruled), { bare: true })
        + panelCard('Source', line(sourceOf(x)))
        + panelCard('Product', x.product ? line(x.product) : dimP('None'))
        + panelCard('System version', v ? line(v) : dimP('Not checked'))
        + panelCard('Asked by', x.asked && x.asked.by ? line(x.asked.by) : dimP('Not known'))
        + panelCard('Asked on', x.asked && x.asked.at ? line(dayShort(x.asked.at)) : dimP('Not known'))
        + panelCard('Made from', madeFrom)
        + panelCard('What was asked', asks.length ? kvList(asks) : '', { bare: true })
        + panelCard('What its last check found', found, { bare: true })
        + panelCard(gradesTitle, grades, { bare: true })
        + panelCard('Status', status)
        + panelCard('Its screens', screens)
        + panelCard('What the system lacks for it', lacked)
        + panelCard('Components it uses', used)
        + panelCard('Its handoff', handoff, { bare: true })
        + panelCard('What people wrote for it', notes, { bare: true })
        + panelCard('What people said', saidBy, { bare: true });
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Prototypes'], title: x.name, body: body });
      var shots = m.querySelector('.cc-proto-screens');
      if (shots) {
        var pick = function (w) { Array.prototype.forEach.call(shots.querySelectorAll('[data-v]'), function (b) { sayChoice(b, b.getAttribute('data-v') === w); }); Array.prototype.forEach.call(shots.querySelectorAll('.cc-proto-screen'), function (f) { f.hidden = f.getAttribute('data-w') !== w; }); };
        shots.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) pick(b.getAttribute('data-v')); });
        pick('0');
      }
      panelShow(m, from);
    };
    sec.insertAdjacentHTML('beforeend', '<div class="pg-par-card cc-proto-tablecard"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-proto-table"><thead><tr><th>Prototype</th><th>Source</th><th>Product</th><th>System version</th><th>Asked by</th><th>Asked on</th><th>Status</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + PROTO.map(rowHTML).join('') + '</tbody></table></div></div>'
      + '<div class="cc-card-grid cc-proto-grid">' + PROTO.map(cardHTML).join('') + '</div>');
    var table = sec.querySelector('.cc-proto-table'), grid = sec.querySelector('.cc-proto-grid'), tableCard = sec.querySelector('.cc-proto-tablecard');
    // A Figma prototype's card is its screen in small (SHOWROOM_CARD), with its status and source under its name, as
    // every card has them, fitted to the grid's room as the screen's own page fits it.
    Array.prototype.forEach.call(grid.querySelectorAll('[data-screen-card]'), function (ph) {
      var i = +ph.getAttribute('data-proto-card'), x = PROTO[i], card = SHOWROOM_CARD(x.screen, true);
      card.classList.add('cc-proto-card'); card.setAttribute('data-proto-card', i);
      card.insertAdjacentHTML('beforeend', '<p>' + protoDot(x) + '<br><span class="pg-dim">' + esc([sourceOf(x), x.product].filter(Boolean).join(' · ')) + '</span></p>');
      ph.replaceWith(card);
      if (card._fit && sec._fit) sec._fit(card._fit);
    });
    var openRow = function (tr) { if (tr) protoPanel(+tr.getAttribute('data-proto-row'), tr); };
    sec.addEventListener('click', function (e) { if (e.target.closest('button') || e.target.closest('.cc-showroom-detail')) return; var card = e.target.closest('[data-proto-card]'); if (card) { if (PROTO[+card.getAttribute('data-proto-card')].screen) return; e.preventDefault(); protoPanel(+card.getAttribute('data-proto-card'), card); return; } if (e.target.closest('a')) return; openRow(e.target.closest('tr[data-proto-row]')); });
    sec.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-proto-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); openRow(tr); } });
    sec._openKey = function (key) { var i = PROTO.findIndex(function (x) { return protoKey(x) === key; }); if (i >= 0) protoPanel(i, null); return i >= 0; };
    // The Rules page's filters (filterBar): a chip a status, the product a list, over the table and so over the grid.
    var chips = ['fix', 'missing', 'not checked', 'done'].map(function (k) { return { key: k, label: PROTO_ST[k][1], dot: PROTO_ST[k][0], col: 'status', word: PROTO_ST[k][1] }; });
    // With one product there is no list to choose from (filterBar leaves a column every row answers alike out): the
    // status chips alone, as the Requests page has them.
    if (!filterBar(sec, { total: PROTO.length, said: 'prototypes', chips: chips, cols: [{ key: 'status' }, { key: 'source', label: 'Source' }, { key: 'product', label: 'Product' }] }))
      pageBar(sec, { said: 'prototypes', chips: ['fix', 'missing', 'not checked', 'done'].map(function (k) { return { key: k, label: PROTO_ST[k][1], n: PROTO.filter(function (x) { return x.state === k; }).length, dot: PROTO_ST[k][0] }; }).filter(function (c) { return c.n; }) });
    gridOrTable(sec, { table: table, tableCard: tableCard, grid: grid, row: 'data-proto-row', card: 'data-proto-card', onGrid: function () { if (sec._refit) requestAnimationFrame(sec._refit); } });   // the Figma prototypes' screens fitted to the cards
  })();
  // Below Prototypes, since a prototype's check is where a request comes from, and always in the menu: with none yet,
  // it says what it will hold, and that asking for one from the page is coming soon (the owner's, 23 November 2026).
  (function () {
    navLink('requests');
    var sec = section('requests', 'Requests', 'Requests', '');
    if (!REQ.length) { sec.insertAdjacentHTML('beforeend', soonPage('requests', 'What your prototypes ask for', ['Gap appears|Something the system lacks', 'Request listed|The most asked first', 'Team decides|Whether to build it'], 'The gaps people actually hit, counted, so your team builds what is needed next and not what it guesses.')); return; }
    var ST = { 'new': ['figma', 'New'], 'look again': ['differs', 'Look again'], decided: ['match', 'Decided'], built: ['match', 'Built'], merged: ['figma', 'Merged into another'], closed: ['figma', 'Closed'] };
    var dot = parDot;
    var KIND = { component: 'A component', option: 'An option', token: 'A token', icon: 'An icon', layout: 'A layout', pattern: 'A pattern' };
    var rowHTML = function (x, i) {
      return '<tr class="cc-row-open" tabindex="0" data-req-row="' + i + '" data-chip="' + esc(x.status === 'merged' ? 'closed' : x.status) + '"><td><strong>' + esc(x.need) + '</strong><span class="pg-par-val">' + esc(KIND[x.kind] || capital(x.kind)) + '</span></td><td>' + (x.count ? esc(x.count + ' prototype' + (x.count === 1 ? '' : 's')) : '<span class="pg-dim">Nobody now</span>') + '</td><td>' + (x.decisionSaid ? esc(capital(x.decisionSaid)) : '<span class="pg-dim">Not decided</span>') + '</td><td>' + dot(ST[x.status][0], ST[x.status][1]) + '</td><td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    var reqPanel = function (i, from) {
      var x = REQ[i]; if (!x) return;
      var m = panelShell('cc-req-panel', 'Requests'); m._key = reqKey(x);
      var card = panelCard;
      var line = function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; };
      // Deciding a request from the page is coming soon (the owner's, 23 November 2026): a label where its command will be.
      var soon = '<p class="cc-il-line">' + soonLabel() + '</p>';
      var todo = x.values && x.values.length && (x.status === 'new' || x.status === 'decided' && x.decision === 'system') ? line('Declare these values in the system\'s stylesheets, or take them out of the styles that ask for them. The request leaves once a prototype is drawn with them.')
        : x.status === 'new' ? line('Decide it. Keep it out of the system with its reason, accept it in the product, accept it for now with a day to look again, or bring it into the system.') + soon
        : x.status === 'look again' ? line('Its day to look again has come. Decide it again.') + soon
        : x.status === 'decided' && x.decision === 'system' ? line('Build it in the system. It is Built by itself once no prototype lacks it.') : '';
      var decided = x.decisionSaid ? line(capital(x.decisionSaid) + (x.why ? '. ' + x.why : '')) + (x.by || x.at ? line([x.by, x.at ? dayShort(x.at) : null].filter(Boolean).join(', ')) : '') + (x.lookAgain ? line('Look again on ' + dayShort(x.lookAgain)) : '') : '';
      var ticket = x.ticket ? '<p class="cc-il-line"><a href="' + esc(x.ticket) + '" target="_blank" rel="noopener">' + esc(x.ticket) + '</a></p>' : '';
      var status = '<p>' + dot(ST[x.status][0], ST[x.status][1]) + '</p>' + (x.status === 'closed' ? line((x.closedBy === 'declined' ? 'Declined' : 'Closed') + ' in the team\'s tracker' + (x.reason ? '. ' + x.reason : '')) : '') + (x.status === 'merged' ? line('A duplicate of ' + x.of) : '');
      // What to do, then the table's columns in its order, each a card by its name (the owner's rule, 29 November 2026).
      // A decision already made that rules this need out comes right after What to do: never the request's own.
      var ruled = ruledBefore([x.need], null, function (d) { return d.from === 'the requests' && (d.title || '').indexOf(x.need) === 0; });
      var body = card('What to do', todo)
        + card('Ruled out before', ruledCard(ruled), { bare: true })
        + card('Asked by', x.asked && x.asked.length ? '<p class="cc-il-line">' + namePills(x.asked) + '</p>' : line('No prototype asks for it now'))
        + card('Decision', decided)
        + card('Status', status)
        + card('Component', x.values && x.used ? '<p class="cc-il-line">' + namePills([x.used]) + '</p>' : '')
        + card('Why', (x.reasons || []).map(function (t) { return line(capital(t)); }).join(''))
        + card('Looked at', (x.searched || []).map(line).join(''))
        + card(x.values && x.values.length === 1 ? 'Missing value' : 'Missing values' + (x.values ? ' (' + x.values.length + ')' : ''), x.values ? x.values.map(function (v) { return '<p class="cc-il-line"><code>' + esc(v) + '</code></p>'; }).join('') : '')
        + card('Nearest in the system', x.closest ? '<p class="cc-il-line">' + namePills([x.closest]) + '</p>' : '')
        + card('In the team\'s tracker', ticket)
        + card('Its key', '<p class="cc-il-line"><code>' + esc(x.key) + '</code></p>');
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Requests', KIND[x.kind] || capital(x.kind)], title: x.need, body: body });
      panelShow(m, from);
    };
    // The table, for this page and for a component's Requests area alike: the rows given, each keeping its number in
    // the page's own list (data-req-row), so it opens the same panel wherever it is.
    var tableHTML = function (list) { return '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-req-table"><thead><tr><th>Need</th><th>Asked by</th><th>Decision</th><th>Status</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + list.map(function (x) { return rowHTML(x, REQ.indexOf(x)); }).join('') + '</tbody></table></div></div>'; };
    var open = function (tr) { if (tr) reqPanel(+tr.getAttribute('data-req-row'), tr); };
    // A row opens its panel on a click or Enter, and the status chips above the table count the rows given: scoped to
    // where the table is (this page, or a component's area).
    var wire = function (scope, list) {
      scope.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; open(e.target.closest('tr[data-req-row]')); });
      scope.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-req-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
      var nOf = function (st) { return list.filter(function (x) { return x.status === st; }).length; };
      pageBar(scope, { said: 'requests', chips: [{ key: 'new', label: 'New', n: nOf('new'), dot: 'figma' }, { key: 'look again', label: 'Look again', n: nOf('look again'), dot: 'differs' }, { key: 'decided', label: 'Decided', n: nOf('decided') }, { key: 'built', label: 'Built', n: nOf('built') }, { key: 'closed', label: 'Closed', n: nOf('closed') + nOf('merged'), dot: 'figma' }].filter(function (c) { return c.n; }) });
    };
    var openKey = function (key) { var i = REQ.findIndex(function (x) { return reqKey(x) === key; }); if (i >= 0) reqPanel(i, null); return i >= 0; };
    sec.insertAdjacentHTML('beforeend', tableHTML(REQ));
    sec._openKey = openKey;
    wire(sec, REQ);
    // A component's Requests area: what teams ask for that names it, as the thing the system has nearest or the thing
    // they use meanwhile.
    REQ_PAGE = { of: function (name) { return REQ.filter(function (x) { return x.closest === name || x.used === name; }); }, tableHTML: tableHTML, wire: wire, open: openKey };
  })();
  // Voice: the words the team chose, read from the lists in its writing guide (words-page.mjs), a row a word, and the
  // words its products say in two ways that no list has, each suggested as a row to add. With no list it is coming soon.
  (function () {
    hr(); foundationLink('voice');
    var sec = section('voice', 'Brand', 'Voice', null), W = DATA.words;
    if (!W) { sec.insertAdjacentHTML('beforeend', soonPage('voice', 'How your brand speaks', ['Copy read|Every text in ' + (DATA.noFigma ? 'the code' : 'Figma and the code'), 'Voice drawn|How it sounds, on the same scale', 'Drift shown|Where a text sounds like someone else'], 'The words your products use, read as your colours and type are, so your team sees if they all sound like one brand.')); return; }
    var USE = { avoid: ['differs', 'Avoid'], care: ['figma', 'Take care'], prefer: ['match', 'Say'], offer: ['none', 'Suggested'] };
    var CHECK = { held: 'A check looks for it in every prototype.', where: 'A check looks for it only in the cases its note gives.', note: 'No check can tell, so it is shown as a note for a person to decide.' };
    var LIST = W.offers.map(function (o) { return { offer: o, stance: 'offer', words: o.ways.slice(1).map(function (w) { return w.text; }), use: o.ways[0].text, note: '', page: o.page, url: o.url }; }).concat(W.rows);
    var times = function (n) { return n + (n === 1 ? ' time' : ' times'); };
    var saidIn = function (w) { return times(w.n) + (w.products.length ? ' in ' + w.products.join(', ') : ''); };
    var rowHTML = function (x, i) {
      return '<tr class="cc-row-open" tabindex="0" data-word-row="' + i + '" data-chip="' + x.stance + '"><td><strong>' + esc(x.words.join(' · ')) + '</strong>' + (x.of ? '<span class="pg-par-val">' + esc(x.of) + ' only</span>' : '') + '</td><td>' + parDot(USE[x.stance][0], USE[x.stance][1]) + '</td><td>' + (x.use ? esc([x.use].concat(x.or || []).join(' · ')) : '<span class="pg-dim">—</span>') + '</td><td>' + (x.offer ? esc('Your products say both') : x.note ? esc(x.note) : x.stance === 'avoid' ? 'Everywhere' : '<span class="pg-dim">—</span>') + '</td><td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    var line = function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; };
    var toDo = function (o) {
      var both = o.ways.map(function (w) { return '"' + w.text + '"'; }).join(' and ');
      var add = ENGINE + ' on Page ' + o.page + ', add the row "' + o.row + '" to its list of words';
      var no = ENGINE + ' on Page ' + o.page + ', keep ' + both + ' as both fine: ask me why';
      return '<div class="cc-wtd"><span class="wtd-head">Choose one word</span><span class="wtd-part"><span class="wtd-text">' + esc('Your products say ' + both + ' and no list says which. ' + (o.ways[0].n === o.ways[1].n ? 'Both are said as often, so the suggestion is only a start.' : 'The one they say most is suggested.')) + '</span></span></div><div class="cc-il-group-actions" role="group" aria-label="Decision">' + copyAction('Add this row', add, 'approve', 'Sends the request to your agent') + copyAction('Not needed', no, 'drop', 'Sends the request to your agent, which asks you why') + SAID + '</div>';
    };
    var panel = function (i, from) {
      var x = LIST[i]; if (!x) return;
      var m = panelShell('cc-words-panel', 'Voice'); m._key = 'word:' + x.words[0];
      var body = panelCard('What to do', x.offer ? toDo(x.offer) : '')
        + panelCard('Use', '<p>' + parDot(USE[x.stance][0], USE[x.stance][1]) + '</p>' + (CHECK[x.check] ? line(CHECK[x.check]) : ''))
        + panelCard('Say instead', x.use ? line([x.use].concat(x.or || []).join(' · ')) : '')
        + panelCard('Note', x.note ? line(x.note) : '')
        + panelCard('What it means', x.meaning ? line(x.meaning) : '')
        + panelCard('Said in your products', x.offer ? x.offer.ways.map(function (w) { return line('"' + w.text + '" ' + saidIn(w) + ', as in "' + w.example + '"'); }).join('') : '')
        + panelCard('Component', x.of ? '<p class="cc-il-line">' + namePills([x.of]) + '</p>' : '')
        + panelCard(x.offer ? 'Where it goes' : 'Written on', x.url ? '<p><a class="cc-btn cc-btn--s" href="' + esc(x.url) + '" target="_blank" rel="noopener"><span class="cc-link-words">' + esc(x.page) + '</span>' + LINK_GO + '</a></p>' : x.page ? line(x.page) : '');
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Voice', USE[x.stance][1]], title: x.words.join(' · '), body: body });
      panelShow(m, from);
    };
    sec.insertAdjacentHTML('beforeend', '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-words-table"><thead><tr><th>Word</th><th>Use</th><th>Say instead</th><th>Note</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + LIST.map(rowHTML).join('') + '</tbody></table></div></div>');
    var open = function (tr) { if (tr) panel(+tr.getAttribute('data-word-row'), tr); };
    sec.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; open(e.target.closest('tr[data-word-row]')); });
    sec.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-word-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
    sec._openKey = function (key) { var i = LIST.findIndex(function (x) { return 'word:' + x.words[0] === key; }); if (i >= 0) panel(i, null); return i >= 0; };
    pageBar(sec, { said: 'words', chips: ['offer', 'avoid', 'care', 'prefer'].map(function (k) { return { key: k, label: USE[k][1], n: LIST.filter(function (x) { return x.stance === k; }).length, dot: USE[k][0] }; }).filter(function (c) { return c.n; }) });
  })();
  // What the Usage page counts, from each component's usage (its Used in) and the prototypes from Figma: a row per
  // component, most used first, and a row per product, the one using the most first. A product's places count once a
  // page of it was read; a Figma-only use, or one whose code was not read, is a use with no number; one that draws its
  // own instead is not a use of the component, and its product lists it apart.
  function usageTables(components, showroom) {
    var screensOf = function (name) { return (showroom || []).filter(function (s) { return (s.uses || []).indexOf(name) >= 0; }).length; };
    var usesOf = function (c) { return (c.usage || []).map(function (k) { return typeof k === 'string' ? { key: k, name: k } : k; }); };
    var comps = (components || []).map(function (c) {
      var u = usesOf(c), uses = u.filter(function (x) { return !x.ownInstead; });
      return { c: c, uses: uses, own: u.filter(function (x) { return x.ownInstead; }), places: uses.reduce(function (t, x) { return t + (+x.places || 0); }, 0), screens: screensOf(c.name) };
    }).sort(function (a, b) { return b.uses.length - a.uses.length || b.places - a.places || b.screens - a.screens || String(a.c.name).localeCompare(String(b.c.name)); });
    var byKey = {};
    comps.forEach(function (x) {
      x.uses.concat(x.own).forEach(function (u) {
        var p = byKey[u.key] || (byKey[u.key] = { key: u.key, name: u.name || u.key, href: u.href, comps: [], own: [], places: 0 });
        if (u.ownInstead) p.own.push(x.c.name); else { p.comps.push(x.c.name); p.places += +u.places || 0; }
      });
    });
    var products = Object.keys(byKey).map(function (k) { return byKey[k]; }).sort(function (a, b) { return b.comps.length - a.comps.length || b.places - a.places || String(a.name).localeCompare(String(b.name)); });
    return { comps: comps, products: products, read: comps.some(function (x) { return x.uses.length || x.own.length; }) || (showroom || []).some(function (s) { return (s.uses || []).length; }) };
  }
  function usageUsed(x) { return !!(x.uses.length || x.screens); }
  // The Usage page's numbers from what the build read (DATA.usageNow: each product's page today; DATA.usageOverTime: the
  // same counts day by day from its git history).
  function usageSum(o) { return Object.keys(o || {}).reduce(function (t, k) { return t + (+o[k] || 0); }, 0); }
  // A measure day by day over the products chosen: the sum of theirs, a day none of them had yet left out (null).
  function usageSeries(over, keys, measure, range) {
    var ps = over.products.filter(function (p) { return !keys || keys.indexOf(p.key) >= 0; });
    var at = function (day) { var k = 0; over.days.forEach(function (d, i) { if (d <= day) k = i; }); return k; };
    var from = at(range.from), to = Math.max(from + 1, at(range.to));
    return over.days.slice(from, to + 1).map(function (d, i) {
      var vals = ps.map(function (p) { return (p[measure] || [])[from + i]; }).filter(function (v) { return v != null; });
      return { d: d, v: vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) : null, by: ps.map(function (p) { return { name: p.name, v: (p[measure] || [])[from + i] }; }) };
    });
  }
  function usageDay(d) { var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], p = String(d).split('-'); return m[+p[1] - 1] + ' ' + (+p[2]); }
  // How many components or tokens the products chosen used, day by day, one that several use counted once: kind is
  // usedComponents or usedTokens (usedOverTime in usage-history.mjs writes a day only when it changed).
  // brings: { always: [index...], of: { component index: [index...] } }, what comes with a component used that day.
  function usedSeries(over, keys, kind, range, brings) {
    var ps = over.products.filter(function (p) { return !keys || keys.indexOf(p.key) >= 0; });
    return usageSeries(over, keys, 'places', range).map(function (w) {
      var i = over.days.indexOf(w.d), all = {}, any = false;
      ps.forEach(function (p) { var run = null; (p[kind] || []).forEach(function (r) { if (r[0] <= i) run = r; }); if (run) { any = true; run[1].forEach(function (k) { all[k] = 1; }); }
        var comps = null; if (brings) (p.usedComponents || []).forEach(function (r) { if (r[0] <= i) comps = r; });
        if (comps) { any = true; brings.always.forEach(function (k) { all[k] = 1; }); comps[1].forEach(function (c) { (brings.of[c] || []).forEach(function (k) { all[k] = 1; }); }); } });
      return { d: w.d, v: any ? Object.keys(all).length : null };
    });
  }
  // Where a count is heading: the straight line through its last 30 counted days, never under nothing. all: a number a day,
  // null when not counted. Returns what it is k days after the last one, or null when nothing was counted.
  function usageTrend(all) {
    var l = []; all.forEach(function (v, i) { if (v != null) l.push([i, v]); }); l = l.slice(-30); if (!l.length) return null;
    var mx = 0, my = 0, a = 0, b = 0; l.forEach(function (q) { mx += q[0] / l.length; my += q[1] / l.length; });
    l.forEach(function (q) { a += (q[0] - mx) * (q[1] - my); b += (q[0] - mx) * (q[0] - mx); });
    var end = l[l.length - 1][1], m = b ? a / b : 0; return function (k) { return Math.max(0, end + m * k); };
  }
  // One strip of the Usage page's chart: a stepped line for each part, on one scale, a square where it changed, and thin
  // bars from the first line down. parts: [{ key, all }], a number for every day counted. o: lo and hi, the days chosen;
  // step, a day's width; H; before and after, how many days fit beside the chosen ones, where the real days go on, then
  // where they are heading, and before the first day counted the number it began with. Returns those two drawings and where each part stands on each day chosen.
  function usageStrip(parts, o) {
    var n = o.hi - o.lo, full = parts[0].all.length, from = -o.before, to = n + o.after;
    var R = function (j) { return Math.round(j * o.step); }, inside = function (j) { return j >= 0 && j < n; };
    var rows = parts.map(function (p) { var go = usageTrend(p.all), l = [], first = p.all.findIndex(function (v) { return v != null; }); for (var j = from; j < to; j++) { var i = o.lo + j; l.push(i < first && j < 0 && first <= o.lo ? p.all[first] : i < 0 ? null : i < full ? p.all[i] : go ? go(i - full + 1) : null); } return l; });
    var most = Math.max.apply(null, [].concat.apply([1], rows)), y = function (v) { return Math.round(o.H - 10 - v / most * (o.H - 28)); };
    var box = function (x, t, w, h) { return 'M' + x + ' ' + t + 'h' + w + 'v' + h + 'h-' + w + 'z'; };
    var main = '', dots = '', around = '', at = [];
    parts.forEach(function (p, k) {
      var l = rows[k], thick = k ? 2 : 3, size = k ? 5 : 7, half = (size - 1) / 2, line = '', far = '', sq = '', last = -99, ys = [];
      for (var q = 0; q < l.length; q++) {
        if (l[q] == null) continue;
        var j = from + q, on = inside(j), Y = y(l[q]), was = q ? l[q - 1] : null, end = q;
        // Days with the same number are one stroke; past today only where it stands counts.
        while (end + 1 < l.length && l[end + 1] != null && inside(from + end + 1) === on && (o.lo + from + end + 1 < full ? l[end + 1] === l[q] : y(l[end + 1]) === Y)) end++;
        var d = box(R(j), Y - 1, R(from + end + 1) - R(j), thick);
        if (was != null && y(was) !== Y) d += box(R(j) - 1, Math.min(Y, y(was)) - 1, thick, Math.abs(Y - y(was)) + thick);
        if (on) line += d; else far += d;
        if (on && j > 0 && was != null && was !== l[q] && R(j) - last >= 10) { sq += box(R(j) - half, Y - half, size, size); last = R(j); }
        if (on && was == null && end === q && (l[q + 1] == null || !inside(j + 1))) sq += box(R(j + 0.5) - half, Y - half, size, size);   // counted on one day alone
        for (; q <= end; q++) if (on) ys[from + q] = Y;
        q--;
      }
      at.push(ys);
      var ink = function (d) { return d ? '<path class="cc-usage-ink is-' + p.key + '" d="' + d + '"/>' : ''; };
      if (!k) { var falls = ''; for (var x = 0; x + 2 <= R(n); x += 6) { var t = ys[Math.min(n - 1, Math.floor((x + 1) / o.step))]; if (t != null && t + 5 < o.H) falls += box(x, t + 5, 2, o.H - t - 5); } main = '<g class="cc-usage-falls">' + ink(falls) + '</g>'; }
      dots = ink(sq) + dots; around = ink(far) + around;
      p.line = ink(line);
    });
    // The first part last, so it stands over the others.
    main += parts.map(function (p) { return p.line; }).reverse().join('') + '<g class="cc-usage-dots">' + dots + '</g>';
    return { main: main, around: around, at: at };
  }
  // Usage, after Requests: how much of the system the products use and how many values they still type by hand, now and
  // day by day, then every component, product and token in one table, what nobody uses, and each value left to fix
  // (the owner's, 23 December 2026).
  (function () {
    hr(); navLink('usage');
    var sec = section('usage', 'Adoption', 'Usage', '');
    var T = usageTables(COMPONENTS, DATA.showroom), COMP = T.comps;
    var NOW = DATA.usageNow || null, OVER = DATA.usageOverTime && (DATA.usageOverTime.days || []).length > 1 ? DATA.usageOverTime : null;
    var PRODS = NOW ? NOW.products : [];
    // Some products are read from their own files (usage-products.mjs), and what could not be counted there (hardcoded
    // values in a system with no tokens in its code, a version of a component no class names) is said so or left out,
    // never 0 and never Never. TOK: whether the tokens were read in any product.
    var TOK = PRODS.some(function (p) { return p.tokens; });
    if (!COMPONENTS.length || !(DATA.productsRead || T.read || PRODS.length)) {
      sec.insertAdjacentHTML('beforeend', pageNone('usage', 'No usage yet', 'Which products use each component, and how often, shows here once the products\' code is read. Name each product in ds-config.json.'));
      return;
    }
    var q = (function () { try { return new URLSearchParams((location.hash.split('?')[1] || '')); } catch (e) { return new URLSearchParams(''); } })();
    // The time range: one of the ranges below, or any start and end picked on the calendar (the owner's, 12 December 2026).
    var DAY = 864e5, iso = function (t) { return new Date(t).toISOString().slice(0, 10); }, ms = function (d) { return Date.parse(d + 'T00:00:00Z'); };
    var LAST = OVER ? OVER.days[OVER.days.length - 1] : iso(Date.now());
    var FIRST = OVER ? (OVER.days.find(function (d, i) { return OVER.products.some(function (p) { return ['hardcoded', 'own', 'places'].some(function (m) { return (p[m] || [])[i] != null; }); }); }) || OVER.days[0]) : LAST;
    var ALL = 'all';   // the range the page opens on: since counting began (the owner's, 23 December 2026)
    var PRESETS = [['7d', 'Last 7 days', 7], ['4w', 'Last 4 weeks', 28], ['12w', 'Last 12 weeks', 84], ['6m', 'Last 6 months', 182], ['1y', 'Last year', 365], ['all', 'Since counting began', 0]];
    var WEEKLY = !!OVER && OVER.days.some(function (d, i) { return i && ms(d) - ms(OVER.days[i - 1]) > DAY; });
    // The last day counted by then: a chart of large products has a day a week.
    var countedBy = function (d) { return OVER ? OVER.days.reduce(function (a, x) { return x <= d ? x : a; }, FIRST) : d; };
    var presetRange = function (k) { var p = PRESETS.find(function (x) { return x[0] === k; }) || PRESETS[PRESETS.length - 1]; return { key: p[0], from: p[2] ? countedBy(iso(Math.max(ms(LAST) - p[2] * DAY, ms(FIRST)))) : FIRST, to: LAST }; };
    var okDay = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= FIRST && d <= LAST && (!OVER || OVER.days.indexOf(d) >= 0); };
    var startRange = q.get('from') && q.get('to') && okDay(q.get('from')) && okDay(q.get('to')) && q.get('from') < q.get('to') ? { key: '', from: q.get('from'), to: q.get('to') } : presetRange(q.get('range') || ALL);
    // Always the dates themselves, a year said only where the range crosses one.
    var rangeWord = function (r) { var y = r.from.slice(0, 4) !== r.to.slice(0, 4); return usageDay(r.from) + (y ? ', ' + r.from.slice(0, 4) : '') + ' – ' + usageDay(r.to) + (y ? ', ' + r.to.slice(0, 4) : ''); };
    var S = { p: q.get('product') || '', b: '', r: startRange, k: 'all', s: 'all', all: false, word: '' };
    // The Brand filter, in a system with several: the products drawn in one of a brand's themes, a product chosen among them.
    var THEMES_OF = {}; (DATA.productList || []).forEach(function (x) { THEMES_OF[x.key] = themesUsed(x); });
    var brandIn = function (p) { return !S.b || (THEMES_OF[p.key] || []).some(function (k) { return brandKey(k) === S.b; }); }, inView = function (p) { return brandIn(p) && (!S.p || p.key === S.p); };
    var BRANDS_IN = (brandFilter(PRODS.map(function (p) { return THEMES_OF[p.key] || []; }), '') || { options: [] }).options; if (BRANDS_IN.length < 2) BRANDS_IN = [];
    if (BRANDS_IN.some(function (o) { return o.key === q.get('in'); })) S.b = q.get('in');
    var chosen = function () { return PRODS.filter(inView); }, keysNow = function () { return S.p || S.b ? chosen().map(function (p) { return p.key; }) : null; };
    // Whether any product chosen was read for this, how many were not, and the products that use a component with no count.
    var has = function (f) { return chosen().some(function (p) { return p[f]; }); }, missing = function (f) { return chosen().filter(function (p) { return !p[f]; }).length; };
    var copiedBy = function (n) { return PRODS.filter(function (p) { return (p.uncounted || []).indexOf(n) >= 0; }); };
    var dim = function (t) { return '<span class="pg-dim">' + esc(t) + '</span>'; }, under = function (t) { return '<span class="cc-under">' + esc(t) + '</span>'; };   // a note under what it is about, dimmed
    var num = function (n) { return n ? esc(String(n)) : dim('0'); };
    var change = function (d, fewerBetter) { return d ? '<span class="cc-usage-delta ' + ((d < 0) === !!fewerBetter ? 'is-good' : 'is-bad') + '">' + (d > 0 ? '+' : '−') + Math.abs(d) + '</span>' : ''; };
    // A name in a table opens its own details in the side panel, a component's or a token's, never the whole page; the
    // rest of the row opens how it is used. A component's is a link too, so it still opens in a new tab.
    var compLink = function (n) { return HAS_PAGE[n] ? '<a class="cc-uses-link" href="#' + esc(cid(n)) + '" data-use-comp="' + esc(n) + '" aria-haspopup="dialog">' + esc(n) + '</a>' : '<strong>' + esc(n) + '</strong>'; };
    var GO = '<th class="cc-row-go"><span class="cc-hidden-text">Open</span></th>';
    // A component the system is retiring, as its own page says it (a release, Figma or its code): { from, instead }, or null.
    var retiredOf = function (name) { var c = COMPONENTS.find(function (x) { return x.name === name; }); return (c && c.retiring) || null; };
    var ownOf = function (name) { return chosen().filter(function (p) { return (p.own || []).some(function (o) { return o.comp === name; }); }); };
    // A product's list of fixes, or a measure's: in the side panel, as every page's rows open theirs (the owner's,
    // 12 December 2026). cards: [[head, html], ...].
    var listPanel = function (title, crumbs, cards, from) {
      var m = panelShell('cc-usage-panel', 'Usage');
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Usage'].concat(crumbs || []), title: title, body: cards.map(function (c) { return panelCard(c[0], c[1], { bare: true }); }).join('') || panelCard('What to do', '<p class="cc-il-line">Nothing to fix.</p>') });
      panelShow(m, from || null);
    };
    // Two or three columns fit a phone too, so such a table stays one (cc-fit) rather than stacking its cells.
    var tableOf = function (head, rows, cls) { var nums = head.map(function (h, i) { return rows.some(function (r) { return /\d/.test(r[i]); }) && rows.every(function (r) { return /^(-|[\d.,]+%?)$/.test(String(r[i]).replace(/<[^>]*>/g, '').trim()); }) ? ' class="cc-num"' : ''; }); return rows.length ? '<div class="pg-par-scroll"><table class="pg-par-table cc-usage-table' + (head.length < 4 ? ' cc-fit' : '') + (cls ? ' ' + cls : '') + '"><thead><tr>' + head.map(function (h, i) { return '<th' + nums[i] + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (x, i) { return '<td' + nums[i] + '>' + x + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : ''; };
    var code = function (t) { return '<code class="cc-name">' + esc(t) + '</code>'; };
    // A place in a product's code: a link that opens that line on its host, or the line itself where there is nowhere to
    // open. When the page read is not the one on the host, the link opens the file and the line is said beside it.
    // file: which one, for a product read from many.
    var codeLink = function (p, line, file) {
      var c = p && p.code;
      if (!c) return line ? (file ? '<span title="' + esc(file) + '">' + esc(file.split('/').pop() + ', line ' + line) + '</span>' : esc('Line ' + line)) : dim('-');
      var url = file ? c.base + file.split('/').map(encodeURIComponent).join('/') : c.url;
      if (!line) return sysButton('a', 'See code', ' href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(file + ' in ' + p.name) + '"', 'cc-btn--s cc-btn--table', null, CODE_SVG);
      return sysButton('a', 'See code', ' href="' + esc(url + (c.exact ? '#L' + line : '')) + '" target="_blank" rel="noopener" title="' + esc('Line ' + line + ' in ' + p.name) + '"', 'cc-btn--s cc-btn--table', null, CODE_SVG) + (c.exact ? '' : ' <span class="pg-dim">' + esc('line ' + line) + '</span>');
    };
    // A product's name opens its details in the side panel too, the Products page's own (its _openKey).
    var prodLink = function (n) {
      var p = PRODS.find(function (x) { return x.name === n; }), at = document.getElementById('products');
      return p && at && at._openKey ? namePills([n], 'data-use-prod') : esc(n);
    };
    // A token the Tokens page has no details of (one only the code knows) stays plain words.
    var tokenLink = function (t) { return window.CC_TK && window.CC_TK.has(t) ? namePills([t], 'data-use-token') : code(t); };
    document.addEventListener('click', function (e) {
      var c = e.target.closest && e.target.closest('[data-use-comp]'), t = e.target.closest && e.target.closest('[data-use-token]'), d = e.target.closest && e.target.closest('[data-use-prod]');
      if (!(c || t || d) || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation();
      if (c) openComponentPanel(c.getAttribute('data-use-comp'), '#' + cid(c.getAttribute('data-use-comp')), '', '', c);
      else if (d) { var pr = PRODS.find(function (x) { return x.name === d.getAttribute('data-use-prod'); }); document.getElementById('products')._openKey('prod:' + pr.key, d); }
      else if (!(window.CC_TK && window.CC_TK.open(t.getAttribute('data-use-token'), t))) tokenUse(t.getAttribute('data-use-token'), t);
    }, true);
    var hardRows = function (ps) { return ps.flatMap(function (p) { return (p.hardcoded || []).map(function (h) { return [prodLink(p.name), codeLink(p, h.line, h.file), code(h.value), esc(h.kind), code(h.token)]; }); }); };
    // Where a component or a token is used, a table a product: what each place is called there, and a link to its code.
    // The first ten, the rest behind N more.
    var whereCards = function (name, field) {
      return chosen().filter(function (p) { return p[field] && p[field][name]; }).map(function (p) {
        var list = p[field][name], rest = list.reduce(function (a, w) { return a + (w.more || 0); }, 0);
        if (p.byFiles) return ['Where in ' + p.name, tableOf(['File', 'Times', 'Code'], list.filter(function (w) { return w.file; }).map(function (w) { return ['<span title="' + esc(w.file) + '">' + esc(w.file.split('/').pop()) + '</span>', String(w.n), codeLink(p, w.line, w.file)]; }), 'cc-usage-where') + (rest ? '<p class="cc-il-line">' + dim('In ' + plural(rest, 'more file', 'more files')) + '</p>' : '')];
        var html = tableOf(['Used for', 'Code'], list.map(function (w) { return [esc(w.says || 'Line ' + w.line) + (w.n ? ' <span class="pg-dim">×' + w.n + '</span>' : ''), codeLink(p, w.line)]; }), 'cc-usage-where');
        return ['Where in ' + p.name, html + (list.length > 10 ? '<div class="cc-usage-more">' + pillsMore(list.length - 10, 'data-where-more') + '</div>' : '')];
      });
    };
    // What each product changes in a component, a table a product: each style it sets, from the system's value to its own,
    // and that line. A style the system does not set says so, and so does an element the product put there itself.
    // Each place of something a product made, the first ten, and the rest behind N more: named by its file where the
    // product is many, else by what the code around it says.
    var tenOf = function (head, rows) { return tableOf(head, rows, 'cc-usage-where') + (rows.length > 10 ? '<div class="cc-usage-more">' + pillsMore(rows.length - 10, 'data-where-more') + '</div>' : ''); };
    var placesHTML = function (p, l) { return tenOf([p.byFiles ? 'File' : 'Used for', 'Code'], l.map(function (w) { return [w.file ? '<span title="' + esc(w.file) + '">' + esc(w.file.split('/').pop()) + '</span>' : esc(w.says || 'Line ' + w.line), codeLink(p, w.line, w.file)]; })); };
    var chip = function (v) { return '<span class="cc-il-codes">' + code(v) + '</span>'; };
    var value = function (v) { var m = /^var\((--[\w-]+)\)$/.exec(v); return m && window.CC_TK && window.CC_TK.has(m[1]) ? tokenLink(m[1]) : chip(v); };
    var fromTo = function (d) { return [chip(d.property) + (d.part ? ' ' + dim('on ' + d.part) : ''), '<span class="cc-usage-fromto">' + (!('from' in d) ? dim('Added by the product') : d.from == null ? dim('Not set') : value(d.from)) + '<span role="img" aria-label="to">→</span>' + value(d.to) + '</span>']; };
    var changeCards = function (g) {
      return g.by.map(function (x) {
        var says = function (w) { return esc(w.kind === 'detach' ? 'Detached' : w.kind === 'copy' ? 'Copied: ' + w.what.join(', ') : 'Wrapped: ' + w.what.join(', ')); };
        var at = function (w) { return w.line == null ? esc(w.screen || '') : x.p.code && x.p.code.url && x.p.code.url.split('/').pop() === w.file ? codeLink(x.p, w.line) : esc(w.file + ', line ' + w.line); };
        // Those that change a value of the system's come first, then what it does not set, then the product's own elements.
        var rank = function (d) { return !('from' in d) ? 2 : d.from == null ? 1 : 0; };
        var rows = x.list.flatMap(function (w) { return (w.set || []).map(function (d) { return { d: d, w: w }; }); }).sort(function (a, b) { return rank(a.d) - rank(b.d); }).map(function (y) { return fromTo(y.d).concat(at(y.w)); })
          .concat(x.list.filter(function (w) { return !w.set; }).map(function (w) { return [says(w), '-', at(w)]; }));
        return ['Changed by ' + x.p.name, tableOf(['Style', 'From → to', 'Code'], rows, 'cc-usage-where')
          + (rows.length > 10 ? '<div class="cc-usage-more">' + pillsMore(rows.length - 10, 'data-where-more') + '</div>' : '')];
      });
    };
    var wherePanel = function (title, crumb, cards, from) {
      listPanel(title, [crumb], cards.filter(function (c) { return c[1]; }), from);
      var m = document.getElementById('cc-usage-panel'); if (!m) return;
      Array.prototype.forEach.call(m.querySelectorAll('[data-where-more]'), function (b) {
        var rows = Array.prototype.slice.call(b.closest('.cc-usage-more').previousElementSibling.querySelectorAll('tbody tr')).slice(10);
        rows.forEach(function (tr) { tr.hidden = true; });
        b.addEventListener('click', function () { rows.forEach(function (tr) { tr.hidden = false; }); b.closest('.cc-usage-more').hidden = true; });
      });
    };
    // A component's version, as its own page says it: the release its last change shipped in. In a product it is the last
    // one its release of the system holds, so two products on different releases can have two versions of it.
    var compVersion = function (name, p) {
      var c = COMPONENTS.find(function (x) { return x.name === name; }), log = (c && c.changelog) || [];
      if (p && !/\d/.test(p.uses || '')) return '';
      return log.reduce(function (best, r) { return r.release && !(p && versionAfter(r.release, p.uses)) && (!best || versionAfter(r.release, best)) ? r.release : best; }, '');
    };
    var versionChip = function (v) { return releaseTag(v) || dim('-'); };
    // The products that use it on an older version than its newest.
    var behindOn = function (name, ps) {
      var v = compVersion(name); return ps.filter(function (p) { var at = compVersion(name, p); return (p.places || {})[name] && at && v && versionAfter(v, at); });
    };
    var copiesIn = function (name, ps) { return copiedBy(name).filter(function (p) { return inView(p) && ps.indexOf(p) < 0; }); };
    var copiesHTML = function (name) {
      var also = copiesIn(name, chosen().filter(function (p) { return (p.places || {})[name]; }));
      return also.length ? '<p class="cc-il-line">' + also.map(function (p) { return prodLink(p.name); }).join(' ') + ' ' + dim('A copy of it, not counted') + '</p>' : '';
    };
    var usedBy = function (field, name) {
      var ps = chosen().filter(function (p) { return p[field] && p[field][name]; });
      // The table alone: a sentence adding it up only said it twice (the owner's, 24 December 2026).
      var comp = field === 'places', also = comp ? copiesIn(name, ps) : [];
      // A product with a copy of it is named under the table: nobody counted how many times the copy is used.
      if (!ps.length && (also.length || missing(field))) return also.length ? '' : '<p class="cc-il-line">Not counted</p>';
      return ps.length ? tableOf(['Product'].concat(comp ? 'Version' : [], 'Times used'), ps.slice().sort(function (a, b) { return b[field][name] - a[field][name]; }).map(function (p) { return [prodLink(p.name)].concat(comp ? '<span class="cc-usage-hand">' + versionChip(compVersion(name, p)) + '</span>' + (behindOn(name, [p]).length ? under(compVersion(name) + ' is out') : '') : [], String(p[field][name])); })) : '<p class="cc-il-line">Used by nobody</p>';
    };
    // A component's row: how much each product uses it, where, what goes around it, and its own page.
    // What to use in place of a component the system is retiring, and what says so.
    var retiredHTML = function (name) {
      var r = retiredOf(name), to = r && r.instead && r.instead !== name ? String(r.instead) : ''; if (!r) return '';
      return '<p class="cc-il-line">' + (to ? 'Use ' + (COMPONENTS.some(function (c) { return c.name === to; }) ? compLink(to) : code(to)) + ' instead' : 'Nothing is named to use instead yet') + '</p>' + (r.from ? '<p class="cc-il-line">' + dim('Retired, as ' + r.from + ' says') + '</p>' : '');
    };
    var useOf = function (name, from) {
      var g = changedBy(name), own = chosen().flatMap(function (p) { return (p.own || []).filter(function (o) { return o.comp === name; }).map(function (o) { return [prodLink(p.name), o.classes.map(function (c) { return code('.' + c); }).join(' ')]; }); });
      wherePanel(name, 'Components', [['Component', '<p class="cc-il-line">' + compLink(name) + '</p>'], ['Deprecated', retiredHTML(name)], ['Used by', usedBy('places', name) + copiesHTML(name)], ['Options', optionsHTML(name)]]
        .concat(whereCards(name, 'where'))
        .concat(g ? changeCards(g) : [])
        .concat([['Rebuilt by', tableOf(['Product', 'Its classes'], own)]])
        .concat(chosen().flatMap(function (p) { return (p.own || []).filter(function (o) { return o.comp === name && o.places; }).map(function (o) { return ['Its own in ' + p.name, placesHTML(p, o.places)]; }); })), from);
    };
    // A token no product types itself is used by the components that carry it, each a link, as its row says.
    var tokenUse = function (name, from) {
      var c = through(name), typed = usedBySome('tokens', name);
      var by = typed || !tokenUsed(name) ? usedBy('tokens', name) : c.length ? tableOf(['Inside', 'Times used'], c.map(function (n) { return [compLink(n), String(chosen().reduce(function (a, p) { return a + ((p.places || {})[n] || 0); }, 0))]; })) : '<p class="cc-il-line">Inside components</p>';
      wherePanel(name, 'Tokens', [['Token', '<p class="cc-il-line">' + tokenLink(name) + '</p>'], ['Used by', by]].concat(whereCards(name, 'tokenWhere'))
        .concat(((tokenChangedBy(name) || {}).by || []).map(function (x) { return ['Changed by ' + x.p.name, tableOf(['From → to', 'Code'], x.list.map(function (w) { return ['<span class="cc-usage-fromto">' + (w.from ? value(w.from) : dim('Not set')) + '<span role="img" aria-label="to">→</span>' + (w.to ? value(w.to) : dim('Set by script')) + '</span>', codeLink(x.p, w.line, w.file)]; }), 'cc-usage-where')]; }))
        .concat([['Typed by hand instead', tenOf(['Product', 'Value', 'Code'], hardRows(chosen()).filter(function (r) { return r[4] === code(name); }).map(function (r) { return [r[0], r[2], r[1]]; }))]]), from);
    };
    // What the products make without the system: the pieces they draw themselves, a name a product, and the layers detached
    // from their component in Figma (null: the screens were not read for them, so nothing is said of it).
    var detachesOf = function (p) { return ((NOW && NOW.detaches) || []).filter(function (d) { return d.product === p.key; }); };
    var piecesNow = function () { return chosen().flatMap(function (p) { return (p.outside || []).map(function (o) { return { p: p, name: '.' + o.name, places: o.places }; }); }); };
    var detachedNow = function () { return chosen().flatMap(function (p) { return detachesOf(p).map(function (d) { return { p: p, d: d }; }); }); };
    var timesOf = function (name) { return chosen().reduce(function (a, p) { return a + ((p.places || {})[name] || 0); }, 0); };
    // Rarely used: once or twice in all the products chosen.
    var isRare = function (name) { var v = timesOf(name); return v > 0 && v < 3; };
    var rareNow = function () { return COMPONENTS.filter(function (c) { return isRare(c.name); }); };
    // A token is rarely used when the products type it once or twice and no component they use brings it with it.
    var isRareToken = function (t) { var v = chosen().reduce(function (a, p) { return a + ((p.tokens || {})[t] || 0); }, 0); return v > 0 && v < 3 && carriers(t) !== true && !through(t).length; };
    var rareTokens = function () { return ((NOW && NOW.tokens) || []).filter(isRareToken); };
    // The last day a component nobody uses now was used, by the products chosen; '' when it never was.
    var lastUsed = function (name) {
      var i = OVER ? OVER.names.components.indexOf(name) : -1, best = ''; if (i < 0) return '';
      OVER.products.filter(inView).forEach(function (p) { (p.usedComponents || []).forEach(function (x, k) { var next = p.usedComponents[k + 1]; if (x[1].indexOf(i) < 0 || !next) return; var d = OVER.days[next[0] - 1]; if (d > best) best = d; }); });
      return best;
    };
    // A component's options and how the products set each: written in their code, left out, or decided as the page runs,
    // which nobody can read from the code. One nobody sets anywhere says so.
    var optionsHTML = function (name) {
      var by = {}, order = [];
      chosen().forEach(function (p) { ((p.options || {})[name] || []).forEach(function (o) { var x = by[o.option]; if (!x) { x = by[o.option] = { on: 0, off: 0, unread: 0 }; order.push(o.option); } x.on += o.on; x.off += o.off; x.unread += o.unread; }); });
      return tableOf(['Option', 'Set by the products'], order.map(function (k) {
        var x = by[k], all = x.on + x.off + x.unread;
        return [esc(k), !x.on && !x.unread ? statusPill({ kind: 'deprecated', status: 'Never set' }) : '<span class="cc-usage-split"><span class="cc-usage-bar-track" aria-hidden="true">' + [['on', x.on], ['off', x.off], ['unread', x.unread]].map(function (v) { return v[1] ? '<i class="cc-usage-seg is-' + v[0] + '" style="width:' + (v[1] / all * 100).toFixed(2) + '%"></i>' : ''; }).join('') + '</span>' + dim([[x.on, 'set'], [x.off, 'not set'], [x.unread, 'decided as it runs']].filter(function (v) { return v[0]; }).map(function (v) { return v[0] + ' ' + v[1]; }).join(' · ')) + '</span>'];
      }));
    };
    // A piece a product made, or a component detached in Figma: whose it is and where.
    var pieceOf = function (name, from) {
      // Two of a product's files can each have a class of the same name: one row and one list, holding both.
      var l = []; piecesNow().filter(function (x) { return x.name === name; }).forEach(function (x) { var had = l.find(function (y) { return y.p === x.p; }); if (had) had.places = had.places.concat(x.places); else l.push({ p: x.p, places: x.places }); });
      wherePanel(name, 'Custom', [['What it is', '<p class="cc-il-line">Drawn by the product itself, under a name the system does not have.</p>'], ['Used by', tableOf(['Product', 'Times used'], l.map(function (x) { return [prodLink(x.p.name), String(x.places.length)]; }))]]
        .concat(l.map(function (x) { return ['Where in ' + x.p.name, placesHTML(x.p, x.places)]; })), from);
    };
    var detachOf = function (name, from) {
      var l = detachedNow().filter(function (x) { return x.d.name === name; });
      wherePanel(name, 'Detached', [['Component', '<p class="cc-il-line">' + (COMPONENTS.some(function (c) { return c.name === name; }) ? compLink(name) : esc(name) + ' ' + dim(l[0] && l[0].d.library ? 'from another library' : 'not one of the system\'s')) + '</p>'],
        ['Where in Figma', tableOf(['Product', 'Layer', 'Figma'], l.map(function (x) { return [prodLink(x.p.name), esc(x.d.at || x.d.screen), x.d.href ? sysButton('a', 'See in Figma', ' href="' + esc(x.d.href) + '" target="_blank" rel="noopener"', 'cc-btn--s cc-btn--table') : dim('-')]; }), 'cc-usage-where')]], from);
    };
    // The title row: Export (the shared download menu, as the Tokens and Icons pages have it); About is the page's own.
    var fileBase = String(DATA.title || 'design-system').replace(/[^\w-]+/g, '-').toLowerCase();
    var csv = function (rows) { return rows.map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\n') + '\n'; };
    var acts = document.createElement('div'); acts.className = 'cc-section-actions';
    acts.appendChild(menuButton({ id: 'cc-usage-files', aria: 'Export the usage', lead: DOWNLOAD_SVG, cls: 'cc-usage-dl', menuCls: 'cc-tk-menu',
      items: (OVER ? [{ key: 'day', label: 'Day by day', sub: 'CSV' }] : []).concat([{ key: 'product', label: 'Products', sub: 'CSV' }, { key: 'component', label: 'Components', sub: 'CSV' }], TOK ? [{ key: 'token', label: 'Tokens', sub: 'CSV' }, { key: 'outside', label: 'Outside', sub: 'CSV' }] : []),
      onChoose: function (k) { saveFile(fileBase + '-usage-' + (k === 'outside' ? k : k + 's') + (OVER ? '-' + S.r.from + '-to-' + S.r.to : '') + '.csv', 'text/csv', csv(EXPORTS[k]())); } }));
    // Each file is the time range chosen, said under its name in the menu.
    var sayRange = function () { if (OVER) Array.prototype.forEach.call(acts.querySelectorAll('.cc-menu-text > .pg-par-val'), function (x) { x.textContent = rangeWord(S.r) + ', CSV'; }); };
    (sec.querySelector(':scope > h2') || sec).appendChild(acts);
    // The filters line under the title, as every page has it (the owner's, 12 December 2026): the product and how far
    // back, each a chip with its list; Clear filters puts both back.
    var bar = document.createElement('div'); bar.className = 'cc-todo-head'; bar.innerHTML = '<p class="pg-par-sum cc-todo-sum cc-usage-filters"></p>';
    (sec.querySelector(':scope > h2') || sec).insertAdjacentElement('afterend', bar);
    var body = document.createElement('div'); body.className = 'cc-usage-body'; sec.appendChild(body);
    var chipHTML = function (key, label, word, on, opts, top) {   // top: what stands over the list, in the same menu
      var id = 'cc-usage-f-' + key, now = on && opts.find(function (o) { return o[2]; });   // what is picked says how many it is
      return '<span class="cc-chip-dd"><button type="button" class="cc-chip cc-chip--menu" data-uf="' + key + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="cc-chip-label">' + esc(label) + '</span><span class="cc-chip-word">' + esc(word) + '</span><span class="cc-chip-n">' + (now && now[3] != null ? countHTML(now[3]) : '') + '</span>' + FILTER_MARK + '</button>'
        + '<span class="cc-select-list" id="' + id + '" role="' + (top ? 'group' : 'listbox') + '" aria-label="' + esc(label) + '" tabindex="-1" hidden>' + (top ? top + '<span class="cc-dd-found" role="listbox" aria-label="' + esc(label) + '">' : '') + opts.map(function (o, i) { return '<span class="cc-dd-option" role="option" id="' + id + '-' + i + '" data-uo="' + key + '" data-v="' + esc(o[0]) + '" aria-selected="' + (o[2] ? 'true' : 'false') + '"><span>' + esc(o[1]) + '</span>' + (o[3] == null ? '' : countHTML(o[3])) + '</span>'; }).join('') + (top ? '</span>' : '') + '</span></span>';
    };
    // One filter, named for the kind it is about, says which kind and which of them, and the cards, the chart and the table all follow it (the owner's, 25
    // December 2026). The kind is a switch at the top of its menu, and the list under it offers what that kind can be, each
    // status once: everything offers every status, and one only a component can
    // have leaves the tokens out. A value typed by hand is a token not used, so it is one of the tokens'.
    var WORDS = { all: 'All', used: 'Used', same: 'Unchanged', changed: 'Changed', not: 'Unused', own: 'Rebuilt', deprecated: 'Deprecated', rare: 'Rarely used', outside: 'Custom', detached: 'Detached', hard: 'Hardcoded' };
    var KINDS = { all: 'Both', components: 'Components', tokens: 'Tokens' };
    var STATES = { components: ['all', 'used', 'same', 'changed', 'not', 'own', 'deprecated', 'rare', 'outside', 'detached'], tokens: ['all', 'used', 'same', 'changed', 'not', 'rare', 'hard'] };
    var statesOf = function (k) { return Object.keys(WORDS).filter(function (w) { return (k !== 'tokens' && STATES.components.indexOf(w) >= 0) || (k !== 'components' && TOK && STATES.tokens.indexOf(w) >= 0 && (w !== 'hard' || has('hardcoded'))); }); };
    // What the filters leave, in words: the filter's own name (Tokens: Unused) and the table's heading.
    var kindsSaid = function () { return ['components', 'tokens'].filter(stateOf).map(function (k) { return KINDS[k]; }).join(' and ').replace(' T', ' t') || KINDS[S.k]; };
    var filtered = function () { return S.k !== 'all' || S.s !== 'all'; };
    // The status asked of a kind, or nothing when the filters leave that kind out, or no product chosen was read for it.
    var stateOf = function (kind) { return (kind !== 'tokens' || has('tokens')) && (S.k === 'all' || S.k === kind) && STATES[kind].indexOf(S.s) >= 0 ? S.s : ''; };
    // Whether a line, or a card's squares, is among what is picked.
    var picked = function (k) {
      var c = stateOf('components'), t = stateOf('tokens'), on = function (v, w) { return v === 'all' || v === w; };
      return { components: on(c, 'used'), 'components-not': on(c, 'not'), 'components-same': c === 'same', 'components-changed': c === 'changed', 'components-own': c === 'own', 'components-deprecated': c === 'deprecated', tokens: on(t, 'used'), 'tokens-not': on(t, 'not'), 'tokens-same': t === 'same', 'tokens-changed': t === 'changed', hardcoded: on(t, 'hard') }[k];
    };
    // A status the new kind does not have goes back to All.
    var pick = function (key, v) {
      S[key] = v;
      if (statesOf(S.k).indexOf(S.s) < 0) S.s = 'all';
      setHashQuery({ show: S.k === 'all' ? null : S.k, status: S.s === 'all' ? null : S.s });
    };
    if (KINDS[q.get('show')] && TOK) S.k = q.get('show');
    if (statesOf(S.k).indexOf(q.get('status')) >= 0) S.s = q.get('status');
    var brandSaid = function () { return (BRANDS_IN.filter(function (o) { return o.key === S.b; })[0] || {}).label || ''; };
    var pickProduct = function (n) {
      var p = PRODS.find(function (x) { return x.key === S.p; }), row = bar.querySelector('.cc-chips'), at = row ? row.scrollLeft : 0;
      var has = { components: { all: n.c.used.length + n.c.not.length + piecesNow().length, used: n.c.used.length, same: n.c.used.length - n.c.changed.length, not: n.c.not.length, changed: n.c.changed.length, own: n.c.own.length, deprecated: n.c.deprecated.length, rare: rareNow().length, outside: piecesNow().length, detached: detachedNow().length }, tokens: { all: n.t.used.length + n.t.not.length, used: n.t.used.length, same: n.t.used.length - n.t.changed.length, not: n.t.not.length, changed: n.t.changed.length, rare: rareTokens().length, hard: n.hard.length } };
      var countOf = function (k, w) { return (k === 'tokens' ? 0 : has.components[w] || 0) + (k === 'components' ? 0 : has.tokens[w] || 0); };
      bar.firstChild.innerHTML = '<span class="cc-chips" role="group" aria-label="Filter">'
        + (OVER ? '<span class="cc-chip-dd cc-usage-range-dd"><button type="button" class="cc-chip cc-chip--menu" data-uf="range" aria-haspopup="dialog" aria-expanded="false" aria-controls="cc-usage-range" aria-pressed="' + (S.r.key === ALL ? 'false' : 'true') + '"><span class="cc-chip-label">Date</span><span class="cc-chip-word">' + esc(rangeWord(S.r)) + '</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>'
          + '<div class="cc-select-list cc-usage-range" id="cc-usage-range" role="dialog" aria-label="Date" hidden></div></span>' : '')
        + (BRANDS_IN.length ? chipHTML('brand', 'Brand', S.b ? brandSaid() : 'All', !!S.b, [['', 'All', !S.b, PRODS.length]].concat(BRANDS_IN.map(function (o) { return [o.key, o.label, o.key === S.b, o.n]; }))) : '')
        + (PRODS.length > 1 ? chipHTML('product', 'Product', p ? p.name : 'All', !!p, [['', 'All', !p]].concat(PRODS.filter(brandIn).map(function (x) { return [x.key, x.name, x.key === S.p]; }))) : '')
        + (PRODS.length ? chipHTML('status', kindsSaid(), WORDS[S.s], filtered(), statesOf(S.k).filter(function (w) { return ['all', 'used', 'not', S.s].indexOf(w) >= 0 || countOf(S.k, w); }).map(function (w) { return [w, WORDS[w], S.s === w, countOf(S.k, w)]; }),
          !TOK ? '' : '<span class="cc-usage-kinds">' + segHTML(Object.keys(KINDS).map(function (k) { return { v: k, label: KINDS[k], nav: { components: 'component', tokens: 'tokens' }[k] }; }), 'Components or tokens') + '</span>') : '')
        + '</span><button type="button" class="cc-mx-clear" data-uf-clear' + (S.p || S.b || filtered() || S.r.key !== ALL ? '' : ' hidden') + '>Clear filters</button>';
      Array.prototype.forEach.call(bar.querySelectorAll('.cc-usage-kinds [data-v]'), function (b) { segSelect(b, b.getAttribute('data-v') === S.k); });
      if (at) requestAnimationFrame(function () { bar.querySelector('.cc-chips').scrollLeft = at; });   // drawn again where it was scrolled to, once its dividers are in
    };
    // The kind changes with the menu kept open, its list now that kind's: by a click on the switch, or by the left and
    // right keys while in the list.
    var pickKind = function (k) {
      if (!KINDS[k] || k === S.k || !TOK) return;
      mxMenu(bar.querySelector('[data-uf="status"]'), false);
      pick('k', k); S.all = false; draw();
      mxMenu(bar.querySelector('[data-uf="status"]'), true);
    };
    bar.addEventListener('keydown', function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], ks = Object.keys(KINDS);
      if (step && e.target.closest('#cc-usage-f-status')) { e.preventDefault(); pickKind(ks[ks.indexOf(S.k) + step]); }
    });
    bar.addEventListener('click', function (e) {
      var kd = e.target.closest('.cc-usage-kinds'); if (kd) { var kv = e.target.closest('[data-v]'); if (kv) pickKind(kv.getAttribute('data-v')); return; }
      var m = e.target.closest('.cc-chip--menu'); if (m) { if (m.getAttribute('data-uf') === 'range') calOpen(m.getAttribute('aria-expanded') !== 'true'); else mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      if (e.target.closest('.cc-usage-range')) return;
      if (e.target.closest('[data-uf-clear]')) { S.p = S.b = ''; S.k = S.s = 'all'; setHashQuery({ in: null, product: null, show: null, status: null }); setRange(presetRange(ALL)); return; }
      var o = e.target.closest('[data-uo]'); if (!o) return;
      var v = o.getAttribute('data-v');
      var k = o.getAttribute('data-uo');
      if (k === 'product') { S.p = v; setHashQuery({ product: v || null }); }
      if (k === 'brand') { S.b = v; if (S.p && !chosen().length) S.p = ''; setHashQuery({ in: v || null, product: S.p || null }); }   // a product of another brand lets go
      if (k === 'status') pick('s', v);
      S.all = false;
      draw();
      var back = bar.querySelector('[data-uf="' + o.getAttribute('data-uo') + '"]'); if (back) back.focus({ preventScroll: true });
    });
    // The range's picker: the ranges on the left, two months on the right. A click on a day starts the range, a second
    // ends it, Apply keeps it. Days before counting began, or after today, are not offered.
    var setRange = function (r) {
      S.r = r;
      setHashQuery(r.key ? { range: r.key === ALL ? null : r.key, from: null, to: null } : { range: null, from: r.from, to: r.to });
      draw();
    };
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var CHEV = function (d) { return '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + (d < 0 ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5') + '"/></svg>'; };
    var C = null;   // the picker while open: { from, to, view (the first month shown, YYYY-MM), focus (a day) }
    var monthAdd = function (ym, k) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + k; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); };
    var monthHTML = function (ym) {
      var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1, first = new Date(Date.UTC(y, m, 1)), lead = (first.getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      var end = C.to, out = '';
      for (var i = 0; i < lead; i++) out += '<span role="gridcell" class="cc-cal-pad"></span>';
      for (var d = 1; d <= n; d++) {
        var day = ym + '-' + String(d).padStart(2, '0'), off = !okDay(day), sel = day === C.from || day === C.to, inside = C.from && end && day > C.from && day < end;
        out += '<span role="gridcell" class="cc-cal-day' + (inside ? ' is-in' : '') + (day === LAST ? ' is-today' : '') + '" data-day="' + day + '" tabindex="' + (day === C.focus ? '0' : '-1') + '" aria-selected="' + sel + '"' + (off ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(d + ' ' + MONTHS[m] + ' ' + y) + '">' + d + '</span>';
      }
      var rows = [], cells = out.match(/<span role="gridcell"[^>]*>[^<]*<\/span>/g);
      for (var r = 0; r < cells.length; r += 7) rows.push('<div role="row" class="cc-cal-row">' + cells.slice(r, r + 7).join('') + '</div>');
      return '<div class="cc-cal-month"><p class="cc-cal-title" id="cc-cal-' + ym + '">' + MONTHS[m] + ' ' + y + '</p><div role="grid" class="cc-cal-grid" aria-labelledby="cc-cal-' + ym + '"><div role="row" class="cc-cal-row">'
        + ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(function (w) { return '<span role="columnheader" class="cc-cal-wd">' + w + '</span>'; }).join('') + '</div>' + rows.join('') + '</div></div>';
    };
    var calPaint = function () {
      var box = bar.querySelector('#cc-usage-range'); if (!box) return;
      var minM = FIRST.slice(0, 7), maxM = monthAdd(LAST.slice(0, 7), -1);
      box.innerHTML = '<div class="cc-cal-presets" role="listbox" aria-label="Ranges">' + PRESETS.map(function (p) { return '<span class="cc-dd-option" role="option" tabindex="-1" data-preset="' + p[0] + '" aria-selected="' + (C.key === p[0]) + '"><span>' + esc(p[1]) + '</span></span>'; }).join('') + '</div>'
        + '<div class="cc-cal-side"><div class="cc-cal-nav">' + sysButton('button', '', ' data-cal-move="-1" aria-label="Earlier months"' + (C.view <= minM ? ' disabled' : ''), null, null, CHEV(-1)) + sysButton('button', '', ' data-cal-move="1" aria-label="Later months"' + (C.view >= maxM ? ' disabled' : ''), null, null, CHEV(1)) + '</div>'
        + '<div class="cc-cal-months">' + monthHTML(C.view) + monthHTML(monthAdd(C.view, 1)) + '</div>' + (WEEKLY ? '<p class="cc-under cc-cal-note">Large products are counted once a week, on Sundays</p>' : '')
        + '<div class="cc-cal-foot"><p class="cc-usage-say">' + (C.from ? esc(usageDay(C.from) + ' – ' + (C.to ? usageDay(C.to) : '…')) : 'Pick the first day, then the last') + '</p>'
        + sysButton('button', 'Cancel', ' data-cal-cancel') + sysButton('button', 'Apply', ' data-cal-apply data-tone="primary"' + (C.from && C.to ? '' : ' disabled')) + '</div></div>';
      Array.prototype.forEach.call(box.querySelectorAll('.cc-cal-nav > *'), function (b) { b.classList.add('cc-icon-only'); });
    };
    var calOutside = function (e) { var dd = bar.querySelector('.cc-usage-range-dd'); if (dd && !dd.contains(e.target)) calOpen(false); };
    var calOpen = function (open, back) {
      var btn = bar.querySelector('[data-uf="range"]'), box = bar.querySelector('#cc-usage-range'); if (!btn || !box) return;
      if (open) {
        Array.prototype.forEach.call(document.querySelectorAll('.cc-chip--menu[aria-expanded="true"]'), function (b) { if (b !== btn) mxMenu(b, false); });
        C = { key: S.r.key, from: S.r.from, to: S.r.to, view: S.r.from.slice(0, 7) < monthAdd(S.r.to.slice(0, 7), -1) ? monthAdd(S.r.to.slice(0, 7), -1) : S.r.from.slice(0, 7), focus: S.r.to };
        calPaint(); box.hidden = false; btn.setAttribute('aria-expanded', 'true');
        var f = box.querySelector('.cc-cal-day[tabindex="0"]'); if (f) f.focus({ preventScroll: true });
        document.addEventListener('mousedown', calOutside, true);
      } else {
        box.hidden = true; btn.setAttribute('aria-expanded', 'false'); C = null;
        document.removeEventListener('mousedown', calOutside, true);
        if (back) btn.focus();
      }
    };
    var calPick = function (day) {
      if (!okDay(day)) return;
      if (!C.from || C.to || day <= C.from) { C.from = day; C.to = null; } else C.to = day;
      C.key = ''; C.focus = day; calPaint();
      var f = bar.querySelector('.cc-cal-day[data-day="' + day + '"]'); if (f) f.focus({ preventScroll: true });
    };
    bar.addEventListener('click', function (e) {
      if (!C) return;
      var pr = e.target.closest('[data-preset]'); if (pr) { calOpen(false, true); setRange(presetRange(pr.getAttribute('data-preset'))); return; }
      var mv = e.target.closest('[data-cal-move]'); if (mv) { var by = mv.getAttribute('data-cal-move'); C.view = monthAdd(C.view, +by); calPaint(); var again = bar.querySelector('[data-cal-move="' + by + '"]:not([disabled])') || bar.querySelector('[data-cal-move]:not([disabled])'); if (again) again.focus({ preventScroll: true }); return; }
      if (e.target.closest('[data-cal-cancel]')) { calOpen(false, true); return; }
      if (e.target.closest('[data-cal-apply]')) { var r = { key: '', from: C.from, to: C.to }; calOpen(false, true); setRange(r); return; }
      var d = e.target.closest('.cc-cal-day'); if (d) calPick(d.getAttribute('data-day'));
    });
    // Under the pointer the days up to it are marked where they are, never drawn again: a day replaced between the press
    // and the release never got its click, so the last day could not be picked.
    bar.addEventListener('mouseover', function (e) {
      var d = C && !C.to && C.from && e.target.closest('.cc-cal-day'), to = d && d.getAttribute('data-day'); if (!to || !okDay(to)) return;
      Array.prototype.forEach.call(bar.querySelectorAll('.cc-cal-day'), function (x) { var k = x.getAttribute('data-day'); x.classList.toggle('is-in', k > C.from && k < to); });
    });
    // The keys a calendar takes: arrows by a day or a week, Home and End to the week's ends, Page Up and Down by a month,
    // Enter or Space to pick; Escape closes.
    bar.addEventListener('keydown', function (e) {
      if (!C) return;
      if (e.key === 'Escape') { e.preventDefault(); calOpen(false, true); return; }
      var cell = e.target.closest && e.target.closest('.cc-cal-day'), pr = e.target.closest && e.target.closest('[data-preset]');
      if (pr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pr.click(); return; }
      if (pr && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); var ps = Array.prototype.slice.call(bar.querySelectorAll('[data-preset]')), i = ps.indexOf(pr) + (e.key === 'ArrowDown' ? 1 : -1); if (ps[i]) ps[i].focus(); return; }
      if (!cell) return;
      var day = cell.getAttribute('data-day'), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); calPick(day); return; }
      var next = null;
      if (step) next = iso(ms(day) + step * DAY);
      else if (e.key === 'Home') next = iso(ms(day) - ((new Date(ms(day)).getUTCDay() + 6) % 7) * DAY);
      else if (e.key === 'End') next = iso(ms(day) + (6 - (new Date(ms(day)).getUTCDay() + 6) % 7) * DAY);
      else if (e.key === 'PageUp' || e.key === 'PageDown') { var ym = monthAdd(day.slice(0, 7), e.key === 'PageUp' ? -1 : 1); next = ym + day.slice(7); if (!/^\d{4}-\d{2}-\d{2}$/.test(next) || isNaN(ms(next)) || iso(ms(next)) !== next) next = iso(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)); }
      if (!next) return;
      e.preventDefault();
      if (next < FIRST) next = FIRST; if (next > LAST) next = LAST;
      C.focus = next;
      if (next.slice(0, 7) < C.view) C.view = next.slice(0, 7); else if (next.slice(0, 7) > monthAdd(C.view, 1)) C.view = monthAdd(next.slice(0, 7), -1);
      calPaint(); var f = bar.querySelector('.cc-cal-day[data-day="' + next + '"]'); if (f) f.focus({ preventScroll: true });
    });
    // 1. Three cards, each its count and the count drawn: a square for each component, token or value (each standing for
    // several once there are too many to see).
    var NORM = function (t) { return String(t).toLowerCase().replace(/[^a-z0-9]/g, ''); }, carried = null;
    // A product using a component uses the tokens inside it, so a token is used when a product types it or uses a
    // component that carries it. Read from the components' code (tokenUses) and from Figma (tokenUsesFigma, usedTokens),
    // whose names are written another way. One Figma says is used without saying where counts as used (true).
    var carriers = function (t) {
      if (!carried) { carried = { figma: {}, some: {}, by: {} }; Object.keys(DATA.tokenUsesFigma || {}).forEach(function (n) { carried.figma[NORM(n)] = DATA.tokenUsesFigma[n]; }); (DATA.usedTokens || []).forEach(function (n) { carried.some[NORM(n)] = 1; }); }
      if (carried.by[t]) return carried.by[t];
      var u = (DATA.tokenUses || {})[t] || {}, keys = [NORM(t), NORM(t.replace(/-color$/, ''))], names = {};
      (u.direct || []).forEach(function (n) { names[n] = 1; }); (u.via || []).forEach(function (x) { names[x.name || x] = 1; });
      keys.forEach(function (k) { (carried.figma[k] || []).forEach(function (n) { names[n] = 1; }); });
      var out = Object.keys(names).sort();
      return (carried.by[t] = out.length ? out : keys.some(function (k) { return carried.some[k]; }) || []);
    };
    // The components a product chosen uses that bring this token with them.
    var through = function (t) { var c = carriers(t); return c === true ? [] : c.filter(function (n) { return usedBySome('places', n); }); };
    var tokenUsed = function (t) { return usedBySome('tokens', t) || carriers(t) === true || through(t).length > 0; };
    var tokenDays = function (keys, r, over) {
      var at = {}, brings = { always: [], of: {} }; OVER.names.components.forEach(function (n, i) { at[n] = i; });
      NOW.tokens.forEach(function (t, k) { var c = carriers(t); if (c === true) brings.always.push(k); else c.forEach(function (n) { if (n in at) (brings.of[at[n]] = brings.of[at[n]] || []).push(k); }); });
      return usedSeries(over || OVER, keys, 'usedTokens', r, brings);
    };
    var usedBySome = function (field, n) { return chosen().some(function (p) { return (p[field] || {})[n] || (field === 'places' && (p.uncounted || []).indexOf(n) >= 0); }); };
    var counts = function () {
      var comps = COMPONENTS.map(function (c) { return c.name; }), toks = (NOW && NOW.tokens) || [];
      var c = { used: [], not: [], changed: comps.filter(function (n) { return changedBy(n); }), own: comps.filter(function (n) { return ownOf(n).length; }), deprecated: comps.filter(function (n) { return retiredOf(n) && usedBySome('places', n); }) }, t = { used: [], not: [] };
      comps.forEach(function (n) { (usedBySome('places', n) ? c.used : c.not).push(n); });
      toks.forEach(function (n) { (tokenUsed(n) ? t.used : t.not).push(n); }); t.changed = t.used.filter(function (n) { return tokenChangedBy(n); });
      return { c: c, t: t, hard: hardOf() };
    };
    // The products chosen that change a component instead of using it as it is, each with where and what. A product's own
    // version is a thing of its own (ownOf), never counted here. A product changes only a component it uses: a class of its
    // own that merely starts like one (.overlay-label) is not a change to it.
    var changedBy = function (name) {
      var g = gaRows().find(function (r) { return r.component === name; }); if (!g) return null;
      var by = chosen().filter(function (p) { return (p.places || {})[name]; }).map(function (p) { return { p: p, list: (g.by[p.key] || g.by[p.name] || []).filter(function (w) { return w.kind !== 'own'; }) }; }).filter(function (x) { return x.list.length; });
      return by.length ? { products: by.length, names: by.map(function (x) { return x.p.name; }), by: by } : null;
    };
    // The products chosen that give a token of the system another value, each with where, from what and to what.
    var tokenChangedBy = function (name) {
      var by = chosen().map(function (p) { return { p: p, list: (p.tokensChanged || {})[name] || [] }; }).filter(function (x) { return x.list.length; });
      return by.length ? { products: by.length, names: by.map(function (x) { return x.p.name; }), by: by } : null;
    };
    var hardOf = function () { return chosen().reduce(function (a, p) { return a.concat((p.hardcoded || []).map(function (h) { return { p: p, h: h }; })); }, []); };
    // One square stands for one thing everywhere on the page: in a card, before its number, in the chart's legend and in
    // its bubble. Green is used and grey is not, red is a value to fix.
    var mark = function (k) { return '<i class="cc-usage-mark is-' + k + '" aria-hidden="true"></i>'; };
    var count = function (v) { return '<span class="cc-count">' + v + '</span>'; };
    // parts: [[its colour, how many, what it says, in one word], ...]. Every other card's bar (boldBar): the number over it,
    // whole, each part as wide as its share, and under it its words, every part's count and word together. The number has no
    // colour of its own: a colour is one part, never the total (the owner's, 25 December 2026). A number with nothing to
    // split stands alone, as a bar of one part would only say it again; named: its part has a name to say, the one product chosen.
    var bar100 = function (parts, named) {
      var some = parts.filter(function (p) { return p[1]; });
      if ((parts.length < 2 && !named) || !some.length) return '';
      return boldBar(some.map(function (p) { return { cls: p[0], n: p[1] }; }))
        + '<p class="cc-bold-words">' + some.map(function (p) { return '<span>' + mark(p[0]) + esc(p[1] + ' ' + (p[0].indexOf('share-') === 0 ? p[2] : p[2].toLowerCase())) + '</span>'; }).join('') + '</p>';
    };
    // The products that use the most, each with how many times, and the rest together: one colour a product, in its card and
    // its line alike. field: places (components) or tokens.
    var sharesOf = function (field) {
      var per = PRODS.filter(function (p) { return brandIn(p) && p[field]; }).map(function (p) { return { p: p, v: usageSum(p[field]) }; }).sort(function (a, b) { return b.v - a.v; });
      var few = S.p ? per.filter(function (x) { return x.p.key === S.p; }) : per.slice(0, per.length > 5 ? 4 : 5), rest = S.p ? [] : per.slice(few.length);
      return { per: per, few: few, rest: rest, sum: usageSum(per.map(function (x) { return x.v; })) };
    };
    // Only what the filters pick: a card for each kind picked, holding what is picked (the owner's, 23 December 2026).
    var cards = function (n) {
      var box = document.createElement('div'); box.className = 'cc-usage-part';
      var all = OVER ? linesNow(null, PAST) : {};
      var since = function (s, fewer) { var f = s && s.find(function (x) { return x.v != null; }); if (!f) return ''; var d = s[s.length - 1].v - f.v; return d ? change(d, fewer) + ' since ' + esc(usageDay(f.d)) : 'No change since ' + esc(usageDay(f.d)); };
      // The Status page's own card, part for part and space for space (the owner's, 25 December 2026): the total, the bar,
      // its words, and at the foot, under the line, how it changed.
      var tile = function (label, v, word, line, under, more) {
        return '<div class="cc-health-tile cc-usage-card"><div class="cc-health-top"><p class="cc-health-label">' + esc(label) + '</p></div><div class="cc-health-count"><p class="cc-health-num"><span class="cc-usage-now">' + v + '</span><span class="cc-health-out">' + esc(word) + '</span></p></div>' + under
          + (line || more ? '<div class="cc-health-go"><p class="cc-health-done cc-usage-change"><span>' + line + '</span></p>' + (more || '') + '</div>' : '') + '</div>';
      };
      // Said under a number some of the products chosen are not in, and in the place of one none of them is.
      var partly = function (f, line) { var n = missing(f); return n ? (line ? line + '. ' : '') + esc(plural(n, 'product', 'products') + ' not counted') : line; };
      var none = function (label, why) { return tile(label, dim('-'), 'Not counted', '', '<p class="cc-il-line">' + dim(why) + '</p>'); };
      var card = function (label, k, v, word, fewer, f) { return tile(label, v, word, f ? partly(f, since(all[k], fewer)) : since(all[k], fewer), ''); };
      var kind = function (label, k, of) {
        var same = [k + '-same', of.used.length - of.changed.length, 'Unchanged'], changed = [k + '-changed', of.changed.length, 'Changed'], not = [k + '-not', of.not.length, 'Unused'], only = stateOf(k), field = k === 'tokens' ? 'tokens' : 'places';
        if (k === 'tokens' && !has(field)) return S.k === 'components' || STATES.tokens.indexOf(S.s) < 0 ? '' : none(label, 'No token was found in the code of the system, so none could be looked for');
        if (only && !has(field)) return none(label, 'The code of ' + (chosen().length > 1 ? 'these products' : 'this product') + ' could not be counted');
        if (only === 'all') return tile(label, of.used.length, 'used', partly(field, since(all[k])), bar100([same, changed, not]));
        if (only === 'used') return tile(label, of.used.length, 'used', partly(field, since(all[k])), bar100([same, changed]));
        if (only === 'same') return card(label, same[0], same[1], 'unchanged');
        if (only === 'changed') return card(label, changed[0], changed[1], 'changed', true);
        if (only === 'not') return card(label, not[0], not[1], 'unused', true);
        if (only === 'deprecated') return card(label, '', of.deprecated.length, 'deprecated');
        if (only === 'rare') return card(label, '', (k === 'tokens' ? rareTokens : rareNow)().length, 'rarely used');
        // What is not the system's stands outside it, as in the card and the chart of everything.
        if ({ own: 1, outside: 1, hard: 1 }[only] && !has({ own: 'own', outside: 'outside', hard: 'hardcoded' }[only])) return none('Outside', only === 'hard' ? 'No token with a value was found in the code of the system, so none could be looked for' : 'The code of ' + (chosen().length > 1 ? 'these products' : 'this product') + ' does not say');
        if (only === 'own') return card('Outside', 'components-own', chosen().reduce(function (a, p) { return a + (p.own || []).length; }, 0), 'rebuilt', true, 'own');
        if (only === 'outside') return card('Outside', 'outside', piecesNow().length, 'custom', true, 'outside');
        if (only === 'detached') return card('Outside', 'detached', detachedNow().length, 'detached', true);
        return only === 'hard' ? card('Outside', 'hardcoded', n.hard.length, 'hardcoded', true, 'hardcoded') : '';
      };
      // How many times the products use the components, or the tokens when only those are asked for: how many
      // products use them is the number, each one's times the words, and all the times together are at the foot. One product
      // chosen is its own times, against everyone's.
      var everyShare = null;
      var uses = function () {
        var T = S.k === 'tokens', what = T ? 'Token uses' : 'Component uses'; if (!picked(T ? 'tokens' : 'components') || !has(T ? 'tokens' : 'places')) return '';
        var X = sharesOf(T ? 'tokens' : 'places'), per = X.per, sum = X.sum, few = X.few, parts = few.map(function (x, k) { return ['share-' + k, x.v, x.p.name]; });
        if (X.rest.length) parts.push(['share-4', usageSum(X.rest.map(function (x) { return x.v; })), 'Other products']);
        // All of them, on a system with more products than the card holds, open as one list in the side panel.
        everyShare = function (from) { listPanel(what, [], [['Every product', tableOf(['Product', 'Share', 'Times used'], per.map(function (x) { return [prodLink(x.p.name), sum && x.v ? (Math.round(x.v / sum * 100) || '&lt;1') + '%' : '0%', num(x.v)]; }))]], from); };
        var moved = since(OVER && usageSeries(PAST, keysNow(), T ? 'tokens' : 'places', S.r)), using = per.filter(function (x) { return x.v; }).length;
        return tile(S.p ? what : 'Products', num(S.p ? few[0].v : using), S.p ? 'times' : 'using it', S.p ? moved : '<b>' + num(sum) + '</b> uses' + (moved && ', ' + moved.replace(/^No/, 'no')), bar100(parts, true), !S.p && per.length > few.length ? sysButton('button', 'All ' + per.length + ' products', ' data-share-more aria-haspopup="dialog"') : '');
      };
      // What the products make without the system. Figma keeps no past of what was detached, so the change is of the rest.
      var outside = function () {
        var READ = [['hardcoded', 'Hardcoded'], ['outside', 'Custom'], ['own', 'Rebuilt']], read = READ.filter(function (x) { return has(x[0]); });
        if (S.k !== 'all' || S.s !== 'all' || !(read.length || detachedNow().length)) return '';
        var h = n.hard.length, o = piecesNow().length, own = chosen().reduce(function (a, p) { return a + (p.own || []).length; }, 0), det = NOW.detaches ? detachedNow().length : null;
        var line = OVER ? since(all.hardcoded.map(function (w, k) { var l = [w.v, all.outside[k].v, all['components-own'][k].v].filter(function (v) { return v != null; }); return { d: w.d, v: l.length ? l.reduce(function (a, b) { return a + b; }, 0) : null }; }), true) : '';
        var list = [].concat(has('hardcoded') ? [['hardcoded', h, 'Hardcoded']] : [], has('outside') ? [['outside', o, 'Custom']] : [], det == null ? [] : [['detached', det, 'Detached']], has('own') ? [['components-own', own, 'Rebuilt']] : []);
        // What nobody could count is named, and so is how many products are left out of the rest.
        var gone = READ.filter(function (x) { return read.indexOf(x) < 0; }).map(function (x) { return x[1]; }).join(' and '), left = read.slice().sort(function (a, b) { return missing(b[0]) - missing(a[0]); })[0];
        var foot = left ? partly(left[0], line) : line; if (gone) foot = (foot ? foot + '. ' : '') + esc(gone.charAt(0) + gone.slice(1).toLowerCase() + ' not counted');
        return tile('Outside', h + o + own + (det || 0), 'found', foot, bar100(list));
      };
      var list = [kind('Components', 'components', n.c), kind('Tokens', 'tokens', n.t), uses(), outside()].filter(Boolean);
      box.innerHTML = '<div class="cc-health-tiles cc-usage-cards" style="--cc-tiles:' + list.length + '">' + list.join('') + '</div>';
      var rest = box.querySelector('[data-share-more]'); if (rest) rest.addEventListener('click', function () { everyShare(rest); });
      return box;
    };
    // 2. The cards' counts over time, a strip for each card, with the cards' own colours and words.
    // The names a product had on a day, from a list written only on the days it changed.
    var runOn = function (runs, day) { var got = []; (runs || []).forEach(function (r) { if (r[0] <= day) got = r[1]; }); return got; };
    // What a product made by a day, each with how many times: hardcoded ([value, token, times]) or outside ([class, times]).
    // One read from its files says each once and then what changed (usage-products.mjs), one read from its page a list a day.
    var madeBy = function (p, what, day) {
      if (p[what + 'Times']) { var at = {}; p[what + 'Times'].forEach(function (r) { if (r[0] <= day) Object.keys(r[1]).forEach(function (k) { at[k] = r[1][k]; }); }); return Object.keys(at).filter(function (k) { return at[k]; }).map(function (k) { return [].concat(p[what + 'List'][k], at[k]); }); }
      return runOn(p[what === 'outside' ? 'outsideNames' : 'hardcodedValues'], day).map(function (x) { return [].concat(x, 1); });
    };
    var piecesBy = function (p, day) { return p.outside ? p.outside[day] : (p.hardcoded || [])[day] == null ? null : runOn(p.outsideNames, day).length; };
    // Every part the cards count: what the chart draws, a day's panel lists and Export saves.
    var PARTS = [['components', 'Components used'], ['components-same', 'Components unchanged'], ['components-changed', 'Components changed'], ['components-not', 'Components unused'], ['components-own', 'Components rebuilt'], ['tokens', 'Tokens used'], ['tokens-same', 'Tokens unchanged'], ['tokens-changed', 'Tokens changed'], ['tokens-not', 'Tokens unused'], ['hardcoded', 'Hardcoded'], ['outside', 'Custom'], ['detached', 'Detached']];
    var partWord = function (key) { return PARTS.find(function (x) { return x[0] === key; })[1].replace(/^(Components|Tokens) /, '').toLowerCase(); };
    var chartOff = null;
    // Each line's count on every day of the range, for the products chosen: what the chart draws and Export saves. over: the
    // days read, else those of the chart.
    var linesNow = function (r, over) {
      r = r || S.r; over = over || OVER;
      var keys = keysNow(), all = { components: usedSeries(over, keys, 'usedComponents', r), tokens: tokenDays(keys, r, over), hardcoded: usageSeries(over, keys, 'hardcoded', r), 'components-own': usageSeries(over, keys, 'own', r) };
      var rest = function (s, of) { return s.map(function (w) { return { d: w.d, v: w.v == null ? null : of - w.v }; }); };
      all['components-not'] = rest(all.components, COMPONENTS.length); all['tokens-not'] = rest(all.tokens, NOW.tokens.length);
      // What the products change, each once however many change it, and what stays as the system made it.
      var ps = over.products.filter(inView);
      // Not known on a day when what one of them changed was not read.
      var changedOn = function (s, f) { return s.map(function (w) { var i = over.days.indexOf(w.d), o = {}, unread = ps.some(function (p) { return !p[f] && (p.places || [])[i] != null; }); ps.forEach(function (p) { runOn(p[f], i).forEach(function (n) { o[n] = 1; }); }); return { d: w.d, v: w.v == null || unread ? null : Object.keys(o).length }; }); };
      [['components', 'changedComponents'], ['tokens', 'changedTokens']].forEach(function (k) {
        var c = all[k[0] + '-changed'] = changedOn(all[k[0]], k[1]);
        all[k[0] + '-same'] = all[k[0]].map(function (w, j) { return { d: w.d, v: w.v == null || c[j].v == null ? null : w.v - c[j].v }; });
      });
      all.outside = all.hardcoded.map(function (w) { var i = over.days.indexOf(w.d), l = ps.map(function (p) { return piecesBy(p, i); }).filter(function (v) { return v != null; }); return { d: w.d, v: l.length ? l.reduce(function (a, b) { return a + b; }, 0) : null }; });
      all.detached = usageSeries(over, keys, 'detached', r);   // none before the screens were first read for them
      return all;
    };
    // The days a change is worked out from. The history of a product fetched from its repository is cut a year back: what it
    // used before its first day read is taken as what it used on it, and one with today alone has no change to say.
    // Counted from nothing, either would read as components the products had just begun to use.
    var PAST = OVER && Object.assign({}, OVER, { products: OVER.products.map(function (p) {
      if (!p.cut) return p;
      var n = p.places.filter(function (v) { return v != null; }).length;
      // A number a day, and the lists written on the days they changed, both as on the first day counted.
      var level = function (l) { var a = l.findIndex(function (v) { return v != null; }); return l.map(function (v, i) { return i < a ? l[a] : v; }); }, early = function (l) { return [[0, l[0][1]]].concat(l.slice(1)); }, out = Object.assign({}, p);
      if (n < 2) return { key: p.key, name: p.name };
      ['places', 'tokens', 'hardcoded', 'outside', 'own'].forEach(function (k) { if (p[k]) out[k] = level(p[k]); });
      ['usedComponents', 'usedTokens', 'changedTokens', 'hardcodedTimes', 'outsideTimes', 'ownNames'].forEach(function (k) { if (p[k] && p[k].length) out[k] = early(p[k]); });
      return out;
    }) });
    // A day of the chart, opened in the side panel: what changed on it, then which ones each line counted, for the products
    // and the lines chosen (the owner's, 25 December 2026).
    var dayPanel = function (day, strip, from) {
      var keys = strip.parts.map(function (p) { return p.key; }), i = OVER.days.indexOf(day), ps = OVER.products.filter(inView), comps = OVER.names.components;
      var usersOn = function (f, d, names) { var o = {}; ps.forEach(function (p) { runOn(p[f], d).forEach(function (x) { var n = names ? names[x] : x; (o[n] = o[n] || []).push(p.name); }); }); return o; };
      var pills = function (l) { return '<span class="cc-usage-hand">' + l.slice(0, 3).map(prodLink).join('') + (l.length > 3 ? dim('+' + (l.length - 3)) : '') + '</span>'; };
      // A line's list on a day: [what says it is the same one, its cells, how many it counts for].
      var listOn = function (key, d) {
        if (d < 0) return [];
        if (key === 'hardcoded') {
          var h = {}; ps.forEach(function (p) { madeBy(p, 'hardcoded', d).forEach(function (v) { var id = p.name + '|' + v[0] + '|' + v[1]; (h[id] = h[id] || { p: p.name, v: v, n: 0 }).n += v[2]; }); });
          return Object.keys(h).map(function (id) { var x = h[id]; return [id, [valueHTML(x.v[0]), String(x.n), tokenLink(x.v[1]), prodLink(x.p)], x.n]; });
        }
        if (key === 'outside' || key === 'detached') {
          var m = {}; ps.forEach(function (p) { (key === 'outside' ? madeBy(p, 'outside', d) : runOn(p.detachedNames, d).map(function (n) { return [n, 1]; })).forEach(function (x) { var id = p.name + '|' + x[0]; (m[id] = m[id] || { p: p.name, n: x[0], v: 0 }).v += x[1]; }); });
          return Object.keys(m).map(function (id) { var x = m[id]; return [id, [key === 'outside' ? code('.' + x.n) : comps.indexOf(x.n) >= 0 ? compLink(x.n) : esc(x.n), String(x.v), prodLink(x.p)], x.v]; });
        }
        if (/-changed$/.test(key)) { var by1 = usersOn(key === 'tokens-changed' ? 'changedTokens' : 'changedComponents', d); return Object.keys(by1).sort().map(function (n) { return [n, [(key === 'tokens-changed' ? tokenLink : compLink)(n), pills(by1[n])], 1]; }); }
        if (/-same$/.test(key)) { var kind = key.replace('-same', ''), moved = {}; listOn(kind + '-changed', d).forEach(function (x) { moved[x[0]] = 1; }); return listOn(kind, d).filter(function (x) { return !moved[x[0]]; }); }
        if (key === 'components-own') { var w = usersOn('ownNames', d); return Object.keys(w).map(function (n) { return [n, [compLink(n), pills(w[n])], w[n].length]; }); }
        var c = usersOn('usedComponents', d, comps);
        if (key === 'components') return Object.keys(c).sort(function (a, b) { return c[b].length - c[a].length || a.localeCompare(b); }).map(function (n) { return [n, [compLink(n), pills(c[n])], 1]; });
        if (key === 'components-not') return comps.filter(function (n) { return !c[n]; }).map(function (n) { return [n, [compLink(n)], 1]; });
        // A token typed by a product says which; one a used component brings says the component, as the table does.
        var t = usersOn('usedTokens', d, NOW.tokens), any = Object.keys(c).length;
        var by = function (n) { if (t[n]) return pills(t[n]); var l = carriers(n); if (l === true) return any ? dim('Inside components') : ''; l = l.filter(function (x) { return c[x]; }); return l.length ? dim('Inside ' + l[0] + (l.length > 1 ? ' +' + (l.length - 1) : '')) : ''; };
        return NOW.tokens.map(function (n) { return [n, by(n)]; }).filter(function (x) { return (key === 'tokens') === !!x[1]; }).map(function (x) { return [x[0], key === 'tokens' ? [tokenLink(x[0]), x[1]] : [tokenLink(x[0])], 1]; });
      };
      var HEAD = { hardcoded: ['Value', 'Times', 'Token to use', 'Product'], 'components-own': ['Component', 'Product'], components: ['Component', 'Used by'], 'components-not': ['Component'], tokens: ['Token', 'Used by'], 'tokens-not': ['Token'],
        'components-same': ['Component', 'Used by'], 'components-changed': ['Component', 'Changed by'], 'tokens-same': ['Token', 'Used by'], 'tokens-changed': ['Token', 'Changed by'], outside: ['Class', 'Times', 'Product'], detached: ['Component', 'Times', 'Product'] };
      var long = function (head, rows) { return rows.length ? tableOf(head, rows, 'cc-usage-day') + (rows.length > 10 ? '<div class="cc-usage-more">' + pillsMore(rows.length - 10, 'data-where-more') + '</div>' : '') : '<p class="cc-il-line">None on this day</p>'; };
      var order = ['hardcoded', 'outside', 'detached', 'components-own', 'components', 'components-same', 'components-changed', 'components-not', 'tokens', 'tokens-same', 'tokens-changed', 'tokens-not'];
      // Figma's layers have a number only from the first reading on: before it, nothing is listed and nothing moved.
      var readOn = function (d) { return ps.some(function (p) { return (p.detached || [])[d] != null; }); };
      keys = keys.filter(function (k) { return k !== 'detached' || readOn(i); });
      var cards = order.filter(function (k) { return keys.indexOf(k) >= 0; }).map(function (key) { var l = listOn(key, i); return [capital(partWord(key)) + ' · ' + l.reduce(function (a, x) { return a + x[2]; }, 0), long(HEAD[key], l.map(function (x) { return x[1]; })), l.length]; });
      if (cards.length > 1) cards = cards.filter(function (c) { return c[2]; });   // a part with nothing that day is said only when it is the one asked for
      // A line and its opposite (used, not used) move together, so what moved is said once.
      var moves = [], shown = ps; ps = ps.filter(function (p) { return !p.cut || p.places[i - 1] != null; });   // a product counted for the first time began nothing that day
      ['hardcoded', 'outside', 'detached', 'components-own', 'components', 'components-changed', 'tokens', 'tokens-changed'].filter(function (k) { return (keys.indexOf(k) >= 0 || keys.indexOf(k + '-not') >= 0 || keys.indexOf(k + '-same') >= 0) && (k !== 'detached' || readOn(i - 1)); }).forEach(function (key) {
        var was = {}, now = {}; listOn(key, i - 1).forEach(function (x) { was[x[0]] = x; }); listOn(key, i).forEach(function (x) { now[x[0]] = x; });
        var says = key === 'hardcoded' ? ['Hardcoded', 'No longer hardcoded'] : key === 'components-own' ? ['Rebuilt', 'No longer rebuilt'] : key === 'outside' ? ['Custom', 'No longer custom'] : key === 'detached' ? ['Detached', 'No longer detached'] : /-changed$/.test(key) ? ['Changed', 'No longer changed'] : ['Used', 'Unused'];
        Object.keys(now).forEach(function (id) { if (!was[id] || now[id][2] > was[id][2]) moves.push([now[id][1][0], says[0]]); });
        Object.keys(was).forEach(function (id) { if (!now[id] || now[id][2] < was[id][2]) moves.push([was[id][1][0], says[1]]); });
      });
      ps = shown;
      if (moves.length) cards.unshift([(i && ms(day) - ms(OVER.days[i - 1]) > DAY ? 'Since ' + usageDay(OVER.days[i - 1]) : 'Since the day before') + ' · ' + moves.length, long(['What', 'Change'], moves)]);
      if (/^share-/.test(keys[0])) {
        var by = ps.map(function (p) { return [p.name, (p[S.k === 'tokens' ? 'tokens' : 'places'] || [])[i] || 0]; }).sort(function (a, b) { return b[1] - a[1]; });
        cards.push(['Products · ' + by.filter(function (x) { return x[1]; }).length, long(['Product', 'Times used'], by.map(function (x) { return [prodLink(x[0]), num(x[1])]; }))]);
      }
      wherePanel(strip.name + ' · ' + usageDay(day), S.p ? ps[0].name : S.b ? brandSaid() + '\'s products' : 'All products', cards, from);
    };
    // The strips the filters leave, as the cards: { days, list: [{ name, parts: [{ key, word, all }] }] }, a number for every
    // day counted, the days chosen and the ones around them. A part with nothing on any day chosen is left out.
    var stripsNow = function () {
      var all = linesNow({ from: FIRST, to: LAST }), days = all.components.map(function (w) { return w.d; }), list = [];
      var add = function (name, parts) {
        var has = parts.filter(function (p) { return p.all.some(function (v, i) { return v && days[i] >= S.r.from && days[i] <= S.r.to; }); });
        if (has.length || (parts.length === 1 && parts[0].all.some(function (v) { return v != null; }))) list.push({ name: name, parts: has.length ? has : parts });
      };
      var those = function (keys) { return keys.map(function (k) { return { key: k, word: partWord(k), all: all[k].map(function (w) { return w.v; }) }; }); };
      ['components', 'tokens'].forEach(function (k) {
        var keys = { all: ['-same', '-changed', '-not'], used: ['-same', '-changed'], same: ['-same'], changed: ['-changed'], not: ['-not'] }[stateOf(k)];
        // What the products changed was not read on these days: the used ones, whole.
        if (keys && all[k + '-changed'].every(function (w) { return w.v == null; })) keys = { all: ['', '-not'], used: [''], not: ['-not'] }[stateOf(k)];
        if (keys) add(KINDS[k], those(keys.map(function (w) { return k + w; })));
      });
      var field = S.k === 'tokens' ? 'tokens' : 'places';
      if (picked(S.k === 'tokens' ? 'tokens' : 'components')) {
        var X = sharesOf(field), sum = function (l) { return usageSeries(OVER, l.map(function (x) { return x.p.key; }), field, { from: FIRST, to: LAST }).map(function (w) { return w.v; }); };
        add(S.p ? 'Uses' : 'Products', X.few.map(function (x, k) { return { key: 'share-' + k, word: x.p.name, all: sum([x]) }; }).concat(X.rest.length ? [{ key: 'share-4', word: 'Other products', all: sum(X.rest) }] : []));
      }
      var out = S.k === 'all' && S.s === 'all' ? ['hardcoded', 'outside', 'detached', 'components-own'] : { hard: ['hardcoded'], outside: ['outside'], detached: ['detached'], own: ['components-own'] }[S.s];
      if (out) add('Outside', those(out));
      return { days: days, list: list };
    };
    // The chart: a strip under another, one row of dates over them, held under the filters on the way down. The day under
    // the pointer is lit through every strip, and one bubble beside it says the strip the pointer is on. The bubble is the
    // button: a click opens that day and that strip in the side panel (the owner's, 25 December 2026).
    var progress = function (strips) {
      var list = strips.list, lo = strips.days.findIndex(function (d) { return d >= S.r.from; }), hi = strips.days.filter(function (d) { return d <= S.r.to; }).length, days = strips.days.slice(lo, hi), n = days.length;
      var box = document.createElement('div'); box.className = 'cc-usage-strips'; box.tabIndex = 0;
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Day by day: left and right for the days, up and down for the charts, Enter to open a day');
      box.innerHTML = '<div class="cc-usage-axis"><div class="cc-usage-dates"></div></div>'
        + list.map(function (x) { return '<div class="cc-usage-strip"><p class="cc-health-label">' + esc(x.name) + '</p><div class="cc-usage-plot"></div></div>'; }).join('')
        + '<div class="cc-usage-at" aria-hidden="true"></div><canvas class="cc-usage-trail" aria-hidden="true"></canvas><div class="cc-usage-hold" aria-hidden="true"><div class="cc-usage-peek">'
        + list.map(function (x) { return '<div class="cc-usage-face"><p class="cc-usage-peek-title">' + esc(x.name) + '</p><p class="cc-usage-peek-day"></p>' + x.parts.map(function (p) { return '<p class="cc-usage-peek-row">' + mark(p.key) + '<span class="cc-usage-word"><span class="cc-usage-n"></span> ' + esc(p.word) + '</span></p>'; }).join('') + '</div>'; }).join('')
        + sysButton('button', '', ' tabindex="-1" data-tone="primary" data-day-go', null, null, USERS_ARROW) + '</div></div><p class="cc-hidden-text" aria-live="polite"></p>';
      var find = function (q) { return Array.prototype.slice.call(box.querySelectorAll(q)); }, one = function (q) { return box.querySelector(q); };
      var plots = find('.cc-usage-plot'), rows = find('.cc-usage-strip'), faces = find('.cc-usage-face'), axis = one('.cc-usage-axis'), dates = one('.cc-usage-dates'), line = one('.cc-usage-at'), hold = one('.cc-usage-hold'), peek = one('.cc-usage-peek'), go = one('[data-day-go]'), cv = one('canvas'), said = one('[aria-live]');
      go.classList.add('cc-icon-only', 'cc-usage-go');
      var phone = window.matchMedia('(max-width: 720px)'), calm = window.matchMedia('(prefers-reduced-motion: reduce)');
      var wide = 0, step = 1, scrub = false, back = null, stands = [], inks = [], room = null, day = -1, zone = -1, left = [], run = 0;   // left: the days just left, whose points fade
      var paint = function () {
        step = wide / n; room = null;
        var main = sec.closest('.cc-main').getBoundingClientRect(), a = plots[0].getBoundingClientRect(), H = plots[0].clientHeight;
        list.forEach(function (x, k) {
          var d = usageStrip(x.parts, { lo: lo, hi: hi, step: step, H: H, before: Math.ceil((a.left - main.left) / step), after: Math.ceil((main.right - a.right) / step) }), id = 'cc-usage-day-' + k;
          stands[k] = d.at;
          plots[k].innerHTML = '<svg width="' + wide + '" height="' + H + '" role="img" aria-label="' + esc(sayOn(x, n - 1)) + '">' + '<clipPath id="' + id + '"><rect class="cc-usage-window" x="-99" y="-4" width="' + step + '" height="' + (H + 8) + '"/></clipPath><g class="cc-usage-base">' + d.around + d.main + '</g><g class="cc-usage-lit" clip-path="url(#' + id + ')">' + d.main + '</g></svg>';
        });
        // The first day, the last, and up to three between them; every day when they all fit.
        var every = n <= 14 && step > 56, gaps = every ? n - 1 : Math.min(wide > 560 ? 4 : wide > 300 ? 2 : 1, n - 1), o = '';
        for (var g = 0; g <= gaps; g++) { var i = Math.round(g * (n - 1) / gaps); o += '<text class="cc-usage-tick" x="' + (!every && g === 0 ? 0 : !every && g === gaps ? wide : ((i + 0.5) * step).toFixed(1)) + '" y="16" text-anchor="' + (every ? 'middle' : g === 0 ? 'start' : g === gaps ? 'end' : 'middle') + '">' + esc(usageDay(days[i])) + '</text>'; }
        dates.innerHTML = '<svg width="' + wide + '" height="24" aria-hidden="true">' + o + '</svg><span class="cc-usage-dayname" aria-hidden="true"></span>';
        axis.style.top = (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight + 'px';   // held right under the filters
        var k = window.devicePixelRatio || 1, b = box.getBoundingClientRect(); cv.width = (wide + 24) * k; cv.height = box.offsetHeight * k;
        cv.style.left = a.left - b.left - 12 + 'px'; cv.style.width = wide + 24 + 'px'; cv.style.height = box.offsetHeight + 'px';
      };
      var sayOn = function (x, i) { return x.name + ' on ' + usageDay(days[i]) + ': ' + x.parts.map(function (p) { var v = p.all[lo + i]; return v == null ? p.word + ' not counted' : v + ' ' + p.word; }).join(', '); };
      // The day's points, and for a moment the ones of the days just left.
      var points = function () {
        var g = cv.getContext('2d'), k = window.devicePixelRatio || 1, now = performance.now(), top = box.getBoundingClientRect().top;
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        var sq = function (x, y, q, ink, a) { g.globalAlpha = a; g.fillStyle = ink; g.beginPath(); if (g.roundRect) g.roundRect(x - q / 2, y - q / 2, q, q, 2); else g.rect(x - q / 2, y - q / 2, q, q); g.fill(); };
        var each = function (d, f) { list.forEach(function (x, z) { var up = plots[z].getBoundingClientRect().top - top; x.parts.forEach(function (p, q) { if (stands[z][q][d] != null) f(12 + (d + 0.5) * step, up + stands[z][q][d], inks[z][q]); }); }); };
        left = left.filter(function (d) { return now - d.t < 350; });
        left.forEach(function (d) { var a = 1 - Math.max(0, now - d.t) / 350; each(d.d, function (x, y, ink) { sq(x, y, 6, ink, 0.25 * a * a); }); });
        if (day >= 0) { var bg = getComputedStyle(box).backgroundColor; each(day, function (x, y, ink) { sq(x, y, 16, ink, 0.35); sq(x, y, 10, bg, 1); sq(x, y, 7, ink, 1); }); }
        run = left.length ? requestAnimationFrame(points) : 0;
      };
      var hide = function () { if (day < 0) return; day = zone = -1; left = []; box.classList.remove('is-on'); points(); find('.is-under').forEach(function (t) { t.classList.remove('is-under'); }); };
      // Shows a day (j) and the strip (z) its bubble is about, the bubble at y on the screen.
      var show = function (j, z, y) {
        var g = box.getBoundingClientRect(), PL = plots[0].getBoundingClientRect().left - g.left, x = (j + 0.5) * step, small = phone.matches;
        if (!room) room = faces.map(function (f, i) {   // room for the longest number of any day, so the bubble holds still along a strip
          var ns = f.querySelectorAll('.cc-usage-n'); list[i].parts.forEach(function (p, q) { ns[q].textContent = Math.max.apply(null, p.all.map(function (v) { return v || 0; })); }); f.querySelector('.cc-usage-peek-day').textContent = usageDay(days[0]);
          return { w: f.offsetWidth + (small ? 58 : 78), h: f.offsetHeight + 2 };
        });
        if (day < 0) inks = list.map(function (o, k) { return o.parts.map(function (p, q) { return getComputedStyle(faces[k].querySelectorAll('.cc-usage-mark')[q]).color; }); });
        if (day !== j || zone < 0) {
          if (day >= 0 && !calm.matches) for (var k = Math.min(3, Math.abs(j - day)), q = 0; q < k; q++) left.push({ d: Math.round(day + (j - day) * q / k), t: performance.now() - 80 + 80 * q / k });
          day = j;
          faces.forEach(function (f, i) { f.querySelector('.cc-usage-peek-day').textContent = usageDay(days[j]); var ns = f.querySelectorAll('.cc-usage-n'); list[i].parts.forEach(function (p, q) { var v = p.all[lo + j]; ns[q].textContent = v == null ? '-' : v; }); });
          find('.cc-usage-window').forEach(function (w) { w.setAttribute('x', Math.round(j * step)); });
          line.style.transform = 'translateX(' + (PL + x) + 'px)';
          var name = one('.cc-usage-dayname'), at = Math.max(-12, Math.min(wide - 52, x - 32)); name.textContent = usageDay(days[j]); name.style.transform = 'translateX(' + at + 'px)';
          find('.cc-usage-tick').forEach(function (t) { var b = t.getBBox(); t.classList.toggle('is-under', b.x < at + 70 && b.x + b.width > at - 6); });   // a date under the lit one steps back
          if (!run) run = requestAnimationFrame(points);
        }
        if (zone !== z) { zone = z; faces.forEach(function (f, i) { f.classList.toggle('is-here', i === z); }); }
        // The bubble goes left of the day, right where there is no room, its button over the day's line. It stays whole
        // between the dates and the end of the chart; near them its button goes on with the pointer.
        var near = scrub ? -12 : small ? 25 : 37, X = PL + x, w = room[z].w - (scrub ? small ? 58 - 16 : 78 - 16 : 0), h = room[z].h, before = X + near - w >= (small ? 4 : 12);
        if (small) { before = x >= wide / 2; w = Math.min(w, near - 4 + (before ? X : g.width - X)); }
        var low = Math.min(g.bottom, innerHeight) - g.top, high = axis.getBoundingClientRect().bottom - g.top, to = y - g.top, mid = Math.max(high + 8 + h / 2, Math.min(low - 8 - h / 2, to)), off = Math.max(0, h / 2 - (small ? 25 : 37));
        go.style.marginTop = Math.max(-off, Math.min(off, to - mid)) + 'px';
        hold.classList.toggle('is-after', !before); var side = before ? X + near : X - near, edge = small ? before ? Math.max(0, g.left + side - innerWidth + 4) : Math.max(0, 4 - g.left - side) : 0; side += before ? -edge : edge;   // whole on a phone's screen: at the first days and the last it steps off the line
        hold.classList.toggle('is-edge', edge > 0); hold.style.transform = 'translateX(' + side + 'px)';
        peek.style.width = w + 'px'; peek.style.height = h + 'px'; peek.style.transform = 'translateY(' + (mid - h / 2) + 'px)';
        if (!box.classList.contains('is-on')) { peek.getBoundingClientRect(); box.classList.add('is-on'); }   // placed first, then shown: it never flies in from the side
      };
      // Opened by a finger or the keys, the day is there again when the panel closes and gives the focus back.
      var open = function (mouse) { var d = days[day], x = list[zone]; back = mouse ? null : { d: day, z: zone }; hide(); dayPanel(d, x, box); };
      box.addEventListener('focus', function () { if (!back) return; var b = back, r = rows[b.z].getBoundingClientRect(); back = null; show(b.d, b.z, r.top + r.height / 2); });
      var dayAt = function (e) { var a = plots[0].getBoundingClientRect(); return e.clientX < a.left || e.clientX > a.right ? -1 : Math.max(0, Math.min(n - 1, Math.floor((e.clientX - a.left) / step))); };
      var stripAt = function (e) { var z = 0; rows.forEach(function (t, i) { if (e.clientY >= t.getBoundingClientRect().top) z = i; }); return z; };
      var move = function (e) { var j = dayAt(e); if (j < 0) hide(); else show(j, stripAt(e), e.clientY); return j; }, landed = null;
      box.addEventListener('pointermove', function (e) { if (e.pointerType !== 'touch') move(e); });
      box.addEventListener('pointerdown', function (e) { back = null; landed = e.pointerType === 'mouse' ? null : day + '|' + zone; });
      // A finger: its first direction says what it is. Sideways, the day goes with it, held at the first and the last, and
      // stays when it lifts. Up and down is the page's own scroll (touch-action), which takes the pointer away. A finger on
      // the bubble's button opens the day the bubble says, and never picks another; the button is met 44px across.
      var touch = null, onGo = function (e) { var b = go.getBoundingClientRect(); return day >= 0 && !!b.width && Math.abs(e.clientX - b.left - b.width / 2) <= 22 && Math.abs(e.clientY - b.top - b.height / 2) <= 22; };
      var drag = function (e) { var a = plots[0].getBoundingClientRect(); show(Math.max(0, Math.min(n - 1, Math.floor((e.clientX + touch.off - a.left) / step))), stripAt(e), e.clientY); };
      box.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'touch') { touch = null; return; } if (!e.isPrimary) return;
        var on = onGo(e); touch = { id: e.pointerId, x: e.clientX, y: e.clientY, go: on, off: on ? plots[0].getBoundingClientRect().left + (day + 0.5) * step - e.clientX : 0, went: false };
      });
      box.addEventListener('pointermove', function (e) {
        if (!touch || touch.id !== e.pointerId) return;
        if (!touch.went) { var dx = Math.abs(e.clientX - touch.x), dy = Math.abs(e.clientY - touch.y); if (dx < 6 || dx <= dy) return; touch.went = scrub = true; box.classList.add('is-scrub'); try { box.setPointerCapture(e.pointerId); } catch (x) { /* already lifted */ } }
        drag(e);
      });
      var lift = function (e) { if (!touch || touch.id !== e.pointerId || !scrub) return; scrub = false; box.classList.remove('is-scrub'); if (day >= 0) { show(day, zone, e.type === 'pointerup' ? e.clientY : rows[zone].getBoundingClientRect().top + rows[zone].offsetHeight / 2); said.textContent = sayOn(list[zone], day); } };
      box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift);
      // The page's scroll took the finger: it opens nothing when it lifts.
      box.addEventListener('pointercancel', function (e) { if (touch && touch.id === e.pointerId) touch.went = true; });
      // The button opens as the finger lifts, however long it was held: a press of half a second gets no click from a phone.
      box.addEventListener('touchend', function (e) { if (!touch || !touch.go || touch.went || day < 0 || !e.cancelable || e.touches.length) return; e.preventDefault(); touch.went = true; open(); }, { passive: false });
      box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
      box.addEventListener('click', function (e) {
        if (touch && touch.went) return;
        if (touch && touch.go) { if (day >= 0) open(); return; }
        if (move(e) >= 0 && (landed === null || landed === day + '|' + zone)) open(landed === null);   // by touch, a first tap shows and a second opens
      });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && day >= 0) { e.stopPropagation(); hide(); return; }
        if ((e.key === 'Enter' || e.key === ' ') && day >= 0) { e.preventDefault(); open(); return; }
        var j = { ArrowLeft: day < 0 ? n - 1 : Math.max(0, day - 1), ArrowRight: day < 0 ? n - 1 : Math.min(n - 1, day + 1), Home: 0, End: n - 1, ArrowUp: day < 0 ? n - 1 : day, ArrowDown: day < 0 ? n - 1 : day }[e.key]; if (j == null) return;
        e.preventDefault();
        var z = Math.max(0, Math.min(list.length - 1, Math.max(0, zone) + (day < 0 ? 0 : e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)));
        var r = rows[z].getBoundingClientRect(), by = Math.max(0, r.bottom - innerHeight) || Math.min(0, r.top - axis.getBoundingClientRect().bottom); if (by) { window.scrollBy(0, by); r = rows[z].getBoundingClientRect(); }   // the strip asked for by the keys comes into view
        show(j, z, r.top + r.height / 2); said.textContent = sayOn(list[z], j);
      });
      box.addEventListener('blur', hide);
      var away = function (e) { if (!box.contains(e.target)) hide(); }; document.addEventListener('pointerdown', away);
      var watch = new ResizeObserver(function () { var w = Math.floor(plots[0].clientWidth); if (w) { hide(); wide = w; paint(); } }); watch.observe(plots[0]);
      chartOff = function () { watch.disconnect(); document.removeEventListener('pointerdown', away); chartOff = null; };
      return box;
    };
    // How the products change a component instead of using it as it is (gone-around.mjs).
    var gaRows = function () {
      return ((DATA.goneAround && DATA.goneAround.ranking) || []).filter(function (r) { return r.products; });
    };
    // 3. One table: every component and token, the most used first. Its places are a bar, a part for each product, the one
    // chosen on top lit; a token's row says the values typed by hand where it should be, so a hardcoded value and the
    // token it stands for are never read apart.
    // Products by name, each a link, three at most and how many more: said the same way in Used by and Changed by.
    var prodChips = function (all) { return all.length ? '<span class="cc-usage-hand">' + all.slice(0, 3).join('') + (all.length > 3 ? dim('+' + (all.length - 3)) : '') + '</span>' : dim('-'); };
    // Who uses it, the most first (the owner's, 25 December 2026: bars with no words said nothing).
    var usersHTML = function (by, also) { return prodChips(by.map(function (v, k) { return { v: v, n: PRODS[k].name, also: also.indexOf(PRODS[k]) >= 0 }; }).filter(function (x) { return x.v || x.also; }).sort(function (a, b) { return b.v - a.v; }).map(function (x) { return prodLink(x.n); })); };
    var rowsOf = function (n) {
      var hand = {}; n.hard.forEach(function (x) { (hand[x.h.token] = hand[x.h.token] || []).push(x.h); });
      var row = function (type, name, field) {
        var by = PRODS.map(function (p) { return (p[field] || {})[name] || 0; }), all = by.reduce(function (a, b) { return a + b; }, 0), here = PRODS.reduce(function (a, p, i) { return a + (inView(p) ? by[i] : 0); }, 0);
        return { type: type, name: name, by: by, also: field === 'places' ? copiedBy(name) : [], all: all, n: here, hand: type === 'token' ? hand[name] || [] : [], ga: type === 'component' ? changedBy(name) : tokenUsed(name) ? tokenChangedBy(name) : null, own: type === 'component' ? ownOf(name).length : 0, retired: type === 'component' ? retiredOf(name) : null, is: here || (type === 'component' && usedBySome('places', name)) || (type === 'token' && tokenUsed(name)) ? 'used' : 'not' };
      };
      // What is not the system's: a piece a product drew, or a component detached in Figma, a row a name.
      var others = function (list, said, count) {
        var names = []; list.forEach(function (x) { if (names.indexOf(x.name) < 0) names.push(x.name); });
        return names.map(function (name) { var x = row('component', name, 'none'); x.by = PRODS.map(function (p) { return list.filter(function (y) { return y.name === name && y.p === p; }).reduce(function (a, y) { return a + count(y); }, 0); }); x.all = x.n = x.by.reduce(function (a, b) { return a + b; }, 0); x.is = 'outside'; x.outside = said; x.ga = null; x.own = 0; x.retired = null; return x; });
      };
      var most = function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); };
      if (stateOf('components') === 'detached') return others(detachedNow().map(function (x) { return { name: x.d.name, p: x.p }; }), 'Detached', function () { return 1; }).sort(most);
      var toks = ((NOW && NOW.tokens) || []).slice(); Object.keys(hand).forEach(function (t) { if (toks.indexOf(t) < 0) toks.push(t); });
      return COMPONENTS.map(function (c) { return row('component', c.name, 'places'); }).concat(others(piecesNow(), WORDS.outside, function (x) { return x.places.length; }), toks.map(function (t) { return row('token', t, 'tokens'); }))
        .sort(function (a, b) { return b.n - a.n || b.all - a.all || (a.is === 'not') - (b.is === 'not') || a.name.localeCompare(b.name); });
    };
    // A value typed by hand, as it is written, a colour with its own beside it.
    var isColour = function (v) { return /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|oklab|lab|lch|color)a?\(.+\))$/i.test(v); };
    var valueHTML = function (v) { return '<span class="cc-usage-value">' + (isColour(v) ? '<span class="cc-usage-colour" style="background:' + esc(v) + '" aria-hidden="true"></span>' : '') + esc(v) + '</span>'; };
    // The values typed by hand for one token: each once, a colour with its own beside it, and how many places.
    var handHTML = function (list) {
      if (!list.length) return dim('0');
      var seen = [], kind = {}; list.forEach(function (h) { if (seen.indexOf(h.value) < 0) { seen.push(h.value); kind[h.value] = h.kind; } });
      return '<span class="cc-usage-hand"><span>' + list.length + '</span>' + seen.slice(0, 3).map(function (v) { return '<span class="cc-usage-value">' + (kind[v] === 'colour' ? '<span class="cc-usage-colour" style="background:' + esc(v) + '" aria-hidden="true"></span>' : '') + code(v) + '</span>'; }).join('') + (seen.length > 3 ? dim('+' + (seen.length - 3)) : '') + '</span>';
    };
    // A token no product types itself, said by the component that brings it.
    var inside = function (t) { var c = through(t); return c.length ? 'Inside ' + c[0] + (c.length > 1 ? ' +' + (c.length - 1) : '') : 'Inside components'; };
    // The products that change a component instead of using it as it is, or built their own, each a link to its page: the
    // first three, the rest counted. What they change is in the row's panel.
    var changedHTML = function (x) {
      var own = x.own ? ownOf(x.name).map(function (p) { return p.name; }) : [], all = (x.ga ? x.ga.names : []).filter(function (n) { return own.indexOf(n) < 0; }).map(function (n) { return prodLink(n); }).concat(own.map(function (n) { return prodLink(n) + dim('rebuilt'); }));
      return prodChips(all);
    };
    // Its version: the newest, and how many of the products that use it are on an older one; with one product chosen, that
    // product's own.
    var versionHTML = function (name) {
      var old = behindOn(name, chosen()), one = S.p && chosen()[0];
      if (one && (one.places || {})[name]) return '<span class="cc-usage-hand">' + versionChip(compVersion(name, one)) + '</span>' + (old.length ? under(compVersion(name) + ' is out') : '');
      return '<span class="cc-usage-hand">' + versionChip(compVersion(name)) + '</span>' + (old.length ? under(plural(old.length, 'product', 'products') + ' behind') : '');
    };
    var table = function (n) {
      var box = document.createElement('div'); box.className = 'cc-usage-part cc-usage-list';
      box.id = 'cc-usage-list-' + S.k + '-' + S.s;   // each selection opens in its own order, never the last one's (sortKey reads the id)
      var rows = rowsOf(n).filter(function (x) { var f = stateOf(x.type + 's'); return !!f && (f === 'all' || (f === 'hard' ? x.hand.length : f === 'same' ? x.is === 'used' && !x.ga : f === 'changed' ? x.ga : f === 'own' ? x.own : f === 'deprecated' ? x.retired && x.is === 'used' : f === 'rare' ? (x.type === 'token' ? isRareToken(x.name) : !x.outside && isRare(x.name)) : f === 'detached' ? true : x.is === f)); });
      // By name at first, A to Z, a token's dashes and a class's dot aside (the owner's, 25 December 2026).
      var nameOf = function (x) { return x.name.replace(/^[-.$]+/, ''); };
      rows.sort(function (a, b) { return sortCompare(nameOf(a), nameOf(b)); });
      var head = S.s === 'own' || S.s === 'hard' ? WORDS[S.s] : kindsSaid() + (S.s === 'all' ? '' : ' ' + WORDS[S.s].toLowerCase().replace('figma', 'Figma'));
      var few = 10, what = ['component', 'token'].filter(function (t) { return stateOf(t + 's'); }).join(' or ') || 'token';
      box.innerHTML = '<h3 class="cc-usage-head">' + esc(head) + '</h3>'
        + '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-usage-most cc-usage-bars"><thead><tr><th data-sort-default>Name</th>' + '<th class="cc-usage-type">Type</th><th>Version</th><th>Used by</th><th class="cc-usage-n">' + (S.s === 'detached' ? 'Times detached' : 'Times used') + '</th><th class="cc-usage-changed">Changed by</th>' + '<th class="cc-usage-by-hand">Hardcoded</th>' + GO + '</tr></thead><tbody>'
        + rows.map(function (x) {
          return '<tr class="cc-row-open" tabindex="0" data-' + (x.type === 'token' ? 'token' : x.outside === 'Detached' ? 'detached' : x.outside ? 'piece' : 'use') + '="' + esc(x.name) + '"><td data-sort-value="' + esc(nameOf(x)) + '">' + (x.type === 'token' ? tokenLink(x.name) : x.outside ? '<span class="cc-usage-hand">' + code(x.name) + statusPill({ kind: 'deprecated', status: x.outside }) + '</span>' : x.retired ? '<span class="cc-usage-hand">' + compLink(x.name) + statusPill({ kind: 'deprecated', status: 'Deprecated' }) + '</span>' : compLink(x.name)) + '</td>' + '<td>' + (x.type === 'token' ? 'Token' : 'Component') + '</td><td data-sort-value="' + esc(x.type === 'token' || x.outside ? '' : compVersion(x.name)) + '">' + (x.type === 'token' || x.outside ? dim('-') : versionHTML(x.name)) + '</td>'
            + '<td data-sort-value="' + x.by.filter(Boolean).length + '">' + (x.all || x.also.length ? usersHTML(x.by, x.also) : dim(x.is !== 'not' ? inside(x.name) : x.type === 'token' ? 'Unused' : lastUsed(x.name) ? 'Until ' + usageDay(lastUsed(x.name)) : missing('places') ? 'Not counted' : 'Never')) + '</td><td class="cc-usage-n" data-sort-value="' + x.n + '">' + (x.n || (x.is === 'not' && !(x.type === 'component' && missing('places'))) || (x.all && !x.also.some(inView)) ? num(x.n) : dim(x.type === 'component' ? 'Not counted' : '-')) + (S.p && x.all !== x.n ? ' <span class="pg-dim">of ' + num(x.all) + '</span>' : '') + '</td>'
            + '<td class="cc-usage-changed" data-sort-value="' + ((x.ga ? x.ga.products : 0) + x.own) + '">' + changedHTML(x) + '</td>'
            + '<td data-sort-value="' + x.hand.length + '">' + (x.type === 'token' ? handHTML(x.hand) : dim('-')) + '</td>' + '<td class="cc-row-go">' + rowMark() + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' + (rows.length > few ? '<div class="cc-usage-more">' + pillsMore(rows.length - few, 'data-more') + '</div>' : '');
      // A column that would say the same in every row is left out: the type of one kind, a token's version and who changes it.
      var drop = (what.indexOf(' or ') < 0 ? ['Type'] : []).concat(what === 'token' || S.s === 'outside' || S.s === 'detached' ? ['Version'] : [], S.s === 'outside' || S.s === 'detached' || (what === 'token' && !rows.some(function (x) { return x.ga; })) ? ['Changed by'] : [], (S.k === 'tokens' || S.s === 'hard') && has('hardcoded') ? [] : ['Hardcoded']);
      Array.prototype.forEach.call(box.querySelectorAll('thead th'), function (th) { return drop.indexOf(th.textContent) >= 0 && drop.push(th.cellIndex); });
      drop.filter(function (x) { return typeof x === 'number'; }).reverse().forEach(function (i) { Array.prototype.forEach.call(box.querySelectorAll('tr'), function (tr) { tr.deleteCell(i); }); });
      // The first ten, all of them once asked for or sorted, or those whose name holds what is typed in the name column.
      var more = box.querySelector('.cc-usage-more'), none = document.createElement('div');
      none.className = 'cc-cards-none'; none.hidden = true; box.querySelector('.pg-par-card').appendChild(none);
      var show = function () {
        var k = 0;
        Array.prototype.forEach.call(box.querySelectorAll('tbody tr'), function (tr, i) {
          var on = S.word ? findsIn(tr.getAttribute('data-use') || tr.getAttribute('data-token') || tr.getAttribute('data-piece') || tr.getAttribute('data-detached'), S.word) : S.all || i < few;
          tr.hidden = !on; if (on) k++;
        });
        none.innerHTML = k ? '' : S.k === 'tokens' && !has('tokens') ? emptyHTML('none', 'Not counted', 'The tokens this product types are not read.') : S.word ? searchEmptyHTML(what) : emptyHTML('none', 'Nothing here', 'No ' + what + ' matches these filters.');
        none.hidden = k > 0; if (more) more.hidden = !!(S.word || S.all);
      };
      var all = function () { S.all = true; show(); };
      show();
      if (more) more.querySelector('[data-more]').addEventListener('click', all);
      box.querySelector('thead').addEventListener('click', function (e) { if (e.target.closest('.cc-mx-sort')) all(); }, true);   // sorted, every row counts, not the first ten alone
      // The column's search (columnFind), beside its name once the head can sort.
      var th = box.querySelector('thead th'), tries = 0;
      var hold = function (on) { Array.prototype.forEach.call(th.parentNode.cells, function (c) { c.style.width = on ? c.getBoundingClientRect().width + 'px' : ''; }); };
      var add = function () {
        if (!body.contains(th)) return;
        if (!th.querySelector('.cc-mx-sort') && tries++ < 20) { setTimeout(add, 16); return; }
        columnFind(th, 'Find a ' + what, { input: function (w) { S.word = w; show(); }, hold: hold, keep: function (t) { return box.contains(t); } });
      };
      setTimeout(add, 0);
      return box;
    };
    // The files Export offers, over the time range chosen and for the product chosen: every day's counts as the chart draws
    // them, then a row for each product, component and token, with its first and last day of the range side by side. How
    // many places a component or a token has is only known for today, and its column says so.
    var ends = function (p, m) { if (!OVER) return []; var s = usageSeries(OVER, [p.key], m, S.r); return [s[0].v, s[s.length - 1].v]; };
    // How many of the products chosen used a component or a token on the range's first and last day.
    var usersAt = function (kind, names) {
      if (!OVER) return function () { return []; };
      var line = usageSeries(OVER, null, 'places', S.r), at = {}; names.forEach(function (n, i) { at[n] = i; });
      var days = [line[0].d, line[line.length - 1].d].map(function (d) { return OVER.days.indexOf(d); });
      var ps = OVER.products.filter(inView);
      return function (name) { return days.map(function (d) { return ps.filter(function (p) { var run = null; (p[kind] || []).forEach(function (x) { if (x[0] <= d) run = x; }); return run && run[1].indexOf(at[name]) >= 0; }).length; }); };
    };
    var both = function (word) { return OVER ? [word + ' on ' + S.r.from, word + ' on ' + S.r.to] : []; };
    var EXPORTS = {
      day: function () {
        var all = linesNow(), per = OVER.products.filter(inView).flatMap(function (p) { return [['places', 'component uses']].concat(p.tokens ? [['tokens', 'token uses']] : []).map(function (m) { return [p.name + ', ' + m[1], usageSeries(OVER, [p.key], m[0], S.r)]; }); });
        return [['Date'].concat(PARTS.map(function (l) { return l[1]; }), per.map(function (x) { return x[0]; }))].concat(all.components.map(function (w, i) { return [w.d].concat(PARTS.map(function (l) { return all[l[0]][i].v; }), per.map(function (x) { return x[1][i].v; })); }));
      },
      product: function () { return [['Product', 'Version', 'Releases behind'].concat(both('Times components used'), both('Hardcoded'), both('Rebuilt'), OVER ? ['Times tokens used today'] : ['Times components used', 'Hardcoded', 'Rebuilt', 'Times tokens used'])].concat(chosen().map(function (p) { return [p.name, p.uses || (p.installs ? p.installs.short : ''), p.gap ? p.gap.minors + p.gap.majors : 0].concat(OVER ? ends(p, 'places').concat(ends(p, 'hardcoded'), ends(p, 'own')) : [p.places ? usageSum(p.places) : '', p.hardcoded ? p.hardcoded.length : '', p.own ? p.own.length : ''], [p.tokens ? usageSum(p.tokens) : '']); })); },
      component: function () { var at = usersAt('usedComponents', OVER ? OVER.names.components : []); return [['Component', 'Version', 'Products behind today'].concat(both('Products'), OVER ? [] : ['Products'], ['Times used today', 'Products changing it today', 'Rebuilt today', 'Deprecated', 'Use instead'])].concat(rowsOf(counts()).filter(function (x) { return x.type === 'component' && !x.outside; }).map(function (x) { return [x.name, compVersion(x.name), behindOn(x.name, chosen()).length].concat(OVER ? at(x.name) : [x.by.filter(Boolean).length], [x.n, x.ga ? x.ga.products : 0, x.own, x.retired ? 'Yes' : 'No', (x.retired && x.retired.instead) || '']); })); },
      token: function () { var at = usersAt('usedTokens', OVER ? OVER.names.tokens || NOW.tokens : []); return [['Token'].concat(both('Products typing it'), OVER ? [] : ['Products typing it'], ['Times used today', 'Products changing it today', 'Hardcoded today'])].concat(rowsOf(counts()).filter(function (x) { return x.type === 'token'; }).map(function (x) { return [x.name].concat(OVER ? at(x.name) : [x.by.filter(Boolean).length], [x.n, x.ga ? x.ga.products : 0, has('hardcoded') ? x.hand.length : '']); })); },
      outside: function () {
        var spot = function (w) { return w.file ? w.file + ':' + w.line : 'Line ' + w.line; };
        return [['Product', 'What', 'Name or value', 'Times', 'Token to use', 'Where']].concat(chosen().flatMap(function (p) {
          return (p.hardcoded || []).map(function (h) { return [p.name, 'Hardcoded', h.value, 1, h.token, spot(h)]; })
            .concat((p.outside || []).map(function (o) { return [p.name, 'Custom', '.' + o.name, o.places.length, '', o.places.map(spot).join(o.places[0] && o.places[0].file ? ', ' : ' ')]; }))
            .concat(detachesOf(p).map(function (d) { return [p.name, 'Detached', d.name, 1, '', d.at]; }))
            .concat((p.own || []).map(function (o) { return [p.name, 'Rebuilt', o.comp, 1, '', o.classes.map(function (c) { return '.' + c; }).join(' ')]; }));
        }));
      }
    };
    var open = function (tr) {
      if (!tr) return;
      if (tr.hasAttribute('data-use')) useOf(tr.getAttribute('data-use'), tr);
      else if (tr.hasAttribute('data-token')) tokenUse(tr.getAttribute('data-token'), tr);
      else if (tr.hasAttribute('data-piece')) pieceOf(tr.getAttribute('data-piece'), tr);
      else if (tr.hasAttribute('data-detached')) detachOf(tr.getAttribute('data-detached'), tr);
    };
    var ROW = 'tr[data-use], tr[data-token], tr[data-piece], tr[data-detached]';
    body.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; open(e.target.closest(ROW)); });
    body.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest(ROW); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
    function draw() {
      // Drawn again where it is: the page keeps its place however much shorter the new list is.
      var page = document.scrollingElement, y = page.scrollTop;
      body.style.minHeight = body.offsetHeight + 'px';
      var n = counts();
      pickProduct(n); sayRange();
      body.innerHTML = '';
      S.word = '';
      if (PRODS.length) body.appendChild(cards(n));
      if (chartOff) chartOff();
      var strips = OVER ? stripsNow() : null; if (strips && strips.list.length) body.appendChild(progress(strips));   // a status not counted day by day has nothing to draw
      // Counted once so far, or in files with no history: the day it was, and when the chart starts.
      var counted = String((NOW && NOW.counted) || (DATA.built || {}).at || '').slice(0, 10);
      if (!OVER && PRODS.length && /^\d{4}-\d{2}-\d{2}$/.test(counted)) body.insertAdjacentHTML('beforeend', '<p class="cc-under cc-usage-counted">Counted ' + esc(usageDay(counted) + ', ' + counted.slice(0, 4)) + '. The chart starts with the next count on another day.</p>');
      body.appendChild(table(n));
      body.style.minHeight = y ? Math.max(0, window.innerHeight - body.getBoundingClientRect().top - page.scrollTop + y) + 'px' : '';
      if (page.scrollTop !== y) page.scrollTop = y;
    }
    draw();
    // Opened by its address before the Tokens page is ready: the names that open there are drawn once it is.
    if (!window.CC_TK) setTimeout(function () { if (window.CC_TK && sec.isConnected) draw(); }, 0);
  })();
  // Activity: every change in one table, newest first, a row each, with its date and time, who did it and what it
  // affects: the code's commits (the issues each names, the release it shipped in), what each read of Figma changed in a
  // component, the intent layer's commits, and what the team decided (a component, a pattern, a template, a foundation,
  // the system), what it ruled out and why. Chips show one type of change (each row tagged with which).
  var CHANGES = [];
  COMPONENTS.forEach(function (c) { (c.changelog || []).forEach(function (r) { CHANGES.push({ comp: c.name, r: r }); }); });
  // Everything the developers did, release by release (DATA.releaseLog: every commit, whatever it changed); without it,
  // the commits that changed a component, from the components' changelogs.
  var RLOG = DATA.releaseLog || [];
  var DECISIONS = (DATA.decisions || []).slice();
  // The contracts' changes and what a Figma branch would change open it too, alone as much as with the rest.
  // What a build found moved, with what happened to the themes made or changed in this page (CC.themes.log, the theme
  // editor's). One it made whose file is gone is said by the page itself where it was deleted here.
  function valuesMoved() {
    var T = window.CC && window.CC.themes, mine = T ? T.log() : [];
    return (DATA.valueChanges || []).filter(function (b) { return !b.made || T && !mine.some(function (x) { return x.made === b.made; }); }).concat(mine);
  }
  if (CHANGES.length || RLOG.length || DECISIONS.length || FCH.length || (DATA.intentChanges || []).length || (DATA.contractChanges || []).length || (DATA.valueChanges || []).length || DATA.figmaBranchChanges) {
    hr(); navLink('history');
    // Named History again, in the Activity area (the owner's, 3 December 2026), at its address #history. Its table is drawn the first time the page
    // opens, never as the guide loads: on a large system it held 48,000 of the page's 67,000 elements, built for a page
    // most visits never open (the owner's, 1 December 2026: the guide must feel like an app).
    var historySec = section('history', 'System', 'Activity', '');
    lazyDraw(historySec, function () { historyTable(historySec); historyStarts(historySec); })();
  }
  // A theme made, changed or taken out in the page: Activity is drawn again with it, on the filters it was on.
  (function () {
    var said = '[]';
    document.addEventListener('cc-themes', function () {
      var T = window.CC && window.CC.themes, sec = document.getElementById('history'), now = T && JSON.stringify(T.log()); if (!now || now === said || !sec) return; said = now;
      lazyDraw(sec, function () {
        (sec._offs || []).splice(0).forEach(function (off) { off(); });
        Array.prototype.slice.call(sec.children).forEach(function (x) { if (x.tagName !== 'H2' && !x.matches('.cc-section-badge')) x.remove(); });   // its title and the label over it stay
        historyTable(sec); historyStarts(sec);
        var q = new URLSearchParams(location.hash.split('?')[1] || ''); [['show', 'data-chip'], ['in', 'data-pb-in']].forEach(function (f) { var k = pageNow() === 'history' && q.get(f[0]), o = k && Array.prototype.filter.call(sec.querySelectorAll('.cc-todo-head [' + f[1] + ']'), function (x) { return x.getAttribute(f[1]) === k; })[0]; if (o) o.click(); });
      })();
    });
  })();
  if (!document.getElementById('history')) emptyPage('history', null, 'Activity', 'History', 'No changes yet', 'Who changed what in the system, and when. The first change to Figma or the code shows here.', null);
  // Every change in the order Activity reads them: the code's releases, the decisions of each day, each read of Figma
  // and each change of the intent layer, a group each.
  function historyOrder() {
    // The components each commit changed, from their changelogs.
    var compsOf = {};
    CHANGES.forEach(function (x) { var k = x.r.sha || x.r.subject, l = compsOf[k] = compsOf[k] || []; if (l.indexOf(x.comp) < 0) l.push(x.comp); });
    var newestFirst = function (a, b) { return String(b.r.date) > String(a.r.date) ? 1 : String(b.r.date) < String(a.r.date) ? -1 : 0; };
    var order = [];
    if (RLOG.length) order = RLOG.map(function (g) {
      var commits = (g.commits || []).map(function (r) { return { r: r, comps: compsOf[r.sha] || [] }; }).sort(newestFirst);
      return { k: g.release || '', on: g.releasedAt || '', at: commits.length ? String(commits[0].r.date) : '', commits: commits };
    }).filter(function (g) { return g.commits.length; });
    else {
      var rel = {}, seen = {};
      CHANGES.forEach(function (x) { var k = x.r.release || '', id = x.r.sha || x.r.subject; if (!rel[k]) { rel[k] = { k: k, commits: [], at: '' }; order.push(rel[k]); } if (!seen[id]) { seen[id] = 1; rel[k].commits.push({ r: x.r, comps: compsOf[id] }); } if (String(x.r.date) > rel[k].at) rel[k].at = String(x.r.date); if (x.r.releasedAt) rel[k].on = String(x.r.releasedAt); });
      order.forEach(function (g) { g.commits.sort(newestFirst); });
    }
    order.sort(releaseOrder);
    // The decisions of each day, a card of their own: a decision has no code version, so it is dated, never released.
    var byDay = {};
    DECISIONS.forEach(function (d) {
      var at = dayKey(d.at || ''), home = byDay[at];
      if (!home) { home = byDay[at] = { k: '', on: '', at: at, commits: [], day: at, decisions: [] }; order.push(home); }
      home.decisions.push(d);
    });
    // Each read of Figma that changed what it says of a component: one row a read (the commit that saved it), the
    // components it changed and what changed in each, in the release that holds it. Its commit is not a code row too.
    var FIGMA = {}, figmaReads = [];
    COMPONENTS.forEach(function (c) { (c.figmaLog || []).forEach(function (r) {
      var k = r.sha || r.subject, x = FIGMA[k];
      if (!x) { x = FIGMA[k] = { r: r, comps: [] }; figmaReads.push(x); }
      x.comps.push({ name: c.name, changed: r.changed || [], editors: r.editors || [], maybe: r.editorsMaybe || [] });
    }); });
    order.forEach(function (g) { g.commits = g.commits.filter(function (x) { return !FIGMA[x.r.sha || x.r.subject]; }); });
    // A read of Figma is a release of the design: a card of its own, beside the code's releases, newest first by date.
    figmaReads.sort(newestFirst).forEach(function (x, i) { order.push({ k: '', on: '', at: String(x.r.date), commits: [], read: x, firstRead: i === figmaReads.length - 1 }); });
    // Each change read from the intent layer (DATA.intentChanges): a card of its own too, dated by its commit, with the
    // pages it changed and the components they document.
    (DATA.intentChanges || []).forEach(function (x) { order.push({ k: '', on: '', at: String(x.at || ''), commits: [], layer: x }); });
    return order.filter(function (g) { return g.commits.length || g.read || g.layer || (g.decisions || []).length; });
  }
  // Activity's one table, built here for the Activity page and for a component's Activity area alike (the owner's, 16
  // November 2026: a component's area is the page of the same name, filtered to it). wn: where it goes, its chips at its
  // top. only: a component's name, its table then the changes that affect it alone. before: what the table goes above.
  // Returns the table's box, or null when no change is left.
  // Where Activity begins when this copy of the repository is younger than the system: said under its table, so the first
  // row never reads as the system's first change.
  function historyStarts(sec) {
    var h = DATA.historyStart; if (!h || !h.at) return;
    var p = document.createElement('p'); p.className = 'cc-template-note'; p.setAttribute('data-history-start', '');
    p.textContent = 'Activity starts on ' + dayShort(h.at) + ', where this copy of the repository begins. The system is older than that. ' + (h.why === 'shallow' ? 'Fetch the rest with git fetch --unshallow, then build again.' : 'Build from the system\u2019s own repository to have the rest.');
    sec.appendChild(p);
  }
  function historyTable(wn, only, before) {
    var hear = function (type, fn, how) { wn.addEventListener(type, fn, how); (wn._offs = wn._offs || []).push(function () { wn.removeEventListener(type, fn, how); }); };   // let go when it is drawn again
    var order = historyOrder();
    // A component's own: only the commits that changed it, so an issue counts its commits as this table shows them.
    if (only) order.forEach(function (g) { g.commits = g.commits.filter(function (x) { return (x.comps || []).indexOf(only) >= 0; }); });
    // One table, a row each, newest first: a commit to the code, what a read of Figma changed in a component, a commit to
    // the intent layer, a decision. Its date and time, its type, what it did, what it affects, who did it (last, so the
    // rows of one moment run unbroken across What and Affects). The chips show
    // one type; a ticket's count of commits shows that ticket's alone.
    // The components a change affects: links the table turns into pills (pillLinks), the first five shown, the rest one
    // click away ("9 more").
    // The rest of a list behind pillsMore, one for the whole guide (00-start.js).
    var pillsHTML = function (names, area) {
      return names.map(function (n, i) { return '<a href="#' + esc(cid(n)) + (area ? '/' + area : '') + '"' + (i >= PILLS_SHOWN ? ' hidden' : '') + '>' + esc(n) + '</a>'; }).join(' ') +
        // The rest one click away, a pill as the ones beside it (their height, their words' size).
        (names.length > PILLS_SHOWN ? ' ' + pillsMore(names.length - PILLS_SHOWN) : '');
    };
    // The tokens a change moved, the same way: each by the one name the page gives a token, whichever side it moved on, and
    // linked to its own panel while the system has it. A system can move thousands at once, so those behind "N more" are
    // drawn only when asked for.
    var TOK_AT = null, tokAt = function (n) {   // a token's name on either side -> { say, key }
      if (!TOK_AT) { TOK_AT = Object.create(null); (DATA.allVars || []).forEach(function (v) {
        var flat = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }, say = /^--/.test(v.var || '') && flat(v.var) === flat(v.figma) ? v.var : tkCodeOf(v.figma), at = { say: say, key: v.figma };
        TOK_AT[v.figma] = at; if (!TOK_AT[say]) TOK_AT[say] = at;
      }); }
      return TOK_AT[n] || { say: tkCodeOf(n), key: null };
    };
    var toksOf = function (e) { var had = Object.create(null); return e ? (e.names || []).concat((e.items || []).map(function (x) { return x.name; })).map(function (n) { return tokAt(n).say; }).filter(function (n) { return !had[n] && (had[n] = 1); }).sort() : []; };
    var tokPill = function (n) { var k = tokAt(n).key; return k ? '<a href="#tokens?panel=' + esc(encodeURIComponent('tk:' + k)) + '">' + esc(n) + '</a>' : namePill(n); };
    var tokPills = function (names) {
      if (!names.length) return '';
      if (names.length > PILLS_SHOWN) LOG_TOKENS.push(names.slice(PILLS_SHOWN).map(tokPill));
      return '<span class="cc-il-codes">' + names.slice(0, PILLS_SHOWN).map(tokPill).join(' ') + (names.length > PILLS_SHOWN ? ' ' + pillsMore(names.length - PILLS_SHOWN, 'data-log-tokens="' + (LOG_TOKENS.length - 1) + '"') : '') + '</span>';
    };
    // What changed in Figma, said plainly: a property's name without the word, a text's old and new words quoted.
    var figmaChange = function (t) {
      t = String(t).replace(/^property /, '');
      var m = /^(.+?) (TEXT|BOOLEAN|VARIANT|INSTANCE_SWAP|SLOT)(?: · (.*))? → (?:TEXT|BOOLEAN|VARIANT|INSTANCE_SWAP|SLOT)(?: · (.*))?$/.exec(t);
      return m ? m[1] + ' "' + (m[3] || '') + '" → "' + (m[4] || '') + '"' : t;
    };
    // A name in a sentence, the one pill the whole guide sets names in (.cc-name), and a list of names as Tasks shows one:
    // five pills, the rest behind a chevron pill (the owner's, 14 November 2026).
    var pill = namePill;
    var pillList = namePills;
    // One change Figma made, its name a pill: "showLabel added", a property's values "a" → "b".
    // Its name and its values pills too: "breakpoint" "a" → "b", "showIcon" renamed "Show Icon" (the owner's, 15 November 2026).
    var figmaChangeHTML = function (t) {
      var s0 = figmaChange(t), val = function (v) { return v ? pill(v) : quiet('nothing'); };
      var ch = /^(.+?) "(.*)" → "(.*)"$/.exec(s0); if (ch) return pill(ch[1]) + ' ' + val(ch[2]) + ' → ' + val(ch[3]);
      var rn = /^(.+?) renamed (.+)$/.exec(s0); if (rn) return pill(rn[1]) + ' renamed ' + pill(rn[2]);
      var ad = /^property (.+) (added|removed)$/.exec(String(t)); if (ad) return pill(ad[1]) + ' ' + ad[2];   // a name of several words is one name
      var m = /^(?!and\b)(\S+)(\s[\s\S]*)$/.exec(s0); return m ? pill(m[1]) + esc(m[2]) : esc(s0);
    };
    // A read's changes to one component: the first few, the rest behind the chevron pill every list on the page uses.
    var CHANGES_SHOWN = 4;
    var figmaChangesHTML = function (list) {
      return '<div class="cc-log-changes">' + list.map(function (t, i) { return '<p class="cc-il-line"' + (i >= CHANGES_SHOWN ? ' hidden' : '') + '>' + figmaChangeHTML(t) + '</p>'; }).join('') +
        (list.length > CHANGES_SHOWN ? pillsMore(list.length - CHANGES_SHOWN) : '') + '</div>';
    };
    var isFirst = function (c) { return c.changed.length === 1 && /first time/.test(c.changed[0]); };
    var line = function (html) { return '<p class="cc-il-line">' + html + '</p>'; };
    var quiet = function (text) { return '<span class="pg-log-date">' + text + '</span>'; };
    var shaLink = function (url, short) { return url ? '<a class="cc-uses-link" href="' + esc(url) + '" target="_blank" rel="noopener"><code>' + esc(short) + '</code></a>' : '<code>' + esc(short) + '</code>'; };
    // Who did it (who-did-it.mjs): its own column, the names alone (the column says Done by), one a line. One person
    // under two names on the page (an account's qa.lead, the QA Lead it signs with) is said by the name they sign
    // with. A row nobody is known for leaves it empty.
    var nameKey = function (n) { return String(n).toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim(); };
    // What no person did is said in words anyone knows, one a page kept from before ("a pipeline", "the schedule") too.
    var AUTO = { 'a pipeline': 'Automation', 'a pipeline trigger': 'Automation', 'the pipeline': 'Automation', 'the trigger': 'Automation', 'the schedule': 'Scheduled automation' };
    var namesOf = function (b) { return String(b || '').replace(/^Done by /, '').split(', ').map(function (n) { return n.replace(/^[^·]+?(?= · |$)/, function (w) { return Object.hasOwn(AUTO, w) ? AUTO[w] : w; }); }).map(function (n) { return n.trim(); }).filter(Boolean); };
    var signed = {};
    var learn = function (b) { namesOf(b).forEach(function (n) { n.split(' · pushed by ').forEach(function (p) { var k = nameKey(p); if (!signed[k] || (!/\s/.test(signed[k]) && /\s/.test(p))) signed[k] = p; }); }); };
    var whoList = function (bys) {
      var list = [];
      bys.forEach(function (b) { namesOf(b).forEach(function (n) { n = n.split(' · pushed by ').map(function (p) { return signed[nameKey(p)] || p; }).join(' · pushed by '); if (list.indexOf(n) < 0) list.push(n); }); });
      return list;
    };
    var whoCell = function (bys) { return '<td class="cc-log-who">' + whoList(bys).map(function (n) { return line(esc(n)); }).join('') + '</td>'; };
    // Its day, and its time where it has one, as the reader's clock says it.
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    // The release the change shipped in, under the day it was made: the column that already answers when, and the
    // page's own version tag, so a release reads the same here as it does beside the system's name. A change no
    // release holds yet, and everything that ships in none (a read of Figma, a decision), simply has no tag.
    var shippedIn = function (rel) { return rel && rel.k ? line(releaseTag(rel.k, false, rel)) : ''; };
    var dateCell = function (at, rel) {
      var s = String(at || ''), t = atOf(s).getTime(), tag = shippedIn(rel);
      if (!/T\d/.test(s) || isNaN(t)) return '<td class="cc-log-when">' + line(esc(s.slice(0, 10))) + tag + '</td>';
      var d = new Date(t);
      // The day and its time on one line, the release under them when there is one (the owner's, 11 November 2026).
      return '<td class="cc-log-when">' + line(when(d)) + tag + '</td>';
    };
    var ROWS = [];
    // group: rows of one moment (a read of Figma, the decisions a person gave one day) share their Date, Type and Done by.
    // names: the components it affects, for a component's own Activity.
    // key: the panel the row opens where it has one (a change made in Figma), nothing where the row is the whole of it.
    // did: what was done, for the Action column and the timeline: { act, said (one line, html), more (its details), place
    // (where it was saved), tokens (it changed tokens), toks (their names) }.
    var add = function (at, chip, type, what, bys, affects, tickets, group, release, names, key, did) { did = did || {}; (bys || []).forEach(learn); ROWS.push({ theme: did.theme || null, lane: did.lane || '', act: did.act || 'Updated', part: did.part || '', said: did.said || '', more: did.more || '', place: did.place || '', tokens: !!did.tokens || !!(did.toks || []).length, toks: did.toks || [], tokSet: (did.toks || []).reduce(function (o, n) { o[n] = 1; return o; }, Object.create(null)), at: String(at || ''), chip: chip, type: type, what: what, bys: bys || [], affects: affects, tickets: tickets || [], group: group || null, release: release || null, names: names || [], key: key || null }); };
    // The code: each commit, the issues it names (each linked, with how many commits it has when more than one), what it
    // says, and the release it shipped in, once it has shipped.
    var ticketsOf = function (r) { return r.tickets || (r.ticket ? [{ ticket: r.ticket, ticketUrl: r.ticketUrl }] : []); };
    var commitsOf = {};
    order.forEach(function (g) { g.commits.forEach(function (x) { ticketsOf(x.r).forEach(function (t) { commitsOf[t.ticket] = (commitsOf[t.ticket] || 0) + 1; }); }); });
    var ticketLine = function (r) {
      var ts = ticketsOf(r);
      if (!ts.length) return line(quiet(r.request ? requestLink(r.request) : 'No issue'));
      return line(ts.map(function (t) {
        var name = t.ticketUrl ? '<a class="cc-uses-link" href="' + esc(t.ticketUrl) + '" target="_blank" rel="noopener">' + esc(t.ticket) + '</a>' : esc(t.ticket);
        var n = commitsOf[t.ticket] || 0;
        return name + (n > 1 ? ' ' + quiet('· <button type="button" class="cc-log-only" data-ticket="' + esc(t.ticket) + '">' + n + ' commits</button>') : '');
      }).join('  '));
    };
    var releaseOf = function (g, r) {
      // A commit no release holds yet: nothing to show (only a release is worth a tag).
      if (!g.k) return null;
      return { k: g.k, on: g.on || '', url: releaseUrl(r.url, g.k) };
    };
    // The values a change moved, each with what it was: the first few, the rest behind the chevron pill.
    var val = function (v) { return v === '' || v == null ? quiet('nothing') : pill(v); };
    var moved = function (x) { return pill(x.name) + (x.mode ? ' ' + quiet(esc('in ' + capital(x.mode))) : '') + (x.change === 'changed' ? ' ' + val(x.from) + ' → ' + val(x.to) : x.change === 'added' ? ' added' + (x.to != null ? ', ' + pill(x.to) : '') : ' removed' + (x.from != null ? ', it was ' + pill(x.from) : '')); };
    var saidList = function (l, one) { return l.length ? '<div class="cc-log-changes">' + l.map(function (x, i) { return '<p class="cc-il-line"' + (i >= CHANGES_SHOWN ? ' hidden' : '') + '>' + one(x) + '</p>'; }).join('') + (l.length > CHANGES_SHOWN ? pillsMore(l.length - CHANGES_SHOWN) : '') + '</div>' : ''; };
    var movedList = function (t) { return saidList(t.items, moved) + (t.total > t.items.length ? line(quiet('The first ' + t.items.length + ' of ' + t.total)) : ''); };
    // The system's own values are a theme too, the one every other starts from: said so where it has others.
    var OWN = ((DATA.brands && DATA.brands.list) || []).length ? { label: themeName(''), brand: brandKey('') } : null;
    var readBy = {}; (DATA.valueChanges || []).forEach(function (b) { if (b.sha && b.source === 'figma') readBy[b.sha] = 1; });
    var noWho = function (r) { var o = {}; for (var k in r) o[k] = r[k]; o.by = null; return o; };
    order.forEach(function (g) { g.commits.forEach(function (x) {
      var r = x.r, comps = (x.comps || []).slice().sort();
      // The tokens it moved are named, so the count of them it stands for is not said beside them.
      var toks = toksOf(r.tokens), where = (r.where || []).filter(function (w) { return !(toks.length && w.kind === 'tokens'); });
      var affects = [comps.length ? pillsHTML(comps) : '', tokPills(toks), where.length ? whereHTML(where) : ''].filter(Boolean).join(' ');
      if (!r.wroteOnly && !(readBy[r.sha] && (r.where || []).every(function (w) { return w.kind === 'figma'; }))) add(r.date, 'code', 'Code', ticketLine(r) + line(commitLine(noWho(r))) + (r.tokens ? line(quiet(plural(r.tokens.total, 'token', 'tokens') + ' changed')) + movedList(r.tokens) : ''), [r.by], (r.tokens && OWN ? line(quiet(esc(OWN.label))) : '') + affects || quiet('The whole system'), ticketsOf(r).map(function (t) { return t.ticket; }), null, releaseOf(g, r), comps, null, { said: esc(r.subject || ''), more: (ticketsOf(r).length ? ticketLine(r) : '') + (r.tokens ? movedList(r.tokens) : ''), place: line(quiet('Commit ') + shaLink(r.url, r.short || String(r.sha || '').slice(0, 7))), toks: toks, theme: r.tokens && OWN && OWN.brand, tokens: !!r.tokens || (r.where || []).some(function (w) { return w.kind === 'tokens'; }) });
      // The pages it wrote, under Documentation or the intent layer, each a row of its own: the code beside them is another
      // change. A page about a component affects it, and one about none is named.
      [['intent', 'Intent layer'], ['docs', 'Documentation']].forEach(function (k) {
        var w = r[k[0]]; if (!w) return;
        var pages = line(quiet(plural(w.pages.length, 'page', 'pages') + ' written: ') + pillList(w.pages));
        add(r.date, 'docs', k[1], (r.wroteOnly ? ticketLine(r) : '') + line(commitLine(noWho(r))) + pages, [r.by], w.components.length ? pillsHTML(w.components) : quiet('The whole system'), r.wroteOnly ? ticketsOf(r).map(function (t) { return t.ticket; }) : null, null, releaseOf(g, r), w.components, null, { part: k[0] === 'docs' ? 'page' : 'intent', said: esc(r.subject || ''), more: pages, place: line(quiet('Commit ') + shaLink(r.url, r.short || String(r.sha || '').slice(0, 7))) });
      });
    }); });
    // Figma: what each read changed in each component, a row each; the components read for the first time, one row.
    // Who did it: the people who changed that component in Figma (figma-versions.mjs, componentAuthors), never whoever
    // ran the read or rebuilt the page: a read only brings the change in. A read that could not tell names nobody.
    var figmaBys = function (c) { return (c.editors || []).filter(function (b, i, a) { return b && a.indexOf(b) === i; }); };
    // Who changed it, when the read could not tell: nobody is named, and the row says how many people saved the file
    // between the reads (16 December 2026: naming them all put everyone on every row).
    // Why the day a component was made is not said, when the token is the reason.
    var notDated = function (names) { var why = names.some(function (n) { return madeIn[n]; }) ? '' : DATA.figmaToken ? DATA.figmaToken.says : DATA.noFigmaToken ? 'Figma gives it only with a FIGMA_TOKEN' : ''; return why ? line(quiet('The day it was made in Figma is not known. ' + esc(why) + '.')) : ''; };
    var figmaNotKnown = function (c) { var n = (c.maybe || []).length; return !figmaBys(c).length && n > 1 ? line(quiet('Who changed it is not known: ' + n + ' people saved the file between these reads.')) : ''; };
    // When each was made (figma-created.mjs), by who saved the version that first held it: those made in one save are one row
    var madeIn = {}, madeAt = {};
    COMPONENTS.forEach(function (c) { var m = c.figmaCreated; if (!m) return; madeIn[c.name] = m; if (m.at) (madeAt[m.at] = madeAt[m.at] || { by: m.by, names: [] }).names.push(c.name); });
    Object.keys(madeAt).forEach(function (at) { var m = madeAt[at], names = m.names.sort(); add(at, 'figma', 'Figma', line('Created in Figma'), m.by ? [m.by] : [], pillsHTML(names, 'history'), null, 'created:' + at, null, names, null, { act: 'Created', said: 'Created in Figma' }); });
    order.forEach(function (g) {
      if (!g.read) return;
      var x = g.read, saved = line(quiet('Saved in ') + shaLink(x.r.url, x.r.short || ''));
      x.comps.filter(function (c) { return !isFirst(c); }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }).forEach(function (c) { add(x.r.date, 'figma', 'Figma', saved + figmaChangesHTML(c.changed) + figmaNotKnown(c), figmaBys(c), pillsHTML([c.name], 'history'), null, 'figma:' + (x.r.sha || x.r.date), null, [c.name], null, { said: c.changed.length === 1 ? figmaChangeHTML(c.changed[0]) : esc(c.changed.length + ' changes'), more: (c.changed.length > 1 ? figmaChangesHTML(c.changed) : '') + figmaNotKnown(c), place: saved }); });
      // The first time the engine looked says nothing of when a component was made: one whose day is known is a row of its own, on that day
      var first = x.comps.filter(isFirst).map(function (c) { return c.name; }).filter(function (n) { return !(madeIn[n] && madeIn[n].at); }).sort();
      var older = first.map(function (n) { return madeIn[n] && madeIn[n].before; }).filter(Boolean)[0];
      var day0 = older && first.every(function (n) { return madeIn[n]; }) ? line(quiet('Made before ' + esc(dayShort(older)) + ', the oldest version Figma keeps')) : notDated(first);
      if (first.length) add(x.r.date, 'figma', 'Figma', saved + line('Read for the first time') + day0, [], pillsHTML(first, 'history'), null, 'figma:' + (x.r.sha || x.r.date), null, first, null, { act: 'First read', said: 'Read for the first time', more: day0, place: saved });
    });
    // The comments left on a component in Figma (figma-comments.mjs): a thread a row, what it says, its replies, and
    // whether it is resolved; who wrote it and who answered. No link to the file: only a Figma task carries one.
    COMPONENTS.forEach(function (c) { (c.figmaComments || []).forEach(function (t) {
      var said = esc('“' + t.text + '”') + ((t.replies || []).length ? ' ' + quiet(t.replies.length + ' repl' + (t.replies.length === 1 ? 'y' : 'ies')) : '') + ' ' + quiet(t.resolved ? 'Resolved' : 'Open');
      var bys = [t.by].concat((t.replies || []).map(function (r) { return r.by; })).filter(function (b, i, a) { return b && a.indexOf(b) === i; });
      add(t.at, 'figma', 'Figma comment', line(said), bys, pillsHTML([c.name], 'history'), null, 'comment:' + c.name + ':' + t.at, null, [c.name], null, { act: 'Commented', said: said });
    }); });
    // Each change made to a component in Figma through the engine (component-change.mjs): what was asked, its status
    // (waiting to be made, made as said, not as said, taken back) and the component it changes. The row opens its
    // before and after in the side panel, as its own page once did.
    FCH.forEach(function (x) { add(x.at, 'figma', 'Change in Figma', fcWhat(x), fcWho(x), pillsHTML([x.component], 'history'), null, null, null, [x.component], fcKey(x), { act: 'Change asked' }); });
    // The intent layer: each commit, what it says, the pages it changed (those of no component named), and the commit.
    // A change the engine sent in parts (GitLab refuses one commit that large: "… (part 2 of 3)") is one change: one row,
    // its pages and files together, each of its commits named.
    var layers = [], partOf = function (x) { var m = /^(.*) \(part (\d+) of (\d+)\)$/.exec(String(x.says || '')); return m ? { base: m[1], k: +m[2], n: +m[3] } : null; };
    order.forEach(function (g) {
      if (!g.layer) return;
      var x = g.layer, p = partOf(x), last = layers[layers.length - 1];
      var one = { at: x.at, says: p ? p.base : x.says, by: x.by, pages: x.pages.slice(), components: x.components.slice(), alone: x.alone ? x.alone.slice() : null, added: Array.isArray(x.added) ? x.added.slice() : null, files: x.files || 0, commits: x.to ? [{ to: x.to, url: x.url, k: p ? p.k : 0 }] : [], key: p ? p.base + '|' + (x.by || '') + '|' + p.n : null };
      if (one.key && last && last.key === one.key) {
        one.pages.forEach(function (n) { if (last.pages.indexOf(n) < 0) last.pages.push(n); });
        one.components.forEach(function (n) { if (last.components.indexOf(n) < 0) last.components.push(n); });
        if (one.alone && last.alone) one.alone.forEach(function (n) { if (last.alone.indexOf(n) < 0) last.alone.push(n); });
        if (one.added && last.added) one.added.forEach(function (n) { if (last.added.indexOf(n) < 0) last.added.push(n); }); else last.added = null;   // one part not known: not known for the whole
        last.files += one.files; last.commits = last.commits.concat(one.commits); if (String(one.at) > String(last.at)) last.at = one.at;
        return;
      }
      layers.push(one);
    });
    // The pages a change touched, in counts by kind on one line: its components' pages counted (they are under Affects),
    // the other pages named while they are few, the token pages counted (each one's name is its token); every other name
    // one click away (the chevron pill), never a list of a thousand names in a row of the table (the owner's, 11 November 2026).
    // comps: the names among them that document a component.
    var pagesSaid = function (all, comps) {
      comps = comps || [];
      var ofComp = all.filter(function (n) { return comps.indexOf(n) >= 0; }), names = all.filter(function (n) { return comps.indexOf(n) < 0; });
      var tokens = names.filter(function (n) { return /^--/.test(n); }), pages = names.filter(function (n) { return !/^--/.test(n); });
      var said = [];
      if (ofComp.length) said.push(plural(ofComp.length, 'component page', 'component pages'));
      if (pages.length) said.push(plural(pages.length, 'page', 'pages'));
      if (tokens.length) said.push(plural(tokens.length, 'token page', 'token pages'));
      // Every name it changed (no component's), as pills: five, the rest behind the chevron pill Tasks uses.
      return '<span class="cc-log-also">' + esc(said.join(' and ')) + '</span>' + (names.length ? pillList(names) : '');
    };
    layers.forEach(function (x) {
      x.components.sort(); x.commits.sort(function (a, b) { return a.k - b.k; });
      // The pages that document no component, named here: the others are under Affects, as their components. A page is
      // known by what documents it (the build's match), never by its name, which is rarely the component's (Table Body
      // Cell Tooltip documents table/Cell/tooltip). A guide built before the match was kept falls back on the name.
      var others = x.alone || x.pages.filter(function (p) { return !x.components.some(function (n) { return n.toLowerCase().replace(/[^a-z0-9]/g, '') === String(p).toLowerCase().replace(/[^a-z0-9]/g, ''); }); });
      var count = x.pages.length ? plural(x.pages.length, 'page', 'pages') + ' changed' : plural(x.files || 0, 'file', 'files') + ' changed, none of them a page';
      // The count under the commit's own words, unless they say it already ("… 16 pages changed …").
      var saysCount = x.says && String(x.says).indexOf(count.split(',')[0]) >= 0;
      // What it added apart from what it changed, each on its own line, when the reader knows which pages it made; a
      // change read before that says the count, and the pages of no component as Also changed.
      var comps = x.pages.filter(function (p) { return others.indexOf(p) < 0; });
      var split = x.added && x.pages.length ? (function () {
        var made = x.pages.filter(function (p) { return x.added.indexOf(p) >= 0; }), edited = x.pages.filter(function (p) { return x.added.indexOf(p) < 0; });
        return (made.length ? line(quiet('Added: ') + pagesSaid(made, comps)) : '') + (edited.length ? line(quiet('Changed: ') + pagesSaid(edited, comps)) : '');
      })() : null;
      var toks = toksOf({ names: x.pages.filter(function (p) { return /^--/.test(p); }) });   // a token's page is named as the token
      // Where it was committed leads, when there is a commit (the owner's, 1 December 2026).
      add(x.at, 'docs', 'Intent layer', (x.commits.length ? line(quiet('Committed in ') + x.commits.map(function (c) { return shaLink(c.url, c.to.slice(0, 8)); }).join(', ')) : '') +
        (x.says ? line(esc(x.says)) : '') + (split != null ? split : (x.says && saysCount ? '' : line(x.says ? quiet(esc(count)) : esc(count))) + (others.length ? line(quiet('Also changed: ') + pagesSaid(others)) : '')), [x.by], [x.components.length ? pillsHTML(x.components, 'documentation') : '', tokPills(toks)].filter(Boolean).join(' ') || quiet('The whole system'), null, null, null, x.components, null,
        { part: 'intent', act: x.added && x.pages.length && x.pages.every(function (p) { return x.added.indexOf(p) >= 0; }) ? 'Created' : 'Updated', said: esc(x.says || capital(count)), more: split != null ? split : others.length ? line(quiet('Also changed: ') + pagesSaid(others)) : '', place: x.commits.length ? line(quiet('Committed in ') + x.commits.map(function (c) { return shaLink(c.url, c.to.slice(0, 8)); }).join(', ')) : '', toks: toks });
    });
    // The decisions: what was decided, ruled out and why, and what it is about.
    order.forEach(function (g) { (g.decisions || []).forEach(function (d) {
      // A page of the intent layer named like a component of the system opens that component's Documentation.
      var pageComp = !d.component && d.page && COMPONENTS.some(function (c) { return c.name === d.page; }) ? d.page : null;
      var about = d.component && COMPONENTS.some(function (c) { return c.name === d.component; }) ? '<a class="cc-uses-link" href="#' + esc(cid(d.component)) + '/history">' + esc(d.component) + '</a>'
        : pageComp ? '<a class="cc-uses-link" href="#' + esc(cid(pageComp)) + '/documentation">' + esc(pageComp) + '</a>'
        : d.url ? '<a class="cc-uses-link" href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.page || d.about) + '</a>' : esc(d.page || d.component || 'The system');
      // A lesson (a correction a person made) and a rule from repeated findings say what each became, and a lesson that
      // came back says which guard did not hold.
      var type = d.kind === 'lesson' ? 'Lesson' : d.kind === 'rule' || d.kind === 'proposed' ? 'Rule' : d.kind === 'signed' ? 'Sign-off' : 'Decision';
      add(d.at, 'decisions', type, line('<strong>' + esc(d.what) + '</strong>') +
        (d.ruledOut && d.ruledOut.length ? line('Ruled out ' + esc(d.ruledOut.join(', ')) + '.') : '') + (d.why ? line(esc(capital(d.why).replace(/\.?$/, '.'))) : '') +
        (d.became ? line(esc(d.became.replace(/\.?$/, '.'))) : '') + (d.back ? line(esc(capital(d.back).replace(/\.?$/, '.'))) : '') +
        // Its component changed since it was decided: it still stands, to review again.
        (d.review ? line('<span class="pg-par-val">' + esc(d.review) + '</span>') : '') +
        // A sign-off: who made the change and who reviewed it, never the same one.
        (d.author ? line(esc('Made by ' + d.author + ', reviewed by ' + (d.reviewer || d.by) + '.')) : '') +
        (d.by ? '' : line(quiet(esc(capital(d.said))))), [d.by], about, null, 'decisions:' + String(d.at || '').slice(0, 10) + ':' + (d.by || ''), null, [d.component || pageComp].concat(DEC_PAGE && !d.component ? DEC_PAGE.about(d) : []).filter(function (n, i, l) { return n && l.indexOf(n) === i; }),
        // The row opens the decision's card, as a row of the Decisions page does (a suggestion not yet accepted has none).
        d.reads && d.key ? 'dec:' + d.key : null,
        { act: { ruledOut: 'Ruled out', exception: 'Exception', confirmed: 'Checked by hand' }[d.reads] || (type === 'Lesson' ? 'Lesson' : type === 'Rule' ? (d.kind === 'proposed' ? 'Rule proposed' : 'Rule') : type === 'Sign-off' ? 'Signed off' : 'Decided'), said: esc(d.what), more: (d.ruledOut && d.ruledOut.length ? line('Ruled out ' + esc(d.ruledOut.join(', ')) + '.') : '') + (d.why ? line(esc(capital(d.why).replace(/\.?$/, '.'))) : '') + [d.became, d.back].filter(Boolean).map(function (t) { return line(esc(capital(t).replace(/\.?$/, '.'))); }).join('') + (d.review ? line('<span class="pg-par-val">' + esc(d.review) + '</span>') : '') + (d.author ? line(esc('Made by ' + d.author + ', reviewed by ' + (d.reviewer || d.by) + '.')) : '') });
    }); });
    // What changed in the contracts, a build at a time (contract-history.mjs): what an agent reads differently from then
    // on. One row a contract, the build's rows side by side; a change that breaks a product said so. Done by the person
    // who ran the build that found it: no person writes a contract, so the one who ran the engine stands behind it (the
    // owner's rule: every change has a person behind it); a scheduled build, the schedule, as a scheduled commit says.
    (DATA.contractChanges || []).forEach(function (b) {
      (b.changes || []).forEach(function (c) {
        var kind = c.kind === 'component' ? '' : c.kind === 'flow' ? 'Flow ' : 'Pattern ';
        var head = c.change === 'added' ? 'Contract added' : c.change === 'removed' ? 'Contract removed' : 'Contract changed';
        // Its kind in words, its name a pill: "Token `typography.s/strong` added".
        var whatHTML = function (w) { var m = /^(\S+)\s+(\S+)$/.exec(String(w || '')); return m ? esc(capital(m[1])) + ' ' + pill(m[2]) : esc(capital(w)); };
        var items = (c.items || []).map(function (x) { return line(whatHTML(x.what) + esc(' ' + x.change + (x.detail ? ': ' + x.detail : '')) + (x.breaking ? ' <span class="pg-missing">' + esc('Breaks a product') + '</span>' : '')); }).join('');
        var known = c.kind === 'component' && COMPONENTS.some(function (x) { return x.name === c.name; });
        add(b.at, 'docs', 'Contract', (items || line('<strong>' + esc(head) + '</strong>')) + (c.change === 'removed' && c.kind === 'component' ? line('<span class="pg-missing">' + esc('Breaks a product that uses it') + '</span>') : ''),
          b.by ? ['Done by ' + b.by] : b.run ? ['Done by the ' + b.run] : [], known ? pillsHTML([c.name]) : esc(kind + c.name), null, 'contracts:' + b.at, null, known ? [c.name] : [], null, { part: 'contract', act: c.change === 'added' ? 'Created' : c.change === 'removed' ? 'Removed' : 'Updated', said: esc(head) + ((c.items || []).length > 1 ? esc(', ' + c.items.length + ' changes') : ''), more: items + (c.change === 'removed' && c.kind === 'component' ? line('<span class="pg-missing">' + esc('Breaks a product that uses it') + '</span>') : '') });
      });
    });
    // What moved from one build to the next, with its value before and after (value-history.mjs): the tokens, in Figma or
    // in the code, a theme, a request that is built. The build finds the change and
    // does not make it, so no one is named: the commit or the read beside it says who.
    var namesSaid = function (l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; };
    var GONE = {};   // the names of the brands themes had, for one the system has no more
    versionDays(valuesMoved()).forEach(function (b) {
      var list = saidList;
      var type = LOG_SOURCE[b.source], l = b.items || [], n = b.total || l.length;
      // More values than the entry keeps: how many there were in all.
      var cut = n > l.length && l.length ? line(quiet(esc('The first ' + l.length + ' of ' + n))) : '';
      var from = b.url ? line(quiet('Commit ') + shaLink(b.url, b.short)) : '', compsIn = function (l) { return l.filter(function (n) { return COMPONENTS.some(function (x) { return x.name === n; }); }); };
      if (b.kind === 'adopted') {
        // The first version a product takes is adopted, and each one after it an update of the one it had.
        var up = namesSaid(b.names) + ' moved to ' + b.to + (b.from ? ', from ' + b.from : ''), took = b.from ? b.from + ' → ' + b.to : b.to;
        var stepOf = function (s) { return esc((s.from ? s.from + ' → ' : '') + s.to) + (s.names.length < b.names.length ? ' ' + quiet(esc('· ' + namesSaid(s.names))) : '') + (s.url ? ' ' + quiet('· Commit ') + shaLink(s.url, s.short) : ''); };
        var steps = b.steps.length > 1 ? list(b.steps, stepOf) : '', place = steps ? '' : b.steps[0].url ? line(quiet('Commit ') + shaLink(b.steps[0].url, b.steps[0].short)) : '';
        var bys = b.steps.map(function (s) { return s.by; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
        add(b.at, 'products', type, line('<strong>' + esc(up) + '</strong>') + steps + place, bys, line(quiet(esc(b.names.join(', ')))) + line(esc(took)), null, null, null, [], null, { act: b.from ? 'Updated' : 'Adopted', said: esc(up), more: steps, place: place });
      } else if (b.kind === 'using') {
        var used = compsIn(l), head1 = b.name + ' uses ' + (n === 1 ? l[0] : n + ' components') + ' for the first time';
        add(b.at, 'products', type, line('<strong>' + esc(head1) + '</strong>') + from, [b.by], pillsHTML(used) + line(quiet(esc('In ' + b.name))), null, null, null, used, null, { act: 'First used', said: esc(head1), place: from });
      } else if (b.kind === 'asked') {
        add(b.at, 'requests', type, line('<strong>' + esc('Asked of the system') + '</strong>') + line(esc(b.name)), [], quiet('The whole system'), null, null, null, [], null, { act: 'Opened', said: esc('Asked of the system: ' + b.name) });
      } else if (b.kind === 'built') {
        add(b.at, b.source, type, line('<strong>' + esc('A request is built') + '</strong>') + line(esc(b.name)), [], quiet('The whole system'), null, null, null, [], null, { act: 'Built', said: esc('A request is built: ' + b.name) });
      } else {
        // A theme or a brand (value-history.mjs, and the theme editor's own): what happened to it whole, or the values it
        // changed. The system's own tokens are its own theme's.
        var themed = b.kind === 'theme' || b.kind === 'brand', t = themed ? themeOf(b) : OWN, theme = themed ? 'The ' + t.label + ' theme' : ''; var of = t && (t.itself && b.change && b.change !== 'discarded' ? t.itself : t.label);   // a brand whole goes by its name alone
        var whole = b.change ? themeSaid(b) : theme ? theme + (n ? ': ' + plural(n, 'value', 'values') + ' changed' : ' changed') : plural(n, 'token', 'tokens') + ' changed';
        var only1 = l.length === 1 && n === 1 && !b.change, toks = toksOf(b);
        if (b.made) from = line(quiet(esc(b.of != null ? 'In the browser it was changed in, until the code has it' : 'Made in the control center')));
        add(b.at, b.source, type, line('<strong>' + esc(whole) + '</strong>') + list(l, moved) + cut + from, b.by ? [b.by] : [], [t ? line(quiet(esc(of))) : '', tokPills(toks)].join('') || quiet('Tokens'), null, null, null, [], null,
          { act: { added: 'Created', removed: 'Removed', renamed: 'Renamed', moved: 'Moved', discarded: 'Discarded' }[b.change] || 'Updated', said: only1 ? (t ? esc(theme || t.label) + ': ' : '') + moved(l[0]) : esc(whole), more: only1 ? '' : list(l, moved) + cut, place: from, tokens: !themed || !!n, toks: toks, theme: t && t.brand, lane: themed ? of : '' });
        if (t && t.brand && themed && !b.made && !(b.kind === 'theme' && themeKeyIn(b) != null)) GONE[t.brand] = (b.brand || b).name;
      }
    });
    // A change asked for in Figma and made: the day Figma was read again and showed it.
    FCH.forEach(function (x) { if (x.status === 'made' && x.readAt) add(x.readAt, 'figma', 'Figma', line('<strong>' + esc('Made as asked') + '</strong>') + line(esc(x.asked || x.steps[0] || x.component)), fcWho(x), pillsHTML([x.component], 'history'), null, null, null, [x.component], null, { act: 'Made', said: esc('Made as asked: ' + (x.asked || x.steps[0] || x.component)) }); });
    // What merging a Figma branch would change, said before it merges (--figma-branch): one row a contract, under
    // Documentation, the branch named; nothing has changed yet, so no one is said to have done it.
    (function (fb) {
      if (!fb || !fb.changes) return;
      var branch = fb.name ? 'the Figma branch ' + fb.name : 'a Figma branch';
      if (!fb.changes.length) { add(fb.at, 'docs', 'Contract', line('<strong>' + esc('Merging ' + branch + ' changes no contract') + '</strong>'), [], esc('Every component'), null, 'figma-branch:' + fb.at, null, [], null, { part: 'contract', act: 'Proposed', said: esc('Merging ' + branch + ' changes no contract') }); return; }
      fb.changes.forEach(function (c) {
        var head = c.change === 'added' ? 'Would add this contract' : c.change === 'removed' ? 'Would remove this contract' : 'Would change this contract';
        var whatHTML = function (w) { var m = /^(\S+)\s+(\S+)$/.exec(String(w || '')); return m ? esc(capital(m[1])) + ' ' + pill(m[2]) : esc(capital(w)); };
        var items = (c.items || []).map(function (x) { return line(whatHTML(x.what) + esc(' ' + x.change + (x.detail ? ': ' + x.detail : '')) + (x.breaking ? ' <span class="pg-missing">' + esc('Breaks a product') + '</span>' : '')); }).join('');
        var by = (c.usedBy || []).map(function (u) { return u.name; }).filter(Boolean);
        var known = COMPONENTS.some(function (x) { return x.name === c.name; });
        add(fb.at, 'docs', 'Contract', line('<strong>' + esc(head) + '</strong> ' + esc('if ' + branch + ' merges')) + items +
          (c.change === 'removed' ? line('<span class="pg-missing">' + esc('Breaks a product that uses it') + '</span>') : '') +
          (by.length ? line(quiet(esc('Used by ' + by.join(', ')))) : ''),
          [], known ? pillsHTML([c.name]) : esc(c.name), null, 'figma-branch:' + fb.at, null, known ? [c.name] : [], null, { part: 'contract', act: 'Proposed', said: esc(head + ' if ' + branch + ' merges'), more: items + (c.change === 'removed' ? line('<span class="pg-missing">' + esc('Breaks a product that uses it') + '</span>') : '') + (by.length ? line(quiet(esc('Used by ' + by.join(', ')))) : '') });
      });
    })(DATA.figmaBranchChanges);
    var stamp = function (s) { var t = Date.parse(s); return isNaN(t) ? 0 : t; };
    ROWS.sort(function (a, b) { return stamp(b.at) - stamp(a.at); });
    // A component's Activity: only the rows of the changes that affect it, the page's table otherwise as it is.
    if (only) ROWS = ROWS.filter(function (x) { return x.names.indexOf(only) >= 0; });
    if (!ROWS.length) return null;
    ROWS.forEach(function (x) { x.who = whoList(x.bys); });
    var box = document.createElement('div'); box.className = 'pg-cards'; wn.insertBefore(box, before || null);
    // Sorted by Date, newest first, as the page opens. Only the columns rows of one moment share can sort: What and
    // Affects are one row's own, so ordering by them would tear a moment apart.
    // The columns in the words the other tables use (the owner's, 11 November 2026): Source, as the Documentation table
    // names where a thing comes from (Code, Figma, Intent layer, Decisions, the chips above), never Type, which names a
    // kind of task. What kind of decision or note a row is (a Lesson, a Comment) leads its What.
    var sourceOf = function (x) { return LOG_SOURCE[x.chip] || x.type; };
    var LOG_SORT = { 'Date': function (x) { return stamp(x.at); }, 'Source': function (x) { return sourceOf(x); }, 'Action': function (x) { return logAct(x); }, 'Author': function (x) { return (x.bys || []).join(' '); } };
    var logHead = ['Date', 'Source', 'Action', 'Affects', 'Author'].map(function (name) {
      return LOG_SORT[name] ? '<th scope="col" data-sort="' + esc(name) + '" aria-sort="' + (name === 'Date' ? 'descending' : 'none') + '"><button type="button" class="cc-mx-sort">' + esc(name) + MX_TRI + '</button></th>'
        : '<th scope="col">' + esc(name) + '</th>';
    }).join('') + '<th scope="col" class="tl-go"><span class="cc-hidden-text">Open</span></th>';
    var sameWho = {};
    ROWS.forEach(function (x) { if (!x.group) return; var who = (x.bys || []).join('\n'); if (!(x.group in sameWho)) sameWho[x.group] = who; else if (sameWho[x.group] !== who) sameWho[x.group] = false; });
    // What was done, the same way: said once for a moment that did one thing, on each row for one that did several.
    var sameAct = {}, actCell = function (x) { return '<td class="cc-log-act">' + line(esc(logAct(x))) + '</td>'; };
    ROWS.forEach(function (x) { if (x.group) sameAct[x.group] = x.group in sameAct ? sameAct[x.group] === logAct(x) && logAct(x) : logAct(x); });
    Object.keys(sameWho).forEach(function (k) { if (sameWho[k] !== false) sameWho[k] = true; });
    box.innerHTML = '<p class="pg-par-sum cc-log-only-bar" hidden></p><div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-log"><thead><tr>' + logHead + '</tr></thead><tbody>' +
      ROWS.map(function (x, i) {
        // Rows of one moment, side by side: their Date, Type and Done by once, across them all (staying in view as they scroll).
        // Done by is said once only when every row of the moment has the same people: a read of Figma that brought in
        // changes by several designers says each component's own on its row.
        var n = 1; if (x.group && (i === 0 || ROWS[i - 1].group !== x.group)) while (ROWS[i + n] && ROWS[i + n].group === x.group) n++;
        var lead = !x.group || i === 0 || ROWS[i - 1].group !== x.group, span = n > 1 ? ' rowspan="' + n + '"' : '';
        var col = function (k) { return lead ? '' : ' data-col="' + k + '"'; };   // a row under shared cells names its columns
        var shared = function (cell) { return cell.replace(/^<td class="([^"]+)">([\s\S]*)<\/td>$/, '<td class="$1"' + span + '><div class="cc-log-stick">$2</div></td>'); };
        return '<tr data-chip="' + x.chip + '"' + (x.theme ? ' data-in="' + esc(x.theme) + '"' : '') + ((x.names || []).length ? ' data-aff="' + esc('|' + x.names.join('|') + '|') + '"' : '') + (lead ? ' data-log-row="' + i + '"' : '') + (x.tickets.length ? ' data-tickets="' + esc(' ' + x.tickets.join(' ') + ' ') + '"' : '') + ' data-log-n="' + i + '"' + (x.tokens ? ' data-tokens' : '') + (x.group ? ' data-group="' + esc(x.group) + '"' : '') + (x.key ? ' data-fc="' + esc(x.key) + '"' : '') + ' tabindex="0"' + (lead ? ' class="cc-row-open"' : ' class="cc-log-more cc-row-open" data-cols') + '>' +
          (lead ? shared(dateCell(x.at, x.release)) + shared('<td class="cc-log-type">' + logTag(x.chip) + '</td>') + (sameAct[x.group] === false ? actCell(x) : shared(actCell(x))) : sameAct[x.group] === false ? actCell(x).replace('<td', '<td' + col(2)) : '') + '<td class="cc-log-aff' + (/^(<p[^>]*>)?<(a|button)\b|^<span class="cc-il-codes"/.test(x.affects) ? '' : ' cc-log-words') + '"' + col(3) + '>' + (lead ? '<div class="tl-both">' + logTag(x.chip) + '<span>' + esc(logAct(x)) + '</span></div>' : '') + x.affects + '</td>' + (sameWho[x.group] === false ? whoCell(x.bys).replace('<td', '<td' + col(4)) : lead ? shared(whoCell(x.bys)) : '') + '<td class="tl-go"' + col(5) + '><span class="cc-cell-acts"><span class="cc-btn cc-btn--icon" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span></span></td></tr>';
      }).join('') + '</tbody></table></div></div>';
    // The table itself, held now: everything below works from this table.
    var logHeadEl = box.querySelector('table.cc-log > thead'), logTable = logHeadEl.parentNode;
    // Sorted in place, a moment at a time: a lead row and the rows under it move together, so the cells they share
    // keep the rows they span. The rows are moved, never built again, so a row a chip or a ticket hid stays hidden.
    var logKey = 'Date', logDir = -1;
    var logSort = function (key) {
      var val = LOG_SORT[key]; if (!val) return;
      logDir = logKey === key ? -logDir : 1; logKey = key;
      var tb = logTable.tBodies[0], blocks = [], cur = null;
      Array.prototype.forEach.call(tb.children, function (tr) {
        if (cur && tr.classList.contains('cc-log-more')) { cur.trs.push(tr); return; }
        cur = { x: ROWS[+tr.getAttribute('data-log-row')], trs: [tr] }; blocks.push(cur);
      });
      blocks.sort(function (a, b) { var u = val(a.x), v = val(b.x); return (u < v ? -1 : u > v ? 1 : 0) * logDir || stamp(b.x.at) - stamp(a.x.at); });
      blocks.forEach(function (b) { b.trs.forEach(function (tr) { tb.appendChild(tr); }); }); rowsMoved(tb);
      Array.prototype.forEach.call(logTable.querySelectorAll('th[data-sort]'), function (th) { th.setAttribute('aria-sort', th.getAttribute('data-sort') === key ? (logDir > 0 ? 'ascending' : 'descending') : 'none'); });
    };
    // The shared cells stick under the table's head: how tall the head is, again whenever it changes (shown, resized).
    var headH = function () { if (logHeadEl.offsetHeight) logTable.style.setProperty('--cc-log-head-h', logHeadEl.offsetHeight + 'px'); };
    headH(); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(headH).observe(logHeadEl);
    // The code, Figma, the intent layer or the decisions: a chip for each type the page has, when it has two.
    var kinds = Object.keys(LOG_SOURCE).map(function (k) { return { key: k, label: LOG_SOURCE[k], n: box.querySelectorAll('tr[data-chip="' + k + '"]').length }; }).filter(function (c) { return c.n; });
    // The brand whose theme a change is of, in a system with several. What is not of a theme is of no brand, and shows with All.
    var ofBrand = brandFilter(ROWS.map(function (x) { return x.theme ? [x.theme] : []; }), 'data-in', GONE), logBar = null;
    if (kinds.length > 1 || ofBrand && ofBrand.options.length > 1) logBar = pageBar(wn, { said: 'changes', chips: kinds.length > 1 ? kinds : [], total: ROWS.length, menu: kinds.length > 1 ? 'Source' : null, list: ofBrand });
    // A ticket's commits alone, said above the table with a way back to every row.
    var onlyBar = box.querySelector('.cc-log-only-bar');
    var showTicket = function (t) {
      Array.prototype.forEach.call(box.querySelectorAll('tbody tr'), function (tr) { tr.hidden = !!t && (tr.getAttribute('data-tickets') || '').indexOf(' ' + t + ' ') < 0; });
      tableNone(logTable, 'changes');
      onlyBar.hidden = !t;
      onlyBar.innerHTML = t ? esc('The commits of ' + t) + ' ' + sysButton('button', 'Show every change', ' data-ticket-all') : '';
      var pb = wn.querySelector('.cc-todo-head'); if (t && pb && pb._letGo) pb._letGo(); if (t && pb && pb._show) pb._show('all');
      logShown = ROWS_SHOWN; logPage(true);
    };
    // The first ROWS_SHOWN changes the chips and a ticket leave, a moment's rows together, and every one left behind one
    // "N more" that shows them all (the owner's, 17 November 2026): a long history opens at once, as a table does. A row
    // put away here carries data-later, so it is told apart from one a chip or a ticket hid. After a chip or a ticket
    // every row's hidden was just set again (fresh); after a sort or the button, only this page's own are taken back.
    var logShown = ROWS_SHOWN;
    var logPage = function (fresh) {
      var tb = logTable.tBodies[0], n = 0, later = false;
      Array.prototype.forEach.call(tb.querySelectorAll(':scope > tr[data-later]'), function (tr) { if (!fresh) tr.hidden = false; tr.removeAttribute('data-later'); });
      Array.prototype.forEach.call(tb.children, function (tr) {
        if (!tr.classList.contains('cc-log-more')) later = !tr.hidden && ++n > logShown;
        if (later && !tr.hidden) { tr.hidden = true; tr.setAttribute('data-later', ''); }
      });
      // Rows, as the chips count them, so what is shown and what the button says add up to the chip's number.
      rowsFoot(logTable, tb.querySelectorAll(':scope > tr[data-later]').length, 'data-log-rest');
    };
    logPage(true);
    box.addEventListener('cc-sorted', function () { logPage(false); });
    // Affects: only the changes to one component, a list with a search of its own as the Decisions page's Affects (the
    // owner's, 16 December 2026). A moment's rows go together: shown when any of them touches it, so the cells they
    // share keep their rows. It works with Source and a ticket: what each leaves, both leave.
    var affNames = []; ROWS.forEach(function (x) { (x.names || []).forEach(function (n) { if (affNames.indexOf(n) < 0) affNames.push(n); }); });
    affNames.sort(function (a, b) { return a.localeCompare(b); });
    // The tokens after the components, each found by its name in the code or in Figma. A component's own page names none: its rows are its own.
    var affToks = []; if (!only) { var hadTok = Object.create(null); ROWS.forEach(function (x) { x.toks.forEach(function (n) { if (!hadTok[n]) { hadTok[n] = 1; if (affNames.indexOf(n) < 0) affToks.push(n); } }); }); affToks.sort(function (a, b) { return a.localeCompare(b); }); }
    var logAff = '', logSrc = 'all', logTl = null, affBar = wn.querySelector('.cc-todo-head'), hadBar = !!affBar;
      if (!affBar) { affBar = document.createElement('div'); affBar.className = 'cc-todo-head'; affBar.innerHTML = '<p class="pg-par-sum cc-todo-sum"><span class="cc-chips" role="group" aria-label="Show"><button type="button" class="cc-mx-clear" data-pb-clear hidden>Clear filters</button></span></p>'; var wh = wn.querySelector(':scope > h2'); if (wh) wh.insertAdjacentElement('afterend', affBar); else wn.prepend(affBar); }
    {
      var affId = 'cc-f-' + (only ? 'log-' + only.replace(/[^\w-]+/g, '-') : wn.id || 'history') + '-affects';
      var affDD = document.createElement('span'); affDD.className = 'cc-chip-dd';
      affDD.innerHTML = '<button type="button" class="cc-chip cc-chip--menu" data-aff-menu aria-haspopup="listbox" aria-expanded="false" aria-controls="' + affId + '" aria-pressed="false"><span class="cc-chip-label">Affects</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
        '<span class="cc-select-list cc-dd-finds" id="' + affId + '" tabindex="-1" hidden>' + ddFind(affId, 'Affects') + '<span class="cc-dd-found" id="' + affId + '-list" role="listbox" aria-label="Affects">' +
        [''].concat(affNames, affToks).map(function (n, i) { return '<span class="cc-dd-option" role="option" id="' + affId + '-' + i + '" data-aff-pick="' + esc(n) + '" aria-selected="' + (i ? 'false' : 'true') + '"><span>' + esc(n || 'All') + (i > affNames.length && tokAt(n).key ? '<span class="cc-hidden-text"> ' + esc(tokAt(n).key) + '</span>' : '') + '</span><span class="cc-count"></span></span>'; }).join('') + '</span></span>';
      var affChips = affBar.querySelector('.cc-chips'), affClear = affBar.querySelector('[data-pb-clear]');
      affChips.insertBefore(affDD, affClear);
      var affMenu = affDD.querySelector('[data-aff-menu]');
      var rowsOf = function () {   // the moments: a lead row and the rows under it
        var out = [], cur = null;
        Array.prototype.forEach.call(logTable.tBodies[0].children, function (tr) { if (cur && tr.classList.contains('cc-log-more')) cur.push(tr); else { cur = [tr]; out.push(cur); } });
        return out;
      };
      var inOk = function (b) { var k = logBar && logBar._in ? logBar._in() : 'all'; return k === 'all' || b.some(function (tr) { return tr.getAttribute('data-in') === k; }); };   // a moment's rows together, as Affects keeps them
      var srcOk = function (tr) { return logSrc === 'all' || tr.getAttribute('data-chip') === logSrc || (' ' + (tr.getAttribute('data-chip-group') || '') + ' ').indexOf(' ' + logSrc + ' ') >= 0; };
      var affOk = function (tr, n) { var any = (tr.getAttribute('data-aff') || '').replace(/\|/g, ''); if (n === 'Components') return !!any; if (n === 'Tokens') return tr.hasAttribute('data-tokens'); return !n || affNames.indexOf(n) < 0 && ROWS[+tr.getAttribute('data-log-n')].tokSet[n] === 1 || (tr.getAttribute('data-aff') || '').indexOf('|' + n + '|') >= 0; };
      var applyAff = function () {
        rowsOf().forEach(function (b) {
          var keep = inOk(b) && b.some(function (tr) { return affOk(tr, logAff); }) && (!logTl || b.some(function (tr) { return logTl.passes(ROWS[+tr.getAttribute('data-log-n')]); }));
          b.forEach(function (tr) { tr.hidden = !(keep && srcOk(tr)); tr.removeAttribute('data-later'); });
        });
        tableNone(logTable, 'changes');
        // Each name's count is the changes it would show with Source as it is.
        // Counted once for every name, a moment at a time: a system can have moved thousands of tokens.
        var of = Object.create(null), any = 0, kind = logAff === 'Components' || logAff === 'Tokens' ? logAff : '';
        rowsOf().forEach(function (b) {
          if (!b.some(srcOk) || !inOk(b) || logTl && !b.some(function (tr) { return logTl.passes(ROWS[+tr.getAttribute('data-log-n')]); })) return;
          if (b.some(function (tr) { return affOk(tr, kind); })) any++;
          var had = Object.create(null); b.forEach(function (tr) { var x = ROWS[+tr.getAttribute('data-log-n')]; x.names.concat(x.toks).forEach(function (n) { if (!had[n]) { had[n] = 1; of[n] = (of[n] || 0) + 1; } }); });
        });
        Array.prototype.forEach.call(affDD.querySelectorAll('[data-aff-pick]'), function (op) {
          var n = op.getAttribute('data-aff-pick'), c = n ? of[n] || 0 : any;
          op.querySelector('.cc-count').outerHTML = countHTML(c);
          op.setAttribute('aria-selected', n === logAff ? 'true' : 'false');
          op.hidden = !!n && !c && n !== logAff;
        });
        affMenu.querySelector('.cc-chip-word').textContent = logAff || 'All';
        affMenu.setAttribute('aria-pressed', logAff ? 'true' : 'false');
        affMenu.querySelector('.cc-chip-n').innerHTML = logAff ? countHTML(rowsOf().filter(function (b) { return !b[0].hidden; }).length) : '';
        affClear.hidden = !logAff && logSrc === 'all' && inOk([]);
        logShown = ROWS_SHOWN; logPage(true);
      };
      affDD.addEventListener('click', function (e) {
        var m = e.target.closest('[data-aff-menu]'); if (m) { e.stopPropagation(); mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
        var kd = e.target.closest('[data-aff-kind]'); if (kd) { e.stopPropagation(); logAff = kd.getAttribute('data-aff-kind'); onlyBar.hidden = true; onlyBar.innerHTML = ''; applyAff(); return; }
        var op = e.target.closest('[data-aff-pick]'); if (!op) return;
        e.stopPropagation(); mxMenu(affMenu, false, true);
        logAff = op.getAttribute('data-aff-pick'); onlyBar.hidden = true; onlyBar.innerHTML = '';
        applyAff();
      });
      affClear.addEventListener('click', function () { logAff = ''; if (!hadBar) { logSrc = 'all'; applyAff(); } });
      hear('tl-table', applyAff); hear('cc-chip', function (e) { logSrc = e.detail || 'all'; if (logTl || logAff || logSrc === 'all' || !inOk([])) applyAff(); });
      affDD.hidden = affNames.length + affToks.length < 2; applyAff();
    }
    // The timeline over the same rows, with the switch between the two and the filters it adds (06-b-timeline.js).
    // An issue's count of commits, pressed in a change's panel: those commits alone, in the table.
    var askTicket = function (t) { var tb = wn.querySelector('[data-tl-view="table"]'); if (tb && tb.getAttribute('aria-pressed') !== 'true') tb.click(); setTimeout(function () { showTicket(t); }, 60); };
    hear('click', function () { LOG_TICKET = askTicket; }, true);
    logTl = activityTimeline(wn, ROWS, only ? [] : order.filter(function (g) { return g.k && g.on; }).map(function (g) { return { v: g.k, at: g.on, commits: g.commits.map(function (x) { return x.r; }) }; }), only);
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-log-rest]')) { logShown = Infinity; logPage(false); return; }
      var th = e.target.closest('th[data-sort]'); if (th) { logSort(th.getAttribute('data-sort')); return; }
      var only = e.target.closest('[data-ticket]'); if (only) { showTicket(only.getAttribute('data-ticket')); return; }
      if (e.target.closest('[data-ticket-all]')) { showTicket(null); return; }
      if (e.target.closest('a, button')) return;
      openLog(e.target.closest('tr[data-log-n]'));
    });
    box.addEventListener('keydown', function (e) {
      var tr = e.target.closest && e.target.closest('tr[data-log-n]');
      if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); openLog(tr); }
    });
    // Every row opens what it is: a decision and a change made through the engine their own cards, any other change its card.
    function openLog(tr) { if (!tr) return; LOG_TICKET = askTicket; var k = tr.getAttribute('data-fc'); if (k) fcOpenKey(k, tr); else if (logTl) logTl.openRow(ROWS[+tr.getAttribute('data-log-n')], tr); }
    // A link that names a change's panel (panel=doc:fc:…) opens it on this page, wherever it was linked from.
    if (!only) wn._openKey = fcOpenKey;
    // Any "N more" pill opens the rest of its list: one handler for the whole guide (00-start.js).
    hear('cc-chip', function () { onlyBar.hidden = true; onlyBar.innerHTML = ''; logShown = ROWS_SHOWN; logPage(true); });
    return box;
  }
  // Every part of the documentation no agent is given, whatever its source: why, what to do so it is, remove it or not.
  var leftHTML = function (list) { return list.map(function (n) { return '<div class="cc-il-not"><p class="cc-il-line"><strong>' + esc(capital(n.what || n.text)) + '</strong>' + (n.from ? '<span class="pg-par-val">' + esc(capital(n.from)) + '</span>' : '') + '</p><p class="cc-il-line">' + esc(n.why) + '</p>' + (n.fix ? '<p class="cc-il-line"><span class="cc-il-label">To use it</span> ' + esc(n.fix) + '</p>' : '') + (n.remove ? '<p class="cc-il-line"><span class="cc-il-label">Remove it?</span> ' + esc(n.remove) + '</p>' : '') + '</div>'; }).join(''); };
  // A page's head, the same on every page that has one: its title stays at the top (the template's sticky title), what
  // it links to at its top right, and its chips in the bar that sticks under the title with the template's spacing (as
  // the Status page's). chips: [{ key, label, n, dot }] (dot: the status kind its colour comes from: differs, figma,
  // match, none), All first; a click shows only the table rows with that key (data-chip on each row). One table per
  // page: the chips filter its rows, never split it.
  // A table's filters, as the Status page's table filters: one chip a column, each showing All until a value is chosen,
  // its list saying how many rows each value would leave beside the other chips' choices, and the chips combining. A
  // value the others leave no row in is not offered. All, and Clear filters, drop them. A row carries its value for a
  // column in data-f-<key>; a column a row can hold several of (a page read from Figma and the intent layer) is marked
  // multi, and its values are separated by a bar, so a value with a space in it is still one value. Rows the filter leaves
  // out, and those past the first shown, are taken out of the page and kept aside in order (tb._order, allRows), never
  // drawn again, so the sort and the panel still find them. A column every row answers the same way is no filter, so it is left out.
  // bar._refresh(): the rows read again after they changed in place (a row whose try ended), the person's choices kept
  // where they still apply.
  function filterBar(sec, o) {
    var h = sec.querySelector(':scope > h2');
    if (h && (o.links || []).length) { h.classList.add('cc-h2-links'); h.insertAdjacentHTML('beforeend', headLinksHTML(o.links)); }
    var val = function (tr, k) { return tr.getAttribute('data-f-' + k) || ''; };
    var has = function (tr, c, w) { return c.multi ? val(tr, c.key).split('|').indexOf(w) >= 0 : val(tr, c.key) === w; };
    var trs, cols, chips;
    var colOf = function (k) { return (o.cols || []).filter(function (c) { return c.key === k; })[0] || { key: k }; };
    var onChip = function (tr, c) { return c.word ? has(tr, colOf(c.col), c.word) : !!tr.getAttribute('data-f-' + c.key); };
    var read = function () {
      // Every row, those kept out of the page too (draw parks them, see below).
      trs = []; Array.prototype.forEach.call(sec.querySelectorAll('tbody'), function (tb) { allRows(tb).forEach(function (tr) { if (tr.hasAttribute('data-f')) trs.push(tr); }); });
      cols = (o.cols || []).map(function (c) {
        var seen = {}, words = [];
        trs.forEach(function (tr) { (c.multi ? val(tr, c.key).split('|') : [val(tr, c.key)]).forEach(function (w) { if (w && !seen[w]) { seen[w] = 1; words.push(w); } }); });
        var at = function (w) { var i = (c.order || []).indexOf(w); return i < 0 ? 99 : i; };
        words.sort(function (a, b) { return at(a) - at(b) || a.localeCompare(b); });
        return { key: c.key, label: c.label, multi: c.multi, find: !!c.find, always: !!c.always, words: words };
      }).filter(function (c) { return c.label && (c.words.length > 1 || (c.always && c.words.length)); });   // always: a page's own way in, shown even while every row says the same   // a column with no name is not drawn: a chip beside it matches on it
      chips = (o.chips || []).filter(function (c) { return trs.some(function (tr) { return onChip(tr, c); }); });
    };
    read();
    if (!trs.length || !cols.length) return null;
    var F = {}, C = '';
    var chipOf = function (k) { return chips.filter(function (c) { return c.key === k; })[0]; };
    var inCols = function (tr, skip) { return cols.every(function (c) { return c.key === skip || !F[c.key] || has(tr, c, F[c.key]); }); };
    var passes = function (tr, skip) { return (!C || onChip(tr, chipOf(C))) && inCols(tr, skip); };
    var bar = document.createElement('div'); bar.className = 'cc-todo-head';
    var paint = function () {
      bar.innerHTML = '<p class="pg-par-sum cc-todo-sum"><span class="cc-chips" role="group" aria-label="Filter">' +
        cols.map(function (c) {
          var id = 'cc-f-' + (sec.id || 'page') + '-' + c.key;
          return '<span class="cc-chip-dd"><button type="button" class="cc-chip cc-chip--menu" data-fg="' + esc(c.key) + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="false">' +
            '<span class="cc-chip-label">' + esc(c.label) + '</span><span class="cc-chip-word"></span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>' +
            // find: a search over the list's own values, for a column with many (the Decisions page's Affects, the
            // owner's, 14 December 2026). The field is the combobox and the values its listbox, so the list holds
            // options only (mxMenu moves through the ones the search leaves).
            (c.find ? '<span class="cc-select-list cc-dd-finds" id="' + id + '" tabindex="-1" hidden>' + ddFind(id, c.label) + '<span class="cc-dd-found" id="' + id + '-list" role="listbox" aria-label="' + esc(c.label) + '">'
              : '<span class="cc-select-list" id="' + id + '" role="listbox" aria-label="' + esc(c.label) + '" tabindex="-1" hidden>') +
            [''].concat(c.words).map(function (w, i) { return '<span class="cc-dd-option" role="option" id="' + id + '-' + i + '" data-f="' + esc(c.key + ':' + w) + '" aria-selected="false"><span>' + esc(w || 'All') + '</span><span class="cc-count"></span></span>'; }).join('') +
            (c.find ? '</span>' : '') + '</span></span>';
        }).join('') +
        chips.map(function (c) { return '<button type="button" class="cc-chip" data-chip="' + esc(c.key) + '" aria-pressed="false">' + (c.dot ? '<span class="pg-par-status pg-par--' + esc(c.dot) + '"><span class="pg-par-sign" aria-hidden="true"></span></span>' : '') + esc(c.label) + '<span class="cc-count"></span></button>'; }).join('') +
        '<button type="button" class="cc-mx-clear" data-f-clear hidden>Clear filters</button></span></p>';
    };
    paint();
    if (h) h.insertAdjacentElement('afterend', bar); else sec.prepend(bar);
    var shown = ROWS_SHOWN;
    // The table, through the body a row belongs to: a row the filters parked outside the page is in no table, and found
    // from it the table was nothing (a table filtered to nothing kept its head, and its "N more" went missing).
    var tableOf = function () { var tr = trs[0], tb = tr && (tr._tb || tr.parentNode); return tb && tb.closest ? tb.closest('table') : null; };
    // The rows the filters leave, in the table's order now, the first ROWS_SHOWN of them drawn and the rest behind "N more".
    var draw = function () {
      var n = 0;
      // Only the rows shown are in the page; the rest are kept aside, in order, until a filter or "N more" asks for them.
      // A table of thousands of rows (Accessibility on a large system) otherwise had every one in the page, hidden, and
      // each move between pages waited on the browser measuring them (the owner's, 1 December 2026).
      var tbs = []; trs.forEach(function (tr) { var tb = tr._tb || tr.parentNode; if (tb && tbs.indexOf(tb) < 0) tbs.push(tb); });
      tbs.forEach(function (tb) {
        if (!tb._order) { tb._order = Array.prototype.slice.call(tb.rows); tb._order.forEach(function (tr) { tr._tb = tb; }); }
        var frag = document.createDocumentFragment();
        tb._order.forEach(function (tr) {
          var show = true;
          if (tr.hasAttribute('data-f')) { var ok = passes(tr); if (ok) n++; show = ok && n <= shown; }
          tr.hidden = false;
          if (show) frag.appendChild(tr); else if (tr.parentNode) tr.parentNode.removeChild(tr);
        });
        tb.appendChild(frag);
      });
      rowsMore(n - shown);
      if (trs.length) tableNone(tableOf(), o.said);
      var on = cols.filter(function (c) { return F[c.key]; }).length + (C ? 1 : 0);
      bar.querySelector('[data-f-clear]').hidden = !on;
      chips.forEach(function (c) {
        var b = bar.querySelector('.cc-chip[data-chip="' + c.key + '"]');
        b.setAttribute('aria-pressed', C === c.key ? 'true' : 'false');
        b.querySelector('.cc-count').outerHTML = countHTML(trs.filter(function (tr) { return onChip(tr, c) && inCols(tr); }).length);
      });
      cols.forEach(function (c) {
        var b = bar.querySelector('.cc-chip--menu[data-fg="' + c.key + '"]'), w = F[c.key] || '';
        b.querySelector('.cc-chip-word').textContent = w || 'All';
        b.setAttribute('aria-pressed', w ? 'true' : 'false');
        b.querySelector('.cc-chip-n').innerHTML = '';
        // Its list found in the bar itself: a component's area is drawn before its page is in the document.
        Array.prototype.forEach.call(bar.querySelector('#' + CSS.escape(b.getAttribute('aria-controls'))).querySelectorAll('[role="option"]'), function (op) {
          var ow = op.getAttribute('data-f').slice(c.key.length + 1);
          var n = trs.filter(function (tr) { return passes(tr, c.key) && (!ow || has(tr, c, ow)); }).length;   // what the other chips leave it
          op.querySelector('.cc-count').outerHTML = countHTML(n);
          op.setAttribute('aria-selected', ow === w ? 'true' : 'false');
          op.hidden = !!ow && !n && ow !== w;   // a value the other chips leave no row in is not offered
          if (ow && ow === w) b.querySelector('.cc-chip-n').innerHTML = countHTML(n);   // chosen: its count on the chip too
        });
      });
      sec.dispatchEvent(new CustomEvent('cc-filter', { detail: F }));
    };
    var rowsMore = function (rest) { rowsFoot(tableOf(), rest, 'data-rows-more'); };
    // The rest at once: the button says how many are left, and shows them all (the owner's, 17 November 2026).
    sec.addEventListener('click', function (e) { if (e.target.closest('[data-rows-more]') && sec.contains(e.target)) { shown = Infinity; draw(); } });
    sec.addEventListener('cc-sorted', function () { draw(); });
    bar.addEventListener('click', function (e) {
      if (!e.target.closest('.cc-chip--menu')) shown = ROWS_SHOWN;   // a new filter starts from the first rows again
      var m = e.target.closest('.cc-chip--menu'); if (m) { mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      if (e.target.closest('[data-f-clear]')) { F = {}; C = ''; draw(); return; }
      var ch = e.target.closest('.cc-chip[data-chip]'); if (ch) { C = C === ch.getAttribute('data-chip') ? '' : ch.getAttribute('data-chip'); draw(); return; }
      var op = e.target.closest('.cc-dd-option[data-f]'); if (!op) return;
      var dd = op.closest('.cc-chip-dd'); if (dd) mxMenu(dd.querySelector('.cc-chip--menu'), false, true);
      var k = op.getAttribute('data-f').split(':')[0], w = op.getAttribute('data-f').slice(k.length + 1);
      if (w) F[k] = w; else delete F[k];
      draw();
    });
    draw();
    bar._refresh = function () {
      read();
      // A choice the rows no longer offer is dropped. The bar is drawn again only when what it offers changed, so a
      // list the person has open stays open.
      Object.keys(F).forEach(function (k) { var c = cols.filter(function (x) { return x.key === k; })[0]; if (!c || c.words.indexOf(F[k]) < 0) delete F[k]; });
      if (C && !chipOf(C)) C = '';
      var offer = JSON.stringify([cols, chips.map(function (c) { return c.key; })]);
      if (offer !== bar._offer) { paint(); bar._offer = offer; }
      draw();
    };
    bar._offer = JSON.stringify([cols, chips.map(function (c) { return c.key; })]);
    return bar;
  }
  function pageBar(sec, o) {
    var h = sec.querySelector(':scope > h2');
    if (h && (o.links || []).length) { h.classList.add('cc-h2-links'); h.insertAdjacentHTML('beforeend', headLinksHTML(o.links)); }
    // o.list: a second filter, a list under its name beside the chips ({ label, attr: the rows' attribute with the keys a row
    // counts under, options: [{ key, label, n }], named: what the address calls it }). A row shows when both let it.
    var L = o.list && o.list.options.length > 1 ? o.list : null, chips = o.chips || [];
    if (!chips.length && !L) return null;
    var total = o.total != null ? o.total : chips.reduce(function (t, c) { return t + c.n; }, 0);   // total: when a row may count under two chips
    var chip = function (k, label, n, dot) { return '<button type="button" class="cc-chip" data-chip="' + esc(k) + '" aria-pressed="' + (k === 'all') + '">' + (dot ? '<span class="pg-par-status pg-par--' + esc(dot) + '"><span class="pg-par-sign" aria-hidden="true"></span></span>' : '') + esc(label) + countHTML(n) + '</button>'; };
    var bar = document.createElement('div'); bar.className = 'cc-todo-head';
    // o.menu: the kinds in one list under its name ("Source"), as every other filter on the page is (the owner's,
    // 3 December 2026: History's Code and Figma), not a chip each.
    var menuId = 'cc-pb-' + (sec.id || 'page'), listHTML = function (id, name, at, options, all) { return '<span class="cc-chip-dd"><button type="button" class="cc-chip cc-chip--menu" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '" aria-pressed="false"><span class="cc-chip-label">' + esc(name) + '</span><span class="cc-chip-word">All</span><span class="cc-chip-n"></span>' + FILTER_MARK + '</button>'
      + '<span class="cc-select-list" id="' + id + '" role="listbox" aria-label="' + esc(name) + '" tabindex="-1" hidden>' + [{ key: 'all', label: 'All', n: all }].concat(options).map(function (c, i) { return '<span class="cc-dd-option" role="option" id="' + id + '-' + i + '" ' + at + '="' + esc(c.key) + '" aria-selected="' + (c.key === 'all') + '"><span>' + esc(c.label) + '</span>' + countHTML(c.n) + '</span>'; }).join('') + '</span></span>'; };
    var menu = o.menu ? listHTML(menuId, o.menu, 'data-chip', chips, total) : '', second = L ? listHTML(menuId + '-l', L.label, 'data-pb-in', L.options, L.total != null ? L.total : total) : '';
    bar.innerHTML = '<p class="pg-par-sum cc-todo-sum"><span class="cc-chips" role="group" aria-label="Show">' + second + (o.menu ? menu : chips.map(function (c) { return chip(c.key, c.label, c.n, c.dot); }).join('')) + '<button type="button" class="cc-mx-clear" data-pb-clear hidden>Clear filters</button></span></p>';   // no All chip: Clear filters, once something is chosen (the owner's, 3 December 2026)
    var menuBtn = o.menu ? bar.querySelector('[aria-controls="' + menuId + '"]') : null, listBtn = L ? bar.querySelector('[aria-controls="' + menuId + '-l"]') : null, K = 'all', IN = 'all';
    // A list's own button says what is chosen in it.
    var sayIn = function (btn, at, options, k) {
      var c = options.filter(function (x) { return x.key === k; })[0];
      Array.prototype.forEach.call(bar.querySelectorAll('.cc-dd-option[' + at + ']'), function (x) { x.setAttribute('aria-selected', x.getAttribute(at) === k ? 'true' : 'false'); });
      btn.querySelector('.cc-chip-word').textContent = c ? c.label : 'All';
      btn.querySelector('.cc-chip-n').innerHTML = c ? countHTML(c.n) : '';
      btn.setAttribute('aria-pressed', c ? 'true' : 'false');
    };
    // What is chosen, drawn: the chip pressed, or the list's word, its count and its option marked.
    bar._show = function (k) {
      K = k; bar.querySelector('[data-pb-clear]').hidden = k === 'all' && IN === 'all';
      Array.prototype.forEach.call(bar.querySelectorAll('.cc-chip[data-chip]'), function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-chip') === k ? 'true' : 'false'); });
      if (listBtn) sayIn(listBtn, 'data-pb-in', L.options, IN);
      if (menuBtn) sayIn(menuBtn, 'data-chip', chips, k);
    };
    if (L) { bar._in = function () { return IN; }; bar._letGo = function () { IN = 'all'; }; }
    if (h) h.insertAdjacentElement('afterend', bar); else sec.prepend(bar);
    bar.addEventListener('click', function (e) {
      var m = e.target.closest('.cc-chip--menu'); if (m) { mxMenu(m, m.getAttribute('aria-expanded') !== 'true'); return; }
      var b = e.target.closest('[data-chip], [data-pb-clear], [data-pb-in]'); if (!b) return;
      var into = b.hasAttribute('data-pb-in'); if (into) { mxMenu(listBtn, false, true); IN = b.getAttribute('data-pb-in'); } else if (b.hasAttribute('data-pb-clear')) IN = 'all';
      if (!into && menuBtn && b.classList.contains('cc-dd-option')) mxMenu(menuBtn, false, true);
      var k = into ? K : b.hasAttribute('data-pb-clear') || (b.classList.contains('cc-chip') && b.getAttribute('aria-pressed') === 'true') ? 'all' : b.getAttribute('data-chip');   // a chosen chip, pressed again, lets go
      bar._show(k); sift();
      sec.dispatchEvent(new CustomEvent('cc-chip', { detail: k }));
      if (e.isTrusted) { var q = { show: k }; if (L) q[L.named || 'in'] = IN === 'all' ? null : IN; setHashQuery(q); }
    });
    function sift() {
      var k = K, chipped = [], out = function (tr) { return L && IN !== 'all' && (' ' + (tr.getAttribute(L.attr) || '') + ' ').indexOf(' ' + IN + ' ') < 0; };
      Array.prototype.forEach.call(sec.querySelectorAll(L ? 'tr[data-chip], tr[' + L.attr + ']' : 'tr[data-chip]'), function (tr) { tr.hidden = out(tr) || k !== 'all' && tr.getAttribute('data-chip') !== k && (' ' + (tr.getAttribute('data-chip-group') || '') + ' ').indexOf(' ' + k + ' ') < 0; var t = tr.closest('table'); if (t && chipped.indexOf(t) < 0) chipped.push(t); });   // a chip shows its own rows, or a group of them (data-chip-group, one or several)
      chipped.forEach(function (t) { tableNone(t, o.said); });
    }
    return bar;
  }
  // Intent layer: a review of every page of the team's intent layer in one table, each page with one decision (delete
  // it, move it then delete it, rename it, name it as Figma does, write it, complete it, tidy it, keep it), why, and each
  // change it takes; then each component no page is written for. The most urgent decisions first.
  // Documentation (once the Intent layer page): every page of the intent layer and every component, what is written
  // about it from every source (the intent layer, Figma, the code, the contract) and what is still to write, and where.
  // Its rows read each component's documentation, defined further down: it is drawn with the Status page's first lists.
  // A word quoted for the shell, as a command to paste takes it.
  var shq = function (s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; };
  // The page a decision is about, by its kind and name as the guide shows them: "Component Button", "Template Checkout",
  // "Legend, part of Component Pie chart", "the System page". Never its file: the person reads what they decide on.
  var ilOn = function (p) {
    if (!p || p.absent || p.system) return 'the System page';
    if (p.tokens) return 'the Tokens page';
    if (p.about && p.about.partOf) return p.name + ', part of Component ' + p.about.partOf;
    if (p.missingFor) return 'Component ' + p.missingFor;
    if (p.recheckFor) return 'Component ' + p.recheckFor;
    var kind = ({ templates: 'Template', foundations: 'Foundation', patterns: 'Pattern', flows: 'Flow', pages: 'Page' })[p.layer];
    var name = (p.about && p.about.is) || p.component || p.name;
    return kind ? kind + ' ' + p.name : name ? 'Component ' + name : 'the System page';   // a row with no name is the system's
  };
  // The task that wrote a page's drafts, as the decision names it: ' from the task "<title>" (28 Oct)', or '' when the
  // drafts name none or several.
  var ilTaskOf = function (drafts) {
    var t = (drafts || []).map(function (d) { return d.task || ''; }), one = t[0];
    if (!one || t.some(function (x) { return x.toLowerCase() !== one.toLowerCase(); })) return '';
    var at = (drafts[0] || {}).at, d = at ? atOf(at) : null;
    return ' from the task "' + one + '"' + (d && !isNaN(d) ? ' (' + dayShort(d) + ')' : '');
  };
  var IL = DATA.intentLayer, fillDocs = null;
  // The Documentation page's own table and panel, for a component's Documentation area (33), as RULES_PAGE is for its
  // Rules: set once the page is drawn (fillDocs), null when the system has no Documentation page.
  var DOC_PAGE = null;
  // A system with no intent layer has the page too: one row a component, its documentation read from Figma and the code.
  var NO_LAYER = !(IL && (IL.pages || []).length);
  var DOCUMENTED = COMPONENTS.filter(function (c) { return !c.codeOnly || CODE_DOCS; });
  if (!NO_LAYER || DOCUMENTED.length) {
    if (NO_LAYER) IL = { pages: [], noPage: [] };
    hr(); navLink('documentation');
    var ilSec = section('documentation', 'System', 'Documentation', '');
    fillDocs = function () {
    var ilSrc = IL.source || {};
    var ilLink = function (p) { return (p.url ? '<a class="cc-uses-link" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.name || p.file) + '</a>' : esc(p.name || p.file)) + '<span class="pg-par-val cc-panel-only">' + esc(p.file || '') + '</span>'; };   // the file's path in the panel only: the table names the page (the owner's, 14 November 2026)
    // What a page is for: the component it names; a template, the component built from the same code file, else
    // "Template" and its file; any other page, its layer (a foundation, a pattern). Never the page's own kind field.
    var IL_LAYER = { templates: 'Template', foundations: 'Foundation', patterns: 'Pattern', flows: 'Flow', pages: 'Page' };
    var compLink = function (n) { return '<a class="cc-uses-link" href="#' + esc(cid(n)) + '">' + esc(n) + '</a>'; };
    var ilFor = function (p) {
      if (p.component) return compLink(p.component);
      // A page that names no component but is about one: the one it belongs to (a part's), or the one it is (under
      // another name).
      if (p.about && p.about.partOf) return '<span class="cc-il-partof">Part of</span>' + compLink(p.about.partOf);
      if (p.about && p.about.is) return compLink(p.about.is);
      if (p.layer === 'components') return '<span class="pg-missing">No component</span>';
      if (p.layer === 'templates') {
        var built = p.code && COMPONENTS.filter(function (c) { return ((c.api && c.api.file) || '') === p.code; })[0];
        return built ? compLink(built.name) : 'Template' + (p.code ? '<span class="pg-par-val cc-panel-only">' + esc(String(p.code).split('/').pop()) + '</span>' : '');
      }
      return esc(IL_LAYER[p.layer] || capital(String(p.layer || '').replace(/s$/, '')));
    };
    var ilGets = function (p) { return ((p.gets || []).length ? p.gets.map(function (g) { return '<p class="cc-il-line"><strong>' + esc(capital(g.what)) + (g.lines > 1 ? ' (' + esc(String(g.lines)) + ' lines)' : '') + '</strong><span class="pg-par-val">' + esc(g.to.join(', ')) + '</span></p>'; }).join('') : '<p class="pg-missing">Nothing.</p>')
      + ((p.wrong || []).some(function (f) { return f.line && (f.kind === 'name' || f.kind === 'claim'); }) ? '<p class="pg-missing">Not the sentences the system contradicts: they are left out until they are fixed.</p>' : ''); };
    // A page kept as it is: its Keep says it all, so What to do and Why stay empty rather than repeat it on every row.
    // A proposal still to answer is an item of What to do, with the page's other changes (ilChanges).
    // A component's own proposals when the row is for one with no page (to add, or a decision about it to review again).
    var ilOwn = function (p) { return p.missingFor ? [(IL.addProposals || {})[p.missingFor]].filter(Boolean) : p.recheckFor ? [(IL.noPageRechecks || {})[p.recheckFor]].filter(Boolean) : (p.proposals || []); };
    // A change to a rule (a guard, a rewrite) is decided under Changes to rules, never also under Proposal.
    var isRuleChange = function (x) { return x.kind === 'guard' || x.kind === 'rewrite'; };
    // Every proposal not answered yet: an item of the page's review, decided with its other changes (ilChanges).
    var ilOpen = function (p) { return ilOwn(p).filter(function (x) { return !x.answer; }); };
    // Its first line in bold, unless plain: under the proposed changes' own heading, which is bold.
    var ilTodo = function (p, plain) { return (p.todo || []).map(function (t, i) { return '<p class="cc-il-line">' + (i || plain ? '' : '<strong>') + pillNamesIn(t, ilNamesOf(p)) + (i || plain ? '' : '</strong>') + '</p>'; }).join('') || (p.action === 'keep' ? '' : '<p class="pg-missing">Nothing to change.</p>'); };
    // What on it the system contradicts (the content check), first: each finding, the sentence it is in, and what the
    // system has instead, with where that comes from, each name or value in it a pill. A row that is one of the page's
    // decisions shows only its own: the examples off the system on theirs, the rest on the others.
    var ilWrong = function (p) { return (p.wrong || []).filter(function (f) { return !p._part || (f.kind === 'offsystem') === (p._part === 'examples'); }).map(function (f) { return '<p class="cc-il-line"><strong>' + esc((IL.wrongKinds || {})[f.kind] || f.kind) + '</strong>' + '<span class="cc-il-text">' + (f.line ? '\u201c' + esc(f.line) + '\u201d' : ilPillText(f.says)) + '</span><span class="cc-il-label">What the system has</span><span class="cc-il-text">' + ilPillText(f.truth) + (f.source ? ' From ' + esc(f.source) + '.' : '') + '</span></p>'; }).join(''); };
    // The engine's proposed answer to a decision that is the team's (Fix, Add, Move), what it rests on, and how to say
    // yes or no to it is said in What to do (intent-proposals.mjs). A no keeps the decision on the page as it was.
    // Evidence first: each answer it could take, the one it proposes marked, with what speaks for each, where that comes
    // from and how strongly (intent-proposals.mjs → candidatesFor). Who it waits on, and who answered it.
    var IL_STRENGTH = { strong: 'Strong', some: 'Some', weak: 'Weak' };
    var ilCandidates = function (x) {
      return (x.candidates || []).map(function (c) {
        return '<div class="cc-il-group"><p class="cc-il-head">' + esc((c.answer === x.recommends ? 'Proposed · ' : '') + capital(c.says)) + '</p>'
          + (c.evidence.length ? c.evidence.map(function (e) { return '<p class="cc-il-item">' + esc(e.says) + '<span class="pg-par-val">' + esc(e.from + ' · ' + (IL_STRENGTH[e.strength] || e.strength)) + '</span></p>'; }).join('') : '<p class="cc-il-item pg-missing">Nothing the engine read speaks for it.</p>') + '</div>';
      }).join('');
    };
    var ilAnsweredBy = function (x) {
      var who = x.by || x.at ? ' by ' + esc(x.by || 'someone') + (x.at ? ' on ' + esc(dayShort(x.at)) : '') : '';
      var other = x.notOwner && x.decider ? ' ' + esc(x.decider.name) + ' decides it: the answer stands, and they should hear of it.' : '';
      return x.answer === 'no' && x.kind === 'recheck' ? '<p class="cc-il-line"><span class="pg-par-val">Withdrawn' + who + ': its question is asked again.' + other + '</span></p>'
        : x.answer === 'no' && x.kind !== 'review' ? '<p class="cc-il-line"><span class="pg-par-val">Declined' + who + ': it stays for the team to settle another way.' + other + '</span></p>'
        : x.answer ? '<p class="cc-il-line"><span class="pg-par-val">Answered ' + esc(x.answer) + who + '.' + other + '</span></p>'
        : x.decider ? '<p class="cc-il-line"><span class="pg-par-val">Waits on ' + esc(x.decider.name) + '.</span></p>' : '';
    };
    var ilProposal = function (p) {
      var list = ilOwn(p).filter(function (x) { return !isRuleChange(x); });
      return list.map(function (x) {
        return '<p class="cc-il-line"><strong>' + esc(x.kind === 'fix' ? x.subject + ': ' : '') + esc(x.proposal) + '</strong></p>'
          + (x.split ? '<p class="cc-il-line"><span class="pg-par-val">The evidence is split: a person decides.</span></p>' : '')
          // Local or shared, with its reason (local-shared.mjs): only a shared one waits on who decides it.
          + (x.scope && x.scope.reason ? '<p class="cc-il-line"><span class="pg-par-val" data-scope="' + esc(x.scope.scope) + '">' + esc(x.scope.reason) + '</span></p>' : '')
          + ((x.candidates || []).length ? ilCandidates(x) : (x.evidence || []).map(function (e) { return '<p class="cc-il-line"><span class="pg-par-val">' + esc(e) + '</span></p>'; }).join(''))
          + ilAnsweredBy(x);   // how to answer: in What to do
      }).join('');
    };
    // What the agents read from it, word for word, by kind: the one place to see what reaches them.
    var IL_READ = [['review', 'Note beside it'], ['purpose', 'Intent'], ['whenToUse', 'When to use'], ['whenNotToUse', 'When not to use'], ['mistakes', 'Common mistakes'], ['limitations', 'Limitations'], ['rules', 'Rules'], ['sections', 'Other sections']];
    // Each source with where it is written (the intent layer's spec, else its page), then what else the agents read
    // about the component: Figma's description and annotations, the code's note.
    var ilSourceHead = function (name, where) { return '<p class="cc-il-line cc-il-source-head"><strong>' + esc(name) + '</strong>' + (where ? '<span class="pg-par-val">' + esc(where) + '</span>' : '') + '</p>'; };
    var ilOthersOf = function (p) { return p.missingFor ? ((IL.noPageOthers || {})[p.missingFor] || []) : (p.others || []); };
    var ilReads = function (p) {
      var r = p.reads || {};
      // Each section a block of its own: its title, then its lines close together; a clear space before the next section.
      var own = IL_READ.filter(function (k) { return (r[k[0]] || []).length; }).map(function (k) { return '<div class="cc-il-group"><p class="cc-il-head">' + esc(k[1]) + '</p>' + r[k[0]].map(function (t) { return '<p class="cc-il-item">' + esc(t) + '</p>'; }).join('') + '</div>'; }).join('');
      return (own ? ilSourceHead('Intent layer', p.spec || p.file) + own : '') + ilOthersOf(p).map(function (o) { return ilSourceHead(o.source) + o.lines.map(function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; }).join(''); }).join('');
    };
    // Its rules, each said as what holds it (rule-checks.mjs): checked, with the check that enforces it; checkable, with
    // the guard it becomes (its yes or no is under Proposal and What to do); judgment; a vague one with the sentence
    // proposed in its place. The count first. A must or must-not rule nothing checks says so on its own line and in the
    // count: it reads exactly like one a check enforces, to a person and to an agent (rule-checks.mjs uncheckedPromises).
    var IL_RULE = { checked: 'Checked', checkable: 'Checkable', judgment: 'Judgment' };
    var ilPromise = function (x) { return /^must(-not)?$/.test(x.level || '') && x.status !== 'checked'; };
    var ilRules = function (p) {
      var r = p.ruleCheck; if (!r || !r.n) return '';
      var open = r.rules.filter(ilPromise).length;
      var head = '<p class="cc-il-line"><strong>' + esc(r.n + ' rule' + (r.n === 1 ? '' : 's') + ': ' + r.checked + ' checked, ' + r.checkable + ' checkable, ' + r.judgment + ' judgment' + (r.vague ? ' (' + r.vague + ' vague)' : '') + (open ? ', and ' + open + ' must or must-not with no check behind ' + (open === 1 ? 'it' : 'them') : '')) + '</strong></p>';
      return head + r.rules.map(function (x) {
        var who = x.answered ? [x.answered.by, x.answered.at ? dayShort(x.answered.at) : ''].filter(Boolean).join(', ') : '';
        var no = x.answer === 'no' ? ' Not checked automatically: the team chose to keep it as written guidance' + (who ? ' (' + who + ')' : '') + '.' : x.answer === 'yes' ? ' Checked on every change' + (who ? ' (' + who + ')' : '') + '.' : '';
        var said = x.status === 'checked' ? 'Held by ' + x.check + '.'
          : x.status === 'checkable' ? (x.answer === 'no' ? no.trim() : x.proposal ? 'A check could hold it: ' + x.proposal.text + no : capital(x.check || '') + '.')
          : x.vague ? (x.rewrite ? 'Too vague to check. Proposed instead: ' + x.rewrite + no : 'Too vague to check: say the component, prop, token or count it means.')
          : 'A person judges it, or a model judging the page.';
        return '<div class="cc-il-group"><p class="cc-il-head">' + esc(IL_RULE[x.status] + (x.vague ? ' · Vague' : '') + (ilPromise(x) ? ' · ' + (x.level === 'must-not' ? 'Must not' : 'Must') + ', no check behind it' : '')) + '</p><p class="cc-il-item">' + esc(x.text) + '<span class="pg-par-val">' + esc(said) + '</span></p></div>';
      }).join('');
    };
    // A component with no intent layer: what the agents read about it is its own documentation, as written, grouped by
    // where each piece is written (Figma's description or annotation, the code, the contract, the guidelines), each under
    // its kind, as an intent-layer page's reads are.
    var noLayerReads = function (p) {
      var c = docComp(p), by = {}, order = [];
      try { docIssueRows(c).forEach(function (r) { if (r.st !== 'done' || !r.written || r.kind === 'Intent layer') return; var w = docSrcNames(r.src || []).join(' · ') || 'The system'; if (!by[w]) { by[w] = []; order.push(w); } by[w].push(r); }); } catch (e) { /* its own area says it */ }
      return order.map(function (w) { return ilSourceHead(w) + by[w].map(function (r) { return '<div class="cc-il-group"><p class="cc-il-head">' + esc(r.kind) + '</p>' + r.written + '</div>'; }).join(''); }).join('');
    };
    // The sources a row's content comes from, in a word each, for the table.
    // Which layer of the intent layer a page belongs to: its area, as the Rules page has one, with a filter of its own.
    var IL_AREA = { system: 'System', foundations: 'Foundations', components: 'Components', patterns: 'Patterns', templates: 'Templates', pages: 'Pages', flows: 'Flows' };
    var IL_AREA_ORDER = ['System', 'Foundations', 'Components', 'Patterns', 'Templates', 'Pages', 'Flows'];
    // The rows the page makes itself carry no layer of their own, and each belongs somewhere: the system's tokens are a
    // foundation, the system's own row is the system, and a component with no page yet is still a component.
    var ilArea = function (p) {
      if (p.tokens) return IL_AREA.foundations;
      if (p.absent) return IL_AREA.system;
      if (p.missingFor) return IL_AREA.components;
      if (p.noLayer) return IL_AREA.components;   // a system with no intent layer: one row a component, a component's own
      return IL_AREA[p.layer] || (p.layer ? capital(p.layer) : '');
    };
    // Where a page's text comes from, as words: the Sources column joins them, and the Source filter offers them.
    // The sources its component's documentation is written in, each piece done there (docIssueRows, 08-each-kind-once.js).
    var docDoneWords = function (p) { var c0 = docComp(p), w0 = []; if (!c0) return w0; try { docIssueRows(c0).forEach(function (r) { if (r.st === 'done') docSrcNames(r.src || []).forEach(function (x) { if (x && w0.indexOf(x) < 0) w0.push(x); }); }); } catch (e) { /* none */ } return w0; };
    var ilSourceWords = function (p) {
      if (p.tokens) return NO_LAYER ? ['Figma'] : ['Figma', 'Intent layer'];   // a system with no intent layer has no token page there either: never 1 of 1 done
      if (p.absent) return ['Intent layer'];
      if (p.noLayer) return docDoneWords(p);
      var r = p.reads || {}, out = [];
      // A page the layer holds is the layer's, even while all it has is drafts to review: counted on the Intent layer
      // card as a page to review, never left out of it (a layer of drafts read 1 of 1 done, 8 December 2026).
      if (!p.missingFor && (p.file || IL_READ.some(function (k) { return (r[k[0]] || []).length; }))) out.push('Intent layer');
      ilOthersOf(p).forEach(function (o) { var w = /^Figma/.test(o.source) ? 'Figma' : o.source; if (out.indexOf(w) < 0) out.push(w); });
      // What its component's documentation already has written in the contract or the code (its guidance in
      // contract.authored.json, a role the contract gives, a comment above a prop) is a source of the page as well: a
      // layer beside a contract once showed no Contract card while every component had its guidance there (15 December
      // 2026). The intent layer stays the page's own to say, from what the page holds.
      docDoneWords(p).forEach(function (w) { if (w !== 'Intent layer' && out.indexOf(w) < 0) out.push(w); });
      return out;
    };
    var ilSources = function (p) { var w = ilSourceWords(p); return w.length ? esc(w.join(' · ')) : '<span class="pg-missing">None</span>'; };
    // A page's status in one word, as the filter and the chips before it said it.
    var IL_WORD = { review: 'Review', write: 'Missing', remove: 'Remove', keep: 'Done' };
    // Everything a page asks to change, in one place, in groups each under its own heading and count: New text for the
    // page (its drafts, each once, beside where it comes from), Changes to rules (the guards and rewrites its rules
    // propose, rule-checks.mjs: one with nothing but the engine's own reading behind it says so on its own line, No its
    // answer until a person says otherwise), and Other changes (what is still to write, a part's page to move, the notes no agent
    // reads). Three actions a group, under it, never on an item: Approve all, Change, Drop all, each copying its decision
    // on everything the group shows, in the person's words, for the person's agent. Never where each is written (the agent finds it).
    var REVIEW_LINE = /^Review (its draft|these \d+ drafts)\b/;   // the engine's line for the drafts alone (intent-layer.mjs): the card says it for every change
    // Where a draft comes from (draft-sources.mjs): each prop it names as the code has it, a name only Figma has (never
    // a prop the code takes: said as a warning), and the line it says again, wherever it is written.
    // A draft's words with each `name` in it a pill, as names are everywhere on the page.
    var ilPillText = function (t) { return esc(String(t || '')).replace(/`([^`]+)`/g, function (m, n) { return '<code class="cc-name">' + n + '</code>'; }); };
    // The names a page's sentences carry (its component, the one it lives inside, its own), each a pill wherever it is
    // said, as every name in the guide is (the owner's, 14 November 2026). Only this page's names: a word like "table"
    // in a sentence stays a word.
    var ilNamesOf = function (p) { return [p.component, p.partOf, p.missingFor, p.recheckFor, p.name].filter(function (n) { return n && String(n).length > 1; }); };
    // Where a draft's words come from (draft-sources.mjs), in parts: each prop it names as the code has it, the line it
    // says again, and what is wrong with it (a name only Figma has, with the wording offered instead).
    var ilDraftParts = function (d, p) {
      var f = d.from; if (!f) return { out: [], figmaOnly: [], rewrite: null, code: null };
      var file = function (x) { return String(x || '').split('/').pop(); };
      var code = file(p.code || ((f.props || []).filter(function (x) { return x.file; })[0] || {}).file) || 'the code';
      var tick = function (x) { return '`' + x + '`'; };
      var out = (f.props || []).filter(function (x) { return x.from !== 'Figma'; }).map(function (x) { return 'The code: ' + tick(x.name) + ', a prop of ' + (file(x.file) || code) + (x.options && x.options.length ? ', takes ' + x.options.map(tick).join(', ') : '') + '.'; });
      if (f.line) out.push('Says again: “' + f.line.text + '” (' + f.line.from + ').');
      var carries = function (n) { var k = (f.carriers || {})[n]; return k ? ' The code carries it in ' + (k.field ? 'the ' + tick(k.field) + ' field of ' + tick(k.prop) : tick(k.prop)) + '.' : ''; };
      return { out: out, code: code, rewrite: f.rewrite && f.rewrite !== d.text ? f.rewrite : null,
        figmaOnly: (f.figmaOnly || []).map(function (n) { return tick(n) + ' is a property of the Figma component, not a prop of ' + code + '.' + carries(n); }) };
    };
    // A draft's notes: what is wrong with it, in a box with its fix (the owner's, 12 November 2026), then where its
    // words come from, less what the card already said once over every draft (skip). The fix has no button of its own:
    // its group's first action takes it (one set of actions a panel, the owner's, 14 December 2026).
    var ilDraftFrom = function (d, p, skip) {
      var x = ilDraftParts(d, p), box = '';
      if (x.figmaOnly.length || x.rewrite) {
        box = '<div class="cc-il-fix"><strong>' + esc(x.figmaOnly.length ? 'This names something the code doesn\'t have.' : 'This could say it better.') + '</strong> ' + x.figmaOnly.map(ilPillText).join(' ')
          + (x.rewrite ? '<span class="cc-il-fix-use">Use instead: “' + ilPillText(x.rewrite) + '”</span>'
            : '<span class="cc-il-fix-use">' + esc('Change the draft to say what the code does, or name it as Figma\'s.') + '</span>') + '</div>';
      }
      return box + x.out.filter(function (t) { return !(skip && skip[t]); }).map(function (t) { return '<span class="cc-il-source">' + ilPillText(t) + '</span>'; }).join('');
    };
    // How many drafts need a fix before they are approved.
    var ilNeedsFix = function (d, p) { var x = ilDraftParts(d, p); return !!(x.figmaOnly.length || x.rewrite); };
    var ilDraftsToFix = function (drafts, p) { return drafts.filter(function (d) { return ilNeedsFix(d, p); }).length; };
    // One item: what it is and its body, with the words each answer adds to its group's decision (steps: approve,
    // change, drop). Its callers' other words (changeTo, opt) are not used: the panel edits nothing in place.
    // One decision a card, for the person who decides (the owner's, 14 December 2026): its question as the heading,
    // one line of why in plain words, what it would say when there is text to approve, then Yes, No and Edit. How and
    // where to do it are the agent's, in the decision the buttons copy, never on the card.
    var WTD_SPLIT = '<!--cc-wtd-->';
    var plainText = function (h) { return String(h || '').replace(/<[^>]*>/g, ' ').replace(/[<>]/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); };
    var wtdBody = function (o) {
      var part = function (label, html) { return '<span class="wtd-part">' + (label ? '<span class="wtd-label">' + esc(label) + '</span>' : '') + '<span class="wtd-text">' + html + '</span></span>'; };
      return '<span class="wtd-head">' + ilPillText(o.q) + '</span>' + (o.why ? part('', ilPillText(o.why)) : '') + (o.say ? part(o.sayLabel || 'It would say', ilPillText(o.say)) : '') + (o.codes || '') + (o.extra || '');
    };
    // What the page measures, in words a person reads (suggestedStage, 32-a-component-s-state-in-parity.js).
    var STAGE_WORDS = { 'Parity Partial': 'it differs from Figma in places', 'Parity Differs': 'it differs from Figma', 'Parity Review': 'its match with Figma is not checked yet', 'Accessibility Issues': 'it has accessibility issues', 'Accessibility Review': 'its accessibility is not checked yet', 'Documentation Missing': 'it has no documentation', 'Documentation Review': 'its documentation needs a look' };
    var stageWhy = function (t) { var m = /\(([^)]*)\)\.?\s*$/.exec(plainText(t)); if (!m) return plainText(t); var w = m[1].split(' · ').map(function (x) { return STAGE_WORDS[x] || x; }); return capital(w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w[0]) + '.'; };
    // A thing still to write, asked as a question.
    var WTD_ASK = { 'Part or component': 'Is it a part of another component?', 'What it is': 'Say what it is?', 'What each prop is for': 'Describe what each property is for?', 'Role': 'Add its role to its page?', 'Properties': 'Publish its properties to the shared docs?', 'Names that do not exist': 'Rename what the system does not have?', 'Slots': 'Describe its slots?', 'Events': 'Describe its events?', 'Example': 'Add an example?', 'When to use': 'Say when to use it?', 'When not to use': 'Say when not to use it?', 'Common mistakes': 'List its common mistakes?', 'Limitations': 'Say what it cannot do?', 'Do and don\'t': 'Add its do\'s and don\'ts?' };
    // Why each thing to write matters, said once for every component: what an agent cannot do without it.
    var WTD_WHY = { 'What it is': 'An agent reads this first to pick the right component.', 'Properties': 'The shared docs still list its old properties, so an agent sets ones that are gone.', 'What each prop is for': 'Without it an agent guesses what each property does.', 'Names that do not exist': 'An agent would look for something the system does not have.', 'Part or component': 'Until someone says, it is documented as a component of its own.', 'Do and don\'t': 'An agent repeats the mistakes nobody wrote down.', 'Role': 'Screen readers and agents need to know what it is.', 'When to use': 'An agent picks it for the wrong job.', 'When not to use': 'An agent picks it for the wrong job.', 'Common mistakes': 'An agent repeats the mistakes nobody wrote down.', 'Limitations': 'An agent asks it for what it cannot do.', 'Example': 'An agent copies an example before it reads a rule.', 'Slots': 'Without it an agent guesses what goes inside.', 'Events': 'Without it an agent guesses what it reports back.' };
    var wtdWrite = function (x) {
      var r = x.raw || {}, what = String(x.what);
      if (x.q) return { q: x.q, why: x.why, say: x.say, codes: x.codes };
      if (/^Stage$/.test(what)) { var to = /\((\w+)\)\.?\s*$/.exec(plainText(r.how || r.todo)), keep = /^Keep (\w+)/.exec(plainText(r.how || r.todo)); return { q: keep && to ? 'Change its stage from ' + keep[1] + '?' : 'Mark this component as ' + capital(to ? to[1] : 'beta') + '?', why: stageWhy(r.why) }; }
      var why = plainText(r.why) || WTD_WHY[what] || '';
      return { q: WTD_ASK[what] || 'Write its “' + what + '”?', why: why };
    };
    var ilItem = function (head, body, steps) {
      var said = function (k) { return steps[k] ? ' data-il-' + k + '="' + esc(steps[k]) + '"' : ''; };
      // Every item a bullet, the list read at a glance (the owner's, 12 November 2026); its head, when the card has not
      // said it already, its first words.
      if (head && head.q) return '<li class="cc-il-line cc-il-change cc-il-item cc-wtd" data-il-item' + said('approve') + said('change') + said('drop') + '>' + wtdBody(head) + '</li>';
      return '<li class="cc-il-line cc-il-change cc-il-item" data-il-item' + said('approve') + said('change') + said('drop') + '>' + (head ? '<strong>' + esc(head) + '</strong>' : '') + body + '</li>';
    };
    // A group: its heading and count, its items, those the engine has no ground for (quiet: shown like the rest, under a
    // line saying so, and left as they are by its actions), then its three actions below them all: Approve all, Change,
    // Drop all. Each copies its decision on the items above that line, never on those.
    var IL_DO = [['approve', 'Approve all', 'Approve'], ['change', 'Change', 'Change'], ['drop', 'Drop all', 'Drop']];
    // bare: the group's heading left out, when the card's own sentence already says what it is (the drafts alone).
    // intro: what every item shares (where their words come from), said once under the heading, over them.
    var ilGroup = function (key, head, items, all, quiet, bare, intro) {
      quiet = quiet || []; var n = items.length + quiet.length; if (!n) return '';
      all = all || {};
      var said = function (k) { return all[k] ? ' data-il-all-' + k + '="' + esc(all[k]) + '"' : ''; };
      // labels: a group's own word for an action (a line to fix is not approved: its suggested wording is used).
      // skip: an action none of its items can take.
      var acts = items.length && !all.none ? '<div class="cc-il-group-actions" role="group" aria-label="' + esc(head) + '">' + (all.yesNo ? [IL_DO[0], IL_DO[2], IL_DO[1]] : IL_DO).filter(function (d) { return (all.skip || []).indexOf(d[0]) < 0; }).map(function (d) {
        return sysButton('button', (all.labels || {})[d[0]] || (items.length === 1 || d[0] === 'change' ? d[2] : d[1] + ' ' + items.length), ' data-il-all="' + key + '" data-il-do="' + d[0] + '" title="' + esc('Sends the decision to your agent') + '"', 'cc-il-act cc-btn--l cc-btn--' + d[0], null, decideMark(d[0]));
      }).join('') + '<span class="cc-decide-said"></span></div>' : '';
      return '<div class="cc-il-group-decide" data-il-group="' + key + '"' + said('approve') + said('change') + said('drop') + '>' + (bare ? '' : '<div class="cc-il-group-head"><strong>' + esc(head + ' (' + n + ')') + '</strong></div>') + (intro || '') + (items.length ? '<ul class="cc-il-points' + (bare && items.length === 1 && !quiet.length ? ' cc-il-points--one' : '') + '">' + items.join('') + '</ul>' : '') + acts
        + (quiet.length ? '<div class="cc-il-quiet"><ul class="cc-il-points">' + quiet.join('') + '</ul>'
          // its own way to say yes, a button as the group's: it copies the decision on these alone
          + '<div class="cc-il-group-actions" role="group" aria-label="' + esc(head + ', optional') + '">' + sysButton('button', quiet.length === 1 ? 'Turn it on' : 'Turn all ' + quiet.length + ' on', ' data-il-all="' + key + '" data-il-do="approve" data-il-quiet title="' + esc('Sends the decision to your agent') + '"', 'cc-il-act cc-btn--l cc-btn--approve', null, decideMark('approve')) + SAID + '</div></div>' : '') + '</div>';
    };
    // A group's decision, in the person's words: the group's own words for it when it has them (all: "Approve all 3
    // drafts"), else each item's in turn (steps: those the group proposes, never one it has no ground for).
    // → the decision to copy, or '' when there is nothing to decide.
    var ilGroupDecision = function (on, all, steps) {
      var said = all ? [all] : steps.filter(Boolean);
      return said.length ? on + capital(said.join(', then ')) + '.' : '';
    };
    // open: the page's proposals not answered yet. Its rule changes are Changes to rules; the others (a page to write, a
    // name to keep, a part's page, a page to review again) Decisions about the page, each with the same three actions.
    // A long list of names: the first five as pills, the rest behind one button to open (the owner's, 12 November 2026).
    var namesShown = namePills;   // the guide's one list of names (00-start.js)
    // A draft as a person reads it: a role is written "Role: cell" (a reader keeps it as a line, and lists it under
    // Rules), said here as what it means. "none" is no role at all, never a role called none.
    var ilDraftShown = function (t) {
      var role = /^Role:\s*([\w-]+)\.?$/i.exec(String(t));
      if (!role) return { text: String(t) };
      return { where: 'Role', text: /^(none|presentation)$/i.test(role[1]) ? 'It has no role of its own. A screen reader reads only what is inside it.' : 'A screen reader announces it as a `' + role[1] + '`.' };
    };
    // Where each draft's words come from (the code's prop, a line it says again), in a card of its own under What to do.
    var ilDraftSources = function (p) {
      if (p.missingFor || (p._part && p._part !== 'drafts' && p._part !== 'fix')) return '';
      // A role is one word: another line holding that word ("Slots: none") is not saying it again.
      return (p.drafts || []).filter(function (d) { return !p._part || ilNeedsFix(d, p) === (p._part === 'fix'); }).map(function (d) { var out = ilDraftParts(d, p).out.filter(function (t) { return !(ilDraftShown(d.text).where && /^Says again/.test(t)); }); return out.length ? '<p class="cc-il-line"><strong>' + esc(ilDraftShown(d.text).where || d.where) + ':</strong> ' + out.map(ilPillText).join(' ') + '</p>' : ''; }).join('');
    };
    // One set of actions a panel (the owner's, 14 December 2026): the decisions a row holds, each a row of its own when
    // there are several (ilPartsOf), so no panel ever asks for two answers. Lines to fix apart from those ready, the
    // rule checks a person decides apart from the ones only offered. A component with no page asks first whether it
    // gets one, alone: what its page would say depends on that answer, and is shown once it is given.
    // The page's examples written off the system (example-system.mjs): a decision of their own, a row apart, each line
    // with its fix, never said again under another of the page's rows.
    var ilOff = function (p) { return (p.wrong || []).filter(function (f) { return f.kind === 'offsystem'; }); };
    var ilPageAsked = function (p, open) { return !!p.missingFor && (open || []).some(function (x) { return !isRuleChange(x); }); };
    var ilPartsIn = function (p, write, notes, open) {
      write = write || []; notes = notes || []; open = open || [];
      if (ilPageAsked(p, open)) return ['asks'];
      var drafts = p.missingFor ? [] : (p.drafts || []), rules = open.filter(isRuleChange), out = [];
      if (ilOff(p).length) out.push('examples');
      if (p.partOf && p.component && !write.some(function (x) { return x.part; })) out.push('move');
      if (drafts.some(function (d) { return ilNeedsFix(d, p); })) out.push('fix');
      if (drafts.some(function (d) { return !ilNeedsFix(d, p); })) out.push('drafts');
      if (rules.some(function (x) { return !x.quiet; })) out.push('rules');
      if (rules.some(function (x) { return x.quiet; })) out.push('checks');
      if (open.some(function (x) { return !isRuleChange(x); })) out.push('asks');
      if (write.length || notes.length) out.push('other');
      return out;
    };
    var ilChanges = function (p, write, notes, task, open) {
      var seen = {}, drafts = [];
      (p.missingFor ? [] : p.drafts || []).forEach(function (d) {
        var k = String(d.where) + '\u0000' + String(d.text).replace(/\s+/g, ' ').trim();
        if (seen[k]) return; seen[k] = 1; drafts.push(d);
      });
      write = write || []; notes = notes || []; open = open || [];
      var pageAsked = ilPageAsked(p, open);
      if (pageAsked) { write = []; notes = []; }
      var rules = open.filter(isRuleChange), asks = open.filter(function (x) { return !isRuleChange(x); });
      var offs = pageAsked || (p._part && p._part !== 'examples') ? [] : ilOff(p);
      var off = notes.filter(function (n) { return /^yes/i.test(n.remove || ''); }), fix = notes.filter(function (n) { return off.indexOf(n) < 0; });
      var parts = write.filter(function (x) { return x.part; }), toWrite = write.filter(function (x) { return !x.part; });
      // A page that only lives inside another component's: its move is a decision with its buttons too, as a part's page
      // under Other changes is (the owner's, 12 November 2026: no task without a way to act on it).
      var moveTo = p.partOf && p.component && !write.some(function (x) { return x.part; }) ? { root: p.partOf, name: p.component } : null;
      // A row that is one of a page's decisions (ilSplit) holds that decision alone: the others are rows of their own.
      if (p._part) {
        drafts = p._part === 'fix' || p._part === 'drafts' ? drafts.filter(function (d) { return ilNeedsFix(d, p) === (p._part === 'fix'); }) : [];
        if (p._part !== 'move') moveTo = null;
        rules = p._part === 'rules' || p._part === 'checks' ? rules.filter(function (x) { return !!x.quiet === (p._part === 'checks'); }) : [];
        if (p._part !== 'asks') asks = [];
        if (p._part !== 'other') { write = []; notes = []; off = []; fix = []; parts = []; toWrite = []; }
        open = rules.concat(asks);
      }
      var nd = drafts.length, n = nd + open.length + write.length + notes.length + offs.length + (moveTo ? 1 : 0);
      if (!n) return '';
      var noteOf = function (x) { return capital(x.what || x.text); }, q = function (x) { return '"' + x + '"'; };
      var noteBody = function (x, why) { return '<span class="pg-par-val">“' + esc(noteOf(x)) + '”</span><span class="cc-il-text">' + esc(why) + '</span>'; };
      // Each decision in the person's words: the system's command, the page by its kind and name, then each item's. Never
      // a file or a flag: the agent finds the page and runs the rest.
      var on = ENGINE + ' on ' + ilOn(p) + ', ', from = ilTaskOf(p.missingFor ? [] : p.drafts);
      var noFile = function (w) { return String(w || '').replace(/^[^,]*\.(?:md|json)\b,?\s*/i, ''); };
      // What every draft shares is said once, in the card's own sentence (the owner's, 12 November 2026): the section they
      // go in. With the drafts alone, that sentence is the group's heading too, and each draft a bullet.
      var oneWhere = nd > 1 && drafts.every(function (d) { return d.where === drafts[0].where; }) ? drafts[0].where : null;
      var onlyDrafts = nd > 0 && !open.length && !write.length && !notes.length;
      // Where the drafts' words come from, said once over them all when several share it, never under each.
      var seenOut = {}; drafts.forEach(function (d) { ilDraftParts(d, p).out.forEach(function (t) { seenOut[t] = (seenOut[t] || 0) + 1; }); });
      var draftItems = drafts.map(function (d) {
        var t = String(d.text);
        // One line a draft: its section as its label, on the same line (none when the card's sentence says it).
        // A role is written "Role: cell" (a reader keeps it as a line), and read under Rules: said here as what it means.
        var shown = ilDraftShown(t), label = oneWhere || (onlyDrafts && nd === 1) ? '' : '<strong class="cc-il-say">' + esc(shown.where || d.where) + ':</strong> ';
        // One style a line: its section and its words, the same colour (the owner's, 14 November 2026). Where its words
        // come from is a card of its own under What to do (ilDraftSources), never a grey note on the line.
        return ilItem('', '<span class="pg-par-val">' + label + ilPillText(shown.text) + '</span>' + (d.code != null ? '<pre class="cc-il-example"><code>' + esc(String(d.code)) + '</code></pre>' : '') + ilDraftFrom(d, p, seenOut),
          // A line to fix is never approved as it is: its first action takes the wording offered, when there is one.
          { approve: !ilNeedsFix(d, p) ? 'Approve the draft ' + q(t) : ilDraftParts(d, p).rewrite ? 'Change the draft ' + q(t) + ' to ' + q(ilDraftParts(d, p).rewrite) : '', change: 'Change the draft ' + q(t) + ': ask me for my words', changeTo: 'Change the draft ' + q(t) + ' to "{to}"', drop: 'Drop the draft ' + q(t) },
          null, { edit: t, tips: { approve: 'Agents use it as written from the next run.', drop: 'It is deleted, and no agent ever gets it.' } });
      });
      // A line that needs a fix comes first, on its own, with no Approve all: the rest are ready, and approved together.
      // With one set apart, the rest's decision names each of them (an "all" would take the one to fix with it).
      var needsFix = drafts.map(function (d) { return ilNeedsFix(d, p); });
      var nRewrite = drafts.filter(function (d) { return !!ilDraftParts(d, p).rewrite; }).length;
      var fixItems = draftItems.filter(function (h, i) { return needsFix[i]; }), okItems = draftItems.filter(function (h, i) { return !needsFix[i]; }), nok = okItems.length;
      // A proposal's answers: its own (options) when it lists them, else yes and no; approve is the first, drop the other.
      var answers = function (x) { var o = (x.options && x.options.length) ? x.options : [{ answer: 'yes', does: x.yes || '' }, { answer: 'no', does: x.no || '' }]; return [o[0], o[1] || o[0]]; };
      var says = function (a, x) { var w = String(a.answer).toLowerCase(); return (w === 'yes' ? 'Yes' : w === 'no' ? 'No' : q(a.answer)) + ' to ' + q(x.proposal); };
      var ruleItem = function (x, def) {
        var to = x.kind === 'rewrite' ? x.rewrite : String(x.proposal).replace(/^[\s\S]*?as a check: /, '');
        var yes = ((x.candidates || []).filter(function (c) { return c.answer === 'yes'; })[0] || {}).evidence || [], a = answers(x);
        // A quiet one's reason is its group's note already, never said again on it.
        // Only what a person weighs: what the team said before, never the file a yes is written into (the owner's, 14 December 2026).
        var why = x.quiet ? '' : yes.map(function (e) { return e.says; }).filter(function (w) { return !/^(The edit check can hold it|A yes writes it into)/.test(w); }).join(' ');
        // Said as what a person does: an option when only the engine's reading backs it (the owner's, 12 November 2026).
        var head = x.kind === 'rewrite' ? (x.quiet ? 'Also rewrite this rule (optional)' : 'Rewrite this rule') : (x.quiet ? 'Also check this rule automatically? (optional)' : 'Check this rule automatically?');
        var plainRule = String(x.rule || '').replace(/`([^`]*)`/g, '$1');
        var said = x.kind === 'rewrite' ? ['It would then read: ' + to] : x.inWords ? ['If yes, on every change the engine checks that ' + x.inWords + '.', 'If no, it stays written guidance and is not asked again.'] : ['The engine would then check that ' + to.charAt(0).toLowerCase() + to.slice(1)];
        if (!x.quiet) return ilItem(x.kind === 'rewrite' ? { q: 'Rewrite this rule?', say: to, extra: '<span class="wtd-part"><span class="wtd-label">The rule now</span><span class="wtd-text">' + esc(plainRule) + '</span></span>' + ilAnsweredBy(x) }
          : { q: x.inWords ? 'Check on every change that ' + x.inWords + '?' : 'Check this rule on every change?', why: 'Anyone who breaks it is told, in design and in code.', say: plainRule, sayLabel: 'The rule', extra: ilAnsweredBy(x) }, '',
          { approve: says(a[0], x), change: 'Change ' + q(x.proposal) + ': ask me for my words', changeTo: 'Change ' + q(x.proposal) + ' to "{to}"', drop: says(a[1], x) }, def, { edit: to, tips: { approve: a[0].does, drop: a[1].does } });
        return ilItem(head, '<span class="pg-par-val">“' + esc(plainRule) + '”</span>' + said.map(function (w) { return '<span class="cc-il-text">' + esc(w) + '</span>'; }).join('') + (why ? '<span class="cc-il-source">' + esc(why) + '</span>' : '') + ilAnsweredBy(x),
          { approve: says(a[0], x), change: 'Change ' + q(x.proposal) + ': ask me for my words', changeTo: 'Change ' + q(x.proposal) + ' to "{to}"', drop: says(a[1], x) }, def, { edit: to, tips: { approve: a[0].does, drop: a[1].does } });
      };
      var askItem = function (x) {
        var a = answers(x), head = ({ add: 'A page to write', fix: 'A name to keep', move: 'A part\'s page', review: 'A page to review again', recheck: 'A decision to review again' })[x.kind] || 'A decision';
        var askQ = (x.kind === 'fix' ? x.subject + ': ' : '') + x.proposal;
        if (/\?\s*$/.test(askQ)) return ilItem({ q: askQ, why: x.split ? 'The evidence is split: a person decides.' : '', extra: ilAnsweredBy(x) }, '',
          { approve: says(a[0], x), change: 'Change ' + q(x.proposal) + ': ask me for my words', changeTo: 'Change ' + q(x.proposal) + ' to "{to}"', drop: says(a[1], x) }, null, { edit: x.proposal, tips: { approve: a[0].does, drop: a[1].does } });
        return ilItem(head, '<span class="pg-par-val">' + esc((x.kind === 'fix' ? x.subject + ': ' : '') + x.proposal) + '</span>' + (x.split ? '<span class="cc-il-source">The evidence is split: a person decides.</span>' : '') + ilAnsweredBy(x),
          { approve: says(a[0], x), change: 'Change ' + q(x.proposal) + ': ask me for my words', changeTo: 'Change ' + q(x.proposal) + ' to "{to}"', drop: says(a[1], x) }, null, { edit: x.proposal, tips: { approve: a[0].does, drop: a[1].does } });
      };
      var stageTo = function (x) { var m = /\((\w+)\)\.?\s*$/.exec(plainText((x.raw || {}).how || (x.raw || {}).todo)); return m ? m[1] : null; };
      var otherItems = toWrite.map(function (x) { if (/^Stage$/.test(x.what) && stageTo(x)) return ilItem(wtdWrite(x), '', { approve: 'set its stage to ' + stageTo(x), drop: 'leave its stage as it is for now', change: 'ask me which stage it is' });
        return ilItem(wtdWrite(x), x.html, { drop: 'leave ' + q(x.what) + ' as it is for now', approve: 'write ' + q(x.what) + (noFile(x.where) ? ' ' + noFile(x.where) : '') + ' as drafts I review', change: 'for ' + q(x.what) + ', ask me what to write', changeTo: 'for ' + q(x.what) + ', write "{to}" as a draft I review' }, null, { edit: '', tips: { approve: 'Your agent drafts it for you to review.', drop: 'It stays to write.' } }); })
        .concat(parts.map(function (x) { return ilItem({ q: 'Move this page into ' + x.part.root + '’s page?', why: 'It only lives inside it, so what it says moves into that page, and this page goes.' }, x.html, { drop: 'keep ' + x.part.name + '\'s page as a page of its own', approve: 'copy what this page says into Component ' + x.part.root + '\'s page, under Parts, as ### ' + x.part.name + ', then delete this page', change: 'ask me what to copy into Component ' + x.part.root + '\'s page' }, null, { tips: { drop: 'The page stays as it is.' } }); }))
        .concat(off.map(function (x) { return ilItem({ q: 'Remove this note from ' + (x.from || 'the page') + '?', why: x.why || x.remove.replace(/^yes[:,]?\s*/i, '') || 'Nothing in it reaches an agent.', say: noteOf(x), sayLabel: 'The note' }, '', { drop: 'keep ' + q(noteOf(x)) + ' as it is', approve: 'remove ' + q(noteOf(x)) + ' where it lives', change: 'for ' + q(noteOf(x)) + ', ask me what to change', changeTo: 'change ' + q(noteOf(x)) + ' to "{to}" where it lives' }, null, { edit: noteOf(x), tips: { drop: 'The note stays as it is.' } }); }))
        .concat(fix.map(function (x) { return ilItem({ q: 'Change this note in ' + (x.from || 'the page') + '?', why: [x.why, x.fix].filter(Boolean).join(' '), say: noteOf(x), sayLabel: 'The note' }, '', { drop: 'keep ' + q(noteOf(x)) + ' as it is', approve: 'for ' + q(noteOf(x)) + ', ' + (x.fix ? x.fix.charAt(0).toLowerCase() + x.fix.slice(1).replace(/\.$/, '') : 'say what an agent should take from it'), change: 'for ' + q(noteOf(x)) + ', ask me what to change', changeTo: 'change ' + q(noteOf(x)) + ' to "{to}" where it lives' }, null, { edit: noteOf(x), tips: { drop: 'The note stays as it is.' } }); }));
      // Each example line off the system, with what to write in its place: the person's yes changes it where the page lives.
      var exampleItems = offs.map(function (f) {
        var line = String(f.line || f.says), fix = String(f.fix || '').replace(/\.$/, '');
        return ilItem({ q: 'Change this example line?', why: f.fix, say: line, sayLabel: 'The line' }, '',
          { approve: 'in the example ' + q(line) + ', ' + fix.charAt(0).toLowerCase() + fix.slice(1), change: 'for the example ' + q(line) + ', ask me what to change', changeTo: 'change the example ' + q(line) + ' to "{to}"', drop: 'keep the example ' + q(line) + ' as it is' });
      });
      // Sections: one alone has no heading (the card's sentence says what it is), several each keep theirs.
      var moveItems = moveTo ? [ilItem({ q: 'Move this page into ' + moveTo.root + '’s page?', why: 'It only lives inside it, so what it says moves into that page, and this page goes.' }, '',
        { approve: 'copy what this page says into Component ' + moveTo.root + '\'s page, under Parts, as ### ' + moveTo.name + ', then delete this page', change: 'ask me what to copy into Component ' + moveTo.root + '\'s page', drop: 'keep ' + moveTo.name + '\'s page as a page of its own' }, null, { tips: { drop: 'The page stays as it is.' } })] : [];
      // One decision a card (the owner's, 14 December 2026), each answered Yes, No or Edit: every decision here but a set
      // of new lines to review together, a line to fix first, and the checks only offered.
      if (!fixItems.length && nd <= 1 && offs.length <= 1 && !rules.some(function (x) { return x.quiet; })) {
        var YNE = { yesNo: true, labels: { approve: 'Yes', change: 'Edit', drop: 'No' } };   // the answers in the order a person gives them
        var box = function (h) { return '<div class="cc-il-draft" data-il-review data-il-on="' + esc(on) + '"><div class="cc-il-draft-text">' + h + '</div></div>'; };
        var lineQ = drafts.map(function (d) { var t = String(d.text), shown = ilDraftShown(t); return ilItem({ q: 'Add this line to “' + (shown.where || d.where) + '”?', say: shown.text, extra: ilDraftFrom(d, p, {}) }, '',
          { approve: 'Approve the draft ' + q(t), change: 'Change the draft ' + q(t) + ': ask me for my words', changeTo: 'Change the draft ' + q(t) + ' to "{to}"', drop: 'Drop the draft ' + q(t) }); });
        var one = [].concat(exampleItems.map(function (h) { return ['examples', h]; }), lineQ.map(function (h) { return ['drafts', h]; }), moveItems.map(function (h) { return ['move', h]; }), rules.map(function (x) { return ['rules', ruleItem(x)]; }), asks.map(function (x) { return ['asks', askItem(x)]; }), otherItems.map(function (h) { return ['other', h]; }));
        if (one.length) return one.map(function (k) { return box(ilGroup(k[0], '', [k[1]], YNE, null, true)); }).join(WTD_SPLIT);
      }
      var sections = [exampleItems.length, fixItems.length, nok, rules.length, asks.length, otherItems.length, moveItems.length].filter(Boolean).length, alone = sections === 1;
      var html = ilGroup('examples', 'Example lines to change', exampleItems, { drop: 'keep its example lines as they are' }, null, alone)
        + ilGroup('fix', 'Fix first', fixItems, { labels: { approve: nRewrite === 1 ? 'Use the suggested wording' : 'Use the ' + nRewrite + ' suggested wordings' }, skip: nRewrite ? [] : ['approve'] }, null, alone)
        + ilGroup('drafts', fixItems.length ? 'Ready to approve' : 'New text for the page', okItems, fixItems.length ? {} : { approve: (nok === 1 ? 'Approve its draft' : 'Approve all ' + nok + ' drafts') + from, change: nok === 1 ? 'Change its draft: ask me for my words' : 'Change the drafts: ask me which, and for my words', drop: (nok === 1 ? 'Drop its draft' : 'Drop all ' + nok + ' drafts') + from }, null, alone)
        + ilGroup('move', 'Move this page', moveItems, null, null, alone)   // the page's own task first, before any rule it holds
        + ilGroup('rules', 'Changes to rules', rules.filter(function (x) { return !x.quiet; }).map(function (x) { return ruleItem(x); }), null, rules.filter(function (x) { return x.quiet; }).map(function (x) { return ruleItem(x, 'drop'); }), alone)
        + ilGroup('asks', 'Decisions about the page', asks.map(askItem), null, null, alone)
        + ilGroup('other', 'Other changes', otherItems, { drop: 'write nothing new and leave ' + (notes.length ? 'its notes' : 'the page') + ' as ' + (notes.length ? 'they are' : 'it is') }, null, alone);
      // The task alone: how the actions work is said on each action (its title), never as a line of its own (the owner's, 12 November 2026).
      var page = /^the /.test(ilOn(p)) ? ilOn(p) : ilOn(p) + '\'s page', toFix = ilDraftsToFix(drafts, p), names = ilNamesOf(p);
      var said = function (t) { return '<p class="cc-il-line"><strong>' + pillNamesIn(t, names) + '</strong></p>'; };
      var nr = rules.length, quietOnly = nr && rules.every(function (x) { return x.quiet; }), no = otherItems.length;
      // The panel's title names the page, so its task never names it again: it says only what to do (the owner's,
      // 14 November 2026), each name once.
      var onlyMove = moveTo && !nd && !open.length && !write.length && !notes.length;
      var onlyExamples = offs.length && !nd && !open.length && !write.length && !notes.length && !moveTo;
      var lead = onlyExamples ? said('Change ' + (offs.length === 1 ? 'one example line' : offs.length + ' example lines') + ' on this page to what the system has. Agents copy an example as it is written.')
        : p._part === 'fix' ? said('Fix ' + (nd === 1 ? 'one new line' : nd + ' new lines') + ' for this page. Once fixed, ' + (nd === 1 ? 'it is' : 'they are') + ' ready to approve.')
        : onlyDrafts ? said('Review ' + (nd === 1 ? 'one new line' : nd + ' new lines') + (oneWhere || nd === 1 && drafts[0].where ? ' for ' + (oneWhere || drafts[0].where) : ' for this page') + '. Once approved, agents use ' + (nd === 1 ? 'it' : 'them') + '.' + (toFix ? ' ' + toFix + (toFix === 1 ? ' needs' : ' need') + ' a fix before you approve.' : ''))
        : onlyMove ? said('Move this page into ' + moveTo.root + '.')
        : pageAsked ? said('Decide whether it gets a page of its own in the intent layer.')
        : p._part === 'rules' || p._part === 'checks' ? said(quietOnly ? 'The engine can check ' + (nr === 1 ? 'one of this page\'s rules' : nr + ' of this page\'s rules') + ' for you. Turn on the ' + (nr === 1 ? 'check' : 'ones') + ' you want.' : 'Decide whether the engine checks ' + (nr === 1 ? 'this rule' : 'these ' + nr + ' rules') + '.')
        : p._part === 'asks' ? said('Decide ' + (asks.length === 1 ? 'one thing' : asks.length + ' things') + ' about this page.')
        : p._part === 'other' ? said('Make ' + (no === 1 ? 'one change' : no + ' changes') + ' to this page.')
        : task && !/pg-missing/.test(task) ? task : '';
      return lead + '<div class="cc-il-draft" data-il-review data-il-on="' + esc(on) + '"><div class="cc-il-draft-text">' + html + '</div></div>';
    };
    var ilWhy = function (p) { return ilWrong(p) + (p.component || p.layer !== 'components' ? ((p.notUsed || []).length ? p.notUsed.map(function (n) { return '<p class="cc-il-line"><strong>' + esc(capital(n.what)) + '</strong><span class="pg-par-val">' + esc(n.why) + '</span></p>'; }).join('') : (p.action === 'keep' || (p.wrong || []).length ? '' : '<p class="pg-missing">Everything on it reaches the agents.</p>')) : '<p class="cc-il-line">' + esc((p.notUsed[0] || {}).why || '') + '</p>'); };
    // What is still to write about the component a row is for, from every source: each piece of its documentation not
    // written yet or to check (its Documentation area's rows), with where to write it (Figma, the intent layer). Its page
    // in the intent layer is the row's own decision, never repeated here.
    var docComp = function (p) { var n = p.missingFor || p.component || (p.about && p.about.is); return n ? COMPONENTS.filter(function (c) { return c.name === n; })[0] || null : null; };
    var docLeft = function (p) {
      if (p._left) return p._left;
      var c = docComp(p), out = [];
      // A part with a draft waiting on its page is the draft's to review, never also missing.
      var drafted = {}; (p.drafts || []).forEach(function (d) { var w = String(d.where || '').toLowerCase(), t = String(d.text || ''); drafted[/^\s*(do|don'?t|do not)\s*:/i.test(t) || /do\b.*don/.test(w) ? 'Do and don\'t' : /limit/.test(w) ? 'Limitations' : /mistake/.test(w) ? 'Common mistakes' : /example/.test(w) ? 'Example' : /role/.test(w) ? 'Role' : /not to use/.test(w) ? 'When not to use' : /when to use/.test(w) ? 'When to use' : /purpose|intent/.test(w) ? 'What it is' : w] = 1; });
      // A "when to use" line drafted is also the line of its own the "which component?" test asks for, once approved.
      if (drafted['When to use']) drafted['When to use it, not a sibling'] = 1;
      if (c) try { docIssueRows(c).forEach(function (r) { if ((r.st === 'todo' || r.st === 'check') && r.kind !== 'Intent layer' && r.kind !== 'Its tokens' && r.kind !== 'Not given to agents' && r.kind !== 'Its Storybook' && !drafted[r.kind]) out.push({ kind: r.kind, st: r.st, part: r.part, where: docSrcNames(r.src || []).join(' · '), notes: r.notes || [], how: r.how || '', todo: unescapeHTML(plainText(r.todo || '')).replace(/\s+/g, ' ').trim(), why: unescapeHTML(plainText(r.why || '')).replace(/\s+/g, ' ').trim() }); }); } catch (e) { /* its own area says it */ }
      return (p._left = out);
    };
    // Its tokens' descriptions are written once a token, not once a component (many share them): they are one row of
    // their own, the Tokens row, never repeated on each component's.
    // Where what is missing is written: "in Figma", "in the intent layer", or both.
    var docWhere = function (p, st) { var w = []; docLeft(p).filter(function (x) { return !st || x.st === st; }).forEach(function (x) { String(x.where || '').split(' · ').forEach(function (s) { if (s && w.indexOf(s) < 0) w.push(s); }); }); return w; };
    // Where what is missing is to be written, said under Missing: In Figma, In the intent layer, or both.
    var docTopic = function (p) { if (p.tokens) return 'In Figma or the intent layer'; if (p.absent || p.missingFor) return 'In the intent layer'; var w = docWhere(p, 'todo').map(function (x) { return /^Figma$/.test(x) ? 'Figma' : 'the ' + x.replace(/^The /, '').toLowerCase(); }); return !w.length ? '' : 'In ' + w.join(' and '); };
    // Each thing still to write, as one block: what to write (or check). Where it goes (the spec file and its section, the
    // page's JSON being generated from it; Figma's description; the code's comment) is said only in the decision Claude
    // Code is given, which writes it.
    var SECTION_OF = { 'What it is': 'Purpose', 'When to use': 'When to use', 'When not to use': 'When not to use', 'Common mistakes': 'Common mistakes', Limitations: 'Limitations', Example: 'Example', Role: 'Role', 'Do and don\'t': 'Do and don\'t' };
    var wherePlain = function (p, x) {
      return String(x.where || '').split(' · ').filter(Boolean).map(function (w) {
        if (/intent layer/i.test(w)) { var f = p.spec || p.file; return f ? f + (SECTION_OF[x.kind] ? ', under ## ' + SECTION_OF[x.kind] : '') + (p.specShared ? ' (a spec several components share: written for this one by name)' : '') : 'its page in the intent layer'; }
        if (/^figma$/i.test(w)) return 'its Description in Figma';
        if (/code/i.test(w)) return p.code ? 'its code comment, in ' + p.code : 'its code comment';
        return w;
      }).join(' or ');
    };
    var docWriteOf = function (p) { return docLeft(p).map(function (x) {
      // A part's documentation goes in its root's page under its name, opening with what this page says it is.
      if (x.part) { var says = (p.drafts || []).filter(function (d) { return /purpose|intent/i.test(d.where); }).map(function (d) { return d.text; })[0] || ((p.reads || {}).purpose || [])[0];
        return { what: 'Add to ' + x.part.root + '\'s page', part: x.part, html: '<span class="cc-il-text"><strong>' + esc(x.part.name) + '</strong>: ' + esc(says || 'everything this page says.') + '</span>' }; }
      return { what: x.kind, raw: x, check: x.st === 'check', where: wherePlain(p, x), html: ''
      // The points to cover as a list, then how to write it.
      + ((x.notes || []).length ? '<span class="cc-il-label">Points to cover</span><ul class="cc-il-points">' + x.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '')
      + ((x.how || x.todo) ? ((x.notes || []).length ? '<span class="cc-il-label">How to write it</span>' : '') + '<span class="cc-il-text">' + esc(x.how || x.todo) + '</span>' : '')
      // What it was found from, after what to do: a task says only what to do, its finding is its Why.
      + (x.why ? '<span class="cc-il-label">Why</span><span class="cc-il-text">' + esc(x.why) + '</span>' : '') }; }); };
    // Review: a person decides or checks (a decision of the intent layer's, a draft, a piece written too thin to use).
    // Missing: only to write, nothing to decide. A row can be both; Keep, neither.
    // A component with no page is Missing, whatever else it has to check: its page is what is to write, and the
    // Missing rows are the pages to write, most used first (pages-to-write.mjs), with no chip of their own.
    // Remove: the notes on the component (Figma's annotations, the code's) that no agent is given, each with why, how to
    // keep it instead, and whether to remove it (once the For agents page).
    var notesOff = function (p) { var c = !p.tokens && docComp(p); return (c && c.notesLeft) || []; };
    // Where its Storybook and its code or Figma disagree (its Documentation's Its Storybook row): each a change to make in
    // the story file or the component, under What to do with the notes to change, never a draft to write.
    var sbFixes = function (p) {
      var c = !p.tokens && docComp(p), sb = c && c.storybookDocs;
      return ((sb && sb.differs) || []).map(function (d) {
        var other = [d.code != null ? 'the code says ' + d.code : '', d.figma != null ? 'Figma says ' + d.figma : ''].filter(Boolean).join(' and ');
        return { what: d.prop + ', ' + d.what + '. Storybook says ' + d.storybook + (other ? ', and ' + other : ''), from: 'its Storybook',
          fix: (d.figma != null ? 'Decide which side is right, then change the story in ' : 'Change the story in ') + (sb.from || 'its story file') + ', or the component, so the two say the same.' };
      });
    };
    var needsRemove = function (p) { return notesOff(p).length > 0; };
    var removeTopic = function (p) { var n = notesOff(p).length; return n + (n === 1 ? ' note no agent reads' : ' notes no agent reads'); };
    var needsReview = function (p) { if (p.absent) return !!(p.drafts || []).length; return !p.tokens && !p.missingFor && (p.action !== 'keep' || docLeft(p).some(function (x) { return x.st === 'check'; })); };
    var needsWrite = function (p) { if (p.absent) return !(p.drafts || []).length; if (p.missingFor) return true; return p.tokens ? p.tokens.missing.length > 0 : docLeft(p).some(function (x) { return x.st === 'todo'; }); };
    var isKeep = function (p) { return !needsReview(p) && !needsWrite(p) && !needsRemove(p); };
    // A page whose component changed since it was written: its review is that, whatever else it waits on.
    var isStale = function (p) { return (p.wrong || []).some(function (f) { return f.kind === 'stale'; }); };
    // A page whose only fixes are links to nothing (intent-truth.mjs linkFindings) says so, not Not in the system.
    var linksOnly = function (p) { var f = (p.wrong || []).filter(function (x) { return x.kind !== 'copy' && x.kind !== 'stale'; }); return p.action === 'fix' && f.length > 0 && f.every(function (x) { return x.kind === 'link'; }); };
    var reviewTopic = function (p) { return p._part ? IL_PART_TOPIC[p._part] : ilOff(p).length && (p.wrong || []).every(function (f) { return f.kind === 'offsystem' || f.kind === 'stale' || f.kind === 'copy'; }) && p.action === 'fix' ? IL_PART_TOPIC.examples : isStale(p) && p.action === 'review' ? 'Changed since written' : p.recheck && p.action === 'review' ? 'Decision to review again' : p.missingFor || p.action !== 'keep' ? labelOf(p.missingFor ? 'missing' : linksOnly(p) ? 'link' : p.action) : 'To check'; };
    // Who a row waits on (ds-config.json owners, decided-by.mjs): its page's, else its component's, else the system's.
    var deciderOf = function (p) { var d = p.decider || (docComp(p) || {}).decider || (p.absent ? IL.systemDecider : null); return d && d.name ? d.name : null; };
    // Each decision's colour, as the statuses: red to fix, yellow to decide or complete, green done.
    var IL_DOT = { 'delete': 'differs', move: 'differs', missing: 'differs', fix: 'differs', review: 'figma', rename: 'figma', name: 'figma', write: 'figma', improve: 'figma', keep: 'match' };
    var labels = (IL.actionLabels || []).concat([['missing', 'Add']]);
    var rows = IL.pages.slice().sort(function (x, y) { return labels.findIndex(function (l) { return l[0] === x.action; }) - labels.findIndex(function (l) { return l[0] === y.action; }); })
      // The components with no page, most used first (pages-to-write.mjs), when the usage map ranks them.
      .concat((IL.noPage || []).slice().sort(function (a, b) { var r = IL.pagesToWrite || {}, x = (r[a] || {}).rank || 1e9, y = (r[b] || {}).rank || 1e9; return x - y; }).map(function (n) { return { action: 'missing', decision: 'Add', missingFor: n }; }))
      // An Add answered with no page, its component changed since: a row of its own, to review the decision again.
      .concat(Object.keys(IL.noPageRechecks || {}).sort().map(function (n) { var x = IL.noPageRechecks[n]; return { action: 'review', decision: 'Review', recheckFor: n, recheck: 1, decider: x.decider || null }; }))
      .concat(NO_LAYER ? DOCUMENTED.map(function (c) { return { action: 'keep', component: c.name, noLayer: true }; }).sort(function (x, y) { return x.component.localeCompare(y.component); }) : []);
    // The Tokens row, first: every token a component uses, and those whose variable in Figma has no description yet.
    (function () {
      var used = {}, missing = {};
      COMPONENTS.forEach(function (c) { var t = c.tokenDocs; if (!t || !t.total) return; (t.missing || []).forEach(function (m) { missing[m] = 1; used[m] = 1; }); (t.described || []).forEach(function (d) { used[d.figma] = 1; }); });
      var total = Object.keys(used).length; if (!total && !Object.keys(missing).length) return;
      rows.unshift({ action: 'keep', tokens: { missing: Object.keys(missing).sort(), total: Math.max(total, Object.keys(missing).length) } });
    })();
    // The system's row, first, while the layer does not say what to do when no component fits (layer-questions.mjs).
    // With drafts on the System page (the system's own entry), the row is theirs to review, and nothing is still to write.
    if ((IL.systemDrafts || []).length) rows.unshift({ action: 'review', absent: IL.absent || { kinds: [], asked: 0, answered: 0 }, system: true, drafts: IL.systemDrafts });
    else if (IL.absent && !IL.absent.rule && IL.absent.asked) rows.unshift({ action: 'write', absent: IL.absent });
    // Every row but Keep waits on a person: its status is Review, and what kind of review is said under it (a draft's
    // review is "Drafts", the others their decision: Move, Fix, Add…).
    // Under Review, the topic of the review, never an answer to it (the Proposal card answers): a page of a part of a
    // component, a name not in the system, a component with no page, drafts…
    var IL_PART_TOPIC = { examples: 'Off the system', move: 'Part of a component', fix: 'Drafts to fix', drafts: 'Drafts', rules: 'Rule checks', checks: 'Optional checks', asks: 'Decisions', other: 'Other changes' };
    var IL_TOPIC = { review: 'Drafts', move: 'Part of a component', fix: 'Not in the system', link: 'Links to nothing', missing: 'No intent page', 'delete': 'Says nothing of its own', rename: 'Named differently', name: 'Named differently', write: 'Nothing for agents', improve: 'Incomplete' };
    // A page with nothing left to do reads Done here (the intent layer's own decision for it is Keep).
    var labelOf = function (k) { if (k === 'keep') return 'Done'; if (IL_TOPIC[k]) return IL_TOPIC[k]; var l = labels.filter(function (x) { return x[0] === k; })[0]; return l ? l[1] : k; };
    // One status a row: Review (yellow) when a person decides or checks anything, with what under it (and, when there is
    // also something to write, where); else Missing (red), with where to write it; else Done.
    // What is under the status (Drafts, where to write it) is said in the row's panel only: the table says the status
    // alone (the owner's, 12 November 2026).
    var statusPill = function (cls, word, under) { return '<span class="cc-il-status"><span class="pg-par-status pg-par--' + cls + '"><span class="pg-par-sign" aria-hidden="true"></span>' + esc(word) + '</span>' + (under ? '<span class="pg-par-val cc-panel-only">' + esc(under) + '</span>' : '') + '</span>'; };
    // One status a row: Review, else Missing, else Remove, else Done; what else the row has is said under it.
    // Read from the code alone, a component with part of it written is to review, never missing, as the Status page says it.
    var statusOf = function (p) { return isKeep(p) ? 'keep' : needsReview(p) || (p.noLayer && DATA.noFigma && needsWrite(p) && docDoneWords(p).length) ? 'review' : needsWrite(p) ? 'write' : 'remove'; };
    // A row with notes no agent reads says Remove under its status, and is found by the Remove chip whatever its status.
    var removeUnder = function (p) { return needsRemove(p) ? ['Remove ' + removeTopic(p)] : []; };
    // A status is its colour and its word (the owner's, 1 December 2026); what it used to carry under it is said in the
    // panel's What to do (underOf).
    var underOf = function (p) { var st = statusOf(p); return st === 'keep' ? ''
      : st === 'review' ? [reviewTopic(p)].concat(needsWrite(p) ? ['Missing ' + docTopic(p).charAt(0).toLowerCase() + docTopic(p).slice(1)] : [], removeUnder(p), deciderOf(p) ? ['Waits on ' + deciderOf(p)] : []).join(' · ')
      : st === 'write' ? [docTopic(p)].concat(removeUnder(p)).join(' · ') : removeTopic(p); };
    var decisionCell = function (k, p) { var st = statusOf(p); return st === 'keep' ? statusPill(IL_DOT.keep, labelOf('keep'))
      : st === 'review' ? statusPill('figma', 'Review') : st === 'write' ? statusPill('differs', 'Missing') : statusPill('differs', 'Remove'); };
    // Each row's cells, once: the table shows For, File, Sources, Decision and when its file last changed; a click on the row (or
    // Enter) opens it in the side panel, with what to do, why and what the agents get from it.
    // When the page's file last changed in the intent layer (its last commit), as a date and time.
    var ilWhen = function (x) { return isNaN(new Date(x)) ? '' : whenShort(x); };
    // When a row with no file of its own (the Tokens, a component with no page or no intent layer) was last checked: its
    // documentation's latest check, else the build's.
    var docAtOf = function (p) { var at = null, c = !p.tokens && docComp(p); if (c) try { docIssueRows(c).forEach(function (r) { if (r.at && (!at || r.at > at)) at = r.at; }); } catch (e) { /* none */ } return at || DATA.builtAt || null; };
    var docAt = function (p) { var at = docAtOf(p); return at ? esc(ilWhen(at)) : ''; };
    var ilAtOf = function (p) { return p.tokens || p.absent || p.missingFor || p.recheckFor || p.noLayer ? docAtOf(p) : p.updatedAt || null; };
    // Where the products use a component with no page, and its place among the pages to write (pages-to-write.mjs);
    // the first ones are started on the next run that writes the layer, their lines drafts to review.
    var ilReachOf = function (n) { var r = (IL.pagesToWrite || {})[n]; if (!r) return ''; var x = r.reach || {}, ps = x.products || [], k = function (v, one) { return v + ' ' + one + (v === 1 ? '' : 's'); };
      return '<p class="cc-il-line"><strong>' + esc('Number ' + r.rank + ' of the pages to write, most used first') + '</strong><span class="pg-par-val">' + (ps.length ? namePills(ps) + esc(' use it: ' + k(x.files || 0, 'file') + ', ' + k(x.uses || 0, 'use') + '.') : esc('No product uses it yet.')) + esc(r.next ? ' The next run that writes the layer starts its page, its lines drafts to review.' : '') + '</span></p>'; };
    var ilCellsOf = function (p) {
      if (p.tokens) { var tm = p.tokens.missing, tn = p.tokens.total;
        return { decision: decisionCell('keep', p), file: '<span class="pg-missing">—</span>', forWhat: '<a class="cc-uses-link" href="#tokens">Tokens</a>', updated: docAt(p), reads: '',
          write: tm.length ? [{ what: 'Their descriptions (' + tm.length + ')', q: 'Describe the ' + (tm.length === 1 ? 'token that has' : tm.length + ' tokens that have') + ' no description?', why: 'An agent picks the right token from its description.', codes: namesShown(tm), html: '<span class="cc-il-text">One sentence on what each token is for, so an agent picks the right one. A line that only repeats the token\'s name, its modes or what it points to does not count. Write it in Figma, in each variable\'s Description' + (tm.some(function (m) { return /^text style /.test(m); }) ? ' or a text style\'s own Description' : '') + ', or in the intent layer, on the token\'s own entry or on a page that names it, like Colors.</span>' + namesShown(tm)}] : [],
          todo: tm.length ? '<p class="cc-il-line"><strong>' + esc('Say what each of the ' + tm.length + (tm.length === 1 ? ' token with no description is for.' : ' tokens with no description is for.')) + '</strong></p>' : '',
          why: '<p class="cc-il-line">' + esc((tn - tm.length) + ' of ' + tn + ' tokens the components use say what they are for, in Figma or in the intent layer.' + (tm.length ? ' An agent asking which token to use for something finds nothing on the others yet.' : '')) + '</p>', gets: '' }; }
      if (p.absent) { var ab = p.absent, asked = ab.kinds.filter(function (k) { return !k.said; }).map(function (k) { return k.kind; });
        var held = (p.drafts || []).length;
        return { decision: decisionCell(held ? 'review' : 'write', p), file: ab.entry ? (ab.entryUrl ? '<a class="cc-uses-link" href="' + esc(ab.entryUrl) + '" target="_blank" rel="noopener">' + esc(ab.entry) + '</a>' : esc(ab.entry)) : '<span class="pg-missing">—</span>', forWhat: 'The system', updated: docAt(p), reads: '', remove: '',
          write: held ? [] : [{ what: 'What to do when no component fits', q: 'Add a rule for what agents do when no component fits?', say: 'Use only the components in this system. If none fits, say so and ask before building one.', codes: asked.length ? '<span class="wtd-part"><span class="wtd-label">Agents asked for</span><span class="wtd-text">' + namePills(asked) + '</span></span>' : '', html: '<span class="cc-il-label">What to write</span><span class="cc-il-text">One rule for every case, like "Use only the components in this system. If none fits, say so and ask before building one."</span><span class="cc-il-label">Where</span><span class="cc-il-text">On the system\'s page in the intent layer' + (ab.entry ? ', ' + esc(ab.entry) : '') + '.</span>' + (asked.length ? '<span class="cc-il-label">What agents ask for that the system does not have</span>' + namePills(asked) : '') }],
          todo: held ? '<p class="cc-il-line"><strong>Review the drafts on the System page.</strong></p>' : '<p class="cc-il-line"><strong>Add one rule to the system\'s page that says what agents do when no component fits.</strong></p>',
          why: '<p class="cc-il-line">' + esc((held ? 'Agents won\'t use the drafts until you decide. ' : 'Today an agent asked for a component the system does not have builds one of its own. ') + ab.answered + ' of ' + ab.asked + ' components agents often ask for, and the system does not have, are answered. None of the intent layer\'s pages, and no agent file of this project, says what to do when none fits.') + '</p>', gets: '' }; }
      if (p.missingFor) return { decision: decisionCell('missing', p), write: docWriteOf(p), notes: notesOff(p).concat(sbFixes(p)), file: '<span class="pg-missing">—</span>', forWhat: '<a class="cc-uses-link" href="#' + esc(cid(p.missingFor)) + '">' + esc(p.missingFor) + '</a>',
        updated: docAt(p), reads: '', todo: '<p class="cc-il-line"><strong>' + esc('Write its page in the intent layer, titled as ' + (IL.namesFrom || 'Figma') + ' names it.') + '</strong></p>', why: '<p class="cc-il-line">No page names this component, by name or by code file.</p>' + ilReachOf(p.missingFor), gets: '<p class="pg-missing">Nothing.</p>' };
      if (p.recheckFor) { var rx = (IL.noPageRechecks || {})[p.recheckFor] || {};
        return { decision: decisionCell('review', p), write: [], notes: [], file: '<span class="pg-missing">—</span>', forWhat: compLink(p.recheckFor), updated: docAt(p), reads: '', gets: '',
          todo: '<p class="cc-il-line"><strong>' + esc('Confirm the decision still holds, or withdraw it.') + '</strong></p>',
          why: ((rx.stale || {}).truth ? '<p class="cc-il-line">' + esc(rx.stale.truth) + '</p>' : '') + '<p class="cc-il-line">' + esc('No page of its own: ' + ((rx.was || {}).by || 'the team') + ' answered ' + ((rx.was || {}).answer || '') + ' to "' + ((rx.was || {}).proposal || rx.decision) + '"' + ((rx.was || {}).at ? ' on ' + String(rx.was.at).slice(0, 10) : '') + '.') + '</p>' }; }
      if (p.noLayer) return { decision: decisionCell('keep', p), write: docWriteOf(p), notes: notesOff(p).concat(sbFixes(p)), file: '', forWhat: ilFor(p), todo: '', why: '', reads: noLayerReads(p), gets: '', updated: docAt(p) };
      return { decision: decisionCell(p.action, p), write: docWriteOf(p), notes: notesOff(p).concat(sbFixes(p)), file: ilLink(p), forWhat: ilFor(p), todo: ilTodo(p), why: ilWhy(p), reads: ilReads(p), gets: ilGets(p), updated: p.updatedAt ? esc(ilWhen(p.updatedAt)) : '' };
    };
    var waitsKey = function (d) { return 'waits-' + String(d).toLowerCase().replace(/[^a-z0-9]+/g, '-'); };
    // Its page again under what it is for, shown where the table has no room for the File column (a phone): many pages are
    // for no component, or for one, and their rows read the same. Pages of one name (Overview) say where they are.
    var ilNamed = null, ilPlain = function (h) { return String(h || '').replace(/<[^>]*>/g, '').trim(); };
    var ilBare = function (s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };
    var ilUnder = function (p, c) {
      if (NO_LAYER || !p.file) return '';
      var said = function (x, cells) { return ilPlain(firstLine((cells || ilCellsOf(x)).file)); };
      if (!ilNamed) { ilNamed = {}; rows.forEach(function (x) { if (!x.file) return; var n = said(x); (ilNamed[n] = ilNamed[n] || {})[x.file] = 1; }); }
      var n = said(p, c); if (!n) return '';
      // A page named as what it is for says nothing more under it ("Action Bar" under actionBar), whatever its capitals,
      // spaces and punctuation. One of several pages of that name still says where it is.
      if (Object.keys(ilNamed[n] || {}).length < 2 && ilBare(n) === ilBare(ilPlain(firstLine(c.forWhat)))) return '';
      return '<span class="cc-il-under">' + (Object.keys(ilNamed[n] || {}).length > 1 ? esc(p.file).replace(/\//g, '/<wbr>') : n) + '</span>';
    };
    // The component a row is for, as its For column names it: its page's, the one a part's page belongs to, the one
    // it is under another name, a template's built from the same file, a component with no page.
    var forName = function (p) {
      if (p.tokens || p.absent) return null;
      if (p.missingFor || p.recheckFor) return p.missingFor || p.recheckFor;
      if (p.component) return p.component;
      if (p.about && (p.about.partOf || p.about.is)) return p.about.partOf || p.about.is;
      if (p.layer === 'templates' && p.code) { var built = COMPONENTS.filter(function (c) { return ((c.api && c.api.file) || '') === p.code; })[0]; return built ? built.name : null; }
      return null;
    };
    // One row a component (the owner's, 29 December 2026): everything its pages ask for is listed in it, each under its
    // status, and the panel it opens has a tab for each, so one set of actions is ever on screen. A part's page (Part of)
    // is its own row, and so is a page that is about no component.
    var ilRowKey = function (p, i) { var n = p.about && p.about.partOf ? null : forName(p); return n ? 'for:' + n : ilKey(p, i).slice(0, p._part ? -p._part.length - 1 : undefined); };
    // The most urgent first, as the chips over the table are ordered. What is done is said only when nothing is open.
    var IL_URGENT = ['write', 'review', 'remove', 'keep'];
    var ilRowsOf = function (list) {
      var at = {}, out = [];
      list.forEach(function (p) { var k = ilRowKey(p, rows.indexOf(p)); if (!at[k]) out.push(at[k] = []); at[k].push(p); });
      return out.map(function (g) { return g.map(function (p, i) { return { p: p, i: i, u: IL_URGENT.indexOf(statusOf(p)) }; }).sort(function (x, y) { return x.u - y.u || x.i - y.i; }).map(function (x) { return x.p; }); });
    };
    // What one of a component's rows asks for, in the words its tab and the table's row say it in.
    var ilReason = function (p) { var st = statusOf(p); return p._part ? IL_PART_WORD[p._part] : st === 'review' ? reviewTopic(p) : st === 'write' ? docTopic(p) || IL_WORD.write : st === 'remove' ? 'Notes to remove' : 'Nothing to do'; };
    var ilOnce = function (l) { return l.filter(function (x, i) { return x && l.indexOf(x) === i; }); };
    var rowHTML = function (g) {
      var p = g[0], cs = g.map(ilCellsOf), c = cs[0], open = g.filter(function (x) { return statusOf(x) !== 'keep'; }), said = open.length ? open : g, sts = ilOnce(said.map(statusOf));
      var of = function (fn) { return ilOnce([].concat.apply([], said.map(fn))); }, all = function (fn) { return ilOnce([].concat.apply([], g.map(fn))); };
      var words = all(ilSourceWords), areas = all(ilArea).sort(function (x, y) { return IL_AREA_ORDER.indexOf(x) - IL_AREA_ORDER.indexOf(y); }), waits = of(function (x) { return statusOf(x) === 'review' && deciderOf(x) ? [deciderOf(x)] : []; });
      var status = sts.map(function (st) {
        var own = said.filter(function (x) { return statusOf(x) === st; }), why = g.length > 1 ? ilOnce(own.map(ilReason)) : [];
        return firstLine(decisionCell(own[0].action, own[0])) + (why.length ? '<span class="pg-par-val cc-il-part">' + why.map(function (w) { return '<span class="cc-il-why">' + esc(w) + '</span>'; }).join(' ') + '</span>' : '');
      }).join('');
      var at = g.map(ilAtOf).filter(Boolean).sort(function (x, y) { return new Date(y) - new Date(x); })[0];
      var groups = isKeep(p) ? [] : ilOnce([].concat.apply([], said.map(function (x) { return [({ review: 'toReview', write: 'toWrite', remove: 'toRemove' })[statusOf(x)]].concat(needsRemove(x) ? ['toRemove'] : []); }))).concat(waits.map(waitsKey));
      return '<tr class="cc-row-open" tabindex="0" data-il-row="' + rows.indexOf(p) + '" data-chip="' + esc(isKeep(p) ? 'keep' : p.tokens ? 'tokens' : p.absent ? 'system' : p.missingFor ? 'missing' : p.action === 'keep' ? 'left' : p.action) + '"' + (groups.length ? ' data-chip-group="' + groups.join(' ') + '"' : '') + ' data-f data-f-source="' + esc(words.join('|')) + '" data-f-status="' + esc(sts.map(function (k) { return IL_WORD[k] || ''; }).join('|')) + '" data-f-waits="' + esc(waits.join('|')) + '" data-f-area="' + esc(areas.join('|')) + '"' + '><td>' + firstLine(c.forWhat) + ilOnce(g.map(function (x, i) { return ilUnder(x, cs[i]); })).join('') + '</td><td>' + esc(areas.join(' · ')) + '</td>' + (NO_LAYER ? '' : '<td class="cc-il-file">' + ilOnce(cs.map(function (x) { return firstLine(x.file); })).filter(function (f, i, l) { return l.length < 2 || !/pg-missing/.test(f); }).join(' · ') + '</td>') + '<td>' + (words.length ? esc(words.join(' · ')) : ilSources(p)) + '</td><td>' + status + '</td><td class="cc-il-when"' + (at ? ' data-at="' + esc(at) + '"' : '') + '>' + (at ? esc(ilWhen(at)) : '') + '</td><td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    // A row's own address: its file, the component it is missing for, or the Tokens and system rows by their name.
    var ilKey = function (p, i) { return 'doc:' + (p.tokens ? 'tokens' : p.absent ? 'system' : p.file || p.missingFor || (p.recheckFor ? 'recheck:' + p.recheckFor : null) || p.name || i) + (p._part ? ':' + p._part : ''); };
    // One decision a row (the owner's, 14 November 2026): a page that asks for several (to move it, new text, rule
    // checks, other decisions, other changes) is a row for each, so each can be done, by whoever it is for, on its own.
    // They are independent: a line approved before the move travels with the page into its new home.
    // Which of a page's decisions a row is, under its status in the table: the owner's choice (14 November 2026), the
    // For column naming the component alone.
    var IL_PART_WORD = { examples: 'Off the system', move: 'Move', fix: 'Text to fix', drafts: 'New text', rules: 'Rule checks', checks: 'Optional checks', asks: 'Decisions', other: 'Other changes' };
    // Every kind of row alike (the Tokens, the system, a component with no page): none is left out of the split.
    var ilPartsOf = function (p) { var c = ilCellsOf(p); return ilPartsIn(p, c.write, c.notes, ilOpen(p)); };
    rows = rows.reduce(function (all, p) { var ks = ilPartsOf(p); return all.concat(ks.length > 1 ? ks.map(function (k) { return Object.assign({}, p, { _part: k, _parts: ks }); }) : [p]); }, []);
    var ilLaterFailed = false;
    // tab: another of the row's reasons chosen in the panel already open, which stays where it is.
    var ilPanel = function (i, from, tab) {
      var p = rows[i]; if (!p) return;
      // What the agents read of each page is in a later file (control-center-files.mjs): the panel opens once it is here.
      // One that cannot be read opens it without (asked for again on the next load of the page).
      if (!ilLaterFailed && needLater('intentLayer', function (ok) { if (!ok) { if (openAgain(LATER.intentLayer)) return; ilLaterFailed = true; } ilPanel(i, from, tab); })) return;
      var c = ilCellsOf(p), m = panelShell('cc-il-panel', 'Documentation');
      m._key = ilKey(p, i);
      var card = panelCard;
      // Its status first, then the proposal to say yes or no to, then what to do: every change it proposes in one place
      // (its drafts, what is still to write, the notes to remove or change) and one decision on all of them; then what the
      // page is and why.
      var own = !(p.tokens || p.absent || p.missingFor || p.recheckFor || p.noLayer) && Object.assign({}, p, { todo: (p.todo || []).filter(function (t) { return !REVIEW_LINE.test(t); }) });
      var todo = ilChanges(p, c.write, c.notes, own ? ilTodo(own, true) : c.todo, ilOpen(p)), task = own ? ilTodo(own) : c.todo;
      // Every panel's one order (panelCard, 00-start.js): what to do, where its new lines come from right under it (the
      // owner's, 14 November 2026), then the table's columns, each a card by its name (the owner's, 29 November 2026),
      // then the rest.
      // A check the engine was sure of is on by itself (the owner's, 15 December 2026): said as done, with Turn off.
      var autoOn = (IL.autoOn || []).filter(function (a) { return a.page === p.name; }).map(function (a) {
        return card('Done by itself', '<div class="cc-wtd"><span class="wtd-head">' + esc('Now checked on every change: ' + (a.inWords || a.rule || '')) + '</span><span class="wtd-part"><span class="wtd-text">' + esc('The team marks this rule must, so the engine turned the check on. Anyone who breaks it is told, in design and in code.') + '</span></span><span class="wtd-part"><span class="wtd-label">The rule</span><span class="wtd-text">' + esc(a.rule || '') + '</span></span></div>'
          + '<div class="cc-il-group-actions" role="group" aria-label="Decision">' + copyAction('Turn off', ilOn(p) + 'No to "' + (a.proposal || a.rule) + '".', 'off', 'Sends the decision to your agent') + SAID + '</div>', { lead: true });
      }).join('');
      var under = underOf(p), body = autoOn + (todo ? todo.split(WTD_SPLIT).map(function (t) { return card('What to do', t); }).join('') : card('What to do', task)) + card('What was found', under ? '<p class="cc-il-line">' + esc(under) + '</p>' : '') + card('Where the new lines come from', ilDraftSources(p)) + card('For', c.forWhat) + card('Area', '<p class="cc-il-line">' + esc(ilArea(p)) + '</p>') + card('Sources', '<p class="cc-il-line">' + ilSources(p) + '</p>') + card('Status', '<p>' + c.decision + '</p>') + card('Proposal', ilProposal(p)) + card('File', c.file) + card('What the agents read', c.reads) + card('Rules', ilRules(p)) + card('Why', c.why) + card('Where it goes', c.gets) + card('Last updated', c.updated ? '<p>' + c.updated + '</p>' : '');
      // The row's other reasons, a tab each (the page's one tabs), the one shown chosen: every panel holds one set of
      // actions, and each reason keeps its own address. A status is said on a tab only where the row's differ.
      var mine = ilRowKey(p, i), mates = ilRowsOf(rows.filter(function (x, k) { return ilRowKey(x, k) === mine; }))[0], names = mates.map(ilReason), mixed = ilOnce(mates.map(statusOf)).length > 1;
      var tabs = mates.length < 2 ? '' : '<div class="cc-il-tabs"><div class="pg-areas-scroll">' + tabsHTML(mates.map(function (x, k) {
        var st = statusOf(x), same = names.indexOf(names[k]) !== k || names.lastIndexOf(names[k]) !== k;
        return { v: rows.indexOf(x), label: names[k] + (same ? ' · ' + (x.name || x.file || ilArea(x)) : ''), state: mixed ? { cls: ({ write: 'differs', review: 'figma', remove: 'differs', keep: 'match' })[st], say: IL_WORD[st] } : null };
      })) + '</div></div>';
      // A group's Approve all, Change or Drop all copies its decision on what it proposes (not what it has no ground for), said
      // beside them once copied.
      var detail = m.querySelector('.cc-row-detail');
      detail.onclick = function (e) {
        var pick = e.target.closest('.cc-il-tabs [data-v]'); if (pick) { if (+pick.getAttribute('data-v') !== i) ilPanel(+pick.getAttribute('data-v'), m._from, true); return; }
        var box = e.target.closest('[data-il-review]');
        var all = e.target.closest('[data-il-all]');
        if (all && box) {
          var k = all.getAttribute('data-il-do'), g = all.closest('[data-il-group]'), q = all.hasAttribute('data-il-quiet'), shown = Array.prototype.filter.call(g.querySelectorAll('[data-il-item]'), function (it) { return !!it.closest('.cc-il-quiet') === q; });
          toAgent(ilGroupDecision(box.getAttribute('data-il-on'), q ? null : g.getAttribute('data-il-all-' + k), shown.map(function (it) { return it.getAttribute('data-il-' + k); })), all, all.parentNode.querySelector('.cc-decide-said'), e);
          return;
        }
      };
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Documentation'].concat(statusOf(p) === 'review' ? ['Review', reviewTopic(p)] : statusOf(p) === 'write' ? ['Missing'] : statusOf(p) === 'remove' ? ['Remove'] : [labelOf('keep')]), title: p.tokens ? 'Tokens' : p.absent ? 'The system' : p.missingFor || p.recheckFor || p.component || p.name || p.file || 'Page', body: tabs + body });
      var bar = detail.querySelector('.cc-il-tabs'), on = null; if (bar) segItems(bar).forEach(function (b) { var is = +b.getAttribute('data-v') === i; tabSelect(b, is); if (is) on = b; });
      if (!tab) { panelShow(m, from); return; }
      setHashQuery({ panel: m._key }); detail.scrollTop = 0; m.classList.remove('cc-panel-scrolled'); panelHeads(m); if (on) on.focus({ preventScroll: true });
    };
    // A link to a page's panel (panel=doc:<file>) opens it.
    // A page's link with no decision named (doc:<file>, as a component's area gives it) opens its first decision.
    ilSec._openKey = function (key) { var i = rows.findIndex(function (p, j) { return ilKey(p, j) === key; }); if (i < 0) i = rows.findIndex(function (p, j) { return ilKey(p, j).indexOf(key + ':') === 0; }); if (i >= 0) ilPanel(i, null); return i >= 0; };
    // The rows to review, by who they wait on, as a filter of its own ("Waiting on Cards team"): a row that waits on
    // nobody answers it with nothing, so the chip offers only the teams there are.
    // The table, for this page and for a component's Documentation area alike (DOC_PAGE): the rows given, each keeping
    // its number in the page's own list (data-il-row), so it opens the same panel wherever it is.
    var tableHTML = function (list) { return '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-il' + (NO_LAYER ? ' cc-il-nofile' : '') + '"><thead><tr><th>For</th><th>Area</th>' + (NO_LAYER ? '' : '<th>File</th>') + '<th>Sources</th><th>Status</th><th>Last updated</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + ilRowsOf(list).map(rowHTML).join('') + '</tbody></table></div></div>'; };
    ilSec.insertAdjacentHTML('beforeend', tableHTML(rows));
    var IL_STATUS_DOT = { write: IL_DOT.missing, review: IL_DOT.review, remove: IL_DOT['delete'], keep: IL_DOT.keep };
    var ilStatusChips = ['write', 'review', 'remove', 'keep'].map(function (k) { return { key: k, label: IL_WORD[k], dot: IL_STATUS_DOT[k], col: 'status', word: IL_WORD[k] }; });
    var srcWords = [], SRC_ORDER = ['Intent layer', 'Figma', 'Contract', 'Code'];
    rows.forEach(function (p) { ilSourceWords(p).forEach(function (w) { if (srcWords.indexOf(w) < 0) srcWords.push(w); }); });
    srcWords.sort(function (x, y) { var i = SRC_ORDER.indexOf(x), j = SRC_ORDER.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y); });
    // A row opens its panel on a click or Enter, and the filters above the table: scoped to where the table is (this
    // page, or a component's area), the same chips, lists and words.
    var wire = function (scope, list, links) {
      scope.addEventListener('click', function (e) { var tr = e.target.closest('table.cc-il tr[data-il-row]'); if (!tr || e.target.closest('a, button') || String(window.getSelection && window.getSelection()).length) return; ilPanel(+tr.getAttribute('data-il-row'), tr); });
      scope.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('table.cc-il tr[data-il-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); ilPanel(+tr.getAttribute('data-il-row'), tr); } });
      filterBar(scope, { links: links || [], total: list.length, said: 'pages',
        chips: ilStatusChips,
        cols: [{ key: 'status', multi: true }, { key: 'source', label: 'Source', multi: true, order: SRC_ORDER }, { key: 'area', label: 'Area', multi: true, order: IL_AREA_ORDER }, { key: 'waits', label: 'Waiting on', multi: true }] });
    };
    wire(ilSec, rows, sourceLinks(ilSrc.url, srcWords));
    // A component's Documentation area (33): the rows this page has for it, in the page's own table, filters and panel
    // (the owner's, 16 November 2026). of(name) · tableHTML(rows) · wire(scope, rows) · open(key).
    DOC_PAGE = { of: function (name) { return rows.filter(function (p) { return forName(p) === name; }); }, status: function (p) { return statusOf(p); }, tableHTML: tableHTML, wire: function (scope, list) { wire(scope, list); }, open: ilSec._openKey };
    // How far along the documentation is, as the Rules page shows its rules (doneCard, 00-start.js): a card a source,
    // as Rules has one for Figma and one for the code. Each counts the pages that source documents: the share with
    // nothing left to do, and each area's, above the filters.
    // Done green, to review amber, missing or to remove red, as the filters' dots under them say.
    var DOC_STATE = { keep: 'done', review: 'check', write: 'fix', remove: 'fix' };
    // A page's state in one source, not the page's as a whole: a component's documentation is a list of things, each
    // written in a source or to be written there (docIssueRows, 08-each-kind-once.js). In a source, its page is done
    // when every one of them there is done; missing when one there is still to write; to check otherwise. A page with no
    // such list (a template, a flow), or none in that source, keeps the page's own state.
    var srcState = function (p, w) {
      var c = docComp(p), list = [];
      try { if (c) list = docIssueRows(c).filter(function (r) { return r.kind !== 'Its tokens' && docSrcNames(r.src || []).indexOf(w) >= 0; }); } catch (e) { list = []; }
      if (!list.length) return DOC_STATE[statusOf(p)] || 'fix';
      if (list.some(function (r) { return r.st === 'todo'; })) return 'fix';
      return list.some(isOpen) ? 'check' : 'done';
    };
    // Read from the code alone, a card counts each piece, as the Status page's card does: a component with its uses and
    // its accessibility written, and no common mistakes yet, is not a component with nothing written.
    var pieceCard = function (w) {
      var PIECE = { done: 'done', check: 'check', todo: 'fix' }, items = [];
      rows.forEach(function (p) { var c = docComp(p); if (c) docIssueRows(c).forEach(function (r) { if (r.kind !== 'Its tokens' && PIECE[r.st] && docSrcNames(r.src || []).indexOf(w) >= 0) items.push({ state: PIECE[r.st] }); }); });
      return doneCard(w, items, 'What ' + (w === 'Figma' ? w : 'the ' + w.toLowerCase()) + ' says of each component (when to use it, its accessibility, its common mistakes and the rest), out of everything it should say.', ['Done', 'Review', 'Missing']);
    };
    doneCards(ilSec, srcWords.map(function (w) { return NO_LAYER && DATA.noFigma ? pieceCard(w) : doneCard(w, rows.filter(function (p) { return (!p._part || p._part === p._parts[0]) && ilSourceWords(p).indexOf(w) >= 0; }).map(function (p) { return { state: srcState(p, w) }; }), 'The pages documented in ' + (w === 'Figma' ? w : 'the ' + w.toLowerCase()) + ' with nothing left to write there, out of all of them.', ['Done', 'Review', 'Missing']); }).join(''));
    };
  }
  if (!document.getElementById('documentation')) emptyPage('documentation', null, 'System', 'Documentation', 'No documentation yet', DATA.noFigma ? 'How to use each component shows here once the comment above it in the code says it (@useWhen, @dontUse).' : 'How to use each component, read from Figma and the code, shows here once a component is in both.', null);
  // Decisions: what the team decided, read as answers rather than as dated rows of Activity (DATA.decisions, decisions.mjs).
  // Each one is one of four kinds a person reads: a Choice (we do it this way), Ruled out (we don't do this), an
  // Exception (it differs on purpose, or for now) or Confirmed (checked, still holds). A rule or a proposal found from
  // repeated findings is a suggestion until a person says yes, so it stays in Activity and is not listed here. Every
  // decision listed is in force: one a later decision replaced sits folded under the one that replaced it, and one whose
  // component changed since says so under its title. A row opens one card: what was ruled out first, since it is
  // what someone is about to ask for again, then what was chosen, why, who decided and where it is saved.
  // DEC_PAGE: the same table and card for a component's Decisions area (33), filtered to that component.
  (function () {
    hr(); navLink('decisions');
    var sec = section('decisions', 'System', 'Decisions', '');
    // Where decisions come from, on the empty page (the owner's, 30 November 2026): the pages where the team decides,
    // each a link to it, never an example to type in. Recording one by hand ("record that …") stays in the guide.
    function decFrom() {
      var at = [['rules', 'Rules'], ['documentation', 'Documentation'], ['accessibility', 'Accessibility'], ['requests', 'Requests']];   // in the menu's order
      return '<div class="cc-page-none-links">'
        + at.map(function (a) { return '<a class="cc-btn cc-btn--s" href="#' + a[0] + '">' + navMark(a[0]) + '<span class="cc-link-words">' + esc(a[1]) + '</span></a>'; }).join('') + '</div>';   // the page's link pill, as every link to a page is, its menu mark leading
    }
    // The empty page draws where decisions come from (the owner's, 1 December 2026): the Decisions icon at the top, the
    // four pages where the team decides in a row under it, each a link as wide as its words, and a line from each
    // up to the icon, its dashes flowing toward it, with no dot at either end (the owner's, 2 December 2026). The lines are
    // drawn from where the links really are, again on resize.
    function decFlow() {
      var at = [['rules', 'Rules'], ['documentation', 'Documentation'], ['accessibility', 'Accessibility'], ['requests', 'Requests']];
      return '<div class="cc-dec-flow"><span class="cc-dec-hub">' + navMark('decisions') + '</span><svg class="cc-dec-lines" aria-hidden="true"></svg>'
        + '<div class="cc-dec-from">' + at.map(function (a) { return '<a class="cc-btn cc-btn--s" href="#' + a[0] + '">' + navMark(a[0]) + '<span class="cc-link-words">' + esc(a[1]) + '</span></a>'; }).join('') + '</div></div>';
    }
    function decLines(flow) {
      var svg = flow.querySelector('.cc-dec-lines'), hub = flow.querySelector('.cc-dec-hub'), f = flow.getBoundingClientRect();
      if (!f.width) return;
      var h = hub.getBoundingClientRect(), x0 = h.left + h.width / 2 - f.left, y0 = h.bottom - f.top;
      svg.setAttribute('viewBox', '0 0 ' + f.width + ' ' + f.height); svg.setAttribute('width', f.width); svg.setAttribute('height', f.height);
      svg.innerHTML = Array.prototype.map.call(flow.querySelectorAll('.cc-dec-from > a'), function (a) {
        var r = a.getBoundingClientRect(), x = r.left + r.width / 2 - f.left, y = r.top - f.top, m = (y0 + y) / 2;
        return '<path d="M' + x + ' ' + y + ' C' + x + ' ' + m + ' ' + x0 + ' ' + m + ' ' + x0 + ' ' + y0 + '"/>';
      }).join('');
    }
    // The page's one empty state: nothing decided, or only rule checks the team chose not to hold, which are never listed
    // here (quiet, below). A page that lists any decision says nothing more (the owner's, 15 December 2026: an answer on
    // a rule check is the team's decision too).
    if (!DEC_ALL.some(function (d) { return !(d.ofRule && d.reads === 'ruledOut'); })) {
      sec.insertAdjacentHTML('beforeend', '<div class="cc-page-none cc-dec-none cc-empty" role="note">' + decFlow() + emptyHTML('', 'No decisions yet', 'Every choice your team makes on these pages shows up here, with who decided and why.') + '</div>');
      var flow = sec.querySelector('.cc-dec-flow');
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { decLines(flow); }).observe(flow); else decLines(flow);
      return;
    }
    var byKey = {}; DEC_ALL.forEach(function (d) { byKey[d.key] = d; });
    // Every decision listed is in force, newest first. One a later decision replaced follows the one that replaced it,
    // folded under it, so the page never says the same thing twice as if both held.
    var folded = function (d) { return d.status === 'replaced' && d.replacedBy && byKey[d.replacedBy]; };
    var stamp = function (d) { var t = Date.parse(d.at || ''); return isNaN(t) ? 0 : t; };
    var tops = DEC_ALL.filter(function (d) { return !folded(d); }).sort(function (a, b) { return (a.status === 'replaced') - (b.status === 'replaced') || stamp(b) - stamp(a); });
    var rows = [];
    var place = function (d) { rows.push(d); DEC_ALL.filter(function (x) { return folded(x) && x.replacedBy === d.key; }).sort(function (a, b) { return stamp(b) - stamp(a); }).forEach(place); };
    tops.forEach(place);
    var aboutOf = function (d) { return decComp(d) || d.page || d.component || 'The system'; };
    // A component it is about opens its own page in the side panel, as the Status page's rows do, so a person sees which
    // component it is before reading on.
    var compLink = function (c) { return '<a class="cc-uses-link" href="#' + esc(cid(c)) + '" data-dec-comp="' + esc(c) + '" title="' + esc('Open ' + c) + '">' + esc(c) + '</a>'; };
    var aboutHTML = function (d) { var c = decComp(d); return c ? compLink(c) : esc(aboutOf(d)); };
    // The exact part a check on a rule is about (decisions.mjs → checkPart), so the card ties the decision to what it
    // affects: a prop, a token, or a component put inside another. A component of the system opens its page.
    // A name a check uses, linked to where the system's own data has it (decisions.mjs → namePlaces): its component's
    // page, else its page of the documentation; one with neither is said plainly, saying where it is, if anywhere.
    var docLink = function (n, file) { return '<a class="cc-uses-link" href="#documentation?panel=' + esc(encodeURIComponent('doc:' + file)) + '" title="' + esc('Open its documentation') + '">' + esc(n) + '</a>'; };
    var nameHTML = function (n, d) {
      var at = (d && d.part && d.part.places && d.part.places[n]) || {}, head = String(n).split('/')[0];
      if (NAMES[n]) return compLink(n);
      if (at.component && NAMES[at.component]) return compLink(at.component);
      if (at.page && at.file) return docLink(n, at.file);
      if (head !== n && NAMES[head]) return compLink(head);
      var where = at.none ? 'Nothing in the system has this name' : at.component ? 'In the Figma library, with no page here' : at.tokens ? 'Only its tokens are in the system' : '';
      return '<span' + (where ? ' title="' + esc(where) + '"' : '') + '>' + esc(n) + '</span>';
    };
    // What a decision affects, in the table and its filter alike: the components its check names, else what it is about.
    var affectsOf = function (d) { var p = d.part; return p ? (p.type === 'component' ? [p.name, p.component] : [p.component]) : [aboutOf(d)]; };
    // Linked and plain names side by side, on one text baseline (the owner's, 15 December 2026): a linked one is the
    // shared table button, taller than a plain word, so the row lines up their words, not their boxes.
    // In the table, each name a decision affects: a link pill where the system has a page for it (a link is always one,
    // the owner's, 15 December 2026), else its plain words, all on one text baseline. No "and" between them: pills stand
    // apart by themselves.
    var affectsWords = function (d) { return affectsOf(d).map(function (n) { return n + '      '; }).join(''); };   // a pill's padding and arrow count as a few more characters
    var affectsCellHTML = function (d) { return '<span class="cc-dec-names">' + affectsOf(d).map(function (n) { return nameHTML(n, d); }).join('') + '</span>'; };
    var partHTML = function (d) {
      var p = d.part; if (!p) return '';
      if (p.type === 'component') return nameHTML(p.name, d) + ' and ' + nameHTML(p.component, d);
      return nameHTML(p.component, d) + ' \u2192 its <code>' + esc(p.name) + '</code> ' + (p.type === 'token' ? 'token' : 'prop') + (p.value != null ? ', never <code>' + esc(p.value) + '</code>' : '');
    };
    // Affects in the card: the components the check touches, and the part of them, on one line (the owner's, 15
    // December 2026: the page the rule is written on, above it, read as something it affected). That page is said
    // under the rule instead (ruleOnHTML).
    var affectsHTML = function (d) { var part = partHTML(d); return '<p class="cc-il-line">' + (part || aboutHTML(d)) + '</p>'; };
    var ruleOnHTML = function (d) { var c = decComp(d); return d.part && d.page && (d.page !== c || (d.also || []).length) ? '<p class="cc-il-line"><span class="pg-dim">' + esc('Written on the ' + d.page + ' page') + '</span></p>' : ''; };
    // What no longer holds as it was decided (decision-check.mjs), each with the line under the title, what to do about it
    // and its buttons: another decision says the opposite, what it ruled out is back or its component is gone, Figma or
    // the code does not follow it, or its reason stopped being true. A kept correction nothing matched for half a year,
    // or one taken out of use whose case came back, asks the same way. Each can be kept as it is, on purpose, which is
    // recorded as a decision with who and when. The person's agent does the work, and asks before it writes.
    var checksOf = function (d) {
      var by = function (x) { return [x.by, x.at ? dayShort(x.at) : ''].filter(Boolean).join(', '); };
      var q = function (x) { return '"' + String(x.title || x.what).replace(/"/g, '\'') + '"'; };
      var asksWhy = ' Ask me why, in my own words, then run ';
      var again = function (why) { return 'Decide again on ' + q(d) + ', about ' + aboutOf(d) + '. ' + why + asksWhy + ENGINE + ' --decision "' + aboutOf(d) + '" "<what we decide now>" --ruled-out ' + q(d) + ' --why "<my words>".'; };
      var out = (d.checks || []).map(function (x) {
        var keep = function (label, title, mark) { return copyAction(label, 'Keep the decision ' + q(d) + ' as it is, on purpose, though ' + x.says + '.' + asksWhy + ENGINE + ' --keep --match ' + x.id + ' --reason "<my words>".', mark || 'drop', title); };
        var o = x.other && byKey[x.other], plain = String(x.short).replace(/`/g, '');
        if (x.kind === 'contradicts' && o) return { head: 'Contradiction', quiet: 'Contradicts \u201c' + shortOf(o) + '\u201d', todo: 'Keep one of the two, or say that both hold.', found: esc(titleOf(d)) + '</p><p class="cc-il-line"><span class="pg-dim">' + esc('This one' + (by(d) ? ', ' + by(d) : '')) + '</span></p><p class="cc-il-line"><a class="cc-uses-link" href="' + esc(decHref(o)) + '">' + esc(titleOf(o)) + '</a></p><p class="cc-il-line"><span class="pg-dim">' + esc('The other' + (by(o) ? ', ' + by(o) : '')) + '</span>',
          actions: copyAction('Keep this one', 'Keep the decision ' + q(d) + ' and replace ' + q(o) + ', which contradicts it.' + asksWhy + ENGINE + ' --decision "' + aboutOf(o) + '" ' + q(d) + ' --ruled-out ' + q(o) + ' --why "<my words>".', 'approve', 'Sends the decision to your agent') + copyAction('Keep the other', 'Keep the decision ' + q(o) + ' and replace ' + q(d) + ', which contradicts it.' + asksWhy + ENGINE + ' --decision "' + aboutOf(d) + '" ' + q(o) + ' --ruled-out ' + q(d) + ' --why "<my words>".', 'drop', 'Sends the decision to your agent') + keep('Both hold', 'Records that both hold, with why', 'change') };
        if (x.kind === 'not-followed') {
          var fig = (x.where || []).indexOf('Figma') >= 0, code = (x.where || []).some(function (w) { return w !== 'Figma'; });
          var fix = function (side, text) { return copyAction('Fix in ' + side, 'In ' + (side === 'code' ? 'the code' : side) + ', follow the decision ' + q(d) + ' (' + x.short + '). ' + text, 'approve', 'Sends the fix to your agent'); };
          return { head: 'Not followed', quiet: 'Not followed: ' + plain, todo: 'Make the change where it is not followed, or keep it as it is.', found: pillNamesIn(capital(x.short) + '.', []),
            actions: (fig ? fix('Figma', 'Use the figma-edits recipe of rms-design-system-engine: show me each change and ask me before writing anything in Figma.') : '') + (code ? fix('code', 'Hand each change back as a patch for a person to apply, and change no code yourself.') : '') + keep('Keep as it is', 'Records that it stays as it is') };
        }
        if (x.kind === 'reason-lapsed') return { head: 'Its reason today', quiet: 'Its reason no longer holds: ' + plain, todo: 'Decide again with the number it has now.', found: pillNamesIn(capital(x.subject) + ' was ' + x.then + ' when this was decided, and it is ' + x.now + ' now.', []), actions: copyAction('Decide again', again('Its reason no longer holds: ' + x.short + '.'), 'change', 'Sends the decision to your agent') + keep('It still holds', 'Records that it still holds, with why', 'approve') };
        if (x.kind === 'returned') return { head: 'Back in the system', quiet: 'What it ruled out is back', todo: 'Take it back out, or decide again.', found: esc(cap(x.says)) + '.', actions: copyAction('Take it out', 'Follow the decision ' + q(d) + ': ' + x.says + '. Show me what would change in Figma and in the code. Ask me before writing anything in Figma, and hand code back as a patch.', 'approve', 'Sends the fix to your agent') + copyAction('Decide again', again(x.says + '.'), 'change', 'Sends the decision to your agent') + keep('Keep as it is', 'Records that it stays as it is') };
        return { head: 'What changed', quiet: 'Its component is no longer in the system', todo: 'Move it on to what replaced the component, or keep it as it is.', found: esc(cap(x.says)) + '.', actions: copyAction('Move it on', again('Its component is no longer in the system, so ask me what replaced it.'), 'change', 'Sends the decision to your agent') + keep('Keep as it is', 'Records that it stays as it is') };
      });
      if (d.secondLook) out.push({ head: 'Its case came back', quiet: 'Its case came back on ' + dayShort(d.secondLook), todo: 'Use this correction again, or leave it out of use.', found: esc('It was taken out of use, and the same case came back on ' + dayShort(d.secondLook) + '.'), actions: copyAction('Use it again', 'Yes to the lesson ' + d.lesson + '. Ask me for the nearest case where it must not hold, then run ' + ENGINE + ' --lesson-answer ' + d.lesson + ' yes --except "<my words>".', 'approve', 'Sends the decision to your agent') + copyAction('Leave it out', 'Leave the lesson ' + d.lesson + ' out of use. Run ' + ENGINE + ' --retire ' + d.lesson + '.', 'drop', 'Records that it stays out of use') });
      if (d.retireOffer) out.push({ head: 'Not needed lately', quiet: 'Nothing matched it since ' + dayShort(d.retireOffer.since), todo: 'Take it out of use, or keep it.', found: esc('Nothing matched it since ' + dayShort(d.retireOffer.since) + '. Taken out of use, it is still kept, and it comes back for a second look when its case does.'), actions: copyAction('Take out of use', 'Retire the lesson ' + d.lesson + '.' + asksWhy + ENGINE + ' --retire ' + d.lesson + ' --why "<my words>".', 'drop', 'Sends the decision to your agent') + copyAction('Keep it', 'Keep the lesson ' + d.lesson + ' in use. Run ' + ENGINE + ' --retire ' + d.lesson + ' no.', 'approve', 'Records that it stays in use') });
      return out;
    };
    // The quiet line under a title: only what the title does not already say. Replaced by the decision above it, its
    // component changed since, the day an exception is looked at again, or what was ruled out where the title does not
    // say it.
    var notesOf = function (d) {
      if (folded(d)) return ['Replaced by a later decision'];   // never "above": every table on the page sorts by its heads
      return checksOf(d).map(function (x) { return x.quiet; }).concat([d.changed ? cap(d.changed) : '', d.until ? 'Look again on ' + dayShort(d.until) : '', !d.saysRuledOut && d.ruledOut && d.ruledOut.length ? 'Ruled out ' + d.ruledOut.map(function (x) { return withoutComp(x, d); }).join(' · ') : '', d.holds ? 'Holds ' + d.holds : '']).filter(Boolean);
    };
    var rowHTML = function (d, i) {
      return '<tr class="cc-row-open" tabindex="0" data-dec-row="' + i + '" data-chip="' + esc(d.reads) + '" data-f data-f-kind="' + esc(decKind(d)) + '" data-f-affects="' + esc(affectsOf(d).join('|')) + '" data-f-area="' + esc(d.area || 'Team records') + '" data-f-by="' + esc(d.by || 'Not known') + '">'
        + '<td><strong>' + esc(shortOf(d)) + '</strong>' + notesOf(d).map(function (n) { return '<span class="pg-par-val">' + esc(n) + '</span>'; }).join('') + '</td>'
        + '<td>' + esc(d.area || 'Team records') + '</td>'   // where its question came from (the owner's, 15 December 2026)
        + '<td>' + affectsCellHTML(d) + '</td>' + (showKind ? '<td>' + esc(decKind(d)) + '</td>' : '')
        // Who, then when, the date the last column (the owner's, 15 December 2026).
        + '<td>' + (d.by ? esc(d.by) : '<span class="pg-dim">Not known</span>') + '</td>'
        + '<td' + (d.at ? ' data-at="' + esc(d.at) + '"' : '') + '>' + (d.at ? esc(dayShort(d.at)) : '<span class="pg-dim">Not known</span>') + '</td>'   // sorts by its date, not its words
        + '<td class="cc-row-go">' + rowMark() + '</td></tr>';
    };
    var line = function (t) { return '<p class="cc-il-line">' + esc(t) + '</p>'; };
    var panel = function (i, from) {
      var d = rows[i]; if (!d) return;
      var m = panelShell('cc-dec-panel', 'Decisions'); m._key = decKey(d);
      var link = function (x) { return '<p class="cc-il-line"><a class="cc-uses-link" href="' + esc(decHref(x)) + '">' + esc(titleOf(x)) + '</a></p>'; };
      var replaces = DEC_ALL.filter(function (x) { return x.replacedBy === d.key; });
      // Saved in: the page of the intent layer it is written on, else what the engine keeps it in.
      var saved = d.url ? '<p class="cc-il-line"><a class="cc-uses-link" href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.page || d.file || d.url) + '</a></p>'
        : d.file ? '<p class="cc-il-line"><code>' + esc(d.file) + '</code></p>' : d.from ? line(capital(d.from)) : '';
      // The panel follows the table (the owner's rule, 29 November 2026): each column a card of its own, by the column's
      // name and in its order, the title being the Decision column. Ruled out leads, since it is what someone is about
      // to ask for again, and what the table does not show follows the columns.
      var dim = function (t) { return '<p class="cc-il-line"><span class="pg-dim">' + esc(t) + '</span></p>'; };
      // A title made short says the decision whole first, unless what it ruled out already says it.
      var full = titleOf(d), said = (d.ruledOut || []).some(function (x) { return String(full).indexOf(String(withoutComp(x, d)).replace(/\u2026$/, '')) >= 0; });   // one cut short (…) says it too: the card never says a decision twice
      // An answer on a rule of the intent layer says three things on three lines (the owner's, 14 December 2026): what
      // was decided, the rule, and the check or the rewrite proposed for it. Never the proposal's one long sentence.
      // An answer on a rule says first what was decided, in words a person reads without the code (decisions.mjs →
      // ruleDecided, the owner's, 14 December 2026), then the rule whole, as the team wrote it.
      // What it affects sits right under what was decided (the owner's, 15 December 2026: the part it touches was read
      // only after the rule), and the rule follows them.
      // A check whose names the system has nowhere can never flag anything: said with what was decided.
      var nothing = (d.namesNothing || []).length ? line('This check names ' + d.namesNothing.join(' and ') + ', which nothing in the system has, so it can never flag anything.') : '';
      // The same check from more than one rule: every rule, each with the page it is written on and, when it is not who
      // decided first, who answered it and when.
      var alsoHTML = (d.also || []).map(function (x) { var who = [x.by && x.by !== d.by ? x.by : '', x.at ? dayShort(x.at) : ''].filter(Boolean).join(', '); return line(x.rule || x.what) + '<p class="cc-il-line"><span class="pg-dim">' + esc((x.page ? 'Written on the ' + x.page + ' page' : 'Answered') + (who ? ', answered by ' + who : '')) + '</span></p>'; }).join('');
      var onRule = !!(d.ofRule && d.rule);
      // What to do leads, for the first thing to settle, then each thing found as a section of its own, in plain words.
      // One set of buttons a card: the next one's are shown once the first is settled.
      var checks = folded(d) ? [] : checksOf(d);
      var toDo = checks.length ? panelCard('What to do', '<div class="cc-wtd"><span class="wtd-head">' + esc(checks[0].todo) + '</span></div><div class="cc-il-group-actions" role="group" aria-label="Decision">' + checks[0].actions + SAID + '</div>') + checks.map(function (x) { return panelCard(x.head, '<p class="cc-il-line">' + x.found + '</p>'); }).join('') : '';
      // The card on top says it whole, as every change's does: what, why, who and when. What to do still leads.
      var body = toDo + logLead(esc(onRule ? d.decided || decKind(d) : full), onRule ? nothing : '', d.why, d.by ? [d.by] : [], d.at ? dayShort(d.at) : '')
        + panelCard('Status', '<p class="cc-il-line">' + decStateHTML(d.key) + '</p>')
        + (onRule ? panelCard('Affects', affectsHTML(d)) + panelCard((d.also || []).length ? 'The rules' : 'The rule', line(d.rule) + ruleOnHTML(d) + alsoHTML)
          : panelCard('Ruled out', d.ruledOut && d.ruledOut.length ? d.ruledOut.map(function (x) { return line(withoutComp(x, d)); }).join('') : '') + panelCard('Affects', affectsHTML(d)))
        + (d.area ? panelCard('Area', line(d.area)) : '')
        + panelCard('Made by', d.author ? line(d.author) : '')
        + panelCard('What was wrong', d.lesson && d.title ? line(String(d.what).replace(/^Lesson: /, '')) : '')
        + panelCard('Where it holds', d.holds ? line(capital(d.holds) + '.') + (d.narrow ? line('Agents are given it everywhere once the same case comes back, or when a person widens it.') : '') : '')
        + panelCard('What it became', d.became ? line(d.became) : '')
        + panelCard('Followed', d.notCheckable && !checks.length ? dim('It names nothing the engine can check, so a person says whether it is followed') : '')
        + panelCard('Look again on', d.until ? line(dayShort(d.until)) : '')
        + panelCard('Changed since', d.changed ? line(cap(d.changed)) : '')
        + panelCard('Replaced by', d.status === 'replaced' && byKey[d.replacedBy] ? link(byKey[d.replacedBy]) : d.status === 'replaced' ? line('A later decision') : '')
        + panelCard('It replaces', replaces.map(link).join(''))
        + panelCard('Saved in', saved);
      m.querySelector('.cc-row-detail').innerHTML = sidePanelPage({ crumbs: ['Governance', 'Activity'], title: shortOf(d), body: body });
      panelShow(m, from);
    };
    // The table, for this page and a component's Decisions area alike: each row keeps its number in the page's list
    // (data-dec-row), so it opens the same card wherever it is. No column sorts: a sort would tear a replaced decision
    // from the one it folds under, so a replaced one says what replaced it in words, never by where it sits.
    // Affects and Outcome stay on one line, so each column is as wide as its longest words (in ch, so a table in a closed
    // area is sized too), never under the width the stylesheet gives it: a long name never runs into the next column.
    var fitCol = function (cls, words) { var n = Math.max.apply(null, [0].concat(words.map(function (t) { return String(t || '').length; }))); return '<col class="' + cls + '"' + (n ? ' style="width: max(var(--cc-dec-' + cls.slice(7) + '-w), calc(' + n + 'ch + var(--cc-space-m) * 2))"' : '') + '>'; };
    // The Outcome column only where it tells rows apart (the owner's, 15 December 2026: every row said "Checked on
    // every change"): one outcome for every row listed is said by none of them, and each card still says its own.
    var showKind = true;
    var tableHTML = function (list) { showKind = list.some(function (d) { return decKind(d) !== decKind(list[0]); }); return '<div class="pg-par-card"><div class="pg-par-scroll"><table class="pg-par-table cc-issues cc-dec-table"><colgroup><col class="cc-dec-what">' + fitCol('cc-dec-area', list.map(function (d) { return d.area || 'Team records'; })) + fitCol('cc-dec-affects', list.map(affectsWords)) + (showKind ? fitCol('cc-dec-kind', list.map(decKind)) : '') + '<col class="cc-dec-about"><col class="cc-dec-col"><col></colgroup><thead><tr><th>Decision</th><th>Area</th><th>Affects</th>' + (showKind ? '<th>Outcome</th>' : '') + '<th>Decided by</th><th>Date</th><th class="cc-row-go"><span class="cc-hidden-text">Open</span></th></tr></thead><tbody>' + list.map(function (d) { return rowHTML(d, rows.indexOf(d)); }).join('') + '</tbody></table></div></div>'; };
    var open = function (tr) { if (tr) panel(+tr.getAttribute('data-dec-row'), tr); };
    // Two lists, in the columns' order, as the Rules page has Area and Source: what it affects (a component, a page or
    // the system), named as Activity's column is, and its kind.
    var wire = function (scope, list, more) {
      scope.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; open(e.target.closest('tr[data-dec-row]')); });   // a component's name: below
      scope.addEventListener('keydown', function (e) { var tr = e.target.closest && e.target.closest('tr[data-dec-row]'); if (tr && e.target === tr && e.key === 'Enter') { e.preventDefault(); open(tr); } });
      filterBar(scope, { total: list.length, said: 'decisions', chips: (more || {}).chips, cols: [{ key: 'area', label: 'Area', multi: true, order: DEC_AREAS, always: true }, { key: 'affects', label: 'Affects', multi: true, order: ['The system'], find: true }, { key: 'kind', label: 'Outcome', multi: true, order: DEC_KIND_ORDER.map(function (k) { return DEC_KIND[k]; }).concat(['Checked on every change', 'Not checked automatically', 'Rewritten', 'Not rewritten']) }, { key: 'by', label: 'Decided by', multi: true, find: true }] });   // in the columns' order: the system first, then each name A to Z
    };
    var openKey = function (key) { var i = rows.findIndex(function (d) { return decKey(d) === key; }); if (i >= 0) panel(i, null); return i >= 0; };
    // Only what a person comes here to find (the owner's, 14 December 2026): why things are the way they are. The
    // team's own decisions, and each rule now flagged on every change, newest first. A rule the team chose not to check
    // changes nothing a person works with: its answer stays with the rule, on its Documentation page, and in what agents
    // read, never here.
    var quiet = function (d) { return d.ofRule && d.reads === 'ruledOut'; };
    var listed = rows.filter(function (d) { return !quiet(d); });
    sec.insertAdjacentHTML('beforeend', tableHTML(listed));
    sec._openKey = openKey;
    wire(sec, listed);
    // A component's name, in a row or a card, opens its page in the side panel. Inside that panel's own page, the link
    // simply goes to it, as it is the page shown.
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-dec-comp]'); if (!a || html.classList.contains('cc-embed') || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); openComponentPanel(a.getAttribute('data-dec-comp'), '#' + cid(a.getAttribute('data-dec-comp')), '', '', a);
    });
    DEC_PAGE = { about: affectsOf, of: function (name) { return rows.filter(function (d) { return (decComp(d) === name || affectsOf(d).indexOf(name) >= 0) && !(d.ofRule && d.reads === 'ruledOut'); }); }, tableHTML: tableHTML, wire: wire, open: openKey };
  })();
  // Accessibility: every criterion of every component in one table, as Rules and Documentation gather theirs, each row the
  // same row a component's own Accessibility area shows and opening the same panel. Built here, under Documentation in
  // the menu, and filled once every component is tried in this browser (fillA11yPage, 30-its-accessibility.js).
  var a11ySec = null;
  if (DATA.wcag21 && DATA.wcag21.criteria && COMPONENTS.some(function (c) { return c.a11y; })) { hr(); navLink('accessibility'); a11ySec = section('accessibility', 'System', 'Accessibility', ''); }
  if (!document.getElementById('accessibility')) emptyPage('accessibility', null, 'System', 'Accessibility', 'Not tried yet', 'Each component is tried in a browser against WCAG when the guide is built. None has been tried yet.', null);
  // The notes no agent is given (once the For agents page) are on the Documentation page, flagged Remove, each with
  // why, how to keep it instead and whether to remove it.
  // Documentation: what the team has written about each component. What it is, how to use it, pictures of it used well
  // and badly and its role, each as the team wrote it (Figma, the code, the contract). A kind nobody wrote is said
  // missing, never guessed. A component's Documentation area shows its own; the Documentation page gathers the same
  // cards for every component, the thinnest first, so the first is the next thing to write.
  // A documentation source is named by its own label: "the intent layer (docs/x.json)" is The intent layer.
  var KNOW_FROM = function (from) { var src = /^(.+?) \([^()]*\)$/.exec(from || ''); return src && !/authored|contract/i.test(from) ? capital(src[1]) : /^Figma/.test(from || '') ? 'Figma' : /^the code$/i.test(from || '') ? 'The code' : /authored|contract/i.test(from || '') ? 'The contract' : from ? 'The last audit' : ''; };
