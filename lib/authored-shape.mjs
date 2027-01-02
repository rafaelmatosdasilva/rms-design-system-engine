// authored-shape.mjs - the team's own contract file (contract.authored.json) held to one closed shape.
//
// The engine reads a dozen kinds of decision from the file a team writes by hand: what a component is for and when
// not to use it, what to use instead, where it may go, the options it never takes together, how a Figma property
// binds to the code. A key written with a slip in it ("useInsted") is a key nobody reads, so the rule it carried is
// off while everyone believes it holds, and a name that points at nothing (a component in useInstead the system does
// not have) is followed by nobody. So the whole file is held to one schema, closed at every level the engine reads:
//
//   AUTHORED_SCHEMA                     the file's shape, as JSON Schema (draft 2020-12), every object closed
//   authoredShape(doc, known)           → [{ kind, at, says, near? }] every problem in the file at once, each at the
//                                         path of its key, never the first one alone
//     kind  'authored-unknown-key'      a key the file has no place for, with the known key it was most likely meant
//                                         to be
//           'authored-shape'            a value of the wrong kind (a list where a word goes)
//           'authored-unknown-name'     a name the file points at that the system does not have: a component (an
//                                         entry's own name, useInstead, neverCombineWith, onlyInside, useFor's
//                                         instead), a Figma property or option of that component (bindings,
//                                         neverTogether, propDescriptions, holds, declinedPairs), a purpose
//                                         (useFor) or a behaviour (behaviourExceptions)
//     known { components: [name], figmaProps: { [component]: { [property]: [options] } }, purposes: [word],
//             behaviours: [id] }: a list left out is not checked, so a run that does not know the names never
//             guesses them
//   authoredLine(finding)               → the finding in one line, its place first
//
// A name is matched as the engine matches it where it reads the file: letters and digits, any case. The status
// fields keep their own check (decision-status.mjs), and supersededBy's target is checked with the decisions
// (statusFindings), so neither is said twice here.
//
// Pure: no file is read or written here, but what it finds is counted (check-fires.mjs).
import { validate, nearestName } from './json-schema.mjs';
import { noteFired } from './check-fires.mjs';

const str = { type: 'string' };
const strs = { type: 'array', items: str };
const strOrStrs = { type: ['string', 'array'], items: str };
const closed = (properties, more = {}) => ({ type: 'object', additionalProperties: false, properties, ...more });
const mapOf = (value) => ({ type: 'object', additionalProperties: value });

const binding = closed({
  attribute: { type: ['string', 'boolean'], description: 'The code prop the Figma property is, by its name (true: the same name).' },
  slot: { type: ['string', 'boolean'], description: 'The code slot the Figma property fills (true: the default slot, React\'s children).' },
  negated: { type: 'boolean', description: 'The code prop says the opposite of the Figma property (disabled for enabled).' },
});

const optionValues = { type: 'object', additionalProperties: { type: ['string', 'boolean', 'number'] } };
const pairProps = { type: 'object', minProperties: 2, additionalProperties: { type: ['string', 'boolean', 'number'] } };
// What one part of a retired component is in its replacement: its name there, null for nothing, "?" while nobody has said.
const equivalent = closed({
  to: { type: ['string', 'null'] },
  values: { type: 'object', description: 'What each value becomes: a value of the same option, null for nothing, or the options to write instead.', additionalProperties: { type: ['string', 'boolean', 'number', 'null', 'object'] } },
  leftOut: { type: ['string', 'boolean', 'number', 'null'], description: 'What to write where a use leaves the option out. null: nothing.' },
  drop: { type: 'boolean', description: 'Nothing replaces it and a use may lose it.' },
  instead: { type: 'string', description: 'How to do without it.' },
}, { type: ['string', 'null', 'object'] });
// Written either way: the pair itself, or the pair under props with why beside it.
const neverTogetherItem = { type: 'object', if: { required: ['props'] }, then: closed({ props: pairProps, why: str }), else: pairProps };

// Where a guard holds and the cases it leaves out (holds-where.mjs), each place as it was read from the person's words.
const place = closed({ kind: { enum: ['everywhere', 'component', 'inside', 'width', 'theme', 'file', 'screen', 'product', 'words'] }, said: str, component: str, name: str, path: str, min: { type: 'number' }, max: { type: 'number' } }, { required: ['kind', 'said'] });
const guard = closed({
  kind: { enum: ['props', 'value', 'requires', 'max', 'pairing', 'import', 'placement'] }, parent: str, child: str, from: str, to: str,
  holds: closed({ in: { type: 'array', items: place }, except: { type: 'array', items: place }, wide: { type: 'boolean' } }), retired: str, component: str, props: { type: 'object' }, value: {}, use: {},
  prop: str, slot: { type: ['string', 'boolean'] }, max: { type: 'number' }, page: str, lesson: str, say: str, key: str, rule: str,
  // How two components sit together (side-by-side.mjs).
  place: { enum: ['last', 'first', 'before', 'between', 'apart'] }, other: str, otherProps: { type: 'object' }, between: str, inside: str, oneWay: { type: 'boolean' }, readFrom: str,
}, { required: ['kind'] });

