// A prototype page written in an Angular, Lit or plain Web Components system as its own components are, read and drawn
// as a Vue or a React page is: its framework told by its class, never taken for JSX, its template held to the system,
// and the page drawn and measured by the project's own Angular or Lit.
//
// The real tests use each system's own build, laid in gitignored folders as CI does:
//   npm ci --prefix test/.lit-tools
//   npm ci --prefix test/.angular-tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { syntaxOf, splitSource, parseMarkup } from '../lib/page-check.mjs';
import { pageFileName } from '../lib/prototype.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { budget, fixtureProject } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

const NG = "import { Component } from '@angular/core';\n@Component({\n  selector: 'settings-page',\n  standalone: true,\n  template: `<div>\n    <acme-button tone=\"quiet\" [disabled]=\"busy\" (click)=\"save()\">Save</acme-button>\n  </div>`,\n})\nexport class SettingsPageComponent {}\n";
const LIT = "import { LitElement, html } from 'lit';\nexport class SettingsPage extends LitElement {\n  render() {\n    return html`<acme-chip .selected=${true} @click=${this.pick}>Email</acme-chip>`;\n  }\n}\ncustomElements.define('settings-page', SettingsPage);\n";
const PLAIN = "export class SettingsPage extends HTMLElement {\n  connectedCallback() {\n    this.attachShadow({ mode: 'open' }).innerHTML = `<acme-badge>New</acme-badge>`;\n  }\n}\ncustomElements.define('settings-page', SettingsPage);\n";

test('a page in a .ts or .js file is read by its class: Angular as Angular, Lit and a custom element as HTML, never as JSX', () => {
  assert.equal(syntaxOf('prototypes/settings.component.ts', NG), 'angular');
  assert.equal(syntaxOf('prototypes/settings.ts', LIT), 'html');
  assert.equal(syntaxOf('prototypes/settings.js', PLAIN), 'html');
  assert.equal(syntaxOf('prototypes/Settings.js', 'export const Settings = () => <div />;'), 'jsx', 'a React page in a .js file is still JSX');
  assert.equal(syntaxOf('prototypes/settings.ts'), 'jsx', 'with no text to read, as before');
});

test("each one's template is what is checked, its lines where the file has them, and Angular's bindings are read as Angular writes them", () => {
  const ng = splitSource('prototypes/settings.component.ts', NG);
  assert.equal(ng.syntax, 'angular');
  assert.match(ng.markup, /<acme-button tone="quiet"/);
  assert.equal(ng.markup.split('\n').findIndex((l) => /acme-button/.test(l)) + 1, 6, 'on line 6, as in the file');
  const button = parseMarkup(ng.markup, { syntax: 'angular' }).children[0].children[0];
  assert.deepEqual(button.attrs.map((a) => [a.raw, a.kind, a.name]), [['tone', 'prop', 'tone'], ['[disabled]', 'prop', 'disabled'], ['(click)', 'event', 'click']]);
  const url = splitSource('/x/settings.component.ts', "import { Component } from '@angular/core';\n@Component({ selector: 'settings-page', templateUrl: './settings.component.html' })\nexport class S {}\n", { read: () => '<acme-chip [selected]="true">Email</acme-chip>' });
  assert.match(url.markup, /<acme-chip/, 'the templateUrl file is read');
  const lit = splitSource('prototypes/settings.ts', LIT);
  assert.equal(lit.syntax, 'html');
  assert.deepEqual(parseMarkup(lit.markup, { syntax: 'html' }).children[0].attrs.map((a) => [a.raw, a.kind]), [['.selected', 'prop'], ['@click', 'event']]);
  assert.match(splitSource('prototypes/settings.js', PLAIN).markup, /<acme-badge>New<\/acme-badge>/, "a custom element's shadow root markup");
});

test("the page an agent is told to write is named in the system's framework, never .jsx for an Angular or a Lit system", () => {
  assert.equal(pageFileName([{ syntax: 'angular', file: 'src/acme-button.component.ts' }]), '<name>.component.ts');
  assert.equal(pageFileName([{ syntax: 'html', file: 'src/components/acme-button.ts' }]), '<name>.ts');
  assert.equal(pageFileName([{ syntax: 'html', file: 'src/components/acme-chip.js' }]), '<name>.js');
  assert.equal(pageFileName([{ syntax: 'html', file: 'elements/acme-chip.html' }]), '<Name>.html');
  assert.equal(pageFileName([{ syntax: 'html', file: 'packages/web/acme-chip.js', published: true }]), '<Name>.html', 'a published package is used by its tags');
  assert.equal(pageFileName([{ syntax: 'vue', file: 'src/Chip.vue' }]), '<Name>.vue');
  assert.equal(pageFileName([{ syntax: 'jsx', file: 'src/Chip.jsx' }]), '<Name>.jsx');
});

