// A component put inside another by an example: when an option of the outer one is tried, a button put in it that keeps
// its own colour is the pair the check made, and is advice. A button the outer component writes itself is its own, and is
// judged in full. Slots say which is which in a web component (a11y-components-of-code.test.mjs). React, Vue and Angular
// each say it their own way, read here from a project of each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const tools = (kind) => join(ENGINE, 'test', `.${kind}-tools`, 'node_modules');
const ready = (kind, ...pkgs) => (CHROME && typeof WebSocket !== 'undefined' && pkgs.every((p) => existsSync(join(tools(kind), p))) ? false
  : `no Chrome, or no ${kind} build tools (npm ci --prefix test/.${kind}-tools)`);
// A small system of each framework, written here: its setup, one token, and these components alone.
const SETUP = {
  react: { 'vite.config.js': "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n" },
  vue: {},
  angular: { 'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ES2022', moduleResolution: 'bundler', strict: true, experimentalDecorators: true, useDefineForClassFields: false, skipLibCheck: true }, angularCompilerOptions: { strictTemplates: true } }) },
};
const project = (kind, files) => {
  const dir = tempDir(`put-in-${kind}-`), all = {
    'package.json': JSON.stringify({ name: `shelves-${kind}`, private: true, type: 'module', ...(kind === 'react' ? { dependencies: { react: '19', 'react-dom': '19' } } : {}) }),
    'ds-config.json': JSON.stringify({ name: 'Shelves', paths: { themeCSS: 'styles/tokens.css' } }),
    'styles/tokens.css': ':root { --shelf-gap: 12px; }\n', ...SETUP[kind], ...files,
  };
  for (const [f, text] of Object.entries(all)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  symlinkSync(tools(kind), join(dir, 'node_modules'), 'dir');
  return dir;
};
// The words found hard to read, each with whether it is a fault or advice.
const judged = async (dir) => {
  const p = spawn(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], { cwd: dir, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME } });
  let out = '', err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  const t = setTimeout(() => p.kill(), budget(280000));
  await new Promise((r) => p.on('close', r)); clearTimeout(t);
  const at = out.indexOf('{\n'); assert.ok(at >= 0, `${out.slice(-1500)}\n${err.slice(-1500)}`);
  const found = {};
  for (const i of JSON.parse(out.slice(at)).issues.filter((x) => x.issue === 'contrast')) for (const w of ['Put in', 'Its own']) if (JSON.stringify(i).includes(w)) found[w] = i.severity === 'advisory' ? 'advice' : 'fault';
  return { found, said: `${out.slice(0, 1500)}\n${err.slice(-1500)}` };
};
const EXPECTED = { 'Put in': 'advice', 'Its own': 'fault' };
const DARK = 'background:#002;color:#fff;padding:12px', PALE = 'background:#fff;color:#111;padding:12px', GO = 'background:none;border:0;color:#111';
// The same three as React writes them.
const JSX_DARK = "{ background: '#002', color: '#fff', padding: '12px' }", JSX_PALE = "{ background: '#fff', color: '#111', padding: '12px' }", JSX_GO = "{{ background: 'none', border: '0', color: '#111' }}";

test('React: a button put in a tried option is advice, and one the component writes is its own', { skip: ready('react', 'vite', 'react'), timeout: budget(300000) }, async () => {
  const at = 'src/components/';
  const box = (n, props, inside) => `import { Go } from './Go.jsx';\n/** @param {{ tone?: 'pale' | 'dark' }} props */\nexport function ${n}({ tone = 'pale'${props} }) { return <section style={tone === 'dark' ? ${JSX_DARK} : ${JSX_PALE}}>${inside}</section>; }\n`;
  const { found, said } = await judged(project('react', {
    [`${at}Go.jsx`]: `export function Go({ children }) { return <button type="button" style=${JSX_GO}>{children}</button>; }\n`,
    [`${at}Holder.jsx`]: box('Holder', ', children', '{children}'),
    [`${at}Holder.stories.jsx`]: "import { Holder } from './Holder.jsx';\nimport { Go } from './Go.jsx';\nexport default { component: Holder };\nexport const Default = (args) => <Holder {...args}><Go>Put in</Go></Holder>;\n",
    [`${at}Writer.jsx`]: box('Writer', '', '<Go>Its own</Go>'),
  }));
  assert.deepEqual(found, EXPECTED, said);
});

