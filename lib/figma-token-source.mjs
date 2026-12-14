// figma-token-source.mjs - which FIGMA_TOKEN a run sends, and where another one waits.
//
// A run takes FIGMA_TOKEN from the environment first and from a .env file (the project's, then the folder above it)
// only when the environment has none. A team that put a new token in .env while an old one was still exported in its
// shell saw "rejected by Figma (invalid or expired)" on every build, and knew its token was good: the run never sent
// it. A rejected token is now said with where it came from and the last four characters of each one found, never the
// token itself.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const FROM_FILE = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m;

// → { sent: { where, token } | null, others: [{ where, token }] }: where is 'the environment', '.env' or '../.env'.
export function figmaTokenSources(ROOT, env = process.env, read = (f) => readFileSync(f, 'utf8')) {
  const found = [];
  const fromEnv = String(env.FIGMA_TOKEN ?? '').trim();
  if (fromEnv) found.push({ where: 'the environment', token: fromEnv });
  for (const [dir, where] of [[ROOT, '.env'], [dirname(ROOT), '../.env']]) {
    let text = null;
    try { text = read(join(dir, '.env')); } catch { /* none here */ }
    const m = text && FROM_FILE.exec(text);
    if (m) found.push({ where, token: m[1].trim() });
  }
  return { sent: found[0] ?? null, others: found.slice(1) };
}

// The last four characters: enough to tell two tokens apart, never enough to use one.
export const tokenEnd = (t) => `…${String(t).slice(-4)}`;

// The lines under "rejected by Figma": the one sent, and each other one found, the same or not.
export function rejectedTokenLines({ sent, others }) {
  if (!sent) return [];
  const lines = [`The one sent is from ${sent.where} (ends ${tokenEnd(sent.token)}).`];
  for (const o of others) {
    lines.push(o.token === sent.token
      ? `${o.where} holds the same one.`
      : `${o.where} holds another (ends ${tokenEnd(o.token)}), not sent while ${sent.where} has one: if that is the good one, remove the old one from ${sent.where}.`);
  }
  return lines;
}
