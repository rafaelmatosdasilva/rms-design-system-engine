import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ENGINE_FAQ, faqLines, DOCS_BASE } from '../lib/engine-faq.mjs';
import { machineIndex } from '../lib/control-center-machine.mjs';

const slug = (h) => h.trim().toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-');
const anchorsOf = (file) => new Set([...readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8').matchAll(/^#+ (.+)$/gm)].map((m) => slug(m[1])));

test('every answer links a docs section that exists', () => {
  const bad = ENGINE_FAQ.filter((f) => { const [file, anchor] = f.doc.split('#'); return !anchor || !anchorsOf(file).has(anchor); }).map((f) => `${f.q} → ${f.doc}`);
  assert.deepEqual(bad, []);
});

test('each entry is one question, answered first, with no request to type and no stage', () => {
  const qs = new Set();
  for (const f of ENGINE_FAQ) {
    assert.match(f.q, /^[A-Z].*\?$/, f.q);
    assert.ok(!qs.has(f.q.toLowerCase()), `asked twice: ${f.q}`); qs.add(f.q.toLowerCase());
    assert.ok(f.a && f.a.length < 200, `answer too long: ${f.q}`);
    assert.ok((f.more ?? []).length <= 3, `more than three points: ${f.q}`);
    const all = [f.a, ...(f.more ?? [])].join(' ');
    // The features page is the one list of requests, and the one place a part's stage is said.
    assert.doesNotMatch(all, /\/rms-design-system-engine\b/, f.q);
    assert.doesNotMatch(all, /\b(coming soon|early development|ready to use)\b/i, f.q);
  }
});

test('the published index carries the questions, each linking its section', () => {
  const text = machineIndex({ title: 'Acme', components: [{ name: 'widgetPanel' }] });
  assert.match(text, /\n## Questions about the engine\n/);
  for (const f of ENGINE_FAQ) assert.ok(text.includes(`**${f.q}**`), f.q);
  assert.equal(faqLines().filter((l) => l.startsWith('- **')).length, ENGINE_FAQ.length);
  assert.ok(faqLines().every((l) => !l.startsWith('- **') || l.includes(`](${DOCS_BASE}`)));
});
