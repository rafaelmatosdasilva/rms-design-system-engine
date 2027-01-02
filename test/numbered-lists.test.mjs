// A numbered list of the control center keeps its numbers in line with the text around it (stepsHTML, .cc-steps): the
// browser's own numbers hang outside the list, over its padding or out of the box it is in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connectCDP, findChrome, launchChrome, openPage } from '../lib/cdp.mjs';
import { tempDir } from './helpers.mjs';

const at = (d) => new URL(`../templates/control-center/${d}/`, import.meta.url);
const read = (d, ext) => readdirSync(at(d)).filter((f) => f.endsWith(ext)).map((f) => ({ f, text: readFileSync(new URL(f, at(d)), 'utf8') }));
const css = read('css', '.css').map((x) => x.text.replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');

test('every ordered list is stepsHTML, or one whose style takes the browser\'s numbers off', () => {
  const faults = [], bare = (cls) => new RegExp(`\\.${cls}(?![\\w-])[^{},]*\\{[^}]*list-style: none`).test(css);
  for (const { f, text } of read('js', '.js')) for (const m of text.matchAll(/<ol\b([^>]*)>|createElement\(['"]ol['"]\)/g)) {
    const cls = (/class="([^"]+)"/.exec(m[1] ?? '')?.[1] ?? '').split(/\s+/).filter(Boolean);
    if (!cls.some(bare)) faults.push(`${f}: ${m[0]} shows the browser's own numbers: use stepsHTML`);
  }
  for (const m of css.matchAll(/([^{}]+)\{[^}]*list-style(?:-type)?:[^;}]*\b(decimal|(?:lower|upper)-(?:roman|alpha|latin))/g)) faults.push(`${m[1].trim()}: numbers the browser draws: use .cc-steps`);
  assert.deepEqual(faults, []);
});

test('each number starts where the text above does, and twelve steps share one edge', { skip: findChrome() ? false : 'no Chrome' }, async () => {
  const fn = /function stepsHTML\(html\) \{.*\}\n/.exec(read('js', '.js').find((x) => x.f === '00-start.js').text)[0], steps = new Function(`${fn}; return stepsHTML;`)();
  const file = join(tempDir('steps-'), 'index.html'), words = Array.from({ length: 12 }, (_, i) => `Step <b>${i + 1}</b> says enough words to take a second line in a narrow box`);
  writeFileSync(file, `<!doctype html><style>:root { --cc-space-xs: 4px; --cc-space-s: 8px; } #box { width: 220px; padding: 16px; font: 16px sans-serif; }\n${css.match(/\.cc-steps[^{}]*\{[^}]*\}/g).join('\n')}</style><div id="box"><p>Above</p>${steps(words)}</div>`);
  const c = await launchChrome(findChrome());
  try {
    const { send, close } = await connectCDP(c.wsUrl), { sessionId } = await openPage(send, `file://${file}`);
    const { result } = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const x = (e) => Math.round(e.getBoundingClientRect().left * 10) / 10, li = [...document.querySelectorAll('.cc-steps > li')];
      const wide = (t) => { const s = document.createElement('span'); s.textContent = t; s.style.cssText = 'position:absolute;font-variant-numeric:tabular-nums'; document.body.append(s); s.style.font = getComputedStyle(li[0]).font; const w = s.getBoundingClientRect().width; s.remove(); return w; };
      return { above: x(document.querySelector('p')), items: [...new Set(li.map(x))], words: [...new Set(li.map((l) => x(l.firstElementChild)))], number: wide('12.') }; })()` }, sessionId);
    const v = result.value; assert.deepEqual(v.items, [v.above], 'the numbers start where the text above does');
    assert.equal(v.words.length, 1, `one edge for the words, not ${v.words}`);
    assert.ok(v.words[0] >= v.above + v.number, `room for the widest number: ${JSON.stringify(v)}`);
    await close?.();
  } finally { await c.close?.(); c.kill?.(); }
});
