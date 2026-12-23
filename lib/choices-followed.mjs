// choices-followed.mjs - a choice the team made that the system does not follow.
//
// A ruled-out option that comes back is found where it returns (ruled-out-returns.mjs). A choice fails the other way:
// the team chose a token for the text, a default, a height, one component instead of another, and Figma or the code was
// never changed, or was changed back. Each standing choice that names something the system has is held against both
// sides, each judged only where it can be read, and one that is not followed says the decision, who made it and where.
//
// Precise before complete. Only what a component draws at rest is compared, never a state or an option of it. A choice
// that says it is for one place (a theme, a screen) is not held against the whole. What names nothing here is counted
// as not checkable.
//
//   notFollowed(view, facts, measures)          → [{ kind: 'not-followed', decision, component, where, now, says }]
//   editChoices(view, facts, measures)          → { file: [{ component, slot, token, decision }] } for the edit check
//   chosenEdits(added, fullText, file, choices, same) → [{ line, text }] an edit that writes another token there
import { noteFired } from './check-fires.mjs';
import { decisionClaims, claimSaid, tokenKey, opposed } from './decision-claims.mjs';
import { decisionSaid, returnsIn } from './ruled-out-returns.mjs';
import { SLOT_PROPS, declarations, atRest } from './decision-measures.mjs';
import { tryGuard } from './lessons.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SIDES = [['figma', 'Figma'], ['code', 'the code']];
const ASK = 'make the change there, or decide again';
const holdsHere = (d) => d.status !== 'replaced' && d.reads === 'choice' && !d.guard && !d.ofRule && d.kind !== 'lesson' && d.kind !== 'rule';

// Where one claim is not followed. → [{ where, now }]
function off(c, m, facts) {
  const out = [];
  const say = (where, now) => out.push({ where, now });
  const yes = c.stance === 'yes';
  const who = c.component;
  if (c.type === 'token' && who) {
    for (const [side, said] of SIDES) {
      const x = m[side](who);
      if (!x) continue;
      if (!yes) { const used = side === 'code' ? x.all : Object.values(x.slots).flat(); if ((c.name ? x.slots[c.name] ?? [] : used).some((t) => m.sameToken(t, c.value))) say(said, `uses \`${c.value}\``); continue; }
      const now = c.name ? x.slots[c.name] ?? [] : [];
      if (now.length && !now.some((t) => m.sameToken(t, c.value))) say(said, `uses \`${now[now.length - 1]}\``);
    }
  }
  if (c.type === 'size' && yes && who) for (const [side, said] of SIDES) {
    const now = m[side](who)?.sizes?.[c.name] ?? [];
    if (now.length && !now.includes(c.value)) say(said, `is ${now.join(' · ')}px`);
  }
  if ((c.type === 'option' || c.type === 'default') && who) for (const [side, said] of SIDES) {
    const list = m.options(side, who, c.name), has = list?.some((o) => norm(o) === norm(c.value));
    if (c.type === 'option' && list && has !== yes) say(said, yes ? `has no ${c.value}` : `takes ${c.value}`);
    if (c.type === 'default') { const now = m.defaultOf(side, who, c.name); if (now != null && (norm(now) === norm(c.value)) !== yes) say(said, `starts at \`${now}\``); }
  }
  if (c.type === 'prop' && who && yes) { const p = facts?.components?.[who]?.props ?? {}; if (Object.keys(p).length && !Object.keys(p).some((k) => norm(k) === norm(c.name)) && !(facts.components[who].slots ?? []).some((s) => norm(s) === norm(c.name))) say('the system', `has no ${c.name}`); }
  if (c.type === 'prop' && who && !yes) { const p = Object.entries(facts?.components?.[who]?.props ?? {}).find(([k]) => norm(k) === norm(c.name)); if (p) say(p[1].from === 'Figma' ? 'Figma' : 'the code', `has ${p[0]}`); }
  if (c.type === 'nesting' && !yes) for (const [side, said] of SIDES) if (m.holds(side, who).some((n) => norm(n) === norm(c.name))) say(said, `puts ${c.name} inside ${who}`);
  if (c.type === 'value' && !yes && who) { if (m.code(who)?.values.some((v) => v.includes(String(c.value)))) say('the code', `writes \`${c.value}\``); }
  if (c.type === 'use' && !yes) { const u = m.uses(c.name); for (const p of u?.products ?? []) say(p.name, `uses ${c.name} ${p.uses} time${p.uses === 1 ? '' : 's'}`); }
  if (c.type === 'max' && yes) { const t = tryGuard({ kind: 'max', component: c.name, max: c.value }, (m.files() ?? []).filter((f) => !f.prototype)); for (const f of [...new Set(t.hits.map((h) => h.file))]) say(f, `shows more than ${c.value}`); }
  return out;
}

