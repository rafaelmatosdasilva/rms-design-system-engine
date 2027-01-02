// system-health.mjs - how the design system is doing, answered from what the engine already read.
//
// The engine's model has four layers (the main guide, "The model"): Facts (what Figma and the code hold), Contracts
// (what the code must satisfy), Intent (why each part exists and how it is used) and Evaluation (whether what is built
// with the system holds). The health report asks the questions each layer can answer, sixteen in all, from the
// evidence the engine's own runs left behind. Each answer is good, mixed or poor with the facts it rests on, says what
// the engine did not see and the command that would let it, and names what only the team can tell. A question with
// no evidence is left unanswered, never guessed. Each report is kept, so the next one says what changed since.
//
//   health(evidence)               → [{ id, layer, question, rating, evidence, unseen, run, needs, team }]
//   readEvidence(ROOT, cfg, out)   → the evidence, each part null when the engine has nothing of it to read
//   healthSince(rows, last)        → { better: [ids], worse: [ids], unsure: [{ id, why }], at } or null with no earlier
//                                    report. unsure: a rating that went up while less was read than last time, or whose
//                                    earlier report never kept what it read: never said to be better (read-from.mjs)
//   healthLines(rows, since)       → the terminal's lines
//   healthMarkdown(rows, opts)     → system-health.md

