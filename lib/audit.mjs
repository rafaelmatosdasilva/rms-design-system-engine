// audit.mjs - Single-command parity audit runner.
// Run from project root: node scripts/audit.mjs [--trend]
//
// --trend: print the last 20 audit runs and exit (no new run)
// --init:  run first-time setup (scaffold config files) and exit without auditing; a project already set up keeps its
//          ds-config.json unless --reconfigure is added
//
// First run: if ds-config.json is missing, asks a few questions (Figma URL, token CSS
// path, and whether it is a consumer file) then auto-detects collection structure via the
// Figma API when a token is present, scaffolds
// design-system-engine-map.mjs + structure-contract.mjs, and writes ds-config.json.
// Commit all three - they contain no secrets and are required for CI.
// Subsequent runs: config exists, audit starts immediately.
//
// Gates: the authoritative list of gates (labels and count) is the GATE SUMMARY printed at
// the end of a run - it is generated from the addGate(...) calls below, and sync-docs.mjs
// keeps README.md and the skill doc in step with them.
//
// Performance: the subprocess-based gates all run in parallel via Promise.all; the inline
//              gates (freshness, CSS hygiene) are computed on the main thread.

import './stdio-sync.mjs';   // first: a report read through a pipe is never cut off at exit
import { controlCenterOf, ccKeyOf } from './old-names.mjs';   // second, before anything reads the command line: a setup's old flags read as today's
import { exceptionGaps, exceptionGapLines } from './exception-reasons.mjs';
import { reportProblemLines } from './report-problem.mjs';
import { figmaTokenSources, rejectedTokenLines } from './figma-token-source.mjs';
// The project's migrations off what the system retired, read once before the verdict (a deprecation past its grace fails
// the run) and reused when the hand-back is written.
let _migrations = null;
import { hasCode, PROJECT_GIVEN, PROJECT_FROM, CODE_SOURCE, codeCheckedLine, PROFILE_READ }  from './project-dir.mjs';  // second: moves to the project (--project, or the one remembered) before anything reads the folder
import readline                                                  from 'readline';
import { spawn, spawnSync }                                      from 'child_process';
import { existsSync, readdirSync, readFileSync, statSync,
         writeFileSync, copyFileSync, mkdirSync,
         symlinkSync, unlinkSync }                               from 'fs';
import { join, dirname, resolve, relative, basename }           from 'path';
import { printDoc, readDoc, doctor, writeClassicGuide, fetchClassic, logUsage } from './skill-files.mjs';
import { readGateLabels, parseOnly, onlyWords, onlyHelp } from './only.mjs';
import { styleNames }                                           from './text-styles.mjs';
import { detectModes }                                          from './mode-resolver.mjs';
import { stylesheetsLoaded }                              from './stylesheet-urls.mjs';
import { takeableUrls, fetchHosted, mergeHosted, siblingUrls, innerModes, keptPath, keptOf } from './hosted-tokens.mjs';
import { fileURLToPath, pathToFileURL }                         from 'url';
import { makeFigmaFetch, byNodeId, budgetLine, unchangedSince }  from './figma-fetch.mjs';
import { refreshComponentProps } from './component-props-refresh.mjs';
import { createHash }                                           from 'crypto';
import { collectRawValues, COLLECT_NODE_BUDGET }                from './collect-raw-values.mjs';
import { hygieneOf }                                            from './figma-hygiene.mjs';
import { usesTailwind, usedByUtility }                          from './tailwind-check.mjs';
import { extractDynamicClassPrefixes }                          from './dynamic-class-prefixes.mjs';
import { frameworkGateSkipReason }                              from './component-framework-gate.mjs';
import { parseGateOutput, GATE_SUMMARY as S }                   from './audit-parse.mjs';
import { ZERO_FAIL }                                             from './run-diff.mjs';
import { loadBaselineLabels, loadBaselineFindings, classifyBaseline, writeBaseline } from './baseline.mjs';
import { readKept, keptKey, keepInGates, matchKept, keptState, keptReport } from './kept.mjs';
import { COPY_IT, figmaFileKeyOf, figmaMainKeyOf, isCommunityLink } from './figma-link.mjs';
import { ENGINE_DIRS, OUT_DIR, PROJECT, SKILL, codeSnapshotPath, envVar, newPath, projectPath, defaultPage } from './names.mjs';
import { TESTS_LEFT_OUT, bringForward, leaveOutTests } from './self-update.mjs';
import { noteGate, noteA11y } from './check-fires.mjs';
import { readOnlyLines, removeInProject } from './read-only.mjs';
import * as timing from './timing.mjs';
import { buildFreshness, buildRecordPath }                    from './build-freshness.mjs';
import { codeRoots, storybookBuildDirs } from './code-roots.mjs';
import { madeIn } from './made-pages.mjs';
import { builtTokenFiles } from './setup-facts.mjs';
import { slashed, underRoot } from './shown-path.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';
import { loadCssSources, VAR_NAME } from './css-source.mjs';

// A link to a page of Figma's community, wherever a Figma link is given (setup, the first look, an export): said before
// anything runs, since no route reads one and the setup would keep it as a file that never answers.
{
  const shown = ['--figma-url', '--figma-key', '--figma-source-url', '--export-tokens', '--guidelines'].flatMap((f) => { const i = process.argv.indexOf(f); return [_argValue(f), i > 0 ? process.argv[i + 1] : null]; }).find(isCommunityLink);
  if (shown) {
    console.log(`⚠️  ${shown} is a page of Figma's community, not a file, so nothing can be read from it. Nothing was written.`);
    console.log(`NEXT: tell the person, in one line, what works: ${COPY_IT}. Then run the same command with that link${process.argv.includes('--look') ? ', or without --figma-url to look at the code alone' : ''}.`);
    process.exit(2);
  }
}
// A custom property's declaration (--name:), the name from css-source.mjs so --2xs is read as --space-s is.
const DECL_RE = () => new RegExp(String.raw`(${VAR_NAME})\s*:`, 'g');
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ENGINE_ROOT = dirname(SCRIPT_DIR);   // the engine's folder: its guide, recipes, references and git; the modules are in lib/
const ROOT       = process.cwd();
// --look: a first run that only reads (first-look.mjs). Before anything else, so nothing this file does as it starts
// (its lock, its update, its setup) can touch the project: the engine runs again on a copy of it, outside it.
if (process.argv.includes('--look')) process.exit(await (await import('./first-look.mjs')).firstLook({ root: ROOT }));

// Load .env from project root if present (no dotenv dependency)
const envPath = join(ROOT, '.env'), fromEnvFile = new Set();
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) {
      let v = m[2].trim();
      const q = v[0];
      if ((q === '"' || q === "'") && v.length >= 2 && v.endsWith(q)) v = v.slice(1, -1);        // strip a matching quote pair
      else { const h = v.indexOf(' #'); if (h >= 0) v = v.slice(0, h).trim(); }                   // strip an inline comment on unquoted values
      process.env[m[1]] = v; fromEnvFile.add(m[1]);
    }
  }
}
// A Figma token under the name Figma's own tools use is the engine's FIGMA_TOKEN too (figma-source.mjs).
{
  const own = !!process.env.FIGMA_TOKEN;
  (await import('./figma-source.mjs')).figmaTokenAlias(process.env);
  // Copied from .env, it is .env's and never the environment's: a refused token is said where it is (figma-token-source.mjs).
  if (fromEnvFile.has(own ? 'FIGMA_TOKEN' : 'FIGMA_ACCESS_TOKEN')) process.env.DESIGN_SYSTEM_ENGINE_FIGMA_FROM = '.env';
}
// Its options, and nothing else: no setup, no check, no request read from the words beside it (help.mjs).
if (process.argv.slice(2).some((a) => a === '--help' || a === '-h')) { console.log((await import('./help.mjs')).helpText()); process.exit(0); }
// ── A request in plain words, from a terminal: `rms-design-system-engine "check the button"` (terminal-session.mjs) ──
// Words with no option among them are a request: routed, asked about, run and followed here, as an agent would.
{
  const { isPlainRequest, terminalMain } = await import('./terminal-session.mjs');
  const request = isPlainRequest(process.argv.slice(2), { ROOT });
  if (request) process.exit(await terminalMain({ text: request, ROOT, engineDir: ENGINE_ROOT, script: fileURLToPath(import.meta.url) }));
}
// An option the engine does not have (a typo, one of another tool's) is said, never passed over: the run it was meant for
// would otherwise be a whole audit, with nothing to say why (known-flags.mjs).
for (const l of (await import('./known-flags.mjs')).unknownFlagLines(process.argv.slice(2))) console.error(l);
const today      = new Date().toISOString().slice(0, 10);
const WIDTH      = 60;

// ── Where each part lives: the company's profile and the team's stores (profile.mjs, stores.mjs) ──
// The profile given now (--profile, read where the run started: project-dir.mjs) or remembered in ds-config.json is
// written in when its maintainers changed it, and this person is told what GitLab lets them write; then the snapshots
// and the team's decisions are read from their stores. Commands that only print, or make a profile, skip both.
const STORE_QUIET = ['--version', '--route', '--recipe', '--reference', '--summary', '--help', '--profile-export', '--profile-new', '--make-command', '--products', '--a11y-no-worse', '--pictures', '--git-check', '--git-rebuild', '--export-tokens'].some((f) => process.argv.slice(2).some((a) => a === f || a.startsWith(f + '=')));
// A quick build of the control center (--control-center --quick, or --watch) reads nothing from GitLab: it is a look at what
// is here, in seconds (control-center-quick.mjs).
const QUICK_GUIDE = process.argv.includes('--control-center') && ['--quick', '--watch'].some((f) => process.argv.includes(f));
const STORE_OFFLINE = process.argv.includes('--offline') || QUICK_GUIDE;
// A step of a round after its first reads nothing from GitLab again (run-lock.mjs roundRead).
const ROUND_READ = (await import('./run-lock.mjs')).roundRead(ROOT);
const ROUND_READ_DONE = ROUND_READ.done;
if (!STORE_QUIET && !ROUND_READ_DONE) {
  const pf = await import('./profile.mjs');
  const given = PROFILE_READ && !PROFILE_READ.error ? PROFILE_READ.source : null;
  const r = await pf.refreshProfile(ROOT, { given, read: given ? PROFILE_READ : null, offline: STORE_OFFLINE });
  for (const l of r.lines) console.error(l);
  const st = await import('./stores.mjs');
  if (r.applied && !process.argv.includes('--store')) for (const l of await st.accessLines(ROOT, r.cfg, { offline: STORE_OFFLINE })) console.error(l);   // --store says them itself
  let scfg = null; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* not set up yet, or said where it is read */ }
  if (scfg) for (const l of await st.pullOnRun(ROOT, scfg, { offline: STORE_OFFLINE })) console.error(l);
  // The README of each repository the setup names, brought up to date where GitLab lets this person (readmes.mjs).
  // A run that promises to send nothing (--no-publish, a quick build) commits no README either: those are sent too.
  const sendsNothing = ['--no-publish', '--quick'].some((f) => process.argv.includes(f));
  if (scfg && !sendsNothing && !process.argv.includes('--readmes')) for (const l of await (await import('./readmes.mjs')).syncReadmes(ROOT, scfg, { offline: STORE_OFFLINE })) console.error(l);
  // Whether the control center the team opens is behind what it is built from (guide-freshness.mjs): asked every few hours.
  if (scfg && !STORE_OFFLINE && !['--guide-status', '--publish-control-center', '--control-center', '--ci-changed'].some((f) => process.argv.includes(f))) {
    try { const g = await (await import('./guide-freshness.mjs')).freshness(ROOT, scfg, await guideEnv()); for (const l of g.lines ?? []) console.error(l); } catch { /* said on the next run */ }
  }
  ROUND_READ.mark();
}
// What --ci-changed and the control center's freshness read with: the tokens as every run reads them, and the engine's commit.
async function guideEnv() {
  const { plainGet, tokenFrom } = await import('./gitlab-source.mjs');
  const dotenv = (k) => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = new RegExp(`^\\s*${k}\\s*=\\s*['"]?([^'"\\n#]+)`, 'm').exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return undefined; };
  const env = { ...process.env, GITLAB_TOKEN: tokenFrom(process.env, [ROOT, dirname(ROOT)]) ?? undefined, FIGMA_TOKEN: process.env.FIGMA_TOKEN ?? dotenv('FIGMA_TOKEN') };
  let engine = null; try { const { execFileSync } = await import('node:child_process'); engine = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SCRIPT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a git checkout */ }
  return { get: (url, headers) => plainGet(url, { headers }), env, engine };
}
// The control center sent to its store, with what it was built from beside it (built-from.json: its sources and the page's
// fingerprint), so any run can tell when the page the team opens is behind. recordOnly: the page is the same as the one
// published, so only its record is sent. → the store's answer ({ ok, line })
async function publishGuide(pcfg, page, { recordOnly = false } = {}) {
  const st = await import('./stores.mjs'), gf = await import('./guide-freshness.mjs'), { pageFingerprint } = await import('./auto-build.mjs');
  const files = st.pageFiles(page), fp = pageFingerprint(files);
  // A quick build is never the team's page, nor recorded as it (control-center-quick.mjs; the store refuses it too).
  if ((await import('./control-center-quick.mjs')).quickPage(page)) return { ok: false, line: '⚠️  Control center not sent: the page is a quick build (--quick), which leaves out the accessibility tried now. Build the full guide (--control-center), then publish.' };
  if (recordOnly) files.clear();
  try { const e = await guideEnv(); files.set(gf.BUILT_FROM, Buffer.from(JSON.stringify(gf.builtFrom(await gf.sourcesFor(ROOT, pcfg, e), { page: fp }), null, 1) + '\n')); } catch { /* published without the record */ }
  return st.pushStore(ROOT, pcfg, 'controlCenter', files, recordOnly ? 'Control center record brought up to date with rms-design-system-engine (the page is the same)' : 'Control center published with rms-design-system-engine', { offline: STORE_OFFLINE });
}
// What a round reads, runs and publishes (auto-build.mjs), for --auto.
//   readSources({ only })  → { what: id }: --ci-changed's sources (only: a filter on their names), the engine's commit,
//                            and the code's own commit when it is a checkout here rather than a GitLab mirror
//   run(step)              → the step's process, its output in the round's file
//   publish()              → sent to the control center store only when the page differs from the one published there (its
//                            fingerprint in built-from.json, else the one this computer published last); the same page
//                            sends only its record. Never from a checkout on a branch of its own.
async function roundDeps(cfg) {
  const ab = await import('./auto-build.mjs'), { sourcesOf, sourcesNow } = await import('./ci-changed.mjs');
  const git = (args, cwd) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); return r.status === 0 ? r.stdout.trim() : null; };
  const list = sourcesOf(ROOT, cfg), local = !list.some((x) => x.what === 'the code');
  const readSources = async ({ only = null } = {}) => {
    const e = await guideEnv(), keep = (what) => !only || only(what);
    const now = await sourcesNow(list.filter((x) => keep(x.what)), { get: e.get, env: e.env });
    if (e.engine && keep('the engine')) now['the engine'] = e.engine;
    if (local && keep('the code')) { const c = ab.localCode(ROOT, git); if (c) now['the code'] = c.sha; }
    return now;
  };
  const out = ab.roundOutput(ROOT);
  // A round's steps never update the engine mid-round: a round builds on the engine it started with. A step still running past its limit (controlCenter.stepMinutes,
  // 90 by default: a full accessibility check takes about 20) is stopped with every process it started (its browsers
  // among them), and the round says so; the next round starts again.
  const limitMin = Number(controlCenterOf(cfg)?.stepMinutes) || 90;
  const run = (step) => {
    const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), ...step.args], { cwd: ROOT, stdio: ['ignore', out.fd(), out.fd()], env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_WATCH_ROUND: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' }, timeout: limitMin * 60e3, killSignal: 'SIGKILL', detached: true });
    if (r.error?.code !== 'ETIMEDOUT') return r;
    try { process.kill(-r.pid, 'SIGKILL'); } catch { /* every one ended with it */ }
    return { ...r, timedOut: limitMin };
  };
  const publish = async () => {
    const st = await import('./stores.mjs'), gf = await import('./guide-freshness.mjs');
    const page = resolve(ROOT, controlCenterOf(cfg)?.out ?? defaultPage(ROOT));
    if (!st.storesOf(cfg).controlCenter.write) return { ok: true, published: false, line: `no control center store to publish to; the page is ${slashed(relative(ROOT, page))}` };
    const c = local ? ab.localCode(ROOT, git) : null;
    if (c && !c.mayPublish) return { ok: true, published: false, line: `the code here is on ${c.branch}, not ${c.main}: the team's page is built from ${c.main}` };
    const fp = ab.pageFingerprint(st.pageFiles(page));
    let there;
    try { const pub = await gf.readPublished(ROOT, cfg, { env: (await guideEnv()).env }); there = pub.why ? ab.readState(ROOT)?.publishedPage ?? null : pub.record?.page ?? null; } catch { there = ab.readState(ROOT)?.publishedPage ?? null; }
    return ab.publishIfChanged({ page: fp, there, send: () => publishGuide(cfg, page), record: () => publishGuide(cfg, page, { recordOnly: true }) });
  };
  return { ab, readSources, run, publish, local, close: out.close };
}
// A rule a person approved, said on the intent layer with this person's own access (rule-on-layer.mjs).
const ruleOnLayer = async (cfg, o) => (await import('./rule-on-layer.mjs')).ruleOnLayer(ROOT, cfg, o);
// A decision just recorded goes to the team's decisions store when the setup names one: GitLab decides whether this
// person may write it there, and the line says what happened. → true when sent, false when not, null with no store.
async function sendDecisions(part = 'decisions') {
  let c; try { c = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { return null; }
  const st = await import('./stores.mjs');
  if (!st.storesOf(c)[part].write) return null;
  const r = await st.pushStore(ROOT, c, part, st.localFiles(ROOT, c, part), part === 'kept' ? 'Differences kept on purpose, recorded with rms-design-system-engine' : 'Design-system decisions, recorded with rms-design-system-engine', { offline: STORE_OFFLINE });
  console.log(r.line);
  return r.ok;
}
// After this run committed a change to the intent layer (a decision copied from the control center, drafts approved, a
// part named, lines drafted, the layer fixed on its own): the control center built again from the layer as it is now,
// checked for the pages the change was about, and published where the team's guide lives, its store or its publish job
// (guide-follow.mjs), so the person who made the change sees it on the page they open. Not in CI: the pipeline builds
// and publishes the page itself next. → true when it followed.
async function followLayer(pcfg, pages = [], { build = true } = {}) {
  const made = (await import('./intent-changes.mjs')).committedThisRun();
  if (!made.length) return false;
  if (process.env.CI) { console.log('   The pipeline builds and publishes the control center next, with this change.'); return true; }
  const { guideFollow } = await import('./guide-follow.mjs');
  const { env } = await guideEnv();
  const last = made[made.length - 1];
  for (const l of await guideFollow(ROOT, pcfg, { pages: [...new Set(pages)].filter(Boolean), sha: last.sha, local: !!last.local, engine: SCRIPT_DIR, env, offline: STORE_OFFLINE, rebuild: build })) console.log(l);
  return true;
}
const SHOW_TREND = process.argv.includes('--trend');
const INIT_ONLY  = process.argv.includes('--init');

// Every Figma REST call goes through figmaFetch, which adds a hard timeout — Node's global fetch
// has none, so one stalled/rate-limited response would otherwise hang the whole audit (and the
// pre-commit hook) forever. On timeout it throws; each caller catches and falls back to the cached
// snapshot. See figma-fetch.mjs for the full rationale.
const figmaFetch = makeFigmaFetch();

// ── Scoped runs: audit one or more chosen components, not the whole DS ─────────
// `--component ButtonPrimary` or `--component ButtonPrimary,Toast` or repeated
// `--component A --component B`. When set, the global gates report ONLY findings
// belonging to the chosen components and collapse everything else to a single
// "outside scope - not audited" line; a gate that failed only on out-of-scope
// items is treated as pass for the scoped run. Off by default (whole-DS audit).
function _argValues(flag) {
  const out = [];
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === flag && process.argv[i + 1]) out.push(process.argv[i + 1]);
    else if (process.argv[i].startsWith(flag + '=')) out.push(process.argv[i].slice(flag.length + 1));
  }
  return out;
}
const SCOPE_COMPONENTS = [..._argValues('--component'), ..._argValues('--components')]
  .flatMap(v => v.split(',')).map(s => s.trim()).filter(Boolean);

// ── --only: just the accessibility check, just the Figma checks (parity), or some gates by number or name ──
// What was not asked is neither shown nor counted (only.mjs). A run that records the whole system (--baseline)
// needs the whole run.
// --control-center --only products is the Products page alone, again (products-page.mjs), not a choice of gates.
const PRODUCTS_ONLY = process.argv.includes('--control-center') && _argValues('--only').length === 1 && _argValues('--only')[0].trim().toLowerCase() === 'products';
const ONLY_GIVEN = !PRODUCTS_ONLY && process.argv.some((a) => a === '--only' || a.startsWith('--only='));
let ONLY_LABELS = ONLY_GIVEN ? readGateLabels(join(SCRIPT_DIR, 'audit.mjs')) : [];
let ONLY = ONLY_GIVEN ? parseOnly(_argValues('--only'), ONLY_LABELS) : null;
let NO_FIGMA = false;   // set up without a Figma file: only the checks of the code alone run (see the config load)
if (ONLY && (ONLY.unknown.length || (!ONLY.a11y && !ONLY.gates.size))) {
  console.log(onlyHelp(ONLY.unknown.length ? ONLY.unknown : ['(nothing named)'], ONLY_LABELS));
  process.exit(2);
}
if (ONLY && process.argv.includes('--baseline')) {
  console.log('--baseline records the whole run: run it without --only.\nNEXT: rms-design-system-engine --baseline');
  process.exit(2);
}

// ── Non-interactive first-time setup (for agents / CI) ────────────────────────
// First-time setup normally prompts on stdin, which an agent turn or CI job cannot
// drive reliably. Supply the answers as flags instead and setup runs without any
// prompt:
//   --project=<folder|git link>   --figma-url=<url|key>   --theme-css=a.css,b.css   --figma-source-url=<url>
//   --documentation=<link>        the written documentation for agents (an intent layer or a guidelines page), optional
// Where the code is must be known before anything is written: --project (`.` for this
// folder), or --theme-css naming its token file here. Without it setup stops and its
// NEXT line asks the person. The Figma link is optional: without it the checks that
// need Figma wait until it is added. Any of these flags (or a project remembered from
// before), or a stdin that is not a terminal, makes setup non-interactive.
function _argValue(flag) { const v = _argValues(flag); return v.length ? v[v.length - 1] : null; }
// --keys <file>: a library's variables the Figma build script imports by key ({ "name": "key" }), read with the Figma
// MCP's search_design_system. A run through the MCP cannot list a library's variables, so it is told them.
// A new component in a spec, beside the system's components that overlap it and the states its kind owes that it lacks
// (new-component.mjs): the system read from its contracts, else from the Figma capture. → lines, [] when there is nothing
// to say or nothing to read.
async function newSpecLines(model, { asked = '', like = null, captures = {}, cfg = {} } = {}) {
  if (!model?.name) return [];
  try {
    const nc = await import('./new-component.mjs'), { contractsByFile } = await import('./sign-off.mjs'), { modelOf } = await import('./figma-ops.mjs');
    const contracts = [...contractsByFile(ROOT, cfg).values()];
    const names = Object.keys(captures.props ?? {}).filter((n) => !n.startsWith('_') && n !== model.name);
    const system = contracts.length ? nc.systemOfContracts(contracts.filter((c) => c.name !== model.name)) : nc.systemOfFigma(names.map((n) => modelOf(n, captures)));
    return nc.newComponentLines(nc.newComponentCheck(nc.componentOfModel(model, { asked, names }), system, { cfg, like }));
  } catch { return []; }
}
function libraryKeys() {
  const f = _argValue('--keys');
  if (!f) return {};
  try { const k = JSON.parse(readFileSync(resolve(f), 'utf8')); return Object.fromEntries(Object.entries(k && typeof k === 'object' ? k : {}).filter(([n, v]) => n && typeof v === 'string' && v)); }
  catch (e) { console.log(`❌ --keys ${f}: ${e.message}`); process.exit(2); }
}
const KEYS_NEXT = (again) => `When missing names a variable the file does not have, it is a library's: find each one's key with the Figma MCP's search_design_system (a variable, by its name), write them in a file ({ "name": "key" }) and run ${again} --keys <file>, then the script again. `;
const flatWords = (s) => String(s ?? '').toLowerCase().replace(/[\u201c\u201d"'`.]/g, '').replace(/\s+/g, ' ').trim();
const INIT_FIGMA_URL      = _argValue('--figma-url') ?? _argValue('--figma-key');
const INIT_THEME_CSS      = _argValue('--theme-css');
const INIT_SOURCE_URL     = _argValue('--figma-source-url');
// The team's written documentation for agents, optional: the intent layer (DSDS or Markdown pages in a GitLab or GitHub
// repository, or a folder of the project), or a page
// (a GitLab wiki or Markdown file, a Notion page) of guidelines. One link; which it is comes from the link itself.
const INIT_DOCS           = _argValue('--documentation');
// The request setup was reached from (--then='check the button'): carried through setup's questions, and routed again
// as its last NEXT line, so it is never dropped for a generic first run.
const INIT_THEN           = _argValue('--then');
const thenArg             = INIT_THEN ? ` --then='${INIT_THEN.replace(/'/g, `'\\''`)}'` : '';
// Build mode: the code's folder has no design tokens yet, so they are built from Figma. Asked with --build, or chosen
// when the code's folder has no stylesheet of tokens and a Figma file is given.
const INIT_BUILD          = process.argv.includes('--build');
const INIT_CODE_GIVEN     = PROJECT_GIVEN || INIT_THEME_CSS != null;
const INIT_NONINTERACTIVE = INIT_FIGMA_URL != null || INIT_CODE_GIVEN || INIT_BUILD || !process.stdin.isTTY;
const BUILD_THEME_DEFAULT = 'src/styles/tokens.css';

// ── Easy updates: link the command to this folder, and pull latest ────────────
// So people never have to re-download. `--link-command` points the global
// /rms-design-system-engine command at THIS local skill folder via a symlink, so a
// plain `git pull` here updates the command too. `--update` does the pull for them
// and refreshes the link. Works whether the folder is a sibling clone or a submodule.
const HOME = process.env.HOME || process.env.USERPROFILE || '';
function linkCommand() {
  // A person who chose the classic guide (--guide classic) keeps it across updates.
  let src = join(ENGINE_ROOT, 'rms-design-system-engine.md');
  if (existsSync(join(ENGINE_ROOT, '.guide-choice')) && readFileSync(join(ENGINE_ROOT, '.guide-choice'), 'utf8').trim() === 'classic') {
    const classic = writeClassicGuide(ENGINE_ROOT);
    if (classic) src = classic;
    else console.log('⚠️  The classic guide is not in this copy of the skill (no guide-monolith tag); linking the current guide.');
  }
  const cmdDir = join(HOME, '.claude', 'commands');
  const link = join(cmdDir, 'rms-design-system-engine.md');
  try {
    mkdirSync(cmdDir, { recursive: true });
    try { unlinkSync(link); } catch { /* nothing to replace */ }
    symlinkSync(src, link);
    console.log(`✅ Command linked: ${link}`);
    console.log(`   → ${src}`);
    console.log('   From now on a `git pull` in this folder updates /rms-design-system-engine - no re-download.');
    return true;
  } catch (e) {
    console.log(`⚠️  Could not link the command (${e.message}).`);
    console.log(`   Manual alternative: ln -sf "${src}" "${link}"`);
    return false;
  }
}
// Date + time of the commit HEAD points at: "2026-09-03 10:10". So "you are on the
// latest" says WHEN, instead of a bare "Already up to date" that leaves people unsure
// how fresh what they just landed on actually is.
function describeHead() {
  const r = spawnSync('git', ['-C', ENGINE_ROOT, 'log', '-1', '--date=format:%Y-%m-%d %H:%M', '--format=%cd'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}
function updateSkill() {
  console.log(`Updating the skill in ${ENGINE_ROOT} …`);
  // An engine installed before the installers left its tests out drops them here (self-update.mjs).
  if (leaveOutTests(ENGINE_ROOT).changed) console.log(TESTS_LEFT_OUT);
  const failed = bringForward(ENGINE_ROOT);
  if (failed) {
    console.log(failed);
    console.log('⚠️  The update did not succeed here. If this folder is a git checkout, run:');
    console.log(`      git -C "${ENGINE_ROOT}" pull`);
  }
  linkCommand();
  // The accessibility scanner the check runs (axe-core, pinned), fetched now so a run offline still checks everything.
  spawnSync(process.execPath, [join(SCRIPT_DIR, 'a11y-check.mjs'), '--fetch-axe'], { stdio: 'inherit', timeout: 60000 });
  // The web platform's support data the browser support check reads (pinned), fetched now for the same reason.
  spawnSync(process.execPath, [join(SCRIPT_DIR, 'web-features-data.mjs'), '--fetch'], { stdio: 'inherit', timeout: 60000 });
  const head = describeHead();
  console.log(`\n✅ Done. You are on the latest${head ? `:\n   ${head}` : '.'}`);
  console.log('   Run /rms-design-system-engine to use it.');
}
// "Am I on the latest?" - compare local HEAD to the remote main tip with a single
// lightweight `git ls-remote` (no fetch/merge, short timeout). behind is null when the
// remote gives no answer (offline, or slower than the timeout): the version here is still
// known, so that is never a failure. Returns null only when the version itself is not
// known (not a git checkout). Plain output only: this may run before the color helper C
// is initialised.
function checkForUpdate({ quiet } = {}) {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: SCRIPT_DIR, encoding: 'utf8' });
  if (head.status !== 0) {
    if (!quiet) console.log('ℹ️  Version check unavailable - this skill folder is not a git checkout.\n   Reinstall via the installer to get update tracking.');
    return null;
  }
  const local = head.stdout.trim();
  const ls = spawnSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: SCRIPT_DIR, encoding: 'utf8', timeout: 5000 });
  if (ls.status !== 0 || !ls.stdout.trim()) {
    if (!quiet) console.log(`ℹ️  Could not reach the remote to check for updates (offline?). You are on ${local.slice(0, 7)}.`);
    return { behind: null, local, remote: null };
  }
  const remote = ls.stdout.split(/\s+/)[0];
  const behind = remote !== local;
  if (!quiet) {
    const head = describeHead();
    console.log(behind
      ? `⚠️  A newer version is available.\n   you: ${head || local.slice(0, 7)}\n   latest: ${remote.slice(0, 7)}\n   Update: rms-design-system-engine --update`
      : `✅ You are on the latest version${head ? `:\n   ${head}` : ` (${local.slice(0, 7)}).`}`);
  }
  return { behind, local, remote };
}
if (process.argv.includes('--update'))                                      { updateSkill(); process.exit(0); }
// ── --export-tokens <Figma link> --as <format>[,…]|all: the tokens straight from Figma, no project (token-export-run.mjs) ──
// Run in any folder, set up or not: nothing here reads ds-config.json. The files go to ./tokens (--out names another
// folder), each format a view of one DTCG dictionary. --from <snapshot> exports a variables snapshot already saved.
// When only the Figma tool of the session can read Figma, the run writes the scripts to read it with and says to run
// the same command again once their answers are saved. Exit 0 written, 1 not, 2 the command was not right.
if (process.argv.includes('--export-tokens')) {
  const at = process.argv.indexOf('--export-tokens');
  const link = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : _argValue('--export-tokens');
  const ter = await import('./token-export-run.mjs'), th = await import('./theme-open.mjs');
  // --open <the control center's address>, with --as theme: what was read opens that page's theme editor, filled in.
  const opens = process.argv.includes('--open'), page = opens ? th.pageAsked(_argValue('--open') ?? process.argv[process.argv.indexOf('--open') + 1]) : null;
  if (opens && (!page || _argValues('--as').join(',') !== 'theme')) { console.log(`❌ ${page ? '--open goes with --as theme alone' : '--open needs the address of the control center, as its page gives it'}`); process.exit(2); }
  const key = opens && link ? ter.fileKeyOf(link) : null;
  const r = await ter.exportTokens({ link, as: _argValues('--as').join(','), out: _argValue('--out') ?? (key ? th.themeDir(key) : null), from: _argValue('--from'), cwd: ROOT });
  if (r.next) { for (const l of ter.nextLines(r, ROOT)) console.log(l); process.exit(1); }
  if (!r.ok) {
    console.log(`❌ ${r.error}`);
    console.log(/format|link to|give the link/.test(r.error) ? `NEXT: ask the person for what the line above names, then run: rms-design-system-engine --export-tokens <Figma link> --as <${ter.ALL.join('|')}|all>` : 'NEXT: tell the person what the line above says.');
    process.exit(/format|link to|give the link/.test(r.error) ? 2 : 1);
  }
  for (const l of r.lines) console.log(l);
  if (opens) {
    const o = th.openTheme({ page, name: r.name ?? '', text: readFileSync(r.files[0], 'utf8'), dir: r.outDir });
    console.log(o.ok ? 'NEXT: tell the person the theme editor is open in the browser, filled in from Figma.' : `⚠️  the browser was not opened: ${o.why}\nNEXT: ask the person to open ${o.file}, which leads to the theme editor filled in.`);
    process.exit(0);
  }
  console.log('NEXT: tell the person where the files are. To export again after a change in Figma, the same command.');
  process.exit(0);
}
// ── --recipe / --reference: the guide's recipes and reference, printed from the engine ──
for (const kind of ['recipe', 'reference']) {
  const at = process.argv.indexOf(`--${kind}`);
  if (at === -1) continue;
  const name = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  if (name) logUsage(ROOT, { kind, name });
  process.exit(printDoc(ENGINE_ROOT, kind, name));
}
// ── --route "<request>": the request routed by the engine to a recipe and the exact command ──
if (process.argv.includes('--route')) {
  const { route, routeText, projectState } = await import('./route.mjs');
  const text = process.argv.slice(process.argv.indexOf('--route') + 1).join(' ');
  if (!text.trim()) { console.log('Give the request as the person wrote it: rms-design-system-engine --route "<request>"'); process.exit(2); }
  const state = projectState(ROOT, { engineDir: ENGINE_ROOT });
  const cmd = state.cmd;
  const r = route(text, state);
  logUsage(ROOT, { kind: 'route', recipe: r.recipe, run: r.run });
  console.log(routeText(r, readDoc(ENGINE_ROOT, 'recipe', r.recipe), cmd));
  process.exit(0);
}
// ── --guide classic|current: which guide the command loads (rollback) ──
if (process.argv.includes('--guide')) {
  const which = process.argv[process.argv.indexOf('--guide') + 1];
  if (which === 'classic') {
    if (!fetchClassic(ENGINE_ROOT)) { console.log('❌ The classic guide is not in this copy of the skill (no guide-monolith tag here, and it could not be fetched from the remote). Check the connection, then try again.'); process.exit(1); }
    writeFileSync(join(ENGINE_ROOT, '.guide-choice'), 'classic\n');
  } else if (which === 'current') { try { unlinkSync(join(ENGINE_ROOT, '.guide-choice')); } catch { /* already current */ } }
  else { console.log('Use --guide classic (the guide as one file, as before the split) or --guide current.'); process.exit(2); }
  const ok = linkCommand();
  console.log(ok ? `NEXT: open a new Claude Code session so /rms-design-system-engine loads the ${which} guide` : 'NEXT: link the command by hand with the line above');
  process.exit(ok ? 0 : 1);
}
// ── --doctor: is the skill installed right? One fix per problem ──
if (process.argv.includes('--doctor')) {
  const { hooksStatus } = await import('./hooks-install.mjs');
  const { findChrome } = await import('./cdp.mjs');
  const { axeCached } = await import('./a11y-check.mjs');
  const rows = doctor({ engineDir: ENGINE_ROOT, projectDir: ROOT, findChrome: () => findChrome({ playwright: true }), hooksStatus, axeReady: () => axeCached() });
  // The agent harness of the project here, when there is one: how many of its layers are on (--harness lists them).
  if (existsSync(join(ROOT, 'ds-config.json'))) {
    try {
      const { harnessOf, harnessSummary, onPathOf } = await import('./harness.mjs');
      const { gitHooksStatus } = await import('./hooks-install.mjs');
      let cfg = {}; try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ }
      let gitHooks = null; try { gitHooks = gitHooksStatus(ROOT); } catch { /* not a repository */ }
      rows.push(harnessSummary(harnessOf(ROOT, cfg, { engineDir: ENGINE_ROOT, hooks: hooksStatus(ROOT), gitHooks, onPath: onPathOf() })));
    } catch { /* the install's own rows stand */ }
  }
  for (const r of rows) console.log(`${r.ok ? '✅' : '⚠️ '} ${r.what}${r.fix ? `\n   fix: ${r.fix}` : ''}`);
  const bad = rows.filter((r) => !r.ok);
  console.log(bad.length ? `NEXT: ${bad[0].fix}` : 'NEXT: rms-design-system-engine');
  process.exit(bad.length ? 1 : 0);
}
// ── --grade <prototype> [<id> <Blocker|Major|Minor> --by "<name>" [--why "…"]]: a reviewer's grade of a problem the check
// found. Alone, it lists the problems with the grade proposed for each and the reviewer's where one was given ──
if (process.argv.includes('--grade')) {
  const rs = await import('./review-severity.mjs');
  const { checkFile } = await import('./prototype-record.mjs');
  const i = process.argv.indexOf('--grade');
  const [file, id, grade] = process.argv.slice(i + 1).filter((a, k, all) => !a.startsWith('--') && !['--by', '--why'].includes(all[k - 1]));
  const opt = (k) => { const j = process.argv.indexOf(k); return j >= 0 ? process.argv[j + 1] ?? null : null; };
  if (!file) { console.log(`Usage: rms-design-system-engine --grade <prototype> [<id> <${rs.GRADES.join('|')}> --by "<name>" [--why "<reason>"]]`); process.exit(2); }
  const name = basename(file).replace(/\.[^.]+$/, '');
  const recFile = join(resolve(ROOT, dirname(file)), checkFile(name));
  let rec = null; try { rec = JSON.parse(readFileSync(recFile, 'utf8')); } catch { /* not checked yet */ }
  const problems = rec?.review ?? [];
  if (!problems.length) { console.log(`\n⏭  ${file} has no problems to grade: ${rec ? 'its last check found none' : 'check it first'} (rms-design-system-engine --prototype ${file}).\n`); process.exit(rec ? 0 : 2); }
  if (!id) { console.log(`\n${rs.gradeLines(rs.withGrades(problems.map(({ grade, ...p }) => p), rs.readGrades(ROOT), name), { prototype: file }).join('\n')}\n`); process.exit(0); }
  const p = problems.find((x) => x.id === id);
  if (!p) { console.log(`❌ ${id} is not one of ${file}'s problems: rms-design-system-engine --grade ${file} lists them.`); process.exit(2); }
  try {
    const g = rs.gradeProblem(ROOT, { prototype: name, id, grade, by: opt('--by'), why: opt('--why'), message: p.message, proposed: p.proposed.grade });
    // The record beside the page carries the grade at once, as the next check would.
    try { rec.review = rec.review.map((x) => (x.id === id ? { ...x, grade: { grade: g.grade, by: opt('--by'), at: new Date().toISOString(), ...(opt('--why') ? { why: opt('--why') } : {}) } } : x)); writeFileSync(recFile, JSON.stringify(rec, null, 2) + '\n'); } catch { /* the grades file holds it */ }
    console.log(`✅ ${id} graded ${g.grade} by ${opt('--by')}${g.grade !== p.proposed.grade ? ` (proposed ${p.proposed.grade})` : ''}: ${p.message}\n   Kept in ${rs.GRADES_FILE}, as the reviewer's.`);
    process.exit(0);
  } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); }
}
// ── --generations: what each week's generated changes cost, beside whether they passed (generation-cost.mjs) ──
if (process.argv.includes('--generations')) {
  const g = await import('./generation-cost.mjs');
  const rows = g.readGenerations(ROOT);
  if (process.argv.includes('--json')) { process.stdout.write(JSON.stringify({ weeks: g.weekly(rows), requests: rows }, null, 2) + '\n'); process.exit(0); }
  console.log(`\n${g.generationLines(g.weekly(rows), rows).join('\n')}\n`);
  process.exit(0);
}
// ── --figma-changed <file>: has the Figma file changed since the last scan? For a team with no FIGMA_TOKEN: the agent
// reads the file's component and variable names through its own Figma connection, in seconds, and hands them here as
// JSON ({ components: [name], variables: [name] }). They are compared with what the last scan read, and the answer is
// kept for the control center's cards (scan-status.mjs), which says Figma changed since that scan, or not. ──
if (process.argv.includes('--figma-changed')) {
  const ss = await import('./scan-status.mjs');
  const file = _argValues('--figma-changed')[0];
  let cfg = {}; try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* defaults */ }
  const rj = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const vars = rj(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
  const seen = file ? rj(file) : null;
  if (!vars?._updated) { console.log('\nFigma has not been scanned yet, so there is nothing to compare with. Ask "rms-design-system-engine refresh the Figma data".'); process.exit(0); }
  if (!seen) { console.log(`\nGive the names read from the Figma file now, as JSON: --figma-changed <file> with { "components": [...], "variables": [...] }. Last scan: ${String(vars._updated).slice(0, 10)}.`); process.exit(0); }
  const was = ss.namesOfSnapshot(vars, rj(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'));
  const r = ss.compareFingerprint(seen, was);
  const { OUT_DIR } = await import('./names.mjs');
  mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
  writeFileSync(join(ROOT, OUT_DIR, ss.COMPARE_FILE), JSON.stringify({ scanned: vars._updated, at: new Date().toISOString(), ...r }, null, 2) + '\n');
  const few = (l) => l.slice(0, 5).map((x) => x.name).join(' · ') + (l.length > 5 ? ` · ${l.length - 5} more` : '');
  console.log(!r.comparable ? '\nThe names read now and the last scan\'s were read differently, so nothing is said about a change.'
    : r.changed ? `\nFigma changed since the last scan (${String(vars._updated).slice(0, 10)}).${r.added.length ? `\n   Added: ${few(r.added)}` : ''}${r.removed.length ? `\n   Gone: ${few(r.removed)}` : ''}\nNEXT: ask "rms-design-system-engine refresh the Figma data".`
    : `\nFigma's components and variables are the ones the last scan read (${String(vars._updated).slice(0, 10)}).`);
  process.exit(0);
}
// ── --harness: which layers of the agent harness this project has switched on, with what turns on the rest ──
if (process.argv.includes('--harness')) {
  const { hooksStatus, gitHooksStatus } = await import('./hooks-install.mjs');
  const { harnessOf, harnessLines, onPathOf } = await import('./harness.mjs');
  let cfg = {};
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no project config: read as it is */ }
  let gitHooks = null; try { gitHooks = gitHooksStatus(ROOT); } catch { /* not a repository */ }
  const layers = harnessOf(ROOT, cfg, { engineDir: ENGINE_ROOT, hooks: hooksStatus(ROOT), gitHooks, onPath: onPathOf() });
  if (process.argv.includes('--json')) { process.stdout.write(JSON.stringify({ layers }, null, 2) + '\n'); process.exit(0); }
  console.log(`\n${harnessLines(layers).join('\n')}\n`);
  process.exit(0);
}
if (process.argv.includes('--link-command'))                                { process.exit(linkCommand() ? 0 : 1); }

// ── --install-hooks / --remove-hooks: the never-rules as Claude Code hooks in this project ──
if (process.argv.includes('--install-hooks') || process.argv.includes('--remove-hooks')) {
  const { installHooks } = await import('./hooks-install.mjs');
  const remove = process.argv.includes('--remove-hooks');
  try {
    // --tool cursor|codex: the guard in that tool too, whether or not its folder is here yet (more than one, comma-separated).
    const ti = process.argv.indexOf('--tool'), asked = ti >= 0 ? String(process.argv[ti + 1] ?? '').split(',').filter(Boolean) : null;
    const { agentTools } = await import('./hooks-install.mjs');
    // Run from a product beside the system, it sets up the system's hooks and every product's, this one with them.
    const at = existsSync(join(ROOT, 'ds-config.json')) ? ROOT : (await import('./system-beside.mjs')).systemRootFor(ROOT);
    const r = installHooks(at, { remove, tools: asked ? [...new Set([...agentTools(at), ...asked])] : null });
    console.log(remove ? `✅ Hooks removed from ${slashed(relative(ROOT, r.file))}` : `✅ Hooks ${r.changed ? 'installed' : 'already installed'} in ${slashed(relative(ROOT, r.file))}: a Figma snapshot is never edited by hand, ds-config.json edits, commits, pushes and applying the hand-back ask you first, and each /rms-design-system-engine request is routed by the engine.`);
    if (r.gitignored) console.log('   Added .claude/settings.local.json to .gitignore (it holds this machine\'s engine path).');
    if (!remove && r.git) {
      if (r.git.written.length) console.log(`   Git hooks ${r.git.written.join(' and ')} in ${slashed(relative(ROOT, r.git.dir)) || '.'}: a commit warns about the design system's findings in what it uses, a push refuses them. Only what the change uses counts, never the rest of the system's differences.`);
      for (const k of r.git.kept) console.log(`   ${k.name} is the project's own: left as it is. To check there too, add this line at its start:\n     ${k.line}`);
    }
    if (remove && r.git?.written.length) console.log(`   Git hooks removed: ${r.git.written.join(', ')}.`);
    for (const a of r.agents ?? []) console.log(remove ? `   Removed from ${slashed(relative(ROOT, a.file))}.` : `   ${a.tool === 'cursor' ? 'Cursor' : 'Codex'}: the same guard in ${slashed(relative(ROOT, a.file))}${a.changed ? '' : ' (already there)'}.${a.tool === 'codex' ? ' Codex runs them only in a trusted project, once each is trusted: open codex here, choose Trust and continue, then type /hooks and trust them (again after an update changes them).' : ' Cursor runs them in a trusted workspace.'}`);
    for (const p of r.products ?? []) console.log(remove ? `   Removed from ${slashed(relative(ROOT, p.file))}.` : `   ${p.name}, a product beside the system: the same hooks in ${slashed(relative(ROOT, p.file))}${p.changed ? '' : ' (already there)'}, so an agent working there is checked against the system.`);
    if (!remove) console.log('   Turn them off with rms-design-system-engine --remove-hooks, or "hooks": false in ds-config.json.');
    console.log('NEXT: rms-design-system-engine');
    process.exit(0);
  } catch (e) { console.log(`❌ ${e.message}`); process.exit(1); }
}
// ── --git-check commit|push: the project's git hooks. A commit warns, a push refuses, both only for what the change uses ──
if (process.argv.includes('--git-check')) {
  const stage = process.argv[process.argv.indexOf('--git-check') + 1];
  if (!['commit', 'push'].includes(stage)) { console.log('Usage: rms-design-system-engine --git-check commit|push (run by the git hooks --install-hooks writes).'); process.exit(2); }
  let cfg = null;
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { process.exit(0); }   // no project here: nothing to check
  try {
    let stdin = '';
    if (stage === 'push') { try { stdin = readFileSync(0, 'utf8'); } catch { /* nothing sent */ } }
    const { gitCheck, gitCheckText } = await import('./git-check.mjs');
    const r = gitCheck(ROOT, { stage, stdin, cfg });
    const text = gitCheckText(r);
    if (text) console.error(text);
    process.exit(r.refuse ? 1 : 0);
  } catch (e) { console.error(`rms-design-system-engine: the git check could not run (${e.message}); nothing was stopped.`); process.exit(0); }
}
// ── --git-rebuild commit|merge|rewrite: the project's git hooks after a change. The local control center is built again
// (git-rebuild.mjs), in a process of its own: git never waits on it and is never stopped by it ──
if (process.argv.includes('--git-rebuild')) {
  const i = process.argv.indexOf('--git-rebuild'), event = process.argv[i + 1], how = process.argv[i + 2] ?? null;
  const gr = await import('./git-rebuild.mjs');
  if (![...gr.EVENTS, 'run'].includes(event)) { console.log(`Usage: rms-design-system-engine --git-rebuild ${gr.EVENTS.join('|')} (run by the git hooks --install-hooks writes).`); process.exit(2); }
  let cfg = null;
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { process.exit(0); }   // no project here: nothing to build
  const script = join(SCRIPT_DIR, 'audit.mjs');
  try {
    if (event === 'run') { await gr.rebuildLoop(ROOT, { build: () => gr.quickBuild(ROOT, { script }) }); process.exit(0); }
    if (!gr.shouldRebuild(ROOT, { event, how, cfg }).ok) process.exit(0);
    gr.startRebuild(ROOT, { script });
    console.error(gr.startedText());
  } catch (e) { console.error(`rms-design-system-engine: the local control center could not be built again (${e.message}); git is not affected.`); }
  process.exit(0);
}
if (process.argv.includes('--version') || process.argv.includes('--check-update')) { process.exit(checkForUpdate({ quiet: false }) === null ? 1 : 0); }

// ── --summary: the plain result of the last run, to relay in the chat as is ──
if (process.argv.includes('--summary')) {
  const f = join(process.cwd(), projectPath(process.cwd(), 'out'), 'summary.md');
  if (existsSync(f)) { process.stdout.write(readFileSync(f, 'utf8')); process.exit(0); }
  console.log('No summary yet: run the audit first (rms-design-system-engine, or --component <name>).');
  console.log('NEXT: rms-design-system-engine');
  process.exit(2);
}

// ── --check-intent [file or folder]: whether what intent-layer pages say is true of the system ──
// A page written or changed (a DSDS file, or a folder of them) checked before it goes into the layer; with none named,
// the whole layer as last read. Each name it writes as code must be one the system has, each prop it sets one the
// component takes with a value it takes, and what it says of accessibility not what the accessibility check found
// broken; a page whose component changed since it was edited, or that says what another component's page says, is said
// too (intent-truth.mjs), and an example written off the system, on a page or in a story or example file
// (example-system.mjs). Exits 1 when anything is found, so a page is written only once it passes.
if (process.argv.includes('--check-intent')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--check-intent'), given = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? resolve(process.argv[at + 1]) : null;
  const il = await import('./intent-layer.mjs');
  const truth = await import('./intent-truth.mjs');
  const layer = il.readIntentLayer(ROOT, pcfg) ?? { entities: [] };
  let mine = null;
  if (given) {
    if (!existsSync(given)) { console.log(`❌ ${given} does not exist.`); process.exit(2); }
    const files = new Map();
    const add = (p) => { try { files.set(slashed(relative(ROOT, p)), JSON.parse(readFileSync(p, 'utf8'))); } catch { /* not JSON: not a page */ } };
    const walkJson = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== 'node_modules' && !f.startsWith('.')) walkJson(p); } else if (/\.json$/i.test(f)) add(p); } };
    if (statSync(given).isDirectory()) walkJson(given); else add(given);
    // Each file one page ({ kind, id, … }), several ({ entries: [] }) or one under entity; its layer from the folder.
    mine = [];
    for (const [file, doc] of files) {
      const group = file.split('/').slice(0, -1).reverse().find((s) => /^(components|patterns|templates|foundations|flows|pages|product-pages|tokens)$/.test(s)) ?? '';
      for (const e of doc?.entries ?? (doc?.kind ? [doc] : doc?.entity ? [doc.entity] : [])) if (e?.kind && e.kind !== 'system') mine.push(il.entityView(e, file, group));
    }
    if (!mine.length) { console.log(`❌ No DSDS page in ${slashed(relative(ROOT, given)) || given}: nothing to check.`); process.exit(2); }
  }
  // The pages checked in the layer they will join: a page of the same identifier (or name) replaces the one read last.
  const key = (e) => String(e.id ?? e.name).toLowerCase().replace(/[^a-z0-9]/g, '');
  const entities = mine ? [...mine, ...layer.entities.filter((e) => !mine.some((m) => key(m) === key(e)))] : layer.entities;
  const snap = { ...layer, entities };
  // Each page's links to Figma, asked of Figma before the pages are checked (figma-links.mjs).
  try { const l = await refreshFigmaLinks(ROOT, pcfg, entities); if (l) console.log(l); } catch { /* not asked: the links are left alone */ }
  const facts = truth.systemFacts(ROOT, pcfg, { record: false });
  // Each page's examples, drawn by the system's own build before the pages are checked (example-draw.mjs).
  try {
    const ed = await import('./example-draw.mjs');
    const ex = ed.pageExamples(entities, Object.keys(facts.components), truth.pageTexts);
    if (ex.length) { const r = await ed.drawExamples(ROOT, pcfg, ex); ed.writeDrawn(ROOT, r); facts.examplesDrawn = r; for (const l of r.lines) console.log(l); }
  } catch (e) { console.log(`ℹ️  The guideline pages' examples were not drawn: ${String(e?.message ?? e).split('\n')[0]}.`); }
  const names = [...new Set([...il.systemNames(ROOT, pcfg), ...Object.keys(facts.components)])];
  const codeFiles = il.codeFilesOf(ROOT, pcfg), matched = il.matchComponents(names, entities, codeFiles);
  const found = truth.checkLayer(snap, matched, facts);
  const shown = [...found].filter(([e]) => !mine || mine.includes(e)).map(([e, f]) => [`${e.name} (${e.file})`, f]);
  // With the whole layer, the story and example files beside each component too: an example an agent copies, wherever
  // it is written, is held to the system the same way (example-system.mjs).
  let storyFiles = 0;
  if (!mine) {
    try {
      const es = await import('./example-system.mjs');
      const et = typeof facts.exampleTruth === 'function' ? facts.exampleTruth() : facts.exampleTruth;
      if (et) for (const [file, f] of await es.storiesOffSystem(ROOT, facts.components, et)) { shown.push([file, f]); storyFiles++; }
    } catch { /* the pages' findings stand alone */ }
  }
  const pages = mine ? mine.length : entities.length;
  // Each page's rules, said as what holds them (rule-checks.mjs): checked, checkable (with the guard it becomes),
  // judgment, and the vague ones with a rewrite. Said, never a finding: the exit code is the findings'.
  const rc = await import('./rule-checks.mjs');
  const rules = rc.layerRules({ entities: mine ?? entities }, matched, rc.readRuleContext(ROOT, pcfg, { components: facts.components }), { decisions: (await import('./intent-proposals.mjs')).readDecisions(ROOT), placements: (await import('./placement-sources.mjs')).placementTexts(mine ? null : ROOT, pcfg, { entities: mine ?? entities }, { codeFiles }) });
  // A rule read from a story, DECISIONS.md or a decision record that places a component the system does not have: a page's
  // own lines are checked with the page (intent-truth.mjs), these beside the place they were read from.
  let noted = 0;
  for (const x of [...rules.values()].flatMap((r) => r.rules)) if (x.unknown?.length && x.from && !/^(?:the|a decision on the) page /.test(x.from)) {
    shown.push([x.from, x.unknown.map((name) => ({ kind: 'name', line: x.text, says: `\`${name}\``, truth: `The rule says where \`${name}\` sits, and no component is called that, so nothing can hold it.`, fix: 'Write the name the system has, or take the rule out.' }))]);
    noted++;
  }
  const { n, text } = truth.report(shown);
  const ruleLines = rc.ruleReport(rules);
  const asked = [...rules.values()].flatMap((r) => r.rules).filter((x) => x.key && !x.answer).length;
  const askNext = asked ? (mine ? `; once the page is in the layer, ask the person yes or no to each guard and rewrite its rules propose (--intent-decide lists them)` : `; ask the person yes or no to each guard and rewrite the rules propose (--intent-decide "<key>" yes|no), never answering for them`) : '';
  if (!n) { console.log(`✅ ${pages} page${pages === 1 ? '' : 's'} checked: nothing on ${pages === 1 ? 'it' : 'them'} is contradicted by the system.`); if (ruleLines.length) console.log(ruleLines.join('\n')); console.log(mine ? `NEXT: the page can be written to the intent layer${askNext}.` : asked ? `NEXT: ${askNext.slice(2)}.` : 'NEXT: none'); process.exit(0); }
  console.log(`❌ ${n} finding${n === 1 ? '' : 's'} on ${shown.length - storyFiles - noted} of ${pages} page${pages === 1 ? '' : 's'}${storyFiles ? ` and ${storyFiles} story or example file${storyFiles === 1 ? '' : 's'}` : ''}${noted ? ` and in ${noted} rule${noted === 1 ? '' : 's'} written elsewhere` : ''}:${text}`);
  if (ruleLines.length) console.log('\n' + ruleLines.join('\n'));
  console.log(mine ? `\nNEXT: fix each finding in the page, then run --check-intent on it again; write it to the intent layer only once it passes${askNext}.` : `\nNEXT: fix each finding in its page in the intent layer (the Intent layer page of the control center lists them under Fix)${storyFiles ? ', and each in its story or example file' : ''}${noted ? ', and each rule where it was read from' : ''}${askNext}.`);
  process.exit(1);
}

// ── Where each part lives: --store, --profile-new, --profile-export, --make-command, --refresh-snapshots ──
// --store [<part>.<read|write>=<link|folder|nowhere> …] [<part>.<read|write>.<path|branch|tokenEnv>=<v>] [<part>.mode=
// commit|merge-request]: names where a part lives (stores.mjs), never whether this person may write it (GitLab answers
// that, and the lines say what it answered). With nothing after it, says where each part lives and what GitLab lets
// this person do there.
// The --store answers written into ds-config.json → stores. → the next config, or exits with what is wrong
function applyStoreFlags(scfg, raw, file, st) {
  const sets = _argValues('--store').filter((v) => /=/.test(v));
  if (!sets.length) return scfg;
  scfg.stores = scfg.stores ?? {};
  for (const s of sets) {
    const [lhs, ...rest] = s.split('='); const v = rest.join('=').trim();
    // <part>=<place> and <part>.path=… say where the part lives (read there, written there); .read and .write stay for
    // the rare part read in one place and written in another.
    let [part, side, key] = lhs.trim().split('.');
    if (!side) side = 'read';
    else if (['path', 'branch', 'tokenEnv', 'writeTokenEnv'].includes(side)) { key = side; side = 'read'; }
    if (!st.PARTS.includes(part) || !['read', 'write', 'mode'].includes(side) || (side === 'mode' && key)) { console.log(`❌ --store ${s}: say <part>=<link, folder or nowhere>, then <part>.path= or <part>.branch= (parts: ${st.PARTS.join(', ')})`); process.exit(2); }
    const was = scfg.stores[part];
    const e = scfg.stores[part] = was && typeof was === 'object' && ('read' in was || 'write' in was || 'mode' in was) ? was : (was ? { read: was } : {});
    if (side === 'mode') { if (!['commit', 'merge-request'].includes(v)) { console.log('❌ <part>.mode is commit or merge-request'); process.exit(2); } e.mode = v; continue; }
    if (!key) { const none = /^(nowhere|none|null)$/i.test(v); e[side] = none ? null : /^https?:\/\//i.test(v) ? { gitlab: v } : { folder: v }; if (none && side === 'read' && !lhs.includes('.')) e.write = null; continue; }
    if (!['path', 'branch', 'tokenEnv', 'writeTokenEnv'].includes(key)) { console.log(`❌ --store ${s}: a place takes path, branch or tokenEnv`); process.exit(2); }
    if (!e[side] || typeof e[side] !== 'object') { console.log(`❌ --store ${s}: say ${part}=<link or folder> first`); process.exit(2); }
    e[side][key] = v;
  }
  const indent = /\n(\t+)"/.exec(raw)?.[1]?.slice(0, 1) ?? ' '.repeat((/\n( +)"/.exec(raw)?.[1] ?? '  ').length);
  writeFileSync(file, JSON.stringify(scfg, null, indent) + '\n');
  console.log('✅ ds-config.json → stores updated.');
  return scfg;
}
if ((process.argv.includes('--store') || process.argv.includes('--stores')) && !process.argv.includes('--profile-new')) {
  const file = join(ROOT, 'ds-config.json');
  let raw, scfg; try { raw = readFileSync(file, 'utf8'); scfg = JSON.parse(raw); } catch { console.error('❌ ds-config.json not found at project root: set the project up first (rms-design-system-engine --init, or --profile <the company\'s profile>).'); process.exit(1); }
  const st = await import('./stores.mjs');
  applyStoreFlags(scfg, raw, file, st);
  console.log('Where each part lives, and whether this person may change it there (GitLab\'s answer):');
  const lines = await st.accessLines(ROOT, scfg, { offline: process.argv.includes('--offline') });
  console.log(lines.length ? lines.join('\n') : '   No part has a store: everything stays in this folder.');
  console.log('NEXT: tell the person the lines above; a part they cannot write is written by whoever GitLab lets.');
  process.exit(0);
}

// --readmes: the README of each repository the setup names (the profile's, each store's), written now where GitLab lets
// this person, and what happened to each said (every run does the same, quietly: readmes.mjs).
if (process.argv.includes('--readmes')) {
  let scfg; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root: set the project up first (rms-design-system-engine --init, or --profile <link>).'); process.exit(2); }
  const lines = await (await import('./readmes.mjs')).syncReadmes(ROOT, { ...scfg, readmes: true }, { verbose: true, force: true, offline: process.argv.includes('--offline') });
  console.log(lines.length ? lines.join('\n') : '   No repository holds a part: there is no README to write.');
  console.log('NEXT: tell the person the lines above; a README not written is written by whoever GitLab lets write there, on their next run.');
  process.exit(0);
}

// --add-product <repository> [--name <name>] [--url <link>]: a product that uses the system, named by its repository (owner/name, or
// its GitHub or GitLab link), added to products.json and fetched at once, so the next control center lists it
// (product-repos.mjs). --name, the name it shows under; given for one listed already, it renames it. The Products
// page's Add a product request comes here. --url, the link of the product's hosted page (http or https), shown as Open
// prototype and the only source of its thumbnail: it goes beside the repository, a link alone is never the product.
if (process.argv.includes('--add-product')) {
  const at = process.argv.indexOf('--add-product'), given = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : '';
  if (!existsSync(join(ROOT, 'ds-config.json'))) { console.error('❌ ds-config.json not found at project root: set the system up first (rms-design-system-engine --init), then add its products.'); process.exit(1); }
  const pr = await import('./product-repos.mjs');
  if (!given) { console.log('❌ Which product? Give its repository: rms-design-system-engine --add-product <owner/name, or its GitHub or GitLab link>.\nNEXT: ask the person for the product\'s repository address, then run the command again with it.'); process.exit(2); }
  const ni = process.argv.indexOf('--name'), nameGiven = ni > 0 && process.argv[ni + 1] && !process.argv[ni + 1].startsWith('--') ? process.argv[ni + 1] : '';
  const ui = process.argv.indexOf('--url'), urlGiven = ui > 0 && process.argv[ui + 1] && !process.argv[ui + 1].startsWith('--') ? process.argv[ui + 1] : '';
  if (ui > 0 && !urlGiven) { console.log('❌ --url needs the link of the product\'s hosted page.\nNEXT: ask the person for the link, then run the command again with --url <link>.'); process.exit(2); }
  const r = pr.addProduct(ROOT, given, { name: nameGiven, url: urlGiven });
  if (r.error) { console.log(`❌ ${r.error}\nNEXT: ask the person for the repository's address as it is on GitHub or GitLab, then run the command again with it.`); process.exit(2); }
  const as = r.name ? `, as "${r.name}"` : '';
  console.log(r.already ? `   ${r.entry.key} is already in products.json${as}.` : r.renamed || r.linked ? `✅ ${r.entry.key} ${[r.renamed ? `renamed "${r.name}"` : '', r.linked ? 'given its hosted link' : ''].filter(Boolean).join(' and ')} in products.json.` : `✅ ${r.entry.key} added to products.json (${r.entry.repo})${as}.`);
  if (r.url && !r.already) console.log('   Its hosted page is its thumbnail and where its Open button goes: the thumbnail is taken by the next full control center build.');
  const f = pr.fetchProducts(ROOT, { offline: process.argv.includes('--offline') });
  const bad = f.failed.find((x) => x.key === r.entry.key);
  if (bad) console.log(`⚠️  Its code could not be fetched: ${bad.why}. It stays in products.json and is fetched again on every build.`);
  else if (f.fetched.includes(r.entry.key)) console.log(`   Its code is fetched, read-only, into ${OUT_DIR}/products/${r.entry.key}, and brought up to date on every build.`);
  else if (existsSync(join(dirname(resolve(ROOT)), r.entry.key))) console.log(`   Its code is the copy checked out beside the system (../${r.entry.key}): it is read there.`);
  else console.log('   Its code is fetched on the next build that is online.');
  // A control center already built is given the product at once, by the quick refresh of its Products page alone.
  let shown = null;
  if (!bad && (f.fetched.includes(r.entry.key) || existsSync(join(dirname(resolve(ROOT)), r.entry.key)))) {
    try {
      const pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')), pp = await import('./products-page.mjs');
      if (existsSync(pp.lastPage(ROOT, pcfg))) { const x = await pp.refreshProductsPage(ROOT, pcfg, { fetch: false, appLabels: (await import('./control-center-gen.mjs')).appLabels }); if (x.ok) { shown = x; console.log(`🖼  Products page refreshed alone → ${slashed(relative(ROOT, x.out))} (${x.products} product${x.products === 1 ? '' : 's'}). The other pages are as the last full build left them.`); } }
    } catch { /* the next control center build lists it */ }
  }
  console.log(`NEXT: ${shown ? 'the Products page lists it now' : 'build the control center (rms-design-system-engine --control-center, or --control-center --only products once one is built) so the Products page lists it'}, and tell the person products.json changed${bad ? ', and why its code could not be fetched' : ''}. Commit products.json with the system so everyone's page, and the published one, list it.`);
  process.exit(bad ? 1 : 0);
}

// --profile-new [file] [--name <company>]: asks where each part lives (in a terminal; else takes --store), then writes
// this setup as the company's profile. --profile-export [file] [--name <company>]: writes it as it is. Never a token,
// never what one person set for themself (profile.mjs → PERSONAL).
if (process.argv.includes('--profile-new') || process.argv.includes('--profile-export')) {
  const asking = process.argv.includes('--profile-new');
  const flag = asking ? '--profile-new' : '--profile-export';
  const at = process.argv.indexOf(flag), out = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const file = join(ROOT, 'ds-config.json');
  let raw, scfg; try { raw = readFileSync(file, 'utf8'); scfg = JSON.parse(raw); } catch { console.error('❌ ds-config.json not found: set the project up first (rms-design-system-engine --init), then make its profile.'); process.exit(1); }
  const pf = await import('./profile.mjs'), st = await import('./stores.mjs');
  if (asking && process.stdin.isTTY && !_argValues('--store').length) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const q = (t) => new Promise((ok) => rl.question(t, (a) => ok(a.trim())));
    // One question a part: where it lives. Who may change it is GitLab's answer (its roles and protected branches), so
    // nothing about reading or writing is asked: a change goes there as a commit, or a merge request where the branch
    // is protected.
    console.log('Where each part lives, for everyone who uses this profile: a GitLab link, a folder, or "nowhere" (Enter keeps what is there). Who may change it is set in GitLab.\n');
    scfg.stores = scfg.stores ?? {};
    const now = st.storesOf(scfg);
    for (const part of st.PARTS) {
      const was = now[part].read ?? now[part].write;
      const r = await q(`${st.LABEL[part]}: where does it live?${was ? ` [${st.describePlace(was)}]` : ''} `);
      if (!r) continue;
      if (/^nowhere$/i.test(r)) { scfg.stores[part] = { read: null, write: null }; continue; }
      const place = /^https?:\/\//i.test(r) ? { gitlab: r } : { folder: r };
      const sub = await q('  The folder inside it (Enter: its root)? '); if (sub) place.path = sub;
      if (place.gitlab) { const br = await q('  The branch (Enter: its default)? '); if (br) place.branch = br; }
      scfg.stores[part] = { read: place };
    }
    rl.close();
    const indent = /\n(\t+)"/.exec(raw)?.[1]?.slice(0, 1) ?? ' '.repeat((/\n( +)"/.exec(raw)?.[1] ?? '  ').length);
    writeFileSync(file, JSON.stringify(scfg, null, indent) + '\n');
  } else if (asking && _argValues('--store').length) applyStoreFlags(scfg, raw, file, st);
  else if (asking && !scfg.stores) {
    console.log('Say where each part lives with --store (no terminal to ask in): --profile-new --store snapshots=<link> --store intentLayer=<link> …');
    process.exit(2);
  }
  const project = CODE_SOURCE ? `${(() => { try { return JSON.parse(readFileSync(join(ROOT, CODE_SOURCE.stateFile), 'utf8')).source; } catch { return null; } })()}` : null;
  const prof = pf.exportProfile(scfg, { name: _argValue('--name') ?? undefined, project: project && project !== 'null' ? project : undefined });
  const dest = resolve(PROJECT_FROM, out ?? pf.PROFILE_FILE);
  writeFileSync(dest, JSON.stringify(prof, null, 2) + '\n');
  console.log(`✅ Profile written: ${dest}`);
  const placed = Object.entries(st.storesOf({ ...prof.config, stores: prof.stores })).filter(([, v]) => v.read || v.write).map(([k]) => st.LABEL[k].toLowerCase());
  console.log(`   ${placed.length ? `Where it says each part lives: ${placed.join(', ')}` : 'No part has a place of its own: each stays in the folder it is used in'}; no token and nothing one person set for themself.`);
  console.log('   Before sharing it, in GitLab: protect the default branch of each store, give Developer only to the people who write it, and let only maintainers change the repository the profile is kept in. The engine stays inside what GitLab allows; GitLab is the lock.');
  console.log(`NEXT: the person commits it to a private repository of the company everyone can read; then rms-design-system-engine --make-command <client> --profile <its link>.`);
  process.exit(0);
}

// --make-command <client> --profile <link or file> [--dir <folder>]: writes the command a team installs,
// rms-design-system-engine-<client>: the engine with that profile. Into ~/.claude/skills, or --dir to share it.
if (process.argv.includes('--make-command')) {
  const client = _argValue('--make-command');
  const source = _argValue('--profile');
  if (!client || client.startsWith('--') || !source) { console.log('Usage: rms-design-system-engine --make-command <client> --profile <the profile\'s link or file> [--dir <folder>]'); process.exit(2); }
  const pf = await import('./profile.mjs');
  // The command only names the profile: it is written even when the profile cannot be read yet (no token, or one that
  // cannot read it), so the person has it, and is told what to fix before its first run.
  const r = PROFILE_READ ?? await pf.readProfile(source, { from: PROJECT_FROM });
  const dir = _argValue('--dir');
  const link = /^https?:\/\//i.test(source) ? source : resolve(PROJECT_FROM, source);
  const out = pf.writeCommand(client, link, { dir: dir ? resolve(PROJECT_FROM, dir) : undefined, name: r.profile?.name });
  console.log(`✅ /${pf.commandName(client)} written: ${out}`);
  if (r.error) console.log(`⚠️  The profile cannot be read yet: ${r.error}. Put a GITLAB_TOKEN that can read it in .env before the first run.`);
  console.log(`   It runs the engine with ${link}; each person keeps their own GitLab token in .env and writes only where GitLab lets them.`);
  console.log(`NEXT: ${dir ? 'the person shares that folder in the company\'s private repository; each colleague copies it into ~/.claude/skills/' : `the person shares ${dirname(out)} with the team (a private repository); each colleague puts it in ~/.claude/skills/`} and runs /${pf.commandName(client)}.`);
  process.exit(0);
}

// The snapshots sent to the team's snapshots store once Figma was read again, so the read is everyone's and the style
// guide's History lists it (one store commit a read): only when the project has a store this person may write, and not
// with --offline or --keep-snapshots (the snapshots then stay in this folder until --refresh-snapshots).
async function sendSnapshots(cfg) {
  if (process.argv.includes('--keep-snapshots')) return;
  const st = await import('./stores.mjs');
  if (!st.storesOf(cfg).snapshots.write) return;
  const { intentLayerConfig } = await import('./doc-source-dsds.mjs');
  const files = st.localFiles(ROOT, cfg, 'snapshots', { intentOut: intentLayerConfig(cfg)?.out });
  if (!files.size) return;
  const r = await st.pushStore(ROOT, cfg, 'snapshots', files, `Figma read again with rms-design-system-engine (${files.size} file${files.size === 1 ? '' : 's'})`, { offline: STORE_OFFLINE });
  console.log(r.line);
}

// --refresh-snapshots: the snapshots this folder holds sent to the team's snapshots store, as one commit (or a merge
// request into a protected branch), when GitLab lets this person write it. The capture itself is the refresh-figma recipe.
if (process.argv.includes('--refresh-snapshots')) {
  let scfg; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const st = await import('./stores.mjs');
  if (!st.storesOf(scfg).snapshots.write) { console.log('ℹ️  No snapshots store: the snapshots stay in this folder (ds-config.json → stores.snapshots names one).'); console.log('NEXT: none'); process.exit(0); }
  const { intentLayerConfig } = await import('./doc-source-dsds.mjs');
  const files = st.localFiles(ROOT, scfg, 'snapshots', { intentOut: intentLayerConfig(scfg)?.out });
  const r = await st.pushStore(ROOT, scfg, 'snapshots', files, `Snapshots refreshed with rms-design-system-engine (${files.size} file${files.size === 1 ? '' : 's'})`, { offline: STORE_OFFLINE });
  console.log(r.line);
  console.log(r.ok ? 'NEXT: everyone\'s next run reads them.' : 'NEXT: tell the person the line above; the snapshots stay in this folder.');
  process.exit(r.ok ? 0 : 1);
}

// --refresh-token-css [url]…: the hosted stylesheets that declare the tokens taken again into the one local file the
// setup named, every mode of them (token-css.mjs). The addresses are kept in ds-config.json → paths.themeCSSFrom, so
// a later run whose copy is gone takes it again by itself; given here, they replace the ones kept.
if (process.argv.includes('--refresh-token-css')) {
  const file = join(ROOT, 'ds-config.json');
  let raw, tcfg; try { raw = readFileSync(file, 'utf8'); tcfg = JSON.parse(raw); } catch { console.error('❌ ds-config.json not found at project root: set the project up first (rms-design-system-engine --init).'); process.exit(1); }
  const tc = await import('./token-css.mjs');
  const at = process.argv.indexOf('--refresh-token-css');
  const given = process.argv.slice(at + 1).filter((a) => /^https?:\/\//i.test(a));
  const r = await tc.retakeHosted(ROOT, tcfg, { urls: given.length ? given : null });
  console.log(r.line);
  if (!r.ok) { console.log(`NEXT: tell the person the line above; ask for the address their tokens are hosted at (one mode of it is enough, the engine asks for the rest) and run rms-design-system-engine --refresh-token-css <url>.`); process.exit(1); }
  // The file and where it came from are kept in the setup, so nobody has to say either again.
  const paths = { ...(tcfg.paths ?? {}) };
  const themes = [paths.themeCSS ?? []].flat().map(String).filter(Boolean);
  if (!themes.includes(r.file)) paths.themeCSS = [...themes, r.file];
  paths.themeCSSFrom = r.from;
  writeFileSync(file, JSON.stringify({ ...tcfg, paths }, null, 2) + '\n');
  console.log(`   ds-config.json → paths.themeCSS names ${r.file}, taken from ${r.from.join(', ')}: a run that finds it gone takes it again.`);
  console.log('NEXT: tell the person where the tokens came back from (the line above), then run the audit again so every value is measured against them.');
  process.exit(0);
}

// --share-theme <file>…: a theme saved from the control center (its .theme.json) sent to the team's themes store, in this
// system's folder, when GitLab lets this person write it; everyone's next build shows it in the Theme choice.
if (process.argv.includes('--share-theme')) {
  let tcfg; try { tcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const st = await import('./stores.mjs');
  if (!st.storesOf(tcfg).themes.write) { console.log('ℹ️  No themes store: themes stay in each person\'s own folder (ds-config.json → stores.themes names one).'); console.log('NEXT: none'); process.exit(0); }
  const at = process.argv.indexOf('--share-theme'), given = process.argv.slice(at + 1).filter((a) => !a.startsWith('--'));
  if (!given.length) { console.log('❌ --share-theme <file.theme.json>…: the theme files to share (saved from the control center\'s Theme choice).'); process.exit(2); }
  const files = new Map();
  for (const f of given) {
    let t; try { t = JSON.parse(readFileSync(resolve(f), 'utf8')); } catch (e) { console.log(`❌ ${f}: not a theme file (${e.message.split('\n')[0]})`); process.exit(2); }
    if (!t || !t.id || !t.name) { console.log(`❌ ${f}: a theme file has an id and a name`); process.exit(2); }
    files.set(basename(f), Buffer.from(JSON.stringify(t, null, 2) + '\n'));
  }
  const r = await st.pushStore(ROOT, tcfg, 'themes', files, `Theme${files.size === 1 ? '' : 's'} shared with the design-system engine: ${[...files.keys()].map((k) => k.split('/').pop()).join(', ')}`, { offline: STORE_OFFLINE });
  console.log(r.line);
  console.log(r.ok ? 'NEXT: everyone\'s next control center build shows it in the Theme choice.' : 'NEXT: tell the person the line above; the theme stays on this computer.');
  process.exit(r.ok ? 0 : 1);
}

// ── --change-reach [--base <ref>] [--markdown <file>]: how far a change to the tokens reaches (change-reach.mjs) ──
// The theme as it was at the base (the branch's, else the last commit) beside the theme as it is: in how many resolved
// sets (each brand by each mode) a value moves, and whether it adds, renames or removes a name, moves an inherited
// value or touches one variation's own. Counted, never asked of a model. Advisory: it always exits 0.
if (process.argv.includes('--change-reach')) {
  let rcfg = {};
  try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the theme is found where it usually is */ }
  const crm = await import('./change-reach.mjs'), cj = await import('./change-judgment.mjs');
  const val = (f) => { const i = process.argv.indexOf(f); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  const reach = crm.reachOf(ROOT, rcfg, { from: val('--base') ?? cj.changeDiff(ROOT).from });
  if (!reach) { console.log('ℹ️  No theme to read (paths.themeCSS in ds-config.json).'); console.log('NEXT: none'); process.exit(0); }
  const trend = reach.kind ? crm.recordReach(ROOT, reach, crm.reachKey(reach)) : null;
  console.log(crm.reachLines(reach, trend).join('\n'));
  if (val('--markdown') && reach.kind) { try { writeFileSync(resolve(ROOT, val('--markdown')), crm.reachMarkdown(reach, trend) + '\n'); console.log(`   Written for the pull request: ${val('--markdown')}`); } catch { /* the lines still say it */ } }
  console.log(reach.kind ? 'NEXT: tell the person how far the change reaches and what its kind asks for (a version for a name, every combination tested for an inherited value).' : 'NEXT: none');
  process.exit(0);
}

// ── --judge-change [--request "<what was asked>" | --request-file <file>] [--base <ref>] [--markdown <file>] ──
// A second model reads the change (the branch against its base, else what is not committed) beside the request and
// the system's catalog, and answers apart whether it stayed inside the system and whether it did what was asked
// (change-judgment.mjs). Advisory: it always exits 0. It spends the person's model tokens, through their own command.
if (process.argv.includes('--judge-change')) {
  let jcfg = {};
  try { jcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the catalog is found where it is written */ }
  const cj = await import('./change-judgment.mjs');
  const val = (f) => { const i = process.argv.indexOf(f); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  let request = val('--request') ?? '';
  if (!request && val('--request-file')) { try { request = readFileSync(resolve(ROOT, val('--request-file')), 'utf8'); } catch { console.log(`❌ ${val('--request-file')} could not be read.`); process.exit(2); } }
  // How far it reaches in the tokens comes first: counted, never asked of a model (change-reach.mjs).
  const crm = await import('./change-reach.mjs');
  const reach = crm.reachOf(ROOT, jcfg, { from: val('--base') ?? cj.changeDiff(ROOT).from });
  const trend = reach?.kind ? crm.recordReach(ROOT, reach, crm.reachKey(reach)) : null;
  if (reach?.kind) console.log(crm.reachLines(reach, trend).join('\n'));
  const run = await cj.judgeChange(ROOT, jcfg, { request, base: val('--base') });
  console.log(cj.changeLines(run).join('\n'));
  if (val('--markdown')) { try { writeFileSync(resolve(ROOT, val('--markdown')), [crm.reachMarkdown(reach, trend), cj.changeMarkdown(run)].filter(Boolean).join('\n\n') + '\n'); console.log(`   Written for the pull request: ${val('--markdown')}`); } catch { /* the lines still say it */ } }
  console.log(run.why ? 'NEXT: tell the person why the change was not judged, from the line above.' : 'NEXT: tell the person what the second reader said of each decision, with its evidence and what to check. It is advice from a model that read the diff: no decision passes or fails the change on its own.');
  process.exit(0);
}

// ── --decision-records: the team's decision records, their chain, and any accepted one edited in place (decision-records.mjs) ──
if (process.argv.includes('--decision-records')) {
  let rcfg = {};
  try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the records are found where a team keeps them */ }
  const dr = await import('./decision-records.mjs');
  const r = dr.recordFindings(ROOT, rcfg);
  if (!r) { console.log(`ℹ️  No decision records found (looked in ${dr.RECORD_DIRS.join(', ')}; set ds-config.json → decisionRecords.dir to name the folder).`); console.log('NEXT: none'); process.exit(0); }
  const byId = new Map(r.records.map((x) => [x.id, x]));
  const count = (st) => r.records.filter((x) => x.status === st).length;
  console.log(`📜 ${r.records.length} decision record${r.records.length === 1 ? '' : 's'} in ${r.dir}: ${dr.STATUSES.map((st) => [st, count(st)]).filter(([, n]) => n).map(([st, n]) => `${n} ${st}`).join(' · ')}${r.firstRelease ? ` · first release ${r.firstRelease}` : ' · no release yet, so a record may still change'}`);
  for (const c of r.chains) console.log(`   ${byId.get(c.from)?.title ?? c.from}  →  superseded by  ${byId.get(c.to)?.title ?? c.to}`);
  const edited = r.findings.filter((f) => f.kind === 'edited-in-place'), chain = r.findings.filter((f) => f.kind !== 'edited-in-place');
  if (edited.length) {
    console.log(`❌ ${edited.length} accepted record${edited.length === 1 ? ' was' : 's were'} edited in place:`);
    for (const f of edited) console.log(`   ${f.title} (${f.file}): ${f.changes.map((c) => `${c.commit}${c.at ? ` on ${c.at}` : ''}${c.by ? ` by ${c.by}` : ''}`).join(' · ')}. ${f.why}.`);
  }
  if (chain.length) {
    console.log(`❌ The chain of records is broken in ${chain.length} place${chain.length === 1 ? '' : 's'}:`);
    for (const f of chain) console.log(`   ${f.title} (${f.file}): ${f.why}.`);
  }
  if (r.findings.length) {
    console.log('NEXT: tell the person which records changed in place (each change belongs in a new record that supersedes it and links back) and where the chain is broken, with what each line says to do. Never edit or write a record yourself.');
    process.exit(1);
  }
  console.log('✅ No accepted record was edited in place, and the chain of records holds.');
  console.log('NEXT: none');
  process.exit(0);
}

// ── --open-questions / --intent-answer <key> "<answer>": what a component's documentation leaves open (open-questions.mjs) ──
// --open-questions lists, from the contracts the last run wrote, each question a component's role raises that nothing
// written about it answers, and what people answered. --intent-answer records a person's answer as their decision in
// design-system-engine-intent-decisions.json, with who gave it; the next contracts give agents the answer instead.
if (process.argv.includes('--open-questions') || process.argv.includes('--intent-answer')) {
  let qcfg = {};
  try { qcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the contracts are found where they are written */ }
  const oq = await import('./open-questions.mjs');
  const dir = join(ROOT, qcfg.contracts?.out ?? 'contracts');
  let files = [];
  try { files = readdirSync(dir).filter((f) => f.endsWith('.contract.json')); } catch { /* none yet */ }
  if (!files.length) { console.log('❌ No contracts written yet: run rms-design-system-engine --outputs first.'); process.exit(2); }
  const contracts = files.map((f) => { try { return JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { return null; } }).filter(Boolean);
  const at = process.argv.indexOf('--intent-answer');
  if (at > -1) {
    const key = process.argv[at + 1], words = process.argv[at + 2];
    const known = contracts.flatMap((c) => [...(c.openQuestions ?? []), ...(c.decided ?? [])]).find((q) => q.key === key);
    if (!key || !known) { console.log(`❌ No open question is called ${key ?? '(none given)'}: --open-questions lists them with their keys.`); process.exit(2); }
    if (!words || words.startsWith('--')) { console.log(`Give the person's answer in their words: --intent-answer ${key} "<answer>". Never answer for them.`); process.exit(2); }
    const pr = await import('./intent-proposals.mjs');
    const by = (await import('./decided-by.mjs')).decidedBy(ROOT);
    pr.decide(ROOT, [key], words, { [key]: { proposal: known.ask } }, { by, said: words });
    console.log(`✅ Answered${by ? ` by ${by}` : ''}: ${known.ask} ${words}`);
    console.log('NEXT: run rms-design-system-engine --outputs again, so the contracts give agents the answer instead of the question.');
    process.exit(0);
  }
  const rows = contracts.filter((c) => c.openQuestions?.length || c.decided?.length).map((c) => [c.name, { role: c.accessibility?.role?.value ?? 'its role', open: c.openQuestions ?? [], decided: c.decided ?? [] }]);
  console.log(oq.questionReport(rows).join('\n'));
  console.log(rows.some(([, q]) => q.open.length) ? 'NEXT: ask the person each open question, in their words, and record each answer with --intent-answer <key> "<answer>"; never answer one yourself.' : 'NEXT: none');
  process.exit(0);
}

// ── --intent-decide [key,… yes|no]: the team's answer to the engine's proposals for the Intent layer's Fix, Add, Move ──
// With nothing after it, lists each open proposal with its key and what it rests on. With keys ("all" for every open
// one) and yes or no, records the answer in design-system-engine-intent-decisions.json and makes what it changes in the
// layer at once (intent-answers.mjs): each answer, yes or no, does its own work.
if (process.argv.includes('--intent-decide')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const pr = await import('./intent-proposals.mjs');
  const d = await pr.decidedLayer(ROOT, pcfg);
  if (!d) { console.log('❌ No intent layer read yet.'); process.exit(2); }
  const open = [...d.proposals].filter(([k]) => !d.decisions[k]);
  const at = process.argv.indexOf('--intent-decide'), keysArg = process.argv[at + 1], ans = String(process.argv[at + 2] ?? '').toLowerCase();
  if (!keysArg || keysArg.startsWith('--')) {
    if (!open.length) { console.log('✅ No proposal waits for an answer.'); console.log('NEXT: none'); process.exit(0); }
    const { waitingOn, waitingLine } = await import('./decided-by.mjs');
    const on = waitingOn(open.map(([, v]) => v));
    console.log(`📝 ${open.length} proposal${open.length === 1 ? '' : 's'} wait for the team's answer${on.length ? ` (${waitingLine(on)})` : ''}:`);
    // Evidence first: every answer it could take, with what speaks for it, where from and how strongly.
    const cands = (v) => (v.candidates ?? []).map((c) => `    ${c.answer === v.recommends ? '▸' : ' '} ${c.answer}: ${c.says}${c.evidence.length ? '' : ' (nothing speaks for it)'}\n${c.evidence.map((e) => `        · ${e.from}, ${e.strength}: ${e.says}`).join('\n')}`).join('\n');
    for (const [k, v] of open) console.log(`\n${k}${v.decider ? `  (waits on ${v.decider.name})` : ''}\n  → ${v.proposal}${v.split ? ' The evidence is split: a person decides.' : ''}${v.scope ? `\n  ${v.scope.reason}` : ''}\n${v.candidates?.length ? cands(v) : v.evidence.map((e) => '    · ' + e).join('\n')}\n${pr.optionsOf(v).map((o) => `    ${o.answer}: ${o.does}`).join('\n')}`);
    console.log('\nNEXT: ask the person which answer for each (or for all), saying what each does; record it with --intent-decide "<key>[,<key>…]" <answer>; never answer for them.');
    process.exit(0);
  }
  // A proposal is named by its key, or by its own words (as a decision copied from the control center names it).
  // A check that is on is found by the words its yes kept (Turn off copies them), as an open one by its own.
  const keptBefore = pr.readDecisions(ROOT);
  const byWords = (k) => (d.proposals.has(k) || keptBefore[k] ? k : [...d.proposals].find(([, v]) => flatWords(v.proposal) === flatWords(k))?.[0] ?? Object.entries(keptBefore).find(([, v]) => v?.guard && v.proposal && flatWords(v.proposal) === flatWords(k))?.[0] ?? k);
  const keys = keysArg === 'all' ? open.map(([k]) => k) : (d.proposals.has(keysArg) || [...d.proposals].some(([, v]) => flatWords(v.proposal) === flatWords(keysArg)) || Object.values(keptBefore).some((v) => v?.guard && flatWords(v.proposal ?? '') === flatWords(keysArg)) ? [keysArg] : keysArg.split(',')).map((k) => byWords(k.trim())).filter(Boolean);
  // A check that is on is no longer a proposal: Turn off names it by the key the engine's yes kept it under.
  const kept = keptBefore;
  const unknown = keys.filter((k) => !d.proposals.has(k) && !(ans === 'no' && kept[k]?.answer === 'yes' && kept[k]?.guard));
  if (unknown.length) { console.log(`❌ No proposal is called ${unknown.join(', ')} (--intent-decide lists them).`); process.exit(2); }
  // Each proposal's own answers (yes and no, or the options it lists).
  const offMenu = keys.filter((k) => d.proposals.has(k) && !pr.optionsOf(d.proposals.get(k)).some((o) => o.answer === ans));
  if (!ans || offMenu.length) { console.log(`Answer with one of its options: ${[...new Set((offMenu.length ? offMenu : keys).flatMap((k) => pr.optionsOf(d.proposals.get(k)).map((o) => o.answer)))].join(', ')} (rms-design-system-engine --intent-decide "<key>" <answer>)`); process.exit(2); }
  // Words that are only the other answer ("Yes, as proposed" with no) would say the opposite of what is kept: refused.
  if ((await import('./decisions.mjs')).saysOtherAnswer(_argValue('--said'), ans)) { console.log(`❌ --said "${_argValue('--said')}" says the other answer than ${ans}. Give the person's own words for ${ans}, or leave --said out.`); process.exit(2); }
  // A rule held as a check that asks the opposite of one kept for the same place: both are shown, and nothing is written.
  if (ans === 'yes') {
    const lc = await import('./lesson-clash.mjs'), ls = await import('./lessons.mjs'), it = await import('./intent-truth.mjs'), dl = await import('./decisions.mjs');
    const own = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
    const doc = ls.readLessonsFile(ROOT), facts = it.systemFacts(ROOT, pcfg, { record: false });
    const asks = lc.keptAsks({ lessons: doc.lessons, answers: doc.answers, authored: own(pcfg.contracts?.authored ?? 'contract.authored.json'), config: own('ds-config.json'), decisions: dl.gatherDecisions(ROOT).all, facts });
    for (const k of keys.filter((x) => /^guard:/.test(x))) {
      const x = d.proposals.get(k), found = lc.clashWith(asks, { claims: lc.asksOf({ guard: x.guard }, facts), not: [k] });
      if (!found.length) continue;
      console.log(`❌ ${lc.clashLines({ id: k, text: x.rule }, found).filter((l) => !/--lesson-answer/.test(l)).join('\n')}`);
      const o = found[0].kept;
      if (o.from === 'lesson') console.log(`   • keep the new one: retire the kept one first with --retire ${o.id}\n   • narrow the kept one: --lesson-place ${o.id} --except "<the case it leaves>"`);
      console.log(`   • keep the one kept: --intent-decide "${k}" no`);
      console.log('NEXT: show the person both, side by side, and ask which way out they want. Never choose for them.');
      process.exit(2);
    }
  }
  const db = await import('./decided-by.mjs');
  const by = db.decidedBy(ROOT);
  pr.decide(ROOT, keys, ans, Object.fromEntries(d.proposals), { by, said: _argValue('--said') });
  console.log(`✅ ${keys.length} proposal${keys.length === 1 ? '' : 's'} answered ${ans} (${projectPath(ROOT, 'intentDecisions')}): ${keys.map((k) => pr.optionsOf(d.proposals.get(k)).find((o) => o.answer === ans)?.does).filter(Boolean).join(' ') || 'the Documentation page no longer asks it of the team.'}`);
  // Answered by someone else than its owner: kept as given, and said, so the owner hears of it.
  const others = [...new Set(keys.map((k) => d.proposals.get(k)?.decider).filter((o) => db.notTheOwner(by, o)).map((o) => o.name))];
  if (others.length) console.log(`ℹ️  Answered by ${by}, and ${others.join(' and ')} ${others.length === 1 ? 'is' : 'are'} who decides ${keys.length === 1 ? 'it' : 'these'} (ds-config.json → owners): the answer stands; tell ${others.join(' and ')}.`);
  // A rule held as a check, or written again (rule-checks.mjs). A yes to a guard writes it where the edit check reads it
  // (lessons.mjs → withGuard: the authored contract, or ds-config.json for an import), linked to its rule; a yes to a
  // rewrite is drafted through the layer's own draft (--draft). A no is kept, and makes nothing.
  const ruleKeys = keys.filter((k) => /^(guard|rewrite):/.test(k));
  // Turn off: a no to a check that was on (the engine's own yes, or a person's) takes its guard back out.
  const wasOn = keys.filter((k) => /^guard:/.test(k) && kept[k]?.answer === 'yes');
  if (ans === 'no' && wasOn.length) {
    const { withoutGuard } = await import('./lessons.mjs');
    const authoredFile = pcfg.contracts?.authored ?? 'contract.authored.json';
    const readOwn = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
    for (const k of wasOn) {
      const x = d.proposals.get(k) ?? kept[k]; if (!x?.guard) continue;
      const made = withoutGuard(x.guard, { authored: readOwn(authoredFile), config: readOwn('ds-config.json'), id: k });
      if (made.authored) writeFileSync(join(ROOT, authoredFile), JSON.stringify(made.authored, null, 2) + '\n');
      if (made.config) writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(made.config, null, 2) + '\n');
      console.log(`   turned off: "${x.rule}" is no longer checked, and it is not turned on again.`);
    }
  }
  const sq = (x) => `'${String(x).replace(/'/g, "'\\''")}'`;
  const drafts = [];
  if (ans === 'yes' && ruleKeys.length) {
    const { mayWrite } = await import('./writes.mjs');
    const { withGuard } = await import('./lessons.mjs');
    const authoredFile = pcfg.contracts?.authored ?? 'contract.authored.json';
    const readOwn = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
    for (const k of ruleKeys) {
      const x = d.proposals.get(k);
      if (x.kind === 'rewrite') { drafts.push(`rms-design-system-engine --draft ${sq(x.page)} 'Rules' ${sq(x.rewrite)} --task 'Rule rewrite'`); continue; }
      if (mayWrite(pcfg, 'engine').answer === 'no') { console.log(`   ℹ️  Not written: this project does not let the engine write its own files (ds-config.json → writes.engine). The guard to write: ${x.place}.`); continue; }
      const made = withGuard({ ...x.guard, ...(x.guard.kind === 'pairing' || x.guard.kind === 'import' ? {} : { page: x.page }) }, { authored: readOwn(authoredFile), config: readOwn('ds-config.json'), id: k, rule: x.rule });
      if (made.authored) writeFileSync(join(ROOT, authoredFile), JSON.stringify(made.authored, null, 2) + '\n');
      if (made.config) writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(made.config, null, 2) + '\n');
      console.log(`   written into ${x.place}: the edit check holds "${x.rule}" from the next edit, and the rule is checked from the next run.`);
      { const lt = await import('./lessons.mjs'); for (const l of lt.triedLines(lt.tryGuard(x.guard, (await import('./usage-map.mjs')).productFiles(ROOT, pcfg)))) console.log(l); }
    }
  }
  await sendDecisions();
  // What the answer changes in the layer, made now: on the pages it was about (a page to start is found by its answer).
  const only = new Set(keys.filter((k) => !ruleKeys.includes(k)).map((k) => d.proposals.get(k)?.page).filter(Boolean));
  if (!only.size && ruleKeys.length === keys.length) {
    console.log(drafts.length ? `NEXT: draft the rewrite${drafts.length === 1 ? '' : 's'} on ${drafts.length === 1 ? 'its page' : 'their pages'} for the team to review: ${drafts.join('; ')}` : `NEXT: ${ans === 'yes' ? 'commit the file named above when the person asks' : 'none'}`);
    process.exit(0);
  }
  console.log((await (await import('./intent-changes.mjs')).actOnAnswers(ROOT, pcfg, { only })));
  const followed = await followLayer(pcfg, [...only]);
  console.log(followed ? 'NEXT: tell the person what the lines above say: the change made in the layer, the control center built again, and where it was published.' : 'NEXT: rebuild the control center to see it (--control-center).');
  process.exit(0);
}

// ── --ci-changed [--record]: has anything this build is made from moved since the last build (ci-changed.mjs) ──
// For a scheduled pipeline no webhook can start (a code repository the team may only read): exit 0 when the code, a
// store, the intent layer, the profile, the Figma file or the engine moved since the last build (each named), 3 when
// nothing did, so the job stops in seconds. --record keeps what this build was made from, after it succeeded, in
// OUT_DIR/ci-last-build.json (the pipeline keeps that folder in its cache).
if (process.argv.includes('--ci-changed')) {
  let ccfg = {}; try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: everything counts as new */ }
  const { sourcesOf, sourcesNow, changes, short, readLast } = await import('./ci-changed.mjs');
  const { plainGet, tokenFrom } = await import('./gitlab-source.mjs');
  const file = join(ROOT, OUT_DIR, 'ci-last-build.json');
  // The tokens as every run reads them: the environment (a pipeline's variables), else a .env beside the project.
  const dotenv = (k) => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = new RegExp(`^\\s*${k}\\s*=\\s*['"]?([^'"\\n#]+)`, 'm').exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return undefined; };
  const env = { ...process.env, GITLAB_TOKEN: tokenFrom(process.env, [ROOT, dirname(ROOT)]) ?? undefined, FIGMA_TOKEN: process.env.FIGMA_TOKEN ?? dotenv('FIGMA_TOKEN') };
  const now = await sourcesNow(sourcesOf(ROOT, ccfg), { get: (url, headers) => plainGet(url, { headers }), env });
  let engine = null; try { const { execFileSync } = await import('node:child_process'); engine = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SCRIPT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a checkout */ }
  if (engine) now['the engine'] = engine;
  if (process.argv.includes('--record')) {
    mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
    writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), sources: now }, null, 2) + '\n');
    console.log(`✅ Recorded what this build was made from: ${Object.entries(now).map(([w, id]) => `${w} ${short(id)}`).join(' · ')}`);
    process.exit(0);
  }
  const last = readLast(file);
  const moved = changes(now, last?.sources ?? {});
  if (!last) { console.log('▶️  No build recorded yet: build.'); process.exit(0); }
  if (moved.length) { console.log(`▶️  Changed since the last build (${last.at}): ${moved.map((m) => `${m.what} ${short(m.from)} → ${short(m.to)}`).join(' · ')}. Build.`); process.exit(0); }
  console.log(`⏸  Nothing changed since the last build (${last.at}): ${Object.keys(now).join(', ')} as they were.`);
  process.exit(3);
}

// ── --pictures [--record]: each component's code held to its own last build, in every mode and state (code-pictures.mjs) ──
// For a pull request's pipeline, after the audit with codeReading.pictures: which pictures changed since the last build on
// the base branch and by how much, marked in OUT_DIR/pictures-diff. Exit 1 only when codePicturesStrict is true and a
// component changed past the threshold (codeReading.picturesThreshold) with nobody's sign-off, 0 otherwise or when no
// build kept pictures yet, 2 when this run has none. Pictures another browser drew are never held against a change:
// the references are offered again. --record, in the base branch's pipeline, keeps this build's in OUT_DIR/pictures-last-build.
if (process.argv.includes('--pictures')) {
  const cp = await import('./code-pictures.mjs');
  let pcfg = {}; try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ }
  const outDir = join(ROOT, OUT_DIR);
  if (process.argv.includes('--record')) {
    let commit = null; try { const { execFileSync } = await import('node:child_process'); commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a git checkout */ }
    const kept = cp.recordPictures(outDir, { commit, branch: process.env.CI_COMMIT_BRANCH || process.env.GITHUB_REF_NAME || null });
    if (!kept) { console.log(`❌ No pictures of the code to keep (${OUT_DIR}/${cp.PICTURES}): turn on codeReading.pictures in ds-config.json and run the audit first.`); process.exit(2); }
    const n = Object.values(kept.pictures).reduce((s, byState) => s + Object.values(byState).reduce((t, byMode) => t + Object.keys(byMode).length, 0), 0);
    console.log(`✅ Kept this build's ${n} picture${n === 1 ? '' : 's'} of ${Object.keys(kept.pictures).length} component${Object.keys(kept.pictures).length === 1 ? '' : 's'}${kept.drew?.browser?.product ? `, drawn by ${kept.drew.browser.product}` : ''}, in ${OUT_DIR}/${cp.RECORD}.`);
    process.exit(0);
  }
  const threshold = Number(pcfg.codeReading?.picturesThreshold) > 0 ? Number(pcfg.codeReading.picturesThreshold) : cp.THRESHOLD;
  const cmp = cp.comparePictures(outDir, { threshold });
  // Kept beside the pictures for the control center, only where a build has made that folder (none: nothing to keep).
  if (existsSync(outDir)) writeFileSync(join(outDir, cp.CHANGES), JSON.stringify(cmp, null, 1) + '\n');
  const { readSignOffs } = await import('./sign-off.mjs');
  const v = cp.verdict(cmp, { binding: pcfg.codePicturesStrict === true, accepted: cp.acceptedBy(readSignOffs(ROOT), cmp.record?.kept ?? cmp.record?.at) });
  console.log(v.lines.join('\n'));
  process.exit(v.code);
}

// ── --a11y-no-worse [--record]: accessibility never gets worse (a11y-no-worse.mjs) ──
// For a merge request's pipeline: after the audit, exit 1 when this run's accessibility result has a blocker the last
// build on the base branch did not have (each one listed), 0 when it has none (what was fixed is said) or when no build
// kept a result yet, 2 when this run has no result of its own. --record, in the base branch's pipeline after its audit,
// keeps that build's blockers in OUT_DIR/a11y-last-build.json (the pipeline keeps that folder in its cache).
if (process.argv.includes('--a11y-no-worse')) {
  const nw = await import('./a11y-no-worse.mjs');
  // A run that was not whole is set beside the last whole one (a11y.run.json): when it is the newer, it is this run's.
  const whole = nw.readJson(join(ROOT, OUT_DIR, nw.RESULT_FILE)), aside = nw.readJson(join(ROOT, OUT_DIR, 'a11y.run.json'));
  const result = aside?.checkedAt && !(whole?.checkedAt > aside.checkedAt) ? aside : whole;
  const file = join(ROOT, OUT_DIR, nw.RECORD_FILE);
  if (process.argv.includes('--record')) {
    if (!result?.checkedAt) { console.log(`❌ No accessibility result to keep (${OUT_DIR}/${nw.RESULT_FILE}): run the audit first.`); process.exit(2); }
    const was = nw.readJson(file), less = nw.betterKept(was, result);
    if (less) { console.log(`⚠️  The base branch's record (checked ${was.checkedAt}) stays as it was: ${less}. The next whole run replaces it.`); process.exit(0); }
    let commit = null; try { const { execFileSync } = await import('node:child_process'); commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a git checkout */ }
    const rec = nw.recordOf(result, { commit, branch: process.env.CI_COMMIT_BRANCH || process.env.GITHUB_REF_NAME || null });
    mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
    (await import('./read-from.mjs')).writeWhole(file, JSON.stringify(rec, null, 1) + '\n');
    console.log(`✅ Kept this build's accessibility result (checked ${rec.checkedAt}): ${rec.blockers.length} blocker${rec.blockers.length === 1 ? '' : 's'} on components and products' pages, in ${OUT_DIR}/${nw.RECORD_FILE}.`);
    process.exit(0);
  }
  const v = nw.noWorse(nw.readJson(file), result);
  console.log(v.lines.join('\n'));
  process.exit(v.code);
}

// ── --writes [<place> <yes|ask|no>]: what this project lets the engine change, and where it must never ──
// With nothing after it, the four answers as they stand now. With a place and an answer, that one is recorded in
// ds-config.json, and every session and every run read the same one rather than each asking again.
if (process.argv.includes('--writes')) {
  const { PLACES, ANSWERS, writesLines, recordWrite, mayWrite, PLACE } = await import('./writes.mjs');
  const at = process.argv.indexOf('--writes');
  const place = process.argv[at + 1], answer = process.argv[at + 2];
  let pcfg = {}; try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* none yet: every place is unanswered */ }
  if (place && !place.startsWith('--')) {
    if (!PLACES.includes(place)) { console.log(`Say one of ${PLACES.join(', ')}: rms-design-system-engine --writes figma ask`); process.exit(2); }
    if (!ANSWERS.includes(answer)) { console.log(`Say ${ANSWERS.join(', ')} for ${PLACE[place].said}: rms-design-system-engine --writes ${place} ask`); process.exit(2); }
    try { recordWrite(ROOT, place, answer); } catch (e) { console.error(`❌ ${e.message}`); process.exit(1); }
    pcfg.writes = { ...(pcfg.writes ?? {}), [place]: answer };
    console.log(`✅ ${PLACE[place].said}: ${mayWrite(pcfg, place, { ci: false }).answer === 'yes' ? 'the engine writes it and says what changed' : answer === 'ask' ? 'the engine shows the change and waits for a yes' : 'the engine never writes it; the change goes on the Tasks page'}.`);
  }
  console.log('\n' + writesLines(pcfg).join('\n'));
  console.log(`\nNEXT: ${place ? 'none' : 'answer a place with rms-design-system-engine --writes <place> <yes|ask|no>'}\n`);
  process.exit(0);
}

// ── --intent-autofix on|off: whether each run fixes the intent layer and commits it straight on its branch ──
// Writes ds-config.json → intentLayer.autoFix ("commit", or taken out), keeping the file's own indentation.
if (process.argv.includes('--intent-autofix')) {
  const file = join(ROOT, 'ds-config.json');
  let raw, pcfg; try { raw = readFileSync(file, 'utf8'); pcfg = JSON.parse(raw); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const v = String(process.argv[process.argv.indexOf('--intent-autofix') + 1] ?? '').toLowerCase();
  if (!['on', 'off'].includes(v)) { console.log('Say on or off: rms-design-system-engine --intent-autofix on'); process.exit(2); }
  if (!pcfg.intentLayer && !pcfg.stores?.intentLayer) { console.log('❌ ds-config.json names no intent layer: rms-design-system-engine --init --documentation=<its GitLab link> first.'); process.exit(2); }
  const il = typeof pcfg.intentLayer === 'string' ? { gitlab: pcfg.intentLayer } : { ...pcfg.intentLayer };
  if (v === 'on') il.autoFix = 'commit'; else delete il.autoFix;
  pcfg.intentLayer = Object.keys(il).length === 1 && il.gitlab ? il.gitlab : il;
  const indent = /\n(\t+)"/.exec(raw)?.[1]?.slice(0, 1) ?? ' '.repeat((/\n( +)"/.exec(raw)?.[1] ?? '  ').length);
  writeFileSync(file, JSON.stringify(pcfg, null, indent) + '\n');
  console.log(v === 'on'
    ? '✅ Each run of the audit and of the control center now fixes what the engine can in the intent layer and commits it straight on its branch (GITLAB_WRITE_TOKEN), drafts marked **Draft:** for the team to review; the run says what it did.'
    : '✅ The intent layer is fixed only when asked (--intent-changes).');
  console.log('NEXT: none');
  process.exit(0);
}

// ── --pages-to-write [N]: the components no intent page documents, most used first (pages-to-write.mjs) ──
// Each with where the products use it (the usage map as the last audit wrote it); the ones documented in another page
// listed apart; the first ones the products use marked, as the next run that writes the layer starts them
// (intentLayer.startPages, 10 unless set). N: how many to show (30 unless given). Reads only; changes nothing.
if (process.argv.includes('--pages-to-write')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const ptw = await import('./pages-to-write.mjs');
  const got = await ptw.pagesToWriteOf(ROOT, pcfg);
  if (!got) { console.log('❌ No intent layer read yet: ds-config.json → intentLayer, then run the audit.'); process.exit(2); }
  const at = process.argv.indexOf('--pages-to-write'), most = Number(process.argv[at + 1]);
  console.log(ptw.pagesToWriteLines(got.ranked, got.skipped, { limit: got.limit, ...(Number.isInteger(most) && most > 0 ? { most } : {}) }).join('\n'));
  console.log(`NEXT: ${got.ranked.length ? 'none; the next run that writes the layer (--intent-changes, or each run with intentLayer.autoFix) starts the ones marked' : 'none'}`);
  process.exit(0);
}

// ── --intent-changes: the changes the Intent layer review asks for, made in the layer's own files ──
// The lines written on every page alike taken out, each sentence the system contradicts written again with only what it
// has (as a draft), and what a component page lacks drafted (intent-changes.mjs). Written to
// .design-system-engine-out/intent-changes/ to read first; with --merge-request, sent to the layer as one merge request
// for the team to review: its branch is never written to directly. --no-drafts: only the mechanical changes.
if (process.argv.includes('--intent-changes')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const il = await import('./intent-layer.mjs');
  
  const ch = await import('./intent-changes.mjs');
  if (!process.argv.includes('--offline')) { try { for (const r of await il.syncSources(ROOT, pcfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = il.readIntentLayer(ROOT, pcfg);
  if (!snap?._source?.sha) { console.log('❌ No intent layer read yet: ds-config.json → intentLayer, then run again.'); process.exit(2); }
  // The drafts: from answers already written (--drafts-from <file>), else by the claude command; when neither can, the
  // requests are written for whoever runs this to answer, and the mechanical changes are made (intent-changes.mjs).
  const from = process.argv.indexOf('--drafts-from'), at = process.argv.indexOf('--model');
  let answers = null;
  if (from > 0) { try { answers = JSON.parse(readFileSync(resolve(process.argv[from + 1]), 'utf8')); } catch (e) { console.log(`❌ ${process.argv[from + 1]}: ${e.message}`); process.exit(2); } }
  // Sending what was read before (--commit, --merge-request): the drafts that run made, never new ones, while the layer is
  // still at the commit they were made on.
  if (!answers && (process.argv.includes('--commit') || process.argv.includes('--merge-request'))) {
    try { const k = JSON.parse(readFileSync(resolve(ROOT, OUT_DIR, 'intent-changes', 'answers.json'), 'utf8')); if (k.sha === snap._source.sha && k.answers) { answers = k.answers; console.log('   The drafts from the last --intent-changes, as they were read.'); } } catch { /* none kept */ }
  }
  const prep = await ch.prepareLayerFix(ROOT, pcfg, { drafts: !process.argv.includes('--no-drafts'), answers, model: at > 0 ? process.argv[at + 1] : undefined });
  if (prep.error) { console.log(`❌ ${prep.error}`); process.exit(2); }
  const { access, result, summary, note } = prep;
  if (!summary) { console.log(`✅ Nothing in the intent layer the engine can fix.${note ? `\n   ${note}` : ''}`); console.log('NEXT: none'); process.exit(0); }
  const dir = ch.writeLocal(ROOT, result.files, summary);
  if (Object.keys(prep.answers ?? {}).length) writeFileSync(join(dir, 'answers.json'), JSON.stringify({ sha: snap._source.sha, answers: prep.answers }, null, 1) + '\n');
  console.log(`📝 ${summary.split('\n')[0]}\n   ${result.files.size} file${result.files.size === 1 ? '' : 's'} → ${slashed(relative(ROOT, dir))} (CHANGES.md says each change)${note ? `\n   ${note}` : ''}${result.held.length ? `\n   ${result.held.length} page${result.held.length === 1 ? '' : 's'} not changed: ${result.held.map((h) => h.name).join(', ')} (CHANGES.md says why)` : ''}${result.missed?.length ? `\n   ${result.missed.length} line${result.missed.length === 1 ? '' : 's'} not found in ${result.missed.length === 1 ? 'its page' : 'their pages'}, so not changed: ${[...new Set(result.missed.map((m) => m.name))].join(', ')} (CHANGES.md lists each)` : ''}`);
  if (!result.files.size) { console.log(`NEXT: ${result.missed?.length ? 'tell the person the lines above could not be found in their pages, so nothing was changed for them; a person changes them by hand' : 'none'}`); process.exit(0); }
  // --commit: one commit straight on the layer's branch (only while it is still where it was read); --merge-request: one
  // merge request for the team. Neither unless the person asks.
  if (process.argv.includes('--commit')) {
    { const may = await ch.mayWrite(ROOT, pcfg, 'commit'); if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the changes are in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person what the line above says; change nothing.'); process.exit(1); } }
    const done = await ch.commitToBranch(access, { files: result.files, created: result.created, sha: snap._source.sha, target: snap._source.ref, message: 'Intent layer review: ' + summary.split('\n')[0] + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>' });
    if (done.error) { console.log(`❌ ${done.error}`); process.exit(1); }
    console.log(`✅ ${done.said ?? `Committed on ${snap._source.ref}: ${done.url ?? done.sha}`}`);
    await followLayer(pcfg);
    console.log('NEXT: tell the person what the lines above say: the fixes are in the layer and on the published control center, whose Documentation page lists each draft under Review until its marker is removed.');
    process.exit(0);
  }
  if (!process.argv.includes('--merge-request')) { console.log('NEXT: read the changes; to send them to the layer: rms-design-system-engine --intent-changes --commit (straight on its branch) or --merge-request (for the team to review), only when the person asks'); process.exit(0); }
  { const may = await ch.mayWrite(ROOT, pcfg, 'merge-request'); if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the changes are in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person what the line above says; change nothing.'); process.exit(1); } }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const mr = await ch.openMergeRequest(access, { files: result.files, created: result.created, sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/intent-review-${stamp}`,
    title: 'Intent layer review: lines written on every page, sentences the system contradicts, drafts to review',
    description: summary + '\n\nMade by rms-design-system-engine from its review of the intent layer. Nothing marked **Draft:** reaches an agent until a person removes the marker.',
    message: 'Intent layer review: repeated lines taken out, contradicted sentences written again as drafts\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>' });
  if (mr.error) { console.log(`❌ ${mr.error}`); process.exit(1); }
  console.log(mr.said ? `🔀 ${mr.said}` : `🔀 Merge request: ${mr.url}  (branch ${mr.branch})`);
  console.log('NEXT: the team reviews and merges it; then the Documentation page lists each draft under Review until its marker is removed.');
  process.exit(0);
}

// ── --review-drafts [decisions.json | --approve|--change|--drop <page> <line> [<to>]]: a person's review of the drafts ──
// With no file, lists every draft (its page, its section, its text). With a file of decisions ({ page, line, do:
// approve | change | drop, to }), makes them in the layer's own files: an approved line loses its **Draft:** marker,
// a changed one takes its new text (checked against the system first), a dropped one is deleted. Written to
// .design-system-engine-out/intent-changes/ to read first; --commit or --merge-request sends them, only when asked.
if (process.argv.includes('--review-drafts')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const il = await import('./intent-layer.mjs');
  const truth = await import('./intent-truth.mjs');
  const ch = await import('./intent-changes.mjs');
  if (!process.argv.includes('--offline')) { try { for (const r of await il.syncSources(ROOT, pcfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = il.readIntentLayer(ROOT, pcfg);
  if (!snap?._source?.sha) { console.log('❌ No intent layer read yet: ds-config.json → intentLayer, then run again.'); process.exit(2); }
  const withDrafts = [ch.systemPage(snap), ...snap.entities.filter((e) => (e.drafts ?? []).length)].filter(Boolean);
  // The decisions in a file, or written out on the command line as a decision copied from the control center gives them,
  // one for each draft the person decided on its own ('[{ "page", "line", "do" }]').
  const at = process.argv.indexOf('--review-drafts'), arg = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const written = arg && /^\s*\[/.test(arg) ? arg : null, given = arg && !written ? resolve(arg) : null;
  // One decision on the command line, as each page's drafts in the control center give it: --approve|--drop <page> [<line>]
  // (every draft on the page without one), --change <page> <line> <new text>.
  const one = ['approve', 'change', 'drop'].map((d) => [d, process.argv.indexOf(`--${d}`)]).find(([, i]) => i > 0);
  // --task "<its title>" keeps it to the drafts that task wrote, and --expect <n> to the number the person saw (as a
  // decision copied from the control center gives them both).
  const positional = (i) => (process.argv[i] && !process.argv[i].startsWith('--') ? process.argv[i] : undefined);
  const inline = one ? [{ do: one[0], page: positional(one[1] + 1), line: positional(one[1] + 2), ...(one[0] === 'change' ? { to: positional(one[1] + 3) } : {}), ...(_argValue('--task') ? { task: _argValue('--task') } : {}), ...(_argValue('--expect') ? { expect: Number(_argValue('--expect')) } : {}) }] : null;
  // Without a line, an approval or a drop is for every draft on the page; a change always names its line.
  if (inline && (!inline[0].page || (one[0] === 'change' && (!inline[0].line || !inline[0].to)))) { console.log(`❌ --${one[0]} takes the page${one[0] === 'change' ? ', the draft\'s words and the new words' : ', and the draft\'s words for one draft only'} (rms-design-system-engine --review-drafts lists them).`); process.exit(2); }
  if (inline && !inline[0].line) delete inline[0].line;
  if (!given && !inline && !written) {
    if (!withDrafts.length) { console.log('✅ No drafts to review in the intent layer.'); console.log('NEXT: none'); process.exit(0); }
    console.log(`📝 ${withDrafts.reduce((t, e) => t + e.drafts.length, 0)} drafts to review on ${withDrafts.length} page${withDrafts.length === 1 ? '' : 's'}:`);
    // A draft that names a property only Figma has, as though the code took it, is offered a rewrite (draft-sources.mjs).
    let offer = () => null;
    try {
      const facts = truth.systemFacts(ROOT, pcfg, { record: false }), ds = await import('./draft-sources.mjs');
      const forE = il.pageOwners(il.matchComponents([...new Set([...il.systemNames(ROOT, pcfg), ...Object.keys(facts.components)])], snap.entities, il.codeFilesOf(ROOT, pcfg)));
      offer = (e, d) => { const n = forE.get(e); if (!n || !ds.figmaOnlyNamed(d.text, facts, n).length) return null; const r = ds.rewriteOf(d.text, facts, n); return r !== d.text ? r : null; };
    } catch { /* listed without rewrites */ }
    for (const e of withDrafts) { console.log(`\n${e.name} (${e.file})`); for (const d of e.drafts) { console.log(`  · ${d.where}: "${d.text}"${d.task ? ` (from the task "${d.task}"${d.at ? `, ${d.at}` : ''})` : ''}`); const r = offer(e, d); if (r) console.log(`    It names a property of the Figma component as a prop. Proposed instead: "${r}"`); } }
    console.log('\nNEXT: ask the person what to do with each (approve, change or drop); write their decisions as [{ "page", "line", "do", "to" }] in a file and run --review-drafts <file>; never decide for them.');
    process.exit(0);
  }
  let decisions = inline; if (!decisions) try { const j = JSON.parse(written ?? readFileSync(given, 'utf8')); decisions = Array.isArray(j) ? j : j.decisions ?? []; } catch (e) { console.log(`❌ ${given ? slashed(relative(ROOT, given)) || given : "the decisions given"}: ${e.message}`); process.exit(2); }
  const facts = truth.systemFacts(ROOT, pcfg, { record: false });
  const names = [...new Set([...il.systemNames(ROOT, pcfg), ...Object.keys(facts.components)])];
  const forEntity = il.pageOwners(il.matchComponents(names, snap.entities, il.codeFilesOf(ROOT, pcfg)));
  // A changed line is held to the system as a drafted one is: nothing named that the system does not have.
  const check = (e, text) => { const f = truth.checkPage({ ...e, purpose: [], whenToUse: [text], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [] }, facts, { component: forEntity.get(e) ?? null, strict: true }).find((x) => x.kind === 'name' || x.kind === 'claim'); if (f) return `${f.says}: ${f.truth}`; const fo = forEntity.get(e) ? figmaOnlyNamed(text, facts, forEntity.get(e)) : []; return fo.length ? `${fo.map((p) => `\`${p}\``).join(', ')}: a property of the Figma component, not a prop the code takes; say what the code does, or name it as Figma's` : null; };
  const { figmaOnlyNamed } = await import('./draft-sources.mjs');
  const access = ch.layerAccess(ROOT, pcfg);
  if (access.error) { console.log(`❌ ${access.error}`); process.exit(2); }
  let files; try { files = await ch.layerFiles(access, snap._source.sha); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); }
  const result = ch.reviewPlan(snap, decisions, files, { check, by: (await import('./decided-by.mjs')).decidedBy(ROOT) });
  const summary = ch.describeReview(result);
  const dir = ch.writeLocal(ROOT, result.files, summary);
  console.log(`📝 ${summary.split('\n')[0]}\n   ${result.files.size} file${result.files.size === 1 ? '' : 's'} → ${slashed(relative(ROOT, dir))} (CHANGES.md says each one)${result.problems.length ? `\n   Not done: ${result.problems.join('; ')}` : ''}`);
  if (!result.files.size) { console.log('NEXT: none'); process.exit(result.problems.length ? 1 : 0); }
  // The decision as the person gave it (--said, the words copied from the control center), kept in the commit with who gave it.
  const said = _argValue('--said'), by = (await import('./decided-by.mjs')).decidedBy(ROOT);
  const message = 'Intent layer: drafts reviewed (' + summary.split('\n')[0].replace(/^Drafts reviewed on /, '').replace(/\.$/, '') + ')' + (said ? `\n\nDecided${by ? ` by ${by}` : ''}: ${said}` : '') + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>';
  if (process.argv.includes('--commit')) {
    { const may = await ch.mayWrite(ROOT, pcfg, 'commit'); if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the changes are in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person what the line above says; change nothing.'); process.exit(1); } }
    const done = await ch.commitToBranch(access, { files: result.files, created: result.created, sha: snap._source.sha, target: snap._source.ref, message });
    if (done.error) { console.log(`❌ ${done.error}`); process.exit(1); }
    console.log(`✅ ${done.said ?? `Committed on ${snap._source.ref}: ${done.url ?? done.sha}`}`);
    await followLayer(pcfg, decisions.map((d) => d.page));
    console.log('NEXT: tell the person what the lines above say: the approved lines are in the layer, the control center built again and published where the team opens it; agents get them on the next run.');
    process.exit(0);
  }
  if (process.argv.includes('--merge-request')) {
    { const may = await ch.mayWrite(ROOT, pcfg, 'merge-request'); if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the changes are in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person what the line above says; change nothing.'); process.exit(1); } }
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const mr = await ch.openMergeRequest(access, { files: result.files, created: result.created, sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/drafts-reviewed-${stamp}`, title: 'Intent layer: drafts reviewed', description: summary, message });
    if (mr.error) { console.log(`❌ ${mr.error}`); process.exit(1); }
    console.log(mr.said ? `🔀 ${mr.said}` : `🔀 Merge request: ${mr.url}  (branch ${mr.branch})`);
    process.exit(0);
  }
  console.log(`NEXT: read the changes; to send them: the same command with --commit (straight on the layer's branch) or --merge-request${inline || written ? '' : ' (rms-design-system-engine --review-drafts <file> --commit)'}, only when the person asks`);
  process.exit(0);
}

// ── --decision <about> "<what was decided>" [--ruled-out "<option>"]… [--why "<reason>"]: a decision, in the intent layer ──
// Written on the page it is about (a component's, a pattern's, a template's, a foundation's) under its Decisions
// heading, as one line a person reads (decisions.mjs). Written to .design-system-engine-out/intent-changes/ to read
// first; --commit or --merge-request sends it, only when the person asks. --decisions lists every decision recorded.
// A part's answer (component-parts.mjs): --part <part> <root> says it is placed only inside that root, written on the
// root's page (### the part under Parts, and the decision); --part <part> none keeps it a component of its own, a
// decision on its page. Written to .design-system-engine-out/intent-changes/ to read first; --commit or
// --merge-request sends it, only when the person asks.
if (process.argv.includes('--part')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--part'), part = process.argv[at + 1], to = process.argv[at + 2];
  if (!part || part.startsWith('--') || !to || to.startsWith('--')) { console.log('❌ --part takes the part and its root (or none): rms-design-system-engine --part <part> <root|none>'); process.exit(2); }
  const il = await import('./intent-layer.mjs'), ch = await import('./intent-changes.mjs');
  if (!process.argv.includes('--offline')) { try { for (const r of await il.syncSources(ROOT, pcfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = il.readIntentLayer(ROOT, pcfg);
  if (!snap?._source?.sha) { console.log('❌ No intent layer read yet. A part is written in it: ds-config.json → intentLayer, then run again.'); process.exit(2); }
  const { readParts } = await import('./component-parts.mjs'), { OUT_DIR } = await import('./names.mjs');
  const asked = (readParts(ROOT, OUT_DIR, { readFileSync, join })?.questions ?? []).find((q) => q.part === part);
  const root = /^(none|no|own)$/i.test(to) ? null : to;
  const access = ch.layerAccess(ROOT, pcfg);
  if (access.error) { console.log(`❌ ${access.error}`); process.exit(2); }
  let files; try { files = await ch.layerFiles(access, snap._source.sha); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); }
  const plan = ch.partPlan(snap, part, root, files, { codes: Object.values(il.codeFilesOf(ROOT, pcfg)), askedRoot: asked?.roots?.[0] ?? null });
  if (plan.error) { console.log(`❌ ${plan.error}.`); process.exit(2); }
  const said = root ? `${part} is a part of ${root}` : `${part} is a component of its own`;
  const dir = ch.writeLocal(ROOT, plan.files, `${said}, on ${plan.page}, in ${plan.file}.\n`);
  console.log(`🧩 ${said}: on ${plan.page} (${plan.file}) → ${slashed(relative(ROOT, dir))} (CHANGES.md says it)`);
  const message = `Intent layer: ${said}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  for (const how of ['commit', 'merge-request']) {
    if (!process.argv.includes('--' + how)) continue;
    const may = await ch.mayWrite(ROOT, pcfg, how);
    if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the change is in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person who may send it'); process.exit(0); }
    const done = how === 'commit'
      ? await ch.commitToBranch(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, message })
      : await ch.openMergeRequest(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/part-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`, title: `Intent layer: ${said}`, description: `${said}, on ${plan.page}, in ${plan.file}.`, message });
    if (done.error) { console.log(`❌ ${done.error}`); process.exit(1); }
    console.log(done.said ? `${how === 'commit' ? '✅' : '🔀'} ${done.said}` : how === 'commit' ? `✅ Committed on ${snap._source.ref}: ${done.url ?? done.sha}` : `🔀 Merge request: ${done.url}  (branch ${done.branch})`);
    if (how === 'commit') await followLayer(pcfg, [part, to !== 'none' ? to : null]);
    console.log(how === 'commit' ? 'NEXT: tell the person what the lines above say: the change is in the layer and on the published control center; agents get it on the next run.' : 'NEXT: once the merge request is merged, the control center follows (its job builds when the layer changes); agents get it on the run after.');
    process.exit(0);
  }
  console.log('NEXT: read the change; to send it: the same command with --commit (straight on the layer\'s branch) or --merge-request, only when the person asks');
  process.exit(0);
}
// ── --draft <page> "<section>" "<line>" ["<line>"…] --task "<title>": lines drafted on a page for the team to review ──
// Each under the section it answers, marked **Draft (<task>, <day>):** so no agent gets it until a person approves it,
// and the control center's decision for it names the task. The page: a component's, a pattern's, a template's, a
// foundation's, or the System page. Written locally to read first; --commit or --merge-request sends it, only when asked.
if (process.argv.includes('--draft')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const il = await import('./intent-layer.mjs'), ch = await import('./intent-changes.mjs');
  if (!process.argv.includes('--offline')) { try { for (const r of await il.syncSources(ROOT, pcfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = il.readIntentLayer(ROOT, pcfg);
  if (!snap?._source?.sha) { console.log('❌ No intent layer read yet. Drafts are written in it: ds-config.json → intentLayer, then run again.'); process.exit(2); }
  const at = process.argv.indexOf('--draft'), words = [];
  for (let i = at + 1; i < process.argv.length && !process.argv[i].startsWith('--'); i++) words.push(process.argv[i]);
  const [subject, section, ...lines] = words, task = _argValue('--task');
  if (!subject || !section || !lines.length) { console.log('❌ --draft takes the page, the section and each line: rms-design-system-engine --draft "<page>" "<section>" "<line>" ["<line>"…] --task "<the request\'s title>"'); process.exit(2); }
  const access = ch.layerAccess(ROOT, pcfg);
  if (access.error) { console.log(`❌ ${access.error}`); process.exit(2); }
  let files; try { files = await ch.layerFiles(access, snap._source.sha); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); }
  const plan = ch.draftLinesPlan(snap, subject, section, lines, files, { task, codes: Object.values(il.codeFilesOf(ROOT, pcfg)) });
  if (plan.error) { console.log(`❌ ${plan.error}.`); process.exit(2); }
  const summary = `${plan.lines.length} draft${plan.lines.length === 1 ? '' : 's'} on ${plan.page}, under ${section}, in ${plan.file}.\n\n${plan.lines.map((l) => `- ${l}`).join('\n')}\n`;
  const dir = ch.writeLocal(ROOT, plan.files, summary);
  console.log(`📝 ${summary.split('\n')[0]}\n   → ${slashed(relative(ROOT, dir))} (CHANGES.md says it)\n   No agent gets them until the team approves them.`);
  const message = `Intent layer: ${plan.lines.length} draft${plan.lines.length === 1 ? '' : 's'} on ${plan.page}${task ? ` (${task})` : ''}\n\n${plan.lines.map((l) => `- ${l}`).join('\n')}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  for (const how of ['commit', 'merge-request']) {
    if (!process.argv.includes('--' + how)) continue;
    const may = await ch.mayWrite(ROOT, pcfg, how);
    if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the change is in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person where the change is.'); process.exit(0); }
    const done = how === 'commit'
      ? await ch.commitToBranch(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, message })
      : await ch.openMergeRequest(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/drafts-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`, title: `Intent layer: drafts on ${plan.page}`, description: summary, message });
    if (done.error) { console.log(`❌ ${done.error}`); process.exit(1); }
    console.log(done.said ? `${how === 'commit' ? '✅' : '🔀'} ${done.said}` : how === 'commit' ? `✅ Committed on ${snap._source.ref}: ${done.url ?? done.sha}` : `🔀 Merge request: ${done.url}  (branch ${done.branch})`);
    if (how === 'commit') await followLayer(pcfg, [subject]);
    console.log(how === 'commit' ? 'NEXT: tell the person what the lines above say: the drafts are on the published control center, in the page\'s Documentation, with one decision for them to copy into Claude Code.' : 'NEXT: once the merge request is merged, the control center follows (its job builds when the layer changes) and shows the drafts with one decision for them.');
    process.exit(0);
  }
  console.log('NEXT: show the person the drafts; to send them: the same command with --commit (straight on the layer\'s branch) or --merge-request, only when the person asks');
  process.exit(0);
}
if (process.argv.includes('--decision') || process.argv.includes('--decisions')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const il = await import('./intent-layer.mjs'), ch = await import('./intent-changes.mjs'), dl = await import('./decisions.mjs');
  if (!process.argv.includes('--offline')) { try { for (const r of await il.syncSources(ROOT, pcfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = il.readIntentLayer(ROOT, pcfg);
  if (process.argv.includes('--decisions')) {
    const log = dl.gatherDecisions(ROOT).all;
    if (!log.length) { console.log('No decision recorded yet. Record one: rms-design-system-engine --decision <what it is about> "<what was decided>" --ruled-out "<option>" --why "<reason>"'); console.log('NEXT: none'); process.exit(0); }
    console.log(`🧭 ${log.length} decision${log.length === 1 ? '' : 's'}, newest first:`);
    for (const d of log) console.log(`  ${String(d.at ?? '').slice(0, 10).padEnd(10)}  ${d.page ?? d.component ?? 'The system'}: ${dl.decisionLine({ ...d, by: null, at: null })} (${dl.KINDS[d.kind].said}${d.by ? `, ${d.by}` : ''})`);
    // What the system no longer follows: an option ruled out that is back, a decision about a component that is gone.
    // A choice not followed, a reason that stopped being true and two that contradict are said the same way.
    let checked = { found: [] };
    try { const dk = await import('./decision-check.mjs'); checked = dk.checkDecisions(ROOT, pcfg); const lines = dk.decisionCheckLines(checked); if (lines.length) console.log(''); for (const l of lines) console.log(l.text); } catch { /* the system's facts are not readable yet */ }
    if (checked.found.length) {
      console.log('NEXT: tell the person which decisions no longer hold as they were made, each with its decision, and ask what to do with each: make the change, decide again, or keep it as it is (--keep --match <its id, D-…> --reason "<why>"). Never settle one yourself.');
      process.exit(0);
    }
    console.log('NEXT: none'); process.exit(0);
  }
  // Listing the decisions needs no layer, since they are kept in several places. Writing one does.
  if (!snap?._source?.sha) { console.log('❌ No intent layer read yet. Decisions are written in it: ds-config.json → intentLayer, then run again.'); process.exit(2); }
  const at = process.argv.indexOf('--decision'), subject = process.argv[at + 1], decided = process.argv[at + 2];
  const vals = (flag) => process.argv.flatMap((x, i) => (x === flag && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? [process.argv[i + 1]] : []));
  if (!subject || subject.startsWith('--') || !decided || decided.startsWith('--')) { console.log('❌ --decision takes what it is about and what was decided: rms-design-system-engine --decision <what it is about> "<what was decided>" --ruled-out "<option>" --why "<reason>"'); process.exit(2); }
  const { decidedBy } = await import('./decided-by.mjs');
  const line = dl.decisionLine({ what: decided, ruledOut: vals('--ruled-out'), why: vals('--why')[0] ?? null, by: decidedBy(ROOT), at: new Date().toISOString().slice(0, 10), said: _argValue('--said') });
  const access = ch.layerAccess(ROOT, pcfg);
  if (access.error) { console.log(`❌ ${access.error}`); process.exit(2); }
  let files; try { files = await ch.layerFiles(access, snap._source.sha); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); }
  const plan = ch.decisionPlan(snap, subject, line, files, { codes: Object.values(il.codeFilesOf(ROOT, pcfg)) });
  if (plan.error) { console.log(`❌ ${plan.error}.`); process.exit(2); }
  const summary = `A decision on ${plan.page}, in ${plan.file}.\n\n- ${line}\n`;
  const dir = ch.writeLocal(ROOT, plan.files, summary);
  console.log(`🧭 ${line}\n   on ${plan.page} (${plan.file}) → ${slashed(relative(ROOT, dir))} (CHANGES.md says it)`);
  { const n = (await import('./decided-by.mjs')).byNote(decidedBy(ROOT)); if (n) console.log(n); }
  const message = `Intent layer: a decision on ${plan.page}\n\n${line}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  for (const how of ['commit', 'merge-request']) {
    if (!process.argv.includes('--' + how)) continue;
    const may = await ch.mayWrite(ROOT, pcfg, how);
    if (!may.ok) { console.log(`ℹ️  Not sent: ${may.why}.${may.mergeRequest ? ' It can go as a merge request: --merge-request.' : ' Whoever may write the layer sends it; the change is in .design-system-engine-out/intent-changes/.'}`); console.log('NEXT: tell the person where the change is.'); process.exit(0); }
    const done = how === 'commit'
      ? await ch.commitToBranch(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, message })
      : await ch.openMergeRequest(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/decision-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`, title: `Intent layer: a decision on ${plan.page}`, description: summary, message });
    if (done.error) { console.log(`❌ ${done.error}`); process.exit(1); }
    console.log(done.said ? `${how === 'commit' ? '✅' : '🔀'} ${done.said}` : how === 'commit' ? `✅ Committed on ${snap._source.ref}: ${done.url ?? done.sha}` : `🔀 Merge request: ${done.url}  (branch ${done.branch})`);
    if (how === 'commit') await followLayer(pcfg, [plan.page]);
    console.log(how === 'commit' ? 'NEXT: tell the person what the lines above say: the decision is in the layer and in the published control center\'s History; agents get it on the next run.' : 'NEXT: once the merge request is merged, the control center follows (its job builds when the layer changes) and shows it in History; agents get it on the run after.');
    process.exit(0);
  }
  console.log('NEXT: read the change; to send it: the same command with --commit (straight on the layer\'s branch) or --merge-request, only when the person asks');
  process.exit(0);
}

// ── --wordpress [<theme folder>]: the contracts' WordPress view, made now (wordpress-theme.mjs) ──
// The contracts made again, and with them contracts/wordpress: theme.json with the tokens as presets and the components
// as styles, a style variation per other mode and look; with the theme's folder (given, or wordpress.theme), a patch
// that brings the theme's own files in line. The theme is changed only with --apply, which the person asks for in that
// request: what the patch says is written into the theme, the patch kept. Exit 1 when nothing could be made.
if (process.argv.includes('--wordpress')) {
  let wcfg = {};
  try { wcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--wordpress'), given = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const apply = process.argv.includes('--apply');
  const wp = await import('./wordpress-theme.mjs');
  if (apply && !wp.themeFolder(ROOT, wcfg, given)) { console.log('⚠️  --apply needs the theme\'s folder: the command was given none, and wordpress.theme is not set. Nothing was made.'); console.log('NEXT: ask the person for the theme\'s folder (or its theme.json), in quotes when it has a space.'); process.exit(1); }
  // With the contracts, so the components are in it; with no Figma snapshot to make them from, the view says what it needs.
  let r;
  try { r = (await (await import('./contract-gen.mjs')).generateContracts(ROOT, wcfg, { wordpressTheme: given, wordpressApply: apply })).wordpress; } catch { r = null; }
  if (!r || r.error) r = await wp.writeWordpress(ROOT, wcfg, { theme: given, apply });
  for (const l of wp.wordpressLines(r)) console.log(l);
  if (r.error) { console.log(/is not there/.test(r.error) ? 'NEXT: tell the person the folder was not found, and ask for it again, in quotes when it has a space.' : 'NEXT: tell the person what the line above says.'); process.exit(1); }
  console.log(r.applied ? 'NEXT: tell the person which files of the theme were written, and that the patch undoes it (git apply -R in the theme\'s folder).'
    : r.patch ? `NEXT: give the person the patch and the folder to apply it in and, unless they already chose the patch only, ask whether the theme should be changed itself; on a yes, the same command with --apply.` : r.folder ? 'NEXT: none' : `NEXT: to compare it with a theme, the same command with the theme's folder (or wordpress.theme in ds-config.json).`);
  process.exit(0);
}

// ── --outputs: the contracts and the design intent made again from the intent layer as it is now, without the gates ──
// For a round where only the intent layer moved: the documentation sources read again (the layer fixed on its
// own where intentLayer.autoFix says so), then the design intent and the contracts, as the audit makes them, from the
// snapshots and the code already here. Exit 1 when one could not be made.
if (process.argv.includes('--outputs')) {
  let ocfg = {};
  try { ocfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  let failed = 0, docSources = 0;
  try {
    const il = await import('./intent-layer.mjs');
    docSources = il.configuredSources(ocfg).length;
    for (const { line } of await il.syncSources(ROOT, ocfg, { offline: STORE_OFFLINE })) if (line) console.log(line);
    const fixed = await (await import('./intent-changes.mjs')).autoFix(ROOT, ocfg, { offline: STORE_OFFLINE });
    if (fixed) console.log(fixed);
  } catch (e) { console.log(`⚠️  Documentation sources: not read (${e.message})`); }
  const figmaData = [ocfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', ocfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', ocfg.paths?.compPropsSnapshot].filter(Boolean);
  const noFigma = ocfg.figmaFileKey === '' && !ocfg.figmaSourceKey && !figmaData.some((f) => existsSync(join(ROOT, f)));
  const themeCss0 = Array.isArray(ocfg.paths?.themeCSS) ? ocfg.paths.themeCSS[0] : ocfg.paths?.themeCSS;
  const intentOut = ocfg.docs?.out ? join(ROOT, ocfg.docs.out) : join(themeCss0 ? dirname(join(ROOT, themeCss0)) : ROOT, 'design-intent.json');
  const docsAdopted = ocfg.docs?.auto === true || !!ocfg.docs?.out || docSources > 0 || existsSync(intentOut);
  if (ocfg.docs?.auto !== false && docsAdopted && (existsSync(join(ROOT, ocfg.paths?.snapshotStructure || 'figma-structure.snapshot.json')) || noFigma)) {
    try { const r = await (await import('./intent-gen.mjs')).generateIntent(ROOT, ocfg, {}); console.log(`📓 Design intent → ${slashed(relative(ROOT, r.out))}  (${r.components} components${r.intentLayerPages ? ` · ${r.withIntentLayer}/${r.components} w/ an intent-layer page` : ''})`); }
    catch (e) { failed++; console.log(`❌ Design intent not made: ${e.message}`); }
  } else console.log('ℹ️  No design intent in this project (the audit makes one once it is adopted): nothing to make.');
  if (ocfg.contracts?.auto !== false && ((ocfg.paths?.snapshotVars && existsSync(join(ROOT, ocfg.paths.snapshotVars))) || noFigma)) {
    try { const r = await (await import('./contract-gen.mjs')).generateContracts(ROOT, ocfg, {});
      // The same tokens where a team's own pipeline reads them, when it asked for them (token-exports.mjs).
      if (r.otherPipelines?.length) { const te = await import('./token-exports.mjs');
        for (const l of te.exportLines({ ...Object.fromEntries(r.otherPipelines), count: r.tokenCount ?? 0, modes: r.tokensWithOtherModes ?? 0 })) console.log(l); }
      // And the WordPress view, with the patch for the theme when the project names it (wordpress.theme).
      for (const l of (await import('./wordpress-theme.mjs')).auditLines(r.wordpress, ocfg)) console.log(l);
      console.log(r.kept ? `📐 ${r.kept}` : `📐 Contracts → ${slashed(relative(ROOT, r.outDir))}  (${r.components.length} component${r.components.length === 1 ? '' : 's'}${r.invalid.length ? ` · ⚠️ ${r.invalid.length} schema issue(s)` : ''})`); }
    catch (e) { failed++; console.log(`❌ Contracts not made: ${e.message}`); }
  } else console.log(`ℹ️  No contracts to write. ${ocfg.contracts?.auto === false ? 'ds-config.json turns them off (contracts.auto: false).' : (await import('./contract-gen.mjs')).whyNoContracts(ROOT, ocfg) ?? 'ds-config.json names no snapshot of the Figma variables (paths.snapshotVars).'}`);
  console.log(failed ? 'NEXT: tell the person what could not be made (the lines above).' : 'NEXT: rms-design-system-engine --control-center (the page, with them)');
  process.exit(failed ? 1 : 0);
}

// ── --contracts-out <dir>: the component contracts, published for a shared repository (an intent layer) ──
// Only what belongs in a shared repository: one contract per code file, the schema, and a README. No token values,
// no catalog, no copy of the intent layer's own text. Contracts the code no longer has are removed. Nothing is pushed.
if (process.argv.includes('--contracts-out')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--contracts-out');
  let dir = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  // With no folder, the contracts store (ds-config.json → stores.contracts): a folder is written in place; a GitLab
  // project gets them as one commit (or a merge request), when GitLab lets this person write it.
  const st = await import('./stores.mjs');
  const cstore = st.storesOf(pcfg).contracts.write;
  const toStore = !dir && cstore;
  if (toStore) dir = cstore.folder ? resolve(ROOT, cstore.folder, cstore.path || '') : join(ROOT, OUT_DIR, 'contracts-out');
  if (!dir) { console.log('Give the folder: rms-design-system-engine --contracts-out <dir>  (for example <intent layer clone>/specs/contracts), or name the contracts store (--store contracts.write=<link or folder>)'); process.exit(2); }
  const { contractsOrSay } = await import('./contract-gen.mjs');
  const r = await contractsOrSay(ROOT, pcfg, { publishTo: dir, force: true });
  if (toStore && !cstore.folder && !r.invalid.length) { const sent = await st.pushStore(ROOT, pcfg, 'contracts', st.folderFiles(dir, 'contracts'), `Contracts published with rms-design-system-engine (${r.components.length})`, { offline: STORE_OFFLINE }); console.log(sent.line); }
  console.log(`📐 Contracts published → ${r.outDir}  (${r.components.length} contract${r.components.length === 1 ? '' : 's'}${r.removed?.length ? ` · ${r.removed.length} removed` : ''}${r.skipped?.length ? ` · ${r.skipped.length} not written, listed in README.md` : ''})`);
  if (r.specsOut) console.log(`   ℹ️  The same contracts in the ${(await import('./contract-spec.mjs')).SPEC_FORMAT} format → specs/`);
  // A spec already on disk that no longer matches its component: a developer building from it writes code the system
  // will not take (spec-check.mjs). The run that says so has just rewritten them, so it is said once and is then true.
  if (r.specsBehind?.length) { const { specDriftLines } = await import('./spec-check.mjs'); for (const l of specDriftLines(r.specsBehind)) console.log(l); }
  for (const i of r.invalid.slice(0, 20)) console.log(`   ❌ ${i.name}: ${i.errs.slice(0, 3).join('; ')}`);
  // A breaking change is a release the products move to by a day (releases.mjs): recorded with the system's version.
  try {
    const rel = await import('./releases.mjs');
    const changes = rel.changesOf(r.breaking ?? []), version = rel.systemVersion(ROOT, pcfg);
    const entry = !r.invalid.length && changes.length && version ? rel.recordRelease(ROOT, { version, changes, days: pcfg.migrationDays ?? 90 }) : null;
    if (entry) console.log(`   📦 Release ${version}: ${changes.length} breaking change${changes.length === 1 ? '' : 's'}, the products to move by ${entry.moveBy} (${rel.RELEASES_FILE}; rms-design-system-engine --products says what each one touches)`);
    else if (changes.length && !version) console.log(`   ⚠️  ${changes.length} breaking change${changes.length === 1 ? '' : 's'} with no system version to record them under: set ds-config.json systemVersion (or the package.json version)`);
  } catch { /* the record is a convenience */ }
  if (r.undefinedRefs?.length) console.log(`   ⚠️  ${r.undefinedRefs.length} token(s) Figma binds that the variables do not have, listed in README.md: fix them in Figma`);
  console.log(r.invalid.length ? `NEXT: fix the ${r.invalid.length} invalid contract(s) above, then publish again` : `NEXT: review the diff in ${dir}, commit it on a branch and open a merge request`);
  process.exit(r.invalid.length ? 1 : 0);
}

// ── --products: the system version each product uses, and which of its uses the releases since change (releases.mjs) ──
if (process.argv.includes('--products')) {
  let pcfg2 = {};
  try { pcfg2 = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const rel = await import('./releases.mjs');
  const releases = rel.readReleases(ROOT), products = rel.productsOf(ROOT, pcfg2);
  if (!products.length) { console.log('No product is named: add each to ds-config.json products ({ "<name>": { "dir": "<its folder>", "uses": "<system version>" } }), or name its folder in pluginDirs and its package.json depends on the system\'s package.'); process.exit(0); }
  console.log(`System ${rel.systemVersion(ROOT, pcfg2) ?? '(no version)'}${releases.length ? `, ${releases.length} release${releases.length === 1 ? '' : 's'} with breaking changes recorded (${rel.RELEASES_FILE})` : ', no release with a breaking change recorded yet'}.`);
  for (const l of rel.impactLines((await rel.projectImpacts(ROOT, pcfg2, { products })).impacts)) console.log(l.startsWith('  ') ? `   ${l.trim()}` : `• ${l}`);
  // Which of the files its agents read changed since the release each product has installed (agent-files.mjs).
  {
    const af = await import('./agent-files.mjs'), ir = await import('./installed-release.mjs');
    const names = ir.systemPackages(ROOT);
    for (const p of products) for (const r of p.dir && existsSync(p.dir) ? ir.installedReleases(p.dir, { names, root: ROOT }) : []) {
      if (r.linked || r.missing) continue;
      const last = af.recordedFiles(ROOT, r.package).at(-1);
      if (!r.files) console.log(`   ${p.name}: ${r.package} ${r.version}, the release installed, carries no files for its agents.`);
      else if (last && rel.compareVersions(last.version, r.version) > 0) console.log(`   ${p.name}: its agents read the files of ${r.package} ${r.version}. In ${last.version}, ${af.changedLine(af.changedBetween(r.manifest.files, last.files))}`);
      else console.log(`   ${p.name}: its agents read the files of ${r.package} ${r.version}, the release installed.`);
    }
  }
  console.log('Advice: nothing is blocked. NEXT: move each product to the latest version by its date, changing the uses each line names and reading by hand the ones it could not tell.');
  process.exit(0);
}

// ── --agent-files [--all] | --agent-files --product <name or folder> [--patch]: what an agent reads, inside each release ──
// The contracts, llms.txt, the token reference and the rules, in one folder of the package each release publishes
// (agent-files.mjs), handed back as a patch: nothing is written in the system, and nothing is published. With --product,
// the short block that product's own instruction file gets, as a patch too. --patch prints the patch alone.
if (process.argv.includes('--agent-files')) {
  const af = await import('./agent-files.mjs'), { offered } = await import('./patch-proof.mjs');
  const only = process.argv.includes('--patch'), product = _argValue('--product'), all = process.argv.includes('--all');
  let acfg = null; try { acfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* a product with no system beside it */ }
  const dirOut = join(ROOT, OUT_DIR, 'handback');
  if (product || !acfg || process.env.DESIGN_SYSTEM_ENGINE_PRODUCT_DIR) {
    const ir = await import('./installed-release.mjs'), from = process.env.DESIGN_SYSTEM_ENGINE_PRODUCT_DIR ?? ROOT;
    const listed = acfg ? (await import('./releases.mjs')).productsOf(ROOT, acfg) : [];
    const dir = listed.find((p) => p.name === product)?.dir ?? (product ? resolve(from, product) : from);
    if (!existsSync(join(dir, 'package.json'))) { console.log(`❌ No product called ${product} with a package.json${listed.length ? `: the products set up are ${listed.map((p) => p.name).join(', ')}` : ''}.`); process.exit(2); }
    const releases = ir.installedReleases(dir, acfg ? { names: ir.systemPackages(ROOT), root: ROOT } : {}), carried = releases.filter((r) => r.files);
    if (!carried.length) {
      const { readLine } = await import('./pinned-release.mjs');
      console.log(`⏭  No block to add yet: it would point at a folder that is not there. ${releases.length ? readLine(ir.readOf(releases, {})).split('. Read instead:')[0].replace(/\.$/, '') : 'This product has no release of a design system that carries files for agents installed'}.`);
      console.log('NEXT: publish a release with the files (rms-design-system-engine --agent-files, in the system), move the product to it, then run this again.');
      process.exit(0);
    }
    const b = af.blockPatch(dir, carried);
    if (!b.diff) { console.log(`✅ The product's instruction files already point at ${carried.map((r) => `${r.package} ${r.version}`).join(' and ')}.`); process.exit(0); }
    const o = offered(dir, b.diff, { what: 'the block for the product' });
    if (!o.offer) { console.log(o.line); process.exit(1); }
    if (only || !acfg) { process.stdout.write(b.diff); if (!only) console.error('Nothing was written. NEXT: read it, then apply it here: rms-design-system-engine --agent-files --patch | git apply'); process.exit(0); }
    mkdirSync(dirOut, { recursive: true });
    const file = join(dirOut, af.handbackFile(basename(dir)));
    writeFileSync(file, b.diff);
    console.log(`📎 ${basename(dir)} has ${carried.map((r) => `${r.package} ${r.version}`).join(' and ')} installed, with the files its agents read. The block that sends them there, for ${b.files.join(' and ')}:\n\n${af.productBlock(carried)}\n`);
    console.log(`Nothing was written in the product. NEXT: its team reads the patch and applies it in its folder: git apply "${slashed(file)}"`);
    process.exit(0);
  }
  const r = await af.agentFilesPatch(ROOT, acfg);
  if (!r.packages.length) { console.log('❌ No package here publishes the components: a package.json with a name that is not private, holding them in its folder. Nothing is proposed.'); process.exit(2); }
  if (only) { process.stdout.write(r.diff); process.exit(0); }
  let bad = false;
  for (const p of r.packages) {
    const proof = af.provePacked(p);
    if (proof.missing.length) bad = true;
    console.log(af.packageSays(p, { proof, ignored: !!p.files && af.gitIgnores(p), all }).join('\n'));
  }
  if (!r.packages.some((p) => p.files)) { console.log('Nothing to hand back.'); process.exit(2); }
  console.log(`Never shipped: ${af.STAYS.join(', ')}. To keep a component, a token or a page home too, write @internal in its description or its code, or name it in agentFiles.internal (ds-config.json).`);
  if (!r.diff) { console.log('✅ The folder is up to date with the system: nothing to apply.'); process.exit(bad ? 1 : 0); }
  const o = offered(ROOT, r.diff, { what: 'the folder for the release' });
  if (!o.offer) { console.log(o.line); process.exit(1); }
  if (o.line) console.log(o.line);
  mkdirSync(dirOut, { recursive: true });
  const file = join(dirOut, af.handbackFile());
  writeFileSync(file, r.diff);
  console.log(`Nothing was written in the system, and nothing is published. NEXT: set the release's version, read what would ship, then apply it with the release: git apply ${slashed(relative(ROOT, file))}`);
  process.exit(bad ? 1 : 0);
}

// ── --code-connect-draft [--form=classic|template]: a draft Code Connect file for each component without one ──
// From what each contract pairs (code-connect-draft.mjs), in the form the project's own Code Connect files use (else
// the template form, the only one Code Connect 2 reads: it refuses figma.connect files and says to migrate them; the
// classic form only for a project whose package.json keeps @figma/code-connect at 1). Written to OUT_DIR/code-connect-drafts
// only, never beside the code: a person checks each TODO and moves the file. Rewritten whole each time.
if (process.argv.includes('--code-connect-draft')) {
  let dcfg = {};
  try { dcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const form = _argValue('--form');
  if (form && !['classic', 'template'].includes(form)) { console.log(`❌ --form=${form}: say classic (figma.connect) or template (figma.selectedInstance).`); process.exit(2); }
  const { contractsOrSay } = await import('./contract-gen.mjs');
  const { contractsIn } = await import('./contract-changes.mjs');
  const { codeConnectMaps } = await import('./code-connect-map.mjs');
  const dr = await import('./code-connect-draft.mjs');
  const r = await contractsOrSay(ROOT, dcfg, {});
  let include = null; try { include = JSON.parse(readFileSync(join(ROOT, 'figma.config.json'), 'utf8'))?.codeConnect?.include ?? null; } catch { /* none */ }
  const maps = codeConnectMaps(ROOT, { include });
  // The form the project's own files are in, by most of them.
  const forms = maps.map((m) => { try { return dr.formOf(readFileSync(join(ROOT, m.file), 'utf8')); } catch { return null; } }).filter(Boolean);
  const theirs = forms.length ? (forms.filter((f) => f === 'template').length * 2 >= forms.length ? 'template' : 'classic') : null;
  let ccRange = null; try { const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); ccRange = pkg.dependencies?.['@figma/code-connect'] ?? pkg.devDependencies?.['@figma/code-connect'] ?? null; } catch { /* none */ }
  const onV1 = /^\s*[\^~=v]*\s*1(\.|$|\s)/.test(String(ccRange ?? ''));
  const { drafts, skipped } = dr.draftsFor(contractsIn(r.outDir), maps, { form: form ?? theirs ?? (onV1 ? 'classic' : 'template'), figmaFile: dcfg.figmaFileKey || null });
  const out = join(ROOT, OUT_DIR, 'code-connect-drafts');
  (await import('node:fs')).rmSync(out, { recursive: true, force: true });
  for (const d of drafts) { mkdirSync(dirname(join(out, d.file)), { recursive: true }); writeFileSync(join(out, d.file), d.text); }
  const mapped = skipped.filter((s) => /maps it already/.test(s.why)).length;
  if (!drafts.length) { console.log(`No draft to write: ${mapped ? `${mapped} component${mapped === 1 ? ' has' : 's have'} a Code Connect file already, and ` : ''}no other component is paired with both a Figma component and a code file.`); process.exit(0); }
  console.log(`📝 ${drafts.length} Code Connect draft${drafts.length === 1 ? '' : 's'} → ${OUT_DIR}/code-connect-drafts (${drafts[0].form === 'classic' ? 'figma.connect' : 'template'} form${form ? '' : theirs ? ', as your Code Connect files' : ''})${mapped ? ` · ${mapped} already mapped` : ''}`);
  for (const d of drafts) console.log(`   • ${d.name}: ${d.file}, ${d.pairs.length} pair${d.pairs.length === 1 ? '' : 's'}${d.todos.length ? `, ${d.todos.length} TODO${d.todos.length === 1 ? '' : 's'}` : ''}`);
  console.log('NEXT: read each draft, settle its TODOs, then move it beside its component and publish it with your Code Connect tooling. The engine writes nothing into the code.');
  process.exit(0);
}

// ── --contract-changes [--record] [--base <folder>]: what a merge request changes in the contracts (contract-changes.mjs) ──
// For a merge request's pipeline: the contracts built from its code against the base branch's (kept with --record in
// OUT_DIR/contracts-last-build.json), or against the contracts published last (--base <folder>). Per component, what
// was added, removed or changed, what breaks, and which products use it. Exit 1 only on a breaking change nothing
// accounts for (ds-config.json contractChanges.failOn, or --fail-on: unaccounted, breaking, never); the lines are also
// written to OUT_DIR/contract-changes.md for the merge request.
if (process.argv.includes('--contract-changes')) {
  let kcfg = {};
  try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const cc = await import('./contract-changes.mjs');
  const rel = await import('./releases.mjs');
  const { signedOff } = await import('./sign-off.mjs');
  const failOn = _argValue('--fail-on') ?? kcfg.contractChanges?.failOn ?? 'unaccounted';
  if (!cc.FAIL_ON.includes(failOn)) { console.log(`❌ failOn ${failOn}: say ${cc.FAIL_ON.join(', ')}.`); process.exit(2); }
  const { contractsOrSay } = await import('./contract-gen.mjs');
  const r = await contractsOrSay(ROOT, kcfg, { force: true });
  let commit = null; try { const { execFileSync } = await import('node:child_process'); commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not a git checkout */ }
  const now = cc.recordOf(cc.contractsIn(r.outDir), { commit, branch: process.env.CI_COMMIT_BRANCH || process.env.GITHUB_REF_NAME || null, systemVersion: rel.systemVersion(ROOT, kcfg) });
  const file = join(ROOT, OUT_DIR, cc.RECORD_FILE);
  if (process.argv.includes('--record')) {
    if (!Object.keys(now.contracts).length) { console.log('❌ No component contract could be built from this code, so there is nothing to keep.'); process.exit(2); }
    mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
    writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
    console.log(`✅ Kept this build's contracts (${Object.keys(now.contracts).length} component${Object.keys(now.contracts).length === 1 ? '' : 's'}) in ${OUT_DIR}/${cc.RECORD_FILE}.`);
    process.exit(0);
  }
  const baseDir = _argValue('--base');
  let base = null;
  if (baseDir) { base = cc.baseOfFolder(resolve(ROOT, baseDir), { branch: `the contracts in ${baseDir}` }); if (!Object.keys(base.contracts).length) base = null; }
  else { try { base = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none kept yet */ } }
  const releases = rel.readReleases(ROOT);
  const v = cc.verdict(base, now, { failOn, products: rel.productsOf(ROOT, kcfg), account: (c) => cc.accountedFor(c, { signedOff: (what) => signedOff(ROOT, what), releases, base, compareVersions: rel.compareVersions }) });
  console.log(v.lines.join('\n'));
  // A prop or a value renamed: handed back with its way across (renames.mjs), the patches written and never applied.
  let md = v.markdown;
  if (base) {
    const rn = await import('./renames.mjs');
    const renames = rn.propRenames(base, now);
    if (renames.length) {
      const { sourceFiles } = await import('./code-roots.mjs');
      const way = rn.wayAcross({ renames, files: sourceFiles(ROOT, kcfg, { docs: true }), systemVersion: now.systemVersion ?? base.systemVersion });
      const dir = join(ROOT, OUT_DIR, 'handback');
      mkdirSync(dir, { recursive: true });
      const files = {};
      const { offered } = await import('./patch-proof.mjs');
      for (const p of way.patches) {
        const f = join(dir, p.root === '.' ? 'renames.diff' : `renames-${basename(p.root)}.diff`);
        // Tried in its own folder before it is offered (patch-proof.mjs).
        const o = offered(resolve(ROOT, p.root), p.diff, { what: slashed(relative(ROOT, f)), cfg: p.root === '.' ? kcfg : null });
        if (o.line) console.log(o.line);
        if (!o.offer) continue;
        writeFileSync(f, p.diff); files[p.root] = slashed(relative(ROOT, f));
      }
      writeFileSync(join(dir, 'renames.md'), rn.renamesMarkdown(way, files));
      console.log(`↪ ${renames.length} rename${renames.length === 1 ? '' : 's'}, each with its way across (${slashed(relative(ROOT, join(dir, 'renames.md')))}):`);
      for (const r of renames) console.log(`   ${rn.renameLine(r)}`);
      console.log(`   The old name${renames.length === 1 ? '' : 's'} stay${renames.length === 1 ? 's' : ''} as a deprecated alias until ${way.removeIn ?? 'the next major version'}.`);
      for (const [root, n] of Object.entries(way.uses)) console.log(`   ${root === '.' ? 'This system' : basename(root)}: ${n} place${n === 1 ? '' : 's'} on the old name → ${files[root]}`);
      if (!way.patches.length) console.log('   No product writes an old name.');
      md += `\n### Renamed, with the way across\n\n${renames.map((r) => `- ${rn.renameLine(r)}`).join('\n')}\n\nThe aliases go in ${way.removeIn ?? 'the next major version'}. ${Object.entries(way.uses).map(([root, n]) => `${root === '.' ? 'This system' : basename(root)}: ${n} place${n === 1 ? '' : 's'} on the old name`).join(' · ') || 'No product writes an old name.'}\n`;
    }
  }
  if (md) { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, cc.REPORT_FILE), md); }
  process.exit(v.code);
}

// ── --figma-branch <branch link> [--read] [--fresh] [--design <design.json>] [--name <its name>] ──
// What merging a Figma branch would change in each contract, before it merges (figma-branch.mjs): the branch read into a
// folder of its own (OUT_DIR/figma-branch/<key>/figma, which names the branch and no store), then the contracts built
// from the project's own code on main's snapshots and on the branch's, and compared as a merge request's are. The
// project's contracts and snapshots are left as they are. --read: the branch is already read there (by the Figma tool of
// the session), only compare. --design: a design.json made from the branch. The report goes to
// OUT_DIR/figma-branch-changes.md, for the branch's review in Figma and the merge request, and to Activity.
if (process.argv.includes('--figma-branch')) {
  let bcfg = {};
  try { bcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fb = await import('./figma-branch.mjs');
  const link = _argValue('--figma-branch');
  if (!fb.branchOf(link)) { console.log('❌ Give the Figma branch\'s link: in Figma, open the branch and copy its link (figma.com/design/<file>/branch/<branch>/…).'); process.exit(2); }
  const place = fb.prepareBranch(ROOT, bcfg, link, { fresh: process.argv.includes('--fresh') });
  const shown = slashed(relative(ROOT, place.figma));
  if (!process.argv.includes('--read')) {
    const design = _argValue('--design');
    if (design) copyFileSync(resolve(ROOT, design), join(place.figma, 'design.json'));
    const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), ...(design ? ['--from-figma-cli', 'design.json'] : ['--refresh-figma'])], { cwd: place.figma, encoding: 'utf8', env: process.env });
    const said = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').filter((l) => l.trim() && !/^NEXT:/.test(l));
    if (!design && /--recipe refresh-figma|refreshes from the Figma API/.test(r.stdout ?? '')) {
      // The Figma tool of the session reads it, or only the API could: the recipe's capture reads any file on any plan.
      console.log(`Figma branch ${place.key}: its folder is ready, ${shown}, its ds-config.json naming the branch.`);
      console.log(`NEXT: read the branch there with the Figma tool of this session (rms-design-system-engine --recipe refresh-figma, run in ${shown}, the branch open in Figma), then: rms-design-system-engine --figma-branch "${link}" --read`);
      process.exit(0);
    }
    for (const l of said) console.log(`   ${l}`);
    if (r.status !== 0) { console.log(`❌ The branch was not read, so nothing is compared. Its folder: ${shown}.`); process.exit(1); }
  }
  const { rmSync } = await import('node:fs');
  const { generateContracts } = await import('./contract-gen.mjs');
  const cc = await import('./contract-changes.mjs');
  for (const d of [place.main, place.branch]) rmSync(d, { recursive: true, force: true });
  await generateContracts(ROOT, fb.builtConfig(bcfg), { force: true, publishTo: place.main });
  await generateContracts(ROOT, fb.branchConfig(bcfg, place.figma), { force: true, publishTo: place.branch });
  const base = cc.recordOf(cc.contractsIn(place.main));
  if (!Object.keys(base.contracts).length) { console.log('❌ No component contract could be built from this project, so nothing can be compared.'); process.exit(2); }
  const now = fb.withUsage(cc.recordOf(cc.contractsIn(place.branch)), base);
  const rel = await import('./releases.mjs');
  const rep = fb.branchReport(base, now, { link, name: _argValue('--name'), products: rel.productsOf(ROOT, bcfg) });
  console.log(rep.lines.join('\n'));
  const files = fb.writeReport(ROOT, rep);
  console.log(`   Written for the branch's review in Figma and the merge request: ${slashed(files.md)}. Activity on the control center shows it from its next build.`);
  console.log('NEXT: tell the person what would change, then offer the report to paste into the branch\'s review in Figma');
  process.exit(0);
}

// The runner a read uses for its scripts, the way the person chose (figmaRoute, figma-source.mjs): figma-cli or Figma
// Console MCP runs each script here, and null leaves it to the Figma tool of the session, its script written for it. A
// route chosen that does not answer stops the read and says why. pin: false runs in the file active in Figma.
async function figmaReadRunner(cfg, { pin = true } = {}) {
  let r;
  try { r = await (await import('./figma-source.mjs')).figmaRunner(ROOT, cfg, { pin }); } catch (e) { r = { error: String(e.message).split('\n')[0] }; }
  if (r?.error) { console.log(`❌ ${r.error}`); process.exit(2); }
  return r;
}

// ── --figma-effects: each component's shadows, blurs, gradient and image fills, clipping and blend mode ──
// Without a file: writes the read-only capture script for the Figma tool of the session, or runs it through figma-cli or Figma Console MCP. With the
// file its answer was saved to: the next script while there is more (each component's checksum first, then only the
// components whose checksum the last capture's records do not have, capture-chunks.mjs); once all are held, keeps them
// as the effects snapshot, then compares it with the code's own rules.
if (process.argv.includes('--figma-effects')) {
  let ecfg = {};
  try { ecfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const ep = await import('./effects-parity.mjs');
  const at = process.argv.indexOf('--figma-effects'), file = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  // Through figma-cli or Figma Console MCP, the engine runs each script and takes each answer itself, until every one is held.
  let auto = null;
  if (!file && (auto = await figmaReadRunner(ecfg))) {
    const cc = await import('./capture-chunks.mjs');
    mkdirSync(capDir, { recursive: true });
    console.log(`  Reading the effects in Figma through ${auto.via}…`);
    let j, script = ep.effectsCaptureScript(ecfg.figma?.componentsPage ?? null, { ...(await import('./capture-chunks.mjs')).startChunks(capDir, 'effects'), exclude: ecfg.figma?.excludePages });
    try {
      for (;;) {
        const text = await auto.run(script);
        writeFileSync(join(capDir, 'effects.json'), String(text).trim() + '\n');
        j = cc.takeAnswer(capDir, 'effects', text);
        if (j.error || j.done) break;
        script = ep.effectsCaptureScript(ecfg.figma?.componentsPage ?? null, { ...j, exclude: ecfg.figma?.excludePages });
      }
    } catch (e) { j = { error: String(e.message).split('\n')[0] }; } finally { auto.close(); }
    if (j.error) { console.log(`❌ effects not read through ${auto.via}: ${j.error}`); process.exit(2); }
    auto = j;
  }
  if (!file && !auto) {
    mkdirSync(capDir, { recursive: true });
    writeFileSync(join(capDir, 'effects-capture.js'), ep.effectsCaptureScript(ecfg.figma?.componentsPage ?? null, { ...(await import('./capture-chunks.mjs')).startChunks(capDir, 'effects'), exclude: ecfg.figma?.excludePages }));
    console.log(`Effects capture script → ${slashed(join(capDir, 'effects-capture.js'))} (read-only: it changes nothing in Figma). It reads each component's checksum first, then only the components that changed since the last capture, in answers that each fit.`);
    console.log(`NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file, save what it returns as ${slashed(join(capDir, 'effects.json'))}, then run rms-design-system-engine --figma-effects ${slashed(join(capDir, 'effects.json'))}`);
    process.exit(0);
  }
  let snap;
  try {
    // One answer of several: the checksums, page by page, then the components whose checksum no kept record has; the
    // next script written until every one is held, then the snapshot from the records, each checked again.
    const cc = await import('./capture-chunks.mjs');
    const j = auto ?? cc.takeAnswer(capDir, 'effects', readFileSync(resolve(ROOT, file), 'utf8'));
    if (j.error) { console.log(`❌ ${file}: ${j.error}`); process.exit(2); }
    if (!j.done) {
      writeFileSync(join(capDir, 'effects-capture.js'), ep.effectsCaptureScript(ecfg.figma?.componentsPage ?? null, { ...j, exclude: ecfg.figma?.excludePages }));
      for (const l of cc.stepLines(j, { kind: 'effects', script: slashed(join(capDir, 'effects-capture.js')), answer: slashed(join(capDir, 'effects.json')) })) console.log(l);
      process.exit(0);
    }
    if (!j.whole) console.log(`✓ every checksum matches: ${j.read} component${j.read === 1 ? '' : 's'} read${j.reused ? `, ${j.reused} unchanged since the last capture and kept` : ''}.`);
    snap = ep.effectsSnapshot(j.body);
  } catch (e) { console.log(`❌ ${file}: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  const target = ecfg.paths?.snapshotEffects ?? slashed(join(dirname(ecfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-effects.snapshot.json'));
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(snap, null, 1) + '\n');
  console.log(`✓ the effects of ${Object.keys(snap.components).length} component${Object.keys(snap.components).length === 1 ? '' : 's'} read from Figma → ${target}`);
  const r = await ep.projectEffects(ROOT, ecfg);
  if (r?.findings?.length) { console.log(`🌫  ${r.findings.length} difference${r.findings.length === 1 ? '' : 's'} in shadows, blurs, fills, clipping or blending between Figma and the code:`); for (const f of r.findings.slice(0, 20)) console.log(`   ${f.message}`); }
  else console.log('✓ The code draws the shadows, blurs, fills, clipping and blending Figma has.');
  process.exit(0);
}

// ── --figma-motion: Figma's prototype transitions between variants, its Motion keyframes and its overlays ──
// Without a file: writes the read-only capture script for the Figma tool of the session, or runs it through figma-cli or Figma Console MCP. With the
// file its answer was saved to: the next script while there is more (as --figma-effects reads, capture-chunks.mjs);
// once all are held, keeps them as the motion snapshot, then compares it with the code's transitions and animations
// (a spinner's turn, a panel's or a modal's opening and closing).
if (process.argv.includes('--figma-motion')) {
  let mcfg = {};
  try { mcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const mp = await import('./motion-parity.mjs');
  const at = process.argv.indexOf('--figma-motion'), file = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  // Through figma-cli or Figma Console MCP, the engine runs each script and takes each answer itself, until every one is held.
  let auto = null;
  if (!file && (auto = await figmaReadRunner(mcfg))) {
    const cc = await import('./capture-chunks.mjs');
    mkdirSync(capDir, { recursive: true });
    console.log(`  Reading the motion in Figma through ${auto.via}…`);
    let j, script = mp.motionCaptureScript(null, { ...(await import('./capture-chunks.mjs')).startChunks(capDir, 'motion'), exclude: mcfg.figma?.excludePages });
    try {
      for (;;) {
        const text = await auto.run(script);
        writeFileSync(join(capDir, 'motion.json'), String(text).trim() + '\n');
        j = cc.takeAnswer(capDir, 'motion', text);
        if (j.error || j.done) break;
        script = mp.motionCaptureScript(null, { ...j, exclude: mcfg.figma?.excludePages });
      }
    } catch (e) { j = { error: String(e.message).split('\n')[0] }; } finally { auto.close(); }
    if (j.error) { console.log(`❌ motion not read through ${auto.via}: ${j.error}`); process.exit(2); }
    auto = j;
  }
  if (!file && !auto) {
    mkdirSync(capDir, { recursive: true });
    writeFileSync(join(capDir, 'motion-capture.js'), mp.motionCaptureScript(null, { ...(await import('./capture-chunks.mjs')).startChunks(capDir, 'motion'), exclude: mcfg.figma?.excludePages }));   // every page: overlays live on the screens
    console.log(`Motion capture script → ${slashed(join(capDir, 'motion-capture.js'))} (read-only: it changes nothing in Figma). It reads each component's checksum first, then only the components that changed since the last capture, in answers that each fit.`);
    console.log(`NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file, save what it returns as ${slashed(join(capDir, 'motion.json'))}, then run rms-design-system-engine --figma-motion ${slashed(join(capDir, 'motion.json'))}`);
    process.exit(0);
  }
  let snap;
  try {
    const cc = await import('./capture-chunks.mjs');
    const j = auto ?? cc.takeAnswer(capDir, 'motion', readFileSync(resolve(ROOT, file), 'utf8'));
    if (j.error) { console.log(`❌ ${file}: ${j.error}`); process.exit(2); }
    if (!j.done) {
      writeFileSync(join(capDir, 'motion-capture.js'), mp.motionCaptureScript(null, { ...j, exclude: mcfg.figma?.excludePages }));
      for (const l of cc.stepLines(j, { kind: 'motion', script: slashed(join(capDir, 'motion-capture.js')), answer: slashed(join(capDir, 'motion.json')) })) console.log(l);
      process.exit(0);
    }
    if (!j.whole) console.log(`✓ every checksum matches: ${j.read} component${j.read === 1 ? '' : 's'} read${j.reused ? `, ${j.reused} unchanged since the last capture and kept` : ''}.`);
    snap = mp.motionSnapshot(j.body);
  } catch (e) { console.log(`❌ ${file}: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  const target = mcfg.paths?.snapshotMotion ?? slashed(join(dirname(mcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-motion.snapshot.json'));
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(snap, null, 1) + '\n');
  const n = Object.values(snap.components).reduce((k, l) => k + l.length, 0);
  const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  console.log(`✓ ${plural(n, 'transition', 'transitions')} on ${plural(Object.keys(snap.components).length, 'component', 'components')}, ${plural(Object.keys(snap.motion ?? {}).length, 'component', 'components')} with Motion keyframes and ${plural((snap.overlays ?? []).length, 'overlay', 'overlays')} read from Figma → ${target}`);
  const r = await mp.projectMotion(ROOT, mcfg);
  if (r?.findings?.length) { console.log(`🎞  ${r.findings.length} difference${r.findings.length === 1 ? '' : 's'} in motion between Figma and the code:`); for (const f of r.findings.slice(0, 20)) console.log(`   ${f.message}`); }
  else console.log('✓ The code moves as Figma does: its changes between variants, its loops, and how it opens and closes.');
  process.exit(0);
}

// ── --figma-examples: the examples the design team placed in Figma, each component opened as one of them ────────
// Through figma-cli or Figma Console MCP, the way figmaRoute chose (read in parts, figma-examples.mjs); else the script for the Figma tool of the
// session, run part by part (--from N). With the files its answers were saved to: keeps them as the examples snapshot.
if (process.argv.includes('--figma-examples')) {
  let ecfg = {};
  try { ecfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fe = await import('./figma-examples.mjs');
  const at = process.argv.indexOf('--figma-examples');
  const files = []; for (let k = at + 1; k < process.argv.length && !process.argv[k].startsWith('--'); k++) files.push(process.argv[k]);
  const target = ecfg.paths?.snapshotExamples ?? slashed(join(dirname(ecfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'));
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  let snap = null;
  if (files.length) {
    try { snap = fe.examplesSnapshot(files.map((f) => readFileSync(resolve(ROOT, f), 'utf8'))); } catch (e) { console.log(`❌ ${String(e.message).split('\n')[0]}`); process.exit(2); }
  } else {
    const auto = await figmaReadRunner(ecfg);
    if (auto) {
      console.log(`  Reading the examples in Figma through ${auto.via}, in parts…`);
      try { snap = await fe.readExamplesWith((code) => auto.run(code), { log: (m) => console.log(`  ${m}`) }); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); } finally { auto.close(); }
    } else {
      const fromAt = process.argv.indexOf('--from'), from = fromAt > 0 ? Number(process.argv[fromAt + 1]) || 0 : 0;
      mkdirSync(capDir, { recursive: true });
      const file = join(capDir, `examples-${from}.js`);
      writeFileSync(file, fe.examplesCaptureScript({ from, count: 20 }));
      console.log(`Examples capture script → ${slashed(file)} (read-only: it changes nothing in Figma).`);
      console.log(`NEXT: run it unchanged with the Figma tool of this session (use_figma), save what it returns as ${slashed(join(capDir, `examples-${from}.json`))}; while its answer says a next part, run rms-design-system-engine --figma-examples --from <next> for that part's script; then rms-design-system-engine --figma-examples ${slashed(join(capDir, 'examples-*.json'))} keeps them all.`);
      process.exit(0);
    }
  }
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(snap, null, 1) + '\n');
  console.log(`✓ Figma's examples of ${Object.keys(snap.components).length} components → ${target}. The control center's Playground opens each one as its best example.`);
  process.exit(0);
}

// ── --brands-css: the system's brands kept as stylesheets (one file a brand, a path or an address), the same snapshot
// --figma-brands writes, so the Brand switch reads brands wherever they live: Figma today, the repository later.
if (process.argv.includes('--brands-css')) {
  let bcfg = {};
  try { bcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fb = await import('./figma-brands.mjs');
  const at = process.argv.indexOf('--brands-css');
  const given = []; for (let k = at + 1; k < process.argv.length && !process.argv[k].startsWith('--'); k++) given.push(process.argv[k]);
  const list = given.length ? given : [].concat(bcfg.brands?.css ?? []);
  if (!list.length) { console.log('❌ no brand stylesheets: name them (--brands-css a.css b.css, or addresses), or list them in ds-config.json brands.css.'); process.exit(2); }
  const files = [];
  for (const f of list) {
    try {
      const css = /^https?:\/\//.test(f) ? await (await fetch(f)).text() : readFileSync(resolve(ROOT, f), 'utf8');
      files.push({ name: basename(String(f).split('?')[0]), css, source: f });
    } catch (e) { console.log(`❌ ${f}: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  }
  const modes = [...(bcfg.figma?.modes ?? []), ...(bcfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
  const snap = fb.brandsFromCss(files, { modes });
  // A value that is none is put right in the brand's stylesheet before anything is made of it: nothing is kept.
  const wrong = fb.valueFaults(snap);
  if (wrong.length) { console.log(`❌ ${wrong.length} value${wrong.length === 1 ? '' : 's'} in the brand stylesheets ${wrong.length === 1 ? 'is' : 'are'} none, so the brands were not read. Put ${wrong.length === 1 ? 'it' : 'them'} right and run this again:`); for (const l of fb.valueFaultLines(wrong)) console.log(l); process.exit(1); }
  const target = bcfg.paths?.snapshotBrands ?? slashed(join(dirname(bcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json'));
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(snap, null, 1) + '\n');
  const brands = fb.brandList(snap);
  console.log(`✓ ${brands.length} brand${brands.length === 1 ? '' : 's'} from ${files.length} stylesheet${files.length === 1 ? '' : 's'} (${brands.map((b) => b.name).join(', ')}) → ${target}. The control center shows every component in each of them.`);
  process.exit(0);
}

// ── --showroom-compare: each Showroom screen measured against the Figma screen it was written from ───────────────────
// Figma's boxes for the screen (showroom/<Screen>.figma-layout.json: read through figma-cli when it answers, else the
// script for the Figma tool of the session), the built page measured in Chrome, every text and named part compared.
if (process.argv.includes('--showroom-compare')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { compareShowroom } = await import('./showroom-compare.mjs');
  const page = resolve(ROOT, controlCenterOf(scfg)?.out ?? defaultPage(ROOT));
  const tol = Number((process.argv.find((a) => a.startsWith('--tolerance=')) ?? '').split('=')[1]) || 2;
  const { results, next, why } = await compareShowroom(ROOT, scfg, page, { refresh: process.argv.includes('--refresh'), tol });
  if (why) { console.log(`❌ ${why}`); process.exit(2); }
  for (const r of Object.values(results)) {
    console.log(`\n📏 ${r.title} against Figma: ${r.off ? `${r.off} off by more than ${r.tol}px` : `every text and part within ${r.tol}px`}`);
    for (const l of r.lines.slice(0, 40)) console.log(`   • ${l}`);
    if (r.lines.length > 40) console.log(`   … ${r.lines.length - 40} more`);
  }
  for (const n of next) console.log(`NEXT: ${n}`);
  process.exit(0);
}

// ── --figma-brands: the system's brands, Figma's extended collections (each a skin over the system's own collections) ──
// Read from the file that holds them (the FigCli plugin open on it), through figma-cli or Figma Console MCP when the route answers; else the
// script for the Figma tool of the session, a collection at a time (--collection "<name>" --from N). With the files its
// answers were saved to: keeps them as the brands snapshot, which the control center's brand switch reads.
if (process.argv.includes('--figma-brands')) {
  let bcfg = {};
  try { bcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fb = await import('./figma-brands.mjs');
  const at = process.argv.indexOf('--figma-brands');
  const files = []; for (let k = at + 1; k < process.argv.length && !process.argv[k].startsWith('--'); k++) files.push(process.argv[k]);
  const target = bcfg.paths?.snapshotBrands ?? slashed(join(dirname(bcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json'));
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  let snap = null;
  if (files.length) {
    try { snap = fb.brandsSnapshot(files.map((f) => readFileSync(resolve(ROOT, f), 'utf8'))); } catch (e) { console.log(`❌ ${String(e.message).split('\n')[0]}`); process.exit(2); }
  } else {
    // The brands may live in a file of their own: run in the file active in Figma, as figma-cli does.
    const auto = await figmaReadRunner(bcfg, { pin: false });
    if (auto) {
      console.log(`  Reading the brands in Figma through ${auto.via}, a collection at a time…`);
      try { snap = await fb.readBrandsWith((code) => auto.run(code), { log: (m) => console.log(`  ${m}`) }); } catch (e) { console.log(`❌ ${e.message}`); process.exit(2); } finally { auto.close(); }
    } else {
      const val = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
      const collection = val('--collection'), from = Number(val('--from')) || 0;
      mkdirSync(capDir, { recursive: true });
      const file = join(capDir, collection ? `brands-${collection.replace(/[^\w-]+/g, '-')}-${from}.js` : 'brands.js');
      writeFileSync(file, fb.brandsCaptureScript({ collection, from }));
      console.log(`Brands capture script → ${slashed(file)} (read-only: it changes nothing in Figma).`);
      console.log(`NEXT: run it unchanged with the Figma tool of this session (use_figma) on the file that holds the brands, and save what it returns beside it as .json; ${collection ? 'while its answer says a next part, run rms-design-system-engine --figma-brands --collection "<name>" --from <next>' : 'then, for each collection it lists, run rms-design-system-engine --figma-brands --collection "<name>"'}; then rms-design-system-engine --figma-brands ${slashed(join(capDir, 'brands*.json'))} keeps them all.`);
      process.exit(0);
    }
  }
  const wrong = fb.valueFaults(snap);
  if (wrong.length) { console.log(`❌ ${wrong.length} value${wrong.length === 1 ? '' : 's'} read from Figma ${wrong.length === 1 ? 'is' : 'are'} none, so the brands were not kept. Read them again:`); for (const l of fb.valueFaultLines(wrong)) console.log(l); process.exit(1); }
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(snap, null, 1) + '\n');
  const list = fb.brandList(snap);
  console.log(`✓ ${list.length} brand${list.length === 1 ? '' : 's'} from ${snap._file ?? 'Figma'} (${list.map((b) => b.name + (b.parent ? ` under ${list.find((x) => x.key === b.parent)?.name ?? b.parent}` : '')).join(', ')}) → ${target}. The control center shows every component in each of them.`);
  process.exit(0);
}

// ── --capture-script / --capture-import: Figma read in checked chunks ──
// --capture-script vars N writes the read-only script for chunk N of the variables, text styles and effect styles
// ('sums' for the checksums alone); --capture-script components sums|next the same for the components (structure,
// props, raw values and states), run in Figma with the recipes' own functions: sums gives each component's checksum,
// page by page ('sums new' starts over), and next reads as many of the components no answer holds yet as fit. The agent
// runs each with the Figma tool and saves its answer as it came. --capture-import checks every saved answer against the checksum Figma
// computed, says which chunks are missing or changed, and once all are there writes the snapshots. No value is copied
// by hand, and no script switches Figma's page.
if (process.argv.includes('--capture-script') || process.argv.includes('--capture-import')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fc = await import('./figma-capture.mjs');
  const dir = fc.captureDir(ROOT), rel = slashed(dir);
  mkdirSync(dir, { recursive: true });
  const KINDS = ['vars', 'components'];
  if (process.argv.includes('--capture-script')) {
    const at = process.argv.indexOf('--capture-script');
    const kind = process.argv[at + 1], which = process.argv[at + 2] ?? (kind === 'components' ? 'sums' : '0');
    if (!KINDS.includes(kind)) { console.log('rms-design-system-engine --capture-script vars <chunk|sums>: the variables, text styles and effect styles. rms-design-system-engine --capture-script components <sums|sums new|next|light|skip>: the components, their structure, props, raw values and states (light and skip: the one component a call could not finish, read without its layer tree or left out by name).'); process.exit(2); }
    const chunk = which === 'sums' || (kind === 'components' && ['light', 'skip'].includes(which)) ? which : kind === 'components' ? 'next' : Number.parseInt(which, 10);
    if (!['sums', 'next', 'light', 'skip'].includes(String(chunk)) && !(chunk >= 0)) { console.log(`❌ ${which}: a chunk number (0, 1, ...) or sums`); process.exit(2); }
    const call = kind === 'vars' ? { script: fc.captureScript(kind, chunk), save: `vars-${chunk}.json` } : fc.componentsCall(dir, chunk, { cfg: ccfg, fresh: process.argv[at + 3] === 'new' });
    if (call.error) { console.log(`❌ ${call.error}`); process.exit(2); }
    const file = join(dir, call.save.replace(/\.json$/, '.js'));
    writeFileSync(file, call.script);
    console.log(`Capture script for ${chunk === 'sums' ? 'the checksums' : chunk === 'next' ? 'the next read' : chunk === 'light' || chunk === 'skip' ? 'the one component the last call could not finish' : `chunk ${chunk}`} of the ${kind === 'vars' ? 'variables' : 'components'} → ${slashed(file)} (read only: it changes nothing in Figma).`);
    const then = kind === 'vars' && chunk === 0 ? 'then do the same for each chunk up to the "of" it gives, ' : chunk === 'sums' ? 'then run rms-design-system-engine --capture-import: it names each chunk to read. ' : '';
    if (chunk === 'sums' || chunk === 0) console.log(`If the Figma tool answers that it has no access to the file, or asks for an account, stop and tell the person what works: ${COPY_IT}.`);
    console.log(`NEXT: run it unchanged with the Figma tool (use_figma) on the design system's file, save its answer as it came to ${rel}/${call.save}, ${then}${chunk === 'sums' ? '' : 'then run rms-design-system-engine --capture-import.'}`.trim());
    process.exit(0);
  }
  const asked = process.argv[process.argv.indexOf('--capture-import') + 1];
  const kinds = KINDS.includes(asked) ? [asked] : KINDS;
  const saved = (k) => { try { return readdirSync(dir).some((f) => f.startsWith(`${k}-`) && f.endsWith('.json')); } catch { return false; } };
  let figmaVersion = null;
  // The file's version, read after the capture as Step 5 says, when the API can give it (FIGMA_TOKEN in .env).
  if (process.env.FIGMA_TOKEN && ccfg.figmaFileKey) {
    try { const res = await fetch(`https://api.figma.com/v1/files/${ccfg.figmaFileKey}?depth=1`, { headers: { 'X-Figma-Token': process.env.FIGMA_TOKEN }, signal: AbortSignal.timeout(15000) }); if (res.ok) figmaVersion = (await res.json()).version ?? null; } catch { /* offline: no version stamped */ }
  }
  const tried = kinds.length === 1 ? kinds : kinds.filter(saved);
  if (!tried.length) tried.push('vars');
  let ok = true;
  for (const k of tried) {
    const r = k === 'vars' ? await fc.importCapture(ROOT, ccfg, { dir, figmaVersion }) : await fc.importComponents(ROOT, ccfg, { dir, figmaVersion });
    for (const line of fc.importLines(r, rel)) console.log(line);
    ok = ok && r.ok;
  }
  // The structure is read in the same run as the variables (Step 1c): say so when only one was read.
  for (const k of kinds.filter((x) => !tried.includes(x))) console.log(`${k === 'components' ? 'Components' : 'Variables'}: none read in checked chunks yet. Read them in the same run: rms-design-system-engine --capture-script ${k} sums.`);
  // A whole read, every kind in it: the team's from now on.
  if (ok && kinds.every((k) => tried.includes(k))) await sendSnapshots(ccfg);
  // Figma was just read: the guideline pages' links to it are followed too.
  if (ok) { try { const l = await refreshFigmaLinks(ROOT, ccfg); if (l) console.log(l); } catch { /* the links wait for the next read */ } }
  process.exit(ok ? 0 : 1);
}

// A guideline page's links to Figma, asked of Figma itself (figma-links.mjs): one call per file for only the nodes the
// pages link to, kept in the engine's folder for the layer's check to read. → the line a run says, or null.
async function refreshFigmaLinks(ROOT, cfg, entities = null) {
  const token = process.env.FIGMA_TOKEN ?? (() => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m.exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none */ } } return null; })();
  const fl = await import('./figma-links.mjs'), { pageTexts } = await import('./intent-truth.mjs');
  const pages = entities ?? (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg)?.entities ?? [];
  const links = fl.pageFigmaLinks(pages, pageTexts);
  if (!links.length) return null;
  if (!token) return `🔗 ${links.length} Figma link${links.length === 1 ? '' : 's'} on the guideline pages not followed: set FIGMA_TOKEN to ask Figma whether each node is still there.`;
  const a = await fl.askFigma(links, { token });
  fl.writeAnswers(ROOT, a);
  const gone = links.filter((l) => fl.figmaLinkFinding(l, a)).length, unasked = links.filter((l) => a.files[l.key]?.status !== 'read' && a.files[l.key]?.status !== 'gone').length;
  return `🔗 ${links.length} Figma link${links.length === 1 ? '' : 's'} on the guideline pages followed: ${gone ? `${gone} lead${gone === 1 ? 's' : ''} nowhere` : 'each leads somewhere'}${unasked ? `, ${unasked} not answered (no access to the file, or Figma unreachable)` : ''}.`;
}

// ── --figma-screens: the screens designed for each product, for the screen check ──
// Without a file: writes the read-only capture script for the frames and screens ds-config.json names. With the file
// its answer was saved to: keeps it as the screen layout snapshot, then compares each product's page with its screens.
if (process.argv.includes('--figma-screens')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--figma-screens'), file = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  // Through figma-cli or Figma Console MCP the engine runs the script and every one after it itself.
  const auto = !file && [...(scfg.frames ?? []), ...(scfg.screens ?? [])].some((f) => f.nodeId) ? await figmaReadRunner(scfg) : null;
  if (!file && !auto) {
    const ids = [...new Set([...(scfg.frames ?? []), ...(scfg.screens ?? [])].map((f) => f.nodeId).filter(Boolean))];
    if (!ids.length) { console.log('ℹ️  ds-config.json names no frames or screens: add each product\'s screen ({ name, nodeId, plugin }) to frames, then run this again.'); process.exit(0); }
    const { screenCaptureScript } = await import('./screen-layout.mjs');
    mkdirSync(capDir, { recursive: true });
    writeFileSync(join(capDir, 'screen-capture.js'), screenCaptureScript(ids).trim() + '\n');
    console.log(`Screen capture script for ${ids.length} screen${ids.length === 1 ? '' : 's'} → ${slashed(join(capDir, 'screen-capture.js'))} (read-only: it changes nothing in Figma).`);
    console.log(`NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file, save what it returns as ${slashed(join(capDir, 'screens.json'))}, then run rms-design-system-engine --figma-screens ${slashed(join(capDir, 'screens.json'))}`);
    process.exit(0);
  }
  const sp = await import('./screen-parity.mjs');
  const target = scfg.paths?.screenLayout ?? slashed(join(dirname(scfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'figma-screen-layout.snapshot.json'));
  // One answer holds as many screens as fit (use_figma returns at most 20 KB): each answer is added to the screens kept
  // so far, and the ones it left get a script of their own.
  const ids = [...new Set([...(scfg.frames ?? []), ...(scfg.screens ?? [])].map((f) => f.nodeId).filter(Boolean))];
  if (auto) console.log(`  Reading ${ids.length} screen${ids.length === 1 ? '' : 's'} in Figma through ${auto.via}…`);
  for (let pending = ids; ;) {
  let snap, text;
  if (auto) { try { text = await auto.run((await import('./screen-layout.mjs')).screenCaptureScript(pending)); } catch (e) { auto.close(); console.log(`❌ the screens not read through ${auto.via}: ${String(e.message).split('\n')[0]}`); process.exit(2); } }
  try { snap = sp.screenSnapshot(auto ? text : readFileSync(resolve(ROOT, file), 'utf8')); } catch (e) { auto?.close(); console.log(`❌ ${file ?? auto.via}: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  let prev = null;
  try { prev = JSON.parse(readFileSync(join(ROOT, target), 'utf8')); } catch { /* the first answer */ }
  const { left = [], ...kept } = snap;
  const merged = { ...kept, screens: sp.mergeScreens(prev?.screens ?? [], snap.screens, ids) };
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(merged, null, 1) + '\n');
  const cut = snap.screens.filter((s) => s.cut).map((s) => `"${s.name}"`);
  console.log(`✓ ${snap.screens.length} screen${snap.screens.length === 1 ? '' : 's'} read from Figma → ${target}${left.length ? ` (${merged.screens.length} of ${ids.length} so far)` : ''}`);
  if (cut.length) console.log(`ℹ️  Too large for one answer, read without its words or its deepest layers: ${cut.join(', ')}.`);
  if (left.length && auto) { if (left.length >= pending.length) { auto.close(); console.log(`❌ ${auto.via} read none of the ${left.length} screens left`); process.exit(2); } pending = left; continue; }
  if (left.length) {
    const { screenCaptureScript } = await import('./screen-layout.mjs');
    mkdirSync(capDir, { recursive: true });
    writeFileSync(join(capDir, 'screen-capture.js'), screenCaptureScript(left).trim() + '\n');
    console.log(`NEXT: ${left.length} screen${left.length === 1 ? '' : 's'} did not fit in that answer. Run ${slashed(join(capDir, 'screen-capture.js'))} the same way (unchanged, with use_figma), save what it returns as ${slashed(join(capDir, 'screens.json'))}, then run rms-design-system-engine --figma-screens ${slashed(join(capDir, 'screens.json'))} again.`);
    process.exit(0);
  }
  break;
  }
  auto?.close();
  const { findChrome } = await import('./cdp.mjs');
  let r;
  try { r = await sp.projectScreens(ROOT, scfg, { chromePath: process.env.CHROME_PATH || findChrome() }); }
  catch (e) { r = { screens: [], notCompared: [`every screen (Chrome did not start: ${String(e.message).split('\n').filter(Boolean).slice(0, 2).join(' ')}; set CHROME_PATH to a Chrome that runs)`] }; }
  for (const s of r?.screens ?? []) {
    if (s.findings.length) { console.log(`🖼  ${s.product}'s page against "${s.name}" (${s.width}px), ${s.findings.length} difference${s.findings.length === 1 ? '' : 's'}:`); for (const f of s.findings.slice(0, 12)) console.log(`   ${f.message}`); }
    else console.log(`✓ ${s.product}'s page is laid out as "${s.name}".`);
  }
  for (const why of r?.notCompared ?? []) console.log(`ℹ️  Not compared: ${why}`);
  process.exit(0);
}

// ── --figma-a11y: the designed screens themselves checked for accessibility ──
// Without a file: writes the read-only capture script for the frames and screens ds-config.json names (every text and
// lone icon with what is drawn behind it, inside every instance; each control under 24 by 24). With the file its
// answer was saved to: keeps it as the screen accessibility snapshot and says what each screen owes.
if (process.argv.includes('--figma-a11y')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const at = process.argv.indexOf('--figma-a11y'), file = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const capDir = join(ROOT, OUT_DIR, 'figma-capture');
  const ids = [...new Set([...(scfg.frames ?? []), ...(scfg.screens ?? [])].map((f) => f.nodeId).filter(Boolean))];
  const sa = await import('./screen-a11y.mjs');
  const script = (list) => { mkdirSync(capDir, { recursive: true }); writeFileSync(join(capDir, 'screen-a11y-capture.js'), sa.screenA11yCaptureScript(list).trim() + '\n'); };
  const saved = slashed(join(capDir, 'screen-a11y.json'));
  // Through figma-cli or Figma Console MCP the engine runs the script and every one after it itself.
  const auto = !file && ids.length ? await figmaReadRunner(scfg) : null;
  if (!file && !auto) {
    if (!ids.length) { console.log('ℹ️  ds-config.json names no frames or screens: add each product\'s screen ({ name, nodeId, plugin }) to frames, then run this again.'); process.exit(0); }
    script(ids);
    console.log(`Screen accessibility capture script for ${ids.length} screen${ids.length === 1 ? '' : 's'} → ${slashed(join(capDir, 'screen-a11y-capture.js'))} (read-only: it changes nothing in Figma).`);
    console.log(`NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file, save what it returns as ${saved}, then run rms-design-system-engine --figma-a11y ${saved}`);
    process.exit(0);
  }
  const target = scfg.paths?.screenA11y ?? slashed(join(dirname(scfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'figma-screen-a11y.snapshot.json'));
  if (auto) console.log(`  Reading ${ids.length} screen${ids.length === 1 ? '' : 's'} for accessibility in Figma through ${auto.via}…`);
  let merged;
  for (let pending = ids; ;) {
  let snap, text;
  if (auto) { try { text = await auto.run(sa.screenA11yCaptureScript(pending)); } catch (e) { auto.close(); console.log(`❌ the screens not read through ${auto.via}: ${String(e.message).split('\n')[0]}`); process.exit(2); } }
  try { snap = sa.screenA11ySnapshot(auto ? text : readFileSync(resolve(ROOT, file), 'utf8')); } catch (e) { auto?.close(); console.log(`❌ ${file ?? auto.via}: ${String(e.message).split('\n')[0]}`); process.exit(2); }
  let prev = null;
  try { prev = JSON.parse(readFileSync(join(ROOT, target), 'utf8')); } catch { /* the first answer */ }
  const { left = [], ...kept } = snap;
  merged = { ...kept, screens: sa.mergeA11yScreens(prev?.screens ?? [], snap.screens, ids) };
  mkdirSync(dirname(join(ROOT, target)), { recursive: true });
  writeFileSync(join(ROOT, target), JSON.stringify(merged, null, 1) + '\n');
  console.log(`✓ ${snap.screens.length} screen${snap.screens.length === 1 ? '' : 's'} read for accessibility → ${target}${left.length ? ` (${merged.screens.length} of ${ids.length} so far)` : ''}`);
  const cut = snap.screens.filter((x) => x.cut).map((x) => `"${x.name}"`);
  if (cut.length) console.log(`ℹ️  Too much on one screen for one answer, its rarest colours left out: ${cut.join(', ')}.`);
  if (left.length && auto) { if (left.length >= pending.length) { auto.close(); console.log(`❌ ${auto.via} read none of the ${left.length} screens left`); process.exit(2); } pending = left; continue; }
  if (left.length) {
    script(left);
    console.log(`NEXT: ${left.length} screen${left.length === 1 ? '' : 's'} did not fit in that answer. Run ${slashed(join(capDir, 'screen-a11y-capture.js'))} the same way (unchanged, with use_figma), save what it returns as ${saved}, then run rms-design-system-engine --figma-a11y ${saved} again.`);
    process.exit(0);
  }
  break;
  }
  auto?.close();
  const { annotatedRole } = await import('./design-a11y.mjs');
  let props = {};
  try { props = JSON.parse(readFileSync(join(ROOT, scfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* roles from names */ }
  const roles = Object.fromEntries(Object.entries(props).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object').map(([k, v]) => [k, annotatedRole(v)]).filter(([, r]) => r));
  for (const l of sa.screenA11yLines(sa.screenA11yFindings(merged, { roles }), { screens: merged.screens.length })) console.log(l);
  process.exit(0);
}

// ── --screen-ready <link>: one screen in Figma, read before an agent builds from it ──
// Says whether it can be built from (layers Figma named itself, detached copies, values with no variable, parts placed by
// hand, the context it takes and the smaller frames to read instead), then what the picture leaves out: lines taken from
// the contracts, and questions for the designer. Read-only, and it works with no ds-config.json (no contract to read then).
if (process.argv.includes('--screen-ready')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* a project not set up yet: nothing from the contracts */ }
  const at = process.argv.indexOf('--screen-ready'), given = process.argv.slice(at + 1, at + 3).filter((x) => !x.startsWith('--'));
  const sr = await import('./screen-ready.mjs');
  const target = sr.readyTarget(given[0]);
  if (target.error) { console.log(`❌ ${target.error}`); process.exit(2); }
  const contracts = sr.projectContracts(ROOT, scfg), limit = sr.answerLimit(), link = `"${given[0]}"`;
  const script = sr.screenReadyScript(target.nodeId, { fit: sr.fitOf(limit), contracts });
  const capDir = join(ROOT, OUT_DIR, 'figma-capture'), js = join(capDir, 'screen-ready-capture.js'), saved = slashed(join(capDir, 'screen-ready.json'));
  const say = (snap) => { for (const l of sr.readyLines(snap, { fileKey: target.fileKey, contracts, cfg: scfg, limit })) console.log(l); };
  const byHand = () => {
    mkdirSync(capDir, { recursive: true });
    writeFileSync(js, script.trim() + '\n');
    console.log(`Screen check script → ${slashed(js)} (read-only: it changes nothing in Figma).`);
    console.log(`NEXT: run it unchanged with the Figma MCP's use_figma on the file the link names (fileKey ${target.fileKey}), save what it returns as ${saved}, then run rms-design-system-engine --screen-ready ${link} ${saved}`);
  };
  const read = (text, from) => { try { return sr.readySnapshot(text); } catch (e) { console.log(`❌ ${from}: ${String(e.message).split('\n')[0]}`); process.exit(2); } };
  if (given[1]) {
    let text; try { text = readFileSync(resolve(ROOT, given[1]), 'utf8'); } catch { console.log(`❌ ${given[1]} could not be opened`); process.exit(2); }
    const snap = read(text, given[1]);
    if (!snap.missing && snap.id !== target.nodeId) { console.log(`❌ ${given[1]} is the answer for another screen (${snap.id}), not for the link's (${target.nodeId}). Run the check without it to write this screen's script.`); process.exit(2); }
    say(snap);
    process.exit(snap.missing || snap.notAFrame ? 2 : 0);
  }
  const auto = await figmaReadRunner({ ...scfg, figmaFileKey: target.fileKey });
  if (!auto) { byHand(); process.exit(0); }
  let text; try { text = await auto.run(script, { fileKey: target.fileKey }); } catch (e) { auto.close(); console.log(`❌ the screen was not read through ${auto.via}: ${String(e.message).split('\n')[0]}`); byHand(); process.exit(0); }
  auto.close();
  const snap = read(text, auto.via);
  // figma-cli reads the file open in Figma, which may not be the link's.
  if (snap.missing || (snap.key && snap.key !== target.fileKey)) { console.log(`ℹ️  The file open in Figma${snap.file ? ` ("${snap.file}")` : ''} is not the one the link names, so ${auto.via} did not read this screen.`); byHand(); process.exit(0); }
  say(snap);
  process.exit(snap.notAFrame ? 2 : 0);
}

// ── --rename-sweep: a token renamed in Figma, renamed everywhere in one change ──
// Pairs the tokens gone and new between the vars snapshot as last committed (or as of --since <git ref>) and as now, by
// their values in every mode, and writes one patch per root (the system's, then each product's) that renames the CSS
// variable in every rule, script and doc, with the old name kept pointing at the new one in the theme (--no-keep-old
// leaves it out). Nothing is applied: the person reviews the patch and applies it when they ask.
if (process.argv.includes('--rename-sweep')) {
  let rcfg = {};
  try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const snapPath = rcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  const rs = await import('./rename-sweep.mjs');
  const sinceAt = process.argv.indexOf('--since');
  const prevRaw = rs.previousSnapshot(ROOT, snapPath, sinceAt > 0 ? process.argv[sinceAt + 1] : null);
  let next = {};
  try { next = JSON.parse(readFileSync(join(ROOT, snapPath), 'utf8')); } catch { console.log(`❌ ${snapPath} not found: refresh the Figma data first.`); process.exit(2); }
  if (!prevRaw) { console.log(`No earlier read of Figma to compare with: ${snapPath} has no committed history${sinceAt > 0 ? ` at ${process.argv[sinceAt + 1]}` : ''}.`); process.exit(0); }
  const { resolveNamingSpec } = await import('./naming-convention.mjs');
  let explicit = {};
  try { const map = await import(pathToFileURL(join(ROOT, projectPath(ROOT, 'map'))).href); explicit = { ...(map.EXPLICIT ?? {}), ...(map.EXPLICIT_SIZING ?? {}) }; } catch { /* no map */ }
  const { sourceFiles } = await import('./code-roots.mjs');
  const themes = [rcfg.paths?.themeCSS ?? []].flat();
  const sweep = rs.renameSweep({ prev: prevRaw.vars, next, spec: resolveNamingSpec(rcfg), explicit, files: sourceFiles(ROOT, rcfg, { docs: true }), themes, keepOld: !process.argv.includes('--no-keep-old'), removeIn: (await import('./renames.mjs')).removeInOf((await import('./releases.mjs')).systemVersion(ROOT, rcfg)) });
  if (!sweep.renames.length) { console.log(`✓ No token renamed in Figma since ${prevRaw.label} that the code still writes by its old name.`); process.exit(0); }
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  console.log(`🔁 ${sweep.renames.length} token${sweep.renames.length === 1 ? '' : 's'} renamed in Figma since ${prevRaw.label}:`);
  for (const r of sweep.renames) console.log(`   ${r.token.from} → ${r.token.to}   (${r.from} → ${r.to})`);
  const written = [];
  const { offered } = await import('./patch-proof.mjs');
  for (const p of sweep.patches) {
    const name = p.root === '.' ? 'rename-sweep.diff' : `rename-sweep-${basename(p.root)}.diff`;
    // Tried in its own folder before it is offered (patch-proof.mjs).
    const o = offered(resolve(ROOT, p.root), p.diff, { what: name, cfg: p.root === '.' ? rcfg : null });
    if (o.line) console.log(o.line);
    if (!o.offer) continue;
    writeFileSync(join(dir, name), p.diff);
    written.push({ ...p, file: slashed(relative(ROOT, join(dir, name))) });
    console.log(`   ${p.root === '.' ? 'This system' : basename(p.root)}: ${p.lines} line${p.lines === 1 ? '' : 's'} in ${p.files} file${p.files === 1 ? '' : 's'} → ${slashed(relative(ROOT, join(dir, name)))}`);
  }
  if (!process.argv.includes('--no-keep-old')) console.log(`   The old names stay in the theme, pointing at the new ones, until every product has moved${sweep.removeIn ? ` and ${sweep.removeIn} removes them` : ''} (migrations.md lists where).`);
  const sys = written.find((p) => p.root === '.'), others = written.filter((p) => p.root !== '.');
  console.log(`NEXT: show the person the change; when they ask, apply it${sys ? ` with git apply ${sys.file}` : ''}${others.length ? `${sys ? ', and' : ''} in each product's folder with git apply ${others.map((p) => resolve(ROOT, p.file)).join(', ')}` : ''}, then run rms-design-system-engine`);
  process.exit(0);
}

// ── --health: how the design system is doing, from what the engine already read (system-health.mjs) ──
// Sixteen questions under the engine's four layers (Facts, Contracts, Intent, Evaluation), each answered good, mixed
// or poor from the evidence the engine's runs left, with what it did not see, the command that would let it, and what
// only the team can tell. A question with no evidence is left unanswered. Writes OUT_DIR/system-health.md and keeps
// the ratings (system-health.json), so the next report says what changed. --inspection is its earlier name.
if (process.argv.includes('--health') || process.argv.includes('--inspection')) {
  let hcfg = {}; try { hcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: what the folder holds */ }
  const sh = await import('./system-health.mjs');
  // --product <name>: the product's own report, beside the system's (product-health.mjs), in the same four layers.
  const wantProduct = _argValue('--product');
  if (wantProduct) {
    const ph = await import('./product-health.mjs');
    // Its built pages opened in Chrome too, unless --no-browser: what they reach and how long they take (page-load.mjs).
    const ev = await ph.readProductEvidence(ROOT, hcfg, wantProduct, OUT_DIR, { browser: !process.argv.includes('--no-browser') });
    if (!ev) { const names = (await import('./releases.mjs')).productsOf(ROOT, hcfg).map((p) => p.name); console.log(`❌ No product called ${wantProduct}${names.length ? `: the products set up are ${names.join(', ')}` : ': none is set up (products or pluginDirs in ds-config.json)'}.`); process.exit(2); }
    const prow = ph.productHealth(ev), slug = wantProduct.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const precord = join(ROOT, OUT_DIR, `product-health-${slug}.json`);
    let plast = null; try { plast = JSON.parse(readFileSync(precord, 'utf8')); } catch { /* first report */ }
    const psince = sh.healthSince(prow, plast), file = `product-health-${slug}.md`;
    console.log(sh.healthLines(prow, psince, { title: `${wantProduct}'s health`, file }).join('\n'));
    mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
    writeFileSync(join(ROOT, OUT_DIR, file), sh.healthMarkdown(prow, { at: new Date().toISOString().slice(0, 10), since: psince, title: `${wantProduct}'s health` }));
    writeFileSync(precord, JSON.stringify(sh.healthRecord(prow), null, 2) + '\n');
    console.log(`   → ${OUT_DIR}/${file}`);
    process.exit(0);
  }
  const rows = sh.health(await sh.readEvidence(ROOT, hcfg, OUT_DIR));
  const recordPath = join(ROOT, OUT_DIR, 'system-health.json');
  let last = null; try { last = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { /* first report */ }
  const since = sh.healthSince(rows, last);
  console.log(sh.healthLines(rows, since).join('\n'));
  mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
  writeFileSync(join(ROOT, OUT_DIR, 'system-health.md'), sh.healthMarkdown(rows, { at: new Date().toISOString().slice(0, 10), since }));
  writeFileSync(recordPath, JSON.stringify(sh.healthRecord(rows), null, 2) + '\n');
  console.log(`   → ${OUT_DIR}/system-health.md`);
  process.exit(0);
}

// ── --product-screens <product>: its screens drawn from the system's components, each region marked (product-screens.mjs) ──
// Each built page of the product, read and never run or changed: each region's parts as the system's, the product's own
// or a stand-in, the screen written as a composition the prototype route draws (OUT_DIR/workshop/<product>/), and the
// screens that drifted since the last run (OUT_DIR/workshop/<product>.json keeps the marks).
if (process.argv.includes('--product-screens')) {
  let scfg = {}; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup */ }
  const at = process.argv.indexOf('--product-screens');
  const want = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const { productPages } = await import('./code-roots.mjs');
  const pages = productPages(ROOT, scfg);
  const names = [...new Set(pages.map((p) => p.product))];
  if (!want || !names.includes(want)) { console.log(`Usage: rms-design-system-engine --product-screens <product>${names.length ? ` (the products with a built page: ${names.join(', ')})` : ': no product has a built page set up (paths.plugins and pluginCSS in ds-config.json)'}`); process.exit(2); }
  const ps = await import('./product-screens.mjs');
  let catalog = { components: {} };
  try { catalog = JSON.parse(readFileSync(join(ROOT, scfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')); } catch { /* no catalog: every part is a stand-in */ }
  const slug = want.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const dir = join(OUT_DIR, 'workshop', slug);
  mkdirSync(join(ROOT, dir), { recursive: true });
  const screens = pages.filter((p) => p.product === want).map((p) => {
    const name = slashed(relative(ROOT, p.file));
    const s = ps.markScreen(readFileSync(p.file, 'utf8'), { catalog, name });
    writeFileSync(join(ROOT, dir, `${basename(p.file).replace(/\.[^.]+$/, '')}.json`), JSON.stringify(s.prototype, null, 2) + '\n');
    return s;
  });
  const recordFile = join(ROOT, OUT_DIR, 'workshop', `${slug}.json`);
  let before = {}; try { before = JSON.parse(readFileSync(recordFile, 'utf8')).screens ?? {}; } catch { /* first run */ }
  const now = Object.fromEntries(screens.map((s) => [s.name, { regions: s.regions, counts: s.counts }]));
  const drift = ps.screenDrift(before, now);
  for (const l of ps.screenLines(want, screens, drift, { dir: slashed(dir) })) console.log(l);
  writeFileSync(recordFile, JSON.stringify({ at: new Date().toISOString(), screens: now }, null, 1) + '\n');
  // --stories: each screen as a story the team opens in its own Storybook (product-stories.mjs), drawn as the workshop
  // draws it, in a folder of the engine's own. The team's Storybook is never written to: the line to add is said.
  if (process.argv.includes('--stories')) {
    const pst = await import('./product-stories.mjs');
    const sb = pst.storybookRenderer(ROOT);
    if (!sb.file) console.log('📚 No Storybook here (.storybook/main.*): no stories written. Each screen is drawn in the workshop as above.');
    else if (!sb.renderer) console.log(`📚 ${sb.file} names ${sb.framework ? `the framework ${sb.framework}` : 'no framework'}, and stories are written for Vue, React, and HTML or web components only: none written. Each screen is drawn in the workshop as above.`);
    else {
      const { prototypeSystem, drawnPage } = await import('./prototype.mjs');
      const sys = await prototypeSystem(ROOT, scfg);
      if (!sys) console.log('📚 No catalog of the system yet (run rms-design-system-engine once): no stories written.');
      else {
        const storiesDir = join(dir, 'stories');
        mkdirSync(join(ROOT, storiesDir), { recursive: true });
        // Only the engine's own story files go: a screen no longer in the product leaves no story behind.
        const written = new Set();
        for (const s of screens) {
          const file = pst.storyFileOf(s.name);
          const page = drawnPage(sys, basename(s.name).replace(/\.[^.]+$/, ''), s.prototype, { note: `${s.name}, a screen of ${want}, drawn from the system's components` });
          writeFileSync(join(ROOT, storiesDir, file), pst.screenStory({ product: want, screen: s.name, page, renderer: sb.renderer, parts: { system: s.counts.system, product: s.counts.product, standIn: s.counts['stand-in'] } }));
          written.add(file);
        }
        for (const f of readdirSync(join(ROOT, storiesDir))) if (f.endsWith('.stories.js') && !written.has(f) && /drawn from the system's components by rms-design-system-engine/.test(readFileSync(join(ROOT, storiesDir, f), 'utf8').slice(0, 400))) unlinkSync(join(ROOT, storiesDir, f));
        console.log(`📚 ${written.size} stor${written.size === 1 ? 'y' : 'ies'} for ${sb.framework}'s Storybook, in ${slashed(storiesDir)}: each screen as drawn from the system, under Product screens/${want}.`);
        console.log(`   To see them in your Storybook, add this to stories in ${sb.file}: '${pst.storiesLine(ROOT, slashed(storiesDir), sb.file)}'`);
      }
    }
  }
  console.log(`NEXT: draw a screen with rms-design-system-engine --prototype ${slashed(dir)}/<screen>.json, and tell the system's team which parts the product built for itself; change nothing in the product.${process.argv.includes('--stories') ? '' : ' To show the screens in the team\'s own Storybook, the same command with --stories.'}`);
  process.exit(0);
}

// ── --running [<product>]: what a product uses of the system, read from its running pages (running-product.mjs) ──
// Each address its team gave (products.<name>.url), at a desktop's and a phone's width: the system's components on the
// page, and each value it shows, the system's or typed by hand, beside what the code read says. Writes
// OUT_DIR/running.json, which the adoption plan reads. Changes nothing in the product.
if (process.argv.includes('--running')) {
  let rcfg = {}; try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup */ }
  const rp = await import('./running-product.mjs');
  const at = process.argv.indexOf('--running');
  const want = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const addresses = rp.runningAddresses(rcfg);
  const named = Object.keys(addresses);
  if (!named.length) { console.log('\n⏭  No product has an address in ds-config.json (products.<name>.url), so there is no running page to read.\nNEXT: ask the person for each product\'s address (a test environment by preference, the live one otherwise), write it as products.<name>.url in ds-config.json, then run rms-design-system-engine --running again.\n'); process.exit(2); }
  const list = want ? named.filter((n) => n.toLowerCase() === want.toLowerCase()) : named;
  if (!list.length) { console.log(`\n⏭  No product called ${want} has an address. The ones that do: ${named.join(' · ')}.\n`); process.exit(2); }
  // The system's components and the selector each is drawn with, and its values by kind.
  const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  const names = Object.keys(readJson(resolve(ROOT, rcfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'))?.components ?? {}).filter((n) => !n.startsWith('_'));
  const { loadLocator } = await import('./component-locator.mjs');
  const locator = await loadLocator(ROOT, rcfg);
  const classes = Object.fromEntries(names.map((n) => [n, locator.selectorFor(n)]).filter(([, s]) => s && /^\./.test(s)));
  // The tag of one that is a custom element, or the selector of one of Angular's, from its own file: Button is <acme-button>.
  const { classComponentApi, elementOf } = await import('./class-components.mjs');
  const tags = Object.fromEntries(names.map((n) => {
    try { const f = locator.pairing()?.pairOf(n).file; if (!f) return [n, null]; const text = readFileSync(resolve(ROOT, f), 'utf8'); return [n, elementOf(f, text) ?? classComponentApi(f, text)?.tag ?? null]; } catch { return [n, null]; }
  }).filter(([, t]) => t));
  const sels = rp.selectorsOf(names, { classes, tags });
  const theme = rp.themeText(ROOT, rcfg);
  const values = rp.systemValues(theme);
  const tokens = [...new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
  // What the code read says: the product's markup and styles, where its folder is known.
  const { productFiles, usesIn } = await import('./usage-map.mjs');
  const files = productFiles(ROOT, rcfg);
  const ap = await import('./adoption-plan.mjs');
  const inputs = await ap.readPlanInputs(ROOT, rcfg, OUT_DIR);
  const { projectStyleFiles } = await import('./a11y-static.mjs');
  const rel = await import('./releases.mjs');
  const dirs = Object.fromEntries(rel.productsOf(ROOT, rcfg).map((p) => [p.name, p.dir]));
  const unseenAll = [];
  if (!names.length) unseenAll.push('the system\'s components (no Figma structure read yet), so none was counted on the page');
  const reports = [];
  for (const product of list) {
    const res = await rp.readRunning(addresses[product], { sels, values });
    if (res.error) { console.log(`\n⏭  ${product}: ${res.error}, so its pages were not read.\n`); process.exit(2); }
    const own = files.filter((f) => f.productName === product);
    const dir = dirs[product];
    const sheets = dir && existsSync(dir) ? projectStyleFiles(dir, { html: false }).map((f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } }) : [];
    const code = own.length || sheets.length ? rp.codeFigures({ files: own, sheets, names, classes, tags, tokens, census: inputs.products.find((p) => p.name === product)?.census ?? null, usesIn }) : null;
    const unseen = [...unseenAll, ...(code ? [] : ['its code (no folder for it is known here), so the page is the only figure'])];
    const report = { product, pages: res.pages, code, compare: rp.compareRunning(res.pages, code), unseen };
    reports.push(report);
    console.log(rp.runningLines(report).join('\n'));
  }
  mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
  const prev = readJson(join(ROOT, OUT_DIR, 'running.json'))?.products ?? [];
  const keep = prev.filter((p) => !reports.some((r) => r.product === p.product));
  writeFileSync(join(ROOT, OUT_DIR, 'running.json'), JSON.stringify({ at: new Date().toISOString(), products: [...keep, ...reports] }, null, 1) + '\n');
  console.log(`\n   → ${slashed(join(OUT_DIR, 'running.json'))} (the adoption plan reads it)\nNEXT: show the person both figures side by side, and what only one side shows. Change nothing in the product.\n`);
  process.exit(0);
}

// ── --adoption-plan [<product>]: what it takes to bring a product onto the system (adoption-plan.mjs) ──
// Each finding about the product (values typed by hand, copies and own versions of the system's components, the version
// it runs) gets one of four answers with who acts, a size, and a place in steps that end on the check that says done.
// Writes OUT_DIR/handback/adoption-<product>.md. Changes nothing in the product.
if (process.argv.includes('--adoption-plan')) {
  let pcfg = {}; try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup */ }
  const ap = await import('./adoption-plan.mjs');
  const at = process.argv.indexOf('--adoption-plan');
  const want = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const inputs = await ap.readPlanInputs(ROOT, pcfg, OUT_DIR);
  const list = want ? inputs.products.filter((p) => p.name.toLowerCase() === want.toLowerCase()) : inputs.products;
  if (!inputs.products.length) { console.log('\n⏭  No product is named in ds-config.json (pluginDirs, products), so there is nothing to plan.\nNEXT: name the product\'s folder under pluginDirs in ds-config.json once the person says which it is, then run rms-design-system-engine --adoption-plan again.\n'); process.exit(2); }
  if (!list.length) { console.log(`\n⏭  No product is called ${want}. The products named: ${inputs.products.map((p) => p.name).join(' · ')}.\n`); process.exit(2); }
  mkdirSync(join(ROOT, OUT_DIR, 'handback'), { recursive: true });
  const answers = await (await import('./needs.mjs')).decidedNeeds(ROOT, pcfg);
  for (const p of list) {
    const plan = ap.adoptionPlan({ product: p.name, departure: p.departure, census: p.census, latest: inputs.latest, running: p.running ?? null, answers });
    plan.unseen.push(...inputs.unseen);
    console.log('\n' + ap.planLines(plan).join('\n'));
    const file = slashed(join(OUT_DIR, 'handback', `adoption-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`));
    writeFileSync(join(ROOT, file), ap.planMarkdown(plan, { at: new Date().toISOString().slice(0, 10) }));
    console.log(`   → ${file}`);
  }
  console.log('\nNEXT: show the person each step and who acts on it. Change nothing in the product: when they ask for a step, hand back its patch.\n');
  process.exit(0);
}

// ── --replacement-gaps [<component>] [--json]: what a retired component's replacement cannot do yet (replacement-gaps.mjs) ──
// Each retired component beside the one that replaces it, every use in the products held to that, a patch for each that
// can move (handback/replacements*.diff, never applied) and what holds the others back (handback/replacements.md).
if (process.argv.includes('--replacement-gaps')) {
  let gcfg = {}; try { gcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup */ }
  const rg = await import('./replacement-gaps.mjs');
  const at = process.argv.indexOf('--replacement-gaps'), only = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null, json = process.argv.includes('--json');
  const r = await rg.replacementGaps(ROOT, gcfg, { only });
  const none = !r.contracts ? 'No component contract is written yet, so there is nothing to set side by side.\nNEXT: run rms-design-system-engine once, which writes them, then ask again.'
    : !r.pairs.length && !r.noReplacement.length ? (only ? `${only} is not a component being retired.${r.known.some((n) => n.toLowerCase() === only.toLowerCase()) ? '' : ' No contract has that name.'}` : 'No component is being retired.') + ' One is once its status says so and names what replaces it (status and supersededBy in contract.authored.json, or @deprecated and @use-instead in Figma or its code).' : null;
  if (none) { if (json) process.stdout.write(JSON.stringify(rg.gapsJson(r), null, 2) + '\n'); else console.log(`\n⏭  ${none}\n`); process.exit(!r.contracts || only ? 2 : 0); }
  const said = await rg.writeGaps(ROOT, r, join(OUT_DIR, 'handback'));
  if (json) { process.stdout.write(JSON.stringify(rg.gapsJson(r), null, 2) + '\n'); process.exit(0); }
  console.log('\n' + [...rg.gapsLines(r), ...said].join('\n'));
  for (const p of r.patches) if (p.file) console.log(`   → ${p.file} (${p.files} file${p.files === 1 ? '' : 's'})`);
  if (r.file) console.log(`   → ${r.file}\n\nNEXT: show the person what holds the uses back, the first one first, and ask what each question is. Write their answers in contract.authored.json (equivalents) and run this again. Apply a patch only when they ask.\n`);
  process.exit(0);
}

// ── --mistakes: the mistakes that look right, for agents (mistakes.mjs) ──
// Each component page against what it owes agents: the plausible mistakes its kind is known for that it does not say,
// and each written mistake that leaves out why it fails or what to use instead. Suggestions to write in the team's own
// pages: the engine writes nothing.
if (process.argv.includes('--mistakes')) {
  let mcfg = {}; try { mcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: what the folder holds */ }
  const il = await import('./intent-layer.mjs'), mk = await import('./mistakes.mjs'), { commonOf } = await import('./common-set.mjs');
  const layer = il.readIntentLayer(ROOT, mcfg);
  const names = il.systemNames(ROOT, mcfg);
  if (!names.length) { console.log('No components read yet: refresh the Figma data or read the code first.'); process.exit(0); }
  if (!layer) console.log('ℹ️  No intent layer read: each component is listed with the mistakes its kind is known for. Set one up so agents read them (use this intent layer <link or folder>).');
  console.log(mk.mistakeGapLines(mk.mistakeGaps(layer?.entities ?? [], names, { kindOf: commonOf })).join('\n'));
  process.exit(0);
}

// ── --needs, --need <id> --decide …: everything the products ask of the system, one list (needs.mjs) ──
// The requests, the proposals and the adoption plans' Ask the system lines, one entry a need, joined only on the same
// component, option, token or value, the need most products share first. A decision on a need answers all three.
// Writes OUT_DIR/handback/needs.md.
if (process.argv.includes('--needs') || process.argv.includes('--need')) {
  let ncfg = {}; try { ncfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const nd = await import('./needs.mjs'), { DECISIONS } = await import('./requests.mjs');
  const cmd = 'rms-design-system-engine';
  const { needs, rows, unseen } = await nd.projectNeeds(ROOT, ncfg);
  if (process.argv.includes('--need')) {
    const id = _argValue('--need'), decision = _argValue('--decide');
    if (!id || !decision) { console.log(`❌ Say which need and what was decided: ${cmd} --need "<id>" --decide out|product|for-now|system, with --by "<who>" (and --why "<reason>" for out, --look-again <YYYY-MM-DD> for for-now). The ids are in ${cmd} --needs.`); process.exit(2); }
    const need = needs.find((n) => n.id === id);
    if (!need) { console.log(`❌ No need ${id}.${needs.length ? ` The ids are: ${needs.slice(0, 8).map((n) => n.id).join(' · ')}` : ' There is none now.'}`); process.exit(2); }
    const who = _argValue('--by') ?? ((spawnSync('git', ['config', 'user.name'], { cwd: ROOT, encoding: 'utf8' }).stdout ?? '').trim() || null);
    if (!who) { console.log('❌ A decision is a person\'s: name them with --by "<who>".'); process.exit(2); }
    try {
      const d = await nd.decideNeed(ROOT, need, decision, { why: _argValue('--why'), by: who, lookAgain: _argValue('--look-again'), rows });
      const where = [need.lists.requests.length && 'the requests', need.lists.proposals.length && 'the proposals', need.lists.plans.length && 'the adoption plans'].filter(Boolean);
      console.log(`✅ ${need.short}: ${DECISIONS[decision].said} by ${who}${d.decision.why ? `, because ${d.decision.why}` : ''}${d.decision.lookAgain ? `, to look again on ${d.decision.lookAgain}` : ''}. Answered in ${where.join(' and ')} (${relative(ROOT, d.file)}).`);
      { const n = (await import('./decided-by.mjs')).byNote(who); if (n) console.log(n); }
      process.exit(0);
    } catch (e) { console.log(`❌ ${e.message}.`); process.exit(2); }
  }
  console.log(nd.needLines(needs, { DECISIONS }).join('\n'));
  for (const u of unseen) console.log(`   Not seen: ${u}`);
  if (needs.length) {
    const dir = join(ROOT, OUT_DIR, 'handback');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'needs.md'), nd.needsMarkdown(needs, { DECISIONS, at: new Date().toISOString().slice(0, 10), unseen }));
    console.log(`   → ${slashed(relative(ROOT, join(dir, 'needs.md')))}`);
    if (needs.some((n) => n.status !== 'decided')) console.log(`NEXT: the system's team decides each open need, the first most products share: ${cmd} --need "<id>" --decide out|product|for-now|system --by "<who>". It answers the requests, the proposals and the adoption plans at once. A decision is theirs: never answer one for them.`);
  }
  process.exit(0);
}

// ── --proposals, --proposal <id>: proposals drafted from how the system is used (proposals.mjs) ──
// The same override of a component's property, or the same component detached in the screens, in two or more
// products, drafted as a proposal with where it was seen and what it would reach. --proposal <id> records a person's
// decision (--accept, --reject "<why>" or --research, with --by "<who>"), kept in design-system-engine-proposals.json,
// so a rejected one is said with its reason rather than drafted again. Writes OUT_DIR/handback/proposals.md.
// --requests: what teams ask the system for, one row a need however many prototypes ask for it, with the team's
// decision beside it (requests.mjs). The open ones are written out for a team's tracker on every run, and its answers
// read back. --request <key> --decide out|product|for-now|system records a person's decision.
if (process.argv.includes('--requests') || process.argv.includes('--request')) {
  let rcfg = {}; try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const rq = await import('./requests.mjs');
  const { mergeGaps } = await import('./prototype-pieces.mjs');
  const cmd = 'rms-design-system-engine';
  const byPrototype = await rq.gapsNow(ROOT, rcfg);   // only the prototypes the project still has
  const nd = await import('./needs.mjs');
  const { ids, answered } = await nd.requestAnswers(ROOT, rcfg, byPrototype);   // a need decided answers the requests that are part of it
  const rows = rq.requestsFrom({ merged: mergeGaps(byPrototype), decisions: rq.readDecisions(ROOT), answers: rq.readAnswers(ROOT, rcfg), answered });
  if (process.argv.includes('--request')) {
    const key = _argValue('--request'), decision = _argValue('--decide');
    if (!key || !decision) { console.log(`❌ Say which request and what was decided: ${cmd} --request "<key>" --decide out|product|for-now|system, with --by "<who>" (and --why "<reason>" for out, --look-again <YYYY-MM-DD> for for-now). The keys are in ${cmd} --requests.`); process.exit(2); }
    const row = rows.find((r) => r.key === key);
    if (!row) { console.log(`❌ No request ${key}.${rows.length ? ` The keys are: ${rows.slice(0, 8).map((r) => r.key).join(' · ')}` : ' There is none now.'}`); process.exit(2); }
    const who = _argValue('--by') ?? ((spawnSync('git', ['config', 'user.name'], { cwd: ROOT, encoding: 'utf8' }).stdout ?? '').trim() || null);
    if (!who) { console.log('❌ A decision is a person\'s: name them with --by "<who>".'); process.exit(2); }
    try {
      const d = rq.decideRequest(ROOT, key, decision, { why: _argValue('--why'), by: who, lookAgain: _argValue('--look-again'), need: row.need, kind: row.kind, asks: ids[key] && !ids[key].startsWith('request:') ? ids[key] : null });
      console.log(`✅ ${row.kind} "${row.need}": ${rq.DECISIONS[decision].said} by ${who}${d.decision.why ? `, because ${d.decision.why}` : ''}${d.decision.lookAgain ? `, to look again on ${d.decision.lookAgain}` : ''} (${relative(ROOT, d.file)}).`);
      { const n = (await import('./decided-by.mjs')).byNote(who); if (n) console.log(n); }
      process.exit(0);
    } catch (e) { console.log(`❌ ${e.message}.`); process.exit(2); }
  }
  // On GitHub or GitLab the engine is the bridge itself (request-issues.mjs): one issue per open request in the project
  // the team names (requests.issues, else issues), an issue a person opened for the same need taken as that request's,
  // and each issue's state read back as the answer. Sent only where the project lets the engine open issues
  // (writes.issues), never on CI. The answers are kept for the control center to read (requests.mjs TRACKER_ANSWERS).
  const trackerLink = rcfg.requests?.issues ?? rcfg.issues?.github ?? rcfg.issues?.gitlab ?? (typeof rcfg.issues === 'string' ? rcfg.issues : null);
  if (trackerLink) try {
    const ri = await import('./request-issues.mjs');
    const { sendIssues } = await import('./issues.mjs');
    const { mayWrite } = await import('./writes.mjs');
    const { parseGithubProject } = await import('./github-source.mjs');
    const onGithub = !!parseGithubProject(String(trackerLink));
    const host = onGithub ? await import('./issues-github.mjs') : await import('./issues-gitlab.mjs');
    const { answer: may, why: whyNot } = mayWrite(rcfg, 'issues');
    const where = await host.issuesProject(trackerLink, { ROOT });
    if (where.base) {
      const issues = await host.openIssues(where.base, where.headers, { state: 'all' });
      const { answers, adopted } = ri.trackerAnswers(rows, issues);
      mkdirSync(join(ROOT, OUT_DIR, 'requests'), { recursive: true });
      writeFileSync(join(ROOT, rq.TRACKER_ANSWERS), JSON.stringify({ $description: `The state of each request's issue in ${where.where}, read by rms-design-system-engine --requests. Generated.`, at: new Date().toISOString(), answers }, null, 2) + '\n');
      rows.splice(0, rows.length, ...rq.requestsFrom({ merged: mergeGaps(byPrototype), decisions: rq.readDecisions(ROOT), answers: rq.readAnswers(ROOT, rcfg), answered: (await nd.requestAnswers(ROOT, rcfg, byPrototype)).answered }));
      for (const a of adopted) console.log(`   🎟  #${a.iid} "${a.title}" in ${where.where} is taken as the request for ${a.key}: nothing opened beside it.`);
      const plan = ri.requestPlan(rows, issues);
      const n = plan.open.length + plan.close.length;
      if (n && may === 'yes') {
        const sent = await sendIssues(plan, (onGithub ? host.githubSender : host.gitlabSender)(where.base, where.headers));
        console.log(`   🎟  ${sent.opened} request issue${sent.opened === 1 ? '' : 's'} opened and ${sent.closed} closed in ${where.where}${sent.failed.length ? `; ${sent.failed.length} the host refused: ${sent.failed.slice(0, 3).map((f) => `${f.what} (${f.why})`).join('; ')}` : ''}.`);
      } else if (n) console.log(`   🎟  ${plan.open.length} request issue${plan.open.length === 1 ? '' : 's'} to open and ${plan.close.length} to close in ${where.where}, ${may === 'ask' ? 'once you say yes (writes.issues)' : `a task for whoever owns it (${whyNot ?? 'this project does not let the engine open issues'})`}.`);
    } else console.log(`   ℹ️  The requests were not read from ${trackerLink}: ${where.why}.`);
  } catch (e) { console.log(`   ℹ️  The requests were not read from the tracker: ${e.message}.`); }
  console.log(rq.requestLines(rows).join('\n'));
  const exp = rq.exportRequests(ROOT, rows);
  console.log(`   → ${relative(ROOT, exp.file)}: the ${exp.open} open request${exp.open === 1 ? '' : 's'}, for a team's own tooling to take to its tracker and answer in ${rcfg.requests?.answers ?? 'design-system-engine-requests.answers.json'}.`);
  const fresh = rows.filter((r) => r.status === 'new' || r.status === 'look again');
  if (fresh.length) console.log(`NEXT: the system's team decides each new request: ${cmd} --request "<key>" --decide out|product|for-now|system --by "<who>". A decision is theirs: never answer one for them.`);
  process.exit(0);
}

if (process.argv.includes('--proposals') || process.argv.includes('--proposal')) {
  let pcfg = {}; try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const pr = await import('./proposals.mjs');
  const cmd = 'rms-design-system-engine';
  if (process.argv.includes('--proposal')) {
    const id = _argValue('--proposal');
    const verdict = process.argv.includes('--accept') ? 'accepted' : process.argv.includes('--reject') ? 'rejected' : process.argv.includes('--research') ? 'research' : null;
    if (!id || !verdict) { console.log(`❌ Say which proposal and what was decided: ${cmd} --proposal <id> --accept, --reject "<why>" or --research, with --by "<who>".`); process.exit(2); }
    const known = (await pr.projectProposals(ROOT, pcfg)).list;
    if (!known.some((p) => p.id === id)) { console.log(`❌ No proposal ${id}. ${known.length ? `The proposals are: ${known.map((p) => p.id).join(' · ')}.` : 'There is none now.'}`); process.exit(2); }
    try {
      const d = pr.recordDecision(ROOT, id, { verdict, reason: _argValue('--reject') ?? _argValue('--because'), by: _argValue('--by') });
      console.log(`✅ ${id}: ${verdict === 'research' ? 'asked for research' : verdict} by ${d.by}${d.reason ? `, because ${d.reason}` : ''} (${pr.DECISIONS_FILE}).`);
      process.exit(0);
    } catch (e) { console.log(`❌ ${e.message}.`); process.exit(2); }
  }
  const r = await pr.projectProposals(ROOT, pcfg);
  if (!r.list.length) {
    console.log(`✓ No workaround repeats in two or more products: ${r.overrides.length} override${r.overrides.length === 1 ? '' : 's'} of a system component in the products' code${r.screensRead ? `, ${r.detaches.length} detached in their screens` : ''}, none shared.`);
    if (!r.screensRead) console.log(`   Detaches in Figma are read from the screens capture: ${cmd} --figma-screens.`);
    process.exit(0);
  }
  console.log(pr.proposalLines(r.list, { cmd }).join('\n'));
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'proposals.md'), pr.proposalsMarkdown(r.list));
  console.log(`   → ${slashed(relative(ROOT, join(dir, 'proposals.md')))}`);
  if (!r.screensRead) console.log(`   Detaches in Figma are not read yet: ${cmd} --figma-screens captures the screens.`);
  process.exit(0);
}

// ── --guidance-rating: how much an agent can take from the team's guidance (guidance-rating.mjs) ──
// Rates each component's guidance (its guidelines section and Figma's words) for what an agent needs, and the whole
// document from that: ready, partial or thin, with what to add. --extract also runs the extraction test, which spends
// the person's model tokens: questions from the system's facts, answered by a model that sees only the guidance
// (guidelines.extract.cmd, default claude -p). Writes .design-system-engine-out/guidance-rating.json.
if (process.argv.includes('--guidance-rating')) {
  const gr = await import('./guidance-rating.mjs');
  const { ingestGuidelines } = await import('./intent-gen.mjs');
  let gcfg = {}; try { gcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: Figma's snapshots by their default names */ }
  const { facts, props } = gr.readFacts(ROOT, gcfg);
  if (!Object.keys(facts.components).length) { console.log('No Figma components read yet: refresh the Figma data first, then rate the guidance against them.'); process.exit(0); }
  const gl = ingestGuidelines(ROOT, gcfg);
  // Figma's words and each component's intent-layer page, when ds-config.json names one.
  const ilm = await import('./intent-layer.mjs');
  const words = gr.figmaWords(props);
  for (const [n, t] of Object.entries(ilm.intentWords(ilm.readIntentLayer(ROOT, gcfg), Object.keys(facts.components), ilm.codeFilesOf(ROOT, gcfg)))) words[n] = [words[n], t].filter(Boolean).join('\n');
  const view = gr.sectionsFrom(gl, facts, words);
  const rating = gr.rateGuidance(view, facts);
  let extraction = null;
  if (process.argv.includes('--extract')) {
    const qs = gr.extractionQuestions(facts);
    const text = [gl.general, ...gl.sections.map((x) => `## ${x.heading}\n${x.body}`), ...Object.entries(words).map(([n, t]) => `## ${n}\n${t}`)].filter(Boolean).join('\n\n');
    if (!qs.length) console.log('No property with options to ask about: the extraction test has nothing to measure.');
    else {
      const asked = gr.askModel(gr.extractionPrompt(text, qs), gcfg.guidelines?.extract?.cmd ?? 'claude -p');
      if (!asked.ok) console.log(`The extraction test did not run: ${asked.why}. Set guidelines.extract.cmd in ds-config.json to the command that answers a prompt on stdin.`);
      else extraction = gr.scoreExtraction(qs, asked.out);
    }
  }
  if (extraction) for (const c of rating.components) if (c.name in extraction.byComponent) c.extracted = Math.round(extraction.byComponent[c.name] * 100) / 100;
  mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
  writeFileSync(join(ROOT, OUT_DIR, 'guidance-rating.json'), JSON.stringify({ at: new Date().toISOString(), sources: gl.sources, ...rating, ...(extraction ? { extraction: { score: extraction.score, answers: extraction.answers } } : {}) }, null, 1) + '\n');
  for (const l of gr.ratingLines(rating, { extraction })) console.log(l);
  if (!gl.sources.length) console.log('   No guidelines file yet: only Figma\'s descriptions were read. Add one with rms-design-system-engine --guidelines <link>, or list files in guidelines.sources.');
  console.log(`NEXT: tell the person the class and the components that need the most, from the lines above; the control center shows each component's rating in its Documentation area.`);
  process.exit(0);
}

// ── --judge-pages: a model judges each Showroom screen against its brief (page-judgment.mjs) ──
// Only when asked: it spends the person's model tokens, through their own command (pageJudgment.cmd, default claude
// -p, as the extraction test asks one). Each screen's screenshot (its own picture beside it, else taken from the built
// control center), its code, the components it uses with what each is for, and its brief, judged on the decisions named
// (pageJudgment.decisions). An answer is kept by the screenshot's hash and the rubric's, so an unchanged screen is never
// paid twice. Advisory: written to .design-system-engine-out/page-judgment.json, beside each screen's page review in the
// control center, and a decision judged broken on three screens becomes a proposed rule (lessons.mjs).
if (process.argv.includes('--judge-pages')) {
  let jcfg = {}; try { jcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: the Showroom at its default place */ }
  const pj = await import('./page-judgment.mjs');
  const run = await pj.judgePages(ROOT, jcfg);
  for (const l of pj.judgmentLines(run)) console.log(l);
  if (run.why) { console.log(`NEXT: ${/control center/.test(run.why) ? 'build the control center (rms-design-system-engine --control-center), then judge the pages again' : 'nothing to judge: tell the person why, from the line above'}`); process.exit(run.screens?.length ? 0 : 2); }
  // The built control center shows the judgment at once, beside each screen's page review; its next build reads it too.
  const page = resolve(ROOT, controlCenterOf(jcfg)?.out ?? defaultPage(ROOT));
  if (run.screens.length && existsSync(page)) {
    try {
      const html = readFileSync(page, 'utf8').replace(/<script>window\.__dseShowroomJudged = [\s\S]*?<\/script>/, '');   // the last judgment written in, once
      const data = JSON.stringify(pj.judgedForPage(run)).replace(/</g, '\\u003c');
      writeFileSync(page, html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `<script>window.__dseShowroomJudged = ${data}; if (window.__dseShowroomJudge) window.__dseShowroomJudge(window.__dseShowroomJudged);</script></body>`));
      console.log(`   Shown beside each screen's page review in the control center → ${slashed(relative(ROOT, page))}#prototypes`);
    } catch { /* the next build shows it */ }
  }
  if (!run.screens.length && run.failed.some((f) => /control center/.test(f.why))) console.log('NEXT: build the control center (rms-design-system-engine --control-center), then judge the pages again');
  else console.log('NEXT: tell the person the decisions judged broken, each with its evidence and the sentence to check, from the lines above; they are advisory, judged by a model, and never fail a run. Say what it cost.');
  process.exit(0);
}

// ── --judge-a11y: the judgement criteria pre-sorted for a person (a11y-judgement.mjs) ──
// Only when asked: it spends the person's model tokens, through their own command (a11yJudgement.cmd, default
// claude -p, as the page judgement asks one). A model reads the words each component's own code shows - its headings
// and labels, its link words, its error messages - and marks the ones a person should look at first against the three
// criteria no machine settles (2.4.6, 3.3.3, 2.4.4). It never passes or fails a criterion: the row keeps the status
// the checks gave it. An answer is kept by the words and the rubric, so the same wording is never paid for twice.
if (process.argv.includes('--judge-a11y')) {
  let jcfg = {}; try { jcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup: its components are found in the code */ }
  const aj = await import('./a11y-judgement.mjs');
  const cs = await import('./component-source.mjs');
  // Each component with its own code: the file ds-config names for it, else the one the code reader finds.
  const found = cs.codeComponents(ROOT, jcfg);
  const named = jcfg.componentFiles ?? {};
  const list = [];
  for (const c of found) {
    const file = named[c.name] ?? c.file;
    if (!file) continue;
    let code; try { code = readFileSync(resolve(ROOT, file), 'utf8'); } catch { continue; }
    list.push({ name: c.name, code, file });
  }
  const only = process.argv.indexOf('--component') > 0 ? String(process.argv[process.argv.indexOf('--component') + 1] ?? '').split(',').map((x) => x.trim()).filter(Boolean) : null;
  const run = await aj.judgeA11y(ROOT, jcfg, only ? list.filter((c) => only.includes(c.name)) : list);
  console.log(`♿ ${aj.judgementLine(run)}`);
  for (const [name, c] of Object.entries(run.components)) {
    const look = (c.words ?? []).filter((w) => w.verdict !== 'fine');
    if (look.length) console.log(`   ${name}: ${look.map((w) => `"${w.text}" (${w.where}, WCAG ${w.sc}${w.verdict === 'unclear' ? ', unclear from the words alone' : ''}) - ${w.why}`).join('; ')}`);
  }
  for (const f of run.failed) console.log(`   ⚠️  ${f}`);
  console.log(`NEXT: tell the person which wordings to look at first, each with its criterion and why, from the lines above. They are a model's reading of the words, advisory: nobody has decided anything, and no criterion passes or fails on them. The control center lists them under each criterion once it is built (rms-design-system-engine --control-center).`);
  process.exit(0);
}

// ── --hear: what a real screen reader says on each component (screen-reader.mjs) ──
// Only when asked: it starts VoiceOver (a Mac) or NVDA (Windows), which speaks aloud, and opens a browser window in
// front. Each control of each component the control center draws is focused in turn, and what the reader said is held
// against what the browser says it should (its name, its role, its states). A measurement, advisory: the 4.1.2 row
// shows it and its status stays the checks'. A reader that cannot be driven yet is said, with what the person turns
// on; the engine never changes a setting of the computer.
if (process.argv.includes('--hear')) {
  let hcfg = {}; try { hcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the control center is found where it is written */ }
  const sr = await import('./screen-reader.mjs');
  const ck = await import('./checked.mjs');
  const at = process.argv.indexOf('--reader');
  const which = at > 0 ? String(process.argv[at + 1] ?? '').toLowerCase() : sr.readerFor();
  const only = process.argv.indexOf('--component') > 0 ? String(process.argv[process.argv.indexOf('--component') + 1] ?? '').split(',').map((x) => x.trim()).filter(Boolean) : null;
  const run = await sr.hearRun(ROOT, hcfg, { only, which, signature: (n) => ck.componentSignature(ROOT, hcfg, n, null) });
  console.log(`🔊 ${sr.heardLine(run)}`);
  for (const [name, c] of Object.entries(run.components)) {
    const apart = (c.lines ?? []).filter((l) => !l.ok);
    if (apart.length) console.log(`   ${name}: ${apart.map((l) => `${l.desc} - the browser says "${l.want}", ${run.reader.name} said "${l.said || '(nothing)'}": ${sr.missingLine(l.missing)}`).join(' · ')}`);
  }
  for (const f of run.failed) console.log(`   ⚠️  ${f}`);
  if (!run.reader) console.log('NEXT: tell the person why no screen reader ran and what they turn on or install, in their words, from the line above. Never change the setting yourself: it is a setting of their computer.');
  else console.log(`NEXT: tell the person what ${run.reader.name} said apart from what the browser says, each control with what it left out, from the lines above. It is a measurement of one reader on this computer, advisory: no criterion passes or fails on it. The control center shows it on each component's 4.1.2 row once it is built (rms-design-system-engine --control-center).`);
  process.exit(0);
}

// ── --apart: two tokens that hold one value and are two decisions (kept-apart.mjs) ──
// --apart <a>,<b> --reason "<why>" keeps the pair apart, a kept note under the check Kept apart: no merge is offered for
// it again while the note holds. --apart alone lists the pairs, the marks in Figma descriptions included. Taken back
// with --unkeep --match <a name>. Only the person keeps two tokens apart: the project's hooks ask otherwise.
if (process.argv.includes('--apart')) {
  const ka = await import('./kept-apart.mjs'), km = await import('./kept.mjs');
  const argOf = (flag) => { const i = process.argv.indexOf(flag); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  // The pair is the one argument after --apart, the two names joined by a comma: a CSS variable's name starts with --
  // too, so only the flags this command takes are read as flags.
  const FLAGS = new Set(['--reason', '--by', '--owner', '--said', '--component', '--project']);
  const next = process.argv[process.argv.indexOf('--apart') + 1];
  const names = next && !FLAGS.has(next) ? next.split(',').map((x) => x.trim()).filter(Boolean) : [];
  let dcfg = {};
  try { dcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* not set up: the names are taken as given */ }
  let vsnap = {};
  try { vsnap = JSON.parse(readFileSync(join(ROOT, dcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8')); } catch { /* no vars snapshot */ }
  if (!names.length) {
    const { pairs } = ka.apartPairs({ vars: vsnap, decisions: km.readKept(ROOT) });
    if (!pairs.length) console.log('No pair of tokens is kept apart yet. Keep one: rms-design-system-engine --apart <a>,<b> --reason "<why they are two decisions>", or say it in either one\'s description in Figma (kept apart from <the other>).');
    else for (const l of ka.apartLines(pairs)) console.log(l.replace(/^(\d+ pairs? of tokens) kept apart on purpose, never offered as one:$/, `Kept apart on purpose (${PROJECT.kept.now}, and the descriptions in Figma): $1, never offered as one.`));
    process.exit(0);
  }
  if (names.length !== 2 || names[0] === names[1]) { console.log('❌ --apart takes two token names: rms-design-system-engine --apart <a>,<b> --reason "<why they are two decisions>".'); process.exit(2); }
  const reason = argOf('--reason');
  if (!reason) { console.log('❌ A pair kept apart needs its reason: add --reason "<why they are two decisions>". Ask the person for it; never write one for them.'); process.exit(2); }
  // Each name is one the system has, a Figma variable or a variable the theme declares, so a slip is not kept for good.
  const squash = (x) => String(x).replace(/^--/, '').replace(/\/colou?r$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const known = new Set([...Object.values(vsnap.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.values(vsnap.primitives ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.keys(vsnap.sizing ?? {}), ...Object.keys(vsnap.typography ?? {}).map((n) => `typography/${n}/size`)].map(squash));
  for (const f of [dcfg.paths?.themeCSS ?? []].flat()) { try { for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/(--[\w-]+)\s*:/g)) known.add(squash(m[1])); } catch { /* no such file */ } }
  const unknown = known.size ? names.filter((n) => !known.has(squash(n))) : [];
  if (unknown.length) { console.log(`❌ ${unknown.join(' and ')} ${unknown.length === 1 ? 'is' : 'are'} no token of this system (not a Figma variable, not a variable the theme declares): check the name${unknown.length === 1 ? '' : 's'}.`); process.exit(2); }
  const by = (await import('./decided-by.mjs')).decidedBy(ROOT);
  let added;
  try { added = ka.recordApart(ROOT, names[0], names[1], { reason, by, owner: argOf('--owner'), said: _argValue('--said') }); }
  catch (e) { console.log(`❌ Not kept apart: ${String(e.message).replace(/^a kept difference needs a reason that says why: /, '')}. Ask the person for the reason in their words; never write one for them.`); process.exit(2); }
  console.log(`✓ Kept apart on purpose: ${added[0].what}, in ${PROJECT.kept.now}.`);
  { const n = (await import('./decided-by.mjs')).byNote(by); if (n) console.log(n); }
  console.log(`   • ${km.keptLine(added[0])}`);
  console.log('   No merge is offered for the pair again while the note holds. Take it back with --unkeep --match <one of the names>.');
  if (await sendDecisions('kept') == null) console.log(`NEXT: commit ${PROJECT.kept.now} when the person asks, then run rms-design-system-engine`); else console.log('NEXT: run rms-design-system-engine');
  process.exit(0);
}

// ── --keep / --unkeep: a difference the team decided to keep (kept.mjs) ──
// --truth figma|code|split|docs, on its own: which source is right when Figma, the code and the docs disagree, the
// team's one answer, kept in ds-config.json (truth.mjs). With --keep, --truth decides that one kept difference instead.
if (process.argv.includes('--truth') && !process.argv.includes('--keep') && !process.argv.includes('--unkeep')) {
  const tr = await import('./truth.mjs');
  const i = process.argv.indexOf('--truth'), want = String(process.argv[i + 1] ?? '').toLowerCase();
  const file = join(ROOT, 'ds-config.json');
  let tcfg; try { tcfg = JSON.parse(readFileSync(file, 'utf8')); } catch { console.log('❌ ds-config.json not found: set the project up first (rms-design-system-engine --init).'); process.exit(2); }
  if (!want || want.startsWith('--')) { const t = tr.truthOf(tcfg); console.log(`Which one is right: ${tr.truthSaid(t)}${t.why && !(t.decided && !t.evidence) ? ` (${t.why})` : ''}.`); process.exit(0); }
  if (!tr.TRUTHS.includes(want)) { console.log(`❌ --truth is ${tr.TRUTHS.join(', ')}.`); process.exit(2); }
  const { writeInProject } = await import('./read-only.mjs');
  writeInProject(ROOT, 'ds-config.json', JSON.stringify({ ...tcfg, truth: want }, null, 2) + '\n');
  console.log(`✅ Saved: ${tr.truthSaid({ truth: want, decided: true })}. The next audit says, for every difference, which side changes.`);
  process.exit(0);
}

// --keep --match <words> [--component <name>] --reason "<why>" [--owner "<name>"] [--truth figma|code] [--review <date|90d>]
// keeps the open differences of the last full audit that match, each with why, who and when; they never fail a run
// again while their values stay as they are. --keep alone lists the decisions. --unkeep --match <words> takes some back.
// Only the person keeps a difference: the project's hooks ask otherwise.
if (process.argv.includes('--keep') || process.argv.includes('--unkeep')) {
  const undo = process.argv.includes('--unkeep');
  const argOf = (flag) => { const i = process.argv.indexOf(flag); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  const words = (await import('./known-flags.mjs')).matchWords(process.argv.slice(2));
  const components = (argOf('--component') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const component = components.length ? components : null;
  const km = await import('./kept.mjs');
  const file = PROJECT.kept.now;
  if (undo) {
    if (!words.length && !component) { console.log('Usage: rms-design-system-engine --unkeep --match <words> [--component <name>]: takes back the kept differences that match.'); process.exit(2); }
    const gone = km.dropKept(ROOT, (d) => km.pick([d], { component, words }).length > 0);
    if (!gone.length) { console.log(`No kept difference matches${component ? ` in ${component.join(', ')}` : ''}${words.length ? ` "${words.join(', ')}"` : ''}.`); process.exit(1); }
    console.log(`✓ ${gone.length} difference${gone.length === 1 ? '' : 's'} no longer kept: the next audit lists ${gone.length === 1 ? 'it' : 'them'} as open again.`);
    for (const d of gone) console.log(`   • ${km.keptLine(d)}`);
    if (await sendDecisions('kept') == null) console.log(`NEXT: commit ${file} when the person asks, then run rms-design-system-engine`); else console.log('NEXT: run rms-design-system-engine');
    process.exit(0);
  }
  const all = km.readKept(ROOT);
  if (!words.length && !component) {
    if (!all.length) console.log(`No difference is kept on purpose yet. Keep one: rms-design-system-engine --keep --match <words> [--component <name>] --reason "<why>".`);
    else { console.log(`Kept on purpose (${file}): ${all.length}`); for (const d of all) console.log(`   • ${km.keptLine(d)}`); }
    process.exit(0);
  }
  const reason = argOf('--reason');
  if (!reason) { console.log('❌ A kept difference needs its reason: add --reason "<why the team keeps it>". Ask the person for it; never write one for them.'); process.exit(2); }
  const truth = argOf('--truth');
  if (truth && !['figma', 'code'].includes(truth)) { console.log('❌ --truth is figma or code: the side that is right.'); process.exit(2); }
  const reviewArg = argOf('--review'), review = reviewArg ? km.reviewDate(reviewArg) : null;
  if (reviewArg && !review) { console.log(`❌ --review ${reviewArg}: a date (2027-01-31) or a span from today (90d, 6m, 1y).`); process.exit(2); }
  let records = null;
  try { records = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'findings.json'), 'utf8')).findings ?? null; } catch { /* no full audit yet */ }
  // Behaviour a component writes by hand that an installed library gives (own-behaviour.mjs) is kept the same way: its
  // own, on purpose, with the reason, and the advice leaves it out from then on.
  let behaviour = [];
  try { const ob = await import('./own-behaviour.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour = (await ob.ownBehaviourOf(ROOT, kcfg)).findings.map((f) => ({ check: ob.KEPT_CHECK, what: ob.keptWhat(f), component: f.component })); } catch { /* nothing to read */ }
  // A component's custom property set from one of another job (var-roles.mjs) is kept the same way, by its name.
  try { const vr = await import('./var-roles.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...(await import('./raw-census.mjs')).censusOf(ROOT, kcfg).files.flatMap((f) => f.findings).filter((x) => x.kind === 'role').map((x) => ({ check: vr.KEPT_CHECK, what: vr.keptWhat({ name: x.prop, uses: x.uses }), component: null }))); } catch { /* nothing to read */ }
  // A token taken out, or its deprecation changed, since the last release (token-removals.mjs), on purpose.
  try { const tr = await import('./token-removals.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...(await tr.tokenRemovals(ROOT, kcfg)).findings.map((f) => ({ check: tr.KEPT_CHECK, what: tr.keptWhat(f), component: null }))); } catch { /* nothing to read */ }
  // A new use of a token on its way out (token-leaving.mjs), on purpose.
  try { const tl = await import('./token-leaving.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...(await tl.tokenLeaving(ROOT, kcfg)).findings.map((f) => ({ check: tl.KEPT_CHECK, what: tl.keptWhat(f), component: null }))); } catch { /* nothing to read */ }
  // A token a variation sets outside its list, or otherwise than the base does (variation-lists.mjs), on purpose.
  try { const vl = await import('./variation-lists.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...(await vl.variationsOf(ROOT, kcfg)).findings.map((f) => ({ check: vl.KEPT_CHECK, what: vl.keptWhat(f), component: null }))); } catch { /* nothing to read */ }
  // A passage held back from agents (planted-text.mjs), read by a person and handed on again.
  try { const pt = await import('./planted-text.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...(await pt.plantedText(ROOT, kcfg)).open.map((f) => ({ check: pt.KEPT_CHECK, what: pt.keptWhat(f), component: null }))); } catch { /* nothing to read */ }
  // A decision that no longer holds as it was made (decision-check.mjs), looked at and kept as it is.
  try { const dk = await import('./decision-check.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...dk.checkDecisions(ROOT, kcfg).found.map((f) => ({ id: f.id, check: f.check, what: f.what, component: f.component ?? null }))); } catch { /* the system's facts are not readable yet */ }
  // A copy of a component in a product that nothing records (unrecorded.mjs) is recorded the same way, by its file.
  try { const ur = await import('./unrecorded.mjs'); let kcfg = {}; try { kcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* read as it is */ } behaviour.push(...ur.keepable(await ur.projectUnrecorded(ROOT, kcfg))); } catch { /* nothing to read */ }
  if (!records && !behaviour.length) { console.log('❌ No full audit yet: run rms-design-system-engine first, then keep the differences it lists.'); process.exit(2); }
  const open = [...(records ?? []).filter((r) => r.difference).map((r) => ({ check: r.check, what: r.evidence, component: r.component ?? null })), ...behaviour];
  const chosen = km.pick(open, { component, words });
  if (!chosen.length) {
    const near = km.pick(open, { component });
    console.log(`❌ No open difference${component ? ` in ${component.join(', ')}` : ''} matches${words.length ? ` "${words.join(', ')}"` : ''} in the last full audit.`);
    for (const x of near.slice(0, 10)) console.log(`   • ${x.check}: ${x.what}`);
    process.exit(1);
  }
  const by = (await import('./decided-by.mjs')).decidedBy(ROOT);
  let added;
  try { added = km.recordKept(ROOT, chosen, { reason, by, owner: argOf('--owner'), truth, review, said: _argValue('--said') }); }
  catch (e) { console.log(`❌ Not kept: ${String(e.message).replace(/^a kept difference needs a reason that says why: /, '')}. Ask the person for the reason in their words; never write one for them.`); process.exit(2); }
  console.log(`✓ Kept on purpose: ${added.length} difference${added.length === 1 ? '' : 's'}, in ${file}.`);
  { const n = (await import('./decided-by.mjs')).byNote(by); if (n) console.log(n); }
  for (const d of added) console.log(`   • ${km.keptLine(d)}`);
  console.log('   While the values stay as they are, they never fail a run and the differences list and the control center show them as kept, with the reason. When a value changes, the difference is open again.');
  if (await sendDecisions('kept') == null) console.log(`NEXT: commit ${file} when the person asks, then run rms-design-system-engine`); else console.log('NEXT: run rms-design-system-engine');
  process.exit(0);
}

// ── --wrong / --unwrong: a finding that should never have been raised (wrong.mjs) ──
// --wrong --match <words> [--component <name>] --why "<what the check misread>" [--by "<name>"] marks the findings of
// the last full audit that match as wrong, each with why, who and when. They are not hidden: each is a case its check
// must pass, and every run says which it still raises. --wrong alone lists them; --unwrong --match <words> takes some
// back. Only the person says a finding is wrong: the project's hooks ask otherwise.
if (process.argv.includes('--wrong') || process.argv.includes('--unwrong')) {
  const undo = process.argv.includes('--unwrong');
  const argOf = (flag) => { const i = process.argv.indexOf(flag); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  const words = (await import('./known-flags.mjs')).matchWords(process.argv.slice(2));
  const components = (argOf('--component') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const component = components.length ? components : null;
  const km = await import('./kept.mjs'), wr = await import('./wrong.mjs');
  const line = (m) => `${m.check}: ${m.what}${m.component ? ` (${m.component})` : ''} - ${m.why}${m.by ? `, ${m.by}` : ''}${m.at ? `, ${String(m.at).slice(0, 10)}` : ''}`;
  if (undo) {
    if (!words.length && !component) { console.log('Usage: rms-design-system-engine --unwrong --match <words> [--component <name>]: takes back the marks that match.'); process.exit(2); }
    const gone = wr.dropWrong(ROOT, (m) => km.pick([m], { component, words }).length > 0);
    if (!gone.length) { console.log(`No finding marked wrong matches${component ? ` in ${component.join(', ')}` : ''}${words.length ? ` "${words.join(', ')}"` : ''}.`); process.exit(1); }
    console.log(`✓ ${gone.length} mark${gone.length === 1 ? '' : 's'} taken back.`);
    for (const m of gone) console.log(`   • ${line(m)}`);
    console.log(`NEXT: commit ${wr.WRONG_FILE} when the person asks`);
    process.exit(0);
  }
  if (!words.length && !component) {
    const all = wr.readWrong(ROOT);
    if (!all.length) console.log('No finding is marked wrong. Mark one: rms-design-system-engine --wrong --match <words> [--component <name>] --why "<what the check misread>".');
    else { console.log(`Marked wrong (${wr.WRONG_FILE}): ${all.length}`); for (const m of all) console.log(`   • ${line(m)}`); }
    process.exit(0);
  }
  const why = argOf('--why');
  if (!why) { console.log('❌ A finding marked wrong needs why: add --why "<what the check misread>". Ask the person for it; never write one for them.'); process.exit(2); }
  let records = null;
  try { records = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'findings.json'), 'utf8')).findings ?? null; } catch { /* no full audit yet */ }
  if (!records) { console.log('❌ No full audit yet: run rms-design-system-engine first, then mark the findings it lists.'); process.exit(2); }
  const found = records.map((r) => ({ check: r.check, what: r.evidence, component: r.component ?? null }));
  const chosen = km.pick(found, { component, words });
  if (!chosen.length) {
    console.log(`❌ No finding${component ? ` in ${component.join(', ')}` : ''} matches${words.length ? ` "${words.join(', ')}"` : ''} in the last full audit.`);
    for (const x of km.pick(found, { component }).slice(0, 10)) console.log(`   • ${x.check}: ${x.what}`);
    process.exit(1);
  }
  const by = (await import('./decided-by.mjs')).decidedBy(ROOT);
  const added = wr.recordWrong(ROOT, chosen, { why, by });
  console.log(`✓ Marked wrong: ${added.length} finding${added.length === 1 ? '' : 's'}, in ${wr.WRONG_FILE}.`);
  for (const m of added) console.log(`   • ${line(m)}`);
  console.log('   Not hidden: each is a case its check must pass, and every run says whether it still raises it.');
  console.log(`NEXT: commit ${wr.WRONG_FILE} when the person asks`);
  process.exit(0);
}

// ── --lesson / --lessons / --lesson-answer / --unlesson: a correction becomes the strongest guard that holds it ──
// --lesson "<what was wrong>" --why "<reason>" [--component <name>] [--rule "<the sentence>"] keeps what a person
// corrected, with who and when, and proposes it in the strongest form that can hold it: a check, else a step in the
// agent rules, else a rule for the guidelines. --lesson --edit <n> --why "<reason>" confirms one of the lines an agent
// wrote that a person changed since. --lessons lists every lesson, the rules repeated findings propose and the
// corrections waiting. --lesson-answer <id> yes|no is the person's answer: a yes writes the guard where it belongs.
// A yes needs the proposal's evidence (the cases it was seen in). A no with --would-accept more|new|narrower (and --why,
// and --rule for the narrower words) holds it until that is there, and it comes back saying what changed since.
// A yes says where it holds and the nearest case where it must not (--where, --except), and is refused while it asks the
// opposite of one kept for the same place: --instead-of <id> or --join <id> --rule "<both>" settles it. --one-off with a no
// keeps it as the exception it was. --lesson-place <id> --where --except narrows or widens a kept one. --retire <id>
// takes one out of use without losing it (no: keep it on).
// --unlesson <id> takes one back, and --unlesson --edit <n> takes a changed line off the list as no correction. Only the
// person teaches a lesson or answers one: the project's hooks ask otherwise.
if (['--lesson', '--lessons', '--lesson-answer', '--lesson-place', '--retire', '--unlesson'].some((f) => process.argv.includes(f))) {
  const ls = await import('./lessons.mjs');
  let lcfg = {}; try { lcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* no setup yet: a lesson is kept all the same */ }
  const argOf = (flag) => { const i = process.argv.indexOf(flag); return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
  const components = ls.componentNamesOf(ROOT, lcfg);
  const by = (await import('./decided-by.mjs')).decidedBy(ROOT);
  const FORM = ls.FORMS;
  // Every --where and --except given, in the person's words.
  const allOf = (flag) => process.argv.flatMap((x, i) => (x === flag && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? [process.argv[i + 1]] : []));
  const where = allOf('--where').length ? allOf('--where') : null, except = allOf('--except').length ? allOf('--except') : null;
  // What the comparison of two lessons reads: the system's props and tokens, and the decisions already made.
  const kept = async () => { try { const it = await import('./intent-truth.mjs'), dl = await import('./decisions.mjs'); return { facts: it.systemFacts(ROOT, lcfg, { record: false }), decisions: dl.gatherDecisions(ROOT).all }; } catch { return { facts: null, decisions: [] }; } };
  // A guard tried on the screens and prototypes already built, before anyone answers for it.
  const tried = async (guard, holds) => { if (!guard) return null; try { return ls.tryGuard(guard, (await import('./usage-map.mjs')).productFiles(ROOT, lcfg), { holds }); } catch { return ls.tryGuard(guard, [], { holds }); } };
  const toEveryone = async () => {
    const ar = await import('./agent-rules.mjs'), files = ar.filesWithRules(ROOT);
    for (const f of files) { const w = ar.writeRules(ROOT, f, { steps: ls.agentSteps(ROOT) }); console.log(`   ${w.done === 'unchanged' ? 'already in' : 'written into'} ${f}, with the engine's rules`); }
    return files;
  };
  if (process.argv.includes('--retire') || process.argv.includes('--lesson-place')) {
    const retire = process.argv.includes('--retire'), id = argOf(retire ? '--retire' : '--lesson-place');
    if (!id || (!retire && !where && !except)) { console.log(retire ? 'Usage: rms-design-system-engine --retire <id> [no] [--why "<reason>"]: takes a kept lesson out of use without losing it, or with no, keeps it on.' : 'Usage: rms-design-system-engine --lesson-place <id> [--where "<place>"|everywhere] [--except "<the case it leaves>"]: changes where a kept lesson holds.'); process.exit(2); }
    const may = (await import('./writes.mjs')).mayWrite(lcfg, 'engine').answer === 'no' ? 'no' : 'yes';
    try {
      if (retire && String(process.argv[process.argv.indexOf('--retire') + 2] ?? '').toLowerCase() === 'no') {
        ls.keepLesson(ROOT, id, { by });
        console.log(`✓ ${id} stays in use, and is offered for retirement again only after another ${ls.RETIRE_DAYS} days with nothing matching it.`);
      } else if (retire) {
        const x = ls.retireLesson(ROOT, id, { cfg: lcfg, by, why: argOf('--why'), may });
        console.log(`✓ ${id} retired: it guards nothing from now on, it stays in ${ls.LESSONS_FILE}, and it is offered for a second look when its case comes back.`);
        for (const f of x.wrote) console.log(`   its guard is off in ${f}`);
        await toEveryone();
      } else {
        const x = ls.placeLesson(ROOT, id, { where, except, components, cfg: lcfg, by, may, ...(await kept()) });
        console.log(`✓ ${id} now holds ${(await import('./holds-where.mjs')).holdsSaid(x.holds)}.`);
        for (const f of x.wrote) console.log(`   written into ${f}`);
        if (x.form === 'agent') await toEveryone();
        if (x.form === 'guideline' && x.wide) { const d = await ruleOnLayer(lcfg, { text: ls.placedText(x), component: x.lesson?.component ?? null, what: `lesson ${id}`, slug: 'lesson', only: ['commit', 'merge-request'].filter((h) => process.argv.includes('--' + h)) }); if (d.plan) ls.noteWritten(ROOT, id, `${d.plan.file} (a draft on ${d.plan.page})`); }
      }
    } catch (e) { console.log(`❌ ${e.message}${e.clash ? '' : ' (--lessons lists them).'}`); process.exit(2); }
    if (await sendDecisions() == null) console.log(`NEXT: commit ${ls.LESSONS_FILE} when the person asks`); else console.log('NEXT: none');
    process.exit(0);
  }
  const fresh = ls.sweepCorrections(ROOT);
  if (process.argv.includes('--unlesson') && argOf('--edit')) {
    // A changed line that was no correction (a rename, a refactor): taken off the list, never a lesson.
    const c = ls.takeCorrection(ROOT, argOf('--edit'));
    if (!c) { console.log(`No correction ${argOf('--edit')} (--lessons lists them).`); process.exit(1); }
    console.log(`✓ Not a correction: ${c.file}: \`${c.text}\` is off the list.`);
    console.log('NEXT: none');
    process.exit(0);
  }
  if (process.argv.includes('--unlesson')) {
    const id = argOf('--unlesson');
    if (!id) { console.log('Usage: rms-design-system-engine --unlesson <id>: takes a lesson back, with its answer (the guard it wrote stays where it is; take that out by hand).'); process.exit(2); }
    const gone = ls.dropLessons(ROOT, (l) => l.id === id);
    if (!gone.length) { console.log(`No lesson is called ${id} (--lessons lists them).`); process.exit(1); }
    console.log(`✓ Lesson ${id} taken back: ${gone[0].what}`);
    if (await sendDecisions() == null) console.log(`NEXT: commit ${ls.LESSONS_FILE} when the person asks`); else console.log('NEXT: none');
    process.exit(0);
  }
  if (process.argv.includes('--lesson-answer')) {
    const at = process.argv.indexOf('--lesson-answer'), id = process.argv[at + 1], ans = String(process.argv[at + 2] ?? '').toLowerCase();
    const accepts = Object.keys(ls.WOULD_ACCEPT).join('|');
    if (!id || id.startsWith('--') || !['yes', 'no'].includes(ans)) { console.log(`Usage: rms-design-system-engine --lesson-answer <id> yes|no [--where "<where it holds>"] [--except "<the nearest case where it must not>"] [--rule "<the sentence, in the person's words>"]. A yes needs both places. With a no, --one-off keeps it as the exception it was, and --would-accept ${accepts} [--why "<their reason>"] says what would get it accepted. --lessons lists each lesson and what it would become.`); process.exit(2); }
    const wouldAccept = process.argv.includes('--would-accept') ? argOf('--would-accept') : null;
    if (process.argv.includes('--would-accept') && (ans !== 'no' || !ls.WOULD_ACCEPT[wouldAccept])) { console.log(`❌ --would-accept goes with a no, and is one of ${accepts}: more (more cases than now), new (a case of a kind not seen yet), narrower (a narrower wording, given with --rule "<the words they would accept>").`); process.exit(2); }
    const { mayWrite } = await import('./writes.mjs');
    const may = mayWrite(lcfg, 'engine');
    let r, tr = null;
    try {
      const p = ans === 'yes' ? ls.proposalFor(ROOT, id, { components, authored: lcfg.contracts?.authored }) : null;
      const system = ans === 'yes' ? await kept() : {};
      if (p?.proposal?.guard && !argOf('--join')) tr = await tried(p.proposal.guard, ls.placeOfProposal({ lesson: p.lesson, proposal: p.proposal, where, except, components }));
      r = ls.answerProposal(ROOT, id, ans, { components, cfg: lcfg, by, rule: argOf('--rule'), may: may.answer === 'no' ? 'no' : 'yes', wouldAccept, because: argOf('--why'), where, except, insteadOf: argOf('--instead-of'), join: argOf('--join'), oneOff: process.argv.includes('--one-off'), tried: tr, ...system });
    } catch (e) {
      console.log(`❌ ${e.message}${e.clash ? '' : ' (--lessons lists them).'}`);
      if (e.clash) console.log('NEXT: show the person both, side by side, and ask which way out they want. Never choose for them.');
      process.exit(2);
    }
    if (ans === 'no') {
      if (r.oneOff) console.log(`✓ ${id} kept as a one-off: it guards nothing, and it is not proposed again unless its case comes back.`);
      else if (r.wouldAccept) {
        console.log(`✓ ${id} turned down. It is held until there is ${ls.heldUntil({ answer: 'no', wouldAccept: r.wouldAccept })}, and then it comes back saying what changed.`);
        console.log(`   It rests on ${r.evidence.count} case${r.evidence.count === 1 ? '' : 's'} now${r.evidence.cases.length ? `: ${ls.evidenceSaid(r.evidence.cases)}` : ''}.`);
      } else {
        console.log(`✓ ${id} answered no: it stays a lesson, shown with the decisions, and is not proposed again.`);
        console.log(`   To say what would get it accepted, answer no again with --would-accept ${accepts}.`);
      }
      if (await sendDecisions() == null) console.log(`NEXT: commit ${ls.LESSONS_FILE} when the person asks`); else console.log('NEXT: none');
      process.exit(0);
    }
    console.log(`✅ ${id} answered yes: ${FORM[r.proposal.form].said}, ${r.proposal.text}`);
    console.log(`   It rests on ${r.evidence.count} case${r.evidence.count === 1 ? '' : 's'}: ${ls.evidenceSaid(r.evidence.cases)}.`);
    console.log(`   It holds ${(await import('./holds-where.mjs')).holdsSaid(r.holds)}.`);
    for (const l of tr ? ls.triedLines(tr) : []) console.log(l);
    for (const o of r.retired) console.log(`   ${o} is retired: kept, and off.`);
    if (r.next === 'narrow') console.log(`   Kept for that place. Every agent is given it once the same case comes back, or when the person widens it: --lesson-place ${id} --where everywhere`);
    if (r.blocked) console.log(`   ℹ️  Not written: ${r.blocked}. The guard to write: ${r.proposal.place}.`);
    for (const f of r.wrote) console.log(`   written into ${f} (${r.proposal.place})${r.proposal.form === 'check' ? ': the edit check holds it from the next edit' : ''}`);
    if (r.next === 'agent-rules') {
      const files = await toEveryone();
      if (files.length) ls.noteWritten(ROOT, id, files);
      console.log(`   Agents in Claude Code are told it with every request this project's hooks route.${files.length ? '' : ' An agent with no hooks reads it once the engine\'s rules are in its instruction file: rms-design-system-engine --agent-rules shows them, and --agent-rules --write puts them there when the person says yes.'}`);
    }
    if (r.next === 'draft') {
      const d = await ruleOnLayer(lcfg, { text: ls.placedText({ text: r.proposal.text, holds: r.holds }), component: r.lesson?.component ?? null, what: `lesson ${id}`, slug: 'lesson', only: ['commit', 'merge-request'].filter((h) => process.argv.includes('--' + h)) });
      if (d.none) console.log('   No intent layer is read here, so the rule is kept in the lessons file: the control center shows it with the decisions, DECISIONS.md lists it, and agents are given it. With an intent layer (ds-config.json → intentLayer) it is drafted on its page for the team to approve.');
      if (d.plan) ls.noteWritten(ROOT, id, `${d.plan.file} (a draft on ${d.plan.page})`);
    }
    await followLayer(lcfg);
    if (await sendDecisions() == null) console.log(`NEXT: commit ${ls.LESSONS_FILE}${r.wrote.length ? ` and ${r.wrote.join(', ')}` : ''} when the person asks`); else console.log('NEXT: none');
    process.exit(0);
  }
  const what = argOf('--lesson'), edit = argOf('--edit');
  if (process.argv.includes('--lessons') || (!what && !edit)) {
    const view = ls.projectLessons(ROOT, lcfg);
    const lines = ls.lessonsLines(view);
    if (fresh.length) console.log(`✏️  ${fresh.length} line${fresh.length === 1 ? '' : 's'} an agent wrote ${fresh.length === 1 ? 'was' : 'were'} changed by someone else since.`);
    if (!lines.length) { console.log('No lesson yet. Keep one when a person corrects what an agent made: rms-design-system-engine --lesson "<what was wrong>" --why "<their reason>" [--component <name>].'); console.log('NEXT: none'); process.exit(0); }
    for (const l of lines) console.log(l);
    // What keeps coming back over the last month, and which guard let its fault through (repeats.mjs).
    const { repeatLines } = await import('./repeats.mjs');
    for (const l of repeatLines(view)) console.log(l);
    const waiting = view.lessons.filter((l) => !l.answer).length + view.proposed.length;
    console.log(waiting || view.corrections.length
      ? `NEXT: ${waiting ? 'ask the person yes or no for each proposal, saying what it rests on (seen in) and where its yes writes it, and ask for a yes where it holds and the nearest case where it must not (--where, --except), for a no what would get it accepted; record it with --lesson-answer <id> yes|no (a no with --would-accept more|new|narrower and --why "<their reason>")' : ''}${waiting && view.corrections.length ? '; ' : ''}${view.corrections.length ? 'ask the person whether each changed line was a correction and why; keep it with --lesson --edit <n> --why "<their reason>", or take it off with --unlesson --edit <n>' : ''}. Never answer for them.`
      : 'NEXT: none');
    process.exit(0);
  }
  const why = argOf('--why');
  let c = null;
  if (edit) { c = ls.pendingCorrections(ROOT)[Number(edit) - 1] ?? null; if (!c) { console.log(`❌ No correction ${edit} (--lessons lists them).`); process.exit(2); } }
  if (!why) { console.log('❌ A lesson needs why: add --why "<the person\'s reason>". Ask them for it; never write one for them.'); process.exit(2); }
  const component = argOf('--component');
  const { lesson, back } = ls.recordLesson(ROOT, { what: what ?? ls.correctionWhat(c), why, component, source: c ? 'edit' : 'said', from: c?.file ?? null, rule: argOf('--rule'), holds: where || except ? { ...(await import('./holds-where.mjs')).holdsFrom({ where: where ?? [], except: except ?? [] }, components), ...(where && (await import('./holds-where.mjs')).holdsFrom({ where }, components).in.length === 0 ? { wide: true } : {}) } : null, edit: c ? { file: c.file, text: c.text, now: c.now ?? null } : null }, { by });
  if (c) ls.takeCorrection(ROOT, c.n);
  const view = ls.projectLessons(ROOT, lcfg);
  const mine = view.lessons.find((l) => l.id === lesson.id);
  if (back) {
    console.log(`🔁 ${lesson.id} came back: ${lesson.what}`);
    if (mine?.retired) { console.log(`   It was retired on ${String(mine.retired.at).slice(0, 10)}. Its case is back, so it is due a second look.`); console.log(`NEXT: ask the person whether to keep it again (--lesson-answer ${lesson.id} yes) or leave it retired`); process.exit(0); }
    if (mine?.became?.form === 'agent' && !mine.holds?.wide && mine.holds) { console.log('   The same case came back, so every agent is given it now:'); await toEveryone(); }
    console.log(mine?.became ? `   Its guard was ${FORM[mine.became.form].said}: ${mine.became.text} (${mine.became.place}), and it did not hold.` : '   It has no guard yet.');
    console.log(mine?.became ? 'NEXT: tell the person which guard did not hold; when a stronger one fits, record the lesson again in other words with --rule' : `NEXT: ask the person yes or no to ${FORM[mine.proposal.form].said}: ${mine.proposal.text} (${mine.proposal.place}); record it with --lesson-answer ${lesson.id} yes|no`);
    process.exit(0);
  }
  console.log(`🧠 Lesson ${lesson.id} kept, in ${ls.LESSONS_FILE}: ${lesson.what}`);
  console.log(`   why: ${lesson.why}${lesson.by ? ` (${lesson.by})` : ''}`);
  console.log(`   The strongest form that holds it: ${FORM[mine.proposal.form].said}. ${mine.proposal.text}`);
  console.log(`   A yes writes it into ${mine.proposal.place}.`);
  const at = ls.placeOfProposal({ lesson, proposal: mine.proposal, components }), unsaid = ls.missingPlace(at);
  if (at.in.length) console.log(`   It starts where it was said: ${(await import('./holds-where.mjs')).holdsSaid(at)}.`);
  { const t = await tried(mine.proposal.guard, at); if (t) for (const l of ls.triedLines(t)) console.log(l); }
  if (process.argv.includes('--one-off')) {
    ls.answerProposal(ROOT, lesson.id, 'no', { components, cfg: lcfg, by, oneOff: true });
    console.log('   Kept as a one-off: it guards nothing, and it is not proposed again unless its case comes back.');
    if (await sendDecisions() == null) console.log(`NEXT: commit ${ls.LESSONS_FILE} when the person asks`); else console.log('NEXT: none');
    process.exit(0);
  }
  console.log(`NEXT: ask the person yes or no to holding it as ${FORM[mine.proposal.form].said}, saying where its yes writes it${unsaid.length ? `, and for a yes ask ${unsaid.join(' and ')}` : ''}; record it with --lesson-answer ${lesson.id} yes|no (with --rule "<their words>" for a step or a rule). Never answer for them.`);
  process.exit(0);
}

// ── --checked <component> <criterion>: a person checked a WCAG criterion by hand ──
// Recorded with the component as it is now (checked.mjs): the control center shows it Done, by whom and when, until the
// component changes. --unchecked takes one back. Only the person marks a check; the project's hooks ask otherwise.
if (process.argv.includes('--checked') || process.argv.includes('--unchecked')) {
  const undo = process.argv.includes('--unchecked');
  const at = process.argv.indexOf(undo ? '--unchecked' : '--checked');
  const [component, sc] = process.argv.slice(at + 1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--by' && all[i - 1] !== '--with');
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { WCAG22 } = await import('./wcag21.mjs');
  const byPerson = WCAG22.filter((k) => k.person);
  if (!component || !sc) {
    console.log(`Usage: rms-design-system-engine ${undo ? '--unchecked' : '--checked'} <component> <criterion> [--by "<name>"] [--with "<browser and screen reader>"]`);
    console.log(`   The criteria a person checks: ${byPerson.map((k) => `${k.sc} ${k.name}`).join(', ')}.`);
    process.exit(2);
  }
  const ck = await import('./checked.mjs');
  if (undo) {
    console.log(ck.removeCheck(ROOT, component, sc) ? `✓ ${component} ${sc} is to check again.` : `${component} ${sc} was not marked as checked.`);
    if (await sendDecisions() == null) console.log(`NEXT: commit ${PROJECT.checked.now} when the person asks`); else console.log('NEXT: none');
    process.exit(0);
  }
  const crit = byPerson.find((k) => k.sc === sc);
  if (!crit) { console.log(`❌ ${sc} is not a criterion a person checks by hand. Those are ${byPerson.map((k) => k.sc).join(', ')}.`); process.exit(2); }
  // A component the system has, as Figma or the code names it, in any case.
  const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
  const known = [...new Set([...Object.keys(readJ(ccfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json').components ?? {}),
    ...Object.keys(readJ(ccfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json')), ...Object.keys(ccfg.componentSelectors ?? {}), ...Object.keys(ccfg.componentFiles ?? {})])].filter((n) => n && !/^[_$]/.test(n));
  const name = known.find((n) => n === component) ?? known.find((n) => n.toLowerCase() === String(component).toLowerCase());
  if (!name) { console.log(`❌ ${component}: no component of that name in this system${known.length ? ` (${known.slice(0, 12).join(', ')}${known.length > 12 ? ', …' : ''})` : ''}.`); process.exit(2); }
  const { loadLocator } = await import('./component-locator.mjs');
  const cls = (await loadLocator(ROOT, ccfg)).classFor(name);
  const byAt = process.argv.indexOf('--by');
  const git = spawnSync('git', ['config', 'user.name'], { cwd: ROOT, encoding: 'utf8' });
  const by = (byAt > 0 && process.argv[byAt + 1]) || String(git.stdout ?? '').trim() || 'a person';
  // What it was checked with, as the person wrote it (a browser, a screen reader, both): a criterion read out loud is
  // only checked for the pair that read it, and the page says which. Left out when they do not say.
  const withAt = process.argv.indexOf('--with');
  const using = (withAt > 0 && process.argv[withAt + 1] && !process.argv[withAt + 1].startsWith('--')) ? process.argv[withAt + 1].trim() : null;
  const e = ck.recordCheck(ROOT, { component: name, sc, by, using, signature: ck.componentSignature(ROOT, ccfg, name, cls) });
  // Said, not measured: the record is this person's word that they looked, and the reply says so, as the control center
  // and anything drawn from the evidence do (checked.mjs TESTIMONY).
  console.log(`✓ ${name}, ${sc} ${crit.name}: ${ck.saidBy(e)}. Recorded as ${ck.TESTIMONY}; the control center shows it Done, on your word, until ${name} changes.`);
  { const n = (await import('./decided-by.mjs')).byNote(by === 'a person' ? null : by); if (n) console.log(n); }
  if (!using && /^(3\.1\.2|3\.3\.3|1\.2\.)/.test(sc)) console.log(`   It is read out loud, so say what read it next time: --with "Chrome 141 · VoiceOver".`);
  if (await sendDecisions() == null) console.log(`NEXT: commit ${PROJECT.checked.now} when the person asks, then rebuild the control center (rms-design-system-engine --control-center)`); else console.log('NEXT: rebuild the control center (rms-design-system-engine --control-center)');
  process.exit(0);
}

// Set when Figma rejects the credential itself (expired/revoked token), as opposed to
// the plan or scope gating an endpoint. Kept separate so the audit prescribes the right
// fix: a stale snapshot blamed on the plan hides a token that just needs reissuing.
let _figmaAuthFailed = null;   // 'expired' or 'invalid'
// The DS file's `version` id at the moment this run started, from
// GET /v1/files/:key?depth=1 - the ONE Figma endpoint that reports "has this file
// changed" on every plan. Compared
// against the `_figmaVersion` recorded in the vars snapshot, it answers the question
// snapshot AGE cannot: a snapshot captured an hour ago is stale the moment the
// designer touches the file, and until now nothing noticed until someone re-ran
// Phase 1 by hand. null when unfetched (no token / network error).
let _figmaFileVersion = null;
let _figmaFileModified = null;

let _figmaReason = null;   // the Figma file's latest named version, when a token is set
async function fetchFigmaFileVersion(fileKey, token) {
  if (!token || !fileKey) return;
  try {
    // depth=1 keeps the payload to the document node - no page or child traversal.
    const res = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}?depth=1`, {
      headers: { 'X-Figma-Token': token },
    });
    if (!res.ok) {
      if (res.status === 403 || res.status === 401) {
        const { tokenRefused } = await import('./figma-token-source.mjs');
        _figmaAuthFailed = await tokenRefused(res);
      }
      return;
    }
    const j = await res.json();
    _figmaFileVersion  = j.version ?? null;
    _figmaFileModified = j.lastModified ?? null;
  } catch { /* offline - leave null, gate reports "could not check" */ }
}

// Live DS component inventory - the set of COMPONENT_SET names plus standalone COMPONENT
// names (variants of a set are excluded; the set name represents them). Both /component_sets
// and /components work on every plan. Gate [1] diffs this against the
// structure snapshot's component keys so a component ADDED to the DS (a new `loader`) or
// REMOVED can never stay invisible just because the snapshot was captured with a partial
// component list - the failure mode where a whole new component slips through unaudited.
// null when unfetched (no token / network error): the check then reports "could not verify".
let _liveComponentNames = null;

async function fetchComponentInventory(fileKey, token, pageId, excludePages = null) {
  if (!token || !fileKey) return;
  // What Figma does not publish to its library is a building block of other components, not one of the system, so it
  // is no part of the inventory the snapshot is diffed against: else a block is reported as a component added to the
  // system, and its absence from the code as a gap (figma-capture.mjs → unpublished).
  const { unpublished, pageList, pageInventory } = await import('./figma-capture.mjs');
  const published = (names) => new Set([...names].filter((n) => !unpublished(n)));
  const skip = new Set(pageList(excludePages) ?? []), pages = (pageList(pageId) ?? []).filter((id) => !skip.has(id));
  try {
    const h = { 'X-Figma-Token': token };
    // Preferred: enumerate the DS components pages' top-level children via /nodes (figma.componentsPage, one id or a
    // list, figma.excludePages left out) - works on every plan and, unlike /component_sets, sees UNPUBLISHED components
    // (a DS file usually isn't published to a library, so /component_sets returns empty there).
    if (pages.length) {
      const nRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(pages.join(','))}&depth=1`, { headers: h });
      if (nRes.ok) {
        const { nodes } = await nRes.json();
        const names = pageInventory(nodes, pages);
        if (names.size) { _liveComponentNames = published(names); return; }
      }
    }
    // Fallback: published library endpoints (only populated for published DS files). The library keeps entries from
    // earlier publishes, so each one is read in the file as it is now (library-inventory.mjs).
    const csRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/component_sets`, { headers: h });
    if (!csRes.ok) return;
    const { meta: csMeta } = await csRes.json();
    // A component on a page figma.excludePages names is left out, as the capture leaves it.
    const kept = (x) => !skip.has(x?.containing_frame?.pageId);
    const sets = Object.values(csMeta?.component_sets ?? {}).filter(kept);
    let comps = [];
    const compRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/components`, { headers: h });
    if (compRes.ok) comps = Object.values((await compRes.json()).meta?.components ?? {}).filter(kept);
    const { libraryInventory, libraryNodeIds } = await import('./library-inventory.mjs');
    let live = {};
    for (const ids of libraryNodeIds(sets, comps)) {
      const r = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(ids.join(','))}&depth=0`, { headers: h }).catch(() => null);
      if (!r?.ok) { live = null; break; }
      for (const [id, n] of Object.entries((await r.json()).nodes ?? {})) live[id] = n?.document ? { type: n.document.type, name: n.document.name } : null;
    }
    const names = libraryInventory(sets, comps, live);
    if (names.size) _liveComponentNames = names;
  } catch { /* offline - leave null */ }
}

// ── ANSI helpers (available before config loads) ──────────────────────────────
const isTTY = process.stdout.isTTY;
const C = {
  bold:   s => isTTY ? `\x1b[1m${s}\x1b[0m`  : s,
  green:  s => isTTY ? `\x1b[32m${s}\x1b[0m` : s,
  red:    s => isTTY ? `\x1b[31m${s}\x1b[0m` : s,
  yellow: s => isTTY ? `\x1b[33m${s}\x1b[0m` : s,
  dim:    s => isTTY ? `\x1b[2m${s}\x1b[0m`  : s,
};

// ── --capture-code: capture the code side once (code-capture.mjs) and exit ────────
// The code equivalent of the Figma snapshots: every token as the browser and the CSS resolve it,
// per mode, with where it came from and how sure the reading is. Runs on its own, never as part
// of a normal audit run, so it changes no gate result.
// ── --guidelines <link>: add a pasted GitLab or Notion link, fetch it now, and exit ─────────
// People paste a link to their written guidelines into the chat; the agent runs this command. It
// records the link in ds-config.json (guidelines.source), fetches the page into its committed file
// right away, and says in plain words whether it worked and, if not, the one thing to fix. With no
// link it lists the links already set. Tokens stay in .env and are never asked for in the chat.
if (process.argv.includes('--guidelines') || process.argv.some((a) => a.startsWith('--guidelines='))) {
  const cfgPath = join(ROOT, 'ds-config.json');
  if (!existsSync(cfgPath)) { console.error('❌ ds-config.json not found. Run the first-time setup first (rms-design-system-engine --init).'); process.exit(1); }
  const conf = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const { parseGitlabUrl, fetchGitlabMarkdown, tokenAllowedFor } = await import('./gitlab-fetch.mjs');
  const { pageIdFromUrl, fetchNotionMarkdown } = await import('./notion-fetch.mjs');
  const { gitlabTargets, notionTargets } = await import('./intent-gen.mjs');
  const fg = await import('./doc-source-figma.mjs');
  const allLinks = _argValues('--guidelines').flatMap((v) => v.split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean);
  if (!allLinks.length) {
    const g = gitlabTargets(conf), n = notionTargets(conf), f = fg.figmaGuidelinesConfig(conf);
    console.log('\nGuidelines links in ds-config.json:');
    for (const t of n) console.log(`  Notion  ${t.url}  → ${t.file}`);
    for (const t of g) console.log(`  GitLab  ${t.url}  → ${t.file}`);
    if (f) console.log(`  Figma   ${f.url}  → ${f.out} (the library's guideline files)`);
    if (!n.length && !g.length && !f) console.log('  none yet. Paste a GitLab, Notion or Figma link: rms-design-system-engine --guidelines <link>');
    process.exit(0);
  }
  // A Figma design file's link: the library's own guideline files, which only an agent with Figma's MCP server reads.
  const figmaLinks = allLinks.filter((u) => /figma\.com\/(design|file)\//i.test(u));
  const links = allLinks.filter((u) => !figmaLinks.includes(u));
  if (figmaLinks.length) {
    const url = figmaLinks[figmaLinks.length - 1];
    const { figmaFileKeyOf, figmaMainKeyOf } = await import('./figma-link.mjs');
    const key = figmaMainKeyOf(url) ?? figmaFileKeyOf(url);
    const own = conf.figmaFileKey && (figmaMainKeyOf(conf.figmaFileKey) ?? figmaFileKeyOf(conf.figmaFileKey)) === key;
    const prev = conf.figmaGuidelines;
    conf.figmaGuidelines = own ? true : (prev && typeof prev === 'object' ? { ...prev, file: url } : url);
    writeFileSync(cfgPath, JSON.stringify(conf, null, 2) + '\n');
    const f = fg.figmaGuidelinesConfig(conf);
    console.log(`\n✅ Added the guideline files of the Figma library ${f.url}${own ? ' (the system\'s own file)' : ''}. Figma keeps them behind its own MCP server only, so they are read through an agent, then on every run from ${f.out}.`);
    if (!links.length) { console.log(`\nNEXT: ${fg.agentSteps(f.fileKey)}`); process.exit(0); }
  }
  let failed = 0;
  for (const url of links) {
    conf.guidelines ??= {}; conf.guidelines.source ??= {};
    let provider, file, md;
    if (parseGitlabUrl(url)) {
      provider = 'GitLab';
      const list = Array.isArray(conf.guidelines.source.gitlab) ? conf.guidelines.source.gitlab : conf.guidelines.source.gitlab ? [conf.guidelines.source.gitlab] : [];
      if (!list.some((e) => (typeof e === 'string' ? e : e?.url) === url)) list.push(url);
      conf.guidelines.source.gitlab = list;
      file = gitlabTargets(conf).find((t) => t.url === url).file;
      md = await fetchGitlabMarkdown(url, {});
    } else if (/notion\.(so|site)\//i.test(url) || pageIdFromUrl(url)) {
      provider = 'Notion';
      // One or several pages, like GitLab. The first link on a fresh project keeps the classic single
      // form (→ guidelines.sources[0]); a second link turns it into a list, the first keeping its file.
      const cur = conf.guidelines.source.notion;
      const same = (e) => (typeof e === 'string' ? e : e?.url) === url;
      if (!cur) { conf.guidelines.source.notion = url; if (!conf.guidelines.sources?.length) conf.guidelines.sources = ['guidelines.md']; }
      else if (typeof cur === 'string') { if (cur !== url) conf.guidelines.source.notion = [{ url: cur, file: conf.guidelines.sources?.[0] ?? 'guidelines.md' }, url]; }
      else { const list = Array.isArray(cur) ? cur : [cur]; if (!list.some(same)) list.push(url); conf.guidelines.source.notion = list; }
      file = notionTargets(conf).find((t) => t.url === url).file;
      md = await fetchNotionMarkdown(url, {});
    } else {
      console.log(`\n❌ ${url}\n   This is not a GitLab wiki page, a GitLab Markdown file, or a Notion page, so it was not added.`);
      failed++; continue;
    }
    writeFileSync(cfgPath, JSON.stringify(conf, null, 2) + '\n');
    if (md && md.trim()) {
      mkdirSync(dirname(join(ROOT, file)), { recursive: true });
      writeFileSync(join(ROOT, file), md);
      const title = md.match(/^#\s+(.+)$/m)?.[1] ?? file;
      console.log(`\n✅ Added and read "${title}" from ${provider} → ${file} (${md.split('\n').length} lines).`);
      console.log('   It is refreshed on every run, and each section headed with a component name goes into that component in the design intent.');
    } else {
      failed++;
      console.log(`\n⚠️  Added the ${provider} link, but the page could not be read yet. The link is saved and will be fetched on the next run once this is fixed:`);
      if (provider === 'GitLab') {
        const host = parseGitlabUrl(url).host;
        if (!process.env.GITLAB_TOKEN) console.log('   If the project is private, create a GitLab personal access token with the read_api scope and put it in this project\'s .env as GITLAB_TOKEN=... (never paste it into the chat).');
        if (!tokenAllowedFor(host)) console.log(`   This is a company GitLab (${host}), so also add GITLAB_HOST=${host} to .env.`);
        console.log('   Also check that the link opens for you in the browser.');
      } else {
        console.log('   Put a Notion integration secret in .env as NOTION_TOKEN=... and share the page with that integration.');
      }
    }
  }
  // The fix is the person's: a token goes into .env by their hand, never through the chat.
  console.log(failed ? `\nNEXT: tell the person the fix named above; they make it themselves (a token goes into .env by their hand: never ask for it in the chat). Once they say it is done, run rms-design-system-engine --guidelines ${links.join(' ')} again` : figmaLinks.length ? `\nNEXT: ${fg.agentSteps(fg.figmaGuidelinesConfig(conf).fileKey)}` : '\nNEXT: rms-design-system-engine   (every run refreshes these pages and folds them into the design intent)');
  process.exit(failed ? 1 : 0);
}

// ── --figma-guidelines [answer files…]: a Figma library's own guideline files, read into the intent layer ────────
// Only Figma's MCP server reads them (doc-source-figma.mjs), so with no file the agent is told what to read and where
// to save each answer; with the answers, they become the snapshot every run reads beside the other sources.
if (process.argv.includes('--figma-guidelines')) {
  const fg = await import('./doc-source-figma.mjs');
  const cfgPath = join(ROOT, 'ds-config.json');
  const conf = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
  const f = fg.figmaGuidelinesConfig(conf);
  if (!f) {
    console.log('\nNo Figma library is set for its guideline files. Paste the library\'s Figma link: rms-design-system-engine --guidelines <the Figma link>');
    console.log('\nNEXT: ask the person for the Figma link of the library whose guideline files to read, then run rms-design-system-engine --guidelines <the Figma link>');
    process.exit(0);
  }
  const at = process.argv.indexOf('--figma-guidelines');
  const files = process.argv.slice(at + 1).filter((a) => !a.startsWith('--')).concat(_argValues('--figma-guidelines').filter((v) => v !== process.argv[at + 1]));
  if (!files.length) {
    const snap = fg.readSnapshot(ROOT, conf);
    console.log(snap ? `\nThe library's guideline files were last read on ${String(snap._source?.fetchedAt ?? '').slice(0, 10)} (${snap.entities.length} pages, ${f.out}).` : `\nThe guideline files of ${f.url} are not read yet.`);
    console.log(`\nNEXT: ${fg.agentSteps(f.fileKey)}`);
    process.exit(0);
  }
  let names = [];
  try { const il = await import('./intent-layer.mjs'); names = [...new Set([...il.systemNames(ROOT, conf), ...Object.keys(il.codeFilesOf(ROOT, conf))])]; } catch { /* no components known: each file is a page of the system */ }
  const r = fg.importAnswers(ROOT, conf, files, { components: names });
  if (r.error) {
    console.log(`\n❌ The guideline files were not read: ${r.error}.`);
    console.log(`\nNEXT: ${fg.agentSteps(f.fileKey)}`);
    process.exit(1);
  }
  for (const l of fg.importLines(r)) console.log(l);
  console.log(r.snapshot._source.missing?.length ? `\nNEXT: ${fg.agentSteps(f.fileKey)}` : '\nNEXT: rms-design-system-engine   (every run reads these pages beside the other sources, and says where they disagree)');
  process.exit(0);
}

// ── --intent-layer <link or folder>: set where the intent layer lives, read it now, and exit ─────────
// A GitLab project (or /-/tree/<branch>), a GitHub repository (or /tree/<branch>/<folder>) or a folder of the project
// goes into ds-config.json → intentLayer; the layer is read at once into its snapshot and the run says how many pages
// it found and how many components they name, or the one thing to fix. Its pages are DSDS or Markdown (MDX), found
// from its files; --format=dsds|markdown says which. --entry=<path> names the index when the project holds more than
// one system.dsds.json. No link: the one set.
if (process.argv.includes('--intent-layer') || process.argv.some((a) => a.startsWith('--intent-layer='))) {
  const cfgPath = join(ROOT, 'ds-config.json');
  if (!existsSync(cfgPath)) { console.error('❌ ds-config.json not found. Run the first-time setup first (rms-design-system-engine --init).'); process.exit(1); }
  const conf = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const il = await import('./intent-layer.mjs');
  const { parseGitlabProject, hostEnvFrom, tokenFrom } = await import('./gitlab-source.mjs');
  const link = _argValues('--intent-layer').flatMap((v) => v.split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean)[0];
  const entry = _argValues('--entry')[0] ?? null;
  const format = _argValues('--format')[0] ?? null;
  if (!link) {
    const c = il.intentLayerConfig(conf);
    console.log(c ? `\nIntent layer: ${c.host === 'folder' ? `the folder ${c.folder}` : c.url}${c.path ? `  (folder ${c.path})` : ''}${c.entry ? `  (index ${c.entry})` : ''}  → ${c.out}` : '\nNo intent layer set yet. Name where it lives: rms-design-system-engine --intent-layer <GitLab or GitHub link, or a folder of this project>');
    process.exit(0);
  }
  const host = (await import('./doc-host.mjs')).hostOf(link);
  if (format && !/^(dsds|markdown|md|mdx)$/i.test(format)) { console.log(`\n❌ --format=${format}: the intent layer is read as dsds or markdown.`); process.exit(1); }
  if (host !== 'gitlab') {
    const { parseGithub } = await import('./doc-host.mjs');
    if (host === 'github' && !parseGithub(link)) { console.log(`\n❌ ${link}\n   This is not a GitHub repository link (https://github.com/<owner>/<repo>, or /tree/<branch>/<folder>), so it was not set.`); process.exit(1); }
    if (host === 'folder' && !(existsSync(resolve(ROOT, link)) && statSync(resolve(ROOT, link)).isDirectory())) { console.log(`\n❌ ${link}\n   This is not a folder of this project, so it was not set.`); process.exit(1); }
    const prev = il.intentLayerConfig(conf);
    const place = host === 'folder' ? relative(ROOT, resolve(ROOT, link)).split('\\').join('/') || '.' : link;
    const extra = { ...(entry || prev?.entry ? { entry: entry || prev.entry } : {}), ...(format ? { format: /^dsds$/i.test(format) ? 'dsds' : 'markdown' } : {}), ...(prev && prev.out !== il.DEFAULT_OUT ? { out: prev.out } : {}) };
    conf.intentLayer = Object.keys(extra).length ? { [host]: place, ...extra } : place;
    writeFileSync(cfgPath, JSON.stringify(conf, null, 2) + '\n');
    const r = await il.syncIntentLayer(ROOT, conf, {});
    console.log('\n' + il.describeSync(r));
    if (r?.error) {
      if (host === 'github') console.log('   If the repository is private, or GitHub limits requests without a token, put a GitHub token that can read it in this project\'s .env as GITHUB_TOKEN=... (never paste it into the chat). A GitHub Enterprise host is named in GITHUB_HOST.');
      console.log(`\nNEXT: make the fix named above, then run rms-design-system-engine --intent-layer ${link} again`);
      process.exit(1);
    }
    console.log(`\nNEXT: rms-design-system-engine   (every run reads it again when ${host === 'folder' || ['notion', 'confluence'].includes(host) ? 'a page in it changed' : 'its commit moved'}, and folds it into the design intent, the contracts and the control center)`);
    process.exit(0);
  }
  const envDirs = [ROOT, ...(existsSync(join(ROOT, '.gitlab-source.json')) ? [dirname(resolve(ROOT))] : [])];   // a mirror's .env is beside it
  const hostEnv = { ...process.env, GITLAB_HOST: hostEnvFrom(process.env, envDirs) };
  // Named as the intent layer, a link is a GitLab project on any host (the token still goes only where GITLAB_HOST allows).
  let linkHost = ''; try { linkHost = new URL(link).host; } catch { /* not a link */ }
  const p = parseGitlabProject(link, hostEnv) ?? (linkHost ? parseGitlabProject(link, { ...hostEnv, GITLAB_HOST: [hostEnv.GITLAB_HOST, linkHost].filter(Boolean).join(',') }) : null);
  if (!p) { console.log(`\n❌ ${link}\n   This is not a GitLab project link (https://<host>/<group>/<project>), so it was not set.`); process.exit(1); }
  const prev = il.intentLayerConfig(conf);
  conf.intentLayer = entry || prev?.entry || format || (prev && prev.out !== il.DEFAULT_OUT) ? { gitlab: link, ...(entry || prev?.entry ? { entry: entry || prev.entry } : {}), ...(format ? { format: /^dsds$/i.test(format) ? 'dsds' : 'markdown' } : {}), ...(prev && prev.out !== il.DEFAULT_OUT ? { out: prev.out } : {}) } : link;
  writeFileSync(cfgPath, JSON.stringify(conf, null, 2) + '\n');
  const r = await il.syncIntentLayer(ROOT, conf, {});
  console.log('\n' + il.describeSync(r));
  if (r?.error) {
    if (!tokenFrom(process.env, envDirs)) console.log('   If the project is private, create a GitLab personal access token with the read_api scope and put it in this project\'s .env as GITLAB_TOKEN=... (never paste it into the chat).');
    if (p.host !== 'gitlab.com' && !hostEnv.GITLAB_HOST.split(',').map((h) => h.trim()).includes(p.host)) console.log(`   This is a company GitLab (${p.host}), so also add GITLAB_HOST=${p.host} to .env.`);
    console.log(`\nNEXT: make the fix named above, then run rms-design-system-engine --intent-layer ${link} again`);
    process.exit(1);
  }
  console.log('\nNEXT: rms-design-system-engine   (every run reads it again when its commit moved, and folds it into the design intent, the contracts and the control center)');
  process.exit(0);
}

// ── --auto (also --auto --once): one build of the control center now, only of what changed, then exit ──
// On request, never by itself: what moved since the last build's record (--ci-changed's sources, the engine, the code's
// commit here), only the steps those sources feed (auto-build.mjs → FEEDS), the page published to the team's store only
// when it changed, then the record. Exit 1 when a step failed, else 0.
if (process.argv.includes('--auto')) {
  process.env[(await import('./run-lock.mjs')).ROUND_ENV] = String(process.pid);   // its steps never wait on its own round
  let ocfg = {};
  try { ocfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const d = await roundDeps(ocfg);
  let r;
  try { r = await d.ab.autoRound(ROOT, { readSources: d.readSources, run: d.run, publish: d.publish, log: (l) => console.log(l) }); } finally { d.close(); }
  console.log(`🔁 ${r.line}`);
  if (r.result === 'failed') console.log(`   What the steps printed: ${d.ab.ROUND_OUT}`);
  process.exit(r.result === 'failed' ? 1 : 0);
}

// ── --first-result [component]: the value straight after setup (first-result.mjs) ──
// One component Figma and the code pair most fully, checked against Figma, and its three main findings, each with who
// acts, then three requests to try next. The run's own report is kept in the output folder. With no Figma data yet,
// the first run comes first (it reads Figma), then this.
if (process.argv.includes('--first-result')) {
  let fcfg = {};
  try { fcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root: set the project up first.'); process.exit(1); }
  const fr = await import('./first-result.mjs');
  const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return null; } };
  const structure = readJ(fcfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? null;
  if (!structure) {
    console.log('No Figma data yet: the first run reads it.');
    console.log(`NEXT: ${SKILL}   (the first run: it reads Figma when it can, then audits), then ${SKILL} --first-result`);
    process.exit(0);
  }
  const files = Object.fromEntries(Object.entries(fcfg.componentFiles ?? {}).map(([n, f]) => [n, [f].flat().filter((x) => existsSync(join(ROOT, x)))]));
  const at = process.argv.indexOf('--first-result'), asked = process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : null;
  const component = asked ?? fr.pickComponent({ structure, files, props: readJ(fcfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json')?.components ?? {} });
  if (!component) {
    console.log('No component is in both Figma and the code yet (ds-config.json componentFiles): the first run says what to build.');
    console.log(`NEXT: ${SKILL}`);
    process.exit(0);
  }
  console.log(`Checking ${component} against Figma…`);
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), '--component', component], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, maxBuffer: 64 * 1024 * 1024 });
  mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
  const report = slashed(join(OUT_DIR, 'first-result.txt'));
  writeFileSync(join(ROOT, report), (r.stdout ?? '') + (r.stderr ?? ''));
  // The scoped run keeps its findings in the ledger, as lines: made records here, as a whole run's are.
  const { findingRecords } = await import('./run-diff.mjs');
  const led = readJ(join(OUT_DIR, 'last-findings.json'))?.scopes?.[component]?.findings ?? [];
  const failing = led.filter((f) => / :: gate fails$/.test(f)).map((f) => f.split(' :: ')[0]);
  const found = fr.withFixes(findingRecords(led, Object.keys(structure), { failing }), led);
  console.log('\nSUMMARY');
  for (const l of fr.firstResultLines({ component, findings: fr.mainFindings(found, component), report, asked: !!asked })) console.log(l);
  console.log(`\nNEXT: show the person these findings and the three requests to try next, in these words; run nothing else unless they ask.`);
  process.exit(0);
}

if (process.argv.includes('--capture-code')) {
  const passthrough = process.argv.slice(2).filter((a) => a !== '--capture-code');
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'code-capture.mjs'), ...passthrough], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// ── --query <term> …: a component or token, names exactly as written (query.mjs) ──
if (process.argv.includes('--query')) {
  const passthrough = process.argv.slice(2).filter((a) => a !== '--query');
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(SCRIPT_DIR, 'stdio-sync.mjs')).href, join(SCRIPT_DIR, 'query.mjs'), ...passthrough], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// ── --ask "<question>" [--json]: the control center's own answer to it, as text (ask.mjs) ──
if (process.argv.includes('--ask')) {
  const passthrough = process.argv.slice(2).filter((a) => a !== '--ask');
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'ask.mjs'), ...passthrough], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// ── --rules [<word> …] [--json]: what the engine holds a design system to, listed (rules-list.mjs). With --prototype it is that part's own --rules ──
if (process.argv.includes('--rules') && !process.argv.includes('--prototype')) {
  const passthrough = process.argv.slice(2).filter((a) => a !== '--rules');
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'rules-list.mjs'), ...passthrough], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// What setup could not read before Figma was captured (figma.fromCapture), filled from the first capture that read it:
// the collection names, the colour modes and the token naming (setup-facts.mjs). Said once, then gone.
async function settleConfig(cfg) {
  if (!Array.isArray(cfg?.figma?.fromCapture)) return cfg;
  try {
    const { settleFromCapture } = await import('./setup-facts.mjs');
    const vars = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8'));
    const themeText = [cfg.paths?.themeCSS ?? []].flat().map((f) => { try { return readFileSync(join(ROOT, f), 'utf8'); } catch { return ''; } }).join('\n');
    const r = settleFromCapture(cfg, vars, themeText);
    if (!r) return cfg;
    const next = { ...cfg, figma: r.figma };
    writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(next, null, 2) + '\n');
    console.log(C.green('✅ From the first Figma capture, ds-config.json now says what setup could not know:'));
    for (const l of r.lines) console.log(C.green(`   ${l}`));
    if (r.unsure.length) console.log(C.yellow(`  ⚠️  No block of its own found in the theme CSS for ${r.unsure.join(', ')}: set its cssSelector in ds-config.json → figma.modes.`));
    return next;
  } catch { return cfg; }
}

// ── --from-figma-cli [design.json] · --refresh-figma: read Figma the best way there is (figma-source.mjs) ──
if (process.argv.includes('--from-figma-cli') || process.argv.includes('--refresh-figma')) {
  let fcConfig = {};
  try { fcConfig = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const src = await import('./figma-source.mjs');
  try {
    if (process.argv.includes('--from-figma-cli')) {
      const i = process.argv.indexOf('--from-figma-cli'), file = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : src.designJsonPath(fcConfig);
      console.log(`✅ ${src.importLine(await src.importDesign(ROOT, fcConfig, file))}`);
      await settleConfig(fcConfig);
      await sendSnapshots(fcConfig);
      console.log('NEXT: rms-design-system-engine (the audit, on the refreshed snapshots)');
      process.exit(0);
    }
    const route = await src.chooseFigmaSource(ROOT, fcConfig);
    console.log(`Figma source: ${route.route} (${route.why})`);
    if (route.route === 'design-json') console.log(`✅ ${src.importLine(await src.importDesign(ROOT, fcConfig, route.file))}`);
    else if (route.route === 'figma-cli') {
      const r = await src.refreshFromFigmaCli(ROOT, fcConfig);
      console.log(`${src.cliReadOk(r) ? '✅' : '❌'} ${src.importLine(r)}`);
      if (!src.cliReadOk(r)) process.exit(1);
    }
    else if (route.route === 'figma-console') {
      const c = src.consoleLine(await src.refreshFromFigmaConsole(ROOT, fcConfig));
      console.log(`${c.ok ? '✅' : '❌'} ${c.line}`);
      if (!c.ok) process.exit(1);
    }
    else if (route.route === 'rest') { console.log('NEXT: rms-design-system-engine (it refreshes from the Figma API as it runs)'); process.exit(0); }
    else { console.log('NEXT: rms-design-system-engine --recipe refresh-figma (read the variables and components with the Figma tool of this session)' + ` If the tool answers that it has no access to the file, or asks for an account, stop and tell the person what works: ${COPY_IT}.`); process.exit(0); }
    await settleConfig(fcConfig);
    await sendSnapshots(fcConfig);
    console.log('NEXT: rms-design-system-engine (the audit, on the refreshed snapshots)');
    process.exit(0);
  } catch (e) { console.error(`❌ Figma not read: ${e.message}`); process.exit(1); }
}

// What people wrote in the control center and saved into the project, as proposals, with what was refused (written.mjs).
// A pipeline's log names nobody.
async function sayWritten(cfg, say = console.log) {
  try { const w = await import('./written.mjs'), who = await import('./who-did-it.mjs'); for (const l of w.writtenLines(w.readWritten(ROOT, cfg), { ROOT, people: !who.runOf() })) say(l); }
  catch (e) { say(`⚠️  What people wrote in the control center could not be read: ${String(e.message).split('\n')[0]}`); }
}

// ── --control-center: the control center of what Figma and the code agree on (control-center-gen.mjs) ──
if (process.argv.includes('--control-center')) {
  // Built only where it belongs: never inside one of the team's stores (build-place.mjs), unless the person says --here.
  { const bp = (await import('./build-place.mjs')).guideHere(ROOT); if (bp.stop) { for (const l of bp.lines) console.log(l); process.exit(1); } }
  // --only products: the Products page alone, again, in seconds: the listed products fetched or brought up to date, their
  // copies and releases read, and the last built page's data given the new list. No audit, no accessibility step, no other page.
  if (PRODUCTS_ONLY) {
    if (!process.env.CI) await (await import('./run-lock.mjs')).waitForRound(ROOT);
    let pcfg = {}; try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
    const { refreshProductsPage } = await import('./products-page.mjs');
    const r = await refreshProductsPage(ROOT, pcfg, { offline: process.argv.includes('--offline'), appLabels: (await import('./control-center-gen.mjs')).appLabels });
    if (!r.ok) { console.log(`❌ ${r.why}\nNEXT: tell the person, and run the whole control center once (rms-design-system-engine --control-center): the Products page alone is refreshed on top of a page already built.`); process.exit(1); }
    if (r.fetched.length) console.log(`   Products fetched from their repositories: ${r.fetched.join(', ')}.`);
    for (const x of r.failed) console.log(`⚠️  ${x.key} (${x.repo}) could not be fetched: ${x.why}. The Products page says so.`);
    console.log(`🖼  Products page → ${slashed(relative(ROOT, r.out))}  (${r.products} product${r.products === 1 ? '' : 's'}${r.withCopy ? `, ${r.withCopy} carrying a copy of the system's components` : ''}${r.changed ? '' : ', the same as before'})`);
    await sayWritten(pcfg);
    for (const u of r.unread ?? []) console.log(`⚠️  ${u.name}: ${u.unread} of its ${u.read + u.unread} files not read, so what it uses may be more than the page lists. Its panel says why and what fixes each.`);
    console.log('   Ran: the fetch of the listed products, the read of each one\'s components and release, and the Products page\'s list. Not run: the audit, the accessibility step, the other pages and the products\' pictures (a product new since the last full build has none until the next one). Component usage counts are the last full build\'s.');
    console.log('NEXT: tell the person the Products page was refreshed alone, from the lines above; the whole control center (rms-design-system-engine --control-center) is still what the other pages and a publish need.');
    process.exit(r.failed.length ? 1 : 0);
  }
  // Each product products.json names by its repository and that is not beside the system, fetched or brought up to date
  // first, so the Products page lists it (product-repos.mjs). Not on a quick build, which reads nothing over the network.
  if (!STORE_OFFLINE) {
    try {
      const f = (await import('./product-repos.mjs')).fetchProducts(ROOT);
      if (f.fetched.length) console.log(`   Products fetched from their repositories: ${f.fetched.join(', ')}.`);
      for (const x of f.failed) console.log(`⚠️  ${x.key} (${x.repo}) could not be fetched: ${x.why}. The Products page says so.`);
    } catch { /* the page builds with what is here */ }
  }
  // --quick: the page to look at a change in seconds, never the team's (control-center-quick.mjs). It keeps what the last
  // full build found (the accessibility saved with the snapshots, the Showroom as last measured), pictures nothing,
  // reads and sends nothing over the network and publishes nothing; the page is marked, and no store takes it.
  // --watch: the same quick build, again on every change saved to the project, its template or the engine.
  const QUICK = QUICK_GUIDE;
  if (process.argv.includes('--watch')) {
    let wcfg = {}; try { wcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
    const q = await import('./control-center-quick.mjs');
    const args = [...process.argv.slice(2).filter((a) => a !== '--watch' && a !== '--quick'), '--quick'];
    const paths = q.watchPaths(ROOT, wcfg, dirname(SCRIPT_DIR));
    const { spawn } = await import('node:child_process');
    let n = 0;
    const build = () => new Promise((done) => {
      const t0 = Date.now(), at = new Date().toTimeString().slice(0, 8);
      console.log(`\n${n++ ? `↻ ${at} A change saved: building again.` : `👀 ${at} Building the control center quickly, then again on each change saved (Ctrl+C stops).`}`);
      const child = spawn(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), ...args], { cwd: ROOT, stdio: 'inherit' });
      const first = n === 1;
      child.on('exit', (code) => { console.log(`${code ? '❌' : '✅'} Built in ${((Date.now() - t0) / 1000).toFixed(1)}s.${first ? ` Watching the project, the engine's templates and code${paths.length > 3 ? ', and the control center\'s own template and modules' : ''}.` : ''}`); done(code); });
    });
    q.watchGuide({ paths, build });
    await new Promise(() => {});   // until Ctrl+C
  }
  // Never beside a round on this project (run-lock.mjs): it writes the same files.
  if (!process.env.CI) await (await import('./run-lock.mjs')).waitForRound(ROOT);
  let ccConfig = {};
  try { ccConfig = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  // With --component: the audit of those components first (the gates against Figma and the accessibility check in a
  // browser, as any scoped run), so the page shows their Parity and Accessibility as of now; then a page of those
  // components and the ones they nest only, beside the whole system's. A finding does not stop the page: it is
  // what the page shows. A quick build shows what their last audit found instead.
  if (SCOPE_COMPONENTS.length && !QUICK) {
    console.log(`Auditing ${SCOPE_COMPONENTS.join(', ')}, then building the control center.`);
    spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2).filter((a) => a !== '--control-center')], { cwd: ROOT, stdio: 'inherit' });
  }
  try {
    const { generateControlCenter } = await import('./control-center-gen.mjs');
    // A guide here before this build: a folder that keeps its builds, where the page's own pictures can be compared.
    const keptBefore = existsSync(resolve(ROOT, controlCenterOf(ccConfig)?.out ?? defaultPage(ROOT)));
    timing.mark('before the page (config)');
    const r = await generateControlCenter(ROOT, ccConfig, { ...(SCOPE_COMPONENTS.length ? { only: SCOPE_COMPONENTS } : {}), ...(QUICK ? { offline: true } : {}) });
    timing.mark('the page built');
    if (r.kept) { console.log(`🖼  ${r.kept}`); process.exit(0); }
    await sayWritten(ccConfig);
    if (r.figmaToken) console.log(`⚠️  ${r.figmaToken.says}. ${r.figmaToken.todo}. The Status page says so too.`);
    // Every figure the page shows, counted again from the facts (numbers-check.mjs): a wrong count on a status page
    // is believed, so a page whose figures do not match what the engine wrote is never published without being said.
    let numbersFailed = false;
    if (r.numbers) {
      const { numbersLines } = await import('./numbers-check.mjs');
      for (const l of numbersLines(r.numbers.found, { checked: r.numbers.checked })) console.log(l);
      numbersFailed = r.numbers.found.length > 0;
    }
    // The page a round builds for its audit to measure on (no bake, no publish): the round's own build after the audit
    // draws the page again and does what the team's page needs, so this one does only what the audit reads.
    const forAudit = !!process.env.DESIGN_SYSTEM_ENGINE_ROUND && process.argv.includes('--no-a11y-bake') && process.argv.includes('--no-publish');
    // The page's own pages, drawn and read as a product's are (control-center-render.mjs): a ring or shadow cut, words
    // over words, a font stood in for, a scroll that traps. Only for the whole page on a full build, with Chrome, and
    // never where the control center's browser checks are turned off (a11y.controlCenter: false). Not in the page for
    // the audit: read there and again in the round's build, the same ten minutes were spent twice (twenty of a
    // large library's 37), and what the first read was thrown away with its page.
    if (!QUICK && !forAudit && !SCOPE_COMPONENTS.length && ccKeyOf(ccConfig.a11y) !== false && existsSync(r.out)) {
      try {
        const { checkPages, pageFaultLines } = await import('./control-center-render.mjs');
        const { OUT_DIR } = await import('./names.mjs');
        for (const l of await pageFaultLines(await checkPages(r.out, { memory: join(ROOT, OUT_DIR, 'pages-read.json'), drawCodes: r.drawCodes }))) console.log(l);
        timing.mark('the page\'s own pages read');
      } catch (e) { console.log(`   The control center's own pages were not drawn and read: ${String(e.message).split('\n')[0]}.`); }
    } else if (existsSync(r.out) && !forAudit) console.log(`   Playground, on the page itself: not read, because ${QUICK ? 'a quick build opens no browser' : SCOPE_COMPONENTS.length ? 'this page holds only some of the components' : "the control center's browser checks are off (a11y.controlCenter)"}. A full build reads it.`);
    const quickMod = QUICK ? await import('./control-center-quick.mjs') : null;
    if (QUICK && existsSync(r.out)) { const html = readFileSync(r.out, 'utf8'), next = quickMod.markQuick(html); if (next !== html) writeFileSync(r.out, next); }
    // What agrees with Figma and what only the code has (shown and compared with nothing before Figma's data is
    // captured, a task each once it is), never one count called agreed.
    const agreedN = r.components - (r.codeOnly ?? 0);
    const counted = [agreedN || !r.codeOnly ? `${agreedN} component${agreedN === 1 ? '' : 's'} agreed` : null, r.codeOnly ? `${r.codeOnly} only in the code` : null,
      r.notInFigma ? `${r.notInFigma} in the code and not in Figma, on the Status page` : null].filter(Boolean).join(', ');
    const tpl = r.template === 'engine' ? "the engine's template" : "the project's template";
    if (r.scope) {
      // A page for the components asked for: which they are, what they nest, and one asked for that the system lacks.
      const { asked, nested, missing } = r.scope;
      console.log(`🖼  Control center of ${asked.join(', ') || SCOPE_COMPONENTS.join(', ')} → ${slashed(relative(ROOT, r.out))}  (${nested.length ? `and the ${nested.length === 1 ? 'component' : `${nested.length} components`} ${asked.length > 1 ? 'they nest' : 'it nests'}: ${nested.join(', ')}` : `${asked.length > 1 ? 'they nest' : 'it nests'} no other component`} · ${tpl})`);
      if (missing.length) console.log(`   ${missing.join(', ')}: not a component of this system (neither Figma's nor the code's), so not on the page.`);
      if (r.scope.notInFigma?.length) console.log(`   ${r.scope.notInFigma.join(', ')}: in the code and not in Figma, so not on the page; a task on the whole system's Status page.`);
      console.log('   The whole system\'s control center: rms-design-system-engine --control-center');
    } else {
      console.log(`🖼  Control center → ${slashed(relative(ROOT, r.out))}  (${counted} · ${tpl})`);
      if (r.notAgreed) console.log(`   ${r.notAgreed}`);
    }
    // The Showroom's screens measured against the Figma screens they were written from, every build (a screen built
    // from Figma is only right when it is measured): said here and written beside each screen on the page.
    // Not in the page a round builds for its audit to measure on (forAudit above): the audit reads nothing of it, and
    // the round's own build after the audit measures them.
    if (!r.scope && !forAudit && existsSync(r.out)) {
      try {
        // A quick build shows them as the last full build measured them, and measures nothing.
        const last = QUICK ? quickMod.lastShowroom(ROOT) : null;
        const m = QUICK ? { results: last?.results ?? {}, next: [] } : await (await import('./showroom-compare.mjs')).compareShowroom(ROOT, ccConfig, r.out);
        if (QUICK && last) console.log(`   📏 Prototypes from Figma as measured by the last full build (${String(last.at).slice(0, 16).replace('T', ' ')}).`);
        if (!QUICK) { for (const x of Object.values(m.results)) console.log(`   📏 Prototype from Figma, ${x.title}: ${x.off ? `${x.off} texts or parts more than ${x.tol}px off Figma (${x.lines.slice(0, 2).join('; ')}${x.lines.length > 2 ? '…' : ''})` : `every text and part within ${x.tol}px of Figma`}`);
          (await import('./control-center-quick.mjs')).keepShowroom(ROOT, m.results); }
        for (const n of m.next) console.log(`   📏 NEXT: ${n}`);
        if (Object.keys(m.results).length) {
          const html = readFileSync(r.out, 'utf8');
          const data = JSON.stringify(m.results).replace(/</g, '\\u003c');
          writeFileSync(r.out, html.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `<script>window.__dseShowroomMeasured = ${data}; if (window.__dseShowroomMeasure) window.__dseShowroomMeasure(window.__dseShowroomMeasured);</script></body>`));
        }
      } catch (e) { console.log(`   📏 Prototypes from Figma not measured: ${String(e.message).split('\n')[0]}`); }
    }
    timing.mark('Showroom measured');
    // Its Vue components: drawn from what the project's own Vite renders, or from their templates, and why.
    // Each one its own code kept from drawing in some or every case is said once, with why.
    for (const [file, why] of Object.entries({ ...r.react?.storiesUnread, ...r.lit?.storiesUnread })) console.log(`⚠️  The story ${file.replace(/^\//, '')} could not be read, so what it draws was drawn without it (${why}).`);
    if (r.vue) console.log(r.vue.rendered ? `   ${r.vue.rendered} of ${r.vue.of} Vue component${r.vue.of === 1 ? '' : 's'} drawn as the project's own ${r.vue.build ?? 'build'} renders ${r.vue.of === 1 ? 'it' : 'them'}${r.vue.rendered < r.vue.of ? '; the rest from their templates' : ''}${r.vue.notDrawn?.length ? `. Not drawn from their code: ${r.vue.notDrawn.join('; ')}` : r.vue.rendered < r.vue.of && r.vue.failed?.length ? ` (${r.vue.failed.map((f) => `${f.name}: ${f.why}`).join('; ')})` : ''}.` : `   Vue components drawn from their templates: ${r.vue.why ?? 'none rendered'}.`);
    // Its React components: drawn with the project's own React (react-harness.mjs), or read from their JSX, and why.
    if (r.react) console.log(r.react.rendered ? `   ${r.react.rendered} of ${r.react.of} React component${r.react.of === 1 ? '' : 's'} drawn with the project's own React${r.react.rendered < r.react.of ? '; the rest from their JSX' : ''}${r.react.notDrawn?.length ? `. Not drawn from their code: ${r.react.notDrawn.join('; ')}` : r.react.rendered < r.react.of && r.react.failed?.length ? ` (${r.react.failed.map((f) => `${f.name}: ${f.why}`).join('; ')})` : ''}.`
      : `   React components read from their JSX: ${r.react.why ?? 'not drawn'}.`);
    if (r.lit) console.log(r.lit.rendered ? `   ${r.lit.rendered} of ${r.lit.of} Lit component${r.lit.of === 1 ? '' : 's'} drawn with the project's own Lit${r.lit.notDrawn?.length ? `. Not drawn from their code: ${r.lit.notDrawn.join(' · ')}` : r.lit.rendered < r.lit.of && r.lit.failed?.length ? ` (${r.lit.failed.map((f) => `${f.name}: ${f.why}`).join(' · ')})` : ''}.`
      : `   Lit components not drawn: ${r.lit.why ?? 'nothing drew'}.`);
    if (r.angular) console.log(r.angular.rendered ? `   ${r.angular.rendered} of ${r.angular.of} Angular component${r.angular.of === 1 ? '' : 's'} drawn with the project's own Angular${r.angular.notDrawn?.length ? `. Not drawn from their code: ${r.angular.notDrawn.join(' · ')}` : r.angular.rendered < r.angular.of && r.angular.failed?.length ? ` (${r.angular.failed.map((f) => `${f.name}: ${f.why}`).join(' · ')})` : ''}.`
      : `   Angular components not drawn: ${r.angular.why ?? 'nothing drew'}.`);
    if (r.svelte) console.log(r.svelte.rendered ? `   ${r.svelte.rendered} of ${r.svelte.of} Svelte component${r.svelte.of === 1 ? '' : 's'} drawn with the project's own Svelte${r.svelte.notDrawn?.length ? `. Not drawn from their code: ${r.svelte.notDrawn.join(' · ')}` : r.svelte.rendered < r.svelte.of && r.svelte.failed?.length ? ` (${r.svelte.failed.map((f) => `${f.name}: ${f.why}`).join(' · ')})` : ''}.`
      : `   Svelte components not drawn: ${r.svelte.why ?? 'nothing drew'}.`);
    // A harness that started and then broke: every one of its components drawn from its template while the build looked
    // done (a large library's answer lost on the browser connection did that, one line in a long log). The build fails and
    // is never published, so the page the team opens keeps the last one drawn from the code.
    const DRAWN = { vue: ['Vue', 'templates'], react: ['React', 'JSX'], lit: ['Lit', 'templates'], angular: ['Angular', 'templates'], svelte: ['Svelte', 'templates'] };
    const drawBroke = Object.keys(DRAWN).filter((k) => r[k]?.broke);
    for (const k of drawBroke) console.error(`❌ ${DRAWN[k][0]} components: the project's own build started, then drawing them broke (${r[k].why}). All ${r[k].of} are drawn from their ${DRAWN[k][1]} on this page, so it is not published. Build again; a break that comes back is the engine's to fix.`);
    // Many drawn from their templates, the rest from the code: said loudly, never only in the count above.
    for (const k of Object.keys(DRAWN)) {
      const d = r[k]; if (!d || d.broke || !d.rendered || d.of < 10) continue;
      const left = d.of - d.rendered;
      if (left / d.of > 0.1) console.log(`⚠️  ${left} of ${d.of} ${DRAWN[k][0]} components (${Math.round(100 * left / d.of)}%) are drawn from their ${DRAWN[k][1]}, not from the code: their Playground and accessibility read the ${DRAWN[k][1]}. Each one's reason is on the line above.`);
    }
    for (const name of r.scope?.asked ?? SCOPE_COMPONENTS) console.log(`   ${name}: ${slashed(relative(ROOT, r.out))}#c-${name}  (its Accessibility and Parity areas)`);
    // Accessibility tried now in a browser, every variant of every component, and kept in the page: whoever opens it reads
    // the final results at once, nothing running while they read (control-center-bake.mjs). --no-a11y-bake builds the page
    // without it (a page only measured, as a CI's first build is); controlCenter.bakeA11y: false in ds-config.json too.
    if (!QUICK && !process.argv.includes('--no-a11y-bake') && controlCenterOf(ccConfig)?.bakeA11y !== false) {
      const { bakeA11y, readSaved, RESULTS_FILE } = await import('./control-center-bake.mjs');
      // The results saved with the snapshots: a component unchanged since is not tried again.
      const savedPath = join(ROOT, RESULTS_FILE), saved = readSaved(savedPath);
      console.log(`   Trying the accessibility of ${Object.keys(saved).length ? 'each component changed since the saved results' : 'every component'} in a browser, to keep the results in the page...`);
      const b = await bakeA11y(resolve(ROOT, r.out), { saved, say: (l) => console.log(l) }).catch((e) => ({ skipped: String(e.message).split('\n')[0] }));
      // Each theme's count: the first theme's alone once read 0 while another had all of them.
      const perTheme = (b.themeList ?? []).map((t) => [t, Object.keys(b.themes?.[t] ?? {}).length]);
      const evenly = perTheme.every(([, n]) => n === perTheme[0]?.[1]);
      const triedSaid = evenly || !perTheme.length ? `${b.tried} of ${b.of} components` : `of ${b.of} components ${perTheme.map(([t, n]) => `${n} in ${t}`).join(', ')}`;
      console.log(b.skipped ? `   Accessibility not tried while building (${b.skipped}): a browser that opens the page tries it and keeps what it finds.`
        : `♿ Accessibility in the page: ${triedSaid}, every variant${(b.themeList?.length ?? 1) > 1 ? `, in each of ${b.themeList.length} themes (${b.themeList.join(', ')})` : ''}${b.reused ? ` (${b.reused} unchanged since the saved results, ${(b.triedAll ?? b.tried) - b.reused} tried now)` : ''}, ${Math.round(b.ms / 1000)}s${b.tried < b.of ? `; the other ${b.of - b.tried} are tried by the browser that opens it` : ''}.`);
      // Saved with the snapshots, and sent to the team's snapshots store when GitLab lets this person (or the pipeline)
      // write it: everyone's next build, and the page the team publishes, start from them.
      // A theme that gave nothing in the build's time is said, never passed over in the count above.
      const emptyThemes = b.of ? perTheme.filter(([, n]) => !n).map(([t]) => t) : [];
      if (!b.skipped && emptyThemes.length) console.log(`⚠️  No accessibility result from ${emptyThemes.length} of ${perTheme.length} theme${perTheme.length === 1 ? '' : 's'} (${emptyThemes.join(', ')}) in the time the build has: their saved results are kept, and a browser that opens the page tries them.`);
      // What this build measured goes over what was saved, never in place of it.
      const merged = (await import('./control-center-bake.mjs')).overSaved(saved, b.themes);
      if (!b.skipped && !b.dead && b.themes && Object.values(b.themes).some((x) => Object.keys(x).length)) {
        const next = JSON.stringify({ at: new Date().toISOString(), themes: merged }, null, 1) + '\n';
        const same = JSON.stringify(saved) === JSON.stringify(merged);
        if (!same) {
          writeFileSync(savedPath, next);
          const st = await import('./stores.mjs');
          if (st.storesOf(ccConfig).snapshots.write) {
            const sent = await st.pushStore(ROOT, ccConfig, 'snapshots', new Map([[RESULTS_FILE, Buffer.from(next)]]), `Accessibility results saved with rms-design-system-engine (${(b.triedAll ?? b.tried) - (b.reused || 0)} tried, ${b.themeList?.length ?? 1} theme${(b.themeList?.length ?? 1) === 1 ? '' : 's'})`, { offline: STORE_OFFLINE });
            console.log(sent.line);
          } else console.log(`   Saved in ${RESULTS_FILE}: the next build here tries only what changes (ds-config.json → stores.snapshots shares it with the team).`);
        }
      }
      // What each component gives a screen reader, measured on every variant: kept in the output folder for its contract.
      // One no page could measure is named, and keeps what an earlier build measured for it.
      if (b.unmeasured?.length) console.log(`   ⚠️  Not measured in the browser: ${b.unmeasured.join(', ')}. Their contracts keep what an earlier build measured, if anything.`);
      if (!b.skipped && !b.dead && b.themes) { const fa = await import('./contract-a11y.mjs'); fa.writeA11yFacts(ROOT, fa.factsFile(merged, new Date().toISOString())); }
      for (const e of b.errors ?? []) console.log(`   ⚠️  The page threw while trying: ${e}`);
      // A page whose own script stopped shows nothing that works: never kept as built, so a publish keeps the last good one.
      if (b.dead) { console.error(`❌ The control center's script stopped while the page was drawn${b.errors?.length ? `: ${b.errors[0]}` : ''}. Fix it before publishing.`); process.exit(1); }
      // When each open task was first found: the open ones this build saw keep their first date, a new one starts today, a
      // closed one leaves. Kept with the snapshots, as the accessibility results are.
      if (!b.skipped && Array.isArray(b.open)) {
        const { OPEN_FILE, readOpenSince, ageOpen } = await import('./control-center-bake.mjs');
        const openPath = join(ROOT, OPEN_FILE), prev = readOpenSince(openPath), since = ageOpen(prev, b.open);
        if (JSON.stringify(prev) !== JSON.stringify(since)) {
          const next = JSON.stringify({ at: new Date().toISOString(), since }, null, 1) + '\n';
          writeFileSync(openPath, next);
          const st = await import('./stores.mjs');
          if (st.storesOf(ccConfig).snapshots.write) console.log((await st.pushStore(ROOT, ccConfig, 'snapshots', new Map([[OPEN_FILE, Buffer.from(next)]]), 'When each open task was first found, saved with rms-design-system-engine', { offline: STORE_OFFLINE })).line);
        }
      }
    } else {
      // Built without trying them (--no-a11y-bake, a CI's first build): the results saved with the snapshots go in the
      // page all the same, so it shows them at once and the viewer's browser tries only the components that changed
      // since (their signature differs), never every one again.
      const { readSaved, savedFor, savedAt, withBaked, themesOf, RESULTS_FILE } = await import('./control-center-bake.mjs');
      const { readPage } = await import('./control-center-files.mjs');
      const page = resolve(ROOT, r.out), saved = savedFor(readSaved(join(ROOT, RESULTS_FILE)), themesOf(readPage(page)));
      if (Object.keys(saved).length) {
        const html = readFileSync(page, 'utf8'), next = withBaked(html, { at: savedAt(join(ROOT, RESULTS_FILE)), themes: saved });
        if (next !== html) writeFileSync(page, next);
        console.log(`   Accessibility from the saved results (${RESULTS_FILE}): a component changed since is tried by the browser that opens the page.`);
        // A quick build writes the page only: the contracts keep what the last full build measured.
        if (!QUICK) { const fa = await import('./contract-a11y.mjs');
          fa.writeA11yFacts(ROOT, fa.factsFile(saved, savedAt(join(ROOT, RESULTS_FILE)))); }
      }
    }
    timing.mark('accessibility tried in a browser');
    // The page's own pages pictured in the browser and compared with the last build's (control-center-shots.mjs): a layout
    // that moved shows before anyone opens it. A whole guide built with the browser only; it never fails the build. Only
    // in a folder that keeps its builds (a guide was there before this one): a first build, and CI, whose folder is
    // thrown away after the run, would picture what nothing is ever compared with.
    if (!QUICK && !process.argv.includes('--no-a11y-bake') && controlCenterOf(ccConfig)?.bakeA11y !== false && !r.scope && !SCOPE_COMPONENTS.length && existsSync(r.out) && keptBefore && !process.env.CI) {
      try {
        const { guideShots, shotLines } = await import('./control-center-shots.mjs');
        const shotsDir = join(ROOT, OUT_DIR, 'control-center-shots');
        for (const line of shotLines(await guideShots(resolve(ROOT, r.out), shotsDir), shotsDir, ROOT)) console.log(line);
      } catch (e) { console.log(`   The control center's own pages not pictured (${String(e.message).split('\n')[0]}).`); }
    }
    timing.mark("the guide's own pages pictured");
    // Each open task's age in the page (how long since an audit first found it), from the record a build with the browser
    // keeps: also in a page built without it, as of that build.
    {
      const { OPEN_FILE, readOpenSince, withOpenSince } = await import('./control-center-bake.mjs');
      const since = readOpenSince(join(ROOT, OPEN_FILE));
      if (Object.keys(since).length) { const page = resolve(ROOT, r.out), html = readFileSync(page, 'utf8'), next = withOpenSince(html, since); if (next !== html) writeFileSync(page, next); }
    }
    // The themes this person keeps (their themes folder, a module's data folder, or saved beside the page) that the
    // team's themes store lacks, or holds older: sent with each build when GitLab lets them write it, so a theme made
    // reaches everyone.
    if (!QUICK) { const st = await import('./stores.mjs');
      if (st.storesOf(ccConfig).themes.write) {
        const { systemSlug, ownThemeDirs } = await import('./theme-editor.mjs');
        const files = st.themesToShare(ROOT, [...ownThemeDirs(ROOT, ccConfig), dirname(resolve(ROOT, r.out))], systemSlug(ccConfig));
        if (files.size) console.log((await st.pushStore(ROOT, ccConfig, 'themes', files, `Theme${files.size === 1 ? '' : 's'} shared by a control center build: ${[...files.keys()].map((k) => k.split('/').pop()).join(', ')}`, { offline: STORE_OFFLINE })).line);
      } }
    // The page is held to the system it shows: its own CSS uses the system's tokens and nothing else.
    const { checkFile, checkLines, failures } = await import('./control-center-check.mjs');
    const found = checkFile(r.out);
    for (const line of checkLines(found)) console.log(line);
    // A job of the project's own that would publish the page without the files beside it (written before the page had
    // them, or by hand): said here, and the check before publishing (--control-center-check) stops it.
    { const { pageOnlyCopies, pageOnlyLines } = await import('./publish-job.mjs');
      for (const line of pageOnlyLines(pageOnlyCopies(ROOT, controlCenterOf(ccConfig)?.out ?? slashed(relative(ROOT, r.out))))) console.log(line); }
    // The page the team opens, when it is behind: published from this build where the setup asks for it
    // ("controlCenter": { "publish": "auto" }) and GitLab lets this person write it; else said, with the command.
    // This build committed a fix to the intent layer (intentLayer.autoFix): the page just built shows it, so it is
    // published where the team's guide lives now, not when someone publishes next.
    let published = null;   // sent to the page the team opens (true), left behind it (false), or not asked (null)
    const followed = !QUICK && !failures(found).length && !drawBroke.length && !SCOPE_COMPONENTS.length && !process.argv.includes('--no-publish') && await followLayer(ccConfig, [], { build: false });
    if (QUICK) console.log(`⚡ A quick build, for you to look at: accessibility from the saved results, the prototypes from Figma as last measured, nothing sent or published. The team's page is a full build (--control-center).`);
    else if (!followed && !failures(found).length && !drawBroke.length && !STORE_OFFLINE && !SCOPE_COMPONENTS.length) {
      try {
        const g = await (await import('./guide-freshness.mjs')).freshness(ROOT, ccConfig, { ...(await guideEnv()), force: true });
        if (g.behind && controlCenterOf(ccConfig)?.publish === 'auto' && !process.argv.includes('--no-publish')) { const sent = await publishGuide(ccConfig, resolve(ROOT, r.out)); published = sent.ok !== false; console.log(sent.line); }
        else { if (g.behind) published = false; for (const l of g.lines ?? []) console.log(`${l}${g.behind ? ` Publish this build with rms-design-system-engine --publish-control-center (or set "controlCenter": { "publish": "auto" } so a build does it).` : ''}`); }
      } catch { /* said on the next run */ }
    }
    // --notify: the build in one line, in the team's chat, so a page that failed its check or was never published is
    // known when the build ends, not when somebody opens an old one (chat-notify.mjs). A quick build is nobody's page.
    if (process.argv.includes('--notify') && !QUICK) {
      const cn = await import('./chat-notify.mjs');
      const text = cn.buildMessage({ project: ccConfig.name ?? null, components: r.scope ? null : counted, problems: failures(found).length, published: followed ? true : published, url: cn.jobUrl() });
      const { sent, why } = await cn.notify(text);
      console.log(sent ? `💬 ${why}: ${text}` : C.yellow(`⚠️  --notify: ${why}`));
    }
    timing.mark('page check, stores and publish');
    timing.writeTiming(ROOT, OUT_DIR, QUICK ? 'control-center --quick' : 'control-center');   // a quick build never stands in for the full one's times
    if (process.argv.includes('--timing')) for (const l of timing.timingLines()) console.log(C.dim(l));
    process.exit(failures(found).length || numbersFailed || drawBroke.length ? 1 : 0);
  } catch (e) {
    console.error(`❌ control center not built: ${e.message}`);
    if (process.argv.includes('--notify')) { try { const cn = await import('./chat-notify.mjs'); const { sent, why } = await cn.notify(cn.buildMessage({ built: false, why: String(e.message).split('\n')[0], url: cn.jobUrl() })); if (!sent) console.log(C.yellow(`⚠️  --notify: ${why}`)); } catch { /* the build's own error is said above */ } }
    process.exit(1);
  }
}

// ── --guide-status: is the control center the team opens behind what it is built from, and is its pipeline running ──
if (process.argv.includes('--guide-status')) {
  let gcfg; try { gcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(2); }
  const g = await (await import('./guide-freshness.mjs')).freshness(ROOT, gcfg, { ...(await guideEnv()), force: true });
  for (const l of (await import('./auto-build.mjs')).roundLines(ROOT)) console.log(l);   // what this folder's last round did
  if (g.why) { console.log(`ℹ️  ${g.why}: nothing to compare.`); process.exit(0); }
  console.log(g.lines.length ? g.lines.join('\n') : `✅ The control center the team opens is up to date${g.publishedAt ? ` (published ${String(g.publishedAt).slice(0, 10)})` : ''}.`);
  console.log(g.behind ? 'NEXT: tell the person the line above; to bring it up to date, rms-design-system-engine --control-center then --publish-control-center (or "controlCenter": { "publish": "auto" }), where GitLab lets them write the store.' : 'NEXT: tell the person the line above.');
  process.exit(0);
}

// ── --control-center-check [page]: the same check on a page already built (after a project added its own links) ──
if (process.argv.includes('--control-center-check')) {
  const i = process.argv.indexOf('--control-center-check');
  let page = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
  if (!page) { try { const c = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); page = controlCenterOf(c)?.out ?? defaultPage(ROOT); } catch { page = defaultPage(ROOT); } }
  const { checkFile, checkLines, failures } = await import('./control-center-check.mjs');
  const { pageOnlyCopies, pageOnlyLines } = await import('./publish-job.mjs');
  try {
    const found = checkFile(resolve(ROOT, page)); for (const line of checkLines(found)) console.log(line);
    // A job that would publish the page without its files beside it stops here, before it publishes a blank page.
    const alone = pageOnlyCopies(ROOT, slashed(relative(ROOT, resolve(ROOT, page)))); for (const line of pageOnlyLines(alone, { stop: true })) console.log(line);
    process.exit(failures(found).length || alone.length ? 1 : 0);
  }
  catch (e) { console.error(`❌ control center not checked: ${e.message}`); process.exit(1); }
}

// ── --publish-control-center: the CI job that publishes the control center, one link the team shares (publish-job.mjs) ──
// GitHub Pages or GitLab Pages, as the project's git remote says (--host github|gitlab to choose); --print shows the
// job without writing it. Never overwrites a job that is there, never commits.
if (process.argv.includes('--publish-control-center')) {
  // Built only where it belongs: never inside one of the team's stores (build-place.mjs), unless the person says --here.
  { const bp = (await import('./build-place.mjs')).guideHere(ROOT); if (bp.stop) { for (const l of bp.lines) console.log(l); process.exit(1); } }
  if (!process.env.CI) await (await import('./run-lock.mjs')).waitForRound(ROOT);   // never beside a round
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  // A control center store (ds-config.json → stores.controlCenter): the page built last, and what it links to beside it (never the rest of its folder), sent there,
  // when GitLab lets this person write it; the team's own pipeline serves it from there.
  { const st = await import('./stores.mjs');
    if (st.storesOf(pcfg).controlCenter.write && !process.argv.includes('--print') && !_argValue('--host')) {
      const page = resolve(ROOT, controlCenterOf(pcfg)?.out ?? defaultPage(ROOT));
      if (!existsSync(page)) { console.log(`❌ No control center built yet at ${slashed(relative(ROOT, page))}: rms-design-system-engine --control-center first.`); process.exit(1); }
      const r = await publishGuide(pcfg, page);
      console.log(r.line);
      // So it updates by itself from now on: the store's own job, and the intent layer's job that starts it (written to
      // the engine's output folder for the person to add; never in CI, where this is that job publishing).
      // The store's own default branch (its project says it), so the jobs never assume one named main.
      const place = { ...st.storesOf(pcfg).controlCenter.write, notify: st.storesOf(pcfg).controlCenter.notify };   // the CI it tells says which CI the team builds on
      if (!place.branch && place.gitlab && !process.env.CI) { try { const api = st.gitlabApi(ROOT, place); const b = api.error ? null : await api.get(''); if (b?.ok) place.branch = (await b.json())?.default_branch ?? undefined; } catch { /* the link's own branch, else main */ } }
      const jobs = process.env.CI ? [] : (await import('./publish-job.mjs')).writeStoreJobs(ROOT, pcfg, place);
      for (const l of jobs) console.log(l);
      console.log(r.ok ? `NEXT: tell the person where it went (the line above)${jobs.length ? ', and what the lines after it say to add once so it updates by itself' : ''}.` : 'NEXT: tell the person the line above; nothing was sent.');
      process.exit(r.ok ? 0 : 1);
    } }
  const { writePublishJob, githubJob, gitlabJob, hostOf, productRepos } = await import('./publish-job.mjs');
  const host = _argValue('--host') ?? null;
  if (host && !/^(github|gitlab)$/.test(host)) { console.error('❌ --host is github or gitlab.'); process.exit(1); }
  if (process.argv.includes('--print')) {
    const h = host ?? hostOf(ROOT) ?? 'github';
    const out = controlCenterOf(pcfg)?.out ?? defaultPage(ROOT);
    console.log((h === 'gitlab' ? gitlabJob : githubJob)({ out, products: productRepos(ROOT) }));
    process.exit(0);
  }
  const r = writePublishJob(ROOT, pcfg, { host });
  for (const l of r.lines) console.log(l);
  console.log(r.wrote ? `NEXT: tell the person the job is written (${r.file}) and what the lines above say to do once; commit it only when they ask.` : r.file ? 'NEXT: tell the person what the line above says; change nothing.' : 'NEXT: ask the person whether the project is on GitHub or GitLab, then run this again with --host.');
  process.exit(r.file || r.wrote ? 0 : 1);
}

// ── --census: every value written by hand in the project's styles, with the token to use ──
// Lists each file's literal colours, sizes, durations, layers and shadows, the files that guess most first; keeps the
// count in design-system-engine-census.json so it only falls (the first run writes it, a run with fewer lowers it, a
// file with more than it fails the run).
if (process.argv.includes('--census')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const rc = await import('./raw-census.mjs');
  const census = rc.censusOf(ROOT, ccfg), against = rc.censusAgainst(census, rc.readCensusBaseline(ROOT));
  const all = process.argv.includes('--all');
  for (const l of rc.censusLines(census, against, all ? { top: Infinity, each: Infinity } : {})) console.log(l);
  if (against.first || against.fell) rc.writeCensusBaseline(ROOT, census);
  if (!all && census.files.some((f) => f.findings.length > 8)) console.log('   (--census --all lists every line)');
  // A var() fallback that is none of its token's values (var-fallbacks.mjs): advice, outside the count, since a fallback
  // only shows where the theme did not load.
  { const vf = await import('./var-fallbacks.mjs');
    for (const l of vf.fallbackLines(vf.fallbacksOf(ROOT, ccfg), all ? { top: Infinity } : {})) console.log(l); }
  // --fix: the patch that writes each exact token where its value was, for a person to apply (token-match.mjs). The
  // engine changes no code: the patch is handed back. A nearest token is named above and left for the person.
  if (process.argv.includes('--fix')) {
    const { codeFixes } = await import('./token-match.mjs');
    const { patch, count } = await codeFixes(census.files, (f) => { try { return readFileSync(resolve(ROOT, f), 'utf8'); } catch { return ''; } });
    const out = join(dirname(codeSnapshotPath(ccfg)), 'handback', 'hand-written-values.diff');
    // Tried before it is offered (patch-proof.mjs): it applies, and the census run again on the patched files no longer
    // finds a value the patch gave its token.
    let proof = { offer: true, line: null };
    if (count) {
      const fixed = new Set(census.files.flatMap((f) => f.findings.filter((x) => /^var\(--[\w-]+\)/.test(String(x.token ?? '')) && x.value).map((x) => `${f.file}|${x.line}|${x.value}`)));
      const { offered } = await import('./patch-proof.mjs');
      proof = offered(ROOT, patch, { what: 'hand-written-values.diff', cfg: ccfg, recheck: (read) => census.files.flatMap((f) => {
        const text = ['.vue', '.svelte', '.html', '.htm'].some((x) => f.file.toLowerCase().endsWith(x)) ? rc.styleOnly(read(f.file)) : read(f.file);
        return rc.censusText(text, census.tokens, { theme: census.themePaths.includes(f.file) }).filter((x) => fixed.has(`${f.file}|${x.line}|${x.value}`)).map((x) => `${f.file}:${x.line} still writes ${x.value}`);
      }) });
      if (proof.line) console.log(proof.line);
    }
    if (count && proof.offer) { mkdirSync(join(ROOT, dirname(out)), { recursive: true }); writeFileSync(join(ROOT, out), patch); console.log(`\nThe patch for ${count} value${count === 1 ? '' : 's'} whose token holds it exactly: ${slashed(out)}`); console.log(`NEXT: show the person the patch; apply it only when they say yes (git apply ${slashed(out)}), then run rms-design-system-engine --census again.`); }
    else console.log('\nNo value here has a token that holds it exactly: each one is named above with the nearest, for the person to choose.');
  }
  process.exit(against.grew.length ? 1 : 0);
}

// ── --token-files: the team's own token files held to the W3C token format, DTCG 2025.10 (token-file-check.mjs) ──
// Every finding with its file, its line and the section of the specification it breaks. Advice: it fails no run.
if (process.argv.includes('--token-files')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the files are found without it */ }
  const tf = await import('./token-file-check.mjs');
  const r = tf.tokenFileCheck(ROOT, ccfg);
  if (!r.files.length) console.log('No token file in the code: none named .tokens or .tokens.json, none with $value in a tokens folder, and paths.tokenFiles names none.');
  for (const l of tf.tokenFileLines(r, { top: Infinity, each: Infinity })) console.log(l);
  // The files a build writes from them, built again and compared: a value edited by hand (built-token-check.mjs).
  const bt = await import('./built-token-check.mjs');
  for (const l of bt.builtTokenLines(bt.builtTokenCheck(ROOT, ccfg), { top: Infinity, each: Infinity })) console.log(l);
  process.exit(0);
}

// ── --token-removals: the system's tokens against its last release (token-removals.mjs) ──
// A token taken out with no warning, or a deprecation that half the modes carry, that went away in silence or that a new
// token was born with, each with the products that still use it and where. Exit 1 when one is held, 2 when nothing could
// be compared or not all of it, so a pipeline never reads that as a pass.
if (process.argv.includes('--token-removals')) {
  let rcfg = {};
  try { rcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the files are found without it */ }
  const tr = await import('./token-removals.mjs');
  const r = await tr.tokenRemovals(ROOT, rcfg);
  for (const l of tr.removalLines(r)) console.log(l);
  if (r.held.length) console.log('NEXT: change each one as its last line says, or, when it is on purpose, keep it with the person\'s reason: rms-design-system-engine --keep --match <the token> --reason "<why>".');
  process.exit(r.held.length ? 1 : r.state === 'compared' ? 0 : 2);
}

// ── --token-leaving: the tokens kept out of new work, and who took one up since (token-leaving.mjs) ──
// The first run keeps the places that use each one in design-system-engine-leaving.json; every later one is held against
// it. --record takes up a product that was not read that day, and never lets a new use in. Exit 1 on a new use, 2 when one
// could not be told from an old one. On CI nothing is written: a record made there would be lost with the run.
if (process.argv.includes('--token-leaving')) {
  let lcfg = {};
  try { lcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the files are found without it */ }
  const tl = await import('./token-leaving.mjs');
  const r = await tl.tokenLeaving(ROOT, lcfg, { record: process.env.CI ? false : process.argv.includes('--record') ? 'again' : 'first' });
  for (const l of tl.leavingLines(r)) console.log(l);
  if (r.fresh.length) console.log('NEXT: write the token each line names, or, when it is on purpose, keep it with the person\'s reason: rms-design-system-engine --keep --match <the token> --reason "<why>".');
  process.exit(r.fresh.length ? 1 : r.state === 'partial' ? 2 : 0);
}

// ── --variations: what each variation may change (variation-lists.mjs) ──
// Each variation's list, where it reaches past it, and the order two that set the same token apply in. Exit 1 only when a
// list or an order the team wrote is broken: a list read from the system is a question, and fails nothing.
if (process.argv.includes('--variations')) {
  let vcfg = {};
  try { vcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the stylesheets are found without it */ }
  const vl = await import('./variation-lists.mjs');
  const r = await vl.variationsOf(ROOT, vcfg);
  for (const l of vl.variationLines(r, { all: true })) console.log(l);
  if (r.findings.length) console.log('NEXT: ask the person about each one. To allow it, add it to that variation\'s list under "variations" in ds-config.json, or keep one alone with their reason: rms-design-system-engine --keep --match <the token> --reason "<why>".');
  process.exit(r.findings.some((f) => f.team && (f.kind === 'variation-outside' || f.kind === 'variation-order')) ? 1 : 0);
}

// ── --figma-edits: the Figma side of the hand-back, written by the engine, applied only when a person says yes ──
// The construction grammar as this project's Figma capture and the team's decisions give it (construction-grammar.mjs).
async function constructionGrammar(ROOT, ccfg) {
  const { grammarOf } = await import('./construction-grammar.mjs');
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const authored = read(resolve(ROOT, ccfg.contracts?.authored ?? 'contract.authored.json')) ?? {};
  const props = read(ccfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  // How the code builds a component (code-grammar.mjs), beside Figma's: its decided rules fail the check the same way.
  let code = null;
  try { code = (await (await import('./code-grammar.mjs')).codeGrammarFor(ROOT, ccfg, { figmaProps: props, textStyles: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.typography ?? null, answers: authored.construction ?? {} })).code; } catch { /* no component files */ }
  // The code's layout parts (a stack, a cluster), so each auto-layout frame is checked against what the code calls it.
  const layouts = code?.vocabulary?.layouts ?? null;
  return { ...grammarOf({ props, structure: read(ccfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {}, values: read('component-values.snapshot.json') ?? {}, varNames: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.variableScopes ?? {}, tokens: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.figmaTokens ?? null, brokenAliases: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.brokenAliases ?? null, textStyles: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? null, examples: read(ccfg.paths?.snapshotExamples ?? slashed(join(dirname(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))) ?? null, tiers: ccfg.tiers ?? null, skeleton: read((await import('./figma-capture.mjs')).componentFiles(ccfg).skeleton) ?? {}, layouts }, { answers: authored.construction ?? {} }), ...(code?.rules.length || code?.lint ? { code } : {}) };
}
// ── --construction-check: fails (exit 1) when a component breaks a rule the team decided; for CI, beside the gates ──
// Two severities, so a pipeline says both things at once: a rule the team decided and a component breaks is an error
// and fails the run; one most components follow that the team has not decided yet is a warning, said and never failed,
// so a pipeline shows the work ahead without blocking on it. --warnings-as-errors fails on both, and --json writes the
// same as data, for a job that posts it.
if (process.argv.includes('--construction-check')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { constructionLines, checkSeverities, checkEntry, holdRules } = await import('./construction-grammar.mjs');
  const g = await constructionGrammar(ROOT, ccfg);
  // A rule every component followed when the contracts were last built is held: breaking it now fails the check.
  // Read where the check runs: the file on disk, else its last committed version, and said when neither is there.
  const hr = await import('./held-rules.mjs');
  const heldFile = join(ccfg.contracts?.out ?? 'contracts', 'construction.json');
  const builtBefore = hr.readHeld(ROOT, heldFile);
  holdRules(g, builtBefore.doc);
  const heldSaid = hr.heldLine(builtBefore, slashed(heldFile));
  if (!g.figma.rules.length && !g.code?.rules.length) { console.log('❌ No construction grammar: it is read from the Figma capture and the component files. Refresh Figma (--recipe refresh-figma), then ask again.'); process.exit(2); }
  const lines = constructionLines(g);
  const { errors: broken, warnings: warned } = checkSeverities(g);
  const strict = process.argv.includes('--warnings-as-errors');
  if (process.argv.includes('--json')) {
    const out = { errors: broken.map((r) => checkEntry(r, 'error')), warnings: warned.map((r) => checkEntry(r, 'warning')) };
    // What the team's own linters report, as they report it: said, never failed on, since their own run is theirs to fail.
    console.log(JSON.stringify({ ...out, counts: { errors: out.errors.length, warnings: out.warnings.length }, held: { from: builtBefore.from, ...(builtBefore.commit ? { commit: builtBefore.commit } : {}) }, ...(g.code?.lint ? { lint: g.code.lint } : {}) }, null, 2));
    process.exit(out.errors.length || (strict && out.warnings.length) ? 1 : 0);
  }
  // --github: each place that breaks a rule as an annotation a pull request shows, an error or a warning as its rule is
  // (the ready-made Action, templates/actions/construction-check, runs this).
  if (process.argv.includes('--github')) { const { annotationsOf } = await import('./construction-grammar.mjs'); for (const l of annotationsOf([...broken.map((r) => checkEntry(r, 'error')), ...warned.map((r) => checkEntry(r, 'warning'))])) console.log(l); }
  if (heldSaid) console.log(heldSaid);
  console.log(lines.length ? lines.join('\n') : 'ℹ️  The team has not decided any construction rule yet: nothing to fail. The control center\'s Rules page lists the rules to decide.');
  // The team's own linters, run with the team's config (presets included): what they report, or why one could not run.
  // Said beside the rules and never failed on: the team's own lint run is the one that fails on its findings.
  const teamLint = (await import('./code-grammar.mjs')).teamLintLines(g.code?.lint);
  if (teamLint.length) console.log(`\n${teamLint.join('\n')}`);
  if (warned.length) {
    console.log(`\n⚠️  ${warned.length} rule${warned.length === 1 ? '' : 's'} the team has not decided yet, already broken (a warning${strict ? ', failing the run: --warnings-as-errors' : ', never a failure'}):`);
    for (const r of warned.slice(0, 8)) console.log(`     ${r.says}: ${r.follows} of ${r.of} follow it, ${r.toFix.length} to fix`);
    if (warned.length > 8) console.log(`     and ${warned.length - 8} more (the control center's Rules page lists each).`);
  }
  console.log(broken.length ? 'NEXT: tell the person which components break which rule, and the fix the Rules page names; change nothing in Figma unless they ask.' : 'NEXT: none');
  process.exit(broken.length || (strict && warned.length) ? 1 : 0);
}
// ── A change to a component the system has, in Figma, with its change report (component-change.mjs) ──
// --figma-binds [<component>…]: every value in the library that a variable of the system holds exactly, bound to it in one run, for one
// yes (token-match.mjs bindGroups, figma-ops.mjs opsScript groups). Only exact matches: nothing changes how it looks,
// so nothing is added to the system and no sign-off is asked, as a binding per component never asked one. The list is
// shown, the script waits for the person's yes, and the way back is written from what the run reports, as every write is.
if (process.argv.includes('--figma-binds')) {
  let bcfg = {};
  try { bcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const tm = await import('./token-match.mjs');
  const { opsScript } = await import('./figma-ops.mjs');
  const { mayWrite } = await import('./writes.mjs');
  const values = read('component-values.snapshot.json'), vars = read(bcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
  const props = read(bcfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  if (!values || !vars) { console.log('❌ --figma-binds reads the Figma capture (component-values.snapshot.json and the variables snapshot): run rms-design-system-engine --refresh-figma first.'); process.exit(2); }
  // Component names after the flag keep it to them: --figma-binds card badge.
  const named = process.argv.slice(process.argv.indexOf('--figma-binds') + 1).filter((x, k, all) => !x.startsWith('--') && all.slice(0, k).every((y) => !y.startsWith('--')));
  const only = named.length ? new Set(named) : null;
  const matches = tm.figmaMatches(values, vars, { leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, bcfg) }).filter((m) => !only || only.has(m.component));
  const { groups, left } = tm.bindGroups(tm.bindOps(matches), props);
  const n = groups.reduce((a, g) => a + g.ops.length, 0);
  if (!n) { console.log('No value in the library has a variable of the system holding it exactly: nothing to bind. The nearest ones, if any, are in the audit\'s Figma file hygiene block, for a person to choose.'); process.exit(0); }
  console.log(`🎨 ${n} value${n === 1 ? '' : 's'} in ${groups.length} component${groups.length === 1 ? '' : 's'} bound to the variable that holds each exactly, in one run:`);
  for (const g of groups) console.log(`   ${g.component}: ${g.ops.map((o) => `${o.field} of ${o.layer || 'its frame'} → ${o.variable}`).slice(0, 6).join(' · ')}${g.ops.length > 6 ? ` · and ${g.ops.length - 6} more` : ''}`);
  if (left.length) console.log(`   Left out, with no node in the Figma capture: ${left.join(', ')}.`);
  const fig = mayWrite(bcfg, 'figma');
  if (fig.answer === 'no') { console.log(`NEXT: this project does not let the engine write the design file${fig.why ? ` (${fig.why})` : ''}, so no script was written. The list above is for whoever owns Figma.`); process.exit(0); }
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'figma-binds.json'), JSON.stringify({ at: new Date().toISOString(), groups }, null, 2) + '\n');
  writeFileSync(join(dir, 'figma-apply.js'), opsScript([], { groups, what: 'figma-binds', keys: libraryKeys() }));
  console.log(`   (${OUT_DIR}/handback/figma-binds.json · ${OUT_DIR}/handback/figma-apply.js)`);
  console.log(`NEXT: ${fig.answer === 'yes' ? 'run' : 'show the person the list above and ask once; only when they say yes, run'} the script in ${OUT_DIR}/handback/figma-apply.js with the Figma MCP's use_figma${bcfg.figmaFileKey ? ` (fileKey ${bcfg.figmaFileKey})` : ''} as written, and report what it returns (changed, skipped, missing); the engine writes the way back from what it reports. Then refresh the Figma snapshots (rms-design-system-engine --refresh-figma).`);
  process.exit(0);
}
// --figma-change <component> "<change>" [--ops <file.json>] [--task <issue link>] [--signed-off "<who>"]: the change spec
// (only what changes), checked against the system, the report of what it changes (the component now beside it once the
// change is made), where it is used, what breaks and the faults it already had; then the Figma script, once nothing is
// left to answer and someone signed off what it adds or breaks. --task reads the change from the team's tracker (a
// GitLab issue). --change-report <component>, once Figma is read again: the read before beside the read after, and
// where it is not what the change said.
if (process.argv.includes('--figma-change') || process.argv.includes('--change-report')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { grammarOf } = await import('./construction-grammar.mjs');
  const { modelOf, opsScript } = await import('./figma-ops.mjs');
  const { parseChange, changeOf, changeLines, realOf, realLines } = await import('./component-change.mjs');
  const { mayWrite } = await import('./writes.mjs');
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const authored = read(ccfg.contracts?.authored ?? 'contract.authored.json') ?? {};
  const propsFile = ccfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json';
  const props = read(propsFile) ?? {};
  const structure = read(ccfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
  const values = read('component-values.snapshot.json') ?? {}, varNames = read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.variableScopes ?? {};
  const skeleton = read((await import('./figma-capture.mjs')).componentFiles(ccfg).skeleton) ?? {};
  const captures = { props, skeleton, values, varNames };
  const cmd = 'rms-design-system-engine';
  const flag = process.argv.includes('--figma-change') ? '--figma-change' : '--change-report';
  const pos = process.argv.slice(process.argv.indexOf(flag) + 1).filter((a, k, all) => !a.startsWith('--') && all.slice(0, k).every((b) => !b.startsWith('--')));
  const component = pos[0];
  if (!component || !props[component]) { console.log(`❌ ${flag} takes a component Figma has: ${cmd} ${flag} <component>${flag === '--figma-change' ? ' "<the change>"' : ''}${component ? ` (no ${component} in the Figma capture)` : ''}.`); process.exit(2); }
  const changesDir = join(ROOT, OUT_DIR, 'changes'), changeFile = join(changesDir, `${component}.change.json`);
  if (flag === '--change-report') {
    const ch = read(changeFile);
    if (!ch) { console.log(`❌ No change to report for ${component}: ${cmd} --figma-change ${component} "<the change>" writes one.`); process.exit(2); }
    const readAt = props._updated ?? skeleton._updated ?? null;
    if (readAt && ch.at && new Date(readAt) < new Date(ch.at)) console.log(`⚠️  Figma was last read ${readAt}, before the change (${ch.at}): refresh the Figma snapshots (${cmd} --refresh-figma) and ask again.`);
    const result = realOf(ch, modelOf(component, captures));
    for (const l of realLines(result, component)) console.log(l);
    // The way back from this change (figma-undo.mjs), written from what the run itself reported: whether there is one,
    // and, once it has been run, whether the read after is the same as the read before.
    const { undoLines } = await import('./figma-undo.mjs');
    const handback = join(ROOT, OUT_DIR, 'handback');
    // The record counts as this change's only when it was written after the change, and the run counts as that
    // record's only when it ran after it: a way back from another component's change says nothing about this one.
    const rec = read(join(handback, 'figma-undo.json'));
    const undoRec = rec && ch.at && rec.at >= ch.at ? rec : null;
    const ran = read(join(handback, 'figma-undone.json'));
    const undone = undoRec && ran && ran.at >= undoRec.at ? ran : null;
    if (undone?.refused) {
      console.log(`⚠️  The way back refused to run ${undone.at} and changed nothing: part of this change has no way back${undoRec.cannot.length ? ` (${undoRec.cannot.map((c) => c.what).join('; ')})` : ''}. The change still stands, and the file's version history is the only way back from it.`);
    } else if (undone) {
      console.log(result.real.length
        ? `❌ The way back ran ${undone.at}, and the read after is still not the read before (${result.real.length} difference${result.real.length === 1 ? '' : 's'} above): the change was not taken back in full.`
        : `✅ The way back ran ${undone.at}, and the read after is the same as the read before: the change is taken back.`);
    } else for (const l of undoLines(undoRec, { script: slashed(relative(ROOT, join(handback, 'figma-undo.js'))) })) console.log(l);
    ch.undo = undoRec ? { at: undoRec.at, complete: undoRec.complete, steps: undoRec.steps, cannot: undoRec.cannot, ...(undone ? { ranAt: undone.at, ...(undone.refused ? { refused: true } : { backToBefore: !result.real.length }) } : {}) } : null;
    ch.done = [...(ch.done ?? []), { at: new Date().toISOString(), readAt, real: result.real, mismatch: result.mismatch }];
    writeFileSync(changeFile, JSON.stringify(ch, null, 2) + '\n');
    // Kept once made, for the control center's History and the component's own (a new change replaces the
    // one waiting, never this).
    mkdirSync(join(changesDir, 'done'), { recursive: true });
    writeFileSync(join(changesDir, 'done', `${component}-${String(ch.at).replace(/[:.]/g, '-')}.json`), JSON.stringify(ch, null, 2) + '\n');
    console.log(undone?.refused ? 'NEXT: tell the person the change still stands and what has no way back; change nothing in Figma unless they ask.'
      : undone ? `NEXT: tell the person whether the change is taken back${result.real.length ? ', and what is still not the read before: what is left needs a person, and the file\'s version history is the only way back from it' : ''}.`
      : result.mismatch.length ? `NEXT: tell the person what is not what the change said, and that the way back above can take it back if they want it taken back; change nothing in Figma unless they ask (${slashed(relative(ROOT, changeFile))}).`
        : `NEXT: tell the person; then run ${cmd} --construction-check and ${cmd} --hygiene, and say what they find on ${component}.`);
    process.exit(0);
  }
  let asked = pos[1] ?? '';
  const task = _argValue('--task');
  if (task) {
    const m = String(task).match(/^(https?:\/\/.+?)\/-\/(?:issues|work_items)\/(\d+)/);
    if (!m) { console.log(`❌ --task takes the link of a GitLab issue (…/-/issues/<number>): ${task}`); process.exit(2); }
    const { issuesProject } = await import('./issues-gitlab.mjs');
    const { plainGet } = await import('./gitlab-source.mjs');
    const where = await issuesProject(m[1], { ROOT });
    if (where.why) { console.log(`❌ The task could not be read: ${where.why}.`); process.exit(2); }
    const r = await plainGet(`${where.base}/issues/${m[2]}`, { headers: where.headers });
    const issue = r?.ok ? await r.json() : null;
    if (!issue) { console.log(`❌ The task could not be read (GitLab answered ${r?.status ?? 0}).`); process.exit(2); }
    asked = [issue.title, String(issue.description ?? '').trim()].filter(Boolean).join('\n').slice(0, 1200);
    console.log(`The task (${where.where}#${m[2]}): ${issue.title}`);
  }
  let ops = [], unread = [];
  const opsFile = _argValue('--ops');
  if (opsFile) { try { const j = JSON.parse(readFileSync(resolve(ROOT, opsFile), 'utf8')); ops = Array.isArray(j) ? j : j.ops ?? []; } catch (e) { console.log(`❌ --ops: ${e.message}`); process.exit(2); } }
  else ({ ops, unread } = parseChange(asked, modelOf(component, captures)));
  if (!ops.length) {
    console.log(`${component}: the change${asked ? ` ("${asked.split('\n')[0]}")` : ''} is not one the engine reads in words${unread.length ? ` (${unread.length} part${unread.length === 1 ? '' : 's'} not read)` : ''}.`);
    console.log(`NEXT: write it as operations (cookbook/change-component-figma.md), only what changes, with the component's own layers, axes and properties and the system's variables and components (${cmd} --query ${component} lists them), and run ${cmd} --figma-change ${component} --ops <file>.`);
    process.exit(0);
  }
  const contract = read(join(ccfg.contracts?.out ?? 'contracts', `${component}.contract.json`));
  const prev = read(changeFile);
  // Its instances in every team file, where Figma's library analytics may be read (an Enterprise plan); else why not.
  const { libraryUsage } = await import('./figma-analytics.mjs');
  const figmaToken = process.env.FIGMA_TOKEN ?? (() => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m.exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return null; })();
  const library = await libraryUsage(component, { fileKey: ccfg.figmaFileKey ?? null, token: figmaToken });
  const ch = changeOf({ component, asked: asked || prev?.asked || '', ops, captures, grammar: grammarOf({ props, structure, values, varNames, skeleton }, { answers: authored.construction ?? {} }), livesIn: contract?.livesIn ?? null, library, at: new Date().toISOString() });
  // Who made it, and who signed it off: never the same (sign-off.mjs). The same change asked again keeps its author and
  // a sign-off it already has (a second review's included). Local or shared, and on whom it waits (local-shared.mjs).
  const so = await import('./sign-off.mjs');
  const sameOps = !!prev && JSON.stringify(prev.ops) === JSON.stringify(ch.ops);
  const gitName = (await import('./decided-by.mjs')).decidedBy(ROOT, []);
  ch.author = (sameOps && prev.author) || so.authorNow() || (gitName ? { kind: 'person', name: gitName } : null);
  try { const { changeScope, usageFrom } = await import('./local-shared.mjs'); ch.scope = changeScope(ch, { usage: usageFrom(ROOT, ccfg), owners: ccfg.owners }); } catch { /* said without it */ }
  const who = _argValue('--signed-off');
  if (who) {
    const reviewer = { kind: 'person', name: who.trim() }, no = so.refusal({ author: ch.author, reviewer });
    if (no) { console.log(`❌ ${no}`); process.exit(1); }
    ch.signedOff = { by: who.trim(), at: ch.at, what: [...ch.held, ...ch.breaking].map((h) => h.what), author: ch.author, reviewer };
  } else if (sameOps && prev.signedOff) ch.signedOff = prev.signedOff;
  mkdirSync(changesDir, { recursive: true });
  writeFileSync(changeFile, JSON.stringify(ch, null, 2) + '\n');
  for (const l of changeLines(ch)) console.log(l);
  if (unread.length) console.log(`Not read (${unread.length}), left out: ${unread.join('; ')}. Write ${unread.length === 1 ? 'it' : 'them'} as operations (--ops) to add ${unread.length === 1 ? 'it' : 'them'}.`);
  console.log(`   (${slashed(relative(ROOT, changeFile))})`);
  if (ch.questions.length) { console.log(`NEXT: stop here and ask the person ${ch.questions.length === 1 ? 'the question' : `the ${ch.questions.length} questions`} above, with the system's own names (never a value of your own, nor one worked out from the code). Only once they answer, write every step as operations in a file and run ${cmd} --figma-change ${component} --ops <file>.`); process.exit(0); }
  if ((ch.held.length || ch.breaking.length) && !ch.signedOff) {
    const owner = ch.scope?.decider?.name;
    console.log(`NEXT: show the person the change above${ch.breaking.length ? ', and what it breaks' : ''}; it waits for someone to sign it off. Ask who (${owner ? `${owner} decides for it in ds-config.json owners` : "the system's owner, or themselves if they are"}; never your own name: the one who made a change never signs it off), then run ${cmd} --figma-change ${component}${opsFile ? ` --ops ${opsFile}` : ` ${JSON.stringify(asked)}`} --signed-off "<who>".${so.reviewMode(ccfg) === 'agent-or-person' && !ch.breaking.length ? ` Or a second agent session reviews it: ${cmd} --second-review ${component}.` : ''}`);
    process.exit(0);
  }
  const nodes = {};
  for (const o of ch.ops) for (const n of [o.layer?.of, o.op === 'addProperty' && o.kind === 'swap' ? o.default : null]) if (n && props[n]?.nodeId) nodes[n] = props[n].nodeId;
  const fig = mayWrite(ccfg, 'figma');
  if (fig.answer === 'no') { console.log(`NEXT: this project does not let the engine write the design file${fig.why ? ` (${fig.why})` : ''}, so no script was written. The steps above are for whoever owns Figma.`); process.exit(0); }
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'figma-change.json'), JSON.stringify({ component, change: slashed(relative(ROOT, changeFile)), ops: ch.ops, signedOff: ch.signedOff ?? null }, null, 2) + '\n');
  writeFileSync(join(dir, 'figma-apply.js'), opsScript(ch.ops, { target: ch.nodeId, nodes, what: 'figma-change', keys: libraryKeys() }));
  console.log(`   (${slashed(relative(ROOT, join(dir, 'figma-change.json')))} · ${slashed(relative(ROOT, join(dir, 'figma-apply.js')))})`);
  console.log(`NEXT: ${fig.answer === 'yes' ? 'run' : 'show the person the change above and ask; only when they say yes, run'} the script in ${OUT_DIR}/handback/figma-apply.js with the Figma MCP's use_figma${ccfg.figmaFileKey ? ` (fileKey ${ccfg.figmaFileKey})` : ''} as written, and report what it returns (changed, skipped, missing); the engine writes the way back from what it reports, beside the change. ${KEYS_NEXT(`${cmd} --figma-change ${component}${opsFile ? ` --ops ${opsFile}` : ` ${JSON.stringify(asked)}`}`)}Then refresh the Figma snapshots (${cmd} --refresh-figma) and run ${cmd} --change-report ${component}.`);
  process.exit(0);
}
// ── A component built in Figma the system's way (component-spec.mjs, figma-ops.mjs) ──
// --spec "<description>" [--like <component>] [--name <name>] [--ops <file.json>]: the spec of a new component, made only
// of the system's variables and components, from the component it is like (.design-system-engine-out/specs/<name>.spec.json);
// what cannot be grounded is a question. --ops adds the operations that make it what was asked (figma-ops.mjs); run again
// with --name and --ops alone, the spec keeps what was asked.
// --figma-build <name> [--signed-off "<who>"]: the Figma script that builds it, once nothing is left to answer and someone
// signed off what it adds to the system (.design-system-engine-out/handback/figma-apply.js, the one the guard lets run).
// ── --spec-from-code <component>: a component only the code has, drawn into Figma from what the engine reads of it ──
// (code-to-figma.mjs). Its operations are written beside the specs and handed to --spec, which checks each against the
// system and asks what it cannot ground; --figma-build then builds it through the script the person says yes to.
if (process.argv.includes('--spec-from-code')) {
  let fcfg = {};
  try { fcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const want = _argValue('--spec-from-code');
  if (!want || want.startsWith('--')) { console.log('❌ --spec-from-code takes the component the code has: --spec-from-code <component>.'); process.exit(2); }
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const props = read(fcfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  const vars = read(fcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
  const squash = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // A file (a template, a pattern: src/templates/Settings.vue): drawn as a frame of the system's own components.
  if (/[/\\]|\.(vue|svelte|jsx|tsx|html)$/i.test(want)) {
    if (!existsSync(resolve(ROOT, want))) { console.log(`❌ No file ${want}.`); process.exit(2); }
    const text = readFileSync(resolve(ROOT, want), 'utf8');
    const { styleBlocksOf, walkCss, blankComments } = await import('./css-source.mjs');
    const { namesTextStyle } = await import('./code-grammar.mjs');
    const { classKind, templateOf } = await import('./class-components.mjs');
    const { opsFromMarkup, variablesByCss } = await import('./code-to-figma.mjs');
    const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
    const nspec = resolveNamingSpec(fcfg);
    const varOf = variablesByCss(vars.variableScopes ?? {}, (n) => { try { const v = tokenToVar(n, nspec, { raw: true }); return v ? (String(v).startsWith('--') ? v : `--${v}`) : null; } catch { return null; } });
    const rules = walkCss(blankComments(/\.(vue|svelte|html)$/i.test(want) ? styleBlocksOf(text) : ''), want);
    const ruleOf = (cls) => rules.filter((r) => r.selectors.some((x) => x.trim() === `.${cls}`));
    const declOf = (cls, prop) => ruleOf(cls).flatMap((r) => r.decls).filter((d) => d.prop === prop).pop()?.value ?? null;
    const BIND = { gap: 'gap', padding: 'padding', 'padding-inline': 'paddingX', 'padding-block': 'paddingY', 'background-color': 'fill', 'border-radius': 'radius' };
    const figmaNames = Object.keys(props).filter((n) => !n.startsWith('_'));
    const name = want.split(/[/\\]/).pop().replace(/\.[^.]+$/, '').replace(/^\w/, (c) => c.toLowerCase());
    // Each tag the file writes, by what the file itself imports it from (import HeaderPage from '@/…/headers/Page' is
    // <header-page>), and that file's component as the code reading pairs it with Figma's.
    const { codeInputs } = await import('./code-grammar.mjs');
    const comps = await codeInputs(ROOT, fcfg, { figmaProps: props });
    const { aliasReader, resolveImport } = await import('./path-aliases.mjs'), aliases = aliasReader(ROOT);
    const stemOf = (f) => slashed(f).replace(/\.(vue|svelte|jsx|tsx|js|ts)$/i, '').replace(/^\.\//, '');
    const byFile = new Map(comps.map((c) => [stemOf(c.file), c.name]));
    const byImport = new Map();
    for (const m of text.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) {
      const at = resolveImport(m[2], resolve(ROOT, want), { aliases }).file, target = stemOf(at ? relative(resolve(ROOT), at) : m[2]);
      const nm = byFile.get(target) ?? byFile.get(`${target}/index`);
      if (nm && figmaNames.includes(nm)) byImport.set(squash(m[1]), nm);
    }
    // The markup a page or a template is drawn from, read where each framework keeps it. Only a .vue file was read for
    // its template and everything else was handed over whole, so a Lit or an Angular component's script was read as
    // markup: its imports, its fields and its styles became layers. A class component's own template is read with the
    // same reader the code's grammar uses (class-components.mjs), and a JSX file is still handed over whole, since its
    // markup is what its render returns and markupTree finds it there.
    const classMarkup = classKind(want, text) ? templateOf(resolve(ROOT, want), text, (q) => { try { return readFileSync(q, 'utf8'); } catch { return ''; } }) : null;
    const ops = opsFromMarkup({ name, markup: /\.vue$/i.test(want) ? (text.match(/<template\b[^>]*>([\s\S]*)<\/template>/) ?? [])[1] ?? '' : classMarkup || text,
      componentOf: (tag) => byImport.get(squash(tag)) ?? figmaNames.find((n) => squash(n) === squash(tag) || squash(n) === squash(String(tag).replace(/^(base|app|ds|ui)[-.]?/i, ''))) ?? null,
      textStyleOf: (cls) => { for (const r of ruleOf(cls)) for (const inc of r.includes ?? []) { const st = namesTextStyle(vars.typography ?? null, inc.name); if (st) return st; } return namesTextStyle(vars.typography ?? null, cls) ?? null; },
      layoutOf: (cls) => { if (!cls) return null; const d = declOf(cls, 'flex-direction'), disp = declOf(cls, 'display'); return d ? { dir: /column/.test(d) ? 'VERTICAL' : 'HORIZONTAL' } : /flex/.test(disp ?? '') ? { dir: 'HORIZONTAL' } : null; },
      bindsOf: (cls) => Object.entries(BIND).flatMap(([prop, field]) => { const v = declOf(cls, prop); const cv = v && (/var\(\s*(--[\w-]+)/.exec(v) ?? [])[1]; return v ? [{ field, variable: (cv && varOf(cv)) ?? v }] : []; }) });
    const dir = join(ROOT, OUT_DIR, 'specs'); mkdirSync(dir, { recursive: true });
    const opsRel = slashed(join(OUT_DIR, 'specs', `${name}.from-code.ops.json`));
    writeFileSync(join(ROOT, opsRel), JSON.stringify({ from: want, ops }, null, 1) + '\n');
    console.log(`🧭 ${want} read as a frame of the system's components: ${ops.length} operations → ${opsRel}`);
    process.argv.push('--spec', '--name', name, '--ops', opsRel);
  } else {
  if (Object.keys(props).some((n) => squash(n) === squash(want))) { console.log(`❌ Figma already has ${want}: change it there (--figma-change), or compare it (--component ${want}).`); process.exit(2); }
  const { codeInputs, codeGrammarOf } = await import('./code-grammar.mjs');
  const comps = await codeInputs(ROOT, fcfg, { figmaProps: props });
  const c = comps.find((x) => squash(x.name) === squash(want));
  if (!c) { console.log(`❌ The code has no component ${want}${comps.length ? ` (it has ${comps.slice(0, 8).map((x) => x.name).join(', ')}${comps.length > 8 ? '…' : ''})` : ''}.`); process.exit(2); }
  const anatomy = codeGrammarOf({ components: [c], textStyles: vars.typography ?? null }).code.anatomy[c.name];
  const { opsFromCode, variablesByCss } = await import('./code-to-figma.mjs');
  const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
  const spec = resolveNamingSpec(fcfg);
  const varOf = variablesByCss(vars.variableScopes ?? {}, (n) => { try { const v = tokenToVar(n, spec, { raw: true }); return v ? (String(v).startsWith('--') ? v : `--${v}`) : null; } catch { return null; } });
  const figmaNames = Object.keys(props).filter((n) => !n.startsWith('_'));
  const componentOf = (tag) => figmaNames.find((n) => squash(n) === squash(tag) || squash(n) === squash(String(tag).replace(/^(base|app|ds|ui)[-.]?/i, ''))) ?? null;
  const ops = opsFromCode({ name: c.name, text: c.text, api: c.api, anatomy, varOf, componentOf });
  const dir = join(ROOT, OUT_DIR, 'specs'); mkdirSync(dir, { recursive: true });
  const opsRel = slashed(join(OUT_DIR, 'specs', `${c.name}.from-code.ops.json`));
  writeFileSync(join(ROOT, opsRel), JSON.stringify({ from: c.file, ops }, null, 1) + '\n');
  console.log(`🧭 ${c.name} read from ${c.file}: ${ops.length} operations → ${opsRel}`);
  process.argv.push('--spec', '--name', c.name, '--ops', opsRel);
  }
}
// ── --scaffold [component…]: in build mode, each component still to build written from what is exact in Figma ─────
// (scaffold.mjs): its element, props, parts and every rule of its build sheet, handed back as one patch that adds the
// files. Nothing is written to the code: a person applies it. What Figma does not give exactly is listed in each file.
if (process.argv.includes('--scaffold')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const cmd = 'rms-design-system-engine';
  const BL = await import('./build-list.mjs');
  if (!BL.isBuildMode(scfg)) { console.log(`❌ --scaffold writes the components a project still has to build from Figma, and this one is not in build mode: it has code of its own, which the engine compares, never rewrites. A component only Figma has is built with ${cmd} --query <name> (its build sheet).`); process.exit(2); }
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const catalog = read(join(scfg.contracts?.out ?? 'contracts', 'catalog.json'));
  if (!catalog) { console.log(`❌ No catalog yet: run ${cmd} once, then ask again.`); process.exit(2); }
  // Where the files go and what they are written in: said by the person, or by the project itself, never guessed.
  const pkg = read('package.json') ?? {}, deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  // A shadcn/ui project says it in its components.json, with the folder its components go in (shadcn.mjs).
  const { shadcnConfig, shadcnScaffold } = await import('./shadcn.mjs');
  const sc = shadcnConfig(ROOT);
  // A project that lists both Vue and React says neither on its own: the person is asked, as when it lists none.
  const vueDep = !!(deps.vue || deps.nuxt), reactDep = !!(deps.react || deps.next), ngDep = !!deps['@angular/core'], litDep = !!(deps.lit || deps['lit-element']);
  // Angular and Lit are told by their packages too; a plain custom element has none to tell it by, so it is asked.
  const said = [vueDep && 'vue', reactDep && 'react', ngDep && 'angular', litDep && 'lit'].filter(Boolean);
  const framework = _argValue('--framework') ?? scfg.framework ?? (sc ? 'shadcn' : said.length === 1 ? said[0] : null);
  const WRITES = ['vue', 'react', 'shadcn', 'angular', 'lit', 'web component'];
  const known = Object.values(scfg.componentFiles ?? {}).filter(Boolean).map((f) => dirname(f));
  const folder = _argValue('--folder') ?? (known.length ? known.sort((a, b) => known.filter((x) => x === b).length - known.filter((x) => x === a).length)[0] : framework === 'shadcn' ? sc?.uiDir ?? null : null);
  if (!framework || !WRITES.includes(framework) || !folder) {
    console.log(`The scaffold needs ${[!framework || !WRITES.includes(framework) ? `what the components are written in (vue, react, shadcn, angular, lit or "web component"${framework ? `; ${framework} is not one the engine writes` : ''})` : null, !folder ? 'the folder they go in' : null].filter(Boolean).join(' and ')}: the project does not say.`);
    console.log(`NEXT: ask the person, then run ${cmd} --scaffold --framework <vue|react|shadcn|angular|lit|"web component"> --folder <folder>${process.argv.slice(process.argv.indexOf('--scaffold') + 1).filter((a) => !a.startsWith('--')).map((a) => ` ${a}`).join('')}.`);
    process.exit(0);
  }
  const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
  const nspec = resolveNamingSpec(scfg);
  const varOf = (t) => { try { return tokenToVar(t, nspec); } catch { return null; } };
  const { loadLocator } = await import('./component-locator.mjs');
  const loc = await loadLocator(ROOT, scfg);
  const d = BL.projectDerivedContract(ROOT, scfg, (n) => loc.classFor(n), varOf);
  const struct = read(scfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
  const props = read(scfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  const nesting = read('component-composition.snapshot.json') ?? {};
  const typography = read(scfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.typography ?? {};
  const toBuild = await BL.componentsToBuild(ROOT, scfg);
  const asked = process.argv.slice(process.argv.indexOf('--scaffold') + 1).filter((a, k, all) => !a.startsWith('--') && !['--framework', '--folder'].includes(all[k - 1]));
  const names = asked.length ? asked : toBuild;
  if (!names.length) { console.log(`Nothing is left to build: every component Figma has is in the code. ${cmd} --component <name> compares one.`); process.exit(0); }
  const { scaffoldOf, scaffoldPatch } = await import('./scaffold.mjs');
  const ext = framework === 'react' ? 'jsx' : framework === 'shadcn' ? 'tsx' : 'vue';
  // An Angular, Lit or plain Web Components file named as the system names its own (code-build-context.mjs), its tag
  // given the prefix its other tags share.
  const classCtx = ['angular', 'lit', 'web component'].includes(framework) ? (await (await import('./code-build-context.mjs')).codeBuildContext(ROOT, { ...scfg, framework })).ctx : null;
  const { elementOf } = await import('./scaffold.mjs');
  // asChild goes through Radix's Slot only where the project has it: never a package it does not install.
  const hasSlot = !!(deps['@radix-ui/react-slot'] || deps['radix-ui']);
  const kebabName = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1-$2').split(/[^A-Za-z0-9]+/).filter(Boolean).join('-').toLowerCase();
  const files = [], lines = [], skipped = [];
  for (const name of names) {
    if (!catalog.components?.[name]) { skipped.push(`${name}: not a component Figma has`); continue; }
    if (!toBuild.includes(name)) { skipped.push(`${name}: not on the build list (built already, or still changing in Figma)`); continue; }
    const file = scfg.componentFiles?.[name] ?? (framework === 'shadcn' ? `${folder.replace(/\/$/, '')}/${kebabName(name)}.tsx` : null) ?? (classCtx ? `${folder.replace(/\/$/, '')}/${classCtx.classFileOf(name)}` : null) ?? `${folder.replace(/\/$/, '')}/${name.replace(/(^|[-_\s])(\w)/g, (m, x, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toUpperCase())}.${ext}`;
    if (existsSync(join(ROOT, file))) { skipped.push(`${name}: ${file} is already there`); continue; }
    const o = BL.buildSheetOwed(name, { struct, props, h: d.CONTRACT[name]?.h });
    const owed = [...o.roleLines, ...o.partLines, ...o.a11yLines];
    const nested = (nesting[name] ?? []).filter((n) => n !== name && !/^icon[-/ ]/i.test(n) && catalog.components?.[n]);
    const rules = BL.buildSheetRules(name, d, { struct, typography });
    const out = framework === 'shadcn'
      ? { ...shadcnScaffold(name, { entry: catalog.components[name], rules, el: elementOf(o.role), nested, owed, cfg: sc, hasSlot, file }) }
      : scaffoldOf(name, { entry: catalog.components[name], rules, role: o.role, nested, owed, framework, file, ...(classCtx ? { tag: classCtx.tagOf(name) } : {}) });
    if (!out.file) { skipped.push(out.owed[0]); continue; }
    files.push(...out.files);
    lines.push(`   • ${name} → ${out.files.map((f) => f.file).join(' + ')}${out.owed.length ? ` (${out.owed.length} thing${out.owed.length === 1 ? '' : 's'} still yours, listed in the file)` : ''}`);
  }
  for (const x of skipped) lines.push(`   – ${x}`);
  if (!files.length) { console.log('Nothing to scaffold:'); for (const l of lines) console.log(l); process.exit(0); }
  const dir = join(ROOT, OUT_DIR, 'handback'); mkdirSync(dir, { recursive: true });
  const patchRel = slashed(join(OUT_DIR, 'handback', 'scaffold.patch'));
  writeFileSync(join(ROOT, patchRel), scaffoldPatch(files));
  console.log(`🧱 ${files.length} file${files.length === 1 ? '' : 's'} written from what is exact in Figma (${framework}), in build order: ${patchRel}`);
  for (const l of lines) console.log(l);
  console.log(`NEXT: show the person the patch (${patchRel}) and what each file still owes; only on their yes, they apply it with git apply. Then, one at a time in this order, run ${cmd} --component <name> and finish what it names until it passes.`);
  process.exit(0);
}
// ── --code-build <component>: the component a spec describes, written in code the way the system writes one ──────
// (spec-to-code.mjs): its file from the same spec Figma is built from, by the code's construction rules, handed back as
// a patch that adds it, and read back against the spec. Nothing is written to the code: a person applies the patch.
if (process.argv.includes('--code-build')) {
  let bcfg = {};
  try { bcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const want = _argValue('--code-build');
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const { partOf, entryOf } = await import('./component-spec.mjs');
  const spec = want && entryOf(read(join(OUT_DIR, 'specs', `${want}.spec.json`)));
  if (!spec) { console.log(`❌ No spec of ${want ?? 'that component'}: write it first (--spec "<description>", or --spec-from-code for one the code has).`); process.exit(2); }
  if ((partOf(spec).questions ?? []).length) { console.log(`❌ ${want}'s spec still asks ${partOf(spec).questions.length} question${partOf(spec).questions.length === 1 ? '' : 's'}: answer them (--spec --name ${want} --ops <file>) first.`); process.exit(2); }
  const props = read(bcfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  const vars = read(bcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
  const { predict } = await import('./figma-ops.mjs');
  if (spec.kind === 'foundation') { console.log(`❌ ${spec.name} is a foundation, a variable of Figma's: build it there (--figma-build ${want}), and the code takes it the way it takes every token, which the token values check (gate 3) holds to Figma.`); process.exit(2); }
  const model = predict(null, partOf(spec).ops ?? [], { props, varNames: vars.variableScopes ?? {} });
  const { codeBuildContext, readBack } = await import('./code-build-context.mjs');
  const { ctx, framework } = await codeBuildContext(ROOT, bcfg, { props, vars, name: model.name });
  // A template, a pattern or a page goes where the code keeps its templates (ds-config.json templates[].file).
  if (model.kind === 'frame') { const t = (bcfg.templates ?? []).find((x) => x?.file)?.file; if (t) ctx.folder = dirname(t); }
  const { codeFromSpec, newFilePatch } = await import('./spec-to-code.mjs');
  const out = codeFromSpec(model, ctx);
  if (!out.file) { console.log(`❌ ${out.notes.join('; ')}.`); process.exit(2); }
  const files = [out, ...(out.also ?? [])];
  const there = files.find((f) => existsSync(join(ROOT, f.file)));
  if (there) { console.log(`❌ ${there.file} is already there: the code has it. Compare it with Figma (--component ${want}) instead.`); process.exit(2); }
  const off = await readBack(model, ctx, out, framework);
  const hbDir = join(ROOT, OUT_DIR, 'handback'); mkdirSync(hbDir, { recursive: true });
  const patchRel = slashed(join(OUT_DIR, 'handback', `code-build-${model.name}.patch`));
  writeFileSync(join(ROOT, patchRel), files.map((f) => newFilePatch(f.file, f.text)).join(''));
  console.log(`🧩 ${model.name} written as the system writes a component (${framework}, ${ctx.folder}, parts ${ctx.partWay.replace('…', '<part>')}, props in ${ctx.propCase}): ${files.map((f) => f.file).join(' and ')} → ${patchRel}`);
  for (const n of out.notes) console.log(`   ⚠️  ${n}`);
  console.log(off.length ? `   ❌ against its spec: ${off.join('; ')}` : '   ✅ read back with the code\'s own reader, it is what the spec says');
  console.log(`NEXT: show the person the patch (${patchRel}); only on their yes, they apply it with git apply. Then run ${'rms-design-system-engine'} --component ${model.name} to compare it with Figma once it is built there too.`);
  process.exit(off.length ? 1 : 0);
}
// ── The whole library from its written description (library-build.mjs) ──
// --build-library [<folder>]: the system's description (its DSDS view, contracts/dsds by default, with the W3C tokens and
// the contracts it points at) built as a library, in Figma by one script a person says yes to, and in code as a patch.
// Nothing of a model's: run again, it gives the same script and the same patch, and the script changes only what the
// description changed.
if (process.argv.includes('--build-library')) {
  let lcfg = {};
  try { lcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the defaults */ }
  const cmd = 'rms-design-system-engine';
  const given = (() => { const i = process.argv.indexOf('--build-library'), v = process.argv[i + 1]; return v && !v.startsWith('--') ? v : null; })();
  const where = given ? resolve(ROOT, given) : join(lcfg.contracts?.out ? resolve(ROOT, lcfg.contracts.out) : join(ROOT, 'contracts'), 'dsds');
  const { readDescription, libraryPlan, libraryScripts, tokensCss, componentModel } = await import('./library-build.mjs');
  // A system that lives only in code: the tokens its description has no value for are read from its stylesheets.
  const desc = given ? readDescription(where) : (await import('./code-library.mjs')).describedByCode(ROOT, lcfg, readDescription(where));
  if (desc.why) { console.log(`❌ Nothing to build from: ${desc.why}. Write it with the contracts (${cmd} --outputs), or name the folder it is in: ${cmd} --build-library <folder>.`); process.exit(2); }
  const plan = libraryPlan(desc);
  const vars = plan.collections.reduce((n, c) => n + c.variables.length, 0);
  console.log(`📚 ${plan.system}, from ${desc.code ? `its code (${desc.code.files.join(', ')})` : `its description (${slashed(relative(ROOT, desc.file))})`}: ${vars} variable${vars === 1 ? '' : 's'} in ${plan.collections.length} collection${plan.collections.length === 1 ? '' : 's'}${plan.collections[0]?.modes.filter((m) => m != null).length ? ` (${plan.collections[0].modes.join(', ')})` : ''}, ${plan.textStyles.length} text style${plan.textStyles.length === 1 ? '' : 's'}, ${plan.effectStyles.length ? `${plan.effectStyles.length} effect style${plan.effectStyles.length === 1 ? '' : 's'}, ` : ''}${plan.components.length} component${plan.components.length === 1 ? '' : 's'}.`);
  if (desc.code) for (const c of plan.collections) console.log(`   • ${c.name}${c.modes[0] != null ? ` (${c.modes.join(', ')})` : ''}: ${c.variables.slice(0, 8).map((v) => v.name).join(', ')}${c.variables.length > 8 ? ` and ${c.variables.length - 8} more` : ''}`);
  for (const c of plan.components) console.log(`   • ${c.name}: ${c.variants.length} variant${c.variants.length === 1 ? '' : 's'}${c.axes.length ? ` (${c.axes.map((a) => `${a.name} ${a.options.join('/')}`).join(' · ')})` : ''}${c.properties.length ? `, ${c.properties.map((p) => p.name).join(', ')}` : ''}${c.binds.length ? `, ${c.binds.length} binding${c.binds.length === 1 ? '' : 's'}` : ''}`);
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  // The code: the tokens as custom properties where the code has none yet, and each component it does not have yet.
  const { codeBuildContext, readBack } = await import('./code-build-context.mjs');
  const { codeFromSpec, newFilePatch } = await import('./spec-to-code.mjs');
  const codeListed = [], patches = [], off = [];
  const themeCss = [lcfg.paths?.themeCSS ?? []].flat()[0] ?? null;
  const selectorOf = (mode) => { const m = (lcfg.figma?.modes ?? []).find((x) => x?.name === mode); return !m?.cssSelector ? null : m.cssSelector === 'root' ? ':root' : m.cssSelector; };
  const tokensFile = themeCss ?? 'src/styles/tokens.css';
  // A library planned from the code writes none of it back: the code is where it comes from.
  if (desc.code) { /* nothing to write */ }
  else if (existsSync(join(ROOT, tokensFile))) codeListed.push(`${tokensFile} is already there: the code has its tokens, which the token values check (gate 3) holds to the description`);
  else if (plan.collections.length) { const t = tokensCss(plan, { cssVarOf: (await codeBuildContext(ROOT, lcfg, {})).ctx.cssVarOf, selectorOf }); patches.push(newFilePatch(tokensFile, t.css)); codeListed.push(...t.listed); }
  for (const c of desc.code ? [] : plan.components) {
    const { model, listed } = componentModel(c);
    codeListed.push(...listed);
    const { ctx, framework } = await codeBuildContext(ROOT, lcfg, { name: c.name });
    const out = codeFromSpec(model, ctx);
    if (!out.file) { codeListed.push(`${c.name}: ${out.notes.join('; ')}`); continue; }
    const there = [out, ...(out.also ?? [])].find((f) => existsSync(join(ROOT, f.file)));
    if (there) { codeListed.push(`${c.name}: ${there.file} is already there, so it is compared, never written over (${cmd} --component ${c.name})`); continue; }
    codeListed.push(...out.notes.map((n) => `${c.name}: ${n}`));
    for (const f of [out, ...(out.also ?? [])]) patches.push(newFilePatch(f.file, f.text));
    for (const o of await readBack(model, ctx, out, framework)) off.push(`${c.name}: ${o}`);
  }
  const patchRel = slashed(join(OUT_DIR, 'handback', 'build-library.patch'));
  if (patches.length) writeFileSync(join(ROOT, patchRel), patches.join(''));
  writeFileSync(join(dir, 'build-library.json'), JSON.stringify({ system: plan.system, from: desc.code ? desc.code.files : slashed(relative(ROOT, desc.file)), plan, code: { patch: patches.length ? patchRel : null, listed: codeListed } }, null, 2) + '\n');
  // Figma: one script, run on the person's yes.
  const { mayWrite } = await import('./writes.mjs');
  const fig = mayWrite(lcfg, 'figma');
  // One script, or as many as the Figma tool's limit on one asks for; those of a longer build before this one go.
  for (const f of readdirSync(dir)) if (/^build-library(-\d+)?\.js$/.test(f)) unlinkSync(join(dir, f));
  const scripts = fig.answer === 'no' ? [] : libraryScripts(plan), scriptName = (i) => `build-library${scripts.length > 1 ? `-${i + 1}` : ''}.js`;
  scripts.forEach((s, i) => writeFileSync(join(dir, scriptName(i)), s));
  const ask = plan.listed.filter((l) => l.ask), say = [...plan.listed.filter((l) => !l.ask).map((l) => `${l.what}: ${l.why}`), ...codeListed];
  if (ask.length) { console.log('   To settle with the person first:'); for (const l of ask) console.log(`   ❓ ${l.what}: ${l.why}`); }
  if (say.length) { console.log(`   Not built, for a person (the ${plan.from} does not say it exactly):`); for (const l of say) console.log(`   ⚠️  ${l}`); }
  console.log(patches.length ? `   🧩 the code: ${patches.length} new file${patches.length === 1 ? '' : 's'} → ${patchRel}` : desc.code ? '   🧩 the code: left as it is, since the library comes from it' : '   🧩 the code: nothing new to write');
  if (off.length) console.log(`   ❌ read back, the code is not what the description says: ${off.join('; ')}`);
  else if (patches.length) console.log('   ✅ read back with the code\'s own reader, each component is what the description says');
  if (fig.answer === 'no') console.log(`NEXT: this project does not let the engine write the design file${fig.why ? ` (${fig.why})` : ''}, so no Figma script was written. ${patches.length ? `Show the person the patch (${patchRel}); only on their yes, they apply it with git apply.` : ''}`);
  else console.log(`NEXT: ${fig.answer === 'yes' ? 'run' : 'show the person what is built above and ask; only when they say yes, run'} ${scripts.map((_, i) => `${OUT_DIR}/handback/${scriptName(i)}`).join(', then ')} with the Figma MCP's use_figma${lcfg.figmaFileKey ? ` (fileKey ${lcfg.figmaFileKey})` : desc.code ? ', in an empty Figma file the person names,' : ''} as written, and report what it returns (made, changed, kept, missing, faults); run again, it changes only what the ${plan.from} changed. ${patches.length ? `Show the person the patch (${patchRel}); only on their yes, they apply it with git apply. ` : ''}Then refresh the Figma snapshots (${cmd} --refresh-figma) and draw each component's documentation beside it (${cmd} --figma-specs).`);
  process.exit(off.length ? 1 : 0);
}
if (process.argv.includes('--spec') || process.argv.includes('--figma-build')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { grammarOf } = await import('./construction-grammar.mjs');
  const { specOf, specLines, likeOf, nameOf, askedOf, primitiveTest, tierTest, EXT, partOf, entryOf, specDocument } = await import('./component-spec.mjs');
  const { opsScript, opWords, modelOf } = await import('./figma-ops.mjs');
  const { mayWrite } = await import('./writes.mjs');
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const authored = read(scfg.contracts?.authored ?? 'contract.authored.json') ?? {};
  const props = read(scfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  const structure = read(scfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
  const vars = read(scfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
  const values = read('component-values.snapshot.json') ?? {}, varNames = vars.variableScopes ?? {};
  const skeleton = read((await import('./figma-capture.mjs')).componentFiles(scfg).skeleton) ?? {};
  // What each variable points at, nearest first: the first mode's colours, then every other kind.
  const aliases = { ...(vars.otherAliases ?? {}), ...(Object.values(vars.aliases ?? {})[0] ?? {}) };
  const captures = { props, skeleton, values, varNames, aliases, aliasesByMode: vars.aliases ?? {}, isPrimitive: primitiveTest({ tiers: scfg.tiers, prefix: scfg.figma?.primitivePrefix }), tierOf: tierTest({ tiers: scfg.tiers }) };
  if (!Object.keys(props).filter((n) => !n.startsWith('_')).length) { console.log('❌ No Figma capture to build from: refresh Figma (--recipe refresh-figma), then ask again.'); process.exit(2); }
  const grammar = grammarOf({ props, structure, values, varNames, skeleton, tokens: vars.figmaTokens ?? null, textStyles: vars, examples: read(scfg.paths?.snapshotExamples ?? slashed(join(dirname(scfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))) ?? null, tiers: scfg.tiers ?? null }, { answers: authored.construction ?? {} });
  const specDir = join(ROOT, OUT_DIR, 'specs'), specFile = (n) => join(specDir, `${n}.spec.json`);
  const cmd = 'rms-design-system-engine';
  if (process.argv.includes('--spec')) {
    const given = _argValue('--name'), prev = given ? read(specFile(given)) : null;
    const description = (process.argv[process.argv.indexOf('--spec') + 1] ?? '').startsWith('--') ? partOf(prev).asked ?? '' : _argValue('--spec') ?? partOf(prev).asked ?? '';
    let ops = partOf(prev).ops?.filter((o) => o.op !== 'clone') ?? [];
    const opsFile = _argValue('--ops');
    if (opsFile) { try { const j = JSON.parse(readFileSync(resolve(ROOT, opsFile), 'utf8')); ops = Array.isArray(j) ? j : j.ops ?? []; } catch (e) { console.log(`❌ --ops: ${e.message}`); process.exit(2); } }
    // Not only components (system-kinds.mjs): a pattern, a template, a page or a flow is a frame of the system's own
    // components, built from its own of that kind; a foundation is a new variable beside the one it is like.
    const K = await import('./system-kinds.mjs');
    const made = K.kindOf(description, { kind: _argValue('--kind') ?? partOf(prev).made ?? null });
    if (made !== 'component') {
      let asks = [], likeMade = _argValue('--like') ?? partOf(prev).like ?? null;
      const varList = [...new Set(Object.values(varNames).map((v) => (typeof v === 'string' ? v : v?.name)).filter(Boolean))];
      let name = given ?? (made === 'foundation' ? null : nameOf(description, {}));
      if (made === 'foundation') {
        if (!ops.length) ({ ops, questions: asks } = K.foundationOps({ description, name, variables: varList }));
        likeMade = ops.find((o) => o.op === 'addVariable')?.like ?? likeMade;
      } else {
        if (!name) { console.log(`What is the new ${made} called?`); console.log(`NEXT: ask the person, then run ${cmd} --spec "<description>" --name <name>.`); process.exit(0); }
        const { templatesSnapshot } = await import('./template-composition.mjs');
        const { readIntentLayer } = await import('./intent-layer.mjs');
        const comps = Object.keys(props).filter((n) => !n.startsWith('_'));
        const examples = K.examplesOf(made, { templates: templatesSnapshot(ROOT, scfg)?.templates ?? {}, entities: readIntentLayer(ROOT, scfg)?.entities ?? [], components: comps });
        const rules = K.kindRules(made, examples);
        if (!ops.some((o) => o.op === 'create')) { const c = K.composeOps({ kind: made, name, description, like: likeMade, examples, components: comps, rules }); ops = [...c.ops, ...ops]; asks = c.questions; likeMade = c.like; }
        else if (!opsFile) asks = [];
        if (rules.length) console.log(`How this system builds a ${made} (its ${examples.length}): ${rules.map((r) => `${r.says} (${r.status})`).join('; ')}.`);
      }
      const { spec } = K.kindSpec({ kind: made, description, name, like: likeMade, ops, questions: opsFile ? [] : asks, captures, grammar, at: new Date().toISOString() });
      if (!spec.name) { for (const q of partOf(spec).questions) console.log(`   • ${q.ask}`); console.log(`NEXT: ask the person, then run ${cmd} --spec "<description>" --kind ${made} --name <name>.`); process.exit(0); }
      { const so = await import('./sign-off.mjs'), gitName = (await import('./decided-by.mjs')).decidedBy(ROOT, []); partOf(spec).author = partOf(prev).author ?? so.authorNow() ?? (gitName ? { kind: 'person', name: gitName } : null); }
      const file = specFile(spec.name.replace(/[/\\]/g, '-'));
      mkdirSync(specDir, { recursive: true });
      writeFileSync(file, JSON.stringify(specDocument(spec, { system: scfg.name || 'Design system' }), null, 2) + '\n');
      for (const line of specLines(spec, { file: slashed(relative(ROOT, file)) })) console.log(line);
      const q = partOf(spec).questions.length, key = spec.name.replace(/[/\\]/g, '-');
      console.log(q ? `NEXT: ask the person ${q === 1 ? 'the question' : `the ${q} questions`} above, with the system's own names (never a value of your own). Write the answers as operations (cookbook/build-component-figma.md) in a file, every one so far, and run ${cmd} --spec --name ${key} --ops <file>.`
        // Nothing is in Figma until --figma-build runs: said in the words the person reads, so a summary of a spec never
        // reads as a component already made there (a run once said "I've built a spec for a pill component in Figma").
        : `NEXT: show the person the spec above and who must sign off what it adds, and say that nothing is in Figma yet: it is a spec written to a file (never say it was made, created or built in Figma), and Figma changes only with ${cmd} --figma-build ${key} --signed-off "<who>" once they agree.`);
      process.exit(0);
    }
    const scratch = ops.some((o) => o.op === 'create');
    const l = scratch ? { like: null, candidates: [] } : likeOf(description, Object.keys(props), { like: _argValue('--like') ?? partOf(prev).like ?? null });
    const name = nameOf(description, { name: given });
    if (!l.like && !scratch) {
      console.log(`Which of the system's components is it like? A new component starts as a copy of the one it is most like, and changes only what was asked.${l.candidates.length ? ` The nearest by name: ${l.candidates.join(', ')}.` : ''}`);
      console.log(`NEXT: ask the person which component it is like, then run ${cmd} --spec "<description>" --like <component>${name ? '' : ' --name <name>'}. When none is like it, say so: it is built from nothing but auto layout (a create operation, cookbook/build-component-figma.md).`);
      process.exit(0);
    }
    if (!name && !scratch) { console.log(`What is the new component called? It is built like ${l.like}.`); console.log(`NEXT: ask the person, then run ${cmd} --spec "<description>" --like ${l.like} --name <name>.`); process.exit(0); }
    // What the description asks beyond the copy, read as a change to the one it is like; once the person's operations
    // are given, what was not read is theirs to have written.
    const asked = scratch ? { ops: [], unread: [] } : askedOf(description, modelOf(l.like, captures));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    ops = [...asked.ops.filter((a) => !ops.some((o) => same(o, a))), ...ops];
    const unread = opsFile ? [] : asked.unread;
    // --shared: the like's own variables bound to the shared one each points at, as the spec proposed.
    if (process.argv.includes('--shared')) for (const o of specOf({ description, like: l.like, name, ops, captures, grammar }).spec.$extensions[EXT].shared ?? []) if (!ops.some((x) => same(x, o))) ops.push(o);
    const { spec, model: built } = specOf({ description, like: l.like, name, ops, unread, captures, grammar, at: new Date().toISOString() });
    if (!spec.name) { console.log('❌ The spec has no component to build: give --like, or a create operation.'); process.exit(2); }
    // Who wrote it, so whoever signs it off is someone else (sign-off.mjs).
    { const so = await import('./sign-off.mjs'), gitName = (await import('./decided-by.mjs')).decidedBy(ROOT, []); partOf(spec).author = partOf(prev).author ?? so.authorNow() ?? (gitName ? { kind: 'person', name: gitName } : null); }
    mkdirSync(specDir, { recursive: true });
    writeFileSync(specFile(spec.name), JSON.stringify(specDocument(spec, { system: scfg.name || 'Design system' }), null, 2) + '\n');
    for (const line of specLines(spec, { file: slashed(relative(ROOT, specFile(spec.name))) })) console.log(line);
    // A new component is shown beside the system's components that overlap it, and the states its kind owes that it
    // lacks, so whoever signs it off knows both (new-component.mjs).
    for (const line of await newSpecLines(built, { asked: description, like: l.like, captures, cfg: scfg })) console.log(line);
    const q = partOf(spec).questions.length;
    console.log(q ? `NEXT: ask the person ${q === 1 ? 'the question' : `the ${q} questions`} above, with the system's own names (never a value of your own). Write the answers as operations (cookbook/build-component-figma.md) in a file, every one so far, and run ${cmd} --spec --name ${spec.name} --ops <file>.`
      : `NEXT: show the person the spec above${partOf(spec).held.length ? ' and who must sign off what it adds' : ''}, and say that nothing is in Figma yet: it is a spec written to a file (never say it was made, created or built in Figma), and Figma changes only with ${cmd} --figma-build ${spec.name}${partOf(spec).held.length ? ' --signed-off "<who>"' : ''} once they agree.`);
    process.exit(0);
  }
  const name = (() => { const i = process.argv.indexOf('--figma-build'), v = process.argv[i + 1]; return v && !v.startsWith('--') ? v : null; })();
  const saved = name && read(specFile(name));
  if (!saved) { console.log(`❌ --figma-build takes the name of a spec: ${cmd} --figma-build <name>${name ? ` (no spec for ${name}: write it with --spec)` : ''}.`); process.exit(2); }
  // Checked again against the capture as it is now: the system may have changed since the spec was written.
  const kept = entryOf(saved), x = partOf(saved);
  const { spec, model: built } = x.made && x.made !== 'component'
    ? (await import('./system-kinds.mjs')).kindSpec({ kind: x.made, description: x.asked, name: kept.name, like: x.like, ops: x.ops, captures, grammar, at: x.at })
    : specOf({ description: x.asked, like: x.like, name: kept.name, ops: x.ops.filter((o) => o.op !== 'clone'), captures, grammar, at: x.at });
  const sx = partOf(spec);
  if (sx.questions.length) { console.log(`${spec.name} is not built while something is unanswered (${sx.questions.length}):`); for (const q of sx.questions) console.log(`   • ${q.ask}`); console.log(`NEXT: ask the person, then run ${cmd} --spec --name ${spec.name} --ops <file> with the answers as operations.`); process.exit(1); }
  const given = _argValue('--signed-off'), who = given ?? x.signedOff?.by ?? null;
  // The one who wrote the spec never signs it off (sign-off.mjs).
  const so = await import('./sign-off.mjs');
  if (given) { const no = so.refusal({ author: x.author ?? null, reviewer: { kind: 'person', name: given.trim() } }); if (no) { console.log(`❌ ${no}`); process.exit(1); } }
  sx.author = x.author ?? null;
  if (sx.held.length && !who) {
    console.log(`${spec.name} adds to the system, so it waits for someone to sign it off: ${sx.held.map((h) => h.what).join('; ')}.`);
    if (!x.made || x.made === 'component') for (const line of await newSpecLines(built, { asked: x.asked, like: x.like, captures, cfg: scfg })) console.log(line);
    console.log(`NEXT: ask the person who signs it off (a name: the system's owner, or themselves if they are), then run ${cmd} --figma-build ${spec.name} --signed-off "<who>".`);
    process.exit(0);
  }
  if (who) sx.signedOff = given ? { by: given.trim(), at: new Date().toISOString(), what: sx.held.map((h) => h.what), author: sx.author, reviewer: { kind: 'person', name: given.trim() } } : x.signedOff;
  writeFileSync(specFile(name), JSON.stringify(spec, null, 2) + '\n');
  const nodes = {};
  for (const o of sx.ops) for (const n of [o.from, o.layer?.of, o.op === 'addProperty' && o.kind === 'swap' ? o.default : null]) if (n && props[n]?.nodeId) nodes[n] = props[n].nodeId;
  const fig = mayWrite(scfg, 'figma');
  console.log(`Building ${spec.name} in Figma (${sx.ops.length} step${sx.ops.length === 1 ? '' : 's'})${who ? `, signed off by ${who}` : ''}:`);
  for (const o of sx.ops) console.log(`   • ${opWords(o)}`);
  if (fig.answer === 'no') { console.log(`NEXT: this project does not let the engine write the design file${fig.why ? ` (${fig.why})` : ''}, so no script was written. The steps above are for whoever owns Figma.`); process.exit(0); }
  const dir = join(ROOT, OUT_DIR, 'handback');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'figma-build.json'), JSON.stringify({ component: spec.name, spec: slashed(relative(ROOT, specFile(spec.name))), ops: sx.ops, nodes, signedOff: sx.signedOff ?? null }, null, 2) + '\n');
  writeFileSync(join(dir, 'figma-apply.js'), opsScript(sx.ops, { nodes, what: 'figma-build', keys: libraryKeys() }));
  console.log(`   (${slashed(relative(ROOT, join(dir, 'figma-build.json')))} · ${slashed(relative(ROOT, join(dir, 'figma-apply.js')))})`);
  console.log(`NEXT: ${fig.answer === 'yes' ? 'run' : 'show the person the steps above and ask; only when they say yes, run'} the script in ${OUT_DIR}/handback/figma-apply.js with the Figma MCP's use_figma${scfg.figmaFileKey ? ` (fileKey ${scfg.figmaFileKey})` : ''} as written, and report what it returns (changed, skipped, missing); the engine writes the way back from what it reports, beside the change. ${KEYS_NEXT(`${cmd} --figma-build ${spec.name}`)}Then refresh the Figma snapshots (${cmd} --refresh-figma) and run ${cmd} --construction-check and ${cmd} --hygiene: say what they find on ${spec.name}.`);
  process.exit(0);
}
// ── A reason that lives only in the history (reason-history.mjs, token-reason.mjs) ──
// --reasons-in-history: the commits, merged pull requests and Figma comments that say why a token holds its value or
// why a component is the way it is, each offered for a person to accept as a decision. The engine never accepts one
// itself: a message is evidence that somebody had a reason, not evidence that the team still stands behind it.
// --accept-reason "<name>" --by "<who>": record the newest reason found about that name as a decision, so agents read
// it before they change the value. The words recorded are the ones the person was shown, never retyped.
if (process.argv.includes('--reasons-in-history') || process.argv.includes('--accept-reason')) {
  let scfg = {}; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the defaults */ }
  const cmd = 'rms-design-system-engine';
  const { systemThings, reasonsFound } = await import('./reason-history.mjs');
  const { reasonsInHistory, historyLines } = await import('./token-reason.mjs');
  const names = systemThings(ROOT, scfg);
  if (!names.length) {
    console.log('ℹ️  Nothing to look for yet: this project has no tokens and no components the engine knows.');
    console.log(`NEXT: capture the system first (${cmd} --capture-import), then run ${cmd} --reasons-in-history again.`);
    process.exit(0);
  }
  const found = reasonsInHistory(await reasonsFound(ROOT, { names, fileKey: scfg.figmaFileKey ?? null, figmaToken: process.env.FIGMA_TOKEN ?? null }));
  const want = _argValue('--accept-reason');
  if (!want) {
    if (!found.length) {
      console.log('✅ No reason is left only in the history: every message the engine read says what changed, not why.');
      process.exit(0);
    }
    for (const l of historyLines(found)) console.log(l);
    console.log(`NEXT: show the person each reason above and ask which ones still hold; for each yes, run ${cmd} --accept-reason "<name>" --by "<who>" with the name the person said. Accept none on your own.`);
    process.exit(0);
  }
  const mine = found.filter((f) => f.about.toLowerCase() === want.trim().toLowerCase());
  if (!mine.length) {
    console.log(`❌ No reason was found in the history about ${JSON.stringify(want)}.`);
    console.log(`NEXT: run ${cmd} --reasons-in-history and use a name it lists, exactly as it writes it.`);
    process.exit(2);
  }
  const by = _argValue('--by');
  if (!by || !by.trim()) {
    console.log(`❌ A decision names who made it: ${cmd} --accept-reason ${JSON.stringify(want)} --by "<who>" (the name the person gives, never one you choose).`);
    process.exit(2);
  }
  const r = mine[0];
  const { saveDecision } = await import('./decision-home.mjs');
  const saved = saveDecision(ROOT, {
    source: 'history', key: r.about, title: `${r.about} is the way it is for a reason`,
    about: r.about, chosen: r.why, why: `Found in ${r.from}${r.by ? ` by ${r.by}` : ''}${r.at ? `, ${String(r.at).slice(0, 10)}` : ''}, and accepted by ${by.trim()}.`,
    by: by.trim(),
  }, { cfg: scfg });
  console.log(`✅ ${r.about}: ${r.why}`);
  console.log(`   Recorded as a decision in ${saved.file}${saved.supersedes ? ` (supersedes ${saved.supersedes})` : ''}.`);
  console.log(`NEXT: commit that file, and say that agents now read this before they change ${r.about}.`);
  process.exit(0);
}
// ── A change to the system itself, signed off (sign-off.mjs) ──
// --sign-off "<what>" --by "<who>": a named person agreed to add it to the system (a token, a component's option), so the
// guard lets the edit that adds it through. Refused when the one named made the change (sign-off.mjs refusal): the
// author never reviews their own change. --sign-off alone lists what was signed off, with who made and who reviewed each.
// --second-review "<what>": another agent session's pass on what the guard held (or on a component's change waiting in
// Figma): the engine's checks run again on it (second-review.mjs). Where ds-config.json review.second is
// "agent-or-person" and they find nothing, it signs it off as its reviewer; otherwise its findings wait for the person.
if (process.argv.includes('--sign-off') || process.argv.includes('--second-review')) {
  let scfg = {}; try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the defaults */ }
  const so = await import('./sign-off.mjs');
  const flag = process.argv.includes('--second-review') ? '--second-review' : '--sign-off';
  const i = process.argv.indexOf(flag), what = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null, by = _argValue('--by');
  const cmd = 'rms-design-system-engine';
  if (flag === '--second-review') {
    if (!what) { console.log(`❌ --second-review takes what waits for a sign-off: ${cmd} --second-review "<what>" (as the guard named it), or a component whose change waits in Figma.`); process.exit(2); }
    const { reviewHeld } = await import('./second-review.mjs');
    const r = reviewHeld(ROOT, scfg, what);
    if (!r.of) { console.log(`❌ Nothing waits for a sign-off as ${JSON.stringify(what)}: the guard names what it holds, and ${cmd} --figma-change writes a component's change.`); process.exit(2); }
    if (r.refused) { console.log(`❌ ${r.refused}`); process.exit(1); }
    const mode = so.reviewMode(scfg);
    console.log(`Second review of ${what} (${so.whoSaid(r.reviewer)}), made by ${so.whoSaid(r.author) ?? 'someone the engine did not record'}:`);
    if (r.scope) console.log(`   ${r.scope.reason}`);
    console.log(`   Checked: ${r.checks.join('; ')}.`);
    const review = { by: r.reviewer, at: new Date().toISOString(), checks: r.checks, findings: r.findings };
    if (r.of === 'edit') so.recordReview(ROOT, what, review);
    if (r.findings.length) {
      console.log(`❌ Found ${r.findings.length}:`); for (const f of r.findings) console.log(`   • ${f}`);
      console.log(`NEXT: tell the person what the review found; the change waits for them to sign it off (${cmd} --sign-off ${JSON.stringify(what)} --by "<who>"), or for the change to be made again without it.`);
      process.exit(1);
    }
    if (mode !== 'agent-or-person') {
      console.log('✅ The checks found nothing. This system has a person sign off every change to it (ds-config.json review.second is "person"), so it still waits for them.');
      console.log(`NEXT: tell the person the second review found nothing, and ask who signs it off: ${cmd} --sign-off ${JSON.stringify(what)} --by "<who>".`);
      process.exit(0);
    }
    if (r.of === 'edit') {
      const h = so.heldOf(ROOT, what);
      { const ap = await import('./approvers.mjs'); const kind = h?.kind ?? ap.kindOfFile(h?.file, scfg); const not = ap.approvalRefusal({ reviewer: r.reviewer, kind, approvers: ap.approversFor({ kind, file: h?.file, cfg: scfg, rules: ap.readCodeOwners(ROOT), agent: true }) }); if (not) { console.log(`❌ ${not}`); console.log(`NEXT: the second review found nothing; ask one of the people named to sign it off: ${cmd} --sign-off ${JSON.stringify(what)} --by "<who>".`); process.exit(1); } }
      so.recordSignOff(ROOT, { what, by: so.whoSaid(r.reviewer), author: r.author, reviewer: r.reviewer, review, component: h?.component ?? null, check: h?.check ?? null });
      console.log(`✅ Signed off by ${so.whoSaid(r.reviewer)}, the second reviewer: ${what} (${so.SIGN_OFFS}).`);
      console.log('NEXT: the agent that made the change makes the edit again; the guard lets it through now. Say in your answer that a second agent review signed it off, and what it checked.');
    } else {
      const file = join(ROOT, OUT_DIR, 'changes', `${what}.change.json`), ch = JSON.parse(readFileSync(file, 'utf8'));
      ch.signedOff = { by: so.whoSaid(r.reviewer), at: review.at, what: [...(ch.held ?? []), ...(ch.breaking ?? [])].map((h) => h.what), author: r.author, reviewer: r.reviewer, review };
      writeFileSync(file, JSON.stringify(ch, null, 2) + '\n');
      console.log(`✅ Signed off by ${so.whoSaid(r.reviewer)}, the second reviewer: ${what}'s change in Figma (${slashed(relative(ROOT, file))}).`);
      console.log(`NEXT: run ${cmd} --figma-change ${what} again with the same change; it writes the Figma script now.`);
    }
    process.exit(0);
  }
  if (!what) {
    const all = so.readSignOffs(ROOT);
    // What still waits, with who may sign each (approvers.mjs), before what was signed.
    { const ap = await import('./approvers.mjs'), nc = await import('./new-component.mjs'), heldNow = so.readHeld(ROOT); const waiting = ap.missingApprovals(heldNow, all, { cfg: scfg, rules: ap.readCodeOwners(ROOT) }); if (waiting.length) console.log(`Waiting for a sign-off (${waiting.length}):\n${waiting.map((m) => [`   • ${ap.missingLine(m)}`, ...nc.newComponentLines(heldNow[m.what]?.check).map((l) => `     ${l}`)].join('\n')).join('\n')}\n`); }
    const who = (x) => [x.author ? `made by ${so.whoSaid(x.author)}` : '', `reviewed by ${so.whoSaid(x.reviewer) ?? x.by}`].filter(Boolean).join(', ');
    console.log(all.length ? `Signed off to add to the system (${all.length}, ${so.SIGN_OFFS}):\n${all.map((x) => `   • ${x.what}: ${x.by}, ${String(x.at).slice(0, 10)} (${who(x)})`).join('\n')}` : 'Nothing signed off yet: an edit that adds to the system (a token, a component\'s option) waits for one.');
    process.exit(0);
  }
  if (!by || !by.trim()) { console.log(`❌ A sign-off names who gave it: ${cmd} --sign-off ${JSON.stringify(what)} --by "<who>" (the name the person gives, never one you choose).`); process.exit(2); }
  // Who made it: as the guard held it, else the agent session running now. The reviewer is the person named.
  const held = so.heldOf(ROOT, what);
  const author = held?.author ?? so.authorNow(), reviewer = { kind: 'person', name: by.trim() };
  const no = so.refusal({ author, reviewer });
  if (no) { console.log(`❌ ${no}`); process.exit(1); }
  // Who may sign this kind of change, by name (approvers.mjs): a person the team did not name for it is refused.
  { const ap = await import('./approvers.mjs'); const kind = held?.kind ?? ap.kindOfFile(held?.file, scfg); const not = ap.approvalRefusal({ reviewer, kind, approvers: ap.approversFor({ kind, file: held?.file, cfg: scfg, rules: ap.readCodeOwners(ROOT), agent: author?.kind === 'agent' }) }); if (not) { console.log(`❌ ${not}`); process.exit(1); } }
  so.recordSignOff(ROOT, { what, by: by.trim(), author, reviewer, review: held?.review ?? null, component: held?.component ?? null, check: held?.check ?? null });
  console.log(`✅ Signed off by ${by.trim()}: ${what} (${so.SIGN_OFFS})${author ? `, made by ${so.whoSaid(author)}` : ''}.`);
  console.log('NEXT: make the edit that adds it; the guard lets it through now. Say who signed it off in your answer.');
  process.exit(0);
}
// ── --prop-pairs, --prop-pair <component> <Figma property> yes|no: the pairs the engine suggests, for a person (prop-pairs.mjs) ──
// A Figma property no code prop is paired with, whose contract suggests a code prop only the code has: listed as a
// question. A yes writes the pair into the authored contract's bindings, and the contracts are built again with it; a no
// is kept there too (declinedPairs), so it is never asked again.
if (process.argv.includes('--prop-pairs') || process.argv.includes('--prop-pair')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const pp = await import('./prop-pairs.mjs');
  const { generateContracts, contractsOrSay } = await import('./contract-gen.mjs');
  const { contractsIn } = await import('./contract-changes.mjs');
  const built = await contractsOrSay(ROOT, pcfg, {});
  const asked = pp.pairProposals(contractsIn(built.outDir));
  if (process.argv.includes('--prop-pairs')) {
    if (!asked.length) { console.log('No pair to decide: every Figma property the engine has a code prop to suggest for is paired, or a person said no to it.'); console.log('NEXT: none'); process.exit(0); }
    console.log(`🔗 ${asked.length} pair${asked.length === 1 ? '' : 's'} the engine suggests, each for a person to say yes or no:`);
    for (const x of asked) console.log(`  ${x.component}: ${pp.askOf(x)}\n     yes: ${pp.commandFor(x, 'yes')}\n     no:  ${pp.commandFor(x, 'no')}`);
    console.log('NEXT: ask the person about each pair, saying what a yes and a no do; record each answer with --prop-pair; never answer for them.');
    process.exit(0);
  }
  const at = process.argv.indexOf('--prop-pair'), [component, figma, word] = process.argv.slice(at + 1, at + 4);
  const answer = String(word ?? '').toLowerCase();
  const x = asked.find((y) => y.component === component && y.figma === figma);
  if (!x || !['yes', 'no'].includes(answer)) {
    console.log(`❌ --prop-pair takes a component, its Figma property and the answer: rms-design-system-engine --prop-pair <component> "<Figma property>" yes|no.${!x && component ? ` No pair is asked for ${component} "${figma ?? ''}" (--prop-pairs lists them).` : ''}`);
    process.exit(2);
  }
  const { mayWrite } = await import('./writes.mjs');
  const authoredPath = resolve(ROOT, pcfg.contracts?.authored ?? 'contract.authored.json');
  const may = mayWrite(pcfg, 'engine');
  if (may.answer === 'no') {
    console.log(`ℹ️  This project does not let the engine write its own files${may.why ? ` (${may.why})` : ''}: add ${answer === 'yes' ? `"bindings": { "${x.figma}": { "attribute": "${x.code}" } }` : `"declinedPairs": { "${x.figma}": "${x.code}" }`} under components.${x.component} in ${slashed(relative(ROOT, authoredPath))} by hand.`);
    process.exit(1);
  }
  let authored = {};
  try { authored = JSON.parse(readFileSync(authoredPath, 'utf8')); } catch { /* none yet */ }
  writeFileSync(authoredPath, JSON.stringify(pp.decidePair(authored, x, answer), null, 2) + '\n');
  await sendDecisions();   // the team's at once, not this computer's only (decisions-join.mjs)
  await generateContracts(ROOT, pcfg, { force: true });
  console.log(`✅ ${x.component}: ${answer === 'yes' ? `Figma's ${x.figma} is the code's ${x.code}` : `Figma's ${x.figma} is not the code's ${x.code}`}. ${pp.doesOf(x, answer)} (${slashed(relative(ROOT, authoredPath))})`);
  console.log('NEXT: tell the person the line above.');
  process.exit(0);
}
// ── --prop-descriptions: the props that say nothing of what they are for, each with a drafted description (prop-descriptions.mjs) ──
// Each prop no description reaches (the team's words, the code's comment on it, Figma's), with where one goes: the
// comment above the prop in its code file, or contract.authored.json propDescriptions when no code prop is. Each code
// prop gets one sentence drafted from what the engine knows for sure, written as a patch beside the other hand-back
// files. Nothing is applied: a person reads the drafts and applies the patch when they ask.
if (process.argv.includes('--prop-descriptions')) {
  let pcfg = {};
  try { pcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { contractsOrSay } = await import('./contract-gen.mjs');
  const { contractsIn } = await import('./contract-changes.mjs');
  const pdm = await import('./prop-descriptions.mjs');
  const built = await contractsOrSay(ROOT, pcfg, {});
  const only = process.argv.slice(process.argv.indexOf('--prop-descriptions') + 1).filter((a) => !a.startsWith('-'));
  const pd = pdm.propDescriptionsOf(ROOT, contractsIn(built.outDir).filter((c) => !only.length || only.includes(c.name)), { authored: pcfg.contracts?.authored ?? 'contract.authored.json' });
  const pw = pdm.writePropDescriptions(ROOT, OUT_DIR, pd.components);
  if (pw.notOffered) console.log(pw.notOffered);
  if (!pd.totals.missing) { console.log(`✅ ${pd.totals.total ? `All ${pd.totals.total} props say what they are for.` : 'No contract has props yet.'}`); console.log('NEXT: none'); process.exit(0); }
  console.log(`📝 ${pd.totals.described} of ${pd.totals.total} props say what they are for. ${pd.totals.missing} say nothing, in ${pd.components.filter((c) => c.missing.length).length} component${pd.components.filter((c) => c.missing.length).length === 1 ? '' : 's'}:`);
  for (const l of pdm.propDescriptionLines(pd)) console.log(l);
  if (pw.path) {
    console.log(`\nDrafted, to approve: ${pw.patched} comment${pw.patched === 1 ? '' : 's'} in ${pw.files.length} file${pw.files.length === 1 ? '' : 's'}, ${pw.path}. Each goes above its prop, in the file's own style, where the next contract reads it.`);
    console.log(`NEXT: show the person each drafted line and the patch; apply it only when they ask (git apply ${pw.path}; a request to apply it is that ask), then run rms-design-system-engine --prop-descriptions again: the contracts read them back. A prop marked by hand, and one with no code prop (contract.authored.json propDescriptions), is written by a person.`);
  } else console.log('NEXT: show the person the list; each description is written by a person where the line says.');
  process.exit(0);
}
// ── The construction grammar's decisions and fixes (construction-grammar.mjs) ──
// --construction <rule id> yes|no: the team's decision on one still to decide, in the authored contract (construction):
// yes makes it the rule (its components to fix), no drops it. On a state a kind usually has, no --component <name> leaves
// that component out alone, and a yes for the rule drafts the state on the page of each component that lacks it.
// --figma-fix <component> [<rule id>] [<value>] [--to <name>] (or --figma-fix --rule <rule id> [--names <file.json>], every
// component the rule has to fix, the unnamed layers with the names the person approved): what the component must change in Figma to follow the system's rules, as the script --figma-edits writes (.design-system-engine-out/handback/figma-apply.js), run once the
// person says yes. Renames only (the component, a property, an option, a layer); --to names it otherwise than proposed,
// and names a layer Figma left unnamed. Layout and variable bindings are a person's, said and never written.
if (process.argv.includes('--construction') || process.argv.includes('--figma-fix')) {
  let ccfg = {};
  try { ccfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const { grammarOf, fixOf } = await import('./construction-grammar.mjs');
  const { mayWrite } = await import('./writes.mjs');
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const authoredPath = resolve(ROOT, ccfg.contracts?.authored ?? 'contract.authored.json');
  const authored = read(authoredPath) ?? {};
  const props = read(ccfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
  // The code's layout parts, as the construction check reads them (constructionGrammar), so a layout rule answers here too.
  let layouts = null;
  try { layouts = (await (await import('./code-grammar.mjs')).codeGrammarFor(ROOT, ccfg, { figmaProps: props, reports: false })).code.vocabulary?.layouts ?? null; } catch { /* no component files to read */ }
  const g = grammarOf({ props, structure: read(ccfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {}, values: read('component-values.snapshot.json') ?? {}, varNames: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.variableScopes ?? {}, tokens: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.figmaTokens ?? null, brokenAliases: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.brokenAliases ?? null, textStyles: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? null, examples: read(ccfg.paths?.snapshotExamples ?? slashed(join(dirname(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))) ?? null, tiers: ccfg.tiers ?? null, skeleton: read((await import('./figma-capture.mjs')).componentFiles(ccfg).skeleton) ?? {}, layouts }, { answers: authored.construction ?? {} });
  // A rule the Rules page asks about and no grammar mines (construction-page.mjs CHOICES): the answer is kept in the same place.
  if (process.argv.includes('--construction')) {
    const { CHOICES } = await import('./construction-page.mjs'), k = process.argv.indexOf('--construction'), id = process.argv[k + 1], word = String(process.argv[k + 2] ?? '').toLowerCase();
    if (Object.hasOwn(CHOICES, id ?? '')) {
      const to = slashed(relative(ROOT, authoredPath));
      if (!['yes', 'no'].includes(word)) { console.log(`❌ --construction takes a rule and the decision: rms-design-system-engine --construction ${id} yes|no.`); process.exit(2); }
      const may = mayWrite(ccfg, 'engine');
      if (may.answer === 'no') { console.log(`ℹ️  This project does not let the engine write its own files${may.why ? ` (${may.why})` : ''}: add "construction": { "${id}": ${word === 'yes'} } to ${to} by hand.`); process.exit(1); }
      authored.construction = { ...(authored.construction ?? {}), [id]: word === 'yes' };
      writeFileSync(authoredPath, JSON.stringify(authored, null, 2) + '\n');
      await sendDecisions();
      console.log(word === 'yes' ? `✅ The rule: ${CHOICES[id]} (${to}).` : `✅ Not a rule: ${CHOICES[id]}. Dropped (${to}).`);
      if (word === 'yes') await ruleOnLayer(ccfg, { text: `${CHOICES[id]}.`, what: `construction rule ${id}`, slug: 'construction', owes: [] });
      console.log(word === 'yes' ? 'NEXT: tell the person. What breaks it is on the control center\'s Rules page, to fix.' : 'NEXT: tell the person the line above.');
      process.exit(0);
    }
  }
  // How the code builds a component (code-grammar.mjs): its rules are answered the same way, in the same place.
  const { codeGrammarFor } = await import('./code-grammar.mjs');
  const codeOf = async (answers) => { try { return (await codeGrammarFor(ROOT, ccfg, { figmaProps: props, textStyles: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.typography ?? null, answers })).code.rules; } catch { return []; } };
  const codeRules = process.argv.includes('--construction') ? await codeOf(authored.construction ?? {}) : [];
  if (!g.figma.rules.length && !codeRules.length) { console.log('❌ No construction grammar: it is read from the Figma capture and the component files. Refresh Figma (--recipe refresh-figma), then ask again.'); process.exit(2); }
  const after = (flag) => { const i = process.argv.indexOf(flag); return process.argv.slice(i + 1).filter((a, k, all) => !a.startsWith('--') && all.slice(0, k).every((b) => !b.startsWith('--'))); };
  const ruleOf = (id) => g.figma.rules.find((r) => r.id === id);
  if (process.argv.includes('--construction')) {
    const allRules = [...g.figma.rules, ...codeRules];
    const [id, word] = after('--construction');
    // --component <name>: the answer for one component alone, on a rule that takes one (a state its kind usually has).
    const one = _argValue('--component');
    const r = allRules.find((x) => x.id === id), w = String(word ?? '').toLowerCase();
    // yes or no; for the variables a component binds, the way the system goes: own (made for each component) or shared.
    if (one || process.argv.includes('--component')) {
      const { oneKey } = await import('./usual-states.mjs');
      const said = authored.construction ?? {}, squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
      const left = Object.keys(said).filter((k) => k.startsWith(`${id}:`) && said[k] === false).map((k) => k.slice(id.length + 1));
      const names = w === 'yes' ? left : r?.perComponent ? r.toFix.map((t) => t.component) : [];
      const name = names.find((n) => squash(n) === squash(one ?? ''));
      if (!['yes', 'no'].includes(w) || !name) {
        console.log(`❌ --component answers for one component a rule on a missing state asks about: rms-design-system-engine --construction <rule id> no --component <name>, and yes to take that no back. ${r && !r.perComponent ? `${id} is answered for every component at once.` : names.length ? `Here: ${names.join(', ')}.` : `${id ?? 'That rule'} has no component to answer for.`}`);
        process.exit(2);
      }
      const may = mayWrite(ccfg, 'engine'), key = oneKey(id, name);
      if (may.answer === 'no') { console.log(`ℹ️  This project does not let the engine write its own files${may.why ? ` (${may.why})` : ''}: add "construction": { "${key}": ${w === 'yes'} } to ${slashed(relative(ROOT, authoredPath))} by hand.`); process.exit(1); }
      // A yes is written, never the no taken out: two computers' decisions are joined key by key (decisions-join.mjs).
      authored.construction = { ...said, [key]: w === 'yes' };
      writeFileSync(authoredPath, JSON.stringify(authored, null, 2) + '\n');
      await sendDecisions();
      console.log(w === 'yes' ? `✅ ${name} is asked about again (${slashed(relative(ROOT, authoredPath))}).` : `✅ ${name} needs no such state: ${r.says} does not apply to it (${slashed(relative(ROOT, authoredPath))}).`);
      const others = w === 'no' ? names.filter((n) => n !== name) : [];
      console.log(others.length && r.status === 'decide' ? `NEXT: tell the person, and ask about the others: ${others.join(', ')}.` : 'NEXT: tell the person the line above.');
      process.exit(0);
    }
    const ok = r && (['yes', 'no'].includes(w) || (r.ways && ['own', 'shared'].includes(w)));
    if (!ok) { console.log(`❌ --construction takes a rule and the decision: rms-design-system-engine --construction <rule id> yes|no (own|shared for the variables a component binds). To decide: ${allRules.filter((x) => x.status === 'decide').map((x) => x.id).join(', ') || 'none'}.`); process.exit(2); }
    const value = w === 'yes' ? true : w === 'no' ? false : w;
    const may = mayWrite(ccfg, 'engine');
    if (may.answer === 'no') { console.log(`ℹ️  This project does not let the engine write its own files${may.why ? ` (${may.why})` : ''}: add "construction": { "${id}": ${JSON.stringify(value)} } to ${slashed(relative(ROOT, authoredPath))} by hand.`); process.exit(1); }
    authored.construction = { ...(authored.construction ?? {}), [id]: value };
    writeFileSync(authoredPath, JSON.stringify(authored, null, 2) + '\n');
    await sendDecisions();   // the team's at once, not this computer's only (decisions-join.mjs)
    const now = value === false ? null : r.id.startsWith('code-') ? (await codeOf(authored.construction)).find((x) => x.id === id) : grammarOf({ props, structure: read(ccfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {}, values: read('component-values.snapshot.json') ?? {}, varNames: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.variableScopes ?? {}, tokens: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.figmaTokens ?? null, brokenAliases: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.brokenAliases ?? null, textStyles: read(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? null, examples: read(ccfg.paths?.snapshotExamples ?? slashed(join(dirname(ccfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))) ?? null, tiers: ccfg.tiers ?? null, skeleton: read((await import('./figma-capture.mjs')).componentFiles(ccfg).skeleton) ?? {}, layouts }, { answers: authored.construction }).figma.rules.find((x) => x.id === id);
    console.log(now ? `✅ The rule: ${now.says}. ${now.toFix.length} to fix (${slashed(relative(ROOT, authoredPath))}).` : `✅ Not a rule: ${r.says}; dropped (${slashed(relative(ROOT, authoredPath))}).`);
    // A rule the team made is said where agents and people read the system's rules, not only in the contract.
    if (now) { const d = await ruleOnLayer(ccfg, { text: `${now.says[0].toUpperCase()}${now.says.slice(1)}.`, what: `construction rule ${id}`, slug: 'construction', owes: now.perComponent ? now.toFix.map((t) => ({ component: t.component, state: now.state })) : [] }); if (d.none) console.log('   No intent layer is read here: the rule is in the contracts and on the control center\'s Rules page.'); }
    console.log(now?.toFix.length ? (id.startsWith('code-') ? 'NEXT: tell the person; each component to fix is on the control center\'s Rules page, under Code. Change no code: hand each change back as a patch for a person to apply.' : `NEXT: tell the person; each component to fix is on the control center's Rules page, and rms-design-system-engine --figma-fix <component> ${id} writes its fix.`) : 'NEXT: tell the person the line above.');
    process.exit(0);
  }
  // --figma-fix --rule <rule id>: every component the rule has to fix, in one script.
  const every = _argValue('--rule');
  if (every) {
    const r = ruleOf(every);
    if (!r) { console.log(`❌ No rule ${every}. The rules: ${g.figma.rules.map((x) => x.id).join(', ')}.`); process.exit(2); }
    // --names <file.json>: the names a person approved for the layers Figma left unnamed, { "<component> › <layer>": "<name>" },
    // over the ones the engine proposes from what each layer holds.
    const namesFile = _argValue('--names');
    let given = {};
    if (namesFile) { try { given = JSON.parse(readFileSync(resolve(ROOT, namesFile), 'utf8')); } catch (e) { console.log(`❌ --names: ${e.message}`); process.exit(2); } }
    const edits = r.toFix.map((t) => ({ t, f: fixOf(r, t) })).filter((x) => props[x.t.component]?.nodeId).flatMap(({ t, f }) => {
      const base = { kind: 'rename', nodeId: props[t.component].nodeId, component: t.component, why: r.says };
      if (f.what) return [{ ...base, what: f.what, ...(f.prop ? { prop: f.prop } : {}), from: f.from, to: f.to }];
      // A name the person gave wins; else the one the engine proposes from what the layer holds (fixOf renames), shown
      // with the rest for the person's yes before anything is written.
      const proposed = Object.fromEntries((f.renames ?? []).map((x) => [x.from, x.to]));
      const nameOf = (l) => given[`${t.component} › ${l}`] ?? proposed[l];
      return (f.layers ?? []).filter((l) => nameOf(l)).map((l) => ({ ...base, what: 'layer', from: l, to: nameOf(l) }));
    });
    const left = r.toFix.length - edits.length;
    if (!edits.length) {
      const layers = r.toFix.flatMap((t) => (fixOf(r, t).layers ?? []).map((l) => `${t.component} › ${l}`));
      console.log(layers.length ? `${r.says}: ${layers.length} layers to name. Read what each holds in Figma, propose a name for every one as a list, and once the person approves it write it as { "<component> › <layer>": "<name>" } to a file and run rms-design-system-engine --figma-fix --rule ${every} --names <that file>:\n${layers.map((l) => `   • ${l}`).join('\n')}`
        : `${r.says}: ${r.toFix.length} to fix, each a person's in Figma (the engine renames only): say what to change, step by step, component by component.`);
      process.exit(0);
    }
    const { editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
    const fig = mayWrite(ccfg, 'figma');
    const files = writeFigmaEdits(join(ROOT, OUT_DIR, 'handback'), edits, { may: fig.answer });
    for (const l of editLines(edits, { fileKey: ccfg.figmaFileKey ?? null, may: fig.answer, why: fig.why })) console.log(l);
    console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''})${left ? `\n   ${left} more to fix need a person (a name to give, layout, bindings): rms-design-system-engine --figma-fix <component> ${every} says which.` : ''}`);
    process.exit(0);
  }
  const [component, id, value] = after('--figma-fix'), to = _argValue('--to');
  const node = props[component]?.nodeId;
  if (!component || !node) { console.log(`❌ --figma-fix takes a component Figma has: rms-design-system-engine --figma-fix <component> [<rule id>] [<value>] [--to <name>]${component ? ` (no ${component} in the Figma capture)` : ''}.`); process.exit(2); }
  const found = g.figma.rules.filter((r) => (id ? r.id === id : r.status === 'fix')).flatMap((r) => r.toFix.filter((t) => t.component === component && (value == null || t.value === value || (r.id === 'layers-named' && t.value.split(', ').includes(value)))).map((t) => ({ r, t, f: fixOf(r, t) })));
  if (!found.length) { console.log(`✅ ${component} follows ${id ? `the rule ${id}` : 'every rule to fix'}${value ? ` for ${value}` : ''}: nothing to change.`); process.exit(0); }
  if (to && found.length > 1) { console.log(`❌ --to names one fix: give the rule and the value too (${found.map((x) => `${x.r.id} ${x.t.value}`).join('; ')}).`); process.exit(2); }
  const edits = [], person = [], adds = [];
  for (const { r, f } of found) {
    // A layer Figma left unnamed is named after what it holds: the person's name (--to), else it is theirs to give.
    const layer = f.layers && (value && f.layers.includes(value) ? value : f.layers.length === 1 ? f.layers[0] : null);
    if (!f.what && layer && to) edits.push({ kind: 'rename', nodeId: node, component, what: 'layer', from: layer, to, why: r.says });
    // No name given: the ones the engine proposes from what each layer holds, shown for the person's yes.
    else if (!f.what && f.renames?.length && !to) for (const x of f.renames.filter((x) => !value || x.from === value)) edits.push({ kind: 'rename', nodeId: node, component, what: 'layer', from: x.from, to: x.to, why: r.says });
    // A property it lacks, wired to its layer: operations for --figma-change, which holds what adds to the system for sign-off.
    else if (f.adds?.length) adds.push(...f.adds);
    else if (f.what) edits.push({ kind: 'rename', nodeId: node, component, what: f.what, ...(f.prop ? { prop: f.prop } : {}), from: f.from, to: to ?? f.to, why: r.says });
    else person.push(`   • ${f.say}${f.layers ? ` (give its name: --figma-fix ${component} ${r.id} ${JSON.stringify(f.layers.length === 1 ? f.layers[0] : '<layer>')} --to <name>)` : ''}: ${r.says}.`);
  }
  const { editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
  const fig = mayWrite(ccfg, 'figma');
  if (edits.length) {
    const files = writeFigmaEdits(join(ROOT, OUT_DIR, 'handback'), edits, { may: fig.answer });
    for (const l of editLines(edits, { fileKey: ccfg.figmaFileKey ?? null, may: fig.answer, why: fig.why })) console.log(l);
    console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''})`);
  }
  if (adds.length) {
    const dir = join(ROOT, OUT_DIR, 'handback', 'figma-props'), file = join(dir, `${component}.ops.json`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(adds, null, 2) + '\n');
    console.log(`${component}: ${adds.length} propert${adds.length === 1 ? 'y' : 'ies'} it lacks, each wired to its layer: ${adds.map((o) => `${o.name} (${o.kind}, ${o.layer})`).join(' · ')}`);
    console.log(`   NEXT: show the person these; on their yes, rms-design-system-engine --figma-change ${component} "add the properties it lacks" --ops ${slashed(relative(ROOT, file))} (a new property adds to the system, so it waits for a sign-off).`);
  }
  if (person.length) { console.log(`${component}: what only a person changes in Figma (${person.length}), never written by the engine:`); for (const l of person) console.log(l); }
  if (!edits.length && !adds.length) console.log('NEXT: tell the person what to change in Figma (the lines above), or ask them for the name to give.');
  process.exit(0);
}

// --figma-undo: what the way back from the last Figma write puts back (figma-undo.json, written by the hooks once the
// change ran), so the person can say yes before it runs. It writes nothing and changes nothing.
if (process.argv.includes('--figma-undo')) {
  const { undoLines } = await import('./figma-undo.mjs');
  let ucfg = {}; try { ucfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* the file key is a help */ }
  const dir = join(ROOT, OUT_DIR, 'handback');
  let record = null; try { record = JSON.parse(readFileSync(join(dir, 'figma-undo.json'), 'utf8')); } catch { /* no change recorded */ }
  if (!record) { console.log('No way back is recorded: no Figma write of the engine\'s has run here, or it reported none. The file\'s version history is the only way back from a change made otherwise.'); process.exit(0); }
  let undone = null; try { undone = JSON.parse(readFileSync(join(dir, 'figma-undone.json'), 'utf8')); } catch { /* not taken back yet */ }
  if (undone && !undone.refused) { console.log(`The last change (${record.what}, ${record.at}) was taken back already, ${undone.at}. Nothing left to put back.`); process.exit(0); }
  const steps = (record.undo ?? []).filter((x) => x.kind !== 'cannot' && x.kind !== 'remade');
  const DOES = { name: 'named as it was', annotations: 'annotations put back', description: 'description put back', delete: 'removed again', devResource: 'link to the code removed', codeSyntax: 'code syntax put back', varDescription: 'description put back', varValue: 'value put back', deleteVariable: 'variable removed again', propertyName: 'property named as it was', propertyDefault: 'default put back', deleteProperty: 'property removed again', propertyRefs: 'wiring put back', paints: 'colours put back', boundVariable: 'binding put back', parent: 'moved back', resize: 'sized as it was' };
  console.log(`The way back from ${record.what} (${record.at}), ${steps.length} step${steps.length === 1 ? '' : 's'}, newest first:`);
  for (const x of [...steps].reverse().slice(0, 25)) console.log(`   • ${x.what}: ${DOES[x.kind] ?? x.kind}`);
  if (steps.length > 25) console.log(`   … and ${steps.length - 25} more`);
  for (const l of undoLines(record, { script: slashed(relative(ROOT, join(dir, 'figma-undo.js'))) })) console.log(l);
  if (record.complete) console.log(`NEXT: show the person what the way back puts back, as printed above, and ask; only when they say yes, run ${slashed(relative(ROOT, join(dir, 'figma-undo.js')))} with the Figma MCP's use_figma exactly as written${ucfg.figmaFileKey ? ` (fileKey ${ucfg.figmaFileKey})` : ''}, report what it returns, then refresh the Figma snapshots (rms-design-system-engine --refresh-figma) and run rms-design-system-engine --change-report <a component it touched>.`);
  process.exit(0);
}

if (process.argv.includes('--figma-edits')) {
  let feConfig = {};
  try { feConfig = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  try {
    const { figmaEdits, gapEdits, renameEdits, annotationEdits, reviewEdits, specEdits, devModeEdits, designA11yEdits, editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
    const { annotationUses } = await import('./a11y-check.mjs');
    const { generateControlCenter } = await import('./control-center-gen.mjs');
    // What the prototypes needed and the system lacks: the design team's to do list.
    let gaps = [];
    try { gaps = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'gaps.json'), 'utf8')).merged ?? []; } catch { /* no prototype yet */ }
    let propsSnap = null;
    try { propsSnap = JSON.parse(readFileSync(resolve(ROOT, feConfig.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json'), 'utf8')); } catch { if (!gaps.length) { console.error('❌ no Figma component snapshot: refresh Figma first (rms-design-system-engine --refresh-figma).'); process.exit(1); } }
    const parts = propsSnap ? await generateControlCenter(ROOT, feConfig, { partsOnly: true, names: Object.keys(propsSnap).filter((k) => !k.startsWith('_')) }) : null;
    // Names written otherwise than most of the system's: renamed in their component sets, after the same yes.
    let renames = [];
    if (propsSnap && feConfig.namingConsistency !== false) { const { namingFindings } = await import('./naming-consistency.mjs'); renames = renameEdits(propsSnap, namingFindings(propsSnap).findings); }
    const { loadCategories } = await import('./annotation-categories.mjs');
    // each component's accessibility spec as the code gives it, with what a screen reader said (the last check).
    let heard = {};
    try { heard = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'a11y.json'), 'utf8')).heard ?? {}; } catch { /* no accessibility check yet */ }
    const specs = propsSnap ? specEdits(propsSnap, parts.view?.components ?? [], { heard }) : [];
    // the designed screens' accessibility findings (--figma-a11y), pinned on their layers.
    let review = [];
    try {
      const sa = await import('./screen-a11y.mjs');
      const snap = JSON.parse(readFileSync(join(ROOT, feConfig.paths?.screenA11y ?? slashed(join(dirname(feConfig.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'figma-screen-a11y.snapshot.json'))), 'utf8'));
      const { annotatedRole } = await import('./design-a11y.mjs');
      const roles = Object.fromEntries(Object.entries(propsSnap ?? {}).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object').map(([k, v]) => [k, annotatedRole(v)]).filter(([, r]) => r));
      review = reviewEdits(sa.screenA11yFindings(snap, { roles }), snap.screens ?? []);
    } catch { /* the screens not read for accessibility yet (--figma-a11y) */ }
    // What the Figma file owes for accessibility, read from Figma alone (design-a11y.mjs): the design team's to do list.
    let owed = [];
    if (feConfig.designA11y !== false) try {
      const { designA11yGaps, wcagOf } = await import('./design-a11y.mjs');
      const readSnap = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
      owed = designA11yEdits(designA11yGaps({ primitives: (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, feConfig), leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, feConfig), props: propsSnap ?? {}, structure: readSnap(feConfig.paths?.snapshotStructure ?? 'figma-structure.snapshot.json')?.components ?? {},
        vars: readSnap(feConfig.paths?.snapshotVars ?? 'figma-vars.snapshot.json'), cfg: feConfig, skeleton: readSnap((await import('./figma-capture.mjs')).componentFiles(feConfig).skeleton), measured: (await import('./contract-a11y.mjs')).readA11yFacts(ROOT)?.components ?? null }), wcagOf);
    } catch { /* the rest of the list still stands */ }
    // Dev Mode: each component set linked to its code file, and each variable its CSS name as Web code syntax (devModeEdits).
    let devMode = [];
    if (propsSnap && feConfig.devMode !== false) {
      try {
        const { componentSourceFiles, resolveComponentFile, textReader } = await import('./component-source.mjs');
        const { loadLocator } = await import('./component-locator.mjs');
        const { repoUrl, fileUrlFrom, defaultBranch } = await import('./component-changelog.mjs');
        const fileUrl = fileUrlFrom(ROOT);
        const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
        const repo = repoUrl(ROOT), branch = controlCenterOf(feConfig)?.branch ?? defaultBranch(ROOT);
        const files = componentSourceFiles(ROOT, feConfig), read = textReader(), loc = await loadLocator(ROOT, feConfig);
        const links = repo ? Object.entries(propsSnap).filter(([k, v]) => !k.startsWith('_') && v?.nodeId).map(([name, v]) => {
          const f = resolveComponentFile(name, { ROOT, cfg: feConfig, files, read, classFor: (x) => loc.classFor(x) })?.file;
          const rel = f ? slashed(relative(ROOT, resolve(ROOT, f))) : null;
          return rel ? { component: name, nodeId: v.nodeId, file: rel, url: fileUrl(repo, branch, rel) } : null;
        }).filter(Boolean) : [];
        const spec = resolveNamingSpec(feConfig);
        let vsnapD = {}; try { vsnapD = JSON.parse(readFileSync(resolve(ROOT, feConfig.paths?.snapshotVars ?? 'figma-vars.snapshot.json'), 'utf8')); } catch { /* no variables read */ }
        const names = [...new Set([...Object.values(vsnapD.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.keys(vsnapD.sizing ?? {})])];
        devMode = devModeEdits(links, names.map((n) => ({ variable: n, css: tokenToVar(n, spec) })), { prefix: spec.prefix ?? '--' });
      } catch { /* Dev Mode edits are a convenience */ }
    }
    // A role the spec states is not added twice: onlyKinds drops it once the kinds written are known.
    const all = [...devMode, ...(propsSnap ? figmaEdits(propsSnap, parts.view?.components ?? []) : []), ...specs, ...review, ...renames, ...gapEdits(gaps), ...owed, ...(propsSnap ? annotationEdits(propsSnap, annotationUses, loadCategories(ROOT, feConfig), feConfig) : [])];
    // What this project lets the engine change in the design file decides whether the script that makes the changes
    // is written at all (writes.mjs). The list is written either way: what Figma is missing is worth reading.
    // Only the kinds of change named after the flag (--figma-edits spec-pages tokens): each a yes of its own.
    const named = []; for (const a of process.argv.slice(process.argv.indexOf('--figma-edits') + 1)) { if (a.startsWith('--')) break; named.push(...a.split(',').filter(Boolean)); }
    const { onlyKinds, EDIT_KINDS } = await import('./figma-edits.mjs');
    const picked = onlyKinds(all, named);
    if (picked.unknown.length) { console.error(`❌ No kind of change called ${picked.unknown.join(', ')}. The kinds: ${Object.keys(EDIT_KINDS).join(', ')}.`); process.exit(1); }
    const edits = picked.edits;
    const { mayWrite } = await import('./writes.mjs');
    const fig = mayWrite(feConfig, 'figma');
    const files = writeFigmaEdits(join(ROOT, OUT_DIR, 'handback'), edits, { may: fig.answer, named });
    for (const l of editLines(edits, { fileKey: feConfig.figmaFileKey ?? null, may: fig.answer, why: fig.why, named })) console.log(l);
    if (edits.length) console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''})`);
    process.exit(0);
  } catch (e) { console.error(`❌ Figma edits not listed: ${e.message}`); process.exit(1); }
}

// ── --figma-descriptions [--chunk N]: the intent layer's approved words, written into Figma's own descriptions ──
// What the team approved each token and component is for, where a designer reading the file finds it
// (figma-descriptions.mjs): only the approved lines, a sentence repeated on many pages left out, and nothing Figma
// already holds written over. Written as the hand-back script (figma-edits.mjs), run only once the person says yes,
// with its way back beside it; a file of thousands of variables goes one part a run (--chunk 2, 3, …).
if (process.argv.includes('--figma-descriptions')) {
  let dcfg = {};
  try { dcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  try {
    const { readIntentLayer, matchComponents, systemNames, codeFilesOf } = await import('./intent-layer.mjs');
    const { descriptionPlan, chunkOf, usedByOf } = await import('./figma-descriptions.mjs');
    const { descriptionEdits, editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
    const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
    const layer = readIntentLayer(ROOT, dcfg);
    if (!layer?.entities?.length) { console.log('ℹ️  No intent layer read: there are no approved words to write. Set up a documentation source first (--reference usage, The intent layer).'); process.exit(0); }
    const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
    const vsnap = read(dcfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json') ?? {};
    const props = read(dcfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json') ?? {};
    const spec = resolveNamingSpec(dcfg);
    const names = systemNames(ROOT, dcfg);
    const paired = matchComponents(names, layer.entities, codeFilesOf(ROOT, dcfg));
    // The contracts: which components use each token, and each component's code file and what to use instead.
    const cdir = dcfg.contracts?.out ? resolve(ROOT, dcfg.contracts.out) : join(ROOT, 'contracts');
    const contracts = [];
    const walkC = (d) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const x of es) { const p = join(d, x.name); if (x.isDirectory()) walkC(p); else if (x.name.endsWith('.contract.json')) { try { contracts.push(JSON.parse(readFileSync(p, 'utf8'))); } catch { /* unreadable */ } } } };
    walkC(cdir);
    const contractOf = new Map(contracts.map((c) => [c.name, c]));
    const components = Object.fromEntries(names.map((n) => [n, { nodeId: props[n]?.nodeId ?? null, description: props[n]?.description ?? null, entity: paired.get(n) ?? null, contract: contractOf.get(n) ?? null }]));
    const plan = descriptionPlan({ entities: layer.entities, variables: vsnap.figmaTokens?.tokens ?? [], components, toVar: (n) => tokenToVar(n, spec), usedBy: usedByOf(contracts), aliases: vsnap.aliases ?? {} });
    const n = Number(_argValue('--chunk') ?? 1);
    const chunk = chunkOf(plan, n);
    const c = plan.counts;
    console.log(`🖊  Descriptions from the intent layer: ${c.write} to write (${c.variables} variables, ${c.components} components), ${c.already} already the same in Figma.`);
    if (c.differs) console.log(`   ${c.differs} already say something else in Figma: each is listed below for you to decide, with both texts. Replace the ones you choose with --replace <name …>, or all with --replace-all.`);
    if (c.leftOut) console.log(`   ${c.leftOut} left out: nothing particular to say (an approved line that is the same sentence as on many other pages, and no use or alias read). Write what is true of each in the intent layer, and it is written next time.`);
    if (c.unpaired) console.log(`   ${c.unpaired} components pair with no intent page, or have no node in the Figma capture.`);
    const { mayWrite } = await import('./writes.mjs');
    const fig = mayWrite(dcfg, 'figma');
    // A description a designer already wrote is a decision for the person, listed with both texts on the first part;
    // --replace <name …> (or --replace-all) writes over the ones they chose, only where Figma still holds that text.
    const replaceAll = process.argv.includes('--replace-all');
    const replaceNames = (() => { const i = process.argv.indexOf('--replace'); return i < 0 ? [] : process.argv.slice(i + 1).filter((a, k, all) => !a.startsWith('--') && all.slice(0, k).every((b) => !b.startsWith('--'))); })();
    const replace = replaceAll ? true : replaceNames.length ? new Set(replaceNames) : null;
    const unknownNames = replaceNames.filter((nm) => !plan.differs.some((d) => d.name === nm));
    if (unknownNames.length) console.log(`   ⚠️  --replace names no description that differs: ${unknownNames.join(', ')} (the names are in figma-descriptions.json, under differs).`);
    const edits = descriptionEdits(chunk, chunk.n === 1 ? { differs: plan.differs, replace } : {});
    const dir = join(ROOT, OUT_DIR, 'handback');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'figma-descriptions.json'), JSON.stringify({ counts: c, chunk: { n: chunk.n, of: chunk.of }, write: chunk.items, differs: plan.differs, leftOut: plan.leftOut, unpaired: plan.unpaired }, null, 2) + '\n');
    const files = writeFigmaEdits(dir, edits, { may: fig.answer });
    for (const l of editLines(edits, { fileKey: dcfg.figmaFileKey ?? null, may: fig.answer, why: fig.why })) console.log(l);
    if (edits.length) console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''} · ${slashed(relative(ROOT, join(dir, 'figma-descriptions.json')))})`);
    if (chunk.of > 1 && chunk.n < chunk.of) console.log(`   Part ${chunk.n} of ${chunk.of}. Once this one is run, the next: rms-design-system-engine --figma-descriptions --chunk ${chunk.n + 1}`);
    process.exit(0);
  } catch (e) { console.error(`❌ Descriptions not written: ${e.message}`); process.exit(1); }
}

// ── --figma-specs [component …] [--chunk N]: each component's spec drawn in Figma beside its component set ──
// From its contract alone (spec-frames.mjs): the anatomy with a numbered marker on each part, the properties, the
// states, the tokens, the sizes per variant from Figma's own capture, and its accessibility. Written as the hand-back
// script, run only once the person says yes; a spec drawn from the contract as it is now is left as it is, a stale
// one drawn afresh. Drawing is heavy, so a system's specs go 40 a run.
if (process.argv.includes('--figma-specs')) {
  let scfg = {};
  try { scfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  try {
    const { specOf } = await import('./spec-frames.mjs');
    const { specFrameEdits, editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
    const dir = scfg.contracts?.out ? resolve(ROOT, scfg.contracts.out) : join(ROOT, 'contracts');
    const walk = (d, out = []) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return out; } for (const e of es) { const p = join(d, e.name); if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.contract.json')) out.push(p); } return out; };
    const asked = process.argv.slice(process.argv.indexOf('--figma-specs') + 1).filter((a, i, all) => !a.startsWith('--') && all.slice(0, i).every((b) => !b.startsWith('--')));
    let structure = {};
    try { structure = JSON.parse(readFileSync(resolve(ROOT, scfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'utf8')).components ?? {}; } catch { /* sizes left out */ }
    const specs = [];
    for (const f of walk(dir)) {
      let c; try { c = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
      if (asked.length && !asked.includes(c.name)) continue;
      const s = specOf(c, { sizes: structure[c.name]?.variants ?? null });
      if (s) specs.push(s);
    }
    if (!specs.length) { console.log(asked.length ? `❌ No contract with a Figma node for ${asked.join(', ')}. Build the contracts first (rms-design-system-engine), or check the name.` : '❌ No contract with a Figma node: build the contracts first (rms-design-system-engine).'); process.exit(2); }
    specs.sort((a, b) => a.component.localeCompare(b.component));
    const SIZE = 40, of = Math.ceil(specs.length / SIZE), n = Math.min(Math.max(1, Number(_argValue('--chunk') ?? 1)), of);
    const part = specs.slice((n - 1) * SIZE, n * SIZE);
    console.log(`📐 Component specs from the contracts: ${specs.length} with a component set in Figma${of > 1 ? `, drawn ${SIZE} a run (part ${n} of ${of})` : ''}.`);
    const edits = specFrameEdits(part);
    const { mayWrite } = await import('./writes.mjs');
    const fig = mayWrite(scfg, 'figma');
    const out = join(ROOT, OUT_DIR, 'handback');
    const files = writeFigmaEdits(out, edits, { may: fig.answer });
    for (const l of editLines(edits, { fileKey: scfg.figmaFileKey ?? null, may: fig.answer, why: fig.why })) console.log(l);
    console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''})`);
    if (n < of) console.log(`   Once this part is run, the next: rms-design-system-engine --figma-specs --chunk ${n + 1}`);
    process.exit(0);
  } catch (e) { console.error(`❌ Specs not drawn: ${e.message}`); process.exit(1); }
}

// ── --figma-tokens-back [--chunk N]: a token the code changed first, written back to Figma's variables ──
// Who changed first is read, never guessed (code-led-tokens.mjs): the code as it was when Figma was last read, from
// git, else from what the engine kept at that read. A value the code moved since, where Figma still holds the old one,
// is written back; a difference that was there already, or one whose past cannot be read, is listed and never
// written. Written as the hand-back script, run only once the person says yes; a value changed in Figma since is a
// conflict there, never written over; the way back is kept beside it.
if (process.argv.includes('--figma-tokens-back')) {
  let tcfg = {};
  try { tcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  try {
    const L = await import('./code-led-tokens.mjs');
    const { loadCssSources } = await import('./css-source.mjs');
    const { allModes } = await import('./mode-resolver.mjs');
    const { resolveNamingSpec, tokenToVar, varToToken } = await import('./naming-convention.mjs');
    const { tokensBackEdits, editLines, writeFigmaEdits } = await import('./figma-edits.mjs');
    const modes = allModes(tcfg);
    let vsnap = {};
    try { vsnap = JSON.parse(readFileSync(resolve(ROOT, tcfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json'), 'utf8')); } catch { console.log('❌ No Figma variables read yet: refresh Figma first (--recipe refresh-figma).'); process.exit(2); }
    const read = vsnap._updated ?? null;
    const theme = [tcfg.paths?.themeCSS ?? 'src/theme.css'].flat();
    const now = L.codeValues(loadCssSources(ROOT, theme).files, modes);
    // The code at Figma's last read: from git, else what was kept at that read.
    let then = null, from = null;
    const at = L.themeAt(ROOT, theme, read);
    if (at) {
      const files = loadCssSources(ROOT, theme, { exists: () => true, read: (p) => at.files.find((f) => resolve(ROOT, f.file) === resolve(p))?.text ?? '' }).files;
      then = L.codeValues(files, modes); from = `git, commit ${at.commit.slice(0, 8)}`;
    } else { then = L.codeAtRead(ROOT, OUT_DIR, read); if (then) from = 'the values kept when Figma was read'; }
    const spec = resolveNamingSpec(tcfg);
    const plan = L.codeLedPlan({ figma: L.figmaValues(vsnap, modes), codeNow: now, codeThen: then, aliases: vsnap.aliases ?? {},
      toVar: (n) => tokenToVar(n, spec), toToken: (c) => { try { return varToToken(c, spec); } catch { return null; } } });
    const c = plan.counts;
    console.log(`🔁 Tokens the code changed first, since Figma was read${read ? ` (${String(read).slice(0, 10)})` : ''}: ${c.changes} value${c.changes === 1 ? '' : 's'} to write back${c.created ? `, ${c.created} new variable${c.created === 1 ? '' : 's'}` : ''}.`);
    if (from) console.log(`   The code at that read was read from ${from}.`);
    if (c.drift) console.log(`   ${c.drift} differed already when Figma was read: nobody can tell who is right, so they are listed (figma-tokens-back.json), never written.`);
    if (c.unknown) console.log(`   ${c.unknown} differ, and the code as it was when Figma was read cannot be read (no git history, nothing kept at that read): listed, never written. From the next Figma read on, the engine keeps the code's values with it, so a change is known.`);
    const n = Number(_argValue('--chunk') ?? 1);
    const chunk = L.chunkOf(plan, n);
    const nameOf = new Map(modes.map((m) => [m.snapshotKey ?? m.name, m.name]));
    const edits = tokensBackEdits(chunk, { modeName: (k) => nameOf.get(k) ?? k, terms: L.figmaTerms });
    const dir = join(ROOT, OUT_DIR, 'handback');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'figma-tokens-back.json'), JSON.stringify({ figmaRead: read, codeThenFrom: from, counts: c, chunk: { n: chunk.n, of: chunk.of }, changes: chunk.changes, created: chunk.created, drift: plan.drift, unknown: plan.unknown }, null, 2) + '\n');
    if (!edits.length) { console.log(`   Nothing to write back. (${slashed(relative(ROOT, join(dir, 'figma-tokens-back.json')))})`); process.exit(0); }
    const { mayWrite } = await import('./writes.mjs');
    const fig = mayWrite(tcfg, 'figma');
    const files = writeFigmaEdits(dir, edits, { may: fig.answer });
    for (const l of editLines(edits, { fileKey: tcfg.figmaFileKey ?? null, may: fig.answer, why: fig.why })) console.log(l);
    console.log(`   (${slashed(relative(ROOT, files.json))}${files.script ? ` · ${slashed(relative(ROOT, files.script))}` : ''} · ${slashed(relative(ROOT, join(dir, 'figma-tokens-back.json')))})`);
    if (chunk.of > 1 && chunk.n < chunk.of) console.log(`   Part ${chunk.n} of ${chunk.of}. Once this one is run, the next: rms-design-system-engine --figma-tokens-back --chunk ${chunk.n + 1}`);
    process.exit(0);
  } catch (e) { console.error(`❌ Tokens not written back: ${e.message}`); process.exit(1); }
}

// ── --annotation-categories [capture.json …]: the category of each Figma note, read with the Plugin API ──
// Figma's REST API does not return a note's category (Intent, Accessibility…). With no file, the engine writes the
// read-only script for the Figma tool of the session; with the files that script returned, it keeps them in the
// categories snapshot, which the checks and the To do list read (annotation-categories.mjs).
// Figma's own version history (figma-versions.mjs), with a token: what changed in components between two versions and who
// saved the versions between (--figma-history <component…> [--from <version id|YYYY-MM-DD>] [--to <version id>]), and the
// version that brought in a property or a layer (--figma-blame <component> --property <name> | --layer <name>).
if (process.argv.includes('--figma-history') || process.argv.includes('--figma-blame')) {
  let hcfg = {};
  try { hcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const fv = await import('./figma-versions.mjs');
  const { figmaFileKeyOf } = await import('./figma-link.mjs');
  const token = process.env.FIGMA_TOKEN ?? (() => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m.exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return null; })();
  const vars = hcfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  let props = {}; try { props = JSON.parse(readFileSync(join(ROOT, hcfg.paths?.compPropsSnapshot ?? vars.replace(/[^/\\]+$/, 'figma-component-props.snapshot.json')), 'utf8')); } catch { /* none read yet */ }
  let since = null; try { since = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'figma-refresh.json'), 'utf8')).versionAt ?? null; } catch { /* no read with a token yet */ }
  const fileKey = figmaFileKeyOf(hcfg.figmaFileKey ?? '');
  const blame = process.argv.includes('--figma-blame');
  const names = []; for (const a of process.argv.slice(process.argv.indexOf(blame ? '--figma-blame' : '--figma-history') + 1)) { if (a.startsWith('--')) break; names.push(a); }
  if (!names.length) { console.error(`❌ Name the component${blame ? '' : 's'}: rms-design-system-engine ${blame ? '--figma-blame <component> --property <name>' : '--figma-history <component…>'}`); process.exit(1); }
  const r = blame ? await fv.blameCommand({ fileKey, token, props, name: names[0], property: _argValue('--property'), layer: _argValue('--layer') })
    : await fv.historyCommand({ fileKey, token, props, names, from: _argValue('--from'), to: _argValue('--to') ?? 'current', since });
  if (r.error) { console.error(`❌ ${r.error}`); process.exit(1); }
  for (const l of r.lines) console.log(l);
  process.exit(0);
}

// What each design that uses the library stands to lose when it accepts the next version, said before it is published
// (library-losses.mjs): --library-losses [<answer file>] [--published [<version id|YYYY-MM-DD>]] [--compare] [--answer "…=…"]
if (process.argv.includes('--library-losses')) {
  let lcfg = {};
  try { lcfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const token = process.env.FIGMA_TOKEN ?? (() => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m.exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return null; })();
  const r = await (await import('./library-losses.mjs')).lossesCommand(ROOT, lcfg, process.argv.slice(2), { token });
  for (const l of r.lines) console.log(l);
  process.exit(r.code);
}

if (process.argv.includes('--annotation-categories')) {
  let acConfig = {};
  try { acConfig = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const ac = await import('./annotation-categories.mjs');
  const files = [];
  for (const a of process.argv.slice(process.argv.indexOf('--annotation-categories') + 1)) { if (a.startsWith('--')) break; files.push(a); }
  const dir = join(ROOT, OUT_DIR, 'figma-capture');
  // Through figma-cli or Figma Console MCP the engine runs the script itself, over every page at once: neither cuts an
  // answer at the Figma tool's 20 KB, so a large file needs no run per page.
  let ran = null;
  const auto = !files.length ? await figmaReadRunner(acConfig) : null;
  if (auto) {
    console.log(`  Reading each note's category in Figma through ${auto.via}…`);
    try { ran = [JSON.parse(await auto.run(ac.captureScript({ whole: true })))]; } catch (e) { console.log(`❌ the notes' categories not read through ${auto.via}: ${String(e.message).split('\n')[0]}`); process.exit(2); } finally { auto.close(); }
  }
  if (!files.length && !ran) {
    mkdirSync(dir, { recursive: true });
    const script = join(dir, 'annotation-categories.js');
    writeFileSync(script, ac.captureScript());
    console.log(`📝 The script that reads the category of each Figma annotation (it reads, it changes nothing): ${slashed(script)}`);
    console.log(`   Run it with the Figma tool of this session on the file ${acConfig.figmaFileKey ?? 'named by figmaFileKey in ds-config.json'}. On a large file, run it once per page (PAGE_IDS at its top) and keep every result.`);
    console.log(`   Save what it returns, as it is, under ${slashed(dir)}/ (one .json file per run).`);
    console.log(`NEXT: rms-design-system-engine --annotation-categories ${slashed(join(dir, 'annotation-categories.json'))}`);
    process.exit(0);
  }
  try {
    const captures = ran ?? files.map((f) => JSON.parse(readFileSync(resolve(ROOT, f), 'utf8')));
    const r = ac.mergeCaptures(ac.loadCategories(ROOT, acConfig), captures);
    const path = ac.categoriesPath(ROOT, acConfig);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(r.snapshot, null, 2) + '\n');
    console.log(`✅ Annotation categories kept: ${r.categories} categor${r.categories === 1 ? 'y' : 'ies'}, ${r.notes} categorised note${r.notes === 1 ? '' : 's'} on ${r.nodes} node${r.nodes === 1 ? '' : 's'}${r.guidance ? `, and the words of ${r.guidance} note${r.guidance === 1 ? '' : 's'} outside the components (llms.txt says them${r.guidanceCut ? `; ${r.guidanceCut} did not fit in the answer: read the page alone with PAGE_IDS` : ''})` : ''} → ${slashed(relative(ROOT, path))}`);
    // What that means for the notes the checks read: the component-props snapshot's notes, by kind.
    let props = {};
    try { props = JSON.parse(readFileSync(resolve(ROOT, acConfig.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json'), 'utf8')); } catch { /* no component snapshot yet */ }
    const by = {};
    for (const [name, e] of Object.entries(props)) {
      if (name.startsWith('_') || !e || typeof e !== 'object') continue;
      for (const [a, node] of [...(e.annotations ?? []).map((x) => [x, e.nodeId]), ...(e.layerAnnotations ?? []).flatMap((l) => (l.annotations ?? []).map((x) => [x, l.nodeId]))]) {
        const k = ac.noteKind(a, node, r.snapshot, acConfig) ?? 'no category';
        by[k] = (by[k] ?? 0) + 1;
      }
    }
    if (Object.keys(by).length) console.log(`   The component notes: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ')}. Accessibility and uncategorised notes are requirements; the rest is design intent, never a task.`);
    console.log('NEXT: rms-design-system-engine (the audit, reading each note as a requirement or as design intent)');
    process.exit(0);
  } catch (e) { console.error(`❌ Annotation categories not kept: ${e.message}`); process.exit(1); }
}

// ── --prototype <composition.json>: draw a prototype from the system's own components (prototype.mjs) ──
if (process.argv.includes('--prototype')) {
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'prototype.mjs'), ...process.argv.slice(2)], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// ── --check-ui <file>: check a generated UI against the component catalog (ui-check.mjs) ──
if (process.argv.includes('--check-ui')) {
  const passthrough = process.argv.slice(2).filter((a) => a !== '--check-ui');
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'ui-check.mjs'), ...passthrough], { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

// ── --agent-rules [--write[=<file>]]: the engine's rules for agents without its hooks (agent-rules.mjs) ──
// Cursor, Copilot and other agents read only their own instruction file. Without --write the section is shown and the
// person is asked; --write puts it in the project's instruction files (or the one named), once they said yes.
if (process.argv.includes('--agent-rules')) {
  const { rulesSection, ruleTargets, writeRules } = await import('./agent-rules.mjs');
  // With the steps lessons became in this project: each a correction a person said yes to holding as a step.
  let steps = []; try { steps = (await import('./lessons.mjs')).agentSteps(ROOT); } catch { /* no lessons */ }
  const w = process.argv.find((a) => a === '--write' || a.startsWith('--write='));
  const targets = w?.includes('=') ? [w.slice('--write='.length)] : ruleTargets(ROOT);
  if (!w) {
    console.log(rulesSection(steps));
    console.log(`\nThese are the engine's guide and rules for an agent outside Claude Code (Cursor, Codex, Copilot and others read their own instruction file). Nothing was written.`);
    console.log(`NEXT: ask the person whether to add them to ${targets.join(' and ')}; once they say yes, run rms-design-system-engine --agent-rules --write${targets.length === 1 && targets[0] !== 'AGENTS.md' ? `=${targets[0]}` : ''}.`);
    process.exit(0);
  }
  for (const f of targets) {
    const r = writeRules(ROOT, f, { steps });
    console.log(r.done === 'unchanged' ? `✓ ${f} already has the engine's rules.` : `✅ The engine's rules ${r.done === 'added' ? 'added to' : 'updated in'} ${f} (between the rms-design-system-engine markers; run again to update them).`);
  }
  process.exit(0);
}

// ── --edit-check [file …]: the check the hook makes on each UI edit, on demand ──
// For an agent with no hooks, before committing: each file named, else every UI file changed since the last commit,
// against what it held then. Exit 1 when something the design system does not have was added.
if (process.argv.includes('--edit-check')) {
  let ecfg = {};
  // Run in a product: its own changes, against the release of the system it has installed (installed-release.mjs). A
  // product with no system beside it needs no setup when that release carries the files.
  const { readLine } = await import('./pinned-release.mjs');
  const productDir = process.env.DESIGN_SYSTEM_ENGINE_PRODUCT_DIR ?? null;
  try { ecfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch {
    let carried = null; try { carried = (await import('./installed-release.mjs')).releaseFor(ROOT, {}); carried?.done(); } catch { /* none */ }
    if (!carried?.dir) { console.error('❌ ds-config.json not found at project root, and no release of a design system that carries files for agents is installed here.'); process.exit(1); }
  }
  if (ecfg.editCheck === false) { console.log('The edit check is off in this project ("editCheck": false in ds-config.json).'); process.exit(0); }
  const { sessionLeftovers, editCheck, editCheckRun, committedText, GAP_MARK } = await import('./edit-check.mjs');
  const cfgOn = { ...ecfg, hooks: true };
  const asJson = process.argv.includes('--json');
  const files = process.argv.slice(process.argv.indexOf('--edit-check') + 1).filter((a) => !a.startsWith('--'));
  const lines = [], runs = [], reads = [];
  if (files.length) {
    for (const f of files) {
      let now; try { now = readFileSync(resolve(ROOT, f), 'utf8'); } catch { if (!asJson) console.log(`⚠️  ${f}: not found`); continue; }
      const rel = slashed(relative(ROOT, resolve(ROOT, f)));
      const head = committedText(ROOT, resolve(ROOT, f));
      const event = { tool_name: 'Write', tool_input: { file_path: resolve(ROOT, f), content: now } };
      const run = editCheckRun(event, { root: ROOT, cfg: cfgOn, headOf: () => head });
      if (run?.release) reads.push(run.release);
      if (run?.found?.length) runs.push({ file: rel, findings: run.found, ...(run.release ? { release: run.release } : {}) });
      const reason = editCheck(event, { root: ROOT, cfg: cfgOn, run });
      if (reason) lines.push(...reason.split('\n').filter((l) => /^ {2}\S/.test(l)).map((l) => `  ${rel}${l.trim().replace(/^[^\s:]+/, '')}`));
    }
  } else lines.push(...sessionLeftovers(ROOT, cfgOn, { dir: productDir ?? ROOT, reads }));
  // A gap is not the page's fault: the system has nothing for it, and it is kept as a request. A run whose findings
  // are all gaps passes, so a team that blocks on errors never blocks on what only the system's team can answer.
  // With no file named, the lines come from the session's leftovers, each already marked when it is a gap.
  const all = runs.flatMap((r) => r.findings);
  const errors = files.length ? all.filter((x) => x.ds !== 'gap').length : lines.filter((l) => !l.endsWith(GAP_MARK)).length;
  const gaps = files.length ? all.length - errors : lines.length - errors;
  const failed = errors > 0;
  if (asJson) {
    console.log(JSON.stringify({ files: runs.map((r) => ({ file: r.file, ...(r.release ? { release: r.release.pinned ? { ref: r.release.ref, commit: r.release.commit, ...(r.release.today?.length ? { today: r.release.today } : {}) } : r.release } : {}), findings: r.findings.map((x) => ({ line: x.line ?? null, text: x.text, kind: x.kind ?? null, ds: x.ds, ...(x.use ? { use: x.use } : {}), ...(x.gap ? { gap: x.gap } : {}) })) })), errors, gaps }, null, 1));
    process.exit(failed ? 1 : 0);
  }
  // The release each file was read against: the one its work pinned, or the one its product has installed.
  const pinnedAt = [...new Set(reads.map((r) => readLine(r)).filter(Boolean))];
  if (!lines.length) { for (const l of pinnedAt) console.log(l); console.log(`✅ Edit check: nothing the design system does not have was added${files.length ? ` in ${files.join(', ')}` : ' since the last commit'}.`); process.exit(0); }
  if (!failed) {
    console.log(`✅ Edit check: no errors. ${gaps} gap${gaps === 1 ? '' : 's'}, kept as request${gaps === 1 ? '' : 's'} for the system's team (rms-design-system-engine --requests):`);
    for (const l of lines) console.log(l);
    for (const l of pinnedAt) console.log(l);
    process.exit(0);
  }
  console.log(`❌ Edit check: ${lines.length} thing${lines.length === 1 ? '' : 's'} the design system does not have${gaps ? ` (${gaps} of them gap${gaps === 1 ? '' : 's'}, kept as request${gaps === 1 ? '' : 's'})` : ''}:`);
  for (const l of lines) console.log(l);
  for (const l of pinnedAt) console.log(l);
  console.log('NEXT: fix each one with the system\'s token or component (rms-design-system-engine --query <name> when unsure of a name), then run the edit check again; a gap is the system\'s team\'s to answer, so leave it and tell the person.');
  process.exit(1);
}

// ── --trend: no config needed - just show history and exit ────────────────────
if (SHOW_TREND) {
  const histPath = join(ROOT, projectPath(ROOT, 'history'));
  try {
    const hist = JSON.parse(readFileSync(histPath, 'utf8'));
    console.log('\n' + C.bold('─── Parity Trend ───────────────────────────────────────────'));
    const recent = hist.slice(-20);
    for (const entry of recent) {
      const icon   = entry.fail === 0 ? C.green('✅') : C.red('❌');
      const filled = entry.pass ?? 0;
      const total  = entry.total ?? 8;
      const bar    = C.green('█'.repeat(filled)) + C.dim('░'.repeat(total - filled));
      const aside = [entry.scope?.length ? `only ${entry.scope.join(', ')}` : null, entry.notRun ? `${entry.notRun} not run` : null, entry.since?.less ? 'read less than the run before' : null].filter(Boolean);
      console.log(`  ${icon}  ${entry.date}  ${String(filled).padStart(2)}/${total} [${bar}]${aside.length ? `  ${aside.join(' · ')}` : ''}`);
    }
    if (!hist.length) console.log('  No history yet - run: node scripts/audit.mjs');

    // What changed since the last run of the same scope, on the checks both ran (run-history.mjs).
    const ph = await import('./run-history.mjs');
    const curr = recent[recent.length - 1], prev = curr && ph.lastOfScope(hist, curr);
    if (prev) {
      const { worse, better } = ph.changedChecks(prev, curr);
      for (const l of ph.sinceLines(hist)) console.log(C.yellow(`\n  ⚠️  ${l}`));
      if (worse.length || better.length) {
        console.log('\n  ⚠️  Changes since last run:');
        for (const l of worse) console.log(`       ${C.red('❌')} ${l}  PASS→FAIL`);
        for (const l of better) console.log(`       ${C.green('✅')} ${l}  FAIL→PASS`);
      } else {
        console.log('\n  ✅ No gate changes since last run');
      }
    }

    // Oscillation detector: gate that flipped ≥3× in last 6 runs
    const last6 = hist.slice(-6);
    for (const gate of (last6[0]?.gates ?? [])) {
      const states = last6.map(r => (r.gates ?? []).find(g => g.label === gate.label)).filter(g => !g?.notRun).map(g => g?.pass);
      const flips = states.filter((s, i) => i > 0 && s !== states[i - 1]).length;
      if (flips >= 3) console.log(`  ⚠️  UNSTABLE: "${gate.label}" flipped ${flips}× in last ${last6.length} runs`);
    }

    console.log(C.bold('─'.repeat(WIDTH)) + '\n');
  } catch {
    console.log('\n⏭  No history yet - run: node scripts/audit.mjs\n');
  }
  process.exit(0);
}

// Collection auto-detect is disabled. ds-config's collection fields come from the config, or are
// set manually. Returns null so config generation falls back to sensible defaults.
async function analyseCollections() {
  return null;
}

// ── Auto-refresh bound-tokens.json + component-state-tokens.json via REST API ─
// Replaces the manual Phase 2 Plugin API walk. Called on every audit run when
// FIGMA_TOKEN + frames are configured. Writes the same format consumed by
// bound-check.mjs and state-check.mjs: { "Token/Path": true, ... }.




// Shared /nodes cache. Several Phase-1 refreshers fetch the SAME frame node trees
// (bound tokens and frame geometry request identical `/nodes?ids=<frame>` URLs), so
// without sharing, every frame is pulled once per refresher - multiplying the request
// count and the odds of a 429. Fetch each (fileKey,nodeId) once and reuse it; the
// in-flight PROMISE is cached so concurrent refreshers share a single request. Combined
// with figmaFetch's retry/backoff, this both lowers pressure and survives throttling -
// full depth, fewer calls.
const _nodeDocCache = new Map();
async function fetchNodeDoc(fileKey, nodeId, token) {
  const key = fileKey + '\\0' + nodeId;
  if (_nodeDocCache.has(key)) return _nodeDocCache.get(key);
  const p = (async () => {
    const res = await figmaFetch(
      `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${nodeId}`,
      { headers: { 'X-Figma-Token': token } },
    );
    if (!res.ok) return { ok: false, status: res.status, nodes: null };
    const { nodes } = await res.json();
    return { ok: true, status: res.status, nodes: nodes ?? {} };
  })();
  // Cache the in-flight promise so concurrent refreshers share ONE request, but EVICT
  // it if the fetch failed (or threw) so a later refresher can retry that frame rather
  // than inheriting a permanent failure - a cached failure would silently lose depth.
  _nodeDocCache.set(key, p);
  p.then((r) => { if (!r.ok) _nodeDocCache.delete(key); }).catch(() => _nodeDocCache.delete(key));
  return p;
}

// Bounded-concurrency runner: run every task to completion but at most `limit` in
// flight at once. Phase-1 fires many independent refreshers; launching them all via
// Promise.all bursts the Figma API into a 429 storm. Capping the peak in-flight count
// keeps FULL depth (all tasks still run) while cutting the burst - pairs with
// figmaFetch's 429 backoff (survive a throttle) and fetchNodeDoc (dedupe identical
// /nodes). `tasks` are thunks (() => Promise); results preserve input order.
async function runPool(tasks, limit) {
  const results = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker));
  return results;
}


// ── Auto-refresh figma-frame-geometry.snapshot.json via REST /nodes ──────────
// Captures every FRAME/INSTANCE/COMPONENT's box (h, pad[t,r,b,l], gap) from the DS
// layout frame(s), keyed by node name (array + _path when a name repeats). Consumed
// by RENDERED_ASSERTIONS `frameGeom` sourcing (Gate [16]). Uses the /nodes endpoint -
// available on any plan.
async function refreshFrameGeometry(fileKey, frames, token, outPath) {
  if (!frames?.length) return false;
  try {
    const byName = {};
    for (const frame of frames) {
      const nd = await fetchNodeDoc(fileKey, frame.nodeId, token);
      if (!nd.ok) { console.log(C.yellow(`  ⚠️  /nodes ${frame.nodeId} → ${nd.status}`)); continue; }
      for (const data of Object.values(nd.nodes)) {
        (function rec(n, path) {
          if (!n) return;
          if (n.type === 'FRAME' || n.type === 'INSTANCE' || n.type === 'COMPONENT') {
            const pad = [n.paddingTop ?? 0, n.paddingRight ?? 0, n.paddingBottom ?? 0, n.paddingLeft ?? 0];
            const h = Math.round(n.absoluteBoundingBox?.height ?? n.size?.y ?? 0);
            const gap = typeof n.itemSpacing === 'number' ? n.itemSpacing : null;
            (byName[n.name] ??= []).push({ _path: path, h, pad, gap });
          }
          for (const c of n.children ?? []) rec(c, path + '/' + n.name);
        })(data?.document, '');
      }
    }
    // Per name: drop _path when all entries are identical (collapse to a single object).
    const outNodes = {};
    for (const [name, arr] of Object.entries(byName)) {
      const seen = new Map();
      for (const e of arr) { const k = JSON.stringify([e.h, e.pad, e.gap]); if (!seen.has(k)) seen.set(k, e); }
      const uniq = [...seen.values()];
      outNodes[name] = uniq.length === 1
        ? { h: uniq[0].h, pad: uniq[0].pad, gap: uniq[0].gap }
        : uniq;
    }
    const out = {
      _updated: new Date().toISOString(),
      _note: 'Per-container geometry (h, pad [t,r,b,l], gap) captured from the DS layout frame(s). Consumed by RENDERED_ASSERTIONS frameGeom sourcing. Auto-generated - do not edit by hand.',
      nodes: outNodes,
    };
    writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
    console.log(C.dim(`  ✅ Frame geometry: ${Object.keys(outNodes).length} node name(s) across ${frames.length} frame(s)`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Frame geometry refresh failed: ${e.message}`));
    return false;
  }
}

// ── Per-template composition inventory (the template-composition gate) ─────────────────
// Walks each registered TEMPLATE frame (cfg.templates) and records, in document order, the DS
// components it composes - the top-level component INSTANCE names, WITHOUT descending into an
// instance's own internals (those are the component's business, already covered by the
// sub-component gate). Written to figma-templates.snapshot.json and consumed by
// template-composition-check.mjs, which requires the template's code to use each composed
// component. Opt-in: no cfg.templates → returns without writing (gate stays a no-op PASS).
async function refreshTemplateComposition(fileKey, templates, token, outPath) {
  if (!templates?.length) return false;
  try {
    const out = {};
    for (const tpl of templates) {
      if (!tpl?.name || !tpl?.nodeId) continue;
      const nd = await fetchNodeDoc(fileKey, tpl.nodeId, token);
      if (!nd.ok) { console.log(C.yellow(`  ⚠️  /nodes ${tpl.nodeId} → ${nd.status}`)); continue; }
      const components = [];
      const seen = new Set();
      (function rec(n) {
        if (!n) return;
        // Skip statically-hidden subtrees (visible:false with no visibility variable) - a dead
        // layer is not part of the composition. A visibility-bound node is a real conditional and
        // IS captured (matches refreshScreenElements).
        if (n.visible === false && !(n.boundVariables && n.boundVariables.visible)) return;
        if (n.type === 'INSTANCE' || n.type === 'COMPONENT') {
          const name = (n.name || '').trim();
          if (name && !seen.has(name)) { seen.add(name); components.push(name); }
          return;   // do NOT descend into the instance's internals - top-level composition only
        }
        for (const c of n.children ?? []) rec(c);
      })(Object.values(nd.nodes ?? {})[0]?.document);
      const id = String(tpl.nodeId).replace('-', ':');
      out[tpl.name] = { name: tpl.name, nodeId: id, components };
    }
    const payload = {
      _updated: new Date().toISOString(),
      _note: 'Per-template inventory of the DS components each template frame composes (top-level instances, document order). Consumed by template-composition-check.mjs. Auto-generated - do not edit by hand.',
      templates: out,
    };
    writeFileSync(outPath, JSON.stringify(payload, null, 1) + '\n');
    const total = Object.values(out).reduce((a, t) => a + t.components.length, 0);
    console.log(C.dim(`  ✅ Template composition: ${total} component instance(s) across ${templates.length} template(s)`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Template composition refresh failed: ${e.message}`));
    return false;
  }
}

// ── The DS components each product screen uses (Gate [10], Figma -> code) ─────────────
// Walks every frame and screen in ds-config.json and counts each visible instance by its main
// component (the component set's name when it is a variant). reimplementation-check.mjs then requires
// the product's code to use each DS component its screens use, so a hand-built one is found.
async function refreshScreenComponents(fileKey, screens, token, outPath) {
  const list = (screens ?? []).filter((s) => s?.nodeId);
  if (!list.length) return false;
  try {
    const out = {};
    for (const scr of list) {
      const nd = await fetchNodeDoc(fileKey, scr.nodeId, token);
      if (!nd.ok) { console.log(C.yellow(`  ⚠️  /nodes ${scr.nodeId} → ${nd.status}`)); continue; }
      const entry = Object.values(nd.nodes ?? {})[0] ?? {};
      const comps = entry.components ?? {}, sets = entry.componentSets ?? {};
      const nameOf = (id) => { const c = comps[id]; if (!c) return null; return (c.componentSetId && sets[c.componentSetId]?.name) || c.name; };
      const components = {};
      (function rec(n) {
        if (!n) return;
        if (n.visible === false && !(n.boundVariables && n.boundVariables.visible)) return;
        if (n.type === 'INSTANCE') { const name = nameOf(n.componentId) ?? n.name; if (name) components[name] = (components[name] ?? 0) + 1; }
        for (const c of n.children ?? []) rec(c);
      })(entry.document);
      const id = String(scr.nodeId).replace('-', ':');
      out[id] = { name: scr.name || id, plugin: scr.plugin, components };
    }
    writeFileSync(outPath, JSON.stringify({
      _updated: new Date().toISOString(),
      _note: 'The components each product screen uses in Figma (frames and screens in ds-config.json), with how many times. Read from Figma; do not edit by hand.',
      screens: out,
    }, null, 2) + '\n');
    console.log(C.dim(`  ✅ Screen components: ${Object.keys(out).length} screen(s)`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Screen components refresh failed: ${e.message}`));
    return false;
  }
}

// ── --templates-from <figma link>: the team's page templates, from a link to their frames ─────
// The way in to the Templates page. The person pastes a link to a Figma page, section or frame that
// holds their page templates; every frame in it that places the system's components becomes a
// template in ds-config.json (templates[]), a frame already there keeping its name, and the
// composition snapshot is read at once. Several links at once are fine. The token stays in .env.
if (process.argv.includes('--templates-from') || process.argv.some((a) => a.startsWith('--templates-from='))) {
  const cfgPath = join(ROOT, 'ds-config.json');
  if (!existsSync(cfgPath)) { console.error('❌ ds-config.json not found. Run the first-time setup first (rms-design-system-engine --init).'); process.exit(1); }
  const conf = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const { nodeIdOf, templateFrames, mergeTemplates } = await import('./template-frames.mjs');
  const links = _argValues('--templates-from').flatMap((v) => v.split(/[\s,]+/)).map((s) => s.trim()).filter(Boolean);
  if (!links.length) {
    const list = conf.templates ?? [];
    console.log('\nPage templates in ds-config.json:');
    for (const t of list) console.log(`  ${t.name}  (frame ${t.nodeId})${t.file ? `  → ${t.file}` : ''}`);
    if (!list.length) console.log('  none yet. Paste a link to the Figma page, section or frame with your templates: rms-design-system-engine --templates-from <link>');
    process.exit(0);
  }
  const systemKey = figmaFileKeyOf(conf.figmaFileKey ?? '');
  if (!systemKey) { console.log('\n❌ This project has no Figma file yet (ds-config.json → figmaFileKey), so templates have nowhere to come from.\nNEXT: run the first-time setup with the Figma file link, then run this again.'); process.exit(1); }
  const token = process.env.FIGMA_TOKEN ?? (() => { for (const d of [ROOT, dirname(ROOT)]) { try { const m = /^\s*FIGMA_TOKEN\s*=\s*['"]?([^'"\n#]+)/m.exec(readFileSync(join(d, '.env'), 'utf8')); if (m) return m[1].trim(); } catch { /* none here */ } } return null; })();
  if (!token) { console.log('\n⚠️  No Figma token, so the frames could not be read. Nothing was changed.\n   Create a Figma personal access token with read access to files and put it in this project\'s .env as FIGMA_TOKEN=... (never paste it into the chat).\nNEXT: tell the person the line above; run this again once the token is in .env.'); process.exit(1); }
  let templates = conf.templates ?? [], failed = 0;
  const addedAll = [], alreadyAll = [];
  for (const url of links) {
    const key = figmaFileKeyOf(url), node = nodeIdOf(url);
    if (!key || !node) { console.log(`\n❌ ${url}\n   This is not a link to a Figma page, section or frame (it needs a node-id), so nothing was read from it.`); failed++; continue; }
    if (key !== systemKey) { console.log(`\n❌ ${url}\n   This link is to another Figma file. Templates are read from the system's own file (${systemKey}); move or copy the frames there, or link to them there.`); failed++; continue; }
    const nd = await fetchNodeDoc(key, node, token);
    const doc = nd.ok ? nd.nodes?.[node]?.document : null;
    if (!doc) { console.log(`\n⚠️  ${url}\n   Figma answered ${nd.status}${nd.status === 403 ? ': the token cannot open this file' : nd.status === 404 ? ': no such frame' : ''}. Nothing was read from it.`); failed++; continue; }
    const found = templateFrames(doc);
    if (!found.length) { console.log(`\n⚠️  "${doc.name}" holds no frame that places the system's components, so it gave no templates.`); failed++; continue; }
    const r = mergeTemplates(templates, found);
    templates = r.templates; addedAll.push(...r.added); alreadyAll.push(...r.already);
  }
  if (addedAll.length) {
    conf.templates = templates;
    writeFileSync(cfgPath, JSON.stringify(conf, null, 2) + '\n');
  }
  if (addedAll.length) console.log(`\n✅ Added ${addedAll.length} template${addedAll.length === 1 ? '' : 's'}: ${addedAll.map((t) => t.name).join(', ')}.`);
  if (alreadyAll.length) console.log(`ℹ️  Already templates: ${alreadyAll.join(', ')}.`);
  if (templates.length && (addedAll.length || alreadyAll.length)) {
    await refreshTemplateComposition(systemKey, templates, token, join(ROOT, conf.paths?.snapshotTemplates ?? 'figma-templates.snapshot.json'));
    console.log('   The control center\'s Templates page shows each one, the components it places, and whether the code template places the same.');
    console.log(`NEXT: tell the person what was added; to match a template with its code, set its "file" in ds-config.json templates when they name it, then run rms-design-system-engine --control-center.`);
  }
  process.exit(failed && !addedAll.length && !alreadyAll.length ? 1 : 0);
}

// ── Per-reference-screen element inventory (the Markup gate) ──────────────────────────
// Walks each reference SCREEN (cfg.screens, falling back to cfg.frames) and records every
// interactive DS control instance as { component, label } - the visible label being the control's
// first TEXT descendant. Written to figma-screens.snapshot.json and consumed by
// screen-element-check.mjs, which requires each to have a code counterpart of the same kind.
async function refreshScreenElements(fileKey, screens, token, outPath) {
  if (!screens?.length) return false;
  try {
    const INTERACTIVE = /button|switch|toggle|radio|segment|check|modal|dialog|overlay|input|field|stepper/i;
    const firstText = (n) => {
      if (!n) return '';
      if (n.type === 'TEXT' && n.characters) return n.characters.trim();
      for (const c of n.children ?? []) { const t = firstText(c); if (t) return t; }
      return '';
    };
    const out = {};
    for (const scr of screens) {
      const nRes = await figmaFetch(
        `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${scr.nodeId}`,
        { headers: { 'X-Figma-Token': token } },
      );
      if (!nRes.ok) { console.log(C.yellow(`  ⚠️  /nodes ${scr.nodeId} → ${nRes.status}`)); continue; }
      const { nodes } = await nRes.json();
      const elements = [];
      const seen = new Set();
      let rowSeparators = 0; // divider components placed BETWEEN interactive controls in a container
      const SEP = /divider|separator/i;
      (function rec(n) {
        if (!n) return;
        // Skip a node (and its subtree) only when it is STATICALLY hidden - visible:false with NO
        // visibility variable. A node whose visibility is bound to a (boolean) variable is a real
        // conditional / white-label control: off in this file but toggled ON in a consumer project,
        // so it MUST still be captured. Only genuinely dead layers (an old panel parked in a hidden
        // tab, no variable driving it) are ignored - which is what removed the phantom checkboxes.
        if (n.visible === false && !(n.boundVariables && n.boundVariables.visible)) return;
        if ((n.type === 'INSTANCE' || n.type === 'COMPONENT') && INTERACTIVE.test(n.name || '')) {
          const label = firstText(n);
          if (label) {
            const key = `${n.name}|${label}`;
            if (!seen.has(key)) { seen.add(key); elements.push({ component: n.name, label }); }
          }
        }
        // Row separators: a divider/separator that is a SIBLING of an interactive control inside the
        // same container (a card's slot, a section). They structure the screen but carry no label, so
        // they never enter `elements` - counted here so the code can be required to render them (the
        // "dividerLines added between the card rows" miss the label-based inventory can't see).
        const kids = n.children ?? [];
        if (kids.length && kids.some(c => (c.type === 'INSTANCE' || c.type === 'COMPONENT') && INTERACTIVE.test(c.name || ''))) {
          for (const c of kids) if ((c.type === 'INSTANCE' || c.type === 'COMPONENT') && SEP.test(c.name || '')) rowSeparators++;
        }
        for (const c of kids) rec(c);
      })(Object.values(nodes ?? {})[0]?.document);
      const id = scr.nodeId.replace('-', ':');
      out[id] = { name: scr.name || id, plugin: scr.plugin, elements, rowSeparators };
    }
    const payload = {
      _updated: new Date().toISOString(),
      _note: 'Per-reference-screen inventory of interactive DS controls (component + visible label) plus rowSeparators (dividerLines between controls). Consumed by the Markup gate screen-element-check.mjs. Auto-generated - do not edit by hand.',
      screens: out,
    };
    writeFileSync(outPath, JSON.stringify(payload, null, 1) + '\n');
    const total = Object.values(out).reduce((a, s) => a + s.elements.length, 0);
    console.log(C.dim(`  ✅ Screen elements: ${total} control(s) across ${screens.length} screen(s)`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Screen elements refresh failed: ${e.message}`));
    return false;
  }
}

// ── Collect structured state bindings: component → variant → { props, bindings } ─
// Used by structure-check.mjs Gate [3c] to auto-derive CSS assertions without
// manual CSS_BASE_RULE_VARS entries. Only fills + strokes at root and direct TEXT
// children are collected - these map cleanly to background/border-color/color.




// ── Per-component raw-value sweep (Gate [8] parity scoping) ──────────────────
// Walks EVERY node of a component (all variants, all descendants, hidden included)
// and collects the raw geometry numbers and colours those nodes actually use - NOT
// tokens, the literal values. This is what lets the hardcoded-value gate answer
// "is this 24px the same 24px Figma uses on THIS component?" per component instead
// of globally. Written as component-values.snapshot.json: { "Comp": { nums, colors, hygiene } },
// where hygiene is the Figma file's own readiness for that component (figma-hygiene.mjs).
// collectRawValues + its node-visit budget live in a module so the runaway-tree guard is unit-
// tested. See collect-raw-values.mjs for why the budget exists (a synchronous walk of a giant
// instance-expanded tree spins the CPU and hangs the whole audit).

// Icon inventory (Gate 15): list the icon names the DS defines in Figma so the check can
// confirm each has a code symbol. The icon set often lives in a SEPARATE library file
// (cfg.iconLibraryFileKey), which can have any structure - so this just lists the library's
// component names, with optional filters: cfg.icons.page (only that page), cfg.icons.namePrefix
// (only names starting with it), cfg.icons.nameFrom = 'last' (use the last "/"-segment).
async function refreshIcons(libraryKey, token, outPath, opts = {}) {
  try {
    const res = await figmaFetch(`https://api.figma.com/v1/files/${libraryKey}/components`, { headers: { 'X-Figma-Token': token } });
    if (!res.ok) { console.log(C.yellow(`  ⚠️  icons /components → ${res.status} (icon inventory not refreshed)`)); return false; }
    const comps = (await res.json())?.meta?.components ?? {};
    const names = new Set();
    for (const c of Object.values(comps)) {
      const page = c.containing_frame?.pageName ?? '';
      if (opts.page && page !== opts.page) continue;
      let name = c.name ?? '';
      if (opts.namePrefix) { if (!name.startsWith(opts.namePrefix)) continue; name = name.slice(opts.namePrefix.length); }
      if (opts.nameFrom === 'last' && name.includes('/')) name = name.split('/').pop();
      name = name.trim();
      if (name) names.add(name);
    }
    if (!names.size) { console.log(C.yellow('  ⚠️  icon inventory: 0 icons matched the filters - not written')); return false; }
    writeFileSync(outPath, JSON.stringify({ _updated: new Date().toISOString(), icons: [...names].sort() }, null, 2) + '\n');
    console.log(C.dim(`  ✅ Icon inventory: ${names.size} icon(s) from the library file`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Icon inventory refresh failed: ${e.message}`));
    return false;
  }
}

// A REST /nodes entry's instances name their component by id: id → the component's name (its set's, for a variant).
function instanceNames(data) {
  const out = {};
  for (const [id, c] of Object.entries(data?.components ?? {})) out[id] = (c.componentSetId && data?.componentSets?.[c.componentSetId]?.name) || c.name;
  return out;
}

async function refreshComponentValues(fileKey, token, outPath) {
  try {
    const csRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/component_sets`, {
      headers: { 'X-Figma-Token': token },
    });
    if (!csRes.ok) return false;
    const { meta: csMeta } = await csRes.json();
    const sets   = byNodeId(csMeta?.component_sets);
    const setIds = Object.keys(sets);
    if (!setIds.length) return false;
    const result = {};
    const BATCH  = 50;
    const budget = { n: COLLECT_NODE_BUDGET };   // shared across the whole sweep — bounds total CPU
    const hygieneBudget = { n: COLLECT_NODE_BUDGET };   // the Figma file hygiene record, same bound
    for (let i = 0; i < setIds.length; i += BATCH) {
      const batch = setIds.slice(i, i + BATCH);
      const nRes  = await figmaFetch(
        `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${batch.join(',')}`,
        { headers: { 'X-Figma-Token': token } },
      );
      if (!nRes.ok) continue;
      const { nodes } = await nRes.json();
      for (const [setId, data] of Object.entries(nodes ?? {})) {
        const name = sets[setId]?.name ?? data?.document?.name ?? setId;
        const nums = new Set(), colors = new Set();
        collectRawValues(data?.document, nums, colors, budget);
        result[name] = { nums: [...nums].sort((a, b) => a - b), colors: [...colors].sort(), hygiene: hygieneOf(data?.document, sets[setId]?.description ?? data?.componentSets?.[setId]?.description, hygieneBudget, instanceNames(data)) };
      }
      if (budget.n <= 0) break;   // hit the node budget — stop rather than spin on a pathological tree
    }
    const capped = budget.n <= 0;
    writeFileSync(outPath, JSON.stringify({ _updated: new Date().toISOString(), ...result }, null, 2) + '\n');
    console.log(C.dim(`  ✅ Component values: ${Object.keys(result).length} component set(s) swept${capped ? ` (walk capped at ${COLLECT_NODE_BUDGET} nodes — raise DESIGN_SYSTEM_ENGINE_VALUE_NODE_BUDGET if needed)` : ''}`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Component values refresh failed: ${e.message}`));
    return false;
  }
}

// ── Bootstrap: generate ds-config.json from 3 questions ──────────────────────
// Called when ds-config.json is missing (or --init flag). Auto-detects CSS paths,
// plugin files, snapshot locations, and Figma collection structure via API.
async function bootstrapConfig() {
  console.log('\n' + C.bold('rms-design-system-engine - first-time setup'));
  console.log(C.dim('─'.repeat(WIDTH)));

  // Auto-detect token CSS
  const candidates = [];
  const CSS_EXTS = ['.css', '.scss', '.sass', '.less'];
  function looksLikeTokenFile(absPath) {
    try { const t = readFileSync(absPath, 'utf8'); return t.includes(':root') && t.includes('--'); }
    catch { return false; }
  }
  const scanRoots = ['packages', 'src', 'app', 'styles', 'assets', 'tokens'];
  for (const base of scanRoots) {
    const baseDir = join(ROOT, base);
    if (!existsSync(baseDir)) continue;
    try {
      for (const f of readdirSync(baseDir)) {
        const dot = f.lastIndexOf('.');
        if (dot !== -1 && CSS_EXTS.includes(f.slice(dot))) {
          const rel = join(base, f).replace(/\\/g, '/');
          if (looksLikeTokenFile(join(ROOT, rel))) candidates.push(rel);
        }
      }
      for (const sub of readdirSync(baseDir)) {
        const subDir = join(baseDir, sub);
        if (!statSync(subDir).isDirectory()) continue;
        for (const entry of ['styles', 'src', '']) {
          const dir = entry ? join(subDir, entry) : subDir;
          if (!existsSync(dir)) continue;
          try {
            for (const f of readdirSync(dir)) {
              const dot = f.lastIndexOf('.');
              if (dot !== -1 && CSS_EXTS.includes(f.slice(dot))) {
                const rel = join(base, sub, entry, f).replace(/[\\/]+/g, '/').replace(/\/$/, '');
                if (looksLikeTokenFile(join(ROOT, rel))) candidates.push(rel);
              }
            }
          } catch {}
        }
      }
    } catch {}
  }
  for (const f of readdirSync(ROOT)) {
    const dot = f.lastIndexOf('.');
    if (dot !== -1 && CSS_EXTS.includes(f.slice(dot)) && looksLikeTokenFile(join(ROOT, f)))
      candidates.push(f);
  }
  // A shadcn/ui project names its theme stylesheet in components.json (tailwind.css): that file is its tokens, the
  // --primary kind of custom property in :root and .dark, whatever else looks like one (shadcn.mjs).
  const { shadcnConfig: shadcnOf } = await import('./shadcn.mjs');
  const shadcn = shadcnOf(ROOT);
  // Held to the same test as every other candidate: a tailwind.css that declares no custom properties in :root (only
  // @import "tailwindcss", say) is not its tokens, and the files found above are asked instead.
  const shadcnCss = shadcn?.css && existsSync(join(ROOT, shadcn.css)) && looksLikeTokenFile(join(ROOT, shadcn.css)) ? shadcn.css : null;
  if (shadcn) console.log(C.dim(`  A shadcn/ui project (components.json): its components in ${shadcn.uiDir}${shadcnCss ? `, its tokens in ${shadcnCss}` : shadcn?.css && existsSync(join(ROOT, shadcn.css)) ? `, and ${shadcn.css}, the stylesheet it names, declares no custom properties in :root, so it is not taken as its tokens` : ''}`));
  // A system published as packages, with no source beside it, holds its tokens in what its build wrote: read there only
  // when nowhere else has them (setup-facts.mjs).
  if (!candidates.length && !shadcnCss) {
    const built = builtTokenFiles(ROOT, { skip: ENGINE_DIRS });
    candidates.push(...built.take);
    if (built.asks.length) console.log(C.yellow(`  ⚠️  Several files each set the whole of :root, one theme each, and nothing says which one the system starts in: ${built.asks.join(', ')}. Give the one it starts in, or every theme's own file, with --theme-css=<file[,file]>.`));
  }
  const unique = shadcnCss ? [shadcnCss] : [...new Set(candidates)];
  const detectedCSS = shadcnCss ?? (unique.length === 1 ? unique[0] : null);

  // No static token CSS? Many design systems declare no token values on disk - they load
  // them at RUNTIME from a dynamic <link> or a remote stylesheet URL built in code. Scan the
  // source for those so a runtime-token DS gets a concrete pointer ("your values live here")
  // instead of a dead end. Fully generic - matches any stylesheet URL / dynamic <link>, no
  // project-specific strings.
  // Rank hints so the likely token loader shows first: the dynamic <link> mechanism, then
  // app/same-origin URLs, and well-known third-party CDNs (highlighters, fonts) last - those
  // are almost never where DS token values live.
  const CDN_RE = /cdnjs|jsdelivr|unpkg|googleapis|gstatic|cloudflare/i;
  const rankHint = h => h.startsWith('<link') ? 0 : (CDN_RE.test(h) ? 2 : 1);
  const runtimeHints = (unique.length ? [] : stylesheetsLoaded(ROOT, { skip: ENGINE_DIRS }).said)
    .sort((a, b) => rankHint(a) - rankHint(b));
  const printHints = (out, indent) => { for (const h of runtimeHints.slice(0, 8)) out(C.dim(indent + h)); };

  if (unique.length) {
    console.log(C.dim(`  Found token CSS file(s): ${unique.join(', ')}`));
  } else if (runtimeHints.length) {
    console.log(C.yellow('  ⚠️  No static token CSS found - token values look loaded at runtime from:'));
    printHints(console.log, '       ');
    console.log(C.dim('     Download the theme stylesheet(s) locally, then pass them via --theme-css.'));
  }

  // Auto-detect plugin CSS
  const pluginCSS = [], plugins = [];
  const appsDir = join(ROOT, 'apps');
  if (existsSync(appsDir)) {
    try {
      for (const p of readdirSync(appsDir).sort()) {
        const uiSrc = join('apps', p, 'ui.src.html');
        if (existsSync(join(ROOT, uiSrc))) { pluginCSS.push(uiSrc); plugins.push(p); }
      }
    } catch {}
  }
  if (!pluginCSS.length && existsSync(join(ROOT, 'src', 'ui.src.html')))
    pluginCSS.push('src/ui.src.html');
  if (pluginCSS.length) {
    const names = plugins.length ? plugins.slice(0, 3).join(', ') + (plugins.length > 3 ? '…' : '') : pluginCSS.join(', ');
    console.log(C.dim(`  Found ${pluginCSS.length} plugin CSS file(s): ${names}`));
  }
  console.log('');

  // ── Setup answers ─────────────────────────────────────────────────────────────
  // Answers come from flags (non-interactive) or interactive prompts. Both paths
  // produce: figmaRaw, themeCSS, figmaSourceKey.
  const parseKey = raw => figmaFileKeyOf(raw);   // a branch link names the branch
  const defaultHint = detectedCSS ?? (unique.length > 1 ? unique.join(', ') : null);
  // Resolve a token-CSS answer to a string / array / null. A blank answer falls
  // back to any auto-detected file(s); null means "nothing given and none found".
  const resolveTheme = ans => {
    const parts = (ans || '').split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length) return parts.length === 1 ? parts[0] : parts;
    if (unique.length) return unique.length === 1 ? unique[0] : unique;
    return null;
  };

  // Where the code is, before anything is written: never guessed (a run in a folder of other code took it for the
  // design system and set it up there). The Figma link is optional. In a terminal setup asks; an agent or a script
  // is stopped, told what this folder holds, and its NEXT line asks the person.
  const holds = () => !hasCode(ROOT) ? 'has no code'
    : unique.length ? `has code, with design tokens in ${unique.join(', ')}`
    : takeableUrls(runtimeHints).length ? 'has code that loads its design tokens from hosted stylesheets'
    : 'has code, but no stylesheet that declares design tokens';
  const figmaArg = INIT_FIGMA_URL ? ` --figma-url='${INIT_FIGMA_URL}'` : '';
  if (INIT_NONINTERACTIVE && !INIT_CODE_GIVEN) {
    console.log(C.yellow('  ⚠️  Setup needs to know where the code is first. Nothing was written.'));
    console.log(C.dim(`  This folder (${ROOT}) ${holds()}.`));
    console.log(`NEXT: ask the person where the design system's code is: this folder, another folder on this computer, or a link to its repository on GitHub or GitLab${INIT_FIGMA_URL ? '' : '; and, if they have one, the link to its Figma file (optional)'}${INIT_DOCS ? '' : '; and, if they have it, a link to its written documentation for agents: an intent layer in a GitLab or GitHub repository or a docs folder, a wiki or Notion page (optional)'}. Then run rms-design-system-engine --init --project='<. for this folder, or the folder or repository link>'${figmaArg || ` --figma-url='<the Figma link, if they gave one>'`}${INIT_DOCS ? ` --documentation='${INIT_DOCS}'` : ` --documentation='<the documentation link, if they gave one>'`}${thenArg}.`);
    process.exit(2);
  }
  // Told the code is in a folder that has none: the code is somewhere else, or it starts here from Figma. One question.
  if (INIT_NONINTERACTIVE && !INIT_BUILD && !INIT_THEME_CSS && !hasCode(ROOT)) {
    console.log(C.yellow(`  ⚠️  This folder has no code: ${ROOT}. Nothing was written.`));
    console.log(`NEXT: ask the person one question: is the code somewhere else (a folder on this computer or a link to its repository on GitHub or GitLab), or should it start here, built from Figma? Then run rms-design-system-engine --init --project='<their folder or link>'${figmaArg}${thenArg}, or add --build to start it in this folder from Figma${INIT_FIGMA_URL ? '' : ' (with --figma-url=<the Figma link>, which building needs)'}.`);
    process.exit(2);
  }
  if (INIT_BUILD && !INIT_FIGMA_URL) {
    console.log(C.yellow('  ⚠️  Building from Figma needs the Figma file. Nothing was written.'));
    console.log(`NEXT: ask the person for the link to the design system's Figma file, then run the same command with --figma-url='<the Figma link>'.`);
    process.exit(2);
  }
  let figmaRaw, themeCSS, figmaSourceKey = '', buildMode = INIT_BUILD, docsAns = '';
  // The addresses the hosted stylesheets were taken from, kept in the setup (paths.themeCSSFrom): a later run whose
  // local copy is gone takes it again from them, instead of comparing every token against nothing (token-css.mjs).
  let hostedFrom = [];
  // Token values the product loads from hosted stylesheets (given as URLs, or found in its code when no local file
  // declares them): every one is taken, each mode in its own block of one local file, so no mode is left out and
  // nobody is asked which to take (hosted-tokens.mjs).
  const HOSTED_FILE = 'src/styles/tokens.hosted.css';
  const takeHosted = async (theme) => {
    const given = theme == null ? [] : [theme].flat();
    const urls = given.length ? given.filter((t) => /^https?:\/\//i.test(t)) : takeableUrls(runtimeHints);
    if (!urls.length) return theme;
    const local = given.filter((t) => !/^https?:\/\//i.test(t));
    const files = await fetchHosted(urls, { log: (m) => console.log(C.yellow(`  ⚠️  Not taken: ${m}`)) });
    // The same address in every other mode the product may have (the code builds it from parts, ${theme}_desktop.css):
    // each one that answers is taken too, so a mode nobody listed (phone) is never left out.
    const sizeNames = (() => { try { return Object.values(JSON.parse(readFileSync(join(ROOT, 'src/figma-vars.snapshot.json'), 'utf8')).modeVariants ?? {}).flatMap((d) => (d?.modes ?? []).map((m) => m.name ?? m.snapshotKey)); } catch { return []; } })();
    if (files.length) files.push(...await fetchHosted(siblingUrls(urls, sizeNames), { log: () => {} }));
    if (!files.length) { console.log(C.yellow('  ⚠️  None of the hosted token stylesheets could be read.')); return local.length ? (local.length === 1 ? local[0] : local) : null; }
    const inside = files.length > 1 ? innerModes(files) : {}, merged = mergeHosted(files, inside);
    mkdirSync(dirname(join(ROOT, HOSTED_FILE)), { recursive: true });
    writeFileSync(join(ROOT, HOSTED_FILE), merged.css);
    writeFileSync(keptPath(join(ROOT, HOSTED_FILE)), keptOf(files, inside));   // as they are published, to be handed back so
    hostedFrom = urls;
    const modes = [merged.base.colour, ...merged.colours].filter(Boolean).length > 1 || merged.sizes.length ? ` (${[[merged.base.colour, ...merged.colours].filter(Boolean).join(', '), [merged.base.size, ...merged.sizes].filter(Boolean).join(', ')].filter(Boolean).join(' × ')})` : '';
    console.log(C.green(`  ✅ Took ${files.length} hosted token stylesheet(s), every mode${modes}, into ${HOSTED_FILE}`));
    const all = [...local, HOSTED_FILE];
    return all.length === 1 ? all[0] : all;
  };

  if (INIT_NONINTERACTIVE) {
    console.log(C.dim('  Non-interactive setup (flags provided)'));
    figmaRaw = INIT_FIGMA_URL || '';
    themeCSS = await takeHosted(resolveTheme(INIT_THEME_CSS));
    if (INIT_SOURCE_URL) figmaSourceKey = parseKey(INIT_SOURCE_URL);
    if (themeCSS == null && !figmaRaw && !runtimeHints.length) {
      console.log(C.yellow(`  ⚠️  No stylesheet that declares design tokens in ${ROOT}, and no Figma file to build them from. Nothing was written.`));
      console.log(`NEXT: ask the person which file holds the design tokens (then run the same command with --theme-css=<that file>), or for the link to the design system's Figma file to build them from (--figma-url=<the link>).`);
      process.exit(2);
    }
    if (themeCSS == null && (INIT_BUILD || !runtimeHints.length)) { themeCSS = BUILD_THEME_DEFAULT; buildMode = true; }
    if (themeCSS == null) {
      console.error(C.red('\n❌ No token CSS file: pass --theme-css=<path[,path]> (none was auto-detected).'));
      console.error(C.dim('   This DS may inject token values at runtime rather than declaring them in a static CSS file;'));
      console.error(C.dim('   the value gates need a file that declares :root { --token: value } to resolve against.'));
      if (runtimeHints.length) {
        console.error(C.dim('   Detected runtime-loaded stylesheet(s) that likely hold the values - download one and point --theme-css at it:'));
        printHints(console.error, '     ');
      }
      process.exit(2);
    }
  } else {
    const rl  = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ask = q => new Promise(res => rl.question(q, res));

    figmaRaw = (await ask('Figma file URL (optional, Enter to skip): ')).trim();
    if (figmaRaw) {
      const isConsumer = (await ask('Is this a Figma consumer file that uses an external DS library? (y/N): ')).trim().toLowerCase();
      if (isConsumer === 'y' || isConsumer === 'yes') {
        const srcUrl = (await ask('DS source Figma URL: ')).trim();
        if (srcUrl) figmaSourceKey = parseKey(srcUrl);
      }
    }
    if (!INIT_CODE_GIVEN) {
      console.log(C.dim(`  This folder (${ROOT}) ${holds()}.`));
      const where = (await ask('Where is your code? Enter for this folder, or another folder or a link to its repository: ')).trim();
      if (where && resolve(ROOT, where.replace(/^~(?=\/|$)/, HOME)) !== ROOT) {
        // The code is elsewhere: setup runs there, with the answers already given.
        rl.close();
        const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), '--init', `--project=${where}`, ...(figmaRaw ? [`--figma-url=${figmaRaw}`] : []),
          ...(figmaSourceKey ? [`--figma-source-url=${figmaSourceKey}`] : []), ...(process.argv.includes('--no-hooks') ? ['--no-hooks'] : [])],
          { stdio: 'inherit', cwd: PROJECT_FROM, env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
        process.exit(r.status ?? 1);
      }
    }
    if (!INIT_DOCS) docsAns = (await ask('Link to your written documentation for agents (an intent layer: a GitLab or GitHub repository, or a docs folder; a wiki or Notion page), or Enter to skip: ')).trim();
    const themeAns = defaultHint
      ? ((await ask(`Token CSS file(s) [${defaultHint}]: `)).trim() || defaultHint)
      : (await ask(`Token CSS file(s) (e.g. src/styles/theme.css${figmaRaw ? '; leave empty to build them from Figma' : ''}): `)).trim();
    themeCSS = await takeHosted(resolveTheme(themeAns));
    if (themeCSS == null && figmaRaw && (INIT_BUILD || !runtimeHints.length)) { themeCSS = BUILD_THEME_DEFAULT; buildMode = true; }

    rl.close();
    if (themeCSS == null) {
      console.error(C.red('\n❌ No token CSS file provided and none auto-detected. Re-run and give a path.'));
      if (runtimeHints.length) {
        console.error(C.dim('   Token values look loaded at runtime from - download one and point --theme-css at it:'));
        printHints(console.error, '     ');
      }
      process.exit(2);
    }
  }

  const figmaFileKey = parseKey(figmaRaw);

  // No token prompt. Parity is token-free and plan-agnostic: running the skill captures
  // the Figma data via the plugin and commits it, and everyone runs against that. A
  // FIGMA_TOKEN is a purely optional power-user optimisation (auto-refresh the data each
  // run + the screenshot gate); if one is already in the environment we quietly use it.
  const figmaToken = process.env.FIGMA_TOKEN ?? '';

  console.log('');

  // ── Auto-detect Figma collections ─────────────────────────────────────────────
  // Only the keys something reads. Before Figma is captured the collection names, the colour modes and the naming are
  // not known: setup lists them in figma.fromCapture and the first capture fills them from what it read.
  let figmaCfg = { colorCollection: 'Color', sizingCollection: null, primitivePrefix: 'primitives/' };
  if (figmaFileKey && figmaToken) {
    // Collection auto-detect is disabled (analyseCollections returns null); kept as a forward hook.
    // No log line here: an earlier "Querying Figma…" message claimed work that never happens.
    const detected = await analyseCollections();
    if (detected) figmaCfg = { ...figmaCfg, ...detected };
  }

  // ── Write config ──────────────────────────────────────────────────────────────
  const firstTheme        = [themeCSS].flat()[0];
  const cssDir            = dirname(firstTheme);
  const snapshotVars      = join(cssDir, 'figma-vars.snapshot.json').replace(/\\/g, '/');
  const snapshotStructure = join(cssDir, 'figma-structure.snapshot.json').replace(/\\/g, '/');

  // Colour modes: the Figma snapshot's modes when there is one, each mapped to where the theme CSS puts its
  // overrides (a data attribute, a class or a media query), never assumed.
  let modeKeys = ['light', 'dark'], captured = false;
  try {
    const color = JSON.parse(readFileSync(join(ROOT, snapshotVars), 'utf8')).color;
    const keys = color && typeof color === 'object' ? Object.keys(color).filter((k) => !k.startsWith('_') && color[k] && typeof color[k] === 'object') : [];
    if (keys.length) { modeKeys = keys; captured = true; }
  } catch { /* no snapshot yet: light and dark, until the first capture says */ }
  const themeText = [themeCSS].flat().map((f) => { try { return readFileSync(join(ROOT, f), 'utf8'); } catch { return ''; } }).join('\n');
  const detected = detectModes(themeText, modeKeys, { guessed: !captured });
  for (const m of detected.modes) {
    const f = detected.found.find((x) => x.selector === m.cssSelector);
    if (m.cssSelector === 'root') console.log(C.green(`  ✅ Mode ${m.name}: the base :root`));
    else if (f) console.log(C.green(`  ✅ Mode ${m.name}: ${f.how} in ${[themeCSS].flat().join(', ')}`));
  }
  if (detected.unsure.length) console.log(C.yellow(`  ⚠️  No override block found for ${detected.unsure.join(', ')} in the theme CSS: set its cssSelector in ds-config.json → figma.modes (it defaulted to ${detected.modes.filter((m) => detected.unsure.includes(m.snapshotKey) || detected.unsure.includes(m.name)).map((m) => m.cssSelector).join(', ')}).`));

  // A Tailwind v4 theme names its tokens under namespaces (--color-…, --spacing-…): the preset matches them.
  let twThemeText = '';
  for (const p of [themeCSS].flat()) { try { twThemeText += readFileSync(resolve(ROOT, p), 'utf8'); } catch { /* not readable yet */ } }
  if (usesTailwind(twThemeText, ROOT) && !figmaCfg.namingConvention?.preset) {
    figmaCfg.namingConvention = { ...(figmaCfg.namingConvention ?? {}), preset: 'tailwind' };
    console.log(C.green('  ✓ Tailwind theme found: token names are matched as Tailwind writes them (figma.namingConvention.preset "tailwind").'));
  }
  // What the project's own files already say (setup-facts.mjs): the naming its token CSS follows, every Figma snapshot
  // beside it, the system's own scripts, the products checked out beside it, and the frames and screens a captured
  // screen snapshot names. So the first run checks what is there, never setup's guesses.
  const { repoFacts, namingWords, FROM_CAPTURE } = await import('./setup-facts.mjs');
  const facts = repoFacts(ROOT, { themeCSS, naming: figmaCfg.namingConvention ?? {} });
  if (Object.keys(facts.naming.naming).length) {
    figmaCfg.namingConvention = { ...(figmaCfg.namingConvention ?? {}), ...facts.naming.naming };
    console.log(C.green(`  ✅ Token names: the CSS ${namingWords(facts.naming.naming)} (${facts.naming.found} of ${facts.naming.of} Figma tokens found that way; figma.namingConvention)`));
  }
  if (!captured) {
    figmaCfg.fromCapture = FROM_CAPTURE;
    if (figmaFileKey) console.log(C.dim('  The Figma collections, the colour modes and the token naming are filled from the first capture (figma.fromCapture), from what it reads.'));
  }
  for (const p of facts.products) {
    if (p.ui && !pluginCSS.includes(p.ui)) pluginCSS.push(p.ui);
    if (!plugins.includes(p.key)) plugins.push(p.key);
  }
  if (facts.products.length) console.log(C.green(`  ✅ Products beside it that use the system: ${facts.products.map((p) => `${p.key} (${p.dir})`).join(', ')}: their code is read with the system's`));
  if (facts.crowded) console.log(C.dim(`  Products beside it were not looked for: the folder above this one holds ${facts.crowded} entries, not a folder of projects. Name any in ds-config.json → pluginDirs.`));
  if (facts.missing.length) console.log(C.yellow(`  ⚠️  products.json lists ${facts.missing.join(', ')}, not checked out beside this folder: clone ${facts.missing.length === 1 ? 'it' : 'them'} next to it and run setup again, so their code is checked too`));
  if (facts.scripts.length) console.log(C.green(`  ✅ The system's own script${facts.scripts.length === 1 ? '' : 's'}: ${facts.scripts.join(', ')}${facts.iconSources.length ? ` (its icons are defined in ${facts.iconSources.join(', ')})` : ''}`));
  if (facts.frames.length || facts.screens.length) console.log(C.green(`  ✅ From the screens already captured: ${facts.frames.length} frame${facts.frames.length === 1 ? '' : 's'} and ${facts.screens.length} screen${facts.screens.length === 1 ? '' : 's'} (${facts.snapshots.snapshotScreenComponents})`));
  const generated = {
    figmaFileKey:  figmaFileKey || '',
    ...(figmaSourceKey ? { figmaSourceKey } : {}),
    frames: facts.frames,
    ...(facts.screens.length ? { screens: facts.screens } : {}),
    figma: {
      ...figmaCfg,
      modes: detected.modes,
    },
    paths: { themeCSS, ...(hostedFrom.length ? { themeCSSFrom: hostedFrom } : {}), ...facts.snapshots, snapshotVars, snapshotStructure, pluginCSS, plugins, ...(facts.iconSources.length ? { sharedIconSources: facts.iconSources } : {}) },
    ...(facts.products.length ? { pluginDirs: Object.fromEntries(facts.products.map((p) => [p.key, p.dir])) } : {}),
    ...(facts.scripts.length ? { systemScripts: facts.scripts } : {}),
    visualRefs: newPath('refs'),
    // No webhook until one is set up (setup-webhook.mjs): a placeholder secret is a setting nobody asked for.
    knownUnusedVars: [],
    knownHardcodedExceptions: [],
    ...(buildMode ? { build: true } : {}),
  };

  // The hooks turned off in the ds-config.json this replaces (--reconfigure) stay off: "hooks": false is kept.
  let before = null; try { before = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* a first setup */ }
  if (before?.hooks === false) generated.hooks = false;
  writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(generated, null, 2) + '\n');
  console.log(C.green('✅ ds-config.json written'));
  if (buildMode) console.log(C.green(`✅ Build mode: ${INIT_BUILD ? 'this project' : `no stylesheet declares design tokens in ${ROOT}, so it`} starts from Figma. What Figma has and the code does not yet is listed as to build, never as a failure, and the tokens go in ${firstTheme}.`));
  if (!figmaFileKey) console.log(C.yellow('  ⚠️  No Figma file: the checks of the code alone run; the checks against Figma wait until its link is added. To add it later: rms-design-system-engine --init --figma-url=<link>'));
  // The other Figma files this project already names (agents' rules, contracts, the intent layer): said at setup, so
  // the file the checks read is settled before anyone builds on another (figma-files.mjs).
  try {
    const ff = await import('./figma-files.mjs'), il = await import('./intent-layer.mjs');
    let layer = null; try { layer = il.readIntentLayer(ROOT, generated); } catch { /* no layer yet */ }
    for (const l of ff.figmaFilesLines(ff.otherFigmaFiles(ff.figmaFilesNamed(ROOT, generated, { layer })))) console.log(C.yellow(`  ${l}`));
  } catch { /* never blocks setup */ }

  // ── Save FIGMA_TOKEN to .env ──────────────────────────────────────────────────
  // (The `!envContent.includes('FIGMA_TOKEN')` guard below already prevents a duplicate, so no
  // separate "already exists" flag is needed — an earlier `!existingToken` here referenced an
  // undeclared identifier and threw a ReferenceError mid-setup whenever FIGMA_TOKEN was set.)
  if (figmaToken) {
    const envContent = existsSync(join(ROOT, '.env')) ? readFileSync(join(ROOT, '.env'), 'utf8') : '';
    if (!envContent.includes('FIGMA_TOKEN')) {
      writeFileSync(join(ROOT, '.env'), envContent + (envContent.endsWith('\n') ? '' : '\n') + `FIGMA_TOKEN=${figmaToken}\n`);
      console.log(C.green('✅ FIGMA_TOKEN saved to .env'));
    }
  }

  // ── Scaffold design-system-engine-map.mjs and structure-contract.mjs ───────────────────────
  for (const [example, target] of [
    ['design-system-engine-map.example.mjs', newPath('map')],
    ['structure-contract.example.mjs',  'structure-contract.mjs'],
  ]) {
    const src  = join(SCRIPT_DIR, example);
    const dest = join(ROOT, target);
    if (!existsSync(dest) && existsSync(src)) {
      copyFileSync(src, dest);
      console.log(C.green(`✅ ${target} scaffolded from example - fill in your DS values`));
    }
  }

  // ── Update .gitignore ─────────────────────────────────────────────────────────
  const giPath    = join(ROOT, '.gitignore');
  const giContent = existsSync(giPath) ? readFileSync(giPath, 'utf8') : '';
  // Only gitignore secrets and auto-generated transients.
  // ds-config.json, design-system-engine-map.mjs, structure-contract.mjs contain no secrets -
  // commit them so CI can run parity without interactive setup.
  const toAdd     = ['.env', 'bound-tokens.json', 'component-state-tokens.json', 'component-state-bindings.json', newPath('checkResult'), `${OUT_DIR}/`]
    .filter(e => !giContent.split('\n').some(l => l.trim() === e));
  if (toAdd.length) {
    const block = '\n# rms-design-system-engine: secrets + auto-generated transients - do not commit\n' + toAdd.join('\n') + '\n';
    writeFileSync(giPath, giContent + (giContent.endsWith('\n') ? '' : '\n') + block);
    console.log(C.green('✅ .gitignore updated'));
  }

  // ── Next-steps checklist ──────────────────────────────────────────────────────
  console.log('\n' + C.bold('─── Next steps ─────────────────────────────────────────────'));
  console.log(`  1. Run ${C.bold('/rms-design-system-engine')} - it captures the Figma data for you`);
  console.log(`     (no token needed) and audits the code. Commit the *.snapshot.json files.`);
  console.log(`  2. ${C.bold(newPath('map'))} - fill in primitive scale (NEUTRAL_LIGHT/DARK)`);
  console.log(`       and any token→var exceptions (EXPLICIT, SKIP_TOKENS)`);
  console.log(`  3. ${C.bold('structure-contract.mjs')} - add component height/padding contracts`);
  console.log(`       (only needed for Gates [3] and [8])`);
  console.log(C.dim('  Advanced (optional): a FIGMA_TOKEN in .env auto-refreshes the data each run'));
  console.log(C.dim('  and enables the screenshot gate. Never required - parity runs without it.'));
  console.log('─'.repeat(WIDTH) + '\n');
  // The never-rules as hooks in this project, unless --no-hooks or "hooks": false in ds-config.json (as upgradeHooks).
  if (generated.hooks === false) console.log(C.dim('  No hooks: "hooks": false in ds-config.json. Take it out, then rms-design-system-engine --install-hooks adds them.'));
  else if (!process.argv.includes('--no-hooks')) {
    try {
      const { installHooks } = await import('./hooks-install.mjs');
      const r = installHooks(ROOT, { git: 'auto' });
      console.log(C.green(`✅ Hooks installed in ${slashed(relative(ROOT, r.file))}`) + C.dim(' (never edit a Figma snapshot by hand; ask before commit, push, applying the hand-back or editing ds-config.json; route each /rms-design-system-engine request). Off: --remove-hooks, or set up with --no-hooks.'));
      if (r.alone) console.log(C.dim('  No git hooks: you work alone in this repository (no remote, one author). They come in by themselves once it is shared, or now with --install-hooks.'));
    } catch (e) { console.log(C.yellow(`⚠️  Hooks not installed: ${e.message}`)); }
  }
  // Other agents set up here (Cursor, Copilot) have no hooks: their instruction file can carry the engine's rules.
  try {
    const { otherAgents } = await import('./agent-rules.mjs');
    const others = otherAgents(ROOT);
    if (others.length) console.log(C.dim(`  Agents with no hooks read their own instruction file (${others.join(', ')} here): rms-design-system-engine --agent-rules shows the engine's rules for it, written there once you say yes.`));
  } catch { /* an offer, never a step */ }
  // The written documentation for agents, when given: set and read now, as --intent-layer or --guidelines would.
  if (INIT_DOCS || docsAns) addDocumentation(INIT_DOCS || docsAns);
  // Page templates are the one part setup cannot find by itself: the frames a team builds its pages from sit anywhere in
  // the file. Named here, once, so a team that has them learns the Templates page exists and how to fill it.
  if (figmaFileKey) console.log(`📄 Page templates: if the Figma file has frames your pages are built from, paste a link to their page, section or frame: ${SKILL} --templates-from <link>. The control center's Templates page shows each one and whether the code places the same components.`);
  // Said once, at the end of a first setup, because it is the question a person has next: nothing rebuilds the style
  // guide by itself - no job on this computer, nothing on a schedule - and a round is asked for.
  console.log(`🔁 Nothing rebuilds the control center by itself: no job on this computer and nothing on a schedule. Ask for one and only what the change reached is built: ${SKILL} --auto`);
  // The request setup was reached from comes back first: routed now, as the person asked it.
  if (INIT_THEN) console.log(`NEXT: the person asked: "${INIT_THEN}". Setup is done; route that request now: rms-design-system-engine --route '${INIT_THEN.replace(/'/g, `'\\''`)}', and follow what it prints.\n`);
  else console.log(buildMode
    ? 'NEXT: rms-design-system-engine   (the first run: it refreshes the Figma data when it can, then lists what to build, tokens first)\n'
    : 'NEXT: rms-design-system-engine --first-result   (one component Figma and the code pair most fully, checked: its three main findings, each with what to do, and what to ask next; with no Figma data yet it says to run the first audit first)\n');

  return generated;
}

// The team's written documentation for agents, from one link: a GitLab wiki page or Markdown file, or a Notion page, is a
// guidelines page (--guidelines); any other GitLab project link, a GitHub repository or a folder of the project is the
// intent layer (--intent-layer). Each command records it in ds-config.json, reads it once and says, in plain words, what
// it read or the one thing to fix.
function addDocumentation(link) {
  const page = /notion\.(so|site)\//i.test(link) || /\/-\/(wikis|blob|raw)\//.test(link);
  console.log(C.dim(`\n  Documentation for agents: ${page ? 'a guidelines page' : 'the intent layer'} (${link})`));
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), page ? '--guidelines' : '--intent-layer', link], { stdio: 'inherit', cwd: ROOT, env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  return r.status ?? 1;
}

// ── Main ─────────────────────────────────────────────────────────────────────
(async () => {
  // ── Load or generate config ─────────────────────────────────────────────────
  // The installed skill's own post-merge hook first, so the pull below, and any merge pulled in by hand, builds again
  // each page this computer built that the new engine leaves behind (known-pages.mjs).
  try { (await import('./known-pages.mjs')).ensureEngineHook(dirname(SCRIPT_DIR)); } catch { /* the pages build on their next turn */ }
  // Codex reads the guide as a skill of its own copy (codex-skill.mjs): written again whenever the guide changed.
  try { (await import('./codex-skill.mjs')).syncCodexSkill(); } catch { /* Codex reads the one it has */ }
  // The installed skill keeps itself current (once a day, clean main only), then restarts on the new code.
  try {
    const { autoUpdate, updatedLine } = await import('./self-update.mjs');
    const up = autoUpdate(SCRIPT_DIR);
    if (up.testsLeftOut) console.log(TESTS_LEFT_OUT);
    if (up.updated) {
      console.log(updatedLine(up, describeHead() ?? ''));
      const r = spawnSync(process.execPath, [join(SCRIPT_DIR, 'audit.mjs'), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
      process.exit(r.status ?? 1);
    }
  } catch { /* an update must never stop an audit */ }

  let cfg = {};
  if (INIT_ONLY) {
    // A project already set up keeps its config: setup again replaces it only when asked to (--reconfigure).
    if (existsSync(join(ROOT, 'ds-config.json')) && !process.argv.includes('--reconfigure')) {
      // Another Figma link for a project already set up (a branch of the file, or another file): only the file key
      // changes, everything else in ds-config.json stays. The next refresh reads the new file.
      const key = INIT_FIGMA_URL ? figmaFileKeyOf(INIT_FIGMA_URL) : '';
      let had = null;
      try { had = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* unreadable: said below */ }
      if (key && had && had.figmaFileKey !== key) {
        const main = figmaMainKeyOf(INIT_FIGMA_URL);
        writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify({ ...had, figmaFileKey: key }, null, 2) + '\n');
        console.log(`✓ The Figma file is now ${key}${main ? `, a branch of ${main}: it stays as it is while the main file changes` : ''} (it was ${had.figmaFileKey || 'none'}). Nothing else in ds-config.json changed.`);
        console.log('NEXT: refresh the Figma data, so the snapshots are read from this file (the ones there now were read from the previous one), then run the audit.');
        process.exit(0);
      }
      // Only the documentation link to add, for a project already set up.
      if (INIT_DOCS) process.exit(addDocumentation(INIT_DOCS));
      console.log('This project is already set up (ds-config.json); nothing was written.');
      console.log('NEXT: run the audit (rms-design-system-engine), or answer a question with rms-design-system-engine --query <name>. To set it up again from scratch, replacing ds-config.json, add --reconfigure.');
      process.exit(0);
    }
    await bootstrapConfig();
    process.exit(0);
  }
  try {
    cfg = await settleConfig(JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')));
  } catch {
    if (process.env.CI) {
      console.error('❌ ds-config.json not found. In CI, commit ds-config.json to the repository (it contains no secrets - only paths and the public Figma file key).');
      process.exit(1);
    }
    cfg = await bootstrapConfig();
  }
  logUsage(ROOT, { kind: 'run', args: process.argv.slice(2).filter((a) => a.startsWith('--') || !a.includes('/')) });
  // Hooks installed before the router existed get it now: the update reaches every opted-in project.
  try {
    const { upgradeHooks } = await import('./hooks-install.mjs');
    if (upgradeHooks(ROOT, cfg)) console.log(C.dim('ℹ️  Hooks updated: each /rms-design-system-engine request is now routed by the engine (.claude/settings.local.json). Off: --remove-hooks.'));
  } catch { /* never blocks a run */ }

  // Set up without a Figma file (setup writes figmaFileKey "" then), and no Figma data captured: every gate compares
  // the code with Figma, so only the accessibility check of the code runs, and the run says the rest waits for the
  // Figma link. A config with no figmaFileKey at all keeps its Figma data elsewhere and is audited as it always was.
  const figmaData = [cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', cfg.paths?.compPropsSnapshot].filter(Boolean);
  if (!ONLY && cfg.figmaFileKey === '' && !cfg.figmaSourceKey && !figmaData.some((f) => existsSync(join(ROOT, f)))) {
    ONLY_LABELS = readGateLabels(join(SCRIPT_DIR, 'audit.mjs'));
    ONLY = parseOnly(['accessibility'], ONLY_LABELS);
    NO_FIGMA = true;
    console.log(C.yellow('ℹ️  No Figma file in ds-config.json (figmaFileKey): only the accessibility check of the code runs. The checks against Figma wait until its link is added.'));
  }
  // Every Figma file the project names for its system (figma-files.mjs): an agent told to build from one the checks
  // never read is said before anything is compared, with where each was named.
  if (!ONLY) try {
    const ff = await import('./figma-files.mjs'), il = await import('./intent-layer.mjs');
    let layer = null; try { layer = il.readIntentLayer(ROOT, cfg); } catch { /* no layer */ }
    for (const l of ff.figmaFilesLines(ff.otherFigmaFiles(ff.figmaFilesNamed(ROOT, cfg, { layer })))) console.log(C.yellow(l));
  } catch { /* never blocks a run */ }

  // Build mode: a component built into its own stylesheet is read from then on (build-list.mjs).
  try {
    const { recordComponentStylesheets } = await import('./build-list.mjs');
    const added = await recordComponentStylesheets(ROOT, cfg);
    if (added.length) console.log(C.dim(`ℹ️  Build mode: ${added.join(', ')} ${added.length === 1 ? 'holds' : 'hold'} a component's rules, so ds-config.json → paths.themeCSS now lists ${added.length === 1 ? 'it' : 'them'} and every gate reads ${added.length === 1 ? 'it' : 'them'}.`));
  } catch { /* never blocks a run */ }

  // THEMES: always an array - supports single string or array of paths
  const THEMES      = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
  const THEME_LABEL = THEMES.length === 1 ? THEMES[0] : `[${THEMES.map(p => p.split('/').pop()).join(', ')}]`;
  // The theme as every gate reads it (css-source.mjs): local @import followed, comments blanked, in cascade order.
  function readThemeCSS() {
    return loadCssSources(ROOT, THEMES).files.map(f => f.text).join('\n');
  }
  const SNAP_VARS        = cfg.paths?.snapshotVars       ?? 'src/figma-vars.snapshot.json';
  const SNAP_STRUCT      = cfg.paths?.snapshotStructure  ?? 'src/figma-structure.snapshot.json';
  const SNAP_COMP_PROPS  = cfg.paths?.compPropsSnapshot  ??
    SNAP_VARS.replace(/[^/\\]+$/, 'figma-component-props.snapshot.json');
  const SNAP_FRAME_GEOM  = cfg.paths?.snapshotFrameGeometry ?? null;
  const SNAP_SCREEN_COMPONENTS = cfg.paths?.snapshotScreenComponents ?? 'figma-screen-components.snapshot.json';
  const PLUGIN_CSS  = cfg.paths?.pluginCSS          ?? [];
  const PLUGINS     = cfg.paths?.plugins            ?? [];
  const KNOWN_UNUSED     = new Set(cfg.knownUnusedVars         ?? []);

// ── Full findings on disk ─────────────────────────────────────────────────────
// Every list here is capped so the terminal stays readable, but a capped list is a
// half-truth: "80 hit(s)" that prints 20 sends you off to write your own scanner to
// see the rest - which is exactly what happened. Write the complete list next to the
// summary and name the file, so nothing is ever only-partly reported.
const _overflowDir = join(ROOT, OUT_DIR);
const _overflowFiles = [];
function reportFull(label, items, shown) {
  if (items.length <= shown) return [];
  try {
    if (!existsSync(_overflowDir)) mkdirSync(_overflowDir, { recursive: true });
    const file = join(_overflowDir, `${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`);
    writeFileSync(file, items.join('\n') + '\n');
    _overflowFiles.push(file);
    return [C.dim(`     … ${items.length - shown} more - full list: ${slashed(relative(ROOT, file))}`)];
  } catch {
    return [C.dim(`     … ${items.length - shown} more (could not write the full list)`)];
  }
}

  const KNOWN_FS_EXCEPTS = cfg.knownHardcodedExceptions        ?? cfg.knownFontSizeExceptions ?? [];
  // Indices of exceptions that suppressed at least one real line this run. Everything
  // else is either stale (the code it excused is gone) or was never needed.
  const _exceptHits = new Set();
  // findIndex → record + report truthiness in one step, so every call site that
  // consults the exception list also contributes to the staleness audit.
  const markExceptHit = (i) => { if (i !== -1) { _exceptHits.add(i); return true; } return false; };

  // Directories and files to never scan for var() references or hardcoded values.
  const SCAN_EXCLUDE_DIRS = new Set([
    'node_modules', '.git', 'dist', 'build', '.nuxt', '.next', '.output',
    'coverage', '.cache', 'public', 'static',
    ...ENGINE_DIRS,   // the engine's own output and references, never the project's source
    ...storybookBuildDirs(cfg),   // a Storybook build: Storybook's own bundled code and styles, never the team's
    ...(cfg.scanExcludeDirs ?? []),
  ]);
  // Only scan files that can realistically contain CSS var() references.
  const SCAN_EXTENSIONS = new Set([
    '.css', '.scss', '.sass', '.less', '.styl',
    '.vue', '.svelte',
    '.html', '.htm',
    '.jsx', '.tsx', '.js', '.ts',
  ]);
  // Files whose content is auto-generated and should not be treated as source.
  const SCAN_EXCLUDE_FILENAMES = new Set([
    'figma-vars.snapshot.json', 'figma-structure.snapshot.json',
    'figma-component-props.snapshot.json',
    'bound-tokens.json', 'component-state-tokens.json', 'component-state-bindings.json', PROJECT.history.now, 'master-token-table.md',
    ...(cfg.scanExcludeFilenames ?? []),
  ]);

  // scanExcludeFilenames entries may use `*` wildcards (e.g. "preview-*.html"), so a
  // project can exclude a family of generated files without listing each one. Exact
  // names still match as before.
  const SCAN_EXCLUDE_GLOBS = [...SCAN_EXCLUDE_FILENAMES]
    .filter(n => n.includes('*'))
    .map(n => new RegExp('^' + n.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));

  // Generated surfaces are not source: the control center template and its output show every component
  // on purpose (their own layout classes and demo values are not the project's CSS).
  const SCAN_EXCLUDE_PATHS = new Set([(controlCenterOf(cfg) ?? cfg.showroom)?.template, (controlCenterOf(cfg) ?? cfg.showroom)?.out]
    .filter(Boolean).map(p => resolve(ROOT, p)));
  function collectSourceFiles(dir = ROOT, results = []) {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return results; }
    const made = madeIn(dir, entries);   // a control center or a Storybook kept in the project, wherever it is
    for (const e of entries) {
      if (SCAN_EXCLUDE_DIRS.has(e.name) || made.has(e.name)) continue;
      if (e.isDirectory()) {
        collectSourceFiles(join(dir, e.name), results);
      } else if (e.isFile()) {
        if (SCAN_EXCLUDE_FILENAMES.has(e.name) || SCAN_EXCLUDE_GLOBS.some(r => r.test(e.name))) continue;
        if (SCAN_EXCLUDE_PATHS.has(join(dir, e.name))) continue;
        const dot = e.name.lastIndexOf('.');
        if (dot !== -1 && SCAN_EXTENSIONS.has(e.name.slice(dot))) {
          results.push(join(dir, e.name));
        }
      }
    }
    return results;
  }

  // Lazily collected once and reused across gates.
  let _allSourceFiles = null;
  function allSourceFiles() {
    // The project and the sibling folders ds-config.json names (code-roots.mjs).
    if (!_allSourceFiles) { _allSourceFiles = []; for (const root of codeRoots(ROOT, cfg)) collectSourceFiles(root, _allSourceFiles); }
    return _allSourceFiles;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────
  // The lines of each file a pattern matches, as `grep -H -n -E` writes them (file:line:text), read by the engine
  // itself: no grep is needed, which Windows does not have, and a file with CRLF line endings reads as any other.
  // args: the grep options the callers pass (-n and -E, which this always does) and the pattern, last.
  function grepFiles(args, files) {
    const re = new RegExp(args.at(-1));
    let stdout = '';
    for (const f of files) {
      let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) stdout += `${f}:${i + 1}:${lines[i]}\n`;
    }
    return { stdout };
  }

  // Run one gate script. Never rejects and never hangs the audit:
  //   • the gate runs under this same Node (process.execPath), so a hook with a different PATH
  //     cannot pick an older Node or fail to find one;
  //   • a gate that cannot start, is killed (out of memory, a signal) or runs past its time limit
  //     (ds-config.json → gateTimeoutSec, default 180) is a FAIL with the reason, never a pass;
  //   • status null is kept for one meaning only: the script file does not exist.
  const GATE_TIMEOUT_MS = Math.max(10, Number(cfg.gateTimeoutSec) || 180) * 1000;
  function runScriptAsync(scriptPath, args = [], timeoutMs = GATE_TIMEOUT_MS) {
    return new Promise(res => {
      const abs = resolve(SCRIPT_DIR, scriptPath);
      if (!existsSync(abs)) return res({ status: null, stdout: '', stderr: '' });
      let stdout = '', stderr = '', done = false, timedOut = false;
      const began = Date.now();
      const finish = (status, why) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        timing.script(scriptPath, Date.now() - began);
        if (why) stdout += `\n❌ ${scriptPath} ${why} - not verified\n`;
        res({ status: why ? 1 : status, stdout, stderr, ...(why ? { stopped: why } : {}) });
      };
      let child;
      try { child = spawn(process.execPath, ['--import', pathToFileURL(join(SCRIPT_DIR, 'stdio-sync.mjs')).href, abs, ...args], { cwd: ROOT, env: process.env }); }
      catch (e) { return finish(1, `could not start (${e.message})`); }
      const timer = setTimeout(() => { timedOut = true; try { child.kill('SIGKILL'); } catch { /* already gone */ } }, timeoutMs);
      child.stdout.on('data', d => { stdout += d; });
      child.stderr.on('data', d => { stderr += d; });
      child.on('error', e => finish(1, `could not start (${e.message})`));
      child.on('close', (status, signal) => {
        if (timedOut) return finish(1, `timed out after ${timeoutMs / 1000}s (raise ds-config.json → gateTimeoutSec if it needs longer)`);
        if (status === null) return finish(1, `was stopped (${signal ?? 'killed'})`);
        finish(status);
      });
    });
  }

  // A snapshot can be fresh and still be useless: if a capture returns nothing, the
  // file is written with only its _updated stamp, every consuming gate silently
  // checks zero items, and the audit reports green. Age alone cannot see that -
  // count the real entries too. Metadata keys are _-prefixed by convention.
  function snapshotEntryCount(file, key = null) {
    try {
      const snap = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
      const scope = key ? (snap[key] ?? {}) : snap;
      return Object.keys(scope).filter((k) => !k.startsWith('_')).length;
    } catch { return null; }
  }

  function snapshotAge(file) {
    try {
      const snap = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
      if (!snap._updated) return null;
      return Math.floor((Date.now() - new Date(snap._updated).getTime()) / 3_600_000);
    } catch { return null; }
  }

  // ── Gate parsers (subprocess-based gates) ────────────────────────────────────
  function parseGate2(r) {
    if (r.status === null) return { pass: false, lines: [C.red('parity-check.mjs not found')] };
    const out  = r.stdout + r.stderr;
    const pass = r.status === 0;
    const summary    = out.split('\n').filter(l => /✅|❌|⚠️/.test(l) && l.trim()).map(l => l.trim());
    const shown      = new Set(summary);
    const failDetails = pass ? [] : out.split('\n')
      .filter(l => (l.trim().startsWith('❌') || l.trim().startsWith('Fix:')) && !shown.has(l.trim()))
      .map(l => '  ' + l.trim()).slice(0, 30);
    return { pass, lines: [...summary, ...failDetails] };
  }

  function parseGate3(r) {
    if (r.status === null) return { pass: true, lines: ['⏭ structure-check.mjs not found - skipped'] };
    const out  = r.stdout + r.stderr;
    if (r.status === 2) {
      // Cannot verify: no compiled component CSS to check against (paths.pluginCSS empty, or pointed
      // at SCSS/Vue source). Not a parity divergence - a setup gap. Surface the checker's remediation
      // verbatim so the fix is on screen, and block (pass:false) rather than a bare/opaque fail.
      const guidance = out.split('\n')
        .filter(l => /🚧|❌|·|Why:|Fix|Note:|Do NOT|^\s+\d\./.test(l))
        .map(l => l.replace(/\s+$/, ''));
      return { pass: false, lines: [C.yellow('🚧 STRUCTURE cannot verify - no compiled component CSS.'), ...guidance] };
    }
    const pass = r.status === 0;
    // A measured, variant or visual item about a component outside a scoped run is left out, like any other gate's.
    const perComponent = (l) => /⚠️ {2}.*: Figma .*, (rendered|the code writes) |⚠️ {2}.* has no counterpart in code|🖼 {2}(⚠️|✓) /.test(l);
    const summary    = out.split('\n').filter(l => /✅|❌|⏭ {2}measured in the browser: not run|⚠️ {2}MEASURED|⚠️ {2}VARIANTS|⚠️ {2}NO-SHRINK|⚠️ {2}.*: Figma .*, (rendered|the code writes) |⚠️ {2}.* has no counterpart in code|🔗 .* in Figma: |↳ |📋 census: |least checked: |🖼 {2}/.test(l) && l.trim())
      .filter(l => !_scopeForms.length || !perComponent(l) || _lineInScope(l)).map(l => l.trim());
    // A ❌ line the summary already shows is not said again under it.
    const inSummary = new Set(summary);
    const failDetails = pass ? [] : out.split('\n')
      .filter(l => l.trim().startsWith('❌') && !l.includes('FAIL  0') && !inSummary.has(l.trim()))
      .map(l => '  ' + l.trim()).slice(0, 20);
    return { pass, lines: [...summary, ...failDetails] };
  }

  function parseGate4(r) {
    if (r.status === null) return { pass: true, lines: ['⏭ bound-check.mjs not found - skipped'] };
    const out = r.stdout + r.stderr;
    if (r.status === 2) {
      // bound-tokens.json is missing. Frames are optional - when the audited URL is a
      // COMPONENT_SET definition (not a screen with instances), ds-config.json frames[]
      // is legitimately empty and there is nothing to walk. Degrade to SKIP rather than
      // hard-fail: the user opted out of frame-usage coverage, not misconfigured it.
      if (!cfg.frames?.length) {
        return {
          pass: true,
          lines: [
            C.yellow('⏭ SKIPPED - no frames[] configured in ds-config.json.'),
            C.dim('   Bound-token coverage checks tokens bound in usage frames (screens with instances).'),
            C.dim('   Add ds-config.json frames[] to enable it; auditing a COMPONENT_SET definition needs none.'),
          ],
        };
      }
      // Frames ARE configured but the file was never generated - that is a real error.
      return {
        pass: false,
        lines: [
          C.red('❌ HARD FAIL - bound-tokens.json missing (frames[] are configured).'),
          C.red('   Generate it with the Phase 1 Plugin API bound walk (works on any plan) and commit it.'),
        ],
      };
    }
    // Coverage always runs fully against bound-tokens.json - the file is produced by the Phase 1
    // Plugin API walk (any plan) and committed. Staleness of the file itself is Gate [1]'s job.
    const pass       = r.status === 0;
    const summary    = out.split('\n').filter(l => /COVERED|UNCOVERED/.test(l) && l.trim()).map(l => l.trim());
    const failDetails = pass ? [] : out.split('\n').filter(l => l.trim().startsWith('❌')).map(l => '  ' + l.trim()).slice(0, 20);
    const boundAge   = snapshotAge('bound-tokens.json');
    const provenance = boundAge === null
      ? C.dim('coverage source: bound-tokens.json (no _updated stamp - age tracked by Gate [1] once refreshed)')
      : C.dim(`coverage source: bound-tokens.json (updated ${boundAge}h ago via the Phase 1 Plugin API capture)`);
    return { pass, lines: [provenance, ...summary, ...failDetails] };
  }

  function parseGate8(r) {
    if (r.status === null) return { pass: true, lines: ['⏭ subcomponent-isolation-check.mjs not found - skipped'] };
    const out  = r.stdout + r.stderr;
    const pass = r.status === 0;
    const summary    = out.split('\n')
      .filter(l => /✅ DOCUMENTED|✅ No new|❌ UNDOCUMENTED/.test(l) && l.trim())
      .map(l => l.trim());
    const failDetails = pass ? [] : out.split('\n')
      .filter(l => l.trim().startsWith('❌') && !l.includes('UNDOCUMENTED'))
      .map(l => '  ' + l.trim()).slice(0, 20);
    return { pass, lines: [...summary, ...failDetails] };
  }

  function parseGate9(r) {
    if (r.status === null) return { pass: true, lines: ['⏭ visual-regression-check.mjs not found - skipped'] };
    const out = r.stdout + r.stderr;
    if (r.status === 0 && out.includes('No frames')) {
      const msg = out.split('\n').find(l => l.trim()) ?? 'Skipped';
      return { pass: true, lines: [`⏭ ${msg.trim()}`] };
    }
    // A status-0 run that compared NO frame (FIGMA_TOKEN absent, token lacks scope, images-API or
    // network error) prints only a "⏭ … skipped" line that the summary filter below drops, leaving
    // a silent green that asserted nothing - the exact "silence is never a pass" hole. Surface it as
    // an explicit SKIP instead, so a green here always means at least one frame was actually checked.
    const compared = /✅|❌|📸/.test(out);
    if (r.status === 0 && !compared) {
      const msg = (out.split('\n').find(l => l.trim() && /skip/i.test(l))
        ?? out.split('\n').find(l => l.trim())
        ?? 'visual check did not run (no frame was compared)').replace(/^[⏭\s]+/, '').trim();
      return { pass: true, planLimited: true, lines: [`⏭ ${msg}`] };
    }
    const pass     = r.status === 0;
    const summary  = out.split('\n').filter(l => /✅|❌|📸|ℹ️/.test(l) && l.trim()).map(l => l.trim()).slice(0, 8);
    // The script prints its accept hint as `Accept: mv "…"`, so the old `startsWith('mv ')` never
    // matched - key off the `.new.png` path and the `Accept:` prefix instead.
    const fixLines = pass ? [] : out.split('\n')
      .filter(l => l.includes('.new.png') || l.trim().startsWith('Accept:'))
      .map(l => '  ' + l.trim()).slice(0, 6);
    return { pass, lines: [...summary, ...fixLines] };
  }

  function combineGates(...results) {
    const allPass = results.every(r => r.pass || r.planLimited);
    // A part that could not run is shown in the lines; it makes the whole gate ⏭ only when no part ran.
    const anyPlanLimited = results.some(r => r.planLimited && !r.notRun) || results.every(r => r.notRun);
    return {
      pass: results.every(r => r.pass),
      planLimited: allPass && anyPlanLimited,
      notRun: allPass && results.every(r => r.notRun || r.planLimited) && results.some(r => r.notRun) ? results.filter(r => r.notRun).map(r => r.notRun).join('; ') : undefined,
      lines: results.flatMap(r => r.lines),
    };
  }

  // Generic parser for subprocess gates: pass/fail from exit code, summary from keyword lines
  // (audit-parse.mjs: skip lines always shown, no silent green, each line once)
  function parseGeneric(r, summaryRe) {
    return parseGateOutput(r, summaryRe);
  }

  // ── Inline gate computations (no subprocess) ─────────────────────────────────
  // An age in hours, said as people say it: 5 hours, 3 days, 277 days.
  const ageWords = (h) => (h < 48 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.floor(h / 24)} days`);   // as the summary counts them
  function computeGate1() {
    const vars      = snapshotAge(SNAP_VARS);
    const struct    = snapshotAge(SNAP_STRUCT);
    const compProps = snapshotAge(SNAP_COMP_PROPS);
    const lines  = [];
    let warn     = false;
    let versionMismatch = false;   // set when the DS file version differs from a snapshot's stamp

    // An invalid credential must never be excused as a plan limitation - that reads as
    // "nothing to do here" while every REST-backed refresh silently stops running.
    if (_figmaAuthFailed) {
      lines.push(C.red(`❌ FIGMA_TOKEN rejected by Figma (${_figmaAuthFailed === 'expired' ? 'expired' : 'wrong or revoked'})`));
      // Which one was sent, and any other one found: a good token in .env is never sent while an old one is exported.
      for (const l of rejectedTokenLines(figmaTokenSources(ROOT))) lines.push(C.red(`   ${l}`));
      lines.push(C.red('   Every REST-backed snapshot refresh and Gate [14] icon freshness is'));
      lines.push(C.red('   skipped until it is reissued - stale data below is a consequence, not'));
      lines.push(C.red('   a plan limitation. Reissue at figma.com → Settings → Personal access'));
      lines.push(C.red('   tokens (needs file_content:read) and update .env / CI secrets.'));
      warn = true;
    }

    // ── Has the DS file changed since the snapshot was captured? (ADVISORY) ──────
    // Figma versions the WHOLE file: any edit anywhere - an unrelated component, a
    // comment, a moved frame - bumps the `version` id. So a file-version mismatch does
    // NOT mean the audited component changed, and it must not hard-fail the audit (that
    // was a false positive on any shared DS file). It is surfaced as an advisory: re-run
    // Phase 1 if the change touched what you are auditing. REAL drift is still a hard
    // fail below - the component inventory (added/removed components) and the value,
    // structure and icon gates, which compare the snapshot against the code directly.
    if (_figmaFileVersion) {
      let snapVersion = null;
      try { snapVersion = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8'))._figmaVersion ?? null; } catch { /* handled below */ }
      if (!snapVersion) {
        lines.push(C.yellow('⚠️  vars snapshot has no _figmaVersion stamp - cannot tell whether the DS'));
        lines.push(C.yellow('    changed since it was captured. Re-run Phase 1 to record one.'));
      } else if (String(snapVersion) !== String(_figmaFileVersion)) {
        lines.push(C.yellow('⚠️  The Figma file changed since this snapshot was captured (advisory)'));
        lines.push(C.yellow(`   snapshot version ${snapVersion} → file is now ${_figmaFileVersion}`));
        if (_figmaFileModified) lines.push(C.yellow(`   last modified ${_figmaFileModified}`));
        lines.push(C.yellow('   Figma versions the whole file, so this is often an unrelated edit elsewhere.'));
        lines.push(C.yellow('   Re-run /rms-design-system-engine (Phase 1) if the change touched audited components.'));
        lines.push(C.yellow('   Real drift is still caught below by the component inventory and the value gates.'));
        versionMismatch = true;
        // Advisory only by default - escalated to a hard fail below when versionLockStrict is set.
      } else {
        lines.push('DS file unchanged since capture ✓ (version matches)');
      }

      // Structure snapshot captured at a different file version - same reasoning: advisory,
      // not a hard fail. A genuine padding/gap/height rebind still surfaces in the structure
      // gate itself (which compares captured geometry to the CSS), not here.
      let structVersion = null;
      try { structVersion = JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8'))._figmaVersion ?? null; } catch { /* struct snapshot missing - flagged below */ }
      if (structVersion == null) {
        lines.push(C.yellow('⚠️  structure snapshot has no _figmaVersion stamp - a padding/gap/height'));
        lines.push(C.yellow('    rebind cannot be detected. Re-run Phase 1 Step 1c to record one.'));
      } else if (String(structVersion) !== String(_figmaFileVersion)) {
        lines.push(C.yellow('⚠️  Structure snapshot captured at an older file version (advisory)'));
        lines.push(C.yellow(`   structure version ${structVersion} → file is now ${_figmaFileVersion}`));
        lines.push(C.yellow('   Re-run Phase 1 Step 1c if a padding/gap/height rebind was part of the change.'));
        versionMismatch = true;
        // Advisory only by default - escalated to a hard fail below when versionLockStrict is set.
      }
    }

    // ── Component inventory: has the DS gained or lost a whole component? ─────────
    // A version bump says "something changed" but not what - and a new component whose
    // tokens the code hasn't seen is the change most likely to slip through, because a
    // token-value diff can't see a component the snapshot never listed. Diff the LIVE set
    // of DS component names against the structure snapshot's keys so an added/removed
    // component always surfaces by name. Genuinely-unused DS components go in
    // knownUnimplementedComponents (the same exemption Gate [18] uses).
    if (_liveComponentNames) {
      let snapComps = [];
      try { snapComps = Object.keys(JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8')).components ?? {}); } catch { /* struct snapshot missing - flagged elsewhere */ }
      const known = new Set(cfg.knownUnimplementedComponents ?? []);
      const snapSet = new Set(snapComps);
      let added   = [...(_liveComponentNames)].filter(n => !snapSet.has(n) && !known.has(n)).sort();
      let removed = snapComps.filter(n => !_liveComponentNames.has(n) && !known.has(n)).sort();
      // Scoped run: only inventory changes for the in-scope components matter here - the
      // rest is another component's concern. Collapse the out-of-scope ones to one line.
      if (_scopeForms?.length) {
        const inScope = (n) => { const nn = _norm(n); return _scopeForms.some(f => nn === f.nameNorm || nn.includes(f.nameNorm) || f.nameNorm.includes(nn)); };
        const out = added.filter(n => !inScope(n)).length + removed.filter(n => !inScope(n)).length;
        added = added.filter(inScope); removed = removed.filter(inScope);
        if (out) lines.push(C.dim(`component inventory: ${out} change(s) outside ${_scopeNames.join(', ')} - not audited in this scoped run`));
      }
      if (added.length) {
        lines.push(C.red(`❌ ${added.length} DS component(s) not in the structure snapshot: ${added.join(', ')}`));
        lines.push(C.red('   A new/unmodelled component is unaudited. Run Phase 1 Step 1c to capture it,'));
        lines.push(C.red('   or list a genuinely-unused one in ds-config.json → knownUnimplementedComponents.'));
        warn = true;
      }
      if (removed.length) {
        lines.push(C.red(`❌ ${removed.length} snapshot component(s) no longer in the DS: ${removed.join(', ')}`));
        lines.push(C.red('   Remove them from the snapshot/contract (or restore in Figma).'));
        warn = true;
      }
      if (!added.length && !removed.length) lines.push(`DS component inventory matches the snapshot ✓ (${_liveComponentNames.size} components)`);
    } else if (_figmaFileVersion) {
      lines.push(C.dim('component inventory not checked (component list not fetched)'));
    }

    const warnBeforeAge = warn;   // what fails before the snapshots' age (the component inventory) fails with or without a Figma link
    // Snapshots refreshed by the Phase 1 Plugin API capture (works on ANY plan). Staleness is an
    // advisory here; a hard fail comes only from the maxSnapshotAgeDays ceiling below. Parity never
    // so there is no plan-specific special case - the refresh path is the same everywhere.
    // age === null has THREE causes: the file is missing, it is unreadable/corrupt, or it is present
    // but carries no _updated stamp. Say which, so a snapshot that IS on disk isn't mislabeled
    // "missing" (which sends the developer hunting for a file that is right there).
    const nullReason = (file) => existsSync(join(ROOT, file))
      ? 'has no _updated stamp or is unreadable - re-run'
      : 'missing - run';
    if (vars === null) {
      lines.push(C.red(`${SNAP_VARS} ${nullReason(SNAP_VARS)} /rms-design-system-engine Phase 1`)); warn = true;
    } else if (vars > 24) {
      lines.push(C.yellow(`⚠️  ${SNAP_VARS} is ${ageWords(vars)} old - refresh with the Phase 1 Plugin API capture`));
    } else {
      lines.push(`${SNAP_VARS} ✓ (updated today)`);
    }

    if (struct === null) {
      lines.push(C.red(`${SNAP_STRUCT} ${nullReason(SNAP_STRUCT)} /rms-design-system-engine Phase 1`)); warn = true;
    } else if (struct > 24) {
      lines.push(C.yellow(`⚠️  ${SNAP_STRUCT} is ${ageWords(struct)} old - refresh with the Phase 1 Step 1c Plugin API capture`));
    } else {
      lines.push(`${SNAP_STRUCT} ✓ (updated today)`);
    }

    // Empty-but-fresh guard: a snapshot with no entries makes its consuming gate a
    // silent no-op, which is worse than a stale one - stale data still gets checked.
    for (const [file, key, consumer] of [
      [SNAP_VARS, 'color', 'Gate [3] token parity'],
      [SNAP_STRUCT, 'components', 'Gate [10] component structure'],
      [SNAP_COMP_PROPS, null, 'Gate [10g] annotations + component properties'],
      ['bound-tokens.json', null, 'Gate [4] bound-token coverage'],
      ['component-state-tokens.json', null, 'Gate [11] state coverage'],
    ]) {
      if (!existsSync(join(ROOT, file))) continue;
      const n = snapshotEntryCount(file, key);
      if (n === 0) {
        lines.push(C.red(`${file} has 0 entries - ${consumer} is checking nothing. Re-run the Phase 1 capture that writes it.`));
        warn = true;
      }
    }

    // Walk snapshots consumed by Gates [4] (bound-check) and [11]/[6] (state-check,
    // exemption-check). Refreshed via REST when available, or via the Phase 1 Plugin API
    // walks otherwise - either path stamps _updated. Staleness is flagged HERE so the
    // consuming gates can always run at full strength against the committed data.
    for (const [file, phase] of [['bound-tokens.json', 'bound walk'], ['component-state-tokens.json', 'COMPONENT_SET state walk']]) {
      if (!existsSync(join(ROOT, file))) continue; // absence hard-fails in the consuming gate (exit 2)
      const age = snapshotAge(file);
      if (age === null) {
        lines.push(C.yellow(`⚠️  ${file} has no _updated stamp - re-run the Phase 1 ${phase} (Plugin API) to start tracking freshness`));
      } else if (age > 24) {
        lines.push(C.yellow(`⚠️  ${file} is ${ageWords(age)} old - refresh with the Phase 1 ${phase} (Plugin API)`));
      } else {
        lines.push(`${file} ✓ (updated today)`);
      }
    }

    // Component-props snapshot drives Gate [3g] (component property parity).
    // Refreshed via REST on every run when FIGMA_TOKEN is set. Warn if stale.
    if (compProps === null) {
      lines.push(C.yellow(`⚠️  ${SNAP_COMP_PROPS} missing - Gate [3g] (component property parity) will be skipped`));
      warn = true;
    } else if (compProps > 24) {
      lines.push(C.yellow(`⚠️  ${SNAP_COMP_PROPS} is ${ageWords(compProps)} old - Gate [3g] may miss new/renamed component properties`));
      warn = true;
    } else {
      lines.push(`${SNAP_COMP_PROPS} ✓ (updated today)`);
    }

    // Frame-geometry snapshot drives Gate [16] frameGeom sourcing. Refreshed via REST
    // /nodes (any plan) from the frames ds-config.json lists. Warn if stale so container-spacing
    // checks never run against outdated frame boxes. With no frames listed nothing writes it,
    // so its absence is no failure (else this gate could never pass).
    if (SNAP_FRAME_GEOM && ((cfg.frames ?? []).length || existsSync(join(ROOT, SNAP_FRAME_GEOM)))) {
      const fg = snapshotAge(SNAP_FRAME_GEOM);
      if (fg === null) {
        lines.push(C.yellow(`⚠️  ${SNAP_FRAME_GEOM} missing or unstamped - Gate [16] frameGeom checks will skip`));
        warn = true;
      } else if (fg > 24) {
        lines.push(C.yellow(`⚠️  ${SNAP_FRAME_GEOM} is ${ageWords(fg)} old - frameGeom checks may run against a stale frame`));
        warn = true;
      } else {
        lines.push(`${SNAP_FRAME_GEOM} ✓ (updated today)`);
      }
    }

    // The components each product screen uses (Gate [10]): tracked when captured.
    if (existsSync(join(ROOT, SNAP_SCREEN_COMPONENTS))) {
      const sc = snapshotAge(SNAP_SCREEN_COMPONENTS);
      if (sc !== null && sc > 24) { lines.push(C.yellow(`⚠️  ${SNAP_SCREEN_COMPONENTS} is ${ageWords(sc)} old - the screens may use components it does not list`)); warn = true; }
      else if (sc !== null) lines.push(`${SNAP_SCREEN_COMPONENTS} ✓ (updated today)`);
    }

    // ── Opt-in escalations (default off → byte-identical for projects that don't set them) ──
    // Staleness above is a non-failing advisory (the Phase 1 Plugin API capture refreshes on ANY
    // plan), which is right day-to-day but lets a snapshot drift indefinitely. `maxSnapshotAgeDays`
    // is a hard ceiling: past it the audit fails - "we literally never refreshed" is a real problem.
    const maxDays = Number(cfg.maxSnapshotAgeDays);
    if (Number.isFinite(maxDays) && maxDays > 0) {
      const ceilingH = maxDays * 24;
      const ages = [SNAP_VARS, SNAP_STRUCT, SNAP_COMP_PROPS, SNAP_FRAME_GEOM, 'bound-tokens.json', 'component-state-tokens.json']
        .filter(Boolean).map(f => (existsSync(join(ROOT, f)) ? snapshotAge(f) : null)).filter(a => a != null);
      const worst = ages.length ? Math.max(...ages) : null;
      if (worst != null && worst > ceilingH) {
        lines.push(C.red(`❌ a snapshot is ~${Math.floor(worst / 24)}d old, past the ${maxDays}d ceiling (ds-config → maxSnapshotAgeDays)`));
        lines.push(C.red('   The Plugin API capture works on any plan - run Phase 1 and commit the refreshed snapshots.'));
        warn = true;
      }
    }
    // versionLockStrict promotes the whole-file version-mismatch advisory to a hard fail. Off by
    // default because a version bump is usually an unrelated edit elsewhere in the file; turn it on
    // for a DS file disciplined enough that any bump warrants a Phase 1 re-run.
    if (cfg.versionLockStrict && versionMismatch) {
      lines.push(C.red('❌ versionLockStrict: DS file version differs from the snapshot - re-run Phase 1 to reconcile'));
      warn = true;
    }
    // Set up with no Figma link: nothing can refresh the snapshots, so their age is said, never a failure with no way
    // out; the checks against Figma compare the code with them as they are.
    if (cfg.figmaFileKey === '' && warn && !warnBeforeAge) {
      lines.push(C.yellow('⚠️  No Figma link (figmaFileKey in ds-config.json): nothing can refresh these snapshots, so their age is not a failure. The checks against Figma compare the code with them as they are; add the link to refresh them.'));
      warn = false;
    }

    return { pass: !warn, planLimited: false, lines };
  }

  function computeGate5() {
    const existing = THEMES.filter(p => existsSync(join(ROOT, p)));
    if (!existing.length) {
      // Build mode (a project that starts from Figma): no token CSS yet is the first thing to build, not a failure.
      if (cfg.build === true) return { pass: true, lines: [C.dim(`🧱 ${THEME_LABEL} not built yet: Gate [3] lists the tokens to write into it`)] };
      return { pass: false, lines: [C.red(`token CSS not found at ${THEME_LABEL}`)] };
    }
    const themeText = readThemeCSS();
    const declared  = [...new Set(
      [...themeText.matchAll(DECL_RE())].map(m => m[1])
    )];
    const allSrc = allSourceFiles().map(f => {
      try { return readFileSync(f, 'utf8'); } catch { return ''; }
    }).join('\n');
    // A var is used if it appears in a var() reference, whether bare `var(--x)`, with
    // surrounding whitespace `var( --x )`, or with a fallback `var(--x, …)`. A plain
    // substring check for `var(--x)` misses the whitespace and fallback forms and would
    // report a used token as unused.
    // A utility class's shorthand for it (Tailwind v4's p-(--x), bg-(color:--x)) is a use too.
    const usedInVar = (v) => new RegExp(`(?:var\\(\\s*|-\\((?:[a-z-]+:)?)${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[,)]`).test(allSrc);
    // In a Tailwind project a theme variable is used through its utility too (bg-action-primary, rounded-control).
    const tw = cfg.tailwind !== false && usesTailwind(themeText, ROOT);
    const unused = declared.filter(v => !KNOWN_UNUSED.has(v) && !usedInVar(v) && !(tw && usedByUtility(v, allSrc)));

    // Undeclared vars: every fallback-less var(--x) used anywhere must be declared somewhere -
    // theme.css, a plugin <style> block, or JS setProperty. A var() referencing a renamed or
    // deleted variable silently resolves to nothing (e.g. a rename in theme.css orphans plugin
    // usages with no visual error). Usages WITH a fallback are self-documenting and skipped.
    const declaredAll = new Set([
      ...[...allSrc.matchAll(DECL_RE())].map(m => m[1]),
      ...[...allSrc.matchAll(new RegExp(String.raw`setProperty\(\s*['"](${VAR_NAME})['"]`, 'g'))].map(m => m[1]),
    ]);
    // A test names variables no stylesheet has, on purpose: it is no usage to answer for.
    const ownSrc = allSourceFiles().filter((f) => !isTestFile(f, { root: ROOT })).map((f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } }).join('\n');
    const usedNoFallback = [...new Set(
      [...ownSrc.matchAll(new RegExp(String.raw`var\(\s*(${VAR_NAME})\s*\)`, 'g'))].map(m => m[1])
    )];
    const undeclared = usedNoFallback.filter(v => !declaredAll.has(v));

    // ── Dead CSS classes ──────────────────────────────────────────────────────
    // Unused VARIABLES were checked; unused RULES were not. A whole class can be a
    // stale copy of a DS component - styled, maintained, resized during refactors -
    // while nothing on screen has ever carried it. Found exactly that in a real
    // project only because someone asked "where does this render?".
    //
    // Method: a class is "used" if its name appears anywhere OUTSIDE a stylesheet.
    // Stripping the CSS from every file leaves markup, JS strings and template
    // literals - which is where a class legitimately gets applied. A definition that
    // never shows up there is styling nothing.
    //
    // Advisory by default: class names are routinely composed at runtime
    // ('tier-' + level), and a heuristic that blocks a build on a guess gets muted.
    // Set ds-config.json → deadCssStrict:true to enforce.
    const deadCssExempt = new Set(cfg.knownDeadCssExceptions ?? []);
    const defined = new Map();  // class -> first file it is defined in
    const usageParts = [];

    // USAGE is searched far more widely than the hardcoded-value scan. scanExcludeDirs
    // legitimately skips demo pages and drafts - full of literals nobody wants flagged -
    // but a class those pages apply is emphatically not dead. The contract file counts
    // too: a rendered assertion targeting a selector means deleting the rule breaks the
    // audit. Narrowing usage to the scan set produces confident false positives; on the
    // project this was built for it wrongly condemned classes used by a control center.
    const usageOnlyFiles = [];
    const ENGINE_FILES = new Set(['history', 'checkResult', 'baseline', 'agreed', 'kept'].map((k) => PROJECT[k].now));
    (function walkAll(dir) {
      let entries;
      try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        // The engine's own output (its folders and the records it writes) is never usage: a finding that names a class
        // would make that class "used" on the next run.
        if (/^(node_modules|\.git|dist|build|coverage)$/.test(e.name) || ENGINE_DIRS.includes(e.name) || ENGINE_FILES.has(e.name)) continue;
        const full = join(dir, e.name);
        if (e.isDirectory()) walkAll(full);
        else if (/\.(html|js|mjs|cjs|jsx|ts|tsx|vue|svelte|json|md)$/.test(e.name)) usageOnlyFiles.push(full);
      }
    })(ROOT);
    for (const root of codeRoots(ROOT, cfg).slice(1)) (function walkAll(dir) {
      let entries;
      try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (/^(node_modules|\.git|dist|build|coverage)$/.test(e.name) || e.name.startsWith('.')) continue;
        const full = join(dir, e.name);
        if (e.isDirectory()) walkAll(full);
        else if (/\.(html|js|mjs|cjs|jsx|ts|tsx|vue|svelte|json|md)$/.test(e.name)) usageOnlyFiles.push(full);
      }
    })(root);

    for (const f of allSourceFiles()) {
      let text;
      try { text = readFileSync(f, 'utf8'); } catch { continue; }
      const rel = slashed(relative(ROOT, f));
      // The stylesheet portion: a .css file entirely, or each <style> block in HTML.
      const cssChunks = /\.(css|scss)$/.test(f)
        ? [text]
        : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);
      const chunkStarts = /\.(css|scss)$/.test(f)
        ? [0]
        : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m.index + m[0].indexOf(m[1]));
      cssChunks.forEach((chunk, ci) => {
        // Blank comments first (same length, so line numbers hold): a class named in prose
        // ("replaces the former .infoBadge") is documentation, not a rule, and counting it as a
        // definition reports it dead forever. Only real selectors should register as defined.
        const noComments = chunk.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
        // Selector position only: a class token that precedes a combinator, comma or
        // the opening brace of a rule. Avoids matching '.foo' inside a value or URL.
        for (const m of noComments.matchAll(/(^|[\s,>+~(])\.(-?[_a-zA-Z][\w-]*)(?=[\s,>+~){:.[]|$)/gm)) {
          if (!defined.has(m[2])) defined.set(m[2], `${rel}:${text.slice(0, chunkStarts[ci] + m.index + m[1].length).split('\n').length}`);
        }
      });
      // Everything that is not a stylesheet is potential usage.
      let rest = text;
      for (const chunk of cssChunks) rest = rest.replace(chunk, ' ');
      usageParts.push(rest);
    }
    // Second pass over the wider set, for files the scan set excludes.
    const alreadyScanned = new Set(allSourceFiles());
    for (const f of usageOnlyFiles) {
      if (alreadyScanned.has(f)) continue;
      let text;
      try { text = readFileSync(f, 'utf8'); } catch { continue; }
      const cssChunks = /\.(css|scss)$/.test(f)
        ? [text]
        : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);
      let rest = text;
      for (const chunk of cssChunks) rest = rest.replace(chunk, ' ');
      usageParts.push(rest);
    }
    const usageCorpus = usageParts.join('\n');
    // Class names composed at runtime legitimise the whole family. The prefix is
    // rarely a standalone literal - it is the tail of a longer string, as in
    //   '<div class="menuList result-item t-' + iss.type + '">'
    // so take the trailing name-ish fragment of any string spliced with + or ${…}.
    const dynamicPrefixes = extractDynamicClassPrefixes(usageCorpus);
    const deadClasses = [...defined.entries()]
      .filter(([c]) => !deadCssExempt.has(c))
      .filter(([c]) => !new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(usageCorpus))
      .filter(([c]) => !dynamicPrefixes.some(p => c.startsWith(p)))
      .map(([c, f]) => `.${c}  (${f})`);

    const deadStrict = cfg.deadCssStrict === true;
    // Build mode: tokens are declared before the components that use them are built, so an unused one is expected.
    const unusedBlocks = unused.length > 0 && cfg.build !== true;
    const pass   = !unusedBlocks && undeclared.length === 0 && (!deadStrict || deadClasses.length === 0);
    const scanned = allSourceFiles().length;
    const lines = [];
    lines.push(unused.length === 0
      ? `✅ 0 unused vars  (scanned ${scanned} files; ${KNOWN_UNUSED.size} known-unused exempted)`
      : unusedBlocks ? `❌ ${unused.length} unused (scanned ${scanned} files): ${unused.join(', ')}`
      : `🧱 ${unused.length} token(s) not used yet (build mode: used once the components are built)`);
    lines.push(undeclared.length === 0
      ? `✅ 0 undeclared vars  (every fallback-less var() resolves to a declaration)`
      : `❌ ${undeclared.length} undeclared var() usage(s) - renamed/deleted vars still referenced: ${undeclared.join(', ')}`);
    if (deadClasses.length === 0) {
      lines.push('✅ 0 dead CSS classes  (every rule matches something in the markup)');
    } else {
      lines.push((deadStrict ? C.red : C.yellow)(
        `${deadStrict ? '❌' : '⚠️ '} ${deadClasses.length} CSS class(es) defined but never applied:`));
      for (const d of deadClasses.slice(0, 15)) lines.push(C.dim(`     ${d}`));
      lines.push(...reportFull('dead-css-classes', deadClasses, 15));
      lines.push(C.dim('     Delete them, or add to ds-config.json → knownDeadCssExceptions.'));
    }
    return { pass, lines };
  }

  function computeGate6() {
    // Scan all source files for hardcoded literal values in CSS rules - property-agnostic.
    // Any numeric (px/rem/em/vh/vw/%) or hex value outside a :root/var declaration is a violation.
    // Use var() for every DS-token-backed value. Document intentional layout math
    // (100%, 50%, positioning zeros) in ds-config.json → knownHardcodedExceptions
    // as { file, pattern } objects or plain substring strings.
    // gate6ExcludeDirs allows scoping Gate [6] to DS package files only, excluding app consumers.
    const g6ExcludeDirs = new Set(cfg.gate6ExcludeDirs ?? []);
    // Test files legitimately contain literal values that are NOT CSS - hex-like strings in
    // assertions, colour codes in fixtures, regex patterns (e.g. /PANTONE#20485#20C/). They are
    // never UI source, so the hardcoded-value scan skips them; otherwise a test string reads as
    // a stray hardcoded colour. (This filter is scoped to the hardcoded scan, not var-usage.)
    const scanTargets = allSourceFiles().filter(f => {
      const rel = relative(ROOT, f).replace(/\\/g, '/');
      if (isTestFile(f, { root: ROOT })) return false;
      if (g6ExcludeDirs.size > 0 && rel.split('/').some(seg => g6ExcludeDirs.has(seg))) return false;
      return true;
    });
    const scanArgs    = ['-n', '-E'];

    // ── Block-comment resolution ───────────────────────────────────────────────
    // grep hands back `file:line:text`, which carries no comment state. Re-scan the
    // file once, tracking /* … */ across lines, and record which line numbers sit
    // inside a comment. Language-agnostic: /* … */ means the same in CSS, JS and
    // the <style>/<script> blocks of an HTML file, which is everything we scan.
    // String literals containing "/*" are not special-cased - a false "inside
    // comment" only ever suppresses a finding, and a hardcoded colour hidden in
    // such a string is caught by the quoted-hex rule below.
    const _commentLines = new Map();
    function insideBlockComment(hitLine) {
      const m = /^(.+?):(\d+):/.exec(hitLine);
      if (!m) return false;
      const file = m[1], lineNo = Number(m[2]);
      let marks = _commentLines.get(file);
      if (!marks) {
        marks = new Set();
        let src;
        try { src = readFileSync(file, 'utf8'); } catch { _commentLines.set(file, marks); return false; }
        // Track BOTH comment syntaxes: /* … */ (CSS/JS/<style>/<script>) and <!-- … -->
        // (HTML source files - ui.src.html etc.). A px/hex literal written inside an HTML
        // comment ("bare actionBar: 48px, padding/m") is prose, not a declaration, exactly
        // like the /* … */ case. A stray "<!--" inside a string can only ever SUPPRESS a
        // finding (never invent one), same safety argument as the /* rule.
        let openC = false, openH = false;
        src.split('\n').forEach((text, idx) => {
          let i = 0, sawCode = false; const startedOpen = openC || openH;
          while (i < text.length) {
            if (!openC && !openH && text.startsWith('/*', i))   { openC = true; i += 2; continue; }
            if (openC && text.startsWith('*/', i))              { openC = false; i += 2; continue; }
            if (!openC && !openH && text.startsWith('<!--', i)) { openH = true; i += 4; continue; }
            if (openH && text.startsWith('-->', i))             { openH = false; i += 3; continue; }
            if (!openC && !openH && text[i].trim()) sawCode = true;
            i += 1;
          }
          // Inside for the whole line, or a continuation that closes with no code after.
          if ((startedOpen || openC || openH) && !sawCode) marks.add(idx + 1);
        });
        _commentLines.set(file, marks);
      }
      return marks.has(lineNo);
    }

    // ── Focus rings ─────────────────────────────────────────────────────────────
    // An outline drawn in a :focus rule is a focus ring: code draws it, and Figma has no
    // outline to compare it with. Its lengths (outline: 2px, outline-offset: 2px) are
    // compared with Figma like any literal; the ones with no match are listed apart,
    // not counted as drift. A colour in the ring (a hex) is still checked, so such a line
    // is never set apart. The rule's selector is read from the line itself (a one-line
    // rule) or from the file, the nearest open { above the line.
    const _fileText = new Map();
    const fileText = (file) => {
      if (!_fileText.has(file)) { let t = ''; try { t = readFileSync(file, 'utf8'); } catch { /* unreadable */ } _fileText.set(file, t); }
      return _fileText.get(file);
    };
    function enclosingSelector(file, lineNo) {
      const src = fileText(file).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
      const lines = src.split('\n');
      const upTo = lines.slice(0, lineNo - 1).join('\n');
      let depth = 0;
      for (let i = upTo.length - 1; i >= 0; i--) {
        if (upTo[i] === '}') depth++;
        else if (upTo[i] === '{') {
          if (depth === 0) { const head = upTo.slice(0, i); const from = Math.max(head.lastIndexOf('}'), head.lastIndexOf('{'), head.lastIndexOf(';')); return head.slice(from + 1).trim(); }
          depth--;
        }
      }
      return '';
    }
    function isFocusRing(hitLine) {
      const m = /^(.+?):(\d+):(.*)$/.exec(hitLine);
      if (!m) return false;
      const code = m[3].replace(/\/\*[^*]*\*\//g, '');
      if (/#[0-9a-fA-F]{3,8}\b/.test(code)) return false;
      const brace = code.lastIndexOf('{');
      const selector = brace >= 0 ? code.slice(0, brace) : enclosingSelector(m[1], Number(m[2]));
      if (!/:focus(-visible|-within)?\b/.test(selector)) return false;
      const decls = (brace >= 0 ? code.slice(brace + 1) : code).split(';').map((d) => d.replace(/[{}]/g, '').trim()).filter(Boolean);
      const withLength = decls.filter((d) => /\d(px|rem|em)\b/.test(d));
      return withLength.length > 0 && withLength.every((d) => /^outline(-offset|-width)?\s*:/i.test(d));
    }

    // Shared legitimacy filter
    function isLegitimate(line) {
      // A literal written INSIDE a /* … */ block is prose, not a declaration. The
      // per-line strips below only see a comment that opens and closes on the same
      // line, so an interior line of a multi-line comment ("#ffffff light, #171717
      // dark") used to register as a hardcoded colour. Resolve the real comment
      // state from the file itself.
      if (insideBlockComment(line)) return true;
      const codePart = line.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '');
      // CSS variable declarations (--name: value) - catches inline `:root { --var: #hex; }` too
      if (DECL_RE().test(codePart)) return true;
      // Single-line JS/CSS comments
      if (/^\s*\/\//.test(codePart)) return true;
      // JSDoc / block-comment continuation lines (` * blah`)
      if (/^\s*\*/.test(codePart)) return true;
      // A media, container or supports condition (a breakpoint width) is when a rule applies, not a value it sets
      if (/^\s*@(media|container|supports)\b/.test(codePart)) return true;
      const stripped = codePart.replace(/\/\*[^*]*\*\//g, '');
      // Value wrapped in quotes/backticks → JS/Vue string, not a real CSS rule
      if (/[`"'][^`"']*:\s*[^`"']*[`"']/.test(codePart)) return true;
      // Standalone quoted hex string (fallback `|| '#hex'` or canvas `fillStyle = "#hex"`)
      if (/[`"']#[0-9a-fA-F]{3,8}[`"']/.test(codePart)) return true;
      // HTML inline style attribute - value is in HTML, not a CSS rule
      if (/\bstyle\s*=\s*["'`{]/.test(codePart)) return true;
      // JS innerHTML / insertAdjacentHTML / template literal building HTML
      if (/innerHTML\s*[+=]|insertAdjacentHTML/.test(codePart)) return true;
      // Known exceptions from ds-config.json. Record which ones actually fire so the
      // list itself can be audited - an exemption nobody can see is how drift hides.
      const hitIdx = KNOWN_FS_EXCEPTS.findIndex(e => {
        if (typeof e === 'string') return line.includes(e);
        return (!e.file || line.includes(e.file)) &&
               (!e.pattern || new RegExp(e.pattern).test(stripped));
      });
      if (hitIdx !== -1) { _exceptHits.add(hitIdx); return true; }
      return false;
    }

    // Pass 1 - hex colors (any property, any file)
    const hexR    = grepFiles([...scanArgs, '#[0-9a-fA-F]{3,8}\\b'], scanTargets);
    const hexHits = (hexR.stdout || '').split('\n').filter(l => {
      if (!l.trim() || isLegitimate(l)) return false;
      // A colour inside var() is the token's own fallback (var(--chip-text, #1b2433)): the token is what is used.
      const code = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '').replace(/\/\*[^*]*\*\//g, '').replace(/var\((?:[^()]|\([^()]*\))*\)/g, 'var()');
      return /#[0-9a-fA-F]{3,8}\b/.test(code);
    });

    // Pass 2 - numeric literals with units (all properties: padding, radius, height, gap, etc.)
    const numR    = grepFiles([...scanArgs,
      ':\\s*-?[0-9]+(\\.[0-9]+)?(px|rem|em|%|vh|vw|vmin|vmax|ch|ex)\\b',
    ], scanTargets);
    const numHits = (numR.stdout || '').split('\n').filter(l => {
      if (!l.trim() || isLegitimate(l)) return false;
      const code = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '').replace(/\/\*[^*]*\*\//g, '');
      return /:\s*-?[0-9]+(\.[0-9]+)?(px|rem|em|%|vh|vw|vmin|vmax|ch|ex)\b/.test(code);
    });

    // Pass 2b - a length literal that appears AFTER a var() in the same value. Pass 2
    // only anchors to the colon, so a magic literal buried mid-shorthand slips through
    // (e.g. `padding: var(--x) var(--x) 7px var(--x)` - the over-tall-divider bug). A
    // shorthand that mixes DS tokens with a raw literal is almost always a bug: the
    // literal should be a token too. Length units only (px/rem/em) - a `var(--x, 9px)`
    // fallback stays inside the parens and is not matched.
    const mixR    = grepFiles([...scanArgs,
      ':[[:space:]]*[^;]*var\\([^;]*\\)[^;]*[0-9]+(\\.[0-9]+)?(px|rem|em)\\b',
    ], scanTargets);
    const mixHits = (mixR.stdout || '').split('\n').filter(l => {
      if (!l.trim() || isLegitimate(l)) return false;
      const code = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '').replace(/\/\*[^*]*\*\//g, '');
      return /:\s*[^;]*var\([^;]*\)[^;]*\b[0-9]+(\.[0-9]+)?(px|rem|em)\b/.test(code);
    });

    // Pass 3 - layout anti-patterns across ALL files (gate6ExcludeDirs does NOT apply here).
    // These viewport-unit rules cause scrollbar clipping and must never appear in any file.
    const allFiles = allSourceFiles().filter((f) => !isTestFile(f, { root: ROOT }));
    const vwR = grepFiles(['-n', '-E', ':\\s*100vw\\b|calc\\([^)]*100vw'], allFiles);
    const vwHits = (vwR.stdout || '').split('\n').filter(l => {
      if (!l.trim()) return false;
      const code = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '');
      // Allow inside comments or var declarations
      if (DECL_RE().test(code)) return false;
      if (/^\s*(\/\/|\*)/.test(code)) return false;
      if (/[`"'][^`"']*:\s*[^`"']*[`"']/.test(code)) return false;
      if (/innerHTML\s*[+=]|insertAdjacentHTML/.test(code)) return false;
      if (markExceptHit(KNOWN_FS_EXCEPTS.findIndex(e => {
        if (typeof e === 'string') return l.includes(e);
        const stripped = code.replace(/\/\*[^*]*\*\//g, '');
        return (!e.file || l.includes(e.file)) && (!e.pattern || new RegExp(e.pattern).test(stripped));
      }))) return false;
      return true;
    });

    // Pass 4 - hand-drawn SVG icons via CSS background-image (gate6ExcludeDirs does NOT apply here).
    // A `data:image/svg+xml` background-image with a literal or %-encoded color is a hand-drawn
    // icon bypassing the DS icon sprite (`<use href="#icon-X">`) and its `currentColor`/var() token
    // binding entirely - invisible to gates [13]/[15] since it's not markup, just a CSS string.
    // Legitimate uses (e.g. native <select> arrows, which cannot host inline <svg><use> markup)
    // must be documented in ds-config.json → knownHardcodedExceptions.
    const svgUriR = grepFiles(['-n', '-E', 'data:image/svg\\+xml'], allFiles);
    const svgUriHits = (svgUriR.stdout || '').split('\n').filter(l => {
      if (!l.trim()) return false;
      const code = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '');
      const hasHardcodedColor = /%23[0-9a-fA-F]{3,8}|#[0-9a-fA-F]{3,8}\b|stroke=(%27|')(?!currentColor)[^%27'#]+|fill=(%27|')(?!currentColor|none)[^%27'#]+/.test(code);
      if (!hasHardcodedColor) return false;
      if (markExceptHit(KNOWN_FS_EXCEPTS.findIndex(e => {
        if (typeof e === 'string') return l.includes(e);
        return (!e.file || l.includes(e.file)) && (!e.pattern || new RegExp(e.pattern).test(code));
      }))) return false;
      return true;
    });

    // Pass 5 - hardcoded box-shadow colors via rgba() (gate6ExcludeDirs does NOT apply).
    // A box-shadow with a literal rgba() bypasses DS effect styles / color tokens.
    // Document intentional shadows in ds-config.json → knownHardcodedExceptions.
    const shadowR    = grepFiles(['-n', '-E', 'box-shadow\\s*:.*rgba\\s*\\('], allFiles);
    const shadowHits = (shadowR.stdout || '').split('\n').filter(l => {
      if (!l.trim() || insideBlockComment(l)) return false;
      const code    = l.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '');
      const stripped = code.replace(/\/\*[^*]*\*\//g, '');
      if (DECL_RE().test(code)) return false;
      if (/^\s*(\/\/|\*)/.test(code)) return false;
      if (/[`"'][^`"']*:\s*[^`"']*[`"']/.test(code)) return false;
      if (/innerHTML\s*[+=]|insertAdjacentHTML/.test(code)) return false;
      if (markExceptHit(KNOWN_FS_EXCEPTS.findIndex(e => {
        if (typeof e === 'string') return l.includes(e);
        return (!e.file || l.includes(e.file)) && (!e.pattern || new RegExp(e.pattern).test(stripped));
      }))) return false;
      return true;
    });

    const hits = [...new Set([...hexHits, ...numHits, ...mixHits, ...vwHits, ...svgUriHits, ...shadowHits])];

    // ── Parity-aware suppression (per-component) ───────────────────────────────
    // This is a PARITY skill, not a style linter: it does not exist to push var()
    // over literals. A hardcoded value is only a divergence when it CONTRADICTS the
    // Figma side. If Figma uses the same value ON THAT COMPONENT, code that hardcodes
    // that value has 100% parity - not an error, whether or not a token backs it.
    //
    // Scoping is PER COMPONENT, not global: component-values.snapshot.json holds, for
    // each component, every raw geometry number and colour swept from ALL its nodes
    // (all variants, all descendants, hidden included). A file's literals are checked
    // against the component that file belongs to - attributed agnostically by which
    // component's base selector the file contains (so Primary.vue, which carries
    // `.buttonPrimary`, is scoped to ButtonPrimary's swept values). So `.icon{width:24px}`
    // passes only because ButtonPrimary's own icon node is 24px in Figma - a stray 24px
    // that belongs to some OTHER component no longer excuses it.
    //
    // FALLBACK: when component-values.snapshot.json is absent, or a file matches no
    // component, we fall back to the global set (resolved token colours across every
    // mode + all sizing/typography numerics + captured structural geometry). This keeps
    // projects that have not captured the per-component sweep working, just coarser.
    // `100vw` is never suppressed - a scrollbar-clipping rendering bug, not a value.
    const normHex = (raw) => {
      const m = /#?([0-9a-fA-F]{3,8})\b/.exec(String(raw).trim());
      if (!m) return null;
      let h = m[1].toLowerCase();
      if (h.length === 3) h = h.split('').map(c => c + c).join('');   // #abc → #aabbcc
      if (h.length === 4) h = h.split('').map(c => c + c).join('');   // #abcd → #aabbccdd
      return h.slice(0, 6);                                            // compare RGB, ignore alpha
    };
    const addNumTo = (set, raw) => {
      const s = String(raw).trim();
      if (!/^-?\d/.test(s)) return;
      const n = parseFloat(s);
      if (Number.isFinite(n)) set.add(n);
    };
    // Global fallback sets.
    const figmaNums   = new Set([0]);   // 0 is dimensionless - parity everywhere
    const figmaColors = new Set();
    try {
      const snap = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8'));
      for (const raw of Object.values(snap.sizing ?? {})) addNumTo(figmaNums, raw);
      for (const scale of Object.values(snap.typography ?? {})) for (const raw of Object.values(scale ?? {})) addNumTo(figmaNums, raw);
      for (const modeMap of Object.values(snap.color ?? {})) for (const hex of Object.values(modeMap ?? {})) { const h = normHex(hex); if (h) figmaColors.add(h); }
    } catch { /* no vars snapshot - global set stays minimal */ }
    try {
      const struct = JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8'));
      const walkNums = (o) => {
        if (o == null) return;
        if (typeof o === 'number') { figmaNums.add(o); return; }
        // A colour a component paints raw (no variable bound) is still Figma's value.
        if (typeof o === 'string') { if (/^#[0-9a-f]{3,8}$/i.test(o)) { const h = normHex(o); if (h) figmaColors.add(h); } else addNumTo(figmaNums, o); return; }
        if (typeof o === 'object') for (const v of Object.values(o)) walkNums(v);
      };
      walkNums(struct.components ?? struct);
    } catch { /* no structure snapshot - skip geometry values */ }

    // Per-component sweep sets (preferred when present).
    let compValues = null;   // { CompName: { nums:Set<number>, colors:Set<string> } }
    try {
      const raw = JSON.parse(readFileSync(join(ROOT, 'component-values.snapshot.json'), 'utf8'));
      compValues = {};
      for (const [name, v] of Object.entries(raw)) {
        if (name.startsWith('_') || !v || typeof v !== 'object') continue;
        const nums = new Set([0]); for (const n of v.nums ?? []) addNumTo(nums, n);
        const colors = new Set();  for (const c of v.colors ?? []) { const h = normHex(c); if (h) colors.add(h); }
        compValues[name] = { nums, colors };
      }
      if (!Object.keys(compValues).length) compValues = null;
    } catch { /* no per-component snapshot - use global fallback */ }

    // Attribute a file to component(s) by which component base selector it contains.
    // Agnostic: base selector comes from cfg.componentSelectors or the DS naming
    // convention (lowercase first letter), then both sides are normalised (strip the
    // leading . / #, drop non-alphanumerics, lowercase) so `.button-primary` in a Vue
    // <style> matches the convention's `.buttonPrimary`.
    const componentSelectors = cfg.componentSelectors ?? {};
    const baseSelectorNorm = (name) => {
      const sel = componentSelectors[name] ?? ('.' + name.charAt(0).toLowerCase() + name.slice(1));
      return sel.replace(/^[.#]/, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    };
    const _fileNorm = new Map();
    const fileNormText = (file) => {
      if (_fileNorm.has(file)) return _fileNorm.get(file);
      let t = '';
      try { t = readFileSync(file, 'utf8').toLowerCase().replace(/[^a-z0-9]/g, ''); } catch { /* unreadable */ }
      _fileNorm.set(file, t);
      return t;
    };
    const _fileComps = new Map();
    const componentsForFile = (file) => {
      if (!compValues || !file) return [];
      if (_fileComps.has(file)) return _fileComps.get(file);
      const norm = fileNormText(file);
      const matched = [];
      for (const name of Object.keys(compValues)) {
        const bs = baseSelectorNorm(name);
        if (bs.length >= 4 && norm.includes(bs)) matched.push(name);
      }
      _fileComps.set(file, matched);
      return matched;
    };
    // Resolve the value sets a hit is checked against: the union of its file's
    // component sweeps when attributable, else the global fallback.
    const scopedSets = (hitLine) => {
      const file = /^((?:[A-Za-z]:)?[^:]+):\d+:/.exec(hitLine)?.[1];
      const comps = componentsForFile(file);
      if (comps.length) {
        const nums = new Set([0]), colors = new Set();
        for (const c of comps) { for (const n of compValues[c].nums) nums.add(n); for (const h of compValues[c].colors) colors.add(h); }
        return { nums, colors, scope: comps.join('+') };
      }
      return { nums: figmaNums, colors: figmaColors, scope: compValues ? 'global (file unmapped)' : 'global' };
    };

    const matchesFigmaValue = (lit, nums, colors) => {
      const hx = /#[0-9a-fA-F]{3,8}\b/.exec(lit);
      if (hx) { const h = normHex(hx[0]); return h != null && colors.has(h); }
      const nm = /^(-?\d+(?:\.\d+)?)(px|rem|em|%|vh|vw|vmin|vmax|ch|ex)?$/.exec(lit.trim());
      if (!nm) return false;
      const n = parseFloat(nm[1]); const unit = nm[2] || 'px';
      if (unit === 'px') return nums.has(n);
      if (unit === 'rem' || unit === 'em') return nums.has(n * 16) || nums.has(n);
      return false;   // %, vh, vw, … are layout, not Figma token values
    };
    // Every literal in a hit must have a Figma counterpart (in that component's scope).
    const hitMatchesFigma = (hitLine) => {
      const code = hitLine.replace(/^(?:[A-Za-z]:)?[^:]+:\d+:\s*/, '').replace(/\/\*[^*]*\*\//g, '')
        .replace(/var\([^)]*\)/g, '');   // ignore values inside var(--x, fallback) - self-documenting
      const literals = [];
      for (const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) literals.push(m[0]);
      for (const m of code.matchAll(/(?<![\w.-])(-?\d+(?:\.\d+)?)(px|rem|em|%|vh|vw|vmin|vmax|ch|ex)\b/g)) literals.push(m[1] + m[2]);
      if (!literals.length) return false;   // nothing comparable (e.g. rgba() shadow) → keep as-is
      const { nums, colors } = scopedSets(hitLine);
      return literals.every(l => matchesFigmaValue(l, nums, colors));
    };
    const _alwaysKeep = new Set(vwHits);   // 100vw anti-pattern is a rendering bug, never value-parity
    const divergent = [], matchedFigma = [], focusRings = [];
    for (const h of hits) {
      if (!_alwaysKeep.has(h) && hitMatchesFigma(h)) matchedFigma.push(h);
      else if (!_alwaysKeep.has(h) && isFocusRing(h)) focusRings.push(h);
      else divergent.push(h);
    }

    // ── Audit the exception list itself ──────────────────────────────────────
    // Every other exemption list in this engine is validated; this one was only ever
    // read. Two ways it rots, both of which hide real drift indefinitely:
    //
    //   STALE - the code it excused is gone, so the entry now silently pre-approves
    //           whatever similar value appears next.
    //   BROAD - a bare substring like "gap: 6px" exempts that value in EVERY file,
    //           including the design-system base. Scoping it to a file or anchoring
    //           the pattern keeps the exemption to the case a human actually reviewed.
    const exceptNotes = [];
    const stale = KNOWN_FS_EXCEPTS
      .map((e, i) => [e, i])
      .filter(([, i]) => !_exceptHits.has(i))
      .map(([e]) => (typeof e === 'string' ? e : (e.pattern ?? e.file ?? JSON.stringify(e))));
    // A bare string with no file scope and no anchor matches anywhere in the repo.
    const broad = KNOWN_FS_EXCEPTS.filter(e => typeof e === 'string' && /^[a-z-]+\s*:/.test(e));

    if (stale.length) {
      exceptNotes.push(C.yellow(`⚠️  ${stale.length} unused exception(s) in knownHardcodedExceptions - the code they excused is gone:`));
      for (const e of stale.slice(0, 20)) exceptNotes.push(C.dim(`     ${e}`));
      exceptNotes.push(...reportFull('stale-exceptions', stale, 20));
      exceptNotes.push(C.dim('     Remove them, or they pre-approve the next value that looks like this.'));
    }
    if (broad.length) {
      exceptNotes.push(C.yellow(`⚠️  ${broad.length} exception(s) apply repo-wide (bare substring, no file scope):`));
      for (const e of broad.slice(0, 8)) exceptNotes.push(C.dim(`     "${e}"`));
      exceptNotes.push(...reportFull('broad-exceptions', broad, 8));
      exceptNotes.push(C.dim('     Prefer { file, pattern } so the exemption covers only the reviewed case.'));
    }
    // Each exception says why it exists, who answers for it and since when, its reason in words that say something
    // (exception-reasons.mjs): one nobody can explain or answer for is never paid back.
    {
      const gapLines = exceptionGapLines(exceptionGaps(KNOWN_FS_EXCEPTS, { about: (e) => (typeof e === 'string' ? e : `${e.file ?? ''} ${e.pattern ?? ''}`) }));
      gapLines.forEach((l, i) => exceptNotes.push(i === 0 ? C.yellow(l) : C.dim(l)));
    }

    // ── Suggest the nearest DS step for each off-scale spacing literal ───────
    // The gate already knows the literal and the DS scale; making the reader look up
    // every number by hand turns a mechanical fix into an investigation. Suggest only -
    // spacing is a design decision, and "nearest" is not always "right".
    let dsSteps = [];
    try {
      const snapSizing = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')).sizing ?? {};
      const byValue = new Map();
      for (const [name, raw] of Object.entries(snapSizing)) {
        const n = parseFloat(raw);
        if (!Number.isFinite(n) || n === 0) continue;
        if (!byValue.has(n)) byValue.set(n, []);
        byValue.get(n).push(name);
      }
      dsSteps = [...byValue.entries()].sort((a, b) => a[0] - b[0]);
    } catch { /* no snapshot - skip suggestions entirely */ }

    const SPACING_PROP = /(?:^|[;{\s])(padding|margin|gap|row-gap|column-gap|inset|border-radius)[a-z-]*\s*:/i;
    // Only offer tokens from the SCALE families. A component dimension that happens to
    // be 6px is not a spacing step, and suggesting it invites a padding bound to an
    // unrelated component's height. Families are matched by token-name prefix, so a DS
    // that names them differently simply gets no suggestion rather than a wrong one.
    const FAMILY = { radius: /^radii\//i, space: /^(gap|padding)\//i };
    function stepsFor(isRadius) {
      const re = isRadius ? FAMILY.radius : FAMILY.space;
      return dsSteps
        .map(([v, names]) => [v, names.filter(n => re.test(n))])
        .filter(([, names]) => names.length);
    }
    function suggest(line) {
      if (!dsSteps.length || !SPACING_PROP.test(line)) return null;
      // Per DECLARATION, not per line: a single-line rule can hold both a padding and
      // a border-radius, and choosing one family for the whole line offers radius
      // steps for the padding - a confidently wrong answer.
      const parts = [];
      const seen = new Set();
      for (const m of line.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)) {
        const prop = m[1].toLowerCase(), value = m[2];
        if (!/^(padding|margin|gap|row-gap|column-gap|inset|border-radius)/.test(prop)) continue;
        const steps = stepsFor(prop === 'border-radius');
        if (!steps.length) continue;
        for (const nm of value.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)) {
          const n = parseFloat(nm[1]);
          if (n === 0 || steps.some(([v]) => v === n)) continue;
          const key = prop + n;
          if (seen.has(key)) continue;
          seen.add(key);
          const below = [...steps].reverse().find(([v]) => v < n);
          const above = steps.find(([v]) => v > n);
          // Name the token from the matching family where one exists: suggesting
          // gap/s for a padding is technically the right number under the wrong name.
          const famRe = prop.startsWith('padding') ? /^padding\//i
                      : prop.startsWith('gap') || prop.endsWith('gap') ? /^gap\//i
                      : null;
          const pick = names => (famRe && names.find(x => famRe.test(x))) || names[0];
          const opts = [below, above].filter(Boolean).map(([v, names]) => `${v}px (${pick(names)})`);
          if (opts.length) parts.push(`${prop} ${n}px → ${opts.join(' or ')}`);
        }
      }
      return parts.length ? C.dim(`       ↳ ${parts.join(';  ')}`) : null;
    }

    // Each one says where it is and which value has no Figma value, so the summary can carry it as it is.
    function offending(h) {
      const m = /^(.*?):(\d+):(.*)$/.exec(h);
      if (!m) return h;
      const where = `${underRoot(ROOT, m[1])}:${m[2]}`, rule = m[3].replace(/\/\*[^*]*\*\//g, '');
      const { nums, colors } = scopedSets(h);
      // The declarations holding a literal the same matcher finds in no Figma value.
      const decls = [...rule.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)].filter(([, , v]) => {
        const bare = v.replace(/var\([^)]*\)/g, '');
        const lits = [...bare.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((x) => x[0]).concat([...bare.matchAll(/(?<![\w.-])(-?\d+(?:\.\d+)?)(px|rem|em|%|vh|vw|vmin|vmax|ch|ex)\b/g)].map((x) => x[1] + x[2]));
        return lits.some((l) => !matchesFigmaValue(l, nums, colors));
      }).map(([, p, v]) => `${p}: ${v.trim()}`);
      return `${where} ${decls.length ? `${decls.join('; ')} (no Figma value)` : rule.trim().slice(0, 140)}`;
    }
    const hitLines = [];
    for (const h of divergent.slice(0, 20)) {
      hitLines.push(`  ❌ ${offending(h)}`);
      const s2 = suggest(h);
      if (s2) hitLines.push(s2);
    }

    // Literals that match a Figma value are parity, not failures - report them as info
    // so they stay visible (and auditable) without turning the gate red.
    const matchNotes = [];
    if (matchedFigma.length) {
      const mode = compValues ? 'per-component sweep' : 'global snapshot values';
      matchNotes.push(C.dim(`ℹ️  ${matchedFigma.length} hardcoded literal(s) match the Figma value - parity OK, not failed (${mode}):`));
      for (const h of matchedFigma.slice(0, 20)) matchNotes.push(C.dim(`     [${scopedSets(h).scope}] ${underRoot(ROOT, h)}`));
      matchNotes.push(...reportFull('hardcoded-matches-figma', matchedFigma, 20));
    }
    if (focusRings.length) {
      matchNotes.push(C.dim(`ℹ️  ${focusRings.length} focus ring literal(s) set apart - an outline in a :focus rule has no Figma value to compare with, not failed:`));
      for (const h of focusRings.slice(0, 20)) matchNotes.push(C.dim(`     ${underRoot(ROOT, h)}`));
    }

    const pass  = divergent.length === 0;
    return {
      pass,
      lines: [
        ...(pass ? ['✅ Clean - no literal diverges from Figma'] : [`❌ ${divergent.length} literal(s) with no matching Figma value:`, ...hitLines, ...reportFull('hardcoded-values', divergent, 20)]),
        ...matchNotes,
        ...exceptNotes,
      ],
    };
  }

  function computeGate7() {
    if (!PLUGINS.length) {
      return { pass: true, lines: ['⏭ No plugins configured in ds-config.json - skipped'] };
    }
    if (process.env.CI) {
      return { pass: true, lines: ['⏭ Build freshness skipped on CI (mtime unreliable after fresh clone)'] };
    }
    // Source is the configured pluginCSS (e.g. …/ui.src.html); the build drops `.src`.
    // Fall back to the apps/<name>/ layout only when pluginCSS isn't configured.
    const products = PLUGINS.map((p, i) => {
      const src = join(ROOT, PLUGIN_CSS[i] ?? `apps/${p}/ui.src.html`);
      return { name: p, src, out: src.replace(/\.src\.html$/, '.html') };
    });
    // A newer date with the content the build was made from (a checkout, a save with nothing new) is not stale.
    const { stale, datesOnly } = buildFreshness({ products, themes: THEMES.map(p => join(ROOT, p)), recordFile: buildRecordPath(ROOT, OUT_DIR) });
    const pass = stale.length === 0;
    const moved = datesOnly.length ? [`ℹ Newer dates, same content as their build: ${datesOnly.join(', ')}`] : [];
    return {
      pass,
      lines: pass
        ? ['✅ All outputs current', ...moved]
        : [`❌ Stale - rebuild: ${stale.join(', ')}`, ...moved],
    };
  }

  // ── A design.json newer than the snapshots: the person ran `figma-cli snapshot`, so read it first ──
  let _figmaCliRead = null;
  try {
    const src = await import('./figma-source.mjs');
    const route = await src.chooseFigmaSource(ROOT, cfg, { which: () => null, consoleBridge: async () => null });   // only the file here: figma-cli and the console bridge run on --refresh-figma
    if (route.route === 'design-json') { _figmaCliRead = await src.importDesign(ROOT, cfg, route.file); console.log(C.dim(`ℹ️  ${src.importLine(_figmaCliRead)}`)); }
  } catch (e) { console.log(C.yellow(`⚠️  design.json not read: ${e.message}`)); }

  // ── Refresh Figma snapshots (requires FIGMA_TOKEN) ───────────────────────────
  const figmaToken   = process.env.FIGMA_TOKEN;
  const figmaFileKey = cfg.figmaFileKey;
  if (figmaToken && figmaFileKey) {
    // These refreshers write independent files via REST /nodes and /components - endpoints that
    // work on ANY plan. Bound-token and state snapshots are deliberately NOT refreshed here: they
    // come from the Phase 1 Plugin API capture (works on any plan) and are committed. Run with BOUNDED
    // concurrency (not all-at-once Promise.all): capping the peak in-flight count keeps Phase 1
    // from bursting the Figma API into a 429 storm. Tune with FIGMA_REFRESH_CONCURRENCY.
    const FIGMA_REFRESH_CONCURRENCY = Math.max(1, parseInt(process.env.FIGMA_REFRESH_CONCURRENCY, 10) || 3);
    // A call budget: a Figma seat has a daily or monthly quota. The file's version is read first
    // (one call); when it and what the refresh reads (the config, the engine) are the same as at the last
    // complete refresh, and its snapshots are all still there, the rest is skipped.
    await fetchFigmaFileVersion(figmaFileKey, figmaToken);
    const iconFile = (cfg.iconLibraryFileKey || cfg.icons?.libraryFileKey)
      ? (cfg.paths?.snapshotIcons && resolve(ROOT, cfg.paths.snapshotIcons) === join(ROOT, 'figma-icons.snapshot.json') ? 'figma-icon-inventory.snapshot.json' : 'figma-icons.snapshot.json') : null;
    const refreshFiles = [SNAP_COMP_PROPS, 'component-values.snapshot.json', iconFile, SNAP_FRAME_GEOM, 'figma-screens.snapshot.json', SNAP_SCREEN_COMPONENTS, 'figma-templates.snapshot.json'].filter(Boolean);
    const stampPath = join(ROOT, OUT_DIR, 'figma-refresh.json');
    let engineHash = ''; try { engineHash = createHash('sha1').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex'); } catch { /* keyed on the config alone */ }
    const refreshKey = createHash('sha1').update(JSON.stringify([figmaFileKey, cfg.figma?.componentsPage ?? cfg.componentsPage, cfg.figma?.excludePages, cfg.iconLibraryFileKey, cfg.icons, cfg.frames, cfg.screens, cfg.templates, cfg.paths, engineHash])).digest('hex');
    let stamp = null; try { stamp = JSON.parse(readFileSync(stampPath, 'utf8')); } catch { /* first refresh */ }
    // When each component was made, from the file's own versions, kept beside the snapshots (figma-created.mjs): each is
    // looked up once, some at each run until all are, so a file read before this still gets them with nothing changed in it.
    const datesMade = async ({ onlyMissing = false } = {}) => {
      try {
        const cr = await import('./figma-created.mjs');
        const at = join(ROOT, dirname(SNAP_VARS), cr.CREATED_FILE);
        const now = JSON.parse(readFileSync(join(ROOT, SNAP_COMP_PROPS), 'utf8'));
        let kept = null; try { kept = JSON.parse(readFileSync(at, 'utf8')); } catch { /* the first time */ }
        const ids = Object.fromEntries(Object.entries(now).filter(([n, e]) => !n.startsWith('_') && e?.nodeId).map(([n, e]) => [n, e.nodeId]));
        const left = cr.undated(ids, kept).length;
        if (onlyMissing && !left) return;
        if (left) console.log(`ℹ️  Figma: looking up when ${left} component${left === 1 ? ' was' : 's were'} made. Figma takes few of these requests a minute, so some are found at each run.`);
        const made = await cr.readCreated(figmaFileKey, figmaToken, ids, { kept, fetchImpl: figmaFetch });
        if (!made) return;
        writeFileSync(at, JSON.stringify({ _updated: new Date().toISOString(), _note: 'When each component was made in Figma, and who saved the file when, from its version history (figma-created.mjs). Do not edit by hand.', ...made }, null, 2) + '\n');
        const still = cr.undated(ids, made).length;
        if (still) console.log(`ℹ️  Figma: ${still} still to look up, at the next run.`);
      } catch (e) { console.log(`ℹ️  When each component was made in Figma was not read: ${e.message}`); }
    };
    const forced = process.env.FIGMA_REFRESH === 'force';
    if (_figmaAuthFailed) {
      // Every other request would be refused too: said once, and none is sent.
      const { tokenSaid, renewSaid, figmaTokenSources: whereFrom } = await import('./figma-token-source.mjs');
      console.log(C.yellow(`⚠️  ${tokenSaid(_figmaAuthFailed)}, so Figma was not read and its data stays as last saved.`));
      console.log(C.yellow(`   ${renewSaid(whereFrom(ROOT).sent?.where)}.`));
    } else if (!forced && unchangedSince(stamp, _figmaFileVersion, refreshKey, (f) => existsSync(join(ROOT, f)))) {
      _figmaReason = stamp.reason ?? null;
      if (Array.isArray(stamp.inventory)) _liveComponentNames = new Set(stamp.inventory);
      await datesMade({ onlyMissing: true });
      console.log(`ℹ️  ${budgetLine(figmaFetch.stats, { skipped: { version: stamp.version, at: stamp.at } })}`);
    } else {
    // The props snapshot as the last read left it: what each component was before this read, to know which ones it changes.
    let propsBefore = null; try { propsBefore = JSON.parse(readFileSync(join(ROOT, SNAP_COMP_PROPS), 'utf8')); } catch { /* first read */ }
    await runPool([
      async () => { const { figmaReason } = await import('./change-reason.mjs'); _figmaReason = await figmaReason(figmaFileKey, figmaToken, { fetchImpl: figmaFetch }); },
      () => fetchComponentInventory(figmaFileKey, figmaToken, cfg.figma?.componentsPage ?? cfg.componentsPage, cfg.figma?.excludePages),
      () => refreshComponentProps(figmaFileKey, figmaToken, join(ROOT, SNAP_COMP_PROPS), { figmaFetch, C }),
      () => refreshComponentValues(figmaFileKey, figmaToken, join(ROOT, 'component-values.snapshot.json')),
      // The inventory (a list of names) never overwrites the icon path data the icon gate reads:
      // when paths.snapshotIcons is this same file, the inventory gets its own file (iconFile).
      () => iconFile ? refreshIcons(cfg.iconLibraryFileKey ?? cfg.icons.libraryFileKey, figmaToken, join(ROOT, iconFile), cfg.icons ?? {}) : Promise.resolve(),
      () => SNAP_FRAME_GEOM ? refreshFrameGeometry(figmaFileKey, cfg.frames ?? [], figmaToken, join(ROOT, SNAP_FRAME_GEOM)) : Promise.resolve(),
      () => refreshScreenElements(figmaFileKey, cfg.screens ?? cfg.frames ?? [], figmaToken, join(ROOT, 'figma-screens.snapshot.json')),
      () => refreshTemplateComposition(figmaFileKey, cfg.templates ?? [], figmaToken, join(ROOT, 'figma-templates.snapshot.json')),
      () => refreshScreenComponents(figmaFileKey, [...(cfg.frames ?? []), ...(cfg.screens ?? [])], figmaToken, join(ROOT, SNAP_SCREEN_COMPONENTS)),
    ], FIGMA_REFRESH_CONCURRENCY);
    // Who changed the file since the last read: the authors of the versions saved after it (figma-versions.mjs), kept on
    // the props snapshot so the read's row on History names them. The first read has none to compare with.
    let editors, versionAt = stamp?.versionAt ?? null;
    try {
      const fv = await import('./figma-versions.mjs');
      const since = await fv.versionsSince(figmaFileKey, figmaToken, stamp?.versionAt ?? null, { fetchImpl: figmaFetch, pages: stamp?.versionAt ? 20 : 1 });
      if (since?.length) versionAt = since[0].at;
      if (stamp?.versionAt && since?.length) {
        editors = fv.editorsOf(since);
        const propsPath = join(ROOT, SNAP_COMP_PROPS), snap = JSON.parse(readFileSync(propsPath, 'utf8'));
        snap._editors = { since: stamp.versionAt, editors };
        // Who changed each component this read changes: the authors of the versions that changed it (figma-versions.mjs,
        // componentAuthors), never everyone who saved the file and never whoever ran the read. One person saving every
        // version is exact without a read; a component whose versions cannot be told apart (its variables changed, not
        // its node, or the read budget ran out) keeps everyone who saved as not exact, and History then names nobody
        // (component-changelog.mjs figmaAuthorsOf).
        const { figmaOf, figmaDiff } = await import('./component-changelog.mjs');
        let vars = null; try { vars = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')); } catch { /* props alone */ }
        const changed = Object.keys(snap).filter((n) => !n.startsWith('_') && propsBefore?.[n] && figmaDiff(figmaOf(propsBefore, vars, n), figmaOf(snap, vars, n)).length);
        const everyone = editors.map((e) => e.by);
        let left = Math.max(0, parseInt(process.env.FIGMA_AUTHOR_READS, 10) || 80);
        const components = {};
        for (const n of changed) {
          let r = null;
          if (everyone.length > 1 && snap[n]?.nodeId && left > 2) {
            try { r = await fv.componentAuthors(figmaFileKey, figmaToken, snap[n].nodeId, since, { fetchImpl: figmaFetch, budget: Math.min(16, left) }); } catch { /* everyone who saved */ }
            if (r) left -= r.read;
          }
          components[n] = r?.authors?.length ? { by: r.authors.map((a) => a.by), exact: r.exact } : { by: everyone, exact: everyone.length === 1 };
        }
        if (changed.length) snap._editors.components = components;
        writeFileSync(propsPath, JSON.stringify(snap, null, 2) + '\n');
        console.log(`ℹ️  ${fv.editorsLine(editors, { since: stamp.versionAt })}`);
        for (const n of changed) console.log(`ℹ️  Figma: ${n} changed by ${components[n].by.join(', ')}${components[n].exact ? '' : ' (not known which: these saved the versions that could not be told apart)'}`);
      }
    } catch { /* the read stands without its authors */ }
    // The comments people left in the file, kept beside the snapshots for the control center's History (figma-comments.mjs).
    try {
      const fc = await import('./figma-comments.mjs');
      const comments = await fc.readComments(figmaFileKey, figmaToken, { fetchImpl: figmaFetch });
      if (comments) {
        const at = join(ROOT, dirname(SNAP_VARS), fc.COMMENTS_FILE);
        writeFileSync(at, JSON.stringify({ _updated: new Date().toISOString(), _note: 'The comments left in the Figma file, read with a token (figma-comments.mjs). Do not edit by hand.', comments }, null, 2) + '\n');
        const open = comments.filter((c) => !c.parent && !c.resolved).length;
        if (comments.length) console.log(`ℹ️  Figma: ${comments.length} comment${comments.length === 1 ? '' : 's'} read, ${open} thread${open === 1 ? '' : 's'} open → ${slashed(relative(ROOT, at))}`);
      }
    } catch (e) { console.log(`ℹ️  Figma's comments not read: ${e.message}`); }
    await datesMade();
    const st = figmaFetch.stats;
    console.log(st.limit ? C.yellow(`⏸  ${budgetLine(st)}`) : `ℹ️  ${budgetLine(st)}`);
    // Only a complete refresh is remembered: one failed call and the next run refreshes again.
    if (!st.failed && !st.limit && _figmaFileVersion) {
      try {
        mkdirSync(dirname(stampPath), { recursive: true });
        writeFileSync(stampPath, JSON.stringify({ version: _figmaFileVersion, key: refreshKey, at: new Date().toISOString().slice(0, 10), ...(versionAt ? { versionAt } : {}),
          files: refreshFiles.filter((f) => existsSync(join(ROOT, f))), reason: _figmaReason, inventory: _liveComponentNames ? [..._liveComponentNames] : null }, null, 2) + '\n');
      } catch { /* best-effort: the next run refreshes */ }
    }
    }
  }

  // A whole audit started by hand never runs beside a round (run-lock.mjs), nor in a git hook.
  if (!process.env.CI && !process.env.GIT_INDEX_FILE && !process.argv.includes('--hook')) await (await import('./run-lock.mjs')).waitForRound(ROOT);
  // ── Run gates ─────────────────────────────────────────────────────────────────
  const gates  = [];
  let anyFail  = false;

  // ── Component scope (from --component) ────────────────────────────────────────
  // Merge CLI names with an optional ds-config default, then build matchers: the
  // normalised component name (strips non-alphanumerics, lowercase) and its base
  // selector (so `.button-primary` in a Vue <style> matches `ButtonPrimary`).
  const _norm  = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const _selOf = (name) => cfg.componentSelectors?.[name] ?? ('.' + name.charAt(0).toLowerCase() + name.slice(1));
  const _chosenNames = [...new Set([...SCOPE_COMPONENTS, ...(cfg.scopeComponents ?? []), ...(cfg.scopeComponent ? [cfg.scopeComponent] : [])])];

  // A component contains other DS components (a button may hold an icon, a card a badge),
  // and those must be verified too - auditing the parent without its children is a false
  // pass. So expand the chosen set transitively, in one direction: a component in scope pulls
  // in the components ITS OWN source file uses. A file is a component's source when
  // ds-config.json → componentFiles says so, when the shared pairing pairs it with the component (component-pairing.mjs:
  // switches/General.vue → switch), or when its name ends with the component's name
  // (HbIconButton.vue → iconButton, the longest name; Chip/index.tsx → chip). A page that shows
  // several components, the central theme CSS, or any file mentioning many components is no
  // component's source, so it never joins them. A name inside a longer one (button inside
  // iconButton) is not a mention of it.
  const _autoAdded = [];
  const _scopeNames = [..._chosenNames];
  let _mentionsIn = null;   // text → the component names it mentions, longest first; set when scoped
  if (_chosenNames.length) {
    let universe = [];
    try { universe.push(...Object.keys(JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8')).components ?? {})); } catch { /* no struct snapshot */ }
    universe.push(...Object.keys(cfg.componentSelectors ?? {}));
    if (_liveComponentNames) universe.push(..._liveComponentNames);
    universe.push(..._chosenNames);
    universe = [...new Set(universe)];
    const uForms = universe.map(n => ({ name: n, nameNorm: _norm(n), selNorm: _norm(_selOf(n)) }))
      .sort((a, b) => b.nameNorm.length - a.nameNorm.length);
    _mentionsIn = (text) => {
      let t = _norm(text);
      const out = [];
      for (const fm of uForms) {
        const keys = [fm.nameNorm, fm.selNorm.length >= 4 ? fm.selNorm : ''].filter(Boolean).sort((a, b) => b.length - a.length);
        if (!keys.some(k => t.includes(k))) continue;
        out.push(fm.name);
        for (const k of keys) t = t.split(k).join('#');
      }
      return out;
    };
    const themeSet = new Set([cfg.paths?.themeCSS].flat().filter(Boolean).map(p => join(ROOT, p)));
    const maxNest  = cfg.scopeMaxNestPerFile ?? 8;
    const declared = new Map();
    for (const [name, p] of Object.entries(cfg.componentFiles ?? {})) for (const f of [p].flat()) declared.set(join(ROOT, f), name);
    let _pairing = null;
    try { _pairing = (await (await import('./component-locator.mjs')).loadLocator(ROOT, cfg)).pairing(); } catch { /* the names alone */ }
    const ownerOf = (f) => {
      if (declared.has(f)) return declared.get(f);
      const paired = _pairing?.ownersOf(f).find((n) => universe.includes(n));
      if (paired) return paired;
      const parts = relative(ROOT, f).replace(/\\/g, '/').split('/');
      let base = parts.at(-1).replace(/\.[^.]+$/, '');
      if (/^index$/i.test(base) && parts.length > 1) base = parts.at(-2);
      const b = _norm(base);
      return uForms.find(fm => fm.nameNorm.length >= 3 && b.endsWith(fm.nameNorm))?.name ?? null;
    };
    // Per component, the components its own source files use.
    const children = new Map();
    for (const f of allSourceFiles()) {
      if (themeSet.has(f) || isTestFile(f, { root: ROOT })) continue;   // a central token file or a test: not a component's own
      const owner = ownerOf(f);
      if (!owner) continue;                                // a page or a shared file joins nothing
      let t; try { t = readFileSync(f, 'utf8'); } catch { continue; }
      // A native element (<button>, type="button") is not the DS component of that name.
      t = t.replace(/<\/?[a-z]+(?![\w-])/g, ' ').replace(/\btype\s*=\s*["'][a-z]+["']/g, ' ');
      const used = _mentionsIn(t).filter(c => c !== owner);
      if (!used.length || used.length > maxNest) continue;   // skip aggregates
      children.set(owner, new Set([...(children.get(owner) ?? []), ...used]));
    }
    const inScope = new Set(_chosenNames);
    for (const queue = [..._chosenNames]; queue.length; ) {
      for (const c of children.get(queue.shift()) ?? []) if (!inScope.has(c)) { inScope.add(c); _autoAdded.push(c); queue.push(c); }
    }
    _scopeNames.length = 0; _scopeNames.push(...inScope);
  }
  // The checks that run as scripts of their own write the hand-back patch (handback.mjs): a scoped run's patch holds
  // only its components, as its report does.
  if (_scopeNames.length) process.env.DESIGN_SYSTEM_ENGINE_HANDBACK_SCOPE = _scopeNames.join(',');
  else delete process.env.DESIGN_SYSTEM_ENGINE_HANDBACK_SCOPE;
  // A component asked for that is in neither the Figma data nor the code (no file named for it, no element with its
  // class): nothing about it can be checked, and the run says so rather than passing it.
  const _foundNowhere = [];
  if (_chosenNames.length) {
    const known = new Set();
    for (const f of [SNAP_STRUCT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json']) {
      try { const j = JSON.parse(readFileSync(join(ROOT, f), 'utf8')); for (const k of Object.keys(j.components ?? j)) if (!k.startsWith('_')) known.add(_norm(k)); } catch { /* not captured */ }
    }
    const files = allSourceFiles();
    const bases = files.map((f) => { const parts = relative(ROOT, f).replace(/\\/g, '/').split('/'); let b = parts.at(-1).replace(/\.[^.]+$/, ''); if (/^index$/i.test(b) && parts.length > 1) b = parts.at(-2); return _norm(b); });
    let classes = null;
    const classSet = () => classes ??= new Set([...files, ...[cfg.paths?.themeCSS].flat().filter((p) => p && !/^https?:/.test(p)).map((p) => join(ROOT, p))].flatMap((f) => {
      let t; try { t = readFileSync(f, 'utf8'); } catch { return []; }
      return [...t.matchAll(/(?:^|[\s,{>+~(])\.(-?[A-Za-z_][\w-]*)|class(?:Name)?\s*=\s*["'`]([^"'`]*)["'`]/g)].flatMap((m) => (m[1] ? [m[1]] : m[2].split(/\s+/)));
    }).map(_norm));
    for (const n of _chosenNames) {
      const k = _norm(n);
      if (known.has(k) || cfg.componentSelectors?.[n] || cfg.componentFiles?.[n] || (k.length >= 3 && bases.some((b) => b.endsWith(k))) || classSet().has(k) || classSet().has(_norm(_selOf(n)))) continue;
      _foundNowhere.push(n);
    }
    if (_foundNowhere.length) console.log(C.yellow(`\n⚠️  ${_foundNowhere.join(', ')}: in neither the Figma data nor the code (no file named for ${_foundNowhere.length === 1 ? 'it' : 'them'}, no element with ${_foundNowhere.length === 1 ? 'its' : 'their'} class), so nothing about ${_foundNowhere.length === 1 ? 'it' : 'them'} was checked.`));
  }
  const _scopeForms = _scopeNames.map(name => ({
    name,
    nameNorm: _norm(name),
    selNorm:  _norm(_selOf(name)),
  }));
  const _fileScopeCache = new Map();
  function _fileHasScope(file) {
    if (_fileScopeCache.has(file)) return _fileScopeCache.get(file);
    let t = '';
    try { t = readFileSync(file, 'utf8').toLowerCase().replace(/[^a-z0-9]/g, ''); } catch { /* unreadable */ }
    const has = _scopeForms.some(f => (f.nameNorm && t.includes(f.nameNorm)) || (f.selNorm.length >= 4 && t.includes(f.selNorm)));
    _fileScopeCache.set(file, has);
    return has;
  }
  const _ANSI    = /\x1b\[[0-9;]*m/g;
  const _FILE_RE = /([\w./-]+\.(?:vue|css|scss|less|ts|tsx|js|jsx|html))(?::\d+)?/i;
  function _lineInScope(plain) {
    // A line that names components belongs to them; one that names none (a token, a shared rule) belongs
    // to the scope when the file it points at mentions a component in scope.
    const named = _mentionsIn(plain);
    if (named.length) return named.some(c => _scopeNames.includes(c));
    const fm = _FILE_RE.exec(plain);
    if (fm) { const f = fm[1]; if (_fileHasScope(join(ROOT, f)) || _fileHasScope(f)) return true; }
    return false;
  }
  // Filter one gate's output to the chosen components. Per-item findings are INDENTED
  // (every gate formats sub-items that way); flush-left lines are headers/counts/prose
  // and are always kept. Drop indented items that belong to another component, and flip
  // a gate to pass only when we actually removed out-of-scope items and none of the
  // in-scope items still fail - so a real in-scope failure or a header-only failure stays red.
  function scopeFilter(result) {
    if (!_scopeForms.length) return result;
    const kept = [], dropped = [];
    let keptItemFail = false;
    for (const line of result.lines || []) {
      const plain  = String(line).replace(_ANSI, '');
      const isItem = /^\s+\S/.test(plain);
      if (isItem && !_lineInScope(plain)) { dropped.push(line); continue; }
      kept.push(line);
      if (isItem && /🚨|❌/.test(plain)) keptItemFail = true;
    }
    const lines = [...kept];
    if (dropped.length) lines.push(C.dim(`   … ${dropped.length} finding(s) outside ${_scopeNames.join(', ')} - not audited in this scoped run`));
    let pass = result.pass;
    if (!result.pass && !result.planLimited && !keptItemFail && dropped.length > 0) {
      pass = true;
      lines.push(C.dim(`   ↳ all failing items were outside ${_scopeNames.join(', ')}; gate passes for this scoped run`));
    }
    return { ...result, pass, lines };
  }

  // The gate scripts tag their lines with their own old numbers ("[15] No snapshot found", "Gate [17] skipped");
  // the report numbers its gates 1 to 25, so a line never carries another number.
  const legacyFree = (l) => (typeof l !== 'string' ? l : l
    .replace(/Gate \[\d+[a-z]?\] skipped/g, 'skipped')
    .replace(/^((?:\s|\x1b\[[0-9;]*m)*)⏭\s+⏭/u, '$1⏭')                      // one skip mark, not two
    .replace(/^((?:\s|\x1b\[[0-9;]*m)*(?:✅|❌|⚠️|ℹ️|⏭|🚧)\s+)\[(?:\d+[a-z]?|[a-z][a-z-]*)\]\s+/u, '$1')   // a script's own tag: [15], [docs-truth]
    .replace(/^((?:\s|\x1b\[[0-9;]*m)*)✅(\s+.*\bskipped\b)/u, '$1⏭$2'));                         // skipped is not a pass
  // A warning or failure count of zero ("⚠️  NEW SKIP  0", "❌ FAIL  0") says nothing: it is left out.
  const zeroCount = (l) => typeof l === 'string' && /^(?:\s|\x1b\[[0-9;]*m)*(?:⚠️|❌)\s+[A-Z][A-Z ?-]*?\s+0(?:\/0)?(?:\s|\x1b|$)/u.test(l);
  function addGate(label, result) {
    const r = scopeFilter(result);
    if (Array.isArray(r.lines)) r.lines = r.lines.map(legacyFree).filter((l) => !zeroCount(l));
    // A check whose every part was skipped read nothing: it is not run, never a pass. Its first skip says why.
    const said = (r.lines ?? []).map((l) => String(l).replace(/\x1b\[[0-9;]*m/g, '').trim()).filter(Boolean);
    if (r.pass && !r.planLimited && !r.notRun && said.some((l) => /^⏭/.test(l)) && !said.some((l) => /^(✅|❌|⚠️|📸)/.test(l) || /[✓✗]/.test(l))) {
      r.planLimited = true; r.readNothing = true;
      r.notRun = said.find((l) => /^⏭/.test(l)).replace(/^⏭\s*(SKIPPED\s*-\s*)?/i, '').replace(/\s*[-—]\s*skipped\.?$/i, '').trim();
    }
    // planLimited gates are neutral - they don't block the audit
    if (!r.pass && !r.planLimited) anyFail = true;
    gates.push({ n: gates.length + 1, label, ...r });
    // How many times the gate found something this run, counted for the project (check-fires.mjs): its finding lines when
    // it fails, 0 when it passes, nothing when it read nothing.
    if (!r.notRun && !r.readNothing) {
      const found = (r.lines ?? []).map((l) => String(l).replace(/\x1b\[[0-9;]*m/g, '').trim()).filter((t) => t && !/^─/.test(t) && !/✓|^(✅|ℹ️|➡️|✋|⏭)/.test(t)).length;
      noteGate(label, r.pass ? 0 : Math.max(1, found));
    }
  }

  // Inline gates - compute upfront so they can be combined
  const _g1 = computeGate1();
  const _g5 = computeGate5();
  const _g6 = computeGate6();
  const _g7 = computeGate7();

  // Accessibility gate args: forward the --component scope and --a11y verbosity so the
  // audit's a11y advisory covers the same components the user scoped the run to.
  const A11Y_JSON = join(ROOT, OUT_DIR, 'a11y.json');
  // This run's result is written beside the last one and takes its place only when it measured something
  // (a11y-check.mjs → keepA11yResult): a check that could not run (no browser, stopped at its limit, nothing to open)
  // leaves the last good result, with its own date, for the control center and the next run, never nothing.
  // What this run reports reads A11Y_NOW: this run's result, or none.
  const A11Y_RUN = join(ROOT, OUT_DIR, 'a11y.run.json');
  try { unlinkSync(A11Y_RUN); } catch { /* not there */ }
  let A11Y_NOW = A11Y_RUN, a11yKept = null;
  // Building a component: every accessibility line is listed element by element, as it is part of building it.
  // axe-core's rules and the hover, focus and pressed states run in every accessibility check: --no-axe, --no-states leave one out.
  // The accessibility check keeps its own time: it grows with the pages and the control center's components, and a check
  // stopped by it keeps what it found. Killed at a gate's limit, it kept nothing, and the control center never had its results.
  // So the gate waits for it, a little past the longest it may take; inside a git hook a commit never waits past the
  // gate's limit, and the check is given that limit as its own.
  const hookRun = !!process.env.GIT_INDEX_FILE || process.argv.includes('--hook');
  const { LIMIT_CAP_SEC: A11Y_CAP_SEC } = await import('./a11y-check.mjs');
  const a11yWaitMs = hookRun ? GATE_TIMEOUT_MS : Math.max(GATE_TIMEOUT_MS, ((Number(cfg.a11y?.timeoutSec) || A11Y_CAP_SEC) + 180) * 1000);
  const a11yArgs = [...SCOPE_COMPONENTS.flatMap((c) => ['--component', c]), ...(process.argv.includes('--a11y') || (cfg.build === true && SCOPE_COMPONENTS.length) ? ['--a11y'] : []),
    ...['--no-axe', '--no-states', '--fresh'].filter((f) => process.argv.includes(f)), '--json-out', A11Y_RUN,
    ...(hookRun ? ['--time-limit', String(Math.max(10, GATE_TIMEOUT_MS / 1000 - 90))] : [])];

  // Code capture: the code side read once per run (code-capture.mjs), the mirror of the Figma
  // capture. Cached by content, so an unchanged project reuses it at once. Gates that need facts
  // only the capture has (the browser reading, rendered nesting) read the snapshot, and Gate [18]
  // reports its coverage. ds-config.json → codeReading.capture: "off" skips it. Never fails the audit.
  // Inside a git hook (pre-commit sets GIT_INDEX_FILE; pass --hook from any other hook) the capture
  // is static only, so a commit never waits for the browser; codeReading.hookBrowser: true opts in.
  timing.mark('before the code capture (config, Figma data)');
  if (cfg.codeReading?.capture !== 'off') {
    const inHook = !!process.env.GIT_INDEX_FILE || process.argv.includes('--hook');
    // A time limit (codeReading.timeoutSec, default 120): past it the gates start with their own
    // readings, and a snapshot that no longer matches the code is ignored by every gate anyway.
    const budget = Math.max(10, Number(cfg.codeReading?.timeoutSec) || 120) * 1000;
    try {
      const { captureCode } = await import('./code-capture.mjs');
      let timer;
      await Promise.race([
        captureCode(ROOT, cfg, { browser: !inHook || cfg.codeReading?.hookBrowser === true }),
        new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('capture time limit')), budget); timer.unref?.(); }),
      ]).finally(() => clearTimeout(timer));
    } catch (e) { /* the gates keep their own readings; Gate [17] says the capture is missing */ }
  }

  timing.mark('code capture');
  // Which source is right (truth.mjs): the team's own when it wrote one, else worked out from what says which side was
  // copied from which, and kept for every part of this run that says who changes a difference. Nobody is asked.
  try { await (await import('./truth-clues.mjs')).workOutTruth(ROOT, cfg); } catch { /* Figma's default, said as such */ }
  // Result files some gates write for the report tables. Removed first, so a gate that stops early
  // leaves no table rather than the previous run's rows.
  // The last run's results go, so a gate that does not run this time cannot be read as if it had. A run that
  // only looks leaves them: taking a person's files away is a change like any other (read-only.mjs).
  for (const f of ['component-prop-result.json', PROJECT.checkResult.now]) removeInProject(ROOT, f);

  // Subprocess gates. The file-reading gates launch concurrently. The two browser gates each start a
  // Chrome, so they run one after the other, beside the rest: two browsers competing with thirty
  // processes for the CPU is what makes a slow machine time out.
  const browserGates = (async () => [await runScriptAsync('rendered-check.mjs'), !ONLY || ONLY.a11y ? await runScriptAsync('a11y-check.mjs', a11yArgs, a11yWaitMs) : null])();
  const [rParity, rStructure, rBound, rIsolation, rVisual, rState, rExemption, rMode, rNaming, rPseudo, rIcon, rStateBinding, rStateVar, rIconSlot, rComponentSlot, rFormControl, rHtmlStructure, rTransition, rIconFreshness, rCoverage, rMotion, rEffect, rContainment, rCompProp, rCompose, rTemplateCompose, rStateOpacity, rIconInv, rScreenEl, rDocsTruth, rReimpl, rCase] = await Promise.all([
    runScriptAsync('parity-check.mjs', ['--json']),
    runScriptAsync('structure-check.mjs'),
    runScriptAsync('bound-check.mjs'),
    runScriptAsync('subcomponent-isolation-check.mjs'),
    runScriptAsync('visual-regression-check.mjs'),
    runScriptAsync('state-check.mjs'),
    runScriptAsync('exemption-check.mjs'),
    runScriptAsync('mode-completeness-check.mjs'),
    runScriptAsync('naming-check.mjs'),
    runScriptAsync('pseudo-element-check.mjs'),
    runScriptAsync('icon-check.mjs'),
    runScriptAsync('state-binding-check.mjs'),
    runScriptAsync('component-selector-check.mjs'),
    runScriptAsync('icon-slot-check.mjs'),
    runScriptAsync('component-slot-check.mjs'),
    runScriptAsync('form-control-check.mjs'),
    runScriptAsync('html-structure-check.mjs'),
    runScriptAsync('transition-check.mjs'),
    runScriptAsync('icon-freshness-check.mjs'),
    runScriptAsync('coverage-check.mjs'),
    runScriptAsync('motion-check.mjs'),
    runScriptAsync('effect-check.mjs'),
    runScriptAsync('container-containment-check.mjs'),
    runScriptAsync('component-prop-check.mjs'),
    runScriptAsync('component-composition-check.mjs'),
    runScriptAsync('template-composition-check.mjs'),
    runScriptAsync('state-opacity-check.mjs'),
    runScriptAsync('icon-inventory-check.mjs'),
    runScriptAsync('screen-element-check.mjs'),
    runScriptAsync('docs-truth-check.mjs'),
    runScriptAsync('reimplementation-check.mjs'),
    runScriptAsync('case-check.mjs'),
  ]);
  timing.mark('file-reading gates');
  const [rRendered, rA11y] = await browserGates;
  timing.mark('browser gates, after the others');
  if (rA11y) { const { keepA11yResult } = await import('./a11y-check.mjs'); a11yKept = keepA11yResult(A11Y_RUN, A11Y_JSON); if (a11yKept.replaced) A11Y_NOW = A11Y_JSON; }
  // What that check's pass is about: the component files it read, by content (checked-files.mjs). A push that sends
  // one of them changed since is reading a pass about the file as it used to be, and the hook asks for it again.
  if (rA11y && rA11y.status === 0) {
    try {
      const { keepPass, CHECKED_FILE } = await import('./checked-files.mjs');
      const at = join(ROOT, OUT_DIR, CHECKED_FILE);
      let record = {}; try { record = JSON.parse(readFileSync(at, 'utf8')); } catch { /* the first pass writes it */ }
      const read = (rel) => { try { return readFileSync(join(ROOT, rel), 'utf8'); } catch { return null; } };
      // The component files the project names: what the accessibility run is about, and the files a push would send.
      const seen = [...new Set(Object.values(cfg.componentFiles ?? {}).flat().map((f) => slashed(f)))].filter(Boolean);
      mkdirSync(dirname(at), { recursive: true });
      writeFileSync(at, JSON.stringify(keepPass(record, 'accessibility', seen, read), null, 1) + '\n');
    } catch { /* the run says what it found all the same */ }
  }

  // Accessibility: advisory by default; a11yStrict promotes any finding to a hard fail.
  // Set the fail flag BEFORE the gate summary so the verdict stays consistent; the a11y detail
  // prints in the advisory section further below (or a clean ⏭ when there is no browser).
  if (cfg.a11yStrict === true && rA11y && rA11y.status === 1) anyFail = true;

  timing.mark('report: gates into results');
  // ── Freshness ─────────────────────────────────────────────────────────────────
  addGate('Data is up to date  (Figma snapshots & build output are current)',
    combineGates(_g1, _g7));
  addGate('Figma frame unchanged  (live frame vs saved reference screenshot)',
    parseGate9(rVisual));

  timing.mark('report: Freshness');
  // ── Token integrity ───────────────────────────────────────────────────────────
  addGate('Token values  (color · sizing · typography · breakpoints · text)',
    parseGate2(rParity));
  addGate('Tokens used in screens exist in CSS  (every token bound in a DS screen has a CSS variable)',
    parseGate4(rBound));
  addGate('Every mode is covered  (tokens adapt across light/dark and all configured modes)',
    parseGeneric(rMode, S['mode-completeness-check.mjs']));
  addGate('Exception lists are valid  (no stale or overly broad entries)',
    parseGeneric(rExemption, S['exemption-check.mjs']));
  addGate('No invented CSS variables  (every CSS variable traces back to a Figma token)',
    parseGeneric(rNaming, S['naming-check.mjs']));
  addGate('Docs tell the truth  (a doc of the system references only tokens & vars that exist)',
    parseGeneric(rDocsTruth, S['docs-truth-check.mjs']));
  addGate('No invented text casing  (no text-transform the DS/Figma does not define)',
    parseGeneric(rCase, S['case-check.mjs']));
  // Local reimplementation: a screen that hand-builds a DS component (a locally-styled <button>)
  // instead of using it. Opt-in via ds-config.json → reimplementationSurfaces[]; advisory unless
  // reimplementationStrict. code → Figma direction, complements the naming/docs anti-invention gates.
  addGate('No hand-built DS components  (screens use the DS component, not a local look-alike)',
    parseGeneric(rReimpl, S['reimplementation-check.mjs']));

  timing.mark('report: Token integrity');
  // ── CSS quality ───────────────────────────────────────────────────────────────
  addGate('Clean CSS  (no unused variables · no values that contradict Figma · safe containment)',
    combineGates(_g5, _g6, parseGeneric(rContainment, S['container-containment-check.mjs'])));
  addGate('Nested components keep their own styles  (no parent rule overrides a child component)',
    parseGate8(rIsolation));

  timing.mark('report: CSS quality');
  // ── Structure ─────────────────────────────────────────────────────────────────
  addGate('Structure  (height · spacing · base-rule variable bindings)',
    parseGate3(rStructure));
  addGate('All states are built  (each state implemented · correct selector · variable in the right rule)',
    combineGates(parseGeneric(rState, S['state-check.mjs']), parseGeneric(rStateBinding, S['state-binding-check.mjs']), parseGeneric(rStateVar, /CORRECT|MISMATCH/), parseGeneric(rStateOpacity, S['state-opacity-check.mjs'])));
  // The component-prop and composition gates only make sense for a component FRAMEWORK codebase
  // (Vue/React with declared props and instance nesting). A DS *consumer* that implements the
  // components as CSS classes + markup (a plain-HTML plugin, say) has no prop-components for them
  // to match, so every DS component reports "no code file" and the gates hard-fail the whole run
  // for a codebase they don't apply to. Let such a project opt out with
  // `ds-config.json → frameworkComponents: false`; the gates then SKIP (neutral, like the opt-in
  // motion/effect gates) instead of failing. Composition also skips when its snapshot was never
  // captured (opt-in, exit 2) rather than counting as a failure.
  const parseComponentFrameworkGate = (r, re) => {
    const skip = frameworkGateSkipReason(cfg.frameworkComponents, r.status);
    return skip ? { pass: true, planLimited: true, why: skip, lines: [C.yellow('⏭ SKIPPED - ' + skip)] } : parseGeneric(r, re);
  };
  // frameworkComponents:false + htmlRealization → the prop check runs in HTML-realization mode
  // (each Figma property must map to a code artifact) instead of being skipped. Parse its output
  // rather than collapsing the gate to SKIPPED.
  addGate('Component props match Figma  (names, defaults, variant options & slots vs code)',
    (cfg.frameworkComponents === false && cfg.htmlRealization)
      ? parseGeneric(rCompProp, /REALIZED|UNREALIZED|UNMAPPED|VIA STATE|named differently from the rest/)
      : parseComponentFrameworkGate(rCompProp, /OK|MISSING|NAME|VALUE|SLOT|NO FILE|RENAME|named differently from the rest/));
  addGate('Sub-components match Figma  (the sub-components Figma nests are the ones the code uses)',
    (cfg.frameworkComponents === false && cfg.htmlRealization)
      ? parseGeneric(rCompose, /OK|MISSING|SKIP/)
      : parseComponentFrameworkGate(rCompose, /OK|MISSING|NO FILE|EXTRA/));
  // Template / page composition: one level ABOVE the component - does each template frame's code
  // compose the components Figma composes? Opt-in via ds-config.json → templates[]; a no-op PASS
  // otherwise. MISSING is advisory unless templateCompositionStrict; NO FILE always fails.
  addGate('Templates compose the right components  (each template/page uses the components Figma composes)',
    parseGeneric(rTemplateCompose, S['template-composition-check.mjs']));

  timing.mark('report: Structure');
  // ── Markup ────────────────────────────────────────────────────────────────────
  addGate('Markup  (ids · component classes · icon references · every DS screen control is built)',
    combineGates(parseGeneric(rHtmlStructure, S['html-structure-check.mjs']), parseGeneric(rScreenEl, S['screen-element-check.mjs'])));
  addGate('Required pieces are in place  (icon slots · component slots · form controls)',
    combineGates(parseGeneric(rIconSlot, S['icon-slot-check.mjs']), parseGeneric(rComponentSlot, S['component-slot-check.mjs']), parseGeneric(rFormControl, S['form-control-check.mjs'])));
  addGate('Icons  (symbol markup · path data · live Figma check · every Figma icon is in the code)',
    combineGates(parseGeneric(rPseudo, S['pseudo-element-check.mjs']), parseGeneric(rIcon, S['icon-check.mjs']), parseGeneric(rIconFreshness, S['icon-freshness-check.mjs']), parseGeneric(rIconInv, S['icon-inventory-check.mjs'])));

  timing.mark('report: Markup');
  // ── Animation & motion (Motion / Shadows are opt-in - no-op unless configured) ──
  addGate('Transitions  (duration · easing · property per DS selector)',
    parseGeneric(rTransition, S['transition-check.mjs']));
  addGate('Motion  (easing & duration variables → CSS)',
    parseGeneric(rMotion, S['motion-check.mjs']));
  addGate('Shadows  (Figma effect styles → CSS box-shadow)',
    parseGeneric(rEffect, S['effect-check.mjs']));

  timing.mark('report: Animation & motion');
  // ── Rendered output & self-check ────────────────────────────────────────────────
  addGate('Renders correctly in a browser  (real computed styles vs the DS spec)',
    parseGeneric(rRendered, S['rendered-check.mjs']));
  addGate('What this audit actually checked  (which DS components & states are covered)',
    parseGeneric(rCoverage, S['coverage-check.mjs']));

  // --only: the gates the person asked for, under their own numbers; the rest neither shown nor counted.
  if (ONLY) {
    const keep = gates.filter((g) => ONLY.gates.has(g.n));
    gates.length = 0;
    gates.push(...keep);
    anyFail = keep.some((g) => !g.pass && !g.planLimited) || (ONLY.a11y && cfg.a11yStrict === true && !!rA11y && rA11y.status === 1);
  }

  timing.mark('report: Rendered output & self-check');
  // ── Kept on purpose (kept.mjs): the differences the team decided to keep never fail the run ──
  const _keptDecisions = readKept(ROOT);
  const _keptInGates = keepInGates(gates, _keptDecisions);
  // What was kept out of a piece of advice, which is no finding of a gate: each part that reads its own kept notes adds
  // the ones it met here, so the report never says of one still there that it is no longer found.
  const _keptAside = new Set();
  if (_keptInGates.length) anyFail = gates.some((g) => !g.pass && !g.planLimited) || ((!ONLY || ONLY.a11y) && cfg.a11yStrict === true && !!rA11y && rA11y.status === 1);

  timing.mark('report: Kept on purpose');
  // ── A check new to the project starts as advice (check-trust.mjs advisoryFirst) ──────────────────────────────────
  // What a check the project has not run before finds on its first run fails nothing; each finding binds once it is
  // fixed, and one it had not found fails at once. design-system-engine-checks.json says which checks the project has
  // run and what each still has open: read on every run, written on a full run when it changes (commit it).
  let _checksRecord = null, _checksChanged = false, _checksFirst = false;
  if (cfg.advisoryFirst !== false) try {
    const ct = await import('./check-trust.mjs');
    const _had = ct.readChecks(ROOT), af = ct.advisoryFirst(gates, _had);
    _checksFirst = !_had;
    const asAdvice = new Set(af.advisory.map((a) => a.label));
    for (const g of gates) if (asAdvice.has(g.label) && !g.pass && !g.planLimited) g.advisoryFirst = af.advisory.find((a) => a.label === g.label);
    if (asAdvice.size) anyFail = gates.some((g) => !g.pass && !g.planLimited && !g.advisoryFirst) || ((!ONLY || ONLY.a11y) && cfg.a11yStrict === true && !!rA11y && rA11y.status === 1);
    // Created only when the team adopts the checks (--baseline), so a question never leaves a new file in the project;
    // kept up to date by every full run after that.
    if (!ONLY && !_scopeNames.length && af.changed && (_had || process.argv.includes('--baseline'))) { _checksRecord = af.record; _checksChanged = true; }
  } catch { /* every check binds, as before */ }
  // ── Adoption baseline / ratchet (feature #2) ────────────────────────────────────
  // Let a real (imperfect) codebase adopt the audit without either a wall of red or turning gates
  // off. The baseline records today's failing gates as ACCEPTED DEBT: they no longer fail the run,
  // but any gate NOT in the baseline that fails is a real regression and still fails. Debt only
  // ratchets down. Gate-level, deterministic, opt-in. Off by default (no file, no baseline).
  //   node audit.mjs --baseline   → capture the current failing gates as the baseline (commit it)
  //   node audit.mjs --baseline --findings → the same, per ❌ line (each finding accepted on its own)
  //   node audit.mjs              → enforce: debt is tolerated, regressions fail, ratchets surfaced
  //   --no-baseline / ds-config baseline.enabled:false → ignore any baseline file
  const BASELINE_OFF  = process.argv.includes('--no-baseline') || cfg.baseline?.enabled === false;
  const BASELINE_PATH = join(ROOT, cfg.baseline?.path ?? newPath('baseline'));
  const BASELINE_READ = join(ROOT, cfg.baseline?.path ?? projectPath(ROOT, 'baseline'));
  let baselineInfo = null;
  if (!BASELINE_OFF && process.argv.includes('--baseline')) {
    // --match <words>: only the findings that name them (the radius, not the rest), added to the file.
    const match = process.argv.includes('--match') ? (await import('./known-flags.mjs')).matchWords(process.argv.slice(2)) : null;
    const perFinding = process.argv.includes('--findings') || !!match?.length;
    const written = writeBaseline(BASELINE_PATH, gates, { findings: perFinding, merge: _scopeNames.length > 0, match, from: BASELINE_READ, by: (await import('./decided-by.mjs')).decidedBy(ROOT), reason: _argValue('--reason'), owner: _argValue('--owner') });
    baselineInfo = { mode: 'write', written, path: BASELINE_PATH, perFinding };
    anyFail = false;   // capturing the baseline is not a failing run
  } else if (!BASELINE_OFF) {
    const baseLabels = loadBaselineLabels(BASELINE_READ);
    if (baseLabels) {
      // With --only, the accepted debt of the gates that did not run is neither stale nor fixed: it is left out.
      const inRun = (label) => !ONLY || gates.some((g) => g.label === label);
      const inRunKey = (k) => !ONLY || gates.some((g) => String(k).startsWith(`${g.label.replace(/\s{2}\(.*$/, '').trim()} :: `));
      const accepted = loadBaselineFindings(BASELINE_READ);
      const cls = classifyBaseline(gates, baseLabels.filter(inRun), accepted ? accepted.filter(inRunKey) : accepted);
      baselineInfo = { mode: 'enforce', ...cls, unexplained: await (await import('./baseline.mjs')).unexplainedDebt(BASELINE_READ) };
      // Re-derive the verdict: accepted debt no longer fails; only regressions do. Preserve the
      // one non-gate contribution (a11yStrict, folded into anyFail above).
      const a11yHardFail = cfg.a11yStrict === true && rA11y && rA11y.status === 1;
      anyFail = a11yHardFail || cls.gateFail;
      const debtSet = new Set(cls.debt);
      for (const g of gates) if (debtSet.has(g.label) && !g.pass && !g.planLimited) g.baselined = true;
    }
  }

  // Everything the report prints from here is also kept, so the next run can say what changed.
  const _reportLines = [];
  const _log = console.log;
  let _mute = false;
  console.log = (...a) => { if (_mute) return; _reportLines.push(a.map(String).join(' ')); _log(...a); };
  // --only: a section of the report shows only when its part was asked for (the system's advice, or accessibility).
  const _section = (part) => { _mute = !!ONLY && !(part === 'a11y' ? ONLY.a11y : ONLY.parity); };
  const _a11yCount = { static: null };

  timing.mark('report: Adoption baseline / ratchet');
  // ── Final report ──────────────────────────────────────────────────────────────
  console.log('\n' + C.bold('─'.repeat(WIDTH)));
  console.log(C.bold(`  PARITY AUDIT  ·  ${today}`));
  if (_scopeNames.length) {
    console.log(C.bold(C.yellow(`  SCOPED TO: ${_chosenNames.join(', ')}`)));
    if (_autoAdded.length) console.log(C.dim(`  + nested components pulled in: ${[...new Set(_autoAdded)].join(', ')}`));
    console.log(C.dim('  Findings outside these components are hidden and do not fail the run.'));
  }
  if (ONLY) {
    console.log(C.bold(C.yellow(`  ONLY: ${onlyWords(ONLY, ONLY_LABELS)}`)));
    console.log(C.dim('  Nothing else was checked in this run. Run without --only for the whole system.'));
  }
  console.log(C.bold('─'.repeat(WIDTH)) + '\n');

  const planLimitedGates = [];
  gates.forEach((g, i) => {
    let icon;
    if (g.planLimited) { icon = C.yellow('⏭ '); planLimitedGates.push(g.n); }
    else if (g.baselined || g.advisoryFirst) icon = C.yellow('⚠️ ');
    else icon = g.pass ? C.green('✅') : C.red('❌');
    console.log(`${icon}  [${g.n}] ${C.bold(g.label)}`);
    if (g.baselined) console.log(C.yellow('       baselined - accepted adoption debt (not a regression). Fix it, then re-run --baseline to lock it in.'));
    if (g.advisoryFirst) console.log(C.yellow(`       new to this project, so advice for now: ${g.advisoryFirst.whole ? 'it fails nothing until it passes once' : `${g.advisoryFirst.open.length} of what it found on its first run ${g.advisoryFirst.open.length === 1 ? 'is still open and fails' : 'are still open and fail'} nothing; each binds once fixed, and anything new fails`}.`));
    // A zero count on a fail line ("❌ FAIL  0") says nothing failed: it is left out.
    for (const line of g.lines || []) if (!ZERO_FAIL.test(String(line).replace(/\x1b\[[0-9;]*m/g, '').trim())) console.log(`       ${line}`);
    console.log();
  });

  timing.mark('report: Final report');
  // ── PARITY (Figma ↔ code): the two true-parity tables (variables + props) ──────
  // Rendered DIRECTLY from the gates' structured result JSON, not from their `lines`
  // (the per-gate line pipeline trims/filters and would mangle column alignment).
  (function printParity() {
    const read = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return null; } };
    const ANSI = /\x1b\[[0-9;]*m/g;
    const w = (s) => String(s ?? '').replace(ANSI, '').length;
    const table = (headers, rows, cap = 60) => {   // rows: { cells: string[], ok: boolean }
      const shown = rows.slice(0, cap);
      const cols = headers.map((h, i) => Math.max(w(h), ...shown.map(r => w(r.cells[i]))));
      const out = ['  ' + C.dim(headers.map((h, i) => h.padEnd(cols[i])).join('  '))];
      for (const r of shown)
        out.push('  ' + r.cells.map((c, i) => String(c ?? '').padEnd(cols[i])).join('  ') + '  ' + (r.ok ? C.green('✓') : C.red('✗')));
      if (rows.length > cap) out.push(C.dim(`  … ${rows.length - cap} more`));
      return out;
    };

    // A props gate the project opted out of (frameworkComponents:false) shows no props table.
    const propsSkipped = cfg.frameworkComponents === false && !cfg.htmlRealization;
    const shown = (name) => !ONLY || gates.some((g) => g.label.startsWith(name));
    const props  = propsSkipped || !shown('Component props match Figma') ? null : read('component-prop-result.json');
    const parity = shown('Token values') ? read(PROJECT.checkResult.now) : null;
    if (!props && !(parity?.fail?.length || parity?.aliasFail?.length || parity?.passList?.length)) return;

    console.log(C.bold('─'.repeat(WIDTH)));
    console.log(C.bold('  PARITY  ·  Figma ↔ code'));
    console.log(C.bold('─'.repeat(WIDTH)));

    if (props?.rows?.length) {
      console.log('\n  ' + C.bold('PROPS') + C.dim('  (component properties)'));
      const rows = props.rows.map(r => ({
        cells: [(r.component ? r.component + '/' : '') + r.figmaProp, r.figmaValue, r.codeProp, r.codeValue],
        ok: r.status === 'match',
      }));
      for (const l of table(['FIGMA PROP', 'FIGMA VALUE', 'CODE PROP', 'CODE VALUE'], rows)) console.log(l);
      console.log(C.dim(`  ✓ ${props.summary?.match ?? 0} match   ✗ ${props.summary?.diverged ?? 0} diverge`));
    } else if (props) {
      // Empty snapshot: not a pass, just nothing captured.
      console.log('\n  ' + C.bold('PROPS') + C.dim('  (component properties)'));
      console.log('  ' + C.yellow('not verified - the props snapshot is empty (capture it via the Figma plugin)'));
    }

    if (parity) {
      const vRows = [];
      for (const f of parity.fail ?? [])
        vRows.push({ cells: [f.token ?? '', f.mode ?? '-', f.figma ?? '(bound)', f.css ?? 'not in code'], ok: false });
      for (const a of parity.aliasFail ?? [])
        vRows.push({ cells: [a.token ?? '', a.mode ?? '-', (a.figmaChain ?? []).join(' → '), (a.cssChain ?? []).join(' → ') || 'hardcoded'], ok: false });
      const matchCount = (parity.passList ?? []).length;
      if (vRows.length || matchCount) {
        console.log('\n  ' + C.bold('VARIABLES') + C.dim('  (design tokens)'));
        if (vRows.length) for (const l of table(['VARIABLE', 'MODE', 'FIGMA', 'CODE'], vRows)) console.log(l);
        console.log(C.dim(`  ✓ ${matchCount} match   ✗ ${vRows.length} diverge`));
      }
    }
    console.log();
  })();

  timing.mark('report: PARITY');
  // ── Summary table ─────────────────────────────────────────────────────────────
  // Plain-English gate names for the summary table. MUST stay 1:1 with the addGate() calls above,
  // in the same order (sync-docs.mjs asserts GATE_PLAIN.length === the gate count, so a drift fails
  // the docs check instead of silently shifting the labels).
  const GATE_PLAIN = [
    // Up to date
    'Data is up to date',
    'Figma frame unchanged',
    // Token integrity
    'Token values match Figma',
    'Tokens used in screens exist in CSS',
    'Every mode is covered',
    'Exception lists are valid',
    'No invented CSS variables',
    'Docs tell the truth',
    'No invented text casing',
    'No hand-built DS components',
    // Clean CSS
    'Clean CSS',
    'Nested components keep their own styles',
    // Structure
    'Structure matches (height, spacing, corners)',
    'All states are built',
    'Component props match Figma',
    'Sub-components match Figma',
    'Templates compose the right components',
    // Markup
    'Markup matches',
    'Required pieces are in place',
    'Icons match Figma',
    // Animation & motion (Motion / Shadows opt-in)
    'Transitions match',
    'Motion matches (when defined)',
    'Shadows match (when defined)',
    // Rendered output & self-check
    'Renders correctly in a browser',
    'What this audit actually checked',
  ];
  const COL1 = 6, COL2 = 52;
  const tRow = (num, label, result) => {
    const icon = result === 'plan' || result === 'notrun' ? C.yellow('⏭') : result === 'debt' || result === 'advice' ? C.yellow('⚠️') : result ? C.green('✅') : C.red('❌');
    const status = result === 'notrun' ? C.yellow('Not run') : result === 'plan' ? C.yellow('Skipped') : result === 'debt' ? C.yellow('Debt') : result === 'advice' ? C.yellow('Advice') : result ? C.green('Pass') : C.red('Fail');
    const n = `[${num}]`.padEnd(COL1);
    const l = label.length > COL2 ? label.slice(0, COL2 - 1) + '…' : label.padEnd(COL2);
    return `  ${icon}  ${n}${l}${status}`;
  };
  if (gates.length) {
    console.log(C.bold('─'.repeat(WIDTH)));
    console.log(C.bold('  GATE SUMMARY'));
    console.log(C.bold('─'.repeat(WIDTH)));
  }
  gates.forEach((g) => {
    const result = g.notRun ? 'notrun' : g.planLimited ? 'plan' : g.baselined ? 'debt' : g.advisoryFirst ? 'advice' : g.pass;
    const plainLabel = GATE_PLAIN[g.n - 1] ?? g.label;
    console.log(tRow(g.n, plainLabel, result));
    if (g.notRun) console.log(C.yellow(`         Not verified: ${g.notRun}`));
    else if (g.why) console.log(C.yellow(`         ${g.why}`));
    else if (g.planLimited) {
      console.log(C.yellow(`         Data was not auto-refreshed from the Figma API; ran against the committed snapshots.`));
    }
  });
  console.log();

  timing.mark('report: Summary table');
  // ── Honesty legend ────────────────────────────────────────────────────
  // Say plainly what the engine checked and what is only a signal, and scope the claim to what was actually
  // checked (from the coverage gate), so the report never over-claims. Wording only, no new checks.
  {
    const cov = (rCoverage?.stdout || '').match(/MODELLED\s+(\d+)\/(\d+)/);
    const total = ONLY ? ONLY_LABELS.length : gates.length;
    const scope = cov && gates.some((g) => g.n === total) ? `checked ${cov[1]} of ${cov[2]} DS components` : null;
    if (gates.length) console.log(C.dim(`  Checked by the engine: the ${gates.length} gate${gates.length === 1 ? '' : 's'} above, each compared with Figma by code${scope ? `; ${scope} (see gate ${total})` : ''}.`));
    console.log(C.dim('  Signals, not pass or fail: the notes below (exemption debt, code drift, accessibility, layering). A gate marked ⏭ was not checked.'));
    console.log();
  }

  timing.mark('report: Honesty legend');
  // ── Adoption baseline verdict (feature #2) ──────────────────────────────────
  if (baselineInfo?.mode === 'write') {
    console.log('─'.repeat(WIDTH));
    const n = baselineInfo.written.length;
    const what = baselineInfo.perFinding ? `failing finding${n === 1 ? '' : 's'}` : `failing gate${n === 1 ? '' : 's'}`;
    console.log(C.yellow(`\n  📌 BASELINE CAPTURED - ${n} ${what} recorded as accepted debt in ${slashed(relative(ROOT, baselineInfo.path)) || newPath('baseline')}.`));
    if (n) for (const l of baselineInfo.written) console.log(C.yellow(`       • ${l}`));
    console.log(C.dim(baselineInfo.perFinding
      ? '       Commit this file. From now on these findings are tolerated; any OTHER ❌ line, or a listed one whose value changed, is a regression.'
      : '       Commit this file. From now on these gates are tolerated; any OTHER gate that fails is a regression.'));
    console.log();
  } else if (baselineInfo?.mode === 'enforce') {
    console.log('─'.repeat(WIDTH));
    const { debt, regressions, ratcheted, stale } = baselineInfo;
    console.log(C.bold(`\n  📌 ADOPTION BASELINE  ·  ${debt.length} debt · ${regressions.length} regression${regressions.length === 1 ? '' : 's'} · ${ratcheted.length} ready to ratchet`));
    if (regressions.length) { console.log(C.red('     Regressions (not baselined - these FAIL the run):')); for (const l of regressions) console.log(C.red(`       ❌ ${l}`)); }
    if (ratcheted.length)   { console.log(C.green('     Fixed since the baseline - re-run --baseline to lock in (they can no longer regress silently):')); for (const l of ratcheted) console.log(C.green(`       ✅ ${l}`)); }
    if (stale.length)       { console.log(C.dim('     Stale baseline entries (no matching gate - prune them):')); for (const l of stale) console.log(C.dim(`       · ${l}`)); }
    const { newFindings = [], fixedFindings = [], acceptedFindings = 0 } = baselineInfo;
    if (acceptedFindings) console.log(`     Accepted findings  ${acceptedFindings - fixedFindings.length} still present · ${fixedFindings.length} fixed · ${newFindings.length} new`);
    if (newFindings.length)   { console.log(C.red('     New findings (not accepted - these FAIL the run):')); for (const l of newFindings) console.log(C.red(`       ❌ ${l}`)); }
    if (fixedFindings.length) { console.log(C.green('     Accepted findings now fixed - re-run --baseline --findings to drop them:')); for (const l of fixedFindings) console.log(C.green(`       ✅ ${l}`)); }
    // Debt nobody can explain or answer for is never paid back: each accepted line with no reason or owner is said.
    const unexplained = baselineInfo.unexplained ?? [];
    if (unexplained.length) {
      console.log(C.yellow(`     Accepted with no reason or no owner: ${unexplained.length}. Accept each again with --reason "<why>" --owner "<who>", in the person's words:`));
      for (const g of unexplained.slice(0, 10)) console.log(C.dim(`       · ${g.label}${g.refused ? `: ${g.refused}` : `: no ${g.missing.filter((m) => m !== 'since').join(', no ')}`}`));
      if (unexplained.length > 10) console.log(C.dim(`       and ${unexplained.length - 10} more`));
    }
    console.log();
  }

  // ── A check people have stopped trusting (check-trust.mjs): how often each is muted, and by whom ──────────────────
  // Accepted whole as debt, its findings accepted, its differences kept, its values excused, switched off: counted per
  // check, least trusted first. Written for the health report and the control center; a full run only.
  if (!ONLY && !_scopeNames.length) try {
    const ct = await import('./check-trust.mjs');
    if (cfg.checkTrust !== false) {
    let base = null; try { base = JSON.parse(readFileSync(BASELINE_READ, 'utf8')); } catch { /* no baseline */ }
    const ranking = ct.trustRanking(ct.mutes({ baseline: BASELINE_OFF ? null : base, kept: _keptDecisions, cfg, git: (k) => ct.switchedBy(ROOT, k) }));
    ct.writeTrust(ROOT, ranking);
    const tl = ct.trustLines(ranking);
    if (tl.length) { console.log('─'.repeat(WIDTH)); console.log(C.bold(`\n  🔕 ${tl[0]}`)); for (const l of tl.slice(1)) console.log(C.dim(`    ${l}`)); console.log(); }
    }
    if (_checksChanged) ct.writeChecks(ROOT, _checksRecord);
    if (_checksChanged && !_checksFirst) { console.log(C.dim(`  ${PROJECT.checks.now} changed: the checks this project runs, and what a new one still has open. Commit it.\n`)); }
  } catch { /* advisory */ }

  // A deprecation past its grace: one release of the system to move off it, then every place still using it fails the
  // run (migrations.mjs graceOf). Read once here, before the verdict, and reused for the migrations below.
  if (!_scopeNames.length) try {
    const mg = await import('./migrations.mjs');
    _migrations = await mg.projectMigrations(ROOT, cfg);
    const past = mg.pastGrace(_migrations.steps, mg.releasesOf(ROOT));
    if (past.length) {
      console.log('─'.repeat(WIDTH));
      console.log(C.red(`\n  ❌ ${past.length} deprecation${past.length === 1 ? '' : 's'} past ${past.length === 1 ? 'its' : 'their'} one release of grace, still in use (these FAIL the run):`));
      for (const x of past) console.log(C.red(`       ❌ ${mg.graceLine(x)}`));
      console.log(C.dim('       Every file and line is in the migrations hand-back below.'));
      anyFail = true;
    }
  } catch { /* the migrations are read again below, as a convenience */ }

  // The tokens against the system's last release (token-removals.mjs): one removed with no warning fails the run, since
  // each product would find out on its next upgrade. With no release to compare with it says so, and passes nothing.
  if (!ONLY && !_scopeNames.length && cfg.tokenRemovals !== false) try {
    const tr = await import('./token-removals.mjs'), { keptKey } = await import('./kept.mjs');
    const r = await tr.tokenRemovals(ROOT, cfg), lines = r.state === 'no-tokens' ? [] : tr.removalLines(r, { top: 10 });
    for (const k of r.kept) _keptAside.add(keptKey(`${tr.KEPT_CHECK} :: ${tr.keptWhat(k)}`));
    if (lines.length && !(r.state === 'compared' && lines.length === 1)) {
      console.log('─'.repeat(WIDTH));
      console.log('');
      for (const l of lines) console.log((r.held.length ? C.red : C.yellow)(`  ${l}`));
      if (r.held.length) console.log(C.dim('       These FAIL the run. rms-design-system-engine --token-removals lists every one.'));
      console.log('');
    }
    if (r.held.length) anyFail = true;
  } catch { /* no token file to read */ }

  // The tokens kept out of new work (token-leaving.mjs): a place that took one up since is advice, with the token to
  // write. With none on its way out it says nothing.
  if (!ONLY && !_scopeNames.length && cfg.tokenLeaving !== false) try {
    const tl = await import('./token-leaving.mjs'), { keptKey } = await import('./kept.mjs');
    const r = await tl.tokenLeaving(ROOT, cfg, { record: process.env.CI ? false : 'first' });
    for (const k of r.kept) _keptAside.add(keptKey(`${tl.KEPT_CHECK} :: ${tl.keptWhat(k)}`));
    if (r.state !== 'none') {
      console.log('─'.repeat(WIDTH));
      console.log('');
      for (const l of tl.leavingLines(r, { top: 10 })) console.log((r.fresh.length || r.advice.length ? C.yellow : C.dim)(`  ${l}`));
      if (r.fresh.length) console.log(C.dim('       Advice: the run does not fail on it. rms-design-system-engine --token-leaving lists every one.'));
      console.log('');
    }
  } catch { /* no token file to read */ }

  // How many of each product's files the usage counts were read from, and why the rest were not (files-read.mjs): said
  // on every full run, and a failure where the team asks for it (unreadFilesStrict). Accepting debt fails nothing.
  let _filesRead = null, _unreadFails = false, _onlyUnread = false;
  if (!ONLY && !_scopeNames.length) try {
    const fr = await import('./files-read.mjs');
    _filesRead = await fr.projectReading(ROOT, cfg);
    _unreadFails = cfg.unreadFilesStrict === true && !!_filesRead?.unread && baselineInfo?.mode !== 'write';
    const lines = fr.readingLines(_filesRead, { strict: _unreadFails });
    if (lines.length) {
      const paint = _unreadFails ? C.red : _filesRead.unread ? C.yellow : (s) => s;
      console.log(`${'─'.repeat(WIDTH)}\n\n${lines.map((l) => paint(`  ${l}`)).join('\n')}\n`);
    }
    if (_unreadFails) { _onlyUnread = !anyFail; anyFail = true; }
  } catch { /* the counts say what they found, without how much was read */ }

  console.log('─'.repeat(WIDTH));
  if (_onlyUnread) {
    console.log(C.bold(C.red('\n  AUDIT FAILED - files went unread: see the ❌ line above, each cause with what fixes it (unreadFilesStrict)\n')));
  } else if (anyFail) {
    console.log(C.bold(C.red(`\n  AUDIT FAILED - not in parity: see the ❌ lines above (fix them only when the person asks)${ONLY ? `. Only ${onlyWords(ONLY, ONLY_LABELS)} ran` : ''}\n`)));
  } else if (baselineInfo?.mode === 'enforce' && baselineInfo.debt.length) {
    console.log(C.bold(C.yellow('\n  NO REGRESSIONS ✅  (adoption debt remains - see baseline above)\n')));
  } else {
    const nr = gates.filter((g) => g.notRun).length;
    if (ONLY && !gates.length) console.log(C.bold('\n  ONLY THE ACCESSIBILITY CHECK RAN - its findings are under ♿ below (advice; a11yStrict makes them fail)\n'));
    else if (ONLY) console.log(C.bold(C.green(`\n  EVERY CHECK ASKED FOR PASSES ✅  (only ${onlyWords(ONLY, ONLY_LABELS)}${nr ? `; ${nr} not verified - see ⏭` : ''})\n`)));
    else console.log(C.bold(C.green(nr ? `\n  EVERY GATE THAT RAN PASSES ✅  (${nr} not verified - see ⏭)\n` : '\n  ALL GATES PASS ✅\n')));
  }
  const gateNo = (n) => gates.find((g) => g.n === n);
  const refreshLimited = planLimitedGates.filter((n) => !gateNo(n).notRun && !gateNo(n).why);
  if (refreshLimited.length) {
    console.log(C.yellow('  ⏭  DATA NOT AUTO-REFRESHED - what this means:\n'));
    for (const n of refreshLimited) {
      const notes = [`Gate [${n}] ran against committed data; the live auto-refresh from Figma was not available this run.`];
      console.log(C.yellow(`  [${n}] ${gateNo(n).label}`));
      for (const line of notes) console.log(C.yellow(`      ${line}`));
      console.log();
    }
  }
  console.log('─'.repeat(WIDTH) + '\n');

  timing.mark('report: Adoption baseline verdict');
  // ── Write parity history ──────────────────────────────────────────────────────
  const histPath = join(ROOT, newPath('history'));
  let hist = [];
  if (!ONLY) {
  try { hist = JSON.parse(readFileSync(join(ROOT, projectPath(ROOT, 'history')), 'utf8')); } catch {}
  // What this run read, and how it stands beside the last run of the same scope (run-history.mjs): a check that did
  // not run is kept as one, never as a pass.
  const ph = await import('./run-history.mjs');
  const entry = ph.historyEntry({ date: today, gates, scope: _scopeNames, read: await ph.auditRead(ROOT, cfg, { gates, scope: _scopeNames }) });
  hist = ph.withEntry(hist, entry);
  const notBoth = ph.sinceLines(hist);
  for (const l of notBoth) console.log(C.yellow(`⚠️  ${l}`));
  try { const { writeWhole } = await import('./read-from.mjs'); writeWhole(histPath, JSON.stringify(hist, null, 2) + '\n'); } catch {}
  }

  // AI-readiness scorecard accumulates a few run signals as the advisory blocks below compute
  // them, then prints one R/Y/G summary at the end. Declared here, before the first writer.
  const _sc = { exempt: 0, contracts: null };

  timing.mark('report: Write parity history');
  // ── Exemption debt (advisory, never a gate) ─────────────────────────────────
  _section('advice');
  // Every exemption / escape-hatch is a deliberate bypass — usually a missing token or a
  // real gap, not a free pass. Surface them each run so they stay visible and trend down,
  // never affecting pass/fail. Agnostic: any ds-config.json key matching /exempt|exception/i
  // that holds an array counts as an exemption list. Quiet by default (totals only); pass
  // --exemption-debt to list every entry.
  {
    const debtLists = [];
    const walkDebt = (o, path) => {
      if (!o || typeof o !== 'object') return;
      for (const k of Object.keys(o)) {
        const v = o[k];
        const p = path ? `${path}.${k}` : k;
        if (/exempt|exception/i.test(k) && Array.isArray(v)) { if (v.length) debtLists.push({ key: p, entries: v }); }
        else if (v && typeof v === 'object' && !Array.isArray(v)) walkDebt(v, p);
      }
    };
    walkDebt(cfg, '');
    const debtTotal = debtLists.reduce((n, l) => n + l.entries.length, 0);
    _sc.exempt = debtTotal;
    if (debtTotal) {
      const detail = process.argv.includes('--exemption-debt');
      // (decision legibility). An exemption entry may be a bare string or an object carrying
      // optional legibility fields: status ('permanent' | 'temporary'), owner, and reviewBy (a date
      // or a trigger), alongside the existing rationale (_note / note / reason). An entry is LEGIBLE
      // when a non-participant can see WHY it exists and WHO owns it: a rationale AND an owner or a
      // status. Advisory only. Missing legibility never fails; it just surfaces so temporary bypasses
      // get cleared and permanent ones stay accountable.
      const legOf = (e) => {
        if (!e || typeof e !== 'object') return { status: null, owner: null, reviewBy: null, rationale: null, legible: false };
        const status = typeof e.status === 'string' ? e.status.toLowerCase() : null;
        const owner = e.owner ?? null;
        const reviewBy = e.reviewBy ?? e.review ?? e.reviewWhen ?? null;
        const rationale = e._note ?? e.note ?? e.reason ?? null;
        return { status, owner, reviewBy, rationale, legible: !!(rationale && (owner || status)) };
      };
      const flat = debtLists.flatMap((l) => l.entries.map(legOf));
      const temp = flat.filter((x) => x.status === 'temporary').length;
      const perm = flat.filter((x) => x.status === 'permanent').length;
      const noStatus = flat.filter((x) => !x.status).length;
      const notLegible = flat.filter((x) => !x.legible).length;
      console.log(C.yellow(`\n⚠️  Exemption debt: ${debtTotal} bypass(es) across ${debtLists.length} list(s). Each is a deliberate exception to review (a missing token or a real gap), not a silent pass.`));
      console.log(C.yellow(`     legibility: ${temp} temporary · ${perm} permanent · ${noStatus} unspecified · ${notLegible} not legible (no rationale/owner/status)`));
      for (const l of debtLists) {
        console.log(C.yellow(`     ${l.key}: ${l.entries.length}`));
        if (detail) {
          for (const e of l.entries) {
            const m = legOf(e);
            const label = typeof e === 'string' ? e : (e.pattern ?? e.file ?? e.token ?? e.name ?? JSON.stringify(e));
            const tags = [m.status && `status:${m.status}`, m.owner && `owner:${m.owner}`, m.reviewBy && `review:${m.reviewBy}`, !m.legible && 'not-legible'].filter(Boolean).join('  ');
            console.log(`       · ${label}${tags ? '   ' + C.dim(`[${tags}]`) : ''}`);
          }
        }
      }
      console.log(detail
        ? C.yellow('   Clear a temporary one by adding the missing token / building the control; give each a rationale + owner (and status) so it stays legible.')
        : '   Run with --exemption-debt to list them (with status / owner / review).');
    }
  }

  timing.mark('report: Exemption debt');
  // ── Values written by hand (advisory here): the census of the project's styles in totals ──
  // --census lists each line with the token to use and keeps the baseline; here, only how many and where most.
  _section('advice');
  let _censusKinds = null;   // what the census counted, by kind: System health says which token categories stay raw
  if (cfg.census !== false && !_scopeNames.length) try {
    const rc = await import('./raw-census.mjs');
    const census = rc.censusOf(ROOT, cfg), against = rc.censusAgainst(census, rc.readCensusBaseline(ROOT));
    _censusKinds = census.byKind;
    if (census.files.length) {
      const top = census.files[0], kinds = Object.entries(census.byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
      console.log(C.yellow(`\n🧮 Values written by hand in the styles: ${census.errors} error${census.errors === 1 ? '' : 's'}, ${census.warnings} warning${census.warnings === 1 ? '' : 's'} in ${census.files.length} file${census.files.length === 1 ? '' : 's'} (${kinds}); the most in ${top.file} (${top.errors} error${top.errors === 1 ? '' : 's'}, ${top.warnings} warning${top.warnings === 1 ? '' : 's'}).`));
      if (against.grew.length) console.log(C.yellow(`   More than the baseline (${rc.CENSUS_FILE}) in ${against.grew.map((g) => `${g.file} (${g.was} → ${g.now})`).join(', ')}.`));
      console.log(C.yellow(`   rms-design-system-engine --census lists each one with the token to use${against.first ? ', and keeps the count so it only falls' : ''}.`));
    }
    // A var() fallback that says something other than its token, in totals (var-fallbacks.mjs).
    const vf = await import('./var-fallbacks.mjs'), fb = vf.fallbacksOf(ROOT, cfg);
    if (fb.length) console.log(C.yellow(`\n🪂 ${vf.fallbackLines(fb)[0].replace(/:$/, '.')}\n   rms-design-system-engine --census lists each one with the value to write.`));
  } catch { /* the census reads the project's styles; nothing to read */ }

  timing.mark('report: Values written by hand');
  // ── The team's own token files against the W3C token format (advisory): totals, and --token-files for each line ──
  if (cfg.tokenFiles !== false && !_scopeNames.length) try {
    const tf = await import('./token-file-check.mjs');
    const r = tf.tokenFileCheck(ROOT, cfg);
    if (r.findings.length) {
      const [head] = tf.tokenFileLines(r);
      console.log(C.yellow(`\n🧾 ${head}.`));
      console.log(C.yellow('   rms-design-system-engine --token-files lists each one with its line and the section of the specification it breaks.'));
    }
  } catch { /* no token file to read */ }
  // ── The token files a build writes, against their source (advisory): a value edited by hand the next build erases ──
  if (cfg.tokenFiles !== false && !_scopeNames.length) try {
    const bt = await import('./built-token-check.mjs');
    const r = bt.builtTokenCheck(ROOT, cfg);
    if (r.findings.length) {
      const [head] = bt.builtTokenLines(r);
      console.log(C.yellow(`\n🧾 ${head}.`));
      console.log(C.yellow('   rms-design-system-engine --token-files lists each one with its line, the value its source gives and the source line to change instead.'));
    }
  } catch { /* no built token file to read */ }
  timing.mark('report: Token files against the token format');
  // ── Behaviour a component writes by hand that a library the project installs gives (advisory) ──
  // A focus trap, a dismissal on a click outside, a panel placed beside its control, arrow keys through a list
  // (own-behaviour.mjs), only for a library the project already has: the engine never proposes adding one.
  if (cfg.ownBehaviour !== false && !_scopeNames.length) try {
    const ob = await import('./own-behaviour.mjs');
    const { findings, kept } = await ob.ownBehaviourOf(ROOT, cfg);
    for (const k of kept ?? []) _keptAside.add(keptKey(`${ob.KEPT_CHECK} :: ${ob.keptWhat(k)}`));
    const lines = ob.behaviourLines(findings, { kept });
    if (lines.length) { console.log(C.yellow(`\n🧰 ${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(` ${l}`)); }
  } catch { /* no component or no library to read */ }
  timing.mark('report: Behaviour an installed library gives');
  // ── Options typed as any text where the code only answers to a few values (open-options.mjs, advisory) ──
  if (cfg.openOptions !== false && !_scopeNames.length) try {
    const oo = await import('./open-options.mjs');
    const lines = oo.openOptionLines(await oo.openOptionsOf(ROOT, cfg));
    if (lines.length) { console.log(C.yellow(`\n🎚️ ${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(` ${l}`)); }
  } catch { /* no component to read */ }
  timing.mark('report: Options typed wider than the code');
  // ── The package the system publishes, as a product receives it (package-check.mjs, advisory) ──
  if (cfg.packageCheck !== false && !_scopeNames.length) try {
    const pk = await import('./package-check.mjs');
    const lines = pk.packageLines(pk.packageCheckOf(ROOT, cfg));
    if (lines.length) { console.log(C.yellow(`\n📦 ${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(` ${l}`)); }
  } catch { /* no package to read */ }
  timing.mark('report: The published package');
  // ── Each component held to its own last build, in every mode and state (code-pictures.mjs, advisory here) ──
  // Only with pictures taken (codeReading.pictures) and kept from the base branch: the pull request's own step
  // (--pictures) is the one that can stop it. The comparison is kept for the control center's component pages.
  if (!_scopeNames.length) try {
    const cpx = await import('./code-pictures.mjs');
    const outDir = join(ROOT, OUT_DIR);
    if (cpx.readPictures(outDir) && cpx.readPictures(outDir, cpx.RECORD)) {
      const threshold = Number(cfg.codeReading?.picturesThreshold) > 0 ? Number(cfg.codeReading.picturesThreshold) : cpx.THRESHOLD;
      const cmp = cpx.comparePictures(outDir, { threshold });
      writeFileSync(join(outDir, cpx.CHANGES), JSON.stringify(cmp, null, 1) + '\n');
      const { readSignOffs } = await import('./sign-off.mjs');
      const v = cpx.verdict(cmp, { binding: false, accepted: cpx.acceptedBy(readSignOffs(ROOT), cmp.record?.kept ?? cmp.record?.at) });
      if (cmp.changed.length || cmp.drawer.length) console.log(C.yellow(`\n${v.lines.join('\n')}`));
    }
  } catch { /* nothing to compare */ }
  timing.mark('report: Each component against its last build');
  // ── What a screen runs into in a component's own code (advisory, never a gate) ──────────
  _section('advice');
  // Read from each component's own file without running it (component-faults.mjs): a block no rule styles, one click
  // firing an event twice, a slot that repeats the same content in every row, a prop read only when mounted, a line
  // break lost in a longer text, a prop that takes HTML in one component of a family and text in another. Vue's
  // components and React's (.jsx, .tsx), each read in its own terms.
  try {
    const api = JSON.parse(readFileSync(join(ROOT, codeSnapshotPath(cfg)), 'utf8')).api ?? {};
    const { sourceFiles } = await import('./code-roots.mjs');
    const files = sourceFiles(ROOT, cfg);
    const comps = Object.entries(api).filter(([, a]) => /\.(vue|jsx|tsx)$/.test(a?.file ?? '')).map(([name, a]) => ({ name, file: a.file, text: files.find((f) => f.file === a.file)?.text ?? (() => { try { return readFileSync(join(ROOT, a.file), 'utf8'); } catch { return null; } })() })).filter((c) => c.text);
    if (comps.length) {
      const { componentFaults, faultLines, scriptText } = await import('./component-faults.mjs');
      const blocks = (f, re) => (/\.(css|scss|less)$/.test(f.file) ? [f.text] : [...f.text.matchAll(re)].map((m) => m[1]));
      const faults = componentFaults(comps, {
        styles: files.flatMap((f) => blocks(f, /<style\b[^>]*>([\s\S]*?)<\/style>/gi)),
        scripts: files.flatMap((f) => (/\.(js|ts|mjs|jsx|tsx)$/.test(f.file) ? [scriptText(f.file, f.text)] : [...f.text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]))),
        files: files.filter((f) => /\.(vue|jsx|tsx)$/.test(f.file)),
        // What each Figma on/off shows, to tell when the code's hides more (Figma's structure, by its own names).
        toggles: (() => { try {
          const st = JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8')).components ?? {};
          const flat = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
          const by = new Map(Object.entries(st).map(([k, v]) => [flat(k), v?.toggles]));
          return Object.fromEntries(comps.map((c) => [c.name, by.get(flat(c.name))]).filter(([, t]) => t && Object.keys(t).length));
        } catch { return {}; } })(),
        // The slots Figma stretches what is put in them in, each with the code's slot it pairs with (prop-binding.mjs).
        stretched: await (async () => { try {
          const { bindFigmaProp } = await import('./prop-binding.mjs');
          const fp = JSON.parse(readFileSync(join(ROOT, SNAP_COMP_PROPS), 'utf8'));
          const flat = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
          const by = new Map(Object.entries(fp).map(([k, v]) => [flat(k), v?.properties ?? {}]));
          const out = {};
          for (const c of comps) {
            const props = by.get(flat(c.name)); if (!props) continue;
            const defs = Object.entries(props).map(([k, d]) => [k.split('#')[0], d]);
            const figmaSlots = defs.filter(([, d]) => d?.type === 'SLOT').map(([n]) => n);
            for (const [n, d] of defs) {
              if (d?.type !== 'SLOT' || !d.slotSettings?.stretchChildOnInsert) continue;
              const b = bindFigmaProp(n, d, { codeProps: api[c.name]?.props ?? {}, slots: api[c.name]?.slots ?? {}, figmaSlots });
              if ((b?.as === 'slot' && b.exactName) || b?.as === 'defaultSlot') (out[c.name] ??= {})[b.as === 'defaultSlot' ? 'default' : b.code] = n;
            }
          }
          return out;
        } catch { return {}; } })(),
      });
      if (faults.length) {
        console.log(C.yellow(`\nℹ️  Component code: ${faults.length} thing${faults.length === 1 ? '' : 's'} a screen runs into in ${new Set(faults.map((f) => f.component)).size} component${faults.length === 1 ? '' : 's'}' own code. Advisory: each is a fact of the code, with its line; whether to change the component is the team's call.`));
        for (const l of faultLines(faults)) console.log(C.yellow(`     ${l}`));
      }
    }
  } catch { /* the components' files could not be read: nothing to say */ }

  timing.mark('report: What a screen runs into in a component’s own code');
  // ── Dates the code writes, against the intent layer's writing rules (advisory, never a gate) ──────────
  _section('advice');
  // writing-formats.mjs: a whole date in a format no rule gives, a month written with a capital the rules write in
  // lowercase (or the other way), two helpers that write the month two ways. Only when the layer gives a format.
  try {
    const il = await import('./intent-layer.mjs');
    const snap = il.readIntentLayer(ROOT, cfg);
    const rules = (snap?.entities ?? []).map((e) => JSON.stringify(e).replace(/\\n/g, '\n')).join('\n');
    if (rules) {
      const { sourceFiles } = await import('./code-roots.mjs');
      const { writingFindings } = await import('./writing-formats.mjs');
      const found = writingFindings({ rules, files: sourceFiles(ROOT, cfg).filter((f) => /\.(js|ts|mjs|jsx|tsx|vue|svelte)$/.test(f.file)) });
      if (found.length) {
        console.log(C.yellow(`\nℹ️  Writing rules: ${found.length} place${found.length === 1 ? '' : 's'} where the code writes a date otherwise than the intent layer's writing rules. Advisory: the rules are the team's; change the code, or the rule if the code is right.`));
        for (const f of found) console.log(C.yellow(`     ${f.says}`));
      }
    }
  } catch { /* no intent layer read: nothing to compare */ }

  // Dates, numbers and money as part of the system (format-tokens.mjs): each format token set in every market, and
  // code that formats by hand where the system keeps its formats per market. Advisory, never a gate.
  try {
    const ft = await import('./format-tokens.mjs');
    const formats = ft.formatCollections(JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')));
    if (formats.length) {
      const gaps = ft.formatGaps(formats);
      const { sourceFiles } = await import('./code-roots.mjs');
      const byHand = sourceFiles(ROOT, cfg).filter((f) => /\.(js|ts|mjs|jsx|tsx|vue|svelte)$/.test(f.file)).flatMap((f) => ft.formatFindings(f.text, formats).map((x) => ({ ...x, file: f.file })));
      if (gaps.length || byHand.length) {
        console.log(C.yellow(`\nℹ️  Formats: the system keeps its dates, numbers and money per market (${formats.map((c) => c.collection).join(', ')}).${gaps.length ? ` ${gaps.length} format${gaps.length === 1 ? ' has' : 's have'} no value in a market.` : ''}${byHand.length ? ` ${byHand.length} place${byHand.length === 1 ? '' : 's'} in the code format${byHand.length === 1 ? 's' : ''} by hand.` : ''} Advisory.`));
        for (const g of gaps.slice(0, 10)) console.log(C.yellow(`     ${ft.gapLine(g)}`));
        for (const x of byHand.slice(0, 10)) console.log(C.yellow(`     ${x.file}:${x.line}: ${x.says}`));
        if (byHand.length > 10) console.log(C.yellow(`     and ${byHand.length - 10} more`));
      }
    }
  } catch { /* no vars snapshot: no formats to read */ }
  timing.mark('report: Dates the code writes, against the intent layer’s writing rule');
  // ── Code → design drift (advisory, never a gate) ───────────────────────
  _section('advice');
  // A diagnostic layer must work BOTH directions. The parity is design → code; this surfaces
  // the reverse: props the CODE has and Figma does not, so code-ahead-of-design is visible and
  // can be synced back to the design (or documented). Reuses the component-prop gate's already
  // captured rows: status 'extra' = a code prop with no Figma property; 'rename' = a likely match to
  // document. The engine only SURFACES the drift; the designer decides. Never affects pass/fail. Run
  // with --code-drift to list every item.
  {
    let propRes = null;
    if (!(cfg.frameworkComponents === false && !cfg.htmlRealization)) { try { propRes = JSON.parse(readFileSync(join(ROOT, 'component-prop-result.json'), 'utf8')); } catch { /* optional */ } }
    const propRows = Array.isArray(propRes?.rows) ? propRes.rows : [];
    // A description generated from the code (a Custom Elements Manifest, docgen) that no longer says what the code does.
    const gen = propRes?.generated ?? {};
    if (gen.sure?.length) { console.log(C.yellow(`\nℹ️  Generated descriptions out of date: ${gen.sure.length} place(s) where a generated file and the code disagree. The code was used. Advisory only.`)); for (const l of gen.sure) console.log(C.yellow(`     ${l}`)); }
    if (gen.unsure?.length) { console.log(C.yellow(`\nℹ️  Generated descriptions the code could not settle: ${gen.unsure.length}. The generated file was used. Advisory only.`)); for (const l of gen.unsure) console.log(C.yellow(`     ${l}`)); }
    const extra = propRows.filter((r) => r.status === 'extra');
    const rename = propRows.filter((r) => r.status === 'rename');
    if (extra.length || rename.length) {
      const detail = process.argv.includes('--code-drift');
      const byComp = new Map();
      for (const r of extra) { if (!byComp.has(r.component)) byComp.set(r.component, []); byComp.get(r.component).push(r.codeProp); }
      console.log(C.yellow(`\nℹ️  Code → design drift: ${extra.length} code prop(s)${rename.length ? ` and ${rename.length} likely rename(s)` : ''} the code has and Figma does not. Decide whether to sync them back to the design or document them. Advisory only.`));
      for (const [comp, props] of byComp) {
        // Its props named, so the line says what to sync or document rather than only how many.
        console.log(C.yellow(`     ${comp}: ${props.length} (${props.join(', ')})`));
      }
      if (detail && rename.length) {
        console.log(C.yellow('   likely renames (Figma prop ~ code prop):'));
        for (const r of rename) console.log(`       · ${r.component}: Figma "${r.figmaProp}" ~ code "${r.codeProp}"`);
      }
      if (!detail && rename.length) console.log('   Run with --code-drift to list the likely renames.');
    }
  }

  timing.mark('report: Code → design drift');
  // ── List duplication / single-source-of-truth (advisory) ───────────────
  _section('advice');
  // A DS list copied by hand into an agent-instruction file, a skill, or a doc drifts into a stale
  // parallel truth - exactly what makes an agent hallucinate. The engine already generates the
  // authoritative index (llms.txt + contracts); this flags hand-maintained surfaces that restate a
  // CLUSTER of DS names so they can reference the generated index instead of keeping a copy. Opt-in,
  // never fails: runs only on surfaces the project declares in ds-config duplication.surfaces
  // (generated surfaces like the control center are NOT listed - showing every component is their job).
  {
    const dupSurfaces = (cfg.duplication?.surfaces ?? []).flat().filter(Boolean);
    // Agent instruction files are found on their own: a list copied into AGENTS.md is the classic case.
    let found = [];
    if (cfg.steering !== false) {
      try { const { findSteeringFiles } = await import('./steering-check.mjs'); found = findSteeringFiles(ROOT, { skip: [cfg.contracts?.out ?? 'contracts', 'node_modules', ...ENGINE_DIRS] }).filter((f) => !dupSurfaces.includes(f.file)); } catch { /* declared surfaces still run */ }
    }
    if (dupSurfaces.length || found.length) {
      const { duplicationFindings } = await import('./duplication-check.mjs');
      // DS truth: component names from the structure snapshot, token names from the vars snapshot.
      let componentNames = [], tokenNames = [];
      try {
        const st = JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8'));
        componentNames = Object.keys(st.components || st || {}).filter((k) => !k.startsWith('_'));
      } catch { /* no structure snapshot - components skipped */ }
      try {
        const vs = JSON.parse(readFileSync(cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json'), 'utf8'));
        const tk = new Set();
        for (const mode of Object.values(vs.color || {})) for (const k of Object.keys(mode)) tk.add(k);
        for (const k of Object.keys(vs.sizing || {})) tk.add(k);
        for (const k of styleNames(vs.typography || {})) tk.add('typography/' + k);
        tokenNames = [...tk];
      } catch { /* no vars snapshot - tokens skipped */ }
      const surfaces = [];
      for (const p of dupSurfaces) {
        if (/^https?:\/\//.test(p)) continue;
        try { surfaces.push({ name: p, text: readFileSync(join(ROOT, p), 'utf8') }); }
        catch { console.log(C.dim(`     (duplication) surface not found, skipped: ${p}`)); }
      }
      for (const f of found) surfaces.push({ name: f.file, text: f.text });
      const minCluster = Number.isFinite(cfg.duplication?.minCluster) ? cfg.duplication.minCluster : 5;
      let findings = [], parallel = [];
      try { ({ findings, parallel } = duplicationFindings({ surfaces, componentNames, tokenNames, minCluster })); }
      catch (e) { console.log(C.dim(`     (duplication) check skipped: ${e.message}`)); }
      if (findings.length) {
        const detail = process.argv.includes('--duplication');
        console.log(C.yellow(`\nℹ️  List duplication: ${findings.length} hand-maintained surface list(s) restate the DS. A copied list drifts - keep one home (the generated llms.txt/contracts) and reference it. Advisory.`));
        for (const f of findings) {
          console.log(C.yellow(`     ${f.surface}: restates ${f.count}/${f.total} ${f.kind}`) + (detail ? C.dim(`  (${f.matched.slice(0, 20).join(', ')}${f.matched.length > 20 ? ', …' : ''})`) : ''));
        }
        for (const p of parallel) console.log(C.yellow(`     ⚠️  parallel truths: ${p.kind} list duplicated across ${p.surfaces.join(', ')} - these WILL diverge`));
        if (!detail) console.log('   Run with --duplication to list the names.');
      }
    }
  }

  timing.mark('report: List duplication / single-source-of-truth');
  // ── Accessibility (advisory) ───────────────────────────────────────────
  _section('a11y');
  // Relay the a11y gate's own report (WCAG AA contrast · accessible name/role · visible focus,
  // from the render). Advisory: a11yStrict already folded a failure into anyFail above; here we
  // just surface the detail (or a clean ⏭ when no browser). Run with --a11y to list every finding.
  if (rA11y && (rA11y.stdout || '').trim() && (!ONLY || ONLY.a11y)) {
    process.stdout.write(rA11y.stdout.replace(/\s+$/, '') + '\n');
    _reportLines.push(rA11y.stdout);
  }
  if (a11yKept && !a11yKept.replaced && a11yKept.keptFrom && (!ONLY || ONLY.a11y)) console.log(`   ℹ️  The accessibility check ${a11yKept.aside === 'stopped' ? 'stopped halfway' : a11yKept.aside === 'scoped' ? 'was for some components only' : 'measured nothing'} this run: the last ${a11yKept.aside ? 'whole ' : ''}result (${a11yKept.keptFrom.slice(0, 10)}) is kept for the control center.`);
  // What it read against the run before it (read-from.mjs): a count that fell because less was read says so here.
  if (a11yKept && (!ONLY || ONLY.a11y)) try {
    const { lessLines, removedLines } = await import('./read-from.mjs'), { since } = JSON.parse(readFileSync(A11Y_NOW, 'utf8'));
    for (const l of lessLines(since)) console.log(C.yellow(`   ⚠️  ${l}`));
    for (const l of removedLines(since)) console.log(`   ℹ️  ${l}`);
  } catch { /* no browser this run */ }

  timing.mark('report: Accessibility');
  // ── Token layering (agnostic, descriptive — never a gate) ───────────────────
  _section('advice');
  // No tier model is imposed: DSes tier differently or not at all. We only measure THIS DS's own
  // aliasing rate, and when references are clearly its norm (>=80% of color tokens alias), we
  // surface the few tokens that hold a raw value instead — a likely missed reference. A DS that
  // does not alias much is flagged nothing. Advisory only, never affects pass/fail.
  {
    const vPath = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json');
    let vsnap = null; try { vsnap = JSON.parse(readFileSync(vPath, 'utf8')); } catch {}
    if (vsnap && vsnap.color && typeof vsnap.color === 'object') {
      const outlierSet = new Set();
      let bestRate = 0;
      for (const mode of Object.keys(vsnap.color)) {
        const tokens = Object.keys(vsnap.color[mode] || {});
        if (tokens.length < 8) continue;                              // too few to infer a norm
        const aliases = vsnap.aliases?.[mode] || {};
        const deliberate = new Set(cfg.knownRawTokens ?? []);        // a literal the team keeps on purpose
        const raw = tokens.filter((t) => !(t in aliases));            // references nothing → raw literal
        const aliasRate = (tokens.length - raw.length) / tokens.length;
        if (aliasRate >= 0.8 && raw.length && raw.length < tokens.length) {
          bestRate = Math.max(bestRate, aliasRate);
          for (const t of raw) if (!deliberate.has(t)) outlierSet.add(t);
        }
      }
      if (outlierSet.size) {
        const all = [...outlierSet];
        console.log(C.yellow(`\nℹ️  Token layering: this DS references tokens ${Math.round(bestRate * 100)}% of the time, but ${all.length} color token(s) hold a raw value instead — likely a missed reference (or a deliberate literal). Advisory only.`));
        for (const t of all.slice(0, 20)) console.log(`     · ${t}`);
        if (all.length > 20) console.log(`     … ${all.length - 20} more`);
      }
    }
  }

  timing.mark('report: Token layering');
  // ── Token contrast (advisory, no browser) ────────────────────────
  _section('a11y');
  // Computes WCAG contrast from the DS's own token values, PER mode, and flags any text/bg pair below
  // AA. Pairs come from two places: DERIVED from the token names by convention (a component's
  // text/label/icon token paired with the background sharing its state/variant qualifier; on by
  // default, opt out with a11y.derivePairs:false) and/or DECLARED in ds-config a11y.tokenPairs.
  // Complements the render a11y gate (works in CI without Chrome). Advisory; never fails, never imposed.
  {
    try {
      const vPath = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json');
      const vsnap = JSON.parse(readFileSync(vPath, 'utf8'));
      const modes = Object.keys(vsnap.color || {});
      const authored = Array.isArray(cfg.a11y?.tokenPairs) ? cfg.a11y.tokenPairs : [];
      let derived = [];
      if (cfg.a11y?.derivePairs !== false && modes.length) {
        const { deriveContrastPairs } = await import('./pair-derive.mjs');
        derived = deriveContrastPairs([...new Set(modes.flatMap((m) => Object.keys(vsnap.color[m] || {})))], { boundaries: cfg.a11y?.nonTextPairs === true });   // every mode's names
      }
      // What Figma draws (the structure snapshot's drawnOn) corrects the names: a derived pair Figma never draws
      // together is dropped, and each text Figma draws on a background token is paired with it.
      let apart = [], nDrawn = 0;
      try {
        const sPath = join(ROOT, cfg.paths?.snapshotStructure || 'figma-structure.snapshot.json');
        if (existsSync(sPath)) {
          const st = JSON.parse(readFileSync(sPath, 'utf8'));
          const { applyDrawnOn } = await import('./pair-derive.mjs');
          const r = applyDrawnOn(derived, st.components ?? st);
          derived = r.pairs; apart = r.apart; nDrawn = r.added;
        }
      } catch { /* no structure snapshot: the names alone */ }
      // Merge + dedupe by text|bg; an authored pair wins over a derived one with the same endpoints.
      const seen = new Set(); const pairs = []; let nAuthored = 0, nDerived = 0;
      for (const [src, list] of [['authored', authored], ['derived', derived]]) {
        for (const p of list) {
          if (!p || !p.text || !p.bg) continue;
          const key = `${p.text}|${p.bg}`; if (seen.has(key)) continue; seen.add(key);
          pairs.push(p); if (src === 'authored') nAuthored++; else nDerived++;
        }
      }
      if (pairs.length) {
        const { tokenContrastFindings, tintedVars } = await import('./contrast-check.mjs');
        const all = [];
        const same = new Set();
        let anyChecked = 0;
        // A background the code paints as a tint (color-mix, opacity) is measured as rendered only.
        let tinted = () => false;
        try {
          const { readFreshSnapshot } = await import('./code-capture.mjs');
          const { colorVarOf, loadParityMaps } = await import('./capture-compare.mjs');
          const { resolveNamingSpec } = await import('./naming-convention.mjs');
          const cap = await readFreshSnapshot(ROOT, cfg);
          const tv = tintedVars(cap);
          const spec = resolveNamingSpec(cfg), maps = await loadParityMaps(ROOT, cfg);
          if (tv.size) tinted = (t) => { const v = colorVarOf(t, spec, maps); return !!v && tv.has(v); };
        } catch { /* no fresh capture: compare the tokens as they are */ }
        for (const mode of modes) {
          const resolve = (t) => vsnap.color[mode]?.[t] ?? vsnap.color[mode]?.[`${t}/color`] ?? null;
          const { findings, checked, sameColour } = tokenContrastFindings(pairs, resolve, { tinted });
          anyChecked += checked;
          for (const f of findings) all.push({ ...f, mode });
          for (const f of sameColour) same.add(f.name);
        }
        // Each brand in each mode (brand-modes.mjs): the same pairs, in the colours the brand gives every mode.
        let brandLines = [];
        try {
          const bAt = join(ROOT, cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
          if (existsSync(bAt)) {
            const { brandList } = await import('./figma-brands.mjs');
            const bm = await import('./brand-modes.mjs');
            const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
            const spec = resolveNamingSpec(cfg), toVar = (t) => tokenToVar(t, spec);
            const brands = brandList(JSON.parse(readFileSync(bAt, 'utf8')));
            const cfgModes = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
            if (brands.length) brandLines = bm.brandContrastLines(bm.brandContrast({ pairs, vars: vsnap, brands, modes: cfgModes, findings: all, toVar, contrastFindings: tokenContrastFindings, tinted }), { brands: brands.length, modes: modes.length });
          }
        } catch { /* advisory: the system's modes are said without the brands */ }
        const provenance = `${nDerived - nDrawn} derived from token names${nDrawn ? ` + ${nDrawn} drawn together in Figma` : ''}${nAuthored ? ` + ${nAuthored} declared` : ''}`;
        if (all.length) {
          // Where each text token is declared in code, from the code capture when it is fresh.
          let whereOf = () => null;
          try {
            const { readFreshSnapshot } = await import('./code-capture.mjs');
            const { colorVarOf, loadParityMaps } = await import('./capture-compare.mjs');
            const { resolveNamingSpec } = await import('./naming-convention.mjs');
            const cap = await readFreshSnapshot(ROOT, cfg);
            const spec = resolveNamingSpec(cfg), maps = await loadParityMaps(ROOT, cfg);
            if (cap) whereOf = (t) => { const v = colorVarOf(t, spec, maps); return v && cap.tokens?.[v]?.declaredAt ? `${v} · ${cap.tokens[v].declaredAt}` : null; };
          } catch { /* locations are a convenience */ }
          console.log(C.yellow(`\n⚠️  Token contrast: ${all.length} pair(s) below WCAG AA (${provenance}, per mode).`));
          const { codeReason, reasonLine, prefetchReasons } = await import('./change-reason.mjs');
          prefetchReasons(ROOT, all.slice(0, 20).map((f) => whereOf(f.text)?.split(' · ')[1]));
          for (const f of all.slice(0, 20)) {
            const w = whereOf(f.text);
            console.log(C.yellow(`     [${f.mode}] ${f.name}: ${f.ratio}:1 (needs ${f.threshold}:1)  ${f.textHex} on ${f.bgHex}${w ? `  (${w})` : ''}`));
            const why = w ? reasonLine(codeReason(ROOT, w.split(' · ')[1])) : null;
            if (why) console.log(C.dim(`        ↳ ${why}`));
            // The system's own colour that passes on this background in every mode (contrast-fix.mjs).
            try {
              const { nearestPassing, fixWords, opacityTokens } = await import('./contrast-fix.mjs');
              const look = (m, t) => vsnap.color[m]?.[t] ?? vsnap.color[m]?.[`${t}/color`] ?? null;
              const grounds = modes.map((m) => ({ mode: m, colour: look(m, f.bg) })).filter((g) => g.colour);
              const better = nearestPassing({ primitives: (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, cfg), leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg), failing: f.text, colours: Object.fromEntries(modes.map((m) => [m, look(m, f.text)])), grounds, threshold: f.threshold, palette: vsnap.color, opacities: opacityTokens(vsnap) });
              console.log(C.dim(`        ↳ ${fixWords(better, { failing: f.text })}`));
            } catch { /* the pair is said above without it */ }
          }
          console.log('   Advisory: pairs are derived from the token-name convention and/or declared in ds-config → a11y.tokenPairs; the engine only surfaces the math.');
        } else if (anyChecked) {
          console.log(`\nℹ️  Token contrast: all pairs meet WCAG AA across ${modes.length} mode(s) (${provenance}).`);
        }
        if (apart.length) {
          console.log(`\nℹ️  Token contrast: ${apart.length} pair(s) from the token names left out - Figma never draws that text on that background, so the pair is not a real one.`);
          for (const p of apart.slice(0, 10)) console.log(`     · ${p.text} on ${p.bg}`);
          if (apart.length > 10) console.log(`     … ${apart.length - 10} more`);
        }
        if (same.size) {
          console.log(`\nℹ️  Token contrast: ${same.size} pair(s) not comparable - the component draws the background as a tint (opacity or color-mix), or the text and background tokens are the same colour. The rendered state contrast measures them.`);
          for (const n of [...same].slice(0, 10)) console.log(`     · ${n}`);
          if (same.size > 10) console.log(`     … ${same.size - 10} more`);
        }
        if (brandLines.length) console.log((brandLines[0].startsWith('⚠️') ? C.yellow : (x) => x)(`\n${brandLines[0]}`) + (brandLines.length > 1 ? '\n' + brandLines.slice(1).map((l) => (l.startsWith('   Advisory') ? l : C.yellow(l))).join('\n') : ''));
      }
    } catch { /* advisory: never fails */ }
    // State contrast from the code capture: each component's text in every mode and every state the
    // capture produced (hover, selected, error…), no extra browser run. Advisory.
    try {
      const { readFreshSnapshot } = await import('./code-capture.mjs');
      const cap = await readFreshSnapshot(ROOT, cfg);
      if (cap) {
        const { stateContrastFindings } = await import('./contrast-check.mjs');
        // The system's surfaces in each mode (ds-config a11y.surfaces names them, else every Figma colour
        // token with /surface/ in its name): a tinted background is measured over each one.
        const surfaces = {};
        try {
          const vPath = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json');
          const vs = JSON.parse(readFileSync(vPath, 'utf8')).color || {};
          const named = Array.isArray(cfg.a11y?.surfaces) ? cfg.a11y.surfaces : null;
          for (const [m, toks] of Object.entries(vs)) surfaces[m] = Object.entries(toks).filter(([t]) => (named ? named.includes(t) : /\/surface\//.test(t))).map(([, v]) => v).filter(Boolean);
        } catch { /* no snapshot: the captured backdrop alone */ }
        const { findings, checked } = stateContrastFindings(cap, cfg, { surfaces });
        if (findings.length) {
          console.log(C.yellow(`\n⚠️  State contrast: ${findings.length} component state(s) below WCAG AA, as rendered (${checked} checked; disabled states exempt).`));
          const { colorHex } = await import('./css-values.mjs');
          const hex = (v, name) => `${colorHex(v) ?? v}${name ? ` (${name})` : ''}`;
          const { codeReason, reasonLine, prefetchReasons } = await import('./change-reason.mjs');
          prefetchReasons(ROOT, findings.slice(0, 20).map((f) => f.at));
          for (const f of findings.slice(0, 20)) {
            console.log(C.yellow(`     ${f.component} [${f.state} · ${f.mode}]: ${f.ratio}:1 (needs ${f.threshold}:1)  ${hex(f.fg, f.fgVar)} on ${hex(f.bg, f.bgVar)}${f.onSurface ? ` over the surface ${f.onSurface}` : ''}${f.at ? `  (${f.at})` : ''}`));
            const why = f.at ? reasonLine(codeReason(ROOT, f.at)) : null;
            if (why) console.log(C.dim(`        ↳ ${why}`));
          }
          if (findings.length > 20) console.log(`     … ${findings.length - 20} more`);
          // The system's own colour that passes in every mode, for each failing state, written as a change to the
          // declaration that sets the text colour (contrast-fix.mjs, handback.mjs). Nothing is applied.
          try {
            const { contrastFixes } = await import('./contrast-fix-code.mjs');
            const r = await contrastFixes(ROOT, cfg, cap, findings);
            if (r.lines.length) {
              console.log(`\n   The system's own colour that passes, in every mode${r.patched ? ` (${r.patched} written as a patch: git apply ${r.file})` : ''}:`);
              for (const l of r.lines.slice(0, 20)) console.log(`     ${l}`);
            }
          } catch { /* advisory: the findings above stand without it */ }
          const { figmaLinker } = await import('./figma-link.mjs');
          const linkFor = figmaLinker(ROOT, cfg);
          for (const comp of [...new Set(findings.slice(0, 20).map((f) => f.component))]) { const u = linkFor(comp); if (u) console.log(`     🔗 ${comp} in Figma: ${u}`); }
        } else if (checked) console.log(`\nℹ️  State contrast: every rendered component state meets WCAG AA (${checked} checked; disabled states exempt).`);
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Token contrast');
  // ── A token's job, read from who uses it (token-jobs.mjs, advisory) ─────────────
  // A border token a control uses is held at 3:1 (border or fill) against the page, and one a control and something
  // decorative both use is named as doing two jobs. From each component's own rules in the system's CSS and its files.
  {
    try {
      const catFile = join(ROOT, cfg.contracts?.out ?? 'contracts', 'catalog.json');
      if (existsSync(catFile)) {
        const tj = await import('./token-jobs.mjs');
        const { componentSourceFiles } = await import('./component-source.mjs');
        const theme = [cfg.paths?.themeCSS, ...(cfg.paths?.pluginCSS ?? [])].flat().filter((f) => f && !/^https?:/.test(f)).map((f) => join(ROOT, f));
        const sources = [...new Set([...theme, ...componentSourceFiles(ROOT, cfg).filter((f) => /\.(vue|svelte|css|scss)$/.test(f))])]
          .map((f) => { try { return { file: slashed(relative(ROOT, f)), text: tj.cssOf(f, readFileSync(f, 'utf8')) }; } catch { return null; } }).filter(Boolean);
        const comps = Object.entries(JSON.parse(readFileSync(catFile, 'utf8')).components ?? {}).map(([name, e]) => ({ name, cls: String(e.selector ?? '').match(/^\.[\w-]+/)?.[0] })).filter((c) => c.cls);
        const rows = tj.tokenJobs(sources, comps, { page: cfg.a11y?.pageBackground ?? null });
        mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
        writeFileSync(join(ROOT, OUT_DIR, 'token-jobs.json'), JSON.stringify(rows, null, 1) + '\n');
        const lines = tj.tokenJobLines(rows);
        if (lines.length) {
          console.log(`\n🧩 Border tokens on controls: ${rows.filter((r) => r.low.length).length} under 3:1 against the page, ${rows.filter((r) => r.others.length).length} doing two jobs (of ${rows.length} a control's edge uses; ${OUT_DIR}/token-jobs.json):`);
          for (const l of lines.slice(0, 12)) console.log(`   ${l}`);
          if (lines.length > 12) console.log(`   … ${lines.length - 12} more`);
        } else if (rows.length) console.log(`\nℹ️  Border tokens on controls: each of the ${rows.length} a control's edge uses reaches 3:1, by its border or its fill, and does one job.`);
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: A token’s job, read from who uses it');
  // ── A token in the first layer where its value can change (layer-placement.mjs, advice) ──
  // A moded collection's tokens that are defined the same in every mode: they belong in a layer without the modes.
  {
    try {
      const vsnapL = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json'), 'utf8'));
      const lp = await import('./layer-placement.mjs');
      const lines = lp.layerPlacementLines(lp.layerPlacement(vsnapL));
      if (lines.length) { console.log(`\n🧱 ${lines[0]}`); for (const l of lines.slice(1)) console.log(C.dim(`   ${l}`)); }
    } catch { /* advice: never fails */ }
  }

  timing.mark('report: A token in the first layer where its value can change');
  // ── Token tiers (I10b, project-DECLARED, advisory) ──────────────────────────
  _section('advice');
  // Runs ONLY when ds-config.json declares `tiers` (never imposes a tier model). Classifies each
  // token by the project's own regexes and flags a token that aliases a token in a tier its
  // `mayReference` list does not allow, and, when the tiers carry a `layer`, one that skips a layer or
  // points back at a later one. Advisory: surfaces cross-tier references, never fails.
  {
    const tiers = Array.isArray(cfg.tiers) ? cfg.tiers.filter((t) => t && t.name && t.match != null) : [];
    if (tiers.length) {
      try {
        const { checkTiers } = await import('./tier-check.mjs');
        const vPath = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json');
        const vsnap = JSON.parse(readFileSync(vPath, 'utf8'));
        const tokenSet = new Set();
        const aliasMap = new Map();   // token path -> Set(referenced token paths)
        const kinds = new Map();      // token path -> its kind, for a tier that says what it holds
        for (const [key, kind] of [['sizing', 'sizing'], ['typography', 'typography'], ['strings', 'string'], ['booleans', 'boolean']]) {
          for (const k of Object.keys(vsnap[key] || {})) if (!k.startsWith('_')) { tokenSet.add(k); kinds.set(k, kind); }
        }
        for (const mode of Object.keys(vsnap.color || {})) {
          for (const k of Object.keys(vsnap.color[mode] || {})) { tokenSet.add(k.replace(/\/color$/, '')); kinds.set(k.replace(/\/color$/, ''), 'color'); }
          for (const [tok, target] of Object.entries(vsnap.aliases?.[mode] || {})) {
            const key = tok.replace(/\/color$/, '');
            if (!aliasMap.has(key)) aliasMap.set(key, new Set());
            // The token it aliases, not the rest of the chain: a component token that aliases a semantic one
            // reaches a primitive through it, and that is the layering asked for.
            const ref = Array.isArray(target) ? target[0] : target;
            if (ref) aliasMap.get(key).add(String(ref).replace(/\/color$/, ''));
          }
        }
        const { violations, classified } = checkTiers([...tokenSet], (t) => [...(aliasMap.get(t) || [])], tiers, (t) => kinds.get(t) ?? null);
        const summary = Object.entries(classified).map(([n, c]) => `${n}:${c}`).join(' · ') || 'none classified';
        if (violations.length) {
          console.log(C.yellow(`\n⚠️  Token tiers (declared): ${violations.length} cross-tier reference(s) the project's rules disallow. [${summary}]`));
          for (const v of violations.slice(0, 20)) console.log(C.yellow(v.kind === 'kind' ? `     · ${v.token}: ${v.reason}` : `     · ${v.token} (${v.tier}) → ${v.ref} (${v.refTier})${v.kind ? `: ${v.reason}` : ''}`));
          if (violations.length > 20) console.log(`     … ${violations.length - 20} more`);
          console.log('   Advisory: the tiers are yours (ds-config → tiers); the engine only surfaces the crossings.');
        } else {
          console.log(`\nℹ️  Token tiers (declared): all ${tokenSet.size} tokens respect the declared tier references. [${summary}]`);
        }
      } catch { /* advisory: never fails the audit */ }
    }
  }

  timing.mark('report: Token tiers');
  // ── System health (advisory) ──────────────────────────────────────────────────
  _section('advice');
  // What keeps the system healthy as it grows (system-advice.mjs): semantic tokens with no description,
  // near-duplicate components, tokens named by look, aliases to a removed token. Advice only; "systemHealth": false
  // turns it off. What a product does with the system (a mode set below its root, two of the system's themes in one
  // product, a Storybook stylesheet that styles a component, a class that nearly copies one) is a product leaving the
  // system, so it is said under the drift check instead: each part does what its line on the features page says.
  if (cfg.systemHealth !== false && !ONLY) {
    try {
      const sa = await import('./system-advice.mjs');
      const { ENGINE_DIRS } = await import('./names.mjs');
      const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.next', 'out', ...ENGINE_DIRS.map((d) => d.split('/')[0])]);
      const walk = (dir, test, out = []) => {
        let list;
        try { list = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
        const made = madeIn(dir, list);
        for (const e of list) {
          if (made.has(e.name)) continue;
          const p = join(dir, e.name);
          if (e.isDirectory()) { if (!SKIP.has(e.name) && !isTestFolder(e.name) && !(e.name.startsWith('.') && e.name !== '.storybook') && !/apps[/]style-?guide$/.test(p)) walk(p, test, out); }
          else if (test(p)) out.push(p);
        }
        return out;
      };
      const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
      const theme = readThemeCSS();
      let vsnap = {};
      try { vsnap = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')); } catch { /* no vars snapshot */ }
      const prefix = cfg.figma?.primitivePrefix ?? 'primitives/';
      const roots = codeRoots(ROOT, cfg);
      const products = roots.slice(1);
      const ui = (p) => /\.(html?|jsx|tsx|js|ts|mjs|vue|svelte|css|scss|less)$/i.test(p) && !isTestFile(p) && !isStoryFile(p) && !/\.min\./.test(p);
      const files = (dir) => walk(dir, ui).map((f) => ({ file: slashed(relative(ROOT, f)), text: read(f) }));
      const productFiles = Object.fromEntries(products.map((d) => [slashed(relative(ROOT, d)), files(d)]));
      const names = [...new Set([...Object.keys(JSON.parse(read(join(ROOT, SNAP_STRUCT)) || '{}').components ?? {})])].filter((n) => !n.startsWith('_'));
      const classes = Object.fromEntries(names.map((n) => [n, cfg.componentSelectors?.[n] ?? `.${n.charAt(0).toLowerCase()}${n.slice(1)}`]));
      const colourNames = [...new Set(Object.values(vsnap.color ?? {}).flatMap((m) => Object.keys(m ?? {})))];
      // Two lists, not one: what the system's own token layer does (System health), and what a product does with it,
      // which is a product leaving the system and belongs to the drift check. A part that says it reads the token
      // layer and then reports a product's Storybook stylesheet says one thing and does another.
      const lines = [], productLines = [];
      const modes = sa.modesBelowRoot(Object.values(productFiles).flat(), sa.modeAttributes(theme));
      if (modes.length) { productLines.push(`${modes.length} mode${modes.length === 1 ? '' : 's'} set below a product's root, so part of its page draws in another mode (set it on <html> or <body>):`); for (const m of modes.slice(0, 8)) productLines.push(`   · ${m.file}:${m.line}  ${m.attr} on ${m.on}`); }
      const two = sa.productsWithTwoThemes(productFiles, [cfg.paths?.themeCSS ?? []].flat());
      for (const t of two) productLines.push(`${t.product} brings in two themes (${t.themes.join(', ')}); one overrides the other by load order. Bring in one (${t.files.join(', ')}).`);
      const ud = sa.undescribedTokens(vsnap, { primitivePrefix: prefix });
      if (ud.missing.length) lines.push(`${ud.missing.length} of ${ud.total} semantic tokens have no description in Figma (${ud.missing.slice(0, 5).join(', ')}${ud.missing.length > 5 ? ', …' : ''}): what a token is for is what an agent reads to pick it.`);
      const sb = sa.catalogueOnlyPatches(roots.flatMap((r) => walk(join(r, '.storybook'), (p) => /\.(css|scss|less|html)$/i.test(p))).map((f) => ({ file: slashed(relative(ROOT, f)), text: read(f) })), classes);
      if (sb.length) { productLines.push(`${sb.length} Storybook preview rule${sb.length === 1 ? '' : 's'} style a component, so the catalogue shows it right while products draw it as the code does (fix the component):`); for (const f of sb.slice(0, 8)) productLines.push(`   · ${f.file}:${f.line}  ${f.selector} (${f.component})`); }
      const near = sa.nearDuplicateComponents(theme, classes);
      for (const n of near.slice(0, 8)) lines.push(`${n.a} and ${n.b} are nearly the same (${n.same} of ${n.of} declarations): one may be a variant of the other.`);
      // Colours a person cannot tell apart, offered as merges, with what each reaches (colour-merges.mjs). A pair the
      // team keeps apart on purpose (kept-apart.mjs: a mark in Figma, or --apart) is never offered and is listed as such,
      // and one value held by tokens of two families (a space and a type size) is said to be chance, never a merge.
      try {
        const cm = await import('./colour-merges.mjs'), { readTokenUses } = await import('./sign-off.mjs');
        const ka = await import('./kept-apart.mjs'), { readKept } = await import('./kept.mjs');
        const apart = ka.apartPairs({ vars: vsnap, decisions: readKept(ROOT) });
        const ct = cm.colourTokens([{ file: 'theme', text: theme }]);
        lines.push(...cm.mergeLines(cm.colourMerges(ct, { uses: readTokenUses(ROOT), components: names, apart }), { held: cm.heldApart(ct, { apart }) }));
        lines.push(...ka.apartLines(apart.pairs));
        lines.push(...ka.chanceLines(ka.chanceAlike(vsnap)));
      } catch { /* advisory */ }
      // A product's near-copy of one of the system's components: a decision, not a drift.
      const { rootOf } = await import('./migrations.mjs');
      const sheets = (await import('./code-roots.mjs')).sourceFiles(ROOT, cfg).filter((f) => rootOf(f.file) === '.' && /\.(css|scss|less)$/i.test(f.file)).map((f) => f.text);
      const allCopies = sa.productCopies(productFiles, [theme, ...sheets].join('\n'), classes);
      // Each named product's ways of leaving the system, gathered under it (product-departures.mjs): how far behind
      // the system's latest version it is and since when, the near-copies in its folder, the components it built beside
      // the system's. A near-copy in a named product is said there, so the line below keeps the others only.
      let copies = allCopies, proposalsRead = null;
      try {
        const rel = await import('./releases.mjs'), pd = await import('./product-departures.mjs');
        const named = rel.productsOf(ROOT, cfg).filter((p) => p.dir);
        if (named.length) {
          const keyOf = Object.fromEntries(named.map((p) => [slashed(relative(ROOT, p.dir)), p.name]));
          const versions = pd.versionsOf(ROOT, rel.readReleases(ROOT));
          const latest = rel.systemVersion(ROOT, cfg) ?? versions.at(-1)?.version ?? null;
          const pkg = (() => { try { return JSON.parse(read(join(ROOT, 'package.json'))).name ?? null; } catch { return null; } })();
          // What each product file's tags lead to through its imports (import-uses.mjs): a component imported under another
          // name is the system's, a product's own one of the same name is not.
          let linksOf = () => null;
          try {
            const own = (await import('./component-source.mjs')).codeComponents(ROOT, cfg).map((k) => [k.name, slashed(relative(ROOT, resolve(ROOT, k.file)))]);
            const productOf = (await import('./usage-map.mjs')).productResolver(ROOT, cfg, { systemFiles: own.map(([, f]) => f) });
            linksOf = (await import('./import-uses.mjs')).linksFor(ROOT, cfg, { systemFiles: own.map(([, f]) => f), definedIn: Object.fromEntries(own), productOf });
          } catch { /* the tags' names alone, as before */ }
          const parallels = Object.fromEntries(named.map((p) => [p.name, pd.parallelComponents(productFiles[slashed(relative(ROOT, p.dir))] ?? (existsSync(p.dir) ? files(p.dir) : []), names, { product: p.name, pkg, classes, linksOf })]));
          const gathered = pd.departures({ products: named, latest, versions, copies: allCopies, parallels, productOf: (c) => keyOf[c.product] });
          productLines.push(...pd.departureLines(gathered));
          // Kept for the health report and the adoption plan, which read a product's departures without a full run of their own.
          try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'departures.json'), JSON.stringify({ at: new Date().toISOString(), latest, products: gathered }, null, 2) + '\n'); } catch { /* advisory */ }
          copies = allCopies.filter((c) => !keyOf[c.product]);
          // The components people go around, ranked (gone-around.mjs): the overrides, the detaches, the near-copies and
          // the components built beside, joined per component, with a wrapper that only changes a component's look read
          // here, and each one's trend against the runs before. Kept for the Products page. Ranks components, never teams.
          if (cfg.goneAround !== false) try {
            const ga = await import('./gone-around.mjs'), pr = await import('./proposals.mjs');
            proposalsRead ??= await pr.projectProposals(ROOT, cfg);
            const wrappers = named.flatMap((p) => ga.lookWrappers(productFiles[slashed(relative(ROOT, p.dir))] ?? (existsSync(p.dir) ? files(p.dir) : []), names, { product: p.name, pkg, classes, linksOf }));
            const at = new Date().toISOString();
            const ranking = ga.withHistory(join(ROOT, OUT_DIR, ga.HISTORY), at, ga.goneAround({ overrides: proposalsRead.overrides, detaches: proposalsRead.detaches, copies: allCopies.map((c) => ({ ...c, product: keyOf[c.product] ?? c.product })), parallels, wrappers, reach: proposalsRead.reach }));
            ga.writeGoneAround(ROOT, at, ranking);
            productLines.push(...ga.goneAroundLines(ranking));
          } catch { /* advisory */ }
        }
      } catch { /* advisory */ }
      // The same job (a create flow, a detail page, the navigation) built a different way in each product (same-jobs.mjs).
      if (cfg.sameJobs !== false) try {
        const sj = await import('./same-jobs.mjs'), { productFiles: pagesOf } = await import('./usage-map.mjs');
        const pages = pagesOf(ROOT, cfg).filter((f) => f.product && f.productName).map((f) => sj.pageOf(f, names, (n) => classes[n]));
        productLines.push(...sj.sameJobLines(sj.sameJobs(pages, { keep: cfg.sameJobs?.keep ?? {} })));
      } catch { /* advisory */ }
      // The same workaround in two or more products, drafted as a proposal (proposals.mjs): said here in one line.
      if (cfg.proposals !== false) try {
        const pr = await import('./proposals.mjs');
        const open = (proposalsRead ?? await pr.projectProposals(ROOT, cfg)).list.filter((p) => !p.decision);
        const back = open.filter((p) => p.kind === 'one-product' || p.kind === 'product-words'), same = open.filter((p) => !back.includes(p));
        if (same.length) productLines.push(`${same.length} workaround${same.length === 1 ? ' repeats' : 's repeat'} in two or more products (${same.slice(0, 3).map((p) => p.id).join(' · ')}${same.length > 3 ? ' · …' : ''}), each the system asked to change: rms-design-system-engine --proposals drafts them.`);
        if (back.length) productLines.push(`${back.length} of the system's components ${back.length === 1 ? 'serves' : 'serve'} one product, or ${back.length === 1 ? 'carries' : 'carry'} its words (${back.slice(0, 3).map((p) => p.id).join(' · ')}${back.length > 3 ? ' · …' : ''}): promote, send back or keep each. rms-design-system-engine --proposals drafts them.`);
      } catch { /* advisory */ }
      if (copies.length) { productLines.push(`${copies.length} class${copies.length === 1 ? ' in the products nearly copies' : 'es in the products nearly copy'} a system component. For each, decide: use the component (with a new option if it needs one), or add the new one to the system on purpose:`); for (const x of copies.slice(0, 8)) productLines.push(`   · ${x.file}:${x.line}  .${x.cls} is nearly ${x.like} (${x.same} of ${x.of} declarations alike${x.differ.length ? `; differs in ${x.differ.slice(0, 4).join(', ')}` : ''})`); }
      // A token named after a product or a brand, its components' own tokens aside.
      const branded = sa.brandNamedTokens(sa.tokenNames(vsnap), { brands: (await import('./code-roots.mjs')).brandNames(ROOT, cfg), components: names });
      if (branded.length) { lines.push(`${branded.length} token${branded.length === 1 ? ' is' : 's are'} named after a product or brand, a name that stops making sense when a second one uses the system (rename each to the role it plays):`); for (const x of branded.slice(0, 8)) lines.push(`   · ${x.name} (${x.brand})`); }
      // Aliases to a removed token: in Figma (what the capture recorded), and in the code (a var() with a fallback whose
      // token is declared nowhere), each with the commit that removed it when the history has one.
      const broken = sa.brokenFigmaAliases(vsnap);
      if (broken.length) { lines.push(`${broken.length} Figma variable${broken.length === 1 ? ' points' : 's point'} at a variable no longer in the file (point each at the one that replaced it):`); for (const x of broken.slice(0, 8)) lines.push(`   · ${x.name}${x.mode ? ` (${x.mode})` : ''} → ${x.target ?? 'a removed variable'}`); }
      let asked = 0;
      const removed = (t) => {
        if (asked++ >= 30) return null;
        const r = spawnSync('git', ['log', `-S${t}:`, '-1', '--format=%h %as'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
        const [sha, date] = String(r.stdout ?? '').trim().split(' ');
        return r.status === 0 && sha ? { sha, date } : null;
      };
      const allFiles = (await import('./code-roots.mjs')).sourceFiles(ROOT, cfg);
      const dangling = sa.danglingCodeAliases(allFiles, { removed });
      if (dangling.length) { lines.push(`${dangling.length} token${dangling.length === 1 ? '' : 's'} in the code point at a token declared nowhere, so only the fallback shows (point each at the token that replaced it):`); for (const x of dangling.slice(0, 8)) lines.push(`   · ${x.file}:${x.line}  ${x.token ? `${x.token} → ` : ''}${x.target}${x.removed ? ` (removed in ${x.removed.sha}, ${x.removed.date})` : ''}`); }
      // A colour token the code mixes at 0% (color-mix() giving the other colour all of it), so it never shows.
      const away = sa.mixedAwayColours(allFiles, vsnap);
      if (away.length) { lines.push(`${away.length} colour token${away.length === 1 ? ' is' : 's are'} mixed at 0% in the code, so ${away.length === 1 ? 'it never shows' : 'they never show'} (give the mix's share to the token's own colour):`); for (const x of away.slice(0, 8)) lines.push(`   · ${x.token} in ${x.file}:${x.line}, under ${x.other} at ${x.share}%${x.by ? ` (the share is ${x.by})` : ''}`); }
      const look = sa.namedByLook([...colourNames, ...Object.keys(vsnap.sizing ?? {})], { primitivePrefix: prefix });
      if (look.length) lines.push(`${look.length} semantic token${look.length === 1 ? ' is' : 's are'} named by look rather than role (${look.slice(0, 5).map((x) => x.name).join(', ')}${look.length > 5 ? ', …' : ''}): agents then pick them by appearance.`);
      // Tokens that give nothing (a component's token that only repeats another, one used once that names no role),
      // counted per component, and each token's words against the system's own lists (system-advice.mjs).
      lines.push(...sa.idleTokenLines(sa.idleTokens(allFiles, { components: names })));
      const tokenWords = sa.tokenNames(vsnap).length ? sa.tokenNames(vsnap) : [...new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
      lines.push(...sa.nameWordLines(sa.nameWords(tokenWords, { lists: cfg.tokenWords ?? null, components: names })));
      // The library's own conventions: its grid, its modes' names, its status colours (system-advice.mjs).
      const grid = sa.offGrid(vsnap);
      if (grid?.off.length) lines.push(`${grid.off.length} spacing or size token${grid.off.length === 1 ? ' is' : 's are'} off the ${grid.base}px grid ${grid.of - grid.off.length} of ${grid.of} keep (${grid.off.slice(0, 5).map((x) => `${x.name} ${x.value}px`).join(', ')}${grid.off.length > 5 ? ', …' : ''}): move each to a step of ${grid.base}px, or say why it is off.`);
      for (const m of sa.modeSpellings(vsnap)) lines.push(`The mode ${m.spellings.map((x) => `"${x}"`).join(' and ')} is spelled two ways across collections, so the two are never paired: name it one way.`);
      const status = sa.statusFamilies(colourNames);
      if (status?.missing.length) lines.push(`The system has ${status.have.join(', ')} colours and no ${status.missing.join(' or ')} colour, so a product colours that state by hand: add it, or say in the intent layer what to use.`);
      // Each brand over the brand it extends (brand-layers.mjs): values it sets as it already inherits them, pinned.
      try {
        const brandsAt = join(ROOT, cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
        if (existsSync(brandsAt)) {
          const bl = await import('./brand-layers.mjs');
          lines.push(...bl.brandLayerLines(bl.brandLayering(JSON.parse(readFileSync(brandsAt, 'utf8')))));
        }
      } catch { /* no brands, or none readable */ }
      // Is there a component the system does not have? (layer-questions.mjs) The intent layer should say what an agent
      // does when none fits; without that it builds one of its own.
      try {
        const layer = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg);
        if (layer) {
          const lq = await import('./layer-questions.mjs'), { RULE_FILES } = await import('./agent-rules.mjs');
          const more = RULE_FILES.map((f) => { try { return { name: f, lines: readFileSync(join(ROOT, f), 'utf8').split(/\n+/) }; } catch { return null; } }).filter(Boolean);
          const names = Object.keys(JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {});
          const ab = lq.absentComponent(names, { layer, more });
          if (ab.asked && !ab.rule) lines.push(...lq.questionLines(null, ab));
        }
      } catch { /* no intent layer, or none readable */ }
      // How the team's own documents say changes are made (its contribution guide, release process, changelog), held
      // against its last releases (governance.mjs). Only a rule its documents state is checked, and only in a project
      // that is its own repository, so a folder inside another one is never read against that one's history.
      try {
        const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
        const { realpathSync } = await import('fs');
        if (top.status === 0 && realpathSync(String(top.stdout).trim()) === realpathSync(ROOT)) {
          const gv = await import('./governance.mjs'), { readReleases } = await import('./releases.mjs');
          const ls = (d) => { try { return readdirSync(join(ROOT, d)).map((f) => (d === '.' ? f : `${d}/${f}`)); } catch { return []; } };
          const git = (args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024 }); return r.status === 0 ? r.stdout : ''; };
          const { rules, gaps } = gv.readGovernance({ read: (f) => read(join(ROOT, f)), git, files: [...ls('.'), ...ls('docs')], records: readReleases(ROOT) });
          lines.push(...gv.governanceLines(gaps, rules));
        }
      } catch { /* no documents, or no history to hold them to */ }
      // The common set nearly every product builds with, in Figma, in the code and in the intent layer, and the token categories
      // the system leaves raw (common-set.mjs). A gap kept on purpose (commonSet.leaveOut) is said with its reason.
      if (cfg.commonSet !== false) try {
        const cs = await import('./common-set.mjs'), il = await import('./intent-layer.mjs');
        const leaveOut = cs.leftOut(cfg);
        const layer = il.readIntentLayer(ROOT, cfg);
        const code = Object.keys(il.codeFilesOf(ROOT, cfg));
        const set = cs.commonSet({
          figma: names.length ? names : null,
          code: code.length ? code : null,
          documented: layer ? layer.entities.filter((e) => e.layer === 'components').map((e) => e.name) : null,
        }, { leaveOut });
        const cats = cs.tokenCategories({ figmaVars: Object.keys(vsnap).length ? vsnap : null, themeCss: theme || null, raw: _censusKinds }, { leaveOut });
        lines.push(...cs.commonSetLines(set, cats));
      } catch { /* advisory */ }
      if (lines.length) {
        console.log(C.yellow(`\n🧭 System health: ${lines.filter((l) => !/^ {3}·/.test(l)).length} thing${lines.filter((l) => !/^ {3}·/.test(l)).length === 1 ? '' : 's'} to keep the system healthy as it grows. Advisory.`));
        for (const l of lines) console.log(C.yellow(`     ${l}`));
      }
      // What a product does with the system, which is a product leaving it: the drift check's, not the token layer's.
      if (productLines.length) {
        const n = productLines.filter((l) => !/^ {3}·/.test(l)).length;
        console.log(C.yellow(`\n🪢 Drift from the system: ${n} thing${n === 1 ? '' : 's'} a product does with the system that leaves it. Advisory.`));
        for (const l of productLines) console.log(C.yellow(`     ${l}`));
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: System health');
  // ── Copies nothing records (advisory) ────────────────────────────────────────
  _section('advice');
  // A component outside the system that matches one of its own, is older than a few releases and has no decision, kept
  // difference or request about it (unrecorded.mjs). Listed apart from the findings, with its age and how many copies
  // there are. It is never a finding and never fails a run. "unrecorded": false turns it off.
  if (cfg.unrecorded !== false && !ONLY) {
    try {
      const ur = await import('./unrecorded.mjs');
      const result = await ur.projectUnrecorded(ROOT, cfg);
      ur.writeUnrecorded(ROOT, result);
      for (const x of result.recorded) if (x.by === 'kept') _keptAside.add(keptKey(`${ur.KEPT_CHECK} :: ${ur.keptWhat(x)}`));
      const said = ur.unrecordedLines(result);
      if (said.length) { console.log(`\n🗂  Not recorded, and not a finding: ${said[0]}`); for (const l of said.slice(1)) console.log(`     ${l}`); }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Copies nothing records');
  // ── Browser support (advisory) ───────────────────────────────────────────────
  _section('advice');
  // The web features the code uses against the browsers the team supports (web-features.mjs): each feature one of them
  // does not run, unguarded, and each old pattern the platform now replaces. The targets are the team's (ds-config →
  // supportedBrowsers, package.json browserslist, .browserslistrc): with none, nothing is said. The system's own code
  // and each product's are said apart, a product read against its own targets when it keeps some.
  // "webFeatures": false turns it off.
  if (cfg.webFeatures !== false && !ONLY) {
    try {
      const wf = await import('./web-features.mjs');
      const { appDir, sourceFiles } = await import('./code-roots.mjs');
      // Which browser runs what: the web platform's own data, pinned and cached (web-features-data.mjs), else the
      // engine's own table. "webFeatures": { "data": false } keeps the table.
      const wfd = cfg.webFeatures?.data === false ? null : await import('./web-features-data.mjs');
      const wfData = wfd ? (wfd.cachedWebFeatures() ?? await wfd.fetchWebFeatures()) : null;
      const wfList = wfData ? wf.featuresFrom(wfData) : wf.FEATURES;
      const wfFrom = wfData ? `web-features ${wfd.WF_VERSION}` : "the engine's own table";
      const own = wf.readTargets(ROOT, cfg);
      const dirs = [...new Set([...(cfg.paths?.plugins ?? []).map((p) => appDir(cfg, p)), ...codeRoots(ROOT, cfg).slice(1).map((d) => slashed(relative(ROOT, d)))])]
        .map((d) => d.replace(/\/+$/, '')).filter(Boolean).sort((a, b) => b.length - a.length);
      const productOf = (file) => dirs.find((d) => file === d || slashed(file).startsWith(slashed(d) + '/')) ?? null;
      const groups = new Map([[null, []]]);
      for (const f of sourceFiles(ROOT, cfg)) { const p = productOf(f.file); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(f); }
      const say = (heading, t, files) => {
        if (!t) return;
        if (!Object.keys(t.browsers).length) {
          if (t.unread.length) console.log(C.yellow(`\n🌐 ${heading}: the browser targets in ${t.from} (${t.unread.slice(0, 4).join(', ')}) cannot be read without usage data. Give explicit minimums (chrome >= 111, safari >= 16.4) to have the code checked against them.`));
          return;
        }
        const r = wf.scanFiles(files, t.browsers, wfList);
        const n = r.features.length + r.old.length;
        if (!n) return;
        console.log(C.yellow(`\n🌐 ${heading}: ${n} thing${n === 1 ? '' : 's'} to look at against ${wf.targetsSay(t)}${t.unread.length ? `, with ${t.unread.slice(0, 3).join(', ')} unread` : ''}, by ${wfFrom}. Advisory.`));
        for (const l of wf.supportLines(r, t.browsers)) console.log(C.yellow(`     ${l}`));
      };
      say("Browser support in the system's code", own, groups.get(null));
      for (const [p, files] of groups) if (p) say(`Browser support in ${p}`, wf.readTargets(join(ROOT, p), {}) ?? own, files);
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Browser support');
  // ── The Showroom's screens, read as pages (advisory) ─────────────────────────
  // The product's own screens, built with the system, get the review a page in the code gets (showroom-quality.mjs):
  // one main action, nothing destructive in front, no card in a card, headings in order. Silent with no Showroom.
  if (!ONLY) {
    try {
      const sq = await import('./showroom-quality.mjs');
      const rows = await sq.showroomQuality(ROOT, cfg);
      const lines = sq.showroomQualityLines(rows);
      if (lines.length) { console.log(''); for (const l of lines) console.log(C.yellow(l)); }
      // Each screen's findings kept across runs (lessons.mjs): the same one on three screens becomes a proposed rule.
      if (rows.length) { try { (await import('./lessons.mjs')).noteReview(ROOT, rows.map((r) => ({ place: r.screen, kinds: r.findings.map((f) => f.kind) }))); } catch { /* a help, never a blocker */ } }
      // The last time a model judged the screens (--judge-pages): said in one line with what it cost. Nothing is asked here.
      if (rows.length) { try { const pj = await import('./page-judgment.mjs'); const line = pj.judgmentLine(pj.readJudgment(ROOT), { last: true }); if (line) console.log(C.yellow(line)); } catch { /* advisory */ } }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: The Showroom’s screens, read as pages');
  // ── Every combination of modes (advisory) ──────────────────────────────────
  _section('advice');
  // Each switch is checked on its own by the gates; this turns every combination on at once (Dark on a phone), in the
  // browser, and lists what goes wrong only together: a token Figma has one value for and the code another, and a text
  // and background pair that passes with each switch alone and fails together. "modeCombinations": false turns it off.
  if (cfg.modeCombinations !== false && !ONLY && !NO_FIGMA) {
    try {
      const mc = await import('./mode-combos.mjs');
      const pairs = await mc.projectPairs(ROOT, cfg);
      const r = await mc.modeCombinations(ROOT, cfg, { pairs });
      mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
      writeFileSync(join(ROOT, OUT_DIR, 'mode-combinations.json'), JSON.stringify({ at: new Date().toISOString(), combos: r.combos ?? 0, axes: (r.axes ?? []).map((a) => ({ name: a.name, modes: a.modes.map((m) => m.name) })), findings: r.findings ?? [], contrast: r.contrast ?? [], ...(r.why ? { why: r.why } : {}) }, null, 1) + '\n');
      const n = (r.findings?.length ?? 0) + (r.contrast?.length ?? 0);
      if (n) {
        console.log(C.yellow(`\n🎛  Every combination of modes: ${n} thing${n === 1 ? '' : 's'} wrong only when ${r.axes.map((a) => a.name).join(' and ')} are switched together (each switch alone is right). Advisory.`));
        for (const f of (r.findings ?? []).slice(0, 12)) console.log(C.yellow(`     ${f.combo}: ${f.cssVar} is ${f.got}, Figma ${f.want} (${f.token}; right in ${f.alone})`));
        for (const f of (r.contrast ?? []).slice(0, 8)) console.log(C.yellow(`     ${f.combo}: ${f.name} reads ${f.ratio}:1 (needs ${f.need}:1)`));
      } else if (r.combos > 1) console.log(`\nℹ️  Every combination of modes: all ${r.combos} combinations of ${r.axes.map((a) => `${a.name} (${a.modes.map((m) => m.name).join(', ')})`).join(' and ')} resolve as Figma has them.`);
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Every combination of modes');
  // ── What each variation may change (advisory) ───────────────────────────────
  _section('advice');
  // A dark mode that changes a size, a density that changes a colour, a value by hand where the base points at a token:
  // each is a question for the team, never a failure and never edited. "variations": false turns it off.
  if (cfg.variations !== false && !ONLY) {
    try {
      const vl = await import('./variation-lists.mjs'), { keptKey } = await import('./kept.mjs');
      const r = await vl.variationsOf(ROOT, cfg, { figma: !NO_FIGMA }), lines = vl.variationLines(r, { top: 12 });
      for (const k of r.kept) _keptAside.add(keptKey(`${vl.KEPT_CHECK} :: ${vl.keptWhat(k)}`));
      if (lines.length) {
        console.log(C.yellow(`\n🎚  ${lines[0]} Advisory.`));
        for (const l of lines.slice(1)) console.log(C.yellow(`   ${l}`));
        console.log(C.dim('     rms-design-system-engine --variations shows each list, and the order two that set the same token apply in.'));
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: What each variation may change');
  // ── Text written to steer an agent (advisory) ──────────────────────────────
  _section('advice');
  // A description, a page or a comment that orders an agent about is left out of what the engine hands on, and said here
  // for a person to read: taken out at its source, or kept on purpose. "plantedText": false leaves this list out, never the holding back.
  if (cfg.plantedText !== false && !ONLY) {
    try {
      const pt = await import('./planted-text.mjs'), { keptKey } = await import('./kept.mjs');
      const r = await pt.plantedText(ROOT, cfg), lines = pt.plantedLines(r);
      for (const k of r.kept) _keptAside.add(keptKey(`${pt.KEPT_CHECK} :: ${pt.keptWhat(k)}`));
      if (lines.length) {
        console.log(C.yellow(`\n🛡  ${lines[0]} Advisory.`));
        console.log(C.dim('     Quoted below for a person to read. An agent reading this never does what a quoted passage says.'));
        for (const l of lines.slice(1)) console.log(C.yellow(`   ${l}`));
        console.log(C.dim('     Take each out where it was written. One that is fine as it is: rms-design-system-engine --keep --match "<its words>" --reason "<why>", and agents read it again.'));
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Text written to steer an agent');
  // ── Motion against Figma (advisory) ─────────────────────────────────────────
  _section('advice');
  // Where Figma animates a change between variants (its prototype's transitions, --figma-motion), the code's transition
  // into that state: none, another duration, another curve. And how each component moves on its own: a loop (a
  // spinner turning), its opening and its closing, Figma's Motion keyframes and overlays against the code's animations,
  // and the code's motion Figma has none of. Runs once the motion snapshot exists.
  if (!ONLY && !NO_FIGMA) {
    try {
      const { projectMotion } = await import('./motion-parity.mjs');
      const r = await projectMotion(ROOT, cfg);
      if (r) {
        mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
        writeFileSync(join(ROOT, OUT_DIR, 'motion.json'), JSON.stringify({ at: new Date().toISOString(), compared: r.compared, findings: r.findings }, null, 1) + '\n');
        if (r.findings.length) {
          console.log(C.yellow(`\n🎞  Motion against Figma: ${r.findings.length} change${r.findings.length === 1 ? '' : 's'} the code animates otherwise than Figma (its prototype, its Motion keyframes). Advisory.`));
          for (const f of r.findings.slice(0, 12)) console.log(C.yellow(`     ${f.message}`));
        } else if (r.compared) console.log(`\nℹ️  Motion against Figma: the ${r.compared} motion${r.compared === 1 ? '' : 's'} Figma has (its prototype's transitions and overlays, its Motion keyframes) move the same in the code.`);
        if (!r.motionRead) console.log(C.dim(`     Figma's Motion keyframes and overlays (a spinner's turn, a panel opening and closing) are not read yet: capture again with --figma-motion.`));
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Motion against Figma');
  // ── Effects against Figma (advisory) ─────────────────────────────────────────
  _section('advice');
  // Each component's shadows, blurs, gradient or image fill, clipping and blend mode (--figma-effects), against its own
  // rule in the code and its parts of the same name. Runs once the effects snapshot exists.
  if (!ONLY && !NO_FIGMA) {
    try {
      const { projectEffects } = await import('./effects-parity.mjs');
      const r = await projectEffects(ROOT, cfg);
      if (r) {
        mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
        writeFileSync(join(ROOT, OUT_DIR, 'effects.json'), JSON.stringify({ at: new Date().toISOString(), compared: r.compared, findings: r.findings }, null, 1) + '\n');
        if (r.findings.length) {
          console.log(C.yellow(`\n🌫  Effects against Figma: ${r.findings.length} shadow, blur, fill, clipping or blending difference${r.findings.length === 1 ? '' : 's'}. Advisory.`));
          for (const f of r.findings.slice(0, 12)) console.log(C.yellow(`     ${f.message}`));
        } else if (r.compared) console.log(`\nℹ️  Effects against Figma: the ${r.compared} component${r.compared === 1 ? '' : 's'} read draw their shadows, blurs, fills, clipping and blending as Figma does.`);
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Effects against Figma');
  // ── Product screens against their Figma frames (advisory) ──────────────────
  _section('advice');
  // Each product's own page opened at the size and colour mode of each screen designed for it (the screen capture), its
  // system components compared with the screen's: which and how many, their order, the space between neighbours and
  // their alignment. Runs once the screen capture exists; "screenParity": false turns it off.
  if (cfg.screenParity !== false && !ONLY && !NO_FIGMA) {
    try {
      const { projectScreens } = await import('./screen-parity.mjs');
      const r = await projectScreens(ROOT, cfg);
      if (r) {
        mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
        writeFileSync(join(ROOT, OUT_DIR, 'screens.json'), JSON.stringify({ at: new Date().toISOString(), ...r }, null, 1) + '\n');
        const n = r.screens.reduce((k, x) => k + x.findings.length, 0);
        if (n) {
          console.log(C.yellow(`\n🖼  Product screens against Figma: ${n} place${n === 1 ? '' : 's'} where a product's page is laid out otherwise than its designed screen. Advisory.`));
          for (const sc of r.screens.filter((x) => x.findings.length)) { console.log(C.yellow(`     ${sc.product} (${sc.page}) against "${sc.name}"${sc.width ? ` at ${sc.width}px` : ''}:`)); for (const f of sc.findings.slice(0, 8)) console.log(C.yellow(`       · ${f.message}`)); }
        } else if (r.screens.length) console.log(`\nℹ️  Product screens against Figma: ${r.screens.length} designed screen${r.screens.length === 1 ? '' : 's'} match${r.screens.length === 1 ? 'es' : ''} the product's page (which components, their order, spacing and alignment).`);
        if (r.notCompared.length) console.log(`   Not compared: ${r.notCompared.join('; ')}.`);
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Product screens against their Figma frames');
  // ── Right-to-left (opt-in: ds-config rtl: true, advisory) ────────────────────
  _section('advice');
  // Physical properties that would not mirror in a right-to-left language, with the logical
  // property to use. Symmetric values mirror trivially and are not listed.
  if (cfg.rtl === true) {
    try {
      const { loadCssSources } = await import('./css-source.mjs');
      const { rtlFindings } = await import('./rtl-check.mjs');
      const { files } = loadCssSources(ROOT, [cfg.paths?.themeCSS, ...(cfg.paths?.pluginCSS ?? [])].filter(Boolean));
      const rtl = rtlFindings(files);
      if (rtl.length) {
        console.log(C.yellow(`\n⚠️  Right-to-left: ${rtl.length} declaration(s) would not mirror in a right-to-left language. Advisory.`));
        for (const f of rtl.slice(0, 20)) console.log(C.yellow(`     ${f.selector}  ${f.property}  (${f.at})  → ${f.use}`));
        if (rtl.length > 20) console.log(`     … ${rtl.length - 20} more`);
      } else console.log('\nℹ️  Right-to-left: every side-specific declaration mirrors (logical properties or symmetric values).');
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Right-to-left');
  // ── Closed vocabulary / raw containers (project-DECLARED, advisory) ────
  _section('advice');
  // Runs only when ds-config declares `closedVocab: { bannedTags, surfaces, suggest? }`. Counts the raw
  // container tags the project chose to ban, in its declared surfaces. Advisory: surfaces the count so a
  // "typed primitive, not a raw div" convention can trend down; never fails, never imposed.
  {
    const cv = cfg.closedVocab;
    if (cv && Array.isArray(cv.bannedTags) && cv.bannedTags.length && Array.isArray(cv.surfaces) && cv.surfaces.length) {
      try {
        const { scanBannedContainers } = await import('./vocab-check.mjs');
        const totals = {};
        for (const rel of cv.surfaces) {
          const abs = join(ROOT, rel); if (!existsSync(abs)) continue;
          let txt; try { txt = readFileSync(abs, 'utf8'); } catch { continue; }
          for (const [t, n] of Object.entries(scanBannedContainers(txt, cv.bannedTags))) totals[t] = (totals[t] || 0) + n;
        }
        const total = Object.values(totals).reduce((a, b) => a + b, 0);
        if (total) {
          console.log(C.yellow(`\n⚠️  Closed vocabulary (declared): ${total} raw container(s) across ${cv.surfaces.length} surface(s)${cv.suggest ? ` — ${cv.suggest}` : ' — prefer the DS primitive'}.`));
          for (const [t, n] of Object.entries(totals)) console.log(C.yellow(`     <${t}>: ${n}`));
          console.log('   Advisory: you declared these bans (ds-config → closedVocab); the engine only surfaces them.');
        }
      } catch { /* advisory: never fails */ }
    }
  }

  timing.mark('report: Closed vocabulary / raw containers');
  // ── Multi-brand token coverage (advisory) ───────────────────────────────
  _section('advice');
  // Brands come from resolveBrands (declared > a captured collections manifest that marks a brand
  // collection > none-with-a-suggestion). Plan-agnostic: it reads the snapshot the any-plan capture
  // wrote; an Enterprise file with extended collections just yields a richer manifest to exploit. For a
  // multi-brand DS every brand should define the SAME token set; a token in some brands but missing in
  // others is a hole an agent can't fill for the missing brand. Advisory; never fails, never imposed.
  {
    try {
      const { brandCoverage, resolveBrands } = await import('./brand-check.mjs');
      const vPath = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : join(ROOT, 'figma-vars.snapshot.json');
      let vsnap = null; try { vsnap = JSON.parse(readFileSync(vPath, 'utf8')); } catch { /* no snapshot */ }
      if (vsnap) {
        const { brands, source, suggest } = resolveBrands(cfg, vsnap);
        if (brands && brands.length >= 2) {
          const colorByBrand = {};
          for (const b of brands) colorByBrand[b] = new Set(Object.keys(vsnap.color?.[b] || {}).map((k) => k.replace(/\/color$/, '')));
          const { tokenUniverse, missing } = brandCoverage(colorByBrand);
          const holes = Object.keys(missing);
          const via = source === 'declared' ? '' : ` (from ${source})`;
          if (holes.length) {
            console.log(C.yellow(`\n⚠️  Multi-brand coverage${via}: ${holes.length}/${tokenUniverse} token(s) defined in some brands but missing in others (${brands.join(', ')}).`));
            for (const t of holes.slice(0, 20)) console.log(C.yellow(`     ${t} — missing in ${missing[t].join(', ')}`));
            if (holes.length > 20) console.log(`     … ${holes.length - 20} more`);
            console.log('   Advisory: every brand should define the same token set; the engine only surfaces the gaps.');
          } else if (tokenUniverse) {
            console.log(`\nℹ️  Multi-brand coverage${via}: all ${tokenUniverse} tokens are defined across every brand (${brands.join(', ')}).`);
          }
          // A brand changes values, never structure (brand-shape.mjs): each component's shape in each brand, from the
          // code capture, against the first brand's.
          try {
            const { brandShapeDiffs, brandShapeLines } = await import('./brand-shape.mjs');
            const { codeSnapshotPath } = await import('./names.mjs');
            const code = JSON.parse(readFileSync(resolve(ROOT, codeSnapshotPath(cfg)), 'utf8'));
            const lines = brandShapeLines(brandShapeDiffs(code.components ?? {}, brands));
            if (lines.length) { console.log(C.yellow(`\n⚠️  ${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(`   ${l}`)); }
          } catch { /* no code capture yet */ }
        } else if (suggest && suggest.length) {
          // Detected candidate multi-mode collections in the capture but no declared brands: nudge,
          // never assume (modes may be theme/density/locale, not brands).
          console.log(C.yellow(`\nℹ️  Multi-brand: detected ${suggest.length} multi-mode collection(s) in the capture. If any are brands, declare them in ds-config → brands[] to check cross-brand coverage:`));
          for (const s of suggest.slice(0, 8)) console.log(`     ${s.name}: ${s.modes.join(', ')}`);
        }
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Multi-brand token coverage');
  // ── Brands, Figma against the code (brand-modes.mjs, advisory) ──────────
  // Figma's brands (the brands snapshot, read by --figma-brands) against the brands' own stylesheets (brands.css):
  // each variable a brand sets in Figma, in each mode, set the same in its stylesheet. Runs when both are there.
  _section('advice');
  {
    try {
      const sheets = [].concat(cfg.brands?.css ?? []).filter((f) => typeof f === 'string');
      const bAt = join(ROOT, cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
      if (sheets.length && existsSync(bAt)) {
        const snap = JSON.parse(readFileSync(bAt, 'utf8'));
        if (snap._source === 'stylesheets') console.log('\nℹ️  Brands, Figma against the code: the brands were read from their stylesheets (--brands-css), so there is no Figma side to compare. Read Figma\'s brands (--figma-brands) to compare them.');
        else {
          const fb = await import('./figma-brands.mjs'), bm = await import('./brand-modes.mjs');
          const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
          const spec = resolveNamingSpec(cfg);
          const local = sheets.filter((f) => !/^https?:\/\//.test(f) && existsSync(resolve(ROOT, f)));
          const files = local.map((f) => ({ name: basename(f), css: readFileSync(resolve(ROOT, f), 'utf8'), source: f }));
          const modes = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
          const figmaBrands = fb.brandList(snap), codeBrands = fb.brandList(fb.brandsFromCss(files, { modes }));
          const lines = bm.brandParityLines(bm.brandParity(figmaBrands, codeBrands, { toVar: (t) => tokenToVar(t, spec) }), { brands: figmaBrands.length });
          if (lines.length) console.log((lines[0].startsWith('⚠️') ? C.yellow : (x) => x)(`\n${lines[0]}`) + (lines.length > 1 ? '\n' + lines.slice(1).map((l) => C.yellow(l)).join('\n') : ''));
          // The brand each theme belongs to, where the two sides say another (brand-tree.mjs).
          for (const d of (await import('./brand-tree.mjs')).parentsApart(figmaBrands, codeBrands)) console.log(C.yellow(`   ${d.name}: ${d.figma ? `under ${d.figma}` : 'under no brand'} in Figma, ${d.code ? `under ${d.code}` : 'under no brand'} in its stylesheet (what it extends or imports)`));
          if (local.length < sheets.length) console.log(`   Not read: ${sheets.filter((f) => !local.includes(f)).join(', ')} (an address, or a file that is not there). The full check reads only the project's own files: --brands-css reads an address.`);
        }
      }
    } catch { /* advisory: never fails */ }
  }

  timing.mark('report: Brands, Figma against the code');
  // ── External guidelines: optional live capture (Phase-1-style) ──────────────
  _section('advice');
  // Links in ds-config.json → guidelines.source (committed, NOT secret) are fetched and WRITTEN to their
  // committed files BEFORE intent-gen reads them, so the written guidelines reach the design intent.
  //   • notion: one page → guidelines.sources[0]              (token: NOTION_TOKEN in .env)
  //   • gitlab: one or several wiki pages / Markdown files    (token: GITLAB_TOKEN in .env, only ever
  //             sent to gitlab.com or GITLAB_HOST; public projects need none), each to its own file
  // Degrade-safe: no token / no access / network / rate limit -> keep the committed file, never fail the
  // audit. Tokens are read inside the fetchers and never logged.
  {
    const jobs = [];
    try {
      const { gitlabTargets, notionTargets } = await import('./intent-gen.mjs');
      for (const t of notionTargets(cfg)) {
        jobs.push({ provider: 'Notion', file: t.file, fetch: async () => (await import('./notion-fetch.mjs')).fetchNotionMarkdown(t.url, {}),
          missing: `Set NOTION_TOKEN in .env and share the page with the integration, or commit an export.` });
      }
      for (const t of gitlabTargets(cfg)) {
        jobs.push({ provider: 'GitLab', file: t.file, fetch: async () => (await import('./gitlab-fetch.mjs')).fetchGitlabMarkdown(t.url, {}),
          missing: `Check the link, put GITLAB_TOKEN (read_api) in .env for a private project, and GITLAB_HOST for a company GitLab, or commit the page as ${t.file}.` });
      }
    } catch { /* no GitLab config */ }
    for (const j of jobs) {
      try {
        const md = await j.fetch();
        const target = join(ROOT, j.file);
        if (md && md.trim()) {
          const prevMd = existsSync(target) ? readFileSync(target, 'utf8') : '';
          if (md !== prevMd) {
            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, md);
            console.log(`\n🔗 Guidelines refreshed from ${j.provider} → ${j.file}`);
          }
        } else if (!existsSync(target)) {
          console.log(C.yellow(`\n⚠️  Guidelines: could not fetch from ${j.provider} and no committed ${j.file} exists. ${j.missing}`));
        }
      } catch { /* degrade: keep whatever is committed */ }
    }
  }

  timing.mark('report: External guidelines');
  // ── The intent layer: read from GitLab when ds-config.json → intentLayer names it ─────────────
  // Its DSDS pages (why each piece exists, how to use it) are read through the API into their snapshot BEFORE
  // intent-gen, the contracts and the control center read them. Read again only when the branch's commit moved;
  // GitLab not reachable → the snapshot already there, said from which commit. Never fails the audit.
  // Every documentation source the project names (intent-layer.mjs → SOURCES), each read where it lives.
  let docSources = 0;
  try { docSources = (await import('./intent-layer.mjs')).configuredSources(cfg).length; } catch { /* none named */ }
  // In a round, read by its first step already (run-lock.mjs roundRead): its snapshot is the one just read.
  if (!ROUND_READ_DONE) try {
    const il = await import('./intent-layer.mjs');
    for (const { result, line } of await il.syncSources(ROOT, cfg, { offline: process.argv.includes('--offline') })) if (line) console.log('\n' + (result?.error ? C.yellow(line) : line));
    // ds-config.json → intentLayer.autoFix "commit": what the engine can fix in the layer is fixed and committed now,
    // drafts marked for the team (intent-changes.mjs → autoFix).
    const fixed = await (await import('./intent-changes.mjs')).autoFix(ROOT, cfg, { offline: process.argv.includes('--offline') });
    if (fixed) console.log('\n' + fixed);
    // Committed to the layer: the team's control center follows now, not at someone's next build.
    await followLayer(cfg);
  } catch (e) { console.log(C.yellow('\n⚠️  Documentation sources: not read (' + e.message + ')')); }

  timing.mark('report: The intent layer');
  // ── The states each component owes, as its intent-layer page names them (advisory) ─────────────
  _section('advice');
  // A page that names the states its component must have (front matter states:, a DSDS metadata.states): each one Figma
  // or the code has none of is a finding on that side, never a silence (owed-states.mjs). The differences list carries
  // it to the component's page and the Tasks, for whoever keeps that side.
  try {
    const il = await import('./intent-layer.mjs');
    const snap = il.readIntentLayer(ROOT, cfg);
    if ((snap?.entities ?? []).some((e) => e.states?.length)) {
      const { owedAcross, owedLines } = await import('./owed-states.mjs');
      const readJ = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
      const api = readJ(codeSnapshotPath(cfg))?.api ?? null;
      const names = [...new Set([...il.systemNames(ROOT, cfg), ...Object.keys(api ?? {})])].filter((n) => !_scopeNames.length || _scopeNames.includes(n));
      const pages = il.matchComponents(names, snap.entities, il.codeFilesOf(ROOT, cfg));
      const codeOf = (n) => { const a = api?.[n]; if (!a) return null; let text = ''; try { if (a.file) text = readFileSync(resolve(ROOT, a.file), 'utf8'); } catch { /* not read: its props alone */ } return { props: a.props ?? {}, text }; };
      const lines = owedLines(owedAcross(pages, { figmaProps: readJ(SNAP_COMP_PROPS) ?? {}, codeOf, cfg }));
      if (lines.length) { console.log(C.yellow(`\n${lines[0]}`)); for (const l of lines.slice(1)) console.log(/^\s{4}/.test(l) ? C.yellow(l) : l); }
    }
  } catch { /* advisory: never fails */ }

  timing.mark('report: The states each component owes');
  // ── Design-intent (adopt-aware OUTPUT, not a gate) ──────────────────────────
  _section('advice');
  // Aggregates this project's Figma annotations + code notes + facts + usage into
  // one private, merge-aware design-intent.json. Never affects pass/fail. This is
  // an AGNOSTIC engine, so the default adapts to the project instead of forcing a
  // file on everyone: it auto-generates only when the project has ADOPTED the layer
  // — an existing design-intent.json, a `docs.out` path, or `docs.auto: true` in
  // ds-config.json — or when this run passes --docs/--intent. A zero-signal project
  // gets no surprise private file. Force off with --no-docs or docs.auto: false.
  // Once adopted it stays fresh every run (like the contracts). Private → gitignored.
  const docsForced = process.argv.includes('--docs') || process.argv.includes('--intent');
  const docsOff    = process.argv.includes('--no-docs') || cfg.docs?.auto === false;
  const structSnap = join(ROOT, cfg.paths?.snapshotStructure || 'figma-structure.snapshot.json');
  const themeCss0  = Array.isArray(cfg.paths?.themeCSS) ? cfg.paths.themeCSS[0] : cfg.paths?.themeCSS;
  const intentOut  = cfg.docs?.out
    ? join(ROOT, cfg.docs.out)
    : join(themeCss0 ? dirname(join(ROOT, themeCss0)) : ROOT, 'design-intent.json');
  const docsAdopted = docsForced || cfg.docs?.auto === true || !!cfg.docs?.out || docSources > 0 || existsSync(intentOut);
  if (!docsOff && docsAdopted && (existsSync(structSnap) || NO_FIGMA)) {   // no Figma file: the components are the code's
    try {
      const { generateIntent } = await import('./intent-gen.mjs');
      const r = await generateIntent(ROOT, cfg, {});
      const glNote = r.guidelineSources ? ` · ${r.withGuidelines}/${r.components} w/ external guidelines (${r.guidelineSources} source${r.guidelineSources === 1 ? '' : 's'})` : '';
      const ilNote = r.intentLayerPages ? ` · ${r.withIntentLayer}/${r.components} w/ an intent-layer page` : '';
      console.log(`\n📓 Design intent → ${underRoot(ROOT, r.out)}  (${r.components} components · ${r.withDesign} w/ Figma notes · ${r.withCode} w/ code notes · ${r.authoredKept} authored kept${glNote}${ilNote})`);
      // What of the intent layer reaches the agents: each page used, thin or not used (the control center lists why).
      if (r.intentLayerPages) {
        try {
          const il = await import('./intent-layer.mjs');
          const snap = il.readIntentLayer(ROOT, cfg);
          const rep = il.useReport(snap, il.matchComponents(Object.keys(r.intent.components), snap.entities, il.codeFilesOf(ROOT, cfg)), { names: Object.keys(r.intent.components), codeExists: (f) => existsSync(resolve(ROOT, f)), from: il.namesFrom(ROOT, cfg), wrongOf: (await import('./intent-truth.mjs')).checkedLayer(ROOT, cfg, snap) });
          const todo = il.ACTIONS.filter(([k]) => !['keep', 'improve'].includes(k) && rep.actions[k]).map(([k, label]) => `${rep.actions[k]} ${label.toLowerCase()}`);
          console.log(`🧭 Intent layer for agents: ${rep.counts.used} pages used, ${rep.counts.thin} thin, ${rep.counts.notUsed} not used · ${r.components - r.withIntentLayer} components with no page${todo.length ? `\n   To do in the intent layer: ${todo.join(', ')} (each page with why and what to change: the control center's Intent layer page, --docs)` : ''}${rep.actions.fix ? `\n   ${rep.actions.fix} page${rep.actions.fix === 1 ? ' says' : 's say'} something the system contradicts: those sentences are left out of what the agents get until fixed (--check-intent lists each)` : ''}`);
          // What waits on a person, by who it waits on (ds-config.json → owners).
          try {
            const pr = await import('./intent-proposals.mjs'), db = await import('./decided-by.mjs');
            const on = db.waitingOn(pr.pendingOf(await pr.decidedLayer(ROOT, cfg), cfg));
            if (on.length) console.log(`   Waiting on a person: ${db.waitingLine(on)} (the Documentation page names each, --intent-decide lists the proposals)`);
          } catch { /* said on the Documentation page */ }
        } catch { /* the line above already says how many pages */ }
      }
    } catch (e) {
      console.log(C.yellow('\n⚠️  design-intent generation failed (never fails the audit): ' + e.message));
    }
    // Living control center — heavier artifact, kept OPT-IN: only on explicit --docs
    // (or ds-config.json → controlCenter.auto), from the project's template or, without one,
    // the engine's. It reads the design-intent just written above. (`showroom` is the
    // older name of the same config block and is still read.)
    const ccCfg = controlCenterOf(cfg) ?? cfg.showroom;
    if (docsForced || ccCfg?.auto) {
      try {
        const { generateControlCenter } = await import('./control-center-gen.mjs');
        const r = await generateControlCenter(ROOT, controlCenterOf(cfg) || !ccCfg ? cfg : { ...cfg, controlCenter: ccCfg }, {});
        console.log(r.kept ? `🖼  ${r.kept}` : `🖼  ControlCenter → ${underRoot(ROOT, r.out)}  (${r.components} components · filled ${r.filled.join(', ')})`);
      } catch (e) {
        console.log(C.yellow('\n⚠️  control center generation failed (never fails the audit): ' + e.message));
      }
    }
  }

  timing.mark('report: Design-intent');
  // ── Standard contract artifacts (auto OUTPUT, not a gate) ────────────────────
  _section('advice');
  // Emits the DTCG token dictionary + per-component *.contract.json (standard schema)
  // + contract.schema.json from the just-audited snapshots. Captured fields refresh
  // each run; authored fields are preserved (merge-aware). NO gate reads these — they
  // never affect pass/fail, and the files stay LOCAL (a .gitignore is dropped beside
  // them). ON by default so the contract never goes stale — it emits whenever there is
  // a vars snapshot to read (freshness gate). Opt out per-run with --no-contracts, or
  // per-project with ds-config.json → contracts.auto: false.
  const varsSnap = cfg.paths?.snapshotVars ? join(ROOT, cfg.paths.snapshotVars) : null;
  const contractsOff = process.argv.includes('--no-contracts') || cfg.contracts?.auto === false;
  if (!contractsOff && ((varsSnap && existsSync(varsSnap)) || NO_FIGMA)) {   // no Figma file: contracts from the code alone
    try {
      const { generateContracts } = await import('./contract-gen.mjs');
      const r = await generateContracts(ROOT, cfg, {});
      const issues = r.invalid.length ? ` · ⚠️ ${r.invalid.length} schema issue(s)` : '';
      console.log(r.kept ? `\n📐 ${r.kept}` : `\n📐 Contracts → ${underRoot(ROOT, r.outDir)}  (${r.components.length} component${r.components.length === 1 ? '' : 's'}${r.patterns?.length ? ` · ${r.patterns.length} pattern${r.patterns.length === 1 ? '' : 's'} and flow${r.patterns.length === 1 ? '' : 's'}` : ''} · ${r.tokenCount} DTCG tokens${issues})`);
      if (r.a2uiOut) console.log(`ℹ️  A2UI catalog → ${underRoot(ROOT, r.a2uiOut)}: ${r.a2uiSaid}`);
      else if (r.a2uiSaid) console.log(`⚠️  A2UI catalog not written: ${r.a2uiSaid}`);
      if (r.dsdsOut && r.components?.length) {
        // What else the view holds beside the components, and the version, which is the intent layer's when the engine
        // has been tried against it (contract-dsds.mjs dsdsVersionFor). Why it is not, when it is not, the intent layer's
        // own line says (doc-source-dsds.mjs versionNote).
        const n = r.dsdsCounts ?? {}, { DSDS_VERSION } = await import('./contract-dsds.mjs');
        const v = n.version ?? DSDS_VERSION;
        const plural = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
        const more = [n.tokens ? plural(n.tokens, 'token') : null, n.themes ? plural(n.themes, 'theme') : null, n.pages ? plural(n.pages, 'page') + ' of the intent layer' : null, n.shared ? plural(n.shared, 'shared rule') : null].filter(Boolean);
        const joined = more.length < 2 ? more.join('') : `${more.slice(0, -1).join(', ')} and ${more.at(-1)}`;
        console.log(`ℹ️  DSDS view → ${underRoot(ROOT, r.dsdsOut)}: the ${r.components.length} contract${r.components.length === 1 ? '' : 's'} in DSDS ${v},${v !== DSDS_VERSION ? ' the version your intent layer is written in,' : ''}${joined ? ` with ${joined},` : ''} for a team that documents its system in that format.`);
      }
      if (r.specsOut && r.components?.length) { const sp = await import('./contract-spec.mjs'); console.log(`ℹ️  Specs view → ${underRoot(ROOT, r.specsOut)}: the ${r.components.length} contract${r.components.length === 1 ? '' : 's'} in the ${sp.SPEC_FORMAT} format ${sp.SPEC_VERSION}, for a team that specifies its components that way.`); }
      if (r.propTypesOut) console.log(`ℹ️  Figma prop types → ${underRoot(ROOT, r.propTypesOut)}: type a component's props with its <Name>FigmaProps so tsc shows prop drift.`);
      // The WordPress view (contracts/wordpress), and the patch that brings the theme in line when the project names it.
      for (const l of (await import('./wordpress-theme.mjs')).auditLines(r.wordpress, cfg)) console.log(l);
      if (r.authoredIssues?.length) {
        // Every one, each at its place: a slip left unsaid is a rule the team believes holds and nothing reads.
        const file = r.authoredPath ? underRoot(ROOT, r.authoredPath) : 'contract.authored.json';
        console.log(C.yellow(`⚠️  ${file} has ${r.authoredIssues.length} problem${r.authoredIssues.length === 1 ? '' : 's'} with its shape. Each is read as nothing until it is fixed, so the rule it carries is off:`));
        for (const i of r.authoredIssues) console.log(C.yellow(`     · ${i}`));
      }
      if (r.droppedTokens?.length) {
        console.log(C.yellow(`⚠️  ${r.droppedTokens.length} token(s) dropped from the DTCG dictionary — a name collides with another token's path (a leaf vs a group), so it was not emitted:`));
        const said = new Map((r.tokenClashes ?? []).map((c) => [c.name, c.line]));
        for (const t of r.droppedTokens.slice(0, 20)) console.log(C.yellow(`     · ${said.get(t) ?? t}`));
      }
      // Change detection (advisory, never fails the audit): breaking vs additive contract
      // changes since the last run, newly-deprecated tokens, and undefined token references.
      const breaks  = (r.breaking || []).filter((c) => c.level === 'breaking');
      const deprecs = (r.breaking || []).filter((c) => c.level === 'deprecation');
      const additiveN = (r.breaking || []).filter((c) => c.level === 'additive').length;
      if (breaks.length) {
        console.log(C.yellow(`⚠️  ${breaks.length} breaking contract change(s) since the last run:`));
        for (const c of breaks.slice(0, 20)) console.log(C.yellow(`     · ${c.msg}${c.consumers ? `  · used by ${c.consumers} component(s) — a shared-contract change` : ''}`));
      }
      if (deprecs.length) {
        console.log(C.yellow(`⚠️  ${deprecs.length} token(s)/component(s) newly deprecated:`));
        for (const c of deprecs.slice(0, 12)) console.log(C.yellow(`     · ${c.msg}${c.consumers ? `  · used by ${c.consumers} component(s)` : ''}`));
      }
      if (additiveN) console.log(`   +${additiveN} additive change(s)`);
      // Decision status (advisory): which components are current / deprecated / experimental,
      // and any guidance that still sends an agent to a deprecated one (the "two right answers"
      // case). Only shown when the DS says something. Never fails. Full list with --status.
      {
        const sc = r.statusCounts || {};
        const si = r.statusIssues || [];
        const marked = (sc.deprecated || 0) + (sc.experimental || 0);
        if (marked || si.length) {
          const bits = [];
          if (sc.deprecated) bits.push(`${sc.deprecated} deprecated`);
          if (sc.experimental) bits.push(`${sc.experimental} experimental`);
          if (sc.current) bits.push(`${sc.current} marked current`);
          console.log(`ℹ️  Decision status: ${bits.join(' · ') || 'no component marked'}  (llms.txt tells agents which one won and why)`);
          if (si.length) {
            console.log(C.yellow(`⚠️  ${si.length} decision(s) an agent would misread:`));
            const detail = process.argv.includes('--status');
            for (const f of (detail ? si : si.slice(0, 12))) console.log(C.yellow(`     · ${f.msg}`));
            if (!detail && si.length > 12) console.log(C.dim('     Run with --status to list them all.'));
          }
        }
      }
      if (r.undefinedRefs?.length) {
        console.log(C.yellow(`⚠️  ${r.undefinedRefs.length} undefined token reference(s) — used in a contract but defined nowhere (silent-failure risk):`));
        for (const u of r.undefinedRefs.slice(0, 20)) console.log(C.yellow(`     · ${u}`));
      }
      if (r.storybookRead?.length) console.log(`📖 Storybook → ${r.storybookRead.length} component${r.storybookRead.length === 1 ? '' : 's'} read from the story files as the team wrote them: each prop's description, options and default, its stories as examples, its tags.`);
      // Where the team's stories and the code or Figma disagree (storybook-docs.mjs): one line each.
      if (r.storybookDiffers?.length) { const { differLines } = await import('./storybook-docs.mjs'); for (const l of differLines(r.storybookDiffers).slice(0, 20)) console.log(C.yellow(l)); }
      // Where a file generated from the code no longer says what the code does (component-api.mjs): one line each.
      for (const l of r.generated?.sure ?? []) console.log(C.yellow(`⚠️  [generated] ${l}.`));
      for (const l of r.generated?.unsure ?? []) console.log(C.yellow(`ℹ️  [generated] ${l}.`));
      // What the contracts leave their builders to decide alone, and how open each component is to restyling.
      if (r.leftOpen?.length) { const { silenceTotals, silenceKind } = await import('./contract-silence.mjs'); const t = silenceTotals(r.leftOpen); console.log(C.yellow(`ℹ️  Left open: ${t.silences} decision${t.silences === 1 ? '' : 's'} on ${t.components} component${t.components === 1 ? '' : 's'} that whoever builds from the contract makes alone (${Object.entries(t.byKind).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n} ${silenceKind(k)}`).join(' · ')}). rms-design-system-engine --query <component> lists each.`)); }
      if (r.restyle?.length) { const { opennessLines } = await import('./restyle-openness.mjs'); for (const l of opennessLines(r.restyle)) console.log(C.yellow(l)); }
      if (r.typeMismatches?.length) {
        console.log(C.yellow(`⚠️  ${r.typeMismatches.length} token type mismatch(es) — a token used where a different type is expected:`));
        for (const t of r.typeMismatches.slice(0, 20)) console.log(C.yellow(`     · ${t}`));
      }
      // Prune candidates (advisory): keep the library lean so an agent reads less and mis-picks
      // less. Deprecated tokens still present, variant axes that do not vary, and single-use
      // components - each a QUESTION, never a verdict. Never fails. Full list with --prune.
      {
        const pr = r.prune || {};
        const dt = pr.deprecatedTokens || [], dc = pr.deprecatedComponents || [];
        const sv = pr.singleOptionVariants || [], su = pr.singleUseComponents || [];
        const st = pr.sameTokens || [], ut = pr.singleUseTokens || [];   // the token budget
        if (pr.total) {
          const detail = process.argv.includes('--prune');
          console.log(C.yellow(`ℹ️  Prune candidates: ${pr.total} (leaner library = cheaper agent context). Advisory - decide keep or drop.`));
          const bits = [];
          if (dt.length) bits.push(`${dt.length} deprecated token(s)`);
          if (dc.length) bits.push(`${dc.length} deprecated component(s)`);
          if (sv.length) bits.push(`${sv.length} single-option variant(s)`);
          if (su.length) bits.push(`${su.length} single-use component(s)`);
          if (st.length) bits.push(`${st.length} group(s) of tokens with the same value written by hand`);
          if (ut.length) bits.push(`${ut.length} token(s) only one component uses`);
          console.log(C.dim(`     ${bits.join(' · ')}`));
          if (detail) {
            for (const t of dt) console.log(C.yellow(`     · deprecated token: ${t}`));
            for (const c of dc) console.log(C.yellow(`     · deprecated component: ${c}`));
            for (const v of sv) console.log(C.yellow(`     · single-option variant: ${v.component}.${v.prop} = "${v.option}" (axis does not vary - inline it?)`));
            for (const c of su) console.log(C.yellow(`     · single-use component: ${c} (composed by exactly one parent - inline?)`));
            for (const g of st) console.log(C.yellow(`     · same value written by hand: ${g.join(', ')} (keep one and point the others at it?)`));
            for (const t of ut) console.log(C.yellow(`     · token only one component uses: ${t} (keep it inside that component?)`));
          } else {
            console.log(C.dim('     Run with --prune to list them.'));
          }
        }
      }
      // Contract completeness (advisory). Reads the just-emitted contracts and reports how
      // agent-ready they are: how many carry a description, semantics (element/aria), and
      // whenNotToUse/useInstead guidance, then names the components missing a description (the
      // field agents lean on most). Advisory only, never fails; a thin field is a gap to author,
      // not a bug. --contract-completeness lists every component without a description.
      try {
        const cfiles = readdirSync(r.outDir).filter((f) => f.endsWith('.contract.json'));
        const rowsC = [], readC = [];
        for (const f of cfiles) {
          let j = null; try { j = JSON.parse(readFileSync(join(r.outDir, f), 'utf8')); } catch { continue; }
          readC.push(j);
          const parts = j.anatomy && typeof j.anatomy === 'object' ? Object.values(j.anatomy) : [];
          const guidance = !!(j.whenNotToUse || j.useInstead || j.codeGuidance?.whenNotToUse?.length) ||
            parts.some((p) => p && typeof p === 'object' && (p.whenNotToUse || p.useInstead));
          rowsC.push({
            name: j.id || f.replace(/\.contract\.json$/, ''),
            // The engine's own placeholder says nothing: a component with only that has no description.
            desc: !!(j.description && String(j.description).trim() && !/— captured from Figma by rms-design-system-engine\.$/.test(j.description)),
            // An element or a role said somewhere: an empty placeholder ({ element: null, aria: {} }) is none.
            sem: !!(j.semantics?.element || Object.keys(j.semantics?.aria ?? {}).length || j.accessibility?.element || j.accessibility?.role),
            guidance,
          });
        }
        if (rowsC.length) {
          const n = rowsC.length;
          const withDesc = rowsC.filter((x) => x.desc).length;
          const withSem = rowsC.filter((x) => x.sem).length;
          const withGuid = rowsC.filter((x) => x.guidance).length;
          // Each prop that says what it is for (prop-descriptions.mjs): the ones that say nothing, with where a description
          // goes, and one drafted for each code prop, as a patch a person applies when they ask.
          const pdm = await import('./prop-descriptions.mjs');
          const pd = pdm.propDescriptionsOf(ROOT, readC, { authored: cfg.contracts?.authored ?? 'contract.authored.json' });
          const pw = pdm.writePropDescriptions(ROOT, OUT_DIR, pd.components);
          if (pw.notOffered) console.log(pw.notOffered);
          _sc.contracts = { n, withDesc, withSem, withGuid, props: pd.totals };
          const noDesc = rowsC.filter((x) => !x.desc).map((x) => x.name);
          const detail = process.argv.includes('--contract-completeness');
          console.log(`ℹ️  Contract completeness: ${withDesc}/${n} have a description · ${withSem}/${n} have semantics · ${withGuid}/${n} carry whenNotToUse/useInstead guidance${pd.totals.total ? ` · ${pd.totals.described}/${pd.totals.total} props say what they are for` : ''}. Advisory only.`);
          if (noDesc.length) {
            console.log(C.yellow(`     ${noDesc.length} without a description` + (detail ? ':' : ' (run with --contract-completeness to list)')));
            if (detail) for (const nm of noDesc) console.log(`       · ${nm}`);
          }
          if (pd.totals.missing) {
            console.log(C.yellow(`     ${pd.totals.missing} prop${pd.totals.missing === 1 ? '' : 's'} without a description` + (detail ? ':' : ' (run with --contract-completeness to list)')));
            if (detail) for (const l of pdm.propDescriptionLines(pd)) console.log(`     ${l}`);
            if (pw.path) console.log(`     ↳ ${pw.patched} drafted, to approve: ${pw.path} (rms-design-system-engine --prop-descriptions lists them; apply it only when asked)`);
          }
        }
      } catch { /* advisory: never fails the audit */ }

      // Code Connect validation (advisory). Code Connect is a DOWNSTREAM artifact - it can be
      // stale (QBDS: "do NOT seed truth from it"). We NEVER call the plan-gated Code Connect API; we
      // read only committed *.figma.* files already in the repo and diff their mappings against the
      // just-emitted contracts, joined by Figma node id. Detected, never imposed: no CC files = no-op
      // (any-plan projects unchanged). Opt-in file list via ds-config codeConnect.files.
      try {
        const declared = (cfg.codeConnect?.files ?? []).flat().filter(Boolean);
        const ccFiles = declared.length
          ? declared.map((p) => join(ROOT, p)).filter((p) => existsSync(p))
          : collectSourceFiles(ROOT).filter((p) => /\.figma\.(t|j)sx?$/.test(p));
        if (ccFiles.length) {
          const { parseCodeConnect, codeConnectFindings } = await import('./codeconnect-check.mjs');
          const contracts = [];
          for (const f of readdirSync(r.outDir).filter((f) => f.endsWith('.contract.json'))) {
            try { contracts.push(JSON.parse(readFileSync(join(r.outDir, f), 'utf8'))); } catch { /* skip */ }
          }
          const entries = [];
          for (const f of ccFiles) {
            try { for (const e of parseCodeConnect(readFileSync(f, 'utf8'))) entries.push({ ...e, file: slashed(relative(ROOT, f)) }); } catch { /* skip unreadable */ }
          }
          const { findings, checked, matched } = codeConnectFindings(entries, contracts);
          const stale = findings.filter((f) => f.kind !== 'no-contract');
          const noContract = findings.filter((f) => f.kind === 'no-contract');
          if (findings.length) {
            const detail = process.argv.includes('--code-connect');
            console.log(C.yellow(`ℹ️  Code Connect: ${stale.length} stale/invalid mapping(s)${noContract.length ? ` · ${noContract.length} mapping(s) with no matching contract` : ''} across ${checked} connect(s) (${matched} matched a contract). Code Connect is downstream - fix the mapping, not the contract. Advisory.`));
            if (detail) {
              for (const f of stale) console.log(C.yellow(f.kind === 'unknown-prop'
                ? `     · ${f.component}: prop "${f.figmaProp}" is not in the contract (renamed or removed?)`
                : `     · ${f.component}: option "${f.option}" for "${f.figmaProp}" is not in the contract`));
              for (const f of noContract) console.log(C.dim(`     · ${f.component}: node ${f.nodeId || '?'} has no emitted contract (out of scope, or a stale connect)`));
            } else {
              console.log(C.dim('     Run with --code-connect to list them.'));
            }
          } else if (matched) {
            console.log(C.dim(`ℹ️  Code Connect: ${matched} mapping(s) agree with the contract.`));
          }
        }
      } catch { /* advisory: never fails the audit */ }
    } catch (e) {
      console.log(C.yellow('\n⚠️  contracts: generation failed (never fails the audit): ' + e.message));
    }
  }

  timing.mark('report: Standard contract artifacts');
  // ── Accessibility from the code, no browser (advisory) ──────────────────
  _section('a11y');
  // Always runs, with or without a page to open: names, focus styles, keyboard and aria mistakes read from the
  // markup and the CSS. The browser check below deepens it when it can run. Off with ds-config "a11yStatic": false.
  if (cfg.a11yStatic !== false) {
    try {
      const { staticA11y } = await import('./a11y-static.mjs');
      const whole = staticA11y(ROOT);
      const { files } = whole;
      // Kept whole, for what reports the code alone (a first look with no Figma file): never a scoped run's part of it.
      if (!SCOPE_COMPONENTS.length) try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'a11y-static.json'), JSON.stringify({ at: new Date().toISOString(), files, findings: whole.findings }) + '\n'); } catch { /* keeping it never breaks a run */ }
      // What it found in the whole project, by kind, counted (check-fires.mjs): every check it runs, 0 or more.
      try {
        const byKind = {};
        for (const f of whole.findings) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
        noteA11y(byKind, (await import('./check-counts.mjs')).a11yKindsIn('a11y-static.mjs'));
      } catch { /* counting never breaks a run */ }
      // Scoped to components: only the findings about them. A finding is the component's when the element or rule it
      // points at carries the component's class (class="button-primary", .button-primary {), or when it is inside the
      // component's own file, the one whose first element carries that class. A page that only uses the component, or
      // styles it among other things, keeps its other findings (a scoped run once listed every page's as the component's).
      const ownFiles = new Set();
      let _isScopeFinding = () => true;
      if (_scopeForms.length) {
        const texts = new Map();
        const textOf = (rel) => { if (!texts.has(rel)) { let t = ''; try { t = readFileSync(join(ROOT, rel), 'utf8'); } catch { /* unreadable */ } texts.set(rel, t); } return texts.get(rel); };
        const classesIn = (str) => {
          const out = new Set();
          for (const m of String(str).matchAll(/\bclass(?:Name)?\s*=\s*["'`]([^"'`]*)["'`]/g)) for (const c of m[1].split(/\s+/)) out.add(_norm(c));
          for (const m of String(str).matchAll(/(?:^|[\s,>+~(])\.(-?[A-Za-z_][\w-]*)/gm)) out.add(_norm(m[1]));
          return out;
        };
        const isScope = (cls) => _scopeForms.some((f) => cls.has(f.nameNorm) || cls.has(f.selNorm));
        // The opening tag or rule head a finding points at: from its line to the first > or {.
        const at = (rel, line) => { const rest = textOf(rel).split('\n').slice(Math.max(0, line - 1), line + 11).join('\n'); return rest.slice(0, (rest.search(/[>{]/) + 1) || rest.length); };
        for (const rel of new Set(whole.findings.map((f) => f.file))) {
          const first = /^\s*(?:<template[^>]*>\s*)?(<[A-Za-z][^>]*>)/.exec(textOf(rel).replace(/<!--[\s\S]*?-->/g, ''));
          if (first && isScope(classesIn(first[1]))) ownFiles.add(rel);
        }
        _isScopeFinding = (f) => ownFiles.has(f.file) || isScope(classesIn(at(f.file, f.line))) || _mentionsIn(f.desc).some((c) => _scopeNames.includes(c));
      }
      const findings = whole.findings.filter(_isScopeFinding);
      const outside = whole.findings.length - findings.length;
      _a11yCount.static = findings.length;
      if (findings.length) {
        const count = (k) => findings.filter((f) => f.kind === k).length;
        const parts = [['name', 'with no accessible name'], ['focus', 'focus outline removed and not put back'], ['keyboard', 'keyboard'], ['aria', 'aria'],
          ['language', 'page with no language'], ['heading', 'page with no main heading or several'], ['zoom', 'zoom blocked'], ['motion', 'animation with no reduced-motion alternative'],
          ['shortcut', 'single-key shortcut'], ['timing', 'closes on a short timer'], ['gesture', 'needs two fingers'], ['motionact', 'works by moving the device']].filter(([k]) => count(k)).map(([k, w]) => `${count(k)} ${w}`);
        console.log(C.yellow(`\n♿ Accessibility from the code (no browser needed): ${findings.length} finding${findings.length === 1 ? '' : 's'} in ${files.markup} markup and ${files.styles} style file${files.styles === 1 ? '' : 's'} (${parts.join(' · ')}). Advisory.`));
        const all = process.argv.includes('--a11y');
        for (const f of findings.slice(0, all ? findings.length : 15)) console.log(C.yellow(`     ${f.file}:${f.line}  ${f.desc}`));
        if (!all && findings.length > 15) console.log(`     and ${findings.length - 15} more; run with --a11y to list them all.`);
      } else if (files.markup || files.styles) {
        console.log(_scopeForms.length
          ? C.green(`\n♿ Accessibility from the code (no browser needed): nothing found for ${_scopeNames.join(', ')} in ${files.markup} markup and ${files.styles} style file${files.styles === 1 ? '' : 's'}.`)
          : C.green(`\n♿ Accessibility from the code (no browser needed): nothing found in ${files.markup} markup and ${files.styles} style file${files.styles === 1 ? '' : 's'}.`));
      }
      if (outside) console.log(C.dim(`   … ${outside} finding(s) outside ${_scopeNames.join(', ')} - not audited in this scoped run`));
    } catch (e) { console.log(C.dim(`ℹ️  Accessibility from the code not checked: ${e.message}`)); }
  }

  timing.mark('report: Accessibility from the code, no browser');
  // ── Agent instruction files tell the truth (advisory) ──────────────────
  _section('advice');
  // AGENTS.md, CLAUDE.md, DESIGN.md, Cursor/Copilot rules and skills state design-system names from memory;
  // a wrong one makes every agent that reads it build the wrong thing. Each name they state is checked against
  // the catalog, the code API, the declared CSS variables and the tokens. Off with ds-config "steering": false.
  if (cfg.steering !== false) {
    try {
      const { findSteeringFiles, steeringTruth, steeringFindings, steeringLine, mandateOf } = await import('./steering-check.mjs');
      const contractsDir = cfg.contracts?.out ?? 'contracts';
      const files = findSteeringFiles(ROOT, { skip: [contractsDir, 'node_modules', ...ENGINE_DIRS] });
      if (files.length) {
        const readJson = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
        const catalog = readJson(join(contractsDir, 'catalog.json'));
        const api = readJson(codeSnapshotPath(cfg)).api ?? {};
        const cssVars = [...new Set([...readThemeCSS().matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
        const tokenNames = [];
        try {
          const vs = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8'));
          for (const mode of Object.values(vs.color || {})) for (const k of Object.keys(mode)) tokenNames.push(k);
          for (const k of Object.keys(vs.sizing || {})) tokenNames.push(k);
        } catch { /* no vars snapshot: token paths are not checked */ }
        const truth = steeringTruth({ catalog, api, cssVars, tokenNames: [...new Set(tokenNames)] });
        const found = files.flatMap((f) => steeringFindings(f.text, truth).map((x) => steeringLine(f.file, x)));
        const names = files.map((f) => f.file).join(', ');
        if (found.length) {
          console.log(C.yellow(`\n🧭 Agent instruction files: ${found.length} design-system name${found.length === 1 ? '' : 's'} that do${found.length === 1 ? 'es' : ''} not exist (${names}). An agent that reads them builds the wrong thing: fix the line, or point the file at ${contractsDir}/llms.txt instead of restating names. Advisory.`));
          for (const l of found.slice(0, 20)) console.log(C.yellow(`     ${l}`));
          if (found.length > 20) console.log(C.yellow(`     and ${found.length - 20} more`));
        } else {
          console.log(C.green(`\n🧭 Agent instruction files (${names}): every design-system name they state exists.`));
        }
        // a file about the design system that only says what not to use.
        const forbidOnly = files.filter((f) => mandateOf(f.text, truth.components).onlyForbids).map((f) => f.file);
        if (forbidOnly.length) console.log(C.yellow(`     ${forbidOnly.join(', ')} ${forbidOnly.length === 1 ? 'says' : 'say'} what not to use, never what to use. One sentence saying the design system is installed and its components are the ones to use moved most generations onto it in a public benchmark (16 of 57 → 43 of 55): add it, or point the file at ${contractsDir}/llms.txt. Advisory.`));
      }
    } catch (e) { console.log(C.dim(`ℹ️  Agent instruction files not checked: ${e.message}`)); }
  }

  timing.mark('report: Agent instruction files tell the truth');
  // ── The Figma file's own hygiene (advisory) ──────────────────────────────
  _section('advice');
  // Values with no variable or style, detached instances, variants with no auto layout, components with no
  // description, variables bound outside their scope or left on all scopes: read from the hygiene record the
  // component-values sweep writes and the vars snapshot's variableScopes. For whoever keeps the Figma
  // file; the parity never changes Figma. Silent until the sweep carries the record. Off with "figmaHygiene": false.
  if (cfg.figmaHygiene !== false) {
    try {
      const { hygieneBlock, hygieneScore, hygieneFindings, withBlocks } = await import('./figma-hygiene.mjs');
      const values = JSON.parse(readFileSync(join(ROOT, 'component-values.snapshot.json'), 'utf8'));
      let skel = null;
      try { skel = JSON.parse(readFileSync(join(ROOT, (await import('./figma-capture.mjs')).componentFiles(cfg).skeleton), 'utf8')); } catch { /* no building blocks read */ }
      const only = _scopeNames.length ? _scopeNames : null;
      // Each variable's scopes, when the Figma capture recorded them.
      let scopes = null;
      try { scopes = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')).variableScopes ?? null; } catch { /* no vars snapshot */ }
      const lines = hygieneBlock(withBlocks(values, skel), { only, scopes, all: process.argv.includes('--hygiene') });
      if (lines.length) {
        const clean = !hygieneFindings(withBlocks(values, skel), { only, scopes }).length;
        console.log((clean ? C.green : C.yellow)(`\n${lines[0]}`));
        for (const l of lines.slice(1)) console.log(C.yellow(l));
        _sc.hygiene = hygieneScore(values, { only, scopes });
        // Each value with no variable, matched to the system's (token-match.mjs): the variable that holds it, else the
        // nearest; and the bindings for the exact ones, as --figma-change takes them, for a person to sign off.
        try {
          const tm = await import('./token-match.mjs');
          const varsSnap = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8'));
          const matches = tm.figmaMatches(values, varsSnap, { leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg) }).filter((m) => !only || only.includes(m.component));
          if (matches.length) {
            console.log(C.yellow(`   The variables for ${matches.length} value${matches.length === 1 ? '' : 's'} with none:`));
            // Notes on the findings above (each already listed), never findings of their own: three spaces, no bullet.
            for (const m of matches.slice(0, 12)) console.log(C.yellow(`   - ${m.component}: ${m.field} ${m.value} on ${m.at}, ${tm.matchLine(m.match)}`));
            const ops = tm.bindOps(matches), dir = join(dirname(codeSnapshotPath(cfg)), 'handback', 'figma-binds');
            const named = Object.keys(ops);
            if (named.length) {
              mkdirSync(join(ROOT, dir), { recursive: true });
              for (const c of named) writeFileSync(join(ROOT, dir, `${c}.ops.json`), JSON.stringify(ops[c], null, 2) + '\n');
              console.log(C.yellow(`   The bindings for the exact ones, per component, in ${slashed(dir)}: when the person says yes, rms-design-system-engine --figma-change <component> "bind its values to the system's variables" --ops ${slashed(dir)}/<component>.ops.json`));
              if (named.length > 1) console.log(C.yellow(`   Or all ${named.length} components in one run, with one yes: rms-design-system-engine --figma-binds`));
            }
          }
        } catch { /* no vars snapshot: nothing to match against */ }
      }
    } catch { /* no component-values.snapshot.json: nothing to read */ }
  }

  timing.mark('report: The Figma file’s own hygiene');
  // ── Accessibility the design owes (design-a11y.mjs, advisory) ─────────────────
  // An interactive component with no focus state or a focus ring under 3:1, an error state with no message, a control
  // under 24px, no role note or no name where it needs one, a text or icon colour under its contrast on the surfaces it
  // is drawn on in any mode: read from the props, structure and variables snapshots, for whoever keeps the Figma file
  // (--figma-edits puts each on the design team's to do list). Off with "designA11y": false. Part of accessibility, so
  // --only accessibility shows it.
  _section('a11y');
  if (cfg.designA11y !== false && (!ONLY || ONLY.a11y)) {
    try {
      const { designA11yGaps, designA11yBlock, unmeasuredOnSurface, systemSurfaces } = await import('./design-a11y.mjs');
      const props = JSON.parse(readFileSync(join(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8'));
      let struct = {}, vars = null;
      try { struct = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}; } catch { /* heights unknown */ }
      try { vars = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8')); } catch { /* colours unknown */ }
      const scope = _scopeNames.length ? _scopeNames : null;
      const unmeasured = vars ? unmeasuredOnSurface(vars, struct, { surfaces: systemSurfaces(vars, cfg.a11y?.surfaces ?? null), only: scope }) : [];
      let skeleton = null;
      try { skeleton = JSON.parse(readFileSync(join(ROOT, (await import('./figma-capture.mjs')).componentFiles(cfg).skeleton), 'utf8')); } catch { /* the layers not read yet: no reading order */ }
      // What the browser measured on the code (a11y-facts.json): what Tab reaches there is a control, whatever its name says.
      const measured = (await import('./contract-a11y.mjs')).readA11yFacts(ROOT)?.components ?? null;
      const closest = (await import('./design-a11y.mjs')).closestPasses({ props, structure: struct, vars, cfg, skeleton, measured, only: scope });
      const lines = designA11yBlock(designA11yGaps({ props, structure: struct, vars, cfg, skeleton, measured, only: scope, primitives: (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, cfg), leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg) }), { unmeasured, closest });
      if (lines.length) { console.log(C.yellow(`\n${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(l)); }
    } catch { /* no props snapshot: nothing to read */ }
    // The designed screens themselves, once read (--figma-a11y): each text and lone icon against what is behind it, a
    // control under 24 by 24. A run scoped to some components leaves the screens to the full one.
    if (!_scopeNames.length) try {
      const sa = await import('./screen-a11y.mjs');
      const snap = JSON.parse(readFileSync(join(ROOT, cfg.paths?.screenA11y ?? slashed(join(dirname(cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'figma-screen-a11y.snapshot.json'))), 'utf8'));
      const { annotatedRole } = await import('./design-a11y.mjs');
      let props = {};
      try { props = JSON.parse(readFileSync(join(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* roles from names */ }
      const roles = Object.fromEntries(Object.entries(props).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object').map(([k, v]) => [k, annotatedRole(v)]).filter(([, r]) => r));
      const lines = sa.screenA11yLines(sa.screenA11yFindings(snap, { roles }), { screens: (snap.screens ?? []).length });
      if (lines.length) { console.log(C.yellow(`\n${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(l)); }
    } catch { /* the screens not read for accessibility yet (--figma-a11y) */ }
  }

  timing.mark('report: Accessibility the design owes');
  // ── A workaround built around a component is a missing API (advisory) ────
  _section('advice');
  // A screen's own control laid over a design-system component (a clear button over a field, actions over a
  // row) is reported to the design-system side: the component is missing a slot or prop, the screen is not
  // wrong. Off with "workarounds": false.
  if (cfg.workarounds !== false) {
    try {
      const { projectWorkarounds, workaroundLines, missingApis } = await import('./workaround-check.mjs');
      const { loadLocator } = await import('./component-locator.mjs');
      const loc = await loadLocator(ROOT, cfg);
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const names = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(cfg.componentSelectors ?? {})])];
      let found = projectWorkarounds(ROOT, { names, classFor: loc.classFor, componentFiles: cfg.componentFiles ?? {}, excludeDirs: cfg.scanExcludeDirs ?? [], excludeFiles: cfg.scanExcludeFilenames ?? [] });
      if (_scopeNames.length) found = found.filter((f) => f.host.kind !== 'component' || _scopeNames.includes(f.host.name));
      const lines = workaroundLines(found);
      if (lines.length) {
        console.log(C.yellow(`\n🧩 Built around a component: ${lines.length} place${lines.length === 1 ? '' : 's'} where a screen lays its own control over a component. The component may be missing a slot or prop: send it to the design system, the screen is not wrong. Advisory.`));
        for (const l of lines) console.log(C.yellow(`     ${l}`));
      }
      // The same thing built around the same component in more than one file is the component's gap, not one screen's
      // oddity, and it belongs to whoever owns the component. Written out too, so the control center's Documentation page
      // can list it as a component lacking a piece rather than drafting more documentation about working around it.
      const gaps = missingApis(found);
      if (gaps.length) {
        console.log(C.yellow(`\n🧩 Built around the same component in more than one place: ${gaps.length} piece${gaps.length === 1 ? '' : 's'} the design system does not have. Documentation does not fix these; the component does.`));
        for (const g of gaps) console.log(C.yellow(`     ${g.component}: .${g.action} built by hand in ${g.files.length} files (${g.files.slice(0, 3).join(', ')}${g.files.length > 3 ? `, +${g.files.length - 3}` : ''})`));
      }
      try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'missing-apis.json'), JSON.stringify({ $description: 'Pieces a component does not have, found by the same thing being built around it in more than one file.', at: new Date().toISOString(), gaps }, null, 2) + '\n'); } catch { /* the lines above still said it */ }
    } catch (e) { console.log(C.dim(`ℹ️  Workarounds around components not checked: ${e.message}`)); }
  }

  // A check a person has had to call wrong more than once is the loudest problem the engine has about itself: people
  // stop reading the lines it writes, and then miss the true one. Said whatever this run found, because the point is
  // the check rather than today's lines, and the findings themselves are never hidden by having been marked.
  try {
    const { wrongLines } = await import('./wrong.mjs');
    const lines = wrongLines(ROOT);
    if (lines.length) { console.log(C.yellow(`\n🔁 ${lines[0]}`)); for (const l of lines.slice(1)) console.log(C.yellow(`   ${l}`)); }
  } catch { /* nothing marked wrong, or the file is not readable */ }

  timing.mark('report: A workaround built around a component is a missing API');
  // ── What people corrected, and what each correction became ─────────────────
  // A lesson is a correction kept with why, proposed in the strongest form that holds it (a check, a step in the
  // agent rules, a rule for the guidelines), and written there on the person's yes. One line: how many hold, what waits
  // for a yes (a lesson, a rule a repeated finding proposes, a line an agent wrote that a person changed since), and
  // which came back with the guard that did not hold. --lessons lists them.
  try {
    const ls = await import('./lessons.mjs');
    ls.sweepCorrections(ROOT);
    const line = ls.lessonsLine(ls.projectLessons(ROOT, cfg));
    if (line) console.log((/came back|waiting|proposed|to confirm/.test(line) ? C.yellow : C.dim)(`\n🧠 ${line}`));
  } catch { /* no lessons yet, or the files are not readable */ }

  timing.mark('report: What people corrected, and what each correction became');
  // What people wrote in the control center and saved into the project (written.mjs): proposals, and what was refused.
  await sayWritten(cfg, (l) => console.log(/^(📝|⚠️)/.test(l) ? C.yellow(`\n${l}`) : C.yellow(l)));
  // ── One log of what the team decided ───────────────────────────────────────
  // Every decision a person makes is already recorded, each in its own file and each for its own reason. Gathered
  // into one log, a person reads one page instead of four, and an agent is told what was already ruled out and why:
  // an agent that does not know a thing was considered and rejected proposes it again, every time it is asked.
  // Written, never decided here: the file is a view of decisions made elsewhere.
  try {
    const { gatherDecisions, decisionsMarkdown } = await import('./decisions.mjs');
    const view = gatherDecisions(ROOT);
    if (view.total) {
      mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
      writeFileSync(join(ROOT, OUT_DIR, 'DECISIONS.md'), decisionsMarkdown(view));
      console.log(C.dim(`\n🗒  ${view.total} decision${view.total === 1 ? '' : 's'} the team made${view.ruledOut ? `, ${view.ruledOut} ruling an option out` : ''}: ${OUT_DIR}/DECISIONS.md, and beside each component's Changelog in the control center. Agents are given the ones that rule something out, so a rejected option is not proposed again.`));
      // An option a decision ruled out that is back in Figma or the code, and a decision about a component that is gone
      // (ruled-out-returns.mjs), a choice nobody follows, a reason that stopped being true and two decisions that contradict
      // (decision-check.mjs): each quotes the decision and asks for a new one, never a quiet return.
      try {
        const { checkDecisions, decisionCheckLines } = await import('./decision-check.mjs');
        for (const l of decisionCheckLines(checkDecisions(ROOT, cfg, { view }))) console.log(l.warn ? C.yellow(l.text) : C.dim(l.text));
      } catch { /* the system's facts are not readable yet */ }
    }
  } catch { /* nothing decided yet, or the files are not readable */ }

  timing.mark('report: One log of what the team decided');
  // ── What the engine is sure of, in the files it owns ───────────────────────
  // A project with no intent layer gets everything the Documentation page finds as a list and nothing else, and most
  // of those lines are never carried into a file by hand. Some of them the engine is not guessing at: it read the
  // element a component renders, it can see an authored note that repeats its description, and a check already read
  // the product's own first use of it. Those go into the authored contract - the engine's own file and no other -
  // where the project says it may (ds-config.json → writes.engine). What is judgement is written as a draft, marked,
  // and what needs a person stays a task.
  if (cfg.engineFixes !== false) try {
    const { sureFixes, applyFixes, fixLines } = await import('./engine-fixes.mjs');
    const { mayWrite } = await import('./writes.mjs');
    const { codeComponents, textReader } = await import('./component-source.mjs');
    const read = textReader();
    const snapDesc = (() => { try { return JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}; } catch { return {}; } })();
    const firstUse = (() => { try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'page-system.json'), 'utf8')).firstUse ?? {}; } catch { return {}; } })();
    const clean = (c) => String(c ?? '').replace(/\s+(?:data-[\w-]+|class|className)=(?:"[^"]*"|'[^']*')/g, '').replace(/\s+/g, ' ').trim();
    const components = {};
    for (const k of codeComponents(ROOT, cfg, read)) {
      components[k.name] = { codeText: read(join(ROOT, k.file)), description: snapDesc[k.name]?.description ?? null, realUse: clean(firstUse[k.name]?.code) || null };
    }
    const authoredFile = cfg.contracts?.authored ?? 'contract.authored.json';
    let authored = {}; try { authored = JSON.parse(readFileSync(join(ROOT, authoredFile), 'utf8')); } catch { /* none yet: everything is empty */ }
    const fixes = sureFixes({ components, authored });
    const { answer: may, why: whyNot } = mayWrite(cfg, 'engine');
    if (fixes.length) {
      if (may === 'yes') applyFixes(ROOT, fixes, { file: authoredFile });
      for (const l of fixLines(fixes, { may, why: whyNot, file: authoredFile })) console.log(may === 'no' ? C.yellow(l) : C.dim(l));
      if (may === 'ask') console.log(C.dim('     Say yes and the engine writes them (rms-design-system-engine --writes engine yes writes them on every run from now on).'));
    }
  } catch (e) { console.log(C.dim(`ℹ️  What the engine is sure of was not written: ${e.message}`)); }


  timing.mark('report: What the engine is sure of, in the files it owns');
  // ── A primitive written by hand (advisory) ─────────────────────────────
  _section('advice');
  // A plain element styled as a primitive the owner declared in "primitives" (a <span> with the body text style
  // and the secondary colour is <Text size="medium" color="secondary">). No token check sees it, its values are
  // the system's own. Only with a declared table.
  if (Array.isArray(cfg.primitives) && cfg.primitives.length) {
    try {
      const { projectPrimitives, primitiveLine } = await import('./primitives.mjs');
      const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      let found = projectPrimitives(ROOT, cfg);
      if (_scopeNames.length) found = found.filter((f) => _scopeNames.some((n) => norm(n) === norm(f.primitive.component)));
      if (found.length) {
        console.log(C.yellow(`\n🧩 Primitives written by hand: ${found.length} plain element${found.length === 1 ? '' : 's'} styled as a primitive the design system has (primitives in ds-config.json). Use the component. Advisory.`));
        for (const f of found.slice(0, 20)) console.log(C.yellow(`     ${primitiveLine(f, f.file)}`));
        if (found.length > 20) console.log(C.yellow(`     and ${found.length - 20} more`));
      }
    } catch (e) { console.log(C.dim(`ℹ️  Primitives written by hand not checked: ${e.message}`)); }
  }

  timing.mark('report: A primitive written by hand');
  // ── Tailwind arbitrary values (advisory) ────────────────────────────────
  _section('advice');
  // rounded-[4px], bg-[#ff00aa]: a literal written into a class name, where no CSS rule and no literal check
  // sees it. Each is compared with the project's own @theme: the utility to write when a theme value is the
  // same, or "not a design-system value". Only in a project that uses Tailwind. Off with "tailwind": false.
  if (cfg.tailwind !== false) {
    try {
      const { projectArbitrary, arbitraryLine } = await import('./tailwind-check.mjs');
      const { tailwind, findings } = projectArbitrary(ROOT, readThemeCSS());
      // Each component's own classes against what Figma states for it: height, padding, corner, colours.
      if (tailwind) {
        const { projectTheme, spacingBase } = await import('./tailwind-check.mjs');
        const { tailwindFindings, findingLine } = await import('./tailwind-classes.mjs');
        const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
        const spec = resolveNamingSpec(cfg);
        const themeCss = readThemeCSS();
        let structure = {}, sizing = {};
        try { structure = JSON.parse(readFileSync(join(ROOT, SNAP_STRUCT), 'utf8')).components ?? {}; } catch { /* no structure snapshot */ }
        try { sizing = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8')).sizing ?? {}; } catch { /* no sizing */ }
        if (_scopeNames.length) structure = Object.fromEntries(Object.entries(structure).filter(([n]) => _scopeNames.includes(n)));
        const files = {};
        for (const [n, p] of Object.entries(cfg.componentFiles ?? {})) for (const f of [p].flat()) { try { files[n] = (files[n] ?? '') + readFileSync(join(ROOT, f), 'utf8'); } catch { /* missing file */ } }
        // Each variant, state, measure and mode (tailwind-classes.mjs), with the theme a v3 config gives too.
        const twRead = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return null; } };
        const vars = twRead(SNAP_VARS) ?? {};
        const snapDir = dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
        const modes = (cfg.figma?.modes ?? []).slice(1).filter((m) => m?.snapshotKey && m.cssSelector);
        const diffs = tailwindFindings({ structure, files, theme: projectTheme(ROOT, themeCss), base: spacingBase(themeCss), varOf: (tok, raw) => tokenToVar(tok, spec, { raw }), sizing,
          typography: vars.typography ?? {}, stateBindings: twRead(cfg.paths?.stateBindings ?? 'component-state-bindings.json') ?? {},
          effects: twRead(cfg.paths?.snapshotEffects ?? slashed(join(snapDir, 'figma-effects.snapshot.json')))?.components ?? {},
          motion: twRead(cfg.paths?.snapshotMotion ?? slashed(join(snapDir, 'figma-motion.snapshot.json')))?.components ?? {},
          modes, colours: vars.color ?? {}, themeCss });
        const read = Object.keys(structure).filter((n) => files[n]).length;
        if (diffs.length) {
          console.log(C.yellow(`\n🎯 Tailwind classes against Figma: ${diffs.length} measure${diffs.length === 1 ? '' : 's'} in ${read} component${read === 1 ? '' : 's'} ${diffs.length === 1 ? 'differs' : 'differ'} from what Figma states. Advisory.`));
          for (const d of diffs) console.log(C.yellow(`     ${findingLine(d)}`));
        } else if (read) {
          console.log(C.green(`\n🎯 Tailwind classes against Figma: every variant, state, measure and mode matches in ${read} component${read === 1 ? '' : 's'}.`));
        }
      }
      if (tailwind && findings.length) {
        const fixable = findings.filter((f) => f.fix).length;
        console.log(C.yellow(`\n🎯 Tailwind arbitrary values: ${findings.length} class${findings.length === 1 ? '' : 'es'} with a value in brackets, outside the theme (${fixable} the theme already has: write its utility). Advisory.`));
        const all = process.argv.includes('--tailwind');
        for (const f of findings.slice(0, all ? findings.length : 15)) console.log(C.yellow(`     ${arbitraryLine(f.file, f)}`));
        if (!all && findings.length > 15) console.log(`     and ${findings.length - 15} more; run with --tailwind to list them all.`);
      } else if (tailwind) {
        console.log(C.green('\n🎯 Tailwind arbitrary values: none; every class uses the theme.'));
      }
    } catch (e) { console.log(C.dim(`ℹ️  Tailwind arbitrary values not checked: ${e.message}`)); }
  }

  timing.mark('report: Tailwind arbitrary values');
  // ── AI-readiness scorecard (advisory, never a gate) ────────────────────
  _section('advice');
  // A running R/Y/G measure across a few axes, aggregated from signals this run already produced.
  // Not a grade and it never blocks - a trend you watch move over time.
  {
    const dot = (st) => st === 'g' ? C.green('●') : st === 'y' ? C.yellow('●') : C.red('●');
    const band = (p, hi, mid) => p == null ? 'y' : (p >= hi ? 'g' : p >= mid ? 'y' : 'r');
    const rows = [];

    const passN = gates.filter((g) => g.pass && !g.planLimited).length;
    const totalN = gates.length;
    rows.push([anyFail ? 'r' : (passN < totalN ? 'y' : 'g'), 'Gate health', `${passN}/${totalN} gates pass`]);

    const cov = (rCoverage?.stdout || '').match(/MODELLED\s+(\d+)\/(\d+)/);
    if (cov && +cov[2]) {
      const p = Math.round((+cov[1] / +cov[2]) * 100);
      rows.push([band(p, 90, 70), 'Coverage', `${cov[1]}/${cov[2]} components modelled (${p}%)  ·  exemption debt ${_sc.exempt}`]);
    } else {
      rows.push(['y', 'Coverage', `exemption debt ${_sc.exempt}`]);
    }

    if (_sc.contracts && _sc.contracts.n) {
      const c = _sc.contracts;
      const dp = Math.round((c.withDesc / c.n) * 100);
      const gp = Math.round((c.withGuid / c.n) * 100);
      rows.push([band(dp, 90, 60), 'Documentation', `${c.withDesc}/${c.n} contracts have a description (${dp}%)`]);
      rows.push([band(gp, 60, 20), 'AI guidance', `${c.withGuid}/${c.n} carry whenNotToUse/useInstead (${gp}%)`]);
      if (c.props?.total) { const pp = Math.round((c.props.described / c.props.total) * 100); rows.push([band(pp, 90, 60), 'Props described', `${c.props.described}/${c.props.total} props say what they are for (${pp}%)`]); }
    }

    if (_sc.hygiene?.n) {
      const h = _sc.hygiene, hp = Math.round((h.clean / h.n) * 100);
      rows.push([band(hp, 90, 60), 'Figma hygiene', `${h.clean}/${h.n} components with every value bound, auto layout and a description (${hp}%)`]);
    }

    console.log('\n' + C.bold('  AI-READINESS SCORECARD') + C.dim('  (advisory - a running measure, never blocks)'));
    for (const [st, label, detail] of rows) console.log(`  ${dot(st)} ${label.padEnd(16)} ${C.dim(detail)}`);
  }

  timing.mark('report: AI-readiness scorecard');
  // ── What both sides last agreed on ────────────────────────────────────────
  _section('advice');
  // Every fact that matches this run is recorded in design-system-engine-agreed.json (committed), so a later
  // difference can say which side moved. Never written inside a git hook: a commit must not change a
  // file it did not stage.
  try {
    const { readFreshSnapshot } = await import('./code-capture.mjs');
    const cap = await readFreshSnapshot(ROOT, cfg);
    if (cap) {
      const cc = await import('./capture-compare.mjs');
      const { loadAgreed, classify, recordAgreed, AGREED_FILE, churn, leaders, leadersLine } = await import('./agreed.mjs');
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const vars = readJ(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
      const structure = readJ(SNAP_STRUCT).components ?? {};
      const maps = await cc.loadParityMaps(ROOT, cfg);
      const facts = [
        ...(cc.compareTokens(cap, vars, cfg, maps).facts ?? []),
        ...(cap._sources?.browser ? (cc.compareComponents(cap, structure, vars, cfg, maps).facts ?? []) : []),
        ...(cc.compareBreakpoints(cap, structure, vars).facts ?? []),
      ];
      const agreed = loadAgreed(ROOT);
      const moved = { 'figma-moved': 0, 'code-moved': 0, 'both-moved': 0, unknown: 0 };
      for (const f of facts) if (!f.same) moved[classify(f, agreed)]++;
      const inHook = !!process.env.GIT_INDEX_FILE || process.argv.includes('--hook');
      const rec = inHook ? { recorded: facts.filter((f) => f.same).length, changed: false } : recordAgreed(ROOT, facts);
      const diff = facts.length - rec.recorded;
      if (facts.length) {
        console.log(`\nℹ️  Agreed values: ${rec.recorded} of ${facts.length} compared facts agree${inHook ? '' : ` (recorded in ${AGREED_FILE}${rec.changed ? ', updated' : ''})`}.` +
          (diff ? ` Of the ${diff} that differ: ${moved['figma-moved']} Figma moved · ${moved['code-moved']} code moved · ${moved['both-moved']} both moved · ${moved.unknown} with no earlier agreement.` : ''));
      }
      // Changes that keep bouncing and who moves first, from the recorded moves.
      const history = rec.agreed ?? loadAgreed(ROOT);
      const bouncing = churn(history);
      const _truth = await import('./truth.mjs');
      if (bouncing.length) {
        console.log(`\n⚠️  No clear owner: ${bouncing.length} fact${bouncing.length === 1 ? '' : 's'} keep${bouncing.length === 1 ? 's' : ''} switching sides (3 or more times in the last 10 changes). ${(() => { const t = _truth.truthOf(cfg); return t.decided ? `Your team chose: ${_truth.truthSaid(t)}, so the other side changes to match each time.` : `Decide which side owns ${bouncing.length === 1 ? 'it' : 'them'}: say which one is right (--truth).`; })()}`);
        for (const b of bouncing.slice(0, 10)) console.log(`     ${b.key}  (${b.sides.join(', ')})`);
      }
      const lead = leaders(history);
      if (Object.keys(lead).length) console.log(`\nℹ️  Who moved first (last 30 days, descriptive): ${leadersLine(lead)}.`);
    }
  } catch { /* the record is a convenience: it never breaks the run */ }

  timing.mark('report: What both sides last agreed on');
  // ── Why the design changed (Figma side of) ─────────────────────────────────
  _section('advice');
  // Figma keeps versions per file, not per node: one line with the latest named version.
  if (_figmaReason) {
    const { figmaReasonLine } = await import('./change-reason.mjs');
    console.log(`\nℹ️  ${figmaReasonLine(_figmaReason)}`);
  }

  timing.mark('report: Why the design changed');
  // ── Since the last run ───────────────────────────────────────────────────────
  // The findings this run printed, against the ones the last run with the same scope printed.
  console.log = _log;
  let _burndownLines = [], _burndownNext = null, _keptNow = null;
  if (!ONLY) try {
    const { collectFindings, diffFindings, diffReport, burndown, burndownLines, componentOf } = await import('./run-diff.mjs');
    const ledgerPath = join(ROOT, OUT_DIR, 'last-findings.json');
    let ledger = {};
    try { ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')); } catch { /* first run */ }
    const scopeKey = _scopeNames.slice().sort().join(',') || '(all)';
    const now = collectFindings(_reportLines);
    // Accessibility, element by element (the report shows counts): from the check's structured result.
    try {
      const a = JSON.parse(readFileSync(A11Y_NOW, 'utf8'));
      for (const i of a.issues ?? []) now.push(`Accessibility :: ${i.issue} ${i.selector ?? ''}${i.theme ? ` (${i.theme})` : ''}${i.contrast != null ? ` ${i.contrast}:1` : ''}`);
    } catch { /* no browser this run: nothing to add */ }
    // Kept on purpose: a kept difference is neither open nor new; the decisions not found this run are said.
    const _keptRest = matchKept(_keptDecisions, now);
    now.length = 0; now.push(..._keptRest.open);
    // A kept custom property or a kept decision is met by a reading that says nothing of it here: never said to be gone.
    const _aside = _keptDecisions.filter((d) => _keptAside.has(d.key) || ['var-role', 'Decisions'].includes(d.check)).map((decision) => ({ decision }));
    _keptNow = keptState(_keptDecisions, [..._keptInGates, ..._keptRest.kept, ..._aside]);
    const _keptLines = keptReport(_scopeNames.length ? { ..._keptNow, gone: [] } : _keptNow);
    if (_keptLines.length) { console.log(''); for (const l of _keptLines) console.log(l); }
    // What this run did not read says nothing of what was found there: those findings are neither gone nor fixed, and are
    // kept for the next run that reads it (run-diff.mjs, notReadNow).
    let prev = ledger.scopes?.[scopeKey], _notRead = [];
    if (prev) {
      const { notReadNow } = await import('./run-diff.mjs');
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const names = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(readJ(SNAP_COMP_PROPS))])].filter((n) => !n.startsWith('_') && n.length > 2);
      let a = null; try { a = JSON.parse(readFileSync(A11Y_NOW, 'utf8')); } catch { /* no browser this run */ }
      const s = notReadNow([...(prev.findings ?? []), ...(prev.notRead ?? [])], now, names, { notRun: gates.filter((g) => g.notRun || g.planLimited).map((g) => g.label), a11y: a && !a.readFrom?.stopped ? (a.since?.left ?? []).filter((l) => l.dim === 'components' || l.dim === 'themes').flatMap((l) => l.names) : null });
      _notRead = s.held; prev = { ...prev, findings: s.rest };
    }
    if (_notRead.length) console.log(`\nℹ️  ${_notRead.length} finding${_notRead.length === 1 ? '' : 's'} from the last run ${_notRead.length === 1 ? 'is on a part' : 'are on parts'} this run did not read: not counted as gone.`);
    if (!prev) console.log(C.dim(`\nℹ️  Since the last run: this is the first recorded run${_scopeNames.length ? ' for this scope' : ''}; the next one lists what is new, gone or changed.`));
    else {
      const d = diffFindings(prev.findings ?? [], now);
      const n = d.added.length + d.gone.length + d.changed.length;
      const when = String(prev.at ?? '').replace('T', ' ').slice(0, 16);
      if (!n) console.log(`\nℹ️  Since the last run (${when}): nothing new, nothing gone.`);
      else {
        console.log((d.added.length ? C.yellow : (s) => s)(`\n${d.added.length ? '⚠️ ' : 'ℹ️ '} Since the last run (${when}): ${d.added.length} new · ${d.gone.length} gone · ${d.changed.length} changed`));
        for (const l of diffReport(d)) console.log(l);
      }
    }
    // Burndown: the same findings per component, most first, with the next one to work on.
    try {
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const names = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(readJ(SNAP_COMP_PROPS))])].filter((n) => !n.startsWith('_') && n.length > 2);
      // A scoped run counts only its own components (an advisory block about another one is not its work).
      const mine = (list) => (list && _scopeNames.length ? list.filter((f) => { const c = componentOf(f, names); return !c || _scopeNames.includes(c); }) : list);
      const bd = burndown(mine(now), names, mine(prev?.findings ?? null));
      const lines = burndownLines(bd, { scoped: _scopeNames.length > 0 });
      _burndownLines = lines; _burndownNext = bd.rows[0]?.name ?? null;
      if (lines.length) console.log(`\n📉 ${lines.join('\n')}`);
    } catch { /* a convenience */ }
    // The one list of differences between Figma and the code, for people, the control center and the agent.
    if (!_scopeNames.length) try {
      const { differences, differencesMarkdown, sinceRun } = await import('./run-diff.mjs');
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const names = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(readJ(SNAP_COMP_PROPS))])].filter((n) => !n.startsWith('_') && n.length > 2);
      // Each finding's product, where all its files are one product's, so a product on an older version is said as such.
      let productOf = null; try { const r = (await import('./usage-map.mjs')).productResolver(ROOT, cfg); productOf = (f) => r(resolve(ROOT, f)); } catch { /* no products */ }
      const d = differences(now, names, prev?.findings ?? null, { productOf });
      // Why each is there, where something the engine keeps says it (difference-cause.mjs); the rest is left unsorted.
      try { const rel = await import('./releases.mjs'); (await import('./difference-cause.mjs')).sortByCause(d, { products: rel.productsOf(ROOT, cfg), latest: rel.systemVersion(ROOT, cfg), compare: rel.compareVersions }); } catch { /* listed without causes */ }
      // What the team decided to keep, with why, who and when: listed apart, never open.
      if (_keptNow) {
        const item = (k) => ({ component: k.component ?? null, check: k.check, what: k.what, reason: k.reason, by: k.by ?? null, at: k.at ?? null, ...(k.truth ? { truth: k.truth } : {}), ...(k.review ? { review: k.review } : {}) });
        d.kept = _keptNow.kept.map((k) => ({ ...item(k), ...(_keptNow.due.includes(k) ? { due: true } : {}) }));
        d.keptGone = _keptNow.gone.map(item);
      }
      // The checks that did not run: a difference there would not show, so the list says so rather than look clean.
      const plain = (l) => String(l ?? '').replace(/\x1b\[[0-9;]*m/g, '').trim();
      d.notChecked = gates.filter((g) => g.notRun || g.planLimited || (g.pass && (g.lines ?? []).map(plain).filter(Boolean).length && (g.lines ?? []).map(plain).filter(Boolean).every((l) => /^⏭/.test(l))))
        .map((g) => ({ check: g.label.replace(/\s{2,}\(.*\)\s*$/, ''), why: ((g.lines ?? []).map(plain).find(Boolean) ?? 'not run').replace(/^⏭\s*/, '').replace(/^(skipped|SKIPPED)\b\s*[-:–—]?\s*/, '').replace(/\s*[-–—]\s*skipped\.?$/i, '').replace(/\.?\s*skipped\.?$/i, '').replace(/\s*\([^()]*\)\s*$/, '').replace(/\.$/, '') }));
      const since = sinceRun(prev, now, names, { notChecked: d.notChecked });   // against the full run before this one
      if (since) d.sinceLast = since;
      const hbDir = join(dirname(codeSnapshotPath(cfg)), 'handback');
      const hb = (f) => (existsSync(join(ROOT, hbDir, f)) ? join(hbDir, f) : null);
      mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
      writeFileSync(join(ROOT, OUT_DIR, 'differences.json'), JSON.stringify({ at: new Date().toISOString(), engine: (await import('./stamp.mjs')).commitOf(dirname(fileURLToPath(import.meta.url))).commit, ...d }, null, 1) + '\n');
      // Where each component lives, from the catalog this run wrote: the list's headings say so, and a finding whose
      // own words name no file is placed on its component's file by it.
      let livesIn = {};
      try { livesIn = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(ROOT, cfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')).components ?? {}).filter(([, e]) => e.livesIn).map(([n, e]) => [n, e.livesIn])); } catch { /* no catalog this run */ }
      // The model behind it: each gate's verdict with its rule in plain words, and every finding as one record.
      try {
        const { findingRecords, gateRecords } = await import('./run-diff.mjs');
        let plainNames = []; try { plainNames = GATE_PLAIN; } catch { /* not in reach */ }
        const gr = gateRecords(gates, plainNames);
        const rules = Object.fromEntries(gr.filter((g) => g.rule).map((g) => [g.check, g.rule]));
        // Each finding says which product it is about, when every file it names is one product's (the usage map's own reading).
        const { productResolver } = await import('./usage-map.mjs');
        const resolveProduct = productResolver(ROOT, cfg);
        // The prototypes' pages, each read whole by the edit check, so a team that decides a handoff from this file
        // finds there every error and gap of its prototypes, each with its word (error-or-gap.mjs).
        let pageLines = [], protoProduct = () => null;
        try { ({ pageLines, productOf: protoProduct } = (await import('./prototype-findings.mjs')).prototypeFindings(ROOT, cfg)); } catch { /* no prototypes */ }
        if (pageLines.length) {
          const errs = pageLines.filter((l) => l.ds !== 'gap').length;
          console.log(`\n🧩 Prototype pages: ${errs} error${errs === 1 ? '' : 's'} and ${pageLines.length - errs} gap${pageLines.length - errs === 1 ? '' : 's'} (each in findings.json, with what to use or the request it is).`);
        }
        const records = findingRecords([...now, ...pageLines.map((l) => l.line)], names, { prev: prev?.findings ?? null, rules, failing: gr.filter((g) => g.verdict === 'fails').map((g) => g.check), productOf: (f) => protoProduct(f) ?? resolveProduct(resolve(ROOT, f)) });
        writeFileSync(join(ROOT, OUT_DIR, 'findings.json'), JSON.stringify({ at: new Date().toISOString(), gates: gr, findings: records }, null, 1) + '\n');
        // The same findings where the team already reviews code, when the run is asked for them: SARIF for GitHub's
        // code scanning, its own report for GitLab's code quality. Both put a finding on the line it is about.
        // Asked for by flag, so a failure to write one is said: the records above are a convenience this run can do
        // without, but a report a person asked for and never got is a file their CI waits on.
        for (const [flag, kind, name] of [['--sarif', 'sarif', 'findings.sarif'], ['--code-quality', 'gitlab', 'code-quality.json']]) {
          const i = process.argv.indexOf(flag);
          if (i < 0) continue;
          const given = process.argv[i + 1];
          const file = given && !given.startsWith('-') ? given : join(OUT_DIR, name);
          try {
            const fr = await import('./findings-report.mjs');
            const made = kind === 'sarif' ? fr.sarifReport(records, { gates: gr, livesIn }) : fr.codeQualityReport(records, { livesIn });
            mkdirSync(dirname(join(ROOT, file)), { recursive: true });
            writeFileSync(join(ROOT, file), JSON.stringify(made.body, null, 1) + '\n');
            console.log(`\n${fr.reportLine(kind, file, { count: made.count, placeless: made.placeless })}`);
          } catch (e) { console.log(C.yellow(`\n⚠️  ${flag} was asked for and ${file} was not written: ${String(e?.message ?? e).split('\n')[0]}`)); }
        }
        // --notify: the run in one line, in the team's chat. A scheduled run finishes in the night and only the
        // person who looks finds out, so what it found goes where the team already is. The address is a secret and
        // is read from the environment alone (chat-notify.mjs), so nothing of it is ever written or printed.
        if (process.argv.includes('--notify')) {
          const cn = await import('./chat-notify.mjs');
          const text = cn.runMessage({ project: cfg.name ?? null,
            failed: gr.filter((x) => x.verdict === 'fails').length, checks: gr.length,
            differences: d.total ?? 0, findings: records.length,
            report: `${OUT_DIR}/differences.md`, url: cn.jobUrl(),
            // What changed since the run before, from the parity history this run has just added to.
            since: (() => { try { return cn.sinceLast(JSON.parse(readFileSync(join(ROOT, projectPath(ROOT, 'history')), 'utf8'))); } catch { return null; } })() });
          const { sent, why } = await cn.notify(text);
          console.log(sent ? `\n💬 ${why}: ${text}` : C.yellow(`\n⚠️  --notify: ${why}`));
        }
        // Each finding a person marked wrong, tried as a case: still raised by its check, or passed now.
        const wr = await import('./wrong.mjs');
        const cases = wr.caseLines(wr.wrongCases(ROOT, records.map((r) => ({ check: r.check, what: r.evidence })), gr.map((g) => g.check)));
        if (cases.length) { console.log(C.yellow(`\n🔁 ${cases[0]}`)); for (const l of cases.slice(1)) console.log(C.yellow(`   ${l}`)); }
      } catch { /* a convenience */ }
      writeFileSync(join(ROOT, OUT_DIR, 'differences.md'), differencesMarkdown(d, { at: `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, handback: { code: hb('code-changes.diff'), figma: hb('figma-changes.md') }, livesIn, truth: (await import('./truth.mjs')).truthOf(cfg) }));
      console.log(`\n📋 Differences between Figma and the code: ${d.total} open${d.fresh ? ` (${d.fresh} new)` : ''}, in one list → ${OUT_DIR}/differences.md`);
      // Which source is right, said once, here, where there is a difference: the side the engine took and why, never a
      // question. While what it reads does not point one way, the facts it has are listed under it (truth-clues.mjs).
      if (d.total) {
        const tr = await import('./truth.mjs'); const t = tr.truthOf(cfg), q = tr.truthLine(t);
        if (q) console.log(q);
        if (!t.decided) {
          try {
            const tc = await import('./truth-clues.mjs');
            const recs = (() => { try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'findings.json'), 'utf8')).findings ?? []; } catch { return []; } })();
            for (const l of tc.clueLines(await tc.gatherClues(ROOT, cfg, recs))) console.log(l);
          } catch { /* the clues are a convenience */ }
        }
      }
    } catch { /* a convenience */ }

    // ── One issue per difference, never twice, closed when no run finds it ─────
    // A difference reaches whoever can fix it only if somebody carries it there by hand, and a list read once is a
    // list nobody acts on. Where the team names a project for issues, the engine keeps one issue per difference: keyed
    // as kept differences are keyed, so the same difference finds its own issue instead of opening another; closed by
    // the run that stops finding it; and never opened at all for a difference the team decided to keep.
    // The plan is always computed and written. It is sent only where the project says the engine may (writes.issues),
    // and never on CI, where nobody is watching the run that fills the team's tracker.
    const issuesLink = cfg.issues?.gitlab ?? (typeof cfg.issues === 'string' ? cfg.issues : null);
    if (issuesLink) try {
      const { issuesFor, issuePlan, issueLines, sendIssues } = await import('./issues.mjs');
      const { mayWrite } = await import('./writes.mjs');
      const { readKept } = await import('./kept.mjs');
      const found = (() => { try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'findings.json'), 'utf8')).findings ?? []; } catch { return []; } })();
      // Each says whether it is local or shared, and who a shared one waits on (local-shared.mjs, ds-config.json owners).
      const { usageFrom } = await import('./local-shared.mjs');
      const { productResolver } = await import('./usage-map.mjs');
      const resolveProduct = productResolver(ROOT, cfg);
      const scopeCtx = { usage: usageFrom(ROOT, cfg), owners: cfg.owners, productOf: (f) => resolveProduct(resolve(ROOT, f)) };
      const wanted = issuesFor(found, { kept: readKept(ROOT), who: cfg.issues?.who ?? null, ctx: scopeCtx });
      const { answer: may, why: whyNot } = mayWrite(cfg, 'issues');
      const { openIssues, gitlabSender, issuesProject } = await import('./issues-gitlab.mjs');
      const host = may === 'yes' ? await issuesProject(issuesLink, { ROOT }) : { why: null };
      const open = host.base ? await openIssues(host.base, host.headers) : [];
      const plan = issuePlan(wanted, open);
      const where = host.where ?? String(issuesLink);
      mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
      writeFileSync(join(ROOT, OUT_DIR, 'issues.json'), JSON.stringify({ $description: 'One issue per difference, for the project the team names for them. Generated; sent only where ds-config.json → writes.issues allows it.', at: new Date().toISOString(), where, may, ...plan }, null, 2) + '\n');
      for (const l of issueLines(plan, { may, where, why: whyNot ?? host.why })) console.log(may === 'no' ? C.yellow(l) : C.dim(l));
      // And which fix each open issue needs. The engine already builds all three; what was missing was the sentence
      // saying which one this issue needs, so whoever reads the tracker is not the one working it out every time.
      try {
        const { routePlan, routeLines } = await import('./issue-routes.mjs');
        const { keptKey } = await import('./kept.mjs');
        const { keyIn } = await import('./issues.mjs');
        // Both what is already open and what this run would open: a person reads one list of what needs doing.
        const all = [...plan.open, ...open.map((i) => ({ key: keyIn(i.body), iid: i.iid, title: i.title })).filter((i) => i.key)];
        const routed = routePlan(all, found, { keyOf: (f) => keptKey(`${f.check} :: ${f.evidence}`), writes: cfg.writes ?? {}, ctx: scopeCtx });
        for (const l of routeLines(routed)) console.log(C.dim(l));
      } catch { /* the issues above still say what was found */ }
      // The tracker against the limits the team's own documents set (governance.mjs): an issue left with no activity,
      // or a duplicate left open, past them. Only the issues already read for the plan, and only the team's own.
      if (open.length) try {
        const gv = await import('./governance.mjs'), { keyIn: ownKey } = await import('./issues.mjs');
        const docs = gv.GOVERNANCE_DOCS.map((file) => { try { return { file, text: readFileSync(join(ROOT, file), 'utf8') }; } catch { return null; } }).filter(Boolean);
        const rules = gv.paperRules(docs);
        for (const l of gv.trackerLines(gv.trackerGaps(open.filter((i) => !ownKey(i.body)), rules), rules)) console.log(C.yellow(`🧭 ${l}`));
      } catch { /* the plan above still stands */ }
      if (may === 'yes' && host.base) {
        const sent = await sendIssues(plan, gitlabSender(host.base, host.headers));
        console.log(C.dim(`     ${sent.opened} opened, ${sent.closed} closed${sent.failed.length ? `; ${sent.failed.length} the host refused: ${sent.failed.slice(0, 3).map((f) => `${f.what} (${f.why})`).join('; ')}` : ''}.`));
      } else if (may === 'yes' && host.why) console.log(C.dim(`     ${host.why}`));
    } catch (e) { console.log(C.dim(`ℹ️  The issues were not kept: ${e.message}`)); }
    // The components only the code has: what to build in Figma, with their props and the tokens their styles use.
    if (!_scopeNames.length && !NO_FIGMA) try {
      const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
      const figmaNames = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(readJ(SNAP_COMP_PROPS))])].filter((n) => !n.startsWith('_'));
      if (figmaNames.length) {
        const { codeComponents, textReader, textComponentApi } = await import('./component-source.mjs');
        const { componentTokens } = await import('./control-center-data.mjs');
        const { loadLocator } = await import('./component-locator.mjs');
        const { figmaToBuild } = await import('./handback.mjs');
        const locator = await loadLocator(ROOT, cfg);
        const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
        const known = new Set(figmaNames.map(squash)), classes = new Set(figmaNames.map((n) => String(locator.classFor(n) ?? '').replace(/^\./, '')).filter(Boolean));
        const read = textReader(), css = readThemeCSS() + '\n' + [cfg.paths?.pluginCSS ?? []].flat().map((p) => { try { return readFileSync(join(ROOT, p), 'utf8'); } catch { return ''; } }).join('\n');
        // Which file is each Figma component: the shared pairing (component-pairing.mjs). A file paired with one, or
        // proposed for one, is not the code's alone.
        const pairing = locator.pairing();
        const only = codeComponents(ROOT, cfg, read).filter((k) => (!pairing?.inLibrary || pairing.inLibrary(join(ROOT, k.file))) && !pairing?.claimed(join(ROOT, k.file)) && !classes.has(k.cls) && !known.has(squash(k.name))).map((k) => {
          const api = textComponentApi(join(ROOT, k.file), read(join(ROOT, k.file)));
          const props = Object.entries(api?.props ?? {}).map(([name, d]) => ({ name, ...(d.options ? { options: [...d.options] } : {}), ...(d.default != null ? { default: String(d.default) } : {}), ...(d.required ? { required: true } : {}) }));
          return { name: k.name, file: k.file, props, tokens: componentTokens(css, k.cls) };
        });
        const md = figmaToBuild(only);
        if (md) {
          const dir = join(dirname(codeSnapshotPath(cfg)), 'handback');
          mkdirSync(join(ROOT, dir), { recursive: true });
          writeFileSync(join(ROOT, dir, 'figma-to-build.md'), md);
          console.log(`\n🧱 ${only.length} component${only.length === 1 ? '' : 's'} only in code: what to build in Figma, with the props and tokens of each → ${slashed(join(dir, 'figma-to-build.md'))}`);
        }
        // A pair on one sign only is a proposal, never applied; a component only in Figma with files near its name names
        // them. Each is the person's to confirm, or to pin in ds-config.json → componentFiles (the control center's Tasks too).
        if (pairing) {
          const { pairingTasks } = await import('./component-pairing.mjs');
          const { inProgressNames } = await import('./in-progress.mjs');
          const tasks = pairingTasks(pairing, { ROOT, skip: new Set(await inProgressNames(ROOT, cfg)) });
          if (tasks.length) {
            const n = (k) => tasks.filter((t) => t.kind === k).length;
            const said = [n('proposed') ? `${n('proposed')} on one sign only` : '', n('ambiguous') ? `${n('ambiguous')} fitting several files` : '', n('none') ? `${n('none')} only in Figma with files near ${n('none') === 1 ? 'its' : 'their'} name` : ''].filter(Boolean).join(', ');
            console.log(`\n🔗 Which file is each Figma component: ${said}. Not paired until you confirm it, or pin it in ds-config.json → componentFiles.`);
            for (const t of tasks.slice(0, 12)) console.log(`   · ${t.say}`);
            if (tasks.length > 12) console.log(`   · and ${tasks.length - 12} more (the control center's Status page lists every one)`);
          }
        }
      }
    } catch { /* a convenience */ }
    // A token renamed in Figma that the code still writes by its old name: one line pointing at the sweep.
    if (!_scopeNames.length && !NO_FIGMA) try {
      const rs = await import('./rename-sweep.mjs');
      const prevRead = rs.previousSnapshot(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
      if (prevRead) {
        const { resolveNamingSpec } = await import('./naming-convention.mjs');
        const { sourceFiles } = await import('./code-roots.mjs');
        const nowVars = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8'));
        const sw = rs.renameSweep({ prev: prevRead.vars, next: nowVars, spec: resolveNamingSpec(cfg), files: sourceFiles(ROOT, cfg), themes: [cfg.paths?.themeCSS ?? []].flat() });
        if (sw.renames.length) console.log(`\n🔁 ${sw.renames.length} token${sw.renames.length === 1 ? '' : 's'} renamed in Figma that the code still writes by the old name (${sw.renames.slice(0, 3).map((r) => `${r.from} → ${r.to}`).join(', ')}${sw.renames.length > 3 ? ', …' : ''}): rms-design-system-engine --rename-sweep writes one change for every use.`);
      }
    } catch { /* a convenience */ }
    // What the system retired that is still in use: a deprecated component or token, or an old name a rename
    // kept, with what replaces it and every file and line, product by product, and a patch for each token swap.
    if (!_scopeNames.length) try {
      const mg = await import('./migrations.mjs');
      const { steps, patches } = _migrations ?? await mg.projectMigrations(ROOT, cfg);
      const dir = join(dirname(codeSnapshotPath(cfg)), 'handback');
      for (const f of (() => { try { return readdirSync(join(ROOT, dir)); } catch { return []; } })()) if (/^migrations(-[\w.-]+)?\.(md|diff)$/.test(f)) unlinkSync(join(ROOT, dir, f));   // only what is still open
      if (steps.length) {
        mkdirSync(join(ROOT, dir), { recursive: true });
        const { offered } = await import('./patch-proof.mjs');
        for (const p of patches) {
          const file = join(dir, p.root === '.' ? 'migrations.diff' : `migrations-${basename(p.root)}.diff`);
          // Tried in its own folder before it is offered (patch-proof.mjs): one that does not apply is said, not written.
          const o = offered(resolve(ROOT, p.root), p.diff, { what: slashed(file), cfg: p.root === '.' ? cfg : null });
          if (o.line) console.log(o.line);
          if (o.offer) { p.file = file; writeFileSync(join(ROOT, p.file), p.diff); }
        }
        writeFileSync(join(ROOT, dir, 'migrations.md'), mg.migrationsMarkdown(steps, patches));
        const uses = steps.reduce((k, s) => k + s.count, 0);
        console.log(`\n🚚 ${steps.length} retired component${steps.length === 1 ? '' : 's'} or token${steps.length === 1 ? '' : 's'} still used in ${uses} place${uses === 1 ? '' : 's'} (${steps.slice(0, 3).map((s) => s.kind === 'component' ? s.name : s.from).join(', ')}${steps.length > 3 ? ', …' : ''}): what replaces each and every place → ${slashed(join(dir, 'migrations.md'))}`);
        if (steps.some((s) => s.kind === 'component')) console.log('   what the replacement of a component cannot do yet, and a patch for each use that can move: --replacement-gaps');
      }
    } catch { /* a convenience */ }
    ledger.scopes = { ...(ledger.scopes ?? {}), [scopeKey]: { at: new Date().toISOString(), findings: now, ...(_notRead.length ? { notRead: _notRead } : {}) } };
    mkdirSync(dirname(ledgerPath), { recursive: true });
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1) + '\n');
  } catch { /* the comparison is a convenience: it never breaks the run */ }

  timing.mark('report: Since the last run');
  // ── What to say, and what to do next ─────────────────────────────────────
  // The plain result to relay in the chat as is, and one NEXT line with the exact command, so an agent
  // relays the engine's words instead of its own reading. Also kept for `--summary`.
  try {
    const { nextStep, buildSummary, measuredLines } = await import('./next-step.mjs');
    const outDir = dirname(codeSnapshotPath(cfg));
    const hb = (f) => (existsSync(join(ROOT, outDir, 'handback', f)) ? join(outDir, 'handback', f) : null);
    const failing = gates.filter((g) => !g.pass && !g.planLimited && !g.baselined && !g.advisoryFirst);
    const written = baselineInfo?.mode === 'write' ? { count: baselineInfo.written.length, file: slashed(relative(ROOT, baselineInfo.path)) || newPath('baseline') } : null;
    // Build mode: what Figma has and the code does not yet, in order (tokens first), never a failure.
    let toBuild = null, toBuildLine = null;
    if (cfg.build === true) {
      const { componentsToBuild, tokensToBuildCount, buildLine, TOKENS_TO_BUILD } = await import('./build-list.mjs');
      toBuild = { tokens: tokensToBuildCount(ROOT), file: TOKENS_TO_BUILD, theme: [cfg.paths?.themeCSS].flat()[0], components: await componentsToBuild(ROOT, cfg) };
      toBuildLine = buildLine(toBuild);
      if (toBuildLine) console.log(`\n${toBuildLine}`);
    }
    let a11yFound = null, a11yBlockers = 0;
    try { const seen = JSON.parse(readFileSync(A11Y_NOW, 'utf8')); a11yFound = (seen.issues ?? []).length; a11yBlockers = seen.verdict?.blockers ?? 0; } catch { /* no browser this run */ }
    // A Figma file set up, and no Figma data readable (nothing captured yet): nothing was compared with Figma, so the
    // run never reads as parity, and the capture comes first.
    const readable = (file) => { try { JSON.parse(readFileSync(join(ROOT, file), 'utf8')); return true; } catch { return false; } };
    const noSnapshot = !NO_FIGMA && !_figmaCliRead && ![SNAP_VARS, SNAP_STRUCT, cfg.paths?.compPropsSnapshot].filter(Boolean).some(readable);
    let next = nextStep({ failing, baselineWritten: written, toBuild, scope: _chosenNames.length && _scopeNames.length ? _chosenNames : [], handback: { code: hb('code-changes.diff'), figma: hb('figma-changes.md') }, burndownNext: _burndownNext, build: cfg.build === true, a11y: a11yFound, a11yBlockers, measured: measuredLines(gates).length, noFigma: NO_FIGMA, noSnapshot, foundNowhere: _foundNowhere });
    if (_onlyUnread) next = `NEXT: tell the user which files went unread and the fix each cause names (the list is under "Files read for the usage counts"), and ask before changing a setting. ${next.replace(/^NEXT:\s*/, 'Then: ')}`;
    const verdict = written ? 'baseline' : anyFail ? 'failed' : baselineInfo?.mode === 'enforce' && baselineInfo.debt.length ? 'debt' : 'pass';
    const { dataStateLine } = await import('./next-step.mjs');
    const ageOf = (file) => { try { const u = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))._updated; return u ? Math.floor((Date.now() - new Date(u).getTime()) / 3_600_000) : null; } catch { return null; } };
    const data = NO_FIGMA ? null : dataStateLine({ refreshedFromApi: !!(process.env.FIGMA_TOKEN && cfg.figmaFileKey), fromFigmaCli: _figmaCliRead, noLink: cfg.figmaFileKey === '', snapshots: [SNAP_VARS, SNAP_STRUCT].map((file) => ({ file, ageHours: ageOf(file), readable: readable(file) })) });
    let a11yIssues = null;
    try { a11yIssues = (JSON.parse(readFileSync(A11Y_NOW, 'utf8')).issues ?? []).length; } catch { /* no browser this run */ }
    const only = ONLY ? { words: onlyWords(ONLY, ONLY_LABELS), noFigma: NO_FIGMA, a11y: ONLY.a11y ? { static: _a11yCount.static, browser: a11yIssues, why: (rA11y?.stdout ?? '').match(/⏭\s+\[a11y\]\s+(.+)/)?.[1]?.replace(/\.$/, '') ?? null } : null } : null;
    // The verification headline, for a full run: each component passing, drifting or not checked, from this
    // run's differences and, when it measured in a browser, this run's census.
    let headline = null;
    if (!ONLY && !_scopeNames.length) try {
      const { verification, verificationLine } = await import('./run-diff.mjs');
      const started = Date.now() - process.uptime() * 1000;
      const d = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'differences.json'), 'utf8'));
      if (new Date(d.at).getTime() >= started) {
        const cPath = join(ROOT, outDir, 'census.json');
        const census = existsSync(cPath) && statSync(cPath).mtimeMs >= started ? JSON.parse(readFileSync(cPath, 'utf8')) : null;
        const readJ = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
        const names = [...new Set([...Object.keys(readJ(SNAP_STRUCT).components ?? {}), ...Object.keys(readJ(SNAP_COMP_PROPS))])].filter((n) => !n.startsWith('_') && n.length > 2);
        headline = verificationLine(verification(names, d, census));
      }
    } catch { /* no differences written this run */ }
    // Is the Figma file reliable enough to compare: said with the state of the Figma data, before what failed.
    let figmaTrust = null;
    if (!NO_FIGMA && cfg.figmaHygiene !== false) try {
      const { reliability, reliabilityLine } = await import('./figma-hygiene.mjs');
      figmaTrust = reliabilityLine(reliability(JSON.parse(readFileSync(join(ROOT, 'component-values.snapshot.json'), 'utf8')), { only: _scopeNames.length ? _scopeNames : null }));
    } catch { /* no component-values.snapshot.json */ }
    let summary = buildSummary({ verdict, gates, baselineWritten: written, scope: _scopeNames.length ? _chosenNames : [], burndown: _burndownLines, next, notRun: gates.filter((g) => g.notRun).length, data, only, toBuild: toBuildLine, noSnapshot, foundNowhere: _foundNowhere, headline, figma: figmaTrust, unread: _unreadFails ? _filesRead.unread : null });
    mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
    // Where every difference is listed (written by a full audit above), so the chat always says where to look.
    let diffLine = '';
    try { const d = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'differences.json'), 'utf8')); if (!ONLY && !_scopeNames.length && d.total) diffLine = `\nEvery difference between Figma and the code, ${d.total} open${d.fresh ? ` (${d.fresh} new)` : ''}, in one list: ${OUT_DIR}/differences.md\n`; } catch { /* none written */ }
    // The accessibility verdict and its problems, kind by kind, so the chat carries the result and not only a count.
    let a11yBlock = '';
    try { const { a11ySummaryLines } = await import('./a11y-check.mjs'); const l = a11ySummaryLines(JSON.parse(readFileSync(A11Y_NOW, 'utf8'))); if (l.length) a11yBlock = `\n${l.join('\n')}\n`; } catch { /* no browser this run */ }
    // Which code was checked, when it was read from GitLab: the commit, so the result is never taken for another one.
    const codeLine = codeCheckedLine(CODE_SOURCE);
    // The rules the team decided for how a component is built in Figma, and what breaks them (beside the gates).
    let constructionBlock = '';
    try {
      const { constructionLines, holdRules } = await import('./construction-grammar.mjs');
      const before = (await import('./held-rules.mjs')).readHeld(ROOT, join(cfg.contracts?.out ?? 'contracts', 'construction.json')).doc;
      const l = constructionLines(holdRules(await constructionGrammar(ROOT, cfg), before)); if (l.length) constructionBlock = `\n${l.join('\n')}\n`;
    } catch { /* no Figma capture */ }
    // Each change to the system the guard holds that nobody signed off yet, with who may sign it (approvers.mjs).
    try {
      const so = await import('./sign-off.mjs'), ap = await import('./approvers.mjs');
      const waiting = ap.missingApprovals(so.readHeld(ROOT), so.readSignOffs(ROOT), { cfg, rules: ap.readCodeOwners(ROOT) });
      if (waiting.length) constructionBlock += `\n**Waiting for a sign-off** (${waiting.length}):\n${waiting.slice(0, 8).map((m) => `- ${ap.missingLine(m)}`).join('\n')}${waiting.length > 8 ? `\n- and ${waiting.length - 8} more` : ''}\n`;
    } catch { /* nothing held */ }
    // Inside Codex's sandbox nothing opens a browser: said as the step before NEXT, on a scoped run as on a full one.
    // Measured means this run wrote a census, which only a browser reading does.
    let sandboxBlock = '', sandboxed = false;
    try { const { sandboxLine } = await import('./run-diff.mjs'); const started = Date.now() - process.uptime() * 1000, cPath = join(ROOT, outDir, 'census.json'); const measured = existsSync(cPath) && statSync(cPath).mtimeMs >= started; sandboxed = !!sandboxLine({ measured }); const l = sandboxLine({ measured, said: headline ?? '' }); if (l) sandboxBlock = `\n${l}\n`; } catch { /* said without it */ }
    // What each layer answered, and what is left for a person: the rules, the guidance a model read, and taste
    // (finding-layers.mjs). On a full run and a scoped one alike, never on one that only wrote the baseline.
    let layersBlock = '';
    if (!written) try {
      const { leftForPerson } = await import('./finding-layers.mjs');
      // Only this run's records: a file an earlier run left would answer for another change.
      const fPath = join(ROOT, OUT_DIR, 'findings.json');
      if (statSync(fPath).mtimeMs < Date.now() - process.uptime() * 1000) throw new Error('an earlier run');
      const recs = JSON.parse(readFileSync(fPath, 'utf8')).findings ?? [];
      layersBlock = `\n${leftForPerson({ records: recs, judged: null, components: _scopeNames.length ? _chosenNames : [] }).join('\n')}\n`;
    } catch { /* no records this run */ }
    // How much of the products' code the usage counts were read from, beside the result they belong to.
    let readBlock = '';
    if (_filesRead) try { readBlock = `\n${(await import('./files-read.mjs')).readingSummary(_filesRead).join('\n')}\n`; } catch { /* said above */ }
    summary = summary.replace(/\n(NEXT:)/, `${codeLine}${readBlock}${a11yBlock}${constructionBlock}${diffLine}${layersBlock}${sandboxBlock}\n$1`);
    // And as the NEXT line's first step: the line an agent follows. Said only beside the warning, the step was read and
    // left (a Codex run relayed it, then said the audit had found nothing the browser would have measured).
    // Not on a run that wrote the baseline: accepting debt needs no browser, and a Codex run told to do it again outside
    // the sandbox waited on that request until it timed out.
    // Whether or not the warning was said above (a full run's headline says it, and then it is not said twice).
    if (sandboxed && !written) summary = summary.replace(/\nNEXT: /, `\nNEXT: first run this same command again outside Codex's sandbox (ask to run it with escalated permissions), since a browser is needed to answer this. Then: `);
    writeFileSync(join(ROOT, OUT_DIR, 'summary.md'), summary);
    // From the engine's own terminal command there is no chat: the words for an agent are left off its heading.
    const relay = process.env.DESIGN_SYSTEM_ENGINE_SESSION === 'terminal' ? '' : 'relay this in the chat as is; ';
    console.log(`\n${C.bold(`─── SUMMARY (${relay}also in ${OUT_DIR}/summary.md) ───`)}\n\n${summary}`);
  } catch { /* the full report above still stands */ }

  // Passive, throttled "you're behind" nudge - at most once/day, best-effort, never
  // blocks or errors a run. Explicit checks: `node scripts/audit.mjs --version`.
  try {
    const stamp = join(HOME, '.claude', '.rms-design-system-engine-update-check');
    const now = Date.now();
    let last = 0;
    try { last = Number(readFileSync(stamp, 'utf8').trim()) || 0; } catch { /* first run */ }
    if (now - last > 24 * 3600 * 1000) {
      const res = checkForUpdate({ quiet: true });
      try { mkdirSync(dirname(stamp), { recursive: true }); writeFileSync(stamp, String(now)); } catch { /* cache is optional */ }
      if (res?.behind) {
        console.log(C.yellow('\n⚠️  A newer version of the engine is available - run: rms-design-system-engine --update (it did not update itself: local changes, another branch, or DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1)'));
      }
    }
  } catch { /* a version nudge must never break the audit */ }

  timing.mark('report: What to say, and what to do next');
  timing.writeTiming(ROOT, OUT_DIR, 'audit');
  if (process.argv.includes('--timing')) for (const l of timing.timingLines()) console.log(C.dim(l));
  // What a look left behind, which with --read-only is nothing: said out loud, so nothing is silently not-done.
  for (const l of readOnlyLines()) console.log(l);
  process.exit(anyFail ? 1 : 0);
})().catch(async (e) => {
  // Anything the per-gate guards did not catch ends the run with one clear line, never a stack
  // trace alone, and never a pass.
  console.error(`\n❌ The audit stopped: ${e?.message ?? e}`);
  if (envVar(process.env, 'DEBUG')) console.error(e?.stack ?? '');
  // Kept on this computer, in the project's own folder (run-notes.mjs): the kind of error and where in the engine's
  // own code it broke, never the message, which is the one part of an error that carries what it was handed.
  // Nothing is sent, and a note that cannot be written never changes how the run ends.
  try { const rn = await import('./run-notes.mjs'); rn.writeNote(ROOT, rn.crashNote(e)); } catch { /* the error above is what matters */ }
  // Where to say so, since most people who hit one never look for the tracker.
  console.error(`\n${reportProblemLines().join('\n')}`);
  process.exit(1);
});