export function notFollowed(view, facts, measures) {
  const out = [];
  const back = returnsIn(view, facts);   // an option that returned is said once, there
  // Where another decision in force says the opposite, neither is held against the system: the two are settled first
  // (decision-conflicts.mjs), or one is the other's exception and the system is right to have both.
  const all = (view?.all ?? []).filter((d) => d.status !== 'replaced' && d.reads).map((d) => ({ d, claims: decisionClaims(d, facts) }));
  for (const { d, claims } of all) {
    if (!holdsHere(d)) continue;
    for (const c of claims) {
      if (all.some((o) => o.d !== d && o.claims.some((x) => opposed(c, x)))) continue;
      if (c.type !== 'option' && c.place?.in?.some((p) => !(c.type === 'nesting' && p.kind === 'inside'))) continue;
      if (c.stance === 'no' && back.some((b) => b.decision === d && (!b.option || norm(b.option) === norm(c.value)))) continue;
      const at = off(c, measures, facts);
      if (!at.length) continue;
      const where = at.slice(0, 6).map((x) => `${x.where} ${x.now}`).join(' · ') + (at.length > 6 ? ` · and ${at.length - 6} more` : '');
      const what = `${decisionSaid(d)} is not followed: ${where}`;
      out.push({ kind: 'not-followed', decision: d, component: c.component ?? (c.type === 'use' || c.type === 'max' ? c.name : null), about: claimSaid(c), where: at.map((x) => x.where), at, short: where, what, says: `${what}. ${ASK[0].toUpperCase()}${ASK.slice(1)}` });
    }
  }
  const seen = new Set();
  return noteFired('choices-followed.mjs', out.filter((f) => { const k = f.what; if (seen.has(k)) return false; seen.add(k); return true; }));
}

export function editChoices(view, facts, measures) {
  const out = {};
  for (const d of view?.all ?? []) {
    if (!holdsHere(d)) continue;
    for (const c of decisionClaims(d, facts)) {
      if (c.type !== 'token' || c.stance !== 'yes' || !c.name || !c.component || c.place?.in?.length) continue;
      for (const f of new Set([facts?.components?.[c.component]?.file, ...measures.styleFiles(c.component)].filter(Boolean))) (out[String(f).replace(/^\.\//, '')] ??= []).push({ component: c.component, classes: [norm(c.component), ...(measures.classes?.(c.component) ?? [])], slot: c.name, token: c.value, decision: d });
    }
  }
  return out;
}
// An edit to a component's own styles that gives a slot at rest a token other than the one chosen for it.
export function chosenEdits(added, fullText, file, choices, same = (a, b) => tokenKey(a) === tokenKey(b)) {
  const mine = choices?.[String(file ?? '').replace(/^\.\//, '')] ?? [];
  const out = [];
  if (mine.length) {
    const css = [...String(fullText).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>|css`([\s\S]*?)`/g)].map((m) => m[1] ?? m[2]).join('\n') || String(fullText);
    const wrote = (added ?? []).map((l) => l.trim());
    for (const d of declarations(css)) for (const c of mine) {
      if (!SLOT_PROPS[c.slot]?.includes(d.prop) || !atRest(d.at, c.classes)) continue;
      const line = (added ?? [])[wrote.findIndex((l) => l.includes(d.prop) && l.includes(d.value))];
      const used = [...d.value.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
      if (!line || !used.length || used.some((t) => same(t, c.token))) continue;
      out.push({ line, text: `${c.component}'s ${c.slot} gets ${used[0]}, and ${decisionSaid(c.decision)} chose \`${c.token}\`: write that one, or ask the person for a new decision` });
    }
  }
  return noteFired('edit-check.mjs', out, { kinds: ['not-chosen'], kindOf: () => 'not-chosen' });
}
