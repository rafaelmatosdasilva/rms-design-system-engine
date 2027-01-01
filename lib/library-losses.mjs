// library-losses.mjs - what each design that uses the library stands to lose when it accepts the next version, said
// before that version is published.
//
// The library as it is now is set beside the version published last, and what every design set on it is looked up in
// both: a value set on a property or an option, a component swapped in, words typed into a layer, what fills a slot.
// What has no place in the new version is a loss, named with the component, what changed, the screen and the file. What
// a design left as the library has it is never one.
//
// How sure each change is. Figma gives a property and a layer an id that a rename keeps, and a variant keeps its own
// when its axis or option is renamed, so those renames are facts: the setting usually follows, and is said as at risk,
// to look at after the update. A name gone with a new one beside it is not a fact: it is a question for the team, and
// the setting is lost whatever the answer, which only says where to put it back.
//
//   changesOf(was, now)                              → every change in one component that can lose a setting
//   losses({ published, now, products, answers })    → { findings, renames, questions, removed, notRead }
//   renameMap(result, about) / answersIn(map)        → library-renames.json, and the team's answers kept in it
//   lossLines(result) / lossMarkdown(result)         → what a run prints, and the report
//   lossesCommand(ROOT, cfg, args, { token })        → { code, lines }, the terminal's --library-losses
//
// Everything but lossesCommand is pure: the same readings give the same answer, word for word.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { figmaFileKeyOf, figmaLink } from './figma-link.mjs';
import { slashed } from './shown-path.mjs';
import { writeInProject } from './read-only.mjs';

