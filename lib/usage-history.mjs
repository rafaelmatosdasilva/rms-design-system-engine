// Usage over time: what each product's page held, day by day, read from the product's own git history (its page as it
// was at the end of each day), so the Usage page has its past the first day, with nothing stored between builds. A page
// is read once per commit, so a year of days costs no more than the commits in it.
// A product whose page is not in a git checkout has only today.
import { realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, relative } from 'node:path';
import { classUsePlaces } from './class-use.mjs';

const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
};
// A folder reached through a link has two addresses; git answers with the real one.
const real = (p) => { try { return realpathSync(p); } catch { return p; } };
const day = (d) => d.toISOString().slice(0, 10);

// How many times a page puts each component on an element (class-use.mjs): a rule in its styles, a comment or a word that
// happens to be a component's name is no use. The count every table on the Usage page shows.
const plain = (comps) => comps.filter((c) => c.cls && /^#?[\w-]+$/.test(c.cls));
export function placesIn(text, comps) {
  const list = plain(comps), at = classUsePlaces(text, list.map((c) => c.cls));
  return Object.fromEntries(list.filter((c) => at.has(c.cls)).map((c) => [c.name, at.get(c.cls).length]));
}

// How many times a page uses each of the system's tokens: var(--name), for the names given. → { name: count }
export function tokensIn(text, names) {
  const out = {}, want = new Set(names);
  for (const m of String(text ?? '').matchAll(/var\(\s*(--[\w-]+)/g)) if (want.has(m[1])) out[m[1]] = (out[m[1]] ?? 0) + 1;
  return out;
}

// Where each of those places is, for the list behind a count. → { name: [{ line, says, n? }] }, a line once, with how
// many times when it holds more than one. says: what a person would call it (a button's words, a style's rule), so the
// list reads without the code. Adds up to the counts above.
export const componentsWhere = (text, comps) => { const list = plain(comps), at = classUsePlaces(text, list.map((c) => c.cls)); return whereAt(text, list.filter((c) => at.has(c.cls)).map((c) => [c.name, at.get(c.cls)])); };
export function tokensWhere(text, names) {
  const at = new Map(), want = new Set(names);
  for (const m of String(text ?? '').matchAll(/var\(\s*(--[\w-]+)/g)) if (want.has(m[1])) (at.get(m[1]) ?? at.set(m[1], []).get(m[1])).push(m.index);
  return whereAt(text, [...at]);
}
const words = (t) => { const w = String(t ?? '').replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''; };
const short = (t) => { const w = t.replace(/&(amp|nbsp|quot|#39);/g, (m, k) => ({ amp: '&', nbsp: ' ', quot: '"', '#39': "'" })[k]).replace(/\s+/g, ' ').trim(); return w.length > 60 ? `${w.slice(0, 59).trimEnd()}…` : w; };
const spoken = (t) => /[A-Za-z]{2}/.test(t ?? '') && !/[${}<>=+]|\\/.test(t);
// What a use is called, read from the code around it: the element's own label, tip or words, else its id; in a style,
// the property and the rule it is for. '' when nothing there names it.
export function saysAt(src, at) {
  const lt = src.lastIndexOf('<', at), tag = lt >= 0 && at - lt < 600 && /^<[a-z]/i.test(src.slice(lt, lt + 2)) && !src.slice(lt, at).includes('>') ? src.slice(lt, lt + 1200) : '';
  if (tag) {
    const end = tag.search(/[^=]>/) + 1, open = tag.slice(0, end > 0 ? end : tag.length);
    const attr = (n) => new RegExp(`\\s${n}=\\\\?["']([^"'\\\\]+)`).exec(open)?.[1];
    for (const n of ['aria-label', 'data-tip', 'title', 'placeholder', 'alt']) if (spoken(attr(n))) return short(attr(n));
    // Its own words: the first text inside it, before it closes.
    const el = /^<([\w-]+)/.exec(tag)[1], inside = tag.slice(open.length + 1).split(`</${el}`)[0];
    const text = inside.replace(/<(svg|style|script)\b[\s\S]*?(<\/\1>|$)/gi, ' ').split(/<[^>]*(?:>|$)/).map((t) => t.trim()).find(spoken);
    if (text) return short(text);
    if (/^[\w-]{3,}$/.test(attr('id') ?? '')) return words(attr('id'));
    // The page's own class beside the component's: what it calls this one.
    const own = /^[\w-]*/.exec(src.slice(at))[0], beside = (attr('class') ?? '').replace(/\$\{[^}]*\}?/g, ' ').split(/\s+/).find((c) => c !== own && /^[a-z][\w-]{3,}$/i.test(c) && !/^(is|has)-/.test(c));
    return beside ? words(beside) : '';
  }
  // Made by the script: the name the script gives it.
  const made = /([A-Za-z_$][\w$]{2,})\.(?:className|classList|setAttribute)\b[^;\n]*$/.exec(src.slice(Math.max(0, at - 200), at))?.[1];
  if (made) return words(made);
  const from = Math.max(src.lastIndexOf('{', at), src.lastIndexOf(';', at)), open = src.lastIndexOf('{', at);
  const prop = /^\s*([\w-]+)\s*:/.exec(src.slice(from + 1, at).replace(/\/\*[\s\S]*?\*\//g, ' '))?.[1];
  if (!prop || open < 0 || at - open > 4000) return '';
  const head = src.slice(Math.max(0, open - 400), open).split(/[{};]|\*\/|<style[^>]*>/).pop().trim(), name = (head.split(',')[0].match(/[.#]([\w-]+)/g) ?? []).pop();
  return [name && words(name.slice(1)), words(prop.replace(/^--/, '')).toLowerCase()].filter(Boolean).join(', ');
}
function whereAt(text, found) {
  const src = String(text ?? ''), lines = src.split('\n'), starts = [0];
  for (const l of lines) starts.push(starts[starts.length - 1] + l.length + 1);
  const lineAt = (at) => { let a = 0, b = lines.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= at) a = m; else b = m - 1; } return a; };
  return Object.fromEntries(found.map(([name, places]) => {
    const seen = new Map();
    for (const at of places) {
      const i = lineAt(at), had = seen.get(i);
      if (had) { had.n = (had.n ?? 1) + 1; continue; }
      const says = saysAt(src, at);
      seen.set(i, { line: i + 1, ...(says ? { says } : {}) });
    }
    return [name, [...seen.values()]];
  }));
}

// The ends of the last `days` days, oldest first, the last one today.
export function dayEnds(today, days) {
  const end = new Date(`${day(today)}T23:59:59Z`);
  return Array.from({ length: days }, (_, i) => new Date(end.getTime() - (days - 1 - i) * 86400000));
}

// One product's page at the end of each day: its text from the newest commit by then (null before it existed), and
// today's own text (what this build read) for the last day, so the last point always matches the tables.
export function pagesOverTime(file, now, ends) {
  const dir = dirname(file), top = git(dir, ['rev-parse', '--show-toplevel'])?.trim();
  if (!top) return ends.map((_, i) => (i === ends.length - 1 ? now : null));
  const rel = relative(real(top), real(file)).split('\\').join('/');
  const log = (git(top, ['log', '--format=%H %cI', '--', rel]) ?? '').trim().split('\n').filter(Boolean).map((l) => { const [h, at] = l.split(' '); return { h, at: new Date(at) }; });
  const at = ends.map((end, i) => (i === ends.length - 1 ? null : log.find((x) => x.at <= end)?.h ?? null));
  const seen = textsAt(top, rel, [...new Set(at.filter(Boolean))]);
  return ends.map((_, i) => (i === ends.length - 1 ? now : seen.get(at[i]) ?? null));
}

// One file as each commit held it, many read by one git: a git for each took minutes on a busy computer.
// → Map(commit → text), without those that did not hold it.
function textsAt(top, rel, commits, { each = 50 } = {}) {
  const out = new Map();
  for (let n = 0; n < commits.length; n += each) {
    const some = commits.slice(n, n + each);
    const r = spawnSync('git', ['cat-file', '--batch'], { cwd: top, input: some.map((h) => `${h}:${rel}\n`).join(''), maxBuffer: 512 * 1024 * 1024 });
    if (r.status !== 0) continue;
    let i = 0;
    for (const h of some) {
      const end = r.stdout.indexOf(10, i), size = / blob (\d+)$/.exec(r.stdout.toString('utf8', i, end))?.[1];
      i = end + 1;
      if (size == null) continue;
      out.set(h, r.stdout.toString('utf8', i, i + Number(size)));
      i += Number(size) + 1;
    }
  }
  return out;
}

// products: [{ key, name, file (absolute), text (today's) }]. count(text) → { measure: number } for one page, the
// same count for every day. Returns the days and, for each product, each measure day by day (null: the product's
// page did not exist yet, or had no history). Null when no product has more than one day to show.
export function usageOverTime({ products, count, today = new Date(), days = 365 }) {
  const ends = dayEnds(today, days);
  const memo = new Map();
  const counts = products.map((p) => pagesOverTime(p.file, p.text, ends).map((t) => {
    if (t == null) return null;
    if (!memo.has(t)) memo.set(t, count(t));
    return memo.get(t);
  }));
  if (!counts.some((w) => w.filter(Boolean).length > 1)) return null;
  const measures = [...new Set(counts.flat().filter(Boolean).flatMap((x) => Object.keys(x)))];
  return {
    days: ends.map(day),
    products: products.map((p, i) => ({ key: p.key, name: p.name, ...Object.fromEntries(measures.map((m) => [m, counts[i].map((w) => (w ? w[m] ?? 0 : null))])) })),
  };
}

// Which of the names given a product's page used, day by day, so any products together can be counted without counting
// a shared one twice. A day is written only when it differs from the one before: [[day, [index in names, ...]], ...].
// used(text) → the names one page uses.
export function usedOverTime({ product, names, used, today = new Date(), days = 365, memo = new Map() }) {
  const at = new Map(names.map((n, i) => [n, i])), runs = [];
  let last = null;
  pagesOverTime(product.file, product.text, dayEnds(today, days)).forEach((text, w) => {
    if (text == null) return;
    if (!memo.has(text)) memo.set(text, used(text).filter((n) => at.has(n)).map((n) => at.get(n)).sort((a, b) => a - b));
    const list = memo.get(text), key = list.join();
    if (key !== last) { runs.push([w, list]); last = key; }
  });
  return runs;
}

// How many times a product used each of the names given, day by day, so a count over several products (rarely used, the
// most used) can be made for any day. Only what changed is written: [[day, { index in names: times now, 0 when gone }], ...].
// count(text) → { name: times }.
export function timesOverTime({ product, names, count, today = new Date(), days = 365 }) {
  const at = new Map(names.map((n, i) => [n, i])), memo = new Map(), runs = [];
  let last = {};
  pagesOverTime(product.file, product.text, dayEnds(today, days)).forEach((text, w) => {
    if (text == null) return;
    if (!memo.has(text)) memo.set(text, Object.fromEntries(Object.entries(count(text)).filter(([n]) => at.has(n)).map(([n, v]) => [at.get(n), v])));
    const now = memo.get(text), diff = {};
    for (const k of new Set([...Object.keys(last), ...Object.keys(now)])) if ((now[k] ?? 0) !== (last[k] ?? 0)) diff[k] = now[k] ?? 0;
    if (Object.keys(diff).length || !runs.length) runs.push([w, diff]);
    last = now;
  });
  return runs;
}

// The layers detached from their component in each product's screens, day by day. Figma keeps no past of them, but the
// screen layout snapshot is committed, so its git history holds every reading made: a day has the last one by then, and a
// day before the first that looked for them has none (null, never 0). A snapshot git does not hold gives today alone.
// file: the snapshot (absolute), text: as it is now. detachesIn(screens) → [{ name, product, id }], null when none was read.
// → { product key: { detached: [number | null, ...], detachedNames: [[day, [name, ...]], ...] } }
export function detachesOverTime({ file, text, keys, productOf, detachesIn, today = new Date(), days = 365 }) {
  const memo = new Map(), out = Object.fromEntries(keys.map((k) => [k, { detached: [], detachedNames: [] }])), last = {};
  const read = (t) => {
    let screens = null; try { screens = JSON.parse(t).screens; } catch { /* a snapshot cut short: no reading */ }
    const got = Array.isArray(screens) ? detachesIn(screens) : null; if (!got) return {};
    // Only a product whose own screens were looked at has a number.
    const looked = new Set(screens.filter((s) => Array.isArray(s.detaches)).map(productOf));
    return Object.fromEntries(keys.filter((k) => looked.has(k)).map((k) => [k, got.filter((d) => d.product === k).map((d) => d.name).sort()]));
  };
  pagesOverTime(file, text, dayEnds(today, days)).forEach((t, w) => {
    if (t != null && !memo.has(t)) memo.set(t, read(t));
    const by = t == null ? {} : memo.get(t);
    for (const k of keys) {
      const l = by[k] ?? null, said = l && JSON.stringify(l);
      out[k].detached.push(l ? l.length : null);
      if (l && said !== last[k]) { out[k].detachedNames.push([w, l]); last[k] = said; }
    }
  });
  return out;
}
