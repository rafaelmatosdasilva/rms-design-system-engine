// holds-where.mjs - the place a kept correction holds in, and the nearest cases where it must not.
//
// A correction said once is about the case in front of the person who said it. Kept with no place, it becomes a rule
// for everywhere, and the next correction that asks the opposite somewhere else reads as a contradiction. So a lesson
// says where it holds (a component, a screen, a folder, a product, a width, a theme) and names the nearest case where
// it must not. Each place given is a condition, and all of them together are the place. A place the engine knows no
// way to see is kept as the words it was given in: it is said beside the rule, and never guessed at.
//
//   placeOf(text, components)          → { kind, said, … } one place: everywhere · component · inside · width · theme ·
//                                        file · screen · product · words
//   holdsFrom({ where, except }, comps) → { in: [place], except: [place] }
//   isWide(holds)                      → true when it holds everywhere (or says nothing: a lesson kept before places were)
//   overlap(a, b)                      → whether two places have a spot in common, so two rules can meet there
//   appliesAt(holds, at)               → { yes, unsure: [said] }: at = { file, product, text, line, insideOf }
//   holdsSaid(holds)                   → "in Chip, below 600px, but not on the receipt screen"
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().replace(/[.]$/, '');
const EVERYWHERE = /^(?:every\s?where|every (?:agent|screen|page|component|product)|all(?: of (?:it|them))?|always|the whole system)$/i;