const clean = (raw) => String(raw).replace(/#[\d:]+$/, '');
const suffix = (raw) => /#([\d:]+)$/.exec(String(raw))?.[1] ?? null;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const last = (path) => String(path).split('/').pop();
const plain = (path) => last(path).replace(/\[\d+\]$/, '');
export const axesOf = (variant) => Object.fromEntries(String(variant ?? '').split(',').map((x) => { const i = x.indexOf('='); return i < 0 ? null : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }).filter(Boolean));
const KIND = { TEXT: 'a text', BOOLEAN: 'a switch', INSTANCE_SWAP: 'a component to swap', VARIANT: 'a set of options', SLOT: 'a slot' };
const layerKind = (t) => ({ TEXT: 'a text layer', INSTANCE: 'a component', SLOT: 'a slot' }[t] ?? 'a layer');

// ── What changed in one component ──
// Each change: { what: 'property' | 'option' | 'layer', name (option: and property), how, to?, by?, candidates? }
// how: renamed (Figma's ids say so) · removed · rebuilt (the same name, another id: Figma sees another one) · retyped
export function changesOf(was, now) {
  const props = new Map(), options = new Map(), layers = new Map();
  const nowProps = Object.entries(now.props), wasIds = new Set(Object.keys(was.props).map(suffix).filter(Boolean)), wasNames = new Set(Object.keys(was.props).map(clean));
  const fresh = nowProps.filter(([raw]) => (suffix(raw) ? !wasIds.has(suffix(raw)) : true) && !wasNames.has(clean(raw)));
  const pairs = was.variants.map((v) => { const n = now.variants.find((x) => x[0] === v[0]); return n ? [axesOf(v[2]), axesOf(n[2])] : null; }).filter(Boolean);
  for (const [raw, p] of Object.entries(was.props)) {
    const name = clean(raw), base = { what: 'property', name, type: p.type };
    if (p.type !== 'VARIANT') {
      const kept = nowProps.find(([r]) => suffix(raw) && suffix(r) === suffix(raw)), named = nowProps.find(([r]) => clean(r) === name);
      if (kept && kept[1].type === p.type) { if (clean(kept[0]) !== name) props.set(raw, { ...base, how: 'renamed', to: clean(kept[0]), by: 'figma' }); continue; }
      const q = kept ?? named;
      if (q) { props.set(raw, { ...base, how: q[1].type === p.type ? 'rebuilt' : 'retyped', to: clean(q[0]), toType: q[1].type, by: kept ? 'figma' : 'same name' }); continue; }
      const like = fresh.filter(([, x]) => x.type === p.type || (p.type === 'INSTANCE_SWAP' && x.type === 'SLOT'));
      props.set(raw, { ...base, how: 'removed', candidates: like.map(([r]) => clean(r)).sort(byText) });
      continue;
    }
    // A variant axis has no id of its own; the variants do. An axis is renamed when every variant both versions hold
    // says the same through one new axis, option for option.
    const q = now.props[raw];
    if (q && q.type !== 'VARIANT') { props.set(raw, { ...base, how: 'retyped', to: name, toType: q.type, by: 'same name' }); continue; }
    let axis = name;
    if (!q) {
      const retyped = named(nowProps, name);
      if (retyped) { props.set(raw, { ...base, how: 'retyped', to: name, toType: retyped[1].type, by: 'same name' }); continue; }
      const news = fresh.filter(([, x]) => x.type === 'VARIANT').map(([r]) => clean(r));
      const fits = news.filter((n) => pairs.length > 1 && new Set(pairs.map(([a]) => a[name])).size > 1 && oneToOne(pairs, name, n));
      if (fits.length !== 1) { props.set(raw, { ...base, how: 'removed', candidates: news.sort(byText) }); continue; }
      axis = fits[0];
      props.set(raw, { ...base, how: 'renamed', to: axis, by: 'figma' });
    }
    const wasOptions = p.options ?? [], nowOptions = now.props[axis]?.options ?? [];
    const extra = nowOptions.filter((o) => !wasOptions.includes(o));
    for (const o of wasOptions) {
      if (nowOptions.includes(o)) continue;
      const moved = [...new Set(pairs.filter(([a]) => a[name] === o).map(([, b]) => b[axis]))];
      options.set(`${raw}\n${o}`, { what: 'option', property: name, name: o, type: 'VARIANT', ...(moved.length === 1 && extra.includes(moved[0]) ? { how: 'renamed', to: moved[0], by: 'figma' } : { how: 'removed', candidates: [...extra].sort(byText) }) });
    }
  }
  // A layer, one variant at a time: its id in the variant, looked for in the whole component as it is now.
  const nowById = new Map(), wasLayerIds = new Set(was.layers.flatMap((l) => Object.values(l.ids)));
  for (const l of now.layers) for (const id of Object.values(l.ids)) nowById.set(id, l);
  const nowIndex = new Map(now.variants.map((v, i) => [v[0], i]));
  was.layers.forEach((l, n) => {
    for (const [i, id] of Object.entries(l.ids)) {
      const base = { what: 'layer', name: l.path, type: l.type }, k = `${n}\n${i}`, kept = nowById.get(id);
      if (kept && kept.type === l.type) { if (plain(kept.path) !== plain(l.path)) layers.set(k, { ...base, how: 'renamed', to: kept.path, by: 'figma' }); continue; }
      if (kept) { layers.set(k, { ...base, how: 'retyped', to: kept.path, toType: kept.type, by: 'figma' }); continue; }
      const v = nowIndex.get(was.variants[i][0]);
      if (v === undefined) { layers.set(k, { ...base, how: 'variant gone' }); continue; }
      const here = now.layers.filter((x) => x.ids[v] !== undefined), twin = here.find((x) => x.path === l.path);
      if (twin) { layers.set(k, { ...base, how: twin.type === l.type ? 'rebuilt' : 'retyped', to: twin.path, toType: twin.type, by: 'same name' }); continue; }
      const like = here.filter((x) => (x.type === l.type || (l.type === 'INSTANCE' && x.type === 'SLOT')) && !wasLayerIds.has(x.ids[v]));
      layers.set(k, { ...base, how: 'removed', candidates: [...new Set(like.map((x) => x.path))].sort(byText) });
    }
  });
  return { props, options, layers };
}
const named = (list, name) => list.find(([r, p]) => clean(r) === name && p.type !== 'VARIANT');
// Two axes that say the same thing of every variant: each option of one always beside the same option of the other.
function oneToOne(pairs, a, b) {
  const to = new Map(), from = new Map();
  for (const [x, y] of pairs) {
    if (x[a] === undefined || y[b] === undefined) return false;
    if ((to.has(x[a]) && to.get(x[a]) !== y[b]) || (from.has(y[b]) && from.get(y[b]) !== x[a])) return false;
    to.set(x[a], y[b]); from.set(y[b], x[a]);
  }
  return true;
}

// ── What each design loses ──
const questionId = (component, c) => [component, c.what, ...(c.property ? [c.property] : []), c.name].join('/');
export function losses({ published, now, products = [], answers = {} }) {
  const was = new Map((published?.components ?? []).filter((c) => c.key).map((c) => [c.key, c])), is = new Map((now?.components ?? []).filter((c) => c.key).map((c) => [c.key, c]));
  const findings = [], removed = new Map(), notRead = [], renames = new Map(), questions = new Map(), diffs = new Map(), behind = new Map(), refused = [];
  const miss = (what, why) => notRead.push({ what, why });
  for (const [reading, when] of [[published, 'as published'], [now, 'as it is now']]) for (const n of reading?.tooLarge ?? []) miss(`${n}, ${when}`, 'too large for one answer, so nothing set on it was compared');
  const diffOf = (key) => { if (!diffs.has(key)) diffs.set(key, changesOf(was.get(key), is.get(key))); return diffs.get(key); };

  for (const product of products) {
    if (product.unread) { miss(product.name, product.unread); continue; }
    for (const id of product.gone ?? []) miss(`${product.name}, screen ${id}`, 'no such screen in the file');
    for (const screen of product.screens ?? []) {
      for (const at of screen.unread ?? []) miss(`${product.name}, "${screen.name}", ${at}`, 'Figma did not say which component it is');
      for (const u of screen.uses) {
        const a = was.get(u.component), b = is.get(u.component);
        if (!a) continue;   // another library's, or one never published: no update of this library reaches it
        if ([published, now].some((r) => (r.tooLarge ?? []).includes(a.name))) continue;
        if (!b) { const k = a.name, l = removed.get(k) ?? removed.set(k, new Map()).get(k); l.set(`${product.name}\n${screen.name}`, { file: product.name, screen: screen.name }); continue; }
        const d = diffOf(u.component);
        const found = (kind, c, lost, more = {}) => {
          const finding = { component: a.name, kind, change: c, lost, outcome: c.how === 'renamed' ? 'at risk' : 'lost', file: product.name, screen: screen.name, at: u.at, ...more };
          const link = figmaLink(product.fileKey, u.id.startsWith('I') ? screen.id : u.id);
          if (link) finding.link = link;
          findings.push(finding);
          const id = questionId(a.name, c), entry = { component: a.name, key: u.component, what: c.what, ...(c.property ? { property: c.property } : {}), from: c.name };
          if (c.to) renames.set(id, { ...entry, to: c.to, ...(c.toType && c.toType !== c.type ? { type: c.type, toType: c.toType } : {}), by: c.by });
          else if (c.candidates?.length) {
            const said = answers[id], names = said === undefined ? null : [].concat(said);
            const valid = names && (names[0] === 'gone' && names.length === 1 ? true : names.length > 0 && names.every((n) => c.candidates.includes(n)));
            if (names && !valid && !refused.some((r) => r.id === id)) refused.push({ id, answer: names.join(' + '), candidates: c.candidates });
            if (valid && names[0] !== 'gone') { const to = names.length === 1 ? names[0] : names; renames.set(id, { ...entry, to, by: 'the team' }); finding.answer = to; }
            else if (valid) finding.answer = 'gone';
            else { questions.set(id, { id, ...entry, candidates: c.candidates, ask: askOf(a.name, c) }); finding.question = id; }
          }
        };
        const lag = (what) => { const k = `${product.name}\n${screen.name}\n${a.name}`; (behind.get(k) ?? behind.set(k, new Set()).get(k)).add(what); };
        const variant = Math.max(0, a.variants.findIndex((v) => v[2] === u.variant)), known = a.variants.some((v) => v[2] === u.variant);
        const layerAt = (c, path, tail, type, i) => {
          const fits = c.layers.map((l, n) => [l, n]).filter(([l]) => !type || l.type === type);
          const inVariant = ([l]) => l.ids[i] !== undefined;
          const byId = fits.find(([l]) => Object.values(l.ids).includes(tail));
          if (byId) return { l: byId[0], n: byId[1], i: Object.keys(byId[0].ids).find((k) => byId[0].ids[k] === tail) };
          const byPath = fits.filter(([l]) => l.path === path), hit = byPath.find(inVariant) ?? byPath[0];
          return hit ? { l: hit[0], n: hit[1], i: inVariant(hit) ? i : Object.keys(hit[0].ids)[0] } : null;
        };
        // What the setting is measured from: the component's default, or, inside another component of the library, what
        // that one sets on it.
        const holder = u.within ? was.get(u.within[0]) : null;
        const place = holder ? layerAt(holder, u.within[1], u.within[2], 'INSTANCE', Math.max(0, holder.variants.findIndex((v) => v[2] === u.within[3]))) : null;
        const given = place?.l.of?.[0] === u.component ? place.l.values ?? {} : {};
        for (const [raw, [type, value, shows]] of Object.entries(u.props ?? {})) {
          const hit = Object.keys(a.props).find((r) => r === raw) ?? Object.keys(a.props).find((r) => suffix(raw) && suffix(r) === suffix(raw)) ?? Object.keys(a.props).find((r) => clean(r) === clean(raw));
          if (!hit || a.props[hit].type !== type) { lag(clean(raw)); continue; }
          const c = d.props.get(hit), o = type === 'VARIANT' ? d.options.get(`${hit}\n${value}`) : null;
          if (!c && !o) continue;
          const from = given[raw] ?? given[hit], start = from ? from[1] : a.props[hit].default;
          // An instance stands on its option whether or not it was picked, so an option gone is always a loss.
          if (o) found('value', o, `${clean(hit)} set to ${value}`);
          if (!c || same(start, value)) continue;
          if (type === 'INSTANCE_SWAP') {
            if (value === null) miss(`${product.name}, "${screen.name}", ${u.at}`, `Figma did not say which component is swapped in at ${clean(hit)}, which changed`);
            else found('swap', c, `${shows ?? 'a component'} swapped in at ${clean(hit)}`);
          } else found('value', c, type === 'TEXT' ? `the words "${value}" in ${clean(hit)}` : `${clean(hit)} ${type === 'BOOLEAN' ? `turned ${value ? 'on' : 'off'}` : `set to ${value}`}`);
        }
        // A setting on a layer: words typed, a component swapped in by hand, what fills a slot.
        const onLayer = (kind, path, tail, type, tell) => {
          const at = layerAt(a, path, tail, type, variant);
          if (!at) { lag(path); return; }
          const lost = tell(at.l);
          if (!lost) return;
          if (!known && u.variant) lag(u.variant);
          const c = d.layers.get(`${at.n}\n${at.i}`);
          if (!c) return;
          // Its whole variant is gone: said once by the option that went, unless none of them did.
          if (c.how === 'variant gone' && [...d.options.keys()].some((k) => { const [raw, o] = k.split('\n'); return axesOf(u.variant)[clean(raw)] === o; })) return;
          found(kind, c, lost);
        };
        for (const [path, tail, text] of u.words ?? []) onLayer('words', path, tail, 'TEXT', (l) => (l.text === text ? null : `the words "${text}"`));
        for (const [path, tail, key, name] of u.nested ?? []) onLayer('swap', path, tail, 'INSTANCE', (l) => (!l.of || l.of[0] === key || l.wired?.mainComponent ? null : `${name} swapped in for ${l.of[1]}`));
        for (const [path, tail, holds, names] of u.slots ?? []) onLayer('slot', path, tail, 'SLOT', (l) => (l.holds === holds ? null : `what fills it: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}`));
      }
    }
  }
  for (const [k, what] of behind) { const [file, screen, component] = k.split('\n'); miss(`${file}, "${screen}", ${component}`, `the design holds ${[...what].sort(byText).slice(0, 4).join(', ')}, which the published version does not have: it is on another version, and that part was not compared`); }
  const order = (f) => [f.file, f.screen, f.component, f.change.what, f.change.property ?? '', f.change.name, f.at, f.lost].join('\n');
  const uniq = new Map(findings.map((f) => [`${order(f)}\n${f.link ?? ''}`, f]));
  const sorted = (m) => [...m.entries()].sort((x, y) => byText(x[0], y[0])).map(([, v]) => v);
  return {
    findings: [...uniq.values()].sort((x, y) => byText(order(x), order(y))), renames: sorted(renames), questions: sorted(questions), refused,
    removed: [...removed].map(([component, l]) => ({ component, screens: sorted(l) })).sort((x, y) => byText(x.component, y.component)),
    notRead: [...new Map(notRead.map((n) => [`${n.what}\n${n.why}`, n])).entries()].sort((x, y) => byText(x[0], y[0])).map(([, n]) => n),
    counts: { files: products.filter((p) => !p.unread).length, screens: products.reduce((n, p) => n + (p.screens?.length ?? 0), 0), components: new Set(products.flatMap((p) => (p.screens ?? []).flatMap((s) => s.uses.map((u) => u.component).filter((k) => was.has(k))))).size },
  };
}

// ── In words ──
const thing = (c) => (c.what === 'option' ? `the option ${c.property}=${c.name}` : c.what === 'property' ? `the property ${c.name}` : `the layer ${c.name}`);
const listed = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`);
export const changeWords = (c) => `${thing(c)} ${c.how === 'renamed' ? `is now ${c.to}` : c.how === 'removed' ? 'is gone' : c.how === 'rebuilt' ? 'was made again under the same name'
  : c.how === 'variant gone' ? 'went with its variant' : `was ${c.what === 'layer' ? layerKind(c.type) : KIND[c.type]} and is now ${c.what === 'layer' ? layerKind(c.toType) : KIND[c.toType]}${c.to !== c.name ? `, ${c.to}` : ''}`}`;
const askOf = (component, c) => {
  const l = c.candidates;
  if (c.what === 'layer' && c.type === 'TEXT' && l.length > 1) return `${component}: the layer ${c.name} is gone, and ${l.join(', ')} are new. Which of them took its words (more than one, if it was split), or is it gone for good?`;
  return `${component}: ${thing(c)} is gone, and ${l.join(', ')} ${l.length > 1 ? 'are' : 'is'} new. Is it ${listed(l)} under another name, or gone for good?`;
};
const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const grouped = (list, by) => { const m = new Map(); for (const x of list) { const k = by(x); (m.get(k) ?? m.set(k, []).get(k)).push(x); } return m; };
const fate = (f) => (f.outcome === 'at risk' ? 'at risk: Figma follows the new name by its id and usually keeps it, so look at it after the update' : 'lost');

export function headline(r) {
  const lost = r.findings.filter((f) => f.outcome === 'lost').length, risk = r.findings.length - lost;
  const where = (l) => `${n(new Set(l.map((f) => `${f.file}\n${f.screen}`)).size, 'screen')} of ${n(new Set(l.map((f) => f.file)).size, 'file')}`;
  if (!r.counts.files) return 'No product file was read, so nothing is known of what the update would lose.';
  if (!r.findings.length) return `Nothing a design set is lost by this update, in the ${n(r.counts.screens, 'screen')} of ${n(r.counts.files, 'file')} read${r.notRead.length ? ', and what was not read is below' : ''}.`;
  return `This update ${lost ? `loses ${n(lost, 'setting')}` : 'loses nothing for certain'}${risk ? ` and puts ${n(risk, 'setting')} at risk` : ''}, on ${where(r.findings)}.`;
}

export function lossLines(r, { most = 60 } = {}) {
  const out = [`${r.findings.length ? '⚠️ ' : r.counts.files && !r.notRead.length ? '✅' : 'ℹ️ '} ${headline(r)}`];
  let shown = 0;
  for (const [file, inFile] of grouped(r.findings, (f) => f.file)) for (const [screen, inScreen] of grouped(inFile, (f) => f.screen)) {
    if (shown >= most) break;
    out.push('', `${file}, "${screen}"`);
    for (const f of inScreen.slice(0, most - shown)) { out.push(`  • ${f.component}: ${changeWords(f.change)}. ${f.outcome === 'lost' ? 'Lost' : 'At risk'}: ${f.lost}.`, `      ${f.at}${f.link ? `  ${f.link}` : ''}`); shown++; }
  }
  if (r.findings.length > shown) out.push('', `  and ${r.findings.length - shown} more, all in the report.`);
  if (r.findings.some((f) => f.outcome === 'at risk')) out.push('', 'At risk: Figma follows a renamed layer, property or option by its id and usually keeps what was set on it. Look at these after the update.');
  if (r.removed.length) out.push('', 'Removed from the library. An instance of one stays as it is and takes no update, so nothing set on it is wiped:', ...r.removed.map((x) => `  • ${x.component}: ${x.screens.map((s) => `${s.file}, "${s.screen}"`).join(' · ')}`));
  if (r.questions.length) out.push('', `${n(r.questions.length, 'question')} for the team. A name that went and one that came are never taken for a rename unasked:`, ...r.questions.flatMap((q) => [`  ? ${q.ask}`, `      --answer "${q.id}=${q.candidates[0]}"   or   --answer "${q.id}=gone"`]));
  if (r.refused.length) out.push('', ...r.refused.map((x) => `❌ The answer to ${x.id} is not one of its names: ${x.answer}. It can be ${listed([...x.candidates, 'gone'])}.`));
  if (r.notRead.length) out.push('', 'Not read, so not counted as safe:', ...r.notRead.slice(0, 20).map((x) => `  • ${x.what}: ${x.why}.`), ...(r.notRead.length > 20 ? [`  and ${r.notRead.length - 20} more, all in the report.`] : []));
  return out;
}

const cell = (s) => String(s).replace(/[\\|]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
export function lossMarkdown(r, about = {}) {
  const out = ['# What the library update would lose', '', headline(r), ''];
  if (about.published) out.push(`Compared with ${about.published}.`, '');
  for (const [file, inFile] of grouped(r.findings, (f) => f.file)) {
    out.push(`## ${file}`, '');
    for (const [screen, l] of grouped(inFile, (f) => f.screen)) out.push(`### ${screen}`, '', '| Component | What changed | What the design set | Then |', '|---|---|---|---|', ...l.map((f) => `| ${cell(f.component)} | ${cell(changeWords(f.change))} | ${cell(f.lost)}, at ${f.link ? `[${cell(f.at)}](${f.link})` : cell(f.at)} | ${fate(f)} |`), '');
  }
  if (r.renames.length) out.push('## Old and new names', '', '| Component | Was | Is | Said by |', '|---|---|---|---|', ...r.renames.map((x) => `| ${cell(x.component)} | ${cell(x.property ? `${x.property}=${x.from}` : x.from)} (${x.what}) | ${cell([].concat(x.to).join(' + '))} | ${x.by === 'figma' ? 'Figma\'s own id' : x.by} |`), '');
  if (r.questions.length) out.push('## To answer', '', ...r.questions.map((q) => `- ${q.ask}`), '');
  if (r.removed.length) out.push('## Removed from the library', '', 'An instance of one stays as it is and takes no update.', '', ...r.removed.map((x) => `- ${x.component}: ${x.screens.map((s) => `${s.file}, "${s.screen}"`).join(' · ')}`), '');
  if (r.notRead.length) out.push('## Not read', '', 'None of this is counted as safe.', '', ...r.notRead.map((x) => `- ${x.what}: ${x.why}.`), '');
  return out.join('\n').replace(/\n+$/, '\n');
}

