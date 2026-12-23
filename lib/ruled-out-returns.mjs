// ruled-out-returns.mjs - an option the team ruled out that is back in the system, and a decision about something gone.
//
// A decision only shown on a page is overruled by the next edit that never opened the page: an option the team ruled
// out (a Large size, a badge prop, a component kept out of the system) comes back in Figma or in the code, quietly, and
// the decision still says no. So each decision that rules an option out and still holds is read against the system as
// it is now, and an option that is there again is a finding that quotes the decision, when and who, and asks for a new
// decision that replaces it rather than a quiet return. A decision about a component the system no longer has is said
// too, so its record is retired or moved on. The same reading runs on an edit (edit-check.mjs): a value written into
// the component's own file, or a token declared, that a decision ruled out is said the moment it is added.
//
// Precise before complete. A name counts only as whole words of what the decision ruled out, and only where it can
// mean one thing: an option of the decision's own component (its value, never a word as common as on or none), a prop
// of it named alone ("a badge prop"), another component named alone ("Rating stars"), or a token whose name has a
// separator (a one-word name is too common to point at one). A replaced decision rules nothing out any more.
//
//   phrasesOf(d)                         → the options a decision ruled out, each without its verb and article
//   ruledOutDecisions(view)              → the decisions that rule an option out and still hold
//   returnsIn(view, facts)               → [{ kind: 'returned', decision, component, prop?, option?, token?, where, says }]
//   goneSubjects(view, facts)            → [{ kind: 'gone', decision, component, says }]
//   ruledOutFindings(view, facts)        → both, returns first
//   editValues(view, facts)              → { byFile: { file: [{ component, prop, value, decision }] }, tokens: [{ token, decision }] }
//   editReturns(added, file, values)     → [{ line, text }] the added lines that write a ruled-out value back
//   decisionSaid(d)                      → "Don't add a Large size (2026-11-02, QA)"
import { noteFired } from './check-fires.mjs';

