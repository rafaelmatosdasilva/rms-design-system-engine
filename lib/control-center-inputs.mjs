// control-center-inputs.mjs - what the control center is built from must be there, or the page is not built.
//
// A page built without them is worse than no page: it is a page people believe. Without the Figma capture every
// component reads as one only the code has, the playground draws what nothing was compared against, and the parity
// figures are of nothing. Without the logo and the fonts the page is the team's in name only.
//
// The difference that matters, and the reason this is not one rule: a system with no Figma at all is a project the
// engine supports, and its page is honestly built from the code alone. A system whose setup *names* a store for its
// Figma capture and whose capture is not here has lost it on the way - a token that may not read it, a first run
// before anyone refreshed - and building then says things that are not true.
//
// What this does NOT judge: whether the font files cover the family the tokens name. The build settles that later
// with everything it needs to be right - it looks for every family the page names in the system's own files, then on
// the font services, and says which was found nowhere (font-embed.mjs). A check here could only count files in a
// folder, which says nothing: a system whose tokens name a web font keeps no files at all and draws perfectly. The
// fault the owner cares about - text in the browser's own face because the tokens were never read - is caught where
// it happens, by the stylesheet guard that runs before this one (token-css.mjs).
//
//   missingFigma(ROOT, cfg)        → the snapshots a setup names a store for and are not here
//   missingBrandFiles(ROOT, cfg)   → { logo, fonts }: what the setup names and is not on disk
//   takeBrandFiles(ROOT, cfg, …)   → the logo and the fonts fetched from the store that holds them
//   inputsOnRun(ROOT, cfg, …)      → { lines, stop }: said, taken where it can be, stopped where it must
import { controlCenterOf } from './old-names.mjs';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';

// Where a store keeps what no repository the engine reads carries: the logo and the font files. The page embeds both,
// so every person who builds needs them, and nobody's computer is where they should live.
export const SETUP_PATH = 'setup';
// Where the team's logo is kept on this computer when the setup names none of its own: in the engine's own folder,
// taken from the store's setup/ folder by a run that reads the network, so a quick build (which reads nothing) has it too.
export const STORE_LOGO = '.design-system-engine-out/setup/logo.svg';
// The logo the page shows: the one the setup names, else the store's copy kept here. Never another system's mark.
export const logoOf = (cfg) => (controlCenterOf(cfg)?.logo ? String(controlCenterOf(cfg).logo) : STORE_LOGO);

