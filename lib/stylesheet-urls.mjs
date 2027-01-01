// stylesheet-urls.mjs - the stylesheets a product's code loads as it runs: a <link> whose address is set in code, or an
// address of a .css file written there, whole or built from parts (`https://…/${theme}.css`). A test or a story
// (test-files.mjs) only tries an address out, so it is never one the product loads.
//
//   stylesheetsLoaded(root, { skip })  → { said: [text], urls: [url] }
//       said: what the code says, as it says it, for a person to read
//       urls: the addresses that can be asked for. One built from parts is every address its own file could make of it:
//             each part filled with the words that file has in quotes
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { madeIn } from './made-pages.mjs';
import { takeableUrls } from './hosted-tokens.mjs';
import { isStoryFile, isTestFile } from './test-files.mjs';

const SRC_EXT = ['.js', '.ts', '.mjs', '.vue', '.jsx', '.tsx', '.html'], MOST = 60;
export function stylesheetsLoaded(root, { skip = [] } = {}) {
  const hits = new Set(), made = new Set(), SKIP = new Set(['node_modules', '.git', 'dist', 'build', ...skip, 'coverage']);
  const URL_RE = /https?:\/\/[^'"`\s)]+\.css(?![\w-])(?:[^'"`\s)]*)?/gi;      // remote .css (incl. ${..} in backticks), never a host such as x.csswg.org
  const TMPL_RE = /(?:href|url)\s*[:=]\s*`([^`]*\.css[^`]*)`/gi;      // href = `…css` template literals
  const LINK_RE = /<link\b[^>]*\bid=["']([^"']+)["'][^>]*\brel=["']stylesheet["']|<link\b[^>]*\brel=["']stylesheet["'][^>]*\bid=["']([^"']+)["']/gi;
  let scanned = 0;
  (function walk(dir, depth) {
    if (depth > 6 || scanned > 4000) return;
    let entries; try { entries = readdirSync(dir); } catch { return; }
    const written = madeIn(dir, entries);
    for (const e of entries) {
      if (written.has(e)) continue;
      const p = join(dir, e);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (!SKIP.has(e)) walk(p, depth + 1); continue; }
      const dot = e.lastIndexOf('.'); if (dot === -1 || !SRC_EXT.includes(e.slice(dot))) continue;
      if (isTestFile(p, { root }) || isStoryFile(p, { root })) continue;
      scanned++;
      let t; try { t = readFileSync(p, 'utf8'); } catch { continue; }
      for (const m of t.matchAll(URL_RE)) { hits.add(m[0]); if (m[0].includes('${')) for (const u of filled(m[0], t)) made.add(u); }
      for (const m of t.matchAll(TMPL_RE)) hits.add(m[1]);
      for (const m of t.matchAll(LINK_RE)) hits.add(`<link id="${m[1] || m[2]}"> - href set at runtime`);
    }
  })(root, 0);
  const said = [...hits]; return { said, urls: takeableUrls([...said, ...made]).slice(0, MOST) };
}
function filled(url, text) {
  const words = [...new Set([...text.matchAll(/(["'`])([a-z][\w-]{0,30})\1/gi)].map((m) => m[2]))], holes = url.match(/\$\{[^}]*\}/g) ?? [];
  if (!holes.length || words.length ** holes.length > MOST * 6) return [];
  return holes.reduce((list, h) => list.flatMap((u) => words.map((w) => u.replace(h, w))), [url]).slice(0, MOST * 6);
}
