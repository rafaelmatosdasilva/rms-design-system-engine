// component-harness.mjs: a React design system's components rendered from their own code, so the accessibility check
// tries them in the browser without a dev server (build mode, or no page to open).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { harnessCases, propsOf, pageColours, loadTypeScript, variantsFromCode } from '../lib/component-harness.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir, jsonFrom } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const TIDEPOOL = join(ENGINE, 'test', 'fixtures', 'tidepool-figma');
const REF = join(ENGINE, 'test', 'skill-evals', 'build-reference');
const CHROME = findChrome({ playwright: true });

test('each component in its Figma variants: the default, each other value, each switch flipped; interaction states are left to the browser', () => {
  const entry = { properties: { 'Label#1:0': { type: 'TEXT', defaultValue: 'Save' }, State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Hover', 'Error'] }, Disabled: { type: 'VARIANT', defaultValue: 'False', variantOptions: ['False', 'True'] }, 'Icon#1:2': { type: 'BOOLEAN', defaultValue: false } } };
  const cases = harnessCases(entry);
  assert.deepEqual(cases.map((c) => c.label), ['default', 'State=Error', 'Disabled=True', 'Icon=true']);
  assert.deepEqual(cases[0].props, { Label: 'Save', label: 'Save', State: 'Default', state: 'Default', Disabled: false, disabled: false, Icon: false, icon: false });
  assert.deepEqual(propsOf({ 'Show Icon': 'True' }), { 'Show Icon': true, showIcon: true });
});

test('a state axis whose Figma default is a state it is brought into starts at rest, and that state is a case of its own', () => {
  // The set lists disabled first, so Figma's default is disabled: drawn only there, Tab would pass it by and nothing
  // else of it would ever be tried.
  const entry = { properties: { 'labelContent#1:0': { type: 'TEXT', defaultValue: 'Label' }, state: { type: 'VARIANT', defaultValue: 'disabled', variantOptions: ['disabled', 'default', 'error', 'loading'] } } };
  const cases = harnessCases(entry);
  assert.equal(cases[0].props.state, 'default', 'the default case is the field a person meets');
  assert.deepEqual(cases.map((c) => c.label), ['default', 'state=disabled', 'state=error', 'state=loading']);
  // With no resting word among the options, the first that is no such state.
  const kinds = harnessCases({ properties: { status: { type: 'VARIANT', defaultValue: 'error', variantOptions: ['error', 'info', 'success'] } } });
  assert.equal(kinds[0].props.status, 'info');
});

test('the page sits on the system\'s own surface and text colour when its CSS names them', () => {
  assert.deepEqual(pageColours(':root { --surface-page: #fff; --text-primary: #111; --chip-background: #eee; }'), { surface: '--surface-page', ink: '--text-primary' });
  assert.deepEqual(pageColours(':root { --bg: #fff; --fg: #000; }'), { surface: '--bg', ink: '--fg' });
  assert.deepEqual(pageColours(':root { --chip-background: #eee; }'), { surface: null, ink: null });
  // A page background named by neither word (an elevation): the variable the system's own CSS paints its page with.
  assert.equal(pageColours(':root { --sys-surface-elevation-mid: #fff; } html { background: var(--sys-surface-elevation-mid); }').surface, '--sys-surface-elevation-mid');
  assert.equal(pageColours('body, html { margin: 0; background-color: var(--app-layer-1) }').surface, '--app-layer-1');
});

const tidepool = (stepper = null) => {
  const dir = tempDir('harness-');
  cpSync(TIDEPOOL, dir, { recursive: true });
  cpSync(join(REF, 'src'), join(dir, 'src'), { recursive: true });
  if (stepper) writeFileSync(join(dir, 'src/components/Stepper.jsx'), stepper);
  return dir;
};
const check = (dir) => {
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(200000), env: { ...process.env, CHROME_PATH: CHROME } }); } catch (e) { out = e.stdout ?? ''; }
  return jsonFrom(out, 'the check');
};
const ready = CHROME && loadTypeScript(ENGINE) ? false : 'no Chrome or no TypeScript available';

test('build mode: the reference components, rendered from their code, show only what the design itself lacks (an error shown by colour alone)', { skip: ready, timeout: budget(300000) }, () => {
  const d = check(tidepool());
  assert.match(String(d.target), /rendered from their code/);
  // Advice beyond AA (a control under the comfortable 44px touch size) is not something the design lacks.
  assert.deepEqual(d.issues.filter((i) => i.severity !== 'advisory').map((i) => `${i.issue} ${i.selector}`), ['rolecontract field (textbox): in its error state the error is shown only by its look: there is no message to read (WCAG 3.3.1). The design needs an error message part, linked to the field with aria-describedby (send it back to Figma)'], JSON.stringify({ issues: d.issues, notRead: d.notRead }));
});

