// The control center's page checks read every theme over a few builds, however little time is left after the default one
// (control-center-render.mjs): read a theme at a time from the first, the second was never read at all (25 December
// 2026). Here each build has the time for one page in a theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { budget } from './helpers.mjs';
import { twoThemes } from './two-themes.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { checkPages, pageFaultLines } from '../lib/control-center-render.mjs';

const CHROME = findChrome({ playwright: true });

test('each build reads the theme and the pages read longest ago first, and with the time for it every theme at once', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = twoThemes('cc-themes-turn-');
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), memory = join(dir, 'pages-read.json');
  // At one width: which theme and page come next is what is read here, and three widths took GitHub's machine 12 of its 15 minutes.
  const some = { pages: ['status', 'themes'], schemes: ['light'], widths: [{ name: 'Desktop', px: 1280 }] };
  const themesOpened = (opened, begin = () => {}) => (cdpSend) => (method, params, ...rest) => {
    const theme = method === 'Page.navigate' && /[?]brand=([^#&]+)/.exec(params.url)?.[1];
    if (theme) opened.push(theme);
    if (opened.length && method === 'Runtime.evaluate' && /^location\.hash = /.test(params.expression)) begin(params.expression.match(/#([\w-]+)/)[1]);
    return cdpSend(method, params, ...rest);
  };
  const build = async () => {
    const opened = [], begun = [];
    const r = await checkPages(file, { ...some, tabs: 1, memory, sends: themesOpened(opened, (id) => begun.push(`${opened.at(-1)} ${id}`)), ended: () => begun.length > 1 });
    assert.ok(!r.why, r.why);
    assert.deepEqual(r.unread, [], 'the default theme is read whole');
    return { first: begun[0], themes: r.themes, said: (await pageFaultLines(r)).join('\n') };
  };
  const builds = [];
  for (let k = 0; k < 4; k++) builds.push(await build());
  assert.equal(new Set(builds.map((b) => b.first)).size, 4, `each page in each theme once in four builds: ${builds.map((b) => b.first).join(', ')}`);
  assert.notEqual(builds[0].first.split(' ')[0], builds[1].first.split(' ')[0], 'the second build starts with the other theme');
  assert.equal(builds[0].themes.since, undefined);
  assert.match(builds[0].said, /Not read in every theme: .*, and the next build starts with them\.$/m);
  assert.match(builds[3].said, /Every page has been read in every theme since \d{4}-\d\d-\d\d\./);
  const opened = [], whole = await checkPages(file, { ...some, sends: themesOpened(opened) });
  assert.deepEqual([whole.why, [...whole.themes.read].sort(), whole.themes.left], [undefined, ['dune', 'reef'], []], 'with the time for it, every theme in one build');
  assert.deepEqual(opened.slice(0, 2).sort(), ['dune', 'reef'], 'the windows are shared out among the themes');
});