test('Vue: a button put in a tried option is advice, and one the component writes is its own', { skip: ready('vue', 'vite', 'vue'), timeout: budget(300000) }, async () => {
  const at = 'components/';
  const box = (name, inside, only = '') => `<script setup>\nimport HbGo from './HbGo.vue';\ndefineProps({ tone: { type: String, default: 'pale', validator: (v) => ['pale', 'dark'].includes(v) } });\n</script>\n<template><section${only} class="${name}" :style="tone === 'dark' ? '${DARK}' : '${PALE}'">${inside}</section></template>\n`;
  const { found, said } = await judged(project('vue', {
    [`${at}HbGo.vue`]: `<template><button class="hb-go" type="button" style="${GO}"><slot /></button></template>\n`,
    [`${at}HbHolder.vue`]: box('hb-holder', '<slot />', ' v-if="$slots.default"'),
    [`${at}HbHolder.stories.js`]: "import HbHolder from './HbHolder.vue';\nimport HbGo from './HbGo.vue';\nexport default { component: HbHolder };\nexport const Default = { render: (args) => ({ components: { HbHolder, HbGo }, setup: () => ({ args }), template: '<HbHolder v-bind=\"args\"><HbGo>Put in</HbGo></HbHolder>' }) };\n",
    [`${at}HbWriter.vue`]: box('hb-writer', '<HbGo>Its own</HbGo>'),
  }));
  assert.deepEqual(found, EXPECTED, said);
});

test('Angular: a button put in a tried option is advice, and one the component writes is its own', { skip: ready('angular', '@angular/core', '@angular/compiler-cli', '@angular/platform-browser', '@angular/build'), timeout: budget(300000) }, async () => {
  const at = 'src/components/';
  const box = (tag, cls, inside, imports, open = '') => `import { Component, Input, contentChildren } from '@angular/core';\nimport { AcmeGoComponent } from './acme-go.component';\n@Component({ selector: '${tag}', standalone: true, imports: [${imports}], template: \`${open}<section [style]="tone === 'dark' ? '${DARK}' : '${PALE}'">${inside}</section>${open ? '}' : ''}\` })\nexport class ${cls} { @Input() tone: 'pale' | 'dark' = 'pale'; held = contentChildren(AcmeGoComponent); }\n`;
  const { found, said } = await judged(project('angular', {
    [`${at}acme-go.component.ts`]: `import { Component } from '@angular/core';\n@Component({ selector: 'acme-go', standalone: true, template: '<button type="button" style="${GO}"><ng-content /></button>' })\nexport class AcmeGoComponent {}\n`,
    [`${at}acme-holder.component.ts`]: box('acme-holder', 'AcmeHolderComponent', '<ng-content />', '', '@if (held().length) {'),
    [`${at}acme-holder.stories.ts`]: "import type { Meta, StoryObj } from '@storybook/angular';\nimport { argsToTemplate, moduleMetadata } from '@storybook/angular';\nimport { AcmeHolderComponent } from './acme-holder.component';\nimport { AcmeGoComponent } from './acme-go.component';\nconst meta: Meta<AcmeHolderComponent> = { component: AcmeHolderComponent, decorators: [moduleMetadata({ imports: [AcmeGoComponent] })] };\nexport default meta;\nexport const Default: StoryObj<any> = { args: { tone: 'pale' }, render: (args: any) => ({ props: args, template: `<acme-holder ${argsToTemplate(args)}><acme-go>Put in</acme-go></acme-holder>` }) };\n",
    [`${at}acme-writer.component.ts`]: box('acme-writer', 'AcmeWriterComponent', '<acme-go>Its own</acme-go>', 'AcmeGoComponent'),
  }));
  assert.deepEqual(found, EXPECTED, said);
});
