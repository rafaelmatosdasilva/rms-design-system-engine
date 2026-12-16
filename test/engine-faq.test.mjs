import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ENGINE_FAQ, faqLines, faqAnswers, answerLines, askedWords, DOCS_BASE } from '../lib/engine-faq.mjs';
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

const asks = (text) => faqAnswers(text).map((f) => f.q);

test('every entry is found by its own question and by each other way people ask it', () => {
  const missed = [];
  for (const f of ENGINE_FAQ) for (const way of [f.q, ...(f.also ?? [])]) if (faqAnswers(way, { limit: 1 })[0] !== f) missed.push(`${way} → ${faqAnswers(way, { limit: 1 })[0]?.q}`);
  assert.deepEqual(missed, []);
});

test('a question is found however it is worded, and a message that asks two things gets both answers', () => {
  const UNUSED = 'Does it flag tokens nothing uses?', NEAR = 'Does it flag near duplicates?';
  for (const q of ['does the engine flag unused tokens?', 'can it find dead tokens', 'which tokens are never used?', 'is there a check for variables nothing references', 'do you catch orphan variables',
    'Does the engine flag UNUSED Tokens', 'o motor apanha tokens que ninguém usa?', 'há alguma verificação para tokens sem uso?', 'tokens não usados']) assert.deepEqual(asks(q), [UNUSED], q);
  for (const q of ['does it flag near duplicates?', 'are duplicate tokens flagged?', 'does the engine catch colors that look the same', 'is there a check for two tokens with the same value',
    'which of two similar grays is the right one', 'what about close numbers?', 'does the engine detect redundant tokens', 'o motor deteta cores parecidas?', 'tokens quase iguais']) assert.deepEqual(asks(q), [NEAR], q);
  // The question inside a paragraph, with a second one beside it.
  assert.deepEqual(asks('The check I would want first is a boring one: tokens that exist but nobody uses. At that size people keep asking which of two similar greys is the right one. Does the engine flag near duplicates too, or only values that drift from code?'), [UNUSED, NEAR]);
  // Two questions that differ only in how they open are two questions, and what nothing answers gets nothing.
  assert.deepEqual(asks('when does it check'), ['How often do the checks run?']);
  assert.deepEqual(asks('what does the engine check?'), []);
  assert.deepEqual(asks('does the engine bake bread?'), []);
  assert.deepEqual(asks(''), []);
  assert.deepEqual(askedWords('Does the engine flag unused Colors and grays?'), ['flag', 'unused', 'colour', 'grey']);
});

test('an answer at the terminal is the question, the answer, its points and its link', () => {
  const f = ENGINE_FAQ.find((x) => x.q === 'Does it flag near duplicates?');
  const lines = answerLines(f);
  assert.equal(lines[0], f.q);
  assert.equal(lines[1], f.a);
  assert.ok(lines.slice(2, -1).every((l) => l.startsWith('- ')) && lines.length === 3 + f.more.length);
  assert.equal(lines.at(-1), `Read more: ${DOCS_BASE}audit.md#in-your-tokens-and-themes`);
});
