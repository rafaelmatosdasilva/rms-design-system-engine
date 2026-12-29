// token-css.mjs - the stylesheets that declare the design tokens (ds-config.json → paths.themeCSS). Every value the
// engine measures is compared against them, so one of them gone is not a small thing: each token reads as undeclared,
// every component differs from Figma, and the control center shows a system that looks broken when nothing is. A run
// says so before it measures anything.
//
// One of them is the engine's own: the hosted stylesheets a product loads at runtime, downloaded and merged into one
// local file at setup (hosted-tokens.mjs). The addresses it took them from are kept beside the file's path
// (paths.themeCSSFrom), so a run that finds it gone takes it again rather than comparing against nothing. A file a
// person named is theirs: the run stops and says which one, and what it held.
import { existsSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fetchHosted, keptOf, keptPath, mergeHosted, shorterUrls, siblingUrls, takeableUrls } from './hosted-tokens.mjs';

// Where the setup puts the merged hosted stylesheets (audit.mjs writes it there too).
export const HOSTED_FILE = 'src/styles/tokens.hosted.css';

const list = (v) => [v ?? []].flat().map(String).filter(Boolean);
const isUrl = (p) => /^https?:\/\//i.test(p);

// The files paths.themeCSS names that are not on disk. A URL there is not a file and is never missing.
export function missingThemeCss(ROOT, cfg) {
  return list(cfg.paths?.themeCSS).filter((p) => !isUrl(p) && !existsSync(resolve(ROOT, p)));
}

// The addresses the hosted file was taken from: what the setup recorded, else what the product's own code loads its
// tokens from (a template address, ${theme}_desktop.css, is not one the engine can ask for).
export function hostedSources(ROOT, cfg, { hints = [] } = {}) {
  const kept = list(cfg.paths?.themeCSSFrom).filter(isUrl);
  return kept.length ? kept : takeableUrls(hints);
}

// Every mode the system has, by the names the Figma capture gives them (Theme: light, dark; Breakpoint: desktop,
// phone), so a stylesheet per mode is asked for beside the ones recorded.
export function modeNames(ROOT, cfg) {
  try {
    const v = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8'));
    return Object.values(v.modeVariants ?? {}).flatMap((d) => (d?.modes ?? []).map((m) => String(m.snapshotKey ?? m.name ?? '')).filter(Boolean));
  } catch { return []; }
}

// The hosted stylesheets taken again into the one local file, every mode of them. → { ok, file, took, from, line }
export async function retakeHosted(ROOT, cfg, { urls = null, fetchImpl, file = HOSTED_FILE } = {}) {
  const from = (urls && urls.length ? urls.map(String).filter(isUrl) : hostedSources(ROOT, cfg));
  if (!from.length) return { ok: false, from: [], took: 0, file, line: `⚠️  Nothing says where ${file} was taken from: ds-config.json → paths.themeCSSFrom names no address, and the code loads its tokens from an address it builds as it runs. Give the addresses once (rms-design-system-engine --refresh-token-css <url> …) and the engine keeps them.` };
  const named = await fetchHosted(from, { fetchImpl, log: () => {} });
  const files = [...named];
  if (files.length) files.push(...await fetchHosted(siblingUrls(from, modeNames(ROOT, cfg)), { fetchImpl, log: () => {} }));
  if (!files.length) return { ok: false, from, took: 0, file, line: `⚠️  None of the hosted token stylesheets could be read (${from.join(', ')}): the run has no token values to compare against.` };
  const merged = mergeHosted(files);
  const out = resolve(ROOT, file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, merged.css);
  writeFileSync(keptPath(out), keptOf(files));
  const modes = [[merged.base.colour, ...merged.colours].filter(Boolean).join(', '), [merged.base.size, ...merged.sizes].filter(Boolean).join(', ')].filter(Boolean).join(' × ');
  const tokens = new Set((merged.css.match(/--[\w-]+(?=\s*:)/g) ?? [])).size;
  return { ok: true, from, took: files.length, file, line: `🎨 ${file} taken again from ${from.length === 1 ? from[0] : `${from.length} addresses`}: ${files.length} stylesheet(s)${modes ? `, every mode (${modes})` : ''}, ${tokens} tokens.${merged.mixed?.length ? `\n⚠️  ${merged.mixed.length === 1 ? 'One of them gives' : `${merged.mixed.length} of them give`} a token more than one value in one file (a size inside a media query, say): only the last was taken, so compare those by hand.` : ''}` };
}

