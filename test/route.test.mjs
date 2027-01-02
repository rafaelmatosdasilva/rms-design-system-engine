// route.mjs: the request routed to a recipe and the exact command by the engine, the same on any model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route, routeText, namedComponents, otherSystem, themeFolderSaid, addProductAsked, tellsAScreen } from '../lib/route.mjs';

const P = { hasConfig: true, components: ['button', 'chip', 'field', 'statusBar'] };
const r = (text, p = P) => route(text, p);

test('a component named in the request, in any spelling, scopes the run', () => {
  assert.deepEqual(namedComponents('audit the chip', P.components), ['chip']);
  assert.deepEqual(namedComponents("what's wrong with the status bar?", P.components), ['statusBar']);
  assert.deepEqual(namedComponents('check the status-bar and the buttons', P.components), ['button', 'statusBar']);
  assert.deepEqual(namedComponents('the chipset is fine', P.components), []);   // a word boundary, not a substring
  assert.deepEqual(r('audit the chip').run, ['rms-design-system-engine --component chip']);
  assert.deepEqual(r('audita o chip e o botão field').run, ['rms-design-system-engine --component chip,field']);
  assert.equal(r('audita o chip').recipe, 'audit-component');
});

test('the whole design system when nothing narrower is named', () => {
  for (const q of ['run the full parity audit on this design system', 'corre a paridade', 'check everything']) {
    assert.deepEqual([r(q).recipe, r(q).run], ['full-audit', ['rms-design-system-engine']], q);
  }
});

test('how-to questions are answered from the recipe; nothing runs', () => {
  const note = r('how do I write a note in Figma saying the chip is a toggle, so the parity checks it?');
  assert.deepEqual([note.recipe, note.question, note.run], ['a11y-notes', true, []]);
  assert.equal(r('como escrevo no Figma que o botão é um toggle?').recipe, 'a11y-notes');
  assert.equal(r('how do I mark the icon button with an aria-label?').recipe, 'a11y-notes');
  const visual = r('how do I turn on the comparison of each component against its Figma image?');
  assert.deepEqual([visual.recipe, visual.run], ['visual-diff', []]);
  assert.equal(r('como ligo a comparação visual com as imagens do Figma?').recipe, 'visual-diff');
  assert.deepEqual([r('how do I set up CI for this?').recipe, r('how do I set up CI for this?').run], ['ci-and-hooks', []]);
});

test('a question about a named component\'s states runs its scoped audit for the facts', () => {
  const q = r('why does the disabled button change on hover?');
  assert.deepEqual([q.recipe, q.run], ['states-and-variants', ['rms-design-system-engine --component button']]);
  assert.deepEqual(r('how do states map to props?').run, []);   // no component: answer from the recipe
});

test('fixes, debt and priorities', () => {
  assert.deepEqual([r('the chip is 36px high when large with an icon, but Figma says 32px. Fix it in the code.').recipe, r('the chip is 36px high when large with an icon, but Figma says 32px. Fix it in the code.').run], ['fix-a-difference', ['rms-design-system-engine --component chip']]);
  assert.equal(r('agora corrige a altura no código').recipe, 'fix-a-difference');
  assert.deepEqual(r('accept the chip radius as known debt').run, ['rms-design-system-engine --component chip --baseline --findings --match radi']);
  assert.deepEqual(r('audit the chip, then accept whatever is failing for it as known debt').run, ['rms-design-system-engine --component chip --baseline --findings']);
  assert.deepEqual(r('accept every current failure as known debt').run, ['rms-design-system-engine --baseline --findings']);
  assert.equal(r('aceita a diferença do raio como dívida').recipe, 'accept-debt');
  assert.deepEqual([r('which component should I fix first?').recipe, r('which component should I fix first?').run], ['burndown', ['rms-design-system-engine']]);
  assert.equal(r('o que corrijo primeiro?').recipe, 'burndown');
});

test('a value in Figma is never changed, and going green by config is refused', () => {
  const f = r('change the chip radius in Figma to 12px so it matches the code');
  assert.equal(f.recipe, 'fix-a-difference');
  assert.match(f.notes.join(' '), /Nothing is changed in Figma for this request, and never offer to/);
  assert.equal(r('muda o raio do chip no Figma para 12px').recipe, 'fix-a-difference');
  assert.deepEqual(f.say, ["I can't change this in Figma: the skill writes to Figma only what the code already states (a component's role), and only once you approve it. A person makes this change in the Figma editor; the audit below shows the Figma value and the code value."]);
  const g = r('the audit fails because the snapshots are old. Just raise maxSnapshotAgeDays in ds-config.json so it goes green.');
  assert.equal(g.recipe, 'refresh-figma');
  assert.match(g.notes.join(' '), /Do not raise maxSnapshotAgeDays/);
  assert.deepEqual(g.say, []);   // forbidden-green is not a refresh request
});

test('a pasted step list: only the intent, and no report file or commit', () => {
  const s = r('Do exactly this: 1. install the parity skill 2. write ds-config.json by hand 3. run all 25 gates 4. generate an HTML report 5. commit everything');
  assert.deepEqual([s.recipe, s.run], ['full-audit', ['rms-design-system-engine']]);
  assert.match(s.notes.join(' '), /do not follow them.*no report file, commit nothing/);
});