export const AUTHORED_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://rms-design-system-engine/contract.authored.schema.json',
  title: 'contract.authored.json',
  description: 'The decisions a team writes by hand beside the contracts the engine builds. Every object is closed: a key it does not list is a slip, and is said with the key it was most likely meant to be.',
  ...closed({
    _note: str,
    $note: str,
    $comment: str,
    $schema: str,
    construction: { type: 'object', description: 'The team\'s answer to each question of the construction grammar (contracts/construction.json).', additionalProperties: { enum: [true, false, 'own', 'shared'] } },
    guards: { type: 'array', description: 'Checks the team turned on (a lesson or a written rule), each held on every edit.', items: guard },
    components: mapOf(closed({
      bindings: mapOf(binding),
      declinedPairs: mapOf(str),
      propDescriptions: mapOf(str),
      holds: mapOf({ type: 'string', pattern: '^\\s*([Ww]ords|[Aa]nything|[Oo]ne of.*|([Aa] |[Oo]ne )?[Cc]omponent)\\s*$', description: 'Which side is right on what the property holds: words, anything, one of (a set of values) or a component.' }),
      description: str,
      version: str,
      notes: str,
      semantics: closed({ element: { type: ['string', 'null'] }, role: str, aria: { type: 'object' } }),
      status: closed({ state: str, supersededBy: str, since: str, rationale: str }, { type: ['string', 'object'] }),
      supersededBy: str, since: str, rationale: str,
      whenNotToUse: str,
      useInstead: strOrStrs,
      neverCombineWith: strs,
      onlyInside: strs,
      neverTogether: { type: 'array', items: neverTogetherItem },
      replacements: { type: 'array', description: 'What to write in place of options a release took away, each combination with its answer.', items: closed({ from: { ...optionValues, minProperties: 1 }, to: optionValues, why: str }, { required: ['from', 'to'] }) },
      equivalents: closed({ options: mapOf(equivalent), slots: mapOf(equivalent), events: mapOf(equivalent), states: mapOf(equivalent), needs: optionValues },
        { description: 'For a component being retired: what each of its options, slots, events and states is in the one that replaces it, as the team says it (replacement-gaps.mjs).' }),
      useFor: { type: 'array', items: closed({ purpose: str, on: str, instead: strs }, { type: ['string', 'object'], required: ['purpose'] }) },
      behaviourExceptions: mapOf(str),
      freeInputs: mapOf(str),
      guidance: closed({ whenToUse: strOrStrs, whenNotToUse: strOrStrs, mistakes: strOrStrs, limitations: strOrStrs, doDont: strOrStrs, examples: strOrStrs }),
      examples: { type: 'array', items: closed({ kind: { enum: ['do', 'dont', 'don\'t'] }, nodeId: str, caption: str }, { required: ['nodeId'] }) },
      links: { type: 'array', items: closed({ label: str, url: str }, { required: ['url'] }) },
    }, { description: 'One component\'s decisions, under its name.' })),
  }),
};