import { readFileSync, readdirSync, existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { slashed } from './shown-path.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { reaches, serverSetUp, serverSays } from './agent-reach.mjs';
import { installSays, readyToShip } from './system-install.mjs';
import { readRecord, readLine, lessLines, removedLines, asideLine, compareReads } from './read-from.mjs';

const CMD = 'rms-design-system-engine';

export const LAYERS = [
  { id: 'facts', name: 'Facts', asks: 'is the picture right?' },
  { id: 'contracts', name: 'Contracts', asks: 'does the code hold?' },
  { id: 'intent', name: 'Intent', asks: 'is it whole and explained?' },
  { id: 'evaluation', name: 'Evaluation', asks: 'is it used, by people and by agents?' },
];

export const QUESTIONS = [
  { id: 'current', layer: 'facts', question: 'Is what the engine read still current?', run: `${CMD} --refresh-figma`, team: 'whether Figma has changes nobody has published yet' },
  { id: 'agree', layer: 'facts', question: 'Do Figma and the code agree?', run: CMD, team: 'how a change made on one side reaches the other, and who carries it' },
  { id: 'names', layer: 'facts', question: 'Is each part called one name in Figma, in the code and in the docs?', run: CMD, team: 'whether people use those names when they talk about the product' },
  { id: 'values', layer: 'facts', question: 'Do the styles use tokens rather than values typed by hand?', run: `${CMD} --census`, team: 'which hand-typed values are meant to stay, and why' },
  { id: 'steps', layer: 'facts', question: 'Can one colour stand in for another at the same step?', run: `${CMD} --construction`, team: 'which colours the team means to be swapped for one another, and which never' },
  { id: 'rules', layer: 'contracts', question: 'Does the code keep the rules the team set itself?', run: CMD, team: 'which rules the team follows that are written down nowhere' },
  { id: 'access', layer: 'contracts', question: 'Does every component work by keyboard, with a screen reader and in every theme?', run: CMD, team: 'what people who use assistive technology said when they tried it' },
  { id: 'proof', layer: 'contracts', question: 'Is each component tested, and drawn in its states?', run: CMD, team: 'whether the tests are trusted, and run before every release' },
  { id: 'whole', layer: 'intent', question: 'Is every part the products need in Figma, in the code and in the docs?', run: CMD, team: 'what the products build for themselves because the system has nothing for it' },
  { id: 'explained', layer: 'intent', question: "Is each component's purpose, and when to use it, written down?", run: `${CMD} --guidance-rating`, team: 'where the people who use the system go when the docs say nothing' },
  { id: 'releases', layer: 'intent', question: "Do releases go out the way the team's own documents say?", run: CMD, team: 'who decides what goes in, and how a product team asks for something' },
  { id: 'products', layer: 'evaluation', question: 'Are the products on the system, and keeping up?', run: CMD, team: 'why a product that moved away did, and what would bring it back' },
  { id: 'learn', layer: 'evaluation', question: 'Can an agent learn the system without guessing?', run: `${CMD} --guidance-rating`, team: 'which agents the team uses, and what it lets them do alone' },
  { id: 'trusted', layer: 'evaluation', question: 'Are the checks still trusted, or worked around?', run: CMD, team: 'which check the team mutes because it is wrong, and which because fixing what it finds is not worth it yet' },
  { id: 'stuck', layer: 'evaluation', question: 'Do the corrections the team makes stay fixed?', run: `${CMD} --lessons`, team: 'which corrections matter enough to guard, and who answers a proposal' },
  { id: 'built', layer: 'evaluation', question: 'When an agent builds with it, does the result pass?', run: 'node lib/eval-run.mjs', team: 'what the team reviews in work an agent made, and what it sends back' },
];

const share = (a, b) => (b ? a / b : 0);
const by = (s, good, mixed) => (s >= good ? 'good' : s >= mixed ? 'mixed' : 'poor');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const few = (list, n = 6) => `${list.slice(0, n).join(' · ')}${list.length > n ? ' · …' : ''}`;
const days = (h) => (h < 24 ? 'today' : `${plural(Math.floor(h / 24), 'day', 'days')} ago`);
const plainly = (l) => l.replace(/^(The|It|Left|On|Read|No) /, (w) => w.toLowerCase()).replace(/\.$/, '');   // a sentence as a fact in a list
const none = (why) => ({ rating: null, evidence: [], unseen: [why] });

// The checks a full run ran, of those it has: what the two answers counted from them were read from.
const checksRead = (gates) => (gates?.length ? readRecord({ read: { checks: gates.filter((g) => g.verdict !== 'not checked').map((g) => g.check) }, has: { checks: gates.map((g) => g.check) }, why: { checks: { '*': 'it did not run' } } }) : null);

// Each question from its own evidence. → { rating, evidence: [], unseen: [], read }, rating null when none was read; read,
// what it was read from, where a run can read less than the one before.
const ANSWER = {
  // How often each check is muted, from the last full run (check-trust.mjs): accepted whole, switched off, or its
  // findings accepted, kept or excused. A check nobody trusts says nothing, however green the run.
  trusted({ trust }) {
    if (!trust) return none('no full run has counted how often each check is muted yet');
    const r = trust.ranking ?? [];
    if (!r.length) return { rating: 'good', evidence: ['no check is muted: nothing accepted as debt, kept, excused or switched off'], unseen: [] };
    const whole = r.filter((x) => x.whole), heavy = r.filter((x) => x.n >= 10);
    const evidence = [`${plural(r.length, 'check is', 'checks are')} muted: ${few(r.map((x) => `${x.check} (${x.n})`), 4)}`];
    if (whole.length) evidence.push(`${plural(whole.length, 'check says', 'checks say')} nothing at all any more, switched off or accepted whole: ${few(whole.map((x) => x.check), 4)}`);
    return { rating: whole.length || heavy.length ? 'poor' : 'mixed', evidence, unseen: [] };
  },
  // What keeps coming back, and whether the guards put on it hold (repeats.mjs). A guard that never stopped its fault
  // reads exactly like one that did until the sightings on each side of it are counted.
  stuck({ repeats }) {
    if (!repeats) return none('no lesson kept yet (a correction becomes one with --lesson "<what was wrong>" --why "<the reason>")');
    const { back, guards } = repeats;
    const loose = guards.filter((g) => !g.holds);
    const evidence = [];
    if (back.length) evidence.push(`${plural(back.length, 'fault keeps', 'faults keep')} coming back: ${few(back.map((r) => `${r.what} (${r.times}×)`), 3)}`);
    else if (guards.length) evidence.push('nothing has come back in the last month');
    if (guards.length) evidence.push(loose.length
      ? `${plural(loose.length, 'guard', 'guards')} did not hold: ${few(loose.map((g) => `${g.what} (${g.after}× since ${g.at})`), 3)}`
      : `every guard held: ${plural(guards.length, 'lesson', 'lessons')} guarded, none seen since`);
    if (!evidence.length) return none('no lesson has been turned into a guard yet');
    const rising = back.filter((r) => r.trend === 'up').length;
    return { rating: loose.length || rising ? (loose.length > guards.length / 2 ? 'poor' : 'mixed') : 'good', evidence, unseen: [] };
  },
  // The colour scales' steps (colour-steps.mjs): a step that reads in some colours and not in others, and the semantic
  // colours a swap at the same step would break.
  steps({ steps }) {
    if (!steps) return none('no two colour scales with steps in common to compare (blue/100 to blue/900 beside another)');
    const evidence = [`${plural(steps.steps, 'step', 'steps')} the colour scales share, held on the system's own surface in every mode`];
    if (steps.split.length) evidence.push(`${plural(steps.split.length, 'step splits', 'steps split')}: ${few(steps.split.map((x) => `${x.step}, under 4.5:1 in ${x.short.join(' and ')}`))}`);
    if (steps.swaps) evidence.push(`${plural(steps.swaps, 'semantic colour', 'semantic colours')} would fall under its ratio if moved to another colour at its step`);
    const n = steps.split.length + steps.swaps;
    return { rating: !n ? 'good' : steps.split.length <= Math.max(1, Math.floor(steps.steps / 4)) && !steps.swaps ? 'mixed' : 'poor', evidence, unseen: ['a pair the system never names, made by a person on one screen'] };
  },
  current({ ages }) {
    const read = Object.entries(ages ?? {}).filter(([, h]) => h != null);
    if (!read.length) return none('no Figma capture with a date to read');
    const [oldest, h] = read.sort((a, b) => b[1] - a[1])[0];
    const limit = ages.limitDays ?? 30;
    const evidence = [`${plural(read.length, 'capture', 'captures')} read, the oldest (${oldest}) taken ${days(h)}`];
    if (ages.lastRun != null) evidence.push(`last full check ${days(ages.lastRun)}`);
    const d = h / 24;
    return { rating: d <= Math.min(7, limit) ? 'good' : d <= limit ? 'mixed' : 'poor', evidence, unseen: [] };
  },
  agree({ differences, components, gates }) {
    if (!differences) return none('Figma and the code not compared yet');
    const n = differences.total ?? 0, of = components || 1;
    const evidence = [`${plural(n, 'open difference', 'open differences')} between Figma and the code${components ? ` across ${plural(components, 'component', 'components')}` : ''}`];
    if (differences.kept) evidence.push(`${plural(differences.kept, 'difference', 'differences')} kept on purpose, each with its reason`);
    const unseen = (differences.notChecked ?? []).length ? [`${plural(differences.notChecked.length, 'comparison', 'comparisons')} not run`] : [];
    return { rating: !n ? 'good' : n / of <= 1 ? 'mixed' : 'poor', evidence, unseen, read: checksRead(gates) };
  },
  names({ names }) {
    if (!names?.figma?.length || !names?.code?.length) return none(!names?.figma?.length ? 'no Figma capture' : 'no component code');
    const code = new Set(names.code.map(norm));
    const same = names.figma.filter((n) => code.has(norm(n)));
    const apart = names.figma.filter((n) => !code.has(norm(n)));
    const evidence = [`${same.length} of ${names.figma.length} Figma components have a component of the same name in the code`];
    if (apart.length) evidence.push(`named differently: ${few(apart)}`);
    const unseen = [];
    if (names.documented) {
      const doc = new Set(names.documented.map(norm));
      const undoc = names.figma.filter((n) => code.has(norm(n)) && !doc.has(norm(n)));
      evidence.push(`${same.length - undoc.length} of those also go by that name in the docs`);
    } else unseen.push('the docs, no intent layer read');
    return { rating: by(share(same.length, names.figma.length), 0.9, 0.6), evidence, unseen };
  },
  values({ census, components }) {
    if (!census) return none('no style files read');
    const { errors = 0, warnings = 0, files = 0, byKind = {} } = census;
    if (!errors && !warnings) return { rating: 'good', evidence: [`no value typed by hand in ${plural(files, 'style file', 'style files')} that a token should carry`], unseen: [] };
    const kinds = Object.entries(byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`);
    const evidence = [errors ? `${plural(errors, 'value', 'values')} typed by hand where the system has a token for it${warnings ? `, and ${warnings} more with no token to use yet` : ''}` : `${plural(warnings, 'value', 'values')} typed by hand with no token to use yet, so the system may lack a token`];
    if (kinds.length) evidence.push(`by kind: ${few(kinds, 5)}`);
    return { rating: errors / (components || 1) <= 1 ? 'mixed' : 'poor', evidence, unseen: [] };
  },
  rules({ gates }) {
    if (!gates?.length) return none('no full check run yet');
    const ran = gates.filter((g) => g.verdict === 'passes' || g.verdict === 'fails');
    if (!ran.length) return none('no check could run');
    const pass = ran.filter((g) => g.verdict === 'passes'), fail = ran.filter((g) => g.verdict === 'fails');
    const evidence = [`${pass.length} of ${ran.length} checks pass`];
    if (fail.length) evidence.push(`failing: ${few(fail.map((g) => g.check))}`);
    const not = gates.length - ran.length;
    return { rating: by(share(pass.length, ran.length), 0.9, 0.6), evidence, unseen: not ? [`${plural(not, 'check', 'checks')} not run`] : [], read: checksRead(gates) };
  },
  access({ a11y }) {
    if (!a11y) return none('no accessibility check run yet');
    const { blockers = 0, warnings = 0 } = a11y;
    const evidence = [`${plural(blockers, 'blocker', 'blockers')} and ${plural(warnings, 'warning', 'warnings')} against ${a11y.target ?? 'WCAG'}`];
    if (a11y.measured) evidence.push(`measured ${plural(a11y.measured.controls ?? 0, 'control', 'controls')} and ${plural(a11y.measured.texts ?? 0, 'text', 'texts')} in ${plural(a11y.measured.themes ?? 0, 'theme', 'themes')}`);
    const from = readLine(a11y.readFrom); if (from) evidence.push(plainly(from));
    for (const l of [...lessLines(a11y.since), ...removedLines(a11y.since)]) evidence.push(plainly(l));
    const unseen = Object.entries(a11y.browsers ?? {}).filter(([, ran]) => !ran).map(([b]) => `${b}, not installed here`);
    const missed = a11y.notRead ?? [];
    if (missed.length) unseen.push(`${plural(missed.length, 'part', 'parts')} of it not checked: ${few(missed.map((m) => String(m).split(' (')[0]), 4)}`);
    if (a11y.leftOut?.length) unseen.push(`left out of the run: ${a11y.leftOut.map((l) => String(l).split(' (')[0]).join(' · ')}`);
    if (a11y.partial && !missed.length && !a11y.leftOut?.length) unseen.push('part of it, which the check did not measure');
    const aside = asideLine(a11y.aside); if (aside) unseen.push(plainly(aside));
    return { rating: blockers ? 'poor' : warnings ? 'mixed' : 'good', evidence, unseen, read: a11y.readFrom ?? null };
  },
  // A published package carries no tests, so having none there says nothing about the system: not seen, never poor.
  proof({ tests }) {
    if (!tests?.components) return none('no component code');
    const evidence = [], unseen = [], none0 = tests.published && !tests.tests, noStory = tests.published && !tests.stories;
    if (none0) unseen.push('the tests, which a published package does not carry');
    else { evidence.push(`${tests.tested} of ${tests.components} components have a test`); unseen.push('whether the tests run before every release'); }
    if (noStory) unseen.push('the stories, which a published package does not carry');
    else evidence.push(`${tests.shown} of ${tests.components} are drawn in a story`);
    return { rating: none0 ? null : by(share(tests.tested, tests.components), 0.8, 0.3), evidence, unseen };
  },
  whole({ common }) {
    if (!common?.sides?.length) return none('no Figma capture, code or intent layer to read the parts nearly every product builds with from');
    const open = common.rows.filter((r) => r.kept === undefined);
    const all = open.filter((r) => common.sides.every((s) => r[s]?.length));
    const nowhere = open.filter((r) => common.sides.every((s) => !r[s]?.length));
    const evidence = [`${all.length} of ${open.length} parts nearly every product builds with are on every side read (${common.sides.join(' · ')})`];
    if (nowhere.length) evidence.push(`on no side: ${few(nowhere.map((r) => r.id))}`);
    const kept = common.rows.length - open.length;
    if (kept) evidence.push(`${plural(kept, 'part', 'parts')} left out on purpose`);
    const unseen = ['figma', 'code', 'documented'].filter((s) => !common.sides.includes(s)).map((s) => `the ${s === 'documented' ? 'intent layer' : s === 'figma' ? 'Figma file' : 'code'}, not read`);
    return { rating: by(share(all.length, open.length), 0.8, 0.5), evidence, unseen };
  },
  explained({ explained }) {
    if (!explained) return none('no intent layer read');
    const { components = 0, purpose = 0, use = 0 } = explained;
    if (!components) return none('no component to hold the intent layer to');
    const both = Math.min(purpose, use);
    const evidence = [`${purpose} of ${components} components say what they are for`, `${use} of ${components} say when to use them`];
    if (explained.missing?.length) evidence.push(`saying neither: ${few(explained.missing)}`);
    return { rating: by(share(both, components), 0.8, 0.4), evidence, unseen: [] };
  },
  releases({ governance }) {
    if (!governance) return none('the project is not its own repository, so no history to hold its documents to');
    const { rules, gaps } = governance;
    const stated = ['major', 'changelog', 'migration', 'conventional'].filter((k) => rules?.[k]);
    if (!stated.length) return none('no contribution guide, release process or changelog that states a rule');
    if (!gaps) return { rating: null, evidence: [`the documents state ${stated.length === 1 ? 'a rule' : 'rules'} for ${stated.join(' · ')}`], unseen: ['no release tagged to hold them to'] };
    const n = (gaps.breaking?.length ?? 0) + (gaps.unconventional ? 1 : 0);
    const evidence = [`${plural(gaps.checked?.releases ?? 0, 'release', 'releases')} held against the documents`, n ? `${plural(gaps.breaking?.length ?? 0, 'breaking change', 'breaking changes')} went out other than they say${gaps.unconventional ? `, and ${gaps.unconventional.commits.length} of ${gaps.unconventional.of} commits do not follow the commit convention` : ''}` : 'every release went out the way they say'];
    return { rating: !n ? 'good' : n <= 2 ? 'mixed' : 'poor', evidence, unseen: ['the tracker, unless its issues are read from GitLab'] };
  },
  products({ products, latest, compare, departures }) {
    if (!products?.length) return none('no product named in ds-config.json (pluginDirs, products)');
    const known = products.filter((p) => p.uses), noVersion = products.filter((p) => p.installs), stuck = noVersion.filter((p) => !readyToShip(p.installs));
    const major = (v) => parseInt(String(v ?? '').replace(/^[^\d]*/, '').split('.')[0], 10);
    const behind = latest ? known.filter((p) => (compare ? compare(p.uses, latest) < 0 : p.uses !== latest)) : [];
    const majorBehind = latest ? known.filter((p) => major(p.uses) < major(latest)) : [];
    const evidence = [`${plural(products.length, 'product', 'products')} named, ${known.length} with the version it uses`];
    if (latest) evidence.push(`${known.length - behind.length} on the latest (${latest})${behind.length ? `, ${behind.length} behind${majorBehind.length ? `, ${majorBehind.length} by a major` : ''}` : ''}`);
    for (const p of noVersion) evidence.push(`${p.name} installs the system ${installSays(p.installs)}`);
    const built = departures?.length ?? 0;
    if (built) evidence.push(`${plural(built, 'product builds', 'products build')} its own copy or look-alike of a system component: ${few(departures)}`);
    const blind = products.length - known.length - noVersion.length, unseen = blind > 0 ? [`the version of ${plural(blind, 'product', 'products')}`] : [];
    if (!latest) return { rating: null, evidence, unseen: [...unseen, "the system's own version"] };
    return { rating: majorBehind.length > known.length / 2 ? 'poor' : behind.length || built || stuck.length ? 'mixed' : 'good', evidence, unseen };
  },
  learn({ machine, agents }) {
    if (!machine && !agents) return none('nothing read');
    const servers = serverSetUp(agents), gone = (agents?.servers ?? []).filter((s) => s.state === 'missing'), rules = agents?.rules ?? [], silent = agents?.silent ?? [];
    const have = [machine?.llms && 'llms.txt', machine?.contracts && plural(machine.contracts, 'component contract', 'component contracts'), machine?.intentLayer && 'an intent layer', servers.length && `an MCP server set up (${[...new Set(servers.map((s) => s.file))].join(' · ')})`, rules.length && `agent instructions that name the system (${rules.join(' · ')})`, agents?.codeConnect && plural(agents.codeConnect, 'Code Connect file', 'Code Connect files')].filter(Boolean);
    const evidence = [have.length ? `holds ${have.join(' · ')}` : 'no llms.txt, contract or intent layer, and no MCP server or agent instructions that lead to the system'];
    // What was set up and leads nowhere, each said by name, so the team knows which of the two to mend.
    for (const s of gone) evidence.push(`an MCP server set up that cannot start: ${serverSays(s)}`);
    if (!rules.length && silent.length) evidence.push(`agent instructions that say nothing of the system: ${silent.join(' · ')}`);
    if (have.length && !reaches(agents)) evidence.push(`nothing leads an agent to it: ${gone.length ? 'no MCP server that can start' : 'no MCP server set up'}, and no agent instructions that name the system`);
    if (machine?.guidance) evidence.push(`what an agent can take from the guidance: ${machine.guidance}`);
    const reads = !!(machine?.llms && machine?.contracts);
    const rating = reads && reaches(agents) && machine?.guidance !== 'thin' ? 'good' : have.length ? 'mixed' : 'poor';
    const unseen = servers.filter((s) => s.state === 'not checked').map((s) => `whether the MCP server starts (${serverSays(s)})`);
    if (!servers.length) unseen.push("an MCP server set up only on a person's own computer");
    if (!machine?.guidance) unseen.push('how much an agent can take from the guidance');
    return { rating, evidence, unseen };
  },
  built({ evals, invented }) {
    const names = invented ? Object.values(invented).reduce((n, k) => n + Object.keys(k ?? {}).length, 0) : 0;
    if (!evals) return { rating: null, evidence: names ? [`${plural(names, 'name', 'names')} agents invented here so far, each now refused by name`] : [], unseen: ['no evaluation of agent-built work run yet'] };
    const evidence = [`${evals.rate}% of agent-built cases passed with no fix, in the last evaluation (${evals.at})`];
    if (evals.violations) evidence.push(`${plural(evals.violations, 'break', 'breaks')} of the system's rules found in them`);
    if (names) evidence.push(`${plural(names, 'name', 'names')} agents invented here so far, each now refused by name`);
    return { rating: by(evals.rate / 100, 0.8, 0.5), evidence, unseen: [] };
  },
};

// What a question needs that no command of the engine's can bring: something the team has not given it. Said only when
// the evidence was read from a project (ev.given), and only of a question left unanswered.
//   given: { figma, repository, products, published }
const FIGMA = "the design system's Figma file (figmaFileKey in ds-config.json)";
const NEEDS = {
  current: (g) => !g.figma && FIGMA,
  agree: (g) => !g.figma && FIGMA,
  names: (g) => !g.figma && FIGMA,
  // The full check compares the code with Figma: without it only the accessibility check runs.
  rules: (g) => !g.figma && `the full check, which starts from ${FIGMA}`,
  trusted: (g) => !g.figma && `the full check, which starts from ${FIGMA}`,
  proof: (g) => g.published && "the system's own source, where its tests are",
  releases: (g) => !g.repository && "the system's own repository, with its history",
  products: (g) => !g.products && 'a product built with the system (products in ds-config.json)',
};

// needs: what the question waits for that was not given, or null when a command answers it.
export function health(ev = {}) {
  return QUESTIONS.map((q) => {
    const a = ANSWER[q.id](ev);
    return { ...q, ...a, needs: (!a.rating && ev.given && NEEDS[q.id]?.(ev.given)) || null };
  });
}

// What changed since the report before: a rating that went up or down. Unanswered on either side is not a change.
const RANK = { poor: 0, mixed: 1, good: 2 };
export function healthSince(rows, last) {
  if (!last?.ratings) return null;
  const better = [], worse = [], unsure = [];
  for (const r of rows) {
    const was = last.ratings[r.id];
    if (!r.rating || !was || was === r.rating) continue;
    if (RANK[r.rating] < RANK[was]) { worse.push(r.id); continue; }
    const c = 'read' in r ? compareReads(last.read?.[r.id], r.read) : { known: true, less: false };
    if (c.known && !c.less) better.push(r.id);
    else unsure.push({ id: r.id, why: c.known ? 'less was read this time' : 'the last report did not keep what it was read from' });
  }
  return { better, worse, unsure, at: last.at ?? null };
}
export const healthRecord = (rows, at = new Date().toISOString()) => ({ at, ratings: Object.fromEntries(rows.map((r) => [r.id, r.rating])), read: Object.fromEntries(rows.filter((r) => r.read).map((r) => [r.id, r.read])) });
const unsureLine = (rows, u) => `${q(rows, u.id)} went up, and cannot be called better: ${u.why}.`;

const MARK = { good: '🟢', mixed: '🟡', poor: '🔴' };
const word = (r) => r ?? 'not answered';
const q = (rows, id) => rows.find((r) => r.id === id)?.question ?? id;

// title, file: whose health it is and where the full report is written (a product's report reads the same).
export function healthLines(rows, since = null, { title = 'System health', file = 'system-health.md' } = {}) {
  const answered = rows.filter((r) => r.rating);
  const cannot = rows.filter((r) => r.needs).length;
  const lines = [`🩺 ${title}: ${answered.length} of ${rows.length - cannot} questions answered from the engine's evidence (${['good', 'mixed', 'poor'].map((c) => `${answered.filter((r) => r.rating === c).length} ${c}`).join(' · ')}).${cannot ? ` ${cannot} more ${cannot === 1 ? 'needs' : 'need'} something it was not given.` : ''}`];
  if (since && (since.better.length || since.worse.length)) lines.push(`   Since the last report${since.at ? ` (${since.at.slice(0, 10)})` : ''}: ${[since.better.length && `${since.better.length} better`, since.worse.length && `${since.worse.length} worse (${since.worse.map((id) => q(rows, id)).join(' · ')})`].filter(Boolean).join(', ')}.`);
  else if (since && !since.unsure?.length) lines.push('   No rating changed since the last report.');
  for (const u of since?.unsure ?? []) lines.push(`   ${unsureLine(rows, u)}`);
  for (const L of LAYERS) {
    lines.push(`   ${L.name}: ${L.asks}`);
    for (const r of rows.filter((x) => x.layer === L.id)) {
      lines.push(`   ${r.rating ? MARK[r.rating] : '⚪'} ${r.question} ${word(r.rating)}`);
      for (const e of r.evidence) lines.push(`      · ${e}`);
      for (const u of r.unseen) lines.push(`      · not seen: ${u}`);
      if (!r.rating) lines.push(r.needs ? `      · it needs ${r.needs}` : `      · to answer it: ${r.run}`);
    }
  }
  lines.push(`   What only the team can tell is listed in ${file}, one line a question.`);
  return lines;
}

export function healthMarkdown(rows, { at = null, since = null, title = 'Design system health' } = {}) {
  const out = [`# ${title}`, '', `${rows.length} questions in the engine's four layers, each answered from what it read${at ? ` (${at})` : ''}. A question with no evidence is left unanswered and says the command that would answer it, or what it needs that the engine was not given. Each one also names what only the team can tell.`, ''];
  if (since && (since.better.length || since.worse.length || !since.unsure?.length)) out.push(since.better.length || since.worse.length ? `Since the last report: ${since.better.length} better, ${since.worse.length} worse.` : 'No rating changed since the last report.', '');
  for (const u of since?.unsure ?? []) out.push(unsureLine(rows, u), '');
  out.push('| Layer | Question | Answer |', '|---|---|---|', ...rows.map((r) => `| ${LAYERS.find((L) => L.id === r.layer).name} | ${r.question} | ${word(r.rating)} |`), '');
  for (const L of LAYERS) {
    out.push(`## ${L.name}: ${L.asks}`, '');
    for (const r of rows.filter((x) => x.layer === L.id)) {
      out.push(`### ${r.question}`, '', `**${word(r.rating)}**`, '');
      for (const e of r.evidence) out.push(`- ${e}`);
      for (const u of r.unseen) out.push(`- Not seen: ${u}`);
      if (!r.rating) out.push(r.needs ? `- It needs ${r.needs}` : `- To answer it: \`${r.run}\``);
      out.push(`- Only the team can tell: ${r.team}`, '');
    }
  }
  return out.join('\n');
}

// ── reading the evidence ──
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const walk = (dir, test, out = [], depth = 0) => {
  if (depth > 8) return out;
  let list;
  try { list = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|dist|build|coverage|out)$/.test(e.name) && !e.name.startsWith('.')) walk(p, test, out, depth + 1); }
    else if (test(e.name, p)) out.push(p);
  }
  return out;
};
const hoursSince = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)) : null);

