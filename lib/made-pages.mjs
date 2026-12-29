// made-pages.mjs - what a tool built and somebody kept in the project, told by what is in it and never by its folder.
//
// The readers of a project's code pass over the folders builds are usually written to (dist, storybook-static, the
// engine's own output). A control center copied anywhere else to be published (public/, published/), or a Storybook
// built under another name, was read as the team's own code: in one project every value the count of hand-written
// values said to fix was in such a copy, and none in the code. Only what the tool wrote is passed over: a folder that
// also holds the team's own files (a site's public/) still has those read.
//
// Two readers still see such a copy, on purpose: what counts as use of a class (a class only a control center applies is
// not dead), and which files exist (a page of the intent layer may name one).
//
//   madeIn(dir, names) → Set of the names in that folder a tool wrote: a whole Storybook build, or a control center's
//                        page, its files and its text for agents, or the project's own token files exported. names: the folder's listing, as names or as entries.
//   leftOutOfGit(root) → Set of the paths a product's own repository leaves out of git: what it builds, never its code.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ASSETS, COUNTS, PAGE_DATA, isOwnFile } from './control-center-files.mjs';
import { OUT_DIR } from './names.mjs';
import { MACHINE_DIR, isMachineFile } from './control-center-machine.mjs';

// The tag a control center keeps its data in, or loads it with, now and under the name the page had before.
const PAGE = /<script\b[^>]*\sid="(?:cc|sg)-data"/;
const HTML = /\.html?$/i;

// Each page is asked by every reader of a run: read once, and again only when it changed.
const asked = new Map();
function isControlCenter(file) {
  let st; try { st = statSync(file); } catch { return false; }
  const key = `${st.size} ${st.mtimeMs}`, had = asked.get(file);
  if (had?.key === key) return had.is;
  let is = false; try { is = st.isFile() && PAGE.test(readFileSync(file, 'utf8')); } catch { /* unreadable: not one */ }
  asked.set(file, { key, is });
  return is;
}
const pagesIn = (dir, names) => names.filter((n) => HTML.test(n) && isControlCenter(join(dir, n)));

// A Storybook build: the frame its stories are drawn in, beside the index that lists them (stories.json before 7).
function isStorybook(dir, names) {
  if (!names.includes('iframe.html')) return false;
  return ['index.json', 'stories.json'].some((f) => {
    if (!names.includes(f)) return false;
    try { const x = JSON.parse(readFileSync(join(dir, f), 'utf8')); return !!x && [x.entries, x.stories].some((l) => l && typeof l === 'object'); } catch { return false; }
  });
}

export function madeIn(dir, listing) {
  const names = listing.map((e) => (typeof e === 'string' ? e : e.name));
  if (isStorybook(dir, names)) return new Set(names);
  const pages = pagesIn(dir, names);
  const made = new Set(pages);
  // The project's own token files as --export-tokens wrote them, under own/ beside the list of what it wrote: copies.
  if (names.includes('own') && existsSync(join(dir, OUT_DIR, 'export', 'written.json'))) made.add('own');
  if (pages.length) for (const n of names) if (isMachineFile(n) || isOwnFile(n)) made.add(n);
  // A folder a control center keeps beside its page: only the names it writes there, and only with the page above it.
  const here = basename(dir), own = names.filter((n) => (here === ASSETS && isOwnFile(`${ASSETS}/${n}`)) || (here === MACHINE_DIR && isMachineFile(`${MACHINE_DIR}/${n}`)) || (here === PAGE_DATA && n === COUNTS));
  if (own.length) {
    const up = dirname(dir);
    let beside = []; try { beside = readdirSync(up); } catch { /* none */ }
    if (pagesIn(up, beside).length) for (const n of own) made.add(n);
  }
  return made;
}

// What a product checked out beside the system builds and keeps out of its repository (a web app written to web/, with
// the system's own styles written into the page). Read as the product's code, every style of the system in it was said
// to be the product changing the system. Only for a folder that is a repository of its own: a folder inside another
// one, or one git cannot answer for, leaves nothing out. Asked once a run, and never through
// what a git hook says of another repository.
const leftOut = new Map();
export function leftOutOfGit(root) {
  const at = resolve(root);
  if (!leftOut.has(at)) {
    let out = [];
    if (existsSync(join(at, '.git'))) try {
      out = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'], { cwd: at, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
    } catch { /* no git here: nothing is known to be left out */ }
    leftOut.set(at, new Set(out.map((f) => resolve(at, f))));
  }
  return leftOut.get(at);
}
