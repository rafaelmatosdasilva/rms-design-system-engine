// longer-text.mjs - what breaks in a component the day its words are translated.
//
// A component can pass every check with the words it was designed with and break with others. On the page the
// accessibility run has open, every component and state drawn there is measured with its own words first, then again:
//   longer     its own words made longer, a short label by much more than a paragraph
//   word       one long word with nowhere to break
//   script     a script with taller and wider letters (Devanagari), only where the browser has a font for it
//   reversed   the page's direction turned right to left, only where the system says it supports it: ds-config.json
//              rtl: true, or a rule of its own CSS for a right-to-left page that reaches one of its components
// The words are changed in the text already there and put back, so nothing is drawn again and no page is opened.
//
// What is measured, each against the same part with its own words, so a fault already there is said once, as its own:
//   cut        words cut off, with no way to read the rest
//   spill      words that run out of the box drawn around them
//   overlap    two parts of one component on top of each other
//   ring       a focus ring cut off by a box that hides what does not fit
//   squeezed   an icon pressed out of its shape
//   iconout    an icon pushed out of the box drawn around it
//   arrow      (reversed) an arrow that still points the old way
//   stayed     (reversed) an icon that stayed on its side while the words beside it changed theirs
//   turned     (reversed) a clock, a tick or a media control drawn mirrored
//   backwards  (reversed) words drawn mirrored
//
// Left alone on purpose: what scrolls, what gives its full words some other way (a title, a description, a control
// that shows the rest), words nobody sees, numbers, dates, codes, addresses and initials, code, an icon font's letters, a
// part with a direction of its own, a typed value and a placeholder, a bar that stays while the rest scrolls under it.
//
//   WORDS_JS(roots, { rtl, names }) → in-page script: { faults: [...], tried: [condition], not: { condition: why }, rtlBy }
//   wordFindings(faults)        → [{ kind: 'longtext' | 'reversed', desc, fix, conditions, variants, places }]
//   longerText(text) · unbrokenText(text) · tallerText(text) · translatable(text)   the words of each condition
//   RTL_SELECTOR                → what a selector for a right-to-left page holds
import { rtlFindings } from './rtl-check.mjs';

