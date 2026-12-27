// theme-editor.mjs - the themes the style guide's theme editor starts from (templates/control-center/js/36-theme-editor.js).
//
// The editor makes a new theme of the system in the page: tokens over the system, never a change to its code. A theme it
// saves is kept in that browser and as a file, <name>.theme.json, in the person's own themes folder: one subfolder per
// system (<folder>/<system>/), kept apart from the system's project and from the engine, so nothing a person tries
// lands in a repository by accident. The next build reads that folder back into the page, with the team's themes store
// (stores.themes, read into the engine's own folder) first, so a theme a colleague made is there too.
//
//   systemSlug(cfg)             → the system's name as a folder name (Acme DS → acme-ds)
//   themesFolder(cfg)           → the person's themes folder (controlCenter.themes, else THEMES_HOME), ~ as written
//   ownThemeDirs(ROOT, cfg)     → the folders this person keeps theme files in, for this system: the themes folder's
//                                 and each control center module's data folder's (a module of a team's own keeps its data so)
//   readThemes(dirs)            → every theme in them, once each: by its id, else by its file name; the first folder wins
//   madeThemes(ROOT, cfg, opts) → those the page is given: the team's store first, then the person's own folder
//   madeKept(ROOT, cfg, opts)   → { id: { name, base, log } } of them, for Activity to say when one is gone; null when a
//                                 folder is not on this computer (a pipeline has none), so none is ever said gone for that
//   editorData(ROOT, cfg, opts) → what the page's editor reads: { system, folder, files, me } (opts.storeDir: the team's
//                                 store; me: who builds the page on their own computer, null in a pipeline)

import { controlCenterOf } from './old-names.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { SKILL } from './names.mjs';
import { slashed } from './shown-path.mjs';
import { decidedBy } from './decided-by.mjs';
import { runOf } from './who-did-it.mjs';

// Each person's own, outside every project: beside the engine's other files of this computer.
export const THEMES_HOME = `~/.claude/${SKILL}-themes`;

export const systemSlug = (cfg = {}) => String(cfg.name || 'system').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'system';
const home = (ROOT, p) => resolve(ROOT, String(p).replace(/^~(?=$|\/)/, homedir()));
export const themesFolder = (cfg = {}) => (typeof controlCenterOf(cfg)?.themes === 'string' && controlCenterOf(cfg).themes.trim()) || THEMES_HOME;

export function ownThemeDirs(ROOT, cfg = {}) {
  const sys = systemSlug(cfg);
  const modules = (Array.isArray(controlCenterOf(cfg)?.modules) ? controlCenterOf(cfg).modules : []).map((m) => (m && typeof m === 'object' && m.data ? home(ROOT, m.data) : join(home(ROOT, m && typeof m === 'object' ? m.path : m), 'data')));
  return [...new Set([home(ROOT, themesFolder(cfg)), ...modules].map((d) => join(d, sys)))];
}

export function readThemes(dirs) {
  const readDir = (d) => { try { return readdirSync(d).filter((f) => /\.json$/i.test(f)).sort().map((f) => { try { return { file: f, ...JSON.parse(readFileSync(join(d, f), 'utf8')) }; } catch { return null; } }).filter((t) => t && typeof t === 'object'); } catch { return []; } };
  const out = [], seen = new Set();
  for (const d of dirs) for (const x of readDir(d)) { const k = x.id ? `id:${x.id}` : `file:${x.file}`; if (!seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
}

const dirsOf = (ROOT, cfg, storeDir) => [...(storeDir ? [storeDir] : []), join(home(ROOT, themesFolder(cfg)), systemSlug(cfg))];
export const madeThemes = (ROOT, cfg = {}, { storeDir = null } = {}) => readThemes(dirsOf(ROOT, cfg, storeDir));
export function madeKept(ROOT, cfg = {}, { storeDir = null } = {}) {
  if (!dirsOf(ROOT, cfg, storeDir).every((d) => existsSync(d))) return null;
  return Object.fromEntries(madeThemes(ROOT, cfg, { storeDir }).filter((t) => t.id && t.name).map((t) => [t.id, { name: t.name, base: t.base ?? '', log: Array.isArray(t.log) ? t.log : [] }]));
}

// The folder is said in the page as written (~ for the home folder), never as this computer's full path: the page is
// published for the team.
export function editorData(ROOT, cfg = {}, { storeDir = null } = {}) {
  const folder = slashed(themesFolder(cfg).replace(homedir(), '~'));   // said with forward slashes on every system
  const files = madeThemes(ROOT, cfg, { storeDir });
  // Not shown on a built page while the editor is Coming soon on the features page: a page built for showing it (the
  // demo) turns it on in this data block (enabled: true).
  return { enabled: false, system: systemSlug(cfg), folder, files, me: runOf() ? null : decidedBy(ROOT) };
}
