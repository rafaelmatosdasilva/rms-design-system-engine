// data-questions.mjs - questions made from any system's own control center data, with what each answer must say.
//
// Every team gets these checks for its own system with nothing written by hand: the questions name its components and
// tokens, and the answers expected are worked out from the same data here, never from Ask. test/ask.test.mjs asks them
// of the harbor-ds fixture's real build and of the Fjord fixture (fjord.mjs).

const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();

export function dataQuestions(D) {
  const out = [];
  const title = D.title || 'Design system';
  // About twenty components, the same ones on every run: every one in a small system, a fixed sample in a large one.
  const comps = (D.components ?? []).filter((c) => /^[a-z][A-Za-z0-9]+$/.test(c.name));
  const step = Math.max(1, Math.floor(comps.length / 20));
  comps.filter((c, i) => i % step === 0).forEach((c) => {
    const n = c.name, props = c.api?.props ?? [];
    out.push([`What props does ${n} take?`, props.length ? { lead: new RegExp(`${esc(n)} takes ${props.length} props?`) } : { lead: new RegExp(esc(n)) }]);
    out.push([`Is ${n} ready?`, { lead: new RegExp(esc(n)) }]);
    if (words(n).includes(' ')) out.push([`Is the ${words(n)} ready?`, { lead: new RegExp(esc(n)) }]);
    out.push([`Where is ${n} in Figma?`, { lead: new RegExp(esc(n)) }]);
  });
  // Token counts, by type and by group
  const vars = D.allVars ?? [], count = (f) => vars.filter(f).length;
  const types = new Set(vars.map((v) => v.type));
  for (const t of ['colour', 'spacing', 'radius', 'shadow', 'border'].filter((x) => types.has(x)))
    out.push([`How many ${t} tokens are there?`, { lead: new RegExp(`\\b${count((v) => v.type === t)} ${t} tokens`) }]);
  const segs = {}; for (const v of vars) { const s = String(v.figma).split('/')[0]; segs[s] = (segs[s] ?? 0) + 1; }
  for (const s of Object.keys(segs).filter((x) => /^(primitives|semantic|base)$/.test(x))) out.push([`How many ${s} tokens?`, { lead: new RegExp(`\\b${segs[s]} `) }]);
  out.push([`How many tokens does ${title} have?`, { lead: new RegExp(`\\b${vars.length}\\b`) }]);
  out.push(['How many components do we have?', { lead: new RegExp(`\\b${(D.components ?? []).length} components`) }]);
  if ((D.icons ?? []).length) out.push(['How many icons?', { lead: new RegExp(`\\b${D.icons.length} icons`) }]);
  for (const m of D.modes ?? []) if (/theme|breakpoint/i.test(m.label)) out.push([`How many ${m.label.toLowerCase()}s?`, { lead: new RegExp(`\\b${m.values.length} `) }]);
  // Tokens by their own name, a fixed sample
  const every = Math.max(1, Math.floor(vars.length / 10));
  vars.filter((v, i) => i % every === 0).forEach((v) => out.push([`What is ${v.figma}?`, { has: new RegExp(esc(v.var || v.figma)) }]));
  return out;
}