// Words nobody translates: a number, a date, a code, an address, a file, a letter or two, initials.
export function translatable(text) {
  const t = String(text ?? '').trim();
  if (!/\p{L}{2}/u.test(t)) return false;
  if (/^\p{Lu}{2,3}$/u.test(t)) return false;
  if (/^\w[\w-]+$/.test(t) && /[_\d]/.test(t.slice(1))) return false;   // a code: one run with a digit or an underscore in it
  if (!/\s/.test(t) && /^(?:https?:\/\/.+|[^@]+@[^@]*\.[^@]+|[\w./-]+\.[a-z][a-z0-9]{1,4}|[#$@/.][\w./-]+)$/iu.test(t)) return false;
  const rest = /^\p{L}{0,3}([^\p{L}]*)\p{L}{0,3}$/u.exec(t);   // a figure, with a unit of up to three letters on either side
  return !(rest && /\d/.test(rest[1]));
}
// A text made longer with its own words: four letters and a third of its length, so Save more than doubles and a
// paragraph grows by a third. One short word stays one word, as its translation usually is.
export function longerText(text) {
  const t = String(text), core = t.trim(), n = [...core].length, add = Math.round(4 + n * 0.3);
  if (!core) return t;
  const letters = [...core.replace(/[^\p{L}\s]+$/u, '')], tail = core.slice(letters.join('').length);
  const one = !/\s/.test(core) && n + add <= 16;
  const more = [...(letters.join('') + ' ').repeat(Math.ceil(add / (letters.length + 1)) + 1)].slice(0, add).join('').trim();
  return t.replace(core, () => letters.join('') + (one ? more.toLowerCase().replace(/\s/g, '') : ' ' + more) + tail);
}
// Its longest word grown into one with nowhere to break: 24 letters in a label, 32 in a longer text, as the compound
// words of several languages are.
export function unbrokenText(text, { soft = false } = {}) {
  const t = String(text), words = t.match(/\p{L}{2,}/gu);
  if (!words) return t;
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a)), want = t.trim().length <= 20 ? 24 : 32;
  const grown = longest + longest.toLowerCase().repeat(Math.ceil(want / longest.length)).slice(0, Math.max(0, want - longest.length));
  return t.replace(longest, () => (soft ? grown.replace(/(.{8})(?=.{3})/gu, '$1\u00ad') : grown));
}
// The same number of words in Devanagari, its letters stacked above and below the line: a syllable for every two letters.
const SYLLABLES = ['\u0930\u094d\u0915\u0940', '\u091f\u094d\u091f\u0942', '\u0938\u094d\u0924\u094d\u0930\u0948', '\u0923\u094d\u0921\u094c', '\u0915\u094d\u0937\u0943'];
export function tallerText(text, syllables = SYLLABLES) {
  let i = 0;
  return String(text).replace(/\p{L}+/gu, (w) => Array.from({ length: Math.max(1, Math.round([...w].length / 2)) }, () => syllables[i++ % syllables.length]).join(''));
}
export const CONDITIONS = { longer: 'longer words', word: 'one long word', script: 'a taller script', reversed: 'the page reversed' };
export const RTL_SELECTOR = /\[dir(?:\s*[~|^$*]?=\s*["']?rtl["']?)\s*i?\]|:dir\(\s*rtl\s*\)/i;

// What an icon is called, where it has a name: its own class, its use's target, its label. Read in this order of words.
const KEEPS = /(?:^|[^a-z])(?:clock|time|timer|watch|history|schedule|check(?!box|out)|checkmark|tick|done|play|pause|stop|rewind|forward(?=[^a-z]*(?:10|30|media|fast))|fast-?forward|skip|volume|speaker|mute|logo)(?![a-z])/i;
const MEDIA = /(?:^|[^a-z])(?:play|pause|stop|rewind|fast-?forward|skip|volume|speaker|mute|video|audio|player|media)(?![a-z])/i;
const POINTS = /(?:^|[^a-z])(?:arrow|chevron|caret|angle)s?(?![a-z])/i;

const PAGE = `async (roots, opts) => {
  const translatable = ${translatable}, longerText = ${longerText}, unbrokenText = ${unbrokenText}, SYLLABLES = ${JSON.stringify(SYLLABLES)}, tallerText = ${tallerText};
  const KEEPS = ${KEEPS}, MEDIA = ${MEDIA}, POINTS = ${POINTS}, RTL = ${RTL_SELECTOR};
  const q = (r, s) => { try { return [...r.querySelectorAll(s)]; } catch (e) { return []; } };
  const up = (n) => n.assignedSlot || n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
  // A component the page drew and no selector reaches (its class is not the one its name gives) is read from the box its
  // examples are in, never passed over.
  if (roots) { const had = [...new Set(roots.flatMap((s) => q(document, s)))]; const names = new Set(opts.names || []); roots = roots.concat(q(document, '[data-dse-component]').filter((s) => names.has(s.getAttribute('data-dse-component')) && !had.some((e) => s.contains(e))).map((s) => '[data-dse-component=' + JSON.stringify(s.getAttribute('data-dse-component')) + '] > .dse-case > *')); }
  const found = [...new Set(roots ? roots.flatMap((s) => q(document, s)) : [document.body])].filter((e) => e.getClientRects().length || getComputedStyle(e).display === 'contents');
  const isRoot = new Set(found);
  // The outermost component around each: what is outside it is the page's, and never judged.
  const outer = (el) => { let best = null; for (let n = el; n; n = up(n)) if (isRoot.has(n)) best = n; return best; };
  const tops = found.filter((r) => { for (let n = up(r); n; n = up(n)) if (isRoot.has(n)) return false; return true; });
  const list = (r) => [r, ...q(r, '*')];
  const all = [...new Set(tops.flatMap(list))];
  const topOf = new Map(); for (const t of tops) for (const e of list(t)) if (!topOf.has(e)) topOf.set(e, t);
  const styles = new Map(), S = (e) => { let s = styles.get(e); if (!s) { const c = getComputedStyle(e); s = { ox: c.overflowX, oy: c.overflowY, pos: c.position, disp: c.display, vis: c.visibility, op: +c.opacity, te: c.textOverflow, clamp: c.webkitLineClamp, ws: c.whiteSpace, dir: c.direction, bg: c.backgroundColor, bi: c.backgroundImage, sh: c.boxShadow, bt: parseFloat(c.borderTopWidth), br: parseFloat(c.borderRightWidth), bb: parseFloat(c.borderBottomWidth), bl: parseFloat(c.borderLeftWidth), bc: c.borderTopColor + c.borderRightColor + c.borderBottomColor + c.borderLeftColor, font: c.fontStyle + ' ' + c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily, fam: c.fontFamily, fs: parseFloat(c.fontSize), lh: c.lineHeight, clip: c.clip, cp: c.clipPath, hy: c.hyphens || c.webkitHyphens, tr: c.transform, sc: c.scale, rot: c.rotate, mask: c.maskImage || c.webkitMaskImage, tt: c.textTransform, h: c.height }; styles.set(e, s); } return s; };
  const box = (e) => e.getBoundingClientRect();
  // A part by its tag and classes, three at most; by its id only with no class, since many are written by the framework.
  const desc = (el) => { const c = (el.getAttribute('class') || '').trim().split(/\\s+/).filter(Boolean).slice(0, 3); return (el.tagName.toLowerCase() + (c.length ? '.' + c.join('.') : el.id ? '#' + el.id : '')).slice(0, 120); };
  const ownerOf = (el) => { if (!roots) return ''; for (let n = el; n; n = up(n)) if (isRoot.has(n)) return roots.find((s) => { try { return n.matches(s); } catch (e) { return false; } }) || ''; return ''; };
  const exampleOf = (el) => { const c = el.closest('[data-dse-case]'); return c || topOf.get(el) || document.body; };
  const variantOf = (el) => { const c = el.closest('[data-dse-case]'); return c ? c.getAttribute('data-dse-case') || '' : ''; };
  const shown = (e) => { for (let n = e; n; n = up(n)) { const s = S(n); if (s.disp === 'none' || s.op === 0) return false; if (/absolute|fixed/.test(s.pos) && (/^rect\\((?:0(?:px)?|1px)[, ]/.test(s.clip) || /inset\\((?:50|100)%/.test(s.cp))) return false; if (s.ox !== 'visible') { const r = box(n); if (r.width <= 1 || r.height <= 1) return false; } if (isRoot.has(n) && topOf.get(n) === n) break; } return S(e).vis === 'visible'; };
  const clear = (c) => !c || c === 'transparent' || /(?:,|\\/)\\s*0(?:\\.0+)?%?\\)$/.test(c);
  const drawn = (e) => { const s = S(e); return !clear(s.bg) || (s.bi !== 'none' && !!s.bi) || (s.sh !== 'none' && !!s.sh) || [[s.bt], [s.br], [s.bb], [s.bl]].filter(([w]) => w > 0).length === 4 && !/^(?:rgba\\(0, 0, 0, 0\\))+$/.test(s.bc); };
  const ICONFONT = /icon|symbol|glyph|awesome/i;
  const isIconFont = (e) => ICONFONT.test(S(e).fam.split(',')[0]) || /^[\\uE000-\\uF8FF]$/.test((e.textContent || '').trim());

  // ── The parts: every text, icon and control a person sees ──
  const texts = [], icons = [], controls = [];
  for (const el of all) {
    const tag = el.tagName.toLowerCase();
    if (el.closest('svg') && tag !== 'svg') continue;
    if (/^(script|style|template|option|optgroup|noscript|title|br|slot)$/.test(tag)) continue;
    if (!shown(el)) continue;
    if (tag === 'svg' || ((tag === 'img' || tag === 'i') && box(el).width <= 48 && box(el).width > 0) || (isIconFont(el) && !el.children.length && (el.textContent || '').trim()) || (!el.children.length && !(el.textContent || '').trim() && box(el).width > 0 && box(el).width <= 48 && ((S(el).mask && S(el).mask !== 'none') || POINTS.test(el.getAttribute('class') || '')))) { const r = box(el); if (r.width > 1 && r.height > 1 && r.width <= 64 && r.height <= 64) icons.push(el); if (tag === 'svg' || isIconFont(el)) continue; }
    if (el.matches('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])') && !el.disabled) controls.push(el);
    if (el.closest('code,pre,kbd,samp,textarea,[contenteditable=""],[contenteditable=true],[translate=no],.notranslate') || isIconFont(el)) continue;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim()) { const r = document.createRange(); r.selectNodeContents(n); texts.push({ n, el, was: n.data, r }); }
  }
  const can = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const px = (v) => (v == null || v === '' || v === 'normal' ? null : parseFloat(v));
  // What the letters reach above and below the line: a taller script draws past the box its line is given.
  const ink = (t, s) => { can.font = s.font; const m = can.measureText(t.n.data.trim().slice(0, 200)); return { a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, fa: m.fontBoundingBoxAscent, fd: m.fontBoundingBoxDescent }; };
  // Words cut on purpose, with the rest one step away.
  const givenElsewhere = (t, by) => { const words = t.was.trim(); for (let n = t.el; n; n = up(n)) {
    if ((n.getAttribute('title') || '').includes(words)) return true;
    const about = n.getAttribute('aria-describedby'); if (about && about.split(/\\s+/).some((i) => { const d = (n.getRootNode().getElementById || document.getElementById).call(n.getRootNode().getElementById ? n.getRootNode() : document, i); return d && !d.contains(t.el) && (d.textContent || '').includes(words); })) return true;
    if ([...n.attributes].some((a) => /^data-.*(?:tooltip|tip|title|full)/.test(a.name))) return true;
    if (n.matches('details:not([open])')) return true;
    if (n === topOf.get(t.el)) break; }
    // A control beside it that shows the rest, and says so.
    const host = up(by) || by; return q(host, '[aria-expanded=false]').some((b) => { const id = b.getAttribute('aria-controls'); return id ? !!(by.id === id || by.closest('#' + CSS.escape(id))) : /more|all|expand|full/i.test(b.textContent + (b.getAttribute('aria-label') || '')) && !b.contains(t.el); }); };
  const scrolls = (v) => v === 'auto' || v === 'scroll';
  const hides = (v) => v === 'hidden' || v === 'clip';
  const LAYER = '[role=tooltip],[role=menu],[role=listbox],[role=dialog],[role=alertdialog],dialog,[popover]';

  // The faults drawn now: a map from the part and its kind to what was seen.
  const key = new Map(), idOf = (o) => { if (!key.has(o)) key.set(o, key.size); return key.get(o); };
  const measure = () => {
    const out = new Map(), rects = new Map(), R = (e) => { let r = rects.get(e); if (!r) { r = box(e); rects.set(e, r); } return r; };
    const say = (kind, part, culprit, extra) => { const k = kind + '|' + idOf(part); if (!out.has(k)) out.set(k, { kind, part, culprit, ...extra }); };
    const at = new Map();
    for (const t of texts) {
      t.r.selectNodeContents(t.n);   // a text written again drops what was selected of it
      const rs = [...t.r.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5); if (!rs.length) continue;
      const s = S(t.el), r = { left: Math.min(...rs.map((x) => x.left)), right: Math.max(...rs.map((x) => x.right)), top: Math.min(...rs.map((x) => x.top)), bottom: Math.max(...rs.map((x) => x.bottom)) };
      const i = ink(t, s), up1 = Math.max(0, i.a - i.fa), down = i.d - i.fd;
      // From the letters themselves, never from the empty room a font keeps around them.
      const letters = { left: r.left, right: r.right, top: r.top + (i.fa - i.a), bottom: r.bottom + (i.d - i.fd) };
      letters.lines = rs.map((x) => ({ left: x.left, right: x.right, top: x.top + (i.fa - i.a), bottom: x.bottom + (i.d - i.fd) }));
      at.set(t, letters);
      let done = false, free = false, floats = false;
      for (let b = t.el; b && !done; b = up(b)) {
        const bs = S(b), br = R(b), inline = bs.disp === 'inline' || bs.disp === 'contents';
        if (!inline && br.width > 0) {
          const edge = { left: br.left + bs.bl, right: br.right - bs.br, top: br.top + bs.bt, bottom: br.bottom - bs.bb };
          const overX = Math.max(edge.left - letters.left, letters.right - edge.right), overY = Math.max(edge.top - letters.top, letters.bottom - edge.bottom);
          const slack = Math.max(1, s.fs * 0.2);   // less is the tail of a letter: looked at on real systems, nobody sees it gone
          const clamp = bs.clamp && bs.clamp !== 'none' && b.scrollHeight > b.clientHeight + 2, dots = bs.te === 'ellipsis' && hides(bs.ox) && b.scrollWidth > b.clientWidth + 1 && b === t.el;
          if (scrolls(bs.ox) && overX > 1 || scrolls(bs.oy) && overY > 1) { done = true; break; }
          if (!free && ((hides(bs.ox) && overX > 1.5) || (hides(bs.oy) && overY > slack) || clamp || dots)) {
            if (!givenElsewhere(t, b)) say('cut', t, b, { how: clamp ? 'clamp' : dots || (hides(bs.ox) && overX > 1.5) ? (/nowrap|pre$/.test(s.ws) ? 'line' : 'width') : 'height' });
            done = true; break;
          }
          if (!floats && drawn(b) && (overX > 1.5 || overY > slack)) { say('spill', t, b, { how: overX > 1.5 ? 'width' : 'height' }); done = true; break; }
        }
        if (/absolute|fixed/.test(bs.pos)) { floats = true; if (bs.pos === 'fixed') free = true; }
        if (b === topOf.get(t.el)) break;
      }
    }
    for (const e of icons) {
      const r = R(e); if (r.width < 1 || r.height < 1) { at.set(e, null); continue; }
      at.set(e, r);
      for (let b = up(e); b; b = up(b)) { const bs = S(b); if (bs.disp !== 'inline' && bs.disp !== 'contents' && drawn(b)) { const br = R(b); if (Math.max(br.left - r.left, r.right - br.right, br.top - r.top, r.bottom - br.bottom) > 1.5 && !/absolute|fixed/.test(S(e).pos)) say('iconout', e, b, {}); break; } if (/absolute|fixed/.test(bs.pos) || b === topOf.get(e)) break; }
    }
    // A field by the line its value is written on: its box often covers its own label on purpose.
    for (const e of controls) if (e.matches('input,select,textarea')) { const r = R(e), c = getComputedStyle(e), n = (v) => parseFloat(v) || 0, top = r.top + n(c.borderTopWidth) + n(c.paddingTop), bottom = r.bottom - n(c.borderBottomWidth) - n(c.paddingBottom), line = e.matches('textarea') || e.type === 'checkbox' || e.type === 'radio' ? bottom - top : Math.min(bottom - top, n(c.fontSize) * 1.2), mid = (top + bottom) / 2; at.set(e, { left: r.left + n(c.paddingLeft), right: r.right - n(c.paddingRight), top: mid - line / 2, bottom: mid + line / 2 }); }
    // Two parts on top of each other, looked for inside each example: a text against a text, an icon or a field.
    const by = new Map(); for (const [p, r] of at) if (r) { const ex = exampleOf(p.el || p); if (!by.has(ex)) by.set(ex, []); by.get(ex).push([p, r]); }
    for (const parts of by.values()) {
      if (parts.length > 400) continue;
      parts.sort((a, b) => a[1].left - b[1].left);
      for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length && parts[j][1].left < parts[i][1].right - 2; j++) {
        const [a, ar] = parts[i], [b, br] = parts[j]; if (!a.n && !b.n) continue;
        const ae = a.el || a, be = b.el || b; if (ae === be && a.n && b.n) continue;
        // Line by line: the second line of a text starts under what stands beside its first.
        const meet = (x, y) => { const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); return w >= 3 && h >= Math.min(6, Math.min(x.bottom - x.top, y.bottom - y.top) * 0.35) ? { left: Math.max(x.left, y.left), right: Math.min(x.right, y.right), top: Math.max(x.top, y.top), bottom: Math.min(x.bottom, y.bottom) } : null; };
        let hit = null; for (const x of ar.lines || [ar]) for (const y of br.lines || [br]) hit = hit || meet(x, y);
        if (!hit) continue;
        if (ae.contains(be) && !a.n || be.contains(ae) && !b.n) continue;
        if (pinOf(ae) !== pinOf(be)) continue;   // one stays while the other scrolls under it
        const la = ae.closest(LAYER), lb = be.closest(LAYER); if (la !== lb) continue;
        const ca = clipped(a, hit, R), cb = clipped(b, hit, R); if (!ca || !cb || ca.right - ca.left < 3 || cb.right - cb.left < 3 || ca.bottom - ca.top < 3 || cb.bottom - cb.top < 3) continue;
        const [t, o] = a.n ? [a, b] : [b, a];
        say('overlap', t, commonOf(ae, be), { other: o });
      }
    }
    // Each control against the box that hides what does not fit around it: the room its focus ring has on each side.
    const room = new Map();
    for (const e of controls) { const r = R(e); if (!r.width) continue; for (let b = up(e); b; b = up(b)) { const bs = S(b); if (hides(bs.ox) || hides(bs.oy)) { const br = R(b), x = hides(bs.ox), y = hides(bs.oy); room.set(e, { b, sides: [x ? r.left - br.left - bs.bl : 99, x ? br.right - bs.br - r.right : 99, y ? r.top - br.top - bs.bt : 99, y ? br.bottom - bs.bb - r.bottom : 99] }); break; } if (b === topOf.get(e)) break; } }
    return { out, at, room, rects };
  };
  // What of a part is on show: cut by every box around it that hides or scrolls, the ones outside its component too.
  // A part placed out of the flow is not cut by a box it is not placed in: one fixed to the window by none but a box that
  // holds it with a transform, one placed absolutely only from the box it is placed in. What the page itself hides is a scroll away.
  const holds = (b, pos) => { if (!/absolute|fixed/.test(pos)) return true; if (pos === 'absolute' && S(b).pos !== 'static') return true; const c = getComputedStyle(b); return c.transform !== 'none' || c.filter !== 'none' || /paint|layout|strict|content/.test(c.contain); };
  const clipped = (p, r, R) => { const o = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; let pos = p.el ? 'static' : S(p).pos; for (let b = p.el || up(p); b; b = up(b)) { const bs = S(b); if (b === document.body || b === document.documentElement) break; if (!holds(b, pos)) continue; if (bs.ox !== 'visible' && bs.disp !== 'inline') { const br = R(b); o.left = Math.max(o.left, br.left); o.right = Math.min(o.right, br.right); o.top = Math.max(o.top, br.top); o.bottom = Math.min(o.bottom, br.bottom); } pos = bs.pos; } return o.right > o.left && o.bottom > o.top ? o : null; };
  const pinOf = (e) => { for (let n = e; n; n = up(n)) { if (/sticky|fixed/.test(S(n).pos)) return n; if (n === topOf.get(e)) break; } return null; };
  const commonOf = (a, b) => { for (let n = a; n; n = up(n)) if (n === b || n.contains(b)) return n; return topOf.get(a) || a; };
  const settle = async () => { await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 120))]); ${'$SETTLE$'}; };

  // ── Each condition against the page with its own words ──
  const faults = [], tried = [], not = {};
  // A mark placed on top of an icon on purpose (a count on a bell) is on it with its own words too.
  const placed = new Map();
  const onPurpose = (f) => { const o = f.other, p = placed.get(f.part), i = o && !o.n && icons.includes(o) ? base.at.get(o) : null; return !!p && !!i && p.left < i.right && p.right > i.left && p.top < i.bottom && p.bottom > i.top; };
  // The days and months of a calendar, short in every language, and a date written with them.
  const DAYS = new Set(), DATES = new Set();
  for (const lang of [document.documentElement.lang, navigator.language, 'en', 'pt', 'es', 'fr', 'de', 'it', 'nl', 'sv', 'da', 'nb', 'fi', 'pl', 'cs', 'tr', 'ro', 'hu']) for (const [into, how] of [[DAYS, 'short'], [DATES, 'long']]) { try { const say = (o, d) => { const w = new Intl.DateTimeFormat(lang || 'en', o).format(d).toLowerCase().replace(/[.]/g, ''); into.add(w); into.add([...w].slice(0, 3).join('')); }; for (let i = 0; i < 12; i++) say({ month: how }, new Date(2023, i, 5)); for (let i = 1; i < 8; i++) say({ weekday: how }, new Date(2023, 0, i)); } catch (e) { /* a language tag that is none */ } }
  const calendar = (x) => { const w = x.toLowerCase().match(/\\p{L}+/gu) || []; return w.length > 0 && (w.every((v) => v.length <= 4 && DAYS.has(v)) || (/\\d/.test(x) && w.every((v) => DAYS.has(v) || DATES.has(v) || /^(?:de|of|le|den|am|pm|at)$/.test(v)))); };
  // Words this engine wrote for a prop that had none (its name and a number), which no person reads: only their height tells.
  const sample = (x) => /^(?:\\p{Lu}\\p{Ll}+){2,} \\d+$/u.test(x.trim());
  const partText = (t) => t.was.trim().replace(/\\s+/g, ' ').slice(0, 40);
  // The system's own rules that say one of what a patch names, read once for each tree, and matched once for each kind of part.
  const SAID = ['height', 'max-height', 'width', 'max-width', 'white-space', '-webkit-line-clamp', 'transform', 'scale', 'left', 'right', 'margin-left', 'margin-right', 'float'];
  const ruled = new Map(), rulesIn = (root) => { let got = ruled.get(root); if (got) return got; got = []; const walk = (rs) => { for (const r of rs) { if (r.selectorText && r.style && r.selectorText.split(',').length < 12 && SAID.some((n) => r.style.getPropertyValue(n))) got.push(r); if (r.cssRules) walk(r.cssRules); } }; for (const sh of [...(root.styleSheets || []), ...(root.adoptedStyleSheets || [])]) { try { walk(sh.cssRules); } catch (e) {} } ruled.set(root, got); return got; };
  const asked = new Map();
  const declared = (el, names) => { const k = idOf(topOf.get(el) ? ownerOf(el) || topOf.get(el) : el) + '|' + el.tagName + '|' + (el.getAttribute('class') || '') + '|' + ((up(el) && up(el).getAttribute && up(el).getAttribute('class')) || '') + '|' + names; let got = asked.get(k); if (got) return got; got = []; for (const r of rulesIn(el.getRootNode())) { let on = false; try { on = el.matches(r.selectorText); } catch (e) {} if (on) for (const n of names) { const v = r.style.getPropertyValue(n); if (v) got.push({ sel: r.selectorText, prop: n, value: v }); } } asked.set(k, got); return got; };
  const add = (cond, f) => {
    const el = f.part.el || f.part, c = f.culprit || el;
    const held = (n) => { for (n = up(n); n && n !== topOf.get(el); n = up(n)) { const k = (n.getAttribute('class') || '').trim().split(/\\s+/)[0]; if (k) return '.' + k + ' '; } return ''; };
    faults.push({ cond, path: (el.getAttribute('class') || '').trim() || el.id ? desc(el) : held(el) + desc(el), kind: f.kind, how: f.how || null, part: desc(el), text: f.part.n ? partText(f.part) : null, box: desc(c), same: c === el, other: f.other ? (f.other.n ? '"' + partText(f.other) + '"' : desc(f.other)) : null,
      name: f.name || null, owner: ownerOf(c) || ownerOf(el), shadow: el.getRootNode() !== document, variant: variantOf(el), css: f.css || (f.kind === 'cut' || f.kind === 'spill' ? declared(c, ['height', 'max-height', 'width', 'max-width', 'white-space', '-webkit-line-clamp']).slice(-4) : null) });
  };
  const fresh = new Set();
  const compare = (cond, now, base) => {
    for (const [k, f] of now.out) { if (base.out.has(k)) continue; if (f.kind === 'overlap' && (onPurpose(f) || [f.part, f.other].some((p) => now.out.has('spill|' + idOf(p)) || now.out.has('iconout|' + idOf(p))))) continue; add(cond, f); }
    for (const e of icons) { const a = base.at.get(e), b = now.at.get(e); if (!a) continue;
      if (!b) { add(cond, { kind: 'squeezed', part: e, culprit: up(e) }); continue; }
      const wa = a.right - a.left, wb = b.right - b.left, ha = a.bottom - a.top, hb = b.bottom - b.top;
      if (Math.abs(wa - wb) > 1 && Math.abs(wb / hb - wa / ha) > 0.08 * (wa / ha) && wb < wa) add(cond, { kind: 'squeezed', part: e, culprit: up(e) }); }
    for (const [e, r] of now.room) { const was = base.room.get(e); if (was && r.sides.some((v, i) => v < 8 && v < was.sides[i] - 1)) tight.push({ cond, e, r, was }); }
  };
  const tight = [];
  await settle();
  const base = measure();
  for (const t of texts) for (let n = t.el; n && n !== topOf.get(t.el); n = up(n)) if (S(n).pos === 'absolute') { placed.set(t, box(n)); break; }
  for (const [, f] of base.out) if ((f.kind === 'cut' || f.kind === 'spill') && !sample(f.part.was)) add('own', f);
  const write = (how, all) => { for (const t of texts) { if (!translatable(t.was) || !all && (calendar(t.was) || sample(t.was))) continue; const v = how(t); if (v !== t.n.data) t.n.data = v; t.wrote = v; } };
  const back = () => { for (const t of texts) if (t.wrote != null) { if (t.n.data === t.wrote) t.n.data = t.was; t.wrote = null; } };
  // A font with the script: two of its letters drawn alike are the box a missing letter is drawn as.
  const has = (font) => { const draw = (c) => { can.canvas.width = 40; can.canvas.height = 40; can.font = '24px ' + font; can.fillText(c, 4, 30); return can.canvas.getContext('2d').getImageData(0, 0, 40, 40).data.join(); }; const a = draw('\\u0915'), b = draw('\\u0939'); return a !== b; };
  if (!texts.some((t) => translatable(t.was))) { not.longer = not.word = not.script = 'no words to translate on it'; }
  else for (const [cond, how] of [['longer', (t) => longerText(t.was)], ['word', (t) => unbrokenText(t.was, { soft: S(t.el).hy === 'auto' })], ['script', (t) => tallerText(t.was)]]) {
    if (cond === 'script' && !has('sans-serif')) { not.script = 'this browser has no font for it'; continue; }
    // A component that starts to scroll once its words grow says so by a class of its own: its styles are read again.
    try { write(how, cond === 'script'); await settle(); styles.clear(); compare(cond, measure(), base); tried.push(cond); } finally { back(); styles.clear(); }
  }

  // ── The page reversed ──
  const sheets = (root) => [...(root.styleSheets || []), ...(root.adoptedStyleSheets || [])];
  const supports = () => {
    if (opts.rtl === true) return 'ds-config.json';
    if (opts.rtl === false) return null;
    const rs = new Set([document, ...all.map((e) => e.getRootNode())]);
    for (const root of rs) for (const sh of sheets(root)) { let hit = null; const walk = (l) => { for (const r of l) { if (hit) return; if (r.selectorText && RTL.test(r.selectorText)) for (const one of r.selectorText.split(/,(?![^(]*\\))/)) { if (!RTL.test(one)) continue; const rest = one.replace(new RegExp(RTL.source, 'gi'), '').replace(/:host\\(\\s*\\)/g, ':host').replace(/:(?:host-context|is|where|not)\\(\\s*\\)/g, '').replace(/::?(?:before|after|hover|focus|active|focus-visible|focus-within|disabled)\\b/g, '').replace(/^\\s*(?:html|:root|body)?\\s*[>+~]?\\s*/, '').trim(); if (/^:host/.test(one.trim()) && root.host && topOf.has(root.host)) { hit = one.trim(); return; } if (!rest || /^\\*/.test(rest)) continue; try { if (all.some((e) => e.getRootNode() === root && e.matches(rest))) { hit = one.trim(); return; } } catch (e) {} } if (r.cssRules) walk(r.cssRules); } }; try { walk(sh.cssRules); } catch (e) {} if (hit) return hit; }
    return null;
  };
  // Which way a part is drawn: 1 as written, -1 mirrored, by every transform around it.
  const hand = (el) => { let d = 1; for (let n = el; n; n = up(n)) { const s = S(n); if (s.tr && s.tr !== 'none') { const m = new DOMMatrixReadOnly(s.tr); if (m.a * m.d - m.b * m.c < 0) d = -d; } if (s.sc && s.sc !== 'none') { const v = s.sc.split(' ').map(Number); if (v[0] * (v.length > 1 ? v[1] : v[0]) < 0) d = -d; } } return d; };
  const nameOf = (e) => { const bits = [e.getAttribute('class'), e.id, e.getAttribute('name'), e.getAttribute('data-icon'), e.getAttribute('data-testid'), e.getAttribute('aria-label'), e.getAttribute('src'), ...q(e, 'use').map((u) => u.getAttribute('href') || u.getAttribute('xlink:href')), ...q(e, 'title').map((t) => t.textContent), isIconFont(e) ? e.textContent : '', /url\\(/.test(S(e).mask || '') ? (S(e).mask.match(/url\\("?(?!data:)([^")]+)/) || [])[1] : '']; const host = e.getRootNode().host; if (host) bits.push(host.getAttribute('name'), host.getAttribute('icon'), host.tagName); const p = up(e); if (p && p.children.length === 1 && !(p.textContent || '').trim()) bits.push(p.getAttribute('class'), p.getAttribute('data-icon'), p.getAttribute('name')); return bits.filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1-$2'); };
  const around = (e) => { const c = e.closest('button,a,[role=button]'); return nameOf(e) + ' ' + (c ? (c.getAttribute('aria-label') || '') + ' ' + (c.getAttribute('title') || '') + ' ' + (c.getAttribute('class') || '') : ''); };
  // The lines an icon is drawn with, as points on the screen.
  const cloud = (svg) => { const pts = [], lines = []; for (const p of q(svg, 'path,polyline,polygon,line')) { if (p.closest('defs,clipPath,mask,symbol') || !p.getTotalLength) continue; const s = getComputedStyle(p); if (s.display === 'none' || (s.fill === 'none' && s.stroke === 'none')) continue; let L = 0; try { L = p.getTotalLength(); } catch (e) { continue; } const m = p.getScreenCTM(); if (!L || !m) continue; const one = []; for (let i = 0; i <= 24; i++) { const v = p.getPointAtLength((L * i) / 24); one.push([m.a * v.x + m.c * v.y + m.e, m.b * v.x + m.d * v.y + m.f]); } pts.push(...one); lines.push(one); } return { pts, lines, others: q(svg, 'circle,rect,ellipse,text,image').filter((n) => !n.closest('defs,clipPath,mask,symbol')).length }; };
  // An arrow's side: the same above and below its middle, one end a point and the other not, and nothing else in it. -1 left, 1 right, 0 none.
  const sideOf = (c) => { if (c.pts.length < 9 || c.others || c.lines.length > 3) return 0; const xs = c.pts.map((p) => p[0]), ys = c.pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0; if (w < 2 || h < 3 || w > h * 2.2 && h < 4) return 0;
    const mid = (y0 + y1) / 2, near = (a, b) => c.pts.some((p) => Math.abs(p[0] - a) < w * 0.14 + 0.4 && Math.abs(p[1] - b) < h * 0.14 + 0.4);
    if (!c.pts.every((p) => near(p[0], 2 * mid - p[1]))) return 0; if (c.pts.every((p) => near(x0 + x1 - p[0], p[1]))) return 0;
    const spread = (x) => { const e = c.pts.filter((p) => Math.abs(p[0] - x) < w * 0.08 + 0.2).map((p) => Math.abs(p[1] - mid)); return e.length ? Math.max(...e) / h : 1; };
    const far = (x) => Math.max(0, ...c.pts.filter((p) => Math.abs(p[1] - mid) > h * 0.42).map((p) => Math.abs(p[0] - x) / w));
    const l = spread(x0) < 0.2, r = spread(x1) < 0.2; if (l && r) { const a = far(x0), b = far(x1); return a < 0.55 && a < b ? -1 : b < 0.55 && b < a ? 1 : 0; } return l ? -1 : r ? 1 : 0; };
  // A tick: one line down a little and then up further, to the right.
  const isTick = (c, flip) => { if (c.lines.length !== 1 || c.others) return false; const p = c.lines[0], a = p[0], z = p[24]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 2) return false; const [l, r] = (a[0] < z[0]) ? [a, z] : [z, a], low = p.reduce((m, v) => (v[1] > m[1] ? v : m)), w = r[0] - l[0], at = (low[0] - l[0]) / w; return low[1] - l[1] > 1 && low[1] - r[1] > 1 && (flip ? at > 0.5 && at < 0.85 && l[1] < r[1] : at > 0.15 && at < 0.5 && r[1] < l[1]); };
  // An arrow drawn with two borders and a turn, or an arrow written as a letter.
  const CHARS = { '\\u2192': 1, '\\u2190': -1, '\\u279c': 1, '\\u2794': 1, '\\u25b6': 1, '\\u25b8': 1, '\\u25ba': 1, '\\u25c0': -1, '\\u25c2': -1, '\\u25c4': -1, '\\u27f6': 1, '\\u27f5': -1 };
  const corner = (el, ps) => { const s = getComputedStyle(el, ps || undefined); if (ps && (s.content === 'none' || s.content === 'normal' || s.display === 'none')) return null;
    if (ps) { const c = (s.content.match(/^["'](.)["']$/) || [])[1]; if (c && CHARS[c]) { const m = s.transform !== 'none' ? new DOMMatrixReadOnly(s.transform) : { a: 1 }; return [CHARS[c] * Math.sign(m.a || 1) * hand(el), 0]; } }
    if ((s.transform === 'none' || !s.transform) && (!s.rotate || s.rotate === 'none')) return null; const w = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat), on = w.map((v) => v > 0.5); if (on.filter(Boolean).length !== 2 || on[0] === on[2] || !ps && el.childNodes.length) return null;
    const wd = parseFloat(s.width), hg = parseFloat(s.height); if (!(wd > 1 && wd <= 24 && Math.abs(wd - hg) <= 2)) return null;
    let m = s.transform && s.transform !== 'none' ? new DOMMatrixReadOnly(s.transform) : new DOMMatrixReadOnly(); if (s.rotate && s.rotate !== 'none') m = new DOMMatrixReadOnly('rotate(' + s.rotate + ')').multiply(m);
    const x = on[1] ? 1 : -1, y = on[2] ? 1 : -1, v = [(m.a * x + m.c * y) * hand(el), m.b * x + m.d * y], n = Math.hypot(...v); return n ? [v[0] / n, v[1] / n] : null; };
  const signOf = (w) => (/clock|time|watch|history|schedule/i.test(w) ? 'clock' : /check|tick|done/i.test(w) ? 'tick' : /logo/i.test(w) ? 'logo' : 'media control');
  const pointer = () => { const got = new Map(); for (const e of icons) { const c = e.tagName.toLowerCase() === 'svg' ? cloud(e) : null; got.set(e, { c, side: c ? sideOf(c) : 0, hand: hand(e) * (c && c.lines.length ? 1 : 1), mask: S(e).mask, txt: isIconFont(e) ? e.textContent : null }); } return got; };
  const why = supports();
  if (!why) not.reversed = opts.rtl === false ? 'ds-config.json says the system does not support it' : 'the system does not say it supports it';
  else {
    const doc = document.documentElement, was = doc.getAttribute('dir'), sx = scrollX, sy = scrollY;
    const ltr = all.filter((e) => S(e).dir === 'ltr').length;
    if (ltr < all.length / 2) not.reversed = 'the page is right to left already';
    else {
      const before = pointer(), arrows = new Map(), chars = new Map();
      for (const e of all) for (const ps of [null, '::before', '::after']) { if (e.closest('svg')) continue; const v = corner(e, ps); if (v && Math.abs(v[0]) > 0.7) arrows.set(e, [...(arrows.get(e) || []), [ps, v]]); }
      for (const t of texts) { const c = t.was.trim(); if (CHARS[c]) chars.set(t, CHARS[c] * hand(t.el)); }
      const handWas = new Map(texts.map((t) => [t, hand(t.el)]));
      try {
        doc.setAttribute('dir', 'rtl'); styles.clear(); await settle();
        const now = measure(), flipped = (e) => S(e).dir === 'rtl';
        if (!all.some(flipped)) not.reversed = 'the page keeps a direction of its own';
        else {
          tried.push('reversed'); compare('reversed', now, base);
          const after = pointer();
          for (const e of icons) {
            const a = before.get(e), b = after.get(e), named = nameOf(e), n = around(e); if (!flipped(up(e) || e)) continue;
            const mirrored = a.hand !== b.hand, keep = KEEPS.test(named) || MEDIA.test(n), points = a.side !== 0 || (!a.c && POINTS.test(named) && /(?:left|right|next|prev|back|forward|start|end)/i.test(named));
            if (mirrored && (keep || (a.c && isTick(a.c, false) && isTick(b.c, true)))) { add('reversed', { kind: 'turned', part: e, culprit: e, name: signOf((named.match(KEEPS) || n.match(MEDIA) || ['tick'])[0]), css: declared(e, ['transform', 'scale']).concat(up(e) ? declared(up(e), ['transform', 'scale']) : []).slice(-2) }); continue; }
            if (points && !keep && !MEDIA.test(n) && (a.c && a.side ? b.side === a.side : !mirrored && a.mask === b.mask && a.txt === b.txt)) add('reversed', { kind: 'arrow', part: e, culprit: e });
          }
          for (const [e, was2] of arrows) if (flipped(e)) for (const [ps, v] of was2) { const w = corner(e, ps); if (w && !(Math.sign(w[0]) === -Math.sign(v[0]) && Math.abs(w[0]) > 0.7)) add('reversed', { kind: 'arrow', part: e, culprit: e, name: ps }); }
          for (const [t, d] of chars) if (flipped(t.el) && CHARS[t.n.data.trim()] * hand(t.el) === d) add('reversed', { kind: 'arrow', part: t, culprit: t.el });
          for (const t of texts) if (hand(t.el) < 0 && handWas.get(t) > 0) add('reversed', { kind: 'backwards', part: t, culprit: t.el });
          // An icon at the same distance from the same side, in a component as wide as it was, while what is beside it moved over.
          for (const e of icons) {
            const a = base.at.get(e), b = now.at.get(e); if (!a || !b || !flipped(e)) continue;
            if (!/^(?:svg|img|i)$/i.test(e.tagName) && !isIconFont(e) && !(S(e).mask && S(e).mask !== 'none')) continue;   // the tip of a popover sits where the popover was asked to
            let host = up(e); while (host && !isRoot.has(host)) host = up(host); if (!host) continue;
            const ha = base.rects.get(host) || null, hb = now.rects.get(host) || box(host); if (!ha || Math.abs(ha.width - hb.width) > 1) continue;
            const l0 = a.left - ha.left, r0 = ha.right - a.right, l1 = b.left - hb.left; if (Math.abs(l0 - r0) < 6 || Math.abs(l1 - l0) > 1.5) continue;
            if (S(up(e)).dir !== 'rtl') continue;
            // Something beside it has to have changed sides, or the whole part was never laid out by direction (a picture, a meter).
            const inHost = (p) => host.contains(p.el || p) || topOf.get(p.el || p) === host;
            const beside = texts.concat(controls.filter((c) => c.matches('input,textarea,select'))).filter((p) => p !== e && inHost(p) && base.at.get(p) && now.at.get(p) && Math.min(a.bottom, base.at.get(p).bottom) - Math.max(a.top, base.at.get(p).top) > 2);
            const field = host.matches('input,textarea,select') ? host : beside.find((p) => !p.n);
            const moved = beside.some((p) => p.n && Math.abs((now.at.get(p).left - hb.left) - (base.at.get(p).left - ha.left)) > 2);
            if (moved || field) { let pos = e; for (let n = e; n && n !== host; n = up(n)) if (/absolute|fixed/.test(S(n).pos)) { pos = n; break; } add('reversed', { kind: 'stayed', part: e, culprit: pos, css: declared(pos, ['left', 'right', 'margin-left', 'margin-right', 'float']).slice(-2) }); }
          }
        }
      } finally { if (was === null) doc.removeAttribute('dir'); else doc.setAttribute('dir', was); styles.clear(); scrollTo(sx, sy); }
      await settle();
    }
  }

  // A ring is looked at only on the few controls that came close to the edge of a box that hides what does not fit.
  const ringOf = (e) => { const was = document.activeElement; e.focus({ preventScroll: true }); const s = getComputedStyle(e); let w = 0; if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !clear(s.outlineColor)) w = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset || 0); const sh = s.boxShadow; e.blur(); const rest = getComputedStyle(e).boxShadow; if (sh !== rest && sh !== 'none') for (const one of sh.split(/,(?![^(]*\\))/)) { if (/inset/.test(one)) continue; const v = one.replace(/[a-z-]+\\([^)]*\\)/gi, '').match(/-?[\\d.]+px/g) || []; if (v.length >= 4) w = Math.max(w, parseFloat(v[3])); } if (was && was !== document.body && was.focus) was.focus({ preventScroll: true }); return w; };
  const rings = new Map();
  for (const t of tight.slice(0, 60)) { if (!rings.has(t.e)) rings.set(t.e, ringOf(t.e)); const w = rings.get(t.e); if (w < 1) continue; const cutNow = t.r.sides.some((v, i) => v < w - 0.75 && v > -w && t.was.sides[i] >= w - 0.75); if (cutNow) add(t.cond, { kind: 'ring', part: t.e, culprit: t.r.b }); }
  return { faults, tried, not, rtlBy: tried.includes('reversed') ? why : null, parts: { texts: texts.length, icons: icons.length, controls: controls.length } };
}`;

export const WORDS_JS = (roots = null, { rtl, names = [], settle = '' } = {}) => `(${PAGE.replace('$SETTLE$', () => settle)})(${JSON.stringify(roots ?? null)}, ${JSON.stringify({ rtl, names })})`;

// ── The words of a finding ─────────────────────────────────────────────────────────────────────────────────────────
// Put: what the rule of the system's own CSS says now, and the same said for both directions (rtl-check.mjs).
function mirrored(css = []) {
  for (const d of [...css].reverse()) {
    const hit = rtlFindings([{ file: 'x', text: `.x{${d.prop}:${d.value}}` }])[0];
    if (hit) return `in ${d.sel}, write ${/^(?:text-align|float):/.test(hit.use) ? hit.use : `${hit.use}: ${d.value}`} in place of ${d.prop}: ${d.value}`;
  }
  return null;
}
const rule = (css, re) => [...(css ?? [])].reverse().find((d) => re.test(d.prop) && !/^(?:auto|none|normal)$/.test(d.value));
function patchOf(f) {
  const tall = rule(f.css, /^(?:max-)?height$/), wide = [rule(f.css, /^width$/)].find((d) => d && /^[\d.]+(?:px|r?em|ch)$/.test(d.value)), line = rule(f.css, /^white-space$/);
  const on = (d) => `In ${d.sel}, `;
  // The rule that turns it, where it can be written: in a component's own styles a page's direction is asked of the component.
  const turns = `${f.shadow ? ':host(:dir(rtl))' : `[dir="rtl"]${f.owner && !f.owner.startsWith('[') ? ` ${f.owner}` : ''}`} ${f.path ?? f.part}`;
  switch (f.kind) {
    case 'cut':
      if (f.how === 'height') return tall ? `${on(tall)}write min-height: ${tall.value} in place of ${tall.prop}: ${tall.value}, so the box grows with its words` : `Let ${f.box} grow with its words: min-height in place of a fixed height, and a line-height with room for letters above and below the line (1.5)`;
      if (f.how === 'clamp') return `Show more lines in ${f.box}, or give the full words another way: a title, a tooltip, or a control that shows the rest`;
      if (f.how === 'line') return line && /nowrap/.test(line.value) ? `${on(line)}let the words wrap (white-space: normal), or give the full words in a title or a tooltip` : `Let the words in ${f.box} wrap (white-space: normal), or give the full words in a title or a tooltip`;
      return `Add overflow-wrap: anywhere to ${f.box}, so a long word breaks before it is cut`;
    case 'spill':
      if (f.how === 'height') return tall ? `${on(tall)}write min-height: ${tall.value} in place of ${tall.prop}: ${tall.value}, so the box grows with its words` : `Let ${f.box} grow with its words: min-height in place of a fixed height`;
      return wide ? `${on(wide)}write min-width: ${wide.value} in place of ${wide.prop}: ${wide.value}, or add overflow-wrap: anywhere so a long word breaks inside it` : `Add overflow-wrap: anywhere to ${f.box}, and min-width: 0 to the part of it that holds the words`;
    case 'overlap': return f.cond === 'reversed' ? `Place both parts with logical properties (padding-inline-start, inset-inline-end), so the room kept for one turns with the page` : `Let the words in ${f.box} wrap or shrink (min-width: 0), and keep the room the other part needs with a gap or a padding`;
    case 'ring': return `Keep room around ${f.part} for its focus ring: a padding as wide as the ring on ${f.box}, or overflow: visible`;
    case 'squeezed': return `Add flex-shrink: 0 to ${f.path ?? f.part}, so the words give way and the icon keeps its shape`;
    case 'iconout': return `Let the words beside ${f.path ?? f.part} wrap or shrink (min-width: 0), so the icon stays inside ${f.box}`;
    case 'arrow': return f.name || f.text ? `Turn it on a right-to-left page: in ${turns}${f.name ?? ''}, write scaleX(-1) before the transform it has, or write the other arrow` : `Turn it on a right-to-left page: ${turns} { transform: scaleX(-1) }, or draw the arrow for the other side`;
    case 'stayed': { const m = mirrored(f.css ?? []); return m ? `${m[0].toUpperCase()}${m.slice(1)}` : `Place ${f.box} with a logical property: inset-inline-start or inset-inline-end in place of left or right, or the order of a flex row`; }
    case 'turned': return `Leave ${f.part} out of what turns on a right-to-left page: a ${f.name || 'sign'} is read the same way in every language`;
    default: return `Turn the icon alone, never the box that holds the words: take transform: scaleX(-1) off what is around ${f.part}`;
  }
}
const SAYS = {
  cut: () => 'words cut off, with no way to read the rest', spill: (f) => `words running out of ${f.same ? 'its box' : f.box}`, overlap: (f) => `words on top of ${f.other}`, ring: (f) => `its focus ring cut off by ${f.box}`,
  squeezed: () => 'an icon pressed out of its shape', iconout: (f) => `an icon pushed out of ${f.box}`, arrow: () => 'an arrow that still points the old way',
  stayed: () => 'an icon left on its old side', turned: (f) => `a ${f.name || 'sign'} drawn mirrored, which no language does`, backwards: () => 'words drawn backwards',
};
const ORDER = ['own', 'longer', 'word', 'script', 'reversed'];
const listed = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
// One fault of one part is one finding, whichever examples and conditions show it: each names its component, what it was
// seen with and the variants, and one already there with the component's own words is said as that and no more.
// A part without the classes that only say which variant it is (card card--small is the card).
const plain = (d) => { const [tag, ...c] = String(d ?? '').split('.'), lead = c.find((x) => !c.some((o) => o !== x && x.startsWith(`${o}--`))); return [tag, lead, ...c.filter((x) => x !== lead && !/--/.test(x))].filter(Boolean).join('.'); };
export function wordFindings(faults = []) {
  const by = new Map();
  for (const f of faults) {
    const k = [f.owner, f.kind, plain(f.part), f.name, f.cond === 'reversed'].join('|');
    const g = by.get(k) ?? { f, conds: new Set(), variants: new Set(), n: new Set() };
    g.conds.add(f.cond); if (f.variant) g.variants.add(f.variant); g.n.add(`${f.variant}|${f.text}`);
    by.set(k, g);
  }
  const own = new Set([...by.values()].filter((g) => g.conds.has('own')).map((g) => [g.f.owner, g.f.kind, plain(g.f.part)].join('|')));
  return [...by.values()].filter((g) => g.conds.has('own') || !own.has([g.f.owner, g.f.kind, plain(g.f.part)].join('|'))).map(({ f, conds, variants, n }) => {
    const seen = conds.has('own') ? ['own'] : ORDER.filter((c) => conds.has(c)), v = [...variants];
    const wit = seen[0] === 'own' ? 'its own words' : listed(seen.map((c) => CONDITIONS[c]));
    const shown = v.length ? `, drawn as ${v[0]}${v.length > 1 ? ` and ${v.length - 1} more variant${v.length > 2 ? 's' : ''}` : ''}` : '';
    // The component is what comes after the last " in ": words that hold one of their own keep it with a space that does not break.
    const one = (x) => x.replace(/ in /g, '\u00a0in\u00a0');
    return { kind: f.cond === 'reversed' ? 'reversed' : 'longtext', desc: `${one(`${f.part}${f.text ? ` "${f.text}"` : ''} (${SAYS[f.kind](f)}, with ${wit}${shown})`)}${f.owner ? ` in ${f.owner}` : ''}`,
      fix: patchOf(f) + '.', fault: f.kind, conditions: seen.map((c) => (c === 'own' ? 'its own words' : CONDITIONS[c])), ...(v.length ? { variants: v.slice(0, 20) } : {}), places: n.size };
  });
}
