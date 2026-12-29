// Where a task's work happens is said in one set of words, in every part: the accessibility tasks, the Figma-code
// comparison, the terminal's report and each page of the control center. A place, never a person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WHERE, PLACES, whereSays, placeSaid, stepsByPlace } from '../lib/where.mjs';
import { WCAG_TASKS, tasksFor } from '../lib/wcag21.mjs';
import { A11Y_GUIDE } from '../lib/a11y-check.mjs';
import { plainAction } from '../lib/run-diff.mjs';
import { templateText } from '../lib/control-center-template.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const files = (dir, ext) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name), ext) : ext.test(e.name) ? [join(dir, e.name)] : []));

test('the words are three places, and one for a side still to decide', () => {
  assert.deepEqual(WHERE, { figma: 'In Figma', code: 'In the code', person: 'By hand', both: 'In Figma or in the code' });
  assert.deepEqual(PLACES, ['figma', 'code', 'person']);
  assert.equal(whereSays('something new'), WHERE.both);
});

test('the control center says the engine\'s own words, and its filter lists the same places in the same order', () => {
  const tpl = templateText();
  const at = tpl.indexOf('var WHO = {');
  const page = new Function(tpl.slice(at, tpl.indexOf('function doWhat(', at)) + 'return { WHO: WHO, PLACES: PLACES, placeSaid: placeSaid };')();
  assert.deepEqual(page.WHO, WHERE);
  assert.deepEqual(page.PLACES, PLACES);
  for (const t of ['In Figma, rename it.', 'In the code, set it.', 'Set it in Figma.', '']) assert.equal(page.placeSaid(t), placeSaid(t) ?? '', t);
  assert.equal(tpl.match(/var WHO = \{/g).length, 1, 'one set of words in the page');
  assert.match(tpl, /key: 'who', label: 'Where', order: PLACES\.map/);
});

test('no part brings back words of its own, or a person for a place', () => {
  const OLD = /(?:A designer, in Figma|A developer, in the code|You in Figma|You in the code|You check by hand|A person checks it by hand|Whoever (?:writes the words|owns the flow)|In Figma, by whoever|In the code, by a developer|['">]Who acts['"<]|\bWho acts  )/;
  for (const f of [...files('lib', /\.mjs$/), ...files('templates', /\.(js|css|html|json)$/)]) {
    const line = readFileSync(join(ROOT, f), 'utf8').split('\n').findIndex((l) => OLD.test(l));
    assert.equal(line, -1, `${f}:${line + 1} names a person where the work happens in a place`);
  }
});

test('an accessibility step in Figma never says the code, and the reverse', () => {
  const wrong = { figma: /\bin the code\b/i, code: /\bin Figma\b/i };
  for (const kind of new Set([...Object.keys(WCAG_TASKS), ...Object.keys(A11Y_GUIDE)])) {
    const steps = tasksFor(kind, A11Y_GUIDE[kind]?.fix);
    assert.equal(new Set(steps.map((t) => t.who)).size, steps.length, `${kind}: one task a place`);
    for (const t of steps) if (wrong[t.who]) assert.doesNotMatch(t.todo, wrong[t.who], `${kind}: ${t.who}`);
    for (const t of tasksFor(kind, A11Y_GUIDE[kind]?.fix, { figma: false })) assert.notEqual(t.who, 'figma', `${kind}: a system with no Figma`);
  }
});

test('a difference is in the place its own words open on', () => {
  const lines = [
    'chip padding: Figma 8px, rendered 6px  → in Figma, set it to 6px  [code moved, Figma is behind]',
    'chip padding: Figma 8px, rendered 6px  → set to 8px  [Figma moved, code is behind]',
    'chip padding: Figma 8px, rendered 6px',
    '· chip/background',
    'chip: 2.9:1 (needs 4.5:1)',
    'chip is built differently from the other tag components: its size is in its name (most have a property); check whether it needs showIcon, or keep it as a known exception',
    'chip property "Icon" is named differently from the rest of the system: rename it "Show icon" in Figma',
    'chip: The intent layer says it owes a "loading" state, and Figma has none.',
    'chip: The intent layer says it owes a "loading" state, and the code has none.',
  ];
  let said = 0;
  for (const truth of [null, { decided: true, truth: 'figma' }, { decided: true, truth: 'code' }]) for (const l of lines) {
    const a = plainAction(l, 'chip', { truth }), p = placeSaid(a.todo);
    assert.ok(a.who in WHERE, l);
    if (p) { said++; assert.equal(a.who, p, `${l} → ${a.todo}`); }
  }
  assert.ok(said > 12, 'most say their place first');
});

test('steps in one place are one task there', () => {
  assert.deepEqual(stepsByPlace([{ who: 'figma', todo: 'Pick it' }, { who: 'code', todo: 'Use it.' }, { who: 'code', todo: 'Try it.' }]),
    [{ who: 'figma', todo: 'Pick it', step: 1, steps: 2 }, { who: 'code', todo: 'Use it. Try it.', step: 2, steps: 2 }]);
});
