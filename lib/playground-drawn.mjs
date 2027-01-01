// playground-drawn.mjs - a Playground's own drawings, held to the component that is drawn.
//
// The Playground sets each option, puts two together and writes the code for what it shows. Read on the page itself, in
// the browser that opens it, so a component drawn from its own markup and CSS is held as one drawn by its framework:
//
//   option-not-drawn    an option set, an icon chosen or a slot filled leaves the drawing exactly as it was
//   same-drawing        two options of one control look the same, whatever class each one adds
//   pair-not-as-drawn   two options set together, and the preview is not what the component drew with both
//   code-not-as-drawn   the code beside the preview, drawn by the component in its framework (or as HTML, on the page),
//                       is not what the preview shows
//   inspect-not-as-drawn  the component as Inspect draws it, to pick its parts in, is not the one in the preview
//   words-no-value      the preview says NaN, [object Object] or Invalid Date: a value of another kind than its code reads
//
// The first two are playground-check.mjs's, read there from what a build drew and here for every control no build drew.
// A look is each element's computed style and its words, its ::before and ::after and what sits in its shadow root too,
// with every transition finished first, so the same page gives the same answer every time.
//
//   drawnExpression(id)            → the page's expression for one component's page: { read, findings, codes, … }
//   codeCase(code, syntax)         → what a tag gives its component, as its framework reads it: { props, attrs, slots } | { why }
//   compareExpression(id, drawn)   → what each code drew, held to the preview kept in the page: findings
//   drawnLines(pages, more)        → what the build says each check read, and what it could not
import { noteFired } from './check-fires.mjs';

export const DRAWN_KINDS = [{ kind: 'pair-not-as-drawn' }, { kind: 'code-not-as-drawn' }, { kind: 'inspect-not-as-drawn' }, { kind: 'words-no-value' }].map((k) => k.kind);
// Counted where the pages are read (control-center-render.mjs), only when a Playground was (check-fires.mjs).
export const noteDrawn = (findings, read) => { if (read) noteFired('playground-drawn.mjs', findings); };

const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// What is read of each element: how it looks, never where on the page it sits.
const LOOK = ['display', 'visibility', 'opacity', 'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style',
  'outline-color', 'outline-width', 'outline-style', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow', 'font-size',
  'line-height', 'font-weight', 'font-style', 'letter-spacing', 'font-family', 'text-align', 'text-transform', 'text-decoration-line', 'fill', 'stroke',
  'width', 'height', 'transform', 'cursor', 'flex-direction', 'justify-content', 'align-items', 'content'];

