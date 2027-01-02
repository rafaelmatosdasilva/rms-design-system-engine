/* ── Ask (the owner's, 15 December 2026): a plain-language assistant inside the control center, in its search. A
   question typed in the search box gets an "Ask <system>" row first, and Enter opens a side panel with the answer.
   No model, nothing downloaded and nothing sent: every answer is looked up in the page itself, from the control
   center's own data (window.CC_DATA: components, props, tokens, guidance, accessibility, differences, decisions,
   construction rules, products), the per-component files the build writes beside the page (c/<name>.md,
   control-center-machine.mjs), each page's Info (38-about-a-page.js) and the engine's own docs, read into the page
   by the build (ask-data.mjs: CC_ENGINE_DOCS, CC_ENGINE_HELP, CC_ENGINE_FACTS). Written answers are in
   40-ask-answers.js, Portuguese in 41-ask-portuguese.js. Nothing here names a system: it works for any. ─────────── */
(function () {
  'use strict';
  var D = null, DOCS = null, loading = null;
  var ctx = { comp: null, lang: 'en' }, LANG = 'en';
  // Everyday words for the parts of an interface, as people say them in Portuguese, read as the words components are
  // named with in English. The same for every system: a system's own names are found from its data (nameIndex).
  var TEAM_WORDS = [
    ['tabela', 'table'], ['lista de registos', 'table'], ['botão', 'button'], ['botao', 'button'], ['cartão', 'card'], ['cartao', 'card'],
    ['cor', 'color'], ['cores', 'color'], ['espaçamento', 'spacing'], ['espacamento', 'spacing'], ['erro', 'error'], ['aviso', 'notification'],
    ['carregamento', 'loading'], ['interruptor', 'switch'], ['caixa de seleção', 'checkbox'], ['seletor de data', 'date picker'],
    ['janela', 'modal'], ['separador', 'tabs'], ['quando usar', 'when should I use'], ['propriedades', 'props'], ['erros comuns', 'mistakes']
  ];
  var SYS = 'Design system';   // the control center's own name for a system with no title (00-start.js)

  // ---------- small helpers ----------
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fileOf = function (name) { return name.replace(/\//g, '-') + '.md'; };
  var STOP = new Set('a an the is are was were be to of for in on at by with and or how what which who when where why do does did can could should would i we you it its this that these those my our me use used using about from there any have has get show tell please more give some all one make need want build create put add im kind type sort good best'.split(' '));
  var SYN = { __proto__: null, error: 'negative', danger: 'negative', success: 'positive', warning: 'alert', gap: 'spacing', gaps: 'spacing', space: 'spacing', small: 's', colour: 'color', colours: 'color', colors: 'color', btn: 'button', dialog: 'modal', popup: 'modal', select: 'dropdown', combobox: 'dropdown', field: 'input', textfield: 'input', datepicker: 'date', calendar: 'date', toast: 'notification', toggle: 'switch', fail: 'failure', failed: 'failure', fails: 'failure', results: 'data', result: 'data', short: 'brief', built: 'build', building: 'build', builds: 'build', records: 'record', delete: 'deletion', remove: 'deletion', removal: 'deletion', filters: 'filter', snackbar: 'notification', alert: 'notification', grid: 'table', spinner: 'loader', loading: 'loader', tab: 'tabs', tooltip: 'tooltip', badge: 'tag', chip: 'tag', label: 'tag', uploads: 'upload', file: 'upload' };
  var stem = function (w) { w = SYN[w] || w; if (w.length > 4) { if (/ies$/.test(w)) w = w.slice(0, -3) + 'y'; else if (/(ss|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2); else if (/ing$/.test(w)) w = w.slice(0, -3); else if (/ed$/.test(w)) w = w.slice(0, -2); else if (/[^s]s$/.test(w)) w = w.slice(0, -1); } return SYN[w] || w; };
  var words = function (s) { return String(s).toLowerCase().replace(/([a-z])([A-Z])/g, '$1 $2').match(/[a-z0-9#]+/g) || []; };
  var terms = function (s) { return words(s.replace(/([a-z])([A-Z])/g, '$1 $2')).filter(function (w) { return !STOP.has(w) && w.length > 1; }).map(stem); };
  var SPLITS = Object.create(null);
  var splitName = function (n) { if (n.length < 60 && SPLITS[n] != null) return SPLITS[n]; var s = splitOnce(n); if (n.length < 60) SPLITS[n] = s; return s; };
  var splitOnce = function (n) { return n.replace(/[-_/]/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().trim(); };
  // A written answer's numbers come from the facts the build read from the engine's docs: {{node}}, {{gates}}, {{lint}}…
  var NUMS_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  // How many a question asks for ("three most used tokens", "top 5", "os 3 mais usados"): a number, or null.
  var askedCount = function (lq) {
    var m = lq.match(/\b(?:top|the|os|as|first|primeiros?)?\s*(\d{1,2})\s+(?:most|least|mais|menos|top)\b|\btop\s+(\d{1,2})\b/); if (m) return +(m[1] || m[2]) || null;
    var ws = [/(?:^|\s)([a-z]+)\s+(?:most|least)\b/, /\btop\s+([a-z]+)/, /(?:^|\s)(?:the|os|as)\s+([a-zà-ú]+)(?=\s)/, /(?:^|\s)([a-zà-ú]+)\s+(?:mais|menos)\b/].map(function (re) { var m = lq.match(re); return m && m[1]; });
    for (var k = 0; k < ws.length; k++) { var i = ws[k] ? NUMS_EN.indexOf(ws[k]) : -1; if (i < 0 && ws[k]) i = NUMWORD_PT.indexOf(ws[k]); if (i > 0) return i; }
    return null;
  };
  var NUMWORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], NUMWORD_PT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
  function fillFacts(s) {
    var F = window.CC_ENGINE_FACTS || {}, H = (window.CC_ENGINE_HELP || {}).parts || [];
    var lint = (H.filter(function (p) { return /^lint/i.test(p.name); })[0] || {}).checks;
    var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); }, low = function (t) { return t.charAt(0).toLowerCase() + t.slice(1); };
    var V = { node: F.node, gates: (F.gates || []).length, gateFirst: low((F.gates || [])[0] || ''), gateLast: low((F.gates || []).slice(-1)[0] || ''), lint: lint && lint.n,
      figmaWays: cap(NUMWORD[(F.figmaRoutes || []).length] || String((F.figmaRoutes || []).length)), figmaWaysPT: cap(NUMWORD_PT[(F.figmaRoutes || []).length] || String((F.figmaRoutes || []).length)) };
    return String(s).replace(/\{\{(\w+)\}\}/g, function (m, k) { return V[k] != null && V[k] !== '' ? V[k] : m; });
  }
  var inline = function (s) {
    s = fillFacts(s);
    return esc(s).replace(/`([^`]+)`/g, function (_, t) {
      var c = compByName(t);
      return c ? pillLink(c.name) : '<code class="cc-name cc-ask-pill">' + t + '</code>';
    }).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  };
  // A name that opens its page: the page's own link pill (00-start.js namePills), its words and the arrow.
  var pillLink = function (name) { return '<button type="button" class="cc-btn cc-btn--s cc-btn--table cc-ask-pill" data-ask-go="' + esc(name) + '" title="' + esc(name) + '"><span class="cc-link-words">' + esc(name) + '</span>' + ((window.CC && window.CC.linkGo) || '') + '</button>'; };
  var pill = function (t) { return '<code class="cc-name cc-ask-pill">' + esc(t) + '</code>'; };
  // A component by its name: a link to its page, or the name alone where it has no page here.
  var nameLink = function (n) { return compByName(n) ? pillLink(n) : pill(n); };
  // Why what a component is built from may be short, where its code could not be read whole.
  var maybeMore = function (c, none) { return c.usesUnread ? '<p class="cc-ask-key cc-ask-sub">' + (none ? 'Why: ' : 'There may be more: ') + esc(c.usesUnread) + '.</p>' : ''; };
  var list = function (items, max) {
    max = max || 6; var more = items.length - max;
    return '<ul>' + items.slice(0, max).map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</ul>' + (more > 0 ? '<p class="cc-ask-more">' + (LANG === 'pt' ? 'e mais ' + more + ' na página dele.' : 'and ' + more + ' more on its page.') + '</p>' : '');
  };

  // ---------- data ----------
  function load() {
    if (loading) return loading;
    D = window.CC_DATA || (typeof window.CC_DATA_OF === 'function' ? window.CC_DATA_OF() : null);
    SYS = (D && D.title) || SYS;
    var comps = (D && D.components) || [];
    changesWhole(D); D = withOptions(D);
    DOCS = {};
    var i = 0, n = comps.length;
    var next = function () {
      if (i >= n) return Promise.resolve();
      var batch = comps.slice(i, i += 24);
      return Promise.all(batch.map(function (c) {
        return fetch('c/' + fileOf(c.name)).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; }).then(function (t) { DOCS[c.name] = parseDoc(c, t || docFromData(c)); });
      })).then(next);
    };
    loading = next();
    return loading;
  }
  // What the team wrote about a component, wherever it wrote it: its page of the intent layer first, then, for each part
  // that page leaves out, the guidance its own page here shows (Figma, the code's note, contract.authored.json). The
  // intent layer alone was read, and a component documented in the contract was said to have no approved guidance.
  // Drafts are in neither. What an audit saw going wrong is no guidance: nobody wrote it.
  function guideOf(c) {
    c = c || {}; var il = c.intentLayer || {}, g = c.guidance || {}, out = { purpose: il.purpose || '' };
    var texts = function (x) { return (Array.isArray(x) ? x : x ? [x] : []).filter(Boolean); };
    ['whenToUse', 'whenNotToUse', 'mistakes', 'limitations'].forEach(function (k) {
      var s = (g.sections || []).filter(function (x) { return x && x.key === k && !x.draft && !/^the products/i.test(x.from || ''); })[0];
      out[k] = texts(il[k]).length ? texts(il[k]) : texts(s && s.text);
    });
    out.rules = texts(il.rules).length ? texts(il.rules) : texts((g.doDont || {}).text);
    return out;
  }
  // A page built in parts keeps a change's words once, in the release log: they are put back beside each change.
  function changesWhole(data) {
    var by = Object.create(null); ((data || {}).releaseLog || []).forEach(function (g) { (g.commits || []).forEach(function (e) { if (e && e.sha) by[e.sha] = e; }); });
    ((data || {}).components || []).forEach(function (c) { ((c || {}).changelog || []).forEach(function (e) { var w = e && !e.subject && by[e.sha]; if (w) ['subject', 'by', 'url', 'pr'].forEach(function (k) { if (e[k] == null && w[k] != null) e[k] = w[k]; }); }); });
  }
  // A component's changes keep their words in its own part, a small file the page loads when it opens the component. Asked
  // about one, Ask loads that part first: before, the same question named who changed it or did not, by how long the
  // page had been open. Never waits long: past three seconds it answers with what is here.
  function partsFor(q) {
    var files = (D && D.ccParts) || {}, names = []; try { names = whoIsIt(window.CC_ASK_PT && window.CC_ASK_PT.isPT(q) ? window.CC_ASK_PT.toEnglish(q) : q, true).slice(0, 3); } catch (e) { names = []; }
    if (ctx.comp && names.indexOf(ctx.comp.name) < 0) names.push(ctx.comp.name);
    return Promise.all(names.map(function (n) {
      var c = compByName(n); if (!c || !files[n] || !(c.changelog || []).some(function (e) { return e && !e.subject; })) return null;
      var give = function () {
        var make = self.CC_PARTS && self.CC_PARTS[n], log = make && ((make().fields || {}).changelog); if (!log) return false;
        changesWhole({ releaseLog: [{ commits: log }], components: [c] }); return true;
      };
      if (give()) return null;
      return new Promise(function (done) { var s = document.createElement('script'), end = function () { try { give(); } catch (e) { /* answered with what is here */ } done(); }; s.onload = s.onerror = end; setTimeout(done, 3000); s.src = files[n]; document.head.appendChild(s); });
    }));
  }
  // A component whose code lists no props still takes options: the ones its page offers in the Playground, read from
  // Figma. Ask reads them as its props. Its own view of the data, over the page's: nothing the page shows changes.
  function withOptions(data) {
    if (!data || !(data.components || []).some(function (c) { return c && !((c.api || {}).props || []).length && (c.controls || []).length; })) return data;
    var view = Object.create(data); view.components = data.components.map(function (c) {
      if (!c || ((c.api || {}).props || []).length || !(c.controls || []).length) return c;
      var own = Object.create(c), api = {}; Object.keys(c.api || {}).forEach(function (k) { api[k] = c.api[k]; });
      api.props = c.controls.filter(function (x) { return x && (x.prop || x.label); }).map(function (x) {
        var vals = (x.options || []).map(function (o) { return o && typeof o === 'object' ? o.label : o; }).filter(function (v) { return v != null && v !== ''; });
        return { name: x.prop || x.label, type: /^bool/i.test(x.type || '') ? 'boolean' : vals.length ? vals.map(function (v) { return "'" + v + "'"; }).join(' | ') : /^text$/i.test(x.type || '') ? 'string' : String(x.type || ''), default: x.default, values: vals.length ? vals : undefined };
      });
      own.api = api; return own;
    });
    return view;
  }
  // A component's file, written again from the page's own data when it cannot be read: a page opened from disk may not
  // fetch c/<name>.md, and every component then read as having no guidance, its purpose, its props and its rules all
  // in the page's data all the same (16 December 2026). The same sections and lines as the build's own file
  // (control-center-machine.mjs componentPage), so an answer reads the same either way.
  function docFromData(c) {
    c = c || {};
    var one = function (t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); };
    var cell = function (t) { return one(t).replace(/\|/g, '\\|'); };
    var arr = function (x) { return Array.isArray(x) ? x.filter(Boolean) : []; };
    var il = guideOf(c), api = c.api || {};
    var props = arr(api.props).filter(function (p) { return p && typeof p === 'object' && p.name; });
    var ctls = arr(c.controls).filter(function (x) { return x && (x.prop || x.label); });
    var opts = function (ctl) { return arr(ctl && ctl.options).map(function (o) { return one(o && typeof o === 'object' ? o.label : o); }).filter(Boolean).join(', '); };
    var rows = props.length ? ['| prop | type | default | values |', '|---|---|---|---|'].concat(props.map(function (p) {
      var ctl = ctls.filter(function (x) { return x.prop === p.name; })[0] || {};
      return '| ' + cell(p.name) + ' | ' + cell(p.type) + ' | ' + one(ctl.fromCode ? p.default : ctl.default != null ? ctl.default : p.default) + ' | ' + cell(opts(ctl) || arr(p.values).join(', ')) + ' |';
    })) : ctls.length ? ['| option | type | default |', '|---|---|---|'].concat(ctls.map(function (x) { return '| ' + cell(x.prop || x.label) + ' | ' + cell(x.type) + ' | ' + one(x.default) + ' |'; })) : [];
    var part = function (h, lines) { lines = lines.filter(Boolean); return lines.length ? '\n## ' + h + '\n\n' + lines.join('\n') + '\n' : ''; };
    var items = function (x) { return arr(x).map(function (t) { return '- ' + one(t); }); };
    var inHtml = function (p) { return p.attr === false ? ' (set in a script, not in HTML)' : p.attr && p.attr !== p.name.toLowerCase() ? ' (in HTML: ' + one(p.attr) + ')' : ''; };
    var saidOf = function (kind, n) { var w = ((api.says || {})[kind] || {})[n]; return w ? ': ' + one(w) : ''; };
    var each = function (kind, x) { return arr(x).map(function (n) { var w = one(typeof n === 'object' ? n.says || n.name || n.label || n.text : n); return w && '- ' + w + saidOf(kind, w); }); };
    var write = [];
    if (c.import && c.import.line) write.push('```', one(c.import.line), api.group && !api.group.draws ? api.group.written : api.tag ? '<' + one(api.tag) + ' />' : '', '```');
    if (api.tag) write.push('Its tag is `' + one(api.tag) + '`.');
    if (api.file) write.push('Its code is `' + one(api.file) + '`.');
    return '# ' + c.name + '\n\n' + one(c.description) + '\n' + part('Write it like this', write) + part('What it takes', rows) +
      part('What each prop is for', props.filter(function (p) { return p.description || inHtml(p); }).map(function (p) { return '- ' + one(p.name) + inHtml(p) + (p.description ? ': ' + one(p.description) : ''); })) +
      part('Events', each('events', api.events)) + part('Slots', each('slots', api.slots || c.slots)) +
      part('CSS properties a page may set on it', arr(api.cssProps).map(function (x) { return '- ' + one(x.name) + (x.default ? ' (' + one(x.default) + ')' : '') + (x.description ? ': ' + one(x.description) : ''); })) +
      part('What it is for', [one(il.purpose)]) + part('When to use it', items(il.whenToUse)) +
      part('When not to use it', items(il.whenNotToUse)) + part('Rules', items(il.rules)) + part('Mistakes made with it', items(il.mistakes)) +
      part('What it cannot do', items(il.limitations));
  }
  function parseDoc(c, text) {
    var sec = {}; var parts = text.split(/\n## /);
    parts.slice(1).forEach(function (p) {
      var nl = p.indexOf('\n'); var head = p.slice(0, nl).trim(); var body = p.slice(nl + 1).trim();
      sec[head] = body;
    });
    // A file an older build wrote leaves out what the contract says: the page's data has it
    var gd = guideOf(c); [['When to use it', 'whenToUse'], ['When not to use it', 'whenNotToUse'], ['Rules', 'rules'], ['Mistakes made with it', 'mistakes'], ['What it cannot do', 'limitations']].forEach(function (x) {
      if (!sec[x[0]] && gd[x[1]].length) sec[x[0]] = gd[x[1]].map(function (t) { return '- ' + String(t.text || t.rule || t).replace(/\s+/g, ' ').trim(); }).join('\n');
    });
    var tag = (text.match(/Its tag is `([^`]+)`/) || [])[1];
    var bullets = function (h) { return (sec[h] || '').split('\n').filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2); }); };
    var props = (sec['What it takes'] || '').split('\n').filter(function (l) { return /^\| /.test(l) && !/^\| prop|^\|---/.test(l); }).map(function (l) {
      var cells = l.split(/(?<!\\)\|/).slice(1, -1).map(function (x) { return x.replace(/\\\|/g, '|').trim(); });
      return { name: cells[0], type: cells[1], def: cells[2], values: cells[3] };
    });
    var doc = {
      name: c.name, tag: tag, text: text, sec: sec, props: props, bullets: bullets,
      code: ((sec['Write it like this'] || '').match(/```\n?([\s\S]*?)```/) || [])[1],
      forWhat: (sec['What it is for'] || '').split('\n\n')[0]
    };
    // With no line of its own on what it is for, the first on when to use it says so
    if (!doc.forWhat && sec['When to use it']) { doc.forWhat = bullets('When to use it')[0] || ''; doc.fromUse = !!doc.forWhat; }
    var idx = splitName(c.name) + ' ' + (tag ? splitName(tag) : '');
    var api = c.api || {}; var file = String(api.file || '').split('/');
    var base = (file.pop() || '').replace(/\.[a-z]+$/i, ''), folder = (file.pop() || '').replace(/s$/, '');
    doc.figma = (text.match(/\[Figma\]\((https:\/\/[^)\s]+)\)/) || [])[1] || null;
    doc.codeUrl = (text.match(/\[Code\]\((https:\/\/[^)\s]+)\)/) || [])[1] || null;
    doc.aliases = [];
    if (base && folder && base.toLowerCase() !== 'general') doc.aliases.push(splitName(base + ' ' + folder), splitName(folder + ' ' + base));
    if (base && folder && base.toLowerCase() === 'general') doc.aliases.push(splitName(folder));
    var nw2 = splitName(c.name).split(' '); if (nw2.length >= 3 && c.name.indexOf('/') < 0) doc.aliases.push(nw2.slice(1).join(' '));
    var disp = (doc.forWhat.match(/^Use (?:the )?`?([A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)*)`?s? (?:for|when|while|only|to|as|in)\b/) || [])[1];
    if (disp) { idx += ' ' + disp; doc.aliases.push(splitName(disp)); }
    doc.nameTerms = terms(idx);
    doc.bag = terms(idx + ' ' + idx + ' ' + idx + ' ' + doc.forWhat + ' ' + doc.forWhat + ' ' + (sec['When to use it'] || '') + ' ' + (c.description || ''));
    return doc;
  }
  // The system's own examples, for the questions offered before anything is asked: its components the most products and
  // other components use, and two of one family to compare. Read from the data, so every system gets its own.
  // Dates as the rest of the page says them (00-start.js whenShort and dayShort, on window.CC).
  function whenOf(iso) { return window.CC && window.CC.whenShort ? window.CC.whenShort(iso) : String(iso || '').slice(0, 16).replace('T', ' '); }
  function dayOf(iso) { return window.CC && window.CC.dayShort ? window.CC.dayShort(iso) : String(iso || '').slice(0, 10); }
  // The reader's own day of a moment, as 2026-10-15 (dayKey, 00-start.js): never the day it was in UTC.
  function dayKeyOf(iso) { return window.CC && window.CC.dayKey ? window.CC.dayKey(iso) : String(iso || '').slice(0, 10); }
  function sysData() { return D || window.CC_DATA || {}; }
  function mostUsed(n) {
    var comps = (sysData().components || []).filter(function (c) { return c && c.name && !/[\/()\s]/.test(c.name); }), by = {};
    comps.forEach(function (c) { (c.uses || []).forEach(function (u) { by[u] = (by[u] || 0) + 1; }); });
    var score = function (c) { return (c.usage || []).length * 10 + (by[c.name] || 0); };
    return comps.slice().sort(function (a, b) { return score(b) - score(a) || a.name.length - b.name.length; }).slice(0, n).map(function (c) { return c.name; });
  }
  function examplePair() {
    var fams = Object.create(null);
    (sysData().components || []).forEach(function (c) { if (!c || !c.name || /[\/()\s]/.test(c.name)) return; var w = splitName(c.name).split(' '); if (w.length > 1) (fams[w[0]] = fams[w[0]] || []).push(c.name); });
    var top = mostUsed(12);
    var best = Object.keys(fams).filter(function (f) { return fams[f].length >= 2; }).sort(function (a, b) {
      var rank = function (f) { var i = top.findIndex(function (n) { return fams[f].indexOf(n) >= 0; }); return i < 0 ? 99 : i; };
      return rank(a) - rank(b) || fams[b].length - fams[a].length;
    })[0];
    return best ? [fams[best].slice(0, 2).join(' or ') + '?'] : [];
  }
  // Whether a question names one of the system's own components, asked of the data itself. findComponents reads DOCS,
  // which is filled by fetching each component's own page, so a guard built on it answers "no" for any component whose
  // page has not been read yet - and a question about that component was then answered about the whole system
  // (the owner's, 15 December 2026).
  // The token a question names, found by matching its words against the system's own token names rather than by the
  // shape of what was typed: people write bc-space-s as often as --bc-space-s or space/s (the owner's, 15 December 2026).
  function tokenNamed(q) {
    var norm = function (x) { return String(x || '').toLowerCase().replace(/^--/, '').replace(/[^a-z0-9]/g, ''); };
    var hay = norm(q), best = null, bestLen = 0;
    (D.allVars || []).forEach(function (v) {
      [v.var, v.figma].forEach(function (nm) {
        if (!nm) return; var n = norm(nm);
        if (n.length >= 5 && n.length > bestLen && hay.indexOf(n) >= 0) { best = v; bestLen = n.length; }
      });
    });
    return best;
  }
  function namesAComponent(q) {
    var hay = ' ' + String(q).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
    return (D.components || []).some(function (c) {
      if (!c || !c.name) return false;
      var forms = [String(c.name).toLowerCase(), splitName(c.name)];
      return forms.some(function (f) { return f.length >= 3 && hay.indexOf(' ' + f + ' ') >= 0; });
    });
  }
  function compByName(t) {
    if (!D) return null; var k = String(t).toLowerCase();
    return D.components.find(function (c) { return c.name.toLowerCase() === k; }) || null;
  }

  // ---------- understanding the question ----------
  // Typos: a word the system never uses, one letter off (or two swapped) from a word it does, is read as that word, and the answer says so.
  var VOCAB = null;
  var QWORDS = { how: 1, what: 1, which: 1, where: 1, when: 1, who: 1, why: 1, does: 1, should: 1 };
  var COMMON = 'use used unused using help need make token tokens variable variables colour color component components prop props figma code dark light mode modes theme themes brand brands product products version release changed change changes new latest status accessibility accessible contrast keyboard focus decision decisions record recorded design system engine prototype publish control center rebuild setup install difference differences right wrong match matches button modal dialog table toast tooltip input field select dropdown checkbox radio switch toggle tabs card badge chip avatar loader spinner skeleton pagination breadcrumb stepper accordion search upload banner alert icon icons spacing radius shadow font typography size sizes value values default state states hover disabled error success warning primary secondary empty page screen list form react angular vue svelte framework frameworks storybook tailwind wcag engine claude cursor docs documentation guideline guidelines same different spec specs owner owners parity healthy health detach override contribute propose deprecate deprecated bug report breakpoint breakpoints internet';
  function buildVocab() {
    VOCAB = {};
    var add = function (t, n) { String(t || '').toLowerCase().split(/[^a-z]+/).forEach(function (w) { if (w.length >= 3) VOCAB[w] = (VOCAB[w] || 0) + (n || 1); }); };
    add(COMMON, 50);
    add(NUMS_EN.join(' '), 50);   // a number in words is a word: "Three most used tokens" is never read as "there" (15 December 2026)
    Object.keys(DOCS).forEach(function (k) { var d = DOCS[k]; add(splitName(d.name), 5); (d.props || []).forEach(function (p) { add(splitName(p.name || p), 2); }); });
    (sysData().allVars || []).forEach(function (v) { add(String(v.var || v.figma || '').replace(/[-/]/g, ' '), 1); });
    (window.CC_ASK_ANSWERS || []).forEach(function (e) { e.q.forEach(function (v) { add(v, 10); }); });
    Object.keys(SYN).forEach(function (k) { add(k, 10); });
    // Words from the lists of needs and of same words, and the ones the system's own guidance uses, are spelled right
    KNOWN = Object.create(null); var know = function (t) { String(t).toLowerCase().replace(/[a-z]{3,}/g, function (w) { KNOWN[w] = 1; return w; }); };
    (((window.CC_ASK_NEEDS || {}).needs) || []).forEach(function (k) { k.ask.concat(k.names).forEach(know); }); ((window.CC_ASK_SAME || {}).groups || []).forEach(function (g) { g.forEach(know); });
    Object.keys(DOCS).forEach(function (k) { var c = compByName(k); if (c) { var g = guideOf(c); Object.keys(g).forEach(function (p) { [].concat(g[p] || []).forEach(function (x) { know(x && typeof x === 'object' ? x.text || x.rule || '' : x || ''); }); }); } });
  }
  var KNOWN = Object.create(null);
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // Words with a doubled letter, by how they read with it single
  function undouble(w) { return w.replace(/([a-z])\1/g, '$1'); }
  var DOUBLES = Object.create(null); 'abbreviate abbreviation accessible accessibility accordion address amount assessment attach attachment attribute color command comment common commit committed connect correct currency currently different difference dropdown embedded error exceeded follow framework generally immediately install installed message necessary occurred official opposite passed password possible preferred process recommend recommended referred scroll successful support supported suppress tooltip transmitted unnecessary usually written'.split(' ').forEach(function (w) { DOUBLES[undouble(w)] = w; });
  function fixTypos(q) {
    if (!VOCAB) buildVocab();
    var fixed = [];
    var out = q.replace(/[A-Za-z]{3,}/g, function (w) {
      var lw = w.toLowerCase(); if (VOCAB[lw] || KNOWN[lw] || STOP.has(lw) || /^(choose|lose|loose)$/.test(lw) || QWORDS[lw] || /[A-Z].*[A-Z]|[a-z][A-Z]/.test(w)) return w;
      if (lw.length <= 4 && !/^(wich|wht|wat)$/.test(lw)) return w;   // a short real word (tile, cell) is not a typo of a longer one
      var sw = Object.keys(QWORDS).filter(function (x) { return x.length === lw.length && x !== lw && x.split('').sort().join('') === lw.split('').sort().join('') && dist(x, lw) === 1; })[0];
      if (sw) { fixed.push([w, sw]); return sw; }
      if (lw === 'wich' || lw === 'wht' || lw === 'wat') { var to = lw === 'wich' ? 'which' : 'what'; fixed.push([w, to]); return to; }
      var max = 1, best = null;
      Object.keys(VOCAB).forEach(function (v) {
        if (Math.abs(v.length - lw.length) > max) return;
        if (v[0] !== lw[0] && !(v[0] === lw[1] && v[1] === lw[0])) return;
        var dd = dist(lw, v); if (dd > max) return;
        if (v.indexOf(lw) === 0 || lw.indexOf(v) === 0) return;
        var pre = 0; while (pre < lw.length && lw[pre] === v[pre]) pre++;
        var swap = lw.length >= 4 && v.length === lw.length && v.split('').sort().join('') === lw.split('').sort().join('');
        if (!swap && v.length === lw.length && pre >= lw.length - 2) return;
        var missing = v.length === lw.length + 1;
        // Swapped letters at any length, a missing letter from 4 letters, any one-letter slip from 6, two from 8: shorter real words stay as they are.
        if (lw.length <= 3) return;
        if (!((dd === 1 && swap) || (dd === 1 && missing && lw.length >= 4 && v.slice(0, -1) !== lw) || (dd === 1 && lw.length >= 6 && (v.length !== lw.length || lw.length >= 8 || !/(ed|ing|s|ly|er|est)$/.test(lw))) || (dd === 2 && lw.length >= 8))) return;
        if (!best || dd < best.d || (dd === best.d && VOCAB[v] > VOCAB[best.v])) best = { v: v, d: dd };
      });
      if (!best && lw.length >= 6) { var one = undouble(lw); best = Object.keys(DOUBLES).indexOf(one) >= 0 && DOUBLES[one] !== lw ? { v: DOUBLES[one] } : null; }
      if (!best) return w;
      fixed.push([w, best.v]); return best.v;
    });
    return { q: out, fixed: fixed };
  }
  function fold(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function readWords(q) {
    var used = [], out = q;
    TEAM_WORDS.slice().sort(function (a, b) { return b[0].length - a[0].length; }).forEach(function (w) {
      var re = new RegExp('(^|[^\\p{L}])' + fold(w[0]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^\\p{L}])', 'giu');
      var f = fold(out);
      if (re.test(f)) {
        var idx = f.search(re), lead = (f.slice(idx).match(/^[^\p{L}]?/u) || [''])[0].length;
        out = out.slice(0, idx + lead) + w[1] + out.slice(idx + lead + w[0].length);
        used.push(w);
      }
    });
    return { q: out, used: used };
  }
  function pageComp() {
    var m = location.hash.match(/^#c-([^/?]+)/); var n = m && decodeURIComponent(m[1]);
    if (!n) { var h = document.querySelector('.cc-comp-panel.is-open .cc-panel-head :is(h1,h2)'); n = h && h.textContent.trim(); }
    return n && compByName(n) ? compByName(n).name : null;
  }
  function findComponents(q) {
    var lq = ' ' + q.toLowerCase().replace(/[^a-z0-9/ -]/g, ' ').replace(/\s+/g, ' ') + ' ';
    var sq = ' ' + splitName(q).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
    var found = [];
    Object.keys(DOCS).forEach(function (name) {
      var d = DOCS[name], forms = [name.toLowerCase(), splitName(name)].concat(d.aliases || []);
      if (d.tag) forms.push(d.tag.toLowerCase(), splitName(d.tag));
      var best = null;
      forms.forEach(function (f) {
        if (f.length < 4) return;
        if (f.indexOf(' ') < 0 && f === (d.tag || '').toLowerCase() && q.indexOf(d.tag) < 0) return;
        if (/^(value|values|text|label|data)$/.test(f) && q.indexOf(name) < 0) return;   // a plain word, not the component's name
        var at = lq.indexOf(' ' + f + ' '); if (at < 0) at = sq.indexOf(' ' + f + ' ');
        if (at >= 0 && (!best || f.length > best.f.length)) best = { d: d, f: f, at: at, exact: f === name.toLowerCase() || f === splitName(name) };
      });
      // A name that is one everyday word ("Savings"), with nothing written about it, counts only when written as the name is
      // or asked about as a component.
      if (best && /^[A-Z][a-z]+$/.test(name) && q.indexOf(name) < 0 && !d.forWhat && !/\b(component|props?|variants?|figma|code|used|uses?|tokens?|states?)\b/.test(lq)) best = null;
      if (best) found.push(best);
    });
    found.sort(function (a, b) { return b.f.length - a.f.length || (b.exact ? 1 : 0) - (a.exact ? 1 : 0); });
    var kept = [];
    found.forEach(function (x) { if (!kept.some(function (k) { return k.f.indexOf(x.f) >= 0 || k.d === x.d; })) kept.push(x); });
    return kept.sort(function (a, b) { return a.at - b.at; }).map(function (x) { return x.d; });
  }
  // "the button", "the modal": a family word with no exact name picks the family's main member (General, then Primary, then the shortest).
  var GENERIC = { __proto__: null, code: 1, component: 1, figma: 1, token: 1, product: 1, system: 1, design: 1, page: 1, screen: 1, data: 1, value: 1, color: 1, text: 1, state: 1, team: 1, user: 1, change: 1, version: 1, mode: 1, theme: 1, brand: 1, engine: 1, tool: 1, site: 1, doc: 1, old: 1, new: 1, main: 1, shortcut: 1, keyboard: 1 };
  function familyPick(q) {
    var raw = (q.toLowerCase().match(/[a-z]{5,}/g) || []).filter(function (w) { return !GENERIC[w] && !/^(icon|icons|value|label|text|data)$/.test(w); });
    for (var ri = 0; ri < raw.length; ri++) { var own = Object.keys(DOCS).filter(function (n) { return n.indexOf('/') < 0 && splitName(n).split(' ')[0] === raw[ri]; }); if (own.length === 1) return { d: DOCS[own[0]], others: [], word: raw[ri] }; }
    var qt = terms(phrases(q)).filter(function (w) { return !GENERIC[w]; }); if (!qt.length) return null;
    var fams = Object.create(null);
    Object.keys(DOCS).forEach(function (n) {
      if (n.indexOf('/') >= 0) return; var ws = splitName(n).split(' ');
      [stem(ws[0]), ws.length > 1 ? stem(ws[0] + ws[1]) : null].forEach(function (f) { if (f) (fams[f] = fams[f] || []).push(DOCS[n]); });
    });
    var best = null;
    qt.forEach(function (w) { var l = fams[w]; if (l && l.length && (!best || l.length > best.l.length)) best = { w: w, l: l }; });
    if (!best) return null;
    var list2 = best.l, w0 = best.w, by = function (re) { return list2.filter(function (d) { return re.test(d.name); }).sort(function (a, b) { return a.name.length - b.name.length; })[0]; };
    var main = by(new RegExp('^' + w0 + '(General|Primary)?$', 'i')) || by(/General$/) || by(/Primary$/) || list2.slice().sort(function (a, b) { return a.name.length - b.name.length; })[0];
    return { d: main, others: list2.filter(function (d) { return d !== main; }).map(function (d) { return d.name; }), word: w0 };
  }
  function findComponent(q) {
    var all = findComponents(q); if (!all.length) return null;
    return all.slice().sort(function (a, b) { return b.name.length - a.name.length; })[0] && all.reduce(function (m, d) { return d.name.length > m.name.length ? d : m; });
  }
  // How many components say each word, and each one's own counts: worked out once for the system on the page.
  var BAGDF = null, BAGOF = null;
  function bagCounts() {
    if (BAGOF !== DOCS || BAGDF.n !== Object.keys(DOCS).length) { BAGOF = DOCS; BAGDF = { n: Object.keys(DOCS).length, df: Object.create(null) }; Object.values(DOCS).forEach(function (d) { new Set(d.bag).forEach(function (w) { BAGDF.df[w] = (BAGDF.df[w] || 0) + 1; }); }); }
    return BAGDF.df;
  }
  function rankComponents(q) {
    var qt = Array.from(new Set(terms(phrases(q)))); if (!qt.length) return [];
    // "Which modal to upload files": only the modals are asked for, so only they are ranked.
    var askedKind = q.toLowerCase().match(/\b(?:which|what|a|an|the right|best) ([a-z]+)\b(?= (?:do|should|can|to|for|when|that|is|if|lets?|shows?|has|with|goes|works|fits|suits)\b)/), kinds = askedKind ? kindsNamed(askedKind[1]) : [], ofKind = kinds.length ? KINDW[kinds[0]].map(function (k) { return k.name; }) : null;
    if (ofKind && ofKind.length < 2) ofKind = null;
    if (ofKind) { var rest = qt.filter(function (w) { return stem(kinds[0]) !== w && kinds[0] !== w; }); if (rest.length) qt = rest; else ofKind = null; }
    var N = Object.keys(DOCS).length, df = bagCounts();
    return Object.values(DOCS).filter(function (d) { return !ofKind || ofKind.indexOf(d.name) >= 0; }).map(function (d) {
      var tf = d.tf || (d.tf = d.bag.reduce(function (o, w) { o[w] = (o[w] || 0) + 1; return o; }, Object.create(null)));
      var s = 0; qt.forEach(function (w) { if (tf[w]) s += (1 + Math.log(tf[w])) * Math.log(1 + N / df[w]); if (d.nameTerms.indexOf(w) >= 0) s += 2; });
      // Its name may say the job, and so does the line on what it is for: both weigh more than a word met in a long page.
      var forT = terms(sentence1(d.forWhat || '')), len = Math.max(1, d.bag.length / 60);
      s = s / Math.sqrt(Math.max(1, Math.log(1 + len)));
      qt.forEach(function (w) { var rare = Math.log(1 + N / (df[w] || 1)); if (d.nameTerms.indexOf(w) < 0 && w.length >= 5 && d.nameTerms.some(function (n) { return n.indexOf(w) === 0; })) s += 2 + rare; if (forT.indexOf(w) >= 0) s += rare * 0.8; });
      var root = qt.indexOf(d.nameTerms[0]) >= 0;
      if (d.name.indexOf('/') >= 0) s *= 0.6;   // a piece of a component is rarely the one to pick
      if (root) s += 1.5;
      if (root && /General$/.test(d.name)) s += 1.5; else if (root && /Primary$/.test(d.name)) s += 0.75;
      // Words its own "not for" lines hold count against it: "do not use as the main action" is no match for the main action.
      // A two-word phrase from the question in what it is for counts for it; in a "do not" line, against it.
      if (d.bullets && qt.length >= 2) {
        var lines = [d.forWhat || ''].concat(d.bullets('When to use it'), d.bullets('When not to use it'), d.bullets('Mistakes made with it'));
        var pairs = []; for (var k = 0; k + 1 < qt.length; k++) if (d.nameTerms.indexOf(qt[k]) < 0 && d.nameTerms.indexOf(qt[k + 1]) < 0) pairs.push(qt[k] + ' ' + qt[k + 1]);
        lines.forEach(function (ln) { var tl = ' ' + terms(ln).join(' ') + ' ', neg = /\b(not|never|avoid|don'?t|instead)\b/i.test(ln);
          pairs.forEach(function (pq) { if (tl.indexOf(' ' + pq + ' ') >= 0) s += neg ? -6 : 4; }); });
      }
      return { d: d, s: s };
    }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; });
  }
  function phrases(q) { return q.replace(/\b(set|row|series|group) of slides\b|\bslide ?shows?\b|\bslides\b|\bswip(e|es|ing|able)\b/gi, ' carousel ').replace(/\b(expands?|opens?) and (collapses?|closes?)\b|\bcollapsible\b|\bexpandable\b/gi, ' accordion expand collapse ').replace(/\b(small |tiny |unread )?(number|count|dot) (over|on|next to|on top of) (an |the |a )?(icon|button|tab|menu)\b|\bunread (count|messages)\b/gi, ' badge notification count ').replace(/\b(when|while) hovering\b|\bon mouse ?over\b/gi, ' tooltip supplemental help ').replace(/\b(finger|thumb)prints?\b|\bface( id| recognition| scan)?\b(?=.*\b(log|sign|auth|unlock))/gi, ' biometric authentication ').replace(/\bpromot(e|es|ing)\b|\badvert(s|ise|ises|ising)?\b/gi, ' advertising promotional ').replace(/\b(money|prices?|sums? of money)\b/gi, ' amount ').replace(/\byes or no\b|\bon or off\b/gi, ' switch setting on off ').replace(/\b(something|anything|it|things?) (went|goes|has gone|is going|gone) wrong\b|\bcrash(ed|es)?\b|\bcould ?n[o']?t (be )?load(ed)?\b/gi, ' error state failure ').replace(/\b(one )?(below|under|above|on top of|after) (the other|each other|one another|another)\b|\bstacked\b|\btop to bottom\b|\bup and down\b/gi, ' vertical ').replace(/\bleft to right\b|\bin a row\b/gi, ' horizontal ').replace(/\b(long|longer|big) (comment|answer|note|message|description|paragraph)s?\b|\b(a |several |many )(few )?(paragraphs?|lines of text)\b/gi, ' text area multi line ').replace(/\btyp(e|ing) (in )?(a|an|the|some|their|your)\b/gi, ' enter ').replace(/\bwarn(ing)?( (the |a )?(users?|people|person|someone|them))? before (delet\w*|remov\w*|destroy\w*|deletion)( (a|an|the|some|this) \w+)?/gi, ' confirm before deleting ').replace(/\b((tell|warn|inform|notify) (the |a |my |our )?(users?|people|persons?|someone|somebody|them|customers?)|let (the |a |my |our )?(users?|people|persons?|someone|somebody|them|customers?) know)( that| something)?\b/gi, ' message after action ').replace(/\bnext to (each other|one another)\b/gi, ' side by side ').replace(/\b(finds?|found|returns?|returned|matches) nothing\b|\bnothing (is |was )?(found|matches)\b|\bno matches\b/gi, ' no results ').replace(/\bturn(ing)? (\w+ ){0,3}(on|off)\b/gi, ' switch setting on off ').replace(/\b(wait(ing)?|waits) (for|on) (the |some |more )?(data|content|results?|a response|something)\b|\bwhile (the |some )?(data|content|page) (loads?|is loading)\b/gi, ' loading ').replace(/\battach\w*\b( an?| the| their| your)?( documents?| files?| photos?| images?)?/gi, ' upload file ').replace(/\b(changes?|work|edits?|it) (was|were|is|are|got|has been|have been) saved\b/gi, ' confirm action taken message ').replace(/\bask (the |a )?(user|person|people|someone|them)( first)? before\b/gi, ' confirm before ').replace(/\bshar(e|ing) (a |the )?links?\b/gi, ' share-link share link ').replace(/\bpop-?ups?\b/gi, ' pop up ').replace(/\bwalk-?throughs?\b|\bguided tours?\b|\bcoach ?marks?\b|\bproduct tours?\b/gi, ' tour onboarding ').replace(/\b(main |primary )?call[- ]to[- ]action\b/gi, 'main action').replace(/\bbrand[- ]new\b/gi, 'new').replace(/\b(yes\/no|on\/off|true\/false|enable\/disable)\b/gi, ' switch toggle ').replace(/\b(list|lists|table|rows|show|showing|display|displaying|many|of) records\b/gi, ' $1 record table ').replace(/\blisting\b|\blist of\b/gi, ' table records ').replace(/\b(delete|deleting|remove|removing)\b/gi, ' deletion destructive ').replace(/\bno (results?|data|items?)\b/gi, ' empty state no data ').replace(/\b(fails?|failed) to load\b|\berror page\b/gi, ' error state failure ').replace(/\b(short|brief|quick|small) (\w+ )?message\b|\b(was|were|got|been) (copied|saved|sent|added)\b|\bmessage after\b/gi, ' toast transient feedback ').replace(/\blong text\b|\bmulti-?line\b/gi, ' text area multi line ').replace(/\bon hover\b|\bhint\b/gi, ' tooltip supplemental help ').replace(/\b(change|changes|touch|touches|edit|edits|modify|modifies|write to|writes to) (my|our|your) (code|files?|project|repo)\b/gi, ' what it may change $3 ').replace(/\bone[- ]time (code|password|pin)\b|\bverification code\b|\bsms code\b/gi, ' input otp ').replace(/\bagainst figma\b|\bmatch(es)? figma\b|\bcompared? (with|to) figma\b/gi, ' parity figma code '); }
  var has = function (q, re) { return re.test(q.toLowerCase()); };

  // ---------- answers ----------
  var INTENT = /\bbuilt[- ]in\b|\bdismiss|\bclos[ae]ble\b|\bresizable\b|\bclearable\b|\bsortable\b|\bhow (do i |to )?write\b|\bshow me how\b|\baria\b|\bscreen readers?\b|\bprops?\b|\btakes?\b|\boptions?\b|\bimport\b|\bcode\b|\bmistake|\bavoid\b|\bfigma\b|\bdiffer|\bmatch\b|\baccessib|\ba11y\b|\bkeyboard\b|\bchanged?\b|\bhistory\b|\bmade of\b|\bcompos|\bwhen\b|\bwhat is it\b|\bwrite it\b|\bexample\b/;
  // Words of the engine's tooling: running it, setting it up, CI, security. A question with them is about the engine, not the system's data.
  var TOOLISH = /\b(cli|command line|terminal|flags?|ci|pipeline|runners?|firewall|hosts?|proxy|telemetry|analytics|install\w*|instal|windows|admin|hooks?|gates?|merge requests?|pull requests?|prs?|sarif|chrome|nightly|cron|webhook|chat|slack|teams|soc ?2|iso|certified|compliance|sign(ed)? off|lessons?|code connect|dsds|figma-cli|offline|network|secrets?|tokens? (are|is) sent|api key|rate limit|read-only|--[a-z][a-z-]+|init|scan|audit|rebuild|quick build|watch|report it|flagged|false positive|deprecat\w+|agents?|claude code|cursor|codex|mcp|study|haiku|opus|sonnet|cost)\b/;
  // A guess (a component picked by its job, or nothing found) gives way to the docs when they clearly answer the question.
  // Points that are whole sentences read as paragraphs, not bullets. Short items (props, names, values) stay a list.
  function prose(html) {
    return html.replace(/<ul class="cc-ask-key">([\s\S]*?)<\/ul>/g, function (all, inner) {
      var items = inner.match(/<li>[\s\S]*?<\/li>/g) || [];
      if (!items.length || items.join('').length !== inner.length) return all;
      var texts = items.map(function (li) { return li.slice(4, -5); });
      var sentence = function (t) { var plain = t.replace(/<[^>]+>/g, '').trim(); return plain.length >= 40 && /[.!?…)]$/.test(plain); };
      return texts.every(sentence) ? texts.map(function (t) { return '<p class="cc-ask-key">' + t + '</p>'; }).join('') : all;
    });
  }
  // Every answer keeps one shape (the owner's, 15 December 2026): a short plain title, then a few lines, and the docs for
  // the rest. A title past 25 words keeps its first sentence; the others follow it as a line. Three lines at most, and a
  // list of at most six (four when its items are sentences), the rest counted.
  function shape(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    var wordsOf = function (el) { return el.textContent.trim().split(/\s+/).filter(Boolean).length; };
    var lead = d.querySelector(':scope > .cc-ask-lead');
    if (lead && wordsOf(lead) > 25) {
      var parts = lead.innerHTML.split(/(?<=[^\s.!?][.!?])\s+(?=[A-ZÀ-Ý<])/);
      if (parts.length > 1) { lead.innerHTML = parts[0]; var rest = document.createElement('p'); rest.className = 'cc-ask-key'; rest.innerHTML = parts.slice(1).join(' '); lead.parentNode.insertBefore(rest, lead.nextSibling); }
    }
    // A title still too long loses its asides in brackets, then stops at its first colon or semicolon.
    if (lead && wordsOf(lead) > 25) {
      lead.innerHTML = lead.innerHTML.replace(/\s*\([^()]*\)/g, '');
      if (wordsOf(lead) > 25) {
        var cut = -1, stop = /[:;](?=\s|$)| — /g, at; while (cut < 0 && (at = stop.exec(lead.innerHTML))) if (lead.innerHTML.slice(0, at.index).replace(/<[^>]+>/g, '').trim().split(/\s+/).length >= 6) cut = at.index;   // never "It was decided."
        if (cut > 0) lead.innerHTML = lead.innerHTML.slice(0, cut).replace(/[,\s]+$/, '') + '.';
      }
    }
    // A line of a list says one thing: its first sentence, and never the same as a line above it.
    var seen = {}, norm = function (t) { return t.replace(/\s+/g, ' ').trim().toLowerCase(); };
    Array.prototype.forEach.call(d.querySelectorAll(':scope > p, :scope > div.cc-ask-key'), function (el) { seen[norm(el.textContent)] = 1; });
    Array.prototype.forEach.call(d.querySelectorAll(':scope > ul > li'), function (li) {
      if (li.closest('.cc-ask-asks')) return;
      if (seen[norm(li.textContent)]) { li.remove(); return; } seen[norm(li.textContent)] = 1;
      if (wordsOf(li) > 25 && !li.querySelector('ul')) {
        var m = li.innerHTML.match(/^[\s\S]*?[^\s.!?][.!?](?=\s+[A-ZÀ-Ý<])/);
        if (m && m[0].replace(/<[^>]+>/g, '').split(/\s+/).length >= 4) li.innerHTML = m[0];
      }
    });
    // After the title, three blocks of text at most (a line, a list, a quote); headings go with what they head.
    // Buttons, requests to copy, the docs link and follow-ups stay.
    var TEXT = function (el) { return /^(P|UL|OL|H4|BLOCKQUOTE)$/.test(el.tagName) || el.tagName === 'DIV' && el.classList.contains('cc-ask-key') && !el.classList.contains('cc-ask-srcrow'); };
    var kept = 0, dropRest = false;
    Array.prototype.slice.call(d.children).forEach(function (el) {
      if (el === lead || !TEXT(el) || el.classList.contains('cc-ask-asks')) return;
      if (el.classList.contains('cc-ask-more')) { if (dropRest) el.remove(); return; }
      if (el.tagName === 'H4') { if (kept >= 3) el.remove(); return; }
      if (kept >= 3) { dropRest = true; el.remove(); return; }
      kept++;
    });
    // What it is for follows its opening line on its own: a heading between the two only splits them
    var h1 = d.querySelector(':scope > h4'); if (h1 && /^(Use it for|Usa-o para)$/.test(h1.textContent.trim()) && h1.previousElementSibling && !/cc-ask-lead/.test(h1.previousElementSibling.className)) h1.remove();
    Array.prototype.forEach.call(d.querySelectorAll(':scope > h4'), function (h) { var n = h.nextElementSibling; if (!n || n.tagName === 'H4' || !TEXT(n)) h.remove(); });
    Array.prototype.forEach.call(d.querySelectorAll(':scope > ul'), function (ul) {
      if (ul.classList.contains('cc-ask-asks') || ul.classList.contains('cc-ask-data')) return;   // data and charts are never cut
      var li = Array.prototype.slice.call(ul.children).filter(function (x) { return x.tagName === 'LI'; });
      // Only a list of sentences is cut. A list of names, values or counts is shown whole (the owner's, 15 December 2026).
      if (!li.some(function (x) { return wordsOf(x) >= 8; })) return;
      var max = 4;
      if (li.length > max + 1) { li.slice(max).forEach(function (x) { x.remove(); }); var more = document.createElement('li'); more.className = 'cc-ask-count'; more.textContent = (LANG === 'pt' ? 'e mais ' : 'and ') + (li.length - max) + (LANG === 'pt' ? '' : ' more'); ul.appendChild(more); }
    });
    // Lines of plain text one after another read as one paragraph, never as a list without its marks (the owner's,
    // 15 December 2026).
    Array.prototype.slice.call(d.querySelectorAll(':scope > p.cc-ask-key')).forEach(function (el) {
      var prev = el.previousElementSibling;
      if (prev && prev.tagName === 'P' && prev.classList.contains('cc-ask-key') && !prev.classList.contains('cc-ask-lead')) { prev.innerHTML = prev.innerHTML.replace(/\s*$/, ' ') + el.innerHTML; el.remove(); }
    });
    return d.innerHTML;
  }
  // The explanation under the title: three sentences at most, about 50 words (the owner's rule, 15 December 2026).
  // Only running text is trimmed: a line that lists names or values (three or more code names or pills) stays whole.
  function capText(html, q) {
    var want = q ? terms(phrases(String(q))).filter(function (w) { return w.length >= 4 && !/^(what|does|mean|page|show|this|that|about|with|from|have|your)$/.test(w); }) : [];
    var d = document.createElement('div'); d.innerHTML = html;
    Array.prototype.forEach.call(d.querySelectorAll(':scope > p'), function (p) {
      if (/cc-ask-(lead|sub|example|note)/.test(p.className)) return;
      if (p.querySelectorAll('code, .cc-ask-pill, [data-ask-go]').length >= 3) return;
      var parts = p.innerHTML.split(/(?<=[^\s.!?][.!?])\s+(?=[A-ZÀ-Ý<“"])/);
      if (parts.length <= 1) return;
      // The sentences that answer the question's own words come first, then the opening ones; shown in their order.
      var plain = function (t) { return t.replace(/<[^>]+>/g, '').toLowerCase(); };
      var order = parts.map(function (t, i) { return i; }), score = function (i) { return want.filter(function (w) { return plain(parts[i]).indexOf(w) >= 0 || plain(parts[i]).indexOf(w.slice(0, 5)) >= 0; }).length; }, hit = order.filter(function (i) { return score(i) > 0; }).sort(function (a, b) { return score(b) - score(a) || a - b; });
      if (hit.length && hit.length < parts.length) order = hit.concat(order.filter(function (i) { return hit.indexOf(i) < 0; }));
      var keep = [], words = 0;
      for (var k = 0; k < order.length && keep.length < 3; k++) {
        var w = plain(parts[order[k]]).trim().split(/\s+/).length;
        if (keep.length && words + w > 50) break;
        keep.push(order[k]); words += w;
      }
      if (keep.length < parts.length) p.innerHTML = keep.sort(function (a, b) { return a - b; }).map(function (i) { return parts[i]; }).join(' ');
    });
    return d.innerHTML;
  }
  // A ranking drawn as bars: each row's words keep the number; the bar's length is against the top row, or a fixed whole
  function chartUl(rows, max) {
    var top = max || Math.max.apply(null, rows.map(function (r) { return r.n; })) || 1;
    return '<ul class="cc-ask-key cc-ask-data cc-ask-chart">' + rows.map(function (r) { var w = Math.max(2, Math.round(r.n / (r.max || top) * 100));
      return '<li><span class="cc-ask-chart-t"><span>' + r.h + '</span><span class="cc-count">' + (r.c != null ? r.c : r.n) + '</span></span><span class="cc-health-bar cc-ask-bar" aria-hidden="true"><span style="width:' + w + '%"></span></span></li>'; }).join('') + '</ul>';
  }
  // Every answer read from the system's data says when that data was read: the latest check it comes from
  function stampWhen(html) {
    var of = (String(html || '').match(/cc-ask-rule[^>]* data-of="([^"]*)"/) || [])[1];
    if (of) return html + '<p class="cc-ask-when">' + (LANG === 'pt' ? 'Das orientações de ' + of + (/cc-ask-rule[^>]*><p lang="en"/.test(html) ? ', em inglês' : '') : 'From the guidance of ' + of) + '.</p>';
    if (!html || /cc-ask-when|cc-ask-none|cc-ask-example|cc-ask-rule|cc-ask-follow|Read more in the docs|Lê mais na documentação/.test(html)) return html;
    var d = document.createElement('div'); d.innerHTML = html; var tx = d.textContent || '';
    if (LANG === 'pt') {
      var whose = []; Array.prototype.slice.call(d.querySelectorAll('p:not(.cc-ask-lead), li, dd')).slice(0, 8).forEach(function (x) {
        var t = x.textContent.replace(/\s+/g, ' ').trim(); if (t.length < 25 || !inEnglish(t)) return; var n = writerOf(t.slice(0, 60)); if (n && whose.indexOf(n) < 0) whose.push(n);
      });
      if (whose.length) return html + '<p class="cc-ask-when">Das orientações ' + (whose.length === 1 ? 'de ' + esc(whose[0]) : 'da equipa') + ', em inglês.</p>';
    }
    if (!/\d|<code|cc-name|cc-count/.test(html)) return html;
    var a11yAt = ''; (D.components || []).forEach(function (k) { var t = ((k.a11y || {}).checked || {}).at; if (t && t > a11yAt) a11yAt = t; });
    var at = /\b(accessib\w*|contrast|keyboard|wcag|screen reader|focus|acessib\w*|contraste)\b/i.test(tx) && a11yAt ? a11yAt
      : /\b(differen\w*|diferen\w*|parity|paridade|match(es)? figma)\b/i.test(tx) && (D.differences || {}).at ? D.differences.at : D.builtAt;
    var dt = at ? new Date(at) : null; if (!dt || isNaN(dt)) return html;
    var PTw = LANG === 'pt';
    return html + '<p class="cc-ask-when">' + (PTw ? 'Última verificação: ' : 'Latest check: ') + esc(whenOf(at)) + '.</p>';
  }
  // Nothing typed is not a question: no answer at all, never "I don’t know this one" over an empty field.
  // An answer that never mentions what was asked is a wrong one said with confidence: "which component shows a code field" got a
  // passage on several steps. So where the answer was picked by likeness (a passage of the docs, a component for a job), the
  // question's own words are looked for in it, in any form and through the same ways of saying a thing, and when nearly
  // none is there Ask says it does not know. A fact read from the data, or a written answer, was matched to its question
  // already, and is not checked again.
  var ASKWORD = /^(which|component|use|have|give|exist|many|list|explain|happen|someone|someth|anyone|anyth|nobody|user|system|design|need|like|other|inside|does|when|long|much|first|kind|type|option|prop|value|current|there|thing|engine|we|our|field|tell|know|see|now|today|here|good|best|right|work|free|cost)$/;
  function aboutIt(q, html) {
    var d = document.createElement('div'); d.innerHTML = html; Array.prototype.forEach.call(d.querySelectorAll('.cc-ask-handoff,.cc-ask-from,.cc-ask-sub'), function (x) { x.remove(); });
    Array.prototype.forEach.call(d.querySelectorAll('p,li,dt,dd,a,div,code,h4'), function (x) { x.appendChild(document.createTextNode(' ')); });
    var text = d.textContent, flat = splitName(text), has2 = {}; terms(flat + ' ' + text).forEach(function (w) { has2[stemW(w)] = 1; });
    var sysW = terms(SYS || ''), asked = function (s) { return Array.from(new Set(terms(splitName(s)))).filter(function (w) { return w.length > 2 && !ASKWORD.test(w) && !GENERIC[w] && sysW.indexOf(w) < 0; }); };
    var cov = function (ws) { return ws.length ? ws.filter(function (w) { return has2[stemW(w)] || flat.indexOf(w.slice(0, 5)) >= 0; }).length / ws.length : 1; };
    return Math.max(cov(asked(q)), cov(asked(phrases(q)))) >= (ctx.guess === 'docs' ? 0.6 : 0.34);
  }
  // ---------- what kind of question it is ----------
  // Whatever the words, most questions about a system are one of a few dozen (ways-to-ask.json): what a component is made
  // of, who uses it, what changed. Each kind has one plain form Ask answers from the data, and many ways people say it. A
  // question the rules are unsure of is compared with all of them, its names set aside, and read as the nearest kind when it is
  // near enough. No model and no request: words, the rare ones weighing most, compared in the page.
  // Portuguese is compared with Portuguese: word by word into English loses the sentence. Only what a component or a prop goes by
  // is said in the names' own words.
  var WAYS = null, PTNAME = { botao: 'button', botoes: 'button', etiqueta: 'tag', etiquetas: 'tag', cartao: 'card', cartoes: 'card', radio: 'radio', calendario: 'calendar', mapa: 'map', grafico: 'chart', interruptor: 'switch', separador: 'tab', separadores: 'tab', pesquisa: 'search', tabela: 'table', carrossel: 'carousel', acordeao: 'accordion', rodape: 'footer', menu: 'menu', lista: 'list', ligacao: 'link', campo: 'input', montante: 'amount', palavrapasse: 'password', passe: 'password', primario: 'primary', primaria: 'primary', secundario: 'secondary', secundaria: 'secondary', terciario: 'tertiary', quaternario: 'quaternary', quinario: 'quinary', senario: 'senary', negativo: 'negative', negativa: 'negative', positivo: 'positive', positiva: 'positive', horizontal: 'horizontal', vertical: 'vertical', circular: 'pie', barras: 'bar', barra: 'bar', colunas: 'column', notificacao: 'notification', notificacoes: 'notification', documento: 'document', assinatura: 'signature', avatar: 'avatar', cabecalho: 'header', divisor: 'divider', vazio: 'empty', erro: 'error', estado: 'state', sessao: 'session', expirada: 'expired', visita: 'tour', dica: 'tooltip', caixa: 'checkbox', grupo: 'group', carregador: 'loader', progresso: 'progress', selecao: 'select', multipla: 'multi', codigo: 'code', moeda: 'currency', moedas: 'currency', hora: 'time', linha: 'line', linhas: 'line', flutuante: 'floating', passos: 'stepper', arvore: 'tree', migalhas: 'breadcrumb', tamanho: 'size', tamanhos: 'size', orientacao: 'orientation', orientacoes: 'orientation', posicao: 'position', variante: 'variant', variantes: 'variant', tipo: 'type', tipos: 'type', cor: 'color', cores: 'color', icone: 'icon', legenda: 'legend', titulo: 'title', descricao: 'description', estados: 'status', desativar: 'disabled', desativado: 'disabled', largura: 'width', altura: 'height', alinhamento: 'alignment' };
  function plainPT(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function wayWords(t) {
    if (LANG === 'pt') { var p = plainPT(t).toLowerCase().replace(/\b(ao|aos|a|as|o|os|do|da|dos|das|no|na|nos|nas|de|um|uma|e|que|se|eu|meu|minha|nosso|nossa|me|lhe|pelo|pela)\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(function (x) { return /^(xcomp|ycomp|pprop)$/.test(x) ? x : x.length > 5 ? x.slice(0, 6) : x; }); return p.concat(p.slice(1).map(function (x, i) { return p[i] + ' ' + x; })); }
    var w = String(t).toLowerCase().replace(/[’']/g, "'").replace(/\b(do|does|did|is|are|can|should|would|could|was|were|has|have)n't\b/g, '$1 not').replace(/\bcan ?not\b|\bcan't\b/g, 'can not').replace(/\bnever\b/g, 'not never').replace(/\bcolou?rs?\b/g, 'color').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (x) { return x && !/^(a|an|the|of|to|please|me|our|this|that|it|its|s|just|really|so|and|we|you|i|my|there)$/.test(x); })
      .map(function (x) { return /^(xcomp|ycomp|pprop)$/.test(x) ? x : stemW(x); });
    return w.concat(w.slice(1).map(function (x, i) { return w[i] + ' ' + x; }));
  }
  function waysReady() {
    if (WAYS && WAYS.lang === LANG) return WAYS;
    var kinds = (window.CC_ASK_WAYS || {}).kinds || [], rows = [], df = Object.create(null), mark = function (t) { return t.replace(/\bX\b/g, 'xcomp').replace(/\bY\b/g, 'ycomp').replace(/\bP\b/g, 'pprop'); };
    kinds.forEach(function (k) { (LANG === 'pt' ? k.pt || [] : [k.to].concat(k.ask)).forEach(function (t) { var w = Array.from(new Set(wayWords(mark(t)))); rows.push({ k: k, w: w, two: /\bY\b/.test(k.to), one: /\bX\b/.test(k.to), prop: /\bP\b/.test(k.to) }); w.forEach(function (x) { df[x] = (df[x] || 0) + 1; }); }); });
    var weigh = function (x) { return (x.indexOf(' ') > 0 ? 0.6 : 1) * Math.log(1 + rows.length / (df[x] || 0.5)); };
    rows.forEach(function (r) { r.n = Math.sqrt(r.w.reduce(function (s, x) { var v = weigh(x); return s + v * v; }, 0)); r.has = Object.create(null); r.w.forEach(function (x) { r.has[x] = 1; }); });
    return (WAYS = { lang: LANG, rows: rows, weigh: weigh, df: df });
  }
  // The components a question means, said as they are written or in plain words: "the general loader", "radio button", "the
  // session expired popup". A name's rare words weigh most; one everyday word of it is not enough.
  var NAMES = null, NAMESOF = null;
  var ALIAS = { popup: 'modal', popin: 'modal', dialog: 'modal', dialogue: 'modal', toggle: 'switch', spinner: 'loader', nav: 'navigation', textarea: 'area', dropdown: 'drop', btn: 'button', breadcrumbs: 'breadcrumb', datepicker: 'calendar', chips: 'chip', stepper: 'stepper' };
  var EVERYDAY = /^(list|item|valu|value|line|text|bas|base|step|content|container|section|action|main|header|screen|product|icon|imag|image|statu|state|general|open|clos|closed|cell|row|titl|title|note|amount|user|location|transfer|operation|sav|save|design|variable|system|detail|day|month|year|group|error|card|proof|link|full|view|down|inline|movement|review|term|success|payment|anchor|menu|move|more|load|add|import|file|chart|bar|mobile|desktop|primary|secondary|consult|column|select|float|media|edit|complex|simple|currency|account|bank|password|point|search|filter|page|panel|brand|logo|library|structure|documentation|example|wrapper|date|time|picker|range|empty|video|input|show|send|upload|tour|expir|session|authentic|area|home|chat|message|offer|security|score|ring|token)$/;
  function compNames() {
    if (NAMESOF === D && NAMES) return NAMES;
    var df = Object.create(null), list = (D.components || []).map(function (c) { var w = splitName(String(c.name)).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stemW); w = Array.from(new Set(w)); w.forEach(function (x) { df[x] = (df[x] || 0) + 1; }); return { c: c, w: w }; });
    var used = Object.create(null); (D.components || []).forEach(function (c) { (c.uses || []).forEach(function (u) { used[u] = (used[u] || 0) + 1; }); });
    var light = /^(general|primary|open|clos|closed)$/;
    list.forEach(function (n) { n.v = n.w.map(function (x) { return light.test(x) ? 0.25 : Math.log(1 + list.length / df[x]); }); n.all = n.v.reduce(function (a, b) { return a + b; }, 0); n.prior = (/\//.test(n.c.name) ? 0.8 : 1) * (/^[A-Z]/.test(n.c.name) ? 0.85 : 1) * (1 + Math.min(used[n.c.name] || 0, 20) / 400) * ((n.c.intentLayer || {}).purpose ? 1.25 : 1); });
    NAMESOF = D; return (NAMES = list);
  }
  function linkComps(toks) {
    var st = toks.map(function (x) { return stemW(ALIAS[x] || x); }), out = [];
    for (var round = 0; round < 2; round++) {
      var best = null;
      compNames().forEach(function (n) {
        var at = [], got = 0;
        n.w.forEach(function (x, i) { var p = st.indexOf(x); if (p >= 0) { at.push(p); got += n.v[i]; } }); if (!at.length) return;
        var from = Math.min.apply(null, at), to = Math.max.apply(null, at); if (to - from > at.length) return;
        var said = at.map(function (p) { return st[p]; }), whole = at.length === n.w.length;
        if (said.every(function (x) { return EVERYDAY.test(x); }) && !(whole && at.length > 1)) return;
        var s = got * (0.35 + 0.65 * got / n.all) * n.prior; if (!best || s > best.s) best = { c: n.c, at: at, s: s, cov: got / n.all, whole: whole };
      });
      if (!best) break;
      out.push(best); best.at.forEach(function (p) { st[p] = out.length === 1 ? '\u0001x' : '\u0001y'; });
    }
    return out;
  }
  // The kind a question is, as its plain form with the names it says put back; null when nothing is near.
  function readAs(q, about) {
    var W = waysReady(); if (!W.rows.length) return null;
    if (LANG === 'pt') q = plainPT(ctx.asked || q).replace(/palavra-passe/gi, 'palavrapasse').replace(/[a-z]+/gi, function (w) { return PTNAME[w.toLowerCase()] || w; });
    var toks = splitName(String(q).replace(/[’']/g, "'").replace(/\bwhats\b/gi, 'what is').replace(/\b(does|do|is|can|should|are)n't\b/gi, '$1 not').replace(/\bdont\b/gi, 'do not').replace(/\bdrop ?downs?\b/gi, 'drop down').replace(/\bpop ?overs?\b/gi, 'pop over').replace(/\b(pop|check) (up|box)(es|s)?\b/gi, '$1$2')).toLowerCase().replace(/[^a-z0-9']+/g, ' ').replace(/'s\b/g, '').replace(/'/g, '').trim().split(' ').filter(Boolean);
    var linked = linkComps(toks), best = null, tops = [], exactly = findComponents(q).filter(function (d) { return /[a-z][A-Z]/.test(d.name) && String(q).indexOf(d.name) >= 0; });
    if (exactly.length === 1 && linked[0] && linked[0].c.name !== exactly[0].name) { var ec = compByName(exactly[0].name), ew = splitName(exactly[0].name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '), eat = toks.map(function (w, i) { return ew.indexOf(w) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; }); if (ec && eat.length) linked = [{ c: ec, at: eat, s: 9, cov: 1, whole: true }]; }
    // Read as being about one component the words describe but do not name: the words of it that are said stand for it
    if (about) { var aw = splitName(about.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stemW), SW = sameWords(), agroups = Object.create(null); aw.forEach(function (w) { (SW.of[w] || []).forEach(function (g) { agroups[g] = 1; }); }); var ats = toks.map(function (w, i) { var s = stemW(w); return aw.indexOf(s) >= 0 || (SW.of[s] || []).some(function (g) { return agroups[g]; }) ? i : -1; }).filter(function (i) { return i >= 0; }); if (!ats.length) { toks = toks.concat('x'); ats = [toks.length - 1]; } linked = [{ c: about, at: ats, s: 9, cov: 1, whole: true }]; }
    [linked.slice(0, 1), linked.slice(0, 2)].forEach(function (use, turn) {
      if (turn && use.length < 2) return;
      if (turn && Math.min.apply(null, use[1].at) < Math.min.apply(null, use[0].at)) use = [use[1], use[0]];
      var t = toks.map(function (w, i) { for (var u = 0; u < use.length; u++) { if (use[u].at.indexOf(i) >= 0) return i === Math.min.apply(null, use[u].at) ? (u ? 'ycomp' : 'xcomp') : ''; } return w; }).filter(Boolean).join(' ');
      var named = use.map(function (x) { return x.c; }); named.whole = use.every(function (x) { return x.whole; }); var r = kindOf(' ' + t + ' ', named, W, q); if (r) tops = tops.concat(r.tops); if (r && (!best || r.s > best.s)) best = r;
    });
    if (best) best.tops = tops.sort(function (a, b) { return b.s - a.s; });
    return best;
  }
  function kindOf(t, cs, W, q) {
    var prop = null, said = '', low = function (n) { return splitName(n).replace(/[^a-z0-9]+/g, ' ').trim(); };
    // The prop it says, by its whole name, by the word its name ends in ("size" is buttonSize) or by the rest of its name
    if (cs.length === 1) {
      var ps = ((cs[0].api || {}).props || []).slice().sort(function (a, b) { return b.name.length - a.name.length; }), own = low(cs[0].name).split(' ');
      [0, 1, 2].some(function (turn) { return ps.some(function (p) { var s = low(p.name), sw = s.split(' '), f = turn === 0 ? s : sw.length < 2 ? '' : turn === 1 ? sw.slice(-1)[0] === s ? '' : sw.filter(function (w) { return own.indexOf(w) < 0 && own.map(stemW).indexOf(stemW(w)) < 0; }).join(' ') : sw.slice(-1)[0];
        if (f.length < 3 || (/^(text|name|type|value|state|content|label|list|item|items|data|icon|show|id)$/.test(f) && f !== s)) return false; var m = new RegExp(' ' + reEsc(f) + '(s|es)? ').exec(t); if (!m) return false; prop = p.name; said = m[0].trim(); return true; }); });
      if (prop) t = t.replace(new RegExp(' ' + reEsc(said) + ' '), ' pprop ');
    }
    var ws = Array.from(new Set(wayWords(t))), n = Math.sqrt(ws.reduce(function (s, x) { var v = W.weigh(x); return s + v * v; }, 0)), by = [];
    if (!n) return null;
    W.rows.forEach(function (r) {
      if (r.k.id === 'hasprop' && /^\s*(how many|how much|what|which|who|when|quantos|quantas|qual|quais|que|quem|quando)\b/i.test(q)) return;   // a yes is no answer to these
      if (r.k.engine && !cs.length && !ENGINEISH.test(String(q).toLowerCase()) && !/\b(it|you|tool|thing|audit|checks?|code|data|motor|auditoria|codigo|figma|dados|ia)\b/i.test(q)) return;
      if (r.two !== (cs.length === 2) || (r.one && !cs.length) || (!r.one && cs.length) || (r.prop && !prop)) return;
      var dot = 0; ws.forEach(function (x) { if (r.has[x]) { var v = W.weigh(x); dot += v * v; } });
      var s = dot / (n * r.n), b = by.filter(function (y) { return y.k === r.k; })[0]; if (b) b.all.push(s); else by.push({ k: r.k, all: [s] });
    });
    by.forEach(function (b) { b.all.sort(function (x, y) { return y - x; }); b.s = b.all[0] * 0.75 + ((b.all[0] + (b.all[1] || 0) + (b.all[2] || 0)) / 3) * 0.25; });
    by.sort(function (a, b) { return b.s - a.s; }); if (!by.length) return null;
    var b0 = by[0], put = function (x) { return x.replace(/\bX\b/g, cs[0] ? cs[0].name : '').replace(/\bY\b/g, cs[1] ? cs[1].name : '').replace(/\bP\b/g, prop || ''); };
    return { id: b0.k.id, q: b0.k.id === 'contains' && !cs.whole ? 'what is ' + cs[0].name + ' made of?' : put(b0.k.to), c: cs[0] || null, s: b0.s, next: by[1] ? by[1].s : 0, nextId: by[1] ? by[1].k.id : '',
      tops: by.slice(0, 5).map(function (b) { return { id: b.k.id, s: b.s, say: put(LANG === 'pt' ? (b.k.pt || [])[0] || '' : b.k.to) }; }) };
  }
  // A token asked for by its path, its variable or in plain words ("our green for success", "how round are the cards"), with the
  // value it has in every mode. Said once and whole: which mode was meant is then on the screen.
  var TROLE = [[/\b(success|green|positive)\b/g, 'positive'], [/\b(errors?|red|danger|negative)\b/g, 'negative'], [/\b(warnings?|yellow|alerts?)\b/g, 'alert'], [/\b(corners?|round(ed|ness)?|curv\w*)\b/g, 'radius'], [/\b(text|letters?) sizes?\b|\bfont ?sizes?\b/g, 'font size'], [/\b(backdrop|fill)\b/g, 'background'], [/\b(outline|edge)\b/g, 'border'], [/\bhow tall\b(.*)\bat (least|most)\b/g, function (m, a, b) { return (b === 'least' ? 'min' : 'max') + ' height ' + a; }], [/\bminimum\b/g, 'min'], [/\bmaximum\b/g, 'max'], [/\bspace (is there |should there be |should be |to leave )?(between|around)\b/g, 'gap'], [/\b(form )?fields\b/g, 'form'], [/\b(input|text) field\b/g, 'input'], [/\b(small|smallest)\b/g, 's'], [/\bmedium\b/g, 'm'], [/\blarge\b/g, 'l']];
  var TASK = /\b((min|max)(imum)? (height|width)|how (tall|wide) |space between|hex|colou?rs?|tokens?|variables?|css var|px|pixels?|radius|corners?|round|rounded|spacing|gaps?|padding|margin|font|text size|letter size|weight|shadow|opacity|border|background|green|blue|red|yellow)\b/;
  function tokenRead(q) {
    var vars = D.allVars || [], raw = String(q).replace(/\b(is |in )?how many (px|pixels|rems?)\b/i, 'value px').replace(/\bwhat weight number\b/i, 'weight value'), lq = ' ' + raw.toLowerCase().replace(/[\u2019\u0027]/g, '') + ' '; if (!vars.length) return '';
    if (/\b(which|what|how many) (components?|products?|parts?|tokens|variables|colou?rs|fonts?)\b|\b(uses?|using|used|same|alias\w*|points?|differ\w*|match\w*|figma|chang\w*|should i|when|why|who|how many|most|biggest|largest|smallest|widest|lowest|highest|all|list|every|readable|contrast|pass)\b/.test(lq)) return '';
    var hit = null, path = raw.match(/--[a-z][\w-]*|\b[\w-]+(?:\/[\w.-]+)+/i);
    if (path) { var k = path[0].toLowerCase().replace(/[.?!,]+$/, ''); hit = vars.filter(function (v) { return String(v.var).toLowerCase() === k || String(v.figma).toLowerCase() === k; })[0] || vars.filter(function (v) { return String(v.figma).toLowerCase().indexOf(k + '/') === 0 && v.figma.split('/').length === k.split('/').length + 1; })[0]; if (!hit) return ''; }
    else {
      if (!TASK.test(lq)) return '';
      var t = lq; TROLE.forEach(function (r) { t = t.replace(r[0], r[1]); }); var said = Array.from(new Set(splitName(t).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(function (w) { return w && !/^(the|a|an|of|is|are|in|on|for|our|we|do|does|what|whats|how|which|hex|token|variable|value|code|px|pixel|pixels|pls|please|css|give|me|show|use|big|much|default|and|light|dark|mode|theme|phone|tablet|laptop|desktop|component|colour|color|it|to|have|has|i|get|name|system|design|ds)$/.test(w); }).map(stemW))); if (!said.length) return '';
      var col = /\b(hex|colou?rs?|green|blue|red|yellow)\b/.test(lq), best = null, df = tokenWords();
      vars.forEach(function (v) {
        var ws = df.of[v.figma]; if (col && !/^#|^rgb/.test(String((v.values || [])[0]))) return;
        var got = 0, m = 0; said.forEach(function (w) { if (ws.indexOf(w) >= 0) { got += df.idf(w); m++; } }); if (m < said.length) return;
        var rest = ws.filter(function (w) { return said.indexOf(w) < 0 && !/^(semantic|base|advanc|advanced|color|colour|size|default|all|font|typography)$/.test(w); }).length, s = got - rest * 1.5 - (/^advanced/.test(v.figma) ? 0.6 : 0) + (/\/default(\/|$)/.test(v.figma) ? 0.5 : 0);
        if (!best || s > best.s) best = { v: v, s: s, rest: rest };
      });
      if (!best || best.rest > 1) return ''; hit = best.v;
    }
    var code = function (t) { return '<code>' + t + '</code>'; }, PT = LANG === 'pt', px = !/^#|^rgb/.test(String((hit.values || [])[0])) && /radius|gap|padding|margin|size|width|height|spacing/i.test(hit.figma), val = function (x) { return code(esc(String(x)) + (px && /^-?\d+(\.\d+)?$/.test(String(x)) ? 'px' : '')); }, by = [];
    (hit.values || []).forEach(function (x, i) { if (/weight/i.test(hit.figma) && !/border|stroke|line/i.test(hit.figma)) x = String(x).replace(/^(\d{3})px$/, '$1'); var g = by.filter(function (y) { return y.x === x; })[0], n = (hit.modes || [])[i]; if (g) g.n.push(n); else by.push({ x: x, n: [n] }); });
    return '<p class="cc-ask-lead">' + code(esc(hit.var || hit.figma)) + (PT ? ' é ' : ' is ') + by.map(function (g) { return val(g.x) + (by.length > 1 && g.n[0] ? (PT ? ' em ' : ' in ') + esc(g.n.join(', ')) : ''); }).join(', ') + '.</p><p>' + (PT ? 'No Figma: ' : 'In Figma: ') + code(esc(hit.figma)) + '</p>';
  }
  var TWORDS = null, TOF = null;
  function tokenWords() {
    if (TOF === D && TWORDS) return TWORDS; var of = Object.create(null), df = Object.create(null), n = (D.allVars || []).length;
    (D.allVars || []).forEach(function (v) { var w = Array.from(new Set(splitName(String(v.figma)).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stemW))); of[v.figma] = w; w.forEach(function (x) { df[x] = (df[x] || 0) + 1; }); }); TOF = D;
    return (TWORDS = { of: of, idf: function (w) { return Math.log(1 + n / (df[w] || 1)); } });
  }
  // A commit that wrote pages and nothing else is a change to the documentation (or the intent layer), as on Activity.
  function wroteOnly(sha) {
    var hit = ''; if (!sha) return hit;
    (D.releaseLog || []).forEach(function (g) { (g.commits || []).forEach(function (r) { if (r.wroteOnly && String(r.sha || '').slice(0, 7) === String(sha).slice(0, 7)) hit = r.docs ? 'docs' : 'intent'; }); });
    return hit;
  }
  // What a build found moved, in a sentence: a token, a theme, a request, a product's version.
  function movedSaid(b) {
    var l = b.items || [], n = b.total || l.length, many = function (k, one, more) { return k + ' ' + (k === 1 ? one : more); }, list = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };
    if (b.kind === 'built') return 'A request is built: ' + b.name;
    if (b.kind === 'asked') return 'Asked of the system: ' + b.name;
    if (b.kind === 'adopted') return list(b.names || []) + ' moved to ' + b.to + (b.from ? ', from ' + b.from : '');
    if (b.kind === 'using') return b.name + ' uses ' + (n === 1 ? l[0] : n + ' components') + ' for the first time';
    if (b.change) return window.CC && window.CC.themeSaid ? window.CC.themeSaid(b) : 'The ' + b.name + ' theme ' + b.change;
    return (b.kind === 'theme' ? 'The ' + b.name + ' theme: ' : '') + (n === 1 && l[0] && l[0].change === 'changed' ? l[0].name + ' ' + l[0].from + ' → ' + l[0].to : (b.kind === 'theme' ? many(n, 'value', 'values') : many(n, 'token', 'tokens')) + ' changed');
  }
  // The products' rows of Activity: what a product took changes nothing in the system, so it is told when it is asked
  // for by name, never as the system's last change.
  function besideAnswer(lq) {
    if (!/\b(last|latest|newest|recent\w*|changed?|when|new)\b/.test(lq) || /\bengine\b|\bhow (do|can|to)\b/.test(lq)) return '';
    if (!/\bproducts?\b/.test(lq) || !/\b(adopt\w*|mov(e|ed)|upgrad\w*|updat\w*|took)\b/.test(lq)) return '';
    var l = window.CC.versionDays(D.valueChanges || []).filter(function (b) { return b.source === 'products'; }).sort(function (a, b) { return (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0); }).slice(0, 5); if (!l.length) return '';
    var PT = LANG === 'pt';
    return '<p class="cc-ask-lead">' + (PT ? 'O que os produtos adotaram por último.' : 'What the products took last.') + '</p><ul class="cc-ask-key">' + l.map(function (b) { return '<li>' + esc(dayOf(b.at)) + ' · ' + esc(movedSaid(b)) + '</li>'; }).join('') + '</ul><div class="cc-about-links cc-ask-key"><a class="cc-btn" href="#history" data-ask-go-page>' + (PT ? 'Abrir a página Activity' : 'Open the Activity page') + '</a></div>';
  }
  // Every change to a component, newest first, from every source Activity counts: the code's commits, what a read of Figma
  // changed, the intent layer's pages, its contract, what the team decided. Each in the
  // changelog's own shape ({ date, subject, by, release, url }), with src: the source it comes from.
  function changesTo(c) {
    var out = [], put = function (src, date, subject, by, e) { if (date) out.push(Object.assign({}, e || {}, { src: src, date: String(date), subject: subject || '', by: by || '' })); };
    var few = function (l) {
      var rest = l.length - 3, end = rest < 1 ? '' : LANG === 'pt' ? ' e ' + rest + (rest === 1 ? ' outra' : ' outras') : ' and ' + rest + (rest === 1 ? ' other' : ' others');
      return l.slice(0, 3).join(', ') + end;
    };
    var ofIt = function (l) { return (l || []).indexOf(c.name) >= 0; };
    (c.changelog || []).forEach(function (e) { put(wroteOnly(e.sha) || 'code', e.date, e.subject, e.by, e); });
    if (c.figmaCreated && c.figmaCreated.at) put('figma', c.figmaCreated.at, 'Created in Figma', c.figmaCreated.by);
    (c.figmaLog || []).forEach(function (e) { put('figma', e.date, few(e.changed || []), (e.editors || []).join(', '), { sha: e.sha, url: e.url }); });
    (D.figmaChanges || []).forEach(function (x) { if (x.component === c.name && x.status === 'made') put('figma', x.readAt, x.asked, x.authorSaid); });
    (D.intentChanges || []).forEach(function (x) { if (ofIt(x.components)) put('intent', x.at, x.says, x.by, { url: x.url }); });
    (D.contractChanges || []).forEach(function (b) { (b.changes || []).forEach(function (x) {
      if (x.kind !== 'component' || x.name !== c.name) return;
      var items = (x.items || []).map(function (i) { return i.what + ' ' + i.change + (i.detail ? ': ' + i.detail : ''); });
      put('contracts', b.at, items.length ? few(items) : 'Contract ' + x.change, b.by || (b.run ? 'the ' + b.run : ''));
    }); });
    (D.decisions || []).forEach(function (d) { if (d.component === c.name || ofIt(d.components)) put('decisions', d.at, d.what || d.title, d.by); });
    return out.sort(function (a, b) { return (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0); });
  }
  // The same over the whole system: every component's, and what is about no component alone, one entry a change.
  function changesAll() {
    var out = [], seen = {}, one = function (name, e) { var k = [e.src, e.sha || e.date, e.sha ? '' : e.subject].join('|'); if (seen[k]) { if (name && seen[k].of.indexOf(name) < 0) seen[k].of.push(name); return; } out.push(seen[k] = { of: name ? [name] : [], e: e }); };
    (D.components || []).forEach(function (c) { changesTo(c).forEach(function (e) { one(c.name, e); }); });
    (D.intentChanges || []).forEach(function (x) { if (x.at && !(x.components || []).length) one('', { src: 'intent', date: String(x.at), subject: x.says || '', by: x.by || '', url: x.url }); });
    (D.contractChanges || []).forEach(function (b) { (b.changes || []).forEach(function (x) { if (x.kind !== 'component') one('', { src: 'contracts', date: String(b.at), subject: x.name + ' ' + x.change, by: b.by || '' }); }); });
    (D.decisions || []).forEach(function (d) { if (d.at && !d.component && !(d.components || []).length) one('', { src: 'decisions', date: String(d.at), subject: d.what || d.title || '', by: d.by || '' }); });
    (D.releaseLog || []).forEach(function (g) { (g.commits || []).forEach(function (r) { var w = r.docs || r.intent; if (r.wroteOnly && w && !(w.components || []).length) one('', { src: r.docs ? 'docs' : 'intent', date: String(r.date), subject: r.subject || '', by: r.by || '', sha: r.sha, url: r.url }); }); });
    (D.valueChanges || []).forEach(function (b) {
      if (b.source === 'products') return;
      one('', { src: b.source, date: String(b.at), by: '', subject: movedSaid(b), sha: b.sha, url: b.url });
    });
    return out.sort(function (a, b) { return (Date.parse(b.e.date) || 0) - (Date.parse(a.e.date) || 0); });
  }
  // The source of a change, as a sentence says it: "in Figma", "in its contract".
  function whereSaid(e) { return ({ code: ['in the code', 'no código'], figma: ['in Figma', 'no Figma'], intent: ['in the intent layer', 'na camada de intenção'], contracts: ['in the contract', 'no contrato'], decisions: ['as a decision', 'numa decisão'], docs: ['in the documentation', 'na documentação'], requests: ['as a request', 'num pedido'], themes: ['in a theme', 'num tema'] }[e.src] || ['', ''])[LANG === 'pt' ? 1 : 0]; }
  function capSaid(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // When a component first appears in the system's own history
  function createdAnswer(c) {
    var log = (c.changelog || []).filter(function (e) { return e.date; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }), e = log[0], PT = LANG === 'pt'; if (!e) return '';
    return '<p class="cc-ask-lead">' + (PT ? 'A primeira alteração registada de ' + pillLink(c.name) + ' é de ' : 'The first recorded change to ' + pillLink(c.name) + ' is from ') + esc(dayOf(e.date)) + ((e.version || e.tag || e.release) ? (PT ? ', na versão ' : ', in version ') + esc(String(e.version || e.tag || e.release).replace(/^v/, '')) : '') + (e.by ? (PT ? ', por ' : ', by ') + esc(String(e.by).replace(/^Done by /, '')) : '') + '.</p><p>' + esc(String(e.says || e.subject || '')) + '</p>';
  }
  // What someone needs, said without naming a component ("the list came back with nothing in it"): needs.json holds the
  // needs most systems have a component for, the ways people say each, and the names such a component goes by. The answer is
  // the system's own component of that name, never one it does not have.
  var NEEDS = null;
  function needRead(q) {
    if (!NEEDS || NEEDS.lang !== LANG) {
      var df = Object.create(null), rows = []; (((window.CC_ASK_NEEDS || {}).needs) || []).forEach(function (k) { ((LANG === 'pt' ? k.pt : k.ask) || []).forEach(function (t) { var w = needWords(t); rows.push({ k: k, w: w }); w.forEach(function (x) { df[x] = (df[x] || 0) + 1; }); }); });
      var weigh = function (x) { return (x.indexOf(' ') > 0 ? 0.7 : 1) * Math.log(1 + rows.length / (df[x] || 1.5)); }; rows.forEach(function (r) { r.n = Math.sqrt(r.w.reduce(function (s, x) { var v = weigh(x); return s + v * v; }, 0)); }); NEEDS = { lang: LANG, rows: rows, weigh: weigh };
    }
    var ws = needWords(q), n = Math.sqrt(ws.reduce(function (s, x) { var v = NEEDS.weigh(x) ; return s + v * v; }, 0)); if (!n) return null;
    var by = []; NEEDS.rows.forEach(function (r) { var dot = 0; ws.forEach(function (x) { if (r.w.indexOf(x) >= 0) { var v = NEEDS.weigh(x); dot += v * v; } }); if (!dot) return; var s = dot / (n * r.n), b = by.filter(function (y) { return y.k === r.k; })[0]; if (b) b.all.push(s); else by.push({ k: r.k, all: [s] }); });
    by.forEach(function (b) { b.all.sort(function (x, y) { return y - x; }); b.s = b.all[0] * 0.7 + (b.all[1] || 0) * 0.3; }); by.sort(function (a, b) { return b.s - a.s; });
    var hits = by.slice(0, 3).map(function (b) { return { s: b.s, d: needComp(b.k) }; }).filter(function (x) { return x.d; });
    // The kind it asks for most clearly may be one this system has no component of: said, never answered with a neighbour
    var lq = ' ' + String(q).toLowerCase().replace(/[^a-zà-ú0-9]+/g, ' ') + ' ', named = by[0] && by[0].k.names.some(function (n) { return lq.indexOf(' ' + n + ' ') >= 0 || lq.indexOf(' ' + n + 's ') >= 0; });
    var gone = by[0] && by[0].s >= (named ? 0.4 : 0.6) && by[0].s >= (by[1] ? by[1].s : 0) * (named ? 1.25 : 1.6) && !needComp(by[0].k) ? by[0].k : null;
    return hits.length || gone ? { s: hits.length ? hits[0].s : 0, next: by[1] ? by[1].s : 0, hits: hits, gone: gone } : null;
  }
  // What the system's own guidance says each component is for, read as a map from a need to a component: "Use it to edit one
  // photo", "Do not use for X; use Y", "Files in a form: use Z". Every such line is an answer the team already wrote,
  // about the component it points at, whichever page it stands on.
  var JOBS = null, JOBSOF = null, SAMEAS = null;
  var JOBSTOP = /^(a|an|the|of|to|in|on|at|for|with|and|or|is|are|it|its|that|thi|this|i|we|you|they|my|our|their|me|us|do|doe|does|be|been|a|by|from|so|now|not|no|if|when|where|which|what|whi|who|how|can|could|should|would|must|may|will|use|using|used|user|people|person|someone|somebody|customer|staff|need|want|let|like|have|has|had|show|display|see|component|one|thing|something|system|design|screen|app|there|here|then|than|also|only|just|same|other|each|every|any|all|some|into|out|up|get|got|give|put|make|way|best|right|good|fit|suit|recommend|suggest|page|user|product|ui|please|already|small|big|quick|tiny|little|nice|maybe|kind|sort|well|really|once|own|while|after|before|about|over)$/;
  function sameWords() {
    if (SAMEAS) return SAMEAS; SAMEAS = { of: Object.create(null), phrases: [] };
    ((window.CC_ASK_SAME || {}).groups || []).forEach(function (g, i) { g.forEach(function (t) { if (t.indexOf(' ') > 0) SAMEAS.phrases.push([new RegExp(' ' + reEsc(t) + '(s|es)? ', 'g'), ' ' + t + ' ' + g[0] + ' ']); else (SAMEAS.of[stemW(t)] = SAMEAS.of[stemW(t)] || []).push(i); }); });
    return SAMEAS;
  }
  // Two words people also write as one are one word wherever text is compared ("read-only", "multi line", "text area").
  var PAIRS = 'read only|multi line|single line|multi select|single select|text area|check box|drop down|pop up|tool tip|tool bar|bread crumb|side bar|time line|full width|drag and drop',
    JOINED = new RegExp('\\b(?:' + PAIRS + ')(?=s?\\b)', 'g');
  // What is written keeps both ways (`both`): a question may use either.
  function joined(t, both) { return String(t).replace(JOINED, function (m) { return (both ? m + ' ' : '') + m.replace(' and ', ' ').replace(' ', ''); }); }
  function jobWords(t, both) { return Array.from(new Set(joined(splitName(String(t)).toLowerCase().replace(/[^a-z0-9]+/g, ' '), both).trim().split(' ').map(stemW).filter(function (w) { return w.length > 1 && !JOBSTOP.test(w); }))); }
  var SPECIAL = [4, 5, 8, 3];   // where those four needs stand in same-words.json
  function jobLines() {
    if (JOBS && JOBSOF === D) return JOBS;
    var S = sameWords(), out = [], seen = Object.create(null), known = Object.create(null), add = function (to, need, own, from) {
      need = String(need).replace(/`/g, '').replace(/\s+(except( for)?|other than|rather than|instead of) .*$/i, '').trim(); if (/\b(anything|everything) but\b/i.test(need)) return; var k = to + '|' + need.toLowerCase(); if (!DOCS[to] || seen[k]) return; seen[k] = 1;
      var w = jobWords(need, true); if (!w.length) return; out.push({ to: to, need: need, w: w, own: own, from: from });
    };
    var target = function (t) {   // the component a guidance line names after "use"
      var s = String(t).replace(/[`*]/g, ''); if (known[s] !== undefined) return known[s];
      var hit = namedIn(s)[0]; if (!hit) { var l = linkComps(splitName(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean))[0]; if (l && l.at[0] <= 1 && (l.whole || l.cov >= 0.55) && DOCS[l.c.name]) hit = l.c.name; }
      return (known[s] = hit || '');
    };
    (D.components || []).forEach(function (c) {
      var L = guideOf(c), txt = function (t) { return (typeof t === 'string' ? t : t && (t.text || t.rule) || '').replace(/\s*\((must|should|may|must-not|should-not)\)\s*$/, ''); };
      if (!DOCS[c.name]) return;
      if (L.purpose) add(c.name, L.purpose, 1.05, c.name);
      if (c.description) add(c.name, String(c.description).slice(0, 240), 0.8, c.name);
      // "Use `X` only for Y", written on another component's page, is about X
      var others = function (t) { var m = t.match(/^\s*(?:only )?use (?:the |an? )?`([A-Za-z][\w\/ ]*)`(?: component)?(?: only| just| instead)? (?:for|when|to|if|as) (.{8,})/i), to = m && target(m[1]); if (!to || to === c.name) return false; add(to, m[2].split(/[;.]\s/)[0], 1, c.name); return true; };
      (L.rules || []).forEach(function (t) { others(txt(t)); });
      if (!L.purpose && !(L.whenToUse || []).length) { var ex1 = ((c.storybookDocs || {}).examples || []).map(function (e) { return splitName(String(e.name || '')).trim(); }).filter(function (n) { return n.split(' ').length > 1; }).slice(0, 12); ex1.forEach(function (n) { add(c.name, n.replace(/^with(out)? /i, ''), 0.6, c.name); }); }
      (L.whenToUse || []).forEach(function (t) { t = txt(t).split(/[;.]\s+(?=(?:do not|don.t|never|avoid)\b)/i)[0]; if (others(t)) return; if (t && t.length >= 8 && !/\b(do not|don.t)\b/i.test(t)) add(c.name, t, 1, c.name); });
      [L.whenNotToUse, L.mistakes, L.rules].forEach(function (set, turn) { (set || []).forEach(function (t) {
        t = txt(t).replace(/^\s*do and don.t:\s*(do|don.t):?\s*/i, '').replace(/^\s*canonical use cases:\s*/i, ''); var m = t.match(/^(.{8,}?)[;:.,]\s*(?:instead,? )?use (?:the |an? )?([^.;,(]{3,40})/i); if (!m || (/^\s*use\b/i.test(m[1]) && turn < 2)) return;
        var to = target(m[2]); if (!to || to === c.name && turn < 2) return;
        add(to, m[1].replace(/^\s*(do and don.t: ?)?(don.t: ?)?(do not|don.t|never|avoid) (use|using)( [A-Z`][\w`/]*| it| this)?( component)?( (for|as|to|when|if))?/i, ''), turn === 2 ? 1 : 0.9, c.name);
      }); });
    });
    (D.askPages || []).forEach(function (p) { p.lines.forEach(function (x) { var m = x[2].match(/^(.{8,}?)[;:.,]\s*(?:instead,? )?use (?:the |an? )?([^.;,(]{3,40})/i) || x[2].match(/^use (?:the |an? )?(\S+(?: \S+){0,2}?) (?:for|when|to) (.{8,})/i); if (!m) return; var fwd = /^use /i.test(x[2]) && !/[;:.,]\s*use /i.test(m[0]), to = target(fwd ? m[1] : m[2]); if (to) add(to, fwd ? m[2] : m[1], 0.95, p.name); }); });
    var df = Object.create(null); out.forEach(function (l) { l.gs = Object.create(null); l.w.concat(jobWords(l.to, true)).forEach(function (w) { (S.of[w] || []).forEach(function (g) { l.gs[g] = 1; }); }); l.nw = jobWords(l.to, true); [/\b(empty|no (data|results|content|items|records))\b/i, /\b(fail\w*|error|went wrong)\b/i, /\b(delet\w*|destructive|irreversible)\b/i, /\bloading\b/i].some(function (re, i) { if (!re.test(l.need)) return false; l.special = 1 + SPECIAL[i]; return true; }); l.w.forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
    JOBSOF = D; return (JOBS = { lines: out, df: df, n: out.length });
  }
  function jobRead(q) {
    var S = sameWords(), J = jobLines(); if (!J.n) return null;
    var t = ' ' + splitName(String(q)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; S.phrases.forEach(function (p) { t = t.replace(p[0], p[1]); });
    var ws = jobWords(t); if (!ws.length) return null;
    var idf = function (w) { return Math.log(1 + J.n / (J.df[w] || (S.of[w] ? 12 : 6))); }, all = ws.reduce(function (s, w) { return s + idf(w); }, 0), by = Object.create(null);
    J.lines.forEach(function (l) {
      var got = 0, n = 0, hitw = 0; ws.forEach(function (w) {
        var m = l.w.indexOf(w) >= 0 ? 1 : l.nw.indexOf(w) >= 0 ? 0.95 : l.w.some(function (x) { return w.length > 4 && x.length > 4 && (x.indexOf(w.slice(0, -1)) === 0 || w.indexOf(x.slice(0, -1)) === 0); }) ? 0.85 : (S.of[w] || []).some(function (g) { return l.gs[g]; }) ? 0.6 : 0;
        if (m) { got += m * idf(w); n++; if (m > 0.8) hitw++; } }); if (!n) return;
      var s = got / all * (0.66 + 0.34 * Math.min(1, n / Math.min(l.w.length, 8))) * l.own * (l.w.length === 1 ? 0.8 : 1) * (l.special && !ws.some(function (w) { return (S.of[w] || []).some(function (g) { return g === l.special - 1; }); }) ? 0.72 : 1); var b = by[l.to] = by[l.to] || { name: l.to, all: [] }; b.all.push({ s: s, n: n, d: hitw, l: l });
    });
    var used = Object.create(null); (D.components || []).forEach(function (c) { (c.uses || []).forEach(function (u) { used[u] = (used[u] || 0) + 1; }); });
    var hits = Object.keys(by).map(function (k) { var b = by[k]; b.all.sort(function (x, y) { return y.s - x.s; }); var a = b.all; return { name: k, s: a[0].s * 0.8 + ((a[1] || { s: 0 }).s + (a[2] || { s: 0 }).s) * 0.1 + (/primary|general/i.test(k) ? 0.015 : 0), n: a[0].n, d: a[0].d, line: a[0].l, d0: DOCS[k] }; }).sort(function (x, y) { return y.s - x.s; });
    return hits.length ? { s: hits[0].s, n: ws.length, hits: hits.slice(0, 8) } : null;
  }
  // Both ways of reading a need, together: the guidance's own lines, and the needs most systems have (needs.json). A kind of
  // component said outright ("which button", "what chart") is what the answer has to be.
  var KINDSAID = /\b(?:which|what|whats|any|right|best|a|an|the) (?:\w+ )?(button|chart|graph|modal|dialog|popup|card|dropdown|stepper|tag|chip|badge|table|tab|map|pin|loader|input|field|menu|header|icon|divider|calendar|list)\b(?= (?:do|does|should|would|can|could|for|to|is|fits?|suits?|shows?|represents?|opens?|closes?|lets?|that|with|when|if)\b|[?.,]|$)/i;
  var KINDIS = { graph: 'chart', dialog: 'modal', popup: 'modal', dropdown: 'drop', field: 'input', icon: '', list: '', menu: '', header: '', calendar: '' };
  var KINDFIRST = /^\s*(?:\w+ )?(button|chart|graph|modal|dialog|popup|card|dropdown|stepper|tag|chip|badge|table|tab|map|pin|loader|input|field|divider|calendar)\b(?= (?:for|to|that|with|when|if|where)\b)/i;
  // "…, not a single bank account": what it is not is no part of the need
  function needOnly(q) { var t = String(q).replace(/[,(]? *\b(?:but not|not|rather than|instead of|as opposed to) (?:an?|the|one|just|only|single|for)\b[^,.?!;)]*\)?/i, ' '); return t.trim().split(/\s+/).length >= 3 ? t : String(q); }
  var HITS = Object.create(null), HITSN = 0;
  function needHits(q0) {
    var key = LANG + '|' + q0 + '|' + (LANG === 'pt' ? ctx.asked || '' : ''); if (HITSN > 400) { HITS = Object.create(null); HITSN = 0; }
    if (!(key in HITS)) { HITS[key] = needHitsOf(q0); HITSN++; } var h = HITS[key];
    return h && { s: h.s, n: h.n, hits: h.hits.slice() };
  }
  function needHitsOf(q0) {
    var q = needOnly(q0), j = jobRead(q), qn = LANG === 'pt' ? ctx.asked || q : q, m = qn.split(/[.?!;,]+\s|\s(?:so that|so|and|because|before|after|which|e|para que|porque)\s/i).filter(function (t) { return t && needWords(t).length >= 4; }).concat(qn).map(needRead).filter(Boolean).sort(function (a, b) { return b.s - a.s; })[0], by = Object.create(null), kd = (String(q).match(KINDSAID) || String(q).match(KINDFIRST) || [])[1], kind = kd ? (KINDIS[kd.toLowerCase()] !== undefined ? KINDIS[kd.toLowerCase()] : kd.toLowerCase()) : '';
    ((j && j.hits) || []).forEach(function (h) { by[h.name] = { d: h.d0, s: h.s * 0.6, job: h, line: h.line }; });
    ((m && m.hits) || []).forEach(function (h, i) { var b = by[h.d.name] = by[h.d.name] || { d: h.d, s: 0 }; b.s += Math.min(h.s, 0.9) * 0.62; b.need = h.s; });
    var out = Object.keys(by).map(function (k) { var b = by[k]; if (kind) b.s *= splitName(k).toLowerCase().indexOf(kind) >= 0 ? 1.25 : 0.7; return b; }).sort(function (a, b) { return b.s - a.s; });
    return out.length ? { s: out[0].s, hits: out, n: j ? j.n : 0 } : null;
  }
  var STOPPT = /^(o|a|os|as|um|uma|de|do|da|dos|das|no|na|nos|nas|em|para|por|com|e|ou|que|qual|quais|se|eu|uso|usar|devo|posso|preciso|quero|componente|componentes|mostrar|ter|tem|pessoa|pessoas|utilizador|utilizadores|alguem|ha|algo|coisa|melhor|ao|aos|lhe|me|deixar|isso|isto|e|foi|como|so)$/;
  function needWords(t) {
    if (LANG === 'pt') { var p = plainPT(t).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (x) { return x && !STOPPT.test(x); }).map(function (x) { return x.length > 5 ? x.slice(0, 6) : x; }); return Array.from(new Set(p.concat(p.slice(1).map(function (x, i) { return p[i] + ' ' + x; })))); }
    var w = joined(splitName(String(t)).toLowerCase().replace(/[^a-z0-9]+/g, ' ')).split(/\s+/).filter(function (x) { return x && !STOPNEED.test(x); }).map(stemW); return Array.from(new Set(w.concat(w.slice(1).map(function (x, i) { return w[i] + ' ' + x; }))));
  }
  var STOPNEED = /^(a|an|the|of|to|in|on|at|for|with|and|or|is|are|it|its|that|this|i|we|you|they|my|our|their|me|us|do|does|use|using|which|what|whats|component|components|one|need|needs|want|wants|have|has|should|would|can|could|must|let|lets|show|shows|something|thing|people|user|users|someone|somebody|person|when|how|best|right|there|be|as|by|from|so|now|please|pls|app|case|way|put|get|go|goes)$/;
  function needComp(k) {
    var all = compNames(); for (var i = 0; i < k.names.length; i++) {
      var w = k.names[i].split(' ').map(stemW), hit = all.filter(function (n) { return w.every(function (x) { return n.w.some(function (y) { return y === x || (x.length > 3 && y.indexOf(x) === 0); }); }) && DOCS[n.c.name]; }).sort(function (a, b) { return a.w.length - b.w.length || b.prior - a.prior || a.c.name.length - b.c.name.length; });
      var main = hit.filter(function (n) { return n.w.length === w.length; })[0] || hit.filter(function (n) { return n.w.length === w.length + 1 && /general|primary/i.test(n.c.name); })[0] || hit[0]; if (main) return DOCS[main.c.name];
    }
    return null;
  }
  var NEEDISH = /\b(which|what|whats) (component|one|chart|field|button|card|input|modal|dropdown|kind|is the (right|best) component)\b|\b(what|which)( component)? (do|should|would|can|could) (i|we|you) (use|show|pick|choose|need)\b|\b(i|we|user|users|people|customers?) (need|needs|want|wants|have|has) (to|a|an|something|some)\b|^\s*(need|want|something|somewhere|somehow|a (thing|component|way)|best component|component (for|to))\b|\bwhat component\b|\bwhat('s| is)? the component\b|\bhow (do|should|can) (i|we) (show|display|let|ask|tell)\b/i;
  // Whether an answer is of the sort the question asks for, whoever picked it: one that names a component is answered about that
  // component, one that asks when with a day, and one about something the answer never mentions is not answered by a count of
  // the whole system. What does not fit is read again another way, and goes to an agent when nothing does.
  var ASKSWHEN = /^(?!.*\bwhen which\b)(?:.*?)(?:\bwhen (did|was|were|has|have)\b|\bsince when\b|\b(came|come|went|was|got|were)\b.* when\b|\bhow (old|long ago)\b|\bwhat (day|date|month|year)\b|, when\b(?! (is|are|do|should|to|which)))/i;
  var ISDAY = /\b\d{1,2} (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b20\d\d-\d\d|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d|\bnot recorded|no (recorded|change)/i;
  var WHOLE = /^(\S+ ){0,6}(has \d+|\d+ (of|components|products|tokens)|\d+ components|there are \d+)|aren’t used by any|components match Figma/;
  function misfit(q, html) {
    var d = document.createElement('div'); d.innerHTML = html; Array.prototype.forEach.call(d.querySelectorAll('.cc-ask-handoff,.cc-ask-sub,.cc-ask-when,.cc-ask-mean'), function (x) { x.remove(); });
    Array.prototype.forEach.call(d.querySelectorAll('p,li,dt,dd,a,div,code,h4'), function (x) { x.appendChild(document.createTextNode(' ')); });
    var text = d.textContent, flat = text.toLowerCase(), lead = ((d.querySelector('.cc-ask-lead') || d).textContent || '').replace(/\s+/g, ' ').trim(), said = namedIn(q).map(function (n) { return { name: n }; });
    if (said.length) {
      var words = splitName(text).toLowerCase(), here = said.some(function (c) { return flat.indexOf(c.name.toLowerCase()) >= 0 || words.indexOf(splitName(c.name).toLowerCase().trim()) >= 0; });
      // Another component named as names are written there; everyday words that also make a name are not one
      if (!here && (D.components || []).some(function (c) { return !said.some(function (s) { return s.name === c.name; }) && (/[a-z][A-Z]/.test(c.name) || Array.prototype.some.call((d.querySelector('.cc-ask-lead') || d).querySelectorAll('a,code'), function (a) { return a.textContent.trim() === c.name; })) && new RegExp('(^|[^A-Za-z0-9])' + reEsc(c.name) + '(?![A-Za-z0-9])').test(lead); })) return 'component';
    }
    if (said.length && WHOLE.test(lead) && lead.toLowerCase().indexOf(said[0].name.toLowerCase()) < 0) return 'whole';
    if (ASKSWHEN.test(q) && !ISDAY.test(text.replace(/Latest check:.*/, ''))) return 'when';
    if (!said.length && WHOLE.test(lead)) {
      var seen2 = splitName(text).toLowerCase(), own = Array.from(new Set(terms(splitName(q)))).filter(function (w) { return w.length > 2 && !ASKWORD.test(w) && !GENERIC[w]; }), lost = own.filter(function (w) { return seen2.indexOf(w.slice(0, 5)) < 0 && !/^(unus|dead|orphan|summar|director|overview|every|list|status|health|progress|compl|match|differ|doc|left|open|total|size|big|large|whole|everything|adopt|nobody|stand|going)/.test(w); });
      if (lost.length > 1 && lost.length > own.length / 2) return 'whole';
    }
    if (!said.length && /\b(suggest|find me|recommend|which|what|any|need|want) (me )?(an? |the |right |best )*component\b(?! (has|have|is|are|do|does|use|uses|changed|differ|fail))/i.test(q) && !namedIn(lead + ' ' + text.slice(0, 300)).length) return 'choose';
    // A yes or a no answers no "which" or "when"; a bare count only "how many"; the last change only what asks about change
    if (/^(yes|no)[.,](\s|$)/i.test(lead) && !/here is what/i.test(lead) && /^\s*(so |and |ok |hey )?(which|what(?! if)|name|list|when|where|who|tell me the)\b/i.test(q)) return 'yesno';
    if (/^\d+\s*\(/.test(lead) && !/\b(how many|number of|count|total)\b/i.test(q)) return 'count';
    if (/^\d+\s*$/.test(lead) && !/\b(how (many|much)|number|count|total|size|value|px|pixels?|weight|big|wide|tall|max\w*|min\w*|limit)\b/i.test(q)) return 'count';
    if (/\b(last changed|made the last change|last change)\b/i.test(lead) && !/\b(chang\w*|updat\w*|touch\w*|last\w*|latest|recent\w*|new\w*|edit\w*|modif\w*|fix\w*|alter\w*|histor\w*|who|worked|happen\w*|stale|maintain\w*|when)\b/i.test(q)) return 'change';
    if (said.length && /\b(which|what|any) events?\b/i.test(q)) { var ev = ((compByName(said[0].name) || {}).api || {}).events || []; if (ev.length && !ev.some(function (e) { return flat.indexOf(String(e.name || e).toLowerCase()) >= 0; })) return 'event'; }
    if (/first recorded change/i.test(lead) && !/\b(when|since|old|age|first|creat\w*|introduc\w*|histor\w*|born|birth(?!day| date)|started|date (of|was)|how long|launch\w*|exist\w*)\b/i.test(q)) return 'change';
    if (/is built (from|with) none/i.test(lead) && !/\b(made|built|build|uses?|using|parts?|pieces?|contains?|nest\w*|compos\w*|consist\w*|depends?|rel(y|ies)|bring\w*|comes? with|includes?|has|have|what|which|does)\b/i.test(q)) return 'made';
    if (!said.length && /\b(what|which) (one )?(would|should|could|do|can) (you|i|we) (use|pick|choose|reach)\b/i.test(q) && /^\S+(\/\S+)+ is \S+/.test(lead)) return 'choose';
    if (said.length && !here2(said, flat) && /\bWCAG \d/.test(lead)) return 'component';
    if (said.length) { var pn = propSaid(q, said[0].name); if (pn && flat.indexOf(pn.name.toLowerCase()) < 0) return 'prop'; }
    return '';
  }
  function here2(said, flat) { return said.some(function (c) { return flat.indexOf(c.name.toLowerCase()) >= 0; }); }
  // The prop a question writes by its own name ("fullWidth"), never one everyday word of it
  function propSaid(q, name) {
    return (((compByName(name) || {}).api || {}).props || []).filter(function (p) { return /[a-z][A-Z]/.test(p.name) && new RegExp('(^|[^A-Za-z0-9])' + reEsc(p.name) + '(?![A-Za-z0-9])').test(String(q)); })[0] || null;
  }
  // An answer that holds none of what was asked beside the component's name is kept only when nothing says it better.
  function weakly(q, html) {
    var n = namedIn(q); if (!n.length) return false; var own = recordWords(n.join(' ')), ws = recordWords(q).filter(function (w) { return own.indexOf(w) < 0 && !ASKWORD.test(w); }); if (!ws.length) return false;
    var d = document.createElement('div'); d.innerHTML = html; var S = sameWords(), t = recordWords(d.textContent), g = Object.create(null); t.forEach(function (w) { (S.of[w] || []).forEach(function (x) { g[x] = 1; }); });
    return !ws.some(function (w) { return t.indexOf(w) >= 0 || (S.of[w] || []).some(function (x) { return g[x]; }); });
  }
  // "Is X right for this?", "X just to say it went fine, ok?": the lines of X's own guidance nearest to what it is for here,
  // what it is not for first. A line of another job is no answer.
  // Libraries and systems other teams make: asked about one of them, nothing here knows.
  var OTHERSYSTEM = /\b(material[- ]?(ui|design)|mui|bootstrap|ant design|antd|chakra( ui)?|carbon design|fluent( ui)?|shadcn|radix( ui)?|polaris|lightning design|headless ui|cupertino|human interface guidelines|vuetify|quasar|prime(vue|ng|react)|mantine|semantic ui)\b/i;
  var MAYI = /\b(ok|okay|fine|works?|allowed|legit|good idea|right|appropriate|acceptable|suitable|sensible|should|can (i|we|you|it)|can (an?|the|our|my) (\w+ ){1,3}be|can (\w+ ){1,3}be (used|placed|put|shown|nested|combined|\w+able)|could (i|we|it)|may (i|we)|nah|yay|correct|safe|enough|instead|better|wrong|does it make sense|belong)\b/i;
  // The component a question is about, by its name, by most of its name, by its family's word ("the steppers") or by what it
  // is for ("the box for the one-time code"): every one it may be, the nearest first.
  function whoIsIt(q, saidOnly) {
    q = String(q).replace(/\b(one[- ]time|single[- ]use)[- ](password|code|pin)s?\b/gi, 'otp').replace(/\b(verification|sms)[- ]codes?\b/gi, 'otp');
    var out = [], put = function (n) { if (n && compByName(n) && out.indexOf(n) < 0) out.push(n); }, toks = splitName(String(q)).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
    var of2 = String(q).match(/\b(?:error|empty|focus|disabled|loading|hover|selected|off|on) state (?:of|on|in) (.+)/i); if (of2 && !saidOnly) { var inner = whoIsIt(of2[1]); if (inner.length) return inner; }
    var toks2 = toks.join(' ').replace(/\bdropdown/g, 'drop down').replace(/\bpopup/g, 'pop up').split(' '), l2 = toks2.length > toks.length ? linkComps(toks2)[0] : null; if (l2 && l2.whole && l2.at.length > 2) put(l2.c.name);
    namedIn(q).forEach(put);
    // Two names fit, one longer than the other: the one that more of the words make
    if (out.length) { var l0 = linkComps(toks)[0]; if (l0 && l0.whole && l0.c.name !== out[0] && String(q).indexOf(out[0]) < 0 && l0.at.length > splitName(out[0]).trim().split(/\s+/).length) out.unshift(l0.c.name); return out; }
    var l = linkComps(toks)[0], head = l && l.c.name; if (l && (l.whole || l.cov >= 0.6)) put(head);
    if (l && l.cov >= 0.4) { var said = l.at.map(function (i) { return stemW(toks[i]); }); (D.components || []).forEach(function (c) { var w = splitName(c.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').map(stemW); if (said.every(function (x) { return w.indexOf(x) >= 0; })) put(c.name); }); put(head); }
    if (!out.length) { var part = Object.create(null); toks.forEach(function (w) { if (w.length < 4 || EVERYDAY.test(stemW(w)) || GENERIC[w] || /^(card|text|list|input|button|item|field|page|with|from|what|when|that|this|side|type|size|show|hide|name|user|state|error|label|title|value|data|open|close|icon|image|menu|main|general|number|status|system|token|color|component)/.test(w)) return; (D.components || []).forEach(function (c) { if (splitName(c.name).toLowerCase().split(/[^a-z0-9]+/).some(function (x) { return x === w || (x.length > 3 && (x.indexOf(w) === 0 || w.indexOf(x) === 0)); })) part[c.name] = (part[c.name] || 0) + w.length; }); }); var ps = Object.keys(part).sort(function (a, b) { return part[b] - part[a] || a.length - b.length; }).filter(function (n, i, all) { return part[n] === part[all[0]]; }); if (ps.length && ps.length <= 6) ps.forEach(put); }
    var nh = saidOnly ? null : needHits(q); if (nh && nh.s >= 0.3) nh.hits.slice(0, 2).forEach(function (h) { put(h.d.name); });
    return out.slice(0, 8);
  }
  // What a prop does, said without its name ("stack the buttons", "cap how many files"): propwords in same-words.json.
  var PROPAS = null, SHOWHIDE = /^(show|hide|hidden|visible|has|with|without|display|remove|enable|turn|add|rid|gone|drop|lose)$/;
  var PROPISH = /\b(can|could|able|is there|way to|how (do|can|would|to|many|big|much)|set|hide|show|wanna|want|options?|types?|kinds?|states?|sizes?|colou?rs?|sides?|variants?|default|dont|don't|do not|nobody|if i|max\w*|min\w*|cap|caps|limit|highest|lowest|without|instead|start\w*|assume|say|need|kill|disable\w*|required|prop|which|what)\b/i;
  function pstem(w) { return stemW(w).replace(/(.{2})e$/, '$1'); }   // sizes and size, balances and balance: one word
  function propWords(t) {
    if (!PROPAS) { PROPAS = { of: Object.create(null), phrases: [] }; ((window.CC_ASK_SAME || {}).props || []).forEach(function (g, i) { g.forEach(function (x) { if (x.indexOf(' ') > 0) PROPAS.phrases.push([new RegExp(' ' + reEsc(x) + '(s|es)? ', 'g'), ' ' + g[0] + ' ']); else (PROPAS.of[pstem(x)] = PROPAS.of[pstem(x)] || []).push(i); }); }); }
    var s = ' ' + splitName(String(t)).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '; PROPAS.phrases.forEach(function (p) { s = s.replace(p[0], p[1]); });
    return Array.from(new Set(s.trim().split(' ').map(pstem)));
  }
  // What a component's own data answers, and the words that ask for it
  var KNOWNKIND = { events: ['Which events does X emit?', /\b(fires?|fired|emits?|emitted|events?|tells? (me|my|us)|notif(y|ies)|listen)\b/i], slots: ['Which slots does X have?', /\bslots?\b|\bmy own (content|markup)\b|\bplaces\b.*\b(fill|content)\b/i], code: ['Where is the code of X?', /\bwhere\b.*\b(file|code|repo\w*|source|live|import)\b/i], created: ['When was X created?', /\b(come out|came out|first (version|appear\w*|added|release\w*)|introduced|released|born)\b/i], made: ['What is X made of?', /\b(made|built|parts|pieces|inside)\b/i], usedby: ['Which components use X?', /\b(uses?|used|reused)\b/i], last: ['What was the last change to X?', /\b(last|latest|most recent|newest)\b/i], a11y: ['What accessibility problems does X have?', /\b(accessib\w*|a11y|wcag)\b/i], whennot: ['When should I not use X?', /\b(avoid|wrong (choice|component)|not (be )?(a good|the best|the right|use)|bad idea|not is)\b/i], mistakes: ['What mistakes do people make with X?', /\bmistakes?|errors? people\b/i] };
  var CUED = /\bif (nobody|no one|i don.t)\b|\b(props?|property|default|options|types|variants|max number|setting|assumes?|states|statuses|sides)\b/i;
  var SETS = /\b(how (can|do|would) (i|we|you)|how to|is there a way|way to|prop name|which prop|what prop|options|available|by default|wanna|want to|if (i|you|nobody|no one)|dont touch|don.t (set|pass|touch))\b/i;
  function propRead(q, names) {
    var best = null; names.slice(0, 5).forEach(function (name, ni) {
      var own = propWords(name), facts = factsOf(name).filter(function (x) { return x.k === 'prop'; }), ws = propWords(q).filter(function (w) { return w.length > 1 && own.indexOf(w) < 0 && !/^(the|a|an|of|to|in|on|is|are|do|does|did|can|could|i|it|its|my|we|you|be|for|from|and|or|if|what|which|how|there|way|one|any|got|get|make|want|wanna|need|use|set|prop|property|component|thing|instead|them|they|that|this|when|with|at|as|by|just|like|let|have|put|pls|please|so|not|dont|no|own|two|its|smth|something|user|people|availabl|tell|name|pass|number|goes|befor|whatever|else|give|given|choos|pick|giv|system|design|exist|when)$/.test(w); });
      var asksKinds = /\b(types|variants|states|statuses|kinds|styles|versions|looks)\b/i.test(q); if (asksKinds && !ws.length) ws = ['type'];
      if (!facts.length || !ws.length) return; var df = Object.create(null);
      facts.forEach(function (x) { x.p = x.text.split(' ')[0]; x.nw = propWords(x.p); x.vw = propWords(x.text.slice(x.p.length)); x.g = Object.create(null); x.nw.forEach(function (w) { (PROPAS.of[w] || []).forEach(function (g) { x.g[g] = 1; }); }); x.vg = Object.create(null); x.vw.forEach(function (w) { (PROPAS.of[w] || []).forEach(function (g) { x.vg[g] = 1; }); }); });
      var hit = function (x, w) { return x.nw.indexOf(w) >= 0 ? 1 : (PROPAS.of[w] || []).some(function (g) { return x.g[g]; }) ? 0.8 : x.vw.indexOf(w) >= 0 ? 0.75 : (PROPAS.of[w] || []).some(function (g) { return x.vg[g]; }) ? 0.55 : 0; };
      ws.forEach(function (w) { df[w] = facts.filter(function (x) { return hit(x, w) > 0; }).length; });
      var idf = function (w) { return (SHOWHIDE.test(w) ? 0.25 : 1) * (df[w] ? Math.log(1.5 + facts.length / df[w]) : 1.1); }, all = ws.reduce(function (s, w) { return s + idf(w); }, 0);
      facts.forEach(function (x) { var extra = x.nw.filter(function (w) { return own.indexOf(w) < 0 && !SHOWHIDE.test(w) && ws.indexOf(w) < 0 && !(PROPAS.of[w] || []).some(function (g) { return ws.some(function (v) { return (PROPAS.of[v] || []).indexOf(g) >= 0; }); }); }).length; x.s = ws.reduce(function (s, w) { return s + hit(x, w) * idf(w); }, 0) / all * Math.pow(0.88, extra) * Math.pow(0.93, ni); });
      var many = /\b(types|options|ways|variants|sides|states|statuses|kinds|sizes|which (type|state|side|kind|size))\b/i.test(q), onoff = /^(show|hide|is|has|with)[A-Z]/, asksOn = /\b(show|hide|hidden|visible|turn|enable|disable|can i|is there|without)\b/i.test(q);
      var asksNum = /\bhow (close|long|many|much|big|far|wide|tall|high|large|small|often|fast|slow|heavy|near|soon|quick\w*)\b|\b(milliseconds?|seconds?|ms|px|pixels?|number of|amount of)\b/i.test(q);
      facts.forEach(function (x) { if (many && /, one of /.test(x.html)) x.s *= 1.35; if (!asksOn && onoff.test(x.p)) x.s *= 0.85; if (asksNum) x.s *= /, a number\b|default is <code>-?\d[\d.]*<\/code>/.test(x.html) ? 1.25 : /, a (boolean|array|object|function)\b/.test(x.html) ? 0.6 : 1; });
      if (asksKinds) { var best0 = Math.max.apply(null, facts.map(function (x) { return x.s; })); if (best0 < 0.4) facts.forEach(function (x) { if (/, one of /.test(x.html) && /^(type|variant|state|status|style|kind|mode|look|appearance)$|(Type|Variant|State|Status|Style)$/.test(x.p)) x.s = 0.6; }); }
      facts.sort(function (a, b) { return b.s - a.s; }); if (facts[0].s > 0 && (!best || facts[0].s > best.s)) best = { s: facts[0].s, name: name, facts: facts };
    });
    return best;
  }
  function propTold(b, q) { var yes = /^\s*(does|do|is|are|can|has|have|could)\b/i.test(q || '') ? '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'Sim. ' : 'Yes. ') : '<p class="cc-ask-lead">'; var more = b.facts.slice(1).filter(function (x) { return x.s >= b.s * 0.8; }).slice(0, 2); return yes + b.facts[0].html + '</p>' + (more.length ? '<ul class="cc-ask-key">' + more.map(function (x) { return '<li>' + x.html + '</li>'; }).join('') + '</ul>' : ''); }
  // What happened, and when: the line of the history that says it, of the component or the family the question names.
  var PASTISH = /\b((latest|newest|last|recent) (fix|change|update|release)|when did|when was|since when|since|who (added|made|gave|fixed|changed|did|removed|renamed|brought|introduced)|renamed?|called before|used to|got (a |its |the |rid|renamed)|get its|lost|no longer|any ?more|fixed|sort(ed)?|deprecated|removed|gave|brought|introduced|which version|what version|previously|before it|happened|ever)\b/i;
  function pastRead(q, names) {
    var own = recordWords(names.join(' ')).concat(names.map(function (n) { return stemW(n.toLowerCase()); }), names.map(function (n) { return n.toLowerCase(); })), ws = recordWords(q).filter(function (w) { return !/^(chang|creat|introduc|releas|previous|start|complet|finish)/.test(w) && !/^(when|who|since|version|ever|get|got|gave|bring|brought|happen|sort|previous|before|called|call|current|now|date|day|introduc|add|ad|did|came|come|out|land|component|made|mad|first|quem|ultima|last|latest|recent|chang|alteracao|do|made|show|appear|arriv|built|build|creat|system|ship|releas)$/.test(w); }), rows = [], S = sameWords(), df = Object.create(null);
    names.forEach(function (n) { ((compByName(n) || {}).changelog || []).forEach(function (e) { var t = String(e.says || e.subject || ''); if (t) rows.push({ n: n, e: e, t: t, w: recordWords(t + ' ' + n) }); }); }); if (!rows.length) return null;
    var asks = ws.filter(function (w) { return own.indexOf(w) < 0; }), verb = /renam|called|name/i.test(q) ? /renam|now called|formerly|name/i : /lost|remov|rid|no longer|any ?more/i.test(q) ? /remov|delet|drop|without/i : /fix|sort|solv|used to/i.test(q) ? /fix|correct|solv|now/i : /deprecat/i.test(q) ? /deprecat|replac|instead/i : null; if (!asks.length && !verb) return null;
    var hit = function (x, w) { return x.w.indexOf(w) >= 0 ? 1 : w.length > 4 && x.w.some(function (y) { return y.length > 4 && (y.indexOf(w.slice(0, -1)) === 0 || w.indexOf(y.slice(0, -1)) === 0); }) ? 0.85 : (S.of[w] || []).some(function (g) { return x.w.some(function (y) { return (S.of[y] || []).indexOf(g) >= 0; }); }) ? 0.5 : 0; };
    asks.forEach(function (w) { df[w] = rows.filter(function (x) { return hit(x, w) > 0; }).length; });
    var idf = function (w) { return Math.log(1.6 + rows.length / (df[w] || 1)); }, all = asks.reduce(function (s, w) { return s + idf(w); }, 0) + (verb ? 1.2 : 0);
    rows.forEach(function (x) { x.s = (asks.reduce(function (s, w) { return s + hit(x, w) * idf(w); }, 0) + (verb && verb.test(x.t) ? 1.2 : 0)) / all; });
    rows.sort(function (a, b) { return b.s - a.s || String(b.e.date).localeCompare(String(a.e.date)); }); return { s: rows[0].s, rows: rows };
  }
  function pastTold(p) {
    var one = function (x) { var who = String(x.e.by || '').replace(/^Done by /, ''), v = x.e.version || x.e.tag || x.e.release; return pillLink(x.n) + ': ' + esc(x.t.replace(/^#\d+ - /, '')) + ' <span class="cc-ask-sub">' + esc([dayWritten(x.e.date), who, v].filter(Boolean).join(', ')) + '</span>'; }, more = p.rows.slice(1).filter(function (x) { return x.s >= p.s * 0.9 && x.t !== p.rows[0].t; }).slice(0, 2);
    var f0 = p.rows[0], w0 = String(f0.e.by || '').replace(/^Done by /, ''), v0 = f0.e.version || f0.e.tag || f0.e.release;
    return '<p class="cc-ask-lead">' + pillLink(f0.n) + ' ' + esc([dayWritten(f0.e.date), v0, w0].filter(Boolean).join(', ')) + '.</p><p class="cc-ask-key">' + esc(f0.t.replace(/^#\d+ - /, '')) + '</p>' + (more.length ? '<ul class="cc-ask-key">' + more.map(function (x) { return '<li>' + one(x) + '</li>'; }).join('') + '</ul>' : '');
  }
  // Whether it can be read, seen, tapped or reached: what the last check measured on that component, the nearest first.
  var SEENAS = [[/\b(contrast|readable|legible|hard to (see|read)|see|faint|dark|light|yellow|colou?rs?)\b/i, /contrast|colou?r/i], [/\b(tiny|small|text size|how small|letters?)\b/i, /small|text size|font|px/i], [/\b(tap|tapped|touch|target|large enough|big enough|press|finger)\b/i, /target|touch|24|44/i], [/\b(keyboard|tab key|focus|reach)\b/i, /keyboard|focus|tab/i], [/\b(colou?r only|colou?r alone|by colou?r)\b/i, /1\.4\.1|colou?r alone|only/i], [/\b(name|label|alt|picture|image|screen reader|announce\w*)\b/i, /name|label|alt|image/i]];
  var SEENISH = /\b(accessib\w*|a11y|wcag|contrast|readable|legible|hard to (see|read)|tiny|how small|tap(ped)?|large enough|big enough|tab key|keyboard|screen reader|by colou?r|colou?r (only|alone)|color-?blind)\b/i;
  function seenTold(q, names) {
    var got = null; names.slice(0, 4).some(function (n) {
      var c = compByName(n) || {}, is = ((c.a11y || {}).checked || {}).issues || [], find = (c.a11yFindings || []).map(function (e) { return { title: e.plain || e.what, fix: e.todo || '', details: [], plain: true }; }), all = is.concat(find); if (!all.length) return false;
      var want = SEENAS.filter(function (s) { return s[0].test(q); }); all = all.map(function (e, i) { var t = [e.title, e.kind, e.wcag].concat(e.details || []).join(' '); return { e: e, s: want.reduce(function (s, w) { return s + (w[1].test(t) ? 1 : 0); }, 0) - i * 0.01 }; }).sort(function (a, b) { return b.s - a.s; });
      if (want.length && all[0].s < 0.5) return false; got = { n: n, all: all }; return true;
    });
    if (!got) return ''; var say = function (x) { var e = x.e; return esc(String(e.title || '').replace(/^./, function (y) { return y.toUpperCase(); })) + ((e.details || []).length ? ': ' + esc(e.details.slice(0, 4).join(', ')) : '') + (e.wcag ? ' <span class="cc-ask-sub">' + esc(e.wcag) + '</span>' : ''); };
    return '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'A última verificação encontrou ' : 'The last check found ') + (got.all.length === 1 ? (LANG === 'pt' ? '1 problema em ' : '1 issue on ') : got.all.length + (LANG === 'pt' ? ' problemas em ' : ' issues on ')) + pillLink(got.n) + '.</p><ul class="cc-ask-key">' + got.all.slice(0, 3).map(function (x) { return '<li>' + say(x) + '</li>'; }).join('') + '</ul>' + (got.all[0].e.fix ? '<p class="cc-ask-key">' + esc(got.all[0].e.fix) + '</p>' : '');
  }
  // The words describe a component and ask something about it ("upload box, cap how many files"): the thing asked, of that
  // component, before the bare advice to use it.
  var ASKSABOUT = /\b(how (do|can|could|would|many|much)|what (would|happens|fires|gets|is inside|colou?r)|who|when (was|did)|which (version|events?|props?|options?)|is there a way|states?|options?|types?|sizes?|hide|show|set|cap|limit|max\w*|min\w*|default|pieces?|parts?|inside|chang\w*|touch\w*|test|renam\w*|added|lost|contrast|readable|figma|code|events?|props?|wanna|gonna)\b/i;
  function askedOf(q, name) {
    var c = compByName(name), en = LANG === 'pt' ? plainPT(ctx.asked || q) : q; if (!c || !(ASKSABOUT.test(en) || LANG === 'pt') || /\b(which|what|find me|suggest\w*|recommend\w*) (a |an |one |ds )?(component|field|control|button|card|chart)\b|\b(what|which) (should|can|could|do|would) (i|we|you) (use|pick|show)\b|\bwhat do you (suggest|recommend)\b/i.test(en)) return '';
    var ra = readAs(q, c), bad = /cc-ask-none|cc-ask-near/;
    if (ra && ra.c && ra.s >= 0.45 && ra.id !== 'purpose' && ra.id !== 'when' && !/^(hasprop|onlyfigma)$/.test(ra.id)) { var h = ra.id === 'created' ? createdAnswer(ra.c) : answerPick(ra.q); if (h && !bad.test(h) && !misfit(ra.q, h)) return h; }
    return recordedAnswer(q, name);
  }
  // The same question without its question words: "badge to show a status", "list with columns?"
  var MAYSHORT = /\b(suitable|good (for|enough)|right for|works? (if|for|when|as)|meant for|made for)\b|^\s*(?!how|what|which|who|where|when|why|does|do|is|are|can|que|qual)(\w+[ -]){1,4}(for|to|when|with|as|if)\s+\w/i;
  var PERMITS = /^\W*(do not|don.t|never|avoid|only|can|may|must not)?\W*(be )?us(e|ed|ing)\b/i;
  function mayAnswer(q, sure) {
    var used = /\bused?\b/i.test(q);
    if (!sure && !MAYI.test(q)) return ''; var name = namedIn(q)[0] || (sure && whoIsIt(q, true)[0]); if (!name) { var l = linkComps(splitName(q).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean))[0]; if (l && (l.whole || l.cov >= 0.6) && DOCS[l.c.name]) name = l.c.name; } if (!name) return '';
    var own = recordWords(name), S = sameWords(), t = ' ' + splitName(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '; S.phrases.forEach(function (p) { t = t.replace(p[0], p[1]); });
    var ws = jobWords(t).filter(function (w) { return own.indexOf(w) < 0 && !/^(ok|okay|fine|work|allow|legit|idea|right|appropriate|nah|yay|correct|safe|enough|instead|wrong|sense|belong|say|mean|call)$/.test(w); }); if (!ws.length) return '';
    var facts = factsOf(name).filter(function (x) { return /^(use|not|rule|part)$/.test(x.k) && !/^<|^figma name|when (not )?to use$/i.test(x.text.replace(/^\S+: /, '')) && !/^.{0,48}\b(token descriptions|figma structure)\b/i.test(x.text); }), df = Object.create(null); facts.forEach(function (x) { x.w = jobWords(x.text, true); x.g = Object.create(null); x.w.forEach(function (w) { df[w] = (df[w] || 0) + 1; (S.of[w] || []).forEach(function (g) { x.g[g] = 1; }); }); });
    var idf = function (w) { return Math.log(1.5 + facts.length / (df[w] || 1)); }, all = ws.reduce(function (s, w) { return s + idf(w); }, 0);
    facts.forEach(function (x) { x.n = 0; x.s = ws.reduce(function (s, w) { var m = x.w.indexOf(w) >= 0 ? 1 : (S.of[w] || []).some(function (g) { return x.g[g]; }) ? 0.65 : 0; if (m) x.n++; return s + m * idf(w); }, 0) / all * (x.k === 'not' ? 1.12 : x.k === 'part' ? 0.85 : 1) * (used && PERMITS.test(x.text) ? 1.25 : 1); });
    facts.sort(function (a, b) { return b.s - a.s; }); var top = facts[0]; if (!top || top.s < (ws.length === 1 ? 0.6 : 0.34)) return '';
    var other = facts.filter(function (x) { return x !== top && x.s >= top.s * 0.7; }).slice(0, 2);
    return '<p class="cc-ask-lead">' + top.html + '</p>' + (other.length ? '<ul class="cc-ask-key">' + other.map(function (x) { return '<li>' + x.html + '</li>'; }).join('') + '</ul>' : '') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Das orientações de ' : 'From the guidance of ') + pillLink(name) + '.</p>';
  }
  // Everything recorded about one component, one fact a line: its props with their values, events and slots, what its page says,
  // each change with its day, and what the accessibility check found. The question's own words, less the component's name, pick
  // the line that holds them; a line that holds too few of them is no answer.
  // A type said in words: a list of plain values is a choice, anything else its first kind
  function typeOf(type) {
    var parts = String(type || '').split('|').map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^(undefined|null)$/.test(x); });
    if (!parts.length) return ''; if (parts.length > 1 && parts.every(function (x) { return /^(['"].*['"]|-?\d+(\.\d+)?)$/.test(x); })) return ', one of ' + parts.slice(0, 20).map(function (x) { return '<code>' + esc(x.replace(/['"]/g, '')) + '</code>'; }).join(', ');
    return /^['"]/.test(parts[0]) ? ', ' + parts.slice(0, 8).map(function (x) { return esc(x.replace(/['"]/g, '')); }).join(' or ') : ', a ' + esc(parts[0]);
  }
  function ended(t) { t = String(t).replace(/\s+/g, ' ').trim(); return /[.!?]$/.test(t) ? t : t + '.'; }
  function factsOf(name) {
    var c = compByName(name) || {}, a = c.api || {}, L = c.intentLayer || {}, out = [], code = function (t) { return '<code>' + esc(String(t)) + '</code>'; }, add = function (k, text, html) { out.push({ k: k, text: text, html: html }); };
    (a.props || []).forEach(function (p) {
      var vals = (p.values || p.options || []).map(String), type = String(p.type || '');
      // Where the team wrote guidance, that is what is searched: a prop's own words are searched only where nothing else is written
      var says = p.description && !(DOCS[name] || {}).forWhat ? p.description : '';
      add('prop', p.name + ' ' + vals.join(' ') + ' ' + says, pillLink(name) + ' has ' + code(p.name) + (vals.length ? ', one of ' + vals.slice(0, 8).map(code).join(', ') : typeOf(type)) + (p.default != null && p.default !== '' ? '. Its default is ' + code(p.default) : '') + '.' + (says ? ' ' + inline(ended(says)) : ''));
    });
    var told = function (k, e) { var n = e.name || e; return e.description || ((a.says || {})[k] || {})[n] || ''; };
    (a.events || []).forEach(function (e) { var n = e.name || e, t = told('events', e); add('event', n + ' ' + t, pillLink(name) + ' emits ' + code(n) + '.' + (t ? ' ' + inline(ended(t)) : '')); });
    (a.slots || []).forEach(function (e) { var n = e.name || e, t = told('slots', e); add('slot', n + ' ' + t, pillLink(name) + ' has a ' + code(n) + ' slot.' + (t ? ' ' + inline(ended(t)) : '')); });
    // The examples written for it: what each shows is what the component can do
    ((c.storybookDocs || {}).examples || []).forEach(function (e) { var n = splitName(String(e.name || '')).trim(); if (!n || /^(default|playground|basic|primary|template)$/i.test(n)) return; var g = Object.keys(e.args || {}).slice(0, 4); add('example', n + ' ' + g.join(' '), pillLink(name) + ' has an example of it: “' + esc(n) + '”' + (g.length ? ', with ' + g.map(function (k) { return code(k) + ' ' + code(e.args[k]); }).join(', ') : '') + '.'); });
    [['whenToUse', 'use'], ['whenNotToUse', 'not'], ['mistakes', 'not'], ['limitations', 'not'], ['rules', 'rule']].forEach(function (s) { (L[s[0]] || []).forEach(function (t) { t = typeof t === 'string' ? t : t && (t.text || t.rule) || ''; if (t) add(s[1], t, inline(t.replace(/\s*\((must|should|may)\)\s*$/, ''))); }); });
    (c.changelog || []).forEach(function (e) { var t = e.says || e.subject || ''; if (t) { var who = String(e.by || '').replace(/^Done by /, ''); add('change', t + ' ' + monthOf(e.date), 'On ' + esc(dayWritten(e.date)) + (e.release ? ', in version ' + esc(String(e.release).replace(/^v/, '')) : '') + (who ? ', by ' + esc(who) : '') + ': ' + esc(t.replace(/^#\d+ - /, ''))); } });
    (c.a11yFindings || []).forEach(function (e) { if (e.plain || e.what) add('a11y', e.plain || e.what, esc(e.plain || e.what) + (e.todo ? ' ' + esc(e.todo) : '')); });
    (((c.a11y || {}).checked || {}).issues || []).forEach(function (e) { add('a11y', [e.title, e.kind, e.wcag, e.fix].concat(e.details || []).join(' '), esc(String(e.title || '').replace(/^./, function (x) { return x.toUpperCase(); })) + ': ' + esc((e.details || []).slice(0, 2).join(' · ')) + '. ' + esc(e.wcag || '') + '. ' + esc(e.fix || '')); });
    // What its page says beyond the usual parts, what Figma notes on it, and what the team decided about it
    (L.sections || []).forEach(function (s) { textLines(s.text).forEach(function (t) { add('part', (s.title || '') + ' ' + t, inline(t)); }); });
    ((c.guidance || {}).sections || []).forEach(function (s) { if (s.draft || /intent layer/i.test(s.from || '')) return; (s.text || []).forEach(function (t) { add(/not/i.test(s.key) ? 'not' : 'use', t, inline(t)); }); });
    ((c.partOf || {}).docs || []).forEach(function (t) { if (String(t).length >= 12) add(/^(do not|don't|never|as a replacement)/i.test(t) ? 'not' : 'part', t, inline(t)); });
    (c.annotations || []).forEach(function (t) { t = typeof t === 'string' ? t : t && t.text || ''; if (t) add('part', t, inline(t)); });
    (D.decisions || []).forEach(function (d) { if (d.component === name) add('decision', decisionText(d), decisionLine(d)); });
    // Where Figma and the code disagree, what is not built, the contract, and what moves
    (c.differences || []).concat((c.parity || {}).differ || []).forEach(function (e) { var t = e.plain || e.what; if (t) add('differ', t + ' ' + (e.check || ''), inline(t) + (e.todo ? ' ' + esc(e.todo) : '')); });
    ((c.parity || {}).notBuilt || []).forEach(function (e) { var t = typeof e === 'string' ? e : e.what || e.name || ''; if (t) add('differ', t + ' not built in code', inline(t) + ' is in Figma and not built in the code.'); });
    ((D.motion || {}).transitions || []).forEach(function (m) { if (m.component === name && m.ms != null) add('motion', m.change + ' ' + m.trigger + ' animation transition duration ms ' + m.easing, pillLink(name) + ' moves from ' + esc(m.change) + ' on ' + esc(m.trigger) + ' in ' + code(m.ms + 'ms') + (m.easing ? ', ' + esc(m.easing) : '') + (m.code ? '. The code ' + esc(m.code) : '') + '.'); });
    (((D.construction || {}).rules) || []).forEach(function (u) { (u.toFix || []).forEach(function (x) { if (x.component === name) add('differ', u.says + ' ' + x.value, esc(u.says) + ': not on ' + pillLink(name) + '. ' + esc((x.fix || {}).say || '')); }); });
    if (c.contract && (c.contract.props || []).length) add('contract', 'contract props ' + c.contract.props.join(' '), 'The contract of ' + pillLink(name) + ' holds ' + c.contract.props.length + ' props: ' + c.contract.props.map(code).join(', ') + '.' + (c.contract.href ? ' <a href="' + esc(c.contract.href) + '" target="_blank" rel="noopener">Open the contract</a>' : ''));
    var had = Object.create(null); return out.filter(function (x) { if (x.k !== 'change' && /\bcommit `?[0-9a-f]{7,}/i.test(x.text)) return false; var k2 = x.k + String(x.text).toLowerCase().replace(/\W+/g, ''); if (had[k2]) return false; had[k2] = 1; return true; });
  }
  function textLines(t) {
    return String(t || '').replace(/```[\s\S]*?(```|$)/g, '\n').split('\n').map(function (l) { return /^\s*#{1,6}\s|^\s*\|?[\s:|-]+\|?\s*$|\*\*draft/i.test(l) ? '' : (/^\s*\|.*\|\s*$/.test(l) ? l.split('|').map(function (x) { return x.trim(); }).filter(Boolean).join(': ') : l).replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').trim(); }).filter(function (l) { return l.length >= 12; }).map(function (l) { return l.length > 420 ? l.slice(0, 420).replace(/\s+\S*$/, '') + '…' : l; });
  }
  function decisionText(d) { return [d.title || d.what, d.why].filter(Boolean).join(' '); }
  function decisionLine(d) { return esc(d.what || d.title || '') + (d.why ? ' Why: ' + esc(d.why) : '') + ' <span class="cc-ask-sub">' + (LANG === 'pt' ? 'Decidido' : 'Decided') + (d.by ? (LANG === 'pt' ? ' por ' : ' by ') + esc(d.by) : '') + (d.at ? (LANG === 'pt' ? ', ' : ', ') + esc(dayWritten(d.at)) : '') + '</span>'; }
  // Everything written down anywhere, a line at a time: every component's record, the guidance of no one component (writing,
  // loading, colours, templates: D.askPages), the decisions and how the library is built. Asked last, when nothing else knew,
  // and only a line that holds most of what was asked is told, with where it stands.
  var BOOK = null, BOOKOF = null;
  // One spelling for a word: no accents, and "organised" as "organized"
  function oneSpelling(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z]{3,})is(e[sdr]?|ing|ations?)\b/g, '$1iz$2'); }
  function recordWords(t, both) { return Array.from(new Set(oneSpelling(splitName(String(t))).toLowerCase().replace(/colour/g, 'color').replace(/\bfull stops?\b|\bperiods? at the end\b|\bexclamation marks?\b|\bquestion marks?\b/g, 'punctuation').replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').replace(JOINED, function (m) { return joined(m, both); }).split(/\s+/).filter(function (w) { return w.length > 1 && !FACTSTOP.test(w); }).map(stemW))); }
  function theBook() {
    if (BOOK && BOOKOF === D) return BOOK; var out = [], df = Object.create(null), add = function (x) { x.w = recordWords(x.head + ' ' + x.text, true); if (x.w.length > 1) { x.set = Object.create(null); x.w.forEach(function (w) { x.set[w] = 1; df[w] = (df[w] || 0) + 1; }); out.push(x); } };
    (D.askPages || []).forEach(function (p) { p.lines.forEach(function (l) { add({ k: l[0], head: p.name + ' ' + l[1], text: l[2], html: inline(l[2]), page: p, part: l[1] }); }); });
    (D.components || []).forEach(function (c) { factsOf(c.name).forEach(function (x) { if (/^(use|not|rule|part|decision|motion|change)$/.test(x.k)) add({ k: x.k, head: c.name, text: x.text, html: x.html, comp: c.name }); }); });
    (D.decisions || []).forEach(function (d) { if (!d.component) add({ k: 'decision', head: d.page || '', text: decisionText(d), html: decisionLine(d) }); });
    (((D.construction || {}).rules) || []).forEach(function (u) { add({ k: 'built', head: 'how components are built', text: u.says, html: esc(u.says) + (u.of ? ': ' + u.follows + ' of ' + u.of + ' follow it.' : '.') }); });
    BOOKOF = D; return (BOOK = { lines: out, df: df, n: out.length });
  }
  function bookAnswer(q) {
    var B = theBook(); if (!B.n) return ''; var S = sameWords(), ws = recordWords(q); if (ws.length < 2) return '';
    var idf = function (w) { return Math.log(1 + B.n / (B.df[w] || 2)); }, all = ws.reduce(function (s, w) { return s + idf(w); }, 0), named = namedIn(q);
    var style = /\bhow (should|do|must|to|would)( i| we| you)? (write|format|spell|word|phrase)\b|\bpunctuation\b|\bcapital|\bsentence case\b|\bfull stop\b|\btone of voice\b/i.test(q), may = !named.length && /\b(acceptable|ok|okay|allowed|fine|must|should|can (i|we)|do (i|we) (have|need) to|never|always)\b/i.test(q); if (style) { ws = ws.filter(function (w) { return !/^(interfac|interface|app|system|screen|write|writ|format)$/.test(w); }); if (/\bdates?\b/i.test(q) && ws.indexOf('date') < 0) ws.push('date'); } if (may) ws = ws.filter(function (w) { return !/^(acceptabl|acceptable|allow|fine|okay|ok|show|must|alway|never)$/.test(w); }); all = ws.reduce(function (s, w) { return s + idf(w); }, 0) || 1;
    var kind = /\b(decid\w*|decisions?|agreed?|settled)\b/i.test(q) ? 'decision' : ASKSWHEN.test(q) ? 'change' : '';
    var hits = []; B.lines.forEach(function (x) {
      if (kind ? x.k !== kind : x.k === 'change') return; if ((style || may) && !x.page) return; if (named.length && x.comp && named.indexOf(x.comp) < 0) return;
      var got = 0, n = 0; ws.forEach(function (w) { var m = x.set[w] ? 1 : w.length > 4 && x.w.some(function (y) { return y.length > 4 && (y.indexOf(w.slice(0, -1)) === 0 || w.indexOf(y.slice(0, -1)) === 0); }) ? 0.85 : (S.of[w] || []).some(function (g) { return x.w.some(function (y) { return (S.of[y] || []).indexOf(g) >= 0; }); }) ? 0.5 : 0; if (m) { got += m * idf(w); if (m > 0.8) n++; } });
      if (n >= 2 || (n && style && ws.length === 1 && /writ|copy|format/i.test(x.head))) hits.push({ x: x, s: got / all * (0.86 + 0.14 * Math.min(1, ws.length / x.w.length)) * (x.page ? 1.04 : 1) * (style && /writ|copy/i.test(x.head) ? 1.15 : 1) * (style && /\d/.test(x.text) ? 1.05 : 1), n: n });
    });
    hits.sort(function (a, b) { return b.s - a.s; }); var t = hits[0]; if (!t || t.s < (style || may ? 0.58 : ws.length <= 3 ? 0.72 : 0.6)) return '';
    var from = t.x.page ? '<a href="' + esc(t.x.page.url || '#') + '" target="_blank" rel="noopener">' + esc(t.x.page.name) + '</a>' + (t.x.part ? ' · ' + esc(t.x.part) : '') : t.x.comp ? pillLink(t.x.comp) : esc(t.x.head), had = [t.x.html];
    var more = hits.slice(1).filter(function (h) { if (h.s < t.s * 0.88 || h.x.page !== t.x.page || h.x.comp !== t.x.comp || had.indexOf(h.x.html) >= 0) return false; had.push(h.x.html); return true; }).slice(0, 3);
    return '<p class="cc-ask-lead">' + t.x.html + '</p>' + (more.length ? '<ul class="cc-ask-key">' + more.map(function (h) { return '<li>' + h.x.html + '</li>'; }).join('') + '</ul>' : '') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Do que está escrito em ' : 'From what is written in ') + from + '.</p>';
  }
  // The questions a component's own data can answer, in their plain form: what is offered while a person types, and what
  // test/ask.test.mjs asks of every component. A question with nothing recorded behind it is never made.
  function questionsOf(c) {
    var p = (c.api || {}).props || [], L = c.intentLayer || {}, G = function (k) { return ((c.guidance || {}).sections || []).some(function (s) { return s.key === k && (s.text || []).length; }); }, out = [], add = function (id, on, prop) { if (on) out.push({ id: id, c: c, p: prop || '' }); };
    add('purpose', L.purpose || c.description); add('when', (L.whenToUse || []).length || G('whenToUse')); add('whennot', (L.whenNotToUse || []).length || G('whenNotToUse')); add('mistakes', (L.mistakes || []).length);
    add('props', p.length); add('events', ((c.api || {}).events || []).length); add('slots', ((c.api || {}).slots || []).length);
    add('usedby', (c.usedBy || []).length); add('last', (c.changelog || []).length); add('created', (c.changelog || []).some(function (x) { return x.at || x.date; })); add('match', c.parity || (c.differences || []).length); add('a11y', (c.a11y || {}).checked); add('code', (c.source || {}).file);
    p.forEach(function (x) { if (x['default'] != null && x['default'] !== '') add('default', true, x.name); });
    return out;
  }
  function sayOf(x, pt) { var k = ((window.CC_ASK_WAYS || {}).kinds || []).filter(function (k) { return k.id === x.id; })[0]; if (!k) return ''; var t = (pt ? (k.pt || [])[0] : '') || k.to; t = (pt ? t : t.replace(/\bi\b/g, 'I')).replace(/\bX\b/g, x.c.name).replace(/\bP\b/g, x.p); return t.charAt(0).toUpperCase() + t.slice(1).replace(/\?*$/, '') + '?'; }
  // While a person types: the plain questions nearest to the words so far, about the component they name.
  function suggestFor(text) {
    if (!D || !DOCS) return []; var pt = /[ãõçáéíóúâê]|\b(que|qual|quais|como|quando|quem|onde|não|para|uma?|devo|usar|do|da|posso)\b/i.test(text), t = splitName(String(text)).toLowerCase().replace(/[^a-z0-9à-ú]+/g, ' ').trim(); if (t.length < 3) return [];
    var toks = t.split(' '), hit = linkComps(toks).filter(function (x) { return x.whole || x.cov >= 0.6; }).slice(0, 2), used = Object.create(null);
    hit.forEach(function (h) { h.at.forEach(function (i) { used[i] = 1; }); }); var comps = hit.map(function (h) { return h.c; });
    if (!comps.length) { var low = String(text).trim().split(/\s+/).slice(-1)[0].toLowerCase().replace(/[^a-z0-9]/g, ''), flat = t.replace(/ /g, ''); if (low.length >= 3) comps = (D.components || []).filter(function (c) { var n = c.name.toLowerCase(); return n.indexOf(flat) === 0 || n.indexOf(low) === 0; }).slice(0, 2); if (comps.length) toks.forEach(function (w, i) { if (low.indexOf(w) >= 0 && i >= toks.length - 3 && (w.length < 3 || i === toks.length - 1 || low.indexOf(w) === 0)) used[i] = 1; }); }
    var ws = toks.filter(function (w, i) { return !used[i] && !/^(the|a|an|of|is|are|does|do|to|in|for|o|os|as|e|de|do|da|um|uma)$/.test(w); }), out = [];
    comps.forEach(function (c, ci) { questionsOf(c).forEach(function (x, i) {
      var k = ((window.CC_ASK_WAYS || {}).kinds || []).filter(function (k) { return k.id === x.id; })[0]; if (!k) return; var best = 0;
      [k.to].concat(k.ask, k.pt || []).forEach(function (a) { var aw = splitName(a.replace(/\bX\b/g, ' ').replace(/\bP\b/g, x.p)).toLowerCase().replace(/[^a-z0-9à-ú]+/g, ' ').trim().split(' '), n = 0; ws.forEach(function (w) { if (aw.some(function (y) { return y === w || (w.length > 2 && y.indexOf(w) === 0); })) n++; }); var s = ws.length ? n / ws.length + (n / aw.length) * 0.2 : 0.1; if (s > best) best = s; });
      if (ws.length ? best >= 0.5 : x.id !== 'default') out.push({ t: sayOf(x, pt), s: best - ci * 0.1 - i * 0.001 });
    }); });
    var had = Object.create(null), me = String(text).toLowerCase().replace(/\W/g, ''); return out.sort(function (a, b) { return b.s - a.s; }).filter(function (x) { var k = x.t.toLowerCase().replace(/\W/g, ''); if (!x.t || had[k] || k === me) return false; had[k] = 1; return true; }).slice(0, 4).map(function (x) { return x.t; });
  }
  // The components a question names outright, as names: written as they are, or every word of the name said together
  function namedIn(q) {
    var out = compsNamed(q).map(function (x) { return x.c.name; }).filter(function (n) { return n && DOCS[n]; });
    if (!out.length) linkComps(splitName(q).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)).forEach(function (l) { if (l.whole && DOCS[l.c.name]) out.push(l.c.name); });
    return out;
  }
  function monthOf(d) { return ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'][+String(d || '').slice(5, 7) - 1] || ''; }
  function dayWritten(d) { var m = String(d || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m[2] - 1] + ' ' + m[1] : ''; }
  var FACTSTOP = /^(component|does|have|has|get|got|when|what|which|where|who|how|why|did|the|and|for|with|from|that|this|there|was|were|are|can|could|should|would|will|use|used|using|its|you|your|our|tell|name|list|show|know|want|need|way|thing|something|anything|prop|property|event|slot|option|come|came|make|made|put|let|user|people|design|system|if|not|any|all|one|ever|still|since|first|last|time|day|date|change|changed|happen|happened|instead|just|like|about|into|out|off|some|wanna|gonna|limit|control|they|them|it|is|in|on|of|to|a|an|do|or|be|as|at|by|i|we|my|me)$/;
  function recordedAnswer(q, about) {
    var toks = splitName(q).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean), link = linkComps(toks)[0], exact = about || namedIn(q)[0], name = exact ? exact : link && (link.whole || link.cov >= 0.6) ? link.c.name : ''; if (!name) return '';
    var ownW = splitName(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').map(stemW).concat(exact || !link ? [] : link.at.map(function (i) { return stemW(toks[i]); }));
    var want = Array.from(new Set(toks.filter(function (w) { return w.length > 2 && !FACTSTOP.test(w); }).map(stemW))).filter(function (w) { return ownW.indexOf(w) < 0; }); if (!want.length) return '';
    var kind = ASKSWHEN.test(q) || /\bwho (added|fixed|changed|removed|renamed|made)\b|\b(fixed|happened|deprecated|renamed|revamped|added|removed)\b/i.test(q) ? 'change' : /\bevents?\b/i.test(q) ? 'event' : /\bslots?\b/i.test(q) ? 'slot' : /\bprops?\b|\bproperty\b/i.test(q) ? 'prop' : /\b(contrast|accessib\w*|a11y|wcag|screen reader|keyboard)\b/i.test(q) ? 'a11y' : /\b(decid\w*|decisions?|agreed)\b/i.test(q) ? 'decision' : /\b(animat\w*|transitions?|motion|how fast)\b/i.test(q) ? 'motion' : /\bcontract\b/i.test(q) ? 'contract' : /\b(figma\b.*\bcode|code\b.*\bfigma|mismatch\w*|out of (sync|step))\b/i.test(q) ? 'differ' : '';
    if (/\b(required|mandatory|all|every|list|how many) (the )?props\b/i.test(q)) return '';
    var every = factsOf(name), does = !kind && /^\s*(how (do|can|could|would) (i|we|you)|(can|could) (i|we|it|you)|is there a way|need |want |wanna )/i.test(q), facts = every.filter(function (x) { return does ? x.k === 'prop' : !kind || x.k === kind; }); if (!facts.length) return '';
    facts.forEach(function (x) { x.w = Array.from(new Set(splitName(x.text).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).map(stemW))); });
    var df = {}; want.forEach(function (w) { df[w] = facts.filter(function (x) { return x.w.indexOf(w) >= 0; }).length; });
    var weigh = function (w) { return df[w] ? Math.log(1.6 + facts.length / df[w]) : 2; }, all = want.reduce(function (s, w) { return s + weigh(w); }, 0);
    // A word counts in full, one that means the same for less, and a line about another component ("Use `X` only for…") says little of this one
    var S = sameWords(), said = plainTok(q), want2 = []; S.phrases.forEach(function (p) { if (p[0].test(said)) want2.push(String(p[1]).trim()); });
    facts.forEach(function (x) { x.got = want.filter(function (w) { return x.w.indexOf(w) >= 0; }); x.s = x.got.reduce(function (s, w) { return s + weigh(w); }, 0) / all;
      if (want2.some(function (g) { return x.w.some(function (w) { return (S.of[w] || []).some(function (i) { return (S.of[g] || []).indexOf(i) >= 0; }); }); })) x.s += 0.2;
      var oth = x.text.match(/^\s*Use `([A-Za-z][\w\/]*)`/); if (oth && compByName(oth[1]) !== compByName(name) && splitName(oth[1]).toLowerCase() !== splitName(name).toLowerCase() && String(q).toLowerCase().indexOf(splitName(oth[1]).toLowerCase().trim().split(' ')[0]) < 0) x.s *= 0.6; });
    facts.sort(function (a, b) { return b.s - a.s || a.w.length - b.w.length; });
    var top = facts[0], need = kind ? 0.45 : 0.6; if (top.s < need || (!kind && top.got.length < 2)) return '';
    var more = facts.slice(1).filter(function (x) { return x.k === top.k && x.s >= top.s * 0.85; }).slice(0, 2);
    return '<p class="cc-ask-lead">' + top.html + '</p>' + more.map(function (x) { return '<p class="cc-ask-key">' + x.html + '</p>'; }).join('') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Do que está registado sobre ' : 'From what is recorded about ') + pillLink(name) + '.</p>';
  }
  // Where the system itself lives: the links the page has (its Figma file, its code, its contracts)
  function linkAnswer(q) {
    if (!/\b(link|url|where|repo\w*|open|address)\b/i.test(q) || namedIn(q).length || /\bengine\b|\b(add|put|paste|give|set|need|change|send|report|bugs?|issues?)\b/i.test(q)) return '';
    var l = (D.links || []).filter(function (x) { return /figma/i.test(x.label) ? /\bfigma\b/i.test(q) && /\b(file|link|library|url)\b/i.test(q) : /repositor|code/i.test(x.label) ? /\b(repo\w*|code ?base|source code|code repository)\b/i.test(q) : false; })[0];
    return l && /^https?:/.test(l.url) ? '<p class="cc-ask-lead">' + esc(l.label) + ': <a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.url.replace(/^https?:\/\//, '')) + '</a></p>' : '';
  }
  // In doubt it asks instead of guessing: up to three questions it does answer, the nearest first, each one click away.
  // One that would itself end in "I don't know" is never offered.
  function gist(h) { var d = document.createElement('div'); d.innerHTML = h; var l = d.querySelector('.cc-ask-lead') || d; return l.textContent.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 90); }
  // The guidance's own lines, set as the answer's plain text. Whose they are is said once, in the quiet line at the end
  // (stampWhen); the team's words are never translated, so in Portuguese that line says when they are in English.
  function inEnglish(t) {
    var n = function (re) { return (String(t).match(re) || []).length; };
    return n(/\b(the|and|for|with|when|use|not|or|to|is|are|an|that|only|from|must|should|it)\b/gi) > n(/\b(que|não|para|uma?|com|dos?|das?|os|as|quando|usa|em|é|ou|se)\b/gi);
  }
  // The line that speaks of the thing asked the way the question does ("another modal"), when one alone does
  function closestLine(q, ls) {
    var pairs = function (t) { var w = splitName(String(t)).toLowerCase().replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' '), o = []; for (var i = 1; i < w.length; i++) if (w[i - 1].length > 3 && w[i].length > 3) o.push(stemW(w[i - 1]) + ' ' + stemW(w[i])); return o; };
    var qp = pairs(q), n = ls.map(function (l) { var p = pairs(l); return qp.filter(function (x) { return p.indexOf(x) >= 0; }).length; }), top = Math.max.apply(null, n), at = n.indexOf(top);
    return top > 0 && n.lastIndexOf(top) === at ? [ls[at]] : ls;
  }
  function ruleBlock(name, lines) {
    var en = LANG === 'pt' && inEnglish(plainAnswer(lines.join(' ')));
    return '<div class="cc-ask-rule cc-ask-key" data-of="' + esc(name) + '">' + lines.map(function (l) { return '<p' + (en ? ' lang="en"' : '') + '><span class="cc-ask-fact">' + l + '</span></p>'; }).join('') + '</div>';
  }
  // The components a "use A or B instead" line sends the person to, only when every one it names is the system's
  function insteadOf(l, own) {
    var m = String(l).replace(/[`*]/g, '').match(/(?:^|[;:,.] *|\binstead,? )use (?:an? |the )?([^.;:,()]+?)(?: components?)?(?: instead)?\s*\.?$/i); if (!m) return [];
    var got = m[1].split(/\s+or\s+|\s*\/\s*/i).map(function (n) { return (compByName(n.trim()) || {}).name || (n.trim().split(/\s+/).length <= 4 && saidWhole(n, (whoIsIt(n, true)[0] || '')) ? whoIsIt(n, true)[0] : ''); });
    return got.every(Boolean) && got.indexOf(own) < 0 ? got.filter(function (n, i) { return got.indexOf(n) === i; }) : [];
  }
  function writerOf(t) {
    var has2 = function (x) { return x && String(x).replace(/[`*]/g, '').replace(/\s+/g, ' ').indexOf(t) >= 0; }, own = function (c) { var L = c.intentLayer || {}, all = [c.description, L.purpose]; ((c.guidance || {}).sections || []).forEach(function (s) { all = all.concat(s.text || []); }); ['whenToUse', 'whenNotToUse', 'mistakes', 'rules'].forEach(function (k) { all = all.concat(L[k] || []); }); return all.some(has2); };
    return (ctx.comp && own(ctx.comp) ? ctx.comp : (D.components || []).filter(own)[0] || {}).name || '';
  }
  // In Portuguese an English line of the guidance is never the title: the title says whose words follow
  function ptTitle(html, q) {
    if (LANG !== 'pt' || /cc-ask-(none|near|rule)/.test(html)) return html;
    var d = document.createElement('div'); d.innerHTML = html; var l = d.querySelector(':scope > .cc-ask-lead'); if (!l || !inEnglish(l.textContent) || l.textContent.trim().split(/\s+/).length < 5) return html;
    var FROM = /\s*(?:Das orientações de|Do que está registado sobre|Do que está escrito em) (.+?)\.?\s*$/, all = Array.prototype.slice.call(d.children), s = all.filter(function (x) { return FROM.test(x.textContent) && /cc-ask-(sub|key)/.test(x.className); })[0], p = s && s.querySelector('[data-ask-go]');
    var name = p ? p.getAttribute('data-ask-go') : s ? s.textContent.match(FROM)[1].trim() : writerOf(l.textContent.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim()); if (!name) return html;
    // Only what the team wrote is quoted as theirs: a sentence of Ask's own names no writer, and is put in Portuguese after this
    // With its source under it, everything up to there is the team's words; with none, the first line alone
    var ls = [l.innerHTML]; if (s) all.slice(all.indexOf(l) + 1, all.indexOf(s) + 1).forEach(function (x) { if (x.tagName === 'UL') Array.prototype.forEach.call(x.children, function (y) { ls.push(y.innerHTML); }); else if (x !== s || !/cc-ask-sub/.test(x.className)) { var t = x.innerHTML.replace(/\s*(?:Das orientações de|Do que está registado sobre|Do que está escrito em) [\s\S]*$/, ''); if (t.trim()) ls.push(t); } x.remove(); });
    l.innerHTML = 'Sobre ' + (compByName(name) ? pillLink(name) : esc(name)); l.insertAdjacentHTML('afterend', ruleBlock(name, closestLine(q, ls))); return d.innerHTML;
  }
  // "Which one do I use?" and "may I?" are the two that read more than one way: the answer stands, and the next nearest are beside it
  function maybeOther(q, choice) {
    if (ENGINEISH.test(String(q).toLowerCase()) || /\b(my|mine|me)\b(?! (users?|customers?|app|page|screen|team|form))/i.test(q)) return false;
    return ASKSFOR.test(q) || NEEDISH.test(q) || CHOOSY.test(q) || ASKSONE.test(q) || (!choice && ASKSIF.test(q) && whoIsIt(q, true).length > 0);
  }
  // Other questions the same words may be asking: another component for the need, another thing of the component they speak of
  function otherReadings(q0, html) {
    var PT = LANG === 'pt', out = [], ways = ((window.CC_ASK_WAYS || {}).kinds || []), say = function (id, c, p) { var k = ways.filter(function (x) { return x.id === id; })[0]; if (!k || !c) return ''; return ((PT && (k.pt || [])[0]) || k.to).replace(/\bX\b/g, c).replace(/\bP\b/g, p || ''); };
    var add = function (t, s) { if (t) out.push({ t: t, s: s }); }, S = subjectOf(q0, html), nh = namedIn(q0).length || !maybeOther(q0, true) ? null : needHits(q0), at = S.name || S.who[0] || '', told = html && /^\s*(Use|Usa) /.test(plainAnswer(html)) ? leadName(html) || (plainAnswer(html).match(/^\s*(?:Use|Usa) (\S+)/) || [])[1] : '';
    if (nh) nh.hits.slice(0, 5).forEach(function (h, i) { if (h.d.name !== told && h.s >= nh.s * 0.5 && ((h.need || 0) >= 0.15 || h.job)) add(say('when', h.d.name), Math.min(1, h.s / (nh.s || 1)) - i * 0.01); });
    if (at) {
      cueKinds(masked(q0, at)).slice(0, 2).forEach(function (k) { add(say(k.k, at), 0.9); });
      var pr = propRead(q0, [at]); if (pr && pr.s >= 0.3) pr.facts.slice(0, 2).forEach(function (x, i) { if (x.s < 0.3) return; var one = /, one of /.test(x.html), dflt = /default is/.test(x.html); add(one ? say('values', at, x.p) : dflt ? say('default', at, x.p) : say('hasprop', at, x.p), 0.85 * x.s + 0.1 - i * 0.05); });
      if (ASKSIF.test(q0)) { add(say('whennot', at), 0.8); add(say('when', at), 0.7); }
    }
    return out.sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.t; });
  }
  function nearQuestions(q0, shown, more) {
    var out = [], PT = LANG === 'pt', add = function (t) { t = String(t || '').trim(); if (!t) return; t = t.replace(/\bi\b/g, PT ? 'i' : 'I'); t = t.charAt(0).toUpperCase() + t.slice(1).replace(/\?*$/, '') + '?'; if (out.indexOf(t) < 0 && t.toLowerCase().replace(/\W/g, '') !== String(ctx.asked || q0).toLowerCase().replace(/\W/g, '')) out.push(t); };
    var ra = readAs(q0), nr = needRead(PT ? ctx.asked || q0 : q0), floor = shown ? 0.34 : 0.2, needs = nr && nr.s >= (shown ? 0.3 : 0.2) && !(ra && ra.c && ra.s > nr.s) ? nr.hits : [];
    var told = shown && (/^\s*(Use|Usa) /.test(plainAnswer(more || '')) ? leadName(more) || (plainAnswer(more).match(/^\s*(?:Use|Usa) (\S+)/) || [])[1] : '');   // the one just told is not offered again
    needs.slice(0, ra && ra.s >= 0.3 ? 2 : 3).forEach(function (h) { add(PT ? 'quando devo usar o ' + h.d.name : 'when should I use ' + h.d.name); });
    ((ra && ra.tops) || []).filter(function (x) { return x.s >= floor; }).forEach(function (x) { add(x.say); });
    otherReadings(q0, more || '').slice(0, 6).forEach(add);
    var keep = {}, k; for (k in ctx) keep[k] = ctx[k];
    if (told) out = out.filter(function (t) { return !/^(when should i use|quando devo usar o) /i.test(t) || t.replace(/\?$/, '').split(' ').pop() !== told; });
    out = out.slice(0, 9).filter(function (t) { var h = ''; ctx.none = false; ctx.guess = false; ctx.meaning = true; try { h = PT ? answer(window.CC_ASK_PT.toEnglish(ctx.asked = t)) : answer(ctx.asked = t); } catch (e) {} for (k in ctx) delete ctx[k]; for (k in keep) ctx[k] = keep[k]; return h && !/cc-ask-none|cc-ask-near/.test(h) && !(shown && gist(h) === shown); }).slice(0, shown ? 2 : 3);
    return out;
  }
  // An answer the rules gave while the question reads, as a whole, like one of another kind: kept, with the other reading beside it.
  function doubts(ra) { return !!ra && ra.s >= 0.34; }
  function meanBlock(q0, shown, more) {
    if (ctx.meaning || ctx.refused) return ''; var list = nearQuestions(q0, shown, more); if (!list.length) return '';
    if (shown && /cc-ask-rule/.test(more || '')) { var use = /^\s*(No\. Use|Não\. Usa) /.test(plainAnswer(more)) ? (more.match(/data-ask-go="([^"]+)"/) || [])[1] : ''; return '<div class="cc-ask-mean cc-ask-key">' + follow(use ? [LANG === 'pt' ? 'Quando devo usar o ' + use + '?' : 'When should I use ' + use + '?'] : list.slice(0, 1)) + '</div>'; }   // a rule already answers: one way on, no second heading
    return '<div class="cc-ask-mean cc-ask-key"><p class="cc-ask-key">' + (shown ? (LANG === 'pt' ? 'Não era isto? Pode ser:' : 'Not what you asked? It may be:') : LANG === 'pt' ? 'Querias dizer:' : 'Did you mean:') + '</p>' + follow(list) + '</div>';
  }
  // What an answer opens with, and the words a question must hold for that to be what it asked. An answer that opens on
  // something nobody asked about is no answer: another reading is tried, and failing that an agent is offered.
  var OPENS = [
    [/^There is no approved guidance/, /\b(guid\w*|purpose|for\?|what is|when|should|use|used|avoid|rules?|how do i use|mistakes?|written|document\w*|do i|about)\b/i, /^(purpose|when|whennot|rules|mistakes)$/],
    [/last changed on|made the (last|latest) change|first recorded change/, /\b(chang\w*|updat\w*|when|who|since|history|last|latest|new|newest|recent\w*|version|release\w*|add(ed)?|made|creat\w*|built|fix\w*|modif\w*|touch\w*|happen\w*|lately|old|age|introduc\w*|appear\w*|implement\w*|work(ed)? on|made)\b/i, /^(last|created|recent)$/],
    [/takes \d+ props|has no prop for that/, /\b(props?|propert\w*|options?|param\w*|api|config\w*|set|accept\w*|takes?|choose|types?|variants?|sizes?|states?|colou?rs?|with(out)?|can|label\w*|icons?|how|doable|possible|rid|go|goes|turn|make)\b/i, /^(props|values|hasprop|default|required)$/],
    [/check found|issues? on |has no focus state/, /\b(accessib\w*|a11y|wcag|contrast|readable|read|see|large enough|big enough|issues?|problems?|keyboard|focus|tab|screen readers?|aria|tap|touch|tiny|small|health\w*|errors?|legible|colou?r|pass\w*|audit\w*|wrong with)\b/i, /^(a11y|a11ycount|sysa11y|mosta11y)$/],
    [/^\S+( \S+)? is used by |^No component uses|components? uses? /, /\b(us(e|es|ed|ing|age)|where|affect\w*|impact\w*|break\w*|depend\w*|notic\w*|contain\w*|inside|who|which|adopt\w*|products?|rel(y|ies)|built|reuse\w*|chang\w*|touch\w*|remov\w*|needs?|have|has|hold\w*)\b/i, /^(usedby|products|made|contains|unused)$/],
    [/^Import it and write/, /\b(code|import\w*|write|snippet|example|markup|syntax|html|vue|react|angular|lit|sample|implement|how do i (use|add)|tag|use|make)\b/i, /^(code|e-how)$/],
    [/ has Light and Dark themes/, /\b(themes?|dark|light|modes?|night|day|skins?)\b/i, /^(brands|status)$/],
    [/^\d+ of \d+ components match|has \d+ components\./, /\b(how|components?|status|health\w*|match\w*|many|system|state|overall|score|progress|coverage|parity|list|all|summary|overview|report)\b/i, /^(status|count|differ|sysproducts|noguide)$/],
    [/^It says /, /\b(says?|text|label|translat\w*|portuguese|english|word\w*|copy|called|language|string)\b/i, /^(tokens)$/],
    [/^Contract\./, /\bcontracts?\b/i, /^(contains)$/]
  ];
  function opensWrong(q, html, ra) {
    var t = html.replace(/<p class="cc-ask-sub cc-ask-read">.*?<\/p>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 170), low = String(q);
    return OPENS.some(function (o) { return o[0].test(t) && !o[1].test(low) && !(ra && ra.s >= 0.15 && o[2].test(ra.id)); });
  }
  // A plain question whose words are all spoken for: the rules answer it as they are
  function plainQ(ra, q) { return !!ra && !!ra.c && ra.s >= 0.85 && !/^(values|default|hasprop)$/.test(ra.id) && !(ra.id === 'created' && /\bprops?\b|\bget its\b/i.test(q)); }
  // What people shorten when they type in a hurry, written out before anything reads it
  var SHORT = { msg: 'message', msgs: 'messages', smth: 'something', sth: 'something', btn: 'button', btns: 'buttons', img: 'image', imgs: 'images', eur: 'euros', usd: 'dollars', pwd: 'password', bg: 'background', nav: 'navigation', w: 'with', wo: 'without', pls: 'please', cuz: 'because', ppl: 'people', num: 'number', desc: 'description', diff: 'difference', thru: 'through', comp: 'component', comps: 'components' };
  var LOWNAMES = null;
  function codeNames(q) {
    if (!LOWNAMES || LOWNAMES.of !== D) { LOWNAMES = { of: D, by: Object.create(null) }; (D.components || []).forEach(function (c) { var a = c.api || {}; (a.props || []).concat(a.events || [], a.slots || []).forEach(function (p) { var n = String(p.name || p); if (/[a-z][A-Z]/.test(n) && n.length >= 8 && !/\W/.test(n)) LOWNAMES.by[n.toLowerCase()] = n; }); }); }
    return String(q).replace(/\b[a-z]{8,}\b/g, function (w) { return LOWNAMES.by[w] || w; });
  }
  function longhand(q) { return codeNames(q).replace(/\b(nothing (but|except|other than))\b/gi, 'only').replace(/\b(there|what|how|where|that|who|it|here)s\b(?= (a|an|the|just|only|no|not|new|more|one|two|some|any|this|that|[a-z]+ing)\b)/gi, '$1 is').replace(/\b(is|does|do|did|ca|wo|should|would|could|are|was|has|have)nt\b/gi, function (m, a) { return ({ ca: 'can', wo: 'will' }[a.toLowerCase()] || a) + ' not'; }).replace(/\bw\/o\b/gi, 'without').replace(/\bw\/(?=\s|\w)/gi, 'with ').replace(/(^|[\s(])([a-z]{1,5})(?=[\s?.!,)]|$)/g, function (m, a, w) { return Object.prototype.hasOwnProperty.call(SHORT, w) ? a + SHORT[w] : m; }); }
  // A word the system's own pages use is no typo, however near it stands to another ("masked", "marked")
  function spelled(q) { var ft = fixTypos(q), B = theBook(); return ft.fixed.some(function (w) { return B.df && B.df[stemW(String(w[0]).toLowerCase())]; }) ? q : ft.q; }
  // ---------- settling the answer ----------
  // Every reader above answers in its own way, and each can be sure and wrong. So an answer is held to the question itself:
  // it has to account for the component the question names and for every other word in it that carries meaning. A word the
  // answer says nothing about is a question left open; a reader that explains it is preferred, and when none does, an agent
  // is offered. Nothing here knows a system, a product or a language model: it counts words.
  var IDLEW = null, ALLSAME = null;
  var IDLE = 'own enough sufficient a an the is are was were be been being am to of for in on at by with and or but if then than so as from into onto over under out up down off it its this that these those there here i we you they he she me my our your their us them do does did done can could should would will shall may might must have has had having get gets got getting make makes made making let lets want wants need needs like likes use uses used using what which who whom whose when where why how whats hows wheres thats theres ok okay please pls thanks thank hi hello hey just only also too very really quite rather pretty still yet already ever never always often sometimes usually normally actually basically simply exactly currently now today right away straight together alone itself themselves myself yourself anyway somehow maybe perhaps probably possibly sure certainly either neither both each every any some all none no not nor one ones thing things something anything everything nothing someone anyone everyone somebody anybody nobody people person user users customer customers client clients team teams designer designers developer developers dev devs say says said tell tells told know knows knew see sees seen look looks looking go goes going went come comes coming came take takes taking took give gives giving gave put puts putting keep keeps keeping kept happen happens happened mean means meant work works working worked try tries trying tried show shows showing shown display displays displayed displaying appear appears able about above across after again against along among around because before behind below beneath beside between beyond during except inside outside near since through throughout toward towards until unto upon via while within without whether though although however therefore thus hence else instead otherwise such same other others another more most less least much many few several lot lots bit kind kinds sort sorts type way ways case cases point good better best bad worse worst nice great fine proper properly correct correctly possible possibly available new old our ours mine yours his her hers him am im ive id youre were theyre dont doesnt didnt cant couldnt shouldnt wouldnt wont isnt arent wasnt werent havent hasnt hadnt lets thing stuff etc eg ie vs per whatever whichever whoever whenever wherever am been question answer ask asking asked wonder wondering curious quick quickly brief briefly short shortly long component components system design ds library question want wanna gonna gotta kinda sorta need exist exists existing there supposed suppose think thinking thought believe guess know say ask wants wanted needed uses makes lets going comes order so that such do i we';
  var LIGHT = /^(page|screen|app|field|value|item|element|control|part|piece|interfac|interface|ui|product|thing|content|data|info|informat|detail|option|setting|text|label|state|list|line|area|place|section|view|layout|box|block|code|figma|token|name|number|amount|size|color|style|look|form)$/;
  function sameAll() {
    if (ALLSAME) return ALLSAME; var S = { of: Object.create(null), phrases: [] }, G = window.CC_ASK_SAME || {}, all = (G.groups || []).concat(G.props || [], G.more || []);
    all.forEach(function (g, i) { g.forEach(function (t) { t = String(t).toLowerCase(); if (t.indexOf(' ') > 0) S.phrases.push({ t: t, first: ' ' + t.split(' ')[0], n: t.split(' ').length, re: new RegExp('(^| )' + t.split(' ').map(function (w) { return reEsc(w) + '(?:s|es|ed|ing)?'; }).join(' ') + '(?= |$)', 'g'), g: i }); else (S.of[stemW(t)] = S.of[stemW(t)] || []).push(i); }); });
    S.phrases.sort(function (a, b) { return b.n - a.n; });
    return (ALLSAME = S);
  }
  var NUMW = { january: 'jan', february: 'feb', march: 'mar', april: 'apr', june: 'jun', july: 'jul', august: 'aug', september: 'sep', sept: 'sep', october: 'oct', november: 'nov', december: 'dec', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', single: '1', twice: '2', double: '2', pair: '2', couple: '2' };
  function plainTok(t) { return ' ' + splitName(String(t)).toLowerCase().replace(/[’']/g, '').replace(/colour/g, 'color').replace(/[^a-z0-9#]+/g, ' ').trim() + ' '; }
  // A text as the units it is made of: its words by their stem, and the phrases that mean one thing, by the thing they mean
  function unitsOf(text) {
    var S = sameAll(), t = plainTok(text), units = [], used = [];
    S.phrases.forEach(function (p) { if (t.indexOf(p.first) < 0) return; p.re.lastIndex = 0; var m; while ((m = p.re.exec(t))) { var a = m.index + m[1].length, b = m.index + m[0].length; if (!used.some(function (u) { return a < u[1] && b > u[0]; })) { used.push([a, b]); units.push({ at: a, k: t.slice(a, b), stems: t.slice(a, b).split(' ').map(stemW), gs: [p.g] }); } if (p.re.lastIndex === m.index) p.re.lastIndex++; } });
    var re = /[a-z0-9#]+/g, m2; while ((m2 = re.exec(t))) { var a2 = m2.index; if (used.some(function (u) { return a2 >= u[0] && a2 < u[1]; })) continue; var w = NUMW[m2[0]] || m2[0], s = stemW(w); units.push({ at: a2, k: m2[0], stems: [s], gs: S.of[s] || [] }); }
    return units.sort(function (x, y) { return x.at - y.at; });
  }
  function saidIn(text) {
    var us = unitsOf(text), ev = { stems: Object.create(null), gs: Object.create(null), list: [] };
    us.forEach(function (u) { u.stems.forEach(function (s) { if (!ev.stems[s]) { ev.stems[s] = 1; ev.list.push(s); } }); u.gs.forEach(function (g) { ev.gs[g] = 1; }); });
    return ev;
  }
  function coveredBy(u, ev) {
    if (u.stems.every(function (s) { return ev.stems[s]; })) return 1;
    if (u.stems.length === 1 && u.stems[0].length > 4 && ev.list.some(function (y) { return y.length > 4 && (y.indexOf(u.stems[0].slice(0, -1)) === 0 || u.stems[0].indexOf(y.slice(0, -1)) === 0); })) return 0.9;
    if (u.gs.some(function (g) { return ev.gs[g]; })) return 0.8;
    return 0;
  }
  function plainAnswer(html) {
    var d = document.createElement('div'); d.innerHTML = html; Array.prototype.forEach.call(d.querySelectorAll('.cc-ask-handoff,.cc-ask-when,.cc-ask-mean,.cc-ask-from,.cc-ask-read,.cc-ask-suggest,.cc-ask-follow'), function (x) { x.remove(); });
    Array.prototype.forEach.call(d.querySelectorAll('p,li,dt,dd,a,div,code,h4,span'), function (x) { x.appendChild(document.createTextNode(' ')); });
    return d.textContent.replace(/\s+/g, ' ').trim();
  }
  // What a question asks, word by word: how much each word weighs, and which words only name the component
  function askParts(q) {
    if (!IDLEW) { IDLEW = Object.create(null); IDLE.split(' ').forEach(function (w) { IDLEW[stemW(w)] = 1; IDLEW[w] = 1; }); }
    var B = theBook(), N = B.n || 1, top = Math.log(1 + N), us = unitsOf(q), who = whoIsIt(q), own = Object.create(null), ordered = /\b(what|which|right|correct) order\b|\border of\b/i.test(q);
    who.slice(0, 3).forEach(function (n, ni) { splitName(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) { var s = stemW(w); if (own[s] == null) own[s] = ni; }); });
    Object.keys(ALIAS).forEach(function (a) { var s = stemW(ALIAS[a]); if (own[s] != null && own[stemW(a)] == null) own[stemW(a)] = own[s]; });
    us.forEach(function (u) {
      var idle = u.stems.every(function (s) { return IDLEW[s] || s.length < 2; });
      var df = Math.min.apply(null, u.stems.map(function (s) { return B.df[s] || 0; }));
      u.w = idle ? 0 : u.stems.length === 1 && LIGHT.test(u.stems[0]) ? 0.3 : df ? Math.max(0.45, Math.min(1, Math.log(1 + N / df) / top * 1.5)) : 1;
      u.own = u.stems.every(function (s) { return own[s] != null; });
      if (ordered && u.stems.length === 1 && u.stems[0] === stemW('order')) u.w = 0.7;
    });
    return { units: us, who: who };
  }
  // How much of the question an answer accounts for: 1 is all of it
  function accounts(P, html, more) {
    var text = plainAnswer(html), ev = saidIn(text + ' ' + (more && more.also || '')), lead = text.slice(0, 260).toLowerCase(), flat = lead.replace(/\s+/g, '');
    var about = P.who.filter(function (n) { return flat.indexOf(n.toLowerCase()) >= 0 || lead.indexOf(splitName(n).toLowerCase().trim()) >= 0; });
    var idn = null; if (about.length) { var c = compByName(about[0]) || {}, L = c.intentLayer || {}; idn = saidIn([about[0], L.purpose || '', c.description || '', c.figmaName || ''].join(' ')); }
    var all = 0, got = 0, miss = [];
    P.units.forEach(function (u) {
      if (!u.w) return; all += u.w;
      var c = coveredBy(u, ev); if (!c && u.own && about.length) c = 1; if (!c && idn) c = coveredBy(u, idn) ? 0.85 : 0;
      if (!c && more && more.cue && more.cue.indexOf(u) >= 0) c = 1;
      got += u.w * c; if (c < 0.5) miss.push(u.k);
    });
    return { r: all ? got / all : 1, miss: miss, about: about, all: all };
  }
  // The kinds of thing a question asks of one component, by the words that give each away, the surest first. The component
  // is read first and written "xx", so that "which components use xx" and "which components does xx use" stay apart. Each
  // kind is then asked again in its plainest form, which the rules above answer from the component's own record.
  var CANON = { slots: 'Which slots does X have?', events: 'Which events does X emit?', made: 'What is X made of?', usedby: 'Which components use X?', products: 'Which products use X?', code: 'Where is the code of X?', created: '', last: 'What was the last change to X?', a11y: 'What accessibility problems does X have?', built: 'Is X built in the code?', match: 'Does X match Figma?', tokens: 'Which tokens does X use?', whennot: 'When should I not use X?', when: 'When should I use X?', mistakes: 'What mistakes do people make with X?', required: 'Which props are mandatory in X?', props: 'Which props does X have?', purpose: 'What is X for?' };
  // How a proper answer of each kind opens: an answer that opens so is kept, and a plain form answered otherwise is not taken
  var KINDOPEN = { slots: /\bslots?\b/i, events: /\bemits?\b|\bevents?\b/i, made: /\bis built (with|from)\b|\buses no other component\b/i, usedby: /\bcomponents? uses?\b|\bno component uses\b|\bis used by .*\bcomponents? of the system\b|\bno use of\b|\bbuilt from it\b|\bno product uses\b/i, products: /\bproducts? uses?\b|\bno product uses\b|\bproducts? and \d+ components? use\b/i, code: /\bis in \S+\.\w+/i, created: /\bfirst recorded change\b/i, last: /\blast change\b|\blatest changes?\b/i, a11y: /\bcheck found\b|\bWCAG\b|\bno issue\b/i, built: /\bis built in the code\b|\bisn.t built\b|\bin Figma only\b/i, match: /\bmatches Figma\b|\bdiffers from Figma\b/i, tokens: /\btokens?\b/i, whennot: /^don.t use\b/i, mistakes: /\bmistakes\b/i, required: /\bneeds? (no|\d+) props?\b/i, props: /\btakes \d+ props?\b|\bhas no props\b/i };
  var CUESRC = [
    ['slots', ['\\bslots?\\b', '\\b(my|our|your) own (content|markup|html)\\b', '\\bcustom (content|markup|html)\\b', '\\bplaces? .{0,20}\\bfill\\b', '\\b(insert|inject|pass|put|place|drop|add) (my |our |your |custom |arbitrary |any |other )?(own )?(content|markup|html|components?|elements?) (in|into|inside)\\b']],
    ['events', ['\\bevents?\\b', '\\bemits?\\b', '\\bemitted\\b', '\\b(does|do|will|would) S fire\\b', '\\bfires\\b', '\\bfired\\b', '\\bcallbacks?\\b', '\\blisten(ers?| for| to)\\b', '\\b(tell|tells|notify|notifies) (my|the|our|your) (code|app|page|parent)\\b', '\\blets? (my|the|our|your) (code|app|page|parent) know\\b', '\\b(what|which) (does|do) S (emit|fire|trigger|dispatch|send)\\b', '\\bhow (do|can|will|would) (i|we|my code|the parent|the page) (know|tell|detect|find out|get notified|get told|react|respond|catch|handle|hear) (when|that|if|about)\\b']],
    ['products', ['\\b(which|what|any|some|how many) (of (the|our) )?(products?|apps?|projects?)\\b', '\\bproducts? (use|using|that use)\\b', '\\b(used|needed|adopted|consumed|shipped) (by|in) (any |which |what |our |the |some )?(products?|apps?|projects?)\\b']],
    ['usedby', ['^\\s*(what|which)( other| else)? (is|are|gets?) (built|made|composed) (with|from|of|on|using|out of|on top of) S\\b', '\\b(which|what|who) (other |else )*(components?|ones?|parts?|places?|screens?|things?)? ?(also )?(use|uses|using|contain|contains|include|includes|have|has|embed|embeds|wrap|wraps|rely on|relies on|depend on|depends on|need|needs|import|imports|reuse|reuses|hold|holds) S\\b', '\\b(which|what) (other )?(components?|ones?) (is|are) (built|made|composed) (with|from|on|using|out of|on top of) S\\b', '\\bS (is |are |gets? |get )?(used|reused|needed|imported|embedded|nested) (by|in|inside|anywhere|elsewhere|where)\\b', '\\bwhere (else )?(is|are|do|does|did|in|across) (the library |the system |the ds )?(is |are )?S (used|reused|appear|appears|show up|shows up|nested|embedded)\\b', '\\bwhere .{0,30}\\b(is|are) S (re ?used|used)\\b', '\\b(change|changing|touch|touching|edit|editing|modify|modifying|update|updating|remove|removing|delete|deleting|rename|renaming|break|breaking|alter|altering|refactor|refactoring|drop|dropping|deprecate|deprecating) S\\b.{0,70}\\b(affect|affected|affects|break|breaks|impact|impacted|impacts|happen|happens|notice|notices|safe|risk|risky|else|hit)\\b', '\\b(affect|affected|affects|break|breaks|impact|impacted|impacts|hit)\\b.{0,40}\\b(if|when) .{0,20}\\b(change|touch|edit|modify|update|remove|delete|rename)\\w* S\\b', '\\b(dependents?|parents?|consumers?|users?|usages?) of S\\b', '\\b(have|has|with|hold|holds|holding) S (inside|in it|in them|within|there inside|nested)\\b', '\\bS (inside|nested in|embedded in) (which|what|other)\\b', '\\bwho( is|s)? (using|pulling in|importing) S\\b', '\\b(list|show|give|name|find|tell me|any|all|every)( me)?( all| every)?( the| of the)? (other )?(components?|ones?|parts?|places?) (that |which |who )?(use|uses|using|contain|contains|include|includes|have|has|embed|embeds|rely on|depend on|need|needs|import|imports) S\\b', '\\bwhat (else )?breaks\\b', '\\bS re ?used\\b', '\\bre ?used?\\b.{0,20}\\bS\\b', '\\b(inside|in|within|under|by) (which|what) (other |else )*(components?|ones?|places?|parts?|screens?)\\b.{0,30}\\bS\\b', '\\b(where|which|who)\\b.{0,60}\\bS (is |are |gets? )?(used|reused|nested|embedded|included|found|placed)\\s*$', '\\bwhat (else )?(uses|contains|includes|depends on|relies on|embeds|wraps|needs|imports|pulls in) S\\b', '\\bwho (depends|relies) on S\\b', '\\bS (used|in use) (anywhere|somewhere|elsewhere|at all)\\b', '\\bimpact of (changing|removing|editing|touching|renaming|deleting) S\\b', '\\bwhere (can|do|would|could) (i|we) (find|see|spot) S (used|in use|being used)\\b']],
    ['made', ['\\b(which|what) (other |smaller |child |sub |nested )*(components?|parts?|pieces?|building blocks|elements?) (does|do|is|are|make|makes) S (use|uses|rely on|relies on|depend on|depends on|contain|contains|include|includes|need|needs|have inside|hold|holds|built|made|composed|up)\\b', '\\b(which|what) (other |smaller )*(components?|parts?|pieces?) (make up|are inside|are in|sit inside|go into|compose|form) S\\b', '\\bS (is |are )?(built|made|composed|assembled|put together) (with|of|from|out of|up of|using)( what| which| other| another| any)?$', '\\bwhat (is|are) S (built|made|composed) (with|of|from|out of)\\b', '\\b(what|which components?|which other components?) (is |are )?S (made|built|composed) (up )?(of|with|from)\\b', '\\bS (use|uses|rely on|relies on|depend on|depends on|contain|contains|include|includes|consist of|consists of|is made up of|need|needs) (which|what|any|other|another)\\b', '\\b(open(ed)? up|inside of|under the hood of|internals of|anatomy of|breakdown of|parts of|pieces of|composition of|children of|dependencies of|contents of|structure of|ingredients of) S\\b', '\\b(does|do) S (use|contain|include|rely on|depend on|need) (any|other|another|some)\\b', '\\bS\\b.{0,24}\\b(which|what) (other |smaller )*(components?|parts?|pieces?) (does|do) (it|they) (use|rely on|depend on|contain|include|need)\\b', '\\bsub ?components?\\b', '\\bbuilding blocks\\b', '\\bunder the hood\\b', '\\bwhat (sits|lives|is|are) (in|inside|within) S\\s*$', '\\bwhats (inside|in) S\\b', '\\bwhat does S (consist of|contain|include|wrap|embed|rely on|depend on|have inside|hold|use)\\b', '\\b(components?|parts?|pieces?) (inside|within|that make up|making up) S\\b', '\\bS (children|dependencies|composition|anatomy|internals|building blocks)\\s*$', '\\bS (consists? of|is composed of|comprises?)\\b']],
    ['match', ['\\bmatch(es|ing)? (the |its )?figma\\b', '\\b(in|out of) sync\\b', '\\bsame (as|in) (in )?(the )?figma\\b', '\\bdiffer(s|ences?)? (from|with|between|to) (the )?(figma|code|design)\\b', '\\bfigma (and|vs|versus) (the )?code\\b', '\\bcode (and|vs|versus|drift\\w*|differ\\w*|stray\\w*|diverge\\w*) .{0,20}\\bfigma\\b', '\\bdrift\\w*\\b', '\\bup to date with figma\\b', '\\bdiverge\\w*\\b', '\\bhow (far|close) is S (from|to) (the )?(figma|design)\\b', '\\bS\\b.{0,24}\\b(agree|aligned|consistent|faithful|true|identical|equal) (with|to) (the )?(figma|design)\\b', '\\bparity\\b']],
    ['code', ['\\bwhere (is|are|does|do|can i find|do i find) (the )?(code|file|source|implementation|vue file) (of|for|to|behind)? ?S\\b', '\\bwhere (does|do|is|are) S (live|lives|sit|sits|located|defined|implemented|declared|coded)\\b', '\\b(file|path|folder|directory|source|vue file|import path|filename|location) (of|for|to|behind) S\\b', '\\bS (file|path|vue file|source file|filename|file path)$', '\\bwhich file\\b', '\\b(where in|in which) (the )?(repo\\w*|codebase|folder|directory)\\b', '\\b(vue|source) file\\b', '\\bfile ?path\\b', '\\bwhere (can|do|could) (i|we) (find|see|open|look at|read) (the )?(code|source|implementation|file) (of|for|behind)\\b', '\\bS (source|code) (file|location|path)\\b']],
    ['created', ['\\bwhen (was|were|did|has) .{1,60}\\b(added|created|introduced|released|born|first|arrive|arrived|come out|came out|land|landed|ship|shipped|appear|appeared|join|joined|start|started|implemented|built|made)\\b', '\\bsince when\\b', '\\bhow (old|long ago|long has)\\b', '\\b(which|what) (version|release) .{0,60}\\b(add|added|introduce|introduced|brought|bring|came|come|arrive|arrived|first|shipped|ship|landed|land|appear|appeared|out|got)\\b', '\\b(in|since|from) (which|what) (version|release)\\b', '\\b(added|created|introduced|released|came out|arrived|landed|shipped|born) when\\b', '\\bfirst (added|appeared|released|shipped|version|introduced|showed up|implemented|built|created|commit|release)\\b', '\\bhow new\\b', '\\b(creation|birth|release|added) date\\b', '\\bwho (first |originally |initially )?(created|implemented|added|introduced|wrote|coded|developed|started|authored)\\b', '\\b(originally|initially) (implemented|built|made|created|added|introduced|coded|developed|written|shipped|released)\\b', '\\b(origin|origins|inception|introduction|first version|initial version) of S\\b', '\\bwhen did (we|you|they) (add|create|introduce|build|ship|get|start)\\b', '\\bage of S\\b']],
    ['last', ['\\b(last|latest|most recent|newest) (change|changes|update|updates|fix|fixes|edit|edits|commit|modification|thing|things|release|work|touch)\\b', '\\b(last|recently|lately|latest) (changed|updated|touched|modified|edited|fixed)\\b', '\\b(changed|updated|modified|touched|edited|fixed) (lately|recently|last|most recently)\\b', '\\bwho (last )?(changed|touched|updated|modified|edited|worked on|made the last)\\b', '\\bchange ?log\\b', '\\bwhat (has |have |had )?(changed|been changed|happened)\\b', '\\bwhats? (is |was )?(new|different)\\b', '\\bany (recent |new )?(changes|updates|news)\\b', '\\brevamp\\w*\\b', '\\bhistory of\\b', '\\bwhen (was|were|did) S\\b.{0,24}\\b(last|latest|most recently)\\b', '\\b(recent|latest|last|newest) (work|activity|changes|updates|commits|edits|fixes) (on|to|in|for|of) S\\b', '\\bhas S (changed|been (changed|updated|touched|modified|edited))\\b', '\\bS (changes|updates|history|changelog|activity|commits)\\s*$', '\\bwho (is|was) (the )?last (person |one )?(to|who|that) (touch|change|edit|update|modify|work)\\w*\\b']],
    ['a11y', ['\\baccessib\\w*\\b', '\\ba11y\\b', '\\bwcag\\b', '\\bscreen ?readers?\\b', '\\bkeyboard (use|users?|navigation|access|only|trap)\\b', '\\bcolou?r ?blind\\w*\\b', '\\b(aria|alt text|assistive|voice ?over|talkback)\\b']],
    ['built', ['\\b(built|coded|implemented|developed|available|ready|done|shipped) (yet|already|in (the )?code)\\b', '\\b(in|into) (the )?code (yet|already|or (only|just))\\b', '\\b(only|just) (in|exists? in|lives? in) figma\\b', '\\bfigma only\\b', '\\bready (to use|for use|or no|or not|yet)\\b', '\\b(has|have) S been (built|coded|implemented|developed)\\b', '\\b(is|are) S (built|coded|implemented|developed)( yet| already)?$', '\\bexists? (in|only in) (the )?(code|figma)\\b', '\\bis there (already )?(any )?(vue |react |angular )?code for S\\b', '\\b(vue|react|angular) (code|component|version|implementation) (for|of) S\\b', '\\bcan (i|we) (already )?use S (yet|already|now|today)\\b', '\\bS\\b.{0,12}\\b(built|coded|implemented|developed|ready|available) (yet|already|or not)\\b']],
    ['tokens', ['\\b(which|what|list|all) (design )?(tokens|variables|css vars?|css variables)\\b', '\\b(tokens|variables) (does|do|used|behind|bound|it uses|they use)\\b', '\\bS (tokens|variables|css vars?)\\s*$']],
    ['required', ['\\b(which|what) (props?|properties|attributes|parameters|fields)\\b.{0,30}\\b(required|mandatory|compulsory|obligatory|must)\\b', '\\b(required|mandatory|compulsory) (props|properties|attributes|parameters)\\b', '\\bwhat (must|do) (i|we) (have to |need to )?(pass|set|give|provide|supply) (to|for|on|in)\\b']],
    ['whennot', ['\\bwhen (should|do|would|must) (i|we|you) ?(not|never)\\b', '\\bwhen (shouldnt|should not|not to)\\b', '\\b(in|on) (which|what) (situations?|cases?|scenarios?|occasions?) (should|do|must) (i|we|you) ?(not|never|avoid)\\b', '\\b(situations?|cases?|scenarios?) .{0,20}\\b(not|never|avoid)\\b', '\\bnot should i\\b', '\\bshould (i|we) not (use|resort|pick|reach)\\b', '\\bwhen (is|are) S (not|wrong|a bad|the wrong)\\b', '\\b(avoid|avoided)\\b', '\\bbad (idea|fit|choice)\\b', '\\bnot (the best|a good|the right|recommended|suitable|appropriate)\\b', '\\bwrong (choice|component|tool|fit|pick)\\b']],
    ['mistakes', ['\\b(common )?(mistakes?|pitfalls?|gotchas?|misuses?|misused|anti ?patterns?)\\b']],
    ['when', ['\\bwhen (should|do|would|can|must) (i|we|you|one) (use|pick|choose|go for|reach for|apply)\\b', '\\bwhen to use\\b', '\\bwhen (is|are) S (the right|right|appropriate|a good|suitable|recommended|the best)\\b', '\\bright (time|moment|case|situation) (to|for)\\b', '\\b(in|on) (which|what) (cases?|situations?|scenarios?)\\b', '\\buse cases?\\b']],
    ['props', ['\\b(which|what|list|all|show me) (the )?(props|properties|attributes|parameters)\\b', '\\b(props|properties|attributes|parameters|api) (of|for|does|do|on) S\\b', '\\bS (props|properties|api|attributes|parameters)\\s*$', '\\bwhat can (i|we) (configure|customi[sz]e|set|tweak) (on|in|for|with) S\\b', '\\bhow (configurable|customi[sz]able) is S\\b']],
    ['purpose', ['^what (is|are) T (for|used for|good for|meant for|intended for|designed for|there for)$', '^what (does|do) T do$', '^(what is )?the (purpose|point|job) of T$', '^why (do we have|does) T( exist)?$', '^what (is|are) T$', '^(tell me about|describe|explain) T$']]
  ], CUEKIND = null;
  // Asked where a part goes, or which states or values something has: never a question about which component to take
  var NOCHOICE = /\bwhere (do|does|should|must) (the|its|their|my|our) [^?]*\b(belong|go|sit|stand|live)s?\b|^\s*(which|what) (states?|values?|sizes?|types?|variants?|options?) (can|does|do|could|may) /i;
  var CHOOSY = /\b(which|what) (component|one|control|element|field|widget)s? (should|do|can|would|could|to|is best|fits?|suits?|lets?|shows?|is for)\b|\bwhat (should|do|can|would|could) (i|we|you) (use|pick|choose|go with|reach for|show)\b|\bwhat do you (recommend|suggest)\b|\bis there (a|an|any) (component|way)\b|\bwhich one\b|\bwhat (do )?i use\b/i;
  function cueKinds(mq) {
    if (!CUEKIND) CUEKIND = CUESRC.map(function (k) { return [k[0], new RegExp(k[1].join('|').replace(/T/g, '(?:the |a |an |our |this |that )?xx(?: component| components)?').replace(/S/g, '(?:\\w+ ){0,3}?xx(?: \\w+){0,2}?'))]; });
    var out = []; CUEKIND.forEach(function (k) { var m = k[1].exec(mq); if (m) out.push({ k: k[0], rest: mq.slice(0, m.index) + ' ' + mq.slice(m.index + m[0].length) }); }); return out;
  }
  // The question in plain lower-case words, with the words that name the component written "xx"
  function masked(q, name) {
    var t = String(q).replace(/\b(one[- ]time|single[- ]use)[- ](password|code|pin)s?\b/gi, 'otp').replace(/\b(verification|sms)[- ]codes?\b/gi, 'otp'), id = new RegExp('(^|[^A-Za-z0-9])' + reEsc(name) + '(?![A-Za-z0-9])', 'i');
    if (id.test(t)) return plainTok(t.replace(id, '$1 zqz ')).replace(/\bzqz\b/g, 'xx').replace(/\s+/g, ' ').trim();
    var own = splitName(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stemW);
    return plainTok(t).trim().split(/\s+/).map(function (w) { return own.indexOf(stemW(ALIAS[w] || w)) >= 0 ? 'xx' : w; }).join(' ').replace(/\bxx( xx)+\b/g, 'xx');
  }
  function saidWhole(q, name) {
    var t = plainTok(String(q).replace(/\b(one[- ]time|single[- ]use)[- ](password|code|pin)s?\b/gi, 'otp').replace(/\b(verification|sms)[- ]codes?\b/gi, 'otp')).trim().split(/\s+/).map(function (w) { return stemW(ALIAS[w] || w); });
    return splitName(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stemW).every(function (w) { return t.indexOf(w) >= 0; });
  }
  // One reader's answer, asked aside: what it leaves behind is kept only if its answer is the one that goes out
  function aside(fn) {
    var keep = {}, after = {}; Object.keys(ctx).forEach(function (k) { keep[k] = ctx[k]; }); ctx.meaning = true; ctx.guess = false; ctx.none = false; ctx.written = false; ctx.clarify = null;
    var h = ''; try { h = fn() || ''; } catch (e) { h = ''; }
    Object.keys(ctx).forEach(function (k) { after[k] = ctx[k]; delete ctx[k]; }); Object.keys(keep).forEach(function (k) { ctx[k] = keep[k]; });
    if (!h || /cc-ask-(none|near)/.test(h) || after.clarify) return null; after.meaning = keep.meaning; return { html: h, ctx: after };
  }
  function took(c) { Object.keys(c.ctx).forEach(function (k) { ctx[k] = c.ctx[k]; }); ctx.guess = false; ctx.none = false; return c.html; }
  function canon(kind, name, q) {
    var c = compByName(name); if (!c) return null;
    if (kind === 'created') return aside(function () { return createdAnswer(c); });
    // "What is built from X" keeps its own plain form: the components that hold X, never the products first
    var t = kind === 'usedby' && q && HOLDS.test(q) ? 'Which components are built from X?' : CANON[kind]; return t ? aside(function () { return answerPick(t.replace('X', name)); }) : null;
  }
  // How an answer opens, with the names, the code and the figures in it left out: two answers of one kind open alike
  function opening(html) {
    var d = document.createElement('div'); d.innerHTML = html; Array.prototype.forEach.call(d.querySelectorAll('[data-ask-go],a,code'), function (x) { x.textContent = ' '; });
    var p = d.querySelector('.cc-ask-lead') || d; return (p.textContent || '').toLowerCase().replace(/\b[\w.]+\.[a-z]+\b/g, ' ').replace(/\d+/g, ' ').replace(/[^a-z ]+/g, ' ').trim().split(/\s+/).filter(function (w) { return w.length > 1 && !/^(yes|no|its|the|all|and|of|to|on|in|is|are|by|from|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/.test(w); }).slice(0, 6);
  }
  function alike(a, b) { var x = opening(a), y = opening(b); if (!x.length || !y.length) return false; var n = x.filter(function (w) { return y.indexOf(w) >= 0; }).length; return n / Math.max(x.length, y.length) >= 0.5; }
  function waitingName(w) { var k = String(w).toLowerCase(); return (((D.notAgreed || {}).waiting) || []).map(function (s) { return String(s).replace(/\s*\(.*$/, ''); }).filter(function (n) { return n.toLowerCase() === k; })[0] || ''; }
  function waitingIn(q) { var t = plainTok(q), best = ''; (((D.notAgreed || {}).waiting) || []).forEach(function (s0) { var n = String(s0).replace(/\s*\(.*$/, ''), w = splitName(n).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (w.indexOf(' ') > 0 && t.indexOf(' ' + w + ' ') >= 0 && !compByName(n) && n.length > best.length) best = n; }); return best; }
  function notBuiltYet(n) { return '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'Não: <code>' + esc(n) + '</code> ainda não está construído no código. Só existe no Figma.' : 'No: <code>' + esc(n) + '</code> isn’t built in the code yet. It is in Figma only.') + '</p>'; }
  function speaksOf(html, name) { var d = document.createElement('div'); d.innerHTML = html; var t = (d.textContent || '').toLowerCase(); return t.replace(/\s+/g, '').indexOf(name.toLowerCase()) >= 0 || t.replace(/\s+/g, ' ').indexOf(splitName(name).toLowerCase().trim()) >= 0; }
  // The component an answer opens on
  function leadName(html) {
    var d = document.createElement('div'); d.innerHTML = html; var p = d.querySelector('.cc-ask-lead') || d.querySelector('p') || d;
    var hit = ''; Array.prototype.some.call(p.querySelectorAll('[data-ask-go],a,code'), function (x) { var c = compByName(x.getAttribute('data-ask-go') || (x.textContent || '').trim()); if (c) hit = c.name; return !!c; }); return hit;
  }
  // The words of a question that are neither its component nor its kind: what an answer to it still has to speak of
  function restOf(text) {
    if (!IDLEW) askParts('x');
    return unitsOf(text.replace(/\bxx\b/g, ' ')).filter(function (u) { return !u.stems.every(function (s) { return IDLEW[s] || s.length < 2; }) && !(u.stems.length === 1 && LIGHT.test(u.stems[0])); });
  }
  // What the team's written pages say, line by line: the line that accounts for most of what a question asks. A line is
  // read with the heading it stands under, and a question that asks for a figure is answered only by a line that has one.
  var WRITTEN = null, WRITTENOF = null;
  // What a token points to, asked by its path or by its words.
  var POINTSQ = /\bpoints? to\b|\balias\w*\b|\brefer\w*\b|\bprimitive\b|\bbased on\b|\bresolves? to\b/;
  function pointsTo(v) {
    var al = (v.aliases || []).filter(function (x, i, a) { return x && a.indexOf(x) === i; }), PT = LANG === 'pt', many = (v.modes || []).length > 1;
    return '<p class="cc-ask-lead"><code>' + esc(v.figma) + '</code>' + (PT ? ' aponta para ' : ' points to ') + al.map(function (x) { return '<code>' + esc(x) + '</code>'; }).join(PT ? ' e ' : ' and ') + '.</p>' + (al.length === 1 && many ? '<p class="cc-ask-key">' + (PT ? 'O mesmo em todos os modos.' : 'The same in every mode.') + '</p>' : '');
  }
  function pageLines() {
    if (WRITTEN && WRITTENOF === D) return WRITTEN; var out = [];
    (D.askPages || []).forEach(function (p) { var heads = Object.create(null); p.lines.forEach(function (l) {
      var text = String(l[2] || ''); if (text.replace(/[^A-Za-z0-9]+/g, '').length < 6) return;
      var hk = p.name + ' ' + (l[1] || ''); out.push({ page: p, part: l[1] || '', k: l[0], text: text, ev: saidIn(text), hv: heads[hk] || (heads[hk] = saidIn(hk)) });
    }); });
    WRITTENOF = D; return (WRITTEN = { lines: out, n: out.length });
  }
  var ASKSFIGURE = /^\W*(?:\w+\W+){0,3}how (many|much|long|often)\b|[,;:?!.] *(?:and |so |but )?how (many|much|long|often)\b|\b(maximum|minimum|max|min) (number|amount|count|of)\b|\bat (most|least)\b|\bno more than\b|\bnumber of\b|\b(max|maximum|limit)\s*\??\s*$/i, HASFIGURE = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|single|none|xs|sm|md|lg|xl|xxl)\b/i;
  var ASKSFORMAT = /\bformat\w*\b|\bhow (do|should|must|would) (we|i|you) (write|show|display|format|spell|word|phrase|abbreviate)\b|\b(written|write|spelled|spell|pattern|formula|template|example|abbreviat\w*)\b/i;
  var ASKSSAMPLE = /\b(formula|template|pattern|placeholder|example|sample|wording)\b/i, SAMPLE = /^[^:`]{2,48}: *`[^`]+`\W*$/;
  var REALFMT = /\d|`[^`]*\b(d{1,2}|m{2,4}|y{2,4}|hh|ss)\b[^`]*`|\bx{3,}\b/i;
  function pageRead(q, P) {
    var G = pageLines(); if (!G.n) return null; P = P || askParts(q);
    var fig = ASKSFIGURE.test(q), fmt = ASKSFORMAT.test(q), hits = [];
    var us = P.units.filter(function (u) { return u.w > 0 && !(u.stems.length === 1 && /^(write|writ|written|wrote|spell|spelt|spelled|phrase|phrased|word|worded|formula|template|pattern|sample)$/.test(u.stems[0])); }), all = us.reduce(function (s, u) { return s + u.w; }, 0); if (!all || !us.length) return null;
    G.lines.forEach(function (l) {
      var got = 0, own = 0, open = false; us.forEach(function (u) { var c = coveredBy(u, l.ev), h = c ? 0 : coveredBy(u, l.hv) * 0.6; if (c) own += u.w; got += u.w * Math.max(c, h); if (!c && !h && (u.own || u.w >= 0.9)) open = true; });
      if (open || own / all < 0.34) return;   // a word that names the subject, or a rare one, that the line never speaks of: not its answer
      if (fig && !HASFIGURE.test(l.text)) return; var s = got / all * (fig ? 1.04 : 1); if (fmt) s *= ASKSSAMPLE.test(q) && SAMPLE.test(l.text) ? 1.2 : REALFMT.test(l.text) ? 1.08 : 0.8;
      if (/^(no|none|n\/a|tbd|todo)\b/i.test(l.text) || /\?\s*$/.test(l.text)) s *= 0.7;
      hits.push({ l: l, s: s * (0.94 + 0.06 * Math.min(1, us.length / Math.max(1, l.ev.list.length))) });
    });
    hits.sort(function (a, b) { return b.s - a.s; });
    return hits.length ? { s: hits[0].s, next: hits[1] ? hits[1].s : 0, hits: hits.slice(0, 6) } : null;
  }
  // The part of a page whose heading is what the question asks about ("card number format", under Card Number): its own
  // lines in their order, the ones that say more of the question first.
  function partRead(q, P) {
    var G = pageLines(); if (!G.n) return null; P = P || askParts(q); var parts = Object.create(null), best = null, asked = plainTok(q);
    var us = P.units.filter(function (u) { return u.w > 0 && !(u.stems.length === 1 && /^(write|writ|written|wrote|spell|spelt|format|formatt|word|phrase|style|formula|interfac|together|ui|screen|app)$/.test(u.stems[0])); }), all = us.reduce(function (s, u) { return s + u.w; }, 0); if (!all) return null;
    G.lines.forEach(function (l) { if (!l.part) return; var k = l.page.name + '|' + l.part; (parts[k] = parts[k] || { page: l.page, part: l.part, hv: saidIn(l.part), lines: [] }).lines.push(l); });
    Object.keys(parts).forEach(function (k) {
      var x = parts[k], got = us.reduce(function (s, u) { return s + u.w * coveredBy(u, x.hv); }, 0) / all; if (got < 0.8) return;
      var heads = x.part.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2 && !/^(and|the|for|with)$/.test(w); }), said = heads.filter(function (w) { return asked.indexOf(' ' + w.replace(/s$/, '')) >= 0; }).length / (heads.length || 1), s = got * (0.6 + 0.4 * said);
      if (s >= 0.8 && (!best || s > best.s)) best = { s: s, x: x };
    });
    if (!best) return null;
    var hits = best.x.lines.map(function (l, i) { return { l: l, s: us.reduce(function (s, u) { return s + u.w * coveredBy(u, l.ev); }, 0) / all - l.ev.list.length * 0.004, i: i }; }).sort(function (a, b) { return Math.abs(b.s - a.s) > 0.05 ? b.s - a.s : a.i - b.i; });
    return { s: 1, next: 0, hits: hits.slice(0, 4), part: true };
  }
  // Nothing else knew, and one line of the team's pages says every word that matters, at least two of them as they are asked
  function pageFirst(q) {
    q = String(q).replace(/\b(buttons?|belongs?)\b/gi, ' ');
    if (ENGINEISH.test(String(q).toLowerCase()) || /\b(my|mine|me)\b/i.test(q) || namedIn(q).length || PASTISH.test(q) || ASKSFOR.test(q) || CHOOSY.test(q)) return '';
    var P = askParts(q), pr = pageRead(q, P); if (!pr || pr.s < 0.62) return '';
    var ev = pr.hits[0].l.ev, exact = P.units.filter(function (u) { return u.w >= 0.3 && coveredBy(u, ev) >= 0.9; }); if (pr.s < (exact.length > 2 ? 0.62 : 0.72) || exact.length < 2 || !exact.some(function (u) { return u.w >= 0.45; }) || P.units.some(function (u) { return u.w >= 0.6 && !coveredBy(u, ev) && !coveredBy(u, pr.hits[0].l.hv); })) return '';
    ctx.guess = false; ctx.none = false; return pageTold(pr);
  }
  function pageTold(pr) {
    var t = pr.hits[0], had = [t.l.text], from = '<a href="' + esc(t.l.page.url || '#') + '" target="_blank" rel="noopener">' + esc(t.l.page.name) + '</a>' + (t.l.part ? ' · ' + esc(t.l.part) : '');
    var more = pr.hits.slice(1).filter(function (h) { if (!pr.part && h.s < t.s * (h.l.part === t.l.part ? 0.55 : 0.9) || h.l.page !== t.l.page || had.indexOf(h.l.text) >= 0) return false; had.push(h.l.text); return true; }).slice(0, 3);
    return '<p class="cc-ask-lead">' + inline(t.l.text) + '</p>' + (more.length ? '<ul class="cc-ask-key">' + more.map(function (h) { return '<li>' + inline(h.l.text) + '</li>'; }).join('') + '</ul>' : '') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Do que está escrito em ' : 'From what is written in ') + from + '.</p>';
  }
  // A question about how the team writes or formats something, or one that asks for a figure, is answered by the written
  // line that says it, whatever else its words resemble.
  var STYLEQ = /\b(punctuat\w*|full stops?|commas?|capital\w*|upper ?case|lower ?case|sentence case|title case|abbreviat\w*|acronyms?|tone of voice|wording)\b|\bhow (do|should|must|would|to) (we |i |you |one )?(write|format|spell|word|phrase|abbreviate)\b|\bhow (should|must|are|is) [^?]{2,60} (written|formatted|spelled|spelt|worded|phrased|abbreviated)\b|\b(format|formats|formatting|formatted|formula)\b/i, TEXTSTYLEQ = /\b(text|type|font) (style|scale)s?\b/i, MEASUREQ = /\b(size|line ?height|weight|px|pixels?|values?|tokens?)\b/i;
  function writtenRule(q, html, bad, named) {
    var style = STYLEQ.test(q) || (TEXTSTYLEQ.test(q) && !MEASUREQ.test(q)), fig = ASKSFIGURE.test(q), howw = !style && !namedIn(q).length && /^\s*how (?:do (?:i|we|you)|to|should (?:i|we|you)|can (?:i|we|you)|must (?:i|we|you)) (group|split|separate|space|mask|shorten|truncate|round|sort|order|label|name|title|punctuate|represent|break)\b/i.test(q) ? String(q).replace(/^\s*how (?:do (?:i|we|you)|to|should (?:i|we|you)|can (?:i|we|you)|must (?:i|we|you)) \w+ /i, '') : ''; if (!style && !fig && !howw) return '';
    if (/\b(my|mine|me)\b/i.test(q) && !style) return '';   // a person's own affairs are in no page
    var pr = (style && partRead(q)) || (howw && partRead(howw)) || ((style || fig) && pageRead(q)) || null; if (!pr) return '';
    var lead = plainAnswer(html).slice(0, 260), top = pr.hits[0].l.text.replace(/[`*]/g, '').replace(/\s+/g, ' '), isWritten = /From what is written in|Do que está escrito em/.test(html);
    if (!bad && lead.replace(/\s+/g, ' ').indexOf(top.slice(0, 40)) >= 0) return '';   // already this line
    var need = bad ? (style ? 0.55 : 0.6) : style ? (isWritten ? ((REALFMT.test(top) && !REALFMT.test(lead)) || (ASKSSAMPLE.test(q) && SAMPLE.test(pr.hits[0].l.text)) ? 0.55 : 2) : 0.6) : HASFIGURE.test(lead) ? 2 : isWritten ? 0.7 : named ? 2 : 0.75;
    // The line found first never says the word the question turns on, and this one does
    if (need > 1 && isWritten) { var said = saidIn(lead), P = askParts(q); if (P.units.some(function (u) { return u.w >= 0.9 && !coveredBy(u, said) && coveredBy(u, pr.hits[0].l.ev); })) need = 0.55; }
    if (pr.s < need) return '';
    ctx.guess = false; ctx.none = false; return pageTold(pr);
  }
  // A question that asks for a component and names none. Either it says so ("which component…", "what should I use…"), or it
  // is a short phrase with no question in it ("modal to share a link"): then every word must be one the system's own
  // guidance holds, none may belong to another kind of question, and none may name a prop of the component picked.
  var ASKSFOR = /\b(which|what) (component|one|control|element|field|widget|button|card|modal|dropdown|input|chart|stepper|picker)s? (should|do|can|would|could|to|is best|fits?|suits?|lets?|shows?|is for|for|is made|is meant)\b|\bwhat (should|do|can|would|could) (i|we|you) (use|pick|choose|go with|reach for|show|take)\b|\bwhat (do|would) you (recommend|suggest|use|pick)\b|\bis there (a|an|any) (component|way)\b|\bwhich one\b|\bwhat (do )?i use\b|\b(suggest|recommend) (a |one |me )?(a )?(component|something)\b|\bfind me (a|the|some) component\b|\bwhat (fits|suits|works)\b|\bgot anything\b|\bwhat do we (already )?have for\b|[-–,;:.] ?(which|what) component\s*[?.]*\s*$|\bwhich component\b|\bwhat can (i|we) use\b|\bwhat (is|s) the (right|best) (component|thing)\b|\b(what|which) (is the )?component (for|to)\b|\bwhat lets\b|\bwhich use$|\bwhat can explain\b|\bwhich (field|control|component) fits\b/i;
  var ASKSFORSOFT = /\bwhat should (appear|be shown|show up|be displayed|be used|we show|we use|i show|we display|i display|go there)\b|\bwhat (do|would|should) (we|i|you) (show|display|put|present)\b|\bhow (do|should|would|can) (i|we) (show|display|present) (a|an|the|some|several|many|one|two|\d)\b|\bis (meant|made|right|best) for\b/i;
  var LEADQ = /^(what|whats|which|how|why|when|where|who|whose|is|are|was|were|does|do|did|can|could|should|would|will|has|have|tell|list|give|explain|describe|define)\b/i;
  var OTHERKIND = /\b(tokens?|variables?|css|colou?rs?|hex|px|pixels?|rem|radius|spacing|padding|margin|font|shadow|versions?|release[sd]?|changelog|changed|renamed|new name|old name|history|commit|engine|audit|figma|built|props?|slots?|events?|emit\w*|default|format|rules?|guidelines?|wcag|contrast|accessib\w*|install\w*|config\w*|how many|count)\b/i;
  var NAMEW = null;
  function needShaped(q, top) {
    if (ASKSFOR.test(q) || ASKSFORSOFT.test(q)) return 'asks';
    var t = String(q).trim(); if (LEADQ.test(t) || t.split(/\s+/).length > 14 || OTHERKIND.test(t) || cueKinds(plainTok(t).trim()).length) return '';
    if (!NAMEW) { NAMEW = Object.create(null); (D.components || []).forEach(function (c) { splitName(c.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) { NAMEW[stemW(w)] = 1; }); }); }
    var J = jobLines(), S = sameWords(), tt = plainTok(t); S.phrases.forEach(function (p) { tt = tt.replace(p[0], p[1]); });
    var ws = jobWords(tt), unknown = ws.filter(function (w) { return !J.df[w] && !S.of[w] && !NAMEW[w] && !/^\d+$/.test(w); });
    if (!ws.length || unknown.length > (ws.length - unknown.length >= 4 ? 1 : 0)) return '';
    var own = Object.create(null); ((compByName(top) || {}).api || {}).props && compByName(top).api.props.forEach(function (p) { splitName(p.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) { if (w.length > 3 && !/^(show|hide|with|has|is|label|text|title|value|type|size|name|data|item|items|list|option|options)$/.test(w)) own[stemW(w)] = 1; }); });
    if (ws.some(function (w) { return own[w] && !NAMEW[w]; })) return '';
    return 'short';
  }
  // Which component holds another is a fact of how they are built, never a choice between them
  var HOLDSQ = /\b(contains?|includes?|wraps?|embeds?|nests?|draws|is (made|built) (of|from|with|on)|are (made|built) (of|from|with|on))\b/i;
  function chosen(q, html, bad) {
    if (NOCHOICE.test(q)) return '';
    if (/^\s*<p class="cc-ask-lead">(Use|Usa) /.test(html)) return '';
    var nh = needHits(q), top = nh && nh.hits[0]; if (!top || !top.d) return '';
    var shape = needShaped(q, top.d.name); if (!shape || (!bad && HOLDSQ.test(q))) return '';
    var s1 = top.s, s2 = nh.hits[1] ? nh.hits[1].s : 0, agree = !bad && leadName(html) === top.d.name;
    var fire = bad ? s1 >= (shape === 'asks' ? 0.29 : 0.33) : agree ? s1 >= 0.25 : s1 >= (shape === 'asks' ? 0.35 : 0.4) && (s1 - s2 >= 0.05 || s1 >= 0.45);
    if (!fire) return '';
    ctx.guess = false; ctx.none = false; ctx.comp = compByName(top.d.name) || ctx.comp;
    return whichAnswer(q, nh.hits.map(function (x, i) { return { d: x.d, s: 100 - i, need: true }; }));
  }
  // The last word on an answer. `html` is what the readers above gave; what comes back is that, a better-founded answer, or
  // the plain "I don't know" that offers an agent.
  // Who the question is about and what it asks of it, read once for every step below
  function subjectOf(q, html, comp0) {
    var bad = /cc-ask-(none|near)/.test(html), cur = bad ? '' : leadName(html) || (ctx.comp && ctx.comp.name && (ctx.comp !== comp0 || speaksOf(html, ctx.comp.name)) ? ctx.comp.name : '');
    // A name written as the code writes it is the subject, whatever else the words resemble
    var ids = (String(q).match(/\b[a-z]+(?:[A-Z][a-z0-9]+)+\b|\b[A-Za-z]+\/[A-Za-z]+\b/g) || []).filter(function (w) { return compByName(w) || waitingName(w); });
    var who = whoIsIt(q), named = namedIn(q), nw = function (n) { return splitName(n).trim().split(/\s+/).length; };
    var name = ids.length === 1 && compByName(ids[0]) ? compByName(ids[0]).name : LANG === 'pt' && cur ? cur : who[0] && saidWhole(q, who[0]) && (!cur || cur === who[0] || nw(who[0]) > nw(cur)) ? who[0] : cur && (who.indexOf(cur) >= 0 || named.indexOf(cur) >= 0) ? cur : named[0] || (!bad && who.slice(0, 3).filter(function (n) { return speaksOf(html, n); })[0]) || '';
    // A component the words describe and do not name, when what is asked is a part of it and not which one to use
    var described = false; if (!name && cur && !bad && !ids.length && !ASKSFOR.test(q) && !CHOOSY.test(q)) { var dk = cueKinds(plainTok(q).trim()); if (dk.length && /^(slots|events|required|props)$/.test(dk[0].k)) { name = cur; described = true; } }
    var mq = name ? masked(q, name) : '';
    return { bad: bad, cur: cur, ids: ids, who: who, named: named, name: name, mq: mq, described: described, kinds: name ? cueKinds(mq) : [] };
  }
  // What one component's own record says of what was asked, when nothing else knew: the line of it that holds the words
  // of the question that are not its name. Told only when it is a line of its guidance, holds two of those words or more
  // and leaves no weighty one out, or nearly none.
  var VERBQ = /^\s*(?:can|could|may|should|does|do|will|is|are) (?:people|users?|someone|customers?|i|we|you|they|it|(?:the|an?|its) \w+) (\w+)/i;
  function ownLine(q, name) {
    var c = compByName(name); if (!c || PASTISH.test(q)) return '';
    var P = askParts(q), ownW = Object.create(null); splitName(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) { ownW[stemW(w)] = 1; });
    var us = P.units.filter(function (u) { return u.w > 0 && !u.own && !u.stems.every(function (s) { return ownW[s]; }); }); if (us.length < 2) return '';
    var facts = factsOf(name).filter(function (x) { return x.k !== 'change' && x.k !== 'contract' && !/\bcommit `?[0-9a-f]{7,}/i.test(x.text); }), pur = (c.intentLayer || {}).purpose; if (pur) facts.push({ k: 'purpose', text: String(pur), html: inline(String(pur)) }); if (!/\b(figma|layers?|structure|tokens?|variables?)\b/i.test(q)) facts = facts.filter(function (x) { return !/^.{0,48}\b(token descriptions|figma structure)\b/i.test(x.text); }); if (!facts.length) return '';
    facts.forEach(function (x) { x.ev = saidIn(x.text); });
    var vb = (String(q).match(VERBQ) || [])[1], vs = vb && vb.length > 3 ? stemW(vb.toLowerCase()) : '', verbal = vs ? facts.filter(function (x) { return x.k !== 'purpose' && x.ev.stems[vs]; }) : []; if (verbal.length) facts = verbal;
    us.forEach(function (u) { var df = facts.filter(function (x) { return coveredBy(u, x.ev) > 0; }).length; u.wc = u.w * (df ? Math.log(1.6 + facts.length / df) : 1.2); });
    var all = us.reduce(function (s, u) { return s + u.wc; }, 0);
    facts.forEach(function (x) { var got = 0, n = 0, open = 0; us.forEach(function (u) { var cv = coveredBy(u, x.ev); got += u.wc * cv; if (cv >= 0.8) n++; else if (u.w >= 0.9) open++; }); x.s = got / all; x.n = n; x.open = open; });
    facts.sort(function (a, b) { return b.s - a.s; }); var t = facts[0];
    if (!/^(use|not|rule|part|purpose)$/.test(t.k) || t.n < 2 && !verbal.length || !(t.open === 0 || t.s >= (verbal.length ? 0.34 : 0.75))) return '';
    var more = facts.slice(1).filter(function (x) { return x.k === t.k && x.s >= t.s * 0.9 && x.html !== t.html; }).slice(0, 2);
    ctx.guess = false; ctx.none = false; ctx.comp = c;
    return '<p class="cc-ask-lead">' + t.html + '</p>' + more.map(function (x) { return '<p class="cc-ask-key">' + x.html + '</p>'; }).join('') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Do que está registado sobre ' : 'From what is recorded about ') + pillLink(name) + '.</p>';
  }
  // "Can I use the password field for a one-time code?": the one the words describe is asked by its name, and its guidance says yes or no
  var USEFOR = /^\s*(?:can|could|may|should) (?:i|we|you|people) use (?:an? |the |our )?([\w -]+?) (?:for|to|as|when|with|inside|in) (.+?)\??\s*$/i;
  // "Which slot do I put the buttons of the dialog in": of two named, the one that has a slot at all
  function slotOwner(q) { return whoIsIt(q).concat((D.components || []).filter(function (c) { return new RegExp('\\b' + reEsc(splitName(c.name).toLowerCase().trim().split(/\s+/)[0]) + '\\b').test(q.toLowerCase()); }).map(function (c) { return c.name; })).filter(function (n) { var c = compByName(n); return c && ((c.api || {}).slots || []).length; })[0] || ''; }
  function settle(q, html, comp0) {
    var uf = String(q).match(USEFOR); if (uf && !namedIn(q).length && !/^\s*(yes|no)\b/i.test(plainAnswer(html))) {
      var un = (plainAnswer(html).match(/^\s*Use ([A-Za-z]\w*)/) || [])[1] || ((needHits(uf[1]) || { hits: [] }).hits[0] || { d: {} }).d.name, uw = un ? jobWords(uf[1]) : [], ut = un && jobWords(un + ' ' + ((compByName(un) || {}).description || ''));
      if (un && uw.length && uw.every(function (w) { return ut.indexOf(w) >= 0; })) { var uo = aside(function () { return answerPick('can I use ' + un + ' for ' + uf[2] + '?'); }); if (uo && /^\s*(yes|no)\b/i.test(plainAnswer(uo.html))) return took(uo); }
    }
    if (/\bslot\b/i.test(q) && /has no slots|no approved/.test(html)) { var so = slotOwner(String(q)), sl = so && aside(function () { return answerPick('which slots does ' + so + ' have?'); }); if (sl) return took(sl); }
    // Asked for one prop by what it would do, and nothing of that component speaks of it: no list of what it has instead
    if (/^\s*(which|what) prop\b/i.test(q) && /^\s*\w+ takes \d+ props?\b/.test(plainAnswer(html))) { var pn = namedIn(q)[0] || whoIsIt(q)[0], pv = pn && saidIn(factsOf(pn).map(function (x) { return x.text; }).join(' ')); if (pv && askParts(q).units.filter(function (u) { return u.w >= 0.9 && !u.own; }).some(function (u) { return !coveredBy(u, pv); })) return noneAnswer(q, []); }
    if (POINTSQ.test(String(q).toLowerCase())) { var vn = (plainAnswer(html).slice(0, 120).match(/--[\w-]+/) || [])[0], vt = vn && (D.allVars || []).filter(function (v) { return v.var === vn && (v.aliases || []).filter(Boolean).length; })[0]; if (vt && !/points to|aponta para/.test(html)) return pointsTo(vt); }
    var S = subjectOf(q, html, comp0), bad = S.bad, cur = S.cur, ids = S.ids;
    if (ids.length === 1 && !compByName(ids[0]) && /\b(built|coded|code|developed|implemented|ready|figma|exist\w*|available|status)\b/i.test(q) && (bad || !speaksOf(html, ids[0]))) { ctx.guess = false; ctx.none = false; return notBuiltYet(waitingName(ids[0])); }
    var wn = ids.length ? '' : waitingIn(q); if (wn && /\b(built|coded|code|developed|implemented|ready|exist\w*|available|status|yet)\b/i.test(q) && !speaksOf(html, wn)) { ctx.guess = false; ctx.none = false; return notBuiltYet(wn); }
    if (!ids.length || bad) { var wr = writtenRule(q, html, bad, namedIn(q).length); if (wr) return wr; }
    var off = ids.length === 1 && !bad && !speaksOf(html, ids[0]) && cur.toLowerCase() !== ids[0].toLowerCase();
    var who = S.who, named = S.named, name = S.name, mq = S.mq, kinds = S.kinds;
    if (!ids.length && (!named.length || (ASKSFOR.test(q) && !kinds.length))) { var ch = chosen(q, html, bad); if (ch) return ch; }
    // Described and never named, and the answer is about another one or about none: what is asked, of the one the words describe
    var ds = !ids.length && !named.length && (bad || off || cur) ? describedAs(q) : ''; if (ds && ds !== cur && !(cur && saidWhole(q, cur)) && (bad || !speaksOf(html, ds))) {
      var dks = cueKinds(plainTok(q).trim()); for (var j = 0; j < dks.length; j++) { var dc2 = canon(dks[j].k, ds, q); if (dc2 && speaksOf(dc2.html, ds)) return took(dc2); }
      var dl = wordLine(q, ds, '') || ownLine(q, ds); if (dl) return dl;
    }
    // Asked when, or how large, of one part of it: the line of its guidance that speaks of that part
    if (name && oneKin(ids) && named.length < 2 && kinds.every(function (k) { return /^(when|whennot|mistakes)$/.test(k.k); })) { var wl = wordLine(q, name, html); if (wl) return wl; }
    if (name && kinds.length && ids.length < 2 && named.length < 2) {
      var evL = !bad && (speaksOf(html, name) || cur === name) ? saidIn(plainAnswer(html)) : null, cD = S.described && compByName(name), idn = cD ? saidIn([name, (cD.intentLayer || {}).purpose || '', cD.description || '', cD.figmaName || ''].join(' ')) : null;
      for (var i = 0; i < kinds.length; i++) {
        var c = canon(kinds[i].k, name, q), sig = LANG === 'en' && KINDOPEN[kinds[i].k]; if (!c || !speaksOf(c.html, name) || (sig && !sig.test(plainAnswer(c.html).slice(0, 200)))) continue;
        if (evL && sig && sig.test(plainAnswer(html).slice(0, 200))) return html;   // already an answer of this kind, about this component
        if (!bad && /^(when|whennot|mistakes)$/.test(kinds[i].k) && /\bno (written|approved) guidance\b|\bnão há orienta/i.test(plainAnswer(c.html).slice(0, 160))) continue;   // nothing written is no reason to drop what was found
        if (evL && alike(html, c.html)) return html;
        if (evL) { var evC = saidIn(plainAnswer(c.html)); if (restOf(kinds[i].rest).some(function (u) { return !(idn && coveredBy(u, idn)) && coveredBy(u, evL) && !coveredBy(u, evC); })) return html; }
        return took(c);
      }
    }
    // What a prop is when nobody sets it, the prop read from what the words describe
    if (name && ids.length < 2 && /\b(by default|default\w*|out of the box|unless i|if i (do not|dont|never) (set|say|pass|choose|give))\b/i.test(mq) && (bad || !/default/i.test(plainAnswer(html).slice(0, 200)))) {
      var pr = propRead(q, [name]), p0 = pr && pr.s >= 0.5 && pr.facts[0]; if (p0 && /default is/i.test(p0.html)) { var dc = aside(function () { return answerPick('What is the default ' + p0.p + ' of ' + name + '?'); }); if (dc && speaksOf(dc.html, name)) return took(dc); }
    }
    if ((bad || off) && name && ids.length < 2) { var ol = ownLine(q, name); if (ol) return ol; }
    if (bad && !name && !ids.length) { var pf2 = pageFirst(q); if (pf2) return pf2; }
    if (off) { ctx.guess = false; return noneAnswer(q, []); }
    return html;
  }
  // What a question asks for, and what an answer to it must then hold. A line of what a component is made of answers no
  // "may I", no "which one" and no "what was it called": those are told from the guidance, or handed over.
  var ASPART = /^\S+ (has no slots|has \S+ ?, an? |takes \d+ props|is built from|is not built|is used by|last changed|in Figma and in the code|is in the Figma)|^The last check found|^On \d+ \w+ \d{4}, by|^The first recorded|^They differ|^The control center was|^Yes\. \S+ (has|takes) \S+ ?, an? /;
  var ASKSIF = /^\s*(can|could|may|should|must|is it|are we|do (i|we) (have|need) to) |\b(ok|okay|allowed|acceptable|fine|a good idea|make sense)\b\s*\??\s*$/i;
  var ASKSONE = /\b(which|what) (component|one|field|card|control)\b|\bwhich one\b|\bwhat should i (use|put|give|show)\b|\bwhat do i use\b/i;
  // "Is there a gantt chart?": the word that tells it from every other is written nowhere here, so a near one is no answer
  function unheardOf(q, told) {
    if (namedIn(q).length) return false;
    var m = String(q).match(/^\s*(?:is there|are there|do (?:we|you) have|have (?:we|you) got|does (?:the|this) (?:design )?system have|any)?\s*(?:an? |the |any |some )?([a-z][a-z-]+(?: [a-z][a-z-]+){0,3}?)(?: components?)?\s*(?:\?|, *(?:which|wich|what)( one)?\s*\??$|$)/i); if (!m) return false;
    var asked = /^\s*(is there|are there|do (we|you) have|have (we|you)|does (the|this)|any)\b|\bcomponents?\s*\??\s*$|, *(which|wich|what)\b/i.test(q); if (!asked) return false;
    var B = theBook(), S = sameWords(), ws = recordWords(m[1]).filter(function (w) { return !/^(compon|design|system|ready|avail|new)/.test(w); }); if (!ws.length) return false;
    var names = Object.create(null); (D.components || []).forEach(function (c) { recordWords(c.name + ' ' + (c.figmaName || '')).forEach(function (w) { names[w] = 1; }); });
    var said = recordWords(told); return ws.some(function (w) { return said.indexOf(w) < 0 && !names[w] && !B.df[w] && !(S.of[w] || []).length; });
  }
  function lineOwner(html) {
    var d = document.createElement('div'); d.innerHTML = html; var n = Array.prototype.map.call(d.querySelectorAll('.cc-ask-sub [data-ask-go], .cc-ask-sub a'), function (a) { return a.getAttribute('data-ask-go') || a.textContent.trim(); }).filter(compByName);
    if (!n.length) n = Array.prototype.map.call(d.querySelectorAll('.cc-ask-lead code'), function (a) { return a.textContent.trim(); }).filter(compByName);
    return n.filter(function (x, i) { return n.indexOf(x) === i; }).length === 1 ? n[0] : '';
  }
  function wrongSort(q, html) {
    var t = plainAnswer(html).replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/Latest check:.*/, '').replace(/^Read “[^”]*” as [^.]*\. /, '').trim();
    if (ASPART.test(t)) {
      if (ASKSIF.test(q) && !/\b(have|has|built|made|contain|limit|pick|reach|key|keyboard|accessib\w*|contrast|size|used)\b/i.test(q)) return 'may';
      if (ASKSONE.test(q) && !/\b(built|made|contain\w*|inside|wrap\w*|chang\w*|uses?|used by|differ\w*|issues?|has|have|match\w*|fail\w*|prop|before|first|last|do not say|default)\b/i.test(q.replace(/\b(should|do|can) (i|we) use\b/gi, ''))) return 'one';
    }
    // The guidance that says it, without the name of the component it belongs to
    if (/^Use (it )?(for|to|when) /.test(t) && !namedIn(q).length && (ASKSONE.test(q) || /^\s*(which component|choose|pick|select|component (to|for))\b/i.test(q)) && lineOwner(html)) return 'owner';
    if (/\b(which|what)( \w+)? hex\b|\bhex (value|code)\b|\bexact (colou?r|green|red|blue|grey|yellow)\b|\bin hex\b|, hex\b/i.test(q) && !/#[0-9a-f]{3,8}\b/i.test(t)) return 'value';
    if (/\b(which|what) (colou?r|green|red|blue|grey|yellow)\b/i.test(q) && !/#[0-9a-f]{3,8}\b|--|colou?r/i.test(t)) return 'value';
    if (/\bhow many (milliseconds|seconds|options|items|characters|digits|lines|levels|steps)\b/i.test(q) && !/\d|\b(no|none|one|two|three|four|five|six|seven|eight|limit|maximum|minimum|unlimited)\b/i.test(t)) return 'number';
    if (/\bhow many [^?]*\b(before|need|until|at most|at least)\b|\bfrom how many\b/i.test(q) && /^Use \S+ ?\. /.test(t)) return 'number';
    if (/\b(old|previous|former|earlier) name\b|\bname before\b|\b(once|used to be|previously|formerly) called\b/i.test(q) && !/renam|called|former|old name|previous|used to be|→/i.test(t)) return 'name';
    if (/\b(in )?(what|which) order\b/i.test(q) && !/\b(first|then|order|before|after|next|last)\b/i.test(t)) return 'order';
    if (/\b(by default|default)\b/i.test(q) && /\b(prop|value|text|texts|type|defaults? (to|of|is))\b/i.test(q) && /^Use \S+ ?\. /.test(t)) return 'default';
    if (/^Use \S+ ?\. |^\S+[’']s guidance (says|speaks)|^The guidance of /.test(t) && unheardOf(q, t)) return 'unheard';
    if (/^About \S+, the main /.test(t) && !/\babout\b/i.test(q) && q.trim().split(/\s+/).length > 3) return 'about';
    return '';
  }
  // The same question answered from what can answer it: the guidance for "may I", the component whose guidance says it for "which one"
  function rightSort(q, html, sort) {
    var got = ''; ctx.guess = false; ctx.none = false;
    if (sort === 'owner') { var lo = compByName(lineOwner(html)); return whichAnswer(q, [{ d: DOCS[lo.name] || { name: lo.name }, s: 100, need: true }]); }
    if (sort === 'may') got = mayAnswer(q, true) || pageFirst(q) || bookAnswer(q);
    else if (sort === 'one' || sort === 'about') { var n = needHits(q); if (n && (n.hits[0].need || 0) >= 0.45 && n.s >= 0.3) got = whichAnswer(q, n.hits.map(function (x, i) { return { d: x.d, s: 100 - i, need: true }; })); if (!got) got = pageFirst(q) || bookAnswer(q); }
    else got = pageFirst(q) || bookAnswer(q);
    return got && !/cc-ask-none|cc-ask-near/.test(got) && !wrongSort(q, got) ? got : noneAnswer(q, []);
  }
  // An answer about the engine taken by likeness has to say most of what the question asks: "dollar currency code" shares
  // only its last word with an answer about the code's history.
  function strays(q) {
    var e = ctx.entry; if (!e || ctx.exact || LANG === 'pt' || ENGINEISH.test(String(q).toLowerCase())) return false;
    var ev = e.ev || (e.ev = saidIn([e.a].concat(e.q, e.more || [], e.ask || []).join(' '))), B = theBook(), us = askParts(q).units.filter(function (u) { return u.w > 0; }), all = 0, open = 0;
    us.forEach(function (u) { all += u.w; if (!coveredBy(u, ev) && u.stems.some(function (s) { return B.df[s]; })) open += u.w; });
    return all > 0 && open / all >= 0.5;
  }
  // The component a question describes and never names ("the dot that marks their own position on the map"), when the words
  // point clearly at one
  function describedAs(q) {
    if (ASKSFOR.test(q) || CHOOSY.test(q) || !/\b(which|what|how|when|who|why|can|does|do|is|are|should|may|will)\b/i.test(q) || /\b(tokens|components|variables|products|decisions|pages|modes|brands|versions)\b/i.test(q) || /^\s*what('?s| is| are)\b/i.test(q)) return ''; var nh = needHits(q), a = nh && nh.hits[0], b = nh && nh.hits[1];
    return a && a.d && a.s >= 0.38 && a.s - (b ? b.s : 0) >= 0.09 ? a.d.name : '';
  }
  // The line of a component's guidance, or of one of its family, that says the very words asked: a prop or a value the
  // question names ("its indeterminate state", "overlay", "icon size") has to be in it.
  var SIZED = /(^|[^a-z])(xxs|xs|s|m|l|xl|xxl|\d+ ?px)([^a-z]|$)/, USAGEQ = /\b(when|should|why|meant|supposed|turn(ed)? (on|off)|allowed|only|sizes?|must)\b/i;
  function oneKin(ids) { var f1 = ids.map(function (n) { return splitName(n).trim().split(/\s+/)[0].toLowerCase(); }); return ids.length < 2 || f1.every(function (x) { return x === f1[0]; }); }
  function wordLine(q, name, html) {
    var c = compByName(name); if (!c || PASTISH.test(q) || !(USAGEQ.test(q) || /\bw(ith|\/)/i.test(q)) || ASKSFOR.test(q) || CHOOSY.test(q) || /\b(props?|propert(y|ies)|events?|slots?|default|values?|options?|tokens?|variables?)\b/i.test(q)) return '';
    var us = askParts(q).units.filter(function (u) { return u.w > 0 && !u.own; }); if (!us.length) return '';
    var first = function (n) { return splitName(n).trim().split(/\s+/)[0].toLowerCase(); }, kin = (D.components || []).filter(function (x) { return x.name !== name && DOCS[x.name] && first(x.name) === first(name); }).slice(0, 12);
    var api = saidIn([c].concat(kin).reduce(function (all, x) { return all.concat((x.api || {}).props || []); }, []).map(function (p) { return splitName(p.name) + ' ' + (Array.isArray(p.values) ? p.values.map(function (v) { return splitName(String(v)); }).join(' ') : ''); }).join(' '));
    var key = us.filter(function (u) { return u.stems.every(function (s) { return api.stems[s]; }); }); if (key.length < (USAGEQ.test(q) ? 1 : 2)) return '';
    var lead = saidIn(plainAnswer(html).slice(0, 220)); if (html && !/no (approved|written) guidance|^\s*About |in Figma and in the code|^Token descriptions|^Figma structure| has \S+ , an? (string|number|boolean|object|array|function)\b/.test(plainAnswer(html)) && key.every(function (u) { return coveredBy(u, lead); })) return '';
    var when = /\b(when|for|meant|turn(ed)? on)\b/i.test(q), no = /\b(not|never|avoid|can'?t|cannot)\b/i.test(q), rows = [];
    [c].concat(kin).map(function (x) { return x.name; }).forEach(function (n, i) { factsOf(n).forEach(function (x) {
      if (!/^(use|not|rule|part)$/.test(x.k) || /^\W*(token descriptions|figma structure)|\bcommit `?[0-9a-f]{7,}/i.test(x.text)) return; var ev = saidIn(x.text), got = 0, all = 0, miss = false;
      us.forEach(function (u) { var cv = coveredBy(u, ev) || (/^siz/.test(u.stems[0]) && SIZED.test(x.text) ? 1 : 0); all += u.w; got += u.w * cv; if (!cv && key.indexOf(u) >= 0) miss = true; });
      if (!miss) rows.push({ x: x, s: got / all * (i ? 0.93 : 1) * (when ? x.k !== 'not' && /\b(when|if|while)\b/i.test(x.text) ? 1.25 : 0.85 : 1) * (x.k === 'not' && !no ? 0.9 : 1) * (0.9 + 0.1 * Math.min(1, 14 / (ev.list.length || 1))), n: n });
    }); });
    rows.sort(function (a, b) { return b.s - a.s; }); var t = rows[0]; if (!t || t.s < 0.55) return '';
    var more = rows.slice(1).filter(function (x) { return x.n === t.n && x.x.k === t.x.k && x.s >= t.s * 0.9 && x.x.html !== t.x.html; }).slice(0, 2);
    ctx.guess = false; ctx.none = false; ctx.comp = compByName(t.n) || c;
    return '<p class="cc-ask-lead">' + t.x.html + '</p>' + more.map(function (x) { return '<p class="cc-ask-key">' + x.x.html + '</p>'; }).join('') + '<p class="cc-ask-key cc-ask-sub">' + (LANG === 'pt' ? 'Das orientações de ' : 'From the guidance of ') + pillLink(t.n) + '.</p>';
  }
  // ---------- /settling ----------
  // The team's own words for a component (controlCenter.ask.words), read as its name. Longest first, whole words only
  function teamSaid(q) {
    var W = D.askWords; if (!W) return q; var all = []; Object.keys(W).forEach(function (n) { W[n].forEach(function (t) { all.push([t, n]); }); });
    all.sort(function (a, b) { return b[0].length - a[0].length; });
    if ((D.components || []).some(function (c) { return q.indexOf(c.name) >= 0; })) return q;
    for (var i = 0; i < all.length; i++) { var re = new RegExp('(^|[^\\wà-ÿ])' + reEsc(all[i][0]) + '(?:s|es)?(?![\\wà-ÿ])', 'i'); if (re.test(q)) return q.replace(re, function (m, b) { return b + all[i][1]; }); }
    return q;
  }
  // What a product installs when it names no version of the system (system-install.mjs).
  function installedAs(p) {
    var says = { path: ['a copy on one computer', 'uma cópia num só computador'], workspace: ['a package of the same repository', 'um pacote do mesmo repositório'], moving: ['whatever is newest on the day it installs', 'o que for mais recente no dia em que instala'], shared: ['the version its workspace sets', 'a versão que o seu workspace define'] };
    return says[p.installs.kind][LANG === 'pt' ? 1 : 0];
  }
  function answer(q0) {
    if (!String(q0 == null ? '' : q0).trim()) return '';
    q0 = teamSaid(String(q0));
    if (ctx.meaning) return ruled(q0);
    var sum = reckoned(q0); if (sum) { ctx.guess = false; ctx.none = false; ctx.clarify = null; return stampWhen(sum); }
    var since = sinceAnswer(q0); if (since) return since;
    var word = wordAnswer(); if (word) return word;
    return doubted(q0, described(q0, weighed(q0, ruled(q0))));
  }
  // What the rules know, by the kind of question
  function ruled(q0) {
    ctx.entry = null; var comp0 = ctx.comp; q0 = mayFor(heldPlain(longhand(q0))); ctx.written = false; ctx.exact = false; ctx.guess = false; var html = answerPick(q0), took2 = false, ra2 = null, exact0 = ctx.written && ctx.exact; q0 = spelled(q0);
    if (ctx.written && strays(q0)) { ctx.written = false; ctx.entry = null; html = noneAnswer(q0, []); }
    // The rules are unsure (nothing found, or an answer picked by likeness): the nearest kind of question, when near enough
    var bad = /cc-ask-none|cc-ask-near/, off = !ctx.written && !ctx.clarify && !bad.test(html) ? misfit(q0, html) : '', unsure = bad.test(html) || ctx.guess || !!off;
    if (ctx.clarify && PASTISH.test(q0)) { var pc = pastRead(q0, whoIsIt(q0)); if (pc && pc.s >= 0.5) { html = pastTold(pc); took2 = true; ctx.clarify = null; ctx.guess = false; ctx.none = false; return stampWhen(capText(shape(prose(ptTitle(html, q0))), q0)); } }
    if (!exact0 && !ctx.clarify && (CMDQ.test(q0) || DOINGQ.test(q0)) && !namedIn(q0).length) { var cm = commandAnswer(q0, CMDQ.test(q0) && !/\bcomponents?\b.*\bfor\b/i.test(q0)); if (cm) { ctx.written = true; ctx.guess = false; ctx.none = false; return shape(prose(cm)); } }
    // A sum is no question for a design system, and another system's button is not this one's
    if (/^\s*how much money\b/i.test(q0) && !/\b(show|display|type|enter|field|component|spent|sen[dt])\b/i.test(q0)) { ctx.clarify = null; return shape(prose(noneAnswer(q0, []))); }
    if (/^\s*(how much|what|quanto)('?s| is| are| é)? \d+ ?([-+*x\/]|times|plus|minus|divided by|vezes|mais|menos) ?\d+/i.test(q0)) { ctx.clarify = null; return shape(prose(noneAnswer(q0, []))); }
    if (/\b(short ?cuts?|hot ?keys?)\b/i.test(q0) && /\b(figma|sketch|photoshop|excel|vs ?code|chrome|safari)\b/i.test(q0)) { ctx.clarify = null; return shape(prose(noneAnswer(q0, []))); }
    if (/\b(exchange|interest|eur|usd|euros?|dollars?|bitcoin|crypto|mortgage)\b.*\brates?\b.*\b(today|now|current|currently|this (week|month))\b|\brates?\b.*\b(today|right now)\b|\b(weather|horoscope|lottery|stock price|football)\b/i.test(q0) && !namedIn(q0).length) { ctx.clarify = null; return shape(prose(noneAnswer(q0, []))); }
    if (OTHERSYSTEM.test(q0) && !/\b(work\w*|support\w*|read\w*|import\w*|compar\w*|migrat\w*|replac\w*|instead|mov\w*|switch\w*|built (on|with)|based on|engine|integrat\w*|use|using)\b/i.test(q0) && !OTHERSYSTEM.test(plainAnswer(html))) { ctx.clarify = null; return shape(prose(noneAnswer(q0, []))); }
    if (!ctx.clarify && !ctx.engine) {
      var tk = tokenRead(q0) || (namedIn(q0).concat(whoIsIt(q0, true)).some(function (n) { return /link/i.test(n); }) ? '' : linkAnswer(q0)); if (tk) { ctx.guess = false; ctx.none = false; return stampWhen(capText(shape(prose(tk)), q0)); }
      var ra = ra2 = readAs(q0), strict = ra && (/^(hasprop|onlyfigma|purpose|status)$/.test(ra.id) || (/^e-/.test(ra.id) && !ENGINEISH.test(String(q0).toLowerCase()))), took = false;
      if (ra && !exact0 && ra.s >= (unsure ? (strict && /^e-/.test(ra.id) ? 0.6 : 0.42) : strict ? 0.78 : 0.62)) {
        var g0 = ctx.guess, n0 = ctx.none, w0 = ctx.written; ctx.none = false; ctx.guess = false;
        var h2 = ra.id === 'created' ? createdAnswer(ra.c) : /^e-/.test(ra.id) ? writtenAnswer(ra.q, 0) || answerPick(ra.q) : answerPick(ra.q); if (h2 && !bad.test(h2) && !misfit(ra.q, h2) && !(ASKSWHEN.test(q0) && misfit(q0, h2) === 'when')) { html = h2; took = took2 = true; off = ''; } else { ctx.guess = g0; ctx.none = n0; ctx.written = w0; }
      }
      // "Since when does it have that prop?" is that prop's day, never the component's first
      if (took && ra.id === 'created') { var pw = pastRead(q0, whoIsIt(q0, true)); if (pw && pw.s >= 0.8 && pw.rows[0].s > 0) { html = pastTold(pw); took2 = true; } }
      if (took && ra.id === 'usedby' && /\b(built|made) (with|of|from) what\b/i.test(q0) && ra.c) { ctx.meaning = true; html = answerPick('What is ' + ra.c.name + ' made of?'); ctx.meaning = false; took2 = true; }
      // It took another prop than the one the words describe (the value of a thing is not whether it shows)
      if (took && /^(values|default|hasprop)$/.test(ra.id) && ra.c) { var pn = propRead(q0, [ra.c.name]); if (pn && pn.s >= 0.5 && !new RegExp('\\b' + reEsc(pn.facts[0].p) + '\\b').test(html.replace(/<[^>]+>/g, ' ').slice(0, 160))) { html = propTold(pn, q0); took2 = true; } }
      if (!took && !ctx.written && (!ENGINEISH.test(String(q0).toLowerCase()) || (unsure && !/\b(engine|tool|skill|audit|cli|command|terminal|mcp|agent)\b/i.test(q0) && whoIsIt(q0, true).length)) && !plainQ(ra, q0)) {
        var EN = q0, plain = html.replace(/<[^>]+>/g, ' '), poor = unsure || !!off || /^\s*Use |in Figma and in the code|WCAG \d|has no prop for that|no approved guidance|first recorded change|From the guidance of|is #|From what is/.test(plain) || weakly(q0, html), who = SEENISH.test(EN) || PASTISH.test(EN) || PROPISH.test(EN) || poor ? whoIsIt(EN) : [], got = '', odd2 = /^\s*(Do and don|From|Token descriptions)|no approved guidance|don’t have that exact answer/.test(plain);
        // Which component for a need is another question; and a word of the component's own name asks nothing ("numeric keyboard")
        var said1 = who.length ? whoIsIt(EN, true) : [], cueQ = /\?|\b(how|options?|types?|hide|cap|max\w*|default|set|sizes?|colou?rs?|states?|which|what|can|does|when|who|since|contrast|fail\w*|tiny|small)\b/i.test(EN), bareQ = said1.length ? splitName(EN).toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return recordWords(said1[0]).indexOf(stemW(w)) < 0; }).join(' ') : EN;
        var picks = /^\s*(which|what|que|qual)\s+(\w+\s+){0,2}?(card|input|field|button|chart|component|control|modal|loader|picker|list|campo|cartao|botao|grafico|componente)\b/i.test(EN) || /^\s*(which|what|que|o que) (shows?|lets?|displays?|do i use|should i use|uso)\b/i.test(EN) || (LANG === 'pt' && /\buso\b|\bdevo usar\b/i.test(ctx.asked || '')) || /\b(a|an|any|one|some) (component|field|control|chart|card|button|dropdown|input)\b|\b(which|what) \w+ (lets?|allows?|shows?|can be)\b|\b(i|we) (need|want|have to|must)\b(?! .*\b(on|in|of) (the |our )?\w+ ?(prop|component))/i.test(EN) && !namedIn(EN).length;
        var enW = splitName(EN).toLowerCase().split(/[^a-z0-9]+/).map(stemW), whole1 = said1.length && (namedIn(EN).length || KINDSAID.test(EN) || splitName(said1[0]).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).every(function (w) { return enW.indexOf(stemW(w)) >= 0; }));
        if (!cueQ && said1.length && poor) { var p1 = propRead(EN, said1); cueQ = PASTISH.test(EN) || !!(p1 && p1.s >= 0.5); }
        if (/^\s*(a |the )?(components?|something|things?) (to|for|that|which)\b/i.test(EN)) picks = true;
        if (who.length && !(picks && !/\b(does|has|have|tem) /i.test(EN)) && ((said1.length && cueQ && !/\bthat (clear|show|let|hide|open|close|say)s?\b/i.test(EN)) || /\b(how|hide|cap|max\w*|limit|default|options?|fires?|when|who|since|contrast|fail\w*|set)\b/i.test(EN))) {
          var odd = opensWrong(EN, html, ra) || /is used by \d|has no prop for that|^\s*(Yes|No)\.? ?(No)?: |^\s*About |last changed on|Import it and write|Hold the rule/.test(plain);
          if (said1.length && (poor || odd || unsure) && !PASTISH.test(EN) && !SEENISH.test(EN) && !CUED.test(EN) && MAYSHORT.test(EN)) { var pm = propRead(EN, said1); if (!pm || pm.s < 0.5) got = mayAnswer(EN, true); }
          var rel = /\b(in|the) code\b.*\bfigma\b|\bfigma\b.*\bcode\b/i.test(EN) ? 'match' : /\buses? (which|what)\b|\b(built|made) (with|of|from) what\b/i.test(EN) ? 'made' : /\b(re-?used?|affected|affects?|impact\w*|will break|breaks?|used (in|by|inside)|who uses|notices?|depends? on)\b/i.test(EN) && !/\breuse (our|the|a)\b/i.test(EN) ? 'usedby' : /\b(used to build|built (from|with|of|out of)|made (of|from|up)|pieces|parts of|ingredients|composed|consists?)\b/i.test(EN) ? 'made' : '';
          // Which way it runs: "built with X" asks who holds X, "does X depend on another" asks what X holds
          if (HOLDS.test(EN) || /\b(which|what) (components?|ones?) (are|is) (built|made) (with|from|of)\b/i.test(EN)) rel = 'usedby'; else if (/^\s*(does|do|is|are) .*\b(depends?|rel(y|ies)) on (any|other|another|something)\b/i.test(EN)) rel = 'made';
          if (!got && rel && (poor || odd || /\bif (i|we|you) (touch|change|edit|move|remove|delete|break)\b/i.test(EN))) { ctx.meaning = true; var rh = answerPick(rel === 'match' ? 'Does ' + who[0] + ' match Figma?' : rel === 'usedby' ? (HOLDS.test(EN) ? 'Which components are built from ' : 'Which components use ') + who[0] + '?' : 'What is ' + who[0] + ' made of?'); ctx.meaning = false; if (rh && !/cc-ask-(none|near)/.test(rh)) got = rh; }
          if (!got && whole1 && /\blast (updated|changed|touched|modified)\b/i.test(EN)) { ctx.meaning = true; got = answerPick('What was the last change to ' + said1[0] + '?'); ctx.meaning = false; }
          if (!got && whole1 && /\b(added|created|introduced|released|made) when\s*\??$|^\s*when (was|were|did) .{2,60}\b(added|created|introduced|released|come out|appear)( to the (library|system))?\s*\??$/i.test(EN) && namedIn(EN).concat(said1)[0]) { ctx.meaning = true; got = answerPick('When was ' + said1[0] + ' created?'); ctx.meaning = false; if (/cc-ask-(none|near)/.test(got)) got = ''; }
          if (!got && poor && unsure && !PASTISH.test(EN)) { var pd0 = pastRead(EN, said1); if (pd0 && pd0.s >= 0.8 && /\b(date|day|version|release|lately|history|revamp\w*|redesign\w*|refactor\w*|rework\w*)\b/i.test(EN)) got = pastTold(pd0); }
          if (!got && PASTISH.test(EN) && (poor || !ISDAY.test(plain))) { var pr = pastRead(EN, who); if (pr && pr.s >= 0.5) got = pastTold(pr); }
          if (!got && SEENISH.test(bareQ) && !PASTISH.test(EN) && (poor || !/issue|hard to read|contrast/i.test(plain))) got = seenTold(EN, who);
          if (!got && (poor || odd || PROPISH.test(EN)) && !PASTISH.test(EN) && !/\b(required|mandatory|all|every|list|how many) (the )?props\b|\bprops are\b/i.test(EN) && !(SEENISH.test(bareQ) && /check found/.test(plain)) && !/\b(should|when (to|do|should)|which component|what (should|do|can) (i|we) use|better|instead of using|difference|vs|versus|ok|okay|fine|idea|allowed|rel(y|ies) on|includes?|contains?|built|made of|made from|pieces|inside|fires?|emits?|events?|reuse|depends?|sense|rather than)\b/i.test(EN)) { var pp = propRead(EN, who); var second = pp && (pp.facts.filter(function (x) { return x !== pp.facts[0] && x.p.toLowerCase().indexOf(pp.facts[0].p.toLowerCase()) < 0; })[0] || { s: 0 }).s; if (pp && (unsure || (/no approved guidance|takes \d+ props/.test(plain) || (/\bdefault\b/i.test(EN) && !/default/i.test(plain)) ? '' : poor || odd || CUED.test(EN) ? plain.slice(0, 90) : plain).indexOf(pp.facts[0].p) < 0) && (CUED.test(EN) || pp.s >= 0.5 || !/\bat the end of\b/i.test(EN)) && (poor || odd || SETS.test(EN) || CUED.test(EN) ? pp.s >= 0.5 || (pp.s >= 0.27 && second <= pp.s * 0.75) || (pp.s >= 0.36 && SETS.test(EN)) : pp.s >= 0.72)) got = propTold(pp, EN); }
        }
        var apart = said1.length && !picks && plain.replace(/\s/g, '').toLowerCase().indexOf(said1[0].replace(/\s/g, '').toLowerCase()) < 0;
        if (!got && whole1 && said1.length && !picks && (unsure || odd2 || apart || (ra && ra.id === 'events' && !/ emits? /.test(plain))) && ra && KNOWNKIND[ra.id] && KNOWNKIND[ra.id][1].test(EN) && !MAYSHORT.test(EN)) { ctx.meaning = true; var kh = answerPick(KNOWNKIND[ra.id][0].replace('X', said1[0])); ctx.meaning = false; if (kh && !/cc-ask-(none|near)/.test(kh)) got = kh; }
        if (got) { html = got; took = took2 = true; off = ''; ctx.guess = false; ctx.none = false; }
      }
      if (!took && off === 'prop') { var ps0 = propSaid(q0, namedIn(q0)[0]), pf = factsOf(namedIn(q0)[0]).filter(function (x) { return x.k === 'prop' && x.text.indexOf(ps0.name + ' ') === 0; })[0]; if (pf) { html = '<p class="cc-ask-lead">' + pf.html + '</p>'; took = took2 = true; off = ''; } }
      var plainOne = ra && ra.c && ra.s >= 0.6 && /^(purpose|when|whennot)$/.test(ra.id), weak = !took && !unsure && !ctx.written && !plainOne && weakly(q0, html);
      if (plainOne) { if (!bad.test(html)) off = ''; took2 = took2 || !off; }   // what it is for, asked plainly: its guidance, or that there is none
      // The default of a prop written by its own name is that prop's, and "no prop for that" gives way to its events or guidance
      if (ra && ra.c && ra.id === 'default' && propSaid(q0, ra.c.name)) { var pd = propSaid(q0, ra.c.name), fd = factsOf(ra.c.name).filter(function (x) { return x.k === 'prop' && x.text.indexOf(pd.name + ' ') === 0; })[0]; if (fd) { html = '<p class="cc-ask-lead">' + fd.html + '</p>'; took = took2 = true; off = ''; } }
      if (!took && namedIn(q0).length && (/has no prop for that|não tem nenhuma prop/i.test(html) || (/first recorded change/i.test(html) && recordWords(q0).some(function (w) { return recordWords(namedIn(q0).join(' ')).indexOf(w) < 0 && !/^(creat|introduc|exist|age|old|day|month|year|birth|launch|releas|born|start|appear|show|built|build)/.test(w) && recordWords(html.replace(/<[^>]+>/g, ' ')).indexOf(w) < 0; })))) weak = true;
      if (!took && (unsure || off || weak)) { var ma = mayAnswer(q0); if (ma) { html = ma; took = took2 = true; off = ''; ctx.guess = false; ctx.none = false; } }
      if (!took && (unsure || off || weak)) { var fa = recordedAnswer(q0); if (fa) { html = fa; took = took2 = true; off = ''; ctx.guess = false; ctx.none = false; } }
      if (!took && !compsNamed(q0).length && !/\bmy (?!(users?|customers?|people|app|page|team))|^\s*(send|call|write|tell|book|order|translate|sing) |\b(o'?clock|what time|hours? is it|quote|joke)\b/i.test(q0) && (!ENGINEISH.test(String(q0).toLowerCase()) || (NEEDISH.test(q0) && /\bcodes?\b/i.test(q0) && !/\b(engine|my code|agent|claude|audit|tool)\b/i.test(q0)))) {
        var nr = needHits(q0), asks = LANG === 'pt' ? /\b(que|qual)( e o)? (componente|campo|botao|grafico|cartao)\b|\b(que|o que) (uso|devo usar|posso usar)\b|\b(preciso|quero|precisamos|queremos|tenho de)\b/i.test(plainPT(ctx.asked || q0)) : NEEDISH.test(q0);
        var h0 = nr && nr.hits[0], firm = h0 && ((h0.need || 0) >= 0.4 || (h0.job && (h0.job.d >= 2 || nr.n === 1) && nr.n <= 9)), bare = !asks && !NOCHOICE.test(q0) && !/^\s*(who|when|why|how (many|much|old|far|tall)|is|are|does|do|did|was|will|can you|(which|what) (?!components?\b|ones?\b|field|control|button|input|card|chart|modal|element|widget)\w+ (can|does|do|did|is|are|has|have|should|will))\b/i.test(q0) && !(ra && ra.s >= 0.34);
        var top1 = nr && firm && nr.s >= 0.3 && nr.hits[0], ab = top1 && ((nr.hits[1] || { s: 0 }).s < top1.s * 0.9 || nr.n <= 4) ? askedOf(q0, top1.d.name) : ''; if (ab) { html = ab; ctx.guess = false; ctx.none = false; off = ''; took = took2 = true; }
        else if (nr && firm && !NOCHOICE.test(q0) && nr.s >= ((h0.need || 0) >= 0.8 && bare ? 0.5 : unsure || off ? (asks || bare ? 0.26 : 0.42) : asks ? 0.45 : 2)) { html = whichAnswer(q0, nr.hits.map(function (x, i) { return { d: x.d, s: 100 - i, need: true }; })); ctx.guess = false; off = ''; took = took2 = true; }
      }
    }
    // Last, everything written down: one line that holds what was asked, with where it stands
    if (!ctx.clarify && !ctx.engine && !took2 && (off || ctx.guess || bad.test(html)) && !/\bengine\b/i.test(q0)) { var bk = (NOCHOICE.test(q0) && pageFirst(q0)) || bookAnswer(q0) || pageFirst(q0); if (bk) { html = bk; took2 = true; off = ''; ctx.guess = false; ctx.none = false; } }
    if (!off && !ctx.written && !ctx.clarify && !(ra2 && ra2.s >= 0.85) && opensWrong(q0, html, ra2)) off = 'opens';
    if (off) html = noneAnswer(q0, []);
    if (ctx.guess && !ctx.written && !ctx.clarify && !/cc-ask-none|cc-ask-near/.test(html) && !aboutIt(q0, html)) html = noneAnswer(q0, []);
    // Nothing knew, and a plainer question is about to be offered: first, what the component's own guidance says of it
    if (ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && /cc-ask-(none|near)/.test(html)) { var S0 = subjectOf(q0, html, comp0), ol0 = S0.name && S0.ids.length < 2 ? ownLine(q0, S0.name) : ''; if (ol0) { html = ol0; ctx.clarify = null; } }
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written) html = settle(q0, html, comp0);
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && !bad.test(html)) { var ws = wrongSort(q0, html); if (ws) html = rightSort(q0, html, ws); }
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && /cc-ask-(none|near)/.test(html) && !PASTISH.test(q0) && !ALLOWS.test(q0.replace(/^\s*can i (turn|hide|remove|set|switch)\b/i, ''))) { var oc = whoIsIt(q0, true), no = oc.length && oc.length < 4 ? oc.map(function (n) { return nearestOptions(q0, n); }).filter(Boolean)[0] : ''; if (no) return shape(prose(no)); }
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written) { var hc = whoIsIt(q0, true), hd = hc.length && hc.length < 4 ? hc.map(function (n) { return hidesIt(q0, n); }).filter(Boolean)[0] : ''; if (hd) html = hd; }
    // Which product has it, answered with what the component is: the products, asked plainly
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && /\b(which|what|any|whose) (\w+ )?(plugins?|products?|apps?)\b|\bwho('s| is|s)? (is )?(using|uses)\b/i.test(q0) && !/\b(product|produto)/i.test(plainAnswer(html))) { var pc = whoIsIt(q0, true); if (pc.length && pc.length < 4) { var ph = askedInstead('Which products use ' + pc[0] + '?'); if (ph && !/cc-ask-(none|near)/.test(ph)) html = ph; } }
    // "May I", asked of one component, and what was found neither allows nor refuses it: its nearest rules, never the find as the answer
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && ALLOWS.test(q0) && !/cc-ask-(none|near)/.test(html) && (!DECIDES.test(plainAnswer(html)) || (!/^\s*(can|could|does|do)\b/i.test(q0) && IDLEYES.test(plainAnswer(html))))) { var aw = whoIsIt(q0, true), al = aw.length && aw.length < 4 ? nearestLines(q0, aw[0], plainAnswer(html)) : ''; if (al) return shape(prose(al)); }
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written && /cc-ask-(none|near)/.test(html) && !PASTISH.test(q0) && (ALLOWS.test(q0) || !PROPISH.test(q0))) { var ow = whoIsIt(q0, true), nl = ow.length && ow.length < 4 ? nearestLines(q0, ow[0]) : ''; if (nl) return shape(prose(nl)); }
    if (!ctx.clarify && !ctx.engine && !ctx.meaning && !ctx.written) { var fit = chosenFor(q0, html); if (fit) { html = fit; if (/cc-ask-short/.test(fit)) return shape(prose(fit)); } }
    var out = stampWhen(capText(shape(prose(ptTitle(html, q0))), q0));
    return ctx.clarify || ctx.engine ? out : bad.test(out) ? out + meanBlock(q0, '', out) : !ctx.meaning && ((!took2 && doubts(ra2)) || (!ctx.written && maybeOther(q0))) ? out + meanBlock(q0, gist(out), out) : out;
  }
  function widthLine() { return D.widths.map(function (w) { return esc(w.label) + ' <code>' + esc(w.px + 'px') + '</code>'; }).join(', ') + '.'; }
  function releaseLine(g, e) { return esc(LANG === 'pt' ? 'Versão ' : 'Version ') + esc(String(g.release).replace(/^v/, '')) + ', ' + esc(dayOf(e.date)) + ': ' + esc(String(e.says || e.subject).replace(/\s*\(#\d+\)\s*$/, '')); }
  function onlyInFigma() { return (((D.notAgreed || {}).waiting) || []).map(function (s) { return String(s).replace(/\s*\(.*$/, ''); }); }
  // One search over every fact the page holds: what each component is for, its rules, its options, its parts, what changed,
  // what was decided, the written pages and the tokens. The rules above choose by the kind of question and miss what is
  // worded another way; this reads the words alone, so what one misses the other finds (24 December 2026).
  // Every fact weighs its rare words more than its common ones, counts words that mean the same, and a fact of the
  // component asked about comes before the same words said of another.
  var FACTS = null, FACTSOF = null, WEIGH = { syn: 0.42, phrase: 0.8, head: 1.5, len: 0.5, sat: 1.5, cover: 0.7, pair: 0.2, other: 0.25, ownhead: 0.4 },
    // How much a kind of fact counts: when the question speaks of that kind, and when it does not
    FACTKINDS = { prop: [1.5, 0.9], change: [1.8, 0.4], token: [3.5, 0.6], differ: [1.2, 0.3], a11y: [1.2, 0.4], decision: [1.4, 0.7], built: [1.3, 0.4], event: [1.1, 0.5], motion: [1.2, 0.4], not: [1.25, 1.05], rule: [0.7, 0.7], part: [0.75, 0.75], contract: [0.3, 0.3], slot: [0.8, 0.8], example: [0.9, 0.6], dtok: [1, 0.15] },
    SPEAKS = {
      change: /\b(when did|since when|who (added|made|gave|fixed|changed|did|removed|renamed|introduced|touched|last)|last (change|update)|latest|newest|recent|renam\w*|changed|versions?|release\w*|history|used to|called before|previously|no longer|introduced|added)\b/i,
      token: /\b(tokens?|hex|colou?rs?|px|pixels|radi\w*|spacing|gap|font|type ?(face|scale)|text size|size of|shadow|border|blue|red|green|yellow|gr[ea]y|dark|light|padding|variable|primitive\w*|semantic|thick\w*)\b/i,
      differ: /\b(differ\w*|mismatch\w*|match\w*|out of sync|not built|missing in code|figma and (the )?code)\b/i, a11y: /\b(accessib\w*|a11y|contrast|screen readers?|keyboard|wcag|aria|focus)\b/i, decision: /\b(decid\w*|decision\w*|agreed)\b/i,
      built: /\b(built|made (of|with|from)|contains?|uses|used (by|in)|depends?|inside)\b/i, event: /\b(emits?|events?|fires?|notif\w*|tells?)\b/i, motion: /\b(animat\w*|transition\w*|duration|motion|ms|ease|easing|how long)\b/i,
      prop: /\b(props?|options?|default\w*|types?|variants?|states?|sizes?|hide|show|set|turn|max\w*|min\w*|limit|how (do|can|many|big)|can i)\b/i, not: /\b(can|could|may|should|ok|okay|allowed|fine|is it|must|worth|sense|problem)\b/i
    },
    PICKED = /\b(pickers?|selectors?|editors?|is there|are there|(do|have) (we|you) (have|got)|components?)\b/i,
    DULL = /^(a|an|the|of|to|in|on|for|is|are|be|been|it|its|this|that|these|those|i|im|we|you|they|them|their|my|our|your|me|us|do|does|did|can|could|should|would|will|shall|may|must|might|what|whats|which|how|when|where|who|why|with|and|or|but|if|at|by|from|as|there|any|have|some|has|had|get|got|gets|getting|use|used|uses|using|put|make|made|want|wanna|need|needs|component|components|system|design|say|so|just|also|only|like|one|thing|something|someone|people|person|user|users|way|please|hi|hey|tell|show|know|give|right|ok|okay|fine|allowed|possible|sense|then|than|too|very|really|inside|into|out|up|not|no|dont|doesnt|cant|isnt|about|here|another|other|still|take|takes|yet|today|already)$/;
  function factWords(t) { return plainTok(t).trim().split(' ').filter(function (w) { return w && !DULL.test(w) && (w.length > 1 || /\d/.test(w)); }).map(pstem); }
  function allFacts() {
    if (FACTS && FACTSOF === D) return FACTS; var list = [], post = Object.create(null), total = 0;
    var add = function (k, comp, head, text, html, page) { if (String(text).trim()) list.push({ k: k, comp: comp, head: head, text: String(text), html: html, page: page }); };
    (D.components || []).forEach(function (c) {
      var d = (DOCS || {})[c.name] || {}, what = d.forWhat || c.description || ''; if (what) add('use', c.name, c.name, what, pillLink(c.name) + ': ' + inline(sentence1(what)));
      // An option is asked for by its kind and its default too, not only by its name, and all of them at once
      factsOf(c.name).forEach(function (x) { add(/^(use|part|rule)$/.test(x.k) && /^\W*(token descriptions?\b|`?--[a-z])/i.test(x.text) ? 'dtok' : x.k, c.name, c.name, x.k === 'prop' ? x.text + ' prop option default ' + x.html.replace(/<[^>]+>/g, ' ').replace(c.name, '') : x.text, x.html); });
      var a = c.api || {}, all = function (k, ones, words, says) { ones = (ones || []).map(function (e) { return e.name || e; }).filter(Boolean); if (ones.length) add(k, c.name, c.name, words + ' ' + ones.join(' '), pillLink(c.name) + ' ' + says + ' ' + ones.map(function (n) { return '<code>' + esc(n) + '</code>'; }).join(', ') + '.'); };
      all('event', a.events, 'events event emits fires', 'emits'); all('slot', a.slots, 'slots slot places content', 'has these slots:'); all('prop', (a.props || []).filter(function (p) { return p.required; }), 'required mandatory props', 'needs');
    });
    (D.askPages || []).forEach(function (p) { p.lines.forEach(function (l) { add('page', '', p.name + ' ' + l[1], l[2], inline(l[2]), p); }); });
    (D.decisions || []).forEach(function (d) { if (!d.component) add('decision', '', d.page || '', decisionText(d), decisionLine(d)); });
    (D.allVars || []).forEach(function (v) {
      var vs = (v.values || []).map(String), ms = v.modes || [], one = vs.every(function (x) { return x === vs[0]; }), code = function (t) { return '<code>' + esc(t) + '</code>'; };
      add('token', '', v.figma || '', [v.var, v.type, v.description, v.collection, vs.join(' '), (v.aliases || []).filter(Boolean).join(' ')].join(' '), pillLink(v.var || v.figma) + ': ' + (one ? code(vs[0]) : vs.map(function (x, i) { return (ms[i] ? esc(ms[i]) + ' ' : '') + code(x); }).join(', ')) + '.' + (v.description ? ' ' + inline(v.description) : ''));
    });
    (D.releaseLog || []).forEach(function (g) { if (g.release) (g.commits || []).forEach(function (e) { var t = e.says || e.subject; if (t) add('change', '', 'version ' + g.release + ' release', t + ' ' + monthOf(e.date), releaseLine(g, e)); }); });
    (D.productList || []).forEach(function (p) {
      var cs = (p.components || []).map(function (x) { return x.name || x; }), says = [p.uses ? 'runs on version ' + esc(p.uses) + (p.behind === false ? ', the latest' : p.behind ? ', behind the latest' + (p.latest ? ', ' + esc(p.latest) : '') : '') : p.installs ? 'names no version: ' + installedAs(p) : '', cs.length ? 'uses ' + cs.map(pillLink).join(', ') : ''].filter(Boolean);
      if (says.length) add('part', '', p.name, 'product plugin app version release old latest behind up to date uses ' + cs.join(' '), esc(p.name) + ' ' + says.join('. It ') + '.');
    });
    if ((D.widths || []).length) add('page', '', 'screen sizes', 'screen widths breakpoints supported devices ' + D.widths.map(function (w) { return w.label + ' ' + w.px + 'px'; }).join(' '), widthLine());
    list.forEach(function (u, i) {
      var h = factWords(u.head), w = factWords(u.text), tf = Object.create(null), at = Object.create(null); u.n = w.length; total += u.n; u.pairs = Object.create(null);
      w.forEach(function (x, j) { tf[x] = (tf[x] || 0) + 1; if (j) u.pairs[w[j - 1] + ' ' + x] = 1; }); h.forEach(function (x) { at[x] = 1; tf[x] = tf[x] || 0; });
      for (var x in tf) (post[x] = post[x] || []).push([i, tf[x], at[x]]);
    });
    var S = sameAll(), of = Object.create(null), like = Object.create(null); for (var w0 in S.of) { var k0 = pstem(w0); S.of[w0].forEach(function (g) { (of[g] = of[g] || []).push(k0); (like[k0] = like[k0] || []).push(g); }); }
    FACTSOF = D; return (FACTS = { list: list, post: post, n: list.length, avg: total / (list.length || 1), of: of, like: like });
  }
  // The facts nearest to a question, best first: { f, s, c } where c is how much of what was asked the fact holds
  // A token has no component of its own: its path says whose it is
  function ofTheirs(u, own, asked) { return u.k === 'token' && !!asked && factWords(u.head).some(function (w) { return own[w]; }); }
  function factSearch(q, who) {
    var A = allFacts(), S = sameAll(), W = WEIGH, t = plainTok(q), groups = {}, own = Object.create(null), score = Object.create(null), held = Object.create(null), total = 0;
    S.phrases.forEach(function (p) { p.re.lastIndex = 0; if (p.re.test(t)) groups[p.g] = 1; p.re.lastIndex = 0; });
    who.forEach(function (n) { factWords(n + ' ' + n.toLowerCase()).forEach(function (w) { own[w] = 1; }); });
    var raw = factWords(q), ws = Array.from(new Set(raw)), rest = ws.filter(function (w) { return !own[w]; }); if (who.length && rest.length) ws = rest;
    var idf = function (w) { var n = (A.post[w] || []).length; return Math.log(1 + (A.n - n + 0.5) / (n + 0.5)); };
    var feed = function (words, weight) {
      var best = Object.create(null); words.forEach(function (p) { var id = idf(p[0]); (A.post[p[0]] || []).forEach(function (e) {
        var u = A.list[e[0]], s = p[1] * id * ((e[1] ? e[1] * (W.sat + 1) / (e[1] + W.sat * (1 - W.len + W.len * u.n / A.avg)) : 0) + (e[2] ? W.head * (who.indexOf(u.comp) >= 0 ? W.ownhead : 1) : 0));
        if (!best[e[0]] || s > best[e[0]][0]) best[e[0]] = [s, p[1]]; }); });
      for (var i in best) { score[i] = (score[i] || 0) + best[i][0]; held[i] = (held[i] || 0) + weight * best[i][1]; }
    };
    ws.forEach(function (w) { var id = Math.min(idf(w), 9), like = Object.create(null); (A.like[w] || []).forEach(function (g) { (A.of[g] || []).forEach(function (x) { if (x !== w) like[x] = 1; }); }); total += id; feed([[w, 1]].concat(Object.keys(like).map(function (x) { return [x, W.syn]; })), id); });
    Object.keys(groups).forEach(function (g) { total += 4; feed((A.of[g] || []).map(function (x) { return [x, W.phrase]; }), 4); });
    var speaks = {}, k, out = []; for (k in SPEAKS) speaks[k] = SPEAKS[k].test(q); speaks.dtok = speaks.token;
    for (var i in score) {
      var u = A.list[i], kw = FACTKINDS[u.k], c = Math.min(1, held[i] / (total || 1)), v = score[i] * (kw ? kw[speaks[u.k] ? 0 : 1] : 1) * Math.pow(c, W.cover); if (who.length && who.indexOf(u.comp) < 0 && !ofTheirs(u, own, speaks.token)) v *= W.other;
      for (var j = 1; j < raw.length; j++) if (u.pairs[raw[j - 1] + ' ' + raw[j]]) v *= 1 + W.pair;
      out.push({ f: u, s: v, c: c, i: +i });
    }
    return out.sort(function (a, b) { return b.s - a.s; });
  }
  // What the rules found, weighed against the search. The two are found apart, so where they say the same it stands; where
  // they do not, neither is told as the answer: the nearest facts are shown with it, and the reader judges.
  var WORKEDOUT = /^\s*is \S+( \S+)? used\b|\b(who|whose|when did|when was|since when|which (products?|plugins?|apps?|versions?|components? (use|uses|has|have|contain))|what version|latest|last|renam\w*|used by|uses|built (with|from)|made (of|with|from)|how many|list|tokens?|hex|px|contains?|compare|versus|vs|difference)\b/i,
    MAYQ = /\b(can|could|may|should|must|ok|okay|allowed|fine|worth|sense|problem|right for|good idea|have to|need to|correct|is it|are we|does it make|when|why)\b/i;
  // An answer that was counted or looked up (what it is built from, what a check found, who changed it) says no line of
  // the page, so not finding it among them says nothing against it.
  var COUNTEDUP = /\b(is|are) built from\b|\b\d+ (products?|components?|issues?|tokens?|events?|slots?|props?|differences?|things?)\b|\b(uses?|used by) (no|only|\d+)\b|\blast check\b|\b(last|latest|first) (recorded )?change\b|\bmade the last\b|\bin version\b|\bversion \d|\btypeface\b|\bisn.t built\b|é feito com|\b\d+ (produtos?|componentes?)\b|última altera|\bemits\b|\bhas no (slots|events)\b/i;
  var NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
  function numbersIn(t) { var o = []; String(t).toLowerCase().replace(/[a-z]+|\d+/g, function (w) { var n = NUMS[w] || (/^\d+$/.test(w) ? +w : 0); if (n) o.push(n); return w; }); return o; }
  // A need said in plain words ("I want to show each part of a whole"), where what was found names none of the components
  // that fit it best (needHits): those are offered, for the reader to choose. Never where the system was said to have none.
  var WANTSQ = /\b(which|what|que|qual)( is the| é o)? ?(component|componente|one)\b|\bwhat (do|should|can|would) (i|we) (use|show|put|build|pick)\b|\bo que (uso|mostro|ponho|usar)\b|\b(preciso|quero|need|want|let|deixar)\b|^\s*(a|an|um|uma|campo|place|something|algo) /i,
    ASKSQ = /^\s*(can|could|may|should|is|are|does|do|did|has|have|was|will|would|who|when|why|how (many|much|long|old|big|wide|tall|thick)|posso|podemos|pode|devo|é|são|tem|há|existe|quem|quando|porqu|quant|a que|onde|where)\b/i,
    ABOUTIT = /\b(tokens?|props?|propriedades?|propert(y|ies)|variants?|events?|slots?|versions?|changed|used by|colou?rs?|hex|px|pixels?|engine|motor|command|comando|differ\w*|versus|vs)\b/i;
  function needOffer(q, html) {
    var said = ctx.asked || q, none = /cc-ask-(none|near)/.test(html);
    var wants = WANTSQ.test(LANG === 'pt' ? said.replace(/^\s*a /i, '') : said) || WANTSQ.test(LANG === 'pt' ? q.replace(/^\s*(a|an) /i, '') : q);
    if (ASKSQ.test(said) || ASKSQ.test(q) || ABOUTIT.test(q) || !(wants || none)) return '';
    // One component written by its own name is what the question is about; a day, or something of the person's own, is no need
    if ((D.components || []).some(function (c) { return /[a-z][A-Z]|\//.test(c.name) && said.toLowerCase().indexOf(c.name.toLowerCase()) >= 0; }) || /\bwhat (date|day|month|year)\b/i.test(q)) return '';
    if (!wants && /\bmy (?!(users?|customers?|people|app|page|team))|^\s*(how|what.?s|what is|where)\b/i.test(q)) return '';
    var d = document.createElement('div'); d.innerHTML = html; var lead = (d.querySelector('.cc-ask-lead') || d).textContent.toLowerCase();
    if (/ has no |não tem nenhum/.test(lead)) return '';
    var h = needHits(q), m = needRead(LANG === 'pt' ? said : q); if (!h || (m && m.gone) || h.s < (wants ? 0.15 : 0.25)) return '';
    if (h.hits.length < 2 && !(m && m.s >= 0.3 && none)) return '';   // one alone is offered only when it is near and nothing else was found
    var names = h.hits.slice(0, 3).map(function (x) { return x.d.name; }), shown = /cc-ask-short/.test(html) ? d.textContent.toLowerCase() : lead;
    if (names.some(function (n) { return shown.indexOf(n.toLowerCase()) >= 0; })) return '';
    return shape(prose(shortlist(names)));
  }
  // What nothing approved says of a component, as the lines a question about it would need. Worked out from the team's own
  // files on their own page: what people ask is never read for it.
  var GAPSQ = /\b(what|which|any|anything)\b.*\b(missing|lacks?|lacking|incomplete|undocumented|gaps?)\b.*\b(docs?|documentation|guidance|guidelines?|documented|written)\b|\b(docs?|documentation|guidance|guidelines?)\b.*\b(missing|lacks?|lacking|incomplete|gaps?)\b|\b(missing|lacking|incomplete)\b.*\b(docs?|documentation|guidance|guidelines?)\b|\bwhat (should|can|could|do) (we|i) (document|write)( (about|for) \S+)?( next| first| down)?\W*$|\b(better|more|improve)\b.*\banswers?\b|\banswers? better\b/i;
  function gapsOf(c) {
    var g = guideOf(c), PT = LANG === 'pt', out = [], rules = [].concat(g.rules, g.mistakes).map(function (t) { return typeof t === 'string' ? t : (t && (t.text || t.rule)) || ''; }), pd = c.propDocs;
    if (!g.purpose && !g.whenToUse.length) out.push(PT ? 'para que serve' : 'what it is for');
    if (!g.whenNotToUse.length && !rules.some(function (t) { return /\b(do not|don.t|never|avoid)\b/i.test(t); })) out.push(PT ? 'quando não o usar' : 'when not to use it');
    if (!g.limitations.length && !g.whenNotToUse.concat(rules).some(function (t) { return /\b(at most|at least|no more than|more than|maximum|minimum|up to|only)\b|\d/i.test(typeof t === 'string' ? t : (t && (t.text || t.rule)) || ''); })) out.push(PT ? 'os seus limites' : 'its limits');
    var left = pd && pd.total > pd.described ? pd.total - pd.described : 0; if (left) out.push(PT ? left + (left === 1 ? ' prop sem descrição' : ' props sem descrição') : left + (left === 1 ? ' prop with no description' : ' props with no description'));
    return out;
  }
  function gapsAnswer(names) {
    var PT = LANG === 'pt', used = Object.create(null); (D.components || []).forEach(function (c) { (c.uses || []).forEach(function (u) { used[u] = (used[u] || 0) + 1; }); }); (D.productList || []).forEach(function (p) { (p.components || []).forEach(function (x) { var n = x.name || x; used[n] = (used[n] || 0) + (x.places || 1); }); });
    var all = (D.components || []).filter(function (c) { return !names.length || names.indexOf(c.name) >= 0; }).map(function (c) { return { c: c, g: gapsOf(c) }; }).filter(function (x) { return x.g.length; }).sort(function (a, b) { return (used[b.c.name] || 0) - (used[a.c.name] || 0) || b.g.length - a.g.length; }), row = function (x) { return '<dt>' + pillLink(x.c.name) + '</dt><dd>' + esc(x.g.join(', ').replace(/^./, function (m) { return m.toUpperCase(); })) + '.</dd>'; };
    if (!all.length) return '<p class="cc-ask-lead">' + (names.length === 1 ? (PT ? 'Nada em falta em ' : 'Nothing is missing on ') + pillLink(names[0]) : PT ? 'Nada em falta: cada componente diz para que serve, quando não o usar e os seus limites' : 'Nothing is missing: every component says what it is for, when not to use it and its limits') + '.</p>';
    var n = all.length, lead = names.length === 1 ? (PT ? 'O que falta escrever sobre ' : 'What is not written about ') + pillLink(names[0]) + ':' : (PT ? n + (n === 1 ? ' componente tem' : ' componentes têm') + ' algo por escrever.' : n + (n === 1 ? ' component has' : ' components have') + ' something left to write.') + (n > 8 ? (PT ? ' Os mais usados primeiro:' : ' The most used first:') : '');
    return '<p class="cc-ask-lead">' + lead + '</p><dl class="cc-ask-kv cc-ask-key">' + all.slice(0, 8).map(row).join('') + '</dl>';
  }
  // Words that let a question be about the engine and what it checks, with none of its own names said
  var ENGINEWORD = /\b(safeguards?|guardrails?|gates?|figma|wcag|a11y|accessib\w*|checks?|checked|checking|tests?|tested|testing|verif\w*|measur\w*|compar\w*|browsers?|findings?|issues?|control cent(er|re)|dashboard|(my|our|your|the|source|product) code|codebase|repo\w*|github|gitlab|npm|package|ai|privacy|data)\b/;
  // The question says the part of a name that belongs to another component of the same family ("primary button", met by a rule of the secondary one)
  function namesSibling(q, n) {
    var parts = function (t) { return String(t).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); };
    var mine = parts(n), asked = parts(q);
    return (window.CC_DATA.components || []).some(function (c) { var p = parts(c.name); return c.name !== n && p[0] === mine[0] && p.slice(1).some(function (w) { return w.length > 3 && asked.indexOf(w) >= 0 && mine.indexOf(w) < 0; }); });
  }
  // Asked to be answered with yes or no
  var YESNO = /^\s*(so |and |hey |hi )?(can|could|may|should|is|are|do|does|will|would|am)\b|\b(ok|okay|fine|allowed|possible|acceptable|a problem)\b\W*$|,\s*(ok|okay|fine|allowed|possible)\b/i;
  function plainSet(t) { var o = Object.create(null); String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').forEach(function (w) { if (w.length > 3) o[w] = 1; }); return o; }
  function factTold(h) { var x = h.f; return x.comp && x.html.indexOf('>' + esc(x.comp) + '<') < 0 ? pillLink(x.comp) + ': ' + x.html : x.html; }
  function agreesWith(told, hits) {
    return hits.slice(0, 3).reduce(function (m, h) { var ws = Object.keys(plainSet(plainAnswer(factTold(h)))); return Math.max(m, ws.length ? ws.filter(function (w) { return told[w]; }).length / ws.length : 0); }, 0);
  }
  function factsFor(q, who) {
    // A product's name alone answers nothing about it, only what is recorded does: its version and what it uses
    var ofProduct = /\b(versions?|releases?|latest|old|behind|up to date|outdated|updat\w*|components?|uses?)\b/i.test(q);
    if (!who.length && Array.from(new Set(factWords(q))).length < 2) return [];
    var hits = factSearch(q, who).filter(function (h) { return h.f.k !== 'contract' && (ofProduct || h.f.text.indexOf('product plugin app ') !== 0) && !(h.f.k === 'differ' && !SPEAKS.differ.test(q)) && !(h.f.k === 'a11y' && !SPEAKS.a11y.test(q)) && !(h.f.k === 'dtok' && !SPEAKS.token.test(q)) && !(h.f.k === 'change' && !SPEAKS.change.test(q)) && !/\?\s*$/.test(h.f.text); });
    if (!who.length) return hits.slice(0, 8);
    var mine = Object.create(null), px = SPEAKS.token.test(q); who.forEach(function (n) { factWords(n + ' ' + n.toLowerCase()).forEach(function (w) { mine[w] = 1; }); });
    var own = hits.filter(function (h) { return who.indexOf(h.f.comp) >= 0 || ofTheirs(h.f, mine, px); }).slice(0, 8), had = {}; own.forEach(function (h) { had[h.i] = 1; });
    // Few words in common with its own facts: what not to do with it answers "may I" more often than anything else does
    if (own.length < 4 && MAYQ.test(q)) allFacts().list.forEach(function (u, i) { if (own.length < 4 && u.k === 'not' && u.comp === who[0] && !had[i]) own.push({ f: u, s: 0, c: 0, i: i }); });
    return own;
  }
  // The heart of an answer in one line: its title, and what follows when the title only names a component
  function heartOf(html) {
    var d = document.createElement('div'); d.innerHTML = html; var l = d.querySelector('.cc-ask-lead'); if (!l) return '';
    var n = l.nextElementSibling, t = l.innerHTML.trim(), more = n && /^(P|UL|DIV)$/.test(n.tagName) && !/cc-ask-(srcrow|pills|handoff|sub|mean|from)/.test(n.className) ? (n.querySelector('li, .cc-ask-fact') || n) : null;
    if (more && !more.querySelector('p, li, dl')) t += ' ' + more.innerHTML.trim(); return t.length > 1200 ? l.innerHTML.trim() : t;
  }
  function closest(html, rows) {
    var html0 = html, d = document.createElement('div'); d.innerHTML = html; var mean = d.querySelector('.cc-ask-mean'), had = [];
    rows = rows.filter(function (x) { var t = plainAnswer(x).toLowerCase().replace(/\W+/g, ''), ws = Object.keys(plainSet(plainAnswer(x)));
      // The same line twice, or the same rule in nearly the same words, is told once
      if (!t || had.some(function (y) { var in2 = ws.filter(function (w) { return y.w[w]; }).length; return y.t.indexOf(t) >= 0 || t.indexOf(y.t) >= 0 || (ws.length > 3 && in2 / ws.length >= 0.75); })) return false; had.push({ t: t, w: plainSet(plainAnswer(x)) }); return true; }).slice(0, 4);
    // One thing found is no choice between things: what was there already says it as well
    if (rows.length < 2) return html0;
    ctx.guess = false; ctx.none = false;
    // Every line about the same component: its name is said once, in the title
    rows = rows.map(function (x) { var p = document.createElement('div'); p.innerHTML = x; return p.innerHTML; });
    var about = rows.map(function (x) { var p = document.createElement('div'); p.innerHTML = x; var a = p.firstElementChild; return a && a.textContent && x.indexOf(a.outerHTML + ': ') === 0 ? a.outerHTML : ''; }), one = about.filter(Boolean)[0] || '';
    if (one && about.every(function (a, i) { return a === one || (!a && !/data-ask-go/.test(rows[i])); })) rows = rows.map(function (x, i) { return about[i] ? x.slice(one.length + 2) : x; }); else one = '';
    return '<p class="cc-ask-lead cc-ask-short">' + (LANG === 'pt' ? 'Não tenho a certeza. ' + (one ? 'O mais próximo sobre ' + one + ':' : 'O mais próximo que encontro:') : 'I’m not certain. ' + (one ? 'The closest on ' + one + ':' : 'The closest I find:')) + '</p><ul class="cc-ask-key">' + rows.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' + handoff() + (mean ? mean.outerHTML : '');
  }
  // Who a question is about: the components it names, or every one of the kind it names ("a dropdown", "our modals")
  function aboutWhom(q) {
    var who = whoIsIt(q, true).slice(0, 4); if (who.length) return who; var kin = [];
    splitName(q).toLowerCase().replace(/drop[- ]?down/g, 'dropdown').split(/[^a-z0-9]+/).some(function (w) { w = w.replace(/s$/, ''); if (w.length < 3 || /^(card|tab|pin|bar|app|add|set|new|old|all|the|and|for|can|screen|page|header|panel|table|list|item|text|date|time|step|section|space|primary|secondary|action|error|search|group|link|label|value|number|state|image|icon|content|icon|status|user|form|field|detail|payment|total|amount)$/.test(w)) return false; kin = w === 'dropdown' ? shownComponents().filter(function (n) { return /drop ?down/i.test(splitName(n)); }) : kindList(w); return kin.length > 0; });
    return kin;
  }
  // ── What the system says of a prop or a component, beside the answer about it ──
  // The prop of these whose name and description hold the words of the question: { p, s, second }, s the share of them held
  var BAGS = Object.create(null), BAGSOF = null;
  function propMeant(c, q) {
    if (BAGSOF !== D) { BAGS = Object.create(null); BAGSOF = D; }
    var ps = ((c.api || {}).props || []).filter(function (p) { return p && p.name; }), own = Object.create(null); factWords(c.name + ' ' + splitName(c.name)).forEach(function (w) { own[w] = 1; });
    var S9 = sameAll(), t9 = plainTok(q), extra = Object.create(null); S9.phrases.forEach(function (p) { p.re.lastIndex = 0; if (p.re.test(t9)) extra[p.g] = 1; p.re.lastIndex = 0; });
    var ws = Array.from(new Set(factWords(q))).filter(function (w) { return !own[w] && !/^(prop|option|default|valu|set|attribut|component)/.test(w); }); if (!ps.length || !ws.length) return null;
    var A = allFacts(), bags = BAGS[c.name] || (BAGS[c.name] = ps.map(function (p) { var n = Object.create(null), d = Object.create(null); factWords(splitName(p.name)).forEach(function (w) { n[w] = 1; }); factWords(p.description || '').concat((p.values || []).map(function (v) { return factWords(splitName(String(v))); }).reduce(function (x, y) { return x.concat(y); }, [])).forEach(function (w) { d[w] = 1; }); return { p: p, n: n, d: d }; }));
    var like = function (w) { var o = [w]; (A.like[w] || []).forEach(function (g) { (A.of[g] || []).forEach(function (x) { o.push(x); }); }); return o; };
    var idf = function (w) { var k = like(w), n = bags.filter(function (b) { return k.some(function (x) { return b.n[x] || b.d[x]; }); }).length; return n ? Math.log(1 + bags.length / n) : Math.log(1 + bags.length); }, sum = 0;
    var W = ws.map(function (w) { var i = idf(w); sum += i; return [like(w), i]; });
    Object.keys(extra).forEach(function (g) { var o = A.of[g] || []; if (o.length && bags.some(function (b) { return o.some(function (x) { return b.n[x] || b.d[x]; }); })) { sum += 1.2; W.push([['~'].concat(o), 1.6]); } });
    var got = bags.map(function (b) { var s = 0, k = 0; W.forEach(function (w) { var v = b.n[w[0][0]] ? 1.15 : b.d[w[0][0]] ? 1 : w[0].some(function (x) { return b.n[x] || b.d[x]; }) ? 0.7 : 0; if (v) k++; s += v * w[1]; }); return { p: b.p, s: s / sum, k: k }; }).sort(function (a, b) { return b.s - a.s; });
    return got[0].k ? { p: got[0].p, s: got[0].s, k: got[0].k, second: got[1] ? got[1].s : 0, near: got.filter(function (g) { return g.k && g.s >= got[0].s * 0.6; }).slice(0, 3).map(function (g) { return g.p; }) } : null;
  }
  function propLine(c, p) { var x = factsOf(c.name).filter(function (f) { return f.k === 'prop' && f.text.indexOf(p.name + ' ') === 0; })[0]; return x ? x.html + (p.description && x.html.indexOf(inline(ended(p.description))) < 0 ? ' ' + inline(ended(p.description)) : '') : ''; }
  // The component a question opens with or holds, written as people do: every word of its name in a row, joined or apart
  function nameSaid(q) {
    var t = ' ' + splitName(String(ctx.asked || q)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ', j = ' ' + String(ctx.asked || q).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    var got = (D.components || []).map(function (c) { var w = splitName(c.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), one = w.replace(/ /g, ''); return t.indexOf(' ' + w + ' ') >= 0 || j.indexOf(' ' + one + ' ') >= 0 || j.indexOf(' ' + one + 's ') >= 0 ? { n: c.name, l: one.length, at: Math.max(t.indexOf(' ' + w + ' '), j.indexOf(' ' + one)) } : null; }).filter(Boolean).sort(function (a, b) { return b.l - a.l; });
    if (!got.length || (got[1] && got[0].n.toLowerCase().indexOf(got[1].n.toLowerCase()) < 0 && got[1].l === got[0].l)) return [];
    return [got[0].n];
  }
  // ── What the last full check found against the one before it ──
  var SINCE = /\b(since|from|than|after|compared (to|with)|against|versus|vs)\b[^?]{0,12}\b(last|previous|prior|earlier) (full )?(check|run|audit|scan|verification|time|one|report)\b|\b(new|gone|fixed|solved|worse|better|different) (in|on) the (last|latest) (check|run|audit|scan)\b|\bdesde (a|o) [uú]ltim[ao] (verifica\S+|auditoria|corrida|execu\S+|vez|an[aá]lise|check|run|audit)|\b(em rela[cç][aã]o|comparad\w*|face) ([aà]|com a|ao) (verifica\S+ |auditoria )?([uú]ltima|anterior)/i;
  function sinceAnswer(q) {
    if (ctx.meaning || !(SINCE.test(q) || SINCE.test(String(ctx.asked || '')))) return '';
    var S = D.sinceLast, PT = LANG === 'pt', who = whoIsIt(q, true).slice(0, 3), of = who.length ? (PT ? ' em ' : ' on ') + who.map(pillLink).join(', ') : '';
    ctx.none = false; ctx.guess = false;
    if (!S) return stampWhen('<p class="cc-ask-lead">' + (PT ? 'Ainda não há uma verificação anterior com que comparar.' : 'There is no earlier check to compare with yet.') + '</p><p>' + (PT ? 'A próxima verificação completa diz o que é novo e o que desapareceu.' : 'The next full check says what is new and what is gone.') + '</p>');
    var mine = function (l) { return who.length ? l.filter(function (x) { return who.indexOf(x.component) >= 0; }) : l; }, A = mine(S.added), G = mine(S.gone), C = mine(S.changed);
    var sumOf = function (l) { return l.reduce(function (m, x) { return m + (x.count || 1); }, 0); };
    var n = who.length ? { added: sumOf(A), gone: sumOf(G), changed: sumOf(C) } : S.n, day = esc(whenOf(S.from));
    var log = (D.components || []).filter(function (c) { return (!who.length || who.indexOf(c.name) >= 0) && (c.changelog || []).some(function (e) { return e.date && Date.parse(e.date) > Date.parse(S.from); }); }).map(function (c) { return c.name; });
    var shownOf = function (l) { return l.slice(0, 6).reduce(function (m, x) { return m + (x.count || 1); }, 0); };
    var part = function (t, l, k) { return l.length ? '<p class="cc-ask-sub">' + t + '</p><ul class="cc-ask-key">' + l.slice(0, 6).map(function (x) { return '<li>' + (x.component && who.length !== 1 ? pillLink(x.component) + ': ' : '') + '<span class="cc-ask-fact" lang="en">' + inline(x.plain) + '</span></li>'; }).join('') + (k > shownOf(l) ? '<li>' + (k - shownOf(l)) + (PT ? ' na lista de diferenças' : ' further ones in the list of differences') + '</li>' : '') + '</ul>' : ''; };
    var lead = !n.added && !n.gone && !n.changed ? (PT ? 'Nada de novo' + of + ' desde a verificação de ' + day + '.' : 'Nothing new' + of + ' since the check of ' + day + '.')
      : PT ? 'Desde a verificação de ' + day + of + ': ' + n.added + (n.added === 1 ? ' problema novo' : ' problemas novos') + ', ' + n.gone + ' que já não ' + (n.gone === 1 ? 'aparece' : 'aparecem') + ' e ' + n.changed + (n.changed === 1 ? ' que mudou.' : ' que mudaram.')
        : 'Since the check of ' + day + of + ': ' + n.added + ' new, ' + n.gone + ' no longer found and ' + n.changed + ' changed.';
    return stampWhen('<p class="cc-ask-lead">' + lead + '</p>' + part(PT ? 'Novos' : 'New', A, n.added) + part(PT ? 'Já não aparecem' : 'No longer found', G, n.gone) + part(PT ? 'Mudaram' : 'Changed', C, n.changed) +
      (log.length ? '<p class="cc-ask-sub">' + (PT ? 'Componentes alterados entretanto' : 'Components changed meanwhile') + '</p><div class="cc-ask-pills">' + log.slice(0, 8).map(pillLink).join('') + '</div>' : ''));
  }
  // ── Which word the team uses for something, from the lists in its writing guide (DATA.words, words-page.mjs) ──
  var WORDQ = [
    /\b(?:which|what) (?:words?|terms?|wording|label)\b.*?\b(?:use|say|write|prefer)\b (?:for|to (?:say|mean|describe)|instead of|when (?:we|i) (?:say|mean))\s+(.+)$/i,
    /\b(?:which|what) (?:is|'s) (?:the|our) (?:right |preferred |approved )?(?:word|term) for\s+(.+)$/i, /\bwhat (?:do|should|can) (?:we|i|you) (?:say|write|call it) (?:for|instead of)\s+(.+)$/i,
    /^\W*(?:do|should|can|may) (?:we|i|you) (?:say|write|use the (?:word|term)s?)\s+(.+)$/i, /^\W*(?:is|are) the (?:word|term)s? (.+?) (?:ok|okay|allowed|right|fine|banned)\b/i,
    /(?:^|[^\wÀ-ÿ])(?:que|qual|quais) (?:é |são )?(?:a |as |o |os )?(?:palavras?|termos?|express\S+)(?![\wÀ-ÿ]).*?(?:para dizer|para|em vez de|quando dizemos)\s+(.+)$/i,
    /(?:^|[^\wÀ-ÿ])(?:o )?que (?:é que )?(?:dizemos|devemos dizer|devo dizer|digo|escrevemos|usamos) (?:em vez de|para dizer)\s+(.+)$/i,
    /^\W*(?:dizemos|escrevemos|digo|devemos dizer|devo dizer|podemos dizer|posso dizer|posso escrever|(?:usamos|podemos usar|posso usar) (?:a palavra|o termo|as palavras|os termos))\s+(.+)$/i
  ], WORDSQ = /\b(?:which|what) (?:words|terms)\b.*\b(?:avoid|not (?:use|say)|never (?:use|say)|take care)|\bwords? to avoid\b|(?:que|quais) (?:são )?(?:as |os )?(?:palavras|termos)\b.*(?:evita|não (?:us|diz|dev|pod))|palavras a evitar/i;
  function wordAnswer() {
    var W = D.words, q = String(ctx.asked || '').trim(), PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, all = WORDSQ.test(q), m = null;
    if (!W || ctx.meaning) return '';
    for (var i = 0; i < WORDQ.length && !m; i++) m = WORDQ[i].exec(q);
    if (!m && !all) return '';
    var clean = function (t) { return String(t).toLowerCase().replace(/["'“”‘’«»`]/g, '').replace(/[?.!,;:]+\s*$/, '').replace(/\s+/g, ' ').trim(); };
    var quote = function (t) { return '“<span class="cc-ask-fact" lang="' + (PT ? 'pt' : 'en') + '">' + esc(t) + '</span>”'; };
    var where = function (x) { return '<div class="cc-about-links cc-ask-key">' + (x && x.url ? '<a class="cc-btn" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.page) + '</a>' : '') + '<a class="cc-btn" href="#voice" data-ask-go-page>' + T('Open the Voice page', 'Abrir a página Voice') + '</a></div>'; };
    var told = function (html) { ctx.none = false; ctx.guess = false; ctx.clarify = null; return stampWhen(html); };
    var list = function (l) { return '<ul class="cc-ask-key">' + l.map(function (x) { return '<li>' + x.words.map(quote).join(', ') + (x.use ? T(': say ', ': dizer ') + quote(x.use) : '') + (x.note ? ' (' + '<span class="cc-ask-fact">' + inline(x.note) + '</span>)' : '') + '</li>'; }).join('') + '</ul>'; };
    if (all && !m) {
      var av = W.rows.filter(function (x) { return x.stance !== 'prefer'; }), some = av.slice(0, 8);
      if (!av.length) return '';
      return told('<p class="cc-ask-lead">' + T(av.length === 1 ? 'Your list has one word to avoid or take care with.' : 'Your list has ' + av.length + ' words to avoid or take care with.', av.length === 1 ? 'A vossa lista tem uma palavra a evitar ou a usar com cuidado.' : 'A vossa lista tem ' + av.length + ' palavras a evitar ou a usar com cuidado.') + '</p>' + list(some) + where(some[0]));
    }
    // What was asked about: one word, or two to choose from. "This" names none.
    var said = clean(m[1]).replace(/^(?:the (?:word|term) |a palavra |o termo )/, '').replace(/ (?:here|on (?:a |the )?(?:screen|button)s?|aqui|num botão|no ecrã)$/, '');
    if (/^(?:this|that|it|these|those|isto|isso|este|esta|aquilo)(?: (?:one|button|thing))?$/.test(said)) return told('<p class="cc-ask-lead">' + T('Which word do you mean?', 'De que palavra falas?') + '</p><p class="cc-ask-key">' + T('Ask with the word in it, such as: do we say ', 'Pergunta com a palavra, por exemplo: dizemos ') + quote(W.rows[0].words[0]) + '?</p>' + where(W.rows[0]));
    var terms = said.split(/\s*(?:,|\/|\bor\b|\bou\b)\s*/).filter(Boolean);
    var stem = function (t) { return clean(t).replace(/[-]/g, ' ').split(' ').map(function (w) { return w.length > 4 ? w.replace(/(?:ning|ting|ing|s)$/, '') : w; }).join(' '); };
    var names = function (x, t) { return x.words.concat(x.use || [], x.or || []).some(function (w) { return stem(w) === stem(t); }); };
    var hit = W.rows.filter(function (x) { return terms.some(function (t) { return names(x, t); }); });
    if (!hit.length) hit = W.rows.filter(function (x) { return (' ' + stem(said) + ' ').indexOf(' ' + stem(x.words[0]) + ' ') >= 0 || (x.use && (' ' + stem(said) + ' ').indexOf(' ' + stem(x.use) + ' ') >= 0) || (x.meaning && clean(x.meaning).indexOf(said) >= 0); });
    // The row about the word itself first, and a word to avoid before the one it is replaced by.
    hit.sort(function (a, b) { var r = function (x) { return (terms.some(function (t) { return x.words.some(function (w) { return stem(w) === stem(t); }); }) ? 0 : 2) + (x.stance === 'prefer' ? 1 : 0); }; return r(a) - r(b); });
    if (hit.length) {
      var x = hit[0], w0 = x.words[0], note = x.note ? '<p class="cc-ask-key">' + T(x.check === 'where' || x.check === 'note' ? 'When: ' : 'Your guide adds: ', x.check === 'where' || x.check === 'note' ? 'Quando: ' : 'O vosso guia acrescenta: ') + '<span class="cc-ask-fact">' + inline(ended(x.note)) + '</span></p>' : '';
      var lead = x.stance === 'care' ? T('Take care with ', 'Usa com cuidado ') + quote(w0) + '.'
        : x.stance === 'prefer' ? T('Say ', 'Dizemos ') + quote(w0) + '.'
          : x.use ? T('Say ', 'Dizemos ') + quote(x.use) + T(', not ', ', não ') + quote(w0) + (x.check === 'held' ? '.' : T(', but only in some cases.', ', mas só em alguns casos.'))
            : T('Avoid ', 'Evita ') + quote(w0) + (x.check === 'held' ? '.' : T(', but only in some cases.', ', mas só em alguns casos.'));
      var rest = hit.slice(1, 4).filter(function (y) { return !(y.stance === 'prefer' && y.words.indexOf(x.use) >= 0 && !y.note); });
      return told('<p class="cc-ask-lead">' + lead + '</p>' + note + (x.of ? '<p class="cc-ask-key">' + T('This is for ', 'Isto é para ') + pillLink(x.of) + T(' only.', ' apenas.') + '</p>' : '') + (x.check === 'note' ? '<p class="cc-ask-key">' + T('No check can tell, so a person decides.', 'Nenhuma verificação o sabe dizer, por isso decide uma pessoa.') + '</p>' : '')
        + (rest.length ? '<p class="cc-ask-sub">' + T('Also on your list', 'Também na vossa lista') + '</p>' + list(rest) : '') + where(x));
    }
    var off = W.offers.filter(function (o) { return terms.some(function (t) { return o.ways.some(function (w) { return stem(w.text) === stem(t); }); }); })[0];
    if (off) return told('<p class="cc-ask-lead">' + T('Your list does not say yet.', 'A vossa lista ainda não o diz.') + '</p><p class="cc-ask-key">' + T('Your products say ', 'Os vossos produtos dizem ') + off.ways.map(function (w) { return quote(w.text) + ' (' + w.n + '×)'; }).join(T(' and ', ' e ')) + '. ' + T('The Voice page has the row to add.', 'A página Voice tem a linha a acrescentar.') + '</p>' + where(off));
    return told('<p class="cc-ask-lead">' + T('Your list does not have ', 'A vossa lista não tem ') + quote(said) + '.</p><p class="cc-ask-key">' + T('Once your team decides, a row in the list answers this.', 'Quando a equipa decidir, uma linha na lista responde a isto.') + '</p>' + where(W.rows[0]));
  }
  // How much of what a question asks its answer speaks of, from 0 to 1, the component's own name left out. -1: nothing to weigh
  function coverOf(q, html) {
    var ev = saidIn(plainAnswer(html)), us = askParts(q).units.filter(function (u) { return u.w > 0 && !u.own; }), all = 0, got = 0;
    us.forEach(function (u) { all += u.w; got += u.w * coveredBy(u, ev); });
    return all > 0 ? got / all : -1;
  }
  // Said of a component whatever was asked: its state, its parts, how many props it has. An answer only to a question about that
  var SAYSANYWAY = /\b(is built from|is made (of|from)|has no recorded changes|has \d+ (slots?|events?)\b|takes \d+ props|has no prop for that|in Figma and in the code|no approved guidance|found no issue on|Its code lives in|Import it and write it)\b|é feito com|não é feito com|não tem alterações registadas|tem \d+ slots|recebe \d+ props|não tem nenhuma prop para isso|no Figma e no código|não há orientaç\S+ aprovada|não encontrou nenhum problema/i;
  // Nothing approved is written about the component, and what was found speaks of next to nothing the question asks: the
  // nearest things recorded are shown as such, or it says it does not know. Never told as the answer.
  function doubted(q, html) {
    if (!html || ctx.meaning || ctx.clarify || ctx.engine || ctx.exact) return html;
    // What it is for, with nothing approved written and a description in the code: the description, said as one
    var one = whoIsIt(q, true), c1 = one.length === 1 ? compByName(one[0]) : null;
    if (c1 && c1.description && !(DOCS[c1.name] || {}).forWhat && /cc-ask-(none|near|short)/.test(html) && /\b(what is|what's|whats|what does)\b.*\b(for|do)\b|\bserve\b/i.test(String(ctx.asked || q)) && !askParts(q).units.some(function (u) { return u.w > 0 && !u.own; })) {
      ctx.none = false; ctx.guess = false;
      return stampWhen('<p class="cc-ask-lead">' + (LANG === 'pt' ? 'Ainda não há orientação aprovada para ' : 'There is no approved guidance for ') + pillLink(c1.name) + (LANG === 'pt' ? '.' : ' yet.') + '</p><p class="cc-ask-key">' + (LANG === 'pt' ? 'A descrição diz: ' : 'Its description says: ') + inline(ended(c1.description)) + '</p>');
    }
    if (/cc-ask-(none|near|short)/.test(html)) return html;
    var who = whoIsIt(q, true), lq = String(q).toLowerCase(), told = plainAnswer(html), PT = LANG === 'pt', said0 = String(ctx.asked || q), lead0 = told.slice(0, 160);
    // How to change something is no question about its history, and what goes in it is none about the components it is built from
    var BUILT = /\b(is built from|é feito com|não é feito com)\b/i, ofParts = /\bcomponent(e|s|es)?\b|\b(built|made|composed|feit[oa]s?|compost[oa])\b/i.test(said0);
    var beside = (/\b(changed last|last changed|has no recorded changes)\b|mudou pela última vez|não tem alterações registadas/i.test(lead0) && /\b(how (do|can|to|would)|can i|como|posso|quero|trocar|mudar)\b/i.test(said0) && !/\b(when|who|last|latest|history|since|quando|quem|[uú]ltima|hist[oó]rico)\b/i.test(said0)) || (/built from none|não é feito com nenhum/i.test(lead0) && !ofParts);
    if (!beside && BUILT.test(lead0) && ofParts) return html;
    if (!beside && (coverOf(q, html) < 0 || coverOf(q, html) >= 0.26)) return html;
    // A text of the engine's documentation, in a question with no word about the engine
    if (ctx.written && !ENGINEISH.test(lq) && !TOOLISH.test(lq) && !ENGINEWORD.test(lq)) return noneAnswer(q, []);
    if (!who.length || (!beside && (who.some(function (n) { return (DOCS[n] || {}).forWhat; }) || !SAYSANYWAY.test(told) || WORKEDOUT.test(q)))) return html;
    if (/\b(what is|what's|whats|what does|when (do|should|to)|purpose|meant for|used for)\b.*\b(for|do|use|is)\b|\bserve\b|\bpara que\b/i.test(String(ctx.asked || q)) && askParts(q).units.filter(function (u) { return u.w > 0 && !u.own; }).length < 3) return html;
    var c = compByName(who[0]), m = c && who.length === 1 ? propMeant(c, q) : null, L = m && m.s >= 0.2 ? m.near.map(function (p) { return propLine(c, p); }).filter(Boolean) : [];
    if (!L.length && c && c.description) L = [(PT ? 'A descrição diz: ' : 'Its description says: ') + inline(ended(c.description))];
    if (!L.length) return noneAnswer(q, []);
    ctx.none = false; ctx.guess = false;
    return '<p class="cc-ask-lead cc-ask-short">' + (PT ? 'Não tenho a certeza. O mais próximo sobre ' : 'I’m not certain. The closest on ') + pillLink(c.name) + ':</p><ul class="cc-ask-key">' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' + handoff();
  }
  function described(q, html) {
    if (!html || ctx.meaning || ctx.clarify || ctx.written || ctx.engine) return html;
    var who = whoIsIt(q, true), wrote = false;
    // A name of plain words is taken as one only when nothing else was found for the question, and never in one that asks which
    if (!who.length && !/\b(which|what|whats)\b.*\bcomponents?\b|\bwhich one\b|\b(need|want|looking for)\b|\bwhat (do|should|can|could) (i|we) use\b/i.test(q) && (/cc-ask-(none|near|short)/.test(html) || /^\s*(use|usa)\s/i.test(plainAnswer(heartOf(html))))) { who = nameSaid(q); wrote = who.length > 0; }
    var c = who.length === 1 ? compByName(who[0]) : null; if (!c) return html;
    var d = document.createElement('div'); d.innerHTML = html; var lead = d.querySelector('.cc-ask-lead'), told = lead ? lead.textContent.replace(/\s+/g, ' ') : '', PT = LANG === 'pt', lq = String(q).toLowerCase();
    var bare = /no approved guidance|no written guidance|não (há|tem) orientações/i.test(told), none = /cc-ask-(none|near)/.test(html), unsure = /cc-ask-short/.test(html), m = propMeant(c, q);
    var props = ((c.api || {}).props || []), named = lead ? props.filter(function (p) { return Array.prototype.some.call(lead.querySelectorAll('code'), function (x) { return x.textContent === p.name; }); }) : [];
    var hit = factsFor(q, who)[0], ruledBy = hit && hit.f.k !== 'prop' && hit.c >= 0.4 && (DOCS[c.name] || {}).forWhat;
    var asks = !ruledBy && !/\b(goes? wrong|mistakes?|allowed|may i|should)\b/.test(lq) && !/\b(how many|list|all|every|props|tokens?|colou?rs?|who|changed?|versions?|figma|differ\w*|built|used by|products?)\b/.test(lq);
    // Another prop says in so many words what was asked: it is the answer, not the one met by its name alone
    if (m && m.p.description && asks && m.k > 1 && m.s >= 0.5 && m.s - m.second >= 0.12 && (none || bare || unsure || wrote || (named.length === 1 && named[0] !== m.p && !new RegExp('(^|[^a-z])' + named[0].name.replace(/[^a-z0-9]+/gi, '.?') + '([^a-z]|$)', 'i').test(lq)))) {
      ctx.none = false; ctx.guess = false; ctx.comp = DOCS[c.name] || ctx.comp; return stampWhen('<p class="cc-ask-lead">' + propLine(c, m.p) + '</p>');
    }
    if (m && (wrote || (none && !bare && !hit)) && asks && m.s >= (wrote ? 0.4 : 0.3)) { ctx.none = false; return '<p class="cc-ask-lead cc-ask-short">' + (PT ? 'Não tenho a certeza. O mais próximo sobre ' : 'I’m not certain. The closest on ') + pillLink(c.name) + ':</p><ul class="cc-ask-key">' + m.near.map(function (p) { return '<li>' + propLine(c, p) + '</li>'; }).join('') + '</ul>' + handoff(); }
    // One prop told: what it is for goes with it
    if (named.length === 1 && named[0].description && !unsure && told.indexOf(String(named[0].description).slice(0, 25)) < 0 && d.textContent.replace(/\s+/g, ' ').indexOf(String(named[0].description).replace(/\s+/g, ' ').slice(0, 25)) < 0) lead.insertAdjacentHTML('afterend', '<p class="cc-ask-key">' + inline(ended(named[0].description)) + '</p>');
    // Nothing approved is written: what the system calls it is told, as its description and not as guidance
    else if (bare && c.description && d.textContent.indexOf(String(c.description).slice(0, 25)) < 0) lead.insertAdjacentHTML('afterend', '<p class="cc-ask-key">' + (PT ? 'A descrição diz: ' : 'Its description says: ') + inline(ended(c.description)) + '</p>');
    else return html;
    return d.innerHTML;
  }
  function weighed(q, html) {
    var byName = whoIsIt(q, true).length > 0;
    // A written answer is about the engine: a question with no word about it, met only in part, is about the design system
    var lqw = String(q).toLowerCase();
    if (html && ctx.written && !ctx.exact && !ctx.engine && !ENGINEISH.test(lqw) && !TOOLISH.test(lqw) && !ENGINEWORD.test(lqw)) { ctx.written = false; ctx.entry = null; aboutSystem = true; try { html = ruled(q) || noneAnswer(q, []); } finally { aboutSystem = false; } }
    if (!html || ctx.meaning || ctx.clarify || ctx.engine || ctx.written) return html;
    var offered = needOffer(q, html); if (offered) return offered;
    var none = /cc-ask-(none|near)/.test(html), list = /cc-ask-short/.test(html), who = aboutWhom(q), worked = WORKEDOUT.test(q), may = MAYQ.test(q);
    if (CMDQ.test(q)) return html;
    // A thing to pick with is a component, never a token
    if (/\bpickers?\b/i.test(q) && !byName && /^\s*(use|usa)\s+--/i.test(plainAnswer(heartOf(html)))) return noneAnswer(q, []);
    // Said outright that the system has none: that is the answer
    if (/\bhas no\b.*\bcomponent\b|não tem nenhum componente/i.test(plainAnswer(heartOf(html))) && !byName) return html;
    // A value asked for in plain words, and another token than the one nearest to those words: both are shown
    if (!none && !list && !may && SPEAKS.token.test(q) && !/\b(how many|list|components?|which (products?|plugins?)|chang\w*|versions?|when|who|themes?|pickers?|selectors?|is there|do we have)\b|--|#[0-9a-f]{3}|\w\/\w/i.test(q)) {
      var tk0 = factsFor(q, who).filter(function (h) { return h.f.k === 'token'; }), tk = tk0.slice(0, 3), ph = plainAnswer(html), toldT = ph.split(/\s+/).slice(0, 6), heldT = factSearch(q, who).filter(function (h) { return h.f.k === 'token' && toldT.indexOf(h.f.text.split(' ')[0]) >= 0; })[0];
      if (tk.length && tk[0].c >= 0.35 && !(heldT && heldT.c >= tk[0].c - 0.15) && !tk.some(function (h) { return ph.indexOf(h.f.text.split(' ')[0]) >= 0; })) { var mineT = allFacts().list.filter(function (u) { return u.k === 'token' && ph.split(/\s+/).slice(0, 6).indexOf(u.text.split(' ')[0]) >= 0; })[0]; return closest(html, tk.map(factTold).concat(mineT ? mineT.html : heartOf(html))); }
    }
    if (worked && !none) return html;
    var hits = factsFor(q, who), top = hits[0]; if (!top) return html;
    if (none) return (who.length ? top.c >= (byName ? 0.2 : top.f.k === 'token' && SPEAKS.token.test(q) ? 0.3 : 0.4) || (may && who.length < 3 && byName) : top.c >= (top.f.k === 'token' && SPEAKS.token.test(q) ? 0.35 : 0.45) && !PICKED.test(q)) ? closest(html, hits.slice(0, 4).map(factTold)) : html;
    if (list) {
      if (/<dl/.test(html)) return html;
      var d = document.createElement('div'); d.innerHTML = html; return closest(html, hits.slice(0, 3).map(factTold).concat(Array.prototype.map.call(d.querySelectorAll('ul li'), function (x) { return x.innerHTML; })));
    }
    var heart = heartOf(html), told = plainSet(plainAnswer(who.length ? heart : html)), same = agreesWith(told, hits), facts = hits.slice(0, 3).map(factTold);
    if (/side by side|lado a lado/i.test(heart) && !/\b(difference|differ|vs|versus|or|compared?|between|instead|better)\b/i.test(q.replace(/\byes or no\b/i, ''))) same = 0;
    if (!may && COUNTEDUP.test(plainAnswer(heart)) && (/has no (slots|events)|\bemits\b/i.test(heart) ? /\b(slots?|events?|emits?|places|fires?)\b/i : /\b(components?|checks?|found|wrong|issues?|problems?|built|made|inside|reuse\w*|use[sd]?|using|chang\w*|versions?|how many|props?|differ\w*|part of|in it)\b/i).test(q)) return html;
    // What it is for, how it is used, and which of two: the guidance itself answers, whole
    if (who.length && !/\b(can|could|may|should i use (it|this)|ok|allowed)\b/i.test(q.replace(/^\s*can you\b/i, '')) && /\b(when|how)\b.*\b(us(e|ed|ing)|choice|choose|pick)\b/i.test(q) && factWords(q).filter(function (w) { return !who.some(function (n) { return factWords(n + ' ' + n.toLowerCase()).indexOf(w) >= 0; }) && !/^(choic|choos|pick|correct|best)/.test(w); }).length < 1) return html;
    if (/\bor\b/i.test(q) && who.length > 1 && who.slice(0, 2).every(function (n) { return html.indexOf(esc(n)) >= 0; })) return html;
    // One component chosen for a need, and the search comes to it as well: that is an answer, not a doubt
    var chosen = /^\s*(use|usa)\s/i.test(plainAnswer(heart)) && leadName(html);
    if (chosen && !/^\s*(can|could|may|should i use (it|this)|is it|posso)\b/i.test(q) && /\b(what|which|need|want|component|use for|to use|best|right)\b/i.test(q) && hits.slice(0, 3).some(function (h) { return h.f.comp === chosen && !/^(prop|event|slot)$/.test(h.f.k); })) return html;
    // Nothing approved says when to use it: its options are no answer to that
    if (/no (approved|written) guidance|ainda não há orienta/i.test(plainAnswer(heart)) && !SPEAKS.prop.test(q) && !hits.slice(0, 3).some(function (h) { return !/^(prop|event|slot|token|change|built|motion|differ|contract)$/.test(h.f.k); })) return html;
    // Both came to the same option, worded another way
    if (top.f.k === 'prop' && !may) { var opt = document.createElement('div'); opt.innerHTML = top.f.html; opt = opt.querySelector('code'); if (opt && heart.indexOf('>' + esc(opt.textContent) + '<') >= 0 && plainAnswer(heart).length < 260) same = 1; }
    if (who.length && may && /^\s*(yes|sim)\b/i.test(plainAnswer(heart))) { var lim = hits.slice(0, 4).filter(function (h) { return h.f.k === 'not' && h.c >= 0.2 && agreesWith(told, [h]) < 0.6; }); 
      // More asked for than the line behind the yes gives: the line stands, the yes does not
      var askN = Math.max.apply(null, [0].concat(numbersIn(q))), gives = askN > 1 ? numbersIn(plainAnswer(heart)) : [], bare = (function () { var d = document.createElement('div'); d.innerHTML = html; var n = d.querySelector('.cc-ask-lead'); n = n && n.nextElementSibling; return n && /^(P|UL|DIV)$/.test(n.tagName) && !/cc-ask-(srcrow|pills|handoff|sub|mean|from)/.test(n.className) ? (n.querySelector('li, .cc-ask-fact') || n).innerHTML : ''; })();
      if (gives.length && Math.max.apply(null, gives) < askN && plainAnswer(bare).length > 12) return closest(html, [bare].concat(facts));
      if (lim.length) return closest(html, lim.slice(0, 2).map(factTold).concat(heart, facts)); }
    // A rule against it, holding most of what a yes or no question asked about the one component it names: that settles it
    if (byName && !ctx.clarify && YESNO.test(q) && !/\b(wrong|avoid|not|never|isn.t|don.t|instead of|or|possible)\b/i.test(q)) {   // what is possible is not what is allowed
      var bar = hits.slice(0, 2).filter(function (h) { var of = (h.f.text.match(/^\W*(?:do not|don.t|never) use (?:an? |the )?`?([\w\/]+)/i) || [])[1], ofC = of && compByName(of); return h.f.comp && !(ofC && ofC.name !== h.f.comp) && !namesSibling(q, h.f.comp) && h.c >= 0.5 && /^\W*(do not|don.t|never|not for|cannot)\b/i.test(h.f.text); })[0];
      if (bar) return shape(prose('<p class="cc-ask-lead">' + (LANG === 'pt' ? 'Não, segundo as orientações.' : 'No, by the guidance.') + '</p>' + ruleBlock(bar.f.comp, [bar.f.html])));
    }
    if (who.length) return top.c >= 0.2 && same < 0.6 ? closest(html, may ? facts.concat(heart) : [heart].concat(facts)) : html;
    // Chosen for a need: the one named, unless the search never comes near it
    var lead = leadName(html); if (!lead) return html;
    var near = []; hits.forEach(function (h) { if (h.f.comp && near.indexOf(h.f.comp) < 0) near.push(h.f.comp); }); near = near.slice(0, 3);
    return near.length && near.indexOf(lead) < 0 && top.c >= 0.2 ? shape(prose(shortlist([lead].concat(near)))) : html;
  }
  // What has to be reckoned and stands in no line: how many there are, every one of a kind, the products. Asked first,
  // before anything is searched, and only when that is the whole question.
  var RECKON = /^\s*(so |hey |hi |and )?((how many|number of|total( number)?( of)?|count( of)?|list( me| all)?|show me (all|every|the list)|give me (all|every|the list|a list)|(which|what)( kinds?| types?)?( of)?|are there|do (we|you) have|every|all( the)?|name)\b)/i;
  function kindList(w) {
    return shownComponents().filter(function (n) { return splitName(n).toLowerCase().split(/[^a-z0-9]+/).some(function (x) { return x === w || x + 's' === w || x === w + 's'; }); });
  }
  function reckoned(q) {
    var PTr = LANG === 'pt', named1 = namedIn(q), code1 = function (t) { return '<code>' + esc(t) + '</code>'; }, prod = (D.productList || []).filter(function (p) { return p.name && plainTok(q).indexOf(plainTok(p.name).trim()) >= 0; })[0];
    // What the documentation lacks for a question to be answered from it
    if (GAPSQ.test(q) && !/\b(engine|motor|figma|code|token\w*)\b/i.test(q)) { var gp = gapsAnswer(named1); if (gp) return gp; }
    // How many places a product uses one component in
    if (prod && named1.length === 1 && /\bhow (many|often)\b/i.test(q)) { var pc = (prod.components || []).filter(function (x) { return x.name === named1[0]; })[0]; if (pc && pc.places) return '<p class="cc-ask-lead">' + esc(prod.name) + (PTr ? ' usa ' : ' uses ') + pillLink(named1[0]) + (PTr ? ' em ' : ' in ') + pc.places + (PTr ? (pc.places === 1 ? ' sítio.' : ' sítios.') : pc.places === 1 ? ' place.' : ' places.') + '</p>'; }
    // What a change to a component reaches is what uses it
    if (named1.length === 1 && /\b(affect\w*|impact\w*|breaks?|broken)\b/i.test(q) && /\b(chang\w*|alter\w*|updat\w*|edit\w*|touch\w*)\b/i.test(q) && /\b(what|which|components?|products?|who|where)\b/i.test(q)) return ruled('Where is ' + named1[0] + ' used?');
    // The components at one stage, or the stage of one, as the system marks them
    var stq = String(q).match(/\b(alpha|beta|draft|experimental|preview|stable)\b|\bproduction\b/i) || (named1.length === 1 && (/^\W*(?:what(?:'s| is)? (?:the )?)?[\w ]*,?\s*(?:what )?status(?: is (?:it|this) in| of [\w ]+)?\W*$/i.test(q) || /\bstill (?:be )?(?:used?|usable|ok|safe|recommended)\b|\bcan (?:i|we) still use\b/i.test(q)) ? ['', ''] : null), staged = stq && (D.components || []).filter(function (c) { return c.status && c.status.status; });
    if (stq && staged.length && !/\b(guidance|guidelines?|docs?|documentation|page|when|engine|ask)\b/i.test(q)) {
      var sof = named1.length === 1 && compByName(named1[0]), word = (stq[1] || '').toLowerCase();
      // One being retired is told with what replaces it, never as a yes to using it
      if (sof && retiredOf(sof)) return retiredAnswer(String(q).toLowerCase(), q) || retiredAnswer(sof.name.toLowerCase() + ' deprecated', sof.name + ' deprecated');
      if (sof && sof.status && sof.status.status) return '<p class="cc-ask-lead">' + pillLink(sof.name) + (PTr ? ' está marcado como ' : ' is marked ') + code1(sof.status.status) + '.</p>';
      var at1 = !named1.length && word && staged.filter(function (c) { return String(c.status.status).toLowerCase().indexOf(word) >= 0 || (word === 'stable' && c.status.kind === 'stable'); });
      if (at1) return at1.length ? '<p class="cc-ask-lead">' + at1.length + (PTr ? (at1.length === 1 ? ' componente está marcado como ' : ' componentes estão marcados como ') : at1.length === 1 ? ' component is marked ' : ' components are marked ') + code1(at1[0].status.status) + '.</p><div class="cc-ask-pills cc-ask-key">' + at1.map(function (c) { return pillLink(c.name); }).join('') + '</div>' : '<p class="cc-ask-lead">' + (PTr ? 'Nenhum componente está marcado como ' : 'No component is marked ') + code1(word) + '.</p>';
    }
    // One token by its name and its step, in one theme: its value there
    var inMode = String(q).match(/\b(dark|light)\b/i), nq = ' ' + splitName(String(q)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    if (inMode && !named1.length && /\d/.test(nq)) {
      var byStep = (D.allVars || []).map(function (v) { var w = splitName(String(v.figma || v.var)).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), tail = w.slice(-2).join(' '); return /\d/.test(tail) && w.length > 1 && nq.indexOf(' ' + tail + ' ') >= 0 && (v.modes || []).length > 1 ? { v: v, n: w.length } : null; }).filter(Boolean).sort(function (a, b) { return a.n - b.n; });
      if (byStep.length && (byStep.length === 1 || byStep[0].n < byStep[1].n)) {
        var tv = byStep[0].v, at0 = tv.modes.map(function (m) { return String(m).toLowerCase().indexOf(inMode[1].toLowerCase()) >= 0; }).indexOf(true);
        if (at0 >= 0) return '<p class="cc-ask-lead">' + pillLink(tv.var || tv.figma) + (PTr ? ' é ' : ' is ') + code1(tv.values[at0]) + (PTr ? ' em ' : ' in ') + esc(tv.modes[at0]) + '.</p><p class="cc-ask-key">' + tv.modes.map(function (m, i) { return esc(m) + ' ' + code1(tv.values[i]); }).join(', ') + '.</p>';
      }
    }
    // The kinds of one thing: the components that carry its name
    var kq = String(q).toLowerCase().match(/^\s*(?:what|which|how many|list|show)?\W*(?:are )?(?:the |all )?(?:different )?(?:kinds?|types?|sorts?) (?:of )?([a-z]{3,}?)s?(?: (?:components?|are there|do (?:we|you) have|exist|there are|is there))*\W*$/), kin1 = kq ? kindList(kq[1]) : [];
    if (kin1.length > 1) return '<p class="cc-ask-lead">' + kin1.length + (PTr ? ' componentes têm “' : ' components are named for “') + esc(kq[1]) + (PTr ? '” no nome.' : '”.') + '</p><div class="cc-ask-pills cc-ask-key">' + kin1.map(pillLink).join('') + '</div>' + kin1.filter(function (n) { return splitName(n).toLowerCase() === kq[1]; }).slice(0, 1).map(function (n) { var tp = (((compByName(n) || {}).api || {}).props || []).filter(function (p) { return /^(type|variant|kind)$/i.test(p.name); })[0]; return tp ? '<p class="cc-ask-key">' + propLine(compByName(n), tp) + '</p>' : ''; }).join('');
    var lq2 = String(q).toLowerCase().replace(/\s+/g, ' ').trim(), all2 = lq2.match(/^(?:a )?(?:list|show)?(?: me)?(?: of)? ?(?:all|every)(?: of)?(?: the)? ([a-z]{3,}?)s?\W*$/) || lq2.match(/^(?:what|which) ([a-z]{3,}?)s (?:are there|exist|do (?:we|you) have|is there)\W*$/), kin2 = all2 && !/^(icon|brand|theme|token|product|component|mode|colou?r|size|font|check|change|decision|plugin|gate|version|release|variant|state)$/.test(all2[1]) ? kindList(all2[1]) : [];
    if (kin2.length > 1) return '<p class="cc-ask-lead">' + kin2.length + (PTr ? ' componentes têm “' : ' components are named for “') + esc(all2[1]) + (PTr ? '” no nome.' : '”.') + '</p><div class="cc-ask-pills cc-ask-key">' + kin2.map(pillLink).join('') + '</div>';
    // The components that take one prop, or that can be one of its values
    var wq = String(q).toLowerCase().match(/^\s*(?:which|what|list)(?: of the)?(?: all)? components? (?:that )?(?:can be|have|has|take|accept|support|come in|with)(?: an?| the)? ([a-z][a-z -]*?)(?: (?:prop|option|value|size|variant|state)s?)?\W*$/);
    if (wq && !/\b(problems?|issues?|differ\w*|tokens?|guid\w*|docs?|documentation|descriptions?|tests?|contracts?|findings?|errors?|changes?|figma|code)\b/.test(wq[1])) {
      var sq1 = function (t) { return String(t).toLowerCase().replace(/[^a-z0-9]/g, ''); }, alt = wq[1].split(/\s+(?:or|and)\s+/).map(sq1).filter(Boolean), takes = [];
      (D.components || []).forEach(function (c) { ((c.api || {}).props || []).some(function (p) { var vs = (p.values || []).map(sq1), ok = alt.length === 1 && sq1(p.name) === alt[0] || alt.every(function (a) { return vs.indexOf(a) >= 0; }); if (ok) takes.push({ c: c.name, p: p.name }); return ok; }); });
      if (takes.length) return '<p class="cc-ask-lead">' + takes.length + (PTr ? (takes.length === 1 ? ' componente aceita ' : ' componentes aceitam ') : takes.length === 1 ? ' component takes ' : ' components take ') + esc(wq[1]) + '.</p><ul class="cc-ask-key">' + takes.slice(0, 40).map(function (t) { return '<li>' + pillLink(t.c) + ': ' + code1(t.p) + '</li>'; }).join('') + '</ul>';
    }
    // Tokens nobody uses yet, and the text sizes
    if (!named1.length && /\bhow many\b.*\b(tokens?|variables?)\b/i.test(q) && /\b(unused|not used|never used|nobody uses?|no(ne)? (of )?(the )?(components?|one)|without use|not in use|does ?n.t use)\b/i.test(q) && (D.notUsedYet || []).length) return '<p class="cc-ask-lead">' + D.notUsedYet.length + (PTr ? ' tokens ainda não são usados no código.' : ' tokens are not used in the code yet.') + '</p><p class="cc-ask-key">' + D.notUsedYet.slice(0, 20).map(function (n) { return code1(n); }).join(', ') + '</p>';
    var ty = (D.tokens || {}).typography; if (Array.isArray(ty) && ty.length > 1 && !named1.length && /\b(list|all|every|how many|which|what)\b.*\bsizes\b|\bhow many\b/i.test(q) && /\b(text|font|type|typography|letter)( (size|scale|style)s?| ?sizes?)\b/i.test(q) && !/\b(which|what) (size|font)\b.*\b(is|does|for)\b/i.test(q)) return '<p class="cc-ask-lead">' + ty.length + (PTr ? ' tamanhos de texto.' : ' text sizes.') + '</p><p class="cc-ask-key">' + ty.map(function (s) { return esc(s.scale) + ' ' + code1((s.size || {}).value || ''); }).join(', ') + '.</p>';
    if (!named1.length && /\b(which|what|list|how many)\b.*\bcomponents?\b/i.test(q) && /\b(not|yet|missing|without|aren.t|isn.t|don.t|haven.t|only in figma)\b/i.test(q) && /\b(code|coded|built|developed|figma)\b/i.test(q) && onlyInFigma().length) { var oif = onlyInFigma(); return '<p class="cc-ask-lead">' + oif.length + (PTr ? ' componentes estão no Figma e ainda não no código.' : ' components are in Figma and not in the code yet.') + '</p><p class="cc-ask-key">' + oif.slice(0, 40).map(function (n) { return code1(n); }).join(', ') + '</p>'; }
    // One release by its number, and the screens it is drawn for
    var vn = String(q).match(/\bv?(\d+\.\d+(?:\.\d+)?)\b/), rel = vn && !namedIn(q).length && !/\b(engine|node|wcag|px|rem|ratio|contrast)\b/i.test(q) && (D.releaseLog || []).filter(function (g) { return String(g.release || '').replace(/^v/, '') === vn[1]; })[0];
    if (rel && (rel.commits || []).length) return '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'A versão ' : 'Version ') + esc(vn[1]) + (LANG === 'pt' ? ' trouxe ' : ' brought ') + rel.commits.length + (LANG === 'pt' ? (rel.commits.length === 1 ? ' alteração' : ' alterações') : rel.commits.length === 1 ? ' change' : ' changes') + (rel.releasedAt ? (LANG === 'pt' ? ', a ' : ', on ') + esc(dayOf(rel.releasedAt)) : '') + '.</p><ul class="cc-ask-key">' + rel.commits.map(function (e) { return '<li>' + esc(String(e.says || e.subject).replace(/\s*\(#\d+\)\s*$/, '')) + '</li>'; }).join('') + '</ul>';
    if ((D.widths || []).length && /\b(screen|display|device|viewport)s? (sizes?|widths?)\b|\bbreakpoints?\b|\b(sizes?|widths?) of (the )?screens?\b/i.test(q) && !namedIn(q).length && !/\b(changed?|renamed?|called|gap|radius|text|font|tokens?|who|when)\b/i.test(q)) return '<p class="cc-ask-lead">' + esc(SYS) + (LANG === 'pt' ? ' é desenhado para ' : ' is drawn for ') + D.widths.length + (LANG === 'pt' ? ' larguras de ecrã.' : ' screen widths.') + '</p><p class="cc-ask-key">' + widthLine() + '</p>';
    var lq = String(q).toLowerCase().replace(/drop[- ]?downs?\b/g, 'dropdowns').replace(/[^a-z0-9 .]+/g, ' ').replace(/[ .]+$/, '').replace(/ +/g, ' ').trim(); if (!RECKON.test(lq) || namedIn(q).length) return '';
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, title = esc(SYS), many = /\b(how many|number|total|count)\b/.test(lq), lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; };
    var STOPS = /\b(how many|number of|number|total|count|list|show me|give me|which|what|kinds?|types?|sorts?|of|are|is|there|do|does|we|you|i|it|us|have|has|got|in|here|the|a|all|every|each|one|exist\w*|available|currently|now|today|this|that|our|its|your|library|design system|system|me|name|in total|altogether|different|so|hey|hi|and|please|these|those|can|use|with|build|built|made|using|on|at|see|at all)\b/g;
    var left = lq.replace(STOPS, ' ').replace(/ +/g, ' ').trim(), waits = [], pr = D.productList || [];
    if (/^(products?|plugins?|apps?|products? plugins?)$/.test(left) && pr.length && !/^\s*which products use\b/i.test(q) && !/\bcomponents?\b/.test(lq)) return lead(T(pr.length + (pr.length === 1 ? ' product is' : ' products are') + ' built with ' + title + '.', pr.length + (pr.length === 1 ? ' produto usa' : ' produtos usam') + ' o ' + title + '.')) + '<ul class="cc-ask-key">' + pr.map(function (p) { return '<li>' + esc(p.name) + '</li>'; }).join('') + '</ul>';
    if (/^icons?$|^icones?$/.test(left) && many && (D.icons || []).length) return lead(T(title + ' has ' + D.icons.length + ' icons.', 'O ' + title + ' tem ' + D.icons.length + ' ícones.'));
    if (many && /^components?( (actually|really|ready|already|exactly))?( (code|coded|vue|react|figma|documented))?$/.test(left) && !/documented|figma/.test(left)) {
      waits = onlyInFigma(); var n = (D.components || []).length, s = shownComponents().length;
      return lead(T(title + ' has ' + n + ' components in the code.', 'O ' + title + ' tem ' + n + ' componentes no código.')) + (s < n || waits.length ? '<p class="cc-ask-key">' + [s < n ? T(s + ' of them are listed on the Components page.', s + ' estão na página de Componentes.') : '', waits.length ? T(waits.length + ' more are only in Figma, not built yet: ' + (n + waits.length) + ' in all.', 'Mais ' + waits.length + ' só existem no Figma, ainda por construir: ' + (n + waits.length) + ' ao todo.') : ''].filter(Boolean).join(' ') + '</p>' : '');
    }
    if (!left || left.indexOf(' ') > 0 || /^(components?|tokens?|variables?|colou?rs?|products?|icons?|brands?|themes?|modes?|sizes?)$/.test(left) || !/s$/.test(left) && !/\bevery\b/.test(lq)) return '';
    var w = left.replace(/s$/, ''), of = kindList(w === 'dropdown' ? 'dropdown' : w); if (w === 'dropdown') of = shownComponents().filter(function (n) { return /drop ?down/i.test(splitName(n)); });
    if (of.length < 2) return ''; waits = onlyInFigma().filter(function (n) { return splitName(n).toLowerCase().split(/[^a-z0-9]+/).indexOf(w) >= 0; });
    return lead(T(title + ' has ' + of.length + ' components with “' + esc(w) + '” in the name.', 'O ' + title + ' tem ' + of.length + ' componentes com “' + esc(w) + '” no nome.')) + '<div class="cc-ask-pills cc-ask-key">' + of.map(pillLink).join('') + '</div>' + (waits.length ? '<p class="cc-ask-sub">' + T('Only in Figma, not built yet: ', 'Só no Figma, ainda por construir: ') + esc(waits.join(', ')) + '.</p>' : '');
  }
  // Whether the engine looks at something at all ("does it check the docs' examples?", "would you count example quality
  // as health?"): answered from the audit page's What is measured, and where it stops (CC_ENGINE_REACH, ask-data.mjs),
  // a yes, a partly or a plain no for each check the question names, with where it stops. Such a question was answered
  // with the system's status, or the nearest page, or nothing (16 December 2026). A check not measured is said to
  // be not measured, never implied to be on its way.
  // "How are you handling tokens that live only in code?" asks the same: how a gap is dealt with (17 December 2026).
  var REACH_ASK = /\b(does|do|is|are|can|could|would|will|did)\b[\s\S]*\b(check\w*|measur\w*|catch\w*|count\w*|lint\w*|track\w*|test\w*|scor\w*|flag\w*|detect\w*|look\w* (at|for)|verif\w*|audit\w*|includ\w*|cover\w*|consider\w*|trac\w*|tell\w*|know\w*|part of|push\w* back|settle\w*|trust\w*|start\w* with)\b|\bpart of\b[\s\S]*\bhealth\b|\b(how|which|what)\b[\s\S]*\b(checks?|engine|tool)\b[\s\S]*\b(handle|cover|treat|deal)\w*|\bhow\s+(are|do|does|is|would|will)\s+(you|we|it|they|the engine|this)\b[\s\S]*\b(handl|deal|treat|cover|manag)\w*/;
  var REACH_GENERIC = { check: 1, measure: 1, engine: 1, system: 1, design: 1, part: 1, quality: 1, count: 1, health: 1, code: 1, value: 1, it: 1, tool: 1, like: 1, sit: 1, outside: 1, matter: 1 };
  function reachTerms(t) { return terms(String(t).toLowerCase().replace(/\bhard[- ]coded\b/g, 'hardcoded').replace(/\bai[- ]ready\b/g, 'aiready').replace(/\bllms\.txt\b/g, 'llmstxt').replace(/\boff[- ]system\b/g, 'offsystem')); }
  // One text's score for each row: a whole phrase found counts twice its words, and each word the row shares once.
  // `ph` is the phrases' part alone and `cov` how many of the text's own words those phrases cover, so a row is taken
  // only when it names what was asked, never for one shared word ("how are the page numbers counted?").
  function reachScores(R, text) {
    var qt = reachTerms(text), has = {}; qt.forEach(function (w) { has[w] = 1; });
    var own = Object.keys(has).filter(function (w) { return !REACH_GENERIC[w]; });
    return R.rows.map(function (r) {
      var s = 0, ph = 0, bag = {}, hitW = {};
      [r.check].concat(r.words || []).forEach(function (p) {
        var pt = reachTerms(p); if (!pt.length) return;
        pt.forEach(function (w) { bag[w] = 1; });
        if (pt.every(function (w) { return has[w]; })) { s += 2 * pt.length; ph += 2 * pt.length; pt.forEach(function (w) { hitW[w] = 1; }); }
      });
      Object.keys(bag).forEach(function (w) { if (has[w] && !REACH_GENERIC[w]) s += 1; });
      return { s: s, ph: ph, cov: own.length ? own.filter(function (w) { return hitW[w]; }).length / own.length : 0 };
    });
  }
  function reachAnswer(lq) {
    // The table is the docs' own English: asked in Portuguese, each row is said in the words 41-ask-portuguese.js gives it.
    var R = window.CC_ENGINE_REACH, PR = LANG === 'pt' ? ((window.CC_ASK_PT || {}).reach || null) : null; if (!R || !(R.rows || []).length || (LANG === 'pt' && !PR)) return '';
    // A comment pasted whole says a lot before it asks: the sentences that ask weigh three times the rest, so the
    // question is answered rather than the preamble (16 December 2026).
    // Sentences end at a mark followed by a space, so llms.txt stays one word.
    var asks = lq.split(/(?<=[.!?])\s+/).filter(function (x) { return /\?\s*$/.test(x); }).join(' ').trim();
    if (!asks && lq.split(/\s+/).length <= 20 && /^\s*(does|do|is|are|can|could|will|would|how|which|what)\b/.test(lq)) asks = lq.trim();   // a question typed without its mark is still one
    // "Which differences are kept on purpose?" asks for this system's own list, which its data answers.
    if (/^\s*(which|what)\s+[a-z]+\s+(are|is|were|was|have|has)\b/.test(asks || lq)) return '';
    var all = reachScores(R, lq), q = asks ? reachScores(R, asks) : null;
    var scored = R.rows.map(function (r, i) { return { r: r, s: all[i].s + (q ? 3 * q[i].s : 0), a: all[i], q: q ? q[i] : null }; })
      .filter(function (x) { return x.a.s >= 3; }).sort(function (a, b) { return b.s - a.s; });
    if (!scored.length) return '';
    // Taken when the question's own words are named by a row (most of them, or a phrase of two words or more), and
    // when a comment with no question in it names a row clearly ("we need hooks and guardrails").
    var t = scored[0], named = function (x) { return x && REACH_ASK.test(asks || lq) && (x.ph >= 4 || x.cov >= 0.5); };
    if (!(q ? named(t.q) : t.a.ph >= 8)) return '';
    var top = scored[0].s, alt = asks && /\bor\b/.test(asks), hit = scored.filter(function (x) { return x.s >= top * 0.33 || (alt && x.q && x.q.ph >= 2); }).slice(0, 4).map(function (x) { return x.r; });
    var ORDER = { yes: 0, partly: 1, no: 2 }; if (PR) hit = hit.map(function (x) { var p = PR[x.check]; return p ? { check: p.check, reads: p.reads, measured: x.measured, stops: p.stops, result: x.result } : x; });
    hit.sort(function (a, b) { return (ORDER[a.measured] || 0) - (ORDER[b.measured] || 0); });
    var pt = LANG === 'pt', T = function (en, p) { return pt ? p : en; };
    var WORD = { yes: T('Yes', 'Sim'), partly: T('Partly', 'Em parte'), no: T('No', 'Não') };
    var stop = function (r) { var t = String(r.stops || '').replace(/^Not measured[.:]\s*/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
    var kinds = {}; hit.forEach(function (r) { kinds[r.measured] = 1; });
    var leadT;
    if (hit.length === 1) {
      var r1 = hit[0];
      var named = esc(r1.check.charAt(0).toLowerCase() + r1.check.slice(1));
      leadT = r1.measured === 'no' ? T('No, not measured: ', 'Não, não é medido: ') + named + '.' : WORD[r1.measured] + ': ' + named + '.';
    } else leadT = kinds.no && !kinds.yes && !kinds.partly ? T('No, the engine does not measure this.', 'Não, o motor não mede isto.')
      : kinds.no || kinds.partly ? T('Partly. Here is what is measured, and what is not:', 'Em parte. Isto é o que é medido, e o que não é:')
      : T('Yes. Here is what is checked:', 'Sim. Isto é o que é verificado:');
    var line = function (r) {
      var reads = r.measured === 'no' ? '' : T('It reads ', 'Lê ') + inline(r.reads.charAt(0).toLowerCase() + r.reads.slice(1)) + '. ';
      return reads + inline(stop(r));
    };
    var body = hit.length === 1 ? '<p class="cc-ask-key">' + line(hit[0]) + '</p>'
      : '<ul class="cc-ask-key cc-ask-reach">' + hit.map(function (r) { var st = stop(r); return '<li><strong>' + WORD[r.measured] + '</strong> · ' + esc(r.check) + (st ? ': ' + inline(st.charAt(0).toLowerCase() + st.slice(1)) : '.') + '</li>'; }).join('') + '</ul>';
    var res = '';
    if (hit.some(function (r) { return r.result === 'guidance'; })) {
      var all = shownComponents(), byN = {}; (sysData().components || []).forEach(function (c) { byN[c.name] = c; });
      var dn = all.filter(function (n) { var c = byN[n]; return c && (c.guidance || (c.description && String(c.description).trim())); }).length;
      if (all.length) res = '<p class="cc-ask-sub">' + T('In this system: ' + dn + ' of ' + all.length + ' components have written guidance.', 'Neste sistema: ' + dn + ' de ' + all.length + ' componentes têm orientação escrita.') + '</p>';
    }
    return '<p class="cc-ask-lead">' + leadT + '</p>' + body + res + (R.url ? '<div class="cc-ask-from"><a href="' + esc(R.url) + '" target="_blank" rel="noopener">' + T('Read more in the docs', 'Ler mais na documentação') + '</a></div>' : '');
  }
  // Whether a component is being retired, and what replaces it: the field its own page and its published text read
  // (retiring, control-center-data.mjs deprecationOf), else its stage. A replacement only when the system names one,
  // and never the component itself. → { from, instead } | null
  function retiredOf(c) {
    var r = c && c.retiring, s = c && c.status; if (!r && !(s && s.kind === 'deprecated')) return null;
    var to = r && r.instead;
    return { from: (r ? r.from : s.from) || '', instead: to && to !== c.name ? to : '' };
  }
  // The components whose own list of what they hold names this one, those only the code has among them.
  function builtFrom(name) {
    return (sysData().components || []).concat(sysData().notInFigma || []).filter(function (x) { return x.name !== name && (x.uses || []).some(function (u) { return (u && u.name || u) === name; }); }).map(function (x) { return x.name; });
  }
  // A component with no such mark whose own text, or another's, still calls it deprecated: that sentence, to be quoted.
  function saidRetired(c) {
    var nm = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), named = new RegExp('[^.]*\\b' + nm + '\\b[^.]*deprecat[^.]*|[^.]*deprecat[^.]*\\b' + nm + '\\b[^.]*', 'i'), hit = '';
    [c].concat(sysData().components || []).some(function (x) {
      var texts = [x.description, x.note, (x.intentLayer || {}).purpose].filter(Boolean).map(String);
      return texts.some(function (t) { var m = named.exec(t) || (x === c && /^\s*\W*deprecated\b[^.]*(\.[^.]*)?/i.exec(t)); if (m) hit = m[0].trim(); return !!m; });
    });
    return hit;
  }
  // Every question about retirement, answered in one place: whether a component is deprecated or still safe to use, what
  // replaces it, and which ones are. '' when the question is about something else (a prop, a token, how to retire one).
  var RETIRED = /\bdeprecat(ed|ion)\b|\bretir(ed|ing)\b|\bsuperseded\b|\bobsolete\b|\bbeing removed\b|\bphased out\b|\bstill supported\b/;
  var REPLACES = /\bwhat (replaces|replaced)\b|\breplacement (for|of)\b|\b(use|using) instead of\b|\bsuperseded by\b/;
  var SAFE = /\b(safe to use|(can|should|may) (i|we) (still |keep )?(use|using)|still (use|using))\b/;
  function retiredAnswer(lq, q) {
    // A component whose own name says "deprecated" is not a question about that: its name is left out before reading the words
    (sysData().components || []).forEach(function (c) { var n = String(c.name).toLowerCase(); if (RETIRED.test(n)) lq = lq.replace(new RegExp(n.split(/[^a-z0-9]+/).filter(Boolean).map(reEsc).join('[^a-z0-9]+'), 'g'), ' it '); });
    if (!RETIRED.test(lq) && !REPLACES.test(lq) && !SAFE.test(lq)) return '';
    if (/\bhow (do|can|should|to)\b|\bprocess\b|\b(when|who|where)\b|\bwhich products\b|\b(prop|propert|token|variable|variant|option|slot|event|icon)(s|y|ies)?\b/.test(lq)) return '';
    var pt = LANG === 'pt', T = function (en, p) { return pt ? p : en; }, comps = sysData().components || [];
    var link = function (n) { return compByName(n) ? pillLink(n) : pill(n); }, lead = function (h) { return '<p class="cc-ask-lead">' + h + '</p>'; };
    // The component it names: a name of one plain word too (button), which a question about anything else leaves alone.
    var ds = findComponents(phrases(q)), d = ds[0], words = q.toLowerCase().match(/[\w/-]+/g) || [];
    var c = d ? compByName(d.name) : comps.filter(function (x) { return words.indexOf(String(x.name).toLowerCase()) >= 0; })[0];
    if (ds.length > 1 && !RETIRED.test(lq) && !REPLACES.test(lq)) return '';   // one or the other: compared elsewhere
    if (!c && /\b(it|this one|this component)\b/.test(lq) && ctx.comp) c = compByName(ctx.comp.name);
    if (!c) {
      if (!RETIRED.test(lq) || !/\bcomponents?\b|\banything\b|\bwhat(’s|'s|s| is| are)\b|^\s*(is|are)\b/.test(lq) || /\b(release|recent|recently|last|lately|new|code|docs?|engine|checks?)\b/.test(lq)) return '';
      var dep = comps.filter(retiredOf);
      if (!dep.length) return lead(T('No component in ' + esc(SYS) + ' is marked deprecated.', 'Nenhum componente do ' + esc(SYS) + ' está marcado como descontinuado.'));
      return lead(T(dep.length + (dep.length === 1 ? ' component is' : ' components are') + ' deprecated.', dep.length + (dep.length === 1 ? ' componente está descontinuado.' : ' componentes estão descontinuados.'))) +
        '<ul class="cc-ask-key">' + dep.map(function (x) { var to = retiredOf(x).instead; return '<li>' + pillLink(x.name) + (to ? T(': use ', ': usa ') + link(to) + T(' instead', ' em vez dele') : '') + '</li>'; }).join('') + '</ul>';
    }
    var r = retiredOf(c), n = pillLink(c.name);
    if (!r) {
      var said = saidRetired(c);
      if (said) { ctx.comp = c; return lead(T(n + ' is not marked deprecated, but the system’s own text calls it so.', n + ' não está marcado como descontinuado, mas o texto do próprio sistema diz que sim.')) + '<p class="cc-ask-key">“' + esc(said) + '.”</p>'; }
      if (REPLACES.test(lq)) { ctx.comp = c; return lead(T(n + ' is not deprecated, so nothing replaces it.', n + ' não está descontinuado, por isso nada o substitui.')); }
      if (!RETIRED.test(lq)) return '';   // safe to use, and not retired: what else is known of it answers that
      ctx.comp = c; return lead(T('No. ' + n + ' is not marked deprecated.', 'Não. ' + n + ' não está marcado como descontinuado.'));
    }
    ctx.comp = c;
    var none = T('No replacement is recorded for it.', 'Não há um substituto registado.');
    if (REPLACES.test(lq)) return lead(r.instead ? T(n + ' is replaced by ' + link(r.instead) + '.', n + ' é substituído por ' + link(r.instead) + '.') : T(n + ' is deprecated. ', n + ' está descontinuado. ') + none);
    var yes = /^\s*(is|are|was)\b/.test(lq) && RETIRED.test(lq) && !/\bstill supported\b/.test(lq) ? T('Yes. ', 'Sim. ') : '';
    var by = !r.from ? '' : T(', as ' + esc(r.from) + ' says', ', segundo ' + esc({ 'the code': 'o código', Figma: 'o Figma', 'a release': 'uma versão' }[r.from] || r.from));
    var us = (c.usage || []).map(function (u) { return esc(typeof u === 'string' ? u : u.name || u.key); }), inner = builtFrom(c.name);
    return lead(yes + n + T(' is deprecated', ' está descontinuado') + by + '. ' + (r.instead ? T('Use ' + link(r.instead) + ' instead.', 'Usa ' + link(r.instead) + ' em vez dele.') : none)) +
      (us.length ? '<p class="cc-ask-key">' + T(us.length === 1 ? 'One product still uses it: ' : us.length + ' products still use it: ', us.length === 1 ? 'Um produto ainda o usa: ' : us.length + ' produtos ainda o usam: ') + us.join(', ') + '.</p>' : '') +
      (inner.length ? '<h4 class="cc-ask-key">' + T('Components built from it', 'Componentes construídos com ele') + '</h4><div class="cc-ask-pills cc-ask-key">' + inner.map(nameLink).join('') + '</div>' : '');
  }
  // The same question, said other ways, is read as one ("when is X the right choice" is when to use X).
  function plainAsk1(q) {
    return String(q)
      .replace(/^.*\banything (?:i|we|you) (?:should|must|can) never (?:do|use) with (\S+?)\s*\??$/i, 'when should I not use $1?')
      .replace(/^\s*is there (?:a|any) way to (disable|select|hide|clear|open|close) (\S+?)\s*\??$/i, 'can $2 be $1d?').replace(/^can (\S+) be (select|clear|open)d\?$/, 'can $1 be $2ed?')
      .replace(/^\s*(?:which|what) values can (?:i|we) (?:give|pass) to the (\w+) of (\S+?)\s*\??$/i, 'what $1 does $2 have?')
      .replace(/^\s*what would (?:break|change|happen) if (?:i|we) (?:removed?|deleted?|changed?) (\S+?)\s*\??$/i, 'which components use $1?')
      .replace(/^\s*(?:are we|is (?:the|our) (?:system|code)) (?:in sync|aligned|up to date|the same) (?:with|as) figma\s*\??$/i, 'which components do not match Figma?')
      .replace(/^\s*how many of (?:our|the) components are (?:never|not) used\s*\??$/i, 'which components are not used?')
      .replace(/^\s*([a-z]+[A-Z]\w*) (sizes|types|variants|options|props|events|tokens|colou?rs)\s*\??$/, 'which $2 does $1 have?')
      .replace(/^\s*(which|what) (?:bigger|larger|other|parent) components? (?:include|contain|hold|have|use)s? (\S+?)\s*\??$/i, 'which components use $2?')
      .replace(/^.*\b(?:should|must|can) (?:i|we|you) never (?:do|use) with (\S+?)\s*\??$/i, 'when should I not use $1?')
      .replace(/^\s*why (?:use|choose|pick) (\S+) (?:and not|instead of|over|rather than) (\S+?)\s*\??$/i, 'what is the difference between $1 and $2?')
      .replace(/^\s*(?:which|what) (?:parts|things|pieces|ones) (?:still )?(?:do not|don['’]?t) match figma\s*\??$/i, 'which components do not match Figma?')
      .replace(/^\s*who (?:uses|is using) (?:this|the|our) (?:design )?system\s*\??$/i, 'which products use the design system?')
      .replace(/^\s*(?:what is the size of|how (?:big|large) is) (?:this|the|our) (?:design )?system\s*\??$/i, 'how many components does the system have?')
      .replace(/^\s*how many (?:options|values|choices) does (\S+?)(?:'s|’s)? (\w+) (?:have|take|accept)\s*\??$/i, 'what $2 does $1 have?')
      .replace(/^\s*what (?:is|are) (?:the |an? )?(\S+) (?:used|good|meant|made|intended) for\s*\??$/i, 'what is the purpose of $1?')
      .replace(/^\s*(which|what) (.+?) tokens are there\s*\??$/i, 'which $2 tokens exist?')
      .replace(/^\s*(which|what) (.+?) (are there|exist) in (\S+?)\s*\??$/i, '$1 $2 does $4 have?')
      .replace(/^\s*what (?:parts|components|pieces) (?:make up|form) (\S+?)\s*\??$/i, 'what is $1 made of?')
      .replace(/^\s*what is the (?:most recent|latest|newest|last) (?:change|update) (?:to|of|in|on) (\S+?)\s*\??$/i, 'what was the last change to $1?')
      .replace(/^\s*which components? (?:is|are) used by (?:the )?most (?:other )?components\b/i, 'what is the most used component')
      .replace(/\b(only|just) (for|on) figma\b/i, 'only in Figma').replace(/^\s*how many components are .*\bonly in figma\s*\??$/i, 'which components are only in Figma?')
      .replace(/^\s*is (\S+) able to\b/i, 'can $1')
      .replace(/^\s*(should|can|could|may) (an? |the )?(\S+) be used (?=(for|as|to|in|on|with|inside|between)\b)/i, 'can I use $2$3 ')
      .replace(/^\s*is it (fine|good|bad|wrong|right|okay|ok|allowed|a good idea|a bad idea) to (?=(use|put|place|have)\b)/i, 'can I ')
      .replace(/\bwhere (should|do|can) (i|we) (not|never) use\b/i, 'when should I not use')
      .replace(/^\s*(what are the )?(best practices?|good practices?|do'?s and don'?ts|recommendations?) (for|with|of|on|when using) /i, 'what are the rules for ')
      .replace(/^\s*who (worked on|touched|edited|modified|updated|fixed) (\S+?)( (last|most recently|recently|lately|the last time))?\s*\??$/i, 'who changed $2 last?')
      .replace(/^\s*what are the (\w+) values\s*\??$/i, 'which $1 tokens exist?')
      .replace(/^\s*(which|what) token (should i use |do i use |is )?for (?:a |an |the )?(\w+?)s? (radius|corner radius|padding|shadow)\s*\??$/i, 'what is the $4 of $3s?')
      .replace(/\bwhen is (\S+) (the )?(right|best|good|correct) (choice|option|one|component|fit)\b/i, 'when should I use $1')
      .replace(/\bwhen (would|do|does|can) (i|we|one|someone|you) (pick|choose|reach for|go for|go with|need) (?=\S)/i, 'when should I use ')
      .replace(/^\s*(what|which) are (the )?components (that |which )?(?=(use|have|contain|include|need|are)\b)/i, 'which components ')
      .replace(/^\s*(list|show me|tell me|name|give me)( all)?( the)? (sizes|states|statuses|types|variants|styles|options|alignments|orientations|positions) (of|for|in) (?=\S)/i, 'what $4 does ')
      .replace(/^\s*(any (rules|advice|tips|guidance)|what are the rules) (for|on|about|with|when) (using )?/i, 'what are the rules for ');
  }
  function answerPick(q0) {
    q0 = plainAsk1(q0);
    // Whether something is being retired, and what to use in its place, is never a job to find a component for
    var jq = String(q0).toLowerCase(); if (jobAsked(jq) && !ctx.engine && !retiredAnswer(jq, q0) && !/\b(differ\w*|issues?|tokens?|figma|props?)\b/.test(jq) && !compsNamed(q0).some(function (x) { return DOCS[x.c.name] && DOCS[x.c.name].forWhat; })) { var jr0 = rankComponents(q0); if (jr0.length && jr0[0].s >= 4) return whichAnswer(q0, jr0); }
    ctx.none = false;   // set where the data itself says nothing here knows: the docs are not asked to guess instead
    var html = answerCore(q0), lq = String(q0).toLowerCase();
    var guess = /won’t guess|don’t have a written answer/.test(html) || (/^(<p class="cc-ask-sub[^>]*>[\s\S]*?<\/p>)?<p class="cc-ask-lead">Use <a /.test(html) && !/\b(which|what) (component|one|button|card|input|field|chip|tab)\b|\bcomponents? (for|to)\b|\bshould i use\b|\bwhat do i use\b|\bshow\b|\bdisplay\b|\bpick\b|\bchoose\b/.test(lq));
    if (!guess || ctx.clarify || ctx.none) return html;
    if (!/\b(engine|audit)\b/.test(lq)) { var gl = guidanceAnswer(q0); if (gl) return gl; }
    var r = docsRetrieve(q0); return docsStrong(r) ? renderSection(r, r.top) : html;
  }
  function answerCore(q0) {
    q0 = String(q0).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // A slip of one letter in the words of a ranking still asks for it: "what is the mos used button" (16 December 2026).
    q0 = q0.replace(/\b(mos|mots|mosst|msot|moust)\b/gi, 'most').replace(/\b(usde|uesd|use d|usd)\b/gi, 'used');
    if (ctx.clarify) {
      var cl = ctx.clarify; ctx.clarify = null;
      var reply = q0.trim().replace(/[?.!]+$/, '');
      if (reply.split(/\s+/).length <= 6 && !/^(how|what|which|when|where|why|who|can|does|do|is|are|should)\b/i.test(reply)) {
        q0 = findComponents(phrases(reply)).length ? (cl === 'job' ? 'when should i use ' : 'how do i use ') + reply : 'which component should i use to ' + reply.replace(/^(to|for)\s+/i, '');
      }
    }
    var ft = fixTypos(q0), rw = readWords(ft.q), q = rw.q.replace(/\bprimary colou?r\b/i, 'primary brand colour').replace(/\b(times? out|timed out|timeouts?)\b/ig, 'expired')
      // The same question in fewer words. Each of these was refused while its longer form was answered, so the words
      // a person actually types are read as the words the answers are written for (the owner's, 15 December 2026).
      .replace(/^\s*(what'?s|whats) new\s*\??\s*$/i, 'what changed recently')
      .replace(/^\s*(how adopted is|what is the adoption of|what'?s the adoption of)\b.*/i, 'which products use the system')
      .replace(/\bwhat hex( code| value)? (is|for)\b/i, 'what colour is')
      .replace(/^\s*(do|does|will|are|is) (you|it|the engine|we)? ?(ever )?(stor\w*|upload\w*|send\w*|shar\w*|collect\w*|keep\w*) (a copy of )?(our|my|any|the) (figma )?(data|code|files?|designs?|tokens)\s*\??\s*$/i, 'is anything sent anywhere')
      .replace(/^\s*adoption\s*\??\s*$/i, 'which products use the system')
      .replace(/^\s*how accessible (are we|is it|is our (design )?system)\s*\??\s*$/i, 'how accessible is the system')
      .replace(/^\s*accessibility summary\s*\??\s*$/i, 'how accessible is the system')
      .replace(/^\s*(tokens|products|decisions|prototypes|requests|icons)\s*\??\s*$/i, 'what is on the $1 page'), note = '';
    if (ft.fixed.length) note += '<p class="cc-ask-sub cc-ask-read">Read ' + ft.fixed.map(function (w) { return '“' + esc(w[0]) + '” as “' + esc(w[1]) + '”'; }).join(', ') + '.</p>';
    if (rw.used.length) note += '<p class="cc-ask-sub cc-ask-read">Read ' + rw.used.map(function (w) { return '“' + esc(w[0]) + '” as ' + pill(w[1]); }).join(', ') + ', from the team’s word list.</p>';
    var lqa = q.toLowerCase();
    // A follow-up keeps the subject of the question before it: "How many deterministic checks?", then "Which ones are
    // used the most?" asks about the checks. Only when the follow-up names no subject of its own and points back
    // (which ones, those, them), and said in a line above the answer (the owner's, 15 December 2026).
    var SUBJ = /\b(checks?|gates?|rules?|tokens?|variables?|components?|decisions?|products?|brands?|icons?|props?|themes?|modes?|differences?|verifica\w*|regras?|componentes?|decis\w*|produtos?|marcas?|icones?)\b/;
    var ownSubj = lqa.match(SUBJ), wasSubj = ctx.subject;
    if (ownSubj) ctx.subject = ownSubj[1].replace(/^(check|gate|rule|token|variable|component|decision|product|brand|icon|prop|theme|mode|difference)$/, '$1s');
    else if (wasSubj && !namedIn(q).length && /\b(which ones?|the ones?|those|these|them|they|each one|that one)\b|^\s*(and|what about|how about|e)\b/.test(lqa)) {
      lqa = /\bones?\b/.test(lqa) ? lqa.replace(/\bones?\b/, wasSubj) : /\b(those|these|them|they)\b/.test(lqa) ? lqa.replace(/\b(those|these|them|they)\b/, wasSubj) : lqa + ' ' + wasSubj;
      q = lqa;
      note += '<p class="cc-ask-sub cc-ask-read">' + (LANG === 'pt' ? 'Sobre ' + esc(wasSubj) + ', da tua pergunta anterior.' : 'About the ' + esc(wasSubj) + ', from your last question.') + '</p>';
    }
    // A topic alone ("checks", "gates") is no question: ask back what about it, with the usual questions to pick.
    // One vocabulary for all of them: a check, a gate, a guardrail, a safeguard and "deterministic" are the same thing
    // said in different words, so each one lands on the same answer (the owner's, 15 December 2026).
    if (/^\s*(the |our |all )?(checks?|gates?|guard ?rails?|safe ?guards?|deterministic|rules?|verifica\w*|regras?|prote\w*)\s*\??\s*$/.test(lqa)) {
      var PTq = LANG === 'pt';
      return note + '<p class="cc-ask-lead">' + (PTq ? 'O que queres saber sobre as verificações?' : 'What do you want to know about the checks?') + '</p>' +
        follow(PTq ? ['Quantas verificações tem o motor?', 'Quais são as verificações que mais falham?', 'Quando correm as verificações?'] : ['How many checks does the engine have?', 'Which checks fire the most?', 'When do the checks run?']);
    }
    // One word that names nothing of the system ("question") is no question either: ask back, never a guess from the docs
    // (the owner's, 15 December 2026). A component, a page or a token named alone goes on to its own answer.
    var oneWord = lqa.trim().replace(/[?.!]+$/, '');
    if (/^[a-zà-ú-]{3,}$/.test(oneWord) && !ENGINE_TOPIC.test(oneWord) && !/^(figma|storybook|contrast|wcag|a11y|accessibility|tokens?|components?|brands?|themes?|modes?|icons?|motion|typography|parity|lint\w*|docs?|documentation|decisions?|rules?|products?|playground|prototypes?|requests?|usage|history|changelog|status|health|dependencies|templates?)$/.test(oneWord) && !findComponents(phrases(oneWord)).length && !pageNamed(oneWord) && !(D.allVars || []).some(function (v) { return String(v.figma || '').toLowerCase().indexOf(oneWord) >= 0 || String(v.var || '').toLowerCase().indexOf(oneWord) >= 0; })) {
      return note + '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'O que queres saber sobre “' + esc(oneWord) + '”?' : 'What do you want to know about “' + esc(oneWord) + '”?') + '</p>' +
        '<p class="cc-ask-key">' + (LANG === 'pt' ? 'Escreve a pergunta inteira, por exemplo: qual é o componente mais complexo?' : 'Ask it as a whole question, for example: which component is the most complex?') + '</p>';
    }
    if ((/\b(passwords?|credentials?|secrets?|api keys?)\b/.test(lqa) && /\b(give|tell|send|share|show|what'?s|what is)\b/.test(lqa) && !/\b(field|input|component|token|prop)\b/.test(lqa))
      || /\bis (figma|github|gitlab|it|the site) (down|up)\b|\boutage\b/.test(lqa)
      || (/\b(better|best)\b/.test(lqa) && /\b(react|vue|angular|svelte)\b.*\b(react|vue|angular|svelte)\b/.test(lqa))
      || /^\s*(please |can you |could you )*(translate\b|(does it )?(write|sing|tell)( me)?( about)?( an?)? (poem|song|story|joke|essay)\b)/.test(lqa)
      || /\bsummar\w*\s+(the|this|today'?s|some|my)\s+(news|book|article|film|movie|email|meeting|weather)\b/.test(lqa)
      || (/\b(cost|costs|salary|earns?|paid|hourly|budget)\b/.test(lqa) && /\b(designers?|developers?|team|person|people|hire|freelancer)\b/.test(lqa))
      || /\bexplain\b.*\b(api|hooks|javascript|typescript|css)\b|\bcomposition api\b|\boptions api\b/.test(lqa)) { ctx.refused = true; var rf = note + noneAnswer(q); ctx.refused = false; return rf; }
    var exactA = writtenAnswer(q, 2); if (exactA) return note + exactA;   // asked in a written answer's own words
    var topicA = reachAnswer(lqa) === '' ? writtenAnswer(q, 3) : ''; if (topicA) return note + topicA;   // or about the one thing a written answer is for
    // A comment pasted whole: what it asks is matched on its own, so a word said on the way ("a spacing value") is not the subject.
    if (q.trim().split(/\s+/).length > 25) { var askS = q.split(/(?<=[.!?])\s+/).filter(function (x) { return /\?\s*$/.test(x); }).join(' '); var askW = askS && reachAnswer(lqa) === '' ? writtenAnswer(askS, 0) : ''; if (askW) return note + askW; }
    var factA = askedFact(q, lqa); if (factA) return note + factA;
    var reachA = reachAnswer(lqa); if (reachA) return note + reachA;
    // "Does it check spelling?": nothing measured is named, so only docs that name it may answer, never the page on when checks run.
    var chk = lqa.match(/^\s*(?:does|do|can|will|could) (?:it|you|they|the engine|this) (?:also |even )?(?:check|measure|test|detect|catch|lint)(?: for| the| if| that)? (.{4,}?)\s*\??\s*$/);
    if (chk) {
      var chkW = plainWords(chk[1]).filter(function (w) { return !/^(check|automatic\w*|every|each)$/.test(w); }), chkD = docsIndex();
      if (chkW.length && !chkD.items.some(function (x) { return chkW.some(function (w) { return x.hb.indexOf(stem(w)) >= 0 || x.hb.indexOf(w) >= 0; }); })) return note + noneAnswer(q, []);
    }
    // How a number on a page is worked out: the docs' How each number is counted, the part for that card
    var namedTok = /[A-Za-z0-9]+(?:\/[A-Za-z0-9-]+)+/.test(q) && (D.allVars || []).filter(function (v) { return new RegExp('(^|[^\\w/])' + v.figma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\w/])').test(q); }).sort(function (a, b) { return b.figma.length - a.figma.length; })[0];
    if (namedTok) {
      if (!namedTok.var) return note + '<p class="cc-ask-lead">' + (LANG === 'pt' ? '<code>' + esc(namedTok.figma) + '</code> só existe no Figma: o código não tem uma variável CSS para ele.' : '<code>' + esc(namedTok.figma) + '</code> is in Figma only: the code has no CSS variable for it.') + '</p>' +
        '<dl class="cc-ask-kv cc-ask-key">' + (namedTok.modes || ['Value']).map(function (m, i) { return '<dt>' + esc(m) + '</dt><dd><span class="cc-ask-fact">' + esc((namedTok.values || [])[i] == null ? '—' : namedTok.values[i]) + '</span></dd>'; }).join('') + '</dl>';
      if (POINTSQ.test(lqa) && (namedTok.aliases || []).filter(Boolean).length) return note + pointsTo(namedTok);
      var tka = tokenAnswer('--' + namedTok.var.replace(/^--/, ''), null); if (tka) return note + tka;
    }   // a token named by its full path
    if (/\btokens?\b/.test(lqa) && /\b(ai|llm|burn\w*|spen[dt]|prompts?|model)\b/.test(lqa) && !/\b(design|css|colou?r|spacing)\b/.test(lqa)) { var aiW = writtenAnswer(q, 0); if (aiW) return note + aiW; var aiD = docsRetrieve(q); if (docsStrong(aiD)) return note + renderSection(aiD, aiD.top); return note + noneAnswer(q, []); }
    // What the checks are, counted from the engine's own code, beats any section of the docs that happens to use
    // one of their words: the parity part's docs call its checks gates, and "how many deterministic gates" was
    // answered with that part's 25 rather than the engine's own count (the owner's, 15 December 2026).
    if (/\bhow many\b.*\b(checks?|rules?|tests?|gates?|guard ?rails?|safe ?guards?)\b|\b(checks?|rules?|gates?|guard ?rails?|safe ?guards?) count\b|\bnumber of (checks|rules|tests|gates|guard ?rails|safe ?guards)\b|\bdeterministic\b|\bcount of (checks|gates|guard ?rails|safe ?guards)\b/.test(lqa) && !/\b(fail|failing|failed|pass|passing|open|broken)\b/.test(lqa)) { var ca = checksAnswer(lqa); if (ca) return note + ca; }
    // What this page holds, and what it can be asked. Each of these was refused by a page whose whole purpose is to
    // answer them (the owner's, 15 December 2026).
    if (/^\s*(what|which) (pages?|sections?|tabs?|views?) (are there|does (this|it) have|exist)\b|\bwhat pages\b|\blist the pages\b/.test(lqa)) {
      var ps2 = PAGES.filter(function (x) { return x && x.name; });
      if (ps2.length) return note + '<p class="cc-ask-lead">This control center has ' + ps2.length + ' pages.</p>' +
        '<div class="cc-ask-pills cc-ask-key">' + ps2.map(function (x) { return pill(x.name); }).join('') + '</div>';
    }
    if (/^\s*(what do you know|what can i ask|what can you (do|answer)|what are you for)\s*\??\s*$/.test(lqa)) {
      return note + '<p class="cc-ask-lead">Everything this page holds about ' + esc(SYS) + ': its components, their props, variants and tokens, what matches Figma, what the last accessibility check found, what is documented, and the decisions your team recorded.</p>' +
        '<p class="cc-ask-key cc-ask-sub">It answers from this page alone. Nothing is sent anywhere, and no model is asked.</p>';
    }
    // Asked as a share rather than a count. The same figures the Status page shows, said as a percentage, because a
    // team reporting upwards asks for it that way and each of these was refused (the owner's, 15 December 2026).
    if (/\b(percent\w*|per cent|proportion|fraction|share|how complete)\b/.test(lqa)) {
      var allC2 = shownComponents(), tot2 = allC2.length, of = function (n, d) { return d ? Math.round(n * 100 / d) + '%' : '—'; };
      var byName2 = {}; (D.components || []).forEach(function (c) { byName2[c.name] = c; });
      var pct = null, say = '';
      if (/\bdocument\w*/.test(lqa)) {
        var dn = allC2.filter(function (n) { var c = byName2[n]; return c && (c.guidance || (c.description && String(c.description).trim())); }).length;
        pct = of(dn, tot2); say = dn + ' of ' + tot2 + ' components have written guidance';
      } else if (/\bno props\b|\bwithout props\b/.test(lqa)) {
        var np2 = allC2.filter(function (n) { var c = byName2[n] || {}; return !(((c.props && c.props.length ? c.props : (c.api && c.api.props)) || c.controls || []).length); }).length;
        pct = of(np2, tot2); say = np2 + ' of ' + tot2 + ' components take no props';
      } else if (/\balias\w*/.test(lqa)) {
        var vs2 = D.allVars || [], av = vs2.filter(function (v) { return (v.aliases || []).filter(Boolean).length; }).length;
        pct = of(av, vs2.length); say = av + ' of ' + vs2.length + ' tokens point at another token';
      } else if (/\bbuilt\b|\bcomplete\b|\bdone\b/.test(lqa)) {
        var nb = (D.notAgreed || []).length + (D.figmaComponents || []).filter(function (f) { return allC2.indexOf(f.name || f) < 0; }).length;
        pct = of(tot2, tot2 + nb); say = tot2 + ' of ' + (tot2 + nb) + ' components Figma defines are built';
      } else if (/\btokens?\b/.test(lqa) && /\bused\b/.test(lqa)) {
        var ut = (D.usedTokens || []).length, at = (D.allVars || []).length;
        pct = of(ut, at); say = ut + ' of ' + at + ' tokens are used in the code';
      }
      if (pct) return note + '<p class="cc-ask-lead">' + esc(pct) + ' — ' + esc(say) + '.</p>' +
        '<p class="cc-ask-key cc-ask-sub">Counted from the same data the Status page shows.</p>';
    }
    // Which components a check actually found something on, and which have no variants: both are in the data, and both
    // were being handed a docs section on how to build a component.
    if (/\bcomponents?\b/.test(lqa) && /\b(fail|failing|have|with)\b/.test(lqa) && /\bcontrast\b|\baccessib\w*|\ba11y\b/.test(lqa)) {
      var failing = (D.components || []).filter(function (c) { return (c.a11yFindings || []).length; });
      if (!failing.length) return note + '<p class="cc-ask-lead">No component here has an accessibility issue from its last check.</p>';
      return note + '<p class="cc-ask-lead">' + failing.length + (failing.length === 1 ? ' component has' : ' components have') + ' an accessibility issue.</p>' +
        '<div class="cc-ask-pills cc-ask-key">' + failing.map(function (c) { return pillLink(c.name); }).join('') + '</div>';
    }
    if (/\bcomponents?\b/.test(lqa) && /\bno variants?\b|\bwithout variants?\b|\bhave no (options|states)\b/.test(lqa)) {
      var noVar = shownComponents().filter(function (n) { var c = (D.components || []).filter(function (x) { return x.name === n; })[0] || {}; return !((c.controls || []).length); });
      if (!noVar.length) return note + '<p class="cc-ask-lead">Every component here has at least one variant.</p>';
      return note + '<p class="cc-ask-lead">' + noVar.length + (noVar.length === 1 ? ' component has' : ' components have') + ' no variants.</p>' +
        '<div class="cc-ask-pills cc-ask-key">' + noVar.map(pillLink).join('') + '</div>';
    }
    // A token named by any of its spellings, asked what it points to, whether anything uses it, or what a change to it
    // would reach. The alias answer above only fires for a full Figma path, so "what does bc-space-s point to" was
    // refused outright (the owner's, 15 December 2026).
    if (/\bpoints? to\b|\balias\w*|\brefer\w*|\bbased on\b|\bused anywhere\b|\bis it used\b|\bbreaks? if\b|\bdepends? on\b|\baffects?\b|\bimpact\b|\brename\b/.test(lqa)) {
      var tkQ = tokenNamed(lqa);
      if (tkQ) {
        var tkName2 = tkQ.var ? '--' + String(tkQ.var).replace(/^--/, '') : tkQ.figma;
        // What it points to.
        if (/\bpoints? to\b|\balias\w*|\brefer\w*|\bbased on\b/.test(lqa)) {
          var al = (tkQ.aliases || []).filter(function (x, n, arr) { return x && arr.indexOf(x) === n; });
          if (al.length) return note + '<p class="cc-ask-lead">' + pill(tkName2) + ' points to ' + al.map(pill).join(' and ') + '.</p>' +
            ((tkQ.modes || []).length > 1 && al.length === 1 ? '<p class="cc-ask-key">The same in every mode.</p>' : '');
          return note + '<p class="cc-ask-lead">' + pill(tkName2) + ' points to nothing else: it holds its own value.</p>' +
            '<dl class="cc-ask-kv cc-ask-key">' + (tkQ.modes || ['Value']).map(function (m, n) { return '<dt>' + esc(m) + '</dt><dd><span class="cc-ask-fact">' + esc((tkQ.values || [])[n] == null ? '—' : tkQ.values[n]) + '</span></dd>'; }).join('') + '</dl>';
        }
        // Whether anything uses it, and what a change would reach: the components whose own token list holds it.
        var norm2 = function (x) { return String(x || '').toLowerCase().replace(/^--/, '').replace(/[^a-z0-9]/g, ''); };
        var tgt = norm2(tkQ.var || tkQ.figma);
        var readers2 = (D.components || []).filter(function (c) {
          var ts = (c.allTokens || c.tokens || []).concat(((c.ownTokens || {}).colors || []), ((c.ownTokens || {}).sizes || []));
          return ts.some(function (t) { return norm2(t && (t.var || t.figma || t)) === tgt; });
        }).map(function (c) { return c.name; });
        var alsoUsed = (D.usedTokens || []).some(function (u) { return norm2(u) === tgt; });
        if (!readers2.length) return note + '<p class="cc-ask-lead">' + pill(tkName2) + (alsoUsed ? ' is used in the code, and no component here records reading it.' : ' is not recorded as used by any component.') + '</p>';
        return note + '<p class="cc-ask-lead">' + pill(tkName2) + ' is read by ' + readers2.length + (readers2.length === 1 ? ' component' : ' components') + ', so a change to it reaches ' + (readers2.length === 1 ? 'that one' : 'all of them') + '.</p>' +
          '<div class="cc-ask-pills cc-ask-key">' + readers2.map(pillLink).join('') + '</div>';
      }
    }
    // Answered in one place, from the record: no reader after this one takes the question for another
    var ra = retiredAnswer(lqa, q); if (ra) { ctx.written = ctx.exact = true; return note + ra; }
    var xa = extraAnswer(lqa, q); if (xa) return note + xa;
    var ct = countAnswer(lqa); if (ct) return note + ct;
    var df = dataFactAnswer(lqa, q); if (df) return note + df;
    var te = teamEarly(lqa); if (te) return note + te;
    // How much documentation is left: the Documentation card's own counts, never the docs on how it is counted (15 December 2026).
    var DT = window.CC_DOC_TODO;
    if (DT && /\b(documentation|docs?|document\w*)\b/.test(lqa) && /\b(how (many|much)|left|to ?do|todo|missing|need|remain\w*|pending|outstanding)\b/.test(lqa) && !/\b(counted|calculated|worked out|percent\w*|mean|numbers?|cards?|left out|leaves? out|includ\w*|exclud\w*)\b/.test(lqa)) {
      // The menu's components alone, a part counted with its component: the numbers agree with the menu's (15 December 2026).
      var shownD = shownComponents(), ownerOf = function (n) { return shownD.indexOf(n) >= 0 ? n : shownD.indexOf(n.split('/')[0]) >= 0 ? n.split('/')[0] : null; };
      var dRows = DT.rows.filter(function (r) { return ownerOf(r.c); });
      var dTodo = dRows.filter(function (r) { return r.st === 'todo'; }), dCheck = dRows.filter(function (r) { return r.st === 'check'; });
      if (!dRows.length) return note + '<p class="cc-ask-lead">Nothing is left to write: every component’s documentation is done.</p>';
      var perC = {}; dRows.forEach(function (r) { var c = ownerOf(r.c); perC[c] = (perC[c] || 0) + 1; });
      var cs = Object.keys(perC).sort(function (a, b) { return perC[b] - perC[a] || a.localeCompare(b); });
      var nD = askedCount(lqa) || 6;
      return note + '<p class="cc-ask-lead">' + dTodo.length + ' piece' + (dTodo.length === 1 ? '' : 's') + ' of documentation to write and ' + dCheck.length + ' to review, across ' + cs.length + ' component' + (cs.length === 1 ? '' : 's') + '.</p>' +
        chartUl(cs.slice(0, nD).map(function (n) { return { h: '<code>' + esc(n) + '</code>', n: perC[n] }; })) +
        '<p class="cc-ask-key">' + shownD.filter(function (n) { return !perC[n]; }).length + ' of ' + shownD.length + ' components have their documentation complete.</p>' +
        '<div class="cc-about-links cc-ask-key"><a class="cc-btn" href="#documentation" data-ask-go-page>Open the Documentation page</a></div>';
    }
    var ua = usageAnswer(lqa); if (ua) return note + ua;
    var cn = countedAnswer(lqa); if (cn) return note + cn;
    // A page of the control center: what it shows, where its data comes from, when it was built (each page's Info)
    var pa = pageAnswer(lqa); if (pa) return note + pa;
    // The latest decisions, and deprecations in the history: lists, not a search
    var bs = besideAnswer(lqa); if (bs) return note + bs;
    // "Who made the last change to the system": its components' own history, the commits that changed them, never the
    // docs on how the engine updates itself (the owner's, 15 December 2026).
    if (/\b(who|when|what)\b/.test(lqa) && /\b(last|latest|newest|most recent|recent)\b/.test(lqa) && /\b(changes?|changed|edits?|edited|updates?|updated|commits?)\b/.test(lqa) && !/\b(engine|install\w*|version|release notes?)\b/.test(lqa) && !compsNamed(q).length) {
      var PTc = LANG === 'pt', TT = function (en, p) { return PTc ? p : en; }, chg = [];
      chg = changesAll();
      if (!chg.length) return note + '<p class="cc-ask-lead">' + TT('No change is recorded here yet.', 'Ainda não há nenhuma alteração registada aqui.') + '</p>';
      var last = chg[0], whoC = String(last.e.by || last.e.author || '').replace(/^Done by\s*/, ''), sameC = last.of, inSrc = ', ' + esc(whereSaid(last.e));
      return note + '<p class="cc-ask-lead">' + TT((whoC ? esc(whoC) + ' made the last change, on ' : 'The last change was on ') + esc(dayOf(last.e.date)) + inSrc + '.', (whoC ? esc(whoC) + ' fez a última alteração, a ' : 'A última alteração foi a ') + esc(dayOf(last.e.date)) + inSrc + '.') + '</p>' +
        '<p class="cc-ask-key">' + esc(last.e.subject || '') + '</p>' +
        (sameC.length ? '<p class="cc-ask-key">' + (last.e.src === 'decisions' ? TT('It is about ', 'É sobre ') : TT('It changed ', 'Alterou ')) + sameC.map(function (n) { return '<code>' + esc(n) + '</code>'; }).join(', ') + '.</p>' : '') +
        (last.e.url ? '<div class="cc-about-links cc-ask-key"><a class="cc-btn" href="' + esc(last.e.url) + '" target="_blank" rel="noopener">' + (last.e.src === 'code' ? TT('Open the commit', 'Abrir o commit') : TT('Open it', 'Abrir')) + '</a></div>' : '');
    }
    // "Who made the last decision" as much as "the latest decisions": answered from the decisions themselves, never the
    // docs on how they are recorded (the owner's, 15 December 2026).
    if ((/\b(recent|latest|last|list|all|show)\b/.test(lqa) && /\bdecisions\b/.test(lqa) || /\b(latest|last|newest|most recent)\b/.test(lqa) && /\bdecision\b/.test(lqa)) && !/\bhow\b/.test(lqa)) {
      var rd = recentDecisions(); if (rd) return note + rd;
      if (D.decisions) return note + '<p class="cc-ask-lead">No decision is recorded in ' + esc(SYS) + ' yet.</p><div class="cc-about-links cc-ask-key"><a class="cc-btn" href="#decisions" data-ask-go-page>Open the Decisions page</a></div>';   // in English, as the latest decisions are
    }
    if (/\bdeprecat/.test(lqa) && /\b(release|recent|recently|last|lately|new)\b/.test(lqa) && !/\btokens?\b/.test(lqa)) return note + deprecationsAnswer();
    // How many checks the engine runs: the counts its features page gives each part
    // The system's version, however it is asked
    if (/\b(what|which) (system )?version\b.*\b(system|we|our|ds|library|product|run|runs)\b|\bversion (are|do) we\b|\bversion does (my|our|the) product\b/.test(lqa) && !/\b(node|engine|git|npm|figma)\b/.test(lqa)) { var sv = systemDataAnswer('what is the latest version', 'what is the latest version', []); if (sv) return note + sv; }
    // A number question about the engine or the docs ("what node version", "how many checks"): the fact, unless it names a component outright
    if (FACTQ.test(lqa) && !TOKENISH.test(lqa) && !/\b(components?|brands?|products?|modes?|themes?|props?|decisions?|tasks?|issues?|pages?|differences?|guidance|breakpoints?|marcas|componentes)\b/.test(lqa) && !(D.components || []).some(function (c) { return lqa.indexOf(String(c.name).toLowerCase()) >= 0; })) { var fw = writtenAnswer(q, 0.8); if (fw) return note + fw; var fq = factAnswer(q); if (fq) return note + fq; }
    // An engine question goes to the engine's answers and docs, before any component is matched.
    if (!ctx.clarify && questionKind(lqa) === 'engine' && !joinedName(lqa)) {
      var DRk = docsRetrieve(q), DSk = docsStrong(DRk);
      var wak = writtenAnswer(q, DSk ? DRk.top.cov : 0); if (wak) return note + wak;
      if (DSk) return note + renderSection(DRk, DRk.top);
      var surek = docsAnswer(q, true); if (surek) return note + surek;
      if (FACTQ.test(lqa)) { var fak = factAnswer(q); if (fak) return note + fak; }
      var engk = engineAnswer(q, [], true); if (engk) return note + engk;
    }
    var all = findComponents(phrases(q));
    var nfw = nameFromWords(lqa);
    if (nfw && DOCS[nfw.name] && (!all.length || (nfw.name.length > all[0].name.length && nfw.name.toLowerCase().indexOf(all[0].name.toLowerCase()) >= 0))) all = [DOCS[nfw.name]];   // "the primary button", "radio buttons"
    // A job described with a loose word ("a floating card for a guided tour"): when the job match is far stronger than the word's own component, the job wins.
    if (all.length && /\b(need|want|which component|what component|what do i use|is there (a|any) component|looking for)\b/.test(lqa) && !new RegExp('\\b' + all[0].name.toLowerCase() + '\\b').test(lqa)) {
      var rkj = rankComponents(q), mine = rkj.filter(function (x) { return x.d.name === all[0].name; })[0];
      if (rkj.length && rkj[0].d.name !== all[0].name && rkj[0].s >= 2 * ((mine && mine.s) || 0)) return note + whichAnswer(q, rkj);
    }
    // Not about one named component, and the engine's docs clearly answer it: the docs, before any guess about components or the system's numbers.
    var named = (D.components || []).some(function (c) { return new RegExp('\\b' + String(c.name).toLowerCase().replace(/[^a-z0-9]/g, '.') + '\\b').test(lqa); });
    // One component named outright, and a question about one field of its data: that field.
    var namedC = (D.components || []).filter(function (c) { var n = String(c.name); return /[A-Z0-9]/.test(n.slice(1)) || /^[a-z]/.test(n) ? new RegExp('\\b' + n.toLowerCase().replace(/[^a-z0-9]/g, '.') + '\\b').test(lqa) : new RegExp('\\b' + n + '\\b').test(q); })   /* a plain-word name (Value) counts only as written */.sort(function (a, b) { return b.name.length - a.name.length; })[0];
    if (namedC) { var cf = fieldAnswer(namedC, lqa); if (cf) { ctx.comp = namedC; return note + cf; } }
    var sf = systemFieldAnswer(lqa); if (sf) return note + sf;
    var tz = teamAnswer(lqa, all, namedC); if (tz) return note + tz;
    var bz = backlogAnswer(lqa); if (bz) return note + bz;
    var dz = designAnswer(lqa, all, namedC); if (dz) return note + dz;
    var WHICHC = /\b(which|what) (component|one|button|card|input|field|chip|tab|list)\b|\bcomponents? (for|to)\b|\bshould i use\b|\bwhat do i use\b/;
    if (!named && !WHICHC.test(lqa) && !ctx.clarify && (ENGINEISH.test(lqa) || TOOLISH.test(lqa))) {
      var dr = docsRetrieve(q);
      var wa1 = writtenAnswer(q, docsStrong(dr) ? dr.top.cov : 0); if (wa1) return note + wa1;
      if (dr && dr.top && dr.top.sure) return note + renderSection(dr, dr.top);
      if (docsStrong(dr)) return note + renderSection(dr, dr.top);
    }
    if (all.length >= 2 && has(q, /\bvs\.?\b|\bversus\b|\bor\b|\bcompare|\bdifference between\b|\bbetter\b|\binstead of\b/)) {
      ctx.comp = all[0];
      return note + compareAnswer(all[0], all[1]);
    }
    var bld = buildAnswer(q, all); if (bld) return note + bld;
    var nw = q.trim().split(/\s+/).length, lq0 = q.toLowerCase();
    var JOB = /\b(which|what) (component|should i use|do i use|to use|can i use|button|card|input|field|chip|tab)\b|\bcomponent for\b|\bwhat (do|should) i use\b/.test(lq0) || /^\s*(which|what) [a-z]+ (do|should|can) (i|we) use\b/.test(lq0) && kindsNamed(lq0).length > 0;
    if (!all.length && /\baccessib|\ba11y\b|\bwcag\b/.test(lq0) && /\boverall\b|\bscore\b|\bresults?\b|\bwhich components\b|\bcomponents\b|\bhow many\b|\bsystem\b/.test(lq0) && !ENGINEISH.test(lq0) && !/\b(test|check|run|where|export)\b/.test(lq0)) return note + a11ySystemAnswer();
    if (!all.length && /\bbeta\b|\bexperimental\b|\bsafe for prod|\bproduction[- ]ready\b/.test(lq0) && !D.components.some(function (x) { return x.status || x.lifecycle || x.stage; })) return note + '<p class="cc-ask-lead">' + esc(SYS) + ' doesn’t mark components as beta or stable.</p><ul class="cc-ask-key"><li>Ask the design system team what the label means. What the data does say: whether each component matches Figma, has written guidance and passed its accessibility check.</li></ul>';
    if (!all.length && /\bhow is the (design )?system\b|\bhow are we doing\b|\bstatus\b|\bhow many components\b|\boverall\b|\bhealth|\bcoverage\b|\bstable\b|\bbeta\b|\bprogress\b/.test(lq0)) return note + statusAnswer(q);
    if (!all.length && /\bwhich components\b.*\baccessib|\baccessib.*\bwhich components\b/.test(lq0)) return note + a11ySystemAnswer();
    var ENG = ENGINEISH.test(lq0) || !!ctx.engine;   // asked from "Ask how the engine works": about the engine, whatever the words
    // A process the system has not written down: say so, never guess.
    // A how-to with a written answer gets it, before being read as a process nobody wrote down or as too vague.
    if (!all.length && /\bhow (do|can|should|to) (i|we|my team|the team)\b|\bhow to\b|\bdetach/.test(lq0)) { var waH = writtenAnswer(q, 0); if (waH) return note + waH; }
    if (!all.length && !ENG && PROCESS.test(lq0) && !TOKENISH.test(lq0) && !/\bbrands?\b(?! new)/.test(lq0)) return note + processAnswer(lq0);
    // Too vague to answer without guessing: ask one question back.
    if (!all.length && !ENG && !(ctx.comp && /\b(it|its|this|that)\b/.test(lq0))) { var vg = vagueAnswer(lq0, JOB); if (vg) return note + vg; }
    // Two things compared, or "is X the same as Y"
    var pair = !ENG && pairOf(q); if (pair) { var pa = pairAnswer(pair); if (pa) return note + pa; }
    // A family word stands for the family's main component when the question is about one component
    if (!all.length && !ENG && !JOB && (INTENT.test(lq0) || USAGE.test(lq0) || CHANGED.test(lq0))) {
      var fam = familyPick(q);
      if (fam) { all = [fam.d]; if (fam.word !== fam.d.name.toLowerCase() || fam.others.length) note += '<p class="cc-ask-sub cc-ask-read">About ' + pillLink(fam.d.name) + ', the main ' + esc(fam.word) + (fam.others.length ? '. Others: ' + fam.others.map(pillLink).join(' ') : '') + '.</p>'; ctx.comp = fam.d; }
    }
    if (!all.length && ctx.comp && /\binstead\b|\balternatives?\b|\bwhat else\b/.test(lq0)) return note + insteadAnswer(ctx.comp);
    // A kind of component the system does not have: say so, and name the closest it has.
    if (!all.length && !ENG) { var nk = noKindAnswer(q, lq0); if (nk) return note + nk; }
    var sd = systemDataAnswer(q, lq0, all); if (sd) return note + sd;
    // "toast or banner?" for a job: pick among the ones named
    if (!ENG && all.length >= 1 && JOBISH.test(lq0) && /\bor\b|\bwhich\b|\bshould\b/.test(lq0) && !INTENT.test(lq0)) { var rk1 = rankComponents(q).filter(function (x) { return all.indexOf(x.d) >= 0; }); if (rk1.length) return note + whichAnswer(q, rk1); }
    if (!ENG && (JOB || JOBISH.test(lq0)) && !all.length && !TOKENISH.test(lq0)) { var rk = rankComponents(q); if (rk.length && rk[0].s >= 3) return note + whichAnswer(q); }
    if (ENG) {
      var DR0 = docsRetrieve(q), DS0 = docsStrong(DR0);
      var wa0 = writtenAnswer(q, DS0 ? DR0.top.cov : 0); if (wa0) return note + wa0;
      if (DS0) { var dr0 = docsRetrieve(q); return note + renderSection(dr0, dr0.top); }
      var sure0 = docsAnswer(q, true); if (sure0) return note + sure0;
      if (FACTQ.test(lq0)) { var fa0 = factAnswer(q); if (fa0) return note + fa0; }
      var eng0 = engineAnswer(q, [], true); if (eng0) return note + eng0;
      return note + (docsAnswer(q) || docsPointer(q));
    }
    // A summary asked for by itself is the system's, never a page of the docs that happens to use the word.
    if (!all.length && /^(please |can you |could you )*((give|show|write|get) (me|us) )?(an? |the )?(quick |short |brief )?(summary|overview)( of (the|our|this) (design )?system)?( please)?\s*[?.!]*$/.test(String(lq0).trim())) return note + statusAnswer(q);
    if (!JOB && !TOKENISH.test(lq0) && (!all.length || nw > 14)) { var DR1 = docsRetrieve(q), DS1 = docsStrong(DR1); var wa = writtenAnswer(q, DS1 ? DR1.top.cov : 0); if (wa) return note + wa; if (DS1 && !all.length && !(ctx.comp && /\b(it|its|this|that|they|them)\b|^(and|what about|also)\b/.test(lq0))) { var dr1 = docsRetrieve(q); return note + renderSection(dr1, dr1.top); } }
    if (!JOB && !all.length && !TOKENISH.test(lq0) && !(ctx.comp && /\b(it|its|this|that|they|them)\b|^(and|what about|also)\b/.test(lq0))) { var sure1 = docsAnswer(q, true); if (sure1) return note + sure1; }
    if (!JOB && !all.length && (nw > 14 || DEEP.test(lq0))) { var dz = docsAnswer(q); if (dz) return note + dz; }
    if (!JOB) { var eng = engineAnswer(q, all); if (eng) return note + eng; }
    if (!JOB && !all.length && BEHAVE.test(lq0)) { var dz2 = docsAnswer(q); if (dz2) return note + dz2; }
    var c = findComponent(phrases(q)) || (all.length === 1 ? all[0] : null), how = '';
    if (!c && INTENT.test(q.toLowerCase()) && !has(q, /\btokens?\b|--|\bcolou?r\b|\bspacing\b|\bcomponents\b/)) {
      var short = q.trim().split(/\s+/).length <= 7 || has(q, /\b(it|its|it’s|it's|this|that|this one)\b|^(and|ok|okay|so|same|but|what about)\b/);
      if (short && ctx.comp) { c = ctx.comp; how = '<p class="cc-ask-sub cc-ask-read">Following on from ' + pillLink(c.name) + '.</p>'; }
      else if (pageComp()) { c = DOCS[pageComp()]; how = '<p class="cc-ask-sub cc-ask-read">About ' + pillLink(c.name) + ', the page you are on.</p>'; }
    }
    if (c) ctx.comp = c;
    var body = answerWith(q, c);
    return note + how + body;
  }
  // Every line the system wrote itself: its purposes, rules and decisions, which an answer quotes and never translates.
  function writtenBySystem() {
    var out = []; (D && D.components || []).forEach(function (c) { var i = guideOf(c); out.push(c.description, i.purpose); ['whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'rules'].forEach(function (k) { out = out.concat(i[k] || []); }); });
    (D && D.decisions || []).forEach(function (d) { out.push(d.what, d.why); });
    return out.filter(function (x) { return typeof x === 'string'; }).join('\n');
  }
  // Portuguese (or another language with a word list): read the question into the lookup's words, answer, then put the answer's own wording back.
  // The same question in the words the answers are written for: which cases a component is for is when to use it
  function plainly(q) {
    return String(q).replace(/^\s*(in )?(what|which)? ?(cases|situations|circumstances)\b(.*?)\b(should (i|we) use|do (i|we) use|is|are|uses?|to use)\b\s*(the )?/i, 'when should I use ').replace(/^\s*when (is|are) (the |an? )?(.+?) (meant|supposed|intended|made) to be used\b/i, 'when should I use $3')
      .replace(/^\s*(which|what) (brands|themes|modes) (are there|exist|do (we|you) have)( in)?( the| our)?( design)? system\W*$/i, 'which $2 are there?');
  }
  function answerAny(q0, lang) {
    var P = window.CC_ASK_PT, pt = !!P && (lang === 'pt' || (lang !== 'en' && P.isPT(q0)));
    LANG = ctx.lang = pt ? 'pt' : 'en'; if (pt) q0 = P.longhand(q0); ctx.asked = String(q0).trim();
    if (pt) q0 = P.toEnglish(q0);
    q0 = plainly(q0);
    var on = followOn(q0), html = answer(on.q), said = namedIn(on.q);
    if (said.length) ctx.last = said.length === 1 ? { q: on.q, name: said[0] } : null; else if (!/cc-ask-none/.test(html)) ctx.last = ctx.comp = null;   // one it could not read leaves the subject as it was
    html = on.note + html;
    return pt ? P.toPT(html, writtenBySystem()) : html;
  }
  // A question that leans on the one just before it, said whole: "which tokens does it use?" is about the component just
  // asked about, and "and the toast?" is the same question about another one. Only the question right before counts.
  function followOn(q) {
    var was = ctx.last, same = { q: q, note: '' }; if (!was) return same;
    var t = String(q).trim(), named = namedIn(t);
    if (named.length === 1 && named[0] !== was.name && /^(and|or|what about|how about)\b/i.test(t) && t.split(/\s+/).length <= 5) {
      var words = was.name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean), at = new RegExp('\\b' + words.join('[^A-Za-z0-9]*') + '(?![A-Za-z0-9])', 'i');
      return at.test(was.q) ? { q: was.q.replace(at, function () { return named[0]; }), note: '' } : same;
    }
    if (!named.length && /^(and |but )?(who|when|where|how|what|which)\b.*\buses?\W*$/i.test(t) && t.split(/\s+/).length <= 8 && !/\bcomponents?\b/i.test(t)) t = t.replace(/\W*$/, ' it?');   // "quem usa?" leaves the "it" out
    if (named.length || t.split(/\s+/).length > 12 || /\b(is|was|would) it (ok|okay|fine|possible|better|allowed|worth|true)\b/i.test(t) || !/\b(it|its|it[’']s|this one|that one|this component|that component)\b/i.test(t)) return same;
    return { q: t.replace(/\bits\b/i, was.name + '’s').replace(/\bit[’']s\b/i, was.name + ' is').replace(/\b(it|this one|that one|this component|that component)\b/i, was.name), note: '<p class="cc-ask-sub cc-ask-read">' + (LANG === 'pt' ? 'Sobre ' + pillLink(was.name) + ', da tua pergunta anterior.' : 'About ' + pillLink(was.name) + ', from your last question.') + '</p>' };
  }
  function answerWith(q, c) {
    if (has(q, /--[a-z]|\btokens?\b|\bvariables?\b|\bcolou?r\b|\bspacing\b|\bradius\b|\bradii\b|#[0-9a-f]{3,6}\b|\bfont\b|\btypograph/) && !(c && has(q, /\btokens?\b/) && !has(q, /colou?r|spacing|radius|font|border|shadow|background|gap/))) {
      var t = tokenAnswer(q, c); if (t) return t;
    }
    if (has(q, /\bdecid|\bdecision|\bagreed|\bruled out|\bturned down|\bwhy (did|do) we\b/)) { var dd = decisionAnswer(q); if (dd) return dd; }
    if (c) return componentAnswer(q, c);
    // Asking for the system in one breath - a summary, an overview, what to tell a director, what a newcomer should
    // read - is the status question in other words, and each of those was being refused (the owner's, 15 December 2026).
    if (!NOTJOB.test(q) && has(q, /\bstatus\b|\bhow many (components|issues|tasks|things)\b|\bprogress\b|\boverall\b|\bhealth\b|\bmissing\b|\bopen tasks?\b|\bto ?do\b|\bhow (is|are) (we|the system)\b|\bwhat needs\b|\bsummar\w*|\boverview\b|\binventory\b|\belevator pitch\b|\bwhat (is|s) in the system\b|\bonboard\w*|\bnew (designer|developer|joiner|starter)\b|\btell (our|my|a) (director|manager|lead|boss)\b|\bfor a director\b|\bhow are we doing\b/)) return statusAnswer(q);
    if (has(q, /\baccessib|\bwcag\b|\ba11y\b|\bscreen reader\b|\bkeyboard\b|\bcontrast\b/)) return a11ySystemAnswer();
    return whichAnswer(q);
  }

  var key = function (html) { return '<div class="cc-ask-key">' + html + '</div>'; };
  var sentence1 = function (t) { t = String(t || ''); var m = t.match(/^.+?[.!?](?=\s|$)/); return m ? m[0] : t; };
  function from(c, section) {
    return (c && (c.figma || c.codeUrl) ? '<div class="cc-about-links cc-ask-key cc-ask-srcrow">' + figmaLink(c) + codeLink(c) + '</div>' : '') + '<div class="cc-ask-from" data-comp="' + esc(c.name) + '"></div>';
  }
  var MARK_FIGMA = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1H5.67a2.33 2.33 0 0 0 0 4.67H8ZM8 1h2.33a2.33 2.33 0 0 1 0 4.67H8ZM8 5.67H5.67a2.33 2.33 0 0 0 0 4.66H8ZM8 10.33H5.67a2.33 2.33 0 1 0 2.33 2.34Z"></path><circle cx="10.33" cy="8" r="2.33"></circle></svg>';
  var MARK_CODE = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.75 3.5 1.5 8l3.25 4.5m6.5-9L14.5 8l-3.25 4.5M9.5 1.5l-3 13"></path></svg>';
  var MARK_OUT = '<svg class="cc-link-mark" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2H14v4.5M14 2 7.5 8.5M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5"></path></svg>';
  function srcBtn(url, kind) { return url ? '<a class="cc-btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + (kind === 'figma' ? MARK_FIGMA + 'Figma' : MARK_CODE + (LANG === 'pt' ? 'Código' : 'Code')) + '</a>' : ''; }
  function codeLink(c) { return c ? srcBtn(c.codeUrl, 'code') : ''; }
  function figmaLink(c) { return c ? srcBtn(c.figma, 'figma') : ''; }
  // A request shown as an example, in plain words: the engine's name in front is for routing, not for people.
  // The components the menu lists: the page's own list when it is this data's, else this data's less what is a part of
  // another (table/row is the table's), as the menu leaves it out (15 December 2026).
  function shownComponents() {
    var names = (D.components || []).map(function (c) { return c.name; }), S = window.CC_SHOWN_COMPONENTS;
    if (S && S.length && S.every(function (n) { return names.indexOf(n) >= 0; })) return S;
    return names.filter(function (n) { var i = n.indexOf('/'); return !(i > 0 && names.indexOf(n.slice(0, i)) >= 0); });
  }
  function plainAsk(t) { var a = String(t || '').trim(), b = a.replace(/^\/?rms-design-system-engine\s+/, ''); return /^--/.test(b) ? 'run rms-design-system-engine ' + b : b; }   // a bare flag is no request: the command stays with it (15 December 2026)
  // Suggested next questions are never added under an answer (the owner's, 15 December 2026). follow() stays for
  // choices that are the answer itself: asking back which one, and the list of example questions.
  function suggest() { return ''; }
  function follow(arr) { return '<div class="cc-ask-follow">' + arr.map(function (t) { return '<button type="button" class="cc-btn cc-btn--s" data-ask="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>'; }

  function usesIt(c) {
    var code = String(c.code || ''), n = String(c.name || ''); if (!n) return false;
    var kebab = n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    var lines = code.split('\n').filter(function (l) { return !/^\s*(@import|import\b|<link\b|@use\b)/.test(l); }).join('\n').toLowerCase();
    return lines.indexOf(n.toLowerCase()) >= 0 || lines.indexOf(kebab) >= 0;
  }
  // The words of a question about a component that nothing written about it holds: two or more, or one asked with a question word.
  function missedAsk(q, c) {
    var said = terms([c.name, splitName(c.name), c.forWhat, c.text || ''].concat(c.bullets ? c.bullets('When to use it').concat(c.bullets('When not to use it'), c.bullets('Rules'), c.bullets('Mistakes made with it')) : []).join(' ')).map(stemW);
    var left = terms(q).concat(words(splitName(q)).filter(function (w) { return w.length > 3 && STOP.has(w) === false; })).filter(function (w, i, a) { return a.indexOf(w) === i && w.length > 2 && !GENERIC[w] && !/^(work|works|explain|describe|about|purpose|mean|means|help|know|overview|summary|info|information|page|rule|rules|look|looks|like|main|primary|correct\w*|proper\w*|right|way|guid\w*|document\w*|doc|docs|not|don|when|should|again|today|please|thing|what|does|usage|using|used|uses|teach|start\w*)$/.test(w) && said.indexOf(stemW(w)) < 0 && !words(splitName(c.name)).some(function (n) { return n === w || n + 's' === w || stem(n) === w; }) && w !== String(c.name).toLowerCase() && w !== String(c.name).toLowerCase() + 's'; });
    return left.length >= 1 && splitName(q).split(/\s+/).length > 3;
  }
  // "What is built from X": X is the part and what holds it is asked for, the other way round from "what is X built from".
  var HOLDS = /^\s*(what|which)(\s+(other|system))?(\s+(components?|parts?|things?|modals?|cards?|buttons?|fields?|inputs?|dropdowns?|charts?|screens?|templates?|panels?))?(\s+(is|are|gets?))?\s+(built|made|composed|wrapped)\s+(from|of|with|out of|around)\s+(\w.*?)\s*\??\s*$/i;
  // "Tooltip for an error message?": the component's whole name, then what for, is whether it may be.
  function mayFor(q) {
    var m = String(q).trim().match(/^(?:the |an? )?([a-z][\w ]{2,40}?) (for|as an?|inside|in an?|on an?) (.{3,80}?)\s*\?*$/i); if (!m || /^(what|which|how|why|when|where|who|is|are|does|do|can|could|should|would|will|has|have|did|was|use|show|list|give|tell|find|explain|component|something|anything|token|colou?r|icon|command|prop|text|need|looking|we|i)\b/i.test(m[1])) return String(q);
    var w = splitName(m[1]).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/s$/, ''), hit = (D.components || []).filter(function (c) { return DOCS[c.name] && splitName(c.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === w; })[0];
    return hit ? 'Can I use ' + hit.name + ' ' + m[2] + ' ' + m[3] + '?' : String(q);
  }
  // Said any of those ways it is one question, in one plain form, so no reader takes X for the thing being built.
  function heldPlain(q) { var m = String(q).match(HOLDS); return m ? 'Which components are built from ' + m[10].replace(/^(the|a|an|our)\s+/i, '') + '?' : String(q); }
  function componentAnswer(q, c) {
    var s = c.sec, out = '', section = '';
    var comp = compByName(c.name) || {};
    if (has(q, /\bwhere (is|are|can i find|do i find|does it live)\b|\b(which|what) (code )?file\b|\blinks?\b|\bopen\b.*\b(figma|code|gitlab|github)\b|\bfind\b.*\b(figma|code)\b|\bin (figma|figm|gitlab|github)\b|\brepo\b|\bnode\b/)) {
      var file = ((s['Write it like this'] || '').match(/Its code is `([^`]+)`/) || [])[1];
      var wantsFigma = /\bfigma|\bfigm\b|\bnode\b/i.test(q), wantsCode = /\bcode\b|\brepo\b|\bgitlab\b|\bgithub\b|\bfile\b|\bimport/i.test(q);
      if (!wantsFigma && !wantsCode) wantsFigma = wantsCode = true;
      var btnF = srcBtn(c.figma, 'figma'), btnC = srcBtn(c.codeUrl, 'code');
      if (wantsFigma && !wantsCode) out += '<p class="cc-ask-lead">' + (c.figma ? pillLink(c.name) + ' is in the Figma library.' : pillLink(c.name) + ' has no Figma component yet.') + '</p>' + (btnF ? '<div class="cc-about-links cc-ask-key">' + btnF + '</div>' : '');
      else if (wantsCode && !wantsFigma) out += '<p class="cc-ask-lead">' + (file ? pillLink(c.name) + ' is in ' + pill(file) + '.' : pillLink(c.name) + ' has no code yet.') + '</p>' + (btnC ? '<div class="cc-about-links cc-ask-key">' + btnC + '</div>' : '');
      else out += '<p class="cc-ask-lead">' + pillLink(c.name) + ' in Figma and in the code.</p><div class="cc-about-links cc-ask-key">' + btnF + btnC + '</div>';
      return out + '<div class="cc-ask-from"></div>';
    }
    if (has(q, /\bnot (to )?use\b|\bshould ?n[o’']?t use\b|\bwhen not\b/)) {
      var nots = c.bullets('When not to use it');
      out += '<p class="cc-ask-lead">' + (nots.length ? 'Don’t use ' + pillLink(c.name) + ' when:' : 'There is no written guidance on when not to use ' + pillLink(c.name) + '.') + '</p>' + (nots.length ? key(list(nots, 4)) : '');
      return out + from(c, 'When not to use it') + suggest(['What do I use instead?']);
    }
    var cap = capabilityAnswer(q, c); if (cap) return cap;
    if (has(q, /\bprops?\b|\btakes?\b|\boptions?\b|\battribute|\bparameter|\bapi\b|\bconfigur/)) {
      section = 'What it takes';
      var np = c.props.length;
      out += '<p class="cc-ask-lead">' + esc(c.name) + ' takes ' + np + ' prop' + (np === 1 ? '' : 's') + '.</p>';
      out += '<dl class="cc-ask-kv cc-ask-key">' + c.props.map(function (p) {
        return '<dt>' + pill(p.name) + '</dt><dd>' + esc(p.type || 'any') + (p.def ? (LANG === 'pt' ? ', por omissão ' : ', default ') + pill(p.def) : '') + (p.values ? (LANG === 'pt' ? ', um de ' : ', one of ') + p.values.split(/,\s*/).map(pill).join(' ') : '') + '</dd>';
      }).join('') + '</dl>';
      var ev = c.bullets('Events'); if (ev.length) out += '<p>It emits ' + ev.map(pill).join(' ') + '.</p>';
      var data = c.bullets('Rules').filter(function (r) { return /^Data:/.test(r); }); if (data.length) { out += '<h4>What its objects hold</h4>' + list(data.map(function (r) { return r.replace(/^Data:\s*/, ''); }), 5); }
      return out + from(c, section) + suggest(['When should I use ' + c.name + '?', 'How do I write ' + c.name + ' in code?']);
    }
    if (!has(q, /\bmatch|\bdiffer|\bdrift|\bparity|\bmismatch/) && has(q, /\bimport\b|\bcode\b|\bsnippet\b|\bwrite it\b|\bin vue\b|\bexample\b|\bwhere is (it|the code)/)) {
      section = 'Write it like this';
      out += '<p class="cc-ask-lead">Import it and write it like this.</p>';
      if (c.code) out += '<pre class="cc-ask-code cc-ask-key">' + esc(c.code.trim()) + '</pre>';
      var where = (s['Write it like this'] || '').match(/Its code is `([^`]+)`/); if (where) out += '<p>Its code lives in ' + pill(where[1]) + '.</p>';
      return out + from(c, section) + suggest(['What props does ' + c.name + ' take?']);
    }
    if (has(q, /\bmistake|\bavoid\b|\bdon'?t\b|\bwrong\b|\bnever\b|\bpitfall/)) {
      section = 'Mistakes made with it';
      var m = c.bullets('Mistakes made with it'), not = c.bullets('When not to use it');
      out += '<p class="cc-ask-lead">The mistakes ' + SYS + ' warns about for ' + pillLink(c.name) + '.</p>' + key(list((m.length ? m : ['None written yet.']).slice(0, 3), 3)) + (m.length > 3 ? list(m.slice(3), 6) : '');
      if (not.length) out += '<h4>When not to use it</h4>' + list(not, 4);
      return out + from(c, section);
    }
    if (has(q, /\bdiffer|\bdrift|\bfigma\b|\bparity\b|\bmismatch|\bmatch\b|\bsame as\b/)) {
      section = 'Where the design and the code differ';
      var body = s[section] || ''; var head = body.split('\n')[0];
      var rows = body.split('\n').filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2).replace(new RegExp('^' + c.name + ':\\s*'), ''); });
      out += '<p class="cc-ask-lead">For ' + pillLink(c.name) + ', ' + esc(head.replace(/\.$/, '').toLowerCase()) + '.</p>';
      if (rows.length) out += key(list(rows, 3));
      return out + from(c, section);
    }
    if (has(q, /\baccessib|\bwcag\b|\ba11y\b|\bscreen reader\b|\bkeyboard\b|\bcontrast\b|\bfocus\b/)) {
      section = 'Accessibility';
      var iss = ((comp.a11y || {}).checked || {}).issues || [];
      if (!iss.length) out += '<p class="cc-ask-lead">The last accessibility check found no issue on ' + pillLink(c.name) + '.</p>';
      else {
        out += '<p class="cc-ask-lead">The last check found ' + iss.length + ' issue' + (iss.length > 1 ? 's' : '') + ' on ' + pillLink(c.name) + '.</p>' + key('<ul>' + iss.map(function (i) { return '<li><strong>' + esc(i.wcag || i.kind) + '</strong>. ' + esc(i.fix || '') + '</li>'; }).join('') + '</ul>');
      }
      return out + from(c, section);
    }
    // "Which components are built from X?" asks for the ones that hold it, never for what it holds.
    var holdIt = HOLDS.test(q);
    if (!holdIt && has(q, /\bmade of\b|\bcompos|\binside\b|\bcontains?\b|\buses which\b|\bbuilt from\b/)) {
      section = 'What it is built from';
      // Asked of the page's own data, never of the file's heading: a page built before 23 December 2026 lists the same
      // components under another heading, and one opened from disk has no file to read.
      var u = (comp.uses || []).map(function (x) { return x && typeof x === 'object' ? x.name : x; }).filter(Boolean);
      out += '<p class="cc-ask-lead">' + pillLink(c.name) + (u.length ? ' is built from ' + u.length + ' of the system’s components.' : comp.usesUnread ? ': what it is built from is not known.' : ' is built from none of the system’s components.') + '</p>';
      if (u.length) out += '<div class="cc-ask-pills cc-ask-key">' + u.map(nameLink).join('') + '</div>';
      out += maybeMore(comp, !u.length);
      return out + from(c, section);
    }
    if (has(q, /\bchanged?\b|\bhistory\b|\bwho\b|\blast\b|\brecent/)) {
      section = 'Where it came from';
      var log = c.bullets('Where it came from').filter(function (l) { return /^\d{4}-/.test(l); });
      out += '<p class="cc-ask-lead">The latest changes to ' + pillLink(c.name) + '.</p>' + key(list(log.map(function (l) { return l.replace(/^(\d{4}-\d\d-\d\d)T[^ ]+ /, '$1 · '); }), 3));
      return out + from(c, section);
    }
    // What the page holds about this one component, each asked of the data and never of its written guidance: how
    // much it is used, what it is made of, the tokens it reads and how complex it is. Without these a question such
    // as "how many instances of X are there" fell through to "There is no written guidance for X yet", which answers
    // a question nobody asked (the owner's, 15 December 2026).
    var usesOf = (comp.usage || []), ctrls = (comp.controls || []), ownT = (comp.allTokens || comp.tokens || []);
    // How much it is used, and where: the products whose code has it, and the components built from it.
    if (holdIt || has(q, /\b(instances?|used|usage|uses|who uses|appears?|appear in|how many times|how often|depends? on|depend|rely|relies|breaks? if|delete|remove|risky|risk of|affects?|impact)\b/) && !has(q, /\b(can|does|do) \S+ (delete|remove)\b|\bhow (do|should) i use\b|\bwhen (to|should)\b|\bnot to use\b/)) {
      var inner = builtFrom(c.name);
      var nProd = usesOf.length, nIn = inner.length;
      section = 'Where it is used';
      if (!nProd && !nIn) out += '<p class="cc-ask-lead">No use of ' + pillLink(c.name) + ' is recorded here.</p>'
        + '<p class="cc-ask-key cc-ask-sub">The products a control center reads are the ones its setup names: with none named, nothing is counted.</p>';
      else {
        var bits = [];
        if (nProd) bits.push(nProd + (nProd === 1 ? ' product' : ' products'));
        if (nIn) bits.push(nIn + (nIn === 1 ? ' component' : ' components') + ' of the system');
        out += '<p class="cc-ask-lead">' + pillLink(c.name) + ' is used by ' + bits.join(' and ') + '.</p>';
        if (nProd) out += key('<div class="cc-ask-pills">' + usesOf.map(function (u) { return pill(typeof u === 'string' ? u : (u.name || u.product || String(u))); }).join('') + '</div>');
        if (nIn) out += '<h4 class="cc-ask-key">Components built from it</h4><div class="cc-ask-pills cc-ask-key">' + inner.map(nameLink).join('') + '</div>';
      }
      return out + from(c, section);
    }
    // Its variants: the options the Playground can set, which is what a variant is here.
    if (has(q, /\bvariants?\b|\bhow many (options|states|sizes)\b|\bwhat (options|variants|states)\b/)) {
      section = 'Its variants';
      var opts = ctrls.filter(function (x) { return x && (x.values || x.options || x.type === 'VARIANT'); });
      var nOpt = opts.length || ctrls.length;
      if (!nOpt) out += '<p class="cc-ask-lead">' + pillLink(c.name) + ' has no variants recorded.</p>';
      else {
        out += '<p class="cc-ask-lead">' + pillLink(c.name) + ' has ' + nOpt + (nOpt === 1 ? ' variant' : ' variants') + '.</p>';
        out += '<dl class="cc-ask-kv cc-ask-key">' + (opts.length ? opts : ctrls).map(function (x) {
          var vs = x.values || x.options || []; if (typeof vs === 'string') vs = vs.split(/,\s*/);
          return '<dt>' + pill(x.label || x.prop || x.name || '') + '</dt><dd>' + (vs.length ? vs.map(function (v) { return pill(typeof v === 'string' ? v : (v.label || v.value || String(v))); }).join(' ') : esc(x.type || 'on or off')) + '</dd>';
        }).join('') + '</dl>';
      }
      return out + from(c, section);
    }
    // The tokens it reads, from the page's own list for it.
    if (has(q, /\btokens?\b|\bvariables?\b|\bwhat colou?r\b|\bwhich colou?r\b/)) {
      section = 'Its tokens';
      if (!ownT.length) out += '<p class="cc-ask-lead">No token of its own is recorded for ' + pillLink(c.name) + '.</p>';
      else {
        out += '<p class="cc-ask-lead">' + pillLink(c.name) + ' reads ' + ownT.length + (ownT.length === 1 ? ' token' : ' tokens') + '.</p>';
        out += key('<div class="cc-ask-pills">' + ownT.map(function (t) { return pill(t.figma || t.var || String(t)); }).join('') + '</div>');
      }
      return out + from(c, section);
    }
    // How complex it is, counted the way the system-wide answer counts it, so the two never disagree.
    if (has(q, /\bcomplex\w*|\bcomplicated\b|\bsimple\b|\bhow big\b|\btoo much\b/)) {
      section = 'How complex it is';
      var nPr = ((comp.props && comp.props.length ? comp.props : (comp.api && comp.api.props && comp.api.props.length ? comp.api.props : ctrls)) || []).length;
      var nUs = (comp.uses || []).length, nTk = ownT.length, tot = nPr + nUs + nTk;
      var bits2 = [];
      if (nPr) bits2.push(nPr + (nPr === 1 ? ' prop' : ' props'));
      if (nUs) bits2.push(nUs + (nUs === 1 ? ' component' : ' components') + ' inside');
      if (nTk) bits2.push(nTk + (nTk === 1 ? ' token' : ' tokens') + ' of its own');
      out += '<p class="cc-ask-lead">' + pillLink(c.name) + (tot ? ' counts ' + tot + ': ' + (bits2.length > 1 ? bits2.slice(0, -1).join(', ') + ' and ' + bits2[bits2.length - 1] : bits2[0]) + '.' : ' has nothing recorded to count: no props, no components inside and no tokens of its own.') + '</p>';
      out += '<p class="cc-ask-key cc-ask-sub">Counted as its props, the components it is built with and its own tokens, added up.</p>';
      return out + from(c, section);
    }
    // Whether it is written up, answered as a yes or a no rather than with the guidance itself.
    if (has(q, /\b(is|are) it documented\b|\bdocumented\b|\bhas (it )?(docs|documentation)\b/)) {
      section = 'What it is for';
      out += '<p class="cc-ask-lead">' + pillLink(c.name) + (c.forWhat ? ' is documented.' : ' has no written guidance yet.') + '</p>'
        + (c.forWhat ? '<p class="cc-ask-key">' + inline(sentence1(c.forWhat)) + '</p>' : '');
      return out + from(c, section);
    }
    // Default: what it is and when to use it.
    section = 'What it is for';
    // Only what the team approved is told: a page of drafts is said to be waiting for review, its drafts never shown
    // as guidance (the owner's rule, 16 December 2026: "if there are no approved docs don't invent").
    if (!c.forWhat) {
      var ilp = ((D.intentLayer || {}).pages || []).filter(function (p) { return p.component === c.name || p.name === c.name; })[0];
      var nDr = ((ilp || {}).drafts || []).length;
      out += '<p class="cc-ask-lead">There is no approved guidance for ' + pillLink(c.name) + (LANG === 'pt' ? '.' : ' yet.') + '</p>'
        + (nDr ? '<p class="cc-ask-key">' + (LANG === 'pt' ? 'A página tem ' + nDr + (nDr === 1 ? ' linha em rascunho' : ' linhas em rascunho') + ', à espera de revisão da equipa.' : 'Its page has ' + nDr + ' drafted line' + (nDr === 1 ? '' : 's') + ' waiting for the team to review them.') + '</p>' : '');
      if (c.props.length) out += '<h4>Its props</h4><div class="cc-ask-pills">' + c.props.map(function (p) { return pill(p.name); }).join('') + '</div>';
      return out + from(c, section) + suggest(['What props does ' + c.name + ' take?', 'Does ' + c.name + ' match Figma?']);
    }
    // A question that asks for one thing of it which nothing above could tell: said so, then what is written about it. The
    // card alone read as the answer ("Is there a limit on it?", its purpose).
    if (c.forWhat && missedAsk(q, c)) out += '<p class="cc-ask-lead cc-ask-near">I don’t have that exact answer. This is what is written about ' + pillLink(c.name) + '.</p><p class="cc-ask-key">' + inline(sentence1(c.forWhat)) + '</p>';
    else out += '<p class="cc-ask-lead">' + inline(sentence1(c.forWhat) || ('There is no written guidance for ' + c.name + ' yet.')) + '</p>';
    var restFor = String(c.forWhat || '').slice(sentence1(c.forWhat).length).trim(); if (restFor) out += '<p>' + inline(restFor) + '</p>';
    // Where to use it, where not, and how: the answer to "how do I use X", so it is kept when the answer is shown (the
    // display keeps the title and what is marked cc-ask-key alone). Only the title was left of it (16 December 2026).
    var w = c.bullets('When to use it').slice(c.fromUse ? 1 : 0), wn = c.bullets('When not to use it');
    var how = c.bullets('Rules').filter(function (r) { return !/^Data:/.test(r); }).map(function (r) { return r.replace(/\s*\((must|should|may)\)\s*$/i, ''); });
    if (w.length) out += '<h4 class="cc-ask-key">Use it for</h4>' + key(list(w, 4));
    if (wn.length) out += '<h4 class="cc-ask-key">Not for</h4>' + key(list(wn, 3));
    if (how.length) out += '<h4 class="cc-ask-key">How to use it</h4>' + key(list(how, 3));
    // Its code only when it shows the component in use: an import of a whole stylesheet says nothing about how to use
    // it (16 December 2026: a CSS-only button's example was its theme's @import line).
    else if (c.code && usesIt(c)) out += '<h4 class="cc-ask-key">Write it like this</h4><pre class="cc-ask-code cc-ask-key">' + esc(c.code.trim()) + '</pre>';
    if (c.props.length) out += '<h4>Its props</h4><div class="cc-ask-pills">' + c.props.map(function (p) { return pill(p.name); }).join('') + '</div>';
    return out + from(c, section) + suggest(['What props does ' + c.name + ' take?', 'Common mistakes with ' + c.name, 'Does ' + c.name + ' match Figma?']);
  }

  // A question with nothing in it to go on ("how do I use a component?"): ask back instead of guessing.
  var VAGUE = /^(how|do|does|did|i|we|you|use|using|used|a|an|the|component|components|thing|things|something|it|this|that|what|which|whats|should|can|could|would|need|want|help|make|build|create|work|find|get|my|our|ui|element|elements|piece|one|to|for|in|on|of|with|about|please|me|tell|show|is|are|be|any|some|best|right|good|start|correctly|properly|way)$/;
  var VAGUE_LIST = VAGUE.source.replace(/^\^\(|\)\$$/g, '').split('|');
  function lev1(a, b) {   // one letter changed, added, dropped or swapped
    if (a === b) return true;
    if (a.length === b.length) { var d = []; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i); return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]); }
    var s = a.length < b.length ? a : b, l = a.length < b.length ? b : a;
    for (var j = 0; j < l.length; j++) if (l.slice(0, j) + l.slice(j + 1) === s) return true;
    return false;
  }
  // Each page's Info (38-about-a-page.js, CC.about), named as the menu names it (CC.pages): the page a question names,
  // or the one open ("this page"), with what it reads and its page in the engine's docs.
  var PAGES = (function () {
    var A = (window.CC && window.CC.about) || null, M = (window.CC && window.CC.pages) || [];
    if (!A) return [];
    return M.filter(function (p) { return A.text[p.id]; }).map(function (p) {
      return { id: p.id, name: String(p.label).charAt(0).toUpperCase() + String(p.label).slice(1), about: A.text[p.id], reads: A.reads[p.id] || [], learn: A.learn[p.id] ? A.docs + A.learn[p.id] : null };
    });
  })();
  var PAGE_WORD = { status: 'status', rules: 'rules?', documentation: 'documentation|docs', decisions: 'decisions?', accessibility: 'accessibility|a11y', requests: 'requests?', history: 'activity|history|changelog|timeline', identity: 'visuals?|identity|brand kit', personality: 'personality', voice: 'voice', tokens: 'tokens?|variables', typography: 'typography|type|text styles?', dependencies: 'dependencies|dependency|map', iconography: 'iconography|icons?', components: 'components?', templates: 'templates?', themes: 'themes?|theme editor', products: 'products?', usage: 'usage', prototypes: 'prototypes?', motion: 'motion|animations?' };
  function pageHere() { var id = String(location.hash || '').replace(/^#/, '').split(/[?\/&]/)[0]; return PAGES.filter(function (p) { return p.id === id; })[0] || null; }
  function pageNamed(lq) {
    var ASKS = /\b(what|whats|what's|where|when|how|why|explain|tell me|describe|show)\b/;
    if (!ASKS.test(lq)) return null;
    if (/\b(this|current) (page|screen|view|tab)\b|\bon this page\b|\b(page|screen) i'?m (on|looking at)\b/.test(lq)) return pageHere();
    for (var i = 0; i < PAGES.length; i++) {
      var w = PAGE_WORD[PAGES[i].id]; if (!w) continue;
      // "the rules page", "page Rules", "on Status"; a page's data ("where does the accessibility data come from")
      if (new RegExp('\\b(' + w + ') (page|screen|tab|section|view|cards?)\\b|\\b(page|screen|tab) (called |named )?(' + w + ')\\b|\\b(on|in) (the )?(' + w + ')( page)?\\s*$').test(lq)) return PAGES[i];
      if (new RegExp('^where (do|does) (the |our |my )?(' + w + ') (come|comes) from\\b').test(lq)) return PAGES[i];
      if (new RegExp('\\b(' + w + ') (data|numbers?|scores?|results?|figures?|info|information)\\b').test(lq) && /\b(come|comes|coming|from|source|sources|read|reads|calculated|computed|measured|counted|work|works|updated|fresh)\b/.test(lq)) return PAGES[i];
    }
    return null;
  }
  var COUNTED = { status: 'status-cards', rules: 'rules-cards', documentation: 'documentation-cards', accessibility: 'accessibility-cards', components: 'numbers-on-other-pages', products: 'numbers-on-other-pages', requests: 'numbers-on-other-pages' };
  var CALC = /\bhow\b.*\b(calculated?|calculate|computed?|counted|count|measured?|worked out|scored|figured)\b|\bwhat does\b.*\b(count|counts|measure|mean)\b|\bwhy (is|does|do|are)\b.*(\d+ ?%|\bpercent|\b\d+ of \d+|\bcomplete\b|\bnumber\b)|\bwhat (is|are) (counted|included|left out)\b|\bleft out of\b|\bnot counted\b|\bformula\b/;
  // How much each thing is used, read from the page's data: tokens by the components that bind them in Figma,
  // components by the other components built from them and the products whose code has them.
  function usageAnswer(lq) {
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, code = function (n) { return '<code>' + esc(n) + '</code>'; };
    if (/\b(do|should|can|could) (i|we) use\b.*\b(to|for|when|before|after)\b/.test(lq) && !/\b(most|least|unused)\b/.test(lq)) return '';   // a job, not a count of what is used
    var MOST = /\b(most|more|popular|frequent\w*|often|top|widely)\b/, LEAST = /\b(least|less|never|not|unused|rarely|nobody|dead|retire\w*|orphan\w*|dormant|drop|delete|remove|zero)\b|n[o’']t\b|\bno (usage|use|users?|products?)\b/;
    // "unused components" and "dead components" are usage questions too: \bused\b never matches inside "unused", so
    // the unused answer below sat unreachable and a docs section answered instead (the owner's, 15 December 2026).
    var USE = /\b(used|use|uses|using|usage|unused|orphan\w*|dead|idle|retire\w*|adopt\w*|dormant)\b|\bpopular\b|\bnobody\b|\bno one\b/;
    var p = (D.productList || []);
    if (/\bhow many components\b/.test(lq) && !/\b(match|guidance|issue|missing|built|documented)\b/.test(lq)) {
      // The count the menu shows: a part of another (table/row) is its component's, never one of its own (15 December 2026).
      var nComp = shownComponents().length;
      return '<p class="cc-ask-lead">' + T(esc(SYS) + ' has ' + nComp + ' components.', esc(SYS) + ' tem ' + nComp + ' componentes.') + '</p>';
    }
    if (/\bhow many (tokens|variables)\b/.test(lq)) {
      return '<p class="cc-ask-lead">' + T(esc(SYS) + ' has ' + D.allVars.length + ' tokens.', esc(SYS) + ' tem ' + D.allVars.length + ' tokens.') + '</p><p class="cc-ask-key">' +
        T((D.usedTokens || []).length + ' of them are used in the code.', (D.usedTokens || []).length + ' deles são usados no código.') + '</p>';
    }
    if (/\bproducts?\b/.test(lq) && MOST.test(lq) && /\bcomponents?\b/.test(lq) && p.length) {
      var ps = p.slice().sort(function (a, b) { return (b.components || []).length - (a.components || []).length; });
      return '<p class="cc-ask-lead">' + T(esc(ps[0].name) + ' uses the most components: ' + (ps[0].components || []).length + '.', esc(ps[0].name) + ' usa mais componentes: ' + (ps[0].components || []).length + '.') + '</p>' +
        (p.length === 1 ? '<p class="cc-ask-key">' + T('It is the only product connected so far.', 'É o único produto ligado até agora.') + '</p>' : '');
    }
    // Which components read a named token, read from each component's own token list. Asked constantly ("which
    // components use <token>", "what breaks if I change it") and answered, until now, by a docs section on how to
    // build a component (the owner's, 15 December 2026).
    if (/\bcomponents?\b/.test(lq) && (D.allVars || []).length) {
      // The token is found by matching the question's words against the system's own token names, never by the shape
      // of what was typed: people write bc-space-s as often as --bc-space-s or space/s (the owner's, 15 December 2026).
      var norm = function (x) { return String(x || '').toLowerCase().replace(/^--/, '').replace(/[^a-z0-9]/g, ''); };
      var tkHit = tokenNamed(lq), want = tkHit && (tkHit.var || tkHit.figma), target = norm(want);
      if (target) {
        var readers = (D.components || []).filter(function (c) {
          var ts = (c.allTokens || c.tokens || []).concat(((c.ownTokens || {}).colors || []), ((c.ownTokens || {}).sizes || []));
          return ts.some(function (t) { return norm(t && (t.var || t.figma || t)) === target; });
        }).map(function (c) { return c.name; });
        if (readers.length) return '<p class="cc-ask-lead">' + readers.length + (readers.length === 1 ? ' component reads ' : ' components read ') + code(want) + '.</p>' +
          '<div class="cc-ask-pills cc-ask-key">' + readers.map(pillLink).join('') + '</div>';
        return '<p class="cc-ask-lead">' + T('No component here is recorded as reading ' + code(want) + '.', 'Nenhum componente aqui está registado a ler ' + code(want) + '.') + '</p>';
      }
    }
    // The most complex component: counted, and the count said, from what the data holds of each (its props, the
    // components it is built with, its own tokens), never a guess (the owner's, 15 December 2026).
    if (/\b(complex\w*|complicated|biggest|largest)\b/.test(lq) && /\bcomponents?\b/.test(lq) && (D.components || []).length) {
      var shownC = shownComponents(), cx = (D.components || []).map(function (c) {
        // Its props wherever this data keeps them: its own list, its code API's, or the Playground's controls (one per prop).
        var pr = ((c.props && c.props.length ? c.props : (c.api && c.api.props && c.api.props.length ? c.api.props : c.controls)) || []).length, us = (c.uses || []).length;
        var tk = ((c.ownTokens && c.ownTokens.colors) || []).length + ((c.ownTokens && c.ownTokens.sizes) || []).length;
        return { name: c.name, pr: pr, us: us, tk: tk, n: pr + us + tk };
      }).filter(function (x) { return x.n && shownC.indexOf(x.name) >= 0; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });   // the menu's components: a part is its component's
      if (cx.length) {
        // Only what it has: never "0 props" (the owner's, 15 December 2026).
        var parts = function (x) { var L = [];
          if (x.pr) L.push(T(x.pr + (x.pr === 1 ? ' prop' : ' props'), x.pr + (x.pr === 1 ? ' prop' : ' props')));
          if (x.us) L.push(T(x.us + (x.us === 1 ? ' component' : ' components') + ' inside', x.us + (x.us === 1 ? ' componente' : ' componentes') + ' dentro'));
          if (x.tk) L.push(T(x.tk + (x.tk === 1 ? ' token' : ' tokens') + ' of its own', x.tk + (x.tk === 1 ? ' token próprio' : ' tokens próprios')));
          return L.length > 1 ? L.slice(0, -1).join(', ') + T(' and ', ' e ') + L[L.length - 1] : L[0]; };
        var nX = askedCount(lq);
        return '<p class="cc-ask-lead">' + (nX > 1 ? T('The ' + Math.min(nX, cx.length) + ' most complex components:', 'Os ' + Math.min(nX, cx.length) + ' componentes mais complexos:') : T(code(cx[0].name) + ' is the most complex component: ' + parts(cx[0]) + '.', code(cx[0].name) + ' é o componente mais complexo: ' + parts(cx[0]) + '.')) + '</p>' +
          (nX === 1 ? '' : chartUl(cx.slice(0, nX > 1 ? nX : 6).map(function (x) { return { h: code(x.name), n: x.n }; }))) +
          '<p class="cc-ask-key">' + T('Counted as its props, the components it is built with and its own tokens, added up.', 'Contado como os seus props, os componentes com que é feito e os seus tokens próprios, somados.') + '</p>';
      }
      return '<p class="cc-ask-lead">' + T('None stands out: no component here has props, components inside or tokens of its own recorded yet.', 'Nenhum se destaca: nenhum componente tem ainda props, componentes dentro ou tokens próprios registados.') + '</p>';
    }
    // "What components do we have", "list every component", "component count": the plainest question a team asks, and
    // it was being answered with a docs section on how to build one (the owner's, 15 December 2026).
    if (/\bcomponents?\b/.test(lq) && /\b(list|all|every|inventory|count|how many|what)\b/.test(lq)
      && !/\b(most|least|unused|complex|used|use|using|match|figma|accessib|document|prop|token|deprecat|miss|differ|detach|page|screen|for a|for the|to show|to display|should i|how do i|how to)\w*/.test(lq)) {
      var allC = shownComponents();
      if (allC.length) return '<p class="cc-ask-lead">' + T(esc(SYS) + ' has ' + allC.length + (allC.length === 1 ? ' component.' : ' components.'), esc(SYS) + ' tem ' + allC.length + (allC.length === 1 ? ' componente.' : ' componentes.')) + '</p>' +
        '<div class="cc-ask-pills cc-ask-key">' + allC.map(pillLink).join('') + '</div>';
    }
    // Ranked by how many props each takes: asked as "which components have the most props" and, until now, answered
    // with a docs section (the owner's, 15 December 2026).
    if (/\bprops?\b|\boptions?\b|\bparameters?\b/.test(lq) && /\bcomponents?\b/.test(lq) && (MOST.test(lq) || LEAST.test(lq))) {
      var shownP = shownComponents();
      var pr = (D.components || []).filter(function (c) { return shownP.indexOf(c.name) >= 0; }).map(function (c) {
        return { name: c.name, n: ((c.props && c.props.length ? c.props : (c.api && c.api.props && c.api.props.length ? c.api.props : c.controls)) || []).length };
      }).filter(function (x) { return x.n; }).sort(function (a, b) { return (LEAST.test(lq) && !MOST.test(lq) ? a.n - b.n : b.n - a.n) || a.name.localeCompare(b.name); });
      if (pr.length) {
        var nP = askedCount(lq), many = LEAST.test(lq) && !MOST.test(lq) ? 'fewest' : 'most';
        return '<p class="cc-ask-lead">' + T(code(pr[0].name) + ' takes the ' + many + ' props: ' + pr[0].n + '.', code(pr[0].name) + ' é o que recebe ' + (many === 'most' ? 'mais' : 'menos') + ' props: ' + pr[0].n + '.') + '</p>' +
          chartUl(pr.slice(0, nP > 1 ? nP : 6).map(function (x) { return { h: code(x.name), n: x.n }; }));
      }
      return '<p class="cc-ask-lead">' + T('No component here has props recorded.', 'Nenhum componente tem props registados.') + '</p>';
    }
    if (!USE.test(lq) || !(MOST.test(lq) || LEAST.test(lq))) return '';
    // "When should I not use X?" asks for X's guidance, never which components nothing uses (16 December 2026).
    if (/\bwhen\b[\s\S]*\bnot\b|\bshould ?n[o’']?t use\b|\bnot to use\b/.test(lq)) return '';
    // "The most used checks" are the checks that fire most, answered there, never the most used components (15 December 2026).
    if (/\b(checks?|rules?|gates?|findings?|issues?|verifica\w*|regras?)\b/.test(lq) && !/\b(components?|tokens?|variables?)\b/.test(lq)) return '';
    // A colour, a spacing or a radius is a token too: "the most used colour" ranks the colour tokens alone (15 December 2026).
    var tkName = /\bcolou?rs?\b/.test(lq) ? 'colour' : /\b(spacings?|gaps?|paddings?)\b/.test(lq) ? 'spacing' : /\b(radius|radii|corners?)\b/.test(lq) ? 'radius' : null;
    var tkKind = tkName && { colour: /^colou?r$/, spacing: /^spacing$/, radius: /^radius$/ }[tkName];
    var tok = /\b(tokens?|variables?)\b/.test(lq) || !!tkKind, comp = /\bcomponents?\b/.test(lq) && !tkKind;
    if (tok && MOST.test(lq) && !LEAST.test(lq)) {
      // Each component's reach, keyed by the Figma name (tokenUsesFigma): its code, its name, its Figma bindings and what
      // they alias, so never said to be Figma's alone (the owner's, 15 December 2026).
      var typeOf = {}; (D.allVars || []).forEach(function (v) { if (v.figma) { typeOf[v.figma] = v.type; typeOf[v.figma.replace(/\/colou?r$/, '')] = v.type; } });
      var tu = Object.keys(D.tokenUsesFigma || {}).filter(function (k) { return !tkKind || tkKind.test(String(typeOf[k] || '')); }).map(function (k) { return [k, D.tokenUsesFigma[k].length]; }).sort(function (a, b) { return b[1] - a[1]; });
      var what = tkName ? T(tkName, { colour: 'cor', spacing: 'espaçamento', radius: 'raio' }[tkName]) : 'token';
      if (!tu.length) return '';
      // Each by the name the Tokens page shows first (the code's), never Figma's convention: Figma's stays its own
      // (the owner's, 15 December 2026).
      var varOf = {}; (D.allVars || []).forEach(function (v) { if (v.figma && v.var) { varOf[v.figma] = v.var; varOf[v.figma.replace(/\/colou?r$/, '')] = v.var; } });
      var tkName = function (n) { var v = varOf[n]; return !v ? n : window.CC_TK && window.CC_TK.name ? window.CC_TK.name(v) : v; };
      tu = tu.map(function (t) { return [tkName(t[0]), t[1]]; });
      var nT = askedCount(lq);   // "three most used tokens": those three, and only those (the owner's, 15 December 2026)
      if (nT > 1) return '<p class="cc-ask-lead">' + T('The ' + Math.min(nT, tu.length) + ' most used ' + (what === 'token' ? 'tokens' : what + ' tokens') + ', by how many components use each:', 'Os ' + Math.min(nT, tu.length) + ' tokens' + (what === 'token' ? '' : ' de ' + what) + ' mais usados, por quantos componentes usam cada um:') + '</p>' +
        chartUl(tu.slice(0, nT).map(function (t) { return { h: code(t[0]), n: t[1] }; }));
      return '<p class="cc-ask-lead">' + T(code(tu[0][0]) + ' is the most used ' + (what === 'token' ? 'token' : what + ' token') + ': ' + tu[0][1] + ' components use it.', code(tu[0][0]) + ' é o token' + (what === 'token' ? '' : ' de ' + what) + ' mais usado: ' + tu[0][1] + ' componentes usam-no.') + '</p>' +
        (nT === 1 ? '' : chartUl(tu.slice(0, 6).map(function (t) { return { h: code(t[0]), n: t[1] }; })));
    }
    if (comp || !tok) {
      var by = {}; (D.components || []).forEach(function (c) { (c.uses || []).forEach(function (u) { by[u] = (by[u] || 0) + 1; }); });
      var names = (D.components || []).map(function (c) { return c.name; });
      if (MOST.test(lq) && !LEAST.test(lq)) {
        var top = Object.keys(by).filter(function (n) { return names.indexOf(n) >= 0; }).sort(function (a, b) { return by[b] - by[a]; });
        // "The most used button": ranked among the components whose name says that kind, when two or more do.
        var kind = null;
        lq.replace(/[a-z]{3,}/g, function (w) { var k = w.replace(/s$/, ''); if (!kind && !/^(most|used|use|what|which|the|our|component|thing|one)$/.test(k) && names.filter(function (n) { return n.toLowerCase().indexOf(k) >= 0; }).length >= 2) kind = k; });
        var ofKind = kind ? top.filter(function (n) { return n.toLowerCase().indexOf(kind) >= 0; }) : [];
        if (kind && !ofKind.length) {
          var kinds = names.filter(function (n) { return n.toLowerCase().indexOf(kind) >= 0; });
          return '<p class="cc-ask-lead">' + T('No ' + kind + ' here is used by another component, and no product is connected, so there is nothing to rank among the ' + kinds.length + ' ' + kind + 's.', 'Nenhum ' + kind + ' aqui é usado por outro componente, e nenhum produto está ligado, por isso não há nada para ordenar.') + '</p>'
            + '<div class="cc-ask-pills cc-ask-key">' + kinds.slice(0, 8).map(function (n) { return pillLink(n); }).join('') + '</div>';
        }
        if (ofKind.length) {
          return '<p class="cc-ask-lead">' + T(code(ofKind[0]) + ' is the most used ' + kind + ': ' + by[ofKind[0]] + ' other component' + (by[ofKind[0]] === 1 ? ' is' : 's are') + ' built with it.', code(ofKind[0]) + ' é o ' + kind + ' mais usado: ' + by[ofKind[0]] + ' outros componentes são feitos com ele.') + '</p>'
            + (ofKind.length > 1 ? chartUl(ofKind.slice(0, 6).map(function (n) { return { h: code(n), n: by[n] }; })) : '');
        }
        // Nothing to rank is an answer, not a gap: returning nothing here let a docs section about building a new
        // component answer "what is our most used component" (the owner's, 15 December 2026).
        if (!top.length) return '<p class="cc-ask-lead">' + T('No component here is used by another, and no product is connected, so there is nothing to rank.', 'Nenhum componente aqui é usado por outro, e nenhum produto está ligado, por isso não há nada para ordenar.') + '</p>' +
          '<p class="cc-ask-key cc-ask-sub">' + T('The products a control center counts are the ones its setup names.', 'Os produtos que um centro de controlo conta são os que a sua configuração nomeia.') + '</p>';
        var nC = askedCount(lq);
        return '<p class="cc-ask-lead">' + (nC > 1 ? T('The ' + Math.min(nC, top.length) + ' most used components, by how many others are built with each:', 'Os ' + Math.min(nC, top.length) + ' componentes mais usados, por quantos outros são feitos com cada um:') : T(code(top[0]) + ' is the most used component: ' + by[top[0]] + ' other components are built with it.', code(top[0]) + ' é o componente mais usado: ' + by[top[0]] + ' outros componentes são feitos com ele.')) + '</p>' +
          (nC === 1 ? '' : chartUl(top.slice(0, nC > 1 ? nC : 6).map(function (n) { return { h: code(n), n: by[n] }; }))) +
          '<p class="cc-ask-key">' + T('Products don’t count how many times they use each one, only which ones.', 'Os produtos não contam quantas vezes usam cada um, só quais usam.') + '</p>';
      }
      var unused = (D.components || []).filter(function (c) { return !by[c.name] && !(c.usage || []).length; }).map(function (c) { return c.name; });
      return '<p class="cc-ask-lead">' + T(unused.length + ' components aren’t used by any product or other component.', unused.length + ' componentes não são usados por nenhum produto nem outro componente.') + '</p>' +
        '<ul class="cc-ask-key">' + unused.map(function (n) { return '<li>' + code(n) + '</li>'; }).join('') + '</ul>';
    }
    return '';
  }
  var ENGINE_TOPIC = /\btech(nolog\w*| stack)?\b|\bstack\b|\bframeworks?\b|\brequirements?\b|\bintegrat\w*|\bwork with (notion|confluence|github|gitlab)\b|\bwhich agents\b|\bconnect to figma\b|\bread(s)? figma\b|\bfigma (mcp|tool)\b|\bways .*figma\b|\blint\w*|\bguardrails?\b|\bsafeguards?\b|\bgates?\b|\baudit (work|do|run)\b|\bin an audit\b|\bcriteria\b|\bwcag\b|\bagents? (follow|in line)\b|\bfollow (the|our) (docs|documentation|guidelines)\b|\bwho did what\b|\bwho changed what\b|\bhistory\b|\bfollowing (the |our )?rules\b|\bfollow (the |our )?rules\b|\b(write|generate) code\b|\bfigma into code\b|\bcode into figma\b|\bmake figma\b|\b(draw|create) .*\bin figma\b|\bprototypes? (follow|checked|use)\b|\bdoing prototypes\b/;
  // What a question is about, decided before any word is matched: the engine, or the system (its components, tokens, numbers).
  // A question about the engine never borrows a component whose name shares a word with it ("stack", "code", "version").
  function questionKind(lq) {
    var SYSWORD = /\b(components?|tokens?|variables?|brands?|products?|themes?|modes?|icons?|props?|colou?rs?|spacing|radius|font|buttons?|cards?|inputs?|modals?|tables?|tabs?|chips?|toasts?|dropdowns?|checkbox\w*|switch\w*|tooltips?|steppers?|accordions?|our system|the system|the library|we have|our ds|parity|status page)\b/;
    if (/\bengine\b|\b(the|this) (tool|assistant|skill)\b/.test(lq)) return 'engine';
    if (SYSWORD.test(lq) || /\b(differences?|reasons?|decisions?|kept on purpose)\b/.test(lq) || joinedName(lq)) return 'system';   // about the system's own things
    if (ENGINEISH.test(lq) || ENGINE_TOPIC.test(lq)) return 'engine';
    if (/\b(you|this)\b/.test(lq) && /\b(can|could|do|does|will|help|support|work)\b/.test(lq) && !SYSWORD.test(lq) && !joinedName(lq)) return 'engine';
    return 'system';
  }
  // Every count the data holds, answered from the data: tokens by group, type and collection, and the system's own lists.
  // "How many semantic colours?", "quantos primitivos?", "list the spacing tokens", "how many components / icons / text styles / themes"
  // Facts the data holds, read for the question asked: when Figma was read, which commit, brand overrides, icons,
  // what a component emits or lacks, whether it is only in Figma, and a token's value by its words.
  var CURRENCY = { 'swiss franc': 'chf', 'franc': 'chf', 'euro': 'eur', 'dollar': 'usd', 'us dollar': 'usd', 'canadian dollar': 'cad', 'pound': 'gbp', 'sterling': 'gbp', 'yen': 'jpy', 'kwanza': 'ao', 'dirham': 'aed', 'real': 'brl', 'yuan': 'cny', 'rand': 'zar', 'krona': 'sek', 'zloty': 'pln' };
  function dataFactAnswer(lq, q) {
    var pt = LANG === 'pt', T = function (en, p) { return pt ? p : en; }, lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; };
    var code = function (t) { return '<code>' + esc(t) + '</code>'; }, B = D.built || {};
    var day = function (iso) { var k = dayKeyOf(iso).split('-'); return k.length !== 3 || isNaN(+k[2]) ? '' : +k[2] + ' ' + (pt ? ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'] : ['January','February','March','April','May','June','July','August','September','October','November','December'])[+k[1] - 1] + ' ' + k[0]; };
    // When Figma was last read, and which commit the page was built from
    if (B.figmaRead && /\bfigma\b/.test(lq) && /\b(last|latest|recent)\b/.test(lq) && /\b(pull\w*|read|sync\w*|fetch\w*|import\w*|refresh\w*|update\w*)\b/.test(lq))
      return lead(T('Figma was last read on ' + day(B.figmaRead) + '.', 'O Figma foi lido pela última vez a ' + day(B.figmaRead) + '.')) + (B.at ? '<p class="cc-ask-key">' + T('This page was built on ' + day(B.at) + '.', 'Esta página foi construída a ' + day(B.at) + '.') + '</p>' : '');
    if (B.engine && /\bengine\b/.test(lq) && /\b(commit|sha|revision|version)\b/.test(lq) && /\b(built|build|made)\b/.test(lq))
      return lead(T('The control center was built by engine commit ' + code(B.engine.slice(0, 7)) + '.', 'O centro de controlo foi construído pelo commit ' + code(B.engine.slice(0, 7)) + ' do motor.'));
    // Construction score by area, for the code or the Figma library
    var CON = D.construction || {};
    if (/\bconstruction\b/.test(lq) && /\b(area|areas|worst|lowest|best|weakest)\b/.test(lq)) {
      var sc = /\bcode\b/.test(lq) ? CON.scoreCode : CON.score;
      if (sc && sc.areas && sc.areas.length) { var ar = sc.areas.slice().sort(function (a, b) { return a.score - b.score; });
        return lead(T(ar[0].area + ' is lowest, at ' + ar[0].score + ' of 100.', ar[0].area + ' é a mais baixa, com ' + ar[0].score + ' em 100.')) + chartUl(ar.map(function (x) { return { h: '<span class="cc-ask-fact">' + esc(x.area) + '</span>', n: x.score }; }), 100); }
    }
    // Tokens whose value is broken
    if (/\b(garbage|broken|invalid|nan|bad|wrong)\b/.test(lq) && /\b(values?|tokens?|hex)\b/.test(lq)) {
      var bad = (D.allVars || []).filter(function (v) { return /NaN|undefined|null/.test(JSON.stringify(v.values || [])); });
      if (bad.length) return lead(T(bad.length + ' tokens have a broken value, like #NaNNaNNaN.', bad.length + ' tokens têm um valor partido, como #NaNNaNNaN.')) + '<div class="cc-ask-pills">' + bad.map(function (v) { return code(v.figma); }).join(' ') + '</div>';
    }
    if (B.code && /\b(commit|sha|revision)\b/.test(lq))
      return lead(T('The control center was built from commit ' + code(B.code.slice(0, 7)) + ' of the code.', 'O centro de controlo foi construído a partir do commit ' + code(B.code.slice(0, 7)) + ' do código.'));
    // Which brand changes the most
    var brands = Array.isArray(D.brands) ? D.brands : ((D.brands || {}).list || []);
    if (brands.length > 1 && /\b(sub-?brands?|brands?)\b/.test(lq) && /\b(most|least|fewest)\b/.test(lq) && /\b(overrid\w*|own|chang\w*|tokens?)\b/.test(lq)) {
      var kids = brands.filter(function (b) { return b.parent; }).sort(function (a, b) { return /least|fewest/.test(lq) ? a.own - b.own : b.own - a.own; });
      if (kids.length) { var top = kids[0], par = brands.filter(function (b) { return b.key === top.parent; })[0];
        return lead(T(top.name + ' changes the ' + (/least|fewest/.test(lq) ? 'fewest' : 'most') + ': ' + top.own + ' tokens of its own' + (par ? ' on top of ' + par.name : '') + '.', top.name + ' é a que muda ' + (/least|fewest/.test(lq) ? 'menos' : 'mais') + ': ' + top.own + ' tokens próprios' + (par ? ' sobre a ' + par.name : '') + '.')) +
          '<ul class="cc-ask-key">' + kids.map(function (b) { return '<li><span class="cc-ask-fact">' + esc(b.name) + '</span>: ' + b.own + '</li>'; }).join('') + '</ul>'; }
    }
    // Is there an icon for …
    if ((D.icons || []).length && /\bicons?\b/.test(lq) && /\b(do we have|have we got|is there|got any|any)\b/.test(lq) && !/^(where|how)\b/.test(lq)) {
      var want = []; Object.keys(CURRENCY).forEach(function (k) { if (lq.indexOf(k) >= 0) want.push(CURRENCY[k]); });
      var stop = /^(do|we|have|got|an?|the|any|is|there|icon|icons|for|of|our|in|system|library|exist|find|one)$/;
      lq.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(function (w) { if (w.length >= 3 && !stop.test(w)) want.push(w); });
      if (want.length) {
        var bag = function (n) { return String(n).toLowerCase().split(/[-_\/ ]+/); };
        var hit = D.icons.filter(function (n) { var b = bag(n); return want.some(function (w) { return b.indexOf(w) >= 0; }); });
        var exact = hit.filter(function (n) { var b = bag(n); return want.every(function (w) { return b.indexOf(w) >= 0 || /^(flag|flags|currency|swiss|franc)$/.test(w); }); });
        var show = exact.length ? exact : hit;
        if (show.length) return lead(T('Yes: ' + show.map(code).join(' '), 'Sim: ' + show.map(code).join(' ')));
        return lead(T('No icon in ' + esc(SYS) + ' matches that.', 'Nenhum ícone do ' + esc(SYS) + ' corresponde a isso.'));
      }
    }
    // About one component: what it emits, a limit it lacks, whether it is only in Figma
    var c = longerName(null, lq) || joinedName(lq); if (!c) { var fc = findComponents(phrases(q)); c = fc.length ? compByName(fc[0].name) : null; }
    if (c) {
      var api = c.api || null, props = (api && api.props) || [], ev = (api && api.events) || [];
      if (/\bonly (a |in )?figma\b|\bfigma thing\b|\bfigma only\b|\b(devs?|engineers?|developers?) (actually )?(use|build with)\b|\bin (the )?code (yet|at all)\b/.test(lq))
        return api ? lead(T(code(c.name) + ' is in the code: ' + code(api.file) + '.', code(c.name) + ' está no código: ' + code(api.file) + '.')) : lead(T(code(c.name) + ' is in Figma only: there is no code for it yet.', code(c.name) + ' só existe no Figma: ainda não há código para ele.'));
      if (api && /\b(fires?|emits?|events?|triggers?|callbacks?|listen\w*)\b/.test(lq)) {
        if (!ev.length) return lead(T(code(c.name) + ' emits no events.', code(c.name) + ' não emite eventos.'));
        var named = ev.filter(function (e) { var w = e.replace(/^on/, '').toLowerCase(); return w.length > 2 && lq.indexOf(w) >= 0; });
        return lead(named.length ? T('Yes: ' + code(c.name) + ' emits ' + named.map(code).join(' and ') + '.', 'Sim: ' + code(c.name) + ' emite ' + named.map(code).join(' e ') + '.') : T(code(c.name) + ' emits ' + ev.length + (ev.length === 1 ? ' event: ' : ' events: ') + ev.map(code).join(', ') + '.', code(c.name) + ' emite ' + ev.length + (ev.length === 1 ? ' evento: ' : ' eventos: ') + ev.map(code).join(', ') + '.')) +
          (named.length && ev.length > named.length ? '<p class="cc-ask-key">' + T('All its events: ', 'Todos os eventos: ') + ev.map(code).join(', ') + '.</p>' : '');
      }
      if (api && /\b(max ?length|maximum|max|limit\w*)\b/.test(lq) && /\b(chars?|characters?|length|digits?|letters?)\b/.test(lq)) {
        var lim = props.filter(function (p) { return /max|length|limit/i.test(p.name); });
        return lim.length ? lead(T('Use ' + lim.map(function (p) { return code(p.name); }).join(' or ') + ' on ' + code(c.name) + '.', 'Usa ' + lim.map(function (p) { return code(p.name); }).join(' ou ') + ' no ' + code(c.name) + '.'))
          : lead(T(code(c.name) + ' has no prop to limit its length.', code(c.name) + ' não tem nenhuma prop para limitar o comprimento.')) + '<p class="cc-ask-key">' + T('Its props: ', 'As suas props: ') + props.map(function (p) { return code(p.name); }).join(', ') + '.</p>';
      }
    }
    // A token's value, found by the words of its path ("tablet breakpoint width", "carousel transition duration")
    if (!/^(how (do|can|should) (i|we)|how to)\b|\bmake\b|\bfull width\b/.test(lq) && /\b(width|duration|easing|timing|delay|weight|line[ -]?height|font[ -]?size|value|kick in|starts?|how (long|wide|big|tall)|what (is|are) the|(min|max)(imum)? (height|width)|height|max width|min width|thick\w*|gap|line on|line at|spacing between)\b|\b\d+\s*(px|ms)\b|\bright\?/.test(lq)) {
      var MODES = {}; (D.modes || []).forEach(function (m) { m.values.forEach(function (v) { MODES[v.label.toLowerCase()] = v.label; }); });
      var mode = Object.keys(MODES).filter(function (m) { return new RegExp('\\b' + m + '\\b').test(lq); })[0];
      var SYN = { __proto__: null, minimum: ['min', 'minheight', 'minwidth'], maximum: ['max', 'maxheight', 'maxwidth'], thick: ['width', 'border', 'stroke'], thickness: ['width', 'border', 'stroke'], line: ['border', 'line', 'divider', 'stroke', 'indicator'], gap: ['gap', 'spacing'], nav: ['navigation', 'tab'], fields: ['field', 'gap', 'row'], width: ['width', 'minwidth'], wide: ['width', 'minwidth'], kick: ['minwidth'], starts: ['minwidth'], start: ['minwidth'], breakpoint: ['viewport'], easing: ['easing', 'timing', 'curve'], timing: ['timing', 'easing'], curve: ['curve', 'easing', 'timing'], duration: ['duration'], long: ['duration'], delay: ['delay'], weight: ['weight'], lineheight: ['lineheight'], fontsize: ['fontsize'], regular: ['regular'], bold: ['bold', 'strong'], strong: ['strong', 'bold'], slide: ['slide'], transition: ['transition'] };
      var t0 = lq.replace(/line[ -]height/g, 'lineheight').replace(/font[ -]size/g, 'fontsize').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/);
      var stop = /^(what|whats|which|the|is|are|of|in|on|at|for|our|does|do|it|its|from|and|how|when|right|this|that|with|token|tokens|value|values|use|uses|we|me|a|an|text|type|scale|screen|whats|can|could|get|gets|go|most|least|exact|exactly|theme|mode|style|has|have|there|tell|you|much|be|should|must)$/;
      var terms0 = t0.filter(function (w) { return w && !stop.test(w) && !(mode && w === mode) && (w.length >= 3 || /^(xs|s|m|l|xl|xxl)$/.test(w)); });
      if (terms0.length >= 2) {
        var parts = function (v) { var o = {}; String(v.figma).split('/').forEach(function (seg) { o[seg.toLowerCase()] = 1; seg.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[ -]/).forEach(function (x) { o[x] = 1; }); }); return o; };
        var scored = (D.allVars || []).map(function (v) { var pp = parts(v), sc = 0; terms0.forEach(function (w) { var alts = (SYN[w] || []).concat([w, w.replace(/s$/, '')]); if (alts.some(function (a) { return pp[a]; })) sc++; }); return { v: v, sc: sc }; })
          .filter(function (x) { return x.sc >= 2; }).sort(function (a, b) { return b.sc - a.sc || a.v.figma.length - b.v.figma.length; });
        if (scored.length) {
          var best = scored.filter(function (x) { return x.sc === scored[0].sc; });
          if (best.length <= 6 && scored[0].sc >= Math.min(2, terms0.length) && scored[0].sc * 2 >= terms0.length) {   // two words of eight name no token
            var val = function (v) { var i = mode && v.modes ? v.modes.indexOf(MODES[mode]) : 0; if (i < 0) i = 0; return (v.values || [])[i]; };
            var one = best[0].v, where = mode ? T(' on ' + MODES[mode], ' em ' + MODES[mode]) : '';
            var modesN = Object.keys(MODES).filter(function (m) { return new RegExp('\\b' + m + '\\b').test(lq); }).map(function (m) { return MODES[m]; }).filter(function (m, i, a) { return a.indexOf(m) === i && (one.modes || []).indexOf(m) >= 0; });
            if (modesN.length !== 1 && (one.modes || []).length > 1) {   // no one mode asked: every mode it differs in
              var grp = []; (modesN.length >= 2 ? modesN : one.modes).forEach(function (md) { var vi = String((one.values || [])[one.modes.indexOf(md)]), g = grp.filter(function (x) { return x.v === vi; })[0]; if (g) g.m.push(md); else grp.push({ v: vi, m: [md] }); });
              if (grp.length > 1) return lead(code(one.figma) + T(' is ', ' é ') + grp.map(function (g) { return '<span class="cc-ask-fact">' + esc(g.v) + '</span>' + T(' on ', ' em ') + esc(g.m.join(', ')); }).join(', ') + '.');
            }
            var said = (lq.match(/\b(\d+(?:\.\d+)?)\s*(px|ms)?\b/) || [])[1], got = String(val(one)), num = (got.match(/^-?\d+(?:\.\d+)?/) || [])[0];
            if (said && num && /\bright\b|\bcorrect\b|\bisn.?t it\b|\bis it\b/.test(lq)) return lead((+said === +num ? T('Yes. ', 'Sim. ') : T('No: ', 'Não: ')) + code(one.figma) + T(' is ', ' é ') + '<span class="cc-ask-fact">' + esc(num) + '</span>' + where + '.') + (got !== num ? '<p class="cc-ask-key">' + T('The data writes it as ', 'Os dados escrevem ') + code(got) + '.</p>' : '');
            return lead(code(one.figma) + T(' is ', ' é ') + '<span class="cc-ask-fact">' + esc(val(one)) + '</span>' + where + '.') +
              (best.length > 1 ? '<dl class="cc-ask-kv cc-ask-key">' + best.slice(1).map(function (x) { return '<dt>' + esc(x.v.figma) + '</dt><dd><span class="cc-ask-fact">' + esc(val(x.v)) + '</span></dd>'; }).join('') + '</dl>' : '');
          }
        }
      }
    }
    return '';
  }
  // Facts the data holds that the other routes miss: refusals for what is never recorded, rule counts,
  // icon sizes, interface text, decisions on a topic, deprecation, prop defaults, contract changes,
  // a component's own findings. Read from the data, nothing written by hand.
  function extraAnswer(lq, q) {
    var pt = LANG === 'pt', T = function (en, p) { return pt ? p : en; }, lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; };
    var code = function (t) { return '<code>' + esc(t) + '</code>'; }, key = function (t) { return '<p class="cc-ask-key">' + t + '</p>'; };
    var STOP = /^(the|and|for|our|what|whats|which|does|do|did|is|are|was|were|we|you|your|can|how|many|much|any|some|with|from|that|this|they|them|their|there|have|has|had|still|about|into|when|where|why|who|it|its|in|on|of|to|a|an|be|by|or|if|at|as|so|no|not|me|my|i|just|actually|right|really|like|get|got|use|used|using|need|want|someone|something|thing|wants?|said|say|says|one|ones|all|every|each|own|also|should|would|could|will|after|before|now|yet|ok|okay)$/;
    var words = lq.replace(/[^a-z0-9 \-]/g, ' ').split(/\s+/).filter(function (w) { return w.length >= 3 && !STOP.test(w); });
    var sing = function (w) { return w.replace(/ies$/, 'y').replace(/s$/, ''); };
    var bag = function (t) { var o = {}; String(t || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(function (w) { if (w) { o[w] = 1; o[sing(w)] = 1; } }); return o; };
    var c = longerName(null, lq) || joinedName(lq); if (!c) { var fc = findComponents(phrases(q)).filter(function (d) { return new RegExp('\\b' + d.name.toLowerCase() + '\\b').test(lq); }); c = fc.length ? compByName(fc[0].name) : null; }
    if (!c) { var lw = {}; lq.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(function (w) { lw[w] = 1; lw[w.replace(/s$/, '')] = 1; }); c = (D.components || []).filter(function (k) { var nw = splitName(k.name).split(' '); return nw.length >= 2 && nw.every(function (w) { return lw[w]; }); }).sort(function (a, b) { return b.name.length - a.name.length; })[0] || null; }
    var none = function () { return noneAnswer(q, []); };
    var guideLines = function (k) { var L = [], il = k.intentLayer || {}; ['whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'rules'].forEach(function (f) { (il[f] || []).forEach(function (t) { if (typeof t === 'string') L.push(t); }); });
      if (typeof il.purpose === 'string') L.push(il.purpose); (((k.guidance || {}).sections) || []).forEach(function (sc) { (sc.text || []).forEach(function (t) { if (typeof t === 'string') L.push(t); }); });
      return L.filter(function (t, i) { return L.indexOf(t) === i; }); };
    // Never recorded: adoption targets, hosting region, surveys; and when a draft becomes stable
    if (/\b(adoption|products?) (target|goal)s?\b|\b(target|goal)s? for (q[1-4]|adoption|20\d\d)\b|\bby (january|february|march|april|may|june|july|august|september|october|november|december)\b.*\bproducts?\b/.test(lq)) return none();
    if (/\b(cloud )?region\b|\bdata residency\b|\bhosted in\b|\bnps\b|\bsurveys?\b|\bsatisfaction\b|\bjira\b|\bepics?\b|\b(support )?tickets?\b|\blibrary analytics\b|\bfigma analytics\b|\bhow (much|many) (did|do) we (spend|spent|pay|paid)\b|\bcost (us|this year|per year)\b|\bspent\b|\bspend\b|\b(a|one|last) (month|week|quarter|year) ago\b|\blast (month|quarter|year)\b/.test(lq)) return none();
    if (c && /\bwhen\b/.test(lq) && /\b(draft|stable|experimental|beta)\b/.test(lq)) {
      var st = (c.intentLayer || {}).status;
      return lead(T(code(c.name) + ' is ' + esc(st || 'not marked') + '. No date for it to become stable is recorded.', code(c.name) + ' está em ' + esc(st || 'estado desconhecido') + '. Não há nenhuma data registada para passar a estável.'));
    }
    // Icons of one size: the size is the start of each icon's name
    if ((D.icons || []).length && /\bicons?\b/.test(lq) && /\bhow many\b|\bnumber of\b|\bcount\b/.test(lq)) {
      var sz = (lq.match(/\b(xxs|xs|xl|xxl|s|m|l)\b(?: size| sized)?/) || [])[1] || (lq.match(/\b(extra small|small|medium|large|extra large)\b/) || [])[1];
      var SZ = { 'extra small': 'xs', small: 's', medium: 'm', large: 'l', 'extra large': 'xl' }; sz = SZ[sz] || sz;
      if (sz && /\bsize|sized|\b(xs|xl|xxl)\b/.test(lq)) { var n = D.icons.filter(function (x) { return String(x).toLowerCase().indexOf(sz + '-') === 0; }).length;
        return lead(T(n + ' icons are in the ' + sz + ' size.', n + ' ícones estão no tamanho ' + sz + '.')); }
    }
    // Which checks fire the most, on this system, per feature: Figma library rules, codebase rules, parity gates, accessibility
    if (/\b(checks?|rules?|gates?|issues?|problems?|failures?|errors?|findings?)\b/.test(lq) && /\b(fire\w*|fail\w*|broken|break\w*|trigger\w*|flag\w*|activat\w*|come up|used)\s+(the\s+)?(most|often|most often|more)\b|\bmost (often )?(broken|failed|failing|fired|triggered|flagged|activated)\b|\b(most(\s+\w+)?\s+(common|frequent|used)|top|biggest)\s+(\w+\s+)?(checks?|rules?|gates?|issues?|failures?|errors?|problems?|findings?)\b/.test(lq) && !/\bhow many\b/.test(lq) || (/\b(checks?|gates?|rules?)\b/.test(lq) && /\bnever (fire|fired|fail|failed|trigger\w*|found)\b|\b(fire|fires|fail|fails) (the )?least\b|\bleast (often|fired|triggered)\b/.test(lq))) {
      var CR = ((D.construction || {}).rules || []).filter(function (r) { return r.of > 0 && r.follows != null && r.of > r.follows; }).map(function (r) { return { t: r.says, n: r.of - r.follows, of: r.of, code: /^code-/.test(r.id) }; });
      var byN = function (a, b) { return b.n - a.n; };
      var FIG = CR.filter(function (x) { return !x.code; }).sort(byN), LINT = CR.filter(function (x) { return x.code; }).sort(byN);
      var PC = {}; (D.components || []).forEach(function (k) { (k.differences || []).forEach(function (x) { if (x.check) PC[x.check] = (PC[x.check] || 0) + 1; }); });
      var PAR = Object.keys(PC).map(function (k) { return { t: k, n: PC[k] }; }).sort(byN);
      var AKEN = { dupid: 'Duplicate ids', contrast: 'Contrast', iconcontrast: 'Icon contrast', motion: 'Motion', status: 'Status messages', target44: 'Touch targets', target: 'Touch targets', name: 'Missing names', label: 'Missing labels', alt: 'Missing image text', keyboard: 'Keyboard', focus: 'Focus', readorder: 'Reading order', dragging: 'Drag only', zoom: 'Zoom', reflow: 'Reflow' };
      var AKPT = { dupid: 'Ids repetidos', contrast: 'Contraste', iconcontrast: 'Contraste de ícones', motion: 'Movimento', status: 'Mensagens de estado', target44: 'Alvos de toque', target: 'Alvos de toque', name: 'Nomes em falta', label: 'Rótulos em falta', alt: 'Texto alternativo em falta', keyboard: 'Teclado', focus: 'Foco', readorder: 'Ordem de leitura', dragging: 'Só arrastar', zoom: 'Zoom', reflow: 'Reflow' };
      var AC = {}; (D.components || []).forEach(function (k) { ((((k.a11y || {}).checked || {}).issues) || []).forEach(function (x) { AC[x.kind] = (AC[x.kind] || 0) + 1; }); });
      var A11 = Object.keys(AC).map(function (k) { return { t: (pt ? AKPT : AKEN)[k] || k, n: AC[k] }; }).sort(byN);
      // The engine's own count of every check (check-fires.mjs), when this control center carries it: all features, every check
      var FN = { 'check-your-figma-library-rules': ['Figma library rules', 'Regras da biblioteca Figma', /\b(figma library|library rules|figma rules|biblioteca|regras do figma)\b|\bin figma\b|\bno figma\b/],
        'lint-your-codebase-rules': ['Codebase rules', 'Regras do código', /\b(lint\w*|codebase|code rules|regras do c[oó]digo)\b|\bin (the )?code\b|\bno c[oó]digo\b/],
        'measure-figma-code-parity': ['Figma–code parity', 'Paridade Figma–código', /\b(parity|paridade|differences?|diferen\w*|drift|figma[- ](vs |and |e |x )?code|figma[- ]c[oó]digo)\b/],
        'test-accessibility': ['Accessibility', 'Acessibilidade', /\b(accessib\w*|acessib\w*|a11y|wcag)\b/],
        'write-component-specs': ['Component specs', 'Specs dos componentes', /\b(specs?|contracts?|contratos?|code connect|storybook|exports?)\b/],
        'maintain-usage-guidelines': ['Usage guidelines', 'Orientações de uso', /\b(guidelines?|orienta\w*|guidance|usage pages?)\b/],
        'follow-your-teams-activity': ['Design decisions', 'Decisões de design', /\b(decisions?|decis\w*)\b/],
        'publish-a-living-control-center': ['Control center', 'Centro de controlo', /\b(control cent\w*|centro de controlo)\b/],
        'track-adoption-across-your-products': ['Adoption', 'Adoção', /\b(adoption|ado[cç][aã]o)\b/],
        'try-components-in-a-playground': ['Playground', 'Playground', /\bplayground\b/],
        'prototype-with-your-real-components': ['Prototypes', 'Protótipos', /\b(prototypes?|prot[oó]tipos?|edits?|edi[cç]\w*)\b/],
        'build-from-your-documentation': ['Build from your docs', 'Construir a partir da documentação', /\bbuild from (your |the )?doc\w*\b/] };
      var CF = null, ZERO = {};
      if ((D.checkFires || []).length) {
        var G = {}; D.checkFires.forEach(function (x) { var g = G[x.feature] = G[x.feature] || { L: [], at: '' }; if (x.n > 0) g.L.push({ t: x.says, n: x.n }); else (ZERO[x.feature] = ZERO[x.feature] || []).push(x.says); if (x.at && x.at > g.at) g.at = x.at; });
        CF = Object.keys(G).map(function (k) { var nm = FN[k] || [k, k, /$^/]; return { id: k, re: nm[2], en: nm[0], pt: nm[1], L: G[k].L.sort(byN), at: G[k].at, unit: ['times', 'vezes'] }; });
      }
      var F = CF ? CF : [
        { id: 'parity', re: /\b(parity|paridade|differences?|diferen\w*|drift|figma[- ](vs |and |e |x )?code|figma[- ]c[oó]digo)\b/, en: 'Figma–code parity', pt: 'Paridade Figma–código', L: PAR, unit: ['differences', 'diferenças'] },
        { id: 'a11y', re: /\b(accessib\w*|acessib\w*|a11y|wcag)\b/, en: 'Accessibility', pt: 'Acessibilidade', L: A11, unit: ['issues', 'problemas'] },
        { id: 'lint', re: /\b(lint\w*|codebase|code rules|regras do c[oó]digo)\b|\bin (the )?code\b|\bno c[oó]digo\b/, en: 'Codebase rules', pt: 'Regras do código', L: LINT },
        { id: 'figma', re: /\b(figma library|library rules|figma rules|biblioteca|regras do figma)\b|\bin figma\b|\bno figma\b/, en: 'Figma library rules', pt: 'Regras da biblioteca Figma', L: FIG },
        { id: 'none', re: /\b(specs?|contracts?|contratos?|guidelines?|orienta\w*|decisions?|decis\w*|control cent\w*|playground)\b/ }
      ];
      var one = F.filter(function (f) { return f.re.test(lq); })[0];
      var cnt = function (f, x) { return x.n + (x.of ? T(' of ', ' de ') + x.of + ' (' + Math.round(x.n / x.of * 100) + '%)' : ' ' + T(f.unit[0], f.unit[1])); };
      var fmt = function (f, x) { return esc(x.t).replace(/\.$/, '') + ': ' + x.n + (x.of ? T(' of ', ' de ') + x.of + ' (' + Math.round(x.n / x.of * 100) + '%)' : ' ' + T(f.unit[0], f.unit[1])); };
      var when = function (iso) { return iso ? whenOf(iso) : ''; };
      var a11yAt = ''; (D.components || []).forEach(function (k) { var t = ((k.a11y || {}).checked || {}).at; if (t && t > a11yAt) a11yAt = t; });
      var AT = { parity: (D.differences || {}).at, a11y: a11yAt, lint: D.builtAt, figma: D.builtAt }; if (CF) CF.forEach(function (f) { AT[f.id] = f.at; });
      var footFor = function (ids) { var ds = ids.map(function (id) { return when(AT[id]); }).filter(Boolean); if (ds.length > 1 && ds.every(function (x) { return x === ds[0]; })) ids = [ids.filter(function (id) { return AT[id]; })[0]];
        var parts = ids.filter(function (id) { return AT[id]; }).map(function (id) { var f = F.filter(function (x) { return x.id === id; })[0]; return (ids.length > 1 ? T(f.en, f.pt) + ' ' : '') + when(AT[id]); });
        return '<p class="cc-ask-when">' + (T('Latest check', 'Última verificação') + (parts.length ? ': ' + parts.join(', ') : '') + (CF ? '.' : T('. Earlier runs aren’t kept.', '. As anteriores não ficam guardadas.'))) + '</p>'; };
      var other = T('Specs, guidelines, decisions, control center and playground checks aren’t counted per check in this data yet.', 'As verificações das specs, orientações, decisões, control center e playground ainda não são contadas por verificação nestes dados.');
      if (CF) other = '';
      // Checks that ran and never found anything, per feature
      if (CF && /\bnever\b|\bleast\b/.test(lq)) {
        var zf = Object.keys(ZERO).filter(function (k) { return !one || k === one.id; });
        var zn = zf.reduce(function (a, k) { return a + ZERO[k].length; }, 0);
        if (!zn) return lead(T('Every check found something in its last run.', 'Todas as verificações encontraram algo na última corrida.'));
        return lead(T(zn + ' checks ran and found nothing in their last run.', zn + ' verificações correram e não encontraram nada na última corrida.')) +
          chartUl(zf.map(function (k) { var f = CF.filter(function (x) { return x.id === k; })[0]; return { h: '<strong>' + T(f.en, f.pt) + '</strong>', n: ZERO[k].length }; }).sort(byN)) + footFor(zf);
      }
      if (one && one.id === 'none') return lead(T('That feature’s checks aren’t counted per check in this data yet.', 'As verificações dessa funcionalidade ainda não são contadas por verificação nestes dados.')) + (other ? key(other) : '');
      if (one) { if (!one.L.length && CF && !one.at) return lead(T(one.en + ' hasn’t run on this system yet.', one.pt + ' ainda não correu neste sistema.'));
        if (!one.L.length) return lead(T('Nothing in ' + one.en + ' fails in the latest check.', 'Nada falha em ' + one.pt + ' na última verificação.'));
        var foot = footFor([one.id]);
        var top0 = esc(one.L[0].t).replace(/\.$/, '');
        return lead(T('In ' + one.en + ', ' + top0 + ' fires most: ' + cnt(one, one.L[0]) + '.', 'Em ' + one.pt + ', ' + top0 + ' é o que mais dispara: ' + cnt(one, one.L[0]) + '.')) + (one.L.length > 1 ? chartUl(one.L.slice(0, askedCount(lq) > 1 ? askedCount(lq) : 6).map(function (x) { return { h: esc(x.t).replace(/\.$/, ''), n: x.n, c: x.of ? x.n + T(' of ', ' de ') + x.of : x.n }; })) : '') + foot; }
      var have = F.filter(function (f) { return f.L && f.L.length; });
      if (!have.length) return lead(T('Nothing fails in the latest check.', 'Nada falha na última verificação.'));
      // "The top five checks that fire the most": those five, across every feature, most first (the owner's, 15 December 2026).
      var nK = askedCount(lq);
      if (nK > 1) {
        var pool = []; have.forEach(function (f) { f.L.forEach(function (x) { pool.push({ f: f, x: x }); }); }); pool.sort(function (a, b) { return b.x.n - a.x.n; });
        var shownK = pool.slice(0, nK);
        return lead(T('The ' + shownK.length + ' checks that fire most on ' + esc(SYS) + ':', 'As ' + shownK.length + ' verificações que mais disparam em ' + esc(SYS) + ':')) +
          chartUl(shownK.map(function (p) { return { h: '<strong>' + T(p.f.en, p.f.pt) + '</strong> · ' + esc(p.x.t).replace(/\.$/, ''), n: p.x.n, c: p.x.of ? p.x.n + T(' of ', ' de ') + p.x.of : p.x.n }; })) +
          (shownK.length < nK ? key(T('Only ' + pool.length + ' checks found something in their latest run.', 'Só ' + pool.length + ' verificações encontraram algo na última corrida.')) : '') +
          (other ? key(other) : '') + footFor(have.map(function (f) { return f.id; }));
      }
      return lead(T('The checks that fire most on ' + esc(SYS) + ', by feature. Each bar is that check’s share of its feature’s findings.', 'As verificações que mais disparam em ' + esc(SYS) + ', por funcionalidade. Cada barra é a parte dessa verificação nos resultados da sua funcionalidade.')) +
        chartUl(have.map(function (f) { var all = f.L.reduce(function (a, x) { return a + x.n; }, 0) || 1, x = f.L[0], pc = Math.round(x.n / all * 100);
          return { h: '<strong>' + T(f.en, f.pt) + '</strong> · ' + esc(x.t).replace(/\.$/, ''), n: x.n, max: all, c: (x.of ? x.n + T(' of ', ' de ') + x.of : x.n) + ' · ' + pc + '%' }; })) + (other ? key(other) : '') + footFor(have.map(function (f) { return f.id; }));
    }
    // A construction rule: which components (or tokens, brands, props) still break it, and how many follow it.
    // "any tokens off the 4px grid", "which comps still have a hardcoded shadow", "how many boolean props start with show"
    var rules = ((D.construction || {}).rules || []);
    if (rules.length && /\bstill (have|has|missing|uses?|using|without|with no|sets?|re-?sets?)\b|\bhard-?coded\b|\binstead of (a |the )?tokens?\b|\boff the \d+ ?px grid\b|\boff (the )?grid\b|\b(start|starts|begin|begins) with\b|\bnot in camel ?case\b|\bre-?sets?\b|\bare (people|we|they|teams) actually\b|\bmissing a\b|\bhow many\b.*\b(start|begin|follow|break)\w*\b/.test(lq) && !/\bhow (do|can|should) (i|we)\b|\bengine\b|\bdecid/.test(lq)) {
      var GEN = /^(component|components|comps|figma|every|have|still|things?|they|its|code|token|tokens|name|names|uses?|one|own|sets?|which|any|missing|actually|people|instead)$/;
      var SYNR = { start: ['begins', 'begin'], starts: ['begins', 'begin'], hardcoded: ['token'], 'hard-coded': ['token'], camelcase: ['camelcase', 'case'], inherits: ['inherit', 'extends'], inherit: ['inherit', 'extends'], 're-sets': ['sets'], resets: ['sets'], label: ['label', 'named'], labels: ['label', 'named'] };
      var asksFig = /\bfigma\b/.test(lq), asksCode = /\b(code|vue|react|css|box-shadow)\b/.test(lq) || (/\bprops?\b/.test(lq) && !asksFig);
      var rb = null; rules.forEach(function (r) { if (r.of == null) return;
        var b = bag(r.says + ' ' + String(r.id).replace(/-/g, ' ')), d = 0, g = 0;
        words.forEach(function (w) { var alts = (SYNR[w] || []).concat([w, sing(w)]); if (alts.some(function (a) { return b[a]; })) { if (GEN.test(w) || w.length < 4) g++; else d++; } });
        if (!d) return; var code0 = /^code-/.test(r.id), m = d * 3 + g + (asksCode && code0 ? 2 : 0) + (asksFig && !code0 ? 1 : 0) - (asksCode && !code0 && !asksFig ? 1 : 0);
        if (!rb || m > rb.m || (m === rb.m && r.of > rb.r.of)) rb = { r: r, m: m, d: d }; });
      if (rb && (rb.d >= 2 || rb.m >= 5)) { var r = rb.r, fx = r.toFix || [];
        var who = []; fx.forEach(function (t) { var k = t.component || t.where || ''; if (k && who.indexOf(k) < 0) who.push(k); });
        var mineR = c ? fx.filter(function (t) { return t.component === c.name; }) : []; if (mineR.length) return lead(code(c.name) + ': ' + esc(mineR.map(function (t) { return t.value; }).join(', ')) + '.') + key('“' + esc(r.says) + '”: ' + T(r.follows + ' of ' + r.of + ' follow it.', r.follows + ' de ' + r.of + ' seguem-na.'));
        var vals = fx.filter(function (t) { return t.value && t.value.length < 40; }).map(function (t) { return (t.component ? t.component + ': ' : '') + t.value; });
        var miss = /\b(no|without|missing|lack\w*|off|hardcoded|hard-coded|instead|still|not)\b/.test(lq) || /\bwhich|any\b/.test(lq);
        var head = miss && who.length ? T(who.length === 1 ? code(who[0]) + ' still breaks this rule.' : who.length + ' still break this rule.', who.length === 1 ? code(who[0]) + ' ainda não segue esta regra.' : who.length + ' ainda não seguem esta regra.')
          : T(r.follows + ' of ' + r.of + ' follow it.', r.follows + ' de ' + r.of + ' seguem-na.');
        return lead(head) + key('“' + esc(r.says) + '”: ' + T(r.follows + ' of ' + r.of + ' follow it.', r.follows + ' de ' + r.of + ' seguem-na.')) +
          (who.length > 1 ? '<div class="cc-ask-pills cc-ask-key">' + who.map(function (n) { return /^[a-z][A-Za-z0-9\/]+$/.test(n) ? pillLink(n) : '<span class="cc-ask-fact">' + esc(n) + '</span>'; }).join(' ') + '</div>' : '') +
          (vals.length && vals.length <= 12 ? key(vals.map(esc).join(' · ')) : (fx[0] && fx[0].value && who.length <= 1 ? key(esc(fx[0].value)) : '')); }
    }
    // Interface text: the tokens of a collection that holds the interface's words (its locale, copy or strings), found by their path
    var lang = (D.allVars || []).filter(function (v) { return /^(lang|locale|i18n|copy|content|strings?\b|texts?\b)/i.test(String(v.collection || '')); });
    if (lang.length && (/\b(text|label|wording|string|copy text|button text)\b/.test(lq) || (/\bmessage\b/.test(lq) && /\b(official|standard|exact|says?|reads?|wording)\b/.test(lq))) && !/\btext (styles?|tokens?)\b|\bhow many\b|\bfont\b|\bcolou?r\b|\bwhat do i use\b|\bwhich component\b|\bcomponent\b|\brender\w*\b|\b(colou?r|size|style|contrast|font)\b/.test(lq)) {
      var SYN = { __proto__: null, back: ['previous', 'back'], previous: ['previous', 'back'], prior: ['previous'], next: ['next', 'continue'], forward: ['next'], saving: ['save'], saved: ['save'], save: ['save'], success: ['success'], successful: ['success'], error: ['error'], cancel: ['cancel'], close: ['close'], confirm: ['confirm'], delete: ['delete'], retry: ['retry'], step: [] };
      var lb = null; lang.forEach(function (v) { var b = bag(v.figma), m = 0; words.forEach(function (w) { var alts = SYN[w] || [w, sing(w)]; if (alts.some(function (a) { return b[a]; })) m++; }); if (m && (!lb || m > lb.m || (m === lb.m && v.figma.length < lb.v.figma.length))) lb = { v: v, m: m }; });
      if (lb) return lead(T('It says “' + esc((lb.v.values || [])[0]) + '”.', 'Diz “' + esc((lb.v.values || [])[0]) + '”.')) + key(T('From the token ' + code(lb.v.figma) + (lb.v.modes ? ', in ' + esc(lb.v.modes.join(', ')) : '') + '.', 'Do token ' + code(lb.v.figma) + (lb.v.modes ? ', em ' + esc(lb.v.modes.join(', ')) : '') + '.'));
    }
    // A decision on a topic: "did we agree on a rule for…", "what did we decide about filter tabs"
    if ((D.decisions || []).length && /\b(did|have|has) (we|the team|they) (agree|decide|settle)\w*|\bwhat did (we|the team|they) (decide|agree)\w*|\bwe (agreed|decided)\b|\b(agree|agreed|decide|decided) (on|about)\b|\bdecision (on|about)\b|\b(can i|can we|may i|is it ok to|am i allowed to) (put|add|use|place|show)\b/.test(lq) && !/\bengine\b|\bhow (do|can|should) (i|we)\b/.test(lq)) {
      var cw = c ? bag(c.name) : {}, tw = words.filter(function (w) { return !/^(decid\w*|agree\w*|rule|rules|decision|decisions|team)$/.test(w) && !cw[w]; });
      var db = null; D.decisions.forEach(function (d) {
        if (c && d.page && bag(d.page)[Object.keys(cw)[0]] !== 1 && String(d.page).replace(/\s/g, '').toLowerCase() !== c.name.toLowerCase()) return;
        var b = bag([d.title, d.rule, d.proposed, d.what].join(' ')), bt = bag(d.title), m = tw.filter(function (w) { return b[w] || b[sing(w)]; }).length + tw.filter(function (w) { return bt[w] || bt[sing(w)]; }).length;
        if (m && (!db || m > db.m)) db = { d: d, m: m }; });
      if (db && (db.m >= (/\b(can i|can we|may i|is it ok|allowed)\b/.test(lq) ? 4 : 2) || (c && db.m >= 1 && !/\b(can i|can we|may i)\b/.test(lq)))) { var d = db.d;
        return lead(esc(String(d.title || d.what).replace(/`/g, ''))) + key(esc(String(d.rule || d.what || '').replace(/`/g, '')) + (d.proposed ? T(' Instead: ', ' Em vez disso: ') + esc(String(d.proposed).replace(/`/g, '')) + '.' : '')) + key(T('Decided ' + (d.at ? 'on ' + String(d.at).slice(0, 10) + ' ' : '') + (d.by ? 'by ' + esc(d.by) : '') + '.', 'Decidido ' + (d.at ? 'a ' + String(d.at).slice(0, 10) + ' ' : '') + (d.by ? 'por ' + esc(d.by) : '') + '.')); }
    }
    var CCH = D.contractChanges || [];
    // The latest contract change: what came in with it
    if (CCH.length && !c && /\b(most recent|latest|last|newest) (contract )?(change|update)\b/.test(lq) && !/\bwho\b/.test(lq)) {
      var last = CCH.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); })[0], chs = last.changes || [];
      var ad = chs.filter(function (x) { return x.change === 'added'; }).map(function (x) { return x.name; }), ch = chs.filter(function (x) { return x.change !== 'added'; }).map(function (x) { return x.name; });
      return lead(T('The latest contract change, on ' + dayKeyOf(last.at) + (last.by ? ' by ' + esc(last.by) : '') + ', ', 'A última alteração ao contrato, a ' + dayKeyOf(last.at) + (last.by ? ' por ' + esc(last.by) : '') + ', ') + (ad.length ? T('added ', 'acrescentou ') + ad.map(code).join(', ') : T('changed ', 'mudou ') + ch.length + T(' components', ' componentes')) + '.') + (ad.length && ch.length ? key(T('It also changed ', 'Também mudou ') + ch.map(code).join(', ') + '.') : '');
    }
    // How many tokens change with a mode: the size of that mode's collection
    var permode = lq.match(/\b(?:per|by|with|across|for each|each) (breakpoint|theme|mode|lang\w*|locale|brand|motion)s?\b/);
    if (permode && /\b(how many|number of|count)\b/.test(lq)) {
      var cl = permode[1], inC = (D.allVars || []).filter(function (v) { return String(v.collection || '').toLowerCase() === cl; });
      if (inC.length) return lead(T(inC.length + ' tokens change per ' + cl + ': the ' + esc(inC[0].collection) + ' collection.', inC.length + ' tokens mudam por ' + cl + ': a coleção ' + esc(inC[0].collection) + '.'));
    }
    // A product's copy of the library: files the same, changed and missing
    var prodC = (D.productList || []).filter(function (p) { return p.copy && new RegExp('\\b' + String(p.name).split(/\s+/).slice(0, 2).join(' ').toLowerCase() + '\\b').test(lq); })[0];
    if (prodC && /\b(copy|files?|missing|changed|same)\b/.test(lq)) { var cp = prodC.copy;
      return lead(T(esc(prodC.name) + '’s copy is missing ' + cp.missing + ' of the system’s files.', 'A cópia de ' + esc(prodC.name) + ' não tem ' + cp.missing + ' dos ficheiros do sistema.')) + key(T(cp.same + ' are the same, ' + cp.changed + ' are changed, and ' + cp.extra + ' are its own.', cp.same + ' são iguais, ' + cp.changed + ' foram alterados e ' + cp.extra + ' são seus.')); }
    // A contract change for a name the question gives, even one that is not a component
    if (CCH.length && /\b(gone|removed?|renamed?|changed|dropped|missing|break\w*)\b/.test(lq)) {
      var names = {}; CCH.forEach(function (e) { (e.changes || []).forEach(function (x) { names[x.name] = 1; }); });
      var nm0 = Object.keys(names).filter(function (n) { return new RegExp('\\b' + n.toLowerCase() + '\\b').test(lq); }).sort(function (a, b) { return b.length - a.length; })[0];
      if (nm0) { var its = []; CCH.forEach(function (e) { (e.changes || []).forEach(function (x) { if (x.name === nm0) (x.items || []).forEach(function (it) { its.push({ at: e.at, it: it }); }); }); });
        var rel = its.filter(function (o) { return /prop/.test(o.it.what) && (o.it.change !== 'added' || its.some(function (p) { return p.it.change === 'removed' && p.at === o.at; })); }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
        var brk0 = rel.filter(function (o) { return o.it.breaking; }); if (brk0.length) rel = brk0.concat(rel.filter(function (o) { return !o.it.breaking && dayKeyOf(o.at) === dayKeyOf(brk0[0].at); }));
        if (rel.length) { var d0 = dayKeyOf(rel[0].at), same0 = rel.filter(function (o) { return dayKeyOf(o.at) === d0; });
          return lead(T('On ' + d0 + ', ' + code(nm0) + '’s props changed.', 'A ' + d0 + ', as props de ' + code(nm0) + ' mudaram.')) + '<ul class="cc-ask-key">' + same0.map(function (o) { return '<li>' + code(o.it.what.replace(/^(code )?prop /, '')) + ': ' + esc(o.it.change) + (o.it.detail ? ' (' + esc(o.it.detail) + ')' : '') + (o.it.breaking ? T(', breaking', ', parte') : '') + '</li>'; }).join('') + '</ul>'; } }
    }
    if (/\bwhy\b/.test(lq) && /\b(reason|written( down)?|recorded)\b/.test(lq) && !/\bengine\b/.test(lq)) return lead(T('No reason for that is recorded in the decisions.', 'Não há nenhum motivo registado nas decisões.')) + key(T('Your team can add one: answer it in the control center, or tell your agent the reason.', 'A tua equipa pode acrescentar um: responde no centro de controlo, ou diz o motivo ao teu agente.'));
    // A component Figma has and the code doesn't, named in the question even when it isn't on the list
    var cmp = lq.replace(/[^a-z0-9]/g, '');
    if (!c && /\bbuilt in (the )?code\b|\bin (the )?code yet\b|\bfigma only\b|\bonly in figma\b|\bcoded yet\b|\bin code or\b/.test(lq)) {
      var wt = (((D.notAgreed || {}).waiting) || []).map(function (s) { return String(s).replace(/\s*\(.*$/, ''); }).filter(function (n) { return n.length > 4 && cmp.indexOf(n.toLowerCase().replace(/[^a-z0-9]/g, '')) >= 0; }).sort(function (a, b) { return b.length - a.length; })[0];
      if (wt) return lead(T('No: ' + code(wt) + ' isn’t built in the code yet. It is in Figma only.', 'Não: ' + code(wt) + ' ainda não está construído no código. Só existe no Figma.'));
    }
    // What the engine can do: its feature lines, ready or coming soon
    if (/\b(can|could|will|does) (the )?engine\b/.test(lq)) {
      var wf = writtenAnswer(q, 0.8); if (wf) return wf;
      var HP = (window.CC_ENGINE_HELP || {}).parts || [], pf = function (w) { return w.length >= 5 ? w.slice(0, 5) : w; }, qw = words.filter(function (w) { return w.length >= 4 && !/^(engine|does|could|will|every|thing|things|with|that|this|have|make|from|into|there|what)$/.test(w); }).map(pf), fbest = null;
      HP.forEach(function (p) { (p.bullets || []).forEach(function (bl) { var bw = {}; String(bl).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(function (w) { bw[pf(w)] = 1; }); var m = qw.filter(function (w) { return bw[w]; }).length; if (!fbest || m > fbest.m) fbest = { m: m, t: String(bl), p: p }; }); });
      if (fbest && fbest.m >= 3 && fbest.m >= qw.length * 0.5 && !/^\W*(it |the engine )?(changes? no\b|never\b|no\b|nothing\b|does ?n.t\b|doesn.t\b|cannot\b|can.t\b|won.t\b)/i.test(fbest.t)) { var soon = /coming soon/i.test(fbest.t), tx0 = fbest.t.replace(/\s*\*?\(Coming soon\)\*?\s*/i, '').replace(/\*\*/g, '');
        return lead(soon ? T('Not yet: it’s coming soon.', 'Ainda não: chega em breve.') : T('Yes.', 'Sim.')) + key(inline(tx0)) + '<div class="cc-ask-from"><a href="' + esc((window.CC_ENGINE_HELP || {}).url + '#' + (fbest.p.anchor || '')) + '" target="_blank" rel="noopener">' + T('Read more in the docs', 'Ler mais na documentação') + '</a></div>'; }
    }
    // Choosing between two: a guidance line that weighs them
    if (/\b(use|pick|choose|go with)\b[^?]*\bor\b/.test(lq)) {
      var cw = words.filter(function (w) { return w.length >= 3 && !/^(use|should|which|pick|choose|better|the|and|for|our|one|with)$/.test(w); }), gbest = null;
      (D.components || []).forEach(function (k) { guideLines(k).forEach(function (t) { var b = bag(t), m = cw.filter(function (w) { return b[w] || b[sing(w)]; }).length; if (/\bor\b/.test(t) || /\band\b/.test(t)) m += 0.5; if (!gbest || m > gbest.m) gbest = { m: m, t: t, k: k }; }); });
      if (gbest && gbest.m >= 3.5) { var nmz = (D.components || []).map(function (k) { return k.name; }).filter(function (n) { return n.length > 4 && new RegExp('\\b' + n + '\\b').test(gbest.t); });
        var pickN = nmz.length === 1 ? nmz[0] : null;
        return lead(pickN ? T('Use ' + code(pickN) + '.', 'Usa ' + code(pickN) + '.') : esc(gbest.t)) + (pickN ? key(esc(gbest.t)) : '') + key(T('From ' + code(gbest.k.name) + '’s guidance.', 'Das orientações de ' + code(gbest.k.name) + '.')); }
    }
    if (!c) return '';
    // Built in the code yet, or Figma only
    if (/\bbuilt in (the )?code\b|\bin (the )?code yet\b|\bfigma only\b|\bonly in figma\b|\bcoded yet\b|\bin code or\b/.test(lq))
      return c.api ? lead(T('Yes: ' + code(c.name) + ' is built in the code.', 'Sim: ' + code(c.name) + ' está construído no código.')) + (c.api.file ? key(code(c.api.file)) : '') : lead(T('No: ' + code(c.name) + ' isn’t built in the code yet. It is in Figma only.', 'Não: ' + code(c.name) + ' ainda não está construído no código. Só existe no Figma.'));
    var api0 = c.api || {};
    // Slots
    if (/\bslots?\b/.test(lq)) { var sl = api0.slots || [];
      return sl.length ? lead(T(code(c.name) + ' has ' + sl.length + ' slot' + (sl.length === 1 ? '' : 's') + ': ', code(c.name) + ' tem ' + sl.length + ' slot' + (sl.length === 1 ? '' : 's') + ': ') + sl.map(function (x) { return code(x.name || x); }).join(', ') + '.') : lead(T(code(c.name) + ' has no slots.', code(c.name) + ' não tem slots.')); }
    // A cap: more than the prop called max or limit allows
    var capP = (api0.props || []).filter(function (p) { return /^(max|maximum|limit|maxCount|maxValue)$/i.test(p.name) && p.default != null; })[0];
    if (capP && (/\b\d{2,}\b/.test(lq) || /\b(too many|more than|cap|caps|limit|maximum|max)\b/.test(lq))) return lead(T(code(c.name) + ' caps at ' + esc(capP.default) + ': a higher number shows as ' + esc(capP.default) + '+.', code(c.name) + ' vai até ' + esc(capP.default) + ': um número maior aparece como ' + esc(capP.default) + '+.')) + key(T('Change it with the ' + code(capP.name) + ' prop.', 'Muda-o com a prop ' + code(capP.name) + '.'));
    // "Do we have one": the component the question describes by name
    if (/\b(do we have|is there|have we got|got one)\b/.test(lq) && !/\b(prop|props|token|tokens|slot|slots|state|states|variant|variants|size|sizes|option|options|issue|issues|decision|rule|icons?|flags?|colou?rs?|fonts?|illustrations?|logos?)\b/.test(lq) && !/\b\d{2,}\b/.test(lq)) { var rk0 = rankComponents(phrases(q))[0], dc = (rk0 && rk0.d && compByName(rk0.d.name)) || c; if ((dc.intentLayer || {}).purpose) return lead(T('Yes: ', 'Sim: ') + code(dc.name) + '.') + key(esc(dc.intentLayer.purpose)); }
    var props = ((c.api || {}).props || []);
    // A prop's default value
    if (/\bdefault\w*\b|\bfalls? back\b|\bnot passed\b|\bno \w+ passed\b|\bwithout passing\b/.test(lq) && props.length) {
      var ctlD = {}; (c.controls || []).forEach(function (k) { if (k.prop && k.default != null && k.default !== '') ctlD[k.prop] = k.default; });
      props = props.map(function (p) { return p.default == null && ctlD[p.name] != null ? Object.assign({}, p, { default: ctlD[p.name] }) : p; });
      var pb = null; props.forEach(function (p) { if (p.default == null) return; var b = bag(p.name), m = words.filter(function (w) { return b[w] || b[sing(w)]; }).length + (words.indexOf(p.name.toLowerCase()) >= 0 ? 2 : 0) + (new RegExp('\\b(no|without|not passing|missing) ' + p.name.toLowerCase() + '\\b').test(lq) ? 1 : 0); if (m && (!pb || m > pb.m)) pb = { p: p, m: m }; });
      if (pb && (pb.p.values || []).length > 1 && /\b(values|options|choices|sizes|which are)\b/.test(lq)) return lead(T(code(c.name) + ' takes ', code(c.name) + ' aceita ') + pb.p.values.map(function (x) { return code(x); }).join(', ') + T(' with ', ' com ') + code(pb.p.name) + ', ' + code(pb.p.default) + T(' by default.', ' por omissão.'));
      if (pb) return lead(code(pb.p.name) + T(' defaults to ', ' tem por omissão ') + '<span class="cc-ask-fact">' + esc(pb.p.default) + '</span>' + T(' on ', ' em ') + code(c.name) + '.');
    }
    // What changed in the contract: a removed or breaking prop
    if (/\b(remov\w*|break\w*|throw\w*|gone|missing|dropped|renamed)\b/.test(lq) && (D.contractChanges || []).length) {
      var gone = []; D.contractChanges.forEach(function (e) { (e.changes || []).forEach(function (ch) { if (ch.name !== c.name) return; (ch.items || []).forEach(function (it) { if (it.change === 'removed' || it.breaking) gone.push({ at: e.at, by: e.by, it: it }); }); }); });
      var brk = gone.filter(function (g) { return g.it.breaking; }); if (brk.length) gone = brk;
      if (gone.length) { gone.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }); var day0 = dayKeyOf(gone[0].at), same = gone.filter(function (g) { return dayKeyOf(g.at) === day0; });
        return lead(T('Yes: on ' + day0 + ', ' + code(c.name) + ' lost ' + same.map(function (g) { return code(g.it.what.replace(/^(code )?prop /, '')); }).join(' and ') + '.', 'Sim: a ' + day0 + ', ' + code(c.name) + ' perdeu ' + same.map(function (g) { return code(g.it.what.replace(/^(code )?prop /, '')); }).join(' e ') + '.')) +
          key(T((same.length === 1 ? 'It is a breaking change' : 'These are breaking changes') + (gone[0].by ? ', made by ' + esc(gone[0].by) : '') + '. Use the props that replaced them.', (same.length === 1 ? 'É uma alteração que parte' : 'São alterações que partem') + (gone[0].by ? ', feitas por ' + esc(gone[0].by) : '') + '. Usa as props que as substituíram.')); }
    }
    // Its own findings: a difference or an accessibility issue that answers the question's words. A question that is not
    // about something wrong has to share most of its words with it: "used" and "once" alone are in any sentence.
    var ABOUTWRONG = /\b(issues?|problems?|wrong|fail\w*|fix\w*|contrast|accessib\w*|a11y|wcag|focus|keyboard|screen readers?|differ\w*|mismatch\w*|broken|errors? in|faded|readab\w*|announc\w*|see|read)\b/;
    var cwn = bag(c.name), fw = words.filter(function (w) { return !cwn[w] && !/^(component|components|figma|code|issue|issues|problem|show|shows)$/.test(w); });
    if (fw.length >= 1 && !/\bhow (thick|tall|wide|big|high|far|much space)\b|\bwhat (size|width|height|radius|gap)\b/.test(lq)) {
      var cand = [];
      (c.differences || []).forEach(function (x) { cand.push({ t: String(x.plain || x.what || '').replace(/\s*\([^)]*\.(vue|tsx?|jsx?|css):\d+\)\s*$/, ''), k: 'diff' }); });
      guideLines(c).forEach(function (t) { cand.push({ t: t, k: 'guide' }); });
      (D.components || []).filter(function (k) { return k !== c && k.name.length >= 4 && c.name.indexOf(k.name) === 0; }).forEach(function (k) { ((((k.a11y || {}).checked || {}).issues) || []).forEach(function (x) { cand.push({ t: [x.title, (x.details || []).join(' '), x.wcag, (x.items || []).map(function (i) { return (i.what || '') + ' ' + (i.more || ''); }).join(' ')].join(' '), k: 'a11y', x: x }); }); });
      ((((c.a11y || {}).checked || {}).issues) || []).forEach(function (x) { cand.push({ t: [x.title, (x.details || []).join(' '), x.wcag, (x.items || []).map(function (i) { return i.what + ' ' + (i.mode || ''); }).join(' ')].join(' · '), k: 'a11y', x: x }); });
      var fb = null; cand.forEach(function (x) { var b = bag(x.t), m = fw.filter(function (w) { return b[w] || b[sing(w)] || (w === 'faded' && b.contrast) || (w === 'contrast' && b.see); }).length; if (x.x && /contrast/.test(x.x.kind || '') && /\b(contrast|faded|hard to see|readab\w*|see)\b/.test(lq)) m += 2; if (x.x && /^(keyboard|focus|contrast|iconcontrast|label|name|alt|status|target)$/.test(x.x.kind || '') && new RegExp('\\b' + x.x.kind.replace(/^icon/, '')).test(lq)) m += 2; if (x.k === 'guide') { if (m < 3) return; m += 0.5; } if (x.k !== 'guide' && !ABOUTWRONG.test(lq) && fw.filter(function (w) { return b[w] || b[sing(w)]; }).length * 2 < fw.length) return; if (m >= 2 && (!fb || m > fb.m)) fb = { x: x, m: m }; });
      if (fb) { var X = fb.x;
        if (X.k === 'a11y') return lead(T('Yes: ', 'Sim: ') + esc(String(X.x.title || '').replace(/\.$/, '')) + ', ' + esc((X.x.details || []).join(', ')) + '.') + key(esc(X.x.wcag || '') + (X.x.fix ? '. ' + esc(X.x.fix) : ''));
        var tx = X.t.replace(new RegExp('^' + c.name + ':\\s*', 'i'), '');
        return lead(esc(tx.split(/(?<=\.)\s/)[0])) + key(esc(tx.split(/(?<=\.)\s/).slice(1).join(' '))); }
    }
    return '';
  }
  function countAnswer(lq) {
    var asksCount = /\bhow many\b|\bnumber of\b|\bcount of\b/.test(lq), asksList = /^(list|show me|which are|what are)\b/.test(lq) && /\b(tokens?|variables?|primitives?|brands?|themes?|breakpoints?|collections?|modes?)\b/.test(lq);
    if (!asksCount && !asksList) return '';
    if (/\b(burn\w*|spen[dt]|cost|edits?|ai|llm|prompts?|model)\b/.test(lq) && /\btokens?\b/.test(lq)) return '';   // AI tokens, not design tokens
    if (/\b(checks?|gates?|rules?|tests?|criteria|times|people|users|hours|days|steps)\b|\b(most|least|more|fewer|each|per)\b|\bwhich component|\bshould i use\b|\bwhat do i use\b/.test(lq)) return '';
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, title = esc(SYS);
    var code = function (n) { return '<code>' + esc(n) + '</code>'; };
    var vars = D.allVars || [], words = lq.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/);
    var sing = function (w) { return w.replace(/ies$/, 'y').replace(/(ses|xes)$/, function (m) { return m.slice(0, -2); }).replace(/s$/, ''); };
    var TYPE = { colour: 'colour', color: 'colour', border: 'border', radius: 'radius', radii: 'radius', corner: 'radius', shadow: 'shadow', elevation: 'shadow', spacing: 'spacing', space: 'spacing', gap: 'spacing', typography: 'typography', font: 'typography', motion: 'motion', animation: 'motion', size: 'size', boolean: 'boolean', number: 'number' };
    var segs = {}; vars.forEach(function (v) { segs[String(v.figma).split('/')[0].toLowerCase()] = String(v.figma).split('/')[0]; });
    var colls = {}; vars.forEach(function (v) { if (v.collection) colls[v.collection.toLowerCase()] = v.collection; });
    var type = null, seg = null, coll = null;
    words.forEach(function (w0) { var w = sing(w0), ty = TYPE[w0] || TYPE[w]; if (!type && ty) type = ty; if (!seg && !ty && (segs[w] || segs[w0])) seg = segs[w] || segs[w0]; if (!coll && colls[w] && /\bcollection|mode\b/.test(lq)) coll = colls[w]; });
    if (/\bprimitive/.test(lq)) seg = segs.primitives || seg;
    var tokenish = type || seg || coll || /\b(tokens?|variables?)\b/.test(lq);
    // The system's own lists, when no token group is named and no component is named: "how many products use X" is
    // a question about X, and answering it with the system's own total said "0 products use Design system" to a
    // question about a component (the owner's, 15 December 2026).
    var namesComp = namesAComponent(lq) || findComponents(phrases(lq)).length > 0;
    if (!seg && !coll && !(type && type !== 'typography') && !namesComp) {
      var L = [
        [/\bcomponents?\b/, function () { return [T(title + ' has ' + shownComponents().length + ' components.', 'O ' + title + ' tem ' + shownComponents().length + ' componentes.')]; }],
        [/\bicons?\b/, function () { return [T(title + ' has ' + (D.icons || []).length + ' icons.', 'O ' + title + ' tem ' + (D.icons || []).length + ' ícones.')]; }],
        [/\btext styles?\b|\btype styles?\b/, function () { var n = ((D.tokens || {}).typography || []).length; return [T(title + ' has ' + n + ' text styles.', 'O ' + title + ' tem ' + n + ' estilos de texto.')]; }],
        [/\bbrands?\b/, function () { var b = Array.isArray(D.brands) ? D.brands : ((D.brands || {}).list || []); return [T(title + ' has ' + b.length + ' brands.', 'O ' + title + ' tem ' + b.length + ' marcas.'), b.map(function (x) { return typeof x === 'string' ? x : String(x.name || x.label || x.key || ''); })]; }],
        [/\bthemes?\b|\bcolou?r modes?\b/, function () { var m = (D.modes || []).filter(function (x) { return /theme/i.test(x.label); })[0]; return m ? [T(title + ' has ' + m.values.length + ' themes.', 'O ' + title + ' tem ' + m.values.length + ' temas.'), m.values.map(function (x) { return x.label; })] : null; }],
        [/\bbreakpoints?\b/, function () { var m = (D.modes || []).filter(function (x) { return /breakpoint/i.test(x.label); })[0]; return m ? [T(title + ' has ' + m.values.length + ' breakpoints.', 'O ' + title + ' tem ' + m.values.length + ' breakpoints.'), m.values.map(function (x) { return x.label; })] : null; }],
        [/\bproducts?\b/, function () { var p = D.productList || []; return [T(p.length + (p.length === 1 ? ' product uses ' : ' products use ') + title + '.', p.length + (p.length === 1 ? ' produto usa ' : ' produtos usam ') + 'o ' + title + '.'), p.map(function (x) { return x.name; })]; }],
        [/\bdecisions?\b/, function () { return [T(title + ' has ' + (D.decisions || []).length + ' decisions recorded.', 'O ' + title + ' tem ' + (D.decisions || []).length + ' decisões registadas.')]; }],
        [/\bcollections?\b/, function () { var k = Object.keys(colls).map(function (x) { return colls[x]; }); return [T('Its tokens are in ' + k.length + ' collections.', 'Os tokens estão em ' + k.length + ' coleções.'), k.map(function (x) { return x + ': ' + vars.filter(function (v) { return v.collection === x; }).length; })]; }],
        [/\bmodes?\b/, function () { var m = D.modes || []; return [T(title + ' has ' + m.length + ' set' + (m.length === 1 ? '' : 's') + ' of modes.', 'O ' + title + ' tem ' + m.length + ' conjunto' + (m.length === 1 ? '' : 's') + ' de modos.'), m.map(function (x) { return x.label + ': ' + x.values.map(function (y) { return y.label; }).join(', '); })]; }]
      ];
      if (!tokenish) for (var i = 0; i < L.length; i++) if (L[i][0].test(lq)) { var r = L[i][1](); if (r) return '<p class="cc-ask-lead">' + r[0] + '</p>' + (r[1] && r[1].length ? '<ul class="cc-ask-key">' + r[1].map(function (x) { return '<li><span class="cc-ask-fact">' + esc(x) + '</span></li>'; }).join('') + '</ul>' : ''); }
      if (!tokenish) return '';
    }
    var unusedQ = /\b(not|never|un) ?used\b|\bunused\b|\bnobody uses\b|\bno one uses\b/.test(lq);
    if (unusedQ && (D.notUsedYet || []).length) {
      var nu = D.notUsedYet.map(String), kw = words.filter(function (w) { return w.length >= 4 && !/^(tokens?|many|nobody|uses?|used|unused|ones?|yet|have|there|what|which|never)$/.test(w); }).map(sing);
      var nuHit = nu.filter(function (t) { var tl = t.toLowerCase(); return kw.every(function (w) { return tl.indexOf(w) >= 0; }); });
      return '<p class="cc-ask-lead">' + T(nuHit.length + ' of the ' + nu.length + ' unused tokens' + (kw.length ? ' are ' + esc(kw.join(' ')) + ' tokens' : '') + '.', nuHit.length + ' dos ' + nu.length + ' tokens por usar' + (kw.length ? ' são de ' + esc(kw.join(' ')) : '') + '.') + '</p>' +
        '<div class="cc-ask-pills">' + nuHit.map(function (t) { return '<code>' + esc(t) + '</code>'; }).join(' ') + '</div>';
    }
    var hit = vars.filter(function (v) { return (!type || v.type === type) && (!seg || String(v.figma).split('/')[0] === seg) && (!coll || v.collection === coll); });
    if (!hit.length) return '';
    var what = (seg ? (seg === 'primitives' ? 'primitive' : seg) + ' ' : '') + (type ? (type === 'colour' ? 'colour' : type) + ' ' : '') + 'tokens' + (coll ? ' in ' + coll : '');
    var SEGPT = { semantic: 'semânticos', primitives: 'primitivos' };
    var whatPT = 'tokens' + (seg ? ' ' + (SEGPT[seg] || seg) : '') + (type ? ' de ' + ({ colour: 'cor', spacing: 'espaçamento', radius: 'raio', border: 'borda', shadow: 'sombra', typography: 'tipografia', motion: 'movimento', size: 'tamanho' }[type] || type) : '') + (coll ? ' na coleção ' + coll : '');
    var lead = '<p class="cc-ask-lead">' + T(title + ' has ' + hit.length + ' ' + what + '.', 'O ' + title + ' tem ' + hit.length + ' ' + whatPT + '.') + '</p>';
    if (hit.length <= 24) return lead + '<div class="cc-ask-pills">' + hit.map(function (v) { return pillLink(v.var || v.figma); }).join('') + '</div>';
    var by = {}; hit.forEach(function (v) { var k = seg ? String(v.figma).split('/')[1] : String(v.figma).split('/')[0]; by[k] = (by[k] || 0) + 1; });
    var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; });
    return lead + '<ul class="cc-ask-key">' + top.map(function (k) { return '<li><span class="cc-ask-fact">' + esc(k) + '</span>: ' + by[k] + '</li>'; }).join('') + '</ul>';
  }
  // Every way to name a component, generated from the data once: its name as words ("radio button"),
  // the words turned round ("main tile" for tileMain), and plurals. Works for any system, nothing written by hand.
  var NAME_INDEX = null;
  function nameIndex() {
    if (NAME_INDEX) return NAME_INDEX;
    NAME_INDEX = [];
    (D.components || []).forEach(function (c) {
      var n = String(c.name); if (/[\/()]/.test(n)) return;
      var w = n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_-]+/).filter(Boolean);
      if (w.length < 2) return;
      var forms = [w.join(' '), w.slice(1).concat(w[0]).join(' ')];
      if (w.length === 3) forms.push(w[1] + ' ' + w[0] + ' ' + w[2], w[2] + ' ' + w[0]);
      if (w[w.length - 1] === 'general') forms.push(w.slice(0, -1).join(' '));
      forms.forEach(function (f) { NAME_INDEX.push({ f: f, c: c }); NAME_INDEX.push({ f: f + 's', c: c }); });
    });
    NAME_INDEX.sort(function (a, b) { return b.f.length - a.f.length; });
    return NAME_INDEX;
  }
  function nameFromWords(lq) {
    var t = ' ' + lq.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
    var hit = nameIndex().filter(function (x) { return t.indexOf(' ' + x.f + ' ') >= 0; })[0];
    if (hit) return compByName(hit.c.name) || hit.c;
    // Every part of a name of three parts or more, in any order ("multi select list" for listMultiSelect)
    var flat = lq.replace(/[^a-z0-9]/g, ''), best = null;
    (D.components || []).forEach(function (c) {
      var parts = String(c.name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/\s+/);
      if (parts.length < 3 || /[\/()]/.test(c.name)) return;
      if (parts.every(function (w) { return flat.indexOf(w) >= 0; }) && (!best || parts.length > best.n)) best = { c: c, n: parts.length };
    });
    return best ? (compByName(best.c.name) || best.c) : null;
  }
  function longerName(c, lq) {
    var j = nameFromWords(lq);
    if (c && j && j.name.length > c.name.length && j.name.toLowerCase().indexOf(String(c.name).toLowerCase()) >= 0) return compByName(j.name) || j;
    return c;
  }
  function joinedName(lq) {
    var byWords = nameFromWords(lq); if (byWords) return byWords;
    var flat = lq.replace(/[^a-z0-9]/g, ''), best = null;
    (D.components || []).forEach(function (c) { var n = String(c.name).toLowerCase().replace(/[^a-z0-9]/g, ''); if (n.length >= 6 && flat.indexOf(n) >= 0 && (!best || n.length > best.n.length)) best = { c: c, n: n }; });
    return best && (compByName(best.c.name) || best.c);
  }
  function onlyOneSide(lq) {
    if (/\b(make|draw|create|build)\b.*\bfigma\b/.test(lq)) return '';
    var m = lq.match(/\b(only|just) (use |have |with |in |from |on |using )?(figma|the code|code)\b|\b(figma|code) (alone|only)\b|\bwithout (any |a )?(code|codebase|figma)\b|\bno (code|codebase|figma)( yet)?\b/);
    if (!m || !/\b(can|could|does|do|will|is|work|use)\b/.test(lq)) return '';
    var figmaOnly = /figma (alone|only)|(only|just) (use |have |with |in |from |on |using )?figma|without (any |a )?(code|codebase)|no (code|codebase)/.test(lq), PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; };
    var link = function (u) { return '<div class="cc-ask-from"><a class="cc-btn" href="' + u + '" target="_blank" rel="noopener">' + T('Read more in the docs', 'Ler mais na documentação') + '</a></div>'; };
    var GH = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/';
    if (figmaOnly) return '<p class="cc-ask-lead">' + T('Yes. The engine works with Figma alone, before any code exists.', 'Sim. O motor funciona só com o Figma, antes de existir código.') + '</p><ul class="cc-ask-key"><li>' +
      T('It reviews your library, checks accessibility in Figma and writes the documentation from it.', 'Revê a tua biblioteca, verifica a acessibilidade no Figma e escreve a documentação a partir dela.') + '</li><li>' +
      T('When you start the code, it says what to build first, from Figma’s own names and values.', 'Quando começas o código, diz o que construir primeiro, a partir dos nomes e valores do Figma.') + '</li><li>' +
      T('Comparing Figma with the code waits until there is code.', 'A comparação entre o Figma e o código espera até haver código.') + '</li></ul>' + link(GH + 'docs/creation.md#what-it-does-with-no-code-yet');
    return '<p class="cc-ask-lead">' + T('Yes. The engine works with the code alone.', 'Sim. O motor funciona só com o código.') + '</p><ul class="cc-ask-key"><li>' +
      T('It checks the code’s accessibility and rules, and documents its components.', 'Verifica a acessibilidade e as regras do código, e documenta os componentes.') + '</li><li>' +
      T('Comparing with Figma waits until you connect a Figma file.', 'A comparação com o Figma espera até ligares um ficheiro do Figma.') + '</li></ul>' + link(GH + 'README.md#who-its-for');
  }
  function teamEarly(lq) {
    // Engine questions with a written answer win over a component whose name shares a word
    // (ENGINE_TOPIC: see questionKind)
    if (ENGINE_TOPIC.test(lq)) { var wt = writtenAnswer(lq, 0); if (wt) return wt; }
    var one = onlyOneSide(lq); if (one) return one;
    // "What versions are we using?"
    if (/\bversion(s|ing)?\b/.test(lq) && /\b(we|our|using|use|on)\b/.test(lq) && !/\bengine\b/.test(lq) && !teamEarly.inner) { teamEarly.inner = 1; try { return answerCore('what is the latest version'); } finally { teamEarly.inner = 0; } }
    // "What kind of checks do you have?": the checks, by part
    if (/\b(what|which) (kind|kinds|type|types|sort) of checks\b|\bwhat checks (do|does)\b/.test(lq) && !teamEarly.inner) { teamEarly.inner = 1; try { return answerCore('how many checks does the engine have'); } finally { teamEarly.inner = 0; } }
    // "Which token has the most aliases?": tokens other tokens point to
    if (/\b(most|more) alias\w*|\baliased (the )?most\b|\bmost referenced\b/.test(lq)) {
      var ac = {}; (D.allVars || []).forEach(function (v) { (v.aliases || []).forEach(function (a) { if (a) ac[a] = (ac[a] || 0) + 1; }); });
      var top = Object.keys(ac).sort(function (a, b) { return ac[b] - ac[a]; }).slice(0, 5);
      var code = function (n) { return '<code>' + esc(n) + '</code>'; };
      if (top.length) return '<p class="cc-ask-lead">' + (LANG === 'pt' ? code(top[0]) + ' é o token com mais aliases: ' + ac[top[0]] + ' tokens apontam para ele.' : code(top[0]) + ' has the most aliases: ' + ac[top[0]] + ' tokens point to it.') + '</p>' + chartUl(top.map(function (t) { return { h: code(t), n: ac[t] }; }));
    }
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, code = function (n) { return '<code>' + esc(n) + '</code>'; };
    var lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; }, para = function (t) { return '<p class="cc-ask-key">' + t + '</p>'; };
    var famOf = function (w) { var f = familyPick(w); return f ? [f.d.name].concat(f.others) : []; };
    var pills = function (ns) { return '<div class="cc-ask-pills">' + ns.map(pillLink).join('') + '</div>'; };
    var m;
    // Accessibility as one number: the Status card's
    // A Status card as one number: "our parity score", "accessibility percentage"
    if (/\bis (all )?(the )?documentation (all )?(written|done|complete|finished)\b|\bhow much (of the )?documentation\b/.test(lq)) lq = lq + ' documentation score';
    if (!/\bhow (is|are|do|does)\b|\bcalculat|\bcount(ed)?\b|\bleft out\b|\bwhy\b/.test(lq) && (m = lq.match(/\b(parity|code|documentation|docs|accessibility) (score|percentage|level|number|rate)\b/)) || /\bhow accessible is (the|our) (system|ds|library)\b/.test(lq)) {
      var card = m ? (m[1] === 'docs' ? 'documentation' : m[1]) : 'accessibility';
      var tile = Array.prototype.find.call(document.querySelectorAll('#status [class*="tile"]'), function (t) { return new RegExp('^' + card, 'i').test(t.innerText.trim()); });
      var tm = tile && tile.innerText.replace(/\s+/g, ' ').match(/^\S+ (\d+) % (\S+)/);
      var SAY = { parity: T('of the checks match between Figma and the code', 'das verificações coincidem entre o Figma e o código'), code: T('of the components are built in the code', 'dos componentes estão construídos no código'), documentation: T('of the documentation is done', 'da documentação está feita'), accessibility: T('of the WCAG criteria are met across the system', 'dos critérios WCAG são cumpridos no sistema') };
      if (tm) return lead(tm[1] + '% ' + SAY[card] + '.') + para(T('It is the ' + card.replace(/^./, function (x) { return x.toUpperCase(); }) + ' card on the Status page.', 'É o cartão na página de Estado.'));
    }
    if (/\b(border )?radius\b|\bcorners?\b/.test(lq) && /\b(what|which)\b/.test(lq)) {
      var rc = joinedName(lq) || (function () { var w = (lq.match(/\b([a-z]{4,}?)s? (use|have|get)\b/) || lq.match(/\bthe ([a-z]{4,})\b/) || lq.match(/\bof (the )?([a-z]{4,})/) || [])[1]; var f = w && familyPick(w); return (f && f.d) || (w && (D.components || []).filter(function (c) { return String(c.name).toLowerCase() === w + 'primary' || String(c.name).toLowerCase() === w + 'general'; })[0]); })();
      // The system's own radius for that kind of component comes first: a radius token named for the kind (…/radius/…Card)
      var rw0 = (lq.match(/\b([a-z]{4,}?)s? (use|have|get)\b/) || lq.match(/\b(?:the|of|on) (?!radius|corner|border)([a-z]{4,}?)s?\b(?! radius)/) || [])[1];
      var sysR = rw0 && (D.allVars || []).filter(function (v) { return /radius/i.test(v.figma) && new RegExp(rw0 + 's?$', 'i').test(v.figma); })[0];
      if (sysR) return lead(T(esc(rw0.replace(/^./, function (x) { return x.toUpperCase(); })) + 's use ' + code(sysR.var) + ', ' + esc(String((sysR.values || [])[0] || '')) + '.', 'Os ' + esc(rw0) + 's usam ' + code(sysR.var) + ', ' + esc(String((sysR.values || [])[0] || '')) + '.')) + para(T('It is the same in every theme.', 'É igual em todos os temas.').replace(/^/, (sysR.values || []).every(function (v) { return v === sysR.values[0]; }) ? '' : '\u0000')).replace(/<p class="cc-ask-key">\u0000[^<]*<\/p>/, '');
      var rts = rc && ((rc.ownTokens || {}).sizes || []).filter(function (t) { return /radius/i.test(t.figma); });
      if (rts && rts.length) {
        var val = function (t) { if (t.value) return String(t.value); var v = (D.allVars || []).filter(function (x) { return x.var === t.var; })[0]; return v && v.values ? String(v.values[0]) : ''; };
        var vs = rts.map(val), same = vs.every(function (v) { return v === vs[0]; });
        return lead(T(code(rc.name) + '’s corners are ' + (same && vs[0] ? esc(vs[0]) : 'set per corner') + '.', 'Os cantos de ' + code(rc.name) + ' são ' + (same && vs[0] ? esc(vs[0]) : 'definidos canto a canto') + '.')) + para(T('Each corner has its own token, such as ', 'Cada canto tem o seu token, como ') + code(rts[0].var) + '.');
      }
    }
    if (/\b(which|what) components? (have|has) no (documentation|docs|guidance)\b|\bundocumented components?\b/.test(lq)) {
      var nd = (D.components || []).filter(function (c) { var g = c.guidance || {}; return !(g.sections || []).some(function (x) { return (x.text || []).length; }); }).map(function (c) { return c.name; });
      if (nd.length) return lead(T(nd.length + ' components have no written guidance yet.', nd.length + ' componentes ainda não têm orientações escritas.')) + pills(nd);
      var part = (D.components || []).filter(function (c) { return ((c.guidance || {}).missing || []).length; }).map(function (c) { return c.name; });
      return lead(T('Every component has some guidance. ' + part.length + ' are missing a part of it.', 'Todos os componentes têm alguma orientação. ' + part.length + ' têm uma parte em falta.')) + (part.length ? pills(part) : '');
    }
    // "Unsure", "Differs", "Missing", "Review" on the Status cards
    if ((m = lq.match(/\bwhat (does|do) ['"]?(unsure|differs|missing|review|met|issues|built|match|done)['"]? mean\b/))) {
      var W = { unsure: T('the engine couldn’t compare it, so a person has to look.', 'o motor não conseguiu comparar, por isso uma pessoa tem de ver.'), differs: T('Figma and the code don’t match.', 'o Figma e o código não coincidem.'), missing: T('not there yet: not built, or not written.', 'ainda não existe: não construído, ou não escrito.'), review: T('written, waiting for a person to approve it.', 'escrito, à espera de aprovação de uma pessoa.'), issues: T('a WCAG criterion fails.', 'um critério WCAG falha.'), met: T('a WCAG criterion passes.', 'um critério WCAG passa.'), built: T('in the code.', 'no código.'), match: T('Figma and the code agree.', 'o Figma e o código coincidem.'), done: T('written and approved.', 'escrito e aprovado.') };
      return lead('“' + esc(m[2].replace(/^./, function (x) { return x.toUpperCase(); })) + '” ' + T('means ', 'quer dizer ') + W[m[2]]);
    }
    // "Do we have a stepper?", "Is there a date picker?"
    if ((m = lq.match(/\b(do we have|have we got|is there|are there|does it have|do you have)( a| an| any)? ([a-z]+)( [a-z]+)?\??$/)) && !/\b(mode|theme|dark|light|colou?r|font|icons?|tokens?|brand)\b/.test(lq)) {
      var named = findComponents(phrases(lq)).map(function (d) { return d.name; });
      var w = m[3], f = named.length ? named : famOf(w); if (!f.length && m[4]) f = famOf(w + m[4].trim());
      if (f.length) return lead(T('Yes: ' + (f.length === 1 ? code(f[0]) + '.' : f.length + ' of them.'), 'Sim: ' + (f.length === 1 ? code(f[0]) + '.' : f.length + '.'))) + (f.length > 1 ? pills(f) : '');
      // Said back the way it was asked: "no date picker", never "no date" (the owner's, 15 December 2026).
      var asked = w + (m[4] || '');
      if (/^[a-z]{4,}$/.test(w) && !/^(systems?|library|brands?|themes?|components?|versions?|something|anything|thing|ones?|options?|way|ways|new|news|updates?|support|plans?|that|this|those|these|them|such)$/.test(w)) return lead(T('No, ' + esc(SYS) + ' has no ' + esc(asked) + '.', 'Não, o ' + esc(SYS) + ' não tem ' + esc(asked) + '.'));
    }
    // "How many buttons do we have?", "Show me all the input components"
    if ((m = lq.match(/\bhow many ([a-z]+?)s? (do we have|are there|exist)\b/)) && !/^(component|token|icon|product|decision|rule)$/.test(m[1])) {
      var hm = famOf(m[1]); if (hm.length) return lead(T(esc(SYS) + ' has ' + hm.length + ' ' + esc(m[1]) + ' components.', 'O ' + esc(SYS) + ' tem ' + hm.length + ' componentes de ' + esc(m[1]) + '.')) + pills(hm);
    }
    if ((m = lq.match(/\b(show me|list|see) (all )?(the )?([a-z]+) components\b/))) {
      var sm = famOf(m[4]); if (sm.length) return lead(T(sm.length + ' ' + esc(m[4]) + ' components.', sm.length + ' componentes de ' + esc(m[4]) + '.')) + pills(sm);
    }
    return '';
  }
  // Everyday team questions: does it exist, how many, is it ready, where is it, what colour, in which framework.
  function teamAnswer(lq, all, namedC) {
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, code = function (n) { return '<code>' + esc(n) + '</code>'; };
    var lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; }, para = function (t) { return '<p class="cc-ask-key">' + t + '</p>'; };
    var famOf = function (w) { var f = familyPick(w); return f ? [f.d.name].concat(f.others) : []; };
    var pills = function (ns) { return '<div class="cc-ask-pills">' + ns.map(pillLink).join('') + '</div>'; };
    var m;
    var c = longerName(namedC, lq) || joinedName(lq) || (/\bthe ([a-z]+)\b/.test(lq) && (familyPick(lq) || {}).d) || all[0];
    if (c) c = compByName(c.name) || c;
    if (!c) return '';
    // "Is the table ready to use?", "Is the search component done?"
    if (/\bbuilt (in|into) (the )?code\b|\bis (the |our )?[a-z ]+ (ready|done|finished|safe|stable|complete)\b|\bready to use\b|\bsafe to use\b|\bcan i use (it|the [a-z]+) (yet|now|in production)\b/.test(lq)) {
      var inCode = !!(c.api && c.api.file) || !!c.source, iss = (c.a11y && c.a11y.checked && c.a11y.checked.issues || []).length;
      var dif = c.differences; dif = Array.isArray(dif) ? dif.length : +dif || 0;
      var ok = inCode && !dif && !iss;
      ctx.comp = c;
      return lead(ok ? T('Yes. ' + code(c.name) + ' is built, matches Figma and passed its accessibility check.', 'Sim. ' + code(c.name) + ' está construído, coincide com o Figma e passou a verificação de acessibilidade.') : (inCode ? T(code(c.name) + ' is built, with things left to fix.', code(c.name) + ' está construído, com coisas por corrigir.') : T(code(c.name) + ' isn’t built in the code yet.', code(c.name) + ' ainda não está construído no código.'))) +
        (inCode && !ok ? '<ul class="cc-ask-key">' + (dif ? '<li>' + T(dif + ' differences with Figma', dif + ' diferenças com o Figma') + '</li>' : '') + (iss ? '<li>' + T(iss + ' accessibility issues', iss + ' problemas de acessibilidade') + '</li>' : '') + '</ul>' : '');
    }
    // "How do I get the Figma link for the button?", "how do I use the switch in Vue?"
    if (teamAnswer.inner) return ''; var sub = function (q2) { teamAnswer.inner = 1; try { return answerCore(q2); } finally { teamAnswer.inner = 0; } };
    if (/\bfigma (link|url|file|frame)\b|\blink (to|in) figma\b|\bopen (it |the [a-z]+ )?in figma\b/.test(lq)) return sub('where is ' + c.name + ' in figma');
    if (/\b(in|with) (vue|react|angular|svelte|html|the code|code)\b/.test(lq) && /\bhow (do|can|should) i (use|write|add|import|render)\b/.test(lq)) return sub('how do I write ' + c.name + ' in code');
    // "What radius do buttons use?": its own radius token
    if (/\b(border )?radius\b|\bcorners?\b/.test(lq) && /\b(what|which)\b/.test(lq) && c.ownTokens) {
      var rt = (c.ownTokens.sizes || []).concat(c.ownTokens.colors || []).filter(function (t) { return /radius/i.test(t.figma); })[0] || (c.allTokens || []).filter(function (t) { return /radius/i.test(t.figma || t); })[0];
      if (rt) { ctx.comp = c; var rv = (D.allVars || []).filter(function (x) { return x.var === rt.var; })[0]; return lead(T(code(c.name) + '’s corners use ' + code(rt.var || rt.figma || rt) + (rv && rv.values ? ', ' + esc(String(rv.values[0])) : '') + '.', 'Os cantos de ' + code(c.name) + ' usam ' + code(rt.var || rt.figma || rt) + (rv && rv.values ? ', ' + esc(String(rv.values[0])) : '') + '.')); }
    }
    // "What colour is the primary button?": its background, by default
    if (/\b(what|which) colou?r is\b/.test(lq) && c.ownTokens) {
      var bg = (c.ownTokens.colors || []).filter(function (t) { return /background\/(default|color)$|background$/.test(t.figma); })[0];
      if (bg) { ctx.comp = c; var v = (D.allVars || []).filter(function (x) { return x.var === bg.var; })[0], vals = v && v.values || [];
        return lead(T(code(c.name) + '’s background is ' + code(bg.var) + '.', 'O fundo de ' + code(c.name) + ' é ' + code(bg.var) + '.')) + (vals.length ? para((v.modes || []).map(function (md, k) { return esc(md) + ' ' + esc(String(vals[k])); }).join(' · ')) : ''); }
    }
    return '';
  }
  // What teams ask that the backlog keeps hearing: answered from the data, or said plainly when the data doesn't hold it.
  function backlogAnswer(lq) {
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, code = function (n) { return '<code>' + esc(n) + '</code>'; };
    var lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; }, para = function (t) { return '<p class="cc-ask-key">' + t + '</p>'; };
    var comps = D.components || [], rules = (D.construction && D.construction.rules) || [];
    var NOT = [
      [/\b(cost|spend|spent|price)\b.*\b(ai|agent|steps?|runs?)\b|\b(ai|agent)\b.*\bcost/, T('The control center doesn’t record what the AI steps cost.', 'O centro de controlo não regista quanto custaram os passos de IA.')],
      [/\b(getting|got) (better|worse)\b|\btrend\b|\bover time\b|\bimprov(ing|ed)\b|\bmoving\b.*\bscore\b|\bscore\b.*\b(moving|noise)\b/, T('The control center keeps only the latest check, so it can’t show a trend yet.', 'O centro de controlo só guarda a última verificação, por isso ainda não mostra uma tendência.')],
      [/\bmut(e|ed|es)\b|\bsilenc\w*\b|\bturn(ed)? off\b.*\bchecks?\b/, T('The control center doesn’t record which checks people turn off.', 'O centro de controlo não regista que verificações as pessoas desligam.')],
      [/\bworking around\b|\bwork ?arounds?\b/, T('The control center doesn’t record what products work around yet.', 'O centro de controlo ainda não regista o que os produtos contornam.')],
      [/\b(may|can) each theme change\b|\bwhat (a|each) theme (may|can) change\b/, T('The control center doesn’t say what each theme may change yet. The Tokens page shows each token’s value per theme.', 'O centro de controlo ainda não diz o que cada tema pode mudar. A página de Tokens mostra o valor de cada token por tema.')]];
    for (var i = 0; i < NOT.length; i++) if (NOT[i][0].test(lq)) return lead(NOT[i][1]);
    // Longer words, a taller script and a page reversed: what the last accessibility run measured (longer-text.mjs).
    if (/\bright[- ]to[- ]left\b|\brtl\b|\btranslat\w*\b|\blocali[sz]\w*\b/.test(lq)) {
      var turned = /\bright[- ]to[- ]left\b|\brtl\b/.test(lq), kindT = turned ? 'reversed' : 'longtext';
      var triedT = comps.some(function (c) { return c.a11y && c.a11y.audited && (c.a11y.audited.ran || []).indexOf(kindT) >= 0; });
      var hitT = comps.filter(function (c) { return (c.a11y && c.a11y.checked && c.a11y.checked.issues || []).some(function (x) { return x.kind === kindT; }); });
      if (hitT.length) return lead(turned ? T(hitT.length + (hitT.length === 1 ? ' component breaks' : ' components break') + ' when the page is reversed.', hitT.length + (hitT.length === 1 ? ' componente falha' : ' componentes falham') + ' com a página da direita para a esquerda.') : T(hitT.length + (hitT.length === 1 ? ' component breaks' : ' components break') + ' with longer or other words.', hitT.length + (hitT.length === 1 ? ' componente falha' : ' componentes falham') + ' com palavras mais longas ou de outra escrita.')) + '<ul class="cc-ask-key">' + hitT.slice(0, 8).map(function (c) { return '<li>' + code(c.name) + '</li>'; }).join('') + '</ul>' + para(T('Each one’s Accessibility area says what breaks and how to fix it.', 'A área de Acessibilidade de cada um diz o que falha e como corrigir.'));
      if (triedT) return lead(turned ? T('No fault was found with the page reversed.', 'Não foi encontrada nenhuma falha com a página da direita para a esquerda.') : T('No fault was found with longer words or a taller script.', 'Não foi encontrada nenhuma falha com palavras mais longas ou uma escrita mais alta.')) + para(T('It was tried by the last accessibility check.', 'Foi testado na última verificação de acessibilidade.'));
      return lead(turned ? T('No component was tried with the page reversed.', 'Nenhum componente foi testado com a página da direita para a esquerda.') : T('No component was tried with longer words yet.', 'Ainda nenhum componente foi testado com palavras mais longas.')) + para(turned ? T('The accessibility check tries it where the system says it supports it: ' + code('rtl: true') + ' in ds-config.json.', 'A verificação de acessibilidade testa-o quando o sistema diz que o suporta: ' + code('rtl: true') + ' em ds-config.json.') : T('Run the accessibility check, it tries this on every component.', 'Corre a verificação de acessibilidade, que testa isto em todos os componentes.'));
    }
    var wy = lq.match(/\bwhy (does|is|has|doesn'?t|isn'?t) (the |our |a )?([a-z]+) (have no|not have|have|has no|lack|missing|without|no)\b/);
    if (wy && !/^(engine|system|page|it|this|that)$/.test(wy[3])) {
      var wf = familyPick(wy[3]);
      if (!wf) return lead(T(esc(SYS) + ' has no component called ' + esc(wy[3]) + '.', esc(SYS) + ' não tem nenhum componente chamado ' + esc(wy[3]) + '.'));
      var wd = (D.decisions || []).filter(function (d) { return JSON.stringify(d).indexOf(wf.d.name) >= 0 && d.why; })[0];
      ctx.comp = compByName(wf.d.name) || wf.d;
      if (!wd) return lead(T('No decision about ' + code(wf.d.name) + ' records why.', 'Nenhuma decisão sobre ' + code(wf.d.name) + ' regista porquê.')) + para(T('When your team decides, answer it in the control center and give the reason.', 'Quando a equipa decidir, responde no centro de controlo e dá o motivo.'));
      return lead(inline(String(wd.why)));
    }
    // "Where is the panel used?": a family word with several members asks which one
    var wu = lq.match(/\bwhere (is|are) (the |a |our )?([a-z]+) used\b/);
    if (wu && !Object.keys(DOCS).some(function (n) { return n.toLowerCase() === wu[3]; })) {
      var fam = Object.keys(DOCS).filter(function (n) { return n.indexOf('/') < 0 && splitName(n).split(' ').indexOf(wu[3]) >= 0; });
      if (fam.length > 1) return lead(T('Which ' + esc(wu[3]) + '? ' + esc(SYS) + ' has ' + fam.length + '.', 'Qual ' + esc(wu[3]) + '? ' + esc(SYS) + ' tem ' + fam.length + '.')) + follow(fam.slice(0, 6).map(function (n) { return T('Where is ' + n + ' used?', 'Onde é usado o ' + n + '?'); }));
    }
    if (/\bkept on purpose\b|\bkeep on purpose\b|\bkept differences\b/.test(lq) && D.differences) {
      var kp = D.differences.kept, kn = Array.isArray(kp) ? kp.length : +kp || 0;
      if (!kn) return lead(T('No difference is kept on purpose yet.', 'Ainda nenhuma diferença é mantida de propósito.')) + para(T('When your team keeps one, it shows under Kept on purpose on Parity, with its reason.', 'Quando a equipa mantém uma, aparece em Mantidas de propósito na Paridade, com o motivo.'));
    }
    if (/\b(reasons?|why)\b.*\b(never|not|n’t|n't) (written|recorded|given)\b|\bwithout (a )?reasons?\b|\bno reasons?\b/.test(lq) && D.decisions) {
      var nw = D.decisions.filter(function (d) { return !d.why; }).length;
      return lead(nw === D.decisions.length ? T('None of the ' + nw + ' decisions has a reason written yet.', 'Nenhuma das ' + nw + ' decisões tem um motivo escrito ainda.') : T(nw + ' of ' + D.decisions.length + ' decisions have no reason written.', nw + ' de ' + D.decisions.length + ' decisões não têm motivo escrito.')) + para(T('They are on the Decisions page.', 'Estão na página de Decisões.'));
    }
    if (/\b(waiting|wait) (for|on) (me|us|a person|someone)\b|\bto decide\b|\bneeds? (a )?decision\b|\bwhat (do|should) (i|we) decide\b/.test(lq)) {
      var rd = rules.filter(function (r) { return r.status === 'decide'; }).length, pq = (D.partQuestions || []).length, tp = (D.systemTodo || []).filter(function (t) { return t.who === 'person'; }).length;
      return lead(T((rd + pq + tp) + ' things wait on a person.', (rd + pq + tp) + ' coisas esperam por uma pessoa.')) + '<ul class="cc-ask-key">' +
        (rd ? '<li>' + T(rd + ' rules to decide, on the Rules page', rd + ' regras por decidir, na página de Regras') + '</li>' : '') +
        (pq ? '<li>' + T(pq + ' questions about parts, on the Components page', pq + ' perguntas sobre partes, na página de Componentes') + '</li>' : '') +
        (tp ? '<li>' + T(tp + ' to-dos for a person, on the Status page', tp + ' tarefas para uma pessoa, na página de Estado') + '</li>' : '') + '</ul>';
    }
    if (/\bfix first\b|\bstart (with|fixing)\b|\bworst components?\b|\bmost (left|to fix|issues)\b/.test(lq)) {
      var cnt = function (c) { var d = c.differences; d = Array.isArray(d) ? d.length : +d || 0; var a = (c.a11y && c.a11y.checked && c.a11y.checked.issues || []).length; return { c: c, d: d, a: a, n: d + a }; };
      var rk = comps.map(cnt).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; });
      if (rk.length) { var t0 = rk[0]; return lead(T('Start with ' + code(t0.c.name) + ': ' + t0.d + ' differences with Figma and ' + t0.a + ' accessibility issues.', 'Começa por ' + code(t0.c.name) + ': ' + t0.d + ' diferenças com o Figma e ' + t0.a + ' problemas de acessibilidade.')) + chartUl(rk.slice(0, 6).map(function (x) { return { h: code(x.c.name), n: x.n }; })); }
    }
    if (/\b(suggest|request|propose|ask for) (a |an )?(new )?component\b|\bwhat does the system lack\b|\bwho asked for\b|\bmissing from the system\b/.test(lq)) {
      return lead(T('The Requests page lists what the system lacks, with who asked for each.', 'A página de Pedidos lista o que falta no sistema, com quem pediu cada coisa.')) + para(T('To add one, ask your agent to record it as a request.', 'Para juntar um, pede ao teu agente para o registar como pedido.'));
    }
    if (/\bhow much of (each|the|our|my) products?\b|\beach product uses?\b|\badoption\b/.test(lq) && (D.productList || []).length) {
      var tot = comps.length;
      return lead((D.productList || []).map(function (p) { var n = (p.components || p.uses_ || []).length || p.componentCount || comps.filter(function (c) { return (c.usage || []).some(function (u) { return (u.product || u.name || u) === p.name; }); }).length; return T(esc(p.name) + ' uses ' + n + ' of ' + tot + ' components.', esc(p.name) + ' usa ' + n + ' de ' + tot + ' componentes.'); }).join(' ')) + para(T('The Products page shows each product’s use.', 'A página de Produtos mostra o uso de cada produto.'));
    }
    return '';
  }
  // What designers and engineers ask about one component's props, and about the system's foundations: read from the data.
  function designAnswer(lq, all, namedC) {
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; }, code = function (n) { return '<code>' + esc(n) + '</code>'; };
    var lead = function (t) { return '<p class="cc-ask-lead">' + t + '</p>'; }, para = function (t) { return '<p class="cc-ask-key">' + t + '</p>'; };
    var comps = D.components || [], name = esc(SYS);
    if ((/\b(what|which) (font|typeface)\b|\bfont family\b|\btypeface\b/.test(lq) || /\bfont\b/.test(lq) && /\b(use|uses|using|system)\b/.test(lq)) && !/\bsize\b/.test(lq)) {
      var ff = (D.allVars || []).filter(function (v) { return /fontFamily/i.test(v.figma); })[0];
      if (ff) return lead(T(name + ' uses ' + esc(String(ff.values[0]).replace(/^./, function (m) { return m.toUpperCase(); })) + '.', name + ' usa ' + esc(String(ff.values[0]).replace(/^./, function (m) { return m.toUpperCase(); })) + '.')) + para(T('It is set by ' + code(ff.var) + '. The Typography page shows every text style.', 'É definida por ' + code(ff.var) + '. A página de Tipografia mostra cada estilo de texto.'));
    }
    if (/\btext styles?\b|\btype scale\b|\btypography scale\b|\bheading sizes\b/.test(lq)) {
      var ts = (D.tokens && D.tokens.typography) || [];
      if (ts.length) return lead(T(name + ' has ' + ts.length + ' text styles.', name + ' tem ' + ts.length + ' estilos de texto.')) + '<ul class="cc-ask-key">' + ts.map(function (t) { return '<li>' + code(t.scale) + ': ' + esc(t.size && t.size.value || '') + '</li>'; }).join('') + '</ul>';
    }
    if (/\bicons?\b/.test(lq) && /\b(set|library|where|find|how many|which icons|list|all)\b/.test(lq) && !/\bbuttons?\b|\bin a\b|\binside\b/.test(lq)) {
      return lead(T(name + ' has ' + (D.icons || []).length + ' icons, on the Iconography page.', name + ' tem ' + (D.icons || []).length + ' ícones, na página de Iconografia.')) + para(T('A prototype uses your code’s icons, never Figma’s.', 'Um protótipo usa os ícones do teu código, nunca os do Figma.'));
    }
    if (/\bonly (in )?(the )?code\b|\bcode[- ]only\b|\bnot in figma\b/.test(lq) && /\bcomponents?\b/.test(lq)) {
      return lead(T(D.codeOnly + ' components are only in the code, not in Figma.', D.codeOnly + ' componentes só existem no código, não no Figma.')) + para(T('They are on the Components page, marked as code only.', 'Estão na página de Componentes, marcados como só no código.'));
    }
    if (/\bonly (in )?figma\b|\bfigma[- ]only\b|\bnot (in the code|built( yet)?)\b/.test(lq) && /\bcomponents?\b/.test(lq)) {
      var w = (D.notAgreed && D.notAgreed.waiting) || [];
      return lead(T(w.length + ' components are only in Figma, not built yet.', w.length + ' componentes só existem no Figma, ainda por construir.')) + '<ul class="cc-ask-key">' + w.map(function (x) { return '<li>' + code(String(x).replace(/ \(.*\)$/, '')) + '</li>'; }).join('') + '</ul>';
    }
    if (/\b(use|using|apply|write) (a |the )?(tokens?|variables?) in (css|scss|the code|code|my code|styles?)\b|\bhow do i use (a )?tokens?\b/.test(lq)) {
      var ex = (D.allVars || []).filter(function (v) { return /negative|error/.test(v.figma) && v.var; })[0] || (D.allVars || [])[0];
      return lead(T('Use its CSS variable, such as ' + code('color: var(' + ex.var + ')') + '.', 'Usa a sua variável CSS, como ' + code('color: var(' + ex.var + ')') + '.')) + para(T('Every token’s variable name is on the Tokens page, and it changes with the theme by itself.', 'O nome da variável de cada token está na página de Tokens, e muda com o tema sozinha.'));
    }
    var thePick = /\bthe ([a-z]+)\b/.test(lq) && familyPick(lq);
    var c = longerName(namedC, lq) || joinedName(lq) || (thePick && thePick.d) || all.filter(function (x) { return !/icon$|^value$/i.test(x.name); })[0] || (/\b(it|its)\b/.test(lq) ? ctx.comp : null);
    if (c) c = comps.filter(function (x) { return x.name === c.name; })[0] || c;   // the full record, with its props' values
    if (c && /\bvariant or (its own|a separate|a) component\b|\b(its own|separate) component or (a )?variant\b/.test(lq)) { ctx.comp = c; return lead(T('It’s its own component: ' + code(c.name) + '.', 'É um componente próprio: ' + code(c.name) + '.')) + (c.description ? para(inline(sentence1(c.description))) : ''); }
    if (!c && typeof familyPick === 'function') { var fm = familyPick(lq); if (fm) c = comps.filter(function (x) { return x.name === fm.d.name; })[0] || fm.d; }
    if (!c) return '';
    if (/\bwho (owns|is responsible for|maintains|looks after)\b|\bowner of\b/.test(lq)) {
      ctx.comp = c; var fa = fieldAnswer(c, 'who made the latest change to ' + c.name);
      return lead(T(name + ' doesn’t record who owns a component.', name + ' não regista quem é dono de um componente.')) + (fa ? fa.replace(/class="cc-ask-lead"/, 'class="cc-ask-key"') : '');
    }
    if (!namedC && !designAnswer.inner && /\b(wcag|accessib\w*|a11y|contrast|screen reader)\b/.test(lq) && /\bthe [a-z]+\b/.test(lq)) { designAnswer.inner = 1; try { var rq = ctx.asked0 || lq; return answerCore(String(rq).replace(new RegExp('\\bthe ' + (familyPick(lq) || {}).word + 's?\\b', 'i'), c.name)); } finally { designAnswer.inner = 0; } }
    var props = (c.props && c.props.length ? c.props : (c.api && c.api.props)) || []; if (!props.length) return '';
    var docs = c.propDocs || {}, docOf = function (p) { var d = docs[p.name]; return typeof d === 'string' ? d : d && (d.description || d.text) || ''; };
    var FEAT = [[/\bdisabled?\b/, /^(is)?disabled$/i, T('a disabled state', 'um estado desativado')], [/\bloading\b|\bspinner\b/, /loading/i, T('a loading state', 'um estado de carregamento')],
      [/\bfull[ -]?width\b/, /fullwidth|block|stretch/i, T('full width', 'largura total')], [/\bicons?\b/, /icon/i, T('an icon', 'um ícone')], [/\bsizes?\b/, /size/i, T('sizes', 'tamanhos')],
      [/\bsort\w*/, /sort/i, T('sorting', 'ordenação')], [/\berrors?\b/, /error/i, T('an error state', 'um estado de erro')], [/\bread[- ]?only\b/, /readonly/i, T('read-only', 'só de leitura')],
      [/\bselected\b/, /selected/i, T('a selected state', 'um estado selecionado')], [/\bmulti[- ]?select\w*|\bmultiple\b|\bmany options\b/, /multi|multiple/i, T('choosing many', 'escolher vários')], [/\b(pass|give|send|show) (it )?(data|rows|items|records)\b/, /data|items|rows|options|records/i, T('data', 'dados')],
      [/\bcolou?rs?\b|\bvariants?\b|\bstyles?\b/, /colou?r|variant|type|status|kind|style/i, T('colour or variant', 'cor ou variante')], [/\baria\b|\bscreen reader\b|\blabel\b/, /aria|label/i, T('a label', 'uma etiqueta')]];
    var ASKP = /^(does|do|can|is there|has|have|how (do|can) i (make|set|add|give|turn|show|put|pass|use)|what (sizes|size|variants|colou?rs)|which (sizes|variants))\b|\bdefault\b|\bsupport|\b(have|has) an? (state|prop|option)\b|\b(have|has) (a |an )?\w+ state\b/;
    if (!ASKP.test(lq)) return '';
    var f = FEAT.filter(function (x) { return x[0].test(lq); })[0]; if (!f) return '';
    // A component named after the thing asked for (the loader, for loading) is the answer to which component, not a prop question.
    var stem = (f[0].source.replace(/\\b/g, '').match(/[a-z]{4,}/) || [''])[0].slice(0, 4);
    if (f[1].test(c.name) || (stem && c.name.toLowerCase().indexOf(stem) >= 0)) return '';
    var hit = props.filter(function (p) { return f[1].test(p.name); });
    ctx.comp = c; var cn = code(c.name);
    if (!hit.length) {
      // No prop by that name: what its own guidance says about it, when it says something
      var text = [c.description, c.note, JSON.stringify(c.guidance || ''), JSON.stringify(c.intentLayer || '')].join(' ').replace(/\\n|["{}\[\]]/g, ' ');
      var sent = (text.match(/[^.:;]*[.:;]/g) || []).filter(function (x) { var n = x.trim().split(/\s+/).length; return f[0].test(x.toLowerCase()) && n >= 6 && n < 40 && /^[A-Z]/.test(x.trim()); })[0];
      if (sent) return lead(T(cn + '’s guidance mentions it:', 'As orientações de ' + cn + ' falam disso:')) + para(inline(sent.trim().replace(/[:;]$/, '.')));
    }
    var sib = !hit.length && (familyPick(c.name) ? [familyPick(c.name).d.name].concat(familyPick(c.name).others) : []).filter(function (n) { return n !== c.name && f[1].test(n); })[0];
    if (sib) return lead(T('Not ' + cn + ': use ' + code(sib) + ' for ' + f[2] + '.', 'Não o ' + cn + ': usa ' + code(sib) + ' para ' + f[2] + '.'));
    if (!hit.length) return lead(T(cn + ' has no prop for ' + f[2] + '.', cn + ' não tem nenhuma prop para ' + f[2] + '.')) + para(T('Its props: ', 'As suas props: ') + props.slice(0, 8).map(function (p) { return code(p.name); }).join(', ') + (props.length > 8 ? '…' : '') + '.');
    var p = hit[0], vals = Array.isArray(p.values) ? p.values : [], df = p.default != null ? p.default : null;
    if (/\bdefault\b/.test(lq) && !(vals.length && /\b(values?|options?|accepts?|allowed|possible|variants?|choices)\b/.test(lq))) return lead(df != null ? T(code(p.name) + ' on ' + cn + ' defaults to ' + code(df) + '.', code(p.name) + ' em ' + cn + ' é ' + code(df) + ' por omissão.') : T(code(p.name) + ' on ' + cn + ' has no default.', code(p.name) + ' em ' + cn + ' não tem valor por omissão.'));
    if (vals.length) return lead(T(cn + ' takes ' + vals.map(code).join(', ') + ' with ' + code(p.name) + (df != null ? ', ' + code(df) + ' by default.' : '.'), cn + ' aceita ' + vals.map(code).join(', ') + ' com ' + code(p.name) + (df != null ? ', ' + code(df) + ' por omissão.' : '.')));
    var how = p.type === 'boolean' ? T(': set it to true.', ': define-a como true.') : p.type ? ' (' + esc(p.type) + ').' : '.';
    var via = docOf(p) && f[1].source === 'sort' ? para(inline(docOf(p))) : '';
    return lead(T('Yes. ' + cn + ' has ' + (hit.length > 1 ? 'props for it: ' + hit.map(function (h) { return code(h.name); }).join(', ') + '.' : 'a ' + code(p.name) + ' prop' + how), 'Sim. ' + cn + ' tem ' + (hit.length > 1 ? 'props para isso: ' + hit.map(function (h) { return code(h.name); }).join(', ') + '.' : 'a prop ' + code(p.name) + how))) + via;
  }
  function countedAnswer(lq) {
    if (!CALC.test(lq)) return '';
    var P = window.CC_ASK_COUNTED || {}, p = pageNamed(lq), key = null, anchor = null;
    var card = (lq.match(/\b(parity|code|documentation|accessibility)\b/) || [])[1];
    var Card = card ? card.charAt(0).toUpperCase() + card.slice(1) : null;
    if (/\b\d+ of \d+\b|\bcomplete\b|\bfooter\b/.test(lq)) { key = 'footer'; anchor = 'two-kinds-of-card'; }
    else if (/\b(rounded|rounding|round down|<1%|less than 1)\b/.test(lq)) { key = 'rounding'; anchor = 'two-kinds-of-card'; }
    else if (p && p.id === 'rules' || /\b(follow it|rules? cards?|decide)\b/.test(lq)) { key = 'rules'; anchor = 'rules-cards'; }
    else if (p && p.id === 'documentation' || /\b(intent layer|contract) (card|number)/.test(lq)) { key = 'documentation'; anchor = 'documentation-cards'; }
    else if (p && p.id === 'accessibility' && !card || /\blevel (a|aa)\b/.test(lq) && !/\bstatus\b/.test(lq)) { key = 'accessibility'; anchor = 'accessibility-cards'; }
    else if (p && /^(components|products|requests)$/.test(p.id) || /\b(ready to fix|needs a decision)\b/.test(lq)) { key = 'other'; anchor = 'numbers-on-other-pages'; }
    else if (Card && P[Card] && !(Card === 'Code' && /\bcode (has|file)\b/.test(lq))) { key = Card; anchor = 'status-cards'; }
    else if (p && p.id === 'status' || /\b(status|percentages?|percent|scores?|numbers?|cards?)\b/.test(lq)) { key = 'status'; anchor = 'status-cards'; }
    if (!key || !P[key]) return '';
    var a = P[key][LANG === 'pt' && P[key].pt ? 'pt' : 'en'];
    var it = docsIndex().items.filter(function (x) { return x.sec.url.slice(-(anchor.length + 1)) === '#' + anchor; })[0];
    return '<p class="cc-ask-lead">' + inline(a[0]) + '</p>' + a[1].map(function (t) { return '<p class="cc-ask-key">' + inline(t) + '</p>'; }).join('') +
      (it ? '<div class="cc-ask-from"><a href="' + esc(it.sec.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>' : '');
  }
  // A part of How each number is counted, whole: it is short, and leaving a line out leaves a number unexplained.
  // A table of cards gives only the card a question names, else one line for each.
  function renderCounted(sec, lq) {
    var head = sec.blocks.filter(function (b) { return b.k === 'head'; })[0], rows = sec.blocks.filter(function (b) { return b.k === 'row' && b.c; });
    var notes = sec.blocks.filter(function (b) { return b.k === 'li' || b.k === 'p'; });
    var more = '<div class="cc-ask-from"><a href="' + esc(sec.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
    var li = function (t) { return '<li>' + inline(t) + '</li>'; };
    if (head && rows.length) {
      var one = rows.filter(function (r) { return new RegExp('\\b' + r.c[0].toLowerCase() + '\\b').test(lq) && !(r.c[0] === 'Code' && /\bcode (has|file)\b/.test(lq)); })[0];
      if (one) {
        var own = notes.filter(function (b) { return new RegExp('^\\*\\*' + one.c[0] + '\\b').test(b.t) || new RegExp('^\\*\\*In the table\\*\\*').test(b.t) && one.c[0] === 'Parity'; });
        return '<p class="cc-ask-lead">The ' + esc(one.c[0]) + ' card counts ' + inline(one.c[1].charAt(0).toLowerCase() + one.c[1].slice(1)) + '.</p><ul class="cc-ask-key">' +
          head.c.slice(2).map(function (h, i) { return one.c[i + 2] ? li('**' + h + '**: ' + one.c[i + 2]) : ''; }).join('') + own.map(function (b) { return li(b.t); }).join('') + '</ul>' + more;
      }
      return '<p class="cc-ask-lead">Each card on the Status page is what is done, divided by everything it counts, rounded down.</p><ul class="cc-ask-key">' +
        rows.map(function (r) { return li('**' + r.c[0] + '** counts ' + r.c[1].charAt(0).toLowerCase() + r.c[1].slice(1) + '. Done is ' + r.c[2].replace(/^(\w+): /, '$1, ').toLowerCase().replace(/^(\w)/, function (m) { return m; }) + '.'); }).join('') + '</ul>' + more;
    }
    if (!notes.length) return '';
    // The line that answers the question leads; the rest follow in the docs' order.
    var qw = terms(lq), score = function (b) { var bt = terms(b.t); return qw.filter(function (w) { return bt.indexOf(w) >= 0; }).length + (/\b\d+ of \d+\b|\bcomplete\b/.test(lq) && /\bfooter\b/i.test(b.t) ? 3 : 0); };
    var best = notes.slice().sort(function (x, y) { return score(y) - score(x); })[0];
    if (score(best) > score(notes[0])) notes = [best].concat(notes.filter(function (b) { return b !== best; }));
    return '<p class="cc-ask-lead">' + inline(notes[0].t) + '</p>' + (notes.length > 1 ? '<ul class="cc-ask-key">' + notes.slice(1).map(function (b) { return li(b.t); }).join('') + '</ul>' : '') + more;
  }
  function pageAnswer(lq) {
    var p = pageNamed(lq); if (!p) return '';
    var L = D.links || [], sys = function (k) { var l = L.filter(function (x) { return k === 'figma' ? /figma/i.test(x.label) || /figma\.com/.test(x.url) : /code|repo/i.test(x.label); })[0]; return l ? l.url : null; };
    var names = { figma: 'your Figma file', code: 'your code', intent: 'your team’s own pages (the intent layer)', contracts: 'the contracts' };
    // Activity reads more than files: every source it lists, by the name it gives each
    var reads = p.id === 'history' && window.CC.logSources ? window.CC.logSources.map(function (s) { return s.name; }) : (p.reads || []).map(function (k) { return names[k]; }).filter(Boolean);
    var readsLine = reads.length ? 'The ' + p.name + ' page reads ' + reads.join(reads.length > 2 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1') + '.' : '';
    var btns = (p.reads || []).map(function (k) { return k === 'figma' || k === 'code' ? srcBtn(sys(k), k) : ''; }).join('');
    var built = (function () { var d = new Date(document.lastModified); return isNaN(d) ? '' : dayKeyOf(d); })();
    var PT = LANG === 'pt' && window.CC_ASK_PT && window.CC_ASK_PT.pages ? window.CC_ASK_PT.pages[p.id] : null;
    var paras = String(PT ? PT.about : p.about).split('\n\n');
    if (PT) readsLine = readsLine.replace('The ' + p.name + ' page', 'The ' + PT.name + ' page');
    var learn = p.learn ? '<div class="cc-ask-from"><a href="' + esc(p.learn) + '" target="_blank" rel="noopener">Read more in the docs</a></div>' : '';
    var srcRow = btns ? '<div class="cc-about-links cc-ask-key cc-ask-srcrow">' + btns + '</div>' : '';
    if (/\bwhere\b|\bcomes? from\b|\bcoming from\b|\bsources?\b|\breads?\b|\bdata from\b/.test(lq))
      return '<p class="cc-ask-lead">' + esc(readsLine || ('The ' + p.name + ' page is drawn from what the engine read when it built the control center.')) + '</p>' + (built ? '<p class="cc-ask-key">The engine read them when it built this control center, on ' + built + '.</p>' : '') + srcRow + learn;
    if (/\bwhen\b|\bupdated\b|\bfresh\b|\bhow old\b|\blast (built|read|run)\b|\bup to date\b/.test(lq))
      return '<p class="cc-ask-lead">' + (built ? 'The ' + esc(p.name) + ' page was built on ' + built + ', with the control center.' : 'It is as fresh as the control center’s last build.') + '</p><p class="cc-ask-key">It changes when the control center is rebuilt: <code>rms-design-system-engine rebuild the control center</code>.</p>';
    return '<p class="cc-ask-lead">' + esc(paras[0]) + '</p>' + paras.slice(1).map(function (t) { return '<p class="cc-ask-key">' + esc(t) + '</p>'; }).join('') + (readsLine ? '<p class="cc-ask-key">' + esc(readsLine) + '</p>' : '') + srcRow + learn;
  }

  function vagueAnswer(lq, job) {
    var ws = lq.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    var near = function (w) { if (VAGUE.test(w)) return true; if (w.length < 3 || findComponents(w).length || Object.keys(DOCS || {}).some(function (k) { return (DOCS[k].nameTerms || []).indexOf(w) >= 0; })) return false; return VAGUE_LIST.some(function (v) { return v.length >= 3 && Math.abs(v.length - w.length) <= 1 && lev1(v, w); }); };
    if (!ws.length || ws.some(function (w) { return !near(w); })) return '';
    var here = pageComp();
    if (job || /\b(which|what)\b/.test(lq)) {
      ctx.clarify = 'job';
      return '<p class="cc-ask-lead">What do you need it to do?</p><div class="cc-ask-key"><p>Say it in a few words, or pick one:</p></div>' + follow(['Show a list of records', 'Confirm before deleting', 'Pick a date', 'Show a message after an action']);
    }
    ctx.clarify = 'use';
    var picks = [here].concat(mostUsed(3)).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 3);
    return '<p class="cc-ask-lead">Which component do you mean?</p><div class="cc-ask-key"><p>Name it, or say what you need it to do.</p></div>' + follow(picks.concat(['Show a list of records']));
  }
  // What a question asks the component to do, and the props that would do it.
  var PROPSYN = { dismiss: 'dismiss clos remov', dismissable: 'dismiss clos', dismissible: 'dismiss clos', closable: 'clos dismiss', closeable: 'clos dismiss', close: 'clos dismiss',
    resizable: 'resiz', resize: 'resiz', clearable: 'clear', clear: 'clear', min: 'min', max: 'max limit', overflow: 'max limit overflow', loading: 'load busy spinner',
    link: 'href link url', sticky: 'sticky fixed', searchable: 'search filter', search: 'search filter', disabled: 'disabl', multiple: 'multi', multi: 'multi', sortable: 'sort', sort: 'sort',
    collapsible: 'collaps expand', expand: 'expand collaps', edit: 'edit', selectable: 'select', draggable: 'drag', icon: 'icon', vertical: 'vertical orient direction', range: 'range' };
  function capabilityAnswer(q, c) {
    var lq = q.toLowerCase();
    if (/\b(keyboard|screen ?reader|contrast|accessib\w*|a11y|wcag|focus)\b/.test(lq)) return '';
    if (!/\b(can (it|i|we|you|the)|does (it|the \w+) (have|support|take|let)|possible|supports?|built[- ]in|how (do|can) (i|we) (make|set|add|turn|limit|restrict|disable|enable|get)|min|max)\b|\b\w+able\b/.test(lq)) return '';
    var own = {}; words(splitName(c.name)).forEach(function (w) { own[w] = 1; });
    var ws = words(lq).filter(function (w) { return w.length >= 3 && !own[w] && (PROPSYN[w] || /able$/.test(w)); });
    if (!ws.length) return '';
    var props = c.props || [], hit = null;
    ws.some(function (w) { var keys = (PROPSYN[w] || PROPSYN[w.replace(/a?ble$/, '')] || w.replace(/a?ble$/, '')).split(' '); hit = props.filter(function (p) { var pw = words(splitName(p.name)); return keys.some(function (k) { return pw.some(function (x) { return x === k || (k.length >= 4 && x.indexOf(k) === 0); }); }); })[0] || null; return !!hit; });
    if (hit) return '<p class="cc-ask-lead">Yes. ' + pillLink(c.name) + ' has ' + pill(hit.name) + '.</p><dl class="cc-ask-kv cc-ask-key"><dt>' + pill(hit.name) + '</dt><dd>' + esc(hit.type || 'any') + (hit.def ? (LANG === 'pt' ? ', por omissão ' : ', default ') + pill(hit.def) : '') + (hit.values ? (LANG === 'pt' ? ', um de ' : ', one of ') + hit.values.split(/,\s*/).map(pill).join(' ') : '') + '</dd></dl>' + from(c, 'What it takes');
    return '<p class="cc-ask-lead">' + pillLink(c.name) + ' has no prop for that.</p><div class="cc-ask-key"><p>Its props: ' + (props.length ? props.map(function (p) { return pill(p.name); }).join(' ') : 'none') + '.</p></div>' + from(c, 'What it takes');
  }
  // ---------- a fact the data holds, asked for in the question's own words ----------
  // A question that names a component, a product or a token and asks one thing of it got that component's whole card, or
  // the page of the docs that shared most of its words (23 December 2026: 38 of 110 questions nobody had prepared it for).
  // Each part here answers only when the data holds the fact and the question names it; anything else goes on.
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function compsNamed(q) {
    var flat = ' ' + splitName(q).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ', low = ' ' + q.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ', found = [];
    (D.components || []).forEach(function (c) {
      var one = String(c.name).toLowerCase(), split = splitName(String(c.name)).replace(/[^a-z0-9 ]+/g, ' ').trim();
      // A name that is one everyday word (Text, Table) counts only when written as the name is.
      if (one === split && (GENERIC[one] || one.length < 4 || /[A-Z]/.test(c.name))) { var m = new RegExp('(^|[^A-Za-z0-9])' + reEsc(c.name) + '(?![A-Za-z0-9])').exec(q); if (m && !GENERIC[one]) found.push({ c: c, at: m.index, len: one.length }); return; }
      var two = split.split(' ');   // "the primary button" is buttonPrimary
      [one, split].concat(two.length === 2 && !GENERIC[two[0]] ? [two[1] + ' ' + two[0]] : []).some(function (f) { return [flat, low].some(function (t) { var at = t.search(new RegExp(' ' + reEsc(f) + '(s|es)? ')); if (at < 0) return false; found.push({ c: c, at: at, len: f.length }); return true; }); });
    });
    return found.filter(function (x) { return !found.some(function (y) { return y !== x && y.len > x.len && x.at >= y.at && x.at < y.at + y.len; }); }).sort(function (a, b) { return a.at - b.at; });
  }
  function reEsc(t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function productsNamed(lq) { return (D.productList || []).filter(function (p) { return p.name && new RegExp('(^|[^a-z0-9])' + reEsc(String(p.name).toLowerCase()) + '(?![a-z0-9])').test(lq); }); }
  function namesLine(ns) { return '<div class="cc-ask-pills cc-ask-key">' + ns.map(nameLink).join('') + '</div>'; }
  function plainWords(t) { return terms(phrases(String(t))).filter(function (w) { return !GENERIC[w] && w.length > 2; }); }
  // What a component can be counted by, and the words people count it in.
  var COUNTS = [
    [/\b(differences?|mismatch\w*|drifts?|discrepanc\w*)\b/, 'difference', 'differences', 'diferença', 'diferenças', function (k) { return (k.differences || []).length; }],
    [/\bopen (issues?|problems?|things?)\b/, 'open thing', 'open things', 'ponto em aberto', 'pontos em aberto', function (k) { return (k.differences || []).length + (((k.a11y || {}).checked || {}).issues || []).length; }],
    [/\b(accessibility|a11y|wcag)\b/, 'accessibility issue', 'accessibility issues', 'problema de acessibilidade', 'problemas de acessibilidade', function (k) { return (((k.a11y || {}).checked || {}).issues || []).length; }],
    [/\b(props?|properties)\b/, 'prop', 'props', 'prop', 'props', function (k) { return ((k.api || {}).props || []).length; }],
    [/\bevents?\b/, 'event', 'events', 'evento', 'eventos', function (k) { return ((k.api || {}).events || []).length; }],
    [/\bslots?\b/, 'slot', 'slots', 'slot', 'slots', function (k) { return ((k.api || {}).slots || []).length; }],
    [/\b(components? inside|nested components?|other components?|components?)\b/, 'component inside', 'components inside', 'componente dentro', 'componentes dentro', function (k) { return (k.uses || []).length; }],
    [/\b(changes?|commits?)\b/, 'recorded change', 'recorded changes', 'alteração registada', 'alterações registadas', function (k) { return changesTo(k).length; }],
    [/\bdecisions?\b/, 'decision', 'decisions', 'decisão', 'decisões', function (k) { return (D.decisions || []).filter(function (d) { return d.component === k.name || (d.components || []).indexOf(k.name) >= 0; }).length; }],
    [/\bcomments?\b/, 'Figma comment', 'Figma comments', 'comentário no Figma', 'comentários no Figma', function (k) { return (k.figmaComments || []).length; }]
  ];
  function countOf(w) { var h = COUNTS.filter(function (x) { return x[0].test(w); })[0]; return h && { en: h[1], ens: h[2], pt: h[3], pts: h[4], of: h[5] }; }
  // "Which card can be selected with a checkbox": a kind with several members, and what sets one apart
  function vals0(p) { return Array.isArray(p.values) ? p.values : []; }
  function kindJobAny(lq) { if (/\bicons?\b.*\b(for|exist)\b/.test(lq)) return false; var m = lq.match(/^\s*(?:which|what) ([a-z]+) (?:can|lets?|shows?|has|with|that|goes|works|fits|suits|is (?:for|best|meant|made|used for))\b/), k = m && kindsNamed(m[1])[0]; return !!(k && KINDW[k].length > 1); }
  // What a component is built from, what is built from it and where it is used are told by the answers that own them, in
  // their words: a question worded another way is read into the plain one and asked of it, so no two say it differently.
  // A yes or a no the question asked for opens it. '' when that answer is about something else (a name that reads as
  // another question).
  function relationAnswer(c, which, yn) {
    var d = DOCS[c.name]; if (!d) return '';
    var h = which === 'usedby' ? systemDataAnswer('Where is ' + c.name + ' used?', 'where is ' + String(c.name).toLowerCase() + ' used?', [d])
      : componentAnswer(which === 'made' ? 'What is ' + c.name + ' built from?' : 'Which components are built from ' + c.name + '?', d);
    if (!(which === 'made' ? /is built from /.test(h) : which === 'usedby' ? /From the Products page/.test(h) : /is used by |No use of /.test(h))) return '';
    return yn ? h.replace('<p class="cc-ask-lead">', function () { return '<p class="cc-ask-lead">' + yn; }) : h;
  }
  function askedFact(q, lq) {
    var PT = LANG === 'pt', T = function (en, pt) { return PT ? pt : en; };
    var lead = function (h) { return '<p class="cc-ask-lead">' + h + '</p>'; }, line = function (h) { return '<p class="cc-ask-key">' + h + '</p>'; };
    // What the system says is quoted as it was written, never translated word by word.
    var quote = function (t) { return '<span class="cc-ask-fact">' + inline(t) + '</span>'; };
    var hits = compsNamed(q), c = hits[0] && hits[0].c, ps = productsNamed(lq);
    // "Can I use a tag as a button?": a kind stands for the first of its family
    var kindUse = lq.match(/^\s*(?:can|could|should|may|is it ok to) (?:i |we |you )?(?:use|put|have) (?:a |an |the )?([a-z]+) (?:as|for|to|in|inside|between|on|under|above|next|instead|when|with|outside)\b/), kn = kindUse && (!c || lq.indexOf(kindUse[1]) < hits[0].at) && kindsNamed(kindUse[1])[0], fam1 = kn && familyPick(kn);
    if (fam1) { c = (D.components || []).filter(function (k) { return k.name === fam1.d.name; })[0]; if (c) hits = [{ c: c, at: lq.indexOf(kn), len: kn.length }]; }
    // "Which modal to upload files": a kind and a job, so one of that kind is picked, never the family's general one unasked
    var kindJob = !c && lq.match(/^\s*(?:which|what) ([a-z]+) (?:(?:do|should|can|would|could) (?:i|we|you) (?:use|need|pick|choose|put)|(?:is )?(?:for|to|best|right|lets?|shows?))\b(.*)$/);
    if (kindJob && kindsNamed(kindJob[1]).length && terms(kindJob[2]).length) { var kr = rankComponents(q); if (kr.length && kr[0].s >= 2) return whichAnswer(q, kr); }
    // A job with no component named is the system's to answer: "which component shows a code", "component for a long comment".
    var DATAQ = /\b(differ\w*|issues?|problems?|a11y|accessib\w*|tokens?|props?|figma|changed?|used|uses|nobody|guidance|draft\w*|decisions?|most|fewest|least|pass\w*|fail\w*|open|left|missing|documented|documentation|products?|engine|icons?|checks?|checked|checking|new|latest|last|recent\w*|broken|wrong|ready|colou?rs?|radius|spacing|height|width|size|modes?|themes?)\b/;
    var jobQ = !c && !DATAQ.test(lq.replace(/\bwent wrong\b/g, '')) && !ENGINEISH.test(lq) && (/^\s*((?:which|what) (?:component|one)|(?:a |the |any )?component) (?!is\b|are\b|has\b|have\b)\w+/.test(lq) || /^\s*what (?:can|could|do|should|would) (?:i|we) use\b/.test(lq) || /^\s*(?:i|we) (?:need|want|have) (?:a way )?to (?:show|display|let|ask|enter|pick|choose|select|group|confirm|warn|tell)\b/.test(lq) || kindJobAny(lq));
    // What is needed and the component's own words are the same: "I need to show a bank card" is that component
    if (c && /^\s*(?:i|we) (?:need|want|have) (?:a way )?to (?:show|display|let|ask|enter|pick|choose|select|group|confirm)\b/.test(lq) && !DATAQ.test(lq) && DOCS[c.name] && DOCS[c.name].forWhat) return whichAnswer(q, [{ d: DOCS[c.name], s: 9 }].concat(rankComponents(q).filter(function (x) { return x.d.name !== c.name; })));
    if (jobQ) { var jr = rankComponents(q); if (jr.length && jr[0].s >= 4) return whichAnswer(q, jr); }
    if (/\bhow many\b/.test(lq) && /\b(can|should|may|allowed|maximum|at most|per)\b/.test(lq)) { var gm = guidanceAnswer(q, /\b(at most|no more than|maximum|up to|more than|never more|(only|exactly|a single) (one|two|three|\d+))\b/i); if (gm) return gm; }
    var said = nameLink;
    // Yes or no to whether it is built from others, and neither where its code could not be read whole and named none.
    var yesNo = function (k) { return (k.uses || []).length ? T('Yes. ', 'Sim. ') : k.usesUnread ? '' : T('No. ', 'Não. '); };
    var noneSaid = function (k) { return k.usesUnread ? lead(said(k.name) + T(': what it is built from is not known.', ': não se sabe com que é feito.')) + maybeMore(k, true) : lead(yesNo(k) + said(k.name) + T(' is built from none of the system’s components.', ' não usa nenhum outro componente.')); };
    // Whether one is built from another: a no is said only where the code was read whole.
    var isBuiltFrom = function (a, b) {
      var yes = (a.uses || []).indexOf(b.name) >= 0;
      if (!yes && a.usesUnread) return lead(T('It is not known whether ', 'Não se sabe se ') + said(a.name) + T(' is built from ', ' é feito com ') + said(b.name) + '.') + maybeMore(a, true);
      return lead((yes ? T('Yes. ', 'Sim. ') : T('No. ', 'Não. ')) + said(a.name) + (yes ? T(' is built from ', ' é feito com ') : T(' is not built from ', ' não é feito com ')) + said(b.name) + '.');
    };
    if (ps.length && !/\b(when|how many (users|people|customers))\b/.test(lq)) {
      var pr = ps[0], own = (pr.components || []).map(function (x) { return x.name; }), pn = esc(pr.name);
      if (c && /\b(use[sd]?|using|usage|has|have|in)\b/.test(lq)) {
        var others = (D.productList || []).filter(function (x) { return x !== pr && (x.components || []).some(function (k) { return k.name === c.name; }); }).map(function (x) { return esc(x.name); });
        return own.indexOf(c.name) >= 0 ? lead(T('Yes. ' + pn + ' uses ', 'Sim. O ' + pn + ' usa ') + said(c.name) + '.')
          : lead(T('No. ' + pn + ' does not use ', 'Não. O ' + pn + ' não usa ') + said(c.name) + '.') + (others.length ? line(T('Used by ', 'Usado por ') + others.join(', ') + '.') : '');
      }
      if (!c && /\bversion\b/.test(lq) && !pr.uses && pr.installs) return lead(pn + T(' names no version of the system.', ' não indica nenhuma versão do sistema.')) + line(installedAs(pr) + '.');
      if (!c && /\bversion\b/.test(lq) && pr.uses) return lead(pn + T(' is on version ', ' está na versão ') + pill(pr.uses) + '.') + (pr.latest ? line(pr.behind || pr.latest !== pr.uses ? T('The latest is ', 'A mais recente é ') + pill(pr.latest) + '.' : T('That is the latest.', 'É a mais recente.')) : '');
      if (!c && /\b(what|which|list|components?)\b/.test(lq) && /\b(use[sd]?|using|components?)\b/.test(lq) && !/\bversion\b/.test(lq)) return own.length ? lead(pn + T(' uses ' + own.length + ' components.', ' usa ' + own.length + ' componentes.')) + namesLine(own) : '';
    }
    if (!c && /\bhow many (apps?|applications?|products?|sites?|projects?)\b/.test(lq) && (D.productList || []).length) return lead(T(D.productList.length + (D.productList.length === 1 ? ' product uses ' : ' products use ') + esc(SYS) + '.', D.productList.length + (D.productList.length === 1 ? ' produto usa ' : ' produtos usam ') + esc(SYS) + '.')) + line(D.productList.map(function (x) { return esc(x.name); }).join(', ') + '.');
    if (c) {
      var name = said(c.name), api = c.api || {}, props = api.props || [], doc = DOCS[c.name], log = changesTo(c);
      var rest = splitName(q).replace(new RegExp('\\b(' + reEsc(splitName(String(c.name))) + '|' + (kn ? kn + '|' : '') + reEsc(String(c.name).toLowerCase()) + ')(s|es)?\\b', 'g'), ' ');
      var restT = terms(rest).concat(words(rest).map(function (w) { return w.replace(/s$/, ''); })).concat(/\bmore than one\b|\bseveral\b/.test(rest) ? ['multiple', 'multi'] : [], /\b(limits?|range|earliest|latest date)\b/.test(rest) ? ['min', 'max'] : [], /\b(sides?|where|which end)\b/.test(rest) ? ['position', 'alignment'] : []), prop = props.filter(function (p) { var w = terms(splitName(p.name)); return w.length && w.every(function (x) { return restT.indexOf(x) >= 0; }); }).sort(function (a, b) { return b.name.length - a.name.length; })[0];
      // Built with, or used inside: who is inside whom is told by the side of the verb the component stands on.
      var BUILT = /\b(uses?|using|contains?|containing|includes?|including|depends? on|rel(?:y|ies) on|needs?|nests?|embeds?|has|have|holds?|wraps?|(?:made|built|composed|make up|consists?) ?(?:of|from|with|out of|on)?|comes? with)\b/;
      var pv = lq.search(BUILT), cAt = hits[0].at, others1 = /\b(any|other|another|which|what|some|more) (other )?(components?|parts|pieces|building blocks)\b|\b(any|some)thing (else|inside|in it)\b|\bparts of the system\b/;
      if (pv >= 0 && !/\b(tokens?|colou?rs?|fonts?|spacing|icons?|props?|events?|slots?|sizes?|products?|apps?|differences?|issues?|problems?|decisions?|variants?|states?|options?|roles?)\b/.test(rest)) {
        var ins = c.uses || [];
        if (pv < cAt && /^\s*(and |so )?(which|what|how many)( other)? (components?|ones|parts)\b/.test(lq) && !/\b(does|do|is|are)\b/.test(lq.slice(0, cAt)) ) {
          var holders = builtFrom(c.name);
          var rU = relationAnswer(c, HOLDS.test(q) ? 'heldby' : 'usedby'); if (rU) return rU;
          return holders.length ? lead(T(holders.length + (holders.length === 1 ? ' component uses ' : ' components use '), holders.length + (holders.length === 1 ? ' componente usa ' : ' componentes usam ')) + name + '.') + namesLine(holders) : lead(T('No component uses ', 'Nenhum componente usa ') + name + '.');
        }
        var tail = lq.slice(cAt), tv = tail.search(BUILT);
        if (tv > 0 && (others1.test(lq) || /^\s*(what|which)\b.*\b(contain|include|depend|rely|made|built|composed|consist)/.test(lq))) {
          var yn = /^\s*(is|are|does|do)\b/.test(lq);
          var rM = relationAnswer(c, 'made', yn ? yesNo(c) : ''); if (rM) return rM;
          return ins.length ? lead((yn ? T('Yes. ', 'Sim. ') : '') + name + T(' is built from ' + ins.length + (ins.length === 1 ? ' component.' : ' components.'), ' é feito com ' + ins.length + (ins.length === 1 ? ' componente.' : ' componentes.'))) + namesLine(ins) + maybeMore(c)
            : yn || c.usesUnread ? noneSaid(c) : lead(name + T(' is built from none of the system’s components.', ' não usa nenhum outro componente.'));
        }
        // "Does the link modal contain a date picker": what it holds is matched by the words, whichever component that is
        if (tv > 0 && /^\s*(does|do|is|are)\b/.test(lq)) {
          var partW = terms(splitName(tail.slice(tv).replace(BUILT, ' '))).filter(function (w) { return !GENERIC[w] || w === 'text'; }), kindIn = ins.filter(function (n) { var nw = terms(splitName(n)); return partW.length && partW.every(function (w) { return nw.indexOf(w) >= 0; }); });
          if (kindIn.length) return lead(T('Yes. ', 'Sim. ') + name + T(' is built from ', ' é feito com ') + kindIn.map(said).join(', ') + '.');
        }
      }
      if (/\b(which|what) (components?|ones)\b.*\b(use|uses|using|used|contain\w*|nest\w*|include\w*|built (with|from|on|of)|made (of|with|from))\b/.test(lq) && lq.search(/\b(which|what) (components?|ones)\b/) <= hits[0].at) {
        var inside = builtFrom(c.name);
        var rI = relationAnswer(c, HOLDS.test(q) ? 'heldby' : 'usedby'); if (rI) return rI;
        return inside.length ? lead(T(inside.length + (inside.length === 1 ? ' component uses ' : ' components use '), inside.length + (inside.length === 1 ? ' componente usa ' : ' componentes usam ')) + name + '.') + namesLine(inside) : lead(T('No component uses ', 'Nenhum componente usa ') + name + '.');
      }
      var howM = !hits[1] && lq.match(/\bhow many (.+?) (does|do|has|have|did|are|is|were|in|on|for)\b/), cnt = howM && countOf(howM[1]);
      if (cnt) { var nOf = cnt.of(c); return lead(name + T(' has ', ' tem ') + nOf + ' ' + (nOf === 1 ? T(cnt.en, cnt.pt) : T(cnt.ens, cnt.pts)) + '.'); }
      if (/^\s*(does|do|is|are)\b.*\b(match\w*|same|in sync|agree\w*)\b/.test(lq) && /\bfigma|code|design\b/.test(lq)) { var dn = (c.differences || []).length; return dn ? lead(T('No. ', 'Não. ') + name + T(' differs from Figma in ' + dn + (dn === 1 ? ' place.' : ' places.'), ' difere do Figma em ' + dn + (dn === 1 ? ' ponto.' : ' pontos.'))) + '<ul class="cc-ask-key">' + c.differences.slice(0, 3).map(function (x) { return '<li>' + quote(String(x.plain || x.what)) + '</li>'; }).join('') + '</ul>' : lead(T('Yes. ', 'Sim. ') + name + T(' matches Figma.', ' coincide com o Figma.')); }
      if (/\b(use[sd]?|contain\w*|include\w*|made (of|from|with)|built (of|from|with)|need\w*)\b.*\b(any |another |some |other )+(other )?components?\b/.test(lq)) { var inn = (c.uses || []), rN = relationAnswer(c, 'made', yesNo(c)); if (rN) return rN; return inn.length ? lead(T('Yes. ', 'Sim. ') + name + T(' is built from ' + inn.length + (inn.length === 1 ? ' component.' : ' components.'), ' é feito com ' + inn.length + (inn.length === 1 ? ' componente.' : ' componentes.'))) + namesLine(inn) + maybeMore(c) : noneSaid(c); }
      var longP = !prop && !hits[1] && /\b(which|what|values?|options?|can)\b/.test(lq) && props.filter(function (p) { return vals0(p).length > 1; }).map(function (p) { var w = terms(splitName(p.name)), n = w.filter(function (x) { return restT.indexOf(x) >= 0; }).length; return { p: p, n: n, miss: w.length - n }; }).filter(function (x) { return x.n >= 2 && x.miss <= 1; }).sort(function (a, b) { return b.n - a.n || a.miss - b.miss; })[0];
      // "Can it show a QR code": a prop that holds most of what is asked, by two words or more
      var holdsP = !prop && !longP && !hits[1] && /^\s*(can|does|could|is it possible)\b/.test(lq) && props.map(function (p) { var w = terms(splitName(p.name)); return { p: p, n: w.filter(function (x) { return restT.indexOf(x) >= 0; }).length, w: w.length }; }).filter(function (x) { return x.n >= 2 && x.w - x.n <= 1; }).sort(function (a, b) { return b.n - a.n; })[0];
      if (holdsP) return lead(T('Yes. ', 'Sim. ') + name + T(' has ', ' tem ') + pill(holdsP.p.name) + '.');
      if (longP) return lead(name + T(' has ' + longP.p.values.length + ' options for ', ' tem ' + longP.p.values.length + ' opções para ') + pill(longP.p.name) + ': ' + longP.p.values.map(pill).join(', ') + '.');
      var SIZEW = { small: 's', medium: 'm', large: 'l', 'extra small': 'xs', 'extra large': 'xl' }, wantS = /\b(come|comes|available|have|has|exist|is there|be|a)\b/.test(rest) && (rest.match(/\bextra (small|large)\b|\b(small|medium|large)\b/) || [])[0], sizeP = wantS && props.filter(function (p) { return /size$/i.test(p.name) && (p.values || []).length; })[0];
      if (sizeP && /^\s*(does|is|can|do)\b/.test(lq)) { var okS = sizeP.values.some(function (v) { return String(v).toLowerCase() === SIZEW[wantS] || String(v).toLowerCase() === wantS; }); return lead((okS ? T('Yes. ', 'Sim. ') : T('No. ', 'Não. ')) + name + T(' comes in ', ' existe em ') + sizeP.values.map(pill).join(', ') + '.'); }
      if (/\bhow long\b/.test(lq)) { var timeP = props.filter(function (p) { return /(time|duration|delay|timeout)$/i.test(p.name); })[0]; if (timeP) return lead(name + T(' has ', ' tem ') + pill(timeP.name) + T(' for that', ' para isso') + (timeP.default != null && timeP.default !== '' ? T('. The default is ', '. Por omissão é ') + pill(String(timeP.default)) : '') + '.'); }
      var ending = !hits[1] && !(prop && vals0(prop).length > 1) && lq.match(/\b(?:which|what) ([a-z]+?)s? (?:does|do|can|has|have|is|are|exist)\b/);
      var sideP = /\b(which|what) sides?\b|\bwhere (can|does|do) the\b.*\bgo\b/.test(lq) && props.filter(function (p) { return (p.values || []).some(function (v) { return /^(left|right|start|end|top|bottom)$/i.test(v); }); });
      if (sideP && sideP.length) return lead(name + T(' has ' + sideP[0].values.length + ' options for ', ' tem ' + sideP[0].values.length + ' opções para ') + pill(sideP[0].name) + ': ' + sideP[0].values.map(pill).join(', ') + '.');
      if (ending) { var ep = props.filter(function (p) { return (p.values || []).length && stemW(terms(splitName(p.name)).slice(-1)[0] || '') === stemW(terms(ending[1])[0] || ''); }); if (ep.length === 1) prop = ep[0]; if (ep.length === 1) return lead(name + T(' has ' + prop.values.length + ' options for ', ' tem ' + prop.values.length + ' opções para ') + pill(prop.name) + ': ' + prop.values.map(pill).join(', ') + '.') + (prop.default != null ? line(T('The default is ', 'Por omissão é ') + pill(prop.default) + '.') : ''); }
      var many = lq.match(/\bhow many (props?|properties|events?|slots?)\b/);
      if (many) { var mk = /^prop/.test(many[1]) ? 'props' : /^ev/.test(many[1]) ? 'events' : 'slots', ml = (api[mk] || []).map(function (x) { return x.name || x; }); return lead(name + T(' has ', ' tem ') + ml.length + ' ' + (PT ? { props: 'props', events: 'eventos', slots: 'slots' }[mk] : ml.length === 1 ? mk.slice(0, -1) : mk) + '.') + (ml.length ? line(ml.map(pill).join(' ')) : ''); }
      if (hits.length === 2 && tv > 0 && /^\s*(does|do)\b/.test(lq)) return isBuiltFrom(c, hits[1].c);
      if (hits.length === 2 && /\b(inside|within|in|part of|contain\w*|include\w*|use[sd]?|(made|built) (with|from|of|on))\b/.test(lq) && /^\s*(is|are|does|do)\b/.test(lq)) {
        var outer = /\b(contain\w*|include\w*|use|uses|(made|built) (with|from|of|on))\b/.test(lq) && !/\bused\b/.test(lq) ? hits[0].c : hits[1].c, inner = outer === hits[0].c ? hits[1].c : hits[0].c;
        return isBuiltFrom(outer, inner);
      }
      if (/\b(use[sd]?|using)\b.*\banywhere\b/.test(lq)) {
        var inC = builtFrom(c.name), inPr = (c.usage || []).map(function (u) { return esc(u.name); });
        return inC.length || inPr.length ? lead(T('Yes. ', 'Sim. ') + name + T(' is used.', ' é usado.')) + (inPr.length ? line(inPr.join(', ') + '.') : '') + (inC.length ? namesLine(inC) : '') : lead(T('No. No product or component uses ', 'Não. Nenhum produto ou componente usa ') + name + '.');
      }
      if (/\b(apps?|applications?|sites?|projects?)\b|\bhow many products?\b|\b(which|what|which of our|any) products? (has|have)\b|\b(which|what) product uses\b/.test(lq) && !ps.length && (D.productList || []).length) {
        var inP = (c.usage || []).map(function (u) { return esc(u.name); });
        return inP.length ? lead(name + T(inP.length === 1 ? ' is used by 1 product.' : ' is used by ' + inP.length + ' products.', inP.length === 1 ? ' é usado por 1 produto.' : ' é usado por ' + inP.length + ' produtos.')) + line(inP.join(', ') + '.') : lead(T('No product uses ', 'Nenhum produto usa ') + name + '.');
      }
      if (/\b(required|mandatory|optional|necessary|need|needs)\b/.test(lq) && (prop || /\bprops?\b|\bneeds? anything\b/.test(lq)) && props.some(function (p) { return p.required != null; })) {
        if (prop) return lead(prop.required ? T('Yes. ', 'Sim. ') + pill(prop.name) + T(' is required in ', ' é obrigatório em ') + name + '.' : T('No. ', 'Não. ') + pill(prop.name) + T(' is optional in ', ' é opcional em ') + name + '.');
        var must = props.filter(function (p) { return p.required; });
        return must.length ? lead(name + T(' needs ' + must.length + (must.length === 1 ? ' prop.' : ' props.'), ' precisa de ' + must.length + (must.length === 1 ? ' prop.' : ' props.'))) + line(must.map(function (p) { return pill(p.name); }).join(' ')) : lead(name + T(' needs no props to work.', ' não precisa de props para funcionar.'));
      }
      // Who added what, and what changed in a month: the change named, never the component's card.
      if (log.length && !/\bdecid/.test(lq)) {
        var month = MONTHS.map(function (m, i) { return new RegExp('\\b' + m + '\\b').test(lq) ? i : -1; }).filter(function (i) { return i >= 0; })[0];
        var day = function (e) { return esc(dayOf(e.date)); }, by = function (e) { return esc(String(e.by || '').replace(/^Done by\s*/, '')); };
        var item = function (e) { return '<li>' + day(e) + ' · ' + quote(String(e.subject || '').replace(/^#\d+\s*-\s*/, '')) + (e.by ? ' (' + by(e) + ')' : '') + '</li>'; };
        if (month != null && /\b(happen\w*|chang\w*|new|did|done|updat\w*)\b/.test(lq)) {
          var monthly = log.filter(function (e) { return new Date(e.date).getUTCMonth() === month; }), mName = T(MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1), ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][month]);
          return monthly.length ? lead(name + T(' changed ' + monthly.length + (monthly.length === 1 ? ' time' : ' times') + ' in ' + mName + '.', ' mudou ' + monthly.length + (monthly.length === 1 ? ' vez' : ' vezes') + ' em ' + mName + '.')) + '<ul class="cc-ask-key cc-ask-data">' + monthly.map(item).join('') + '</ul>' : lead(name + T(' did not change in ' + mName + '.', ' não mudou em ' + mName + '.'));
        }
        if ((/\b(who|when)\b/.test(lq) || /\b(latest|last|newest) changes?\b/.test(lq)) && /\b(add\w*|introduc\w*|made|make|chang\w*|creat\w*|put|remov\w*|renam\w*|built|mov\w*|start\w*|became|turned|updat\w*)\b/.test(lq)) {
          var asked = terms(rest).filter(function (w) { return !/^(who|when|add|introduc|made|chang|put|remov|last|time|latest|option|component|updat|edit|modif|touch|notification)$/.test(stemW(w)) && !GENERIC[w]; });
          var best = asked.length ? log.map(function (e) { var t = terms(String(e.subject || '')); return { e: e, n: asked.filter(function (w) { return t.indexOf(w) >= 0; }).length }; }).sort(function (a, b) { return b.n - a.n; })[0] : null;
          if (!asked.filter(function (w) { return !/^(latest|newest)$/.test(w); }).length && /\b(last|latest|newest|recently|who)\b/.test(lq)) return /\b(versions?|releases?)\b/.test(lq) && (log = log.filter(function (e) { return e.release; }).concat(log))[0].release ? (ctx.written = ctx.exact = true, '') + lead(name + T(' last changed in ', ' mudou pela última vez na versão ') + '<span class="cc-ask-fact">' + esc(log[0].release) + '</span>' + T(', on ', ', a ') + day(log[0]) + '.') + (log[0].subject ? line(quote(String(log[0].subject))) : '') : lead((log[0].by ? by(log[0]) + T(' made the last change to ', ' fez a última alteração a ') : T('The last change to ', 'A última alteração a ')) + name + T(', on ', ', a ') + day(log[0]) + ', ' + esc(whereSaid(log[0])) + (log[0].release ? T(', in version ', ', na versão ') + esc(String(log[0].release).replace(/^v/, '')) : '') + '.') + (log[0].subject ? line(quote(String(log[0].subject))) : '');
          if (best && best.n && best.n / asked.length >= 0.5) return lead((best.e.by ? by(best.e) + T(', on ', ', a ') : T('On ', 'A ')) + day(best.e) + '.') + (best.e.subject ? line(quote(String(best.e.subject))) : '');
        }
      }
      // Why it was decided, when a decision about it names what is asked
      if (/\b(why|who decided|not allowed|allowed)\b/.test(lq) && !/\bhow many\b/.test(lq)) { var dn = decisionNamed(q, c, 1); if (dn) return dn; }
      var diffs = c.differences || [], word = function (d) { return terms(String(d.what || '')); };
      if (diffs.length && /\bfigma\b/.test(lq) && /\bcode\b/.test(lq)) { var df = diffs.filter(function (d) { return word(d).some(function (w) { return restT.indexOf(w) >= 0; }); })[0]; if (df) return lead(T('They differ on ', 'Diferem em ') + '<span class="cc-ask-fact">' + esc(df.what) + '</span>.') + line(quote(df.plain || df.what)) + (df.todo ? line(quote(df.todo)) : ''); }
      if (/\brole\b/.test(lq) && /\b(what|which|aria|role of)\b/.test(lq) && (c.role || (c.a11y || {}).role)) return lead(name + T(' has the role ', ' tem o papel ') + pill(c.role || c.a11y.role) + '.');
      if (/\b(anything|something|nothing|what'?s|what is|is there) (is )?(still )?(wrong|broken|off|open|left|outstanding)\b|\bcommon mistakes?\b|\bmistakes?\b|\bcommon errors?\b|\b(errors?|issues?|problems?) (common )?(with|has|in)\b/.test(lq) && !/\b(a11y|accessib\w*|contrast|focus)\b/.test(lq)) {
        var mist = doc && doc.bullets ? doc.bullets('Mistakes made with it') : [], a11 = c.a11yFindings || [], onlyM = /\bmistakes?\b|\bcommon\b/.test(lq);
        var say = onlyM ? [] : diffs.concat(a11).map(function (d) { return d.plain || d.what; }), total = say.length;
        if (onlyM && mist.length) return lead(T('Common mistakes with ', 'Erros comuns com ') + name + '.') + '<ul class="cc-ask-key">' + mist.map(function (m) { return '<li>' + quote(m) + '</li>'; }).join('') + '</ul>';
        if (!onlyM) return total ? lead(T('Yes. ' + total + (total === 1 ? ' thing is' : ' things are') + ' open on ', 'Sim. Há ' + total + (total === 1 ? ' coisa' : ' coisas') + ' por resolver em ') + name + '.') + '<ul class="cc-ask-key">' + say.map(function (m) { return '<li>' + quote(m) + '</li>'; }).join('') + '</ul>'
          : lead(T('No. Nothing is open on ', 'Não. Nada está por resolver em ') + name + '.');
      }
      // May I use it for this? Its own guidance decides, on the words it shares with what is asked.
      var forM = lq.replace(/\bnext to (each other|one another)\b/, 'side by side').match(/\b(?:can|could|should|may|is it ok to) (?:i |we |you )?(?:use|put|have)\b[\s\S]*?\b(?:for|as|to)\b\s+(.{4,})$/);
      if (!forM && /^\s*(can|could|should|may|is it ok to) (i |we |you )?(put|place|have|use)\b/.test(lq)) forM = [0, rest.replace(/^\s*(can|could|should|may|is it ok to) (i |we |you )?(put|place|have|use)\b/, ' ').replace(/\b(one|two|three|more|each|other)\b/g, ' ')];
      if (!forM && /^\s*(can|could|should|shouldn'?t|may|is|are|am i|would it|why (can'?t|cannot|should(n'?t| not)?|not)|do i)\b/.test(lq) && /\b(use[sd]?|using|put|place[d]?|go|goes|sit|appear|allowed|ok|okay|suitable|fine|meant|made|right|good)\b/.test(rest) && !/\b(used by|used in any|anywhere|product|figma)\b/.test(lq) && !prop && !props.some(function (p) { return (Array.isArray(p.values) ? p.values : []).some(function (v) { return String(v).length >= 4 && words(rest).indexOf(String(v).toLowerCase()) >= 0; }); })) forM = [0, rest.replace(/\b(can|could|should|shouldn'?t|may|is|are|am|would|why|can'?t|cannot|not|do|it|be|i|we|you|use[sd]?|using|put|placed?|go|goes|sit|appear|allowed|ok|okay|fine|right|good|suitable|meant|made|a|an|the)\b/g, ' ').trim()];
      if (forM && doc && doc.bullets && plainWords(forM[1]).length) {
        var ownW = plainWords(splitName(c.name)), ft = plainWords(forM[1]).filter(function (w) { return ownW.indexOf(w) < 0 && !/^(inside|within|into|another|other|second|same|together|one|two)$/.test(w); }), near = function (ls) { return ls.map(function (l) { var t = plainWords(l); return { l: l, n: ft.filter(function (w) { return t.indexOf(w) >= 0; }).length }; }).filter(function (x) { return ft.length && x.n && x.n / ft.length >= 0.5; }).sort(function (a, b) { return b.n - a.n; })[0]; };
        var no = near(doc.bullets('When not to use it').concat(doc.bullets('Mistakes made with it'), doc.bullets('Rules').filter(function (l) { return /\b(not|never|avoid|only)\b/i.test(l); }))), yes = near(doc.bullets('When to use it').concat([doc.forWhat || '']).filter(Boolean));
        // Told no, the person still has the need: the component the guidance or the list of needs gives it, when that is clear.
        var inst = no && needHits(forM[1]), other = inst && inst.s >= 0.4 && inst.hits[0].d.name !== c.name && !/[;:.,] *(instead,? )?use\b/i.test(no.l) ? inst.hits[0].d.name : '';
        if (no && (!yes || no.n >= yes.n)) { var alt = insteadOf(no.l, c.name); return lead(alt.length ? T('No. Use ', 'Não. Usa ') + alt.map(pillLink).join(T(' or ', ' ou ')) + '.' : T('No, not ', 'Não uses ') + name + T(' for that.', ' para isso.')) + ruleBlock(c.name, [inline(no.l)]) + (other ? line(T('For that, use ', 'Para isso, usa ') + pillLink(other) + '.') : ''); }
        // A yes needs the words of the need too, the everyday ones with them: "the main action" is not "an action that destroys data"
        var need2 = splitName(forM[1]).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function (w) { return w.length > 3 && ownW.indexOf(w) < 0 && !/^(this|that|with|when|from|into|inside|another|other|some|used|using|have|does|there|their|them|people|person|user|users|someone|something|show|make)$/.test(w); }).map(stemW), said2 = yes ? splitName(yes.l).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').map(stemW) : [];
        if (yes && (!need2.length || need2.filter(function (w) { return said2.indexOf(w) >= 0; }).length / need2.length > 0.5)) return lead(T('Yes, ', 'Sim, ') + name + T(' is made for that.', ' serve para isso.')) + ruleBlock(c.name, [inline(yes.l)]);
      }
      // One prop's values, by the prop's name or by a value of it.
      var vals = function (p) { return (Array.isArray(p.values) ? p.values : String(p.values || '').split(/,\s*/)).filter(Boolean).map(String); };
      var opts = function (p) { return line(T('It takes ', 'Aceita ') + vals(p).map(pill).join(' ') + (p.default != null && p.default !== '' ? T('. The default is ', '. Por omissão é ') + pill(String(p.default)) : '') + '.'); };
      if (prop && vals(prop).length > 1 && !/\b(who|when|why|where|default|chang\w*|figma|code|token|padding|height|width)\b/.test(lq)) return lead(name + T(' has ' + vals(prop).length + ' options for ', ' tem ' + vals(prop).length + ' opções para ') + pill(prop.name) + (vals(prop).length <= 6 ? ': ' + vals(prop).map(pill).join(', ') + '.' : '.')) + (vals(prop).length <= 6 ? (prop.default ? line(T('The default is ', 'Por omissão é ') + pill(String(prop.default)) + '.') : '') : opts(prop));
      if (/\b(can|does|do|is there|have|has|support\w*|show)\b/.test(lq) && !/\b(when|why|who)\b/.test(lq)) {
        var vp = props.map(function (p) { return { p: p, v: vals(p).filter(function (v) { return v.length >= 4 && new RegExp('\\b' + reEsc(v.toLowerCase()) + 's?\\b').test(rest); })[0] }; }).filter(function (x) { return x.v; })[0];
        if (vp) return lead(T('Yes. ', 'Sim. ') + name + T(' has it: ', ' tem: ') + pill(vp.p.name) + ' ' + pill(vp.v) + '.') + opts(vp.p);
        if (prop && prop.type !== 'boolean' && /^\s*(is there|does \w+ (have|support))\b/.test(lq)) return lead(T('Yes. ', 'Sim. ') + name + T(' has ', ' tem ') + props.filter(function (p) { return p === prop || (/^(min|max)$/.test(prop.name) && /^(min|max)$/.test(p.name)); }).map(function (p) { return pill(p.name); }).join(T(' and ', ' e ')) + '.');
        if (prop && prop.type === 'boolean' && (PT ? /\b(can|does|do|is there|has)\b/ : /^\s*(can|does|do|is there)\b/).test(lq)) return lead(T('Yes. ', 'Sim. ') + name + T(' has ', ' tem ') + pill(prop.name) + '.') + line(T('It is on or off', 'Liga-se ou desliga-se') + (prop.default != null && prop.default !== '' ? T(', by default ', ', por omissão ') + pill(String(prop.default)) : '') + '.');
      }
      return '';
    }
    if (/\bwho decided\b|\bwhy (did|do|does|is|are|can'?t|not)\b|\bwhat did we decide\b/.test(lq)) { var d0 = decisionNamed(q, null, 2); if (d0) return d0; }
    // A person the data names: what they decided. Anything else about a person is not here to be told.
    var who = {}; (D.decisions || []).concat.apply(D.decisions || [], (D.components || []).map(function (k) { return k.changelog || []; })).forEach(function (e) { var n = String(e.by || '').replace(/^Done by\s*/, ''); if (n.length > 3) who[n] = 1; });
    var person = Object.keys(who).filter(function (n) { return lq.indexOf(n.toLowerCase()) >= 0; })[0];
    if (person) {
      var theirs = (D.decisions || []).filter(function (d) { return d.by === person; });
      if (/\bdecid\w*|\bdecisions?\b/.test(lq)) return theirs.length ? lead(esc(person) + T(' recorded ' + theirs.length + (theirs.length === 1 ? ' decision.' : ' decisions.'), ' registou ' + theirs.length + (theirs.length === 1 ? ' decisão.' : ' decisões.'))) + '<ul class="cc-ask-key cc-ask-data">' + theirs.map(function (d) { return '<li>' + quote(d.what || d.title) + '</li>'; }).join('') + '</ul>' : lead(T('No decision by ', 'Nenhuma decisão de ') + esc(person) + T(' is recorded.', ' está registada.'));
      if (!/\b(chang\w*|did|done|made|commit\w*|work\w*|edit\w*|add\w*)\b/.test(lq)) { ctx.none = true; return noneAnswer(q, []); }
    }
    var mon = !c && MONTHS.map(function (m, i) { return new RegExp('\\b' + m + '\\b').test(lq) ? i : -1; }).filter(function (i) { return i >= 0; })[0];
    if (mon != null && mon !== false && /\b(components?|what)\b/.test(lq) && /\b(chang\w*|updat\w*|touched|new|edited)\b/.test(lq)) {
      var newest = 0; (D.components || []).forEach(function (k) { (k.changelog || []).forEach(function (e) { var t = +new Date(e.date); if (new Date(t).getUTCMonth() === mon && t > newest) newest = t; }); });
      var yr = new Date(newest).getUTCFullYear(), inMon = newest ? (D.components || []).filter(function (k) { return (k.changelog || []).some(function (e) { var t = new Date(e.date); return t.getUTCMonth() === mon && t.getUTCFullYear() === yr; }); }).map(function (k) { return k.name; }) : [], mNm = MONTHS[mon].charAt(0).toUpperCase() + MONTHS[mon].slice(1);
      return inMon.length ? lead(T(inMon.length + (inMon.length === 1 ? ' component' : ' components') + ' changed in ' + mNm + ' ' + yr + '.', inMon.length + (inMon.length === 1 ? ' componente mudou' : ' componentes mudaram') + ' no mês ' + (mon + 1) + ' de ' + yr + '.')) + namesLine(inMon) : lead(T('No component changed in ' + mNm + '.', 'Nenhum componente mudou nesse mês.'));
    }
    if (!c && typeof D.codeOnly === 'number' && /\bcomponents?\b/.test(lq) && /\bonly (in|exist in) (the )?code\b|\bnot in figma\b|\bmissing (in|from) figma\b/.test(lq) && !/\b(engine|checks?|handl\w*)\b/.test(lq)) return lead(T(D.codeOnly + ' components are only in the code, not in Figma.', D.codeOnly + ' componentes só existem no código, não no Figma.'));
    // Which component has most, or fewest, of what can be counted
    var top = !c && lq.match(/\b(?:which|what) (?:is (?:the )?)?components?\b.*?\b(?:the )?(most|more|fewest|least|less|highest number of|lowest number of)\b (.+)$/);
    if (top && !/\bused\b|\bcomplex|\bpopular/.test(top[2])) {
      var by = !(/^props?\b/.test(top[2]) && !/few|least|less|low/.test(top[1])) && countOf(top[2].replace(/\bthan\b.*$/, ''));
      if (by) {
        var least = /few|least|less|low/.test(top[1]), rankd = shownComponents().map(function (n) { var k = (D.components || []).filter(function (x) { return x.name === n; })[0]; return k && { n: n, v: by.of(k) }; }).filter(Boolean).sort(function (a, b) { return least ? a.v - b.v : b.v - a.v; }).slice(0, 5);
        if (rankd.length) return lead(said(rankd[0].n) + T(least ? ' has the fewest: ' : ' has the most: ', least ? ' é o que tem menos: ' : ' é o que tem mais: ') + rankd[0].v + ' ' + (rankd[0].v === 1 ? T(by.en, by.pt) : T(by.ens, by.pts)) + '.') + '<ul class="cc-ask-key cc-ask-data">' + rankd.slice(1).map(function (x) { return '<li>' + said(x.n) + ' ' + x.v + '</li>'; }).join('') + '</ul>';
      }
    }
    // A change asked by what it did, with no component named by its whole name: the one recorded change that says it
    var didIt = !c && lq.match(/^\s*(?:who|when)\b(?: was| were| did)?(?: (?:we|you|they|someone))? (.+)$/);
    if (didIt && /\b(renam\w*|add\w*|remov\w*|fix\w*|chang\w*|creat\w*|replac\w*|mov\w*|updat\w*|introduc\w*|migrat\w*|made)\b/.test(lq)) {
      var dw = Array.from(new Set(terms(didIt[1]).map(stemW))).filter(function (w) { return !/^(who|when|did|last|time)$/.test(w); }), seenC = {}, bestC = null;
      if (dw.length >= 2) (D.components || []).forEach(function (k) { (k.changelog || []).forEach(function (e) {
        var es = terms(splitName(String(e.subject || ''))).map(stemW), n = dw.filter(function (w) { return es.indexOf(w) >= 0; }).length / dw.length;
        if (n >= 0.75 && (!bestC || n > bestC.n || (n === bestC.n && String(e.date) > String(bestC.e.date)))) bestC = { n: n, e: e, c: k }; }); });
      if (bestC) return lead(esc(String(bestC.e.by || T('Someone', 'Alguém')).replace(/^Done by\s*/, '')) + T(', on ', ', a ') + esc(dayOf(bestC.e.date)) + '.') + line(quote(String(bestC.e.subject)));
    }
    // Which component changed last, and which ones every product uses
    if (/\b(which|what) components?\b.*\bchanged?\b.*\b(last|latest|recent\w*)\b/.test(lq) && !ps.length) {
      var lastC = (D.components || []).map(function (k) { return { name: k.name, e: changesTo(k)[0] }; }).filter(function (k) { return k.e; }).sort(function (a, b) { return Date.parse(b.e.date) - Date.parse(a.e.date); })[0];
      if (lastC) return lead(said(lastC.name) + T(' changed last, on ', ' foi o último a mudar, a ') + esc(dayOf(lastC.e.date)) + ', ' + esc(whereSaid(lastC.e)) + '.') + (lastC.e.subject ? line(quote(String(lastC.e.subject))) : '');
    }
    if (/\b(both|all|every|each)( of)?( our| the)? products?\b/.test(lq) && /\bcomponents?\b/.test(lq) && /\b(use|uses|share|have)\b/.test(lq) && (D.productList || []).length > 1) {
      var shared = (D.components || []).filter(function (k) { return D.productList.every(function (p) { return (p.components || []).some(function (x) { return x.name === k.name; }); }); }).map(function (k) { return k.name; });
      return shared.length ? lead(T(shared.length + (shared.length === 1 ? ' component is' : ' components are') + ' in every product.', shared.length + (shared.length === 1 ? ' componente está' : ' componentes estão') + ' em todos os produtos.')) + namesLine(shared) : lead(T('No component is in every product.', 'Nenhum componente está em todos os produtos.'));
    }
    // ---- tokens
    var tokens = (D.allVars || []).filter(function (v) { return v.var; }), tok = function (v) { return '<code class="cc-name cc-ask-pill">' + esc(v.var) + '</code>'; };
    var row = function (v) { return '<dt>' + tok(v) + '</dt><dd>' + esc((v.values || []).filter(function (x, i, a) { return x != null && a.indexOf(x) === i; }).join(' / ')) + '</dd>'; };
    var table = function (vs) { return '<dl class="cc-ask-kv cc-ask-key">' + vs.map(row).join('') + '</dl>'; };
    var size = lq.match(/(^|[^\w-])(\d+(?:\.\d+)?)\s?(px|rem|em|ms)\b/);
    if (size && /\b(tokens?|variables?)\b/.test(lq) && !/\bcomponents?\b/.test(lq)) {
      var want = size[2] + size[3], holds = tokens.filter(function (v) { return (v.values || []).some(function (x) { var s = String(x).toLowerCase(); return s === want || (size[3] === 'px' && s === size[2] && !/weight|opacity|z-?index|line-?height/i.test(String(v.figma))); }); });
      var sort1 = (lq.match(/\b(gap|spacing|radius|padding|margin|font|border|height|width|shadow|blur|colou?r|background|text)s?\b/) || [])[1], named = function (v) { return String(v.figma || v.var).toLowerCase(); }, ofSort = sort1 && holds.filter(function (v) { return named(v).indexOf(sort1) >= 0; });
      if (sort1 && !ofSort.length) ofSort = holds.filter(function (v) { return terms(splitName(named(v))).indexOf(terms(sort1)[0]) >= 0; });
      if (ofSort && ofSort.length) { ofSort.sort(function (a, b) { return String(a.figma).length - String(b.figma).length; }); holds = ofSort; }
      return holds.length ? lead(T(holds.length + (holds.length === 1 ? ' token is ' : ' tokens are '), holds.length + (holds.length === 1 ? ' token vale ' : ' tokens valem ')) + pill(want) + '.') + table(holds) : lead(T('No token is ', 'Nenhum token vale ') + pill(want) + '.');
    }
    var named = (D.allVars || []).filter(function (v) { return new RegExp('(^|[^\\w/-])(' + reEsc(String(v.figma).toLowerCase()) + (v.var ? '|' + reEsc(String(v.var).toLowerCase()) : '') + ')($|[^\\w/-])').test(lq); }).sort(function (a, b) { return b.figma.length - a.figma.length; })[0];
    if (named && /\b(which|what|how many) components?\b/.test(lq) && /\b(use|uses|using|used|with|have|has)\b/.test(lq)) {
      var byT = ((D.tokenUsesFigma || {})[named.figma] || []).slice();
      (D.components || []).forEach(function (k) { if (byT.indexOf(k.name) < 0 && (k.tokens || []).some(function (t) { return named.var && t.var === named.var; })) byT.push(k.name); });
      return byT.length ? lead(T(byT.length + (byT.length === 1 ? ' component uses ' : ' components use '), byT.length + (byT.length === 1 ? ' componente usa ' : ' componentes usam ')) + tok(named.var ? named : { var: named.figma }) + '.') + namesLine(byT) : lead(T('No component uses ', 'Nenhum componente usa ') + tok(named.var ? named : { var: named.figma }) + '.');
    }
    var far = lq.match(/\b(biggest|largest|smallest|widest|narrowest|tightest)\b[\s\S]*?\b(gap|spacing|space|radius|radii|padding|font size|text size|size|corner)s?\b/);
    if (far && !/\bcomponents?\b|\bfigma and\b/.test(lq)) {
      var kind = { space: 'spacing', radii: 'radius', corner: 'radius', 'font size': 'fontsize', 'text size': 'fontsize' }[far[2]] || far[2], up = /biggest|largest|widest/.test(far[1]);
      var inK = tokens.filter(function (v) { return (new RegExp('\\b' + kind + '\\b', 'i').test(kind === 'fontsize' ? String(v.figma).replace(/font[- ]size/i, 'fontsize') : v.figma) || v.type === kind) && /^\d+(\.\d+)?(px|rem|em)?$/.test(String((v.values || [])[0])); }).sort(function (a, b) { return (parseFloat(a.values[0]) - parseFloat(b.values[0])) * (up ? -1 : 1); });
      if (inK.length) return lead(tok(inK[0]) + T(', at ', ', com ') + pill(inK[0].values[0]) + '.') + (inK.length > 1 ? line(T('Then ', 'Depois ') + tok(inK[1]) + ' (' + esc(inK[1].values[0]) + ').') : '');
    }
    if (/\b(tokens?|variables?)\b/.test(lq) && /\b(delete|remove|drop|get rid|clean ?up|retire)\b/.test(lq) && /\b(which|what|can)\b/.test(lq) && (D.notUsedYet || []).length) {
      var idle = D.notUsedYet.map(function (f) { return (D.allVars || []).filter(function (v) { return v.figma === f; })[0]; }).filter(function (v) { return v && v.var; });
      if (idle.length) return lead(T(idle.length + ' tokens are not used in the code.', idle.length + ' tokens não são usados no código.')) + table(idle) + line(T('Check that no product uses one before removing it.', 'Confirma que nenhum produto usa um deles antes de o remover.'));
    }
    if (/\b(which|what|how many) (colou?rs?|tokens?|variables?|values?)\b.*\b(chang\w*|differ\w*|different|flip\w*)\b.*\b(dark|light|modes?|themes?)\b/.test(lq)) {
      var flips = tokens.filter(function (v) { return (!/colou?r/.test(lq) || v.type === 'colour' || v.type === 'color') && (v.values || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).length > 1; });
      if (flips.length) return lead(T(flips.length + (flips.length === 1 ? ' token changes' : ' tokens change') + ' between modes.', flips.length + (flips.length === 1 ? ' token muda' : ' tokens mudam') + ' entre modos.')) + table(flips);
    }
    // ---- the system and its last run
    if (/\b(which|what|how many) components?\b.*\b(differ\w*|different|mismatch\w*|do(es)?n'?t match|not match\w*|out of sync)\b/.test(lq) && !ps.length) {
      var dif = (D.components || []).filter(function (k) { return (k.differences || []).length; }).map(function (k) { return k.name; });
      return dif.length ? lead(T(dif.length + (dif.length === 1 ? ' component differs' : ' components differ') + ' between Figma and the code.', dif.length + (dif.length === 1 ? ' componente é diferente' : ' componentes são diferentes') + ' entre o Figma e o código.')) + namesLine(dif) : lead(T('None. Every component matches.', 'Nenhum. Todos os componentes coincidem.'));
    }
    if (/\bhow many components?\b.*\b(guidance|guidelines?|documented|docs|documentation)\b/.test(lq) && !/\b(no|without|missing|lack\w*|not)\b/.test(lq)) {
      var allC = shownComponents(), gd = allC.filter(function (n) { return DOCS[n] && DOCS[n].forWhat; }).length;
      return lead(T(gd + ' of ' + allC.length + ' components have written guidance.', gd + ' de ' + allC.length + ' componentes têm orientação escrita.'));
    }
    if (/\b(products?|apps?)\b.*\b(behind|outdated|out of date|old version|older)\b|\b(behind|outdated)\b.*\b(products?|apps?)\b/.test(lq) && !/\bmean\b/.test(lq) && (D.productList || []).some(function (p) { return p.behind != null; })) {
      var late = D.productList.filter(function (p) { return p.behind; });
      return late.length ? lead(T(late.length + (late.length === 1 ? ' product is behind.' : ' products are behind.'), late.length + (late.length === 1 ? ' produto está atrasado.' : ' produtos estão atrasados.'))) + line(late.map(function (p) { return esc(p.name) + ' ' + pill(p.uses); }).join(', ') + '.') : D.productList.some(function (p) { return p.behind == null; }) ? lead(T('None is known to be behind.', 'Não se sabe de nenhum atrasado.')) + line(T('Not known for ', 'Não se sabe de ') + D.productList.filter(function (p) { return p.behind == null; }).map(function (p) { return esc(p.name); }).join(', ') + '.') : lead(T('No. Every product is up to date.', 'Não. Todos os produtos estão atualizados.'));
    }
    var engineAsk = /\b(engine|tool|node|figma-cli|mcp|npm)\b/.test(lq), relOf = function (g) { return g && (g.tag || g.release); }, rel = (D.releaseLog || []).filter(relOf)[0];
    if (rel && !engineAsk && !ps.length && (/\b(which|what) version\b.*\b(out|live|released|published|latest|current|available|now)\b|\b(last|latest|newest) (version|release)\b/.test(lq))) return lead(T('Version ', 'Versão ') + pill(String(relOf(rel)).replace(/^v(?=\d)/, '')) + (rel.at || rel.releasedAt ? T(', released on ', ', publicada a ') + esc(dayOf(rel.at || rel.releasedAt)) : '') + '.');
    if (/\b(when|how (old|recent|fresh))\b/.test(lq) && !/\bdo\b|\bdoes\b|\bshould\b/.test(lq)) {
      var reads = (D.components || []).map(function (k) { return (k.updated || {}).figmaRead; }).filter(Boolean).sort();
      if ((D.built || {}).figmaRead) reads = [D.built.figmaRead];   // the run's own record of the read, where it has one
      if (/\bfigma\b/.test(lq) && /\b(read|refresh\w*|pull\w*|sync\w*|captur\w*|data|snapshots?)\b/.test(lq) && reads.length && !((D.built || {}).figmaRead && /\b(last|latest|recent)\b/.test(lq))) return lead(T('Figma was last read on ', 'O Figma foi lido pela última vez a ') + esc(whenOf(reads[reads.length - 1])) + '.');
      if (/\b(checks?|audit|checked|run)\b/.test(lq) && /\b(last|latest|did|was|recent)\b/.test(lq) && D.builtAt) return lead(T('The last check ran on ', 'A última verificação correu a ') + esc(whenOf(D.builtAt)) + '.');
    }
    if (/\b(screen sizes?|breakpoints?|viewports?|device sizes?)\b/.test(lq) && !/\b(how do|why|check|tokens?)\b/.test(lq)) {
      var bp = (D.modes || []).filter(function (m) { return /break|screen|size|device|viewport|width/i.test(m.label || ''); })[0];
      if (bp && (bp.values || []).length) return lead(T(esc(SYS) + ' has ' + bp.values.length + (/breakpoint/.test(lq) ? ' breakpoints.' : ' screen sizes.'), 'O ' + esc(SYS) + ' tem ' + bp.values.length + ' tamanhos de ecrã.')) + line(bp.values.map(function (x) { var w = (D.widths || []).filter(function (y) { return String(y.label).toLowerCase() === String(x.label).toLowerCase(); })[0]; return pill(x.label) + (w && w.px ? ' ' + w.px + 'px' : ''); }).join(' '));
    }
    var crit = /\b(which|what|how many) components?\b/.test(lq) && /\b(fail\w*|miss\w*|lack\w*|without|break\w*|no|not pass\w*)\b/.test(lq) && (lq.match(/\b(focus|contrast|keyboard|target size|touch target|labels?|zoom|reflow|headings?)\b/) || [])[1];
    if (crit && (D.components || []).some(function (k) { return k.a11yFindings; })) {
      var cr = new RegExp(crit.replace(/s$/, ''), 'i'), bad = D.components.filter(function (k) { return (k.a11yFindings || []).some(function (x) { return cr.test([x.what, x.plain, x.wcag].join(' ')); }); }).map(function (k) { return k.name; });
      return bad.length ? lead(T(bad.length + (bad.length === 1 ? ' component fails on ' : ' components fail on '), bad.length + (bad.length === 1 ? ' componente falha em ' : ' componentes falham em ')) + esc(crit) + '.') + namesLine(bad) : lead(T('No component fails on ', 'Nenhum componente falha em ') + esc(crit) + '.');
    }
    // The rules some components break, from the construction rules
    if (/\brules?\b/.test(lq) && /\b(break\w*|broken|violat\w*|fail\w*|not follow\w*)\b/.test(lq) && !/\b(agents?|engine|if|when|what happens)\b/.test(lq) && D.construction && (D.construction.rules || []).length) {
      var brk = D.construction.rules.filter(function (x) { return x.of && x.follows < x.of; }).sort(function (a, b) { return (b.of - b.follows) - (a.of - a.follows); });
      return brk.length ? lead(T(brk.length + (brk.length === 1 ? ' rule is' : ' rules are') + ' not followed everywhere.', brk.length + (brk.length === 1 ? ' regra não é seguida' : ' regras não são seguidas') + ' em todo o lado.')) + '<ul class="cc-ask-key cc-ask-data">' + brk.slice(0, 6).map(function (x) { return '<li>' + quote(x.says) + ': ' + (x.of - x.follows) + T(' of ', ' de ') + x.of + T(' do not', ' não a seguem') + '</li>'; }).join('') + '</ul>'
        : lead(T('None. Every rule is followed.', 'Nenhuma. Todas as regras são seguidas.'));
    }
    // One group of components, by the folder the code keeps them in: "every form component"
    var grp = lq.match(/\b(?:all|every|list|show me|which|what)\b(?: \w+){0,3}? ([a-z]+) components?\b/);
    if (grp && !GENERIC[grp[1]]) {
      var gk = stem(grp[1]), inG = (D.components || []).filter(function (k) { var parts = String((k.api || {}).file || '').toLowerCase().split('/').slice(0, -1); return parts.some(function (x) { return stem(x) === gk; }); }).map(function (k) { return k.name; });
      if (inG.length && inG.length < (D.components || []).length) return lead(T(inG.length + ' ' + esc(grp[1]) + (inG.length === 1 ? ' component.' : ' components.'), inG.length + (inG.length === 1 ? ' componente de ' : ' componentes de ') + esc(grp[1]) + '.')) + namesLine(inG);
    }
    // ---- a job said as a need, never as "which component": picked when one component clearly fits it
    if (/\b(do we have|is there|have we got|do you have|existe)\b/.test(lq) && !ENGINEISH.test(lq)) { var nk = noKindAnswer(q, lq); if (nk) return nk; }
    if (needOf(lq)) { var rk = rankComponents(q); if (rk.length && rk[0].s >= 4) return whichAnswer(q, rk); }
    return '';
  }
  // Something a person has to do or show, in their own words, about a screen and not about the engine.
  function needOf(lq) { return !ENGINEISH.test(lq) && !TOKENISH.test(lq) && !NOTJOB.test(phrases(lq)) && /^\s*((i|we) (need|want|have) to\b|(something|a way|a component|which component|what component|what|what do i use|what should i use|which) (to|for|lets?|shows?|that)\b|(what|which) do (i|we) (show|use)\b|what (i |we )?use (for|to)\b|where (do|should|can) (i|we) (put|show)\b|have we got\b|(which|what) components? (lets?|shows?|helps?)\b|how (do|can|should) (i|we) (show|explain|tell|warn|warning|let|ask|display|confirm|hide)\b|\buse (for|to)\b)/.test(lq); }
  // The decision that names what is asked: enough of the question's own words, never one shared word alone.
  function decisionNamed(q, c, min) {
    var PT = LANG === 'pt', own = c ? terms(splitName(String(c.name))) : [], qt = plainWords(q).filter(function (w) { return own.indexOf(w) < 0 && !/^(decid|decided|decision|put|can|allow|allowed)$/.test(w); });
    if (!qt.length) return '';
    var best = (D.decisions || []).filter(function (d) { return !c || d.component === c.name || new RegExp(reEsc(c.name), 'i').test(d.what || ''); }).map(function (d) {
      var t = terms([d.what, d.title].concat(d.ruledOut || []).join(' ')); return { d: d, n: qt.filter(function (w) { return t.indexOf(w) >= 0; }).length };
    }).sort(function (a, b) { return b.n - a.n; })[0];
    if (!best || best.n < min || best.n / qt.length < 0.5) return '';
    var d = best.d, fact = function (t) { return '<span class="cc-ask-fact">' + inline(t) + '</span>'; };
    return '<p class="cc-ask-lead">' + (PT ? 'Foi decidido: ' : 'It was decided: ') + fact(d.what || d.title) + '</p>' + (d.why ? '<p class="cc-ask-key">' + fact(d.why) + '</p>' : '') +
      '<p class="cc-ask-key">' + (d.by ? esc(d.by) + (d.at ? ', ' : '.') : '') + (d.at ? esc(dayOf(d.at)) + '.' : '') + '</p>';
  }

  // Instead of the component asked about last: the components its own guidance names.
  function insteadAnswer(c) {
    var text = c.bullets('When not to use it').concat(c.bullets('Mistakes made with it')).join(' ');
    var names = Object.keys(DOCS).filter(function (n) { return n !== c.name && n.length > 3 && new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\b').test(text); });
    var not = c.bullets('When not to use it');
    var out = '<p class="cc-ask-lead">' + (names.length ? 'Instead of ' + pillLink(c.name) + ', its guidance points to ' + names.slice(0, 4).map(pillLink).join(' ') + '.' : pillLink(c.name) + '’s guidance names no other component to use instead.') + '</p>';
    if (not.length) out += '<h4 class="cc-ask-key">When not to use it</h4>' + key(list(not, 4));
    return out + from(c, 'When not to use it');
  }
  // A common kind of component the system has none of.
  var KINDS = ['accordion', 'pagination', 'paginator', 'banner', 'drawer', 'breadcrumb', 'carousel', 'slider', 'rating', 'snackbar', 'sidebar', 'navbar', 'footer', 'timeline', 'treeview', 'tree view', 'skeleton', 'progress bar', 'avatar group', 'color picker', 'rich text editor', 'kanban', 'calendar', 'stepper', 'popover', 'chip', 'divider', 'spinner', 'toggle', 'menu'];
  function noKindAnswer(q, lq) {
    var kind = KINDS.filter(function (k) { return new RegExp('\\b' + k + 's?\\b').test(lq); })[0]; if (!kind) return '';
    var flat = kind.replace(/\s+/g, ''), root = flat.replace(/(or|ion)$/, '');
    var ALSO = { spinner: 'loader', toggle: 'switch', snackbar: 'toast', menu: 'dropdown', paginator: 'pagination', 'progress bar': 'progress', calendar: 'datepicker' };
    var alt = ALSO[kind];
    if (Object.keys(DOCS).some(function (n) { var l = n.toLowerCase(); return l.indexOf(flat) >= 0 || (root.length >= 5 && l.indexOf(root) >= 0) || (alt && l.indexOf(alt) >= 0); })) return '';
    return noneOfKind(q, kind);
  }
  function noneOfKind(q, kind) {
    ctx.guess = false; ctx.none = false; var near = rankComponents(q).slice(0, 3).map(function (x) { return x.d.name; });
    return '<p class="cc-ask-lead">' + esc(SYS) + ' has no ' + esc(kind) + ' component.</p>' + (near.length ? '<div class="cc-ask-key"><p>The closest it has:</p><div class="cc-ask-pills">' + near.map(pillLink).join('') + '</div></div>' : '') + '<div class="cc-ask-from"><span>From the system’s components</span></div>';
  }
  // What a decision is about: its component, else the component its page names (the data often says only "System").
  function decisionSubject(d) {
    if (d.component) return pillLink(d.component);
    var pg = String(d.page || '').replace(/\b(\w+) \1$/, '$1'), key = pg.toLowerCase().replace(/[^a-z0-9]/g, '');
    var c = key && (D.components || []).find(function (x) { return String(x.name).toLowerCase().replace(/[^a-z0-9]/g, '') === key; });
    return c ? pillLink(c.name) : (pg ? esc(pg) : esc(d.about || 'The system'));
  }
  // What was decided, in a line that holds for every component it was decided on: the yes or no kept, the subject left out.
  function decisionGist(d, pg) {
    var w = String(d.what || d.title || ''), yes = /^Yes\b/.test(w), no = /^No\b/.test(w);
    var rule = w.match(/^(?:Yes|No): Hold the rule [“"]([^:”"]+)/);
    if (rule) return (yes ? 'Rule kept as a check: ' : 'Rule turned down: ') + rule[1].toLowerCase();
    if (/page confirmed/i.test(w)) return 'Page confirmed: still right after its component changed';
    var t = w.replace(/^(Yes|No): /, '');
    if (pg) t = t.split(pg + '’s ').join('').split(pg + "'s ").join('').split(pg).join('it');
    t = t.replace(/^Keep it: /, 'Kept: ').replace(/\s+/g, ' ').trim();
    if (no && !/^Kept/.test(t)) t = 'Turned down: ' + t;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // ---------- one field of a component's data ----------
  function fieldAnswer(c, lq) {
    var name = pillLink(c.name), api = c.api || {}, log = changesTo(c);
    var when = function (d) { return d ? dayKeyOf(d) : ''; };
    var by = function (e) { return String(e.by || '').replace(/^Done by\s*/, ''); };
    if (/\b(events?|emits?|emitted|fires?|listen)\b/.test(lq)) {
      var ev = api.events || [];
      return ev.length ? '<p class="cc-ask-lead">' + name + ' emits ' + ev.length + (ev.length === 1 ? ' event' : ' events') + ': ' + ev.map(pill).join(', ') + '.</p>' : '<p class="cc-ask-lead">' + name + ' emits no events.</p>';
    }
    if (/\bwho\b.*\b(changed?|made|did|edited|last)\b|\b(latest|last|recent) change\b/.test(lq) && log.length) {
      var e0 = log[0];
      return '<p class="cc-ask-lead">' + (by(e0) ? esc(by(e0)) + ' made the latest change to ' : 'The latest change to ') + name + ', on ' + esc(when(e0.date)) + ', ' + esc(whereSaid(e0)) + '.</p><p>' + inline(String(e0.subject || '').replace(/^#\d+\s*-\s*/, '')) + '</p>';
    }
    if (/\b(replaced|gone|removed|renamed|deleted|what replaced|ignores?|no longer)\b/.test(lq) && log.length) {
      var hits = log.filter(function (e) { return /remov|replac|renam|delet|deprecat|no longer|instead/i.test(e.subject || ''); }).slice(0, 3);
      if (hits.length) return '<p class="cc-ask-lead">What changed in ' + name + ':</p><ul class="cc-ask-key">' + hits.map(function (e) { return '<li>' + esc(when(e.date)) + ' · ' + inline(String(e.subject || '')) + (e.release ? ' (' + esc(e.release) + ')' : '') + '</li>'; }).join('') + '</ul>';
    }
    if (/\b(why|what).*\b(fail\w*|issues?|problems?|wrong)\b.*\b(a11y|accessib\w*|contrast|wcag)\b|\b(a11y|accessib\w*)\b.*\b(fail\w*|issues?|why)\b|\bfocus (state|ring)\b|\bcontrast\b/.test(lq)) {
      var f = (c.a11yFindings || []).filter(function (x) { return !/\bfocus\b/.test(lq) || /focus/i.test(x.what || x.plain || ''); }).slice(0, 3);
      if (!f.length) return '<p class="cc-ask-lead">The last check found no ' + (/\bfocus\b/.test(lq) ? 'focus' : 'accessibility') + ' issue on ' + name + '.</p>';
      return '<p class="cc-ask-lead">' + ((c.a11yFindings || []).length === 1 ? 'One issue' : (c.a11yFindings || []).length + ' issues') + ' on ' + name + '.</p><ul class="cc-ask-key">' + f.map(function (x) { return '<li>' + inline(x.what || x.plain) + (x.who ? ' Fix in ' + esc(x.who === 'figma' ? 'Figma' : 'the code') + '.' : '') + '</li>'; }).join('') + '</ul>';
    }
    if (/\b(decid\w*|decisions?|turned down|ruled out|agreed|rejected)\b/.test(lq)) {
      var re = new RegExp(String(c.name).replace(/[^a-z0-9]/gi, '.'), 'i');
      var ds = (D.decisions || []).filter(function (d) { return re.test((d.what || '') + ' ' + (d.page || '') + ' ' + (d.component || '')); });
      var topic = lq.replace(new RegExp(String(c.name), 'i'), '').match(/\b(labels?|sizes?|icons?|colou?rs?|states?|props?|names?|tokens?|text|spacing)\b/);
      if (topic) { var tw = topic[1].replace(/s$/, ''); var ds2 = ds.filter(function (d) { return new RegExp('\\b' + tw, 'i').test(d.what || ''); }); if (ds2.length) ds = ds2; }
      if (!ds.length) return '<p class="cc-ask-lead">No decision about ' + name + ' is recorded yet.</p>';
      return '<p class="cc-ask-lead">' + ds.length + (ds.length === 1 ? ' decision' : ' decisions') + ' about ' + name + '.</p><ul class="cc-ask-key">' + ds.map(function (d) { var g = decisionGist(d, d.page || ''); return '<li>' + (g ? inline(g) : inline(d.what || d.title || '')) + (d.at ? ' (' + esc(when(d.at)) + ')' : '') + '</li>'; }).join('') + '</ul>';
    }
    return '';
  }
  // ---------- one number about the whole system ----------
  function systemFieldAnswer(lq) {
    if (/\bdebt\b|\bhow (much|many) (differences|drift)\b|\bfigma vs code\b.*\b(how much|how many)\b/.test(lq) && D.differences) {
      var kept = D.differences.kept; kept = Array.isArray(kept) ? kept.length : kept;
      return '<p class="cc-ask-lead">' + D.differences.total + ' values differ between Figma and the code' + (kept ? ', and ' + kept + ' differences are kept on purpose' : '') + '.</p><div class="cc-ask-from"><a class="cc-btn" href="#parity">Open Parity</a></div>';
    }
    if (/\bconstruction\b.*\b(score|health)\b|\b(score|health)\b.*\bconstruction\b|\blibrary rules?\b.*\bscore\b/.test(lq) && D.construction && D.construction.score) {
      var sc = D.construction.score;
      return '<p class="cc-ask-lead">The library scores ' + sc.score + ' of 100 on its construction rules.</p>' + chartUl((sc.areas || []).map(function (a) { return { h: esc(a.area), n: a.score }; }), 100);
    }
    if (/\b(how much|how many|what share|what part)\b.*\btokens?\b.*\b(used|use)\b|\btokens?\b.*\b(actually used|in use)\b/.test(lq) && D.usedTokens && D.allVars) {
      return '<p class="cc-ask-lead">' + D.usedTokens.length + ' of ' + D.allVars.length + ' tokens are used in the code.</p>';
    }
    return '';
  }
  function checksAnswer(lq) {
    var H = window.CC_ENGINE_HELP; if (!H) return '';
    var ps = H.parts.filter(function (p) { return p.checks; }); if (!ps.length) return '';
    var url = function (p) { return 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/' + p.checks.link; };
    // One part named ("accessibility", "Figma library", "parity"): its own count
    // The words that name the checks themselves never name a part: "deterministic gates" asks the engine's own count,
    // not the parity part, whose docs happen to call its checks gates (the owner's, 15 December 2026).
    var words = lq.replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 3 && !/^(many|checks?|does|engine|have|deterministic|gates?|guard ?rails?|guardrails?|safeguards?|rules?|tests?|there|what|which|runs?|used|uses|system|with)$/.test(w); });
    var hit = ps.filter(function (p) { var n = p.name.toLowerCase(); return words.some(function (w) { return n.indexOf(w.replace(/s$/, '')) >= 0; }); });
    if (hit.length === 1) {
      var p = hit[0];
      return '<p class="cc-ask-lead">' + esc(p.name) + ' runs ' + p.checks.n + ' deterministic checks' + '.</p>' +
        '<div class="cc-ask-from"><a href="' + esc(url(p)) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
    }
    var tot = ps.reduce(function (t, p) { return t + p.checks.n; }, 0);
    return '<p class="cc-ask-lead">The engine runs ' + tot + ' deterministic checks' + '.</p>' +
      '<ul class="cc-ask-key">' + ps.slice().sort(function (a, b) { return b.checks.n - a.checks.n; }).map(function (p) { return '<li>' + esc(p.name) + ': ' + p.checks.n + '</li>'; }).join('') + '</ul>' +
      '<p class="cc-ask-key cc-ask-sub">Deterministic means the same input always gives the same result: no AI decides it.</p>' +
      '<div class="cc-ask-from"><a href="' + esc(H.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
  }
  function recentDecisions() {
    var ds = (D.decisions || []).filter(function (d) { return d.at && (d.title || d.what); }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    if (!ds.length) return '';
    var day = dayKeyOf(ds[0].at), same = ds.filter(function (d) { return dayKeyOf(d.at) === day; });
    var who = same.map(function (d) { return d.by; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    // One line per decision, the same decision on several components said once with all of them
    var groups = [], by = {};
    same.forEach(function (d) {
      var pg = String(d.page || '').replace(/\b(\w+) \1$/, '$1');
      var t = decisionGist(d, pg);
      if (!by[t]) { by[t] = { t: t, subs: [] }; groups.push(by[t]); }
      var sub = decisionSubject(d); if (by[t].subs.indexOf(sub) < 0) by[t].subs.push(sub);
    });
    groups.sort(function (a, b) { return b.subs.length - a.subs.length; });
    var when = dayOf(day + 'T12:00:00');
    var shown = groups;
    return '<p class="cc-ask-lead">On ' + esc(when) + ', ' + (who.length ? who.map(esc).join(' and ') : 'the team') + ' made ' + same.length + ' decision' + (same.length > 1 ? 's' : '') + '.</p>' +
      '<ul class="cc-ask-key">' + shown.map(function (g) { return '<li>' + inline(g.t) + (g.subs.length > 1 ? ', on ' + g.subs.length + ' components' : '') + '<br>' + g.subs.join(' ') + '</li>'; }).join('') +
      '</ul>' +
      '<div class="cc-about-links cc-ask-key"><a class="cc-btn" href="#decisions" data-ask-go-page>Open the Decisions page</a></div>';
  }
  function deprecationsAnswer() {
    var hits = [];
    D.components.forEach(function (c) { (c.changelog || []).forEach(function (e) { if (/deprecat/i.test(e.subject || '')) hits.push({ c: c.name, e: e }); }); });
    var seen = {}; hits = hits.filter(function (x) { if (seen[x.e.sha]) return false; seen[x.e.sha] = 1; return true; }).sort(function (a, b) { return String(b.e.date).localeCompare(String(a.e.date)); });
    if (!hits.length) return '<p class="cc-ask-lead">No change in ' + esc(SYS) + '’s code history mentions a deprecation.</p><div class="cc-ask-from"><span>From the code history</span></div>';
    return '<p class="cc-ask-lead">' + hits.length + ' change' + (hits.length > 1 ? 's' : '') + ' in the code history mention a deprecation.</p><ul class="cc-ask-key">' + hits.slice(0, 5).map(function (x) { return '<li>' + esc(String(x.e.date).slice(0, 10)) + ' · ' + pillLink(x.c) + ' · ' + esc(x.e.subject) + '</li>'; }).join('') + '</ul><div class="cc-ask-from"><span>From the code history</span></div>';
  }

  // ---------- how this system builds a component: its own construction rules ----------
  var AREA = { architecture: 'Structure', layout: 'Layout', layers: 'Layers', naming: 'Names', variables: 'Variables', wiring: 'Properties', nesting: 'Nested parts', styles: 'Styles', documentation: 'Documentation', content: 'Words', placement: 'Where it sits', interactions: 'Interactions' };
  function buildAnswer(q, comps) {
    var C = D.construction; if (!C || !C.rules) return null;
    var lq = q.toLowerCase();
    if (!/\b(build|built|make|making|create|creating|design|designing|draw|drawing|construct|set up|structure)\b/.test(lq)) return null;
    var code = /\bin code\b|\bthe code\b|\bvue\b|\bdeveloper|\bcode it\b/.test(lq), figma = /\bfigma\b|\bfigm\b|\bvariant/.test(lq);
    if (!code && !figma) return null;
    if (!/\bcomponent|\bvariant|\bbutton|\bcard|\bmodal|\binput|\btable|\bit\b|\bone\b/.test(lq)) return null;
    var side = code && !figma ? 'code' : 'figma';
    var rules = C.rules.filter(function (r) { return r.side === side && r.of >= 5 && typeof r.share === 'number' && !/^family-[a-z]+$/.test(r.id) || (r.side === side && /^family-(states|names|has)$/.test(r.id)); });
    var SKIP = /^(component-used|no-option-twins|no-twins|component-in-products|code-class-used|code-class-styled|layout-faults|token-alias|figma-instance-named)/;
    var house = rules.filter(function (r) { return r.share >= 0.85 && !SKIP.test(r.id); }).sort(function (a, b) { return b.of - a.of; });
    var groups = {};
    house.forEach(function (r) { var g = AREA[r.area] || 'Other'; (groups[g] = groups[g] || []).push(r); });
    var order = ['Structure', 'Layout', 'Names', 'Properties', 'Variables', 'Nested parts', 'Styles', 'Words', 'Documentation', 'Layers', 'Where it sits', 'Interactions', 'Other'];
    var fam = null, famRule = null, fams = C.families || [];
    fams.forEach(function (f) { if (!fam && new RegExp('\\b' + f.family + 's?\\b').test(lq)) fam = f; });
    if (!fam && comps.length) fams.forEach(function (f) { if (!fam && comps[0].name.toLowerCase().indexOf(f.family) === 0) fam = f; });
    if (fam) famRule = C.rules.filter(function (r) { return r.id === 'family-' + fam.family; })[0];
    var where = side === 'figma' ? 'in Figma' : 'in the code';
    var out = '<p class="cc-ask-lead">How ' + esc(SYS) + ' builds a component ' + where + ', read from its own library.</p>';
    out += '<p class="cc-ask-key">Follow what most of its components already do. The Rules page flags anything that does not.</p>';
    if (fam) {
      var members = Object.keys(DOCS).filter(function (n) { return n.toLowerCase().indexOf(fam.family) === 0; }).slice(0, 6);
      out += '<h4>A ' + esc(fam.family) + ', like the others</h4>' + (famRule && famRule.share < 0.5 ? '<p>The ' + fam.components + ' ' + esc(fam.family) + ' components are not built one way yet. The most common is ' : '<p>Most of the ' + fam.components + ' ' + esc(fam.family) + ' components are built as ') + pill(fam.shape) + (famRule ? ' (' + famRule.follows + ' of ' + famRule.of + ').' : '.') + ' Start from the closest one.</p>' +
        (members.length ? '<div class="cc-ask-pills">' + members.map(pillLink).join('') + '</div>' : '');
    }
    var firstG = true;
    order.forEach(function (g) {
      if (!groups[g]) return;
      var cls = firstG ? ' class="cc-ask-key"' : ''; firstG = false;
      out += '<h4' + cls + '>' + esc(g) + '</h4><ul' + cls + '>' + groups[g].slice(0, 4).map(function (r) { return '<li>' + inline(r.says) + ' <span class="cc-ask-count">' + r.follows + ' of ' + r.of + '</span></li>'; }).join('') + '</ul>';
    });
    var mixed = rules.filter(function (r) { return r.share >= 0.3 && r.share < 0.7 && r.of >= 20; }).sort(function (a, b) { return b.of - a.of; }).slice(0, 3);
    if (mixed.length) out += '<h4>Not settled yet</h4><p>The library is split on these, so ask the team before you choose.</p><ul>' + mixed.map(function (r) { return '<li>' + inline(r.says) + ' <span class="cc-ask-count">' + r.follows + ' of ' + r.of + '</span></li>'; }).join('') + '</ul>';
    var H = window.CC_ENGINE_HELP, part = H && H.parts.filter(function (p) { return p.name === (side === 'figma' ? 'Check your Figma library rules' : 'Lint your codebase rules'); })[0];
    if (part && part.asks.length) {
      var a = part.asks.filter(function (x) { return /construction|build|lint|check/.test(x.ask); }).slice(0, 2);
      if (a.length) out += '<h4>Check it once it is built</h4><ul class="cc-ask-asks">' + a.map(function (x) { return '<li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(x.ask)) + '</q></p><span>' + inline(x.get) + '</span></li>'; }).join('') + '</ul>';
    }
    if (side === 'figma') out += '<p class="cc-ask-more" style="padding-left:0">Having AI draw it in Figma for you, from your rules, is coming soon (Generate in Figma from a prompt).</p>';
    return out + '<div class="cc-ask-from"><span>From ' + esc(SYS) + '’s construction rules · ' + C.rules.length + ' rules</span><a href="#rules">Open Rules</a></div>' +
      suggest([side === 'figma' ? 'How do I build a component in code?' : 'How do I build a component in Figma?', 'How do I build a button in Figma?']);
  }

  // ---------- how the engine behaves: its own technical documentation, by section ----------
  var ENGINEISH = /\bstud(y|ies)\b|\bskill\b|\bwho(?:'s| is)\b.*\bfor\b|\bdecisions?\b|\breasons?\b|\btelemetry\b|\banalytics\b|\bprs?\b|\buninstall|\bstorybook\b|\bproxy\b|\bengine\b|\bthe tool\b|\bthis tool\b|\bthe checker\b|\bset ?(it |this )?up\b|\binstall|\bconfigur|\bconnect\b|\bpublish|\bdeploy|\bdocs? site\b|\bthe site\b(?! (hierarchy|map|menu|structure))|\bci\b|\bpipeline|\bpull requests?\b|\bmerge requests?\b|\bfigma (file|token|seat|link|plan|quota|api)\b|\bprototyp|\bstakeholders?\b|\binternet\b|\bservers?\b|\boffline\b|\bask box\b|\bai model\b|\bmodel behind\b|\btrain\b|\bcursor\b|\bcodex\b|\bcopilot\b|\bclaude\b|\bmcp\b|\beditor\b|\bnew version comes\b|\bupdate (it|the engine)\b|\bmy code\b|\bmy figma\b|\bour figma\b|\bmy data\b|\bseat\b|\bpaid\b|\bfree (plan|one|account)\b|\btokens? files?\b|\bour data\b|\bdados\b|\bsite\b|\bmismatch|\bdifferences? between figma and code\b|\bfigma and (the )?code (disagree|differ)|\bon purpose\b|\bintentional\b|\bwhich (one|side) (wins|is right)\b|\breport of\b|\bmanual testing\b|\bscreen readers?\b.*\breplace|\bverifica|\bconfiguro\b|\bpublico\b|\brodo\b/;
  var PROCESS = /\b(is there an?|what is the|what'?s the|whats the|our|any)\b[^.?]*\bprocess\b|\bprocess (for|to)\b|\bsla\b|\broadmap\b|\bsign-?off\b|\bwho (do|should) (i|we) (ping|contact|ask|talk to|tell)\b|\bon-?call\b|\bchecklist\b|\bhand(ing)?[- ]?off\b|\bnext release\b|\brelease (is )?(planned|date|schedule)\b|\bwhen is the next\b|\bhear about\b|\bescalat|\bcontribut|\bpropos|\brequest (a )?(new )?component\b|\breport (a )?bug\b|\bfile (a |an )?(bug|issue)\b|\bdetach|\boverrid|\bcustomi[sz]e the styles?\b|\bfork\b|\b(deprecate|retire) a component\b/;
  var JOBISH = /\b(for|to show|to display|to let|need|want|show|showing|display|let users?|allow|pick|choose|best way)\b/;
  var TOKENISH = /\btokens?\b|\bvariables?\b|\bcolou?rs?\b|\bspacing\b|\bhex\b|\bradius\b|\bfont\b|--/;
  var USAGE = /\bwho uses\b|\bwho is using\b|\bstill uses?\b|\bwhich (products|teams)\b|\bwhere is (it|\S+) used\b|\bused (in|by|anywhere)\b|\bis (it|\S+) used\b|\badoption\b|\bin any product\b/;
  var CHANGED = /\bchang(e|ed|es)\b|\bwhat'?s new\b|\bwhats new\b|\bbreaking\b|\brecently\b|\blately\b|\bupdated\b/;
  var DEEP = /\b(change my|changes my|touch my|edit my|modify my|write to my|what happens|why does|why is|decide|decides|disagree|which side|on purpose|handle|handles|behav)\b/;
  var BEHAVE = /\b(can i keep|can we keep|does (it|the engine)|how does|how do you|how is|what happens|when (does|do|the)|why does|why is|do you|is it|decide|decides|disagree|flag|suggest|handle|handles|work|works|behav|engine)\b/;
  var DIDX = null;
  // Words of a question, common ones kept ("who", "for", "how many") but the smallest dropped: for matching whole phrasings.
  var SMALL = /^(a|an|the|to|of|i|we|you|do|does|did|is|are|it|its|s|can|my|our|me|in|on|with|be|this|that|there|any|please)$/;
  function qwords(t) { return String(t || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (w) { return w && !SMALL.test(w); }).map(function (w) { return w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1'); }); }
  // How well the question matches one of a section's written questions, and phrases of its title (0 to 1, and a bonus).
  function sqScore(it, qw) {
    var best = 0, set = {}; qw.forEach(function (w) { set[w] = 1; });
    it.qw.forEach(function (v) { var m = v.filter(function (w) { return set[w]; }).length, r = m / Math.max(v.length, qw.length * 0.8); if (r > best) best = r; });
    var ph = 0; for (var i = 0; i + 1 < qw.length; i++) if (it.hn.indexOf(' ' + qw[i] + ' ' + qw[i + 1] + ' ') >= 0) ph++;
    return { r: best, ph: ph };
  }
  function docsIndex() {
    if (DIDX) return DIDX; var S = window.CC_ENGINE_DOCS || []; var df = Object.create(null);
    var items = S.map(function (sec) {
      var hb = terms(sec.heading + ' ' + sec.trail), body = sec.blocks.map(function (b) { return terms(b.t); });
      var all = hb.concat.apply(hb, body), tf = Object.create(null); all.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      var qf = terms((sec.sq || []).join(' ') + ' ' + (sec.syn || []).join(' '));
      var seen = {}; Object.keys(tf).concat(qf).forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } });
      return { sec: sec, hb: hb, body: body, tf: tf, len: all.length, qf: qf, qw: (sec.sq || []).map(qwords).filter(function (x) { return x.length >= 2; }), hn: ' ' + qwords(sec.heading).join(' ') + ' ' };
    });
    var avg = items.reduce(function (a, x) { return a + x.len; }, 0) / (items.length || 1);
    DIDX = { items: items, df: df, N: items.length, avg: avg }; return DIDX;
  }
  // A written answer: said once by a person, checked against the docs. It wins when most of one of its questions is in what was asked.
  // The names the written answers say (TypeScript, NVDA, llms.txt), and each answer's own words.
  var WNAMES = null;
  function writtenNames(list) {
    if (WNAMES) return; WNAMES = Object.create(null);
    list.forEach(function (e) {
      var own = [e.a].concat(e.more || []).join(' . '); e.says = Object.create(null); e.asks = Object.create(null);
      terms(phrases(e.q.join(' . '))).forEach(function (w) { e.asks[w] = 1; });
      terms(phrases((own + ' . ' + e.q.join(' . ')).toLowerCase())).forEach(function (w) { e.says[w] = 1; });
      (own.match(/\b\w*[A-Z]\w*[A-Z]\w*\b|\b[a-z]\w*\.[a-z]{2,4}\b/g) || []).forEach(function (n) { if (!/_/.test(n)) terms(n.toLowerCase()).forEach(function (w) { if (w.length > 2 && !/^(config|json|index|html|com|org|install|figma|txt)$/.test(w)) WNAMES[w] = 1; }); });
    });
  }
  var aboutSystem = false;   // set while a question already told to be about the design system is answered again
  function writtenAnswer(q, strict) {
    if (aboutSystem) return '';
    var list = window.CC_ASK_ANSWERS || []; if (!list.length) return ''; writtenNames(list);
    // A name in capitals is one word here ("TypeScript"), where a component's name is several
    q = String(q).replace(/\b[A-Z]\w*[a-z][A-Z]\w*\b/g, function (n) { return WNAMES[n.toLowerCase()] ? n.toLowerCase() : n; });
    var qs = {}; terms(phrases(q)).forEach(function (w) { qs[w] = 1; });
    var best = null, howTo = /\bhow (do|can|should) (i|we)\b|\bhow to\b/i.test(q), WH = /\bwhere\b|\bwhich (folder|directory|file|path)\b|\bonde\b/i, asksWhere = WH.test(q);
    // A question that asks for the opposite (uninstall, undo, remove) never takes an answer written for the thing itself.
    var OPP = /\b(uninstall\w*|undo\w*|remov\w*|delet\w*|revert\w*|disabl\w*|stop\w*|prevent\w*|turn(ing)? off|switch(ing)? off|renam\w*)\b/i, opp = (q.match(OPP) || [])[0];
    // A name the question says ("NVDA", "llms.txt") is answered by an answer that says it too, never by another that only
    // shares its common words.
    var said = Object.keys(qs).filter(function (w) { return WNAMES[w]; });
    list.forEach(function (e) {
      if (e.not && e.not.test(q)) return;
      if (e.need && !e.need.test(q)) return;   // an answer only for questions that ask for that action
      if (said.length && !said.some(function (w) { return e.says[w]; })) return;
      e.q.forEach(function (v) {
        if (opp && !OPP.test(v)) return;
        var vt = Array.from(new Set(terms(phrases(v)))).filter(function (w) { return !/^(engine|system|design|tool|it)$/.test(w); }); if (!vt.length || (vt.length === 1 && /^(check|work|run|use|find)$/.test(vt[0]) && Object.keys(qs).length > 1)) return;   // "check" alone never picks an answer either
        var nm = said.some(function (w) { return e.asks[w]; }) ? 1 : 0, m = vt.filter(function (w) { return qs[w] && !/^(engine|system|design|tool|it)$/.test(w); }).length,   /* "engine" alone never picks an answer */ r = (vt.length >= 3 && m === vt.length - 1 ? 0.75 : m / vt.length) * (asksWhere && !WH.test(v) ? 0.8 : 1), bn = howTo === !!e.ask ? 1 : 0;
        // A partial match gives way when the question has a subject of its own the answer never mentions ("a script", where the answer is about pushes).
        if (m < vt.length) { var own = e.own || (e.own = terms(phrases([e.a].concat(e.q, e.more || []).join(' ')))); if (Object.keys(qs).some(function (w) { return w.length >= 5 && own.indexOf(w) < 0 && /^(script|scripts|hook|hooks|webhook|webhooks|notes|sbom|playwright|installer|region|cache)$/.test(w); })) r = 0; }
        if ((m >= 2 || (m === vt.length && Object.keys(qs).length <= 3)) && r >= 0.75 && (!best || nm > best.nm || (nm === best.nm && (r > best.r || (r === best.r && (m > best.m || (m === best.m && bn > best.bn))))))) best = { e: e, r: r, m: m, bn: bn, nm: nm };
      });
    });
    // Asked in exactly a written answer's words: that answer, however common the words are
    var norm = function (t) { return String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }, nq = norm(q);
    list.forEach(function (e) { if (e.q.some(function (v) { return norm(v) === nq; })) best = { e: e }; });
    if (!best || (strict === 2 && best.r != null) || (strict === 3 && best.r != null && !(best.e.need && best.m >= 2)) || (strict >= 0.8 && strict < 2 && LANG !== 'pt' && best.r != null && best.r < 1)) return '';
    ctx.written = true;
    // Exact: in its very words, or with nearly all the question's own words in it
    ctx.exact = best.r == null || (best.r === 1 && best.m >= Object.keys(qs).filter(function (w) { return !/^(engine|system|design|tool|it)$/.test(w); }).length * 0.65); ctx.entry = best.e;
    var e = best.e, P = window.CC_ASK_PT, tr = LANG === 'pt' && P && P.answers[list.indexOf(e)];
    if (tr) e = { a: tr.a, more: tr.more, examples: tr.examples || e.examples, next: tr.next || e.next, ask: e.ask ? (tr.ask || e.ask) : null, askAfter: e.askAfter ? (tr.askAfter || e.askAfter) : null, link: e.link };
    var out = '<p class="cc-ask-lead">' + inline(e.a) + '</p>';
    if (e.more && e.more.length) out += '<ul class="cc-ask-key">' + e.more.map(function (t) { return '<li>' + inline(t) + '</li>'; }).join('') + '</ul>';
    if (e.ask) out += '<ul class="cc-ask-asks cc-ask-key"><li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(e.ask)) + '</q>.' + (e.askAfter ? ' ' + esc(e.askAfter) : '') + '</p></li></ul>';
    if (e.examples) return out + follow(e.examples);

    return out + '<div class="cc-ask-from"><a href="' + esc(e.link) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
  }
  // ---------- a command, a flag or a setting asked for ----------
  // Every one the docs name, with the sentence that says what it does. The question takes the line that holds most of its
  // own words, the command's own among them; one asked for without the word "command" has to hold nearly all of them.
  var CMDS = null, CMDQ = /\b(commands?|flags?|cli|command line|(from|in|on|with) (the|a|my) terminal|env(ironment)? variables?|settings? in ds-config)\b/i, DOINGQ = /\b(i|we) want\b|\bforce\b|\banyway\b|\bhow (do|can) (i|we) (run|skip|force|make)\b|\b(run|check) (only|just|nothing but)\b/i, CMDSTOP = /^(command|comand|flag|cli|line|run|runn|engin|engine|which|what|there|tell|need|want|use|just|terminal|environ|variabl|setting|thing|anyway|still|way|please|cmd)$/;
  function commandLines() {
    if (CMDS) return CMDS; var out = [], df = Object.create(null), seen = Object.create(null);
    var add = function (cmd, says, sec) {
      var k = cmd + '|' + says; if (seen[k]) return; seen[k] = 1; var name = cmd.replace(/^rms-design-system-engine\s*/, ''), w = Object.create(null), n = Object.create(null);
      recordWords(name.replace(/[-_=]+/g, ' ')).forEach(function (x) { n[x] = 1; }); recordWords(says.replace(/`[^`]*`/g, ' ')).concat(recordWords(sec.heading)).forEach(function (x) { w[x] = 1; });
      Object.keys(Object.assign({}, n, w)).forEach(function (x) { df[x] = (df[x] || 0) + 1; }); out.push({ cmd: cmd, says: says, sec: sec, n: n, w: w, len: Object.keys(w).length });
    };
    (window.CC_ENGINE_DOCS || []).forEach(function (sec) { var told = sec.heading; sec.blocks.forEach(function (b) {
      var t = String(b.t), m = t.match(/^(rms-design-system-engine[^#]*?)\s+#\s*(.+)$/); if (m) return add(m[1].trim(), m[2], sec);
      if (/^rms-design-system-engine( --[\w-]+(=\S+)?)+\s*$/.test(t)) return add(t.trim(), told, sec); if (/[.:]\s*$/.test(t) && t.length > 20) told = t.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
      t.split(/(?<=[.!?;])\s+(?=[A-Z`])/).forEach(function (s) { (s.match(/`[^`]+`/g) || []).forEach(function (c) { c = c.slice(1, -1); if (/^(rms-design-system-engine )--[a-z]/.test(c) || /^--[a-z]/.test(c) && !/^--[a-z]+-?$/.test(c) || /^[A-Z][A-Z_]{5,}(=\S+)?$/.test(c)) add(c, s, sec); }); });
    }); });
    return (CMDS = { lines: out, df: df, n: out.length });
  }
  function commandAnswer(q, sure) {
    var X = commandLines(); if (!X.n) return ''; var ws = recordWords(q).filter(function (w) { return !CMDSTOP.test(w); }); if (!ws.length) return '';
    var S = sameWords(), idf = function (w) { return Math.log(1 + X.n / (X.df[w] || 0.7)); }, all = ws.reduce(function (s, w) { return s + idf(w); }, 0), best = null;
    X.lines.forEach(function (l) {
      var n = 0, own = 0, got = ws.reduce(function (s, w) { var m = l.n[w] ? 1.15 : l.w[w] ? 1 : (S.of[w] || []).some(function (g) { return Object.keys(l.w).some(function (y) { return (S.of[y] || []).indexOf(g) >= 0; }); }) ? 0.5 : 0; if (m >= 1) n++; if (l.n[w]) own++; return s + m * idf(w); }, 0), s = got / all * (0.9 + 0.1 * Math.min(1, ws.length / (l.len || 1)));
      if (n && (!best || s > best.s)) best = { l: l, s: s, n: n, own: own };
    });
    if (!best || (sure ? best.s < 0.55 : best.s < 0.8 || best.n < 3 || !best.own)) return '';
    var c = best.l.cmd, set = /^[A-Z]/.test(c), PT = LANG === 'pt', says = best.l.says.replace(/^(and|then|only|it)\b/, function (m) { return m.charAt(0).toUpperCase() + m.slice(1); });
    return '<p class="cc-ask-lead">' + (PT ? (set ? 'Define ' : 'Corre ') : (set ? 'Set ' : 'Run ')) + '<code>' + esc(set || /^rms-design/.test(c) ? c : 'rms-design-system-engine ' + c) + '</code>.</p><p class="cc-ask-key">' + inline(says.charAt(0).toUpperCase() + says.slice(1).replace(/([^.!?])$/, '$1.')) + '</p>' +
      '<div class="cc-ask-from"><a href="' + esc(best.l.sec.url) + '" target="_blank" rel="noopener">' + (PT ? 'Ler mais na documentação' : 'Read more in the docs') + '</a></div>';
  }
  function docsRank(q) {
    var X = docsIndex(); if (!X.N) return [];
    var qt = Array.from(new Set(terms(phrases(q)))); if (!qt.length) return [];
    var idf = function (w) { var n = X.df[w] || 0; return Math.log(1 + (X.N - n + .5) / (n + .5)); };
    return X.items.map(function (it) { var s = 0; qt.forEach(function (w) { if (it.tf[w]) s += idf(w); if (it.hb.indexOf(w) >= 0) s += idf(w) * 3; }); return { sec: it.sec, s: s }; })
      .filter(function (x) { return x.s > 4; }).sort(function (a, b) { return b.s - a.s; });
  }
  // A question after a fact: a number, a version, a time, a limit.
  var FACTQ = /\bhow (many|much|long|often|old|big|fast)\b|\bcount\b|\b(what|which) (version|node|port|year|size)\b|\bminimum\b|\bmaximum\b|\blimit\b|\bnumber of\b|\bquant[oa]s?\b/i;
  // The docs sentence that holds the fact: it has a number, and most of the question's words.
  function factLine(q, secs) {
    var qt = Array.from(new Set(terms(phrases(q)))).filter(function (w) { return !/^(many|much|long|often|engine|version|number)$/.test(w); });
    var best = null;
    secs.forEach(function (sec, si) {
      sec.blocks.forEach(function (b) {
        String(b.t).split(/(?<=[.!?])\s+/).forEach(function (sn) {
          if (!/\d/.test(sn) || sn.length > 260) return;
          var st = terms(sn), m = qt.filter(function (w) { return st.indexOf(w) >= 0; }).length, sc = m - si * 0.3;
          if (m && (!best || sc > best.sc)) best = { sc: sc, t: sn, m: m };
        });
      });
    });
    return best && (best.m >= Math.min(2, qt.length)) ? best.t : '';
  }
  // Facts anywhere in the docs, for a number question no section title is about.
  function factAnswer(q) {
    var X = docsIndex(); if (!X.N) return '';
    var qt = Array.from(new Set(terms(phrases(q)))).filter(function (w) { return !/^(many|much|long|often|engine|version|number)$/.test(w); });
    if (!qt.length) return '';
    var idf = function (w) { var n = X.df[w] || 0; return Math.log(1 + (X.N - n + .5) / (n + .5)); }, tot = qt.reduce(function (a, w) { return a + idf(w); }, 0), best = null;
    X.items.forEach(function (it) {
      it.sec.blocks.forEach(function (b) {
        String(b.t).split(/(?<=[.!?])\s+/).forEach(function (sn) {
          if (!/\d/.test(sn) || sn.length > 260) return;
          var st = terms(sn).concat(it.hb), m = 0; qt.forEach(function (w) { if (st.indexOf(w) >= 0) m += idf(w); });
          if (!best || m > best.m) best = { m: m, t: sn, sec: it.sec };
        });
      });
    });
    if (!best || best.m < tot * 0.7) return '';
    return '<p class="cc-ask-lead">' + inline(best.t) + '</p><div class="cc-ask-from"><a href="' + esc(best.sec.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
  }
  function docsPointer(q) {
    var secs = docsRank(q).slice(0, 2);
    var out = '<p class="cc-ask-lead cc-ask-none">I don’t have a written answer for this yet.</p>' + handoff();
    if (secs.length) out += '<p class="cc-ask-key">These parts of the engine’s docs may cover it:</p><ul class="cc-ask-key">' + secs.map(function (x) { return '<li><a href="' + esc(x.sec.url) + '" target="_blank" rel="noopener">' + esc(x.sec.heading) + '</a></li>'; }).join('') + '</ul>';
    return out + '<div class="cc-ask-from"><a href="https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/README.md" target="_blank" rel="noopener">All the docs</a></div>';
  }
  var PLAIN = /^(check|checks|chang|change|changed|look|only|fast|faster|support|use|same|different|name|report|work|run|thing|way|get|make|need|want|show|see|find|help|time|good|best|new|old|all|any|every|one|two|still|really|actually|like|just)$/;
  function distinctOk(qt, has) { var d = qt.filter(function (w) { return !GENERIC[w] && !PLAIN.test(w); }); if (!d.length) return true; return d.filter(has).length / d.length >= 0.5; }
  var DOCS_NOISE = /^(engine|thing|way|usual|usually|find|most|useful|part|i'd|id|long|story|manager|team|want|wants|know|before|commit|tried|keep|keeps|super|exactly|stuff|still|around|got|we've|ve|our|us|really|just|basically|thinking|swamped|lead)$/;
  function stemW(w) { return String(w).replace(/(ing|ed|es|s)$/, '').replace(/([b-df-hj-np-tv-z])\1$/, '$1'); }
  function docsRetrieve(q) {
    if (aboutSystem) return null;
    var X = docsIndex(); if (!X.N) return null;
    var asked = Array.from(new Set(terms(phrases(q)))).filter(function (w) { return !DOCS_NOISE.test(w); });
    var qt = asked.filter(function (w) { return X.df[w]; });
    // A word the docs never use is what they cannot answer: it counts as the rarest word of all, so "translate good
    // morning to French" is not answered by the page that says "translate" (23 December 2026).
    var sysW = terms(SYS || ''), strange = asked.filter(function (w) { return !X.df[w] && w.length >= 4 && !/\d/.test(w) && sysW.indexOf(w) < 0; }).length;
    var flags = (q.match(/--[a-z0-9-]+|\.?[a-z0-9]+(?:-[a-z0-9]+){2,}/g) || []).filter(function (f) { return !/^(first-time|out-of-the-box|day-to-day|end-to-end)$/.test(f); });
    var qw = qwords(q).filter(function (w) { return !/^(engine|system|design)$/.test(w); });
    if (!qt.length && !flags.length) return null;
    var idf = function (w) { var n = X.df[w] || 0; return Math.log(1 + (X.N - n + .5) / (n + .5)); };
    var tot = (qt.reduce(function (a, w) { return a + idf(w); }, 0) + strange * Math.log(1 + (X.N + .5) / .5)) || 1;
    var ranked = X.items.map(function (it) {
      var s = 0, hit = 0;
      qt.forEach(function (w) {
        var f = it.tf[w] || 0, inH = it.hb.indexOf(w) >= 0, inQ = it.qf.indexOf(w) >= 0;
        if (f) s += idf(w) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * it.len / X.avg));
        if (inH) s += idf(w) * 3; if (inQ) s += idf(w) * 1.5;
        if (f || inH || inQ) hit += idf(w);
      });
      var raw = it.sec.blocks.map(function (b) { return b.t; }).join(' ');
      flags.forEach(function (fl) { if (raw.indexOf(fl) >= 0) { s += 12; hit += tot / Math.max(1, flags.length); } });
      // The best single sentence: a section with one sentence holding most of the question's rare words ranks up,
      // so a fact buried in a long section is still found ("its pinned copy (Playwright 1.65.2)"). Words match by their stem.
      if (!it.sents) it.sents = raw.split(/(?<=[.!?])\s+/).map(function (t) { return terms(t).map(stemW); });
      var bestS = 0; it.sents.forEach(function (st) { var v = 0, k = 0; qt.forEach(function (w) { if (st.indexOf(stemW(w)) >= 0) { v += idf(w); k++; } }); if (k >= 2 && v > bestS) bestS = v; });
      var bp = bestS * 1.6;   // orders the sections only: whether the docs answer at all is decided without it (s0)
      var sq = sqScore(it, qw); s += sq.ph * 4 + (sq.r >= 0.8 ? 20 : sq.r >= 0.6 ? 6 : 0);
      return { it: it, s: s + bp, s0: s, cov: Math.min(1, hit / tot), sure: sq.r >= 0.8 };
    }).sort(function (a, b) { return b.s - a.s; });
    return { q: q.toLowerCase(), X: X, qt: qt, qw: qw, idf: idf, ranked: ranked, top: ranked[0] };
  }
  // Strong enough to answer from the docs, ahead of a guess about a component.
  // A question about the system (it names one of its components, or a kind of them) is never answered from the engine's own docs
  // unless it asks about the engine: "can I use a tag as a button?" got a passage on how names are checked (23 December 2026).
  function systemAsk(lq) {
    if (/\b(engine|audit|checks?|checked|measure[sd]?|detect\w*|you|your|figma|code|agents?|control center|page|docs?|documentation|rules?|names?|naming|decisions?|difference\w*|history|activity|findings?|status|pull request|merge|token files?|--[a-z-]+)\b/.test(lq) || TOOLISH.test(lq)) return false;
    return compsNamed(lq).length > 0 || kindsNamed(lq).length > 0;
  }
  function jobAsked(lq) { return /^\s*(((which|what|a|an|the|any|some) )?component (for|to|that|with)|(which|what) (component )?(shows?|lets?))\b/.test(lq) && !ENGINEISH.test(lq) || /^\s*(which|what) component (shows?|lets?|groups?|displays?|for|to|should|do i|can i)\b/.test(lq) && !ENGINEISH.test(lq); }
  // The kinds of component a question says ("button", "tag"): the first word of a name the system has.
  var KINDW = null, KINDD = null;
  function kindsNamed(lq) {
    var D0 = sysData(); if (KINDD !== D0) { KINDD = D0; KINDW = Object.create(null); (D0.components || []).forEach(function (k) { if (/^[a-z]/.test(k.name) && k.name.indexOf('/') < 0) { var w = splitName(k.name).split(' ')[0]; if (w.length >= 3 && !/^(text|image|base|action|main|value|line)$/.test(w)) (KINDW[w] = KINDW[w] || []).push(k); } }); }
    return Object.keys(KINDW).filter(function (w) { return new RegExp('\\b' + w + '(s|es)?\\b').test(lq); });
  }
  // The one line of the system's guidance that answers: each rule, use and mistake, scored by the words it shares with the
  // question, the rare ones weighing most. It is quoted, with the component it is about, or nothing is said.
  var GLINES = null, GDOCS = null;
  function guidanceLine(q, only) {
    if (GDOCS !== DOCS || !GLINES) {
      GDOCS = DOCS; GLINES = { rows: [], df: Object.create(null) };
      Object.keys(DOCS).forEach(function (n) { var d = DOCS[n]; if (!d.bullets) return;
        ['When to use it', 'When not to use it', 'Rules', 'Mistakes made with it'].forEach(function (h) { d.bullets(h).forEach(function (t) {
          if (/^(Data|Token descriptions):/.test(t)) return; var ws = Array.from(new Set(terms(splitName(t)).concat(terms(splitName(n))).map(stemW))); GLINES.rows.push({ n: n, t: t, ws: ws, own: terms(splitName(n)).map(stemW) }); ws.forEach(function (w) { GLINES.df[w] = (GLINES.df[w] || 0) + 1; }); }); }); });
    }
    var N = GLINES.rows.length; if (!N) return null;
    var qs = Array.from(new Set(terms(splitName(q)).map(stemW))).filter(function (w) { return !/^(use|put|can|need|want|should|many|component|system)$/.test(w); });
    if (qs.length < 2) return null;
    var idf = function (w) { return Math.log(1 + N / ((GLINES.df[w] || 0) + 0.5)); }, tot = qs.reduce(function (a, w) { return a + idf(w); }, 0), best = null;
    GLINES.rows.forEach(function (x) { if (only && (!only.test(x.t) || /\bhas only\b/i.test(x.t))) return; var hit = qs.filter(function (w) { return x.ws.indexOf(w) >= 0; }), s = hit.reduce(function (a, w) { return a + idf(w); }, 0) / tot, own = hit.some(function (w) { return x.own.indexOf(w) >= 0; });
      if (hit.length >= 2 && own && s >= 0.75 && hit.some(function (w) { return x.own.indexOf(w) < 0; }) && (!best || s > best.s || (s === best.s && x.t.length < best.x.t.length))) best = { x: x, s: s }; });
    return best && best.x;
  }
  function guidanceAnswer(q, only) {
    var g = guidanceLine(q, only); if (!g) return '';
    var said = '<p class="cc-ask-key"><span class="cc-ask-fact">' + inline(g.t.replace(/\s*\((must|should|may)\)\s*$/i, '')) + '</span></p>';
    // Asked which one, the line names it: the component it sends people to, or the one whose guidance it is.
    if (/^\s*(which|what) [a-z]+\b/i.test(q) && kindsNamed((q.toLowerCase().match(/^\s*(?:which|what) ([a-z]+)/) || [])[1] || '').length) {
      var to = (g.t.match(/\b[Uu]se `?([A-Za-z][A-Za-z/]+)`?/) || [])[1], pick = to && to !== g.n && compByName(to) && /^[a-z]+[A-Z]/.test(to) ? to : /\b(do not|don't|never|avoid)\b/i.test(g.t) ? null : g.n;
      if (pick) return '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'Usa ' : 'Use ') + pillLink(pick) + '.</p>' + said;
    }
    return '<p class="cc-ask-lead">' + (LANG === 'pt' ? 'As orientações de ' : '') + pillLink(g.n) + (LANG === 'pt' ? ' dizem:' : '’s guidance says:') + '</p><p class="cc-ask-key"><span class="cc-ask-fact">' + inline(g.t.replace(/\s*\((must|should|may)\)\s*$/i, '')) + '</span></p>';
  }
  function docsStrong(r) { if (r && jobAsked(r.q)) return false; if (r && r.half == null) r.half = ENGINEISH.test(r.q) || TOOLISH.test(r.q); var t = r && r.top, n = r && r.ranked[1]; if (!t || systemAsk(r.q)) return false; var ts = t.s0 != null ? t.s0 : t.s, ns = n ? (n.s0 != null ? n.s0 : n.s) : 0; return t.sure || (t.cov >= 0.7 && ts >= 7 && r.qt.length >= 2) || (t.cov >= 0.9 && ts >= 9) || (r.half && t.cov >= 0.45 && ts >= 18 && (!n || ts >= ns * 1.3)); }
  // The section's own words that answer the question: its best sentence first, then the next best, and a request to copy when it has one.
  function renderSection(r, top) {
    if (!top.sure) ctx.guess = 'docs';
    var sec = top.it.sec, qt = r.qt, idf = r.idf, flags = [];
    var sents = [];
    sec.blocks.forEach(function (b, bi) {
      var parts = b.k === 'p' && /rms-design-system-engine/.test(b.t) && !/[.!?]\s/.test(b.t) ? [b.t] : String(b.t).split(/(?<=[.!?])\s+(?=[A-Z`*])/);
      parts.forEach(function (t, pi) {
        var st = terms(t).map(stemW), n = 0; qt.forEach(function (w) { if (st.indexOf(stemW(w)) >= 0) n += idf(w); });
        var sw = qwords(t); r.qw.forEach(function (w) { if (sw.indexOf(w) >= 0) n += 0.6; });
        if (b.k === 'row' && /^[#A-Z][^:]{0,30}:\s*[A-Z][a-z]+( [a-z]+)*:/.test(t) && t.length < 60) n = -1;   // a table's header row
        var isReq = /^`?rms-design-system-engine\b/.test(t.replace(/^\*\*[^*]+\*\*\s*/, ''));
        sents.push({ t: t, n: n + (bi === 0 && pi === 0 ? 0.3 : 0), bi: bi, pi: pi, req: isReq, row: b.k === 'row' });
      });
    });
    // A table row is a cell pair, not a sentence: as a lead it reads as a fragment ("Shadows match: When your design
    // defines them"), so prose of a comparable score comes first (the owner's, 15 December 2026).
    var rank = function (x) { return x.n - (x.row ? 0.75 : 0); };
    var prose = sents.filter(function (x) { return !x.req && x.t.length > 12; }).sort(function (a, b) { return rank(b) - rank(a) || a.bi - b.bi; });
    var lead = prose[0] && prose[0].n > 0.3 ? prose[0] : sents.filter(function (x) { return !x.req; })[0] || prose[0];
    if (!lead) return '';
    var clip = function (t) { t = String(t); return t.length > 260 ? t.slice(0, 257).replace(/\s+\S*$/, '') + '…' : t; };
    var out = '<p class="cc-ask-lead">' + inline(clip(lead.row ? lead.t.replace(/^([^:]+):\s*/, '$1: ') : lead.t)) + '</p>';
    if (/:$/.test(lead.t.trim()) || /\bthese\b/i.test(lead.t)) {   // "An IT team can allow only these hosts": the hosts follow
      var follow = sec.blocks.slice(lead.bi + 1).filter(function (b) { return b.k === 'li' || b.k === 'row'; }).slice(0, 5);
      if (follow.length) { out += '<ul class="cc-ask-key">' + follow.map(function (b) { return '<li>' + inline(clip(b.t)) + '</li>'; }).join('') + '</ul>'; sents.forEach(function (x) { if (follow.indexOf(sec.blocks[x.bi]) >= 0) x.used = 1; }); }
    }
    var more = prose.filter(function (x) { return x !== lead && !x.used && x.n > 0 && x.n >= (lead.n || 1) * 0.5; }).slice(0, 3).sort(function (a, b) { return a.bi - b.bi || a.pi - b.pi; });
    if (more.length) out += '<ul class="cc-ask-key">' + more.map(function (x) { return '<li>' + inline(clip(x.t)) + '</li>'; }).join('') + '</ul>';
    var req = sents.filter(function (x) { return x.req; }).sort(function (a, b) { return b.n - a.n; })[0];
    if (req) { var cmd = req.t.replace(/^\*\*[^*]+\*\*\s*/, '').replace(/^`|`$/g, '').replace(/`.*$/, '').trim(); out += '<ul class="cc-ask-asks cc-ask-key"><li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(cmd)) + '</q></p></li></ul>'; }
    return out + '<div class="cc-ask-from"><a href="' + esc(sec.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
  }
  function docsStrongAnswer(q) { var r = docsRetrieve(q); return docsStrong(r) ? renderSection(r, r.top) : ''; }
  function docsAnswer(q, onlySure) {
    var r0 = docsRetrieve(q); if (r0 && r0.top && (r0.top.sure || docsStrong(r0))) return renderSection(r0, r0.top);
    if (onlySure || systemAsk(q.toLowerCase())) return null;
    var X = docsIndex(); if (!X.N) return null;
    var qt = Array.from(new Set(terms(phrases(q)))).filter(function (w) { return !/^(engine|thing|way|usual|usually|find|most|useful|part|i'd|id)$/.test(w); });
    var qw = qwords(q).filter(function (w) { return !/^(engine|system|design)$/.test(w); });
    if (qt.length < 2 && (onlySure ? qw.length < 2 : true) && !(qw.length >= 2)) return null;
    var idf = function (w) { var n = X.df[w] || 0; return Math.log(1 + (X.N - n + .5) / (n + .5)); };
    var ranked = X.items.map(function (it) {
      var s = 0;
      qt.forEach(function (w) { var f = it.tf[w] || 0; if (f) s += idf(w) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * it.len / X.avg)); if (it.hb.indexOf(w) >= 0) s += idf(w) * 3; if (it.qf.indexOf(w) >= 0) s += idf(w) * 1.5; });
      var sq = sqScore(it, qw); s += sq.ph * 4 + (sq.r >= 0.8 ? 20 : sq.r >= 0.6 ? 6 : 0);
      return { it: it, s: s, sure: sq.r >= 0.8 };
    }).sort(function (a, b) { return b.s - a.s; });
    if (!ranked.length || ranked[0].s < 4) return null;
    // Sure: the question is, nearly word for word, one this section is known to answer. Otherwise quote the docs only when a section's own title is about the question.
    if (!ranked[0].sure) {
      if (onlySure) return null;
      if (qt.length < 2) return null;
      if (ranked[0].s < 8 || !qt.some(function (w) { return ranked[0].it.hb.indexOf(w) >= 0; })) return null;
      var cov = qt.filter(function (w) { return ranked[0].it.tf[w] || ranked[0].it.hb.indexOf(w) >= 0 || ranked[0].it.qf.indexOf(w) >= 0; }).length;
      if (cov < 2 || cov / qt.length < 0.5 || !distinctOk(qt, function (w) { return ranked[0].it.tf[w] || ranked[0].it.hb.indexOf(w) >= 0 || ranked[0].it.qf.indexOf(w) >= 0; })) return null;
    }
    if (!ranked[0].sure) ctx.guess = 'docs';
    var best = ranked.filter(function (x) { return x.s >= ranked[0].s * 0.6; }).slice(0, 3);
    var sec = best[0].it.sec;
    // The section's own opening says what it is about: its first paragraph, two sentences at most.
    var open1 = (sec.blocks.filter(function (b) { return b.k === 'p'; })[0] || sec.blocks[0] || { t: '' }).t;
    var two = (open1.match(/^(.+?[.!?:])(\s+.+?[.!?:])?(?=\s|$)/) || [open1])[0].replace(/:$/, '.');
    if (FACTQ.test(q)) { var fl = factLine(q, best.map(function (x) { return x.it.sec; })); if (fl) two = fl; }
    var out = '<p class="cc-ask-lead">' + inline(two) + '</p>';
    // Then the answer itself, in the docs' own sentences: the section's choices (its table), then the lines that match the question best.
    var brief = function (t) {
      t = String(t || ''); var m = t.match(/^\*\*[^*]+\*\*\s*(.+?[.!?])(?=\s|$)/);
      if (m) return t.slice(0, t.indexOf(m[1]) + m[1].length);
      var f = t.match(/^.+?[.!?](?=\s|$)/); t = f ? f[0] : t; return t.length > 220 ? t.slice(0, 217).replace(/\s+\S*$/, '') + '…' : t;
    };
    var it0 = best[0].it, openIdx = sec.blocks.indexOf(sec.blocks.filter(function (b) { return b.k === 'p'; })[0]);
    // A table row is "key: what it means". When the meaning already says the key (figma: Figma is right), the key only repeats it, so it goes.
    var rowParts = sec.blocks.filter(function (b) { return b.k === 'row'; }).slice(0, 4).map(function (b) {
      var k = b.t.indexOf(':'); return { key: b.t.slice(0, k).replace(/`/g, '').trim(), text: b.t.slice(k + 1).trim() };
    });
    var saysKey = rowParts.filter(function (r) { return r.text.toLowerCase().indexOf(r.key.toLowerCase()) >= 0; }).length;
    var dropKeys = rowParts.length && saysKey * 2 >= rowParts.length;
    var rows = rowParts.map(function (r) { return (dropKeys ? '' : '<strong>' + esc(r.key) + '</strong> ') + inline(r.text); });
    var rest = sec.blocks.map(function (b, k) { var t = it0.body[k], n = 0; qt.forEach(function (w) { if (t.indexOf(w) >= 0) n += idf(w); }); return { b: b, k: k, n: n }; })
      .filter(function (x) { return x.b.k !== 'row' && x.k !== openIdx && x.n > 0; }).sort(function (a, b) { return b.n - a.n; })
      .slice(0, 2).sort(function (a, b) { return a.k - b.k; }).map(function (x) { return inline(brief(x.b.t)); });
    var points = rows.concat(rest).slice(0, 4);
    if (points.length) out += '<ul class="cc-ask-key">' + points.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';
    return out + '<div class="cc-ask-from"><a href="' + esc(sec.url) + '" target="_blank" rel="noopener">Read more in the docs</a></div>';
  }

  // ---------- the engine itself: from its features page ----------
  var ENGINE_Q = /\bprototyp|\bengine\b|\bset ?up\b|\binstall|\baudit\b|\blint|\bparity\b|\bpublish|\bcontrol cent|\bspecs?\b|\bguidelines?\b|\bdecisions? record|\bplayground\b|\btheme|\bgenerate\b|\bfigma into code\b|\bcode into figma\b|\bhelp me\b|\bhow (can|do) (i|we)\b|\bcan (it|the engine|you)\b|\bclaude code\b/;
  function engineAnswer(q, comps, strict) {
    var H = window.CC_ENGINE_HELP; if (!H || (!strict && !ENGINE_Q.test(q.toLowerCase()))) return null;
    if (comps.length && !/\bprototyp|\bengine\b|\bclaude code\b/i.test(q)) return null;
    var qt = Array.from(new Set(terms(phrases(q)))).filter(function (w) { return !/^(help|can|how|do|doe|engine|claude)$/.test(w); });
    if (!qt.length) return null;
    var ranked = H.parts.map(function (p) {
      var nb = terms(p.name), bag = terms([p.why, p.today, p.bullets.join(' '), p.asks.map(function (a) { return a.ask + ' ' + a.get; }).join(' ')].join(' '));
      var s = 0; qt.forEach(function (w) { if (nb.indexOf(w) >= 0) s += 4; else if (bag.indexOf(w) >= 0) s += 1; });
      p.asks.forEach(function (a) { var t = terms(a.ask); if (qt.length > 1 && qt.every(function (w) { return t.indexOf(w) >= 0; })) s += 8; });
      return { p: p, s: s };
    }).filter(function (x) { return x.s >= 3; }).sort(function (a, b) { return b.s - a.s; });
    if (!ranked.length || ranked[0].s < 8) return null;
    { var nb0 = terms([ranked[0].p.name, ranked[0].p.why, ranked[0].p.today, ranked[0].p.bullets.join(' ')].join(' ')); if (qt.filter(function (w) { return nb0.indexOf(w) >= 0; }).length / qt.length < 0.5 || !distinctOk(qt, function (w) { return nb0.indexOf(w) >= 0; })) return null; }
    var p = ranked[0].p, stage = p.stage || 'Ready to use';
    var out = '<p class="cc-ask-lead">' + esc(p.name) + ' is ' + (stage === 'Ready to use' ? 'ready to use' : stage === 'Early development' ? 'in early development' : 'coming soon') + '.</p>';
    if (p.why) out += '<p>' + inline(p.why) + '</p>';
    if (p.today) out += '<p class="cc-ask-key"><strong>What works today.</strong> ' + inline(p.today.charAt(0).toUpperCase() + p.today.slice(1)) + '</p>';
    var starter = /\bprototyp|\bscreen\b|\bpage\b/i.test(q) ? prototypeStarter(q) : '';
    if (starter) out += starter;
    if (p.asks.length) {
      var asks = p.asks.map(function (a, i) { var t = terms(a.ask + ' ' + a.get), k = 0; qt.forEach(function (w) { if (t.indexOf(w) >= 0) k++; }); return { a: a, k: k, i: i }; })
        .sort(function (x, y) { return y.k - x.k || x.i - y.i; }).map(function (x) { return x.a; });
      var cmd = function (a) { return '<li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(a.ask)) + '</q></p><span>' + inline(a.get) + '</span></li>'; };
      out += '<h4 class="cc-ask-key">Or ask your agent</h4><ul class="cc-ask-asks cc-ask-key">' + cmd(asks[0]) + '</ul>';
      if (asks.length > 1) out += '<h4>Other requests</h4><ul class="cc-ask-asks">' + asks.slice(1, 4).map(function (a) {
        return '<li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(a.ask)) + '</q></p><span>' + inline(a.get) + '</span></li>';
      }).join('') + '</ul>' + (p.asks.length > 4 ? '<p class="cc-ask-more">and ' + (p.asks.length - 4) + ' more on the features page.</p>' : '');
    } else if (p.bullets.length) out += '<h4>What it will do</h4>' + list(p.bullets, 4);
    var alt = ranked.slice(1, 3).map(function (x) { return x.p.name; });
    // No "Also related" questions: an answer ends with its answer (the owner's, 15 December 2026).
    return out + '<div class="cc-ask-from"><span>From the engine’s features page</span><a href="' + esc(H.url + '#' + p.anchor) + '" target="_blank" rel="noopener">Open in the docs</a></div>';
  }
  // A screen described in the question, matched part by part to the system's components.
  function prototypeStarter(q) {
    var m = q.match(/\b(?:prototype|screen|page)\b(?:\s+(?:of|for|with|showing|that))?\s+(.{12,})$/i); if (!m) return '';
    var desc = m[1].replace(/[?.!]+$/, '');
    var bits = desc.split(/,|\band\b|\bwith\b|\bplus\b/i).map(function (b) { return b.trim(); }).filter(function (b) { return terms(b).length; });
    var picks = [];
    bits = bits.filter(function (b) { return terms(b).some(function (w) { return !/^(screen|page|view|prototype)$/.test(w); }); });
    bits.forEach(function (b) {
      var named = findComponent(phrases(b)), r = named ? [{ d: named, s: 9 }] : rankComponents(b);
      if (r.length && r[0].s >= 2.5 && !picks.some(function (x) { return x.c === r[0].d.name; })) picks.push({ part: b, c: r[0].d.name });
    });
    if (!picks.length) return '';
    var req = 'Build a prototype of ' + desc + ', with ' + picks.map(function (x) { return x.c; }).join(', ') + ' from our design system';
    return '<h4 class="cc-ask-key">Your screen, from ' + esc(SYS) + '’s components</h4><dl class="cc-ask-kv cc-ask-key">' + picks.map(function (x) { return '<dt>' + esc(x.part) + '</dt><dd>' + pillLink(x.c) + '</dd>'; }).join('') + '</dl>' +
      '<h4 class="cc-ask-key">Or ask your agent</h4><ul class="cc-ask-asks cc-ask-key"><li><p class="cc-ask-example">For example, using the engine, tell your agent: <q>' + esc(plainAsk(req)) + '</q></p><span>The engine’s live checks hold each edit to these components.</span></li></ul>';
  }

  function compareAnswer(a, b) {
    var first = function (t) { return (t || '').split(/(?<=\.)\s/)[0]; };
    var out = '<p class="cc-ask-lead">' + pillLink(a.name) + (LANG === 'pt' ? ' e ' : ' and ') + pillLink(b.name) + (LANG === 'pt' ? ' lado a lado.' : ' side by side.') + '</p>';
    out += '<dl class="cc-ask-kv cc-ask-key">' + [a, b].map(function (d) { return '<dt>' + pillLink(d.name) + '</dt><dd>' + inline(first(d.forWhat) || first(String((compByName(d.name) || {}).description || '')) || 'No written guidance yet.') + '</dd>'; }).join('') + '</dl>';
    var na = a.bullets('When not to use it')[0], nb = b.bullets('When not to use it')[0];
    if (na || nb) out += '<h4>Not for</h4><dl class="cc-ask-kv">' + [[a, na], [b, nb]].map(function (x) { return '<dt>' + pillLink(x[0].name) + '</dt><dd>' + inline(x[1] || 'Nothing written.') + '</dd>'; }).join('') + '</dl>';
    var pa = a.props.map(function (p) { return p.name; }), pb = b.props.map(function (p) { return p.name; });
    var both = pa.filter(function (p) { return pb.indexOf(p) >= 0; });
    var onlyA = pa.filter(function (p) { return pb.indexOf(p) < 0; }), onlyB = pb.filter(function (p) { return pa.indexOf(p) < 0; });
    out += '<h4>Props</h4><dl class="cc-ask-kv">' +
      '<dt>Both take</dt><dd>' + (both.length ? both.map(pill).join(' ') : 'None in common') + '</dd>' +
      '<dt>Only ' + esc(a.name) + '</dt><dd>' + (onlyA.length ? onlyA.slice(0, 10).map(pill).join(' ') + (onlyA.length > 10 ? ' +' + (onlyA.length - 10) : '') : 'None') + '</dd>' +
      '<dt>Only ' + esc(b.name) + '</dt><dd>' + (onlyB.length ? onlyB.slice(0, 10).map(pill).join(' ') + (onlyB.length > 10 ? ' +' + (onlyB.length - 10) : '') : 'None') + '</dd></dl>';
    var ra = a.bullets('Mistakes made with it').concat(a.bullets('When not to use it')).filter(function (m) { return m.indexOf(b.name) >= 0 || (b.tag && m.indexOf(b.tag) >= 0); });
    var rb = b.bullets('Mistakes made with it').concat(b.bullets('When not to use it')).filter(function (m) { return m.indexOf(a.name) >= 0 || (a.tag && m.indexOf(a.tag) >= 0); });
    if (ra.length || rb.length) out += '<h4>What the guidance says about the two</h4>' + list(ra.concat(rb), 4);
    return out + '<div class="cc-ask-from"><span>From ' + pillLink(a.name) + ' and ' + pillLink(b.name) + ' · What it is for · What it takes</span>' + (a.figma ? '<a href="' + esc(a.figma) + '" target="_blank" rel="noopener">' + esc(a.name) + ' in Figma</a>' : '') + (a.codeUrl ? '<a href="' + esc(a.codeUrl) + '" target="_blank" rel="noopener">' + esc(a.name) + ' in code</a>' : '') + (b.figma ? '<a href="' + esc(b.figma) + '" target="_blank" rel="noopener">' + esc(b.name) + ' in Figma</a>' : '') + (b.codeUrl ? '<a href="' + esc(b.codeUrl) + '" target="_blank" rel="noopener">' + esc(b.name) + ' in code</a>' : '') + '</div>' +
      suggest(['When should I use ' + a.name + '?', 'When should I use ' + b.name + '?']);
  }

  var NOTJOB = /\bhow much\b|\bwhen (did|was|were|is|will|do)\b|\b(pay|paying|paid|cost|costs|price|pricing|seats?|hours|saved|commit|format|launch(es|ed)?|deadline|esm|bundle|tree-?shak\w*|sbom|throttl\w*|licen[cs]e|budget|salary|quarter|roadmap)\b/i;
  // Whether a component's own name, purpose or one of its uses says the job asked: half its words, in one of those lines.
  function saysJob(q, d, sure) {
    var nameW = terms(splitName(d.name)).map(stemW), JOBNOISE = /^(use|show|need|want|let|display|pick|choose|component|user|people|person|someone|someth|screen|page|thing|one|small|big|right|best|way|have|add|put|can|page|enter|system|design)$/;
    var side = function (s) { return Array.from(new Set(terms(splitName(s)).filter(function (w) { return !JOBNOISE.test(w) && !GENERIC[w]; }).map(stemW))); };
    var lines = [d.forWhat || ''].concat(d.bullets ? d.bullets('When to use it') : []).map(function (l) { return terms(splitName(l)).map(stemW).concat(nameW); }); if (!lines.length) lines = [nameW];
    return [side(q), side(phrases(q))].some(function (ws) { if (!ws.length) return !sure; return lines.some(function (t) { return ws.filter(function (w) { return t.some(function (x) { return x === w || (w.length >= 5 && x.indexOf(w) === 0) || (x.length >= 5 && w.indexOf(x) === 0); }); }).length / ws.length >= 0.5; }); });
  }
  // Whether a question asks which component to use: a need told in words, no component of the system named.
  var CHOOSES = /\b(what|which) (one |component |field |control |button |input |chart |card )?(do|should|can|could|would|must) (i|we|you|one) (use|show|put|pick|choose|reach|go|display)\b|\bwhat (goes|to use|would work|works)\b|\b(which|what) (component|one|field|control|input|button|chart|card|modal|loader|element|widget)\b|\b(some|a|any) (way|component|thing|control|field) (to|for|that|which)\b|\bcomponent (for|to|that)\b|\bhow (do|can|should|would) (i|we) (show|let|display|ask|tell|warn|group|mark|separate|confirm|point|present|offer|cover|block)\b|\b(i|we) (need|want|have to|would like|must)\b|^\s*(need|want|something|somewhere)\b/i,
    ESCOLHE = /\b(que|qual)( e| sera| seria)?( o| a)? ?(melhor |certo |certa )?(componente|campo|controlo|botao|elemento|grafico|cartao|modal|input|loader)\b|\b(o )?que (e que )?(uso|usamos|devo usar|devemos usar|posso usar|ponho|mostro|meto|escolho)\b|\b(uso|usamos|ponho|meto|mostro) o que\b|\bcomo (e que )?(mostro|mostramos|junto|peco|deixo|aviso|separo|marco|apresento|agrupo|tapo|bloqueio)\b|\b(preciso|precisamos|quero|queremos|queria|gostava|tenho de|temos de) (?!saber|perceber|entender)|\bqual e\s*\??$/i,
    NOTCHOOSING = /\b(props?|tokens?|variables?|css|figma|commits?|versions?|releases?|changelog|decision|decided|engine|audit|how many|who|when (was|did|is)|hex|px|pixels|wcag|licen[cs]e|instead of using|(called|named) (before|now)|mean|difference|vs|versus|order|wording|written|write)\b/i,
    // A thing described with no question in it ("small bubble with a few words over an icon") asks which one it is
    DESCRIBES = function (q) { return !/^\s*(how|why|list|summari[sz]e|recommend|tell|explain|give|compare|translate|write|name|count|when|who|whose|where|is|are|am|was|were|do|does|did|can|could|should|would|will|has|have|may|must|if|and if|in what|in which|from|above|below|at what|what (is|are|was|does|do|did|happens))\b/i.test(q) && String(q).trim().split(/\s+/).length >= 7; };
  function choosing(q) {
    var pt = LANG === 'pt' ? plainPT(ctx.asked || q) : ''; if (namedIn(q).length || NOTCHOOSING.test(q) || NOCHOICE.test(q)) return false;
    return (pt ? ESCOLHE.test(pt) : CHOOSES.test(q)) || (!/\?\s*$/.test(pt || q) && DESCRIBES(q));
  }
  // Several could fit and none stands clear of the others: the nearest three, each with what the team wrote it is for,
  // so the reader picks instead of being told a guess.
  // far: nothing written says it of any of them, so they are only the nearest
  function shortlist(names, far) {
    ctx.guess = false; ctx.none = false; var PT = LANG === 'pt';
    return '<p class="cc-ask-lead ' + (far ? 'cc-ask-near' : 'cc-ask-short') + '">' + (far ? (PT ? 'Não encontro um componente com orientações que digam isso. Os mais próximos:' : 'I can’t find a component whose guidance says that. The closest:') : PT ? 'Não tenho a certeza. Deve ser um destes:' : 'I’m not certain. It’s likely one of these:') + '</p><dl class="cc-ask-kv cc-ask-key">' + names.slice(0, 3).map(function (n) {
      var d = DOCS[n] || {}; return '<dt>' + pillLink(n) + '<span class="cc-thumb cc-ask-pic" data-ask-pic="' + esc(n) + '" aria-hidden="true"></span></dt><dd>' + inline(sentence1(d.forWhat || '') || String((compByName(n) || {}).description || '') || (PT ? 'Sem orientações escritas.' : 'No written guidance yet.')) + '</dd>'; }).join('') + '</dl>' + handoff();
  }
  var ALLOWS = /^\s*(so |and |hey |hi )?((can|could|may|should|must) (i|we|you|it|an?|the)\b|(is|are) (it|we|you|people|users) (ok|okay|fine|allowed|acceptable|right|supposed)\b|does it make sense\b)|\b(allowed|ok|okay|acceptable|possible|yes or no|right|any problem( with (that|this|it))?)\s*\?*\s*$|\b(right|ok|okay|fine|good|suitable) for (an?|the|when)\b|\bworth \w+ing\b|\bwill (an?|the) [\w ]{3,40} do\b/i,
    IDLEYES = /^\s*(yes|sim)\b[.,]? (\S+ (has|tem|matches|coincide)\b|\d+ )/i,
    DECIDES = /^\s*(yes|no|sim|não|nao|partly|em parte|it was decided|do not|don[’']t|never|only|avoid|always|foi decidido|\S+ has no|\S+ não tem)\b/i;
  // Asked about one component, with no line that answers for certain: the lines of its own guidance nearest to what was
  // asked, said to be the nearest, so the reader judges. For "may I", what not to do with it comes first.
  function nearestLines(q, name, over) {
    var c = DOCS[name] && compByName(name); if (!c) return ''; var S = sameWords(), PT = LANG === 'pt', own = recordWords(name), g = guideOf(c);
    var t = ' ' + splitName(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '; S.phrases.forEach(function (p) { t = t.replace(p[0], p[1]); });
    var ws = jobWords(t).filter(function (w) { return own.indexOf(w) < 0 && !/^(ok|okay|fine|allow|right|instead|say|just|also|still|plugin|page|thing)$/.test(w); });
    var may = MAYI.test(q) || /^\s*(can|could|may|should|is|are|does|do|would|will)\b/i.test(q), rows = [];
    [['whenNotToUse', 1.15], ['mistakes', 1.1], ['limitations', 1.05], ['rules', 1], ['whenToUse', 0.95]].forEach(function (k) { g[k[0]].forEach(function (x) { x = String(x.text || x.rule || x).replace(/\s+/g, ' ').trim(); if (x && !rows.some(function (r) { return r.t === x; })) rows.push({ t: x, k: k[0], f: k[1], w: jobWords(x, true), g: Object.create(null) }); }); });
    if (!rows.length) return ''; var df = Object.create(null); rows.forEach(function (x) { x.w.forEach(function (w) { df[w] = (df[w] || 0) + 1; (S.of[w] || []).forEach(function (i) { x.g[i] = 1; }); }); });
    rows.forEach(function (x) { x.s = ws.reduce(function (s, w) { return s + (x.w.indexOf(w) >= 0 ? 1 : (S.of[w] || []).some(function (i) { return x.g[i]; }) ? 0.6 : 0) * Math.log(1.5 + rows.length / (df[w] || 1)); }, 0) * x.f; });
    var hit = rows.filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }), show = hit.slice(0, 3);
    if (may) rows.filter(function (x) { return x.k === 'whenNotToUse'; }).slice(0, 3).forEach(function (x) { if (show.indexOf(x) < 0 && show.length < 4) show.push(x); });
    if (!show.length || (over && over.indexOf(plainAnswer(inline(show[0].t)).trim().slice(0, 40)) >= 0)) return ''; ctx.guess = false; ctx.none = false; ctx.comp = c;
    return '<p class="cc-ask-lead cc-ask-short">' + (PT ? 'Não tenho essa resposta exata. O mais próximo nas orientações de ' + pillLink(name) + ':' : 'I don’t have that exact answer. The closest in the guidance of ' + pillLink(name) + ':') + '</p>' + key('<ul>' + show.map(function (x) { return '<li>' + inline(x.t) + '</li>'; }).join('') + '</ul>') + handoff();
  }
  // Another question answered on the way, with nothing of it left behind
  function askedInstead(q) {
    var keep = {}, k, h = ''; for (k in ctx) keep[k] = ctx[k]; ctx.meaning = true; ctx.none = false; ctx.guess = false; ctx.asked = q;
    try { h = answer(q); } catch (e) { h = ''; } for (k in ctx) delete ctx[k]; for (k in keep) ctx[k] = keep[k]; return h;
  }
  // Asked to hide or take away a part: the on or off option that shows it, before the one that holds its text
  function hidesIt(q, name) {
    q = String(q).replace(/\b(the|a|that|little) (x|cross)\b(?! axis)/i, '$1 close button');   // the X in a corner is what closes it
    if (!/\b(hide|hides|hiding|remove|removing|without|get(ting)? rid of|take (off|away|out)|turn(ing)? off|kill|drop|no longer show)\b/i.test(q)) return '';
    var c = compByName(name), ps = c ? ((c.api || {}).props || []) : [], S = sameWords(), own = recordWords(name), ws = jobWords(' ' + splitName(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ').filter(function (w) { return own.indexOf(w) < 0 && !/^(hide|remov|without|rid|turn|off|kill|drop|take|away|show|bottom|top)$/.test(w); });
    var hit = ps.filter(function (p) { return /^bool/i.test(p.type || ''); }).map(function (p) { var hides = /^(hide|no|without|disable)/i.test(p.name), w = jobWords(splitName(p.name).replace(/^\s*(show|hide|has|with|without|is|no)\b/i, ''), true); return { p: p, hides: hides, s: w.length ? w.filter(function (x) { return ws.indexOf(x) >= 0 || (S.of[x] || []).some(function (i) { return ws.some(function (y) { return (S.of[y] || []).indexOf(i) >= 0; }); }); }).length / w.length : 0 }; }).filter(function (x) { return x.s >= 0.5 && (x.hides || /^show/i.test(x.p.name)); }).sort(function (a, b) { return b.s - a.s; })[0];
    if (!hit) return ''; ctx.guess = false; ctx.none = false; ctx.comp = c; var on = hit.hides, n = '<code>' + esc(hit.p.name) + '</code>', d = hit.p.default;
    return '<p class="cc-ask-lead">' + (LANG === 'pt' ? (on ? 'Liga ' : 'Desliga ') + n + ' em ' + pillLink(name) + '.' : 'Turn ' + n + (on ? ' on' : ' off') + ' on ' + pillLink(name) + '.') + '</p>' + (d == null || d === '' ? '' : '<p class="cc-ask-key">' + (LANG === 'pt' ? 'Por omissão está ' + (/true/.test(d) ? 'ligado.' : 'desligado.') : 'It is ' + (/true/.test(d) ? 'on' : 'off') + ' by default.') + '</p>') + from(DOCS[name] || { name: name }, '');
  }
  // Asked to set, hide or choose something of a component, with no prop found for it: the options it takes, for the reader to pick
  var OPTIONISH = /\b(props?|property|setting|options?|types?|kinds?|variants?|states?|default\w*|hide|show|remove|get(s|ting)? rid of|turn(ed|s)? (it )?(on|off)|switch (it )?(on|off)|on (and|or) off|disable\w*|enable\w*|set|holds?)\b/i;
  function nearestOptions(q, name) {
    var c = compByName(name), ps = c ? ((c.api || {}).props || []) : []; if (!ps.length || !OPTIONISH.test(q)) return '';
    var PT = LANG === 'pt', own = recordWords(name), S = sameWords(), t = ' ' + splitName(q).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '; S.phrases.forEach(function (p) { t = t.replace(p[0], p[1]); });
    var ws = jobWords(t).filter(function (w) { return own.indexOf(w) < 0; }), g = Object.create(null); ws.forEach(function (w) { (S.of[w] || []).forEach(function (i) { g[i] = 1; }); });
    var rows = ps.map(function (p, i) { var w = jobWords(splitName(p.name) + ' ' + (p.values || []).join(' '), true); return { p: p, i: i, s: w.reduce(function (s, x) { return s + (ws.indexOf(x) >= 0 ? 1 : (S.of[x] || []).some(function (k) { return g[k]; }) ? 0.6 : 0); }, 0) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).slice(0, 6);
    // Something was asked for that none of them speaks of: no list stands in for the answer
    if (!rows[0].s && (/\bhow many\b/i.test(q) || ws.some(function (w) { return !/^(prop|propert|setting|option|type|kind|variant|state|default|hide|show|remov|turn|switch|disabl|enabl|set|hold|on|off)/.test(w); }))) return '';
    ctx.guess = false; ctx.none = false; ctx.comp = c;
    return '<p class="cc-ask-lead cc-ask-short">' + (PT ? 'Não tenho essa resposta exata. Estas são as opções de ' + pillLink(name) + ':' : 'I don’t have that exact answer. These are the options ' + pillLink(name) + ' takes:') + '</p><dl class="cc-ask-kv cc-ask-key">' + rows.map(function (x) {
      var p = x.p, d = p.default == null || p.default === '' ? '' : String(p.default).replace(/^['"]|['"]$/g, ''), v = p.values && p.values.length ? p.values.join(', ') : p.type === 'boolean' ? (PT ? 'ligado ou desligado' : 'on or off') : '';
      return '<dt><code>' + esc(p.name) + '</code></dt><dd>' + esc([v, d && (PT ? 'por omissão: ' : 'default: ') + (p.type === 'boolean' ? /true/.test(d) ? (PT ? 'ligado' : 'on') : (PT ? 'desligado' : 'off') : d)].filter(Boolean).join('. ')) + '</dd>';
    }).join('') + '</dl>' + handoff();
  }
  // The need a question tells against the answer found: one component where it stands clear, the nearest three where not.
  function chosenFor(q, html) {
    var t = plainAnswer(html), none = /cc-ask-(none|near)/.test(html), asks = choosing(q);
    // "Do we have a …", for a kind this system has none of
    if (!asks && /^\s*(so |hey |hi )?(do|does|is|are|have) (we|you|it|there|the system|this)\b/i.test(q) && !namedIn(q).length) { var ng = needRead(LANG === 'pt' ? ctx.asked || q : q); if (ng && ng.gone && !/\S+ (has no|não tem nenhum) /.test(t)) return noneOfKind(q, ng.gone.names[0]); }
    if (!asks && !none) return '';
    if (/--[a-z]|\btokens?\b/.test(q) || (String(ctx.asked || q).match(/\b[a-z]+\/[a-z]+\b/gi) || []).some(function (x) { return (sysData().allVars || []).some(function (v) { return v.figma === x; }); })) return '';
    if (/^\s*(No\. |No, |Não\. |Não, )?\S.{0,60} (has no|não tem nenhum)\b/.test(t) && !/has no (approved|prop|slots)/.test(t)) return '';
    var desc = DESCRIBES(q) || /^\s*(need|want|something|somewhere|some|an?)\b/i.test(q);
    // A question that already has an answer keeps it, unless what it has is a component picked or only spoken of
    if (!none && !/^\s*(Use|Usa|About|Sobre)\b/.test(t) && !desc) return '';
    if (/\b(components|componentes)\b/i.test(ctx.asked || q) || /\bcomponent \w+ed\b|\b(which|what) (constructor|slot|event|prop|property|method|function|file|command|folder|page|person|team)s?\b/i.test(q)) return '';
    if (!asks && !desc) return '';
    if (!asks && (namedIn(q).length || NOTCHOOSING.test(q) || ENGINEISH.test(String(q).toLowerCase()) || /^\s*(is|are|does|do|did|was|who|why|when|how (much|many|old))\b/i.test(q))) return '';
    var nr = needRead(LANG === 'pt' ? ctx.asked || q : q); if (nr && nr.gone && (asks || none)) return noneOfKind(q, nr.gone.names[0]);
    if (OPTIONISH.test(q) && whoIsIt(q, true).length) return '';
    var nh = needHits(q); if (!nh || nh.s < (asks ? 0.06 : 0.2)) return ''; var h1 = nh.hits.filter(function (h) { return h.d; })[0]; if (!h1 || !((h1.need || 0) >= 0.2 || h1.s >= 0.2 || (h1.job && h1.job.n >= 2))) return '';
    var hs = nh.hits.filter(function (h) { return h.d; }), top = hs[0], next = hs[1], said = (t.match(/^\s*Use ([A-Za-z][\w\/]*) ?\./) || [])[1];
    if (said && hs.some(function (h) { return h.d.name === said && h.s >= top.s * 0.6; })) return '';
    var clear = nh.s >= 0.3 && (!next || next.s <= top.s * 0.75);
    if (clear && !said && asks) return whichAnswer(q, hs.map(function (h, i) { return { d: h.d, s: 100 - i, need: true }; }));
    return shortlist([top.d.name].concat(said ? [said] : [], hs.slice(1).map(function (h) { return h.d.name; })).filter(function (n, i, all) { return all.indexOf(n) === i; }));
  }
  function whichAnswer(q, ranked) {
    var r = ranked || rankComponents(q);
    var jobish = /\b(for|to show|to display|to let|use|using|need|want|component|show|showing|display|let|lets|allow|pick|choose|when|best|right)\b/i.test(q) || q.trim().split(/\s+/).length <= 3;
    // Not a job at all (money, dates, commits, formats, how the library ships), or no clear match: say so, never guess.
    if (!ranked && (NOTJOB.test(q) || /^\s*who\b/i.test(q))) return noneAnswer(q, []);
    if (!ranked && (!r.length || r[0].s < 8 || !jobish)) return noneAnswer(q, jobish && r.length ? r : []);
    ctx.guess = true;
    if (!r[0].need && !saysJob(q, r[0].d)) {
      // Another near the top may say it in its own words; when none does, the nearest are named and nothing is chosen.
      var says = r.slice(1, 6).filter(function (x) { return x.s >= r[0].s * 0.6 && saysJob(q, x.d); })[0];
      if (says) r = [says].concat(r.filter(function (x) { return x !== says; }));
      else return shortlist(r.slice(0, 3).map(function (x) { return x.d.name; }), true);
    }
    if (saysJob(q, r[0].d, true)) ctx.guess = false;   // its own guidance says the job: nothing left to check
    var top = r[0].d, alt = r.slice(1, 4).map(function (x) { return x.d.name; });
    var out = '<p class="cc-ask-lead">Use ' + pillLink(top.name) + '.</p>';
    if (top.forWhat) out += key('<p>' + inline(sentence1(top.forWhat)) + '</p>');
    var w = top.bullets('When to use it').filter(function (l) { var m = l.match(/^\s*(?:only )?use `([A-Za-z][\w\/]*)`/i), o = m && compByName(m[1]); return !o || o.name === top.name; }); if (w.length) out += '<h4>Use it for</h4>' + list(w, 3);
    var wn = top.bullets('When not to use it'); if (wn.length) out += '<h4>Not for</h4>' + list(wn, 2);
    if (alt.length) out += '<h4>Also close</h4><div class="cc-ask-pills">' + alt.map(pillLink).join('') + '</div>';
    return out + from(top, 'What it is for · When to use it') + suggest(['How do I write ' + top.name + ' in code?', 'What props does ' + top.name + ' take?']);
  }

  // No answer here: the person can take the question to their own AI agent. The page copies it and sends nothing.
  function handoff() {
    var eng = String((D && D.engineCommand) || 'rms-design-system-engine').replace(/^[/$]+/, '');   // the page's own request form: every agent the engine runs in routes it
    return '<div class="cc-ask-handoff cc-ask-key"><button type="button" class="cc-btn--l cc-btn" data-copy="' + esc(eng + ' ' + (ctx.asked || '')) + '" title="Sends the request to your agent">' + ICON_SPARKLE + 'Ask an agent</button><span class="cc-decide-said"></span></div>';
  }
  function noneAnswer(q, r) {
    var near = (r || []).slice(0, 4).map(function (x) { return x.d.name; });
    return '<p class="cc-ask-lead cc-ask-none">I don’t know this one, and I won’t guess.</p>' +
      (near.length ? '<p>The nearest names it has are</p><div class="cc-ask-pills">' + near.map(pillLink).join('') + '</div>' : '') +
      (ctx.refused ? '' : handoff());
  }

  function tokenAnswer(q, c) {
    var all = (D.allVars || []).slice(); if (!all.length) return null;
    var direct = (q.match(/--[a-zA-Z0-9-]+/) || [])[0];
    if (!direct) { var path = (q.match(/[A-Za-z0-9]+(?:\/[A-Za-z0-9-]+){2,}/) || [])[0]; if (path) { var byPath = all.filter(function (v) { return v.figma === path; })[0]; if (byPath && byPath.var) direct = byPath.var; } }
    var hex = (q.match(/#[0-9a-fA-F]{3,8}\b/) || [])[0];
    var hits;
    var seen = {}; all = all.filter(function (v) { if (!v.var || seen[v.var]) return false; seen[v.var] = 1; return true; });
    if (direct) hits = all.filter(function (v) { return v.var === direct; });
    else if (hex) hits = all.filter(function (v) { return (v.values || []).some(function (x) { return String(x).toLowerCase() === hex.toLowerCase(); }); });
    else {
      var qt = Array.from(new Set(terms(q).filter(function (w) { return !/^(token|variable|value|which|name)$/.test(w); })));
      if (c) qt = qt.concat(terms(c.name));
      if (!qt.length) return null;
      var kind = /\bspacing\b|\bgap\b|\bmargin\b|\bpadding\b|\bspace\b/.test(q.toLowerCase()) ? /spacing|gap|space|padding|margin/ : /\bborder\b/.test(q.toLowerCase()) ? /border/ : /\bradius\b|\bcorner/.test(q.toLowerCase()) ? /radius/ : /\bshadow\b/.test(q.toLowerCase()) ? /shadow|elevation/ : /\bfont\b|\btext size\b|\btypograph/.test(q.toLowerCase()) ? /font|text|type/ : /\bcolou?r\b|\bbackground\b|\bhex\b/.test(q.toLowerCase()) ? /colou?r|background|fill/ : null;
      if (kind) { var byName = all.filter(function (v) { return kind.test(String(v.var)); }); all = byName.length ? byName : all.filter(function (v) { return kind.test(v.type || ''); }); }
      hits = all.map(function (v) {
        var nb = words(splitName(String(v.var).replace(/^--/, ''))).map(stem), db = terms(v.description || '');
        var s = 0; qt.forEach(function (w) { if (nb.indexOf(w) >= 0) s += 2; else if (db.indexOf(w) >= 0) s += 1; });
        if (/^--semantic/.test(v.var) && s) s += 2.5; // the shared token before a component's own // prefer the shared layer when it ties
        return { v: v, s: s };
      }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s || a.v.var.length - b.v.var.length; }).map(function (x) { return x.v; });
    }
    if (!hits.length) return null;
    var lt = q.toLowerCase(), lm = lt.match(/\b([a-z]+(?: [a-z]+)?) tokens\b/);
    if (lm && /^(the|all|our|any|list|show|which|what|are|there|is|many|some|these|those)$/.test(lm[1].replace(/^(the|all|our|any|list|show|which|what|are|there|is|how|many|does|do|we|have|got)\s+/, ''))) lm = null;   // "what tokens…" is a question, not a kind of token
    if (lm && !direct && !hex && hits.length > 1 && !/\b(which|what) tokens? (should|do|for)\b|\bthe token\b/.test(lt)) {
      var label = lm[1].replace(/^(the|all|our|any|list|show|which|what|are|there|is|how|many|does|do|we|have|got)\s+/, '');
      var shown = hits;
      return '<p class="cc-ask-lead">' + esc(SYS) + ' has ' + hits.length + ' ' + esc(label) + (hits.length === 1 ? ' token.' : ' tokens.') + '</p><dl class="cc-ask-kv cc-ask-key">' + shown.map(function (v) { var ms = v.modes || ['Value'], vs = v.values || []; var one = vs.every(function (x) { return x === vs[0]; }); return '<dt>' + pill(v.var) + '</dt><dd>' + (one ? pill(vs[0] == null ? 'not set' : vs[0]) : ms.map(function (m, i) { return pill(vs[i] == null ? 'not set' : vs[i]) + ' ' + esc(m); }).join(', ')) + '</dd>'; }).join('') + '</dl>' + '<div class="cc-ask-from"><span>From the system’s tokens</span></div>';
    }
    var t = hits[0];
    var modes = t.modes || ['Value'], vals = t.values || [];
    // One value in every mode is said once, as its value: never "Mode 1", Figma's default name (15 December 2026).
    if (vals.length && vals.every(function (x) { return x === vals[0]; })) { modes = ['Value']; vals = [vals[0]]; }
    // "What is the system's font": the typeface by its name first, its token after (the owner's, 15 December 2026).
    if (/\b(font|fonts|typeface|font family|letter ?type)\b/i.test(q) && !/\bsize|weight|line|height\b/i.test(q) && /font-?family|typeface/i.test(String(t.figma || '') + ' ' + String(t.var || ''))) {
      var faces = vals.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).map(function (x) { var f = String(x).split(',')[0].replace(/["']/g, '').trim(); return f.charAt(0).toUpperCase() + f.slice(1); });
      if (faces.length) return '<p class="cc-ask-lead">' + esc(SYS) + '’s typeface is ' + faces.map(esc).join(' and ') + '.</p>' +
        '<dl class="cc-ask-kv cc-ask-key"><dt>Token</dt><dd>' + pill(t.var || t.figma) + '</dd><dt>In Figma</dt><dd>' + pill(t.figma || '') + '</dd>' + (t.collection ? '<dt>Collection</dt><dd><span class="cc-ask-fact">' + esc(t.collection) + '</span></dd>' : '') + '</dl>';
    }
    var isCol = /colou?r/.test(t.type || '') || /^#|^rgb/.test(String(vals[0] || ''));
    var askValue = !hex && /\bvalue\b|\bhex\b|\bresolves?\b|\bwhat is the\b|\bhow (big|large|much)\b/i.test(q);
    var out = '<p class="cc-ask-lead">' + (hex ? 'The value ' + pill(hex) + ' is held by ' + pill(t.var) + '.' : askValue ? pill(t.var) + ' is ' + modes.map(function (m, i) { return pill(vals[i] == null ? 'not set' : vals[i]) + (modes.length > 1 ? ' in ' + esc(m) : ''); }).join(' and ') + '.' : 'Use ' + pill(t.var) + '.') + '</p>';
    if (t.description) out += '<p>' + inline(t.description) + '</p>';
    out += '<dl class="cc-ask-kv cc-ask-key">' + modes.map(function (m, i) {
      var v = vals[i]; return '<dt>' + esc(m) + '</dt><dd>' + (isCol && v ? '<span class="cc-ask-swatch" style="background:' + esc(v) + '"></span>' : '') + pill(v == null ? 'not set' : v) + '</dd>';
    }).join('') + '<dt>In Figma</dt><dd>' + pill(t.figma || '') + '</dd>' + (t.collection ? '<dt>Collection</dt><dd><span class="cc-ask-fact">' + esc(t.collection) + '</span></dd>' : '') + '</dl>';
    var users = Object.values(DOCS).filter(function (d) { return d.text.indexOf(t.var + '`') >= 0; }).map(function (d) { return d.name; });
    if (users.length) out += '<h4>Components that name it</h4><div class="cc-ask-pills">' + users.map(pillLink).join('') + '</div>';
    var used = (D.usedTokens || []).indexOf(t.var) >= 0 || (D.usedTokens || []).indexOf(t.figma) >= 0;
    if (D.usedTokens && D.usedTokens.length && !used && (D.notUsedYet || []).some(function (x) { return x === t.var || x === t.figma || (x && x.var === t.var); })) out += '<p>The code does not use it yet.</p>';
    if (hits.length > 1) out += '<h4>Also close</h4><div class="cc-ask-pills">' + hits.slice(1, 6).map(function (h) { return pill(h.var); }).join('') + '</div>';
    return out + '<div class="cc-ask-from"><span>From the token reference · ' + (D.allVars.length) + ' variables</span><a href="#tokens">Open Tokens</a></div>';
  }

  // Answers read straight from the page's data: who uses what, what changed, modes and brands, the framework, the version.
  function pairOf(q) {
    var lq = q.toLowerCase().replace(/[?!.,]/g, ' ');
    var m = lq.match(/\bis (?:an? |the )?([a-z][a-z ]{1,20}?) the same (?:thing )?as (?:an? |the )?([a-z][a-z ]{1,20}?)\s*$/) || lq.match(/^\s*(?:an? |the )?([a-z]+(?: [a-z]+)?)\s+(?:vs\.?|versus|or)\s+(?:an? |the )?([a-z]+(?: [a-z]+)?)\s*$/) || lq.match(/\bdifference between (?:an? |the )?([a-z]+) and (?:an? |the )?([a-z]+)/) || lq.match(/^\s*(?:an? |the )?([a-z]+(?: [a-z]+)?) is (?:the same (?:thing )?as|same as) (?:an? |the )?([a-z]+(?: [a-z]+)?)\s*$/);
    if (!m) return null; var pr = [m[1].trim(), m[2].trim()]; pr.same = /\bsame\b/.test(lq); return pr;
  }
  function pairAnswer(pair) {
    if (pair.some(function (w) { return terms(w).every(function (t) { return GENERIC[t]; }); })) return '';
    var pick = function (w) { var f = findComponents(phrases(w))[0]; if (f) return f; var fp = familyPick(w); return fp ? fp.d : null; };
    var a = pick(pair[0]), b = pick(pair[1]);
    if (!a && !b) return '';
    if (a && b && a === b) { ctx.comp = a; return '<p class="cc-ask-lead">' + (pair.same ? 'Yes. ' : '') + 'In ' + esc(SYS) + ', both are ' + pillLink(a.name) + '.</p>' + (a.forWhat ? '<p class="cc-ask-key">' + inline(sentence1(a.forWhat)) + '</p>' : '') + from(a, 'What it is for'); }
    if (a && b) { ctx.comp = a; return compareAnswer(a, b); }
    var has1 = a || b, miss = a ? pair[1] : pair[0];
    ctx.comp = has1;
    return '<p class="cc-ask-lead">' + esc(SYS) + ' has no ' + esc(miss) + '. Use ' + pillLink(has1.name) + '.</p>' + (has1.forWhat ? '<p class="cc-ask-key">' + inline(sentence1(has1.forWhat)) + '</p>' : '') + from(has1, 'What it is for');
  }
  function processAnswer(lq) {
    var what = /\bsla\b|\bhow (fast|quickly|long)\b/.test(lq) ? 'how fast design system fixes come'
      : /\bonboard|\badopt|\bkick(ing)? off\b|\bnew product\b/.test(lq) ? 'how a new product starts using the system'
      : /\bping\b|\bon-?call\b|\bcontact\b|\bescalat|\bbroken\b|\bwho (do|should)\b/.test(lq) ? 'who to contact when a component breaks'
      : /\bbug|\bissue\b/.test(lq) ? 'how to report a bug'
      : /\broadmap\b/.test(lq) ? 'a roadmap'
      : /\bnext release\b|\brelease (is )?(planned|date|schedule)\b|\bwhen is the next\b/.test(lq) ? 'when the next release is'
      : /\bchecklist\b|\bhand(ing)?[- ]?off\b/.test(lq) ? 'a hand-off checklist'
      : /\bsign-?off\b|\bapprov/.test(lq) ? 'who signs off a custom component'
      : /\bhear about\b|\bdeprecat/.test(lq) ? 'how teams hear about deprecations'
      : /\bonboard|\badopt|\bkick(ing)? off\b|\bnew product\b/.test(lq) ? 'how a new product starts using the system'
      : /\bdetach|\boverrid|\bcustomi/.test(lq) ? 'how to detach or override a component'
      : 'how to propose a new component or a change';
    var out = '<p class="cc-ask-lead">' + esc(SYS) + ' hasn’t written down ' + what + ' yet.</p><ul class="cc-ask-key"><li>Ask the design system team. Once they answer, add it to the written answers so the next person gets it straight away.</li>';
    var prods = sysData().productList || [];
    if (/\bdetach|\boverrid|\bcustomi/.test(lq) && prods.some(function (p) { return p.copy && p.copy.changed; })) out += '<li>The Products page shows which products already changed their own copy of a component, and how.</li>';
    if (what === 'when the next release is') { var rel = prods.map(function (p) { return p.copy && p.copy.release && p.copy.release.newest || p.latest; }).filter(Boolean)[0]; if (rel) out += '<li>The latest release is ' + pill(rel) + '.</li>'; }
    if (what === 'how teams hear about deprecations') out += '<li>Each component’s page lists its changes, newest first.</li>';
    return out + '</ul>';
  }
  function systemDataAnswer(q, lq, all) {
    var D = sysData(), comps = D.components || [], prods = D.productList || [];
    var one = all.length === 1 ? all[0] : (!all.length && /\b(it|this one|this component)\b/.test(lq) && !ENGINEISH.test(lq) && ctx.comp ? ctx.comp : null);   // "it" in an engine question is the engine
    var compOf = function (d) { return comps.find(function (x) { return x.name === d.name; }); };
    var foot = function (t) { return '<div class="cc-ask-from"><span>' + esc(t) + '</span></div>'; };
    var date = function (t) { return t ? dayKeyOf(t) : ''; };
    // Tokens nothing uses yet
    if (/\b(not|never|un) ?used\b|\b(arent|aren't|are not|isnt|isn't) used\b|\bunused\b|\bnobody uses\b|\bno one uses\b|\bdead\b|\borphan/.test(lq) && /\btokens?\b|\bvariables?\b/.test(lq)) {
      var nu = D.notUsedYet || [];
      if (!nu.length) return '<p class="cc-ask-lead">Every token in ' + esc(SYS) + ' is used by at least one component.</p>' + foot('From the token usage');
      var groups = {}; nu.forEach(function (t) { var g = String(t).split('/').slice(0, 2).join('/'); groups[g] = (groups[g] || 0) + 1; });
      var gs = Object.keys(groups).sort(function (a, b) { return groups[b] - groups[a]; });
      return '<p class="cc-ask-lead">' + nu.length + ' tokens aren’t used by any component yet.</p><ul class="cc-ask-key">' +
        gs.map(function (g) { return '<li>' + pill(g) + ': ' + groups[g] + '</li>'; }).join('') + '</ul>' + foot('From the token usage');
    }
    // Who uses a component
    if (one && CHANGED.test(lq) && !USAGE.test(lq)) {
      var cc0 = compOf(one), lg = cc0 ? changesTo(cc0) : []; ctx.comp = one;
      if (!lg.length) return '<p class="cc-ask-lead">' + pillLink(one.name) + ' has no recorded changes.</p>' + foot('From the Activity page');
      return '<p class="cc-ask-lead">' + pillLink(one.name) + ' last changed on ' + esc(date(lg[0].date)) + ', ' + esc(whereSaid(lg[0])) + '.</p><ul class="cc-ask-key">' + lg.slice(0, 3).map(function (e) { return '<li>' + esc(date(e.date)) + ' · ' + esc(capSaid(whereSaid(e))) + ': ' + esc(String(e.subject || '').replace(/^#\d+\s*-\s*/, '')) + '</li>'; }).join('') + '</ul>' + foot('From the Activity page');
    }
    if (one && USAGE.test(lq)) {
      var c = compOf(one); if (!c) return '';
      ctx.comp = one;
      // The products whose code has it, then the components built from it, unless only the products are asked for.
      var u = c.usage || [], inner = /\b(products?|teams?)\b/.test(lq) ? [] : builtFrom(c.name), nI = inner.length, U = function (en, p) { return LANG === 'pt' ? p : en; };
      var held = nI ? '<h4 class="cc-ask-key">Components built from it</h4><div class="cc-ask-pills cc-ask-key">' + inner.map(nameLink).join('') + '</div>' : '';
      if (!u.length) return '<p class="cc-ask-lead">No product uses ' + pillLink(c.name) + (nI ? U(' yet, and ' + nI + (nI === 1 ? ' component is' : ' components are') + ' built from it.', ', e ' + nI + (nI === 1 ? ' componente é construído' : ' componentes são construídos') + ' com ele.') : ' yet.') + '</p>' + held + foot('From the Products page');
      var file = c.api && c.api.file, out = '<p class="cc-ask-lead">' + (nI ? U(u.length + (u.length === 1 ? ' product' : ' products') + ' and ' + nI + (nI === 1 ? ' component' : ' components') + ' use ', u.length + (u.length === 1 ? ' produto' : ' produtos') + ' e ' + nI + (nI === 1 ? ' componente' : ' componentes') + ' usam ') : u.length === 1 ? '1 product uses ' : u.length + ' products use ') + pillLink(c.name) + '.</p><ul class="cc-ask-key"' + (nI ? ' data-list' : '') + '>';   // kept a list beside the components, so neither is cut for the other
      out += u.map(function (x) {
        var p = prods.find(function (y) { return y.key === x.key; }) || {}, cp = p.copy || {};
        var note2 = x.copied ? ((cp.changedFiles || []).indexOf(file) >= 0 ? 'It carries its own copy of the file, and has changed it.' : 'It carries its own copy of the file, unchanged.') : 'It installs the system.';
        return '<li><strong>' + esc(x.name) + '</strong>. ' + note2 + '</li>';
      }).join('') + '</ul>';
      return out + held + foot('From the Products page');
    }
    // Which products use the system - never when the question names one of its components, which is a question about
    // that component: "how many products use <component>" was answered "2 products use <the system>", a different
    // number about a different thing (the owner's, 15 December 2026).
    if (!all.length && !namesAComponent(lq) && !findComponents(phrases(lq)).length && (/\b(which|what|how many) products\b|\bwho uses (the|our) (system|design system|library)\b|\badoption\b/.test(lq))) {
      if (!prods.length) return '<p class="cc-ask-lead">No products are connected yet.</p>' + foot('From the Products page');
      var out2 = '<p class="cc-ask-lead">' + (prods.length === 1 ? '1 product uses ' : prods.length + ' products use ') + esc(SYS) + '.</p><ul class="cc-ask-key">';
      out2 += prods.map(function (p) {
        var cp = p.copy, how = cp ? 'carries a copy of ' + cp.files + ' component files, ' + cp.changed + ' of them changed' : 'installs the system';
        return '<li><strong>' + esc(p.name) + '</strong>, ' + (p.uses || !p.installs ? 'on version ' + esc(p.uses || '?') : 'with no version named: ' + installedAs(p)) + (p.behind ? ', behind the latest' : '') + '. It ' + how + '.</li>';
      }).join('') + '</ul>';
      return out2 + foot('From the Products page');
    }
    // What changed recently, across the system
    if (!all.length && !ENGINEISH.test(lq) && (/\bwhat('s| has| is)? (changed|new)\b|\bwhats new\b|\brecent changes\b|\blatest changes\b|\brelease notes\b|\bchangelog\b|\bbreaking changes?\b|\bchanged (recently|lately|this (week|month))\b|\bwhat chang/.test(lq))) {
      var top = changesAll().slice(0, 5);
      if (!top.length) return '';
      return '<p class="cc-ask-lead">The latest changes to ' + esc(SYS) + '’s components, tokens and decisions.</p><ul class="cc-ask-key">' + top.map(function (x) {
        return '<li>' + esc(date(x.e.date)) + ' · ' + (x.of.length ? x.of.slice(0, 3).map(pillLink).join(' ') + ' ' : '') + esc(capSaid(whereSaid(x.e))) + ': ' + esc(String(x.e.subject || '').replace(/^#\d+\s*-\s*/, '')) + '</li>';
      }).join('') + '</ul>' + foot('From the Activity page');
    }
    // Modes, dark mode and brands
    if (/\bdark\b|\blight mode\b|\bmodes?\b|\bthem(e|es|ing)\b|\bbrands\b|\bwhich brand\b|\bbreakpoints?\b/.test(lq) && !/\bengine\b|\bcheck(s|ed)?\b|\btest|\bhandle|\bcolou?rs?\b|\btokens?\b|\bbackground\b|\bhow (do|can) (i|we) (add|create|make)\b/.test(lq) && !/--/.test(q)) {
      var modes = D.modes || [], br = (D.brands && D.brands.list) || [];
      if (!modes.length && !br.length) return '';
      var th = modes.find(function (m) { return m.colour; });
      var bp = modes.find(function (m) { return !m.colour; });
      // Asked about breakpoints or brands and there are none, the answer says so: it never slides over to the themes,
      // which is a different question (the owner's, 15 December 2026). And "Yes." belongs to a yes-or-no question
      // alone: "how many themes do we have" is answered with the number, never with a yes.
      var yesNo = /^\s*(do|does|is|are|have|has|can|did)\b/.test(lq) && !/\bhow many\b|\bhow much\b|\bwhat\b|\bwhich\b/.test(lq);
      var asksBp = /\bbreakpoints?\b|\bscreen sizes?\b/.test(lq), asksBr = /\bbrands?\b/.test(lq);
      var lead = asksBp ? (bp ? esc(SYS) + ' has ' + bp.values.length + ' breakpoint' + (bp.values.length === 1 ? '' : 's') + ': ' + bp.values.map(function (v) { return v.label; }).join(', ') + '.' : esc(SYS) + ' has no breakpoints recorded.')
        : asksBr ? (br.length ? esc(SYS) + ' has ' + br.length + ' brand' + (br.length === 1 ? '' : 's') + ': ' + br.map(function (b) { return b.name; }).join(', ') + '.' : esc(SYS) + ' has no brands recorded.')
        : th ? (yesNo ? 'Yes. ' : '') + esc(SYS) + ' has ' + th.values.map(function (v) { return v.label; }).join(' and ') + ' themes.'
        : esc(SYS) + ' has ' + modes.length + ' set' + (modes.length === 1 ? '' : 's') + ' of modes.';
      var out3 = '<p class="cc-ask-lead">' + lead + '</p><ul class="cc-ask-key">';
      modes.forEach(function (m) {
        var vals = m.values.map(function (v) { return v.label; }).join(', ');
        var on = m.values.filter(function (v) { return v.value; })[0];
        out3 += '<li><strong>' + esc(m.label) + '</strong>: ' + esc(vals) + '.' + (on ? ' Switch with ' + pill(m.attr + '="' + on.value + '"') + '.' : '') + '</li>';
      });
      if (br.length) out3 += '<li><strong>Brands</strong>: ' + esc(br.map(function (b) { return b.name; }).join(', ')) + '. A brand changes values, never structure.</li>';
      return out3 + '</ul>' + foot('From the system’s tokens');
    }
    // Framework
    if (/\breact\b|\bangular\b|\bvue\b|\bsvelte\b|\bweb components?\b|\bframeworks?\b/.test(lq) && !/\bhow (do i |to )?write\b|\bshow me\b|\bsnippet\b|\bexample\b/.test(lq)) {
      var syn = {}; comps.forEach(function (c) { var k = c.api && c.api.syntax; if (k) syn[k] = (syn[k] || 0) + 1; });
      var ks = Object.keys(syn).sort(function (a, b) { return syn[b] - syn[a]; });
      if (!ks.length) return '';
      var NAME = { vue: 'Vue', react: 'React', jsx: 'React', tsx: 'React', angular: 'Angular', svelte: 'Svelte', html: 'Web Components', lit: 'Web Components' };
      var main = NAME[ks[0]] || ks[0], asked = (lq.match(/\b(react|angular|vue|svelte|web components?)\b/) || [])[1];
      var has = ks.map(function (k) { return (NAME[k] || k).toLowerCase(); });
      var lead2 = asked && has.indexOf(asked.replace(/s$/, '')) < 0 && has.indexOf(asked) < 0
        ? 'No. ' + esc(SYS) + '’s components are written in ' + esc(main) + ', and there is no ' + esc(asked.replace(/^\w/, function (x) { return x.toUpperCase(); })) + ' version in the code it reads.'
        : esc(SYS) + '’s components are written in ' + esc(main) + '.';
      return '<p class="cc-ask-lead">' + lead2 + '</p><ul class="cc-ask-key">' + ks.map(function (k) { return '<li>' + esc(NAME[k] || k) + ': ' + syn[k] + ' components</li>'; }).join('') + '</ul>' + '<p class="cc-ask-key">' + (LANG === 'pt' ? 'O motor lê Vue, React, Lit, Angular e web components simples.' : 'The engine itself reads Vue, React, Lit, Angular and plain web components.') + '</p>' + foot('From the component code');
    }
    // Version
    if (!all.length && !ENGINEISH.test(lq) && /\b(which|what|latest|current) (version|release)\b|\bversion (is|am|are|\d)\b|\bam i behind\b|\bupgrade\b|\bverison\b|\bversion of the package\b/.test(lq)) {
      var rel = prods.map(function (p) { return p.copy && p.copy.release && p.copy.release.newest || p.latest; }).filter(Boolean)[0];
      if (!rel) return '';
      var out4 = '<p class="cc-ask-lead">The latest release of ' + esc(SYS) + ' is ' + pill(rel) + '.</p>';
      if (prods.length) out4 += '<ul class="cc-ask-key">' + prods.map(function (p) { return '<li><strong>' + esc(p.name) + '</strong> ' + (p.uses ? 'is on ' + esc(p.uses) + (p.behind ? ', behind.' : p.behind === null ? '.' : ', up to date.') : p.installs ? 'names no version: ' + installedAs(p) + '.' : 'names no version.') + '</li>'; }).join('') + '</ul>';
      return out4 + foot('From the Products page');
    }
    return '';
  }
  function statusAnswer(q) {
    var comps = Object.values(DOCS);
    var documented = comps.filter(function (d) { return d.forWhat; }).length, undocumented = comps.length - documented;
    var withIssues = D.components.filter(function (c) { return (((c.a11y || {}).checked || {}).issues || []).length; }).length;
    var differ = comps.filter(function (d) { var h = (d.sec['Where the design and the code differ'] || '').split('\n')[0]; var m = h.match(/(\d+) differ/); return m && +m[1] > 0; }).length;
    var todo = D.systemTodo || [], kinds = {};
    todo.forEach(function (t) { kinds[t.kind] = (kinds[t.kind] || 0) + 1; });
    var out = '<p class="cc-ask-lead">' + (comps.length - differ) + ' of ' + comps.length + ' components match Figma, ' + documented + ' have written guidance, and ' + withIssues + ' have an accessibility issue.</p><ul class="cc-ask-key">' +
      '<li>' + documented + ' components have written guidance and ' + undocumented + ' have none yet.</li>' +
      '<li>' + differ + ' components differ between Figma and the code in at least one place.</li>' +
      '<li>' + withIssues + ' components had an accessibility issue at their last check.</li>' +
      '<li>' + (D.usedTokens || []).length + ' of ' + (D.allVars || []).length + ' variables are used in the code.</li>' +
      '<li>' + todo.length + ' system tasks are open (' + Object.keys(kinds).map(function (k) { return kinds[k] + ' ' + k.toLowerCase(); }).join(' · ') + ').</li></ul>';
    return out + '<div class="cc-ask-from"><span>From the control center’s data, built ' + esc(D.builtAt ? dayKeyOf(D.builtAt) : '') + '</span><a href="#status">Open Status</a></div>' + suggest(['Which components have accessibility issues?', 'What should I fix first?']);
  }

  function a11ySystemAnswer() {
    var list2 = D.components.map(function (c) { return { n: c.name, k: (((c.a11y || {}).checked || {}).issues || []).length }; }).filter(function (x) { return x.k; }).sort(function (a, b) { return b.k - a.k; });
    var crit = ((D.wcag21 || {}).criteria || []).length;
    var out = '<p class="cc-ask-lead">' + list2.length + ' components had an accessibility issue at their last check.</p><p>Every build checks ' + crit + ' WCAG 2.1 criteria. The most issues are on</p>' +
      '<div class="cc-ask-pills cc-ask-key">' + list2.map(function (x) { return pillLink(x.n); }).join('') + '</div>';
    return out + '<div class="cc-ask-from"><span>From the accessibility results</span><a href="#accessibility">Open Accessibility</a></div>' + (list2[0] ? suggest(['Accessibility issues on ' + list2[0].n]) : '');
  }

  function decisionAnswer(q) {
    var qt = terms(q).filter(function (w) { return !/^(decid|decision|agree|why)$/.test(w); });
    var hits = (D.decisions || []).map(function (d) {
      var bag = terms([d.what, d.why, d.page, d.component, d.about].join(' ')); var s = 0; qt.forEach(function (w) { if (bag.indexOf(w) >= 0) s++; }); return { d: d, s: s };
    }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 4);
    if (!hits.length) return null;
    var noWhy = /\bwhy\b/.test(String(q).toLowerCase()) && !hits.some(function (h) { return h.d.why; });
    var out = '<p class="cc-ask-lead">' + (noWhy ? 'No reason was written down for ' + (hits.length > 1 ? 'these decisions' : 'this decision') + '.' : 'The team decided this ' + (hits.length > 1 ? hits.length + ' times on related points' : 'once') + '.') + '</p><ul class="cc-ask-key">' + hits.map(function (h) {
      var d = h.d; return '<li>' + inline(String(d.what || '').slice(0, 220) + (String(d.what || '').length > 220 ? '…' : '')) + (d.why ? ' ' + inline(d.why) : '') + ' <span class="cc-ask-sub">' + esc([d.page || d.component, (d.at || '').slice(0, 10)].filter(Boolean).join(' · ')) + '</span></li>';
    }).join('') + '</ul>';
    return out + '<div class="cc-ask-from"><span>From the team’s decisions</span><a href="#decisions">Open Decisions</a></div>';
  }

  // ---------- the panel ----------
  var ICON_ASK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8.5L5.5 14v-2.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z"/><path d="M6.4 6.2a1.6 1.6 0 1 1 2.2 1.5c-.4.2-.6.5-.6.9M8 10h0"/></svg>';
  var ICON_X = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  // A sparkle for asking an agent, drawn in the page's own mark style (16px, 1.5 stroke), so it reads with the decision marks.
  var ICON_SPARKLE = '<svg class="cc-decide-mark" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 2.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4Z"/><path d="M12.25 9.75c.2 1.2.55 1.55 1.75 1.75-1.2.2-1.55.55-1.75 1.75-.2-1.2-.55-1.55-1.75-1.75 1.2-.2 1.55-.55 1.75-1.75Z"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 1.5 7 9"/><path d="M14.5 1.5 10 14.5 7 9 1.5 6Z"/></svg>';   // a paper plane


  var root, log, input;
  function build() {
    root = document.createElement('div');
    root.className = 'cc-comp-panel cc-comp-panel--wide is-top cc-ask'; root.hidden = true;
    root.innerHTML = '<div class="cc-comp-panel-scrim" data-ask-close></div>' +
      '<div class="cc-comp-panel-box" role="dialog" aria-modal="true" aria-labelledby="cc-ask-title" tabindex="-1">' +
      '<div class="cc-panel-back" data-ask-close><button type="button" class="cc-btn--text cc-comp-panel-close" data-ask-close aria-label="Back"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg><span class="cc-panel-back-to">Back</span></button></div>' +
      '<div class="cc-tk-detail cc-row-detail cc-ask-shell">' +
      '<header class="cc-panel-head"><h2 id="cc-ask-title">Ask ' + esc(SYS) + '</h2></header>' +
      '<div class="cc-panel-body cc-ask-log" aria-live="polite"></div>' +
      '<footer class="cc-ask-foot"><form class="cc-ask-form"><input class="cc-input" type="text" placeholder="Ask a follow-up" aria-label="Your question" autocomplete="off">' +
      '<button type="submit" class="cc-btn cc-btn--fill cc-ask-send" aria-label="Ask">' + ICON_SEND + '</button></form>' +
      '<p class="cc-ask-note">Nothing you ask leaves your computer.</p></footer></div></div>';
    (document.querySelector('.cc-layout') || document.body).appendChild(root); // where the control center's own panels live, so its variables apply
    log = root.querySelector('.cc-ask-log'); input = root.querySelector('input');
    empty();
    root.addEventListener('click', function (e) { if (!log.contains(e.target) && e.target.closest('[data-ask-close]')) close(); });
    log.addEventListener('click', function (e) {
      var cp = e.target.closest('[data-ask-copy]');
      if (cp) { var txt = cp.getAttribute('data-ask-copy'); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { var lbl = cp.getAttribute('data-label') || cp.textContent; cp.textContent = LANG === 'pt' ? 'Copiado' : 'Copied'; setTimeout(function () { cp.textContent = lbl; }, 1500); }, function () { window.prompt('Copy this', txt); }); return; }
      if (e.target.closest('[data-ask-clear]')) { try { localStorage.removeItem(MISS_KEY); localStorage.removeItem(MEANT_KEY); } catch (x) {} var m = root.querySelector('.cc-ask-missed'); if (m) m.remove(); return; }
      var t = e.target.closest('[data-ask-close],[data-ask],[data-ask-go],[data-ask-unmean]'); if (!t) return;
      if (t.hasAttribute('data-ask-close')) close();
      else if (t.hasAttribute('data-ask')) { if (t.closest('.cc-ask-mean') && lastAsked) keepMeant(lastAsked, t.getAttribute('data-ask')); ask(t.getAttribute('data-ask'), ctx.lang, t.textContent); }
      else if (t.hasAttribute('data-ask-unmean')) { dropMeant(t.getAttribute('data-ask-unmean')); ask(t.getAttribute('data-ask-unmean'), ctx.lang); }
      else if (t.hasAttribute('data-ask-go')) { close(); location.hash = 'c-' + t.getAttribute('data-ask-go'); }
    });
    // The plane can always be pressed: with nothing typed, the field says what is missing (the page's own field error).
    var err = document.createElement('p'); err.id = 'cc-ask-err'; err.className = 'cc-ask-note cc-ask-err'; err.hidden = true; err.textContent = 'Type a question first.';
    var note = root.querySelector('.cc-ask-note'), line = document.createElement('div'); line.className = 'cc-ask-line';
    note.parentNode.insertBefore(line, note); line.appendChild(note); line.appendChild(err);   // the error takes the note's place, so the field never moves
    var clear = function () { if (!err.hidden) { err.hidden = true; note.style.visibility = ''; input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); } };
    input.addEventListener('input', clear);
    root.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); var v = input.value.trim();
      if (!v) { err.hidden = false; note.style.visibility = 'hidden'; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'cc-ask-err'); input.focus(); return; }
      clear(); input.value = ''; ask(v);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !root.hidden) close(); });
  }
  // Questions Ask could not answer, kept in this browser only (localStorage): nothing is sent anywhere.
  // The opening screen lists the most asked, so the team knows which answers to write next.
  var MISS_KEY = 'cc-ask-unanswered:' + (location.pathname || '/');
  function misses() { try { return JSON.parse(localStorage.getItem(MISS_KEY) || '[]'); } catch (e) { return []; } }
  function keepMiss(q) {
    try {
      var k = String(q).toLowerCase().replace(/[^a-z0-9à-ÿ ]/g, ' ').replace(/\s+/g, ' ').trim(); if (!k) return;
      var list = misses(), hit = list.filter(function (x) { return x.k === k; })[0];
      if (hit) { hit.n++; hit.at = Date.now(); hit.q = q; } else list.push({ k: k, q: q, n: 1, at: Date.now() });
      localStorage.setItem(MISS_KEY, JSON.stringify(list.slice(-200)));
    } catch (e) {}
  }
  // What a person picked under "Not what you asked?", by the question they had typed: the same question goes straight there
  // next time. In this browser only, cleared with the list of questions, and undone from the answer itself.
  var MEANT_KEY = 'cc-ask-meant:' + (location.pathname || '/'), lastAsked = '';
  function meantKey(q) { return String(q).toLowerCase().replace(/[^a-z0-9à-ÿ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function meants() { try { return JSON.parse(localStorage.getItem(MEANT_KEY) || '[]'); } catch (e) { return []; } }
  function keepMeant(q, to) { var k = meantKey(q); if (!k || k === meantKey(to)) return; try { localStorage.setItem(MEANT_KEY, JSON.stringify(meants().filter(function (x) { return x.k !== k; }).concat({ k: k, to: to }).slice(-200))); } catch (e) {} }
  function dropMeant(q) { var k = meantKey(q); try { localStorage.setItem(MEANT_KEY, JSON.stringify(meants().filter(function (x) { return x.k !== k; }))); } catch (e) {} }
  function missesBlock() {
    var list = misses().sort(function (a, b) { return b.n - a.n || b.at - a.at; }).slice(0, 5);
    if (!list.length) return '';
    var pt = LANG === 'pt';
    return '<div class="cc-ask-missed"><h4 class="cc-about-label">' + (pt ? 'Ainda sem resposta' : 'Not answered yet') + '</h4>' +
      '<p class="cc-ask-note">' + (pt ? 'As perguntas mais feitas a que o Ask não soube responder. Ficam só neste browser.' : 'The questions asked most that Ask couldn’t answer. Kept in this browser only.') + '</p>' +
      '<ul class="cc-ask-missed-list">' + list.map(function (x) { return '<li><button type="button" class="cc-btn-link" data-ask="' + esc(x.q) + '">' + esc(x.q) + '</button>' + (x.n > 1 ? ' <span class="cc-ask-note">' + x.n + (pt ? ' vezes' : ' times') + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="cc-btn cc-btn--s" data-ask-clear>' + (pt ? 'Limpar a lista' : 'Clear the list') + '</button></div>';
  }
  function empty() {
    var here = pageComp();
    var picks = here ? ['When should I use ' + here + '?', 'What props does it take?', 'Common mistakes with it']
      : ['Which component should I use to show a list of records?'].concat(examplePair(), mostUsed(1).map(function (n) { return 'Where is ' + n + ' in Figma?'; }), ['How can I do a prototype?']);
    log.innerHTML = '<div class="cc-ask-empty"><p>Ask about a component, a token or the engine. For example:</p><div class="cc-ask-try">' +
      picks.map(function (t) { return '<button type="button" class="cc-btn cc-btn--s cc-ask-ex" data-ask="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' + missesBlock() + '</div>';
  }
  function ask(q, lang, label, engine) {
    var e = log.querySelector('.cc-ask-empty'); if (e) e.remove();
    var qEl = document.createElement('div'); qEl.className = 'cc-ask-q'; qEl.textContent = label || q; log.appendChild(qEl);
    var a = document.createElement('div'); a.className = 'cc-ask-a cc-row-detail-body'; a.innerHTML = '<span class="cc-ask-dots" aria-label="Looking it up"><i></i><i></i><i></i></span>'; log.appendChild(a);
    toQuestion(qEl);
    load().then(function () { return partsFor(q); }).then(function () {
      setTimeout(function () {
        try { ctx.engine = !!engine; var mt = meants().filter(function (x) { return x.k === meantKey(q); })[0], html9 = answerAny(mt ? mt.to : q, lang); if (mt && /cc-ask-none/.test(html9)) { mt = null; html9 = answerAny(q, lang); } a.innerHTML = html9; lastAsked = q;
          if (mt) { var old9 = a.querySelector('.cc-ask-mean'); if (old9) old9.remove(); a.insertAdjacentHTML('beforeend', '<p class="cc-ask-when cc-ask-key">' + (LANG === 'pt' ? 'Da última vez escolheste “' : 'Last time you picked “') + esc(mt.to) + '”. <button type="button" class="cc-btn-link" data-ask-unmean="' + esc(q) + '">' + (LANG === 'pt' ? 'Responder ao que escrevi' : 'Answer what I typed') + '</button></p>'); } ctx.engine = false; } catch (err) { ctx.engine = false; a.innerHTML = '<p>Something went wrong looking that up.</p>'; console.error(err); }
        if (a.querySelector('.cc-ask-none')) keepMiss(label || q);
        var lead = a.querySelector('.cc-ask-lead'), fromEl = a.querySelector('.cc-ask-from');
        if (lead && fromEl) {
          var extra = [], n = lead.nextElementSibling;
          while (n && n !== fromEl) { var nx = n.nextElementSibling; if (!n.classList.contains('cc-ask-key') && !n.classList.contains('cc-ask-read')) extra.push(n); n = nx; }
          // Only what was asked: anything beyond the answer itself is left out, not folded away.
          extra.forEach(function (x) { x.remove(); });
        }
        var f = null; // no button to copy a link: answers carry only what was asked
        a.querySelectorAll('h4').forEach(function (h) { h.classList.add('cc-about-label'); });
        // Components offered to choose from show what they look like; one nothing is drawn for keeps its name alone
        a.querySelectorAll('[data-ask-pic]').forEach(function (p) { if (!window.CC_PICTURE || !window.CC_PICTURE(p, p.getAttribute('data-ask-pic'))) p.remove(); });
        // Under an answer, only a link to the engine's docs on GitHub, when the answer is about how the engine works.
        if (fromEl) {
          fromEl.querySelectorAll('span').forEach(function (x) { x.remove(); });
          fromEl.querySelectorAll('a').forEach(function (x) { if (!/github\.com\/[^/]+\/rms-design-system-engine\//.test(x.href)) x.remove(); });
          fromEl.querySelectorAll('a').forEach(function (x) { x.className = 'cc-btn'; x.insertAdjacentHTML('afterbegin', MARK_OUT); });
          fromEl.classList.add('cc-about-links');
          if (!fromEl.children.length) fromEl.remove();
        }
        if (f) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'cc-btn cc-btn--text cc-ask-share';
          b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.6.6M9.5 6.5a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.6-.6"/></svg><span>Copy link</span>';
          b.addEventListener('click', function () {
            var u = new URL(location.href); u.searchParams.set('ask', q);
            var done = function () { b.classList.add('is-done'); b.title = 'Link copied'; setTimeout(function () { b.classList.remove('is-done'); b.title = 'Copy a link to this answer'; }, 1800); };
            (navigator.clipboard ? navigator.clipboard.writeText(u.toString()) : Promise.reject()).then(done, function () { window.prompt('Copy this link', u.toString()); });
          });
          var sp = b.querySelector('span'); if (sp) sp.remove(); b.classList.add('cc-btn--icon'); b.title = 'Copy a link to this answer'; b.setAttribute('aria-label', 'Copy a link to this answer');
          f.appendChild(b);
        }
        toQuestion(qEl);
      }, 350);
    });
  }
  function backTo() {
    var sec = document.querySelector('.cc-section:not([hidden])'), t = sec && sec.querySelector(':scope > h2, :scope .pg-head h1, :scope .pg-head h2, :scope > h1');
    // The heading's own words only: what sits in it (tabs, buttons, a menu, a count) is not its name, and a name past
    // 40 characters is not one either (16 December 2026: the Tokens page's export tabs read as one long name).
    var to = 'Back';
    if (t) {
      var w = Array.prototype.map.call(t.childNodes, function (n) { return n.nodeType === 3 ? n.textContent : n.nodeType === 1 && /^(SPAN|CODE|EM|STRONG|B|I)$/.test(n.tagName) && !n.querySelector('button, a, [role]') && !/count|badge|acts|menu/.test(n.className || '') ? n.textContent : ''; }).join('').replace(/\s+/g, ' ').trim();
      if (w && w.length <= 40) to = w;
    }
    var b = root.querySelector('.cc-panel-back-to');
    if (b) { b.textContent = to; b.parentNode.setAttribute('aria-label', to === 'Back' ? 'Back' : 'Back to ' + to); }
  }
  function open() {
    if (!root) build();
    if (window.CC_FINDER) { load(); if (window.CC_FINDER(log, root)) return; }
    backTo();
    root.hidden = false; load();
    if (log.querySelector('.cc-ask-empty')) empty();
    // The page under it holds still, as under every side panel (00-start.js panelLock): its scroll bar measured, let go,
    // its room given back, so only the conversation scrolls (the owner's, 15 December 2026: two scroll bars ran).
    var de = document.documentElement; root._locked = !de.classList.contains('cc-panel-open');
    if (root._locked) { de.style.setProperty('--cc-gutter', Math.max(0, window.innerWidth - de.clientWidth) + 'px'); de.classList.add('cc-panel-open'); }
    requestAnimationFrame(function () { root.classList.add('is-open'); setTimeout(function () { input.focus(); }, 150); });
  }
  // To the top of what scrolls: the search panel's own body, when the answer is in it.
  function toQuestion(el) { var sc = el.closest('.cc-finder-body'); if (sc) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 16; else el.scrollIntoView({ block: 'start' }); }
  function close() {
    if (window.CC_FINDER && root.hidden) return;
    root.classList.remove('is-open'); setTimeout(function () { root.hidden = true; }, 220);
    if (root._locked) { root._locked = false; document.documentElement.classList.remove('cc-panel-open'); }   // a panel it opened over keeps the page held
  }

  // One box: the control center's search finds by name as before, and offers to answer what reads as a question.
  var QUESTION = /\?\s*$|^(how|what|whats|what's|which|when|where|why|who|can|could|does|do|is|are|should|will|would|explain|tell me|show me|o que|como|qual|quais|quando|onde|porque|porquê|posso|pode|existe|tem|há)\b/i;
  function isQuestion(t) { return QUESTION.test(t) || t.split(/\s+/).filter(Boolean).length >= 4; }
  function mount() {
    var search = document.getElementById('cc-search'); if (!search) return false;
    if (search._ask) return true; search._ask = true;
    SYS = (window.CC_DATA && window.CC_DATA.title) || SYS;
    var q = search.querySelector('input'), results = document.getElementById('cc-results');
    if (!q || !results) return false;
    q.placeholder = 'Search or ask a question'; q.setAttribute('aria-label', 'Search the control center, or ask it a question');
    var offered = function (s) { var b = document.createElement('a'); b.href = '#'; b.className = 'cc-ask-row cc-ask-sugg'; b.dataset.askKind = 'system'; b.dataset.askText = s; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', 'false'); b.innerHTML = '<span class="cc-result"><span class="cc-ask-row-q"><span>' + esc(s) + '</span></span></span><kbd class="cc-ask-enter" aria-hidden="true">Enter ↵</kbd>'; return b; };
    var row = function () {
      var t = q.value.trim(); results.querySelectorAll('.cc-ask-row').forEach(function (x) { x.remove(); });
      var chips = search.querySelector('.cc-search-flyout .cc-chips');
      if (chips) chips.style.display = t.length >= 2 && (isQuestion(t) || !results.querySelector('a[data-n]')) ? 'none' : '';   // a question, or nothing found by name: nothing to filter
      // Nothing typed yet, on a component's own page: the questions it can answer
      if (!t && document.activeElement === q && DOCS && pageComp()) { suggestFor(splitName(pageComp())).forEach(function (s) { results.appendChild(offered(s)); }); var fly = results.closest('.cc-search-flyout'); if (fly && results.querySelector('.cc-ask-row')) { fly.hidden = results.hidden = false; if (chips) chips.style.display = 'none'; } }
      if (t.length < 2) return;
      var none = !results.querySelector('a[data-n]'), first = isQuestion(t) || none;
      // One way to ask, about the system and the engine alike; first and chosen when the words read as a question, so Enter asks.
      var a = document.createElement('a'); a.href = '#'; a.className = 'cc-ask-row'; a.dataset.askKind = 'system'; a.setAttribute('role', 'option');
      a.innerHTML = '<span class="cc-result"><span class="cc-ask-row-q"><span>' + esc('Ask ' + SYS) + '</span></span><span class="cc-result-kind">' + esc('Components, tokens, status and the engine') + '</span></span><kbd class="cc-ask-enter" aria-hidden="true">Enter ↵</kbd>';
      if (first) { results.insertBefore(a, results.firstChild); pick(0); } else results.appendChild(a);
      var empty = results.querySelector('.cc-empty'); if (empty) empty.remove();
      results.querySelectorAll('.cc-ask-nomatch').forEach(function (x) { x.remove(); });
      // The plain questions nearest to what is typed, each asked as it is written
      var after = a; suggestFor(t).forEach(function (s) { var b = offered(s); results.insertBefore(b, after.nextSibling); after = b; });
      if (none && !isQuestion(t)) { a.classList.add('cc-fd-none'); a.querySelector('.cc-ask-row-q > span').textContent = 'Ask ' + SYS + ' about “' + t + '”'; a.querySelector('.cc-result-kind').textContent = 'Nothing has this name'; }
    };
    var pick = function (i) { var rs = results.querySelectorAll('.cc-ask-row'); rs.forEach(function (x, k) { x.setAttribute('aria-selected', k === i ? 'true' : 'false'); }); };
    var chosen = function () { return results.querySelector('.cc-ask-row[aria-selected="true"]'); };
    var go = function (kind, said) { var t = said || q.value.trim(); if (!t) return; kind = kind || (chosen() && chosen().dataset.askKind) || 'system'; q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); open(); ask(t, null, null, kind === 'engine'); };
    q.addEventListener('input', row);
    q.addEventListener('focus', function () { setTimeout(row, 0); load().then(function () { if (document.activeElement === q) row(); }); });
    // Enter asks when the words read as a question, or when the search finds nothing; a name still opens its page.
    q.addEventListener('keydown', function (e) {
      var on = chosen();
      if (on && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { var rs = Array.prototype.slice.call(results.querySelectorAll('.cc-ask-row')), i = rs.indexOf(on) + (e.key === 'ArrowDown' ? 1 : -1); if (i >= 0 && i < rs.length) { e.preventDefault(); e.stopImmediatePropagation(); pick(i); return; } if (i < 0) { e.preventDefault(); e.stopImmediatePropagation(); return; } rs.forEach(function (x) { x.setAttribute('aria-selected', 'false'); }); return; }
      if (e.key !== 'Enter') return; var t = q.value.trim(); if (!t && !on) return;
      if (on) { e.preventDefault(); e.stopImmediatePropagation(); go(on.dataset.askKind, on.dataset.askText); return; }
      if (isQuestion(t) || !results.querySelector('a[data-n]')) { e.preventDefault(); e.stopImmediatePropagation(); go(); }
    }, true);
    results.addEventListener('click', function (e) { var r = e.target.closest('.cc-ask-row'); if (r) { e.preventDefault(); go(r.dataset.askKind, r.dataset.askText); } });
    results.addEventListener('mouseover', function (e) { var r = e.target.closest('.cc-ask-row'); if (r) pick(Array.prototype.indexOf.call(results.querySelectorAll('.cc-ask-row'), r)); });
    return true;
  }
  var tries = 0; (function wait() {
    if (!mount() && tries++ < 100) return setTimeout(wait, 100);
    var shared = new URLSearchParams(location.search).get('ask');
    if (shared) setTimeout(function () { open(); ask(shared); }, 400);
  })();
  // Open it from another part of the page, or ask it something (a link's ?ask=). The three with a line before them are
  // for test/ask.test.mjs, which answers its questions without drawing the panel.
  window.CC_ASK = { _facts: allFacts, _find: factSearch, _weigh: WEIGH, _kinds: FACTKINDS, _who: function (q) { return whoIsIt(q, true); }, _partsFor: partsFor, _choosing: choosing, _questionsOf: function (name) { return questionsOf(compByName(name)).map(function (x) { return { id: x.id, p: x.p, q: sayOf(x), pt: sayOf(x, true) }; }); }, _suggest: suggestFor, _here: function () { var n = pageComp(); return n && DOCS ? suggestFor(splitName(n)) : []; }, _jobRead: jobRead, _needHits: needHits, open: open, ask: function (q) { open(); ask(q); }, _ready: function () { return load(); }, _try: function (q) { var k = {}, x, h = ''; for (x in ctx) k[x] = ctx[x]; try { h = answerAny(q, 'en'); } catch (e) {} for (x in ctx) delete ctx[x]; for (x in k) ctx[x] = k[x]; return h; }, _fromData: function (name) { var c = compByName(name); return c ? parseDoc(c, docFromData(c)) : null; }, _doc: function (name) { return DOCS && DOCS[name] || null; }, _answer: function (q, lang) { return answerAny(q, lang); }, _reset: function () { ctx.comp = null; ctx.lang = 'en'; ctx.subject = null; ctx.last = null; } };
})();