// The icon the control center has once installed as an app (Chrome's Install, a phone's home screen): the control
// center's own, the same for every system, drawn here as SVG (the engine keeps no image file), or a square PNG of the
// system's that controlCenter.installIcon names. Chrome offers to install a page only when its manifest names an icon it
// can use (an SVG, or a square PNG of 144 pixels or more), so a named one that would not do is said, with why, and the
// control center's own is used. An SVG installs from Chrome on a computer, and a phone's Chrome needs a PNG.
// → { icon: { src, sizes, type }, file, why?, named? }   why: what was wrong with the one named
export const INSTALL_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" fill="none"><rect width="512" height="512" fill="#111111"/><g opacity="0.16" stroke="white" stroke-width="25.1964"><path d="M254.759 450.156L372.008 382.462C387.563 373.481 397.145 356.884 397.145 338.923L397.145 203.535C397.145 185.574 387.563 168.978 372.008 159.997L254.759 92.3033C239.204 83.3227 220.04 83.3227 204.485 92.3033L87.2357 159.997C71.681 168.978 62.0989 185.574 62.0989 203.536L62.0989 338.923C62.0989 356.884 71.681 373.481 87.2357 382.462L204.485 450.156C220.04 459.136 239.204 459.136 254.759 450.156Z"/><path d="M307.515 419.697L424.764 352.003C440.319 343.022 449.901 326.426 449.901 308.464L449.901 173.077C449.901 155.116 440.319 138.519 424.764 129.538L307.515 61.8444C291.96 52.8639 272.796 52.8639 257.241 61.8444L139.992 129.538C124.437 138.519 114.855 155.116 114.855 173.077L114.855 308.465C114.855 326.426 124.437 343.022 139.992 352.003L257.241 419.697C272.796 428.677 291.96 428.677 307.515 419.697Z"/></g><path d="M311.798 212.411C317.893 215.931 321.648 222.434 321.648 229.473L321.648 282.528C321.648 289.566 317.893 296.07 311.798 299.59L265.851 326.117C259.755 329.636 252.245 329.636 246.15 326.117L200.203 299.59C194.107 296.07 190.352 289.566 190.352 282.528L190.352 229.473C190.352 222.434 194.107 215.931 200.203 212.411L246.15 185.884C252.245 182.365 259.755 182.365 265.851 185.884L311.798 212.411Z" fill="#111111" stroke="white" stroke-width="25.7674"/><line x1="255.786" y1="185.866" x2="255.786" y2="325.594" stroke="white" stroke-width="25.7675"/></svg>';
const OWN_ICON = { icon: { src: `data:image/svg+xml;base64,${Buffer.from(INSTALL_ICON_SVG).toString('base64')}`, sizes: 'any', type: 'image/svg+xml' }, file: 'the control center\'s own' };
export const INSTALL_ICON_MIN = 144;
const pngIcon = (path) => {
  let bytes;
  try { bytes = readFileSync(path); } catch { return { why: 'not found' }; }
  // A PNG: its signature, then its IHDR chunk with the width and the height.
  if (bytes.length < 24 || bytes.readUInt32BE(0) !== 0x89504e47 || bytes.toString('latin1', 12, 16) !== 'IHDR') return { why: 'not a PNG' };
  const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
  if (w !== h) return { why: `${w}×${h}, not square` };
  if (w < INSTALL_ICON_MIN) return { why: `${w}×${h}, smaller than ${INSTALL_ICON_MIN}×${INSTALL_ICON_MIN}` };
  return { icon: { src: `data:image/png;base64,${bytes.toString('base64')}`, sizes: `${w}x${h}`, type: 'image/png' } };
};
export function installIconOf(ROOT, cfg) {
  const named = controlCenterOf(cfg)?.installIcon ? String(controlCenterOf(cfg).installIcon) : null;
  const theirs = named ? pngIcon(resolve(ROOT, named)) : null;
  if (theirs?.icon) return { ...theirs, file: named };
  return { ...OWN_ICON, ...(theirs ? { why: theirs.why, named } : {}) };
}

const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return null; } };

// The Figma capture a page is built from. Only what the page actually reads: its variables (the tokens), its structure
// (each component's layers and box) and the values each variant draws.
export function figmaSnapshots(cfg) {
  return [
    cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json',
    cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json',
  ];
}

// → the snapshot files that are not here. A file of nothing ({}) counts as not here: it is what a failed read leaves.
export function missingFigma(ROOT, cfg) {
  return figmaSnapshots(cfg).filter((p) => {
    const t = read(resolve(ROOT, p));
    if (t == null) return true;
    try { const j = JSON.parse(t); return !Object.keys(j).filter((k) => !k.startsWith('_')).length; } catch { return true; }
  });
}

// What the setup names for the page's own identity, and whether it is on disk. fonts: the folder, empty or absent.
// stored: the setup names a store, so a setup that names no logo of its own takes the store's (logoOf).
export function missingBrandFiles(ROOT, cfg, { stored = false } = {}) {
  const logo = controlCenterOf(cfg)?.logo ? String(controlCenterOf(cfg).logo) : stored ? STORE_LOGO : null;
  const fontDir = cfg.paths?.fonts ?? 'fonts';
  const fontFiles = (() => { try { return readdirSync(resolve(ROOT, fontDir), { recursive: true }).filter((f) => /\.(woff2?|ttf|otf)$/i.test(String(f))); } catch { return []; } })();
  return {
    logo: logo && !existsSync(resolve(ROOT, logo)) ? logo : null,
    fonts: fontFiles.length ? null : fontDir,
  };
}

