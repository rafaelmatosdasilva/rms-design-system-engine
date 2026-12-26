// scan-status.mjs - when each source the engine reads was last scanned, and whether it changed since: what the control
// center's notifications say (the owner's, 22 December 2026: a page built from an old read of Figma looked current, and
// only the Rules page said a check was waiting on a fresh one).
//
// Each source says how it knows, the surest way it has:
//   Figma: the file's own last edit (Figma's API, with FIGMA_TOKEN), else what a comparison through the agent's Figma
//          connection found (figma-compare.json, written by --figma-changed), else only the day of the scan, called
//          old past STALE_DAYS. A comparison that found nothing counts from its own day, never for good, and one that
//          could not match the names says nothing. A scan that kept only its day says nothing of an edit made that same
//          day, unless the file's version answers. A check that needs what the scan did not keep (capture-waits.mjs)
//          makes it old too, for the rules alone (rulesOnly).
//   Intent layer: the commit its repository is at now against the one it was read at, else the day it was read.
//   Contracts: older than the Figma scan or the code they are written from (contracts-behind.mjs).
//   Code: read on every build, so as new as the page.
// A token is never required: without one, Figma says when it was scanned and what a comparison found.
//
//   scanStatus(input)            → { sources: [{ id, name, scanned, last, status, changed, how, old, says, ask }], old }
//                                   status: its state on its cards, Out of date or Up to date (changed or only old alike: why says which, the owner's,
//                                   22 December 2026), last: its day,
//                                   act: the words on the button that sends ask, edited: the day the source was edited after
//                                   its read, when it can say, rulesOnly: old for the Rules page's checks and nothing else
//   namesOfSnapshot(vars, struct) → { components: [name], variables: [name] }: what the last scan read
//   compareFingerprint(seen, was) → { changed, comparable, added, removed }: a short read of the file now (the agent's,
//                                   through its Figma connection) against the last scan, by names alone
//
// Pure: what is read from disk or the network is passed in.

export const STALE_DAYS = 14;
const DAY = 86400000;
const t = (d) => { const x = Date.parse(d ?? ''); return Number.isFinite(x) ? x : null; };
export const dayOf = (d) => { const x = t(d); return x == null ? null : new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };

import { REFRESH } from './capture-waits.mjs';

export const COMPARE_FILE = 'figma-compare.json';
export const ASK = {
  figma: REFRESH,
  figmaCheck: 'rms-design-system-engine check whether Figma changed since the last scan',
  intent: 'rms-design-system-engine read the intent layer again',
  contracts: 'rms-design-system-engine update the contracts',
};
// The button that sends each request, named for what it does (the owner's, 22 December 2026: "Send to your agent" said
// where it goes, never what happens).
export const ACT = { figma: 'Rescan with your agent', figmaCheck: 'Check with your agent', intent: 'Read again with your agent', contracts: 'Update with your agent' };
const actOf = (ask) => Object.keys(ASK).filter((k) => ASK[k] === ask).map((k) => ACT[k])[0] ?? null;