// ── The real thing: the route run on a page in each system, drawn by its own build ──
const system = (fixture, tools, file, text) => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', fixture), `proto-${fixture}-`, { overlay: join(ENGINE, 'test', 'fixtures', `${fixture}-parity`) });
  symlinkSync(join(ENGINE, 'test', tools, 'node_modules'), join(dir, 'node_modules'), 'dir');
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', file), text);
  return dir;
};
const route = (dir, file) => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--prototype', `prototypes/${file}`], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME }, timeout: budget(380000) });
const browser = CHROME && typeof WebSocket !== 'undefined';

const LIT_READY = browser && existsSync(join(ENGINE, 'test', '.lit-tools', 'node_modules', 'lit')) ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';
test('a Lit page is drawn by its own Lit at every width, its controls named by the words slotted into them', { skip: LIT_READY, timeout: budget(600000) }, () => {
  const page = "import { LitElement, html } from 'lit';\nimport '../src/components/acme-button.ts';\nimport '../src/components/acme-chip.js';\n\n/** A settings page. */\nexport class SettingsPage extends LitElement {\n  render() {\n    return html`<div>\n      <acme-chip .selected=${true}>Email</acme-chip>\n      <acme-button tone=\"quiet\">Save settings</acme-button>\n    </div>`;\n  }\n}\ncustomElements.define('settings-page', SettingsPage);\n";
  const dir = system('acme-lit', '.lit-tools', 'settings.ts', page);
  const r = route(dir, 'settings.ts');
  const said = r.stdout + r.stderr;
  assert.match(said, /PAGE CHECK {2}·  prototypes\/settings\.ts {2}·  html {2}·  2 system components/, said.slice(0, 2000));
  assert.match(said, /📱 EVERY SIZE {2}Phone \(375px\), Tablet \(768px\), Desktop \(1280px\)/, 'drawn and measured, never "not built yet"');
  assert.doesNotMatch(said, /not built yet/);
  assert.match(said, /"Save settings" changes nothing on the page when it is clicked/, 'named by its slotted words, never "an unnamed button"');
  assert.ok(existsSync(join(dir, '.design-system-engine-out', 'prototypes', 'settings@phone.png')), 'the page as a person sees it, kept');
});

const NG_TOOLS = join(ENGINE, 'test', '.angular-tools', 'node_modules');
const NG_READY = browser && ['@angular/core', '@angular/compiler-cli', '@angular/build'].every((p) => existsSync(join(NG_TOOLS, p))) ? false : 'no Chrome, or no Angular build tools (npm ci --prefix test/.angular-tools)';
test("an Angular page is compiled and drawn by its own Angular, and a prop a component does not take is still caught", { skip: NG_READY, timeout: budget(600000) }, () => {
  const page = (extra) => `import { Component } from '@angular/core';\nimport { AcmeButtonComponent } from '../src/components/acme-button/acme-button.component';\nimport { AcmeChipComponent } from '../src/components/acme-chip.component';\n\n/** A settings page. */\n@Component({\n  selector: 'settings-page',\n  standalone: true,\n  imports: [AcmeButtonComponent, AcmeChipComponent],\n  template: \`<div>\n    <acme-chip [selected]="true">Email</acme-chip>\n    <acme-button tone="quiet"${extra}>Save settings</acme-button>\n  </div>\`,\n})\nexport class SettingsPageComponent {}\n`;
  const dir = system('acme-angular', '.angular-tools', 'settings.component.ts', page(''));
  const r = route(dir, 'settings.component.ts');
  const said = r.stdout + r.stderr;
  assert.match(said, /PAGE CHECK {2}·  prototypes\/settings\.component\.ts {2}·  angular {2}·  2 system components \(acme-chip, acme-button\)/, said.slice(0, 2000));
  assert.match(said, /📱 EVERY SIZE {2}Phone \(375px\)/);
  assert.match(said, /✓ Made of the system/);
  writeFileSync(join(dir, 'prototypes', 'settings.component.ts'), page(' [loudness]="2"'));
  const bad = route(dir, 'settings.component.ts');
  assert.doesNotMatch(bad.stdout, /✅ Ready|✓ Made of the system/, bad.stdout.slice(0, 2000));
  assert.match(bad.stdout, /loudness/, 'the prop acme-button does not take is named');
});
