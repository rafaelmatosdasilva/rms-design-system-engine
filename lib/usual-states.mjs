// usual-states.mjs - a state a component's kind usually has and this one has nowhere, asked of the team.
//
// A page that names the states a component owes is held to them (owed-states.mjs). Where no page does, a button that
// starts a request and shows nothing while it waits passes every check, and each product then builds its own spinner.
// What is usual for a kind is read from two places: the states most components of that kind have in this system, and a
// short table for a kind with too few to compare. It is asked and never failed: only the team knows whether a state was
// left out on purpose. Their yes makes it their rule, and their no is kept, so it is not asked again.
//
//
// One component of the kind may need none (a transport button never waits): the team's no for it alone is kept beside the
// kind's own answer (oneKey), and it is left out of the kind from then on. A yes takes that no back.
//
//   usualStates(components, { side, answers }) → [{ id, kind, state, from: 'system' | 'usual', items }]
//     components: [{ name, has: (state) → bool }] · items: [{ component, value, fits }], one lacking it at least
//
// Pure. The same on both sides: has reads the props, values and rules of the code, or Figma's properties.
import { commonOf } from './common-set.mjs';

// What a person using each kind meets sooner or later: it cannot be used, it is working, it is wrong, it holds nothing.
const TABLE = {
  button: ['disabled', 'loading'],
  'text input': ['disabled', 'error'],
  select: ['disabled', 'error'],
  checkbox: ['disabled', 'error'],
  radio: ['disabled'],
  switch: ['disabled'],
  upload: ['loading', 'error'],
  table: ['loading', 'empty'],
};
// The states most of a kind may share, beside the table's: each one somebody can tell by looking.
const SHARED = ['disabled', 'loading', 'error'];
const kindOf = (name) => (/upload(?:er)?$/i.test(String(name).replace(/[^A-Za-z0-9]/g, '')) ? 'upload' : commonOf(name));
const MOST = 0.5, ENOUGH = 3;

export const stateRuleId = (side, kind, state) => `${side}-state-${kind}-${state}`.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

// Where the answer for one component is kept, beside the kind's own: construction["code-state-button-loading:Name"].
export const oneKey = (id, component) => `${id}:${component}`;
// A rule of these, which is also answered one component at a time.
export const perComponent = (r, u) => (r ? { ...r, perComponent: true, state: u.state } : r);

export function usualStates(components = [], { side = 'code', answers = {} } = {}) {
  const kinds = new Map();
  for (const c of components) { const k = kindOf(c.name); if (k && k in TABLE) (kinds.get(k) ?? kinds.set(k, []).get(k)).push(c); }
  const out = [];
  for (const [kind, list] of kinds) for (const state of new Set([...TABLE[kind], ...SHARED])) {
    const id = stateRuleId(side, kind, state);
    const items = list.filter((c) => answers?.[oneKey(id, c.name)] !== false).map((c) => ({ component: c.name, value: '', fits: !!c.has(state) }));
    const have = items.filter((i) => i.fits).length;
    if (have === items.length) continue;
    const shared = items.length >= ENOUGH && have / items.length > MOST;
    if (!shared && !TABLE[kind].includes(state)) continue;
    out.push({ id, kind, state, from: shared ? 'system' : 'usual', items });
  }
  return out;
}

const an = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const usualSays = (u) => `${capital(an(u.kind))} ${u.kind} has ${an(u.state)} ${u.state} state`;
export const usualDetail = (u) => (u.from === 'system'
  ? `Most of this system's components of this kind have it. Say no if the others leave it out on purpose.`
  : 'Products usually need one, and each builds its own when the system has none. Say no if it is left out on purpose.');