export async function readEvidence(ROOT, cfg = {}, OUT_DIR = '.design-system-engine-out') {
  const ev = {};
  const out = (f) => join(ROOT, OUT_DIR, f);
  const vars = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  const structPath = cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json';
  const structure = readJson(resolve(ROOT, structPath));
  ev.ages = {};
  for (const f of [vars, structPath, cfg.paths?.compPropsSnapshot ?? vars.replace(/[^/\\]+$/, 'figma-component-props.snapshot.json')]) {
    const s = readJson(resolve(ROOT, f));
    if (s?._updated) ev.ages[f] = hoursSince(s._updated);
  }
  if (Number(cfg.maxSnapshotAgeDays) > 0) ev.ages.limitDays = Number(cfg.maxSnapshotAgeDays);
  try { ev.ages.lastRun = hoursSince(statSync(out('findings.json')).mtime.toISOString()); } catch { /* no run */ }
  const figma = Object.keys(structure?.components ?? {}).filter((n) => !n.startsWith('_'));
  const il = await import('./intent-layer.mjs');
  let codeFiles = {};
  try { codeFiles = il.codeFilesOf(ROOT, cfg); } catch { /* no code */ }
  const code = Object.keys(codeFiles);
  let layer = null;
  try { layer = il.readIntentLayer(ROOT, cfg); } catch { /* none */ }
  const docEntities = layer ? layer.entities.filter((e) => e.layer === 'components') : null;
  const documented = docEntities ? docEntities.map((e) => e.name) : null;
  if (cfg.commonSet !== false) {
    const cs = await import('./common-set.mjs');
    ev.common = cs.commonSet({ figma: figma.length ? figma : null, code: code.length ? code : null, documented }, { leaveOut: cs.leftOut(cfg) });
  }
  ev.gates = readJson(out('findings.json'))?.gates ?? null;
  // The corrections kept as lessons, what keeps coming back and whether each guard held (lessons.mjs, repeats.mjs).
  try {
    const ls = await import('./lessons.mjs');
    const { returning, guardProof } = await import('./repeats.mjs');
    const view = ls.projectLessons(ROOT, cfg);
    ev.repeats = view.lessons.length ? { back: returning(view), guards: guardProof(view) } : null;
  } catch { ev.repeats = null; }
  try { ev.steps = (await import('./colour-steps.mjs')).stepStandIn(readJson(resolve(ROOT, vars)) ?? {}); } catch { ev.steps = null; }
  // The last run, when it was not whole, is beside the result it did not replace (a11y-check.mjs keepA11yResult).
  const a = readJson(out('a11y.json')), aside = readJson(out('a11y.run.json'));
  ev.a11y = a ? { readFrom: a.readFrom ?? null, since: a.since ?? null, aside: aside?.checkedAt > (a.checkedAt ?? '') ? { checkedAt: aside.checkedAt, readFrom: aside.readFrom ?? null } : null, blockers: a.verdict?.blockers ?? 0, warnings: a.verdict?.warnings ?? 0, target: a.verdict?.target ?? null, partial: !!a.verdict?.partial, notRead: a.notRead ?? [], leftOut: a.leftOut ?? [], measured: a.measured ?? null, browsers: a.browsers ?? null } : null;
  ev.names = { figma, code, documented };
  ev.components = figma.length || code.length;
  try {
    const { censusOf } = await import('./raw-census.mjs');
    const c = censusOf(ROOT, cfg);
    ev.census = { errors: c.errors, warnings: c.warnings, files: c.files.length, byKind: c.byKind };
  } catch { ev.census = null; }
  if (docEntities) {
    const has = (e, k) => (Array.isArray(e[k]) ? e[k].length > 0 : !!e[k]);
    const of = code.length ? code : docEntities.map((e) => e.name);
    const byName = new Map(docEntities.map((e) => [norm(e.name), e]));
    const ent = of.map((n) => [n, byName.get(norm(n))]);
    ev.explained = { components: of.length, purpose: ent.filter(([, e]) => e && has(e, 'purpose')).length, use: ent.filter(([, e]) => e && has(e, 'whenToUse')).length, missing: ent.filter(([, e]) => !e || (!has(e, 'purpose') && !has(e, 'whenToUse'))).map(([n]) => n) };
  } else ev.explained = null;
  if (code.length) {
    const { codeRoots } = await import('./code-roots.mjs');
    const sys = codeRoots(ROOT, cfg)[0] ?? ROOT;
    const { proofOf } = await import('./component-proof.mjs'), { typesBeside } = await import('./published-class.mjs');
    const { staticBuild, componentOf } = await import('./storybook-stories.mjs');
    const homes = new Map();
    const homeOf = (dir) => { if (!homes.has(dir)) homes.set(dir, existsSync(join(dir, 'package.json')) || dir === resolve(sys) || dirname(dir) === dir ? dir : homeOf(dirname(dir))); return homes.get(dir); };
    const files = code.map((n) => resolve(ROOT, codeFiles[n]));
    const tests = walk(sys, (n, p) => /\.[cm]?[jt]sx?$/.test(n) && !/\.d\.[cm]?ts$/.test(n) && isTestFile(p, { root: sys })).map((p) => ({ file: p, text: readFileSync(p, 'utf8'), home: homeOf(dirname(p)) }));
    const stories = walk(sys, (n, p) => /\.(?:[cm]?[jt]sx?|mdx|vue)$/.test(n) && isStoryFile(p)).map((p) => slashed(p).split('/').pop().replace(/\.[^.]+$/, ''));
    // The Storybook already built, where the stories' own files are not in the project.
    const built = staticBuild(ROOT, cfg), index = built && (readJson(join(built, 'index.json')) ?? readJson(join(built, 'stories.json')));
    for (const e of Object.values(index?.entries ?? index?.stories ?? {})) if ((e?.type ?? 'story') === 'story') stories.push(componentOf(e) ?? '');
    // Compiled code beside its type declarations is a published package, which leaves its tests and stories behind.
    const published = files.filter((f) => typesBeside(f)).length > files.length / 2;
    ev.tests = { ...proofOf({ components: code.map((n, i) => ({ name: n, home: homeOf(dirname(files[i])) })), tests, stories }), published };
  } else ev.tests = null;
  const d = readJson(out('differences.json'));
  ev.differences = d ? { total: d.total ?? 0, kept: (d.kept ?? []).length, notChecked: d.notChecked ?? [] } : null;
  ev.governance = null;
  try {
    const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
    if (top.status === 0 && realpathSync(String(top.stdout).trim()) === realpathSync(ROOT)) {
      const gv = await import('./governance.mjs'), { readReleases } = await import('./releases.mjs');
      const ls = (dir) => { try { return readdirSync(join(ROOT, dir)).map((f) => (dir === '.' ? f : `${dir}/${f}`)); } catch { return []; } };
      const git = (args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024 }); return r.status === 0 ? r.stdout : ''; };
      ev.governance = gv.readGovernance({ read: (f) => { try { return readFileSync(join(ROOT, f), 'utf8'); } catch { return ''; } }, git, files: [...ls('.'), ...ls('docs')], records: readReleases(ROOT) });
    }
  } catch { /* no history */ }
  const rel = await import('./releases.mjs');
  ev.products = rel.productsOf(ROOT, cfg);
  ev.latest = rel.systemVersion(ROOT, cfg);
  ev.compare = rel.compareVersions;
  ev.departures = null;
  // The products that built beside the system, from what the last full run wrote (departures.json). It was read
  // through a function that never existed, so no report ever said one.
  const dep = readJson(out('departures.json'));
  if (Array.isArray(dep?.products)) ev.departures = dep.products.filter((b) => b.forks?.length || b.parallels?.length).map((b) => b.product);
  const contractsDir = resolve(ROOT, cfg.contracts?.out ?? 'contracts');
  const contracts = existsSync(contractsDir) ? readdirSync(contractsDir).filter((f) => f.endsWith('.contract.json')).length : 0;
  const guidance = readJson(out('guidance-rating.json'))?.cls ?? null;
  ev.machine = { llms: existsSync(join(contractsDir, 'llms.txt')) || existsSync(join(ROOT, 'llms.txt')), contracts, intentLayer: !!layer, guidance };
  const { agentReach } = await import('./agent-reach.mjs');
  ev.agents = { ...agentReach(ROOT, { cfg }), codeConnect: walk(ROOT, (n) => /\.figma\.[jt]sx?$/.test(n)).length };
  const hist = readJson(join(ROOT, 'evals-history.json'));
  const last = Array.isArray(hist) ? [...hist].reverse().find((h) => h.zeroFixRate != null) : null;
  ev.evals = last ? { rate: last.zeroFixRate, violations: last.violations ?? 0, at: String(last.timestamp ?? '').slice(0, 10) } : null;
  try { ev.invented = (await import('./invented.mjs')).readInvented(ROOT); } catch { ev.invented = null; }
  try { ev.trust = (await import('./check-trust.mjs')).readTrust(ROOT); } catch { ev.trust = null; }
  ev.given = { figma: !!(cfg.figmaFileKey || figma.length), repository: !!ev.governance, products: ev.products?.length > 0, published: !!ev.tests?.published };
  return ev;
}
