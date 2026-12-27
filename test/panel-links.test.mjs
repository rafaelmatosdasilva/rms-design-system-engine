// Every side panel and every filter has its own address in the control center (templates/control-center.template.html).
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const tpl = templateText();

test('the address is written in place, a filter at All and a closed panel leaving nothing', () => {
  const src = /function setHashQuery\(o\) \{[\s\S]*?\n  \}/.exec(tpl)[0];
  let replaced = null, pushed = null;
  const win = { location: { hash: '#documentation?show=toReview', search: '' }, history: { replaceState: (_, __, h) => { replaced = h; win.location.hash = h.replace(/^[^#]*/, ''); }, pushState: (_, __, h) => { pushed = h; win.location.hash = h.replace(/^[^#]*/, ''); } } };
  const set = new Function('location', 'history', 'ALL', `${src}; return setHashQuery;`)(win.location, win.history, false);
  set({ panel: 'doc:specs/a.dsds.json' });
  assert.equal(win.location.hash, '#documentation?show=toReview&panel=doc:specs/a.dsds.json', 'readable, its slashes and colons kept');
  assert.ok(pushed && !replaced, 'a panel opened is a step of its own in the history, so Back closes it (the owner\'s, 1 December 2026)');
  set({ show: 'all' });
  assert.equal(win.location.hash, '#documentation?panel=doc:specs/a.dsds.json');
  set({ panel: null });
  assert.equal(win.location.hash, '#documentation');
  assert.ok(replaced, 'a filter, and a panel closing, rewrite the step: replaceState');
});

test('each panel names itself in the address while it is open, and a link opens it and its filter', () => {
  assert.match(tpl, /if \(m\._key\) setHashQuery\(\{ panel: m\._key \}\);/, 'opened: its key written');
  assert.match(tpl, /m\._shut = function \(\) \{ if \(m\._key && [^}]*setHashQuery\(\{ panel: null \}\);/, 'closed: removed');
  assert.match(tpl, /m\._key = ilKey\(p, i\);/, 'a Documentation page by its file');
  assert.match(tpl, /var ilKey = function \(p, i\) \{ return 'doc:' \+ \(p\.tokens \? 'tokens' : p\.absent \? 'system' : p\.file/, 'the Tokens and system rows by name');
  assert.match(tpl, /m\._key = rowKey\(d\);/, 'a row by its area and its own key');
  assert.match(tpl, /var sc = m\.querySelector\('\.cc-row-detail'\); if \(sc\) sc\.scrollTop = 0;/, 'every panel opens at its top');
  assert.match(tpl, /if \(e\.isTrusted\) \{ var q = \{ show: k \};[^\n]*setHashQuery\(q\); \}/, 'a page bar chip, and the list beside it');
  assert.match(tpl, /var st = b\.hasAttribute\('data-st-clear'\) \|\| b\.getAttribute\('aria-pressed'\) === 'true' \? 'all' : b\.dataset\.st;[^\n]*setHashQuery\(\{ st: st \}\)/, 'an area chip, and the one chosen let go');
  assert.match(tpl, /qWant\('show'\)\) whenThere/);
  assert.match(tpl, /\/\^doc:\/\.test\(panelWant\) \? \(\(target\._openKey && target\._openKey\(panelWant\)\) \|\| !!\(DOC_PAGE && DOC_PAGE\.open\(panelWant\)\)\) : \/\^row:\/\.test\(panelWant\) \? openRowKey\(panelWant\)/, 'a documentation row opens on the page or in a component\'s area');
});