const PLAIN = new Set(['true', 'false', 'on', 'off', 'yes', 'no', 'none', 'default', 'auto', 'normal']);
const words = (t) => String(t ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const has = (text, name) => { const w = words(name); return w.length > 1 && ` ${text} `.includes(` ${w} `); };
const same = (a, b) => words(a).replace(/ /g, '') === words(b).replace(/ /g, '');

// What a decision ruled out, as the thing itself: "Add a Large size" → "large size", "Rating stars stays out of the
// system" → "rating stars".
export function phrasesOf(d) {
  const list = d.ruledOut?.length ? d.ruledOut : [d.title ?? d.what];
  return list.map((t) => {
    let s = words(String(t).replace(/\s+stays out of the system$/i, '').replace(/^(?:don't|do not|never|declined:)\s+/i, ''));
    for (let i = 0; i < 3; i++) s = s.replace(/^(?:add|adds|use|uses|make|give|have|keep|bring|introduce|create|a|an|the|another|new|second)\s+/, '');
    return s.trim();
  }).filter(Boolean);
}

// A choice that names what it ruled out ("Chip has no Large size. Ruled out: a Large size") rules it out as a no does. A
// lesson is held by the guard it became, and a check a person said no to rules out the check and nothing of the system.
export function ruledOutDecisions(view) {
  return (view?.all ?? []).filter((d) => (d.reads === 'ruledOut' || (d.reads === 'choice' && d.ruledOut?.length && ['layer', 'record', 'written'].includes(d.kind))) && d.status !== 'replaced' && d.kind !== 'gap' && d.kind !== 'kept' && !d.ofRule);
}

// The decision in one line, with when and who: what a finding quotes.
export function decisionSaid(d) {
  const meta = [String(d.at ?? '').slice(0, 10), d.by].filter(Boolean).join(', ');
  return `"${d.title ?? d.what}"${meta ? ` (${meta})` : ''}`;
}

const componentOf = (facts, name) => (name ? Object.keys(facts?.components ?? {}).find((n) => same(n, name)) ?? null : null);
const whereOf = (p, optionFromFigma) => (optionFromFigma || p?.from === 'Figma' ? 'in Figma' : p?.from === 'the code' ? 'in the code' : 'in the system');
const ASK = 'decide again: a new decision that replaces this one, or take it back out';

export function returnsIn(view, facts) {
  const out = [];
  const comps = facts?.components ?? {};
  for (const d of ruledOutDecisions(view)) {
    const own = componentOf(facts, d.component);
    for (const phrase of phrasesOf(d)) {
      // An option of its own component: the value the decision ruled out is one the prop takes again.
      if (own) {
        for (const [prop, p] of Object.entries(comps[own].props ?? {})) {
          for (const o of p.options ?? []) {
            const v = String(o);
            if (v.length < 3 || PLAIN.has(v.toLowerCase()) || !has(phrase, v)) continue;
            out.push({ kind: 'returned', decision: d, component: own, prop, option: v, where: whereOf(p, p.optionsFrom === 'Figma'), says: `${own}'s ${prop} takes ${v} again ${whereOf(p, p.optionsFrom === 'Figma')}, which ${decisionSaid(d)} ruled out: ${ASK}` });
          }
          // A prop of its own, named alone: "a badge prop", "badge".
          if (phrase.replace(/\s+(?:prop|property|option)$/, '') === words(prop)) out.push({ kind: 'returned', decision: d, component: own, prop, where: whereOf(p), says: `${own} has a ${prop} prop again ${whereOf(p)}, which ${decisionSaid(d)} ruled out: ${ASK}` });
        }
      }
      // Another component, named alone.
      const core = phrase.replace(/\s+component$/, '');
      for (const n of Object.keys(comps)) {
        if (n === own || words(n).length < 4 || !same(n, core)) continue;
        out.push({ kind: 'returned', decision: d, component: n, where: 'in the system', says: `${n} is in the system again, which ${decisionSaid(d)} ruled out: ${ASK}` });
      }
      // A token, by a name with a separator.
      for (const t of new Set(Object.values(comps).flatMap((c) => c.tokens ?? []))) {
        const name = String(t).replace(/^--/, '');
        if (!/[/._-]/.test(name) || !has(phrase, name)) continue;
        out.push({ kind: 'returned', decision: d, token: name, where: 'in the system', says: `The token ${name} is in the system again, which ${decisionSaid(d)} ruled out: ${ASK}` });
      }
    }
  }
  const seen = new Set();
  return out.filter((f) => { const k = `${f.decision.key}|${f.component}|${f.prop}|${f.option}|${f.token}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// A decision that still holds about a component the system no longer has: nobody can follow it, and nobody retired it.
export function goneSubjects(view, facts) {
  const comps = Object.keys(facts?.components ?? {});
  if (!comps.length) return [];
  const out = [];
  for (const d of view?.all ?? []) {
    if (!d.component || d.status === 'replaced' || !d.reads) continue;
    if (componentOf(facts, d.component)) continue;
    out.push({ kind: 'gone', decision: d, component: d.component, says: `${d.component} is no longer in the system, and ${decisionSaid(d)} still stands for it: retire the decision, or move it on to what replaced it` });
  }
  return out;
}

export function ruledOutFindings(view, facts) {
  return noteFired('ruled-out-returns.mjs', [...returnsIn(view, facts), ...goneSubjects(view, facts)]);
}

// For the edit check: each value a decision ruled out of a component's prop, by the component's code file, and each token.
// A value is the decision's words left once the prop's name is taken out of them: "large size" on a size prop → large.
export function editValues(view, facts) {
  const byFile = {}, tokens = [];
  const comps = facts?.components ?? {};
  for (const d of ruledOutDecisions(view)) {
    const own = componentOf(facts, d.component);
    for (const phrase of phrasesOf(d)) {
      const file = own && comps[own].file;
      if (file) {
        for (const prop of Object.keys(comps[own].props ?? {})) {
          const pw = words(prop);
          if (!has(phrase, prop)) continue;
          const value = ` ${phrase} `.replace(` ${pw} `, ' ').trim();
          if (!value || value.includes(' ') || value.length < 3 || PLAIN.has(value)) continue;
          (byFile[String(file).replace(/^\.\//, '')] ??= []).push({ component: own, prop, value, decision: d });
        }
      }
      // A token named with a separator, as the theme would declare it.
      const m = /^([a-z0-9]+(?:[ ][a-z0-9]+)+)\s+token$/.exec(phrase);
      if (m) tokens.push({ token: m[1].replace(/ /g, '-'), decision: d });
    }
  }
  return { byFile, tokens };
}

// The added lines that write a ruled-out value back: in the component's own file, the value as a quoted literal (an
// option list, a validator, a union type); anywhere, a token declared by the name a decision ruled out.
export function editReturns(added, file, values) {
  const out = [];
  const rel = String(file ?? '').replace(/^\.\//, '');
  const mine = values?.byFile?.[rel] ?? [];
  for (const line of added ?? []) {
    for (const v of mine) {
      if (!new RegExp(`['"\`]${v.value}['"\`]`, 'i').test(line)) continue;
      out.push({ line, text: `${v.component}'s ${v.prop} gets ${v.value} again, which ${decisionSaid(v.decision)} ruled out: ${ASK}. Ask the person before writing it` });
    }
    for (const t of values?.tokens ?? []) {
      if (!new RegExp(`--${t.token}\\s*:`, 'i').test(line)) continue;
      out.push({ line, text: `--${t.token} is declared again, which ${decisionSaid(t.decision)} ruled out: ${ASK}. Ask the person before writing it` });
    }
  }
  // The edit check's ruled-out check, counted here where it is found (check-fires.mjs).
  return noteFired('edit-check.mjs', out, { kinds: ['ruled-out'], kindOf: () => 'ruled-out' });
}