export function placeOf(text, components = []) {
  const whole = flat(text);
  if (!whole) return null;
  if (EVERYWHERE.test(whole)) return { kind: 'everywhere', said: 'everywhere' };
  const bare = whole.replace(/^(?:only\s+)?(?:in|on|at|for|within|when)\s+(?:the\s+)?/i, '').replace(/^the\s+/i, '');
  let m;
  if ((m = /\b(below|under|narrower than|up to|at most|above|over|wider than|from|at least)\s+(\d+(?:\.\d+)?)\s*px\b/i.exec(whole))) {
    return /^(below|under|narrower than|up to|at most)$/i.test(m[1]) ? { kind: 'width', max: Number(m[2]), said: whole } : { kind: 'width', min: Number(m[2]), said: whole };
  }
  if ((m = /^(?:theme|mode)\s+([\w-]+)$/i.exec(bare) ?? /^([\w-]+(?: contrast)?)\s+(?:theme|mode)$/i.exec(bare))) return { kind: 'theme', name: m[1].toLowerCase(), said: whole };
  if ((m = /^inside\s+(?:an?\s+|the\s+)?(.+)$/i.exec(whole))) {
    const c = components.find((n) => norm(n) === norm(m[1]));
    if (c) return { kind: 'inside', component: c, said: whole };
  }
  if (!/\s/.test(bare) && (/\//.test(bare) || /\.[a-z]{2,6}$/i.test(bare))) return { kind: 'file', path: bare.replace(/^\.?\//, '').replace(/\/?\*+.*$/, '').replace(/\/$/, ''), said: whole };
  const c = components.find((n) => norm(n) === norm(bare));
  if (c) return { kind: 'component', component: c, said: c };
  if ((m = /^(?:screen|page)\s+(.+)$/i.exec(bare) ?? /^(.+?)\s+(?:screen|page|view)s?$/i.exec(bare))) return { kind: 'screen', name: m[1], said: whole };
  if ((m = /^(?:product|app|plugin)\s+(.+)$/i.exec(bare) ?? /^(.+?)\s+(?:product|app|plugin)$/i.exec(bare))) return { kind: 'product', name: m[1], said: whole };
  return { kind: 'words', said: whole };
}

export function holdsFrom({ where = [], except = [] } = {}, components = []) {
  const read = (l) => [l].flat().map((t) => placeOf(t, components)).filter(Boolean);
  return { in: read(where).filter((p) => p.kind !== 'everywhere'), except: read(except) };
}
export const isWide = (h) => !h?.in?.length;

export const placeKey = (p) => `${p.kind}:${p.kind === 'width' ? `${p.min ?? ''}-${p.max ?? ''}` : norm(p.name ?? p.path ?? p.component ?? p.said)}`;
const sameOne = (a, b) => placeKey(a) === placeKey(b);
// Whether two places of one kind have nothing in common.
function apart(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'width') return (a.max != null && b.min != null && b.min >= a.max) || (b.max != null && a.min != null && a.min >= b.max);
  if (a.kind === 'file') return !(a.path === b.path || a.path.startsWith(`${b.path}/`) || b.path.startsWith(`${a.path}/`));
  return !sameOne(a, b);
}
// Two rules meet unless a place of one is apart from the other's, or sits in a case the other leaves out.
export function overlap(a, b) {
  const x = a?.in ?? [], y = b?.in ?? [];
  if (x.some((p) => y.some((q) => apart(p, q)))) return false;
  const left = (places, except) => places.some((p) => (except ?? []).some((e) => sameOne(p, e) || (p.kind === 'file' && e.kind === 'file' && p.path.startsWith(`${e.path}/`))));
  return !left(x, b?.except) && !left(y, a?.except);
}

// The at-rules and selectors a line of CSS sits in, outermost first. Comments and strings hold no braces that count.
export function blocksAt(text, line) {
  const upTo = String(text ?? '').split('\n').slice(0, line).join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ');
  const stack = [];
  let head = '';
  for (const c of upTo) {
    if (c === '{') { stack.push(head.trim()); head = ''; } else if (c === '}') { stack.pop(); head = ''; } else if (c === ';' || c === '>') head = ''; else head += c;
  }
  return [...stack, head.trim()].filter(Boolean);
}
const THEME = /\[data-(?:theme|mode|color-scheme)\s*=\s*["']?([\w-]+)|prefers-color-scheme:\s*(\w+)|\.(dark|light)\b|:host\(\.?([\w-]+)\)/gi;
const segments = (file) => String(file ?? '').split(/[\\/]/).filter(Boolean).map((s) => norm(s.replace(/\.[\w.]+$/, '')));

// true: the spot is in the place. false: it is not. null: the engine cannot see it from here.
function sees(p, at) {
  if (p.kind === 'everywhere') return true;
  if (p.kind === 'file') { const f = String(at.file ?? '').replace(/\\/g, '/').replace(/^\.?\//, ''); return f ? f === p.path || f.startsWith(`${p.path}/`) || f.includes(`/${p.path}/`) || f.endsWith(`/${p.path}`) : null; }
  if (p.kind === 'screen') { if (!at.file) return null; const n = norm(p.name); return segments(at.file).some((s) => s === n || s.replace(/(screen|page|view)$/, '') === n); }
  if (p.kind === 'product') { if (at.product) return norm(at.product) === norm(p.name); return at.file ? segments(at.file).includes(norm(p.name)) || null : null; }
  if (p.kind === 'component') return at.component ? norm(at.component) === norm(p.component) : null;
  if (p.kind === 'inside') return at.insideOf ? at.insideOf(p.component) : null;
  if (p.kind === 'width' || p.kind === 'theme') {
    if (!at.css) return null;
    const blocks = blocksAt(at.text, at.line);
    if (p.kind === 'theme') { const named = blocks.flatMap((b) => [...b.matchAll(THEME)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]).toLowerCase())); return named.length ? named.includes(p.name) : null; }
    for (const b of blocks) for (const m of b.matchAll(/(min|max)-width:\s*(\d+(?:\.\d+)?)px/g)) {
      const there = m[1] === 'min' ? { kind: 'width', min: Number(m[2]) } : { kind: 'width', max: Number(m[2]) };
      if (apart(there, p)) return false;
      if ((p.max != null && there.max != null && there.max <= p.max) || (p.min != null && there.min != null && there.min >= p.min)) return true;
    }
    return null;
  }
  return null;
}
export function appliesAt(holds, at = {}) {
  if (!holds) return { yes: true, unsure: [] };
  const seen = (holds.in ?? []).map((p) => [p, sees(p, at)]);
  if (seen.some(([, s]) => s === false)) return { yes: false, unsure: [] };
  const left = (holds.except ?? []).map((p) => [p, sees(p, at)]);
  if (left.some(([, s]) => s === true)) return { yes: false, unsure: [] };
  return { yes: true, unsure: [...seen.filter(([, s]) => s === null).map(([p]) => `it holds ${inWords(p)}`), ...left.filter(([, s]) => s === null).map(([p]) => `it does not hold ${inWords(p)}`)] };
}

// A place as it reads after a rule. "Chip" is "in Chip", and what already opens on a word of place stays.
const inWords = (p) => (/^(?:in|on|at|for|within|when|inside|below|above|under|over|from|up to|at least|at most|narrower|wider|only|everywhere)\b/i.test(p.said) ? p.said : /\b(?:screen|page|view)s?$/i.test(p.said) ? `on ${/^the\b/i.test(p.said) ? '' : 'the '}${p.said}` : `in ${p.said}`);
export function holdsSaid(h) {
  if (!h) return '';
  const where = isWide(h) ? 'everywhere' : h.in.map(inWords).join(', ');
  return `${where}${h.except?.length ? `, but not ${h.except.map(inWords).join(' or ')}` : ''}`;
}
