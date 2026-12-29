// Write component specs (codeconnect-check.mjs), Follow your team's activity (decision-status.mjs, decision-records.mjs)
// and Publish a living control center (control-center-check.mjs): each check given a fault planted on purpose and the same
// input with the fault taken out. decision-records.mjs and control-center-check.mjs give findings with no kind, so each of
// their checks is named here by a label of its own, and their findings are mapped to it.
// Design themes over your system has no check of its own: its specimen is held to the prototype guardrail
// (ui-catalog.mjs checkUi), and the dark it works out is computed in the page, not checked.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseCodeConnect, codeConnectFindings } from '../../lib/codeconnect-check.mjs';
import { statusFindings } from '../../lib/decision-status.mjs';
import { recordFindings } from '../../lib/decision-records.mjs';
import { checkControlCenterPage, editorFindings, pageFindings, pageCheckKind } from '../../lib/control-center-check.mjs';
import { tempDir } from '../helpers.mjs';

// ── Code Connect: one Button mapped against its contract ──────────────────────────────────────────────────────────
const BUTTON = { id: 'acme.Button', figmaNodeId: '12:34', props: [{ name: 'Size', bindings: { figma: { property: 'Size' } }, options: ['Small', 'Large'] }] };
const connect = (node, props) => `import figma from '@figma/code-connect';\nimport { Button } from './Button';\nfigma.connect(Button, 'https://www.figma.com/design/ACME/DS?node-id=${node}', {\n  props: { ${props} },\n  example: (p) => <Button size={p.size} />,\n});\n`;
const SIZE = "size: figma.enum('Size', { Small: 'sm', Large: 'lg' })";
const cc = (text) => codeConnectFindings(parseCodeConnect(text), [BUTTON]);

// ── Decision status: components as the contracts carry them ───────────────────────────────────────────────────────
const c = (name, contract = {}) => ({ name, contract });
const dep = (supersededBy, rationale) => ({ status: { state: 'deprecated', ...(supersededBy ? { supersededBy } : {}), ...(rationale ? { rationale } : {}) } });
const CURRENT = { status: { state: 'current' } };

// ── Decision records: a real git history with a first release ─────────────────────────────────────────────────────
const RECORD = (title, status, decision, extra = '') => `# ${title}\n\nStatus: ${status}\n\n## Context\n\nWhy we had to decide.\n\n## Decision\n\n${decision}\n\n## Consequences\n\nWhat follows.\n${extra}`;
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'QA', GIT_AUTHOR_EMAIL: 'qa@example.com', GIT_COMMITTER_NAME: 'QA', GIT_COMMITTER_EMAIL: 'qa@example.com' } });
  if (r.status !== 0) throw new Error(r.stderr);
};
// An accepted record, released, then changed: its decision rewritten in place (planted), or superseded by a new record
// that links back, the way it should be (clean).
function records(editInPlace) {
  const dir = tempDir('proof-records-');
  const f = (n) => join(dir, 'docs', 'decisions', n);
  mkdirSync(join(dir, 'docs', 'decisions'), { recursive: true });
  git(dir, 'init', '-q'); git(dir, 'config', 'commit.gpgsign', 'false');
  writeFileSync(f('0001-radius.md'), RECORD('Corner radius', 'Accepted', 'Every control has a 4px radius.'));
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'records'); git(dir, 'tag', 'v1.0.0');
  if (editInPlace) writeFileSync(f('0001-radius.md'), RECORD('Corner radius', 'Accepted', 'Every control has an 8px radius.'));
  else {
    writeFileSync(f('0001-radius.md'), RECORD('Corner radius', 'Superseded', 'Every control has a 4px radius.', '\nSuperseded by [0002](0002-radius.md)\n'));
    writeFileSync(f('0002-radius.md'), RECORD('Corner radius, larger', 'Accepted', 'Every control has an 8px radius.', '\nSupersedes [0001](0001-radius.md)\n'));
  }
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'decide again');
  return recordFindings(dir, {}).findings.map((x) => (/edited in place/.test(x.why) ? 'edited-in-place' : x.why));
}

