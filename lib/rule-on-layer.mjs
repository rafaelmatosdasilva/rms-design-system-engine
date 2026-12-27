// rule-on-layer.mjs - a rule the team approved is said where agents and people read the system's rules.
//
// An answered construction rule (--construction <id> yes) or a lesson's rule lives in the decisions and the contracts.
// The intent layer is where agents and people read the system's rules in words, so the rule is drafted there too, on
// its component's page (else the System page), under Rules, with this person's own access to the layer.
import { relative } from 'node:path';
import { slashed } from './shown-path.mjs';

// The section a page names the states it must have under (OWED_TITLE in doc-source-dsds.mjs).
export const OWED_SECTION = 'Required states';
const flat = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// A rule a person approved, said in words on the intent layer's page for it, under Rules (the component's page, else the
// System page), so the agents and people who read the layer have it, not only the contract. Sent with this person's own
// access to the layer, as GitLab answers it: a commit where they may write its branch, a merge request where the branch
// is protected or the setup asks for one; where they may do neither, the draft stays here and the line says so.
// only: the ways the person named (a lesson's --commit, --merge-request); none named on a lesson, it is only drafted.
// owes: the states a rule says a component must have ([{ component, state }]), each drafted on that component's own page
// under Required states, where the audit reads what a component owes (owed-states.mjs) once the team approves it. One
// already there, as a state or a draft, is not written twice, and a component with no page is said.
// → { none } (no intent layer here) | { plan, dir, sent? } | {}
export async function ruleOnLayer(ROOT, cfg, { text, component = null, what, slug, owes = [], only = null, argv = process.argv, log = console.log, deps = {} }) {
  const il = deps.il ?? await import('./intent-layer.mjs'), ch = deps.ch ?? await import('./intent-changes.mjs');
  const writeAccess = deps.writeAccess ?? (await import('./stores.mjs')).writeAccess;
  if (cfg.intentLayer && !argv.includes('--offline')) { try { for (const x of await il.syncSources(ROOT, cfg)) if (x.line) log('   ' + x.line); } catch (e) { log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
  const snap = cfg.intentLayer ? il.readIntentLayer(ROOT, cfg) : null;
  if (!snap?._source?.sha) return { none: true };
  const access = ch.layerAccess(ROOT, cfg);
  if (access.error) { log(`   ❌ ${access.error}`); return {}; }
  let files; try { files = await ch.layerFiles(access, snap._source.sha); } catch (e) { log(`   ❌ ${e.message}`); return {}; }
  const codes = Object.values(il.codeFilesOf(ROOT, cfg)), task = what[0].toUpperCase() + what.slice(1);
  let plan = component ? ch.draftLinesPlan(snap, component, 'Rules', [text], files, { task, codes }) : { error: 'no component' };
  if (plan.error) plan = ch.draftLinesPlan(snap, ch.SYSTEM_PAGE, 'Rules', [text], files, { task, codes });
  const owed = [], noPage = [];
  const same = (a, b) => flat(a) === flat(b);
  let all = plan.error ? new Map() : new Map(plan.files);
  for (const { component: on, state } of owes) {
    const page = (snap.entities ?? []).find((e) => e.kind !== 'token' && same(e.name, on));
    if ((page?.states ?? []).some((s) => same(s, state)) || (page?.drafts ?? []).some((d) => same(d.text, state) && same(d.where, OWED_SECTION))) continue;
    const p = ch.draftLinesPlan(snap, on, OWED_SECTION, [state], new Map([...files, ...all]), { task, codes });
    if (p.error) { noPage.push(on); continue; }
    all = new Map([...all, ...p.files]);
    owed.push({ page: p.page, state, file: p.file });
  }
  if (noPage.length) log(`   ℹ️  No page in the intent layer for ${noPage.join(', ')}: the state is on the control center's Rules page only.`);
  if (plan.error && !owed.length) { log(`   ❌ ${plan.error}.`); return {}; }
  if (plan.error) plan = { page: owed[0].page, file: owed[0].file, lines: [] };
  plan = { ...plan, files: all, ...(owed.length ? { owed } : {}) };
  const states = owed.map((o) => `- ${o.page} owes: ${o.state}`).join('\n');
  const said = [plan.lines.map((l) => `- ${l}`).join('\n'), states].filter(Boolean).join('\n');
  const summary = `${plan.lines.length ? `A rule drafted from ${what} on ${plan.page}, under Rules, in ${plan.file}.` : `Drafted from ${what}.`}${owed.length ? ` The state it asks for is drafted under ${OWED_SECTION} on each page listed.` : ''}\n\n${said}\n`;
  const dir = ch.writeLocal(ROOT, plan.files, summary);
  if (owed.length) log(`   📝 Drafted under ${OWED_SECTION} on ${owed.map((o) => `${o.page} (${o.state})`).join(', ')}.`);
  if (plan.lines.length) log(`   📝 Drafted on ${plan.page}, under Rules (${plan.file}) → ${slashed(relative(ROOT, dir))} (CHANGES.md says it). No agent gets it until the team approves it.`);
  const message = `Intent layer: a rule from ${what} on ${plan.page}\n\n${said}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  // The way this person's access allows, unless they named one: a commit first, a merge request where a commit is not theirs.
  let ways = only ?? null;
  if (!ways) {
    if (['--no-publish', '--quick'].some((f) => argv.includes(f))) { log('   ℹ️  Not sent: this run sends nothing. Send it later with this person\'s access, or open a merge request with the draft.'); return { plan, dir }; }
    const c = await ch.mayWrite(ROOT, cfg, 'commit');
    const mode = c.ok ? (await writeAccess(ROOT, cfg, 'intentLayer').catch(() => ({}))).mode : null;
    ways = c.ok && mode !== 'merge-request' ? ['commit'] : c.ok || c.mergeRequest ? ['merge-request'] : [];
    if (!ways.length) { log(`   ℹ️  Not sent to the intent layer: ${c.why}. No agent reads it there until someone who may write the layer sends this draft.`); return { plan, dir }; }
  }
  for (const how of ways) {
    const mw = await ch.mayWrite(ROOT, cfg, how);
    if (!mw.ok) { log(`   ℹ️  Not sent: ${mw.why}.`); break; }
    const done = how === 'commit'
      ? await ch.commitToBranch(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, message })
      : await ch.openMergeRequest(access, { files: plan.files, created: new Set(), sha: snap._source.sha, target: snap._source.ref, branch: `design-system-engine/${slug}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`, title: `Intent layer: a rule from ${what}`, description: summary, message });
    log(done.error ? `   ❌ ${done.error}` : how === 'commit' ? `   ✅ Committed on ${snap._source.ref}: ${done.url ?? done.sha}` : `   🔀 Merge request: ${done.url}  (branch ${done.branch}): agents read it once the team merges it.`);
    if (!done.error) return { plan, dir, sent: how };
  }
  return { plan, dir };
}
