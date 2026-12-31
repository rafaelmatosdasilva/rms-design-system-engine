// What the project's own build said about a component's file it could not serve. The browser says only "Failed to fetch
// dynamically imported module", whatever stopped it: a stylesheet or a package that is not installed, a file that does
// not parse. The build knows which file it was and why, so the harnesses (lit, react, vue, svelte) keep what it logs,
// quietly, and say that instead.
import { relative, sep } from 'node:path';

const FETCH = /(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)[^]*?(https?:\/\/[^\s)]+)/i;
const bare = (id) => String(id ?? '').split('?')[0].split(sep).join('/');

// → { logger, explain, all }: Vite's customLogger, and the failures told with what the build said (each { why } kept as it
// is when the build said nothing of that file).
export function buildSaid(ROOT) {
  const errors = [], seen = new Set(), quiet = () => {};
  const logger = {
    hasWarned: false, info: quiet, warn: quiet, warnOnce: quiet, clearScreen: quiet,
    error: (m, o) => { const e = o?.error; if (e) seen.add(e); if (e?.id) errors.push({ file: bare(e.id), e }); },
    hasErrorLogged: (e) => seen.has(e),
  };
  const said = ({ file, e }) => {
    const lines = String(e.message ?? e).replace(/\u001b\[[\d;]*m/g, '').split('\n');
    const first = lines[0].replace(/^\[[\w:-]+\]\s*/, '').replace(/[.:]\s*$/, '').trim();
    const at = lines.map((l) => /^\s*\d*\s*[│|]\s*([^\s^].*)$/.exec(l)?.[1]?.trim().replace(/;$/, '')).find(Boolean);
    return `${first}${at ? `: ${at}` : ''}, in ${bare(relative(ROOT, file))}`;
  };
  const explain = async (vite, failed = []) => {
    if (!errors.length) return failed;
    const told = new Map();
    const reason = async (url) => {
      const start = await vite?.moduleGraph?.getModuleByUrl(new URL(url).pathname).catch(() => null);
      for (const queue = start ? [start] : [], met = new Set(queue); queue.length;) {
        const m = queue.shift(), hit = errors.find((x) => x.file === bare(m.id ?? m.file));
        if (hit) return said(hit);
        for (const d of m.importedModules ?? []) if (!met.has(d)) { met.add(d); queue.push(d); }
      }
      return null;
    };
    const out = [];
    for (const f of failed) {
      const url = FETCH.exec(String(f?.why ?? ''))?.[1];
      if (url && !told.has(url)) told.set(url, await reason(url));
      out.push(url && told.get(url) ? { ...f, why: told.get(url) } : f);
    }
    return out;
  };
  // Everything the build could not serve, whether or not a component stopped for it.
  const all = () => [...new Set(errors.map(said))];
  return { logger, explain, all };
}
