// own-format-proof.mjs - the proof own-format.test.mjs holds every system to: nothing edited comes back byte for byte, and
// one value changed, in each mode in turn, touches that token's own lines and no other.
import { readFiles, ownEdit } from '../lib/own-format.mjs';

const bag = (t) => { const m = new Map(); for (const l of t.split('\n')) m.set(l, (m.get(l) ?? 0) + 1); return m; };
// The lines taken out and put in, whatever their order.
export function linesChanged(was, now) {
  const a = bag(was ?? ''), b = bag(now), out = [], put = [];
  for (const [l, n] of a) for (let i = b.get(l) ?? 0; i < n; i++) out.push(l);
  for (const [l, n] of b) for (let i = a.get(l) ?? 0; i < n; i++) put.push(l);
  return { out, put };
}
const otherThan = (raw) => (/^#|^(rgb|hsl|okl)/i.test(raw) ? (/^#0a7b3c$/i.test(raw) ? '#7b0a3c' : '#0a7b3c') : /^-?[\d.]+(px|rem|em)$/.test(raw) ? '13px' : /^-?[\d.]+m?s$/.test(raw) ? '130ms' : null);

// → { tried, faults: [text] }. every: one token in that many is tried, in every mode.
export function proveOwn(own, { every = 1 } = {}) {
  const faults = []; let tried = 0;
  for (const [key, t] of Object.entries(own.themes)) {
    if (!t.files) continue;
    const system = own.themes['']?.files ?? [], script = own.script[key] ?? [], o = { sys: own.sys, theme: key, system, script };
    const same = ownEdit(t.files, {}, o); same.files.forEach((f, i) => { if (f.text !== t.files[i].text) faults.push(`${key || 'own'}: ${f.path} did not come back as it was`); }); if (same.files.length !== t.files.length) faults.push(`${key || 'own'}: ${same.files.length} files, not ${t.files.length}`);
    const names = new Map(); for (const d of readFiles(t.files, own.sys)) for (const s of d.slots) { const n = s.path ? `--${s.path.join('-')}` : s.name, v = otherThan(s.end ?? s.raw); if (v && !names.has(n)) names.set(n, { v, last: s.path?.at(-1) }); }
    let i = 0;
    for (const [n, { v, last }] of names) if (i++ % every === 0) for (const m of own.sys.modes) {
      const r = ownEdit(t.files, { [m.name]: { [n]: v } }, o); if (r.left.length) { if (r.left.some((l) => l.why !== 'script' && l.why !== 'shape')) faults.push(`${key || 'own'} ${n} in ${m.name}: left, ${r.left[0].why}`); continue; }
      tried++; for (const f of r.faults) faults.push(`${key || 'own'} ${n} in ${m.name}: ${f}`);
      let touched = 0;
      for (const f of r.files) { const { out, put } = linesChanged(f.was, f.text); touched += put.length; if (!last && /\.css$/.test(f.path)) for (const l of [...out, ...put]) if (!l.includes(n) && !/^\s*([{}]|[^:;]*\{)?\s*$/.test(l) && !/^\s*(@media|\[|\.|:root|:host)/.test(l)) faults.push(`${key || 'own'} ${n} in ${m.name}: touched "${l.trim().slice(0, 80)}"`); if (put.length - out.length > 4 * own.sys.modes.length + 4) faults.push(`${key || 'own'} ${n} in ${m.name}: ${put.length} lines in ${f.path}`); }
      if (!touched) faults.push(`${key || 'own'} ${n} in ${m.name}: nothing written`);
    }
  }
  return { tried, faults };
}
