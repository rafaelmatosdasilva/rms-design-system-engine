// library-rules.mjs - three readings of a Figma library the construction rules did not make: whether an agent can tell
// from a property's name which layer it drives, whether two components do the same job, and, where a team declared its
// token tiers, which token points across them.
//
//   libraryRules({ skeleton, props, tokens, tiers, values }, { familyOf, shapeOf }) → [{ id, area, says, items }]
//     skeleton, props: the Figma capture's (figma-skeleton, figma-component-props snapshots)
//     values: component-values.snapshot.json (each component's hygiene: how many of its values are raw)
//     tokens: the vars snapshot's figmaTokens; tiers: ds-config.json "tiers" (tier-check.mjs), when the team declared them
//     familyOf, shapeOf: the construction grammar's
//
//   property-names-say-layer  a boolean, text or swap property's name says which layer it drives (showIcon, the Icon layer):
//                             the properties panel is all an agent sees of a component
//   no-twins                  no two components are built the same and take the same properties: a pair worth a
//                             person's eye, never one the engine merges
//   declared-tiers            a token points only where its declared tier may (tier-check.mjs, the team's own model)
//   nested-exposed            a nested component with properties of its own shows them in the parent's panel
//   variant-more-than-one     a variant property offers a choice: two options or more, never one
//   variant-option-draws-alike  no option of a variant property draws exactly as another of it does: every variant
//                             that differs from another on that property alone has its own tree, binds or looks.
//                             Judged only where the capture holds all a variant draws with (variantsTold), never a guess
//
// Pure: nothing is read or written here.
import { checkTiers } from './tier-check.mjs';
import { axesOfName } from './option-parts.mjs';