// ── Control center: its page and the files it links ───────────────────────────────────────────────────────────────
const page = (css = '', body = '<main><h1>Acme</h1></main>', extra = '') => `<html lang="en"><head><style data-system>.x{color:#f00}</style><style>${css}${extra}</style></head><body>${body}</body></html>`;
const guide = pageCheckKind;
const sg = (html) => checkControlCenterPage(html, { missing: [] }).map(guide).filter(Boolean);
function linked(present) {
  const dir = tempDir('proof-guide-');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'page.js'), 'x');
  if (present) writeFileSync(join(dir, 'assets', 'page.css'), 'a{}');
  writeFileSync(join(dir, 'index.html'), '<html><head><script src="assets/page.js"></script><link rel="stylesheet" href="assets/page.css"></head><body></body></html>');
  return pageFindings(join(dir, 'index.html')).map(guide).filter(Boolean);
}

const editor = (specimen) => `<script type="application/json" id="cc-theme-editor-data">${JSON.stringify({ specimen })}</script>`;

export const proofs = {
  'codeconnect-check.mjs:no-contract': { planted: async () => cc(connect('99-1', SIZE)), clean: async () => cc(connect('12-34', SIZE)) },
  'codeconnect-check.mjs:unknown-prop': { planted: async () => cc(connect('12-34', `${SIZE}, tone: figma.string('Tone')`)), clean: async () => cc(connect('12-34', SIZE)) },
  'codeconnect-check.mjs:unknown-option': {
    planted: async () => cc(connect('12-34', "size: figma.enum('Size', { Small: 'sm', Large: 'lg', Huge: 'xl' })")),
    clean: async () => cc(connect('12-34', SIZE)),
  },

  'decision-status.mjs:self': { planted: async () => statusFindings([c('Button', dep('Button')), c('Tile', CURRENT)]), clean: async () => statusFindings([c('Button', dep('Tile')), c('Tile', CURRENT)]) },
  'decision-status.mjs:unknown-target': { planted: async () => statusFindings([c('Button', dep('Ghost')), c('Tile', CURRENT)]), clean: async () => statusFindings([c('Button', dep('Tile')), c('Tile', CURRENT)]) },
  'decision-status.mjs:chain': {
    planted: async () => statusFindings([c('OldButton', dep('Button')), c('Button', dep('ActionButton')), c('ActionButton', CURRENT)]),
    clean: async () => statusFindings([c('OldButton', dep('ActionButton')), c('Button', dep('ActionButton')), c('ActionButton', CURRENT)]),
  },
  'decision-status.mjs:not-legible': { planted: async () => statusFindings([c('Button', dep())]), clean: async () => statusFindings([c('Button', dep(null, 'no screen needs it'))]) },
  'decision-status.mjs:guidance-to-deprecated': {
    planted: async () => statusFindings([c('cardTile', { useInstead: ['OldTile'] }), c('OldTile', dep('Tile')), c('Tile', CURRENT)]),
    clean: async () => statusFindings([c('cardTile', { useInstead: ['Tile'] }), c('OldTile', dep('Tile')), c('Tile', CURRENT)]),
  },
  'decision-status.mjs:composes-deprecated': {
    planted: async () => statusFindings([c('cardTile', { relationships: { composesWith: ['OldButton'] } }), c('OldButton', dep('Button')), c('Button', CURRENT)]),
    clean: async () => statusFindings([c('cardTile', { relationships: { composesWith: ['Button'] } }), c('OldButton', dep('Button')), c('Button', CURRENT)]),
  },
  'decision-records.mjs:edited-in-place': { planted: async () => records(true), clean: async () => records(false) },

  'control-center-check.mjs:missing-file': { planted: async () => linked(false), clean: async () => linked(true) },
  'control-center-check.mjs:empty-preview': {
    planted: async () => editorFindings(editor({ drawn: 3, sections: [], unchecked: true })).map(guide).filter(Boolean),
    clean: async () => editorFindings(editor({ drawn: 3, sections: [{ key: 'actions', components: ['buttonPrimary'] }] })).map(guide).filter(Boolean),
  },
  'control-center-check.mjs:off-system': { planted: async () => sg(page('.a { color: #333; }')), clean: async () => sg(page('.a { color: var(--cc-text); }')) },
  'control-center-check.mjs:page-accessibility': {
    planted: async () => sg(page('', '<main><h1>Acme</h1><img src="a.png"></main>')),
    clean: async () => sg(page('', '<main><h1>Acme</h1><img src="a.png" alt=""></main>')),
  },
};