// The page's part both expressions share: a drawing as comparable words, and as its look.
export const READERS = `
  let ownProps = [];
  let ownClass = [];   // the component's own class, which the page puts on a root drawn without it
  // A custom element shows each child where its slot is, whatever order they are written in: read slot by slot.
  const kidsOf = (n) => { const inside = (k) => k.nodeName === 'TEMPLATE' && k.hasAttribute('shadowrootmode'), out = [...n.childNodes]; if (!n.shadowRoot && !out.some(inside)) return out;
    const slot = (k) => (inside(k) ? '' : ' ' + (k.nodeType === 1 && k.getAttribute('slot') || '')); out.sort((a, b) => (slot(a) < slot(b) ? -1 : slot(a) > slot(b) ? 1 : 0)); if (n.shadowRoot) out.unshift(n.shadowRoot); return out; };
  // Its elements and words, without what differs from one drawing to the next (an id and what points at it), what the
  // engine or the page marked it with, and the place the page gave it.
  const words = (n, o = {}, root = true) => {
    if (n.nodeType === 3) { const t = n.textContent.replace(/\\s+/g, ' ').trim(); return t && !o.noText ? [/^\\d{1,2}:\\d{2}(:\\d{2})?$/.test(t) ? 'a time' : t] : []; }
    if (n.nodeType === 11) return ['#shadow', ...[...n.childNodes].flatMap((k) => words(k, o, false)), '/#shadow'];
    if (n.nodeType !== 1 || (n.tagName === 'STYLE' && !o.styles) || n.classList.contains('pg-slot-fill')) return [];
    if (n.tagName === 'TEMPLATE' && n.hasAttribute('shadowrootmode')) return words(n.content, o, false);
    // An element told to find its own side (autoalign) opens where there is room, inside it too.
    if ([...n.attributes].some((a) => /^auto-?(align|place|placement|position|flip)$/i.test(a.name) && a.value !== 'false')) o = { ...o, auto: true };
    // A row that folds what has no room into a menu of its own (its spare place marked, data-offset): how much it folded is
    // the room it stood in, so neither the menu nor which of its own are hidden is its look.
    const folds = [...n.children].some((k) => k.hasAttribute('data-offset'));
    if (o.folds && (n.hasAttribute('aria-haspopup') || n.hasAttribute('data-offset') && !n.textContent.trim())) return [];
    if (o.folds || folds) o = { ...o, folds };
    // A place in its shadow root that nothing is put in, and that holds nothing of its own, draws nothing: its class is no look.
    if (n.shadowRoot || [...n.children].some((k) => k.nodeName === 'TEMPLATE' && k.hasAttribute('shadowrootmode'))) o = { ...o, filled: new Set([...n.childNodes].filter((k) => k.nodeName !== 'TEMPLATE' && (k.nodeType === 1 || k.textContent.trim())).map((k) => (k.nodeType === 1 && k.getAttribute('slot')) || '')) };
    const vacant = n.tagName === 'SLOT' && o.filled && !n.childNodes.length && !o.filled.has(n.getAttribute('name') || '');
    const attrs = [], given = n.localName === 'svg' && n.hasAttribute('slot');   // an icon put in a slot: its element may mark it as its own
    for (const a of n.attributes) {
      const k = a.name; let v = a.value;
      if (given && /^(class|part|role|style|fill|focusable)$/.test(k)) continue;
      if (vacant && /^(class|style)$/.test(k)) continue;
      if (o.auto && /^(align|alignment|placement|side|position)$/.test(k)) continue;
      if (/^[?@]/.test(k)) continue;   // a template's binding left on it as written, which sets nothing
      if (/^(id|for|name|headers|data-floating-ui-[\\w-]+|aria-(labelledby|describedby|controls|owns|activedescendant|details|errormessage)|data-(dse|cc|v)-?.*|_ng.*|ng-.*|jsaction|shadowrootmode)$/i.test(k)) continue;
      if (root && n.tagName.includes('-') && ownProps.includes(k.replace(/-/g, ''))) continue;   // a prop written as an attribute, or set as a property: one value
      if (/^aria-label$/.test(k) && o.noText) continue;
      if (k === 'selected' && /(^|-)(option|item)$/.test(n.localName) && n.parentElement && /select/.test(n.parentElement.localName) && [...n.parentElement.querySelectorAll(n.localName)][0] === n && [...n.parentElement.querySelectorAll(n.localName + '[selected]')].every((x) => x === n)) continue;   // the first of a list, chosen or not said: the same one shows
      // What a part inside says of its own room once it has measured it (its body scrolls, too short to fade): the room it stood in, not its look.
      if (!root && !v && n.tagName.includes('-') && /^(no-fade|(is-|has-)?(scrollable|overflow(ing|s)?))$/.test(k)) continue;
      if (k === 'data-hidden' && n.parentElement && [...n.parentElement.children].some((x) => x.hasAttribute('data-offset'))) continue;
      if (k === 'aria-current' && v === 'date') continue;   // which day is today, for a page read on another day than it was drawn
      if (k !== 'class') v = v.replace(/\\s+/g, ' ').trim();   // words read back into a title with the line breaks they were written on
      if (k !== 'class') v = v.replace(/([_-])(?=[a-z]*\\d)(?=\\d*[a-z])[a-z0-9]{9,13}$/, '$1').replace(/^(__.*_)[a-z0-9]{8,13}$/, '$1');   // a name of its own made anew in each drawing
      if (k === 'role' && !v.trim()) continue;   // an empty role is none
      if (!v && !k.includes('-') && !(k in n) && !n.tagName.includes('-')) continue;   // a name no element knows, with nothing in it
      // A layer that places itself says where it landed, which is the page's room and not the component's look.
      if (k === 'class') { if (o.noClass) continue; v = v.split(/\\s+/).filter((x, i, l) => x && !/^(pg-|cc-|ng-)/.test(x) && !/(^|[-_])today$/i.test(x) && !/^arrow(Top|Bottom|Left|Right|Center)$/.test(x) && !(x === 'open' && l.includes('flatpickr-calendar')) && !/^(no-|has-|with-)?transition(s|ing)?$/.test(x) && !(root && ownClass.includes(x)) && !(l.some((y) => /auto-?(align|plac|position)/i.test(y)) && /[-_](top|bottom|left|right|start|end)([-_](top|bottom|left|right|start|end))*$/i.test(x)) && !(o.auto && /[-_](top|bottom|left|right|start|end)([-_](top|bottom|left|right|start|end))*$/i.test(x))).sort().join(' '); if (!v) continue; }
      if (k === 'style') { const s = document.createElement('i'); s.setAttribute('style', v); for (const p of (n.getAttribute('data-dse-handed') || '').split(' ')) if (p) s.style.removeProperty(p); if (root) for (const p of ['margin', 'width', 'flex-grow', 'transition', 'position', 'inset', 'contain', ...(s.style.height === 'auto' ? ['height'] : []), ...(o.placed ? ['max-width', 'box-sizing'] : [])]) s.style.removeProperty(p); for (const p of [...s.style]) if (/var\\(--(pg|cc)-/.test(s.style.getPropertyValue(p))) s.style.removeProperty(p); if (o.auto || n.classList.contains('flatpickr-calendar') || ['top', 'left', 'right', 'bottom'].some((p) => /px$/.test(s.style[p]) && Math.abs(parseFloat(s.style[p])) >= 1000)) for (const p of ['top', 'left', 'right', 'bottom']) s.style.removeProperty(p);   /* a layer put by where it opened on its page */   /* the page's own, for the stage it stands on */ if (/^0(px)?$/.test(s.style.left) && /^0(px)?$/.test(s.style.top) && /^translate(3d)?\\([^)]*px/.test(s.style.transform)) for (const p of ['left', 'top', 'transform']) s.style.removeProperty(p);   /* placed from the page's corner by what it follows */ if (/^(fixed|absolute)$/.test(s.style.position) || /auto-?(align|plac|position)/i.test(n.getAttribute('class') || '')) for (const p of ['left', 'top', 'right', 'bottom', 'transform', 'visibility']) s.style.removeProperty(p);   /* measured where it stands (a tooltip's place) */ for (const p of [...s.style]) if (p.startsWith('--') && /^-?[\\d.]+px$/.test(s.style.getPropertyValue(p).trim())) s.style.removeProperty(p);   /* a size its script measured and handed to its styles */ v = s.style.cssText; if (!v.trim()) continue; }
      if (o.noText && /^(placeholder|value|title|alt)$/.test(k)) continue;
      if (k === 'style') v = v.replace(/url\\(["']?#[^)]*\\)/g, 'url(#)'); else if (/url\\(#|^#/.test(v) && (k !== 'href' || n.localName === 'textPath')) v = '#';
      if (k === 'href') v = v.replace(/^(#.+?)(-sg\\d+)+$/, '$1');   // an address in the page, which keeps each copy's own (a copy of a copy, one more)
      if (/^(src|poster)$/.test(k) && /^data:image\\/|\\.(png|jpe?g|webp|gif|svg)([?#]|$)/i.test(v)) v = 'a picture';   // its build's address, or the page's own copy of it
      if (/^(src|poster)$/.test(k)) v = v.replace(/^(\\.?\\/)*(storybook\\/)?/, '');   // the page points a picture at its Storybook's copy
      attrs.push(k + '="' + v + '"');
    }
    const tag = n.tagName.toLowerCase();
    // Words only a screen reader is told as something changes (characters left): said a moment after it, then taken away.
    if ((/^(alert|status|log)$/.test(n.getAttribute('role') || '') || n.hasAttribute('aria-live')) && /hidden|sr-?only|assistive|screen-?reader/i.test(n.className)) return ['<' + [tag, ...attrs.sort()].join(' ') + '>', '</' + tag + '>'];
    return ['<' + [tag, ...attrs.sort()].join(' ') + '>', ...(root && o.around ? kidsOf(n).filter((k) => k.nodeType === 11 || (k.nodeName === 'TEMPLATE' && k.hasAttribute('shadowrootmode'))) : kidsOf(n)).flatMap((k) => words(k, { ...o, around: false }, false)), '</' + tag + '>'];
  };
  const parsed = (html) => { const t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; };
  const firstOff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; const x0 = a[i] || '', y0 = b[i] || ''; let at = 0; while (at < x0.length && x0[at] === y0[at]) at++; const from = at > 60 ? at - 30 : 0, cut = (x) => (x == null ? 'nothing more' : (from ? '…' : '') + x.slice(from, from + 90) + (x.length > from + 90 ? '…' : '')); return { was: cut(a[i]), now: cut(b[i]) }; };`;