// Every scan asks for the published stylesheets again, since nothing else would say that one of them changed: the copy
// here is the engine's own, and values read from an old one are compared, and handed back, as if they were today's.
//   the same files, other values, or one more mode → taken, and the tokens that changed are named
//   some or all of them gone, or under other names  → nothing is taken: a mode that is not there may be a system that dropped
//        it or a publish halfway through, and only a person knows which. The copy stays, and is no longer handed back
//   no answer (no network, a login page)            → nothing is said: nothing was learned
// → { line, changed: ['--x'], gone: [url], found: [url] } | null when there is nothing to say
export async function checkHosted(ROOT, cfg, { fetchImpl = globalThis.fetch, file = HOSTED_FILE, wait = 6000 } = {}) {
  const at = resolve(ROOT, file); if (!list(cfg.paths?.themeCSS).includes(file) || !existsSync(at)) return null;
  const css = readFileSync(at, 'utf8'), hostOf = (u) => { try { return new URL(u).host; } catch { return null; } }, hosts = new Set(list(cfg.paths?.themeCSSFrom).filter(isUrl).map(hostOf));
  let kept = null; try { kept = JSON.parse(readFileSync(keptPath(at), 'utf8')); } catch { /* a copy from before they were kept: its first lines name them */ }
  const urls = [...(/^\/\*[\s\S]*?\*\//.exec(css)?.[0] ?? '').matchAll(/https?:\/\/\S+/g)].map((m) => m[0]).filter((u) => hosts.has(hostOf(u))); if (!urls.length) return null;
  const ask = async (url) => {
    try { const r = await fetchImpl(url, { signal: AbortSignal.timeout(wait) }); if (!r.ok) return { url, gone: r.status === 404 || r.status === 410 }; const text = await r.text(); return /--[\w-]+\s*:/.test(text) && !/^\s*</.test(text) ? { url, css: text } : { url }; } catch { return { url }; }
  };
  const said = await Promise.all(urls.map(ask)), here = said.filter((x) => x.css), gone = said.filter((x) => x.gone).map((x) => x.url);
  if (here.length + gone.length !== urls.length) return null;
  const more = (await Promise.all((gone.length ? shorterUrls(urls) : siblingUrls(urls, modeNames(ROOT, cfg))).map(ask))).filter((x) => x.css);
  const names = (l) => l.map((u) => u.split(/[?#]/)[0].split('/').pop()).join(', ');
  if (gone.length) {
    if (kept && !kept.gone) writeFileSync(keptPath(at), keptOf(kept.files, { gone }));
    const now = [...here, ...more].map((x) => x.url);
    return { changed: [], gone, found: now, line: `⚠️  Your token stylesheets are published another way now: ${gone.length} of ${urls.length} ${gone.length === 1 ? 'is' : 'are'} gone (${names(gone)})${now.length ? `, and ${names(now)} ${now.length === 1 ? 'answers' : 'answer'}` : ''}. Nothing was taken: ${file} still has the last values, and Download tokens gives none of your own files until it is taken again.\nNEXT: ask the person whether the change is meant. If it is, run rms-design-system-engine --refresh-token-css ${now.length ? now.join(' ') : '<the new addresses>'}` };
  }
  const files = [...here, ...more], merged = mergeHosted(files).css, same = merged === css;
  if (same && kept && !kept.gone && kept.files?.length === files.length && files.every((f, i) => f.css === kept.files[i].css)) return null;
  writeFileSync(at, merged); writeFileSync(keptPath(at), keptOf(files));
  const changed = changedVars(css, merged);
  if (!changed.length && !more.length) return null;
  return { changed, gone, found: more.map((x) => x.url), line: `🎨 The published token stylesheets changed, and ${file} has them now: ${[changed.length ? `${changed.length} token${changed.length === 1 ? '' : 's'} (${changed.slice(0, 6).join(', ')}${changed.length > 6 ? ', …' : ''})` : '', more.length ? `${more.length === 1 ? 'a new stylesheet' : `${more.length} new stylesheets`} (${names(more.map((x) => x.url))})` : ''].filter(Boolean).join(' and ')}.` };
}

// The tokens whose value is not the same in two merged files, in any mode, those added and removed included.
function changedVars(was, now) {
  const read = (css) => { const out = new Map(); for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const [, n, v] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) out.set(`${n} ${sel.trim()}`, v.trim()); return out; };
  const a = read(was), b = read(now); return [...new Set([...a.keys(), ...b.keys()].filter((k) => a.get(k) !== b.get(k)).map((k) => k.split(' ')[0]))].sort();
}

// What every run checks: the token stylesheets the setup named are on disk. The engine's own file it takes again; one
// a person named it cannot. → { lines, stop }
export async function themeCssOnRun(ROOT, cfg, { offline = false, fetchImpl, retake = retakeHosted } = {}) {
  // A system that builds its tokens from Figma (build: true) names the file they will be written into, which is not
  // there until they are: the gate for that file says so itself and lists what to write, so a run is never stopped
  // for it.
  if (cfg?.build === true) return { lines: [], stop: false };
  const gone = missingThemeCss(ROOT, cfg);
  if (!gone.length) { const said = offline ? null : await checkHosted(ROOT, cfg, { fetchImpl }).catch(() => null); return { lines: said ? [said.line] : [], stop: false }; }
  const lines = [], left = [];
  for (const p of gone) {
    if (p !== HOSTED_FILE) { left.push(p); continue; }
    if (offline) { lines.push(`⚠️  ${p} is not here, and this run reads nothing over the network: the token values it holds are missing from every comparison.`); left.push(p); continue; }
    const r = await retake(ROOT, cfg, { fetchImpl });
    lines.push(r.line);
    if (!r.ok) left.push(p);
  }
  if (!left.length) return { lines, stop: false };
  lines.push(`❌ The design tokens are read from ${left.join(', ')} (ds-config.json → paths.themeCSS), and ${left.length === 1 ? 'that file is not here' : 'those files are not here'}. Nothing is measured against nothing: every token would read as undeclared and every component as different from Figma.`);
  lines.push(`NEXT: tell the person which file is missing and that nothing was measured; ask whether to take it again from where their tokens are hosted (rms-design-system-engine --refresh-token-css <url>, which keeps the address), or to point paths.themeCSS at the file that declares their tokens.`);
  return { lines, stop: true };
}
