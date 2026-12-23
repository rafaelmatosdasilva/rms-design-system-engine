// lesson-clash.mjs - a new correction, guard or rule that asks the opposite of one already kept for the same place.
//
// Two corrections made months apart can ask opposite things. Written one after the other, both become guards, and an
// agent meets a rule it cannot follow without breaking another. So before either is written, what the new one asks is
// held to everything kept (the lessons, the guards of the authored contract, the imports replaced, the decisions), by
// the one comparison the decisions use too (decision-claims.mjs), and where they meet, both are shown side by side.
// Nothing is written until a person keeps one, narrows one, or joins the two into one.
//
//   keptAsks({ lessons, answers, authored, config, decisions, facts }) → [{ id, from, said, by, at, holds, claims }]
//   clashWith(asks, { claims, not })   → [{ kind: 'opposite', kept, mine, theirs }]
//   clashLines(mine, found, id)        → both side by side, and the ways out
import { claimsIn, guardClaims, decisionClaims, clashes } from './decision-claims.mjs';
import { holdsSaid } from './holds-where.mjs';
import { noteFired } from './check-fires.mjs';

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const places = (h) => ({ in: (h?.in ?? []).filter((p) => p.kind !== 'component'), except: h?.except ?? [] });

// What one proposal asks: its guard, else the words of its rule. holds: where it holds.
export function asksOf({ guard = null, text = '', component = null, holds = null } = {}, facts = {}) {
  if (guard) return guardClaims(guard, holds);
  const on = component ?? holds?.in?.find((p) => p.kind === 'component')?.component ?? null;
  return claimsIn(text, facts, { component: on }).map((c) => ({ ...c, place: { in: [...(c.place?.in ?? []), ...places(holds).in], except: [...(c.place?.except ?? []), ...places(holds).except] } }));
}

export function keptAsks({ lessons = [], answers = {}, authored = {}, config = {}, decisions = [], facts = {} } = {}) {
  const out = [];
  for (const [id, a] of Object.entries(answers)) {
    if (a?.answer !== 'yes' || a.retired) continue;
    const l = lessons.find((x) => x.id === id);
    out.push({ id, from: 'lesson', said: flat(a.text), by: a.by ?? null, at: a.at ?? null, holds: a.holds ?? null, claims: asksOf({ guard: a.guard, text: a.text, component: l?.component ?? null, holds: a.holds }, facts) });
  }
  for (const g of Array.isArray(authored?.guards) ? authored.guards : []) {
    if (!g || g.lesson || g.retired) continue;   // a lesson's own is read above
    out.push({ id: g.key ?? null, from: 'rule', said: flat(g.rule ?? g.kind), by: null, at: null, holds: g.holds ?? null, claims: guardClaims(g) });
  }
  // A pairing or an import a lesson wrote is read above, by its lesson: here only what nobody but the file says.
  const known = (c) => out.some((k) => k.claims.some((x) => x.type === c.type && x.component === c.component && x.name === c.name && x.stance === c.stance));
  const add = (guard, said, where) => { const claims = guardClaims(guard); if (!known(claims[0])) out.push({ id: null, from: where, said, by: null, at: null, holds: null, claims }); };
  for (const [n, e] of Object.entries(authored?.components ?? {})) for (const c of Array.isArray(e?.neverCombineWith) ? e.neverCombineWith : []) add({ kind: 'pairing', parent: n, child: c }, `${n} never contains ${c}.`, 'contract');
  for (const [from, to] of Object.entries(config?.imports?.replaced ?? {})) add({ kind: 'import', from, to }, `Never import from ${from}; import from ${to}.`, 'config');
  for (const d of decisions) {
    if (d.kind === 'lesson' || d.kind === 'rule' || d.ofRule) continue;
    const claims = decisionClaims(d, facts);
    if (claims.length) out.push({ id: null, from: 'decision', said: flat(d.title ?? d.what), by: d.by ?? null, at: d.at ?? null, holds: null, claims });
  }
  return out;
}

// not: the ids the new one replaces or joins, and its own.
export function clashWith(asks, { claims = [], not = [] } = {}) {
  const out = [];
  for (const k of asks) {
    if (k.id && not.includes(k.id)) continue;
    const hit = clashes(claims, k.claims)[0];
    if (hit) out.push({ kind: 'opposite', kept: k, mine: hit.a, theirs: hit.b });
  }
  return noteFired('lesson-clash.mjs', out);
}

const FROM = { lesson: 'a lesson', rule: 'a rule of the team, held as a check', contract: 'the authored contract', config: 'ds-config.json, imports.replaced', decision: 'a decision' };
export function clashLines({ id, text, holds = null, by = null, at = null }, found) {
  const one = (label, said, h, who, when) => `   ${label}: ${said}${h ? ` It holds ${holdsSaid(h)}.` : ''}${who || when ? ` (${[who, when ? String(when).slice(0, 10) : null].filter(Boolean).join(', ')})` : ''}`;
  const out = [`${id} asks the opposite of ${found.length === 1 ? 'one' : `${found.length}`} already kept for the same place, so nothing is written:`, one('New', flat(text), holds, by, at)];
  for (const { kept: k } of found) out.push(one(`Kept, ${FROM[k.from]}${k.from === 'lesson' ? ` (${k.id})` : ''}`, k.said, k.holds, k.by, k.at));
  const lesson = found.find((f) => f.kept.from === 'lesson')?.kept.id;
  out.push('   Ways out, in the person\'s choice:');
  if (lesson) out.push(`   • keep the new one: --lesson-answer ${id} yes --instead-of ${lesson} (${lesson} is retired, never deleted)`);
  else out.push(found[0].kept.from === 'rule' ? `   • keep the new one: turn the kept one off first with --intent-decide "${found[0].kept.id}" no` : found[0].kept.from === 'decision' ? '   • keep the new one: make a new decision that replaces the kept one with --decision' : '   • keep the new one: take the kept one out of its file by hand');
  out.push(`   • keep the one kept: --lesson-answer ${id} no`, `   • narrow one: --lesson-answer ${id} yes --where "<a narrower place>" --except "<the case it leaves>"${lesson ? `, or --lesson-place ${lesson} --except "<the case it leaves>"` : ''}`);
  if (lesson) out.push(`   • join them: --lesson-answer ${id} yes --join ${lesson} --rule "<one rule that says both>"`);
  return out;
}
