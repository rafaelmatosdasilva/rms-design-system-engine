// reason-history.mjs - the reasons a team wrote down everywhere except where agents read.
//
// Somebody darkens a border and writes why in the commit. Somebody else explains a spacing step in the pull request
// that changed it. A designer answers "why is this 700?" in a Figma comment. Every one of those is a decision, and
// none of them is anywhere an agent looks: agents read the contracts and the index, never the log, the pull requests
// or the file's comments. So the reason stays in history, and the next agent undoes the fix it explains.
//
// This reads those three places and offers what it finds, each for a person to accept as a decision
// (decision-home.mjs saveDecision, source `history`). Nothing is ever recorded on the engine's own say: a message is
// evidence that somebody had a reason, not evidence of what the team decided today, and only the person knows which
// of them still holds.
//
// What it is about is never invented: a message counts only when it names something the system has - a token, a
// component or a rule given to this reader - so "fix the header" against a system with no Header matches nothing.
//
//   systemThings(ROOT, cfg)                       → every token and component a message can be about
//   commitReasons(ROOT, { names, since, most })   → entries from the git log
//   pullRequestReasons(ROOT, { names, most })     → entries from merged pull requests (gh, when it is there)
//   figmaCommentReasons(fileKey, token, { names }) → entries from the Figma file's comments
//   figmaVersionReasons(fileKey, token, { names }) → entries from the Figma file's named versions
//   reasonsFound(ROOT, { names, fileKey, figmaToken, since, most })  → all of them, newest first
//
// Each entry is { about, said, by, at, from }, which is what token-reason.mjs reasonsInHistory() reads.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { systemNames } from './intent-layer.mjs';

// Everything of this system a message can be about: its tokens, as they are written in the theme, and its
// components, as the engine knows them. A rule is not a name, so a rule's reason is matched through the component
// whose rule it is - which is where the engine keeps rules, and where a person looks for one.
export function systemThings(ROOT, cfg = {}) {
  const tokens = new Set();
  for (const p of [cfg.paths?.themeCSS, cfg.paths?.tokensCSS].filter(Boolean)) {
    try { for (const [, name] of readFileSync(resolve(ROOT, p), 'utf8').matchAll(/(--[\w-]+)\s*:/g)) tokens.add(name); } catch { /* not there */ }
  }
  try {
    const vars = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotVars || 'figma-variables.snapshot.json'), 'utf8'));
    for (const v of Object.values(vars?.variableScopes ?? {})) if (v?.name) tokens.add(`--${String(v.name).replace(/[/ ]+/g, '-')}`);
  } catch { /* no Figma read yet */ }
  let components = [];
  try { components = systemNames(ROOT, cfg); } catch { /* no capture yet */ }
  return [...tokens, ...components];
}

const gh = (args, ROOT) => { try { return execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 }).trim(); } catch { return ''; } };
const git = (args, ROOT) => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024, timeout: 20000 }); } catch { return ''; } };

// Which of the system's own names a piece of text is about. A token is named as it is written (`--border-strong`);
// a component or a rule by its words, whole, so "Card" does not match "discard".
export function namesIn(text, names = []) {
  const s = String(text ?? '');
  const out = [];
  for (const n of names) {
    const name = String(n ?? '').trim();
    if (!name) continue;
    const hit = name.startsWith('--')
      ? s.includes(name)
      : new RegExp(`(^|[^\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w-]|$)`, 'i').test(s);
    if (hit) out.push(name);
  }
  return [...new Set(out)];
}

// One entry per name a message is about, so a commit that explains two tokens is offered twice, each on its own.
const spread = (about, rest) => about.map((a) => ({ about: a, ...rest }));

// The commits that say why, over the whole project or the files given. `since` is anything git reads ("6 months ago").
export function commitReasons(ROOT, { names = [], since = '2 years ago', most = 400, paths = [] } = {}) {
  const sep = '\x1e';
  const out = git(['log', `--since=${since}`, `--max-count=${most}`, `--pretty=format:%H${sep}%an${sep}%aI${sep}%B${sep}\x1d`, ...(paths.length ? ['--', ...paths] : [])], ROOT);
  const found = [];
  for (const block of out.split('\x1d')) {
    const [hash, by, at, body] = block.replace(/^\n/, '').split(sep);
    if (!hash || !body) continue;
    const about = namesIn(body, names);
    if (about.length) found.push(...spread(about, { said: body.trim(), by: by || null, at: at || null, from: 'a commit' }));
  }
  return found;
}

// The merged pull requests that say why. `gh` is optional, as everywhere else: without it there is one source fewer.
export function pullRequestReasons(ROOT, { names = [], most = 100 } = {}) {
  const raw = gh(['pr', 'list', '--state', 'merged', '--limit', String(most), '--json', 'number,title,body,author,mergedAt'], ROOT);
  let list = [];
  try { list = JSON.parse(raw || '[]'); } catch { return []; }
  const found = [];
  for (const pr of Array.isArray(list) ? list : []) {
    const text = [pr.title, pr.body].filter(Boolean).join('\n');
    const about = namesIn(text, names);
    if (about.length) found.push(...spread(about, { said: text.trim(), by: pr.author?.login ?? null, at: pr.mergedAt ?? null, from: 'a pull request' }));
  }
  return found;
}

// The Figma file's comments. A designer's answer to "why is this 700?" lives here and nowhere else.
export async function figmaCommentReasons(fileKey, token, { names = [], fetchImpl = fetch } = {}) {
  if (!fileKey || !token) return [];
  try {
    const res = await fetchImpl(`https://api.figma.com/v1/files/${fileKey}/comments`, { headers: { 'X-Figma-Token': token }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const found = [];
    for (const c of (await res.json())?.comments ?? []) {
      const about = namesIn(c?.message, names);
      if (about.length) found.push(...spread(about, { said: String(c.message).trim(), by: c.user?.handle ?? null, at: c.created_at ?? null, from: 'a Figma comment' }));
    }
    return found;
  } catch { return []; }
}

// A named version of the Figma file ("darker borders for contrast"): the designer's own words for why a value moved,
// kept by Figma and read by nobody. Who saved it comes with it, as a commit's author does.
export async function figmaVersionReasons(fileKey, token, { names = [], fetchImpl = fetch } = {}) {
  if (!fileKey || !token) return [];
  try {
    const res = await fetchImpl(`https://api.figma.com/v1/files/${fileKey}/versions?page_size=30`, { headers: { 'X-Figma-Token': token }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const found = [];
    for (const v of (await res.json())?.versions ?? []) {
      const text = [v?.label, v?.description].filter(Boolean).join(' - ');
      const about = namesIn(text, names);
      if (about.length) found.push(...spread(about, { said: text.trim(), by: v.user?.handle ?? null, at: v.created_at ?? null, from: 'a Figma version' }));
    }
    return found;
  } catch { return []; }
}

// All of them, newest first, so the person reads what was said most recently about each name before anything older.
export async function reasonsFound(ROOT, { names = [], fileKey = null, figmaToken = null, since, most, paths } = {}) {
  const all = [
    ...commitReasons(ROOT, { names, since, most, paths }),
    ...pullRequestReasons(ROOT, { names }),
    ...await figmaCommentReasons(fileKey, figmaToken, { names }),
    ...await figmaVersionReasons(fileKey, figmaToken, { names }),
  ];
  return all.sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
}
