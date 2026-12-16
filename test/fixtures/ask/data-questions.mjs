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

  // The system is always named. A build whose data carries no title says the control center's own name for one, never
  // a blank: "No,  has no date picker." was what a team saw (the owner's, 15 December 2026).
  const named = new RegExp(`^(?!\\s)${esc(title)}|\\b${esc(title)}\\b`);
  out.push(['How many components do we have?', { lead: named }]);
  out.push(['Is there a date picker?', { lead: /date picker|Yes/ }]);   // said back the way it was asked, never "no date"
  out.push(['Is there a stepper?', { lead: /stepper|Yes/ }]);

  // The plainest questions a team asks, each answered from the data rather than by a section of the engine's docs.
  out.push(['What components do we have?', { lead: new RegExp(`${esc(title)} has \\d+ components?\\.`) }]);
  out.push(['List every component', { lead: new RegExp(`${esc(title)} has \\d+ components?\\.`) }]);
  out.push(['What components are unused?', { lead: /aren’t used by any product or other component|is used by/ }]);
  out.push(['Unused components', { lead: /aren’t used by any product or other component|is used by/ }]);
  out.push(['Dead components', { lead: /aren’t used by any product or other component|is used by/ }]);
  out.push(['What is our most used component?', { not: /^Build it the way/ }]);
  out.push(['Which components have the most props?', { lead: /takes the most props|No component here has props/ }]);
  out.push(['Which components are deprecated?', { lead: /deprecated/ }]);

  // A summary, an overview, what to tell a director: the status question in other words, and each was being refused.
  for (const q of ['What is in the system?', 'Give me a summary', 'Summarise the system for a director'])
    out.push([q, { not: /won’t guess/ }]);

  // A how-many question is answered with a number, never with "Yes.", and a count of one is said in the singular.
  out.push(['How many themes do we have?', { not: /^Yes/ }]);
  out.push(['How many spacing tokens are there?', { not: /\\d+ many / }]);
  out.push(['How many modes does the system have?', { not: /\\b1 sets\\b/ }]);

  // What the page holds about one component, asked of the data and never of its written guidance.
  const one = comps[0];
  if (one) for (const [q, e] of [
    [`How many variants does ${one.name} have?`, { not: /no written guidance/ }],
    [`What tokens does ${one.name} read?`, { not: /no written guidance/ }],
    [`How complex is ${one.name}?`, { not: /no written guidance/ }],
    [`Where is ${one.name} used?`, { not: /no written guidance/ }],
    [`What uses ${one.name}?`, { not: /no written guidance/ }],
    [`How many products use ${one.name}?`, { not: new RegExp(`products use ${esc(title)}`) }],
  ]) out.push([q, e]);
  return out;
}