// The logo and the fonts taken from the store that keeps them (its setup/ folder), into where the setup names them.
// → { took: [paths written], why: a line when the store has nothing to give }
export async function takeBrandFiles(ROOT, cfg, want, { stores = null } = {}) {
  const st = stores ?? await import('./stores.mjs');
  const place = st.storesOf(cfg).controlCenter?.read ?? st.storesOf(cfg).controlCenter?.write ?? st.storesOf(cfg).snapshots?.read ?? null;
  if (!place?.gitlab) return { took: [], why: 'no store holds them' };
  const api = st.gitlabApi(ROOT, place);
  if (api?.error) return { took: [], why: api.error };
  const tree = [];
  for (let page = 1; page <= 10; page++) {
    const r = await api.get(`/repository/tree?path=${encodeURIComponent(SETUP_PATH)}&recursive=true&per_page=100&page=${page}`);
    if (!r.ok) return { took: [], why: `the store answered ${r.status} for ${SETUP_PATH}/` };
    const items = await r.json();
    for (const it of items ?? []) if (it.type === 'blob') tree.push(it.path);
    if (!items || items.length < 100) break;
  }
  const took = [];
  const grab = async (from, to) => {
    const r = await api.get(`/repository/files/${encodeURIComponent(from)}/raw`);
    if (!r.ok) return;
    mkdirSync(dirname(resolve(ROOT, to)), { recursive: true });
    writeFileSync(resolve(ROOT, to), Buffer.from(await r.arrayBuffer()));
    took.push(to);
  };
  if (want.logo) { const f = tree.find((p) => /\/logo\.svg$/i.test(p)); if (f) await grab(f, want.logo); }
  if (want.fonts) for (const f of tree.filter((p) => /\.(woff2?|ttf|otf)$/i.test(p))) await grab(f, join(want.fonts, basename(f)));
  return { took, why: took.length ? null : `${SETUP_PATH}/ holds no logo or fonts` };
}

// What every control center build asks before it builds. → { lines, stop }
export async function inputsOnRun(ROOT, cfg, { offline = false, take = takeBrandFiles } = {}) {
  const lines = [];
  // The Figma capture. A setup that names a store for it says the capture exists: not having it is losing it, never
  // a system without Figma. One that names no store is a project built from its code, and its page says so honestly.
  const gone = missingFigma(ROOT, cfg);
  if (gone.length) {
    const { storesOf } = await import('./stores.mjs');
    const named = !!storesOf(cfg).snapshots?.read;
    if (named) {
      lines.push(`❌ The Figma capture is not here (${gone.join(', ')}), and this setup reads it from a store. Built without it, every component reads as one only the code has, the playground draws what nothing was compared against, and the parity figures are of nothing.`);
      lines.push('NEXT: tell the person the page was not built and why; the capture comes from the store on every run, so this is an access or a network answer - rms-design-system-engine --store says what GitLab allows.');
      return { lines, stop: true };
    }
    lines.push(`ℹ️  No Figma capture here (${gone.join(', ')}) and no store named for one: the page is built from the code alone, and says so.`);
  }
  // The logo and the fonts the page embeds. A page without them is plain, not untrue, so they are taken where a store
  // holds them and never stopped for. The store's setup/ folder is the only shared copy: nobody's computer is where
  // the team's logo and licensed font files should live.
  const { storesOf } = await import('./stores.mjs');
  const stored = !!(storesOf(cfg).controlCenter?.read ?? storesOf(cfg).controlCenter?.write ?? storesOf(cfg).snapshots?.read)?.gitlab;
  const want = missingBrandFiles(ROOT, cfg, { stored });
  if (want.logo || want.fonts) {
    if (offline) lines.push(`⚠️  ${[want.logo, want.fonts].filter(Boolean).join(' and ')} not here, and this run reads nothing over the network: the page is built without them.`);
    else {
      // A host that refuses the connection, or that this computer cannot find, throws: said in one line, and the page is
      // built without them. Left to the caller, it took every line said here with it, and the page lost its logo in silence.
      const r = await take(ROOT, cfg, want).catch(() => null);
      if (!r) { lines.push(`⚠️  ${[want.logo, want.fonts].filter(Boolean).join(' and ')} not here, and the store that holds them could not be reached: the page is built without them.`); return { lines, stop: false }; }
      if (r.took.length) lines.push(`🎨 Taken from the store for this page: ${r.took.length === 1 ? r.took[0] : `${r.took.length} files (${[want.logo && 'the logo', want.fonts && 'the fonts'].filter(Boolean).join(', ')})`}.`);
      // Only the logo is named as missing. Font files are not: the build looks for every family the page names in the
      // system's files and on the font services, and says which was found nowhere - a judgement no count of files in a
      // folder can make, and one that is wrong far more often than it is right.
      const left = missingBrandFiles(ROOT, cfg, { stored });
      if (left.logo && controlCenterOf(cfg)?.logo) lines.push(`⚠️  The page is built without a logo (${left.logo}): ${r.why ?? 'the store has none'}. Put it in the store's ${SETUP_PATH}/ folder and every person who builds gets it.`);
    }
  }
  return { lines, stop: false };
}
