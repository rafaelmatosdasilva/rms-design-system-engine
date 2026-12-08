// A request for the person's agent (the owner's, 8 December 2026): the control center's buttons that ask the agent for
// something open Claude Code with the request written in (claude:// in its app, claude-cli:// in a terminal), or copy
// it; the first click asks where, at the button, and the choice is kept in the browser (27-changelog.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { templateText } from '../lib/control-center-template.mjs';
import { installedAgents } from '../lib/terminal-session.mjs';
import { tempDir } from './helpers.mjs';

const tpl = templateText();

// The page's agent code, from AGENT_KEY to agentLink, run with a page's DATA, location and storage of the test's own.
const agentCode = ({ agentSend = {}, href = 'http://localhost/', stored = null } = {}) => {
  const src = /\n  (var AGENT_KEY = [\s\S]*?\n  function agentLink\(way, text\) \{[\s\S]*?\n  \})\n/.exec(tpl)[1];
  const u = new URL(href);
  const location = { protocol: u.protocol, pathname: u.pathname };
  const localStorage = { getItem: () => stored };
  return new Function('DATA', 'location', 'localStorage', `${src}\nreturn { AGENT_WAYS, agentWay, agentChosen, agentFolder, agentLink };`)({ agentSend }, location, localStorage);
};

test('Send to offers only the agents the engine supports in full, and Copy only', () => {
  const { AGENT_WAYS } = agentCode();
  assert.deepEqual(AGENT_WAYS.map((w) => w.id), ['claude', 'claude-terminal', 'copy']);
  assert.doesNotMatch(tpl, /id: 'codex'|id: 'cursor'/, 'Codex and Cursor join when they run every feature');
  assert.match(tpl, /\n    codex: '<svg [^']+',\n    cursor: '<svg [^']+',\n/, 'their marks are kept for then');
});

test('a request opens Claude Code with it written in, in its app or a terminal, never sent by itself', () => {
  const { agentWay, agentLink } = agentCode({ agentSend: { repo: 'acme/ds' } });
  const text = 'rms-design-system-engine on Component actionBar, Approve all 7 drafts.';
  assert.equal(agentLink(agentWay('claude'), text), `claude://code/new?q=${encodeURIComponent(text)}`);
  assert.equal(agentLink(agentWay('claude-terminal'), text), `claude-cli://open?q=${encodeURIComponent(text)}&repo=acme%2Fds`, 'a terminal opens in the clone of the repository');
  assert.equal(agentWay('claude').max, 14000);
  assert.equal(agentWay('claude-terminal').max, 5000);
  assert.equal(agentWay('copy').link, undefined, 'Copy only copies');
});

test('a page opened from its file opens the agent in the project, a served page never names a folder', () => {
  const fromFile = agentCode({ agentSend: { pageDir: 'apps/control-center', repo: 'acme/ds' }, href: 'file:///Users/me/ds/apps/control-center/index.html' });
  assert.equal(fromFile.agentFolder(), '/Users/me/ds');
  assert.match(fromFile.agentLink(fromFile.agentWay('claude'), 'x'), /&folder=%2FUsers%2Fme%2Fds$/);
  assert.match(fromFile.agentLink(fromFile.agentWay('claude-terminal'), 'x'), /&cwd=%2FUsers%2Fme%2Fds$/);
  const moved = agentCode({ agentSend: { pageDir: 'apps/control-center' }, href: 'file:///Users/me/Downloads/index.html' });
  assert.equal(moved.agentFolder(), null, 'a page moved out of the project names no folder');
  const served = agentCode({ agentSend: { pageDir: 'apps/control-center' }, href: 'http://localhost:8812/index.html' });
  assert.equal(served.agentFolder(), null);
  const win = agentCode({ agentSend: { pageDir: '.' }, href: 'file:///C:/work/ds/index.html' });
  assert.equal(win.agentFolder(), 'C:\\work\\ds');
});

test('the agent is the one kept in the browser, else the team\'s, else asked; an agent no longer offered is asked again', () => {
  assert.equal(agentCode({ stored: 'claude-terminal', agentSend: { use: 'claude' } }).agentChosen().id, 'claude-terminal');
  assert.equal(agentCode({ agentSend: { use: 'copy' } }).agentChosen().id, 'copy');
  assert.equal(agentCode().agentChosen(), null);
  assert.equal(agentCode({ stored: 'codex' }).agentChosen(), null);
});

test('the button asks at itself on the first click and on an Alt-click, and says what a click does below', () => {
  assert.match(tpl, /if \(way && said && !\(ev && ev\.altKey\)\) agentSend\(way, text, btn\); else chooseAgent\(btn, function \(w\) \{ agentSend\(w, text, btn\); \}\);/);
  assert.match(tpl, /toAgent\(cp\.getAttribute\('data-copy'\), cp, cp\.parentNode\.querySelector\('\.cc-decide-said'\), e\)/, 'every [data-copy] button goes to the agent');
  assert.match(tpl, /\(w\.link \? 'Opens in ' \+ esc\(w\.name\) : 'Copies the request'\)/);
  assert.match(tpl, /aria-label="Switch the agent for requests">Switch<\/button>/);
  assert.match(tpl, /role="menuitemradio" aria-checked="' \+ on \+ '"/, 'the menu says which agent is in use');
  assert.match(tpl, /e\.key === 'Escape'[\s\S]{0,80}stopPropagation/, 'Escape closes the menu, never the panel under it');
});

test('a request sent turns the button\'s mark into the agent\'s, then back; still for a person who asks for less motion', () => {
  assert.match(tpl, /function agentMark\(btn, way\) \{\n    var still = window\.matchMedia && window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches;/);
  assert.match(tpl, /var back = agentMark\(btn, way\);/);
  assert.match(tpl, /\.cc-agent-swap \{ flex: none; width: var\(--cc-mark\); height: var\(--cc-mark\); color: var\(--cc-text\); \}/);
});

test('the agents set up with the engine on this computer: its program found and the engine installed for it', () => {
  const home = tempDir('agents-'), ROOT = tempDir('proj-');
  mkdirSync(join(home, '.claude', 'skills', 'rms-design-system-engine'), { recursive: true });
  mkdirSync(join(home, '.codex', 'skills', 'rms-design-system-engine'), { recursive: true });
  writeFileSync(join(home, '.codex', 'skills', 'rms-design-system-engine', 'SKILL.md'), '');
  writeFileSync(join(ROOT, 'AGENTS.md'), 'rms-design-system-engine');
  const env = { HOME: home };
  assert.deepEqual(installedAgents({ ROOT, env, home, found: () => '/bin/x' }), ['claude', 'codex', 'cursor']);
  assert.deepEqual(installedAgents({ ROOT, env, home, found: (bin) => (bin === 'claude' ? '/bin/claude' : null) }), ['claude'], 'a program not found is not set up');
  assert.deepEqual(installedAgents({ ROOT: tempDir('bare-'), env, home: tempDir('none-'), found: () => '/bin/x' }), [], 'nor one the engine is not installed for');
});
