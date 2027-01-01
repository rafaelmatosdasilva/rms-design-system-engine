// read-from.mjs - what a score was read from, and whether two scores may be compared.
//
// A score goes up because a fault was fixed, or because the part with the fault was not read this time. From outside
// the two look the same, and the second is the one that misleads. So a run keeps, beside its result, what it was read
// from; the next one is held against it name by name, and only what both read is ever compared.
//
// A record (readFrom) is, for each of DIMS, the names the run read, and under `has` the names the system had then
// whether the run reached them or not. The two together tell a part left out from a part that is gone: a component
// read before and not now is left out while the system still has it, and removed once it does not. A list `has` does not
// carry cannot tell, so what is missing from it is left out, never said to be removed.
//   readRecord({ read, has, why, scope, stopped }) → the record, its lists sorted and each name once
//     why: { dim: { name: reason } }, for what was not read · scope: the components asked for, when not the whole
//     system · stopped: why it ended before it was done
//   wholeOf(record)              → 2 a whole run, 1 one that stopped halfway, 0 one of some components only
//   compareReads(before, now)    → { known, less, left: [{ dim, names, why }], removed: [{ dim, names }] }
//     known is false when either run kept no record (one made before this was kept): nothing is assumed of it
//   inBoth(before, now)          → (finding) => whether both runs read where it is
//   blockersInBoth(before, now)  → { before, now }, the blockers of two accessibility results on what both read
//   readLine(record) / lessLines(since) → the words, the same in the terminal, the summary, --health and the pages
//   infoWords({ at, did, deeper, readFrom, since, aside }) → the same, for the Info panel of the control center's pages
//   writeWhole(file, text)       → written beside it, then put in its place: a run stopped there leaves the last one
import { writeFileSync, renameSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';

// In the order they are said. Rule sets and checks are said only when one is left out.
export const DIMS = {
  components: ['component', 'components'], states: ['state', 'states'], themes: ['theme', 'themes'], pages: ['page', 'pages'],
  criteria: ['criterion', 'criteria'], rules: ['set of rules', 'sets of rules'], checks: ['check', 'checks'],
};
// The rule engine beside axe-core, when a project turns it on (a finding only it raised says so in by).
export const SECOND_RULES = 'the second set of rules';
const COUNTED = ['components', 'states', 'themes', 'pages', 'criteria'];
const list = (v) => [...new Set((v ?? []).map(String).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const and = (w) => (w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] ?? '');
const few = (names, max = 3) => (names.length > max + 1 ? and([...names.slice(0, max), `${names.length - max} more`]) : and(names));
const plural = (n, [one, many]) => `${n} ${n === 1 ? one : many}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const daySaid = (at) => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(String(at ?? '')); return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : null; };

export function readRecord({ read = {}, has = {}, why = {}, scope = null, stopped = null } = {}) {
  const r = { has: {} };
  for (const dim of Object.keys(DIMS)) {
    if (read[dim]) r[dim] = list(read[dim]);
    if (has[dim]) r.has[dim] = list([...has[dim], ...(read[dim] ?? [])]);
  }
  // A reason is kept only for what was not read.
  const said = Object.fromEntries(Object.entries(why).map(([dim, v]) => [dim, Object.fromEntries(Object.entries(v ?? {}).filter(([n, w]) => w && !(r[dim] ?? []).includes(n)))]).filter(([, v]) => Object.keys(v).length));
  if (Object.keys(said).length) r.why = said;
  if (scope?.length) r.scope = list(scope);
  if (stopped) r.stopped = String(stopped);
  return r;
}

export const wholeOf = (record) => (record?.scope ? 0 : record?.stopped ? 1 : 2);

const whyLeft = (now, dim, name) => now.why?.[dim]?.[name] ?? now.why?.[dim]?.['*']
  ?? (now.scope ? `the run was for ${few(now.scope)} only` : now.stopped ? 'the run stopped halfway' : 'nothing this run opened shows it');

// A component keeps its name however a side writes it (acmeCard in Figma, AcmeCard in the code).
export const sameName = (n) => String(n).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function compareReads(before, now) {
  if (!before || !now) return { known: false, less: false, left: [], removed: [] };
  const left = [], removed = [];
  for (const dim of Object.keys(DIMS)) {
    if (!before[dim]) continue;
    const key = dim === 'components' ? sameName : String;
    const read = new Set((now[dim] ?? []).map(key)), has = now.has?.[dim] ? new Set(now.has[dim].map(key)) : null;
    const missing = before[dim].filter((n) => !read.has(key(n))), gone = has ? missing.filter((n) => !has.has(key(n))) : [];
    if (gone.length) removed.push({ dim, names: gone });
    const byWhy = new Map();
    for (const n of missing) if (!gone.includes(n)) { const w = whyLeft(now, dim, n); byWhy.set(w, [...(byWhy.get(w) ?? []), n]); }
    for (const [why, names] of byWhy) left.push({ dim, names, why });
  }
  return { known: true, less: left.length > 0, left, removed };
}

// Whether both runs read where a finding is: its component, theme, state, page, criterion, and the set of rules that
// raised it. A name neither run lists decides nothing. Where a component or a page was missed by one of them, a finding
// that names neither could be on it, so it is left out of both counts rather than guessed.
export function inBoth(before, now) {
  const ok = (dim, names) => {
    const a = before?.[dim], b = now?.[dim];
    if (!a || !b) return true;
    const on = names.filter((n) => n != null && (a.includes(String(n)) || b.includes(String(n)))).map(String);
    return !on.length || on.some((n) => a.includes(n) && b.includes(n));
  };
  const same = (dim) => !before?.[dim] || !now?.[dim] || (before[dim].length === now[dim].length && before[dim].every((n) => now[dim].includes(n)));
  const apart = !same('components') || !same('pages');
  return (f) => !(apart && !f?.component && !f?.on) && ok('components', [f?.component]) && ok('themes', [f?.theme, ...(f?.modes ?? [])]) && ok('pages', [f?.on])
    && ok('states', [f?.state]) && ok('criteria', [f?.wcag]) && ok('rules', [f?.rule ? (f.by ? SECOND_RULES : 'axe-core') : null]);
}

export function blockersInBoth(before, now) {
  const both = inBoth(before?.readFrom, now?.readFrom);
  const n = (r) => (r?.issues ?? []).filter((i) => (i.severity ?? 'blocker') === 'blocker' && both(i)).length;
  return { before: n(before), now: n(now) };
}

// What one accessibility result says of the one before it, kept with it: when that was, what was left out, and the
// blockers on what both read. null with no result before.
export function sinceResult(before, now) {
  if (!before?.checkedAt || !now?.readFrom) return null;
  const c = compareReads(before.readFrom, now.readFrom);
  return { at: before.checkedAt, ...c, ...(c.known ? { blockers: blockersInBoth(before, now) } : {}) };
}

export function readLine(record) {
  if (!record) return null;
  const said = COUNTED.filter((d) => record[d]?.length).map((d) => plural(record[d].length, DIMS[d]));
  return said.length ? `Read from ${and(said)}.` : null;
}

// A reason is kept of one name: of several, it is said of them.
const ofMany = (why) => why.replace(/^it (did|could)\b/, 'they $1').replace(/^it was\b/, 'they were').replace(/\bit$/, 'them');
const leftLine = (l, max) => `Left out: ${l.names.length === 1 ? l.names[0] : l.dim === 'rules' ? few(l.names, max) : `${plural(l.names.length, DIMS[l.dim])} (${few(l.names, max)})`}, because ${l.names.length > 1 ? ofMany(l.why) : l.why}.`;
// What to say when a run may not be held against the last one as they stand. Nothing when it read as much.
// who: what the sentence is about, where nothing before it says so.
export function lessLines(since, { max = 3, who = 'It' } = {}) {
  if (!since) return [];
  const on = daySaid(since.at), last = on ? `the run of ${on}` : 'the run before';
  if (!since.known) return [`${who} cannot be compared with ${last}, which did not keep what it was read from.`];
  if (!since.less) return [];
  const out = [`${who} read less than ${last}.`];
  for (const l of since.left) out.push(leftLine(l, max));
  if (since.blockers) out.push(`On what both read: ${plural(since.blockers.now, ['blocker', 'blockers'])} now, ${since.blockers.before} then.`);
  return out;
}
// What was there before and is no longer in the system: said apart, since nothing was left out.
export function removedLines(since, { max = 3 } = {}) {
  return (since?.removed ?? []).map((r) => `No longer in the system, so not left out: ${r.names.length === 1 ? r.names[0] : `${plural(r.names.length, DIMS[r.dim])} (${few(r.names, max)})`}.`);
}
// A later run that was not whole, set aside: the result shown is still the whole one before it.
export function asideLine(aside) {
  const r = aside?.readFrom; if (!r) return null;
  const on = daySaid(aside.checkedAt), when = on ? ` of ${on}` : '';
  return r.stopped ? `The run${when} stopped halfway, so it is not counted here.` : r.scope ? `The run${when} was for ${few(r.scope)} only, so it is not counted here.` : null;
}

// The same for the Info panel of a page of the control center, short: when the last check was and what it checked, then
// what was left out and why, and the two counts on what both read. deeper: the components the page tries itself, which
// the browser check goes deeper on, so what it did not reach is never read as never tried. → { line, less } or null
export function infoWords({ at = null, did = 'checked', deeper = null, readFrom = null, since = null, aside = null } = {}, { max = 2 } = {}) {
  // When it was and what it looked at, in a person's words: the states, the pages and the rest are in the report.
  const n = (dim) => readFrom?.[dim]?.length ?? 0, day = daySaid(at);
  const reached = deeper && deeper.filter((c) => (readFrom?.components ?? []).includes(c)).length;
  const line = !n('components') ? null : deeper ? `The deeper check (keyboard, focus and zoom)${day ? `, on ${day},` : ''} reached ${reached === deeper.length ? 'all of them' : `${reached} of them`}.` : `${day ? `On ${day} it` : 'It'} ${did} ${plural(n('components'), DIMS.components)}${n('themes') ? ` in ${plural(n('themes'), DIMS.themes)}` : ''}${n('criteria') ? `, against ${n('criteria')} WCAG criteria` : ''}.`, on = since ? daySaid(since.at) : null, last = on ? `the run of ${on}` : 'the run before';
  // What it did not reach, by reason: said here only when the run before does not say it below.
  const waiting = new Map();
  if (deeper && !since?.less) for (const c of deeper) { const w = readFrom?.why?.components?.[c]; if (!w || readFrom.components?.includes(c)) continue; const k = readFrom.stopped && /^(not finished|not reached|stopped partway)/.test(w) ? readFrom.stopped : w; waiting.set(k, (waiting.get(k) ?? 0) + 1); }
  const less = waiting.size ? [...waiting].slice(0, max).map(([w, k]) => `Still to check: ${plural(k, DIMS.components)}, because ${k > 1 ? w.replace(/ it$/, ' them') : w}.`) : readFrom?.stopped ? [`It stopped halfway, because ${readFrom.stopped}.`] : [];
  if (since && !since.known) less.push(`It cannot be compared with ${last}, which did not keep what it checked.`);
  if (since?.less) {
    less.push(`It read less than ${last}.`);
    for (const l of since.left.slice(0, max)) less.push(leftLine(l, 2));
    if (since.left.length > max) less.push(`${since.left.length - max} more left out.`);
    if (since.blockers) less.push(`On what both read: ${plural(since.blockers.now, ['blocker', 'blockers'])} now, ${since.blockers.before} then.`);
    if (since.both) less.push(`On the ${plural(since.both.checks, DIMS.checks)} both ran: ${since.both.pass} pass now, ${since.both.before} then.`);
  }
  less.push(...removedLines(since, { max: 2 }));
  const put = asideLine(aside); if (put) less.push(put);
  return line || less.length ? { line, less: less.join(' ') || null } : null;
}

export function writeWhole(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  mkdirSync(dirname(file), { recursive: true });
  try { writeFileSync(tmp, text); renameSync(tmp, file); } catch (e) { try { unlinkSync(tmp); } catch { /* never written */ } throw e; }
}
