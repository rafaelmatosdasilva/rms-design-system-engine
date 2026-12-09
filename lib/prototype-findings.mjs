// prototype-findings.mjs - the prototypes' pages in the full run's findings.json.
//
// The full run checks the system and the products its gates read. A team that prototypes inside the system's project
// and decides each handoff from findings.json found nothing there about its prototypes: their faults were said only
// by the edit check, as each edit was made, and by the prototype check. Each prototype page is read whole here by the
// same edit check, and each finding becomes a line of findings.json under its own check, named for the product its
// folder says (prototypes/<Product>/), or "prototypes" for one at the top, so every one carries its word.
//
//   PROTOTYPE_CHECK                     → the check's name in findings.json
//   prototypeFindings(ROOT, cfg)        → { pageLines: [{ line, ds }], productOf(file) }
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prototypeFiles } from './prototype-pages.mjs';
import { editCheckRun, editTruth } from './edit-check.mjs';

export const PROTOTYPE_CHECK = 'Prototype pages';

export function prototypeFindings(ROOT, cfg = {}) {
  const dir = cfg.prototype?.dir ?? 'prototypes';
  const none = { pageLines: [], productOf: () => null };
  if (cfg.editCheck === false || !existsSync(join(ROOT, dir))) return none;
  const files = Object.values(prototypeFiles(ROOT, { dir })).filter((f) => f.file && existsSync(join(ROOT, f.file)));
  if (!files.length) return none;
  const truth = editTruth(ROOT, cfg), product = new Map(), pageLines = [];
  for (const f of files) {
    let text; try { text = readFileSync(join(ROOT, f.file), 'utf8'); } catch { continue; }
    product.set(f.file, f.product ?? 'prototypes');
    const run = editCheckRun({ tool_name: 'Write', tool_input: { file_path: resolve(ROOT, f.file), content: text } }, { root: ROOT, cfg: { ...cfg, hooks: true, editCheck: true }, headOf: () => null, truth });
    for (const x of run?.found ?? []) pageLines.push({ line: `${PROTOTYPE_CHECK} :: ${x.ds === 'gap' ? 'ℹ️' : '❌'} ${f.file}${x.line ? `:${x.line}` : ''} ${x.text}`, ds: x.ds });
  }
  const productOf = (file) => { const rel = String(file).replace(/:\d+$/, ''); return product.get(rel) ?? null; };
  return { pageLines, productOf };
}