// The old and new names, for a step that puts the settings back and checks they are there. An answer the team gave
// stays in it for the next run. at: when the readings were made, never when this ran, so the same readings write the
// same file.
export function renameMap(r, about = {}, answers = {}) {
  return { version: 1, ...about, renames: r.renames, questions: r.questions, answers };
}
export const answersIn = (map) => (map?.answers && typeof map.answers === 'object' ? map.answers : {});
// "Card/layer/Label=Title", "Card/layer/Label=Title + Body" or "Card/layer/Label=gone"
export function answerOf(text) {
  const i = String(text ?? '').lastIndexOf('=');
  if (i < 1 || i === text.length - 1) return null;
  const to = text.slice(i + 1).split(' + ').map((x) => x.trim()).filter(Boolean);
  return to.length ? [text.slice(0, i).trim(), to.length === 1 ? to[0] : to] : null;
}

// ── --library-losses ──
export const LOSSES_DIR = 'library-losses';
export const PUBLISHED_FILE = 'figma-library-published.snapshot.json';
export const publishedPath = (cfg = {}) => cfg.paths?.libraryPublished ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), PUBLISHED_FILE));
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'file';
const day = (iso) => String(iso ?? '').slice(0, 10);
const RUN = 'rms-design-system-engine --library-losses';