export function drawnExpression(id) {
  return `(async () => {
  const sec = document.getElementById(${lit(id)}), play = sec && sec._play;
  if (!play || !play.at) return null;
  const LOOK = ${lit(LOOK)};${READERS}
  const c = play.c; ownProps = ((c.api && c.api.props) || []).flatMap((p) => [p.name, p.attr || p.name]).map((k) => k.toLowerCase()); (window.__ccPlayProps = window.__ccPlayProps || {})[c.name] = ownProps;
  ownClass = String(c.cls || '').replace(/^\\./, '').split(/\\s+/).filter(Boolean); (window.__ccPlayOwn = window.__ccPlayOwn || {})[c.name] = ownClass;
  const out = { name: c.name, by: c.renders && c.renders.length ? 'build' : c.built ? 'build' : c.markup ? 'markup' : 'none', options: 0, asked: 0, pairs: 0, findings: [], codes: [], syntax: null, unread: [], needs: [...new Set([...(c.codeLeft || []), ...(c.renders || []).flatMap((r) => (r.code && r.code.left) || [])])] };
  if (out.by === 'none') return out;
  const settle = () => { for (const a of document.getAnimations()) { try { a.finish(); } catch (e) { a.cancel(); } } };
  const look = (el) => { settle(); const r = []; const go = (n) => {
    if (n.nodeType === 3) { const t = n.textContent.replace(/\\s+/g, ' ').trim(); if (t) r.push(t); return; }
    if (n.nodeType === 1) { if (/^(STYLE|SCRIPT|TEMPLATE)$/.test(n.tagName) || n.classList.contains('pg-slot-fill')) return;
      for (const p of [null, '::before', '::after']) { const cs = getComputedStyle(n, p); if (p && (cs.content === 'none' || cs.content === 'normal')) continue; r.push(LOOK.map((k) => cs.getPropertyValue(k)).join('|')); }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)) r.push([n.checked, n.indeterminate, n.value, n.placeholder, n.disabled].join('|'));
      if (n.localName === 'use') r.push(n.getAttribute('href') || ''); }
    kidsOf(n).forEach(go);
  }; go(el); return r.join('\\n'); };
  const low = (x) => String(x).toLowerCase();
  const optionsOf = (p) => p.type === 'BOOLEAN' ? [true, false] : p.type === 'VARIANT' ? (p.options || []).filter((o) => !o.off).map((o) => o.label) : [];
  const has = (p) => (c.renders || []).some((r) => p.label in r.props);
  // A control that applies only with another one on is read with that one on, in both of the drawings compared.
  const beside = (p) => { const set = {}; for (const w of [].concat(p.onlyWith || [])) { const k = play.props.find((x) => x.label === w.label); if (k) set[k.label] = w.on != null ? w.on : [].concat(w.values || w.value || [])[0]; if (set[w.label] === undefined) delete set[w.label]; } return set; };
  try {
    // Each option of a control no build drew, set on the page.
    for (const p of play.props) {
      const values = optionsOf(p); if (values.length < 2 || p.showsPart) continue;
      if (has(p)) continue;
      out.options++;
      const base = beside(p), rest = play.start(p), seen = new Map();
      const off = new Set(play.off(p));
      // Alike as the component opens is not yet alike: a choice can show only under the pointer, with the focus in it, or
      // with another option on. Each of those is tried before two options are said to draw the same.
      const tells = (a, b) => {
        for (const st of ['hover', 'focus-within', 'focus', 'focus-visible', 'active']) {
          const key = (v) => { const el = play.at({ ...base, [p.label]: v }).el; el.classList.add('cc-is-' + st); const k = look(el); el.classList.remove('cc-is-' + st); return k; };
          if (key(a) !== key(b)) return true;
        }
        for (const q of play.props) {
          if (q === p) continue;
          const no = new Set(play.off(q));
          for (const w of optionsOf(q)) if (low(w) !== low(play.start(q)) && !no.has(String(w))) {
            const key = (v) => look(play.at({ ...base, [q.label]: w, [p.label]: v }).el);
            if (key(a) !== key(b)) return true;
          }
        }
        return false;
      };
      for (const v of [rest, ...values.filter((x) => low(x) !== low(rest))]) {
        if (off.has(String(v))) continue;
        const el = play.at({ ...base, [p.label]: v }).el, mark = words(el).join(''), key = words(el, { noClass: true }).join('') + '\\n' + look(el);
        const same = seen.get(key);
        if (same && tells(same.v, v)) continue;
        if (same && same.mark === mark && low(same.v) === low(rest)) out.findings.push({ kind: 'option-not-drawn', control: p.label, value: String(v) });
        else if (same) out.findings.push({ kind: 'same-drawing', control: p.label, value: String(v), like: String(same.v) });
        else seen.set(key, { v, mark });
      }
    }
    // What each icon and slot control puts there.
    for (const f of play.fills) {
      out.asked++;
      const on = f.show ? { [f.show]: true } : {}, was = words(play.at(on).el).join('');
      if (f.noWords) continue; const v = f.kind === 'slot' ? 'text' : play.choices(f).map((o) => o.v).filter(Boolean).find((x) => !was.includes('#' + x + '"'));
      if (v && words(play.at(on, { [f.label]: v }).el).join('') === was) out.findings.push({ kind: 'option-not-drawn', control: f.label, value: f.kind === 'slot' ? 'Sample text' : v, fill: true });
    }
    // Two options together, and each case its build drew: the preview as the component drew it.
    const props = (r) => { const set = {}; for (const p of play.props) { if (p.type === 'TEXT') continue; const v = p.label in r.props ? r.props[p.label] : undefined; if (v === undefined) continue; set[p.label] = p.type === 'BOOLEAN' ? low(v) === 'true' : ((p.options || []).find((o) => low(o.label) === low(v)) || { label: String(v) }).label; } return set; };
    const plain = { noText: play.props.some((p) => p.type === 'TEXT') };
    if (!c.only) for (const r of (c.pairs || [])) {
      out.pairs++;
      const root = parsed(r.markup); if (!root) continue;
      const now = words(play.at(props(r)).el, plain), was = words(root, plain);
      if (now.join('') !== was.join('')) out.findings.push({ kind: 'pair-not-as-drawn', control: r.label, ...firstOff(was, now) });
    }
    // Inspect draws a copy: the same elements and words as the preview, its shadow roots with them.
    const opens = play.at({}, {}).el, said = (n) => n.nodeType === 3 ? [n.textContent.replace(/\\s+/g, ' ').trim()] : n.nodeType === 1 && /^(STYLE|SCRIPT|TEMPLATE|CODE|PRE)$/.test(n.tagName) ? [] : kidsOf(n).flatMap(said);
    const empty = said(opens).find((t) => /\\bNaN\\b|\\[object \\w+\\]|\\bInvalid Date\\b/.test(t)); if (empty) out.findings.push({ kind: 'words-no-value', control: 'as it opens', was: empty.slice(0, 90) });
    const seenIn = play.inspected && play.inspected();
    if (seenIn && !seenIn.live) { if (seenIn.off > 2 || (seenIn.layers && seenIn.layers < seenIn.parts)) out.findings.push({ kind: 'inspect-not-as-drawn', control: 'Inspect', off: seenIn.off, layers: seenIn.layers, parts: seenIn.parts }); }
    else if (seenIn) { const was = words(seenIn.live, { placed: true }), now = words(seenIn.el, { placed: true }); if (now.join('') !== was.join('')) out.findings.push({ kind: 'inspect-not-as-drawn', control: 'Inspect', ...firstOff(was, now) }); }
    // The code for the start, for each option, each pair and what each slot or icon control puts in.
    const states = [['as it opens', {}, {}]];
    for (const p of play.props) { const off = new Set(play.off(p)); for (const v of optionsOf(p)) if (low(v) !== low(play.start(p)) && !off.has(String(v)) && !p.showsPart) states.push([p.label + ' ' + (p.type === 'BOOLEAN' ? (v ? 'on' : 'off') : v), { ...beside(p), [p.label]: v }, {}]); }
    for (const r of (c.pairs || [])) states.push([r.label, props(r), {}]);
    for (const f of play.fills) { if (f.noWords) continue; const v = f.kind === 'slot' ? 'text' : (play.choices(f)[1] || {}).v; if (v) states.push([f.label + ' filled', f.show ? { [f.show]: true } : {}, { [f.label]: v }]); }
    const kept = {}, held = {}; let asHtml = 0;
    // A code leaves what goes inside a web component to whoever writes it (…): drawn with what the preview has there, and
    // held to it by what the component draws around it, its content being the same.
    // What the code writes there itself (words in a named place) is written once: only the rest stands for the ….
    const holding = (now) => { const at = document.createElement('div'), t = document.createElement('template'), like = (n) => n.localName + '|' + (n.getAttribute('slot') || '') + '|' + n.textContent.trim(); at.innerHTML = now.el.innerHTML; t.innerHTML = now.code; const root = t.content.firstElementChild; for (const n of root ? root.children : []) { const own = [...at.children].find((k) => like(k) === like(n)); if (own) own.remove(); } const inside = now.el.localName.includes('-') && at.innerHTML.trim(); return inside ? now.code.replace(/>\\s*…\\s*(<\\/[\\w-]+>\\s*)$/, (_, end) => '>' + inside + end) : now.code; };
    const keep = (label, now) => { const code = holding(now); kept[label] = words(now.el, { around: code !== now.code || now.el.hasAttribute('data-dse-content') }); if (code !== now.code || now.el.hasAttribute('data-dse-content')) (held[label] = true); out.codes.push({ label, code }); };
    for (const [label, set, put] of states) {
      const now = play.at(set, put);
      if (!now.tag) {
        // Its code is HTML: put where the drawing sits, and looked at there.
        asHtml++;
        const shown = look(now.el), el = parsed(now.code); if (!el) continue;
        // A custom element with nothing of its own to set: its tag says it whole, and only its own code can draw it.
        if (now.el.shadowRoot && el.tagName.includes('-') && !el.querySelector('template[shadowrootmode]')) { asHtml--; out.syntax = 'lit'; keep(label, now); continue; }
        el.style.margin = now.el.style.margin; if (now.el.style.width) el.style.width = now.el.style.width;
        const was = words(now.el); now.el.replaceWith(el);
        const seen = look(el); if (seen !== shown) { const a = shown.split('\\n'), b = seen.split('\\n'), i = a.findIndex((x, k) => x !== b[k]), x = (a[i] || '').split('|'), y = (b[i] || '').split('|'), k = x.findIndex((q, j) => q !== y[j]); out.findings.push({ kind: 'code-not-as-drawn', control: label, was: x.length === LOOK.length ? LOOK[k] + ' ' + x[k] : x[k], now: y.length === LOOK.length ? LOOK[k] + ' ' + y[k] : y[k] }); }
        continue;
      }
      out.syntax = now.syntax;
      if (!(c.renders || c.built)) continue;
      keep(label, now);
    }
    out.asHtml = asHtml;
    (window.__ccPlayKept = window.__ccPlayKept || {})[c.name] = kept;
    (window.__ccPlayHeld = window.__ccPlayHeld || {})[c.name] = held;
    (window.__ccPlayCodes = window.__ccPlayCodes || {})[c.name] = Object.fromEntries(out.codes.map((x) => [x.label, x.code]));
  } finally { play.back(); }
  return out;
})()`;
}