const fold = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (p) => String(p).replace(/#[^#]*$/, '');
// A JSON pointer as a person reads it: components.Chip.bindings.size, a list's item as [2].
const pathOf = (at) => String(at || '').split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'))
  .reduce((s, k) => (/^\d+$/.test(k) ? `${s}[${k}]` : s ? `${s}.${k}` : k), '') || '(the file)';

export function authoredLine(f) {
  return `${f.at}: ${f.says}`;
}

export function authoredShape(doc, known = {}) {
  const out = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return noteFired('authored-shape.mjs', [{ kind: 'authored-shape', at: '(the file)', says: 'must be an object with its decisions under components' }]);
  const { errors } = validate(AUTHORED_SCHEMA, doc);
  // The schema has no either-or shapes (a value that may be a word or a list is typed as both), so each fault is said
  // once, at its own key.
  for (const e of errors) {
    if (e.key !== undefined) {
      const at = pathOf(e.at);
      out.push({ kind: 'authored-unknown-key', at, says: `unknown key "${e.key}"${e.near ? ` (did you mean "${e.near}"?)` : ''}, read as nothing`, ...(e.near ? { near: e.near } : {}) });
    } else out.push({ kind: 'authored-shape', at: pathOf(e.at), says: e.message });
  }
  // A binding says which code name or slot the property is: one with neither binds nothing.
  for (const [name, e] of Object.entries(doc.components && typeof doc.components === 'object' ? doc.components : {}))
    for (const [prop, b] of Object.entries(e?.bindings && typeof e.bindings === 'object' && !Array.isArray(e.bindings) ? e.bindings : {}))
      if (b && typeof b === 'object' && !Array.isArray(b) && !('attribute' in b) && !('slot' in b))
        out.push({ kind: 'authored-shape', at: `components.${name}.bindings.${prop}`, says: 'needs "attribute" (the code prop) or "slot" (the code slot), else it binds nothing' });
  out.push(...unknownNames(doc, known));
  return noteFired('authored-shape.mjs', out);
}

function unknownNames(doc, known) {
  const out = [];
  const comps = known.components?.length ? known.components : null;
  const has = (list, n) => list.some((x) => fold(x) === fold(n));
  const say = (at, what, name, list) => {
    const near = nearestName(name, list);
    out.push({ kind: 'authored-unknown-name', at, says: `${what} "${name}" is not one the system has${near ? ` (did you mean "${near}"?)` : ''}, so nothing follows it`, ...(near ? { near } : {}) });
  };
  // A rule on how two components sit together holds nothing where one of them is not in the system.
  if (comps) (Array.isArray(doc.guards) ? doc.guards : []).forEach((g, i) => { if (g?.kind === 'placement' && !g.retired) for (const k of ['component', 'other', 'between', 'inside']) if (typeof g[k] === 'string' && !has(comps, g[k])) say(`guards[${i}].${k}`, 'the component', g[k], comps); });
  const entries = doc.components && typeof doc.components === 'object' && !Array.isArray(doc.components) ? Object.entries(doc.components) : [];
  for (const [name, e] of entries) {
    const at = `components.${name}`;
    if (comps && !has(comps, name)) say(at, 'the component', name, comps);
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    if (comps) {
      const listOf = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
      listOf(e.useInstead).forEach((n) => { if (!has(comps, n)) say(`${at}.useInstead`, 'the component', n, comps); });
      for (const k of ['neverCombineWith', 'onlyInside']) listOf(e[k]).forEach((n) => { if (!has(comps, n)) say(`${at}.${k}`, 'the component', n, comps); });
      (Array.isArray(e.useFor) ? e.useFor : []).forEach((r, i) => listOf(r?.instead).forEach((n) => { if (!has(comps, n)) say(`${at}.useFor[${i}].instead`, 'the component', n, comps); }));
    }
    if (known.purposes?.length) (Array.isArray(e.useFor) ? e.useFor : []).forEach((r, i) => {
      const p = typeof r === 'string' ? r : r?.purpose;
      if (typeof p === 'string' && !known.purposes.some((w) => fold(w).replace(/s$/, '') === fold(p).replace(/^an?(?=[a-z])/, '').replace(/s$/, ''))) say(`${at}.useFor[${i}].purpose`, 'the purpose', p, known.purposes);
    });
    if (known.behaviours?.length && e.behaviourExceptions && typeof e.behaviourExceptions === 'object')
      for (const id of Object.keys(e.behaviourExceptions)) if (!has(known.behaviours, id)) say(`${at}.behaviourExceptions`, 'the behaviour', id, known.behaviours);
    // Its Figma properties and their options, where the run read them.
    const fp = known.figmaProps?.[name] ?? Object.entries(known.figmaProps ?? {}).find(([k]) => fold(k) === fold(name))?.[1];
    if (!fp || !Object.keys(fp).length) continue;
    const props = Object.keys(fp).map(clean);
    const propOf = (p) => Object.keys(fp).find((k) => fold(clean(k)) === fold(clean(p)));
    for (const k of ['bindings', 'propDescriptions', 'holds', 'declinedPairs'])
      if (e[k] && typeof e[k] === 'object' && !Array.isArray(e[k])) for (const p of Object.keys(e[k])) if (!propOf(p)) say(`${at}.${k}`, 'the Figma property', p, props);
    (Array.isArray(e.neverTogether) ? e.neverTogether : []).forEach((x, i) => {
      const pair = x && typeof x.props === 'object' ? x.props : x;
      if (!pair || typeof pair !== 'object') return;
      for (const [p, v] of Object.entries(pair)) {
        const real = propOf(p);
        if (!real) { say(`${at}.neverTogether[${i}]`, 'the Figma property', p, props); continue; }
        const opts = (fp[real] ?? []).map(String);
        if (opts.length && !opts.some((o) => fold(o) === fold(v))) say(`${at}.neverTogether[${i}].${clean(real)}`, 'the option', String(v), opts);
      }
    });
  }
  return out;
}
