// A theme read from Figma, opened filled in: --export-tokens "<Figma link>" --as theme --open "<the control center's
// address>". The control center is a page, and a page can neither read a Figma file's variables nor start a program, so
// the engine reads the file and opens that page with what it read. The values travel after the # of the address, which a
// browser keeps to itself and sends to no server. The page reads them as it reads a tokens file a person chose
// (36-a-read-a-tokens-file.js), and nothing is made until the person makes the theme.
//   pageAsked(address)                       → the address as it is opened, without its own #, or null for one that is no page
//   pageWith(page, { name, text })           → that address with the tokens in it
//   openInFigma(fileKey, { run })            → the linked file opened in Figma Desktop
//   themeDir(fileKey)                        → where the files go when no folder is named: the computer's temporary folder
//   openTheme({ page, name, text, dir, run }) → { ok, file } | { ok: false, file, why }   the file: a page that leads there
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

export const THEME_IN_LINK = 'theme-read';

export function pageAsked(address) {
  let u; try { u = new URL(String(address ?? '')); } catch { return null; }
  if (!['file:', 'http:', 'https:'].includes(u.protocol)) return null;
  u.hash = ''; return u.href;
}

export const pageWith = (page, { name = '', text }) => `${page}#themes?${THEME_IN_LINK}=${gzipSync(JSON.stringify({ name, tokens: JSON.parse(text) })).toString('base64url')}`;

export const themeDir = (fileKey) => join(tmpdir(), 'rms-design-system-engine', `theme-${fileKey}`);

// The program each system opens a file, or Figma's own link, with. The file is the engine's own, so what is opened never
// holds the address.
const opener = (file, platform) => (platform === 'darwin' ? ['open', [file]] : platform === 'win32' ? ['explorer.exe', [file]] : ['xdg-open', [file]]);

// The file the link names, opened in Figma Desktop, which figma-cli reads the file in front of. → whether it was asked to.
export function openInFigma(fileKey, { platform = process.platform, run = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore', timeout: 20000 }) } = {}) {
  const r = run(...opener(`figma://file/${fileKey}`, platform)); return !(r?.error || (r?.status && platform !== 'win32'));
}

export function openTheme({ page, name, text, dir, platform = process.platform, run = (cmd, args) => spawnSync(cmd, args, { stdio: 'ignore', timeout: 20000 }) }) {
  // By a page that leads there: a computer's own way to open a file drops what follows its #.
  const to = JSON.stringify(pageWith(page, { name, text })).replace(/</g, '\\u003c'), file = join(dir, 'open-theme.html');
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>New theme</title><script>location.replace(${to})</script>\n`);
  const [cmd, args] = opener(file, platform), r = run(cmd, args);
  // Explorer answers 1 when it opened the file.
  return r?.error || (r?.status && platform !== 'win32') ? { ok: false, file, why: r.error?.code === 'ENOENT' ? `${cmd} is not on this computer` : `${cmd} could not open it` } : { ok: true, file };
}