// The product files ds-config.json names: productFiles, [{ name, figma, screens? }].
export function productFiles(cfg = {}) {
  return (cfg.productFiles ?? []).map((p) => ({ name: String(p.name ?? p.figma ?? 'a product file'), fileKey: figmaFileKeyOf(p.figma ?? '') || null, screens: p.screens?.length ? p.screens.map((s) => String(s).replace('-', ':')) : null }));
}

export async function lossesCommand(ROOT, cfg, args, { token = null, fetchImpl = undefined, at = () => new Date().toISOString() } = {}) {
  const read = await import('./library-read.mjs'), net = fetchImpl ? { fetchImpl } : {};
  const dir = join(OUT_DIR, LOSSES_DIR), abs = (p) => resolve(ROOT, p), lines = [];
  const say = (code, ...l) => ({ code, lines: [...lines, ...l] });
  const write = (rel, text) => { mkdirSync(dirname(abs(rel)), { recursive: true }); return writeInProject(ROOT, abs(rel), text); };
  const json = (rel, v) => write(rel, JSON.stringify(v, null, 1) + '\n');
  const after = (flag) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
  const products = productFiles(cfg), library = figmaFileKeyOf(cfg.figmaFileKey ?? ''), kept = publishedPath(cfg);
  const answerFile = after('--library-losses'), keep = args.includes('--published');
  const libraryFile = slashed(join(dir, 'library.json')), productFile = (p) => slashed(join(dir, `product-${slug(p.name)}.json`));
  const given = args.flatMap((a, i) => (a === '--answer' ? [args[i + 1] ?? ''] : [])), answered = given.map(answerOf);
  if (answered.includes(null)) return say(2, `❌ An answer reads "<question>=<new name>", "<question>=<name> + <name>" for a split, or "<question>=gone" (given: ${given[answered.indexOf(null)] || 'nothing'}).`);
  const clash = products.find((p, i) => products.some((q, j) => j < i && slug(q.name) === slug(p.name)));
  if (clash) return say(2, `❌ Two entries of productFiles in ds-config.json read as the same name (${clash.name}): give each its own.`);

  // ── The version published last: kept beside the snapshots, right after publishing or from the file's history. ──
  if (keep && token && library) {
    const asked = after('--published');
    let version = null, when = at();
    if (asked) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(asked)) {
        const { versionsSince } = await import('./figma-versions.mjs');
        try { const v = (await versionsSince(library, token, `${asked}T23:59:59Z`, net))?.base; if (!v) return say(2, `❌ The library's file has no version saved by ${asked}.`); version = v.id; when = v.at; } catch (e) { return say(2, `❌ ${e.message}`); }
      } else { version = asked; when = null; }
    }
    let r; try { r = await read.restLibrary(library, token, { version, ...net }); } catch (e) { return say(2, `❌ The published library was not read: ${e.message}`); }
    if (!r.components.length) return say(2, '❌ Figma lists no published component in the library\'s file, so there is nothing to compare with.');
    json(kept, { _note: 'The library as it was last published, kept by --library-losses --published.', at: when, ...(version ? { figmaVersion: version } : {}), ...r });
    return say(0, `✓ The published library is kept: ${n(r.components.length, 'component')}${when ? `, as of ${day(when)}` : `, version ${version}`} → ${kept}`, `NEXT: commit it, then ${RUN} before the next version is published.`);
  }

  // ── Without a token: the same readings by scripts run in Figma, an answer at a time. ──
  const scriptFile = slashed(join(dir, 'read.js')), stateFile = slashed(join(dir, 'reading.json')), saveAs = slashed(join(dir, 'answer.json'));
  const nextScript = (what, script, { product = null, purpose = null, state = null } = {}) => {
    write(scriptFile, script); json(stateFile, { purpose, product, state });
    return [`${state ? 'More to read' : 'A read-only script'}: ${what} → ${scriptFile} (it changes nothing in Figma).`, `NEXT: run it unchanged in that file, with the Figma MCP's use_figma or figma-cli eval, save what it returns as ${saveAs}, then: ${RUN} ${saveAs}`];
  };
  const libraryStep = (purpose) => nextScript(purpose === 'published' ? 'the library as it was just published, in its own file' : 'the library as it is now, in its own file', read.libraryScript(), { purpose });
  const productStep = (p) => nextScript(`what the designs of ${p.name} set${p.fileKey ? ` (file ${p.fileKey})` : ''}`, read.productScript({ name: p.name, screens: p.screens }), { purpose: 'product', product: p.name });
  if (keep && !answerFile) {
    if (after('--published')) return say(2, '❌ An earlier version of the library is read from Figma\'s history, which needs FIGMA_TOKEN (.env or the environment). Without one, keep the version right after publishing it: --library-losses --published.');
    return say(0, ...libraryStep('published'));
  }
  if (answerFile) {
    const going = readJson(abs(stateFile));
    if (!going) return say(2, `❌ No reading was started: run ${RUN} first.`);
    if (!existsSync(abs(answerFile))) return say(2, `❌ ${answerFile} is not there.`);
    const r = read.takeAnswer(going.state, readFileSync(abs(answerFile), 'utf8'));
    if (r.error) return say(2, `❌ ${answerFile}: ${r.error}.`);
    const wants = going.purpose === 'product' ? 'product' : 'library';
    if (r.state.capture !== wants || (wants === 'product' && r.state.name !== going.product)) return say(2, `❌ ${answerFile} answers another script than the one written last (${scriptFile}).`);
    if (r.next !== null) {
      const p = products.find((x) => x.name === going.product);
      return say(0, ...nextScript(wants === 'product' ? `the rest of ${going.product}` : 'the rest of the library', wants === 'product' ? read.productScript({ name: going.product, screens: p?.screens ?? null, from: r.next }) : read.libraryScript({ from: r.next }), { ...going, state: r.state }));
    }
    const { next: _, ...done } = r.state;
    json(stateFile, null);
    if (going.purpose === 'published') {
      if (!done.components.length) return say(2, '❌ The file read holds no component: open the library\'s own file and run the script there.');
      json(kept, { _note: 'The library as it was last published, kept by --library-losses --published.', at: at(), ...done });
      return say(0, `✓ The published library is kept: ${n(done.components.length, 'component')} → ${kept}`, `NEXT: commit it, then ${RUN} before the next version is published.`);
    }
    json(wants === 'product' ? productFile({ name: going.product }) : libraryFile, { at: at(), ...done });
    lines.push(`✓ Read: ${wants === 'product' ? `${going.product}, ${n(done.screens.length, 'screen')}` : `the library, ${n(done.components.length, 'component')}`}.`);
  }

  // ── The comparison ──
  const published = readJson(abs(kept));
  if (!published?.components?.length) {
    lines.push('❌ No published version of the library is kept, so what an update would lose is not known.');
    if (token && library) {
      try { const named = (await (await import('./figma-versions.mjs')).versionsSince(library, token, null, net) ?? []).filter((v) => v.label).slice(0, 5); if (named.length) lines.push('   Its named versions in Figma:', ...named.map((v) => `     ${v.id}  ${day(v.at)}  ${v.label}`)); } catch { /* the list is only a help */ }
      return say(2, `NEXT: ask which version was published last, then: ${RUN} --published <version id or YYYY-MM-DD>. Right after publishing, ${RUN} --published keeps the file as it is.`);
    }
    return say(2, `NEXT: right after publishing the library, run ${RUN} --published. A version published before today is read from Figma's history with FIGMA_TOKEN: ${RUN} --published <version id or YYYY-MM-DD>.`);
  }
  if (!products.length) return say(2, '❌ ds-config.json names no product file, so nobody\'s designs were read and nothing is known of what they would lose.', 'NEXT: ask which Figma files use the library, then add them to ds-config.json: "productFiles": [{ "name": "Checkout", "figma": "<the file\'s link>" }]. "screens": ["12:34"] reads only those frames.');
  const about = { published: `the version published ${published.at ? `as of ${day(published.at)}` : `as ${published.figmaVersion ?? published.file ?? 'kept'}`}` };
  const readings = [];
  let now;
  if (token && library) {
    for (const p of products) {
      const own = p.fileKey && p.fileKey === library;
      if (!p.fileKey || own) { readings.push({ name: p.name, unread: own ? OWN : 'ds-config.json gives no link to its file' }); continue; }
      try { readings.push({ ...await read.restProduct(p.fileKey, token, { name: p.name, screens: p.screens, ...net }), fileKey: p.fileKey }); } catch (e) { readings.push({ name: p.name, unread: e.message }); }
    }
    // The components the designs use, and the ones that hold them: the rest of the library is not asked for.
    const used = new Set(readings.flatMap((r) => (r.screens ?? []).flatMap((s) => s.uses.flatMap((u) => [u.component, ...(u.within ? [u.within[0]] : [])]))));
    const only = new Set(published.components.map((c) => c.key).filter((k) => used.has(k)));
    try { now = only.size ? await read.restLibrary(library, token, { only, ...net }) : { components: [] }; } catch (e) { return say(2, `❌ The library was not read as it is now: ${e.message}`); }
  } else {
    // A plain run starts a new round of readings; an answer, --compare and --answer go on with the one under way.
    const todo = products.filter((p) => !library || p.fileKey !== library), going = answerFile || args.includes('--compare') || answered.length;
    if (!going) { json(libraryFile, null); for (const p of todo) json(productFile(p), null); }
    if (args.includes('--compare')) for (const p of todo) if (!readJson(abs(productFile(p)))) json(productFile(p), { unread: 'no reading of it was given' });
    const left = todo.find((p) => !readJson(abs(productFile(p))));
    if (left) return say(0, ...productStep(left), `      When nobody can open that file: ${RUN} --compare goes on without it, and says it was not read.`);
    now = readJson(abs(libraryFile));
    if (!now) return say(0, ...libraryStep('now'));
    for (const p of products) readings.push(todo.includes(p) ? { ...readJson(abs(productFile(p))), name: p.name, fileKey: p.fileKey } : { name: p.name, unread: OWN });
  }
  const mapFile = slashed(join(dir, 'library-renames.json')), answers = { ...answersIn(readJson(abs(mapFile))), ...Object.fromEntries(answered) };
  const r = losses({ published, now, products: readings, answers });
  // An answer that is not one of its question's names is not kept: the question is asked again.
  for (const x of r.refused) delete answers[x.id];
  const report = slashed(join(dir, 'library-losses.md')), record = slashed(join(dir, 'library-losses.json'));
  write(report, lossMarkdown(r, about));
  json(record, { version: 1, ...about, ...r });
  json(mapFile, renameMap(r, about, answers));
  lines.push(...lossLines(r), '', `Compared with ${about.published}. The report: ${report}. Each loss as data: ${record}. Old and new names, for the step that puts settings back: ${mapFile}`);
  if (r.questions.length) lines.push(`NEXT: put the question${r.questions.length === 1 ? '' : 's'} above to whoever changed the library, never answer for them, then run ${RUN} with each --answer.`);
  return say(r.refused.length ? 2 : 0);
}
const OWN = 'its screens are drawn in the library\'s own file, where a change reaches them at once and there is no update to accept';
