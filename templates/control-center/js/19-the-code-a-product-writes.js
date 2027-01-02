  // ── The code a product writes ─────────────────────────────────────────────────────────────────────────────────────
  var low = function (x) { return String(x == null ? '' : x).toLowerCase().replace(/[\s_-]+/g, ''); };
  var attrText = function (x) { return String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); };
  // The component's own tag with the props set in the playground, in its framework's syntax. A value equal to the
  // code's default (else Figma's) is left out, as a product leaves it out.
  // A tag's code coloured: its punctuation, tag name, attributes, values and bindings each in its own span, the words as
  // they are (copied as text, they are the code itself).
  function codeColours(text) {
    var e = function (x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var re = /(<\/?)([A-Za-z][\w.-]*)|([:@]?[A-Za-z_][\w:.-]*)(=)("[^"]*"|\{[^}]*\})|(\/?>)/g, out = '', at = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      out += e(text.slice(at, m.index)); at = re.lastIndex;
      if (m[2]) out += '<span class="tk-punct">' + e(m[1]) + '</span><span class="tk-tag">' + e(m[2]) + '</span>';
      else if (m[3]) out += '<span class="tk-attr">' + e(m[3]) + '</span><span class="tk-punct">=</span><span class="' + (/^\{/.test(m[5]) || /^:/.test(m[3]) ? 'tk-bind' : 'tk-str') + '">' + e(m[5]) + '</span>';
      else out += '<span class="tk-punct">' + e(m[6]) + '</span>';
    }
    return out + e(text.slice(at));
  }
  var indent = function (t) { return String(t).split('\n').map(function (l) { return '  ' + l; }).join('\n'); };
  // HTML as JSX writes it: class as className, for as htmlFor, every empty element closed.
  var jsxText = function (t) { return String(t).replace(/(\s)class=/g, '$1className=').replace(/(\s)for=/g, '$1htmlFor=').replace(/<(use|img|input|br|hr|path)\b([^>]*?)\/?>(?:<\/\1>)?/g, '<$1$2 />'); };
  // The case drawn for one choice, by its own name (type=bar): what else Figma's variant or the code's file changed with it
  // (a counter shown, a title) came with that choice, so it is that choice's drawing and that choice's code.
  function ownCase(c, k, v) {
    var is = [k.label, k.prop].filter(Boolean).map(function (n) { return (n + '=' + v).toLowerCase(); });
    return (c.renders || []).filter(function (r) { return is.indexOf(String(r.label).toLowerCase()) >= 0; })[0] || null;
  }
  // The mix its build drew of two choices, by their two cases' names (note=false + kind=dense), in either order.
  function ownMix(c, a, b, state) {
    var x = ownCase(c, a, state[a.label]), y = ownCase(c, b, state[b.label]); if (!x || !y) return null;
    return (c.pairs || []).filter(function (r) { return r.label === x.label + ' + ' + y.label || r.label === y.label + ' + ' + x.label; })[0] || null;
  }
  // What the code gives the component for the choices made: of each set away from the first drawing, what its own case was
  // given (caseCode in playground-controls.mjs). own: the props other controls hold, which say their own value.
  function givenFor(c, state) {
    var base = (c.renders || [])[0], out = { props: {}, left: [] }; if (!base) return out;
    var eq = function (x, y) { return String(x).toLowerCase() === String(y).toLowerCase(); };
    var at = function (r, k) { return k.label in r.props ? r.props[k.label] : (k.type === 'BOOLEAN' ? !!k.default : (k.default == null ? '' : k.default)); };
    var away = (c.controls || []).filter(function (k) { return /^(BOOLEAN|VARIANT)$/.test(k.type) && !eq(at(base, k), state[k.label]); });
    var was = (base.code || {}).props || {}, same = function (x, y) { return JSON.stringify(x) === JSON.stringify(y); };
    // The mix drawn exactly as set, when one choice's own case moved another control as well.
    var exact = function (r) { return (c.controls || []).every(function (k) { return eq(at(r, k), state[k.label]); }); };
    var one = away.length === 1 ? ownCase(c, away[0], state[away[0].label]) : null, mix = one && !exact(one) ? (c.pairs || []).filter(function (r) { return r.code && exact(r); })[0] : away.length === 2 ? ownMix(c, away[0], away[1], state) : null;
    if (mix && mix.code) { Object.keys(mix.code.props || {}).forEach(function (n) { out.props[n] = mix.code.props[n]; }); out.left = (mix.code.left || []).slice(); return out; }
    away.forEach(function (k) {
      var r = ownCase(c, k, state[k.label]) || c.renders.filter(function (x) { return x.code && eq(at(x, k), state[k.label]) && Object.keys(base.props).concat(Object.keys(x.props)).every(function (n) { return n === k.label || low(n) === low(k.label) || eq(x.props[n], base.props[n]); }); })[0];
      if (!r || !r.code) return;
      Object.keys(r.code.props || {}).forEach(function (n) { if (!away.some(function (o) { return o !== k && low(o.prop || o.label) === low(n); }) && !(n in out.props && same(r.code.props[n], was[n]))) out.props[n] = r.code.props[n]; });
      (r.code.left || []).forEach(function (n) { if (out.left.indexOf(n) < 0) out.left.push(n); });
    });
    return out;
  }
  // A list or an object (a chart's slices, a box's params), each value as the code writes it, nested ones too.
  function written(v) {
    if (Array.isArray(v)) return '[' + v.map(written).join(', ') + ']';
    if (v && typeof v === 'object') return '{ ' + Object.keys(v).map(function (f) { return f + ': ' + written(v[f]); }).join(', ') + ' }';
    return typeof v === 'string' ? "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'" : String(v);
  }
  // One the project's Code Connect file writes only while another is on (the body's words, while Filled is).
  function unsaidIn(c, state, p, name) {
    return ((c.codeConnect || {}).props || []).some(function (x) {
      if (x.role !== 'condition' || x.unclear || x.code !== name || low(x.figma) === low(p.label) || x.of && !x.of.some(function (f) { return low(f) === low(p.label); })) return false;
      var at = Object.keys(state).filter(function (k) { return low(k) === low(x.figma); })[0]; if (at === undefined) return false;
      var is = state[at], on = x.equals != null ? String(is) === String(x.equals) : x.values ? x.values[is] != null : !(is === false || is === '' || is == null);
      return on === !!x.negated;
    });
  }
  // Whether what a control waits for is so: a switch on or off, or a choice at one value (the words of an error, State at Error).
  var onlyMet = function (w, v) { return w.value != null ? low(v) === low(w.value) : (v === true || String(v).toLowerCase() === 'true') === !!w.on; };
  var onlySaid = function (w) { return w.label + (w.value != null ? ' at ' + w.value : w.on ? ' on' : ' off'); };
  // The component inside it, with what the choices made set there (a date picker's field, small): only what is set away
  // from how it opens, the rest of it left to the product as what goes inside is.
  function insideCode(c, props, state, syn, bind) {
    var by = {}, rest = {};
    var is = function (p) { return String(p.type === 'BOOLEAN' ? !!state[p.label] : state[p.label] == null ? '' : state[p.label]); }, was = function (p) { return String(p.type === 'BOOLEAN' ? !!p.default : p.default == null ? '' : p.default); };
    // The choices first, so words typed for one it shows are the words said.
    props.slice().sort(function (a, b) { return (a.type === 'TEXT') - (b.type === 'TEXT'); }).forEach(function (p) {
      if (!p.within || is(p) === was(p)) return;
      if ((p.onlyWith || []).some(function (w) { return !onlyMet(w, state[w.label]); })) return;
      var tag = by[p.within.tag] = by[p.within.tag] || {}, sets = p.type === 'TEXT' ? {} : (p.within.sets || {})[is(p)] || {};
      if (p.type === 'TEXT') sets[p.within.prop] = is(p);
      Object.keys(sets).forEach(function (n) { tag[n] = sets[n]; });
    });
    return Object.keys(by).map(function (tag) {
      var info = (c.codeInner || {})[tag] || {}, given = info.given || {};
      var attrs = Object.keys(by[tag]).map(function (n) {
        var v = by[tag][n], at = given[n], none = function (x) { return x == null || x === false || x === ''; }, name = /^(lit|html)$/.test(syn) ? (info.attrs || {})[n] || n : n;
        if (none(v) ? none(at) : v === at) return '';
        // One taken away: a switch turned off, words not given at all.
        if (v == null || v === false) return bind(n, v === false || at === true ? 'false' : 'undefined') || name + '=""';
        return v === true ? (syn === 'angular' ? bind(n, 'true') : name) : name + '="' + attrText(v) + '"';
      }).filter(Boolean);
      if (!attrs.length) return '';
      return '<' + tag + ' ' + attrs.join(' ') + (/^(lit|html|angular)$/.test(syn) ? '></' + tag + '>' : ' />');
    }).filter(Boolean);
  }
  function callCode(c, props, state, put) {
    // A name that only holds its parts draws nothing alone: the code is its parts put together.
    if (c.api.group && !c.api.group.draws) return c.api.group.written;
    var api = c.api, syn = api.framework === 'lit' ? 'lit' : api.syntax, attrs = [];
    // A value bound as each framework writes it: Vue's :name="…", Angular's [name]="…", Lit's .name=${…}, React's
    // name={…}. Plain HTML takes text only, so a value that is not text is left out there.
    var bind = function (name, v) {
      return syn === 'vue' ? ':' + name + '="' + v.replace(/"/g, '&quot;') + '"' : syn === 'angular' ? '[' + name + ']="' + v.replace(/"/g, '&quot;') + '"'
        : syn === 'lit' ? '.' + name + '=${' + v + '}' : syn === 'html' ? null : name + '={' + v + '}';
    };
    // What the project's Code Connect file says a control's value is in the code (Large is lg, Alone is false).
    var all = (c.codeConnect || {}).props || [], words = null;
    var unsaid = function (p, name) { return unsaidIn(c, state, p, name); }, governed = false;
    var inCode = function (p, name, v) {
      var cc = all.filter(function (x) { return x.role === 'value' && x.code === name && !x.event && !x.slot && low(x.figma) === low(p.label); })[0];
      if (cc && unsaid(p, name)) return { out: true };
      if (!cc || p.fromCode) return { v: v };
      if (cc.kind === 'enum' && !cc.values) return { none: true };
      if (p.type === 'BOOLEAN') return { v: cc.values ? (cc.values[v] == null ? v : String(cc.values[v]) === 'true') !== !!cc.negated : !!v !== !!cc.negated };
      if (!cc.values) return { v: v };
      // One chosen beside another (Position, whose Top is top-start by Alignment).
      var other = cc.by && Object.keys(state).filter(function (k) { return low(k) === low(cc.by.figma); })[0], beside = other !== undefined && other && (cc.by.values[v] || {})[state[other]];
      var to = beside || cc.values[v];
      return to == null ? { none: true } : { v: to, flag: /^(true|false)$/.test(String(to)) };
    };
    var gave = c.codeGiven || null;
    // Two controls may set one prop: its name is written once, as the one a person moved says it.
    var say = function (p, a) {
      if (!a) return;
      var nameOf = function (x) { return String(x || '').replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]; }, n = nameOf(a), at = attrs.map(nameOf).indexOf(n);
      if (at < 0) attrs.push(a);
      else if (String(p.type === 'BOOLEAN' ? !!state[p.label] : state[p.label]) !== String(p.type === 'BOOLEAN' ? !!p.default : (p.default == null ? '' : p.default))) attrs[at] = a;
    };
    var codeProp = function (n) { return (api.props || []).find(function (q) { return low(q.name) === low(n); }); };
    props.forEach(function (p) {
      if (p.within) return;   // set on the component inside it, below
      if ((c.codeUnset || []).indexOf(p.label) >= 0 && String(state[p.label]) === String(p.default)) return;   // the preview was not given it, until a person sets it
      // The words written between its tags (a button's), where the project's Code Connect file puts them.
      if (p.type === 'TEXT' && !p.fromCode && all.some(function (x) { return x.role === 'value' && x.slot && x.code === 'default' && x.kind === 'string' && low(x.figma) === low(p.label); })) {
        // Drawn with what a product puts there (an example's own parts), and not with these words: left to the product, until they are set.
        if ((c.codeLeft || []).indexOf('children') >= 0 && String(state[p.label]) === String(p.default == null ? '' : p.default)) return;
        governed = true; if (state[p.label] && !unsaid(p, 'default')) words = String(state[p.label]).replace(/&/g, '&amp;').replace(/</g, '&lt;'); return; }
      if (p.showsPart) return;   // Figma's switch for a part: the code shows it by giving the part's props
      var name = p.prop || p.label, q = codeProp(name), v = state[p.label];
      if (syn === 'jsx' && name === 'children' && p.type === 'TEXT') { if (v) words = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); return; }   // what goes between its tags, as people write it
      // As the code spells it. A name only Figma has, that no tag could hold (Show icon), is left out.
      if (q) name = q.name; else if (!/^[A-Za-z_][\w:.-]*$/.test(name)) return;
      // A switch only Figma has for a part (Show note): the code shows the part by giving it, which its own case says.
      if (!q && !p.fromCode && p.type === 'BOOLEAN' && syn !== 'html' && (api.props || []).length && /^(show|has|with)[A-Z _-]/.test(p.label) && ownCase(c, p, !p.default)) return;
      // One that would give a yes or a no to a list or an object sets nothing.
      if (q && p.type === 'BOOLEAN' && /^(array|object|function)$/i.test(q.type || '')) return;
      // One the project's Code Connect file only reads to say when another prop is written (withPlank, for title).
      if (!q && !p.fromCode && all.some(function (x) { return x.role === 'condition' && low(x.figma) === low(p.label); }) && !all.some(function (x) { return x.role === 'value' && low(x.figma) === low(p.label); })) return;
      if (!q && !p.fromCode && /^[A-Z]/.test(name) && (api.props || []).length) return;   // Figma's alone: the code declares no such prop
      // At rest it is what the preview was drawn with: what its build gave it, or nothing where it gave nothing.
      if (gave && !p.showsPart && String(p.type === 'BOOLEAN' ? !!v : v) === String(p.type === 'BOOLEAN' ? !!p.default : (p.default == null ? '' : p.default))) {
        var was = Object.keys(gave).filter(function (n) { return low(n) === low(name); })[0];
        if (was === undefined) return;
        var is = gave[was]; say(p, is === true && syn !== 'angular' ? was : typeof is === 'string' ? was + '="' + attrText(is) + '"' : bind(was, written(is)) || was + '="' + is + '"');
        return;
      }
      var said = inCode(p, name, v);
      if (said.out) return;
      if (said.none && !(q && (q.values || []).some(function (x) { return low(x) === low(v); }))) return;   // a choice of Figma's the code writes nothing for
      if (!said.none) v = said.v;
      // Every prop the Playground sets, at its value now, the defaults too: the code draws what the preview shows.
      if (p.type === 'BOOLEAN' || said.flag) {
        v = v === true || String(v) === 'true';
        // An Angular input takes the value written as it is: a bare name gives it an empty string, which is not true.
        say(p, !v ? bind(name, 'false') : syn === 'angular' ? bind(name, 'true') : name);
      } else if (p.type === 'VARIANT') {
        // A value of Figma's its code has no word for sets nothing there, so none is written.
        var val = q && (q.values || []).length ? q.values.find(function (x) { return low(x) === low(v); }) : v;
        if (p.number && String(val) !== '') say(p, bind(name, String(val)) || name + '="' + val + '"');
        else if (val != null && val !== '') say(p, name + '="' + attrText(val) + '"');
      } else if (p.type === 'TEXT' && v) {
        say(p, name + '="' + attrText(v) + '"');
      }
    });
    var holds = false, left = (c.codeLeft || []).filter(function (n) { return n !== 'children'; });
    (api.props || []).forEach(function (q) {
      if (q.name === 'children') { holds = holds || !!q.required; return; }   // between its tags, below
      if (Object.prototype.hasOwnProperty.call(c.codeLists || {}, q.name) && c.codeLists[q.name] !== '') return;   // written with what it was drawn with
      if ((q.required || left.indexOf(q.name) >= 0) && !attrs.some(function (a) { return a && low(a.replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]) === low(q.name); })) attrs.push(syn === 'html' || syn === 'vue' ? q.name + '="…"' : bind(q.name, '…'));
    });
    // Each list it was drawn with (a bar's tabs), written as the code takes it.
    Object.keys(c.codeLists || {}).forEach(function (k) {
      var v = c.codeLists[k];
      if (v === '' || attrs.some(function (a) { return a && low(a.replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]) === low(k); })) return;
      attrs.push(syn === 'lit' && /-/.test(k) && v === true ? k : typeof v === 'string' && (syn !== 'lit' || /-/.test(k)) ? k + '="' + attrText(v) + '"' : bind(k, written(v)));
    });
    // What the choice made gives the component besides its own value, as its case was drawn (a bar at 25%: value={25}).
    var more = givenFor(c, state), named = function (a, n) { return a && low(a.replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]) === low(n); };
    Object.keys(more.props).forEach(function (n) {
      var v = more.props[n]; attrs = attrs.filter(function (a) { return !named(a, n); });
      if (n === 'children' && v == null) { words = null; governed = true; return; }
      if (v == null || v === '' || (typeof v === 'object' && syn === 'html')) return;
      if (n === 'children') { if (typeof v === 'string') words = v.replace(/&/g, '&amp;').replace(/</g, '&lt;'); return; }
      attrs.push(typeof v === 'string' ? n + '="' + attrText(v) + '"' : v === true && syn !== 'angular' ? n : bind(n, written(v)));
    });
    holds = holds || more.left.indexOf('children') >= 0;
    more.left.forEach(function (n) { if (n !== 'children' && !attrs.some(function (a) { return named(a, n); })) attrs.push(syn === 'html' || syn === 'vue' ? n + '="…"' : bind(n, '…')); });
    // An icon the code names by a word, and what is put in each slot, as this framework takes it.
    var inside = [];
    (put || []).forEach(function (x) {
      if (x.f.prop) { attrs = attrs.filter(function (a) { return !a || low(a.replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]) !== low(x.f.prop); }); attrs.push(x.f.prop + '="' + attrText(x.v.slice((x.f.prefix || '').length)) + '"'); return; }
      if (!x.f.slot) return;
      var name = x.f.slot, comp = /^c:/.test(x.v) ? COMPONENTS.filter(function (o) { return o.name === x.v.slice(2); })[0] : null, named = name !== 'default';
      var mark = !named ? '' : syn === 'html' || syn === 'lit' ? ' slot="' + name + '"' : syn === 'angular' ? ' ' + name : '';
      var text = comp && comp.api && comp.api.tag ? (function () { var st = {}; (comp.controls || []).forEach(function (p) { st[p.label] = p.type === 'BOOLEAN' ? !!p.default : (p.default == null ? '' : String(p.default)); }); return callCode(comp, comp.controls || [], st); })()
        : x.nodes.map(function (n) { return n.nodeType === 3 ? n.textContent : htmlCode(n); }).join('\n');
      if (!text) return;
      if (mark) text = /^</.test(text) ? text.replace(/^<[\w-]+/, function (m) { return m + mark; }) : '<span' + mark + '>' + text + '</span>';
      if (named && syn === 'jsx') attrs = attrs.filter(function (a) { return !a || low(a.replace(/^[:.?[]/, '').split(/[=\s\]]/)[0]) !== low(name); });   // in place of what it was drawn with there
      if (syn === 'jsx' && named) attrs.push(name + '={' + (/^</.test(text) ? jsxText(text) : "'" + text + "'") + '}');
      else inside.push(syn === 'vue' && named ? '<template #' + name + '>\n' + indent(text) + '\n</template>' : syn === 'jsx' ? jsxText(text) : text);
    });
    // The component it holds, set another way, before the rest of what goes inside.
    var filled = (put || []).some(function (x) { return x.f.slot === 'default' || x.f.slot === 'children'; }), within = filled ? [] : insideCode(c, props, state, syn, bind);
    if (within.length) { inside = inside.concat(within); inside.push(syn === 'jsx' ? '{…}' : '…'); }
    // Words its build put inside it so it says something (an element that holds text), as the preview has them.
    else if (words && !(put || []).some(function (x) { return x.f.slot === 'default' || x.f.slot === 'children'; })) inside.push(words);
    else if (c.codeText && !governed && !(put || []).some(function (x) { return x.f.slot === 'default'; })) inside.push(c.codeText);
    else if ((holds || (c.codeLeft || []).indexOf('children') >= 0) && !(put || []).some(function (x) { return x.f.slot === 'default' || x.f.slot === 'children'; }) && !attrs.some(function (a) { return /^children[={]/.test(a || ''); })) inside.push(syn === 'jsx' ? '{…}' : '…');
    // The words its build put in a slot of its own (a panel's header), as the preview has them.
    Object.keys(c.codeSlots || {}).forEach(function (n) { if (!(put || []).some(function (x) { return x.f.slot === n; })) inside.push('<span slot="' + n + '">' + attrText(c.codeSlots[n]).replace(/</g, '&lt;') + '</span>'); });
    attrs = attrs.filter(Boolean);
    // A custom element is written with its attributes, each by the name it reads (hide-label for hideLabel). One with none
    // is set as a property, and a switch left off as it starts is not said.
    if (syn === 'lit' || syn === 'html') attrs = attrs.map(function (a) {
      var m = /^(\.?)([\w:-]+)(?:=([\s\S]*))?$/.exec(a), q = m && codeProp(m[2]); if (!q) return a;
      if (m[1]) return m[3] === '${false}' && String(q.default) === 'false' ? '' : a;
      if (q.attr === false) return syn === 'lit' ? '.' + q.name + '=${' + (m[3] == null ? 'true' : written(m[3].slice(1, -1).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&'))) + '}' : '';
      return (q.attr || m[2]) + (m[3] == null ? '' : '=' + m[3]);
    }).filter(Boolean);
    var one = attrs.length ? ' ' + attrs.join(' ') : '';
    var open = '<' + api.tag + (one.length > 60 ? '\n  ' + attrs.join('\n  ') + '\n' : one);
    // A custom element is never self-closed (HTML, Lit and Angular templates alike): it is closed by its own end tag.
    if (inside.length) { var body = inside.join('\n'); return open + '>' + (/[\n<]/.test(body) ? '\n' + indent(body) + '\n' : body) + '</' + api.tag + '>'; }
    return /^(html|lit|angular)$/.test(syn) ? open + '></' + api.tag + '>' : open + (one.length > 60 ? '/>' : ' />');
  }
  // The HTML the preview draws, indented, without what the page itself set on it (its centring margin).
  var VOID_TAG = /^(area|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
  // The classes and data attributes the system's CSS styles: one the product put on its instance (a hook of its own) is
  // not shown.
  var SYS_CLASSES = null;
  function systemClasses() {
    if (SYS_CLASSES) return SYS_CLASSES;
    SYS_CLASSES = {};
    var walk = function (rules) { Array.prototype.forEach.call(rules || [], function (r) {
      if (r.selectorText) {
        (r.selectorText.match(/\.[\w-]+/g) || []).forEach(function (k) { SYS_CLASSES[k.slice(1)] = 1; });
        (r.selectorText.match(/\[\s*(data-[\w-]+)/g) || []).forEach(function (k) { SYS_CLASSES['[' + k.replace(/^\[\s*/, '')] = 1; });   // a data attribute the CSS styles by
      }
      if (r.cssRules) walk(r.cssRules);
    }); };
    Array.prototype.forEach.call(document.styleSheets, function (sh) { try { walk(sh.cssRules); } catch (x) { /* a sheet the page cannot read */ } });
    return SYS_CLASSES;
  }
  function htmlCode(e) {
    var copy = e.cloneNode(true);
    copy.style.removeProperty('margin'); copy.style.removeProperty('width');
    if (copy.style.contain === 'layout') ['contain', 'position', 'inset'].forEach(function (k) { copy.style.removeProperty(k); });   // placed in the stage, not the system's own
    Array.prototype.forEach.call(copy.querySelectorAll('.pg-slot-fill'), function (n) { n.remove(); });   // the Playground's slot mark
    if (!copy.getAttribute('style')) copy.removeAttribute('style');
    var known = systemClasses();
    [copy].concat(Array.prototype.slice.call(copy.querySelectorAll('*'))).forEach(function (n) {
      Array.prototype.slice.call(n.classList).forEach(function (k) { if (!known[k]) n.classList.remove(k); });
      Array.prototype.slice.call(n.attributes).forEach(function (at) { if (/^data-/.test(at.name) && !known['[' + at.name]) n.removeAttribute(at.name); });
      if (n.hasAttribute('class') && !n.getAttribute('class').trim()) n.removeAttribute('class');
    });
    var text = function (t) { return t.replace(/\s+/g, ' ').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    var attrs = function (n) { return Array.prototype.map.call(n.attributes, function (a) { return a.value === '' ? ' ' + a.name : ' ' + a.name + '="' + attrText(a.value) + '"'; }).join(''); };
    function out(n, depth) {
      var pad = new Array(depth + 1).join('  ');
      if (n.nodeType === 3) { var t = text(n.textContent); return t ? pad + t : ''; }
      if (n.nodeType !== 1) return '';
      var tag = n.tagName.toLowerCase(), open = '<' + tag + attrs(n) + '>';
      if (VOID_TAG.test(tag)) return pad + open;
      var kids = Array.prototype.filter.call(n.childNodes, function (k) { return k.nodeType === 1 || (k.nodeType === 3 && k.textContent.trim()); });
      if (!kids.length) return pad + open + '</' + tag + '>';
      if (kids.length === 1 && kids[0].nodeType === 3) return pad + open + text(kids[0].textContent) + '</' + tag + '>';
      return pad + open + '\n' + kids.map(function (k) { return out(k, depth + 1); }).filter(Boolean).join('\n') + '\n' + pad + '</' + tag + '>';
    }
    return out(copy, 0);
  }
