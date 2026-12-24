// Proof only, never merged: the large Vue library's build, page and accessibility pass, a time on every line.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const E = dirname(dirname(fileURLToPath(import.meta.url)));
const { NODE24_LIMIT, awkwardVue } = await import(pathToFileURL(join(E, 'test/awkward.mjs')).href);
const { CHROME, copy } = await import(pathToFileURL(join(E, 'test/awkward-run.mjs')).href);
const t0 = Date.now(); const s = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
const dir = copy('harbor-ds', 'vue', 'aw-time-'); awkwardVue(dir);
console.log(s(), 'fixture written', dir);
await new Promise((res) => {
  const c = spawn(process.execPath, [join(E, 'lib/audit.mjs'), '--control-center', '--no-publish', '--no-a11y-bake'], { cwd: dir, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME, DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE: String(NODE24_LIMIT), DESIGN_SYSTEM_ENGINE_PAGES_MS: '60000' } });
  let buf = ''; const line = (d, tag) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) console.log(s(), tag, l.slice(0, 150)); } };
  c.stdout.on('data', (d) => line(String(d), '|')); c.stderr.on('data', (d) => line(String(d), '!'));
  c.on('close', (code) => { console.log(s(), 'build ended, status', code); res(); });
});
{
  const { launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import(pathToFileURL(join(E, 'lib/cdp.mjs')).href);
  const f = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const c = await launchChrome(CHROME);
  try { const { send, close } = await connectCDP(c.wsUrl); const { sessionId } = await openPage(send, pathToFileURL(f).href + '#components'); await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 1200 }); close(); } finally { c.kill(); }
  console.log(s(), 'page opened and loaded');
}
const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
const { bakeA11y } = await import(pathToFileURL(join(E, 'lib/control-center-bake.mjs')).href);
const b = await bakeA11y(file, { jobs: 2, timeoutMs: 90000 });
console.log(s(), 'a11y bake ended, dead', b.dead, 'errors', (b.errors || []).length);
console.log('DIR', dir);
process.exit(0);