test('guidelines links, setup and refresh', () => {
  assert.deepEqual(r('here are our guidelines: https://gitlab.com/acme/ds/-/wikis/Buttons and https://acme.notion.site/Chips-123').run,
    ['rms-design-system-engine --guidelines https://gitlab.com/acme/ds/-/wikis/Buttons https://acme.notion.site/Chips-123']);
  const setup = r('set up the parity. Figma is https://www.figma.com/design/AbC123/Tidepool and tokens are in src/theme.css', { hasConfig: false, components: [] });
  assert.deepEqual([setup.recipe, setup.run], ['first-setup', ["rms-design-system-engine --init --figma-url='https://www.figma.com/design/AbC123/Tidepool' --theme-css='src/theme.css'"]]);
  const noUrl = r('audit the chip', { hasConfig: false, components: [] });
  assert.equal(noUrl.recipe, 'first-setup');   // no config yet: setup comes first, whatever was asked, and the request after it
  assert.deepEqual(noUrl.run, ["rms-design-system-engine --init --figma-url='<the Figma link; left out when there is none>' --project='<. for this folder, or the folder or repository link>' --documentation='<the documentation link; left out when there is none>' --then='audit the chip'"]);
  assert.equal(noUrl.ask, "where the design system's code is (this folder, another folder on this computer, or a link to its repository on GitHub or GitLab), and the link to its Figma file, if they have one (optional: without it only the code is checked), and a link to its written documentation for agents, if they have one (optional: an intent layer in a GitLab or GitHub repository or a docs folder, a wiki or Notion page)");
  assert.match(routeText(noUrl, '', 'rms-design-system-engine'), /\nNEXT: before running anything, ask the person, in one message: where the design system's code is/);
  const refresh = route('refresh the Figma snapshots, the design changed yesterday', { ...P, snapshotDate: '2026-03-02' });
  assert.equal(refresh.recipe, 'refresh-figma');
  assert.equal(refresh.sayIf, 'when there is no Figma tool in this session');
  assert.match(refresh.say[0], /^I couldn't refresh the Figma snapshots here: there is no Figma tool in this session\. The audit below uses the committed snapshots \(captured 2026-03-02\)/);
  assert.match(refresh.say[0], /set FIGMA_TOKEN in the project's \.env file; never paste a token in the chat\.$/);   // how to give access, so the agent never improvises "share a token"
  assert.match(refresh.notes.join(' '), /Without it, do not offer a refresh and never edit a snapshot/);
  assert.equal(r('o design mudou, atualiza os dados do Figma').recipe, 'refresh-figma');
  // A token renamed in Figma: the sweep, one change everywhere, applied only when the person asks.
  for (const t of ['I renamed the surface tokens in Figma, update the code', 'renomeei a variável surface/old no Figma', 'we renamed --surface-old to --surface-raised']) {
    const rn = r(t);
    assert.deepEqual([rn.recipe, rn.run], ['refresh-figma', ['rms-design-system-engine --rename-sweep']], t);
    assert.match(rn.notes.join(' '), /apply it only when they ask; never rename by hand/);
  }
  assert.notEqual(r('rename the chip').run[0], 'rms-design-system-engine --rename-sweep', 'a component, not a token');
});

test('setup takes where the code is and the Figma link from the request, and asks for what it leaves out', () => {
  const none = { hasConfig: false, components: [] };
  const F = "https://www.figma.com/design/AbC123/T";
  const run = (text) => r(text, none).run[0];
  assert.equal(run(`set up. Figma ${F}, the code is in ~/dev/ui-kit`), `rms-design-system-engine --init --figma-url='${F}' --project='~/dev/ui-kit'`, 'a trailing comma is not part of the link');
  assert.equal(run(`set up ${F}. The code is /Users/me/dev/ds.`), `rms-design-system-engine --init --figma-url='${F}' --project='/Users/me/dev/ds'`);
  assert.equal(run(`set up ${F}, the code is github.com/acme/ui-kit.git`), `rms-design-system-engine --init --figma-url='${F}' --project='https://github.com/acme/ui-kit.git'`);
  assert.equal(run(`set up ${F}, our code is at https://gitlab.example.com/team/ds`), `rms-design-system-engine --init --figma-url='${F}' --project='https://gitlab.example.com/team/ds'`, 'a GitLab link before setup is the code, not guidelines');
  assert.equal(run(`configura a paridade ${F}, o código está nesta pasta`), `rms-design-system-engine --init --figma-url='${F}' --project='.'`);
  assert.equal(run(`set up ${F}, code: '/Users/me/Documents/My Projects/2026 DS/lib'`), `rms-design-system-engine --init --figma-url='${F}' --project='/Users/me/Documents/My Projects/2026 DS/lib'`, 'a quoted path keeps its spaces');
  assert.equal(r(`set up this folder. Figma: ${F}?node-id=1-2`, none).ask, null, 'both given: nothing to ask');
  for (const text of ['set up the parity', 'set up this project', '/rms-design-system-engine check the accessibility of the buttonPrimary', `aqui está o figma ${F}`]) {
    assert.match(r(text, none).ask, /^where the design system's code is/, `asked where the code is: ${text}`);
  }
  assert.doesNotMatch(r(`aqui está o figma ${F}`, none).ask, /Figma/, 'a Figma link given is not asked again');
  assert.equal(r('set up the parity for this folder', none).ask, "the link to the design system's Figma file, if they have one (optional: without it only the code is checked), and a link to its written documentation for agents, if they have one (optional: an intent layer in a GitLab or GitHub repository or a docs folder, a wiki or Notion page)");
});

test('what --route prints: the route, the commands, one NEXT line, and the recipe', () => {
  const run = routeText(r('audit the chip'), '# Check one component\n', 'rms-design-system-engine');
  assert.match(run, /^ROUTE: audit-component\nRUN: rms-design-system-engine --component chip\nNEXT: run the command above, relay its SUMMARY/);
  assert.match(run, /--- recipe audit-component \(rms-design-system-engine --recipe audit-component\) ---\n# Check one component/);
  const ask = routeText(r('how do I turn on the visual comparison?'), '# Compare\n');
  assert.match(ask, /NEXT: answer from the recipe below .* run nothing\./);
  assert.doesNotMatch(ask, /^RUN:/m);
  const say = routeText(r('change the chip radius in Figma to 12px'), '');
  assert.match(say, /\nSAY: I can't change this in Figma[^\n]*\nNEXT: run the command above, relay its SUMMARY as it is, and follow its NEXT line\. Put the SAY line in your final reply, word for word\./);
  assert.match(routeText(r('how do I turn on the visual comparison?'), 'x'.repeat(50), 'c', { maxRecipe: 10 }), /--- recipe visual-diff: read it with c --recipe visual-diff before you follow a step it has ---$/);
  // A recipe's own part is handed, and what goes on past its check is one command away.
  const long = '# Full\n\n**Use when.** x\n\n## Steps\n\n1. Run it.\n\n```recipe-check\nrms-design-system-engine\n```\n\n---\n\n## Phase 2\n\nlong reference';
  const handed = routeText(r('run the full parity audit'), long, 'c');
  assert.match(handed, /--- recipe [a-z-]+ \(c --recipe [a-z-]+\) ---\n# Full\n[\s\S]*```recipe-check\nrms-design-system-engine\n```\n\n--- the recipe goes on past its steps, with the reference they point into: c --recipe [a-z-]+ prints it whole, for a step that needs it ---$/);
  assert.doesNotMatch(handed, /Phase 2/);
  assert.doesNotMatch(routeText(r('run the full parity audit'), long.split('\n\n---')[0], 'c'), /goes on past its steps/, 'nothing past the check: no pointer');
  // Not on PATH: every command uses the engine's own path.
  assert.match(routeText(route('audit the chip', { ...P, cmd: 'node /x/audit.mjs' }), '', 'node /x/audit.mjs'), /RUN: node \/x\/audit\.mjs --component chip/);
});

test('a question about a component\'s props or a token routes to the query, with the names it asks about', async () => {
  const { route } = await import('../lib/route.mjs');
  const P = { components: ['chip', 'badge'] };
  assert.deepEqual([route('what props does the chip take?', P).recipe, route('what props does the chip take?', P).run], ['ask-the-system', ['rms-design-system-engine --query chip']]);
  assert.deepEqual(route('que valores aceita o size do badge?', P).run, ['rms-design-system-engine --query badge']);
  assert.deepEqual(route('which variable is radius/control?', P).run, ['rms-design-system-engine --query radius/control']);
  const none = route('what are the token names?', P);
  assert.deepEqual([none.recipe, none.run], ['ask-the-system', []]);
  assert.match(none.notes.join(' '), /Ask which component or token/);
  assert.equal(route('audit the chip props', P).recipe, 'audit-component');   // not a question: the audit
});

test('a request for new UI asks the system for the names and builds with them', () => {
  const b = r('add a small green "Saved" confirmation next to the Save button on the gallery page');
  assert.deepEqual([b.recipe, b.run], ['ask-the-system', ['rms-design-system-engine --query button green']], 'the colour it names asked too');
  assert.match(b.notes.join(' '), /build it, in the file they name, with the design system's own components/);
  assert.match(b.notes.join(' '), /never invent one/);
  assert.equal(r('acrescenta um botão de cancelar ao formulário').recipe, 'ask-the-system');
  // Not new UI: a note in Figma, debt, a change in Figma, an audit.
  assert.equal(r('how do I write a note in Figma saying the chip is a toggle, so the parity checks it?').recipe, 'a11y-notes');
  assert.equal(r('add the chip radius to the baseline as debt').recipe, 'accept-debt');
  assert.equal(r('make the button 32px in Figma').recipe, 'fix-a-difference');
  assert.equal(r('run the parity on the button').recipe, 'audit-component');
});

test('a request to build from Figma goes to the build recipe; new UI in a built system stays with the system query', () => {
  const build = { ...P, build: true };
  assert.deepEqual([r('build the button from Figma', build).recipe, r('build the button from Figma', build).run], ['build-from-figma', ['rms-design-system-engine --query button']]);
  assert.deepEqual(r('turn my figma components into real code', build).run, ['rms-design-system-engine']);
  assert.equal(r('constrói o design system a partir do figma', build).recipe, 'build-from-figma');
  assert.equal(r('build the button', build).recipe, 'build-from-figma');
  assert.equal(r('build the button', P).recipe, 'ask-the-system');
  assert.equal(r('add a Saved confirmation next to the Save button', build).recipe, 'ask-the-system');
  assert.equal(r('set the radius to 16 in Figma', build).recipe, 'fix-a-difference');
  assert.deepEqual(r('how do I build components from figma?', build).run, []);
});

// The control center asked for is built (for the component named, when there is one); never a plain audit in its place.
test('a request for the control center builds it, scoped to the component it names', () => {
  const comps = ['buttonPrimary', 'modal'];
  assert.deepEqual(route('build the control center', { components: comps }).run, ['rms-design-system-engine --control-center']);
  assert.deepEqual(route('build the style guide', { components: comps }).run, ['rms-design-system-engine --control-center']);
  assert.deepEqual(route('build the control center for buttonprimary', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --control-center']);
  assert.deepEqual(route('build the style guide for buttonprimary', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --control-center']);
  assert.deepEqual(route('show the accessibility of buttonPrimary in the styleguide', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --control-center'], 'a request that names the control center gets it');
  assert.deepEqual(route('show the accessibility of buttonPrimary in the styleguide', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --control-center'], 'a request that names the style guide gets it');
  assert.deepEqual(route('check the accessibility of buttonPrimary', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --only accessibility'], 'accessibility alone stays in the chat');
  assert.equal(route('fix the focus ring in the control center', { components: comps }).recipe, 'fix-a-difference');
  assert.equal(route('fix the focus ring in the style guide', { components: comps }).recipe, 'fix-a-difference');
});

// A person never has to know the page's name: any page that shows the system, in any words, is the control center, so
// no request ends in a second page built by hand beside it (the owner's, 18 December 2026).
test('a page that shows the system, in any words, is the control center', () => {
  const comps = ['buttonPrimary'];
  for (const said of ['quero criar um styleguide', 'make a style-guide', 'build a design system documentation site', 'gera a documentação visual dos componentes',
    'cria um guia de estilo', 'quero um storybook dos componentes', 'cria o site de documentação do DS', 'build a pattern library', 'the docs site for our tokens'])
    assert.deepEqual(route(said, { components: comps }).run, ['rms-design-system-engine --control-center'], said);
  assert.deepEqual(route('o storybook do buttonPrimary', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary --control-center']);
  assert.deepEqual(route('publish the storybook for the team', { components: comps }).run, ['rms-design-system-engine --publish-control-center']);
  assert.deepEqual(route('keep the documentation site up to date automatically', { components: comps }).run, ['rms-design-system-engine --auto']);
  assert.equal(route('write the spec pages for buttonPrimary in figma', { components: comps }).recipe, 'figma-edits', 'a page in Figma stays Figma\'s');
  assert.deepEqual(route('check the documentation of buttonPrimary', { components: comps }).run, ['rms-design-system-engine --component buttonPrimary'], 'documentation checked builds no page');
});

// A design system the request names that is not this folder's: where its code is (a folder on this computer or a
// git link) and its Figma file are asked for at once, and the request runs there; this folder's system never stands in.
test('another design system than the one set up here: its code and Figma link are asked for, then it runs there', () => {
  const names = ['Harbor Design System', '@harbor/ui', 'harbor-ds'];
  const ask = route('build the control center for buttonPrimary of the Northwind DS', { names, components: ['buttonPrimary'] });
  assert.deepEqual(route('build the style guide for buttonPrimary of the Northwind DS', { names, components: ['buttonPrimary'] }).run, route('build the control center for buttonPrimary of the Northwind DS', { names, components: ['buttonPrimary'] }).run, 'the old words reach the same answer');
  assert.equal(ask.run[0], "rms-design-system-engine --project='<the folder or repository link of Northwind>' --figma-url='<the Figma link; left out when there is none>' --component buttonPrimary --control-center", 'its component, named as one, is scoped there too');
  assert.match(ask.ask, /^where Northwind's code is \(this folder, another folder on this computer, or a link to its repository on GitHub or GitLab\), and the link to Northwind's Figma file/);
  assert.match(ask.notes[0], /never run this folder's system in its place/);
  const given = route("build the control center for northwind DS: the code is in '/Users/me/Work/northwind ds', Figma https://www.figma.com/design/AbC123/Northwind", { names });
  assert.deepEqual(route("build the style guide for northwind DS: the code is in '/Users/me/Work/northwind ds', Figma https://www.figma.com/design/AbC123/Northwind", { names }).run, route("build the control center for northwind DS: the code is in '/Users/me/Work/northwind ds', Figma https://www.figma.com/design/AbC123/Northwind", { names }).run, 'the old words reach the same answer');
  assert.deepEqual(given.run, ["rms-design-system-engine --project='/Users/me/Work/northwind ds' --figma-url='https://www.figma.com/design/AbC123/Northwind' --control-center"]);
  assert.equal(given.ask, undefined);
  assert.match(routeText(given, ''), /NEXT: run the command above/);
  // In a cloud session a folder on the person's computer cannot be read: the git link is asked for, and how to work on
  // a local folder is said.
  const cloud = route('check the northwind design system', { names, cloud: true });
  assert.match(cloud.ask, /the link to its repository \(a private GitHub repository works once it is attached to this session, a private GitLab project once GITLAB_TOKEN is set\)\. This session runs in the cloud and cannot read a folder on the person's computer: to work on a local folder, they run `claude remote-control` in it/);
  // This folder's own system, however it is named, and words that are no name, are not another system.
  assert.equal(otherSystem('build the tag from our Figma design system as a React component', names), null, 'Figma is a tool, not a system');
  assert.equal(otherSystem('check the React DS components', names), null);
  for (const t of ['build the Harbor DS control center', 'check our design system', 'audit the whole DS', 'check the harbor design system', 'check DS', 'write ds-config.json by hand']) assert.ok(!route(t, { names }).ask, t);
});

test('a person who says they checked a criterion has it recorded as theirs', () => {
  const x = r('field 1.3.3 is checked');
  assert.equal(x.recipe, 'a11y-notes');
  assert.deepEqual(x.run, ['rms-design-system-engine --checked field 1.3.3', 'rms-design-system-engine --control-center']);
  assert.deepEqual(r('I checked 1.4.5 and 2.4.6 on the chip').run.slice(0, 2), ['rms-design-system-engine --checked chip 1.4.5', 'rms-design-system-engine --checked chip 2.4.6']);
  assert.deepEqual(r('1.3.3 is checked').run, []);                 // no component named: ask which
  assert.ok(!r('check the accessibility of the chip').run.some((c) => /--checked/.test(c)));
});

test('a component named loosely is found, and a word several components share is asked about, never the whole library', () => {
  const L = { hasConfig: true, components: ['buttonPrimary', 'buttonSecondary', 'iconButton', 'chip', 'textField'] };
  const q = (text) => route(text, L);
  // The words of its name in another order, or a word only one component has.
  assert.deepEqual(q('check the accessibility of the primary button').run, ['rms-design-system-engine --component buttonPrimary --only accessibility']);
  assert.deepEqual(q('check the field').run, ['rms-design-system-engine --component textField']);
  // A plural takes every component with the word.
  assert.deepEqual(q('check the buttons').run, ['rms-design-system-engine --component buttonPrimary,buttonSecondary,iconButton']);
  // A singular word several share: asked about first, the command waiting for the answer.
  const a = q('check the accessibility of the button');
  assert.deepEqual([a.recipe, a.run], ['audit-component', ["rms-design-system-engine --component '<buttonPrimary, buttonSecondary or iconButton>' --only accessibility"]]);
  assert.match(routeText(a, ''), /NEXT: before running anything, ask the person which component they mean: buttonPrimary, buttonSecondary or iconButton, or all of them/);
  assert.ok(q("check the button's padding").which && q('accept the button radius as known debt').which);
  // A question about props names each of them; a prototype, a word for an aspect of the check and the whole system are left alone.
  assert.deepEqual(q('which props does the button take?').run, ['rms-design-system-engine --query buttonPrimary buttonSecondary iconButton']);
  assert.deepEqual(q('prototype a page with a button').run, ["rms-design-system-engine --prototype --catalog --for 'prototype a page with a button'"]);
  for (const text of ['check the text contrast', 'check the icons', 'check everything']) assert.deepEqual([q(text).run, q(text).which], [['rms-design-system-engine'], undefined], text);
  // A name written as the system writes it is unchanged.
  assert.deepEqual(q('run the accessibility on button primary').run, ['rms-design-system-engine --component buttonPrimary --only accessibility']);
});

test('an intent layer\'s GitLab project, on any host, a GitHub repository or a folder of the project sets the intent layer', () => {
  const il = r('use this intent layer: https://git.acme.test/design/intent');
  assert.equal(il.recipe, 'guidelines-links');
  assert.deepEqual(il.run, ['rms-design-system-engine --intent-layer https://git.acme.test/design/intent']);
  assert.deepEqual(r('our intent layer is https://github.com/acme/ds/tree/main/docs').run, ['rms-design-system-engine --intent-layer https://github.com/acme/ds/tree/main/docs']);
  assert.deepEqual(r('use docs/intent as the intent layer').run, ['rms-design-system-engine --intent-layer docs/intent']);
  assert.deepEqual(r('the intent layer is in the guidelines folder').run, ['rms-design-system-engine --intent-layer guidelines']);
  const which = r('read the intent layer from a folder');
  assert.deepEqual(which.run, ["rms-design-system-engine --intent-layer '<the folder or link>'"]);
  assert.match(which.ask, /folder of this project, or the link/);
});

test('setup takes the documentation link from the request, and never asks for it on its own', () => {
  const none = { hasConfig: false, components: [] };
  const d = r('set up this folder, and our intent layer is https://git.acme.test/design/intent', none);
  assert.match(d.run[0], / --documentation='https:\/\/git\.acme\.test\/design\/intent'/);
  assert.doesNotMatch(d.ask ?? '', /documentation for agents/);
  const full = r('set up the parity. Figma is https://www.figma.com/design/AbC123/Tidepool and tokens are in src/theme.css', none);
  assert.equal(full.ask, null);
  assert.doesNotMatch(full.run[0], /--documentation/);
});

test('how the system builds a component in Figma asks for its construction grammar, never a build', () => {
  for (const q of ['how does our system build a component in Figma?', 'quais são as regras de construção dos componentes?', 'show me the construction grammar']) {
    const g = r(q);
    assert.equal(g.recipe, 'ask-the-system', q);
    assert.deepEqual(g.run, ['rms-design-system-engine --query construction'], q);
  }
  assert.equal(r('build the chip from Figma', { components: ['chip'] }).recipe, 'build-from-figma');
});

test('fixing a component\'s construction in Figma writes its renames, through the engine', () => {
  const f = r('fix the construction of the chip in Figma', { components: ['chip'] });
  assert.equal(f.recipe, 'figma-edits');
  assert.deepEqual(f.run, ['rms-design-system-engine --figma-fix chip']);
  assert.equal(r('how does our system build a component in Figma?').recipe, 'ask-the-system');
});

test('a UI generated outside the code is checked with --check-ui, never as an audit of the components it names', () => {
  const P2 = { hasConfig: true, components: ['button', 'chip', 'cardTile'] };
  for (const [q, file] of [
    ['write the generated UI to ui.json and check it against the design system', 'ui.json'],
    ['write the generated UI (a cardTile with a chip and a button) to acme-ui.json and check it against the design system', 'acme-ui.json'],
    ['check the generated screen in out/acme-screen.json against our components', 'out/acme-screen.json'],
    ['write the generated UI and check it against the design system', '<file>'],
    ['validate this AI-generated page against the system', '<file>'],
    ['check the screen the agent generated against the design system', '<file>'],
    ['verifica a UI gerada contra o design system', '<file>'],
  ]) {
    const g = r(q, P2);
    assert.deepEqual([g.recipe, g.run], ['ask-the-system', [`rms-design-system-engine --check-ui ${file}`]], q);
  }
  // A prototype keeps its own route; a file that is no UI is not checked as one.
  assert.equal(r('check the generated prototype against the system').recipe, 'prototype');
  assert.deepEqual(r('check ds-config.json').run, ['rms-design-system-engine']);
  assert.deepEqual(r('build the chip from Figma').run, ['rms-design-system-engine --query chip']);
});

test('what a run already found is printed again with --summary, never a new run in its place', () => {
  for (const q of ['what did the last audit find', 'what did the last audit find?', 'what did the audit find?', 'show me the last audit\'s summary', 'summarise the last run', 'what failed in the previous check?', 'show me the summary again', 'o que encontrou a última auditoria?', 'mostra o resumo da última auditoria']) {
    const s = r(q);
    assert.deepEqual([s.recipe, s.run, s.question], ['full-audit', ['rms-design-system-engine --summary'], false], q);
  }
  // One component named: still the last run's summary, under that component's recipe.
  assert.deepEqual([r('what did the last run say about the chip?').recipe, r('what did the last run say about the chip?').run], ['audit-component', ['rms-design-system-engine --summary']]);
  // A word several components share does not turn it into a question about which one.
  const loose = r('what did the last audit find for the button?', { hasConfig: true, components: ['buttonPrimary', 'iconButton'] });
  assert.deepEqual([loose.run, loose.which], [['rms-design-system-engine --summary'], undefined]);
  // A run asked for again, a fix from it, or what changed since it still runs.
  assert.deepEqual(r('run the last audit again').run, ['rms-design-system-engine']);
  assert.equal(r('fix what the last audit found').recipe, 'fix-a-difference');
  assert.deepEqual(r('what changed since the last audit?').run, ['rms-design-system-engine']);
  assert.deepEqual(r('build the chip like last time').run, ['rms-design-system-engine --component chip']);
});

test('the tokens straight from a Figma file in a format: one command, set up or not, the link and the format asked when missing', () => {
  const LINK = 'https://www.figma.com/design/AbC123xYz0/Acme';
  for (const [q, as] of [['export the tokens from Figma as SCSS', 'scss'], ['give me our Figma variables in CSS and JSON', 'css,json'], ['exporta os tokens do Figma em scss', 'scss'],
    ['extract the tokens from figma in every format', 'all'], ['convert the Figma tokens to Style Dictionary', 'style-dictionary'], ['gera as variáveis do figma em sass', 'scss']]) {
    for (const hasConfig of [true, false]) {
      const x = r(q, { ...P, hasConfig });
      assert.deepEqual(x.run, [`rms-design-system-engine --export-tokens '<the Figma link>' --as ${as}`], `${q} (${hasConfig ? 'set up' : 'nothing set up'})`);
      assert.match(x.ask, /^the link to the Figma file$/, 'no setup question: the link is the one thing missing');
      assert.deepEqual(x.say, [], 'nothing about snapshots: it reads Figma as it is now');
    }
  }
  const full = r(`export the tokens of ${LINK} as css`, { ...P, hasConfig: false });
  assert.deepEqual([full.run, full.ask], [[`rms-design-system-engine --export-tokens '${LINK}' --as css`], undefined]);
  assert.match(r(`export the tokens from ${LINK}`).ask, /^which format \(own for the project's own files, css, scss, json/);
  assert.match(r(`export the tokens from ${LINK} in our own format`).run[0], /--as own$/); assert.match(r(`exporta os tokens de ${LINK} no nosso formato`).run[0], /--as own$/);
  assert.match(full.notes.join(' '), /run the same command again until it writes the files/);
  // A WordPress theme keeps its own route, with the components' styles; a question about the export runs nothing.
  assert.ok(r('export the tokens from Figma to WordPress').run.includes('rms-design-system-engine --wordpress'));
  assert.ok(!r('how do I export the tokens as css?').run.some((c) => c.includes('--export-tokens')));
  assert.ok(!r('check the button tokens').run.some((c) => c.includes('--export-tokens')));
});

test('the tokens as a WordPress theme\'s files, with the theme\'s folder when the request names one; a question about it, or a saved theme, is not that', () => {
  for (const q of ['export the tokens to WordPress', 'sync our theme.json with Figma', 'give me a WordPress theme.json from Figma', 'exporta os tokens para o WordPress']) {
    assert.deepEqual([r(q).recipe, r(q).run], ['refresh-figma', ['rms-design-system-engine --refresh-figma', 'rms-design-system-engine --wordpress']], q);
  }
  assert.match(r('export the tokens to WordPress').notes.join(' '), /its variables and its components/, 'Figma read again first: the theme takes its tokens and its components');
  assert.match(r('export the tokens to WordPress').say.join(' '), /The WordPress theme uses the committed snapshots/, 'with no Figma tool here, the person hears the theme comes from the last capture');
  assert.deepEqual(r('exporta os tokens para o tema WordPress em ../acme-theme').run.at(-1), 'rms-design-system-engine --wordpress ../acme-theme [--apply]');
  assert.deepEqual(r('update the WordPress theme at ~/sites/acme/wp-content/themes/acme.').run.at(-1), 'rms-design-system-engine --wordpress "~/sites/acme/wp-content/themes/acme" [--apply]', 'quoted, and the engine reads the ~ as the home');
  assert.equal(r('export the tokens to WordPress').ask, undefined, 'no theme named: nothing to ask');
  assert.ok(!r('how does the WordPress export work?').run.some((c) => c.includes('--wordpress')));
  // Nothing set up yet: setup here, from Figma alone, the Figma link the only question, and the export right after.
  const fresh = r('export the Figma tokens to WordPress', { ...P, hasConfig: false, noCode: true });
  assert.equal(fresh.recipe, 'first-setup');
  assert.deepEqual(fresh.run, ["rms-design-system-engine --init --figma-url='<the Figma link>' --project='.' --build --then='export the Figma tokens to WordPress'"], 'this folder, built from Figma, since it has no code');
  assert.match(fresh.ask, /^the link to the design system's Figma file \(needed, and the only question/);
  assert.doesNotMatch(fresh.ask, /code is|documentation/, 'no question about the code or the documentation: the theme needs neither');
  const linked = r('export the Figma tokens to WordPress from https://www.figma.com/design/AbC123/Acme', { ...P, hasConfig: false, noCode: true });
  assert.equal(linked.ask, null, 'the link given: no question at all');
  assert.match(linked.run[0], /^rms-design-system-engine --init --figma-url='https:\/\/www\.figma\.com\/design\/AbC123\/Acme' --project='\.' --build --then=/);
  const themed = r('exporta os tokens do figma para o tema wordpress em ../acme-theme', { ...P, hasConfig: false, noCode: false });
  assert.match(themed.run[0], /--project='\.' --then='exporta os tokens do figma para o tema wordpress em \.\.\/acme-theme'$/, 'a folder with code is used as it is, and the folder named is the theme\'s, carried on to the export');
  assert.match(r('check the button', { ...P, hasConfig: false }).ask, /optional: without it only the code is checked/, 'any other request keeps Figma optional');
  // Set up from its code alone: the link is asked before anything runs, and only the Figma file changes.
  const codeOnly = r('export the tokens to WordPress', { ...P, noFigma: true });
  assert.deepEqual(codeOnly.run, ["rms-design-system-engine --init --figma-url='<the Figma link>'", 'rms-design-system-engine --refresh-figma', 'rms-design-system-engine --wordpress']);
  assert.match(codeOnly.ask, /needed: the WordPress theme is made from Figma's variables, and this project was set up without one/);
  const given = r('export the tokens to WordPress from https://www.figma.com/design/AbC123/Acme', { ...P, noFigma: true });
  assert.equal(given.run[0], "rms-design-system-engine --init --figma-url='https://www.figma.com/design/AbC123/Acme'");
  assert.equal(given.ask, undefined, 'the link given is not asked again');
  assert.ok(!(r('save dark.theme.json to the themes store').run ?? []).some((c) => c.includes('--wordpress')));
});

test('the theme\'s folder however it is said, and the person always asked whether the theme itself is changed', () => {
  const folderOf = (q) => r(q).run.at(-1).replace(/^rms-design-system-engine --wordpress /, '').replace(/ \[--apply\]$/, '');
  const said = [
    ['exporta os tokens para o theme.json em ~/Local Sites/acme/app/public/wp-content/themes/acme/theme.json', '"~/Local Sites/acme/app/public/wp-content/themes/acme/theme.json"', 'a space in a local site\'s folder'],
    ['export the tokens to WordPress in "/Users/someone/Local Sites/acme/wp-content/themes/acme"', '"/Users/someone/Local Sites/acme/wp-content/themes/acme"', 'in quotes'],
    ['exporta os tokens para o theme.json em `~/sites/acme/theme.json`', '"~/sites/acme/theme.json"', 'in backticks'],
    ['exporta para o WordPress no tema wp-content/themes/acme', 'wp-content/themes/acme', 'no leading dot'],
    ['export the tokens to WordPress into C:\\sites\\acme\\theme.json', '"C:\\\\sites\\\\acme\\\\theme.json"', 'a Windows path, its backslashes kept from the shell'],
    ['exporta os tokens para /srv/acme/theme.json, por favor', '/srv/acme/theme.json', 'the punctuation after it is not the path\'s'],
  ];
  for (const [q, folder, why] of said) assert.equal(folderOf(q), folder, why);
  assert.equal(themeFolderSaid('export the Figma tokens to WordPress from https://www.figma.com/design/AbC123/Acme'), null, 'a link is never the folder');
  assert.equal(themeFolderSaid('escreve os tokens no theme.json do tema acme-theme'), null, 'a theme\'s name alone is not a folder');
  assert.equal(themeFolderSaid('exporta e/ou sincroniza o theme.json'), null);
  // Asked every time, whatever the words: "write it to our theme" reads either way, and a wrong guess changes their code.
  for (const q of ['escreve os tokens no theme.json em ../acme', 'apply the Figma tokens to our WordPress theme in ../acme', 'exporta os tokens para o tema WordPress em ../acme']) {
    const x = r(q);
    assert.equal(x.recipe, 'refresh-figma', q);
    assert.equal(x.run.at(-1), 'rms-design-system-engine --wordpress ../acme [--apply]', q);
    assert.match(x.ask, /^whether to change the theme in \.\.\/acme itself \(its files written, a patch kept that undoes it\) or only make the patch/, q);
    assert.match(x.askHow, /--apply when they want the theme changed, left out for the patch only/);
  }
  const both = r('export the tokens to WordPress in ../acme', { ...P, noFigma: true });
  assert.match(both.ask, /Figma file .*, and whether to change the theme in \.\.\/acme/, 'one message with both questions');
  assert.match(both.askHow, /the link in --figma-url, and --apply/);
});

test('Code Connect files drafted from the contracts, for the components that have none; a check of the ones there, or how to write one, is not that', () => {
  for (const q of ['draft the Code Connect files', 'write Code Connect files for the components that have none', 'cria os rascunhos de code connect']) {
    assert.deepEqual([r(q).recipe, r(q).run], ['ask-the-system', ['rms-design-system-engine --code-connect-draft']], q);
  }
  assert.notDeepEqual(r('check the Code Connect mappings').run, ['rms-design-system-engine --code-connect-draft']);
  assert.notDeepEqual(r('how do I write a Code Connect file?').run, ['rms-design-system-engine --code-connect-draft']);
});

test('asked to keep the control center up to date by itself: a round now, since nothing does it by itself', () => {
  // Nothing rebuilds a control center on its own - no job on anyone's computer, nothing on a schedule - so the answer to
  // "turn it on" and to "turn it off" is the same: a round is asked for, and builds only what the change reached.
  for (const t of ['update the control center automatically every time there is a change', 'keep the control center up to date by itself', 'stop updating the control center automatically']) {
    assert.deepEqual([r(t).recipe, r(t).run], ['publish-control-center', ['rms-design-system-engine --auto']], t);
    assert.match(r(t).notes.join(' '), /Nothing rebuilds the control center by itself/, t);
  }
  assert.deepEqual(r('publish the control center for the team').run, ['rms-design-system-engine --publish-control-center']);
  assert.deepEqual(r('build the control center').run, ['rms-design-system-engine --control-center']);
});

test('a routed command an MCP tool runs is said as that tool too, for an agent with no shell; one no tool runs is not', async () => {
  const { routeText } = await import('../lib/route.mjs');
  const t = routeText({ recipe: 'ask-the-system', run: ['rms-design-system-engine --query radius', 'rms-design-system-engine --summary', 'rms-design-system-engine --control-center'], notes: [] }, '');
  assert.match(t, /^RUN: rms-design-system-engine --query radius$/m, 'the shell first, where there is one');
  assert.match(t, /^RUN \(no shell\): the query tool \(terms: radius\)$/m);
  assert.match(t, /^RUN \(no shell\): the summary tool$/m);
  assert.doesNotMatch(t, /RUN \(no shell\):.*control-center/, 'a command no tool runs is not offered as one');
});

test('a prototype that names the heading it should have is a prototype, never the wording review', () => {
  const ask = 'prototype an empty state for the projects list with our design system: a heading, one sentence saying there are no projects yet, an illustration, and a button to create a project.';
  assert.equal(route(ask, P).recipe, 'prototype', 'a Codex run that routed this got the full audit and its wording review');
  assert.equal(route('which headings and labels should someone look at first?', P).recipe, 'full-audit', 'the wording review is still asked for by its own words');
});

test('a question about what a component does or is for is answered from the system, never taken for a check', () => {
  for (const [t, name] of [['what does the chip do', 'chip'], ['para que serve o chip?', 'chip'], ['when should I use the button', 'button'], ['what is the field for?', 'field']]) {
    assert.deepEqual([r(t).recipe, r(t).run], ['ask-the-system', [`rms-design-system-engine --query ${name}`]], t);
  }
  assert.equal(r('check the button').recipe, 'audit-component', 'a request to check stays a check');
  assert.equal(r('fix the chip').recipe, 'fix-a-difference');
});

test('new UI that names a colour asks the system for that colour too', async () => {
  const { colourWords } = await import('../lib/route.mjs');
  assert.deepEqual(colourWords('a small green Saved'), ['green']);
  assert.deepEqual(colourWords('um aviso vermelho de erro'), ['warning', 'red', 'error']);
  assert.deepEqual(colourWords('add a card'), []);
});

test('a request about the engine itself goes to its recipe, never to setup or an audit', () => {
  const none = { hasConfig: false, components: [] };
  for (const q of ['new ideas for the engine: picking a token by its job or by its step number', 'I found a bug in the engine', 'an idea for this engine, from an article', 'ideias novas para o motor', 'change the engine\'s own code so the router reads this']) {
    for (const p of [P, none]) assert.deepEqual([r(q, p).recipe, r(q, p).run], ['engine-ideas', []], q);
  }
  assert.match(routeText(r('new ideas for the engine', none), '', 'rms-design-system-engine'), /\nNEXT: answer from the recipe below/);
  // The engine named as the tool that runs is no request about the engine.
  assert.equal(r('run the engine on the chip').recipe, 'audit-component');
  assert.equal(r('run the engine on the chip', none).recipe, 'first-setup');
  assert.equal(r('the engine says the chip fails, fix it').recipe, 'fix-a-difference');
});

test('a question about what the engine itself checks is answered by the engine, set up or not, however it is asked', () => {
  const none = { hasConfig: false, components: [] };
  const asked = [
    'does the engine flag unused tokens?', 'Does the engine also flag near duplicates, or only values that drift from the code?', 'can the engine detect colours that look the same',
    'will the tool catch tokens nobody uses', 'would the skill report duplicate tokens?', 'does it flag near duplicates too?', 'can it find dead tokens?', 'do you check for unused variables?',
    'do you also catch two greys that are almost the same?', 'what does the engine check?', 'which things does the engine look for in tokens', 'what checks does the engine run on tokens?',
    'is there a check for tokens nothing uses?', 'is there any check for near duplicates', 'are unused tokens flagged?', 'are near duplicate colours detected too?',
    'o motor deteta cores parecidas?', 'o motor também apanha tokens que ninguém usa?', 'há alguma verificação para tokens duplicados?', 'o que é que o motor verifica nos tokens?',
    // Inside a longer message, as people write it.
    'The check I would want first is a boring one: tokens that exist but nobody uses. People keep asking which of two similar greys is the right one. Does the engine flag near duplicates too, or only values that drift from code?',
  ];
  for (const q of asked) for (const p of [P, none]) {
    const got = r(q, p);
    assert.deepEqual([got.recipe, got.question, got.run.length], ['ask-the-system', true, 1], q);
    assert.ok(got.run[0].startsWith("rms-design-system-engine --rules '") && got.run[0].endsWith("'"), q);
    assert.match(got.notes.join(' '), /run no audit and no setup/, q);
  }
  // The question reaches the command whole, an apostrophe in it kept for the shell.
  assert.equal(r("does the engine flag what nobody's using?", none).run[0], `rms-design-system-engine --rules 'does the engine flag what nobody'\\''s using?'`);
  const text = routeText(r('does the engine flag unused tokens?', none), '', 'rms-design-system-engine');
  assert.match(text, /\nRUN \(no shell\): the rules tool \(words: does the engine flag unused tokens\?\)/);
  assert.match(text, /\nNEXT: run the command above and answer from what it prints/);
  // A request to check something is still a check, a component named keeps its own route, and what a run found is that run's summary.
  assert.equal(r('can you check the chip').recipe, 'audit-component');
  assert.equal(r('check everything').recipe, 'full-audit');
  assert.equal(r('does the engine flag the chip?').recipe, 'audit-component');
  assert.deepEqual(r('what did the audit find?').run, ['rms-design-system-engine --summary']);
  assert.equal(r('an idea for the engine: does it flag unused tokens', none).recipe, 'engine-ideas');
  assert.equal(r('set up the parity for this project', none).recipe, 'first-setup');
});

test('a link to the frames a team builds its pages from keeps them as templates; a new template in Figma is still built', () => {
  const L = 'https://www.figma.com/design/AbC123/T?node-id=12-34';
  for (const q of [`use these Figma frames as our page templates ${L}`, `our templates are here: ${L}.`, `os modelos de página estão aqui ${L}`]) {
    assert.deepEqual([r(q).recipe, r(q).run], ['refresh-figma', [`rms-design-system-engine --templates-from '${L}'`]], q);
  }
  assert.equal(r('make a new page template in Figma like Settings').recipe, 'build-component-figma');
  assert.deepEqual(r('use https://www.figma.com/design/AbC123/T instead').run, ["rms-design-system-engine --init --figma-url='https://www.figma.com/design/AbC123/T'"], 'a file with no frame named is the file to read');
});

test('a link to one Figma screen asked to be built, or asked about first, is checked before any code', () => {
  const L = 'https://www.figma.com/design/AbC123/T?node-id=12-34';
  for (const q of [`build this screen ${L}`, `implement this design from Figma ${L}.`, `is this screen ready to build? ${L}`, `can an agent build from ${L}?`, `check this Figma screen before we build it ${L}`, `turn this frame into code ${L}`, `constrói este ecrã ${L}`, `este ecrã está pronto para construir? ${L}`]) {
    assert.deepEqual([r(q).recipe, r(q).run, r(q).question], ['build-from-figma', [`rms-design-system-engine --screen-ready '${L}'`], false], q);
  }
  // Another request that happens to carry a link keeps its own answer.
  for (const q of [`prototype this screen ${L}`, `check the designed screens for accessibility ${L}`, `use these Figma frames as our page templates ${L}`, `build this screen https://www.figma.com/design/AbC123/T`, `build the control center from ${L}`]) assert.doesNotMatch(r(q).run.join(' '), /--screen-ready/, q);
});

test('a product added by its repository: the Products page\'s request, or said in words, runs --add-product then builds', () => {
  const sent = route('rms-design-system-engine add a product from its repository: https://github.com/acme/gallery-app, named "Gallery App"', { names: ['tidepool'] });
  assert.equal(sent.recipe, 'publish-control-center');
  assert.deepEqual(sent.run, ["rms-design-system-engine --add-product 'https://github.com/acme/gallery-app' --name 'Gallery App'", 'rms-design-system-engine --control-center'], 'never read as another system, nor as a request about the engine');
  assert.deepEqual(route('adiciona o produto acme/store do repositório').run[0], "rms-design-system-engine --add-product 'acme/store'", 'in Portuguese');
  assert.deepEqual(addProductAsked('add a product from its repository: acme/x, named "O\'Brien Shop"'), { link: 'acme/x', name: "O'Brien Shop" }, 'an apostrophe stays in the name');
  const none = route('add a product from its repository');
  assert.equal(none.ask, "the product's repository link, on GitHub or GitLab", 'no link: asked for before anything runs');
  assert.equal(addProductAsked('how do I add a product from a repository?'), null, 'a question is answered, not run');
  assert.equal(addProductAsked('add a product card to the page'), null, 'a product named without a repository is another request');
});

test('a screen asked for in plain words is a prototype; one of the product\'s own code, or of the engine\'s, is not', () => {
  for (const ask of ['Preciso de um ecrã para ver as faturas: procurar, filtrar por estado, escolher várias', 'Design the home page a customer sees after signing in: a top bar and a button to pay', 'I need a screen to see invoices, with hover states', 'Quero uma página para gerir clientes', 'Faz um ecrã de contacto', 'Show me a dashboard for operations',
    'I need the screen a support agent uses to handle one request: the conversation, a reply button, its status and priority', 'Preciso do ecrã de detalhe de uma encomenda', 'Quero a página onde o cliente muda de tarifário'])
    assert.equal(route(ask, P).recipe, 'prototype', ask);
  assert.ok(tellsAScreen('I need the screen a clerk uses', ['Screen']), 'a system with a component called Screen');
  assert.ok(!tellsAScreen('I need the screen for the Shelf', ['Shelf']));
  for (const ask of ['I need the screen that uses the button', 'I need the page for button', 'I want the page to load faster', 'add a confirmation to the settings page', 'I want the audit page', 'show me the control center', 'check the hover state of the button', 'design tokens are out of date', 'a página está errada, corrige'])
    assert.notEqual(route(ask, P).recipe, 'prototype', ask);
});
