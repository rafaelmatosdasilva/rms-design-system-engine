// A small system that publishes a package, in each framework, for the tests of what its releases carry for agents
// (agent-files.mjs) and of what a product reads of them (installed-release.mjs). Every name is invented.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { makeFixture } from './helpers.mjs';

export const ENGINE = join(import.meta.dirname, '..', 'audit.mjs');
// The release's own sizes, so two releases differ in what an agent may write.
const sizes = (list) => list.map((s) => `'${s}'`).join(' | ');
export const KINDS = {
  Vue: {
    peer: { vue: '>=3' }, files: (s) => ({
      'src/AcButton.vue': `<script setup lang="ts">\nwithDefaults(defineProps<{ size?: ${sizes(s)}; label?: string }>(), { size: '${s[0]}', label: 'Go' });\n</script>\n<template><button :class="['ac-button']" type="button">{{ label }}</button></template>\n`,
      'src/AcBadge.vue': `<script setup lang="ts">\ndefineProps<{ label?: string }>();\n</script>\n<template><span class="ac-badge">{{ label }}</span></template>\n`,
    }), page: ['src/Page.vue', (size) => `<script setup lang="ts">\nimport { AcButton } from '@acme/ui';\n</script>\n<template><AcButton size="${size}" label="Go" /></template>\n`],
  },
  React: {
    peer: { react: '>=18' }, files: (s) => ({
      'src/AcButton.tsx': `export interface AcButtonProps { size?: ${sizes(s)}; label?: string }\nexport function AcButton({ size = '${s[0]}', label = 'Go' }: AcButtonProps) {\n  return <button className={['ac-button', size].join(' ')} type="button">{label}</button>;\n}\n`,
      'src/AcBadge.tsx': `export interface AcBadgeProps { label?: string }\nexport function AcBadge({ label }: AcBadgeProps) {\n  return <span className="ac-badge">{label}</span>;\n}\n`,
    }), page: ['src/Page.jsx', (size) => `import { AcButton } from '@acme/ui';\nexport const Page = () => <AcButton size="${size}" label="Go" />;\n`],
  },
  Angular: {
    peer: { '@angular/core': '>=17' }, files: (s) => ({
      'src/ac-button.component.ts': `import { Component, input } from '@angular/core';\n\n@Component({ selector: 'ac-button', template: '<button class="ac-button" type="button">{{ label() }}</button>' })\nexport class AcButtonComponent {\n  readonly size = input<${sizes(s)}>('${s[0]}');\n  readonly label = input('Go');\n}\n`,
      'src/ac-badge.component.ts': `import { Component, input } from '@angular/core';\n\n@Component({ selector: 'ac-badge', template: '<span class="ac-badge">{{ label() }}</span>' })\nexport class AcBadgeComponent {\n  readonly label = input('');\n}\n`,
      'ng-package.json': '{\n  "$schema": "./node_modules/ng-packagr/ng-package.schema.json",\n  "lib": {\n    "entryFile": "src/public-api.ts"\n  }\n}\n',
    }), page: ['src/page.component.html', (size) => `<ac-button size="${size}" label="Go"></ac-button>\n`],
  },
  'Web Components': {
    peer: { lit: '>=3' }, files: (s) => ({
      'src/ac-button.ts': `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n\n@customElement('ac-button')\nexport class AcButton extends LitElement {\n  @property() size: ${sizes(s)} = '${s[0]}';\n  @property() label = 'Go';\n  render() { return html\`<button class="ac-button" type="button">\${this.label}</button>\`; }\n}\n`,
      'src/ac-badge.ts': `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n\n@customElement('ac-badge')\nexport class AcBadge extends LitElement {\n  @property() label = '';\n  render() { return html\`<span class="ac-badge">\${this.label}</span>\`; }\n}\n`,
    }), page: ['src/page.html', (size) => `<ac-button size="${size}" label="Go"></ac-button>\n`],
  },
};
const PROPS = (s) => ({
  _updated: '2026-01-01T00:00:00.000Z',
  button: { nodeId: '10:1', properties: { Size: { type: 'VARIANT', defaultValue: s[0], variantOptions: s }, 'Label#1:0': { type: 'TEXT', defaultValue: 'Go' } } },
  badge: { nodeId: '20:1', description: 'A short label.', properties: { 'Label#2:0': { type: 'TEXT', defaultValue: 'New' } } },
});
const VARS = (accent) => ({ _updated: '2026-01-01T00:00:00.000Z', color: { light: { [`${accent}/color`]: '#1f5fd6', 'text/color': '#1b2433' } }, sizing: { 'gap/s': '4px' } });
const CSS = (accent) => `:root {\n  --${accent}: #1f5fd6;\n  --text: #1b2433;\n  --gap-s: 4px;\n}\n.ac-button { background: var(--${accent}); padding: var(--gap-s); }\n.ac-badge { color: var(--text); }\n`;

// One release's own sources. dir: where the package is in the repository.
export function sources(kind, { sizes: s = ['M', 'L'], accent = 'accent' } = {}) {
  return { ...KINDS[kind].files(s), 'src/theme.css': CSS(accent), 'figma/props.json': PROPS(s), 'figma/vars.json': VARS(accent), 'figma/structure.json': { components: {} } };
}
export const CONFIG = (kind) => {
  const files = Object.keys(KINDS[kind].files(['M'])).filter((f) => /badge|button/i.test(f));
  const at = (w) => files.find((f) => f.toLowerCase().includes(w));
  return {
    figma: { modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }] },
    paths: { themeCSS: 'src/theme.css', snapshotVars: 'figma/vars.json', snapshotStructure: 'figma/structure.json', compPropsSnapshot: 'figma/props.json', plugins: [], pluginCSS: [] },
    componentFiles: { button: at('button'), badge: at('badge') },
  };
};
export const PACKAGE = (kind, version = '1.0.0', more = {}) => `${JSON.stringify({ name: '@acme/ui', version, files: ['src'], peerDependencies: KINDS[kind].peer, ...more }, null, 2)}\n`;

export const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Acme', '-c', 'user.email=acme@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
export const put = (dir, files) => { for (const [f, c] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof c === 'string' ? c : JSON.stringify(c, null, 2)); } };
// The system in a folder of its own inside a parent, so a product can sit beside it.
export function acmeSystem(kind, { version = '1.0.0', pkg = {}, files = {}, config = {}, ...release } = {}) {
  const top = makeFixture({}), dir = join(top, 'system');
  put(dir, { ...sources(kind, release), 'package.json': PACKAGE(kind, version, pkg), 'ds-config.json': { ...CONFIG(kind), ...config }, '.gitignore': '.design-system-engine-out/\ncontracts/\n', ...files });
  git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'start');
  return { top, dir };
}
export function engine(cwd, ...args) {
  const env = { ...process.env, CI: '' };
  delete env.DESIGN_SYSTEM_ENGINE_PRODUCT_DIR;
  const r = spawnSync(process.execPath, [ENGINE, ...args], { cwd, env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, out: `${r.stdout}${r.stderr}` };
}
// A package's published files put in a product's node_modules, as an install does: only what npm packs.
export function install(product, packageDir, list, name = '@acme/ui') {
  const to = join(product, 'node_modules', ...name.split('/'));
  for (const f of list) cpSync(join(packageDir, f), join(to, f));
  return to;
}
export const read = (...p) => readFileSync(join(...p), 'utf8');