// What the framework drew from each code, held to the preview it was written beside.
export function compareExpression(name, drawn) {
  return `(() => {${READERS}
  ownProps = (window.__ccPlayProps || {})[${lit(name)}] || [];
  ownClass = (window.__ccPlayOwn || {})[${lit(name)}] || [];
  const kept = (window.__ccPlayKept || {})[${lit(name)}] || {}, out = [];
  for (const [label, html] of ${lit(drawn)}) {
    const was = kept[label], root = parsed(html); if (!was || !root) continue;
    const now = words(root, { around: !!((window.__ccPlayHeld || {})[${lit(name)}] || {})[label] });
    // One read while what it fetches (a document) was still on its way, the other once it came: the network's timing, not
    // its look. A loader its own code asks for (loading) is its look.
    const waits = (l) => l.some((x) => /class="([^"]*[\\s-])?(loader|loading|spinner)\\b/i.test(x));
    if (waits(was) !== waits(now) && !/load|busy|pending|skeleton/i.test(((window.__ccPlayCodes || {})[${lit(name)}] || {})[label] || '')) continue;
    if (was.join('') !== now.join('')) out.push({ kind: 'code-not-as-drawn', control: label, ...firstOff(was, now) });
  }
  return out;
})()`;
}

// ── A tag as its framework reads it ───────────────────────────────────────────────────────────────────────────────
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// A literal as code writes one (a number, a string, true, a list, an object); anything else is not one.
export function literal(text) {
  let i = 0; const s = String(text);
  const fail = () => { throw new Error(`not a literal: ${s.slice(0, 40)}`); };
  const ws = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const value = () => {
    ws();
    const ch = s[i];
    if (ch === "'" || ch === '"') { let o = ''; i++; while (i < s.length && s[i] !== ch) { if (s[i] === '\\') { i++; o += { n: '\n', t: '\t' }[s[i]] ?? s[i]; } else o += s[i]; i++; } if (s[i] !== ch) fail(); i++; return o; }
    if (ch === '[') { const o = []; i++; ws(); while (s[i] !== ']') { o.push(value()); ws(); if (s[i] === ',') { i++; ws(); } else if (s[i] !== ']') fail(); } i++; return o; }
    if (ch === '{') { const o = {}; i++; ws(); while (s[i] !== '}') { const m = /^(?:([\w$]+)|'([^']*)'|"([^"]*)")\s*:/.exec(s.slice(i)); if (!m) fail(); i += m[0].length; o[m[1] ?? m[2] ?? m[3]] = value(); ws(); if (s[i] === ',') { i++; ws(); } else if (s[i] !== '}') fail(); } i++; return o; }
    const m = /^(?:true|false|null|undefined|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)(?![\w$])/i.exec(s.slice(i)); if (!m) fail();
    i += m[0].length;
    return { true: true, false: false, null: null, undefined }[m[0]] ?? (/^(null|undefined)$/.test(m[0]) ? (m[0] === 'null' ? null : undefined) : Number(m[0]));
  };
  const v = value(); ws(); if (i < s.length) fail();
  return v;
}
// The pieces straight inside a tag: each element whole, and the words between them.
function children(html) {
  const out = []; let from = 0, depth = 0;
  for (const m of html.matchAll(/<(\/?)([A-Za-z][\w-]*)(?:"[^"]*"|[^>"])*>/g)) {
    const alone = /^(area|br|col|hr|img|input|link|meta|source|track|wbr)$/i.test(m[2]) || m[0].endsWith('/>'), end = m.index + m[0].length;
    if (!m[1] && depth === 0 && html.slice(from, m.index).trim()) { out.push(html.slice(from, m.index).trim()); from = m.index; } else if (!m[1] && depth === 0) from = m.index;
    if (m[1]) depth--; else if (!alone) depth++;
    if (depth === 0) { out.push(html.slice(from, end)); from = end; }
  }
  if (html.slice(from).trim()) out.push(html.slice(from).trim());
  return out;
}
const htmlOf = (jsx) => jsx.replace(/(\s)className=/g, '$1class=').replace(/(\s)htmlFor=/g, '$1for=').replace(/<(use|path)\b([^>]*?)\s*\/>/g, '<$1$2></$1>');