export function scanStatus({ now = new Date().toISOString(), figma = null, intent = null, contracts = null, code = true, staleDays = STALE_DAYS } = {}) {
  const at = t(now) ?? Date.now();
  const sources = [];
  if (figma && figma.scanned) {
    const scanned = figma.scanned, s = t(scanned);
    // Read with its day alone, an edit made that same day may be before the read or after it: only the file's version tells.
    const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(scanned));
    const versions = figma.version != null && figma.versionNow != null ? (String(figma.version) === String(figma.versionNow) ? 'same' : 'moved') : null;
    const modified = t(figma.modified);
    const sameDay = dayOnly && modified != null && String(new Date(modified).toISOString()).slice(0, 10) === String(scanned);
    const edited = sameDay && !versions ? null : modified;
    const waits = figma.waits ?? [];
    const nChecks = waits.reduce((k, w) => k + (w.rules?.length ?? 0), 0);
    let changed = null, how = 'age';
    // A comparison whose two lists of names could not be matched says nothing, so the scan's day decides.
    const compared = figma.compared && figma.compared.scanned === scanned ? figma.compared : null;
    if (edited != null) { how = 'figma'; if (s != null && edited > s && versions !== 'same') changed = figma.modified; }
    else if (compared && compared.comparable !== false) { how = 'compare'; if (compared.changed) changed = compared.at ?? true; }
    // The last day Figma was known to be as it was scanned: the comparison's, else the scan's.
    const known = how === 'compare' ? Math.max(t(compared.at) ?? s ?? 0, s ?? 0) : s;
    const aged = !changed && how !== 'figma' && known != null && at - known > staleDays * DAY;
    const old = !!changed || aged || nChecks > 0;
    const says = changed && changed !== true ? `Figma changed on ${dayOf(changed)}, after the last scan (${dayOf(scanned)})`
      : changed ? `Figma changed since the last scan (${dayOf(scanned)})`
      : nChecks ? `${nChecks} check${nChecks === 1 ? ' needs' : 's need'} a fresh scan of Figma (last scanned ${dayOf(scanned)})`
      : aged ? (known > s ? `Figma was last compared ${dayOf(new Date(known).toISOString())}, more than ${staleDays} days ago (last scanned ${dayOf(scanned)})` : `Figma was last scanned ${dayOf(scanned)}, more than ${staleDays} days ago`)
      : `Figma scanned ${dayOf(scanned)}${how === 'figma' ? ', unchanged since' : how === 'compare' ? ', unchanged when last compared' : ''}`;
    // Old by its age alone, with no token: first ask whether it changed at all, which takes seconds, before a whole scan.
    // Where that was asked and could not tell, only a scan can.
    const ask = !old ? null : aged && !nChecks && !figma.token && compared?.comparable !== false ? ASK.figmaCheck : ASK.figma;
    sources.push({ id: 'figma', name: 'Figma', scanned, changed, how, old, ...(nChecks && !changed && !aged ? { rulesOnly: true } : {}), says, waits: waits.map((w) => ({ what: w.what, rules: w.rules })), ask });
  }
  if (intent && intent.scanned) {
    const s = t(intent.scanned);
    let changed = null, how = 'age';
    if (intent.sha && intent.remoteSha) { how = 'commit'; if (intent.remoteSha !== intent.sha) changed = true; }
    const aged = how === 'age' && s != null && at - s > staleDays * DAY;
    const old = !!changed || aged;
    const says = changed ? `The intent layer changed since it was read (${dayOf(intent.scanned)})`
      : aged ? `The intent layer was last read ${dayOf(intent.scanned)}, more than ${staleDays} days ago`
      : `Intent layer read ${dayOf(intent.scanned)}${how === 'commit' ? ', unchanged since' : ''}`;
    sources.push({ id: 'intent', name: 'Intent layer', scanned: intent.scanned, changed, how, old, says, ask: old ? ASK.intent : null });
  }
  if (contracts && contracts.written) {
    const old = !!contracts.older;
    sources.push({ id: 'contracts', name: 'Contracts', scanned: contracts.written, changed: old || null, how: 'stamp', old,
      says: old ? `The contracts were written ${dayOf(contracts.written)}, before the latest ${contracts.older === 'figma' ? 'Figma scan' : 'code'}` : `Contracts written ${dayOf(contracts.written)}, from the latest Figma and code`,
      ask: old ? ASK.contracts : null });
  }
  if (code) sources.push({ id: 'code', name: 'Code', scanned: now, changed: null, how: 'build', old: false, says: 'Code read when this page was built', ask: null });
  // Each in a word, Out of date or Up to date, with the day it was last read and the button's words (the owner's,
  // 22 December 2026).
  for (const x of sources) Object.assign(x, { status: x.old ? 'Out of date' : 'Up to date', last: dayOf(x.scanned), act: x.ask ? actOf(x.ask) : null, edited: x.changed && x.changed !== true ? dayOf(x.changed) : null });
  return { sources, old: sources.filter((x) => x.old).length };
}

// The names the last scan read: every component the structure snapshot holds and every variable the vars snapshot does.
export function namesOfSnapshot(vars = {}, structure = {}) {
  const variables = new Set();
  for (const [k, v] of Object.entries(vars ?? {})) {
    if (k.startsWith('_') || k === 'aliases' || k === 'modeVariants' || !v || typeof v !== 'object') continue;
    for (const [mk, mv] of Object.entries(v)) {
      if (mv && typeof mv === 'object' && !Array.isArray(mv)) for (const n of Object.keys(mv)) variables.add(n);
      else variables.add(mk);
    }
  }
  return { components: Object.keys(structure?.components ?? {}).sort(), variables: [...variables].sort() };
}

// Did the file change since the scan? Names only, read in seconds: a component or a variable added or taken away is a
// change, an edit inside one is not seen (Figma's own date, with a token, sees that). When the two lists share less
// than half their names they were read differently, not changed: comparable false, and nothing is said.
export function compareFingerprint(seen = {}, was = {}) {
  const out = { changed: false, comparable: true, added: [], removed: [] };
  for (const kind of ['components', 'variables']) {
    const a = new Set(seen[kind] ?? []), b = new Set(was[kind] ?? []);
    if (!a.size || !b.size) continue;
    const shared = [...a].filter((n) => b.has(n)).length;
    if (shared < Math.min(a.size, b.size) / 2) { out.comparable = false; continue; }
    out.added.push(...[...a].filter((n) => !b.has(n)).map((name) => ({ kind, name })));
    out.removed.push(...[...b].filter((n) => !a.has(n)).map((name) => ({ kind, name })));
  }
  out.changed = out.comparable && (out.added.length + out.removed.length) > 0;
  return out;
}
