// A request written in another language than the system's documentation: the catalog says so, hands the agent the
// system's own words to put it again in, and on the second pass names every word it still could not place. Nothing
// here knows a language: an invented system (Acme) documented in English, asked in Portuguese and in Japanese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entityView } from '../lib/doc-source-dsds.mjs';
import { componentIntent } from '../lib/intent-layer.mjs';
import { contextFrom, requestFocus, focusLines, wordsOf, placed } from '../lib/prototype-context.mjs';
import { forMcp } from '../lib/mcp.mjs';

const PURPOSES = {
  acmeButton: 'Starts an action people take on a page: save a form, send a message, confirm a choice. One primary button in view.',
  acmeTextField: 'Takes one line of typed text in a form, with a label above it and an error message under it when the value is invalid.',
  acmeToggle: 'Turns one setting on or off at once, with no save button: notifications, dark mode, a feature people choose.',
  acmeSelect: 'Picks one value from a list of options in a form, when there are more than five options to choose from.',
  acmeDataTable: 'Shows records in rows and columns people can sort, filter and page through, with an action on each row.',
  acmeDialog: 'Asks people to confirm a choice before an action that cannot be undone, laid over the page with focus inside.',
  acmeToast: 'Says an action finished, for a few seconds, without taking focus: saved, sent, deleted with a way to undo.',
  acmeCard: 'Groups a summary of one record with its title, a short description and the actions people take on it.',
};
// What the team wrote beyond the components: enough that meeting none of it is not chance.
const GUIDE = `Settings pages group each setting under a heading. ${Array.from({ length: 320 }, (_, i) => `term${i}`).join(' ')}`;

function acme(purposes = PURPOSES, guide = GUIDE) {
  const intent = { components: {} };
  for (const [n, p] of Object.entries(purposes)) {
    const v = entityView({ kind: 'component', name: n, description: p, sections: [] }, `components/${n}.json`, 'components');
    intent.components[n] = { intentLayer: componentIntent({ ...v, name: n }) };
  }
  return contextFrom({ components: Object.fromEntries(Object.keys(purposes).map((n) => [n, { description: '', props: {} }])) }, intent, guide ? [{ heading: null, body: guide }] : []);
}

const PT = 'uma página de configurações onde a pessoa liga ou desliga as notificações por correio';

test('a word is letters of any script, so a request in Japanese is read as words too, never as none', () => {
  assert.ok(wordsOf('通知の設定ページ').length > 0);
  assert.ok(wordsOf('страница настроек уведомлений').length > 0);
  assert.deepEqual(wordsOf('settings for notifications'), ['sett', 'notific'], 'the documentation\'s own words read as before');
});

test('a request in another language than the documentation is said to be one, never taken for a vague request', () => {
  const f = requestFocus(acme(), PT);
  assert.ok(f.foreign, 'its words meet none of what the system wrote');
  assert.equal(f.ask.some((q) => q.kind === 'purpose'), false, 'not asked what the page is for, as if the request said nothing');
  assert.ok(f.foreign.names.includes('acmeToggle'));
  assert.ok(f.foreign.words.includes('action') && f.foreign.words.includes('form'), 'the words the documentation describes its components with, as it writes them');
  const lines = focusLines(f).join('\n');
  assert.match(lines, /IN THE SYSTEM'S WORDS: none of the request's words is in the system's documentation/);
  assert.match(lines, /most likely written in another language than the documentation, not a vague request/);
  assert.match(lines, /its components: acmeButton, acmeTextField, acmeToggle/);
  assert.match(lines, /run the catalog with it and --reworded/);
  assert.ok(requestFocus(acme(), '通知の設定ページ').foreign, 'whichever the two languages are');
});

test('the same request in the documentation\'s words finds its components, and a vague one is still asked what it is for', () => {
  const en = requestFocus(acme(), 'a settings page where people turn notifications on or off');
  assert.equal(en.foreign, undefined);
  assert.ok(en.components.some((c) => c.name === 'acmeToggle'));
  const vague = requestFocus(acme(), 'a page for people');
  assert.equal(vague.foreign, undefined, 'a vague request in the documentation\'s language still meets its words');
});

test('a system that writes too little to tell says nothing about a language', () => {
  const thin = { acmeButton: 'Starts an action.', acmeToggle: 'Turns a setting on.', acmeCard: 'Groups a record.' };
  assert.equal(requestFocus(acme(thin, ''), PT).foreign, undefined);
  assert.equal(placed(acme(thin, ''), wordsOf(PT)).foreign, false);
});

test('once put again, every word still placed nowhere is named as the person wrote it, never matched in silence', () => {
  const f = requestFocus(acme(), 'a settings page where people turn notifications on or off by correio', [], { reworded: true });
  assert.equal(f.foreign, undefined, 'the second pass is never sent round again');
  const lines = focusLines(f).join('\n');
  assert.match(lines, /not placed in the system's words: correio\. Each is put again in the documentation's terms, or is a need the system may lack/);
  assert.doesNotMatch(focusLines(requestFocus(acme(), 'a settings page where people turn notifications on or off', [], { reworded: true })).join('\n'), /not placed/, 'nothing to name when every word is placed');
});

test('through MCP the second pass is the catalog tool with reworded', () => {
  assert.match(forMcp('then run rms-design-system-engine --prototype --catalog --for "<the request, in those words>" --reworded, and go on'), /then call the catalog tool \(for: "<the request, in those words>", reworded: true\)/);
});

test('the request sweep names its pages in the system\'s own framework, and asks for them in its language', async () => {
  const { pageFileName } = await import('../lib/prototype.mjs');
  const { pagePrompt } = await import('../lib/doc-stress.mjs');
  const ext = pageFileName([{ syntax: 'angular', file: 'src/acme-button.component.ts' }]).replace(/^<[Nn]ame>/, '');
  assert.equal(ext, '.component.ts');
  assert.match(pagePrompt('a settings page', 'CATALOG', ext), /one ```ts code block/);
  assert.match(pagePrompt('a settings page', 'CATALOG', '.vue'), /one ```vue code block/);
});