/** @returns {{ tag?: string, props?: Record<string, any>, attrs?: Record<string, any>, slots?: Record<string, string>, why?: string, twice?: string }} */
// needs: the names it was drawn with that no code can say (a handler, an element). One it was drawn without (a prop its
// type asks for) is passed over, as its drawing was made. Not given, each is what stops the reading.
export function codeCase(code, syntax, needs = null) {
  const passed = [], holes = [], inner = {}, names = new Set();
  const s = String(code).trim(), open = /^<([A-Za-z][\w.-]*)/.exec(s);
  if (!open) return { why: 'it does not start with a tag' };
  const tag = open[1], props = {}, attrs = {}, slots = {};
  let i = open[0].length;
  // To the end of what a bracket opens, its strings and tags passed over.
  const balanced = (from) => { let d = 0, q = null; for (let k = from; k < s.length; k++) { const ch = s[k]; if (q) { if (ch === '\\') k++; else if (ch === q) q = null; continue; } if (ch === "'" || ch === '"') q = ch; else if (ch === '{') d++; else if (ch === '}' && !--d) return k; } return -1; };
  try {
    for (;;) {
      while (/\s/.test(s[i] ?? '')) i++;
      if (s.startsWith('/>', i)) { i = s.length; break; }
      if (s[i] === '>') { i++; break; }
      const m = /^[:.?@]?\[?[A-Za-z_][\w:.-]*\]?/.exec(s.slice(i)); if (!m) return { why: `it cannot be read at ${s.slice(i, i + 20)}` };
      const raw = m[0]; i += raw.length;
      const bound = /^[:.?]|^\[/.test(raw), name = raw.replace(/^[:.?[]/, '').replace(/\]$/, '');
      // Written twice, no framework takes it (or one of the two is lost). Vue alone joins a class or a style of each kind.
      if (names.has(name) && !(syntax === 'vue' && /^(class|style)$/.test(name))) return { why: `it writes ${name} twice`, twice: name };
      names.add(name);
      // A tag that names an attribute with no value: true in JSX, an empty string everywhere else, which each framework
      // then reads its own way (Vue takes it as true for a Boolean prop, Angular as the empty string it is).
      if (s[i] !== '=') { if (syntax === 'jsx') props[name] = true; else attrs[name] = ''; continue; }
      i++;
      const blank = needs ? /^(?:\$?\{…\}|"…")/.exec(s.slice(i)) : null; if (blank) { (needs.includes(name) ? holes : passed).push(name); i += blank[0].length; continue; }
      if (s[i] === '"') { const e = s.indexOf('"', i + 1); if (e < 0) return { why: 'a value is never closed' }; const v = decode(s.slice(i + 1, e)); i = e + 1; if (bound) props[name] = literal(v); else if (syntax === 'jsx') props[name] = v; else attrs[name] = v; continue; }
      if (s[i] === '$' || s[i] === '{') { const from = s[i] === '$' ? i + 1 : i, e = balanced(from); if (e < 0) return { why: 'a value is never closed' }; const v = s.slice(from + 1, e).trim(); i = e + 1; if (/^</.test(v)) slots[name] = htmlOf(v); else props[name] = literal(v); continue; }
      return { why: `it cannot be read at ${s.slice(i, i + 20)}` };
    }
  } catch (e) { return { why: /…/.test(e.message) ? 'it leaves a value for the product to give' : e.message }; }
  const end = `</${tag}>`;
  if (i < s.length) {
    if (!s.endsWith(end)) return { why: 'its tag is never closed' };
    let body = s.slice(i, -end.length);
    if (syntax === 'vue') body = body.replace(/<template #([\w-]+)>([\s\S]*?)<\/template>/g, (_, n, h) => { slots[n] = h.trim(); return ''; });
    if (/^(html|lit|angular)$/.test(syntax)) {
      // Each child that says which slot it is for goes there.
      const mark = syntax === 'angular' ? /^<([\w-]+) ([\w-]+)(?=[\s>])(?!=)/ : /^<([\w-]+) slot="([\w-]+)"/;
      const rest = [];
      for (const t of children(body)) {
        const m = mark.exec(t);
        if (m && !/^(class|hidden|disabled)$/.test(m[2])) slots[m[2]] = (slots[m[2]] ?? '') + t.replace(m[0], `<${m[1]}`); else rest.push(t);
      }
      body = rest.join('');
    }
    body = body.trim().replace(/>\n\s*/g, '>').replace(/\n\s*</g, '<');
    if (needs && /(?:^|>)\s*\{?…\}?$/.test(body)) { body = body.replace(/\s*\{?…\}?$/, ''); const held = children(body).some((t) => { const n = /^<([A-Za-z][\w.-]*)/.exec(t)?.[1] ?? ''; return /^[A-Z]/.test(n) || (syntax !== 'jsx' && n.includes('-')); });
      if (needs.includes('children') || held) holes.push('children');
      // A component written before what is left to the product (<DateField size="s" />, in a date picker): the one it already
      // holds, given that prop.
      if (holes.includes('children')) for (const t of children(body)) {
        const name = /^<([A-Za-z][\w.-]*)/.exec(t)?.[1]; if (!name || !(/^[A-Z]/.test(name) || (syntax !== 'jsx' && name.includes('-')))) continue;
        const one = codeCase(t, syntax); if (one.why || Object.keys(one.slots).length) continue;
        const camel = (k) => (/^(aria|data)-/.test(k) ? k : k.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase()));
        inner[name] = Object.fromEntries([...Object.entries(one.props).map(([k, v]) => [k, v === undefined ? null : v]), ...Object.entries(one.attrs).map(([k, v]) => [k, v === '' ? true : v])].map(([k, v]) => [camel(k), v]));
        body = body.replace(t, '');
      }
      body = body.trim();
    }
    if (/^\{?…\}?$/.test(body)) return { why: 'it leaves a value for the product to give' };
    if (body) slots.default = syntax === 'jsx' ? htmlOf(body) : body;
  }
  for (const k of Object.keys(slots)) slots[k] = slots[k].replace(/>\n\s*/g, '>').replace(/\n\s*</g, '<');
  return { tag, props, attrs, slots, ...(passed.length ? { passed } : {}), ...(holes.length ? { holes } : {}), ...(Object.keys(inner).length ? { inner } : {}) };
}

// The codes of one component as the cases its harness draws, each given what its tag gives it and nothing else.
export function codeCases(codes = [], syntax, needs = null) {
  const cases = [], unread = [];
  for (const { label, code } of codes) {
    const r = codeCase(code, syntax, needs);
    if (r.why) { unread.push({ label, why: r.why, ...(r.twice ? { twice: r.twice } : {}) }); continue; }
    cases.push({ label, props: r.props, ...(Object.keys(r.attrs).length ? { attrs: r.attrs } : {}), ...(Object.keys(r.slots).length ? { slots: r.slots } : {}), ...(r.passed?.length ? { passed: r.passed } : {}), ...(r.holes?.length ? { holes: r.holes } : {}), ...(r.inner ? { inner: r.inner } : {}), bare: true });
  }
  return { cases, unread };
}

// A code its framework drew nothing from.
// A tag that writes one prop twice, as codeCases read it.
export const writtenTwice = (u) => ({ kind: 'code-not-as-drawn', control: u.label, twice: u.twice });
export const drewNothing = (label) => ({ kind: 'code-not-as-drawn', control: label, was: 'the component', now: 'nothing' });
export function drawnLine(f) {
  if (f.kind === 'option-not-drawn') return `${f.control}: the control offers ${f.value}, and set on the page it leaves the drawing as it was`;
  if (f.kind === 'same-drawing') return `${f.control}: ${f.like} and ${f.value} draw the same thing, so one of them shows nothing of its own`;
  if (f.kind === 'pair-not-as-drawn') return `${f.control}: set together, the preview is not what the component drew: it drew ${f.was}, and the preview has ${f.now}`;
  if (f.twice) return `${f.control}: the code beside the preview writes ${f.twice} twice on one element, and no product can use it as written`;
  if (f.kind === 'code-not-as-drawn') return `${f.control}: the code beside the preview draws something else: the preview has ${f.was}, and the code draws ${f.now}`;
  if (f.kind === 'words-no-value') return `${f.control}: the preview says "${f.was}", so the component was given a value of another kind than its code reads`;
  if (f.kind === 'inspect-not-as-drawn' && f.off !== undefined) return f.off > 2 ? `${f.control}: its marks sit ${f.off}px away from the parts they are drawn round` : `${f.control}: Layers lists ${f.layers} of the ${f.parts} parts the component draws`;
  if (f.kind === 'inspect-not-as-drawn') return `${f.control}: the component it draws to pick parts in is not the one in the preview: the preview has ${f.was}, and Inspect has ${f.now}`;
  return f.kind;
}

const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function drawnLines(pages = [], { unread = 0, drawn = null } = {}) {
  const read = pages.filter(Boolean); if (!read.length) return [];
  const on = read.filter((p) => p.options), fills = read.reduce((n, p) => n + p.asked, 0), pairs = read.filter((p) => p.pairs);
  const none = read.filter((p) => p.by === 'none'), html = read.filter((p) => p.asHtml), tags = read.filter((p) => p.syntax);
  const lines = [`   Playground, on the page itself: each option set in ${s1(on.length, 'component')}, and ${s1(fills, 'icon or slot control')} tried.${none.length ? ` ${s1(none.length, 'component')} with no markup in the code, so not read (${none.slice(0, 3).map((p) => p.name).join(', ')}${none.length > 3 ? ', …' : ''}).` : ''}${unread ? ` ${s1(unread, 'component')} not read in the time this step has.` : ''}`];
  if (pairs.length) lines.push(`   Playground, two options together: ${s1(pairs.reduce((n, p) => n + p.pairs, 0), 'pair')} held to what the component drew, in ${s1(pairs.length, 'component')}.`);
  const parts = [];
  if (html.length) parts.push(`${s1(html.length, 'component')} as HTML on the page`);
  if (drawn?.components) parts.push(`${s1(drawn.components, 'component')} by ${drawn.components === 1 ? 'its' : 'their'} own framework (${s1(drawn.codes, 'tag')})`);
  if (parts.length) lines.push(`   Playground, the code beside the preview drawn again: ${parts.join(' and ')}.`);
  const twice = new Set((drawn?.unread ?? []).filter((u) => u.twice && !(drawn.asked ?? []).includes(u.component)).map((u) => u.component));   // said as a fault of its own
  const silent = new Set((drawn?.unread ?? []).map((u) => u.component).filter((n) => n && !twice.has(n) && !(drawn.asked ?? []).includes(n)));   // every tag of theirs leaves something to the product
  const left = tags.length - (drawn?.components ?? 0) - silent.size - twice.size;
  if (silent.size) lines.push(`   Playground, the code of ${s1(silent.size, 'component')} not drawn again: each tag leaves the product something its example does not give either.`);
  if (left > 0) lines.push(`   Playground, the code of ${s1(left, 'component')} not drawn again: ${drawn?.why ?? 'its own build did not draw it'}.`);
  if (drawn?.unread?.length) lines.push(`   Playground, ${s1(drawn.unread.length, 'tag')} not drawn again: ${[...new Set(drawn.unread.map((u) => u.why))].slice(0, 3).join(', ')}.`);
  return lines;
}