const clean = (k) => String(k).replace(/#[^#]*$/, '');
const words = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
// Words a property's name carries for what it does rather than what it drives: show, has, is. Content, text, label and
// icon stay: they are as often the layer's own name (showBody drives Body).
const VERB = new Set(['show', 'has', 'is', 'with', 'visible', 'display', 'enable', 'enabled', 'swap', 'instance']);
const KIND = { COLOR: 'color', FLOAT: 'sizing', STRING: 'string', BOOLEAN: 'boolean' };

export function libraryRules({ skeleton = {}, props = {}, tokens = null, tiers = null, values = {} } = {}, { familyOf, shapeOf }) {
  const rules = [];
  const names = Object.keys(skeleton).filter((n) => !n.startsWith('_') && skeleton[n]?.trees?.length).sort();
  const layersOf = (t, out = []) => { for (const c of t?.c ?? []) { out.push(c); if (c.t !== 'INSTANCE') layersOf(c, out); } return out; };

  // A property's name says which layer it drives: a word of it, besides show or has, is a word of the layer's name.
  const nameItems = names.map((n) => {
    const wired = new Map();
    // A nested component still named after its component (buttonTertiary) has no name of its own to match: the layer
    // naming rule asks for one, so it is no case here.
    for (const t of skeleton[n].trees) for (const l of layersOf(t)) { if (l.t === 'INSTANCE' && l.of?.name && l.n === l.of.name) continue; for (const p of Object.values(l.wired ?? {})) if (!wired.has(p)) wired.set(p, l.n); }
    const own = Object.entries(props[n]?.properties ?? {}).filter(([, d]) => ['BOOLEAN', 'TEXT', 'INSTANCE_SWAP'].includes(d?.type)).map(([k]) => clean(k)).filter((k) => wired.has(k));
    if (!own.length) return null;
    const off = own.filter((k) => {
      const layer = new Set(words(wired.get(k))), said = words(k).filter((w) => !VERB.has(w));
      return !said.some((w) => layer.has(w) || [...layer].some((x) => x.startsWith(w) || w.startsWith(x)));
    }).map((k) => `${k} drives ${wired.get(k)}`);
    return { component: n, value: off.join(' · '), fits: !off.length };
  }).filter(Boolean);
  if (nameItems.length) rules.push({ id: 'property-names-say-layer', area: 'naming', says: 'A property\'s name says which layer it drives (showIcon drives Icon)', items: nameItems });

  // Two components that do the same job: built in one shape and given the same properties, at least two of them.
  const resting = (n) => skeleton[n].trees[(skeleton[n].variants ?? [])[0]?.[1] ?? 0];
  const sig = (n) => {
    const p = Object.entries(props[n]?.properties ?? {}).map(([k, d]) => `${clean(k).toLowerCase()}:${d?.type}${d?.type === 'VARIANT' ? `=${(d.variantOptions ?? []).map(String).sort().join('|')}` : ''}`).sort();
    return p.length >= 2 ? `${shapeOf(resting(n), { generic: true })} | ${p.join(', ')}` : null;
  };
  const bySig = new Map();
  for (const n of names) { const s = sig(n); if (s) { if (!bySig.has(s)) bySig.set(s, []); bySig.get(s).push(n); } }
  const twinItems = names.filter((n) => sig(n)).map((n) => {
    const others = bySig.get(sig(n)).filter((x) => x !== n);
    return { component: n, value: others.length ? `built and given like ${others.join(', ')}` : '', fits: !others.length };
  });
  if (twinItems.length) rules.push({ id: 'no-twins', area: 'architecture', says: 'No two components are built the same and take the same properties', items: twinItems });

  // The team's declared tiers, read where the control center can see them: each token that points somewhere, and where
  // its tier says it may not.
  if (Array.isArray(tiers) && tiers.length && tokens?.tokens?.length) {
    const list = tokens.tokens.filter((t) => t?.name);
    const aliases = new Map(list.map((t) => [t.name, [...new Set(Object.values(t.aliases ?? {}))]]));
    const kinds = new Map(list.map((t) => [t.name, KIND[t.kind] ?? null]));
    const { violations } = checkTiers(list.map((t) => t.name), (t) => aliases.get(t) ?? [], tiers, (t) => kinds.get(t));
    const byToken = new Map();
    for (const v of violations) { if (!byToken.has(v.token)) byToken.set(v.token, []); byToken.get(v.token).push(v.reason); }
    const items = list.filter((t) => (aliases.get(t.name) ?? []).length || byToken.has(t.name)).map((t) => ({ where: t.name, value: (byToken.get(t.name) ?? []).join(' · '), fits: !byToken.has(t.name) }));
    if (items.length) rules.push({ id: 'declared-tiers', area: 'tokens', says: 'A token points only where its declared tier may (ds-config.json tiers)', items });
  }
  // A nested component's own properties shown in the parent's properties panel (exposed), as most of the library's
  // nested components with properties are: the panel is all an agent sees, and a property it cannot reach it cannot set.
  // Read only from a capture that says so (exposed on an instance), never from one taken before.
  const nested = (n) => skeleton[n].trees.flatMap((t) => layersOf(t)).filter((l) => l.t === 'INSTANCE' && l.with && Object.keys(l.with).length);
  if (names.some((n) => nested(n).some((l) => l.exposed))) rules.push({ id: 'nested-exposed', area: 'wiring', says: 'A nested component with properties of its own shows them in the parent\'s properties panel',
    items: names.map((n) => { const l = nested(n); if (!l.length) return null; const hidden = [...new Set(l.filter((x) => !x.exposed).map((x) => x.n))]; return { component: n, value: hidden.length ? `${hidden.join(', ')} keep${hidden.length === 1 ? 's' : ''} its properties out of the panel` : '', fits: !hidden.length }; }).filter(Boolean) });

  // A variant property offers a choice. One with a single option asks every person who places the component a question
  // with one answer, and an agent sets it as if it meant something.
  const axesOf = (n) => Object.entries(props[n]?.properties ?? {}).filter(([, d]) => d?.type === 'VARIANT' && Array.isArray(d.variantOptions) && d.variantOptions.length).map(([k, d]) => [clean(k), d.variantOptions.map(String)]);
  const withAxes = Object.keys(props ?? {}).filter((n) => !n.startsWith('_') && axesOf(n).length).sort();
  const oneItems = withAxes.map((n) => {
    const one = axesOf(n).filter(([, o]) => o.length === 1);
    return { component: n, value: one.map(([a, o]) => `${a} has one option, ${o[0]}`).join(' · '), fits: !one.length, ...(one.length ? { prop: one[0][0] } : {}) };
  });
  if (oneItems.length) rules.push({ id: 'variant-more-than-one', area: 'architecture', says: 'A variant property has two options or more', items: oneItems });

  // No option of a variant property draws as another does. Two variants that differ on one property alone draw alike
  // when they share one tree (every layer, its layout, styles, nesting, turn and what it shows) and bind and look the
  // same on every layer. Judged only where that is all they draw with (variantsTold), and only when every pair of
  // variants the two options make is alike: an option alike at rest and different when disabled changes something.
  if (keepsTurns(skeleton)) {
    const alikeItems = withAxes.filter((n) => variantsTold(skeleton[n], values?.[n])).map((n) => {
      const sk = skeleton[n];
      const vs = sk.variants.map(([vn, i]) => ({ vn, i, on: Object.fromEntries(Object.entries(axesOfName(vn)).map(([k, v]) => [low(k), low(v)])) }));
      const same = (a, b) => a.i === b.i && eq(sk.binds?.[a.vn], sk.binds?.[b.vn]) && eq(sk.looks?.[a.vn], sk.looks?.[b.vn]);
      const said = [];
      for (const [axis, options] of axesOf(n).filter(([, o]) => o.length > 1)) {
        const at = low(axis), def = low(props[n].properties[Object.keys(props[n].properties).find((k) => clean(k) === axis)]?.defaultValue ?? options[0]);
        // The option kept is the default, then the one listed first: the other is named as drawing like it.
        const order = [...options].sort((a, b) => (low(b) === def) - (low(a) === def));
        const kept = [];
        for (const o of order) {
          const like = kept.find((k) => {
            const pairs = vs.filter((v) => v.on[at] === low(o)).map((v) => [v, vs.find((w) => w.on[at] === low(k) && Object.keys(v.on).every((x) => x === at || w.on[x] === v.on[x]))]).filter(([, w]) => w);
            return pairs.length && pairs.every(([v, w]) => same(v, w));
          });
          if (like) said.push({ axis, o, like }); else kept.push(o);
        }
      }
      return { component: n, value: said.map((x) => `${x.axis} ${x.o} draws like ${x.like}`).join(' · '), fits: !said.length, ...(said.length ? { prop: said[0].axis } : {}) };
    });
    if (alikeItems.length) rules.push({ id: 'variant-option-draws-alike', area: 'architecture', says: 'Each option of a variant property draws differently from the others', items: alikeItems });
  }
  return rules;
}

const low = (x) => String(x).trim().toLowerCase();
const eq = (a, b) => JSON.stringify(sortKeys(a ?? {})) === JSON.stringify(sortKeys(b ?? {}));
const sortKeys = (x) => (Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x);
// A capture that records how far each layer is turned: one taken before cannot tell a turned arrow from a still one.
const keepsTurns = (skeleton) => Array.isArray(skeleton?._keeps) && skeleton._keeps.includes('turns');

// Whether the capture holds all a component's variants draw with, so two that look alike in it are alike in Figma:
// none of its values is raw (a colour with no variable or style is not kept per variant), every text shown is a text
// property's (a fixed text's words are not kept), nothing is artwork or a picture (their shapes are not kept), and no
// box has a fixed width or height that no variable holds (its size is not kept). A component it cannot tell is left
// out, never said to draw alike.
const TOLD = /^(COMPONENT|COMPONENT_SET|FRAME|TEXT|INSTANCE|SLOT)$/;
export function variantsTold(sk, values) {
  const h = values?.hygiene;
  if (!sk?.variants?.length || !sk.trees?.length || !h || h.rawCount !== 0) return false;
  const fixed = (l) => ['w', 'h'].filter((k) => (l.layout ?? l.size)?.[k] === 'FIXED').map((k) => (k === 'w' ? 'width' : 'height'));
  for (const [vn, i] of sk.variants) {
    const walk = (l, place) => {
      if (!l) return true;
      if (l.t && !TOLD.test(l.t)) return false;
      if (l.img) return false;
      if (l.t === 'TEXT' && !l.hidden && !l.wired?.characters) return false;
      if (place === '' && !l.layout) return false;
      if (fixed(l).some((f) => sk.binds?.[vn]?.[place]?.[f] == null)) return false;
      if (l.t === 'INSTANCE') return true;
      return (l.c ?? []).every((c, k) => walk(c, place ? `${place}.${k}` : String(k)));
    };
    if (!walk(sk.trees[i], '')) return false;
  }
  return true;
}
