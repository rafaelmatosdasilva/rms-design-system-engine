// ask-pages.mjs - the team's written guidance that belongs to no one component, for the control center's Ask: how to write,
// what to do while something loads, the colours, the templates, the system's own rules. A component's page already travels
// with it (componentIntent); these were counted on the page and never told, so a question about them had no answer there.
//
//   askPages(snapshot, { taken, wrongOf }) → [{ name, layer, url, lines: [[kind, heading, text]] }]
//
// Only what the team approved: a line still marked as a draft, and a line the system contradicts, are left out. Code
// samples are left out too: Ask quotes one line, never a block of code.
import { componentIntent } from './intent-layer.mjs';

const LONGEST = 420;
const DRAFT = /\*\*draft:?\*\*/i;
const clean = (t) => String(t).replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/\s+/g, ' ').trim();

// A section's text as the lines a person reads: one per bullet, table row or sentence-long paragraph.
export function linesOf(text) {
  const out = [];
  for (const raw of String(text ?? '').replace(/```[\s\S]*?(```|$)/g, '\n').split('\n')) {
    if (/^\s*#{1,6}\s/.test(raw) || /^\s*\|?[\s:|-]+\|?\s*$/.test(raw)) continue;
    const row = /^\s*\|.*\|\s*$/.test(raw) ? raw.split('|').map((x) => x.trim()).filter(Boolean).join(': ') : raw;
    const t = clean(row);
    if (t.length < 12 || DRAFT.test(t)) continue;
    out.push(t.length > LONGEST ? `${t.slice(0, LONGEST).replace(/\s+\S*$/, '')}…` : t);
  }
  return out;
}

const PARTS = [['whenToUse', 'use'], ['whenNotToUse', 'not'], ['mistakes', 'not'], ['limitations', 'not'], ['rules', 'rule']];

function pageOf(il, name, layer, url) {
  const lines = [], seen = new Set(), add = (kind, head, t) => { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); lines.push([kind, head, t]); } };
  if (il.purpose) for (const t of linesOf(il.purpose)) add('about', '', t);
  for (const [key, kind] of PARTS) for (const x of il[key] ?? []) for (const t of linesOf(x)) add(kind, '', t);
  for (const s of il.sections ?? []) for (const t of linesOf(s.text)) add('part', s.title ?? '', t);
  return lines.length ? { name, layer, url: url ?? null, lines } : null;
}

export function askPages(snap, { taken = new Set(), wrongOf = () => [] } = {}) {
  if (!snap) return [];
  const out = [];
  for (const e of snap.entities ?? []) {
    if (e.kind === 'token' || taken.has(e)) continue;
    const p = pageOf(componentIntent(e, snap._source, wrongOf(e) ?? [], { for: 'people' }), e.name, e.layer ?? null, e.url);
    if (p) out.push(p);
  }
  if (snap.system?.sections?.length) { const p = pageOf({ sections: snap.system.sections }, snap.system.name ?? 'The system', 'system', snap._source?.url); if (p) out.push(p); }
  return out;
}