test('build mode: a stepper with nameless step buttons and no keys is caught on its own code', { skip: ready, timeout: budget(300000) }, () => {
  const bad = `import { useState } from 'react';
import './stepper.css';
export function Stepper({ Value = '1' }) {
  const [v, setV] = useState(Number(Value));
  return (<div className="stepper"><button type="button" className="stepper__step" onClick={() => setV(v - 1)}><svg width="12" height="12"><rect x="1" y="5" width="10" height="2" /></svg></button><span className="stepper__value" role="spinbutton" aria-valuenow={v}>{v}</span><button type="button" className="stepper__step" onClick={() => setV(v + 1)}><svg width="12" height="12"><rect x="5" y="1" width="2" height="10" /></svg></button></div>);
}`;
  const d = check(tidepool(bad));
  const says = d.issues.map((i) => `${i.issue} ${i.selector}`).join('\n');
  assert.match(says, /partrole stepper: its "Decrement" part \(decrement\) has no spoken name/);
  assert.match(says, /partrole stepper: its "Increment" part \(increment\) has no spoken name/);
  assert.match(says, /behaviour stepper: ArrowUp steps it up \(role spinbutton\), but aria-valuenow stayed 1/);
  assert.match(says, /name .*spinbutton/i);
});

test('build mode: a stepper whose Decrement goes below its minimum is caught, and the check after it starts from the same value', { skip: ready, timeout: budget(300000) }, () => {
  const below = `import { useState } from 'react';
import './stepper.css';
export function Stepper({ Value = '1', ...rest }) {
  const [v, setV] = useState(Number(Value));
  return (<div className="stepper"><button type="button" aria-label="Decrease" className="stepper__step" onClick={() => setV(v - 1)}><svg aria-hidden="true" width="12" height="12"><rect x="1" y="5" width="10" height="2" fill="currentColor" /></svg></button><span className="stepper__value" role="spinbutton" tabIndex={0} aria-label={rest['aria-label']} aria-valuenow={v} aria-valuemin={0} aria-valuemax={10} onKeyDown={(e) => { if (e.key === 'ArrowUp') setV(Math.min(10, v + 1)); }}>{v}</span><button type="button" aria-label="Increase" className="stepper__step" onClick={() => setV(Math.min(10, v + 1))}><svg aria-hidden="true" width="12" height="12"><rect x="5" y="1" width="2" height="10" fill="currentColor" /></svg></button></div>);
}`;
  const says = check(tidepool(below)).issues.filter((i) => /stepper/.test(i.selector)).map((i) => `${i.issue} ${i.selector}`);
  assert.deepEqual(says, ['partrole stepper: its "Decrement" part (decrement) goes past the minimum: pressed from 1, the value reached -3 (aria-valuemin 0). Stop at it, or disable the button there']);
});

test('a value written only while another prop is on is drawn with that prop on too, each of its values', async () => {
  const { decidedCases, harnessCases } = await import('../lib/component-harness.mjs');
  const entry = { properties: { 'tone#1:2': { type: 'VARIANT', defaultValue: 'calm', variantOptions: ['calm', 'loud'] }, framed: { type: 'VARIANT', defaultValue: 'false', variantOptions: ['false', 'true'] } } };
  const base = harnessCases(entry)[0].props;
  const connect = [{ figma: 'tone', code: 'tone', role: 'value' }, { figma: 'framed', code: 'tone', role: 'condition' }, { figma: 'framed', code: 'framed', role: 'value' }];
  const cases = decidedCases(entry, base, connect);
  assert.deepEqual(cases.map((c) => c.label), ['tone=calm, framed=true', 'tone=loud, framed=true']);
  assert.equal(cases[1].props.tone, 'loud'); assert.equal(cases[1].props.framed, 'true');
  assert.deepEqual(decidedCases(entry, { ...base, framed: 'true' }, connect), [], 'already on in every case: nothing to add');
  assert.deepEqual(decidedCases(entry, base, [{ figma: 'tone', code: 'tone', role: 'value' }]), [], 'nothing decides it');
});

test('a yes/no prop with no default is drawn on, and one named type is read as what it says it is', async () => {
  const { variantsFromCode } = await import('../lib/component-harness.mjs');
  const api = { props: { isActive: { type: 'boolean' }, type: { type: 'string', options: ['text', 'email'], default: 'text' }, note: { type: 'string' } } };
  const text = 'static properties = { isActive: { type: Boolean }, type: { type: String }, note: { type: String } }';
  const cases = variantsFromCode(api, text);
  assert.ok(cases.some((c) => c.label === 'isActive=true' && c.props.isActive === true), JSON.stringify(cases));
  assert.equal(cases[0].props.type, 'text');
  assert.ok(cases.some((c) => c.label === 'type=email'), JSON.stringify(cases));
});

test('a name the documentation says is required, empty until a page gives it, is given one', () => {
  const api = (description) => ({ props: { chartLabel: { type: 'string', default: '', description } } });
  assert.equal(variantsFromCode(api('What the chart is called (required).'))[0].props.chartLabel, 'ChartLabel');
  assert.equal(variantsFromCode(api('What the chart is called.'))[0].props.chartLabel, '');
  assert.equal(variantsFromCode(api('What it is called, not required.'))[0].props.chartLabel, '');
});
