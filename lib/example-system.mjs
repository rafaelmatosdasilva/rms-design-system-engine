// example-system.mjs - an example written off the system: what agents copy, held to what the system has.
//
// Agents copy an example as it is written, so one example that writes a value by hand turns into the same drift on
// every screen built from it. The edit check (edit-check.mjs) already reads each line an agent adds for what the system
// does not have. This reads the examples nobody is editing with the same checks: the code blocks of the intent layer's
// pages, and the story and example files beside each component (Button.stories.ts, Button.examples.vue). What an example
// is found to write:
//   • a colour or a size (a padding, margin, gap, corner radius or font size) written by hand where a token of the
//     theme holds that same value, with the token to write (the edit check's own reading, edit-check.mjs);
//   • an inline style, however the framework writes it: style="…", :style, style={{…}}, [style.x], [ngStyle], or a
//     Lit styleMap();
//   • a class no stylesheet of the system defines, only when the engine can know every class the system has: never in
//     a Tailwind project, nor where a stylesheet builds its selectors (#{…}) or imports another package's sheet;
//   • in a Tailwind project, a utility with a value in brackets (rounded-[4px]), with the theme's utility when it has
//     that value (tailwind-check.mjs).
// An example a page shows as what not to do (under Don't, Incorrect, Avoid) is left alone: breaking a rule is its point.
// An example that goes against a rule written on its own page (a padding by hand beside "use the spacing tokens") is
// said with that rule and comes first among the page's findings. Precise before complete: a value written as code (a
// variable, an expression) and a class bound to one are never judged.
//
//   exampleTruth(ROOT, cfg)                     → what the examples are held to, read once (editTruth and the classes)
//   exampleTruthFrom(theme, { classes, tailwind }) → the same from a theme's text, for a reader with no project
//   systemClasses(cssTexts)                    → Set of every class the sheets define, or null when that cannot be known
//   offSystemLines(code, truth, opts)          → [{ at, text, what, says, truth, fix }] for each line of an example
//   pageOffSystem(e, truth, { counted })       → [finding] for a page's code blocks, kind offsystem
//   fileOffSystem(file, text, truth, { counted }) → [finding] for a story or example file, kind offsystem
//   usageProblems(line, truth, facts)          → [why] a usage line is not one to show (ui-catalog.mjs realExample)
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { editTruth, editFindings, colourTokens, themeSizes } from './edit-check.mjs';
import { themeValues, arbitraryFindings, usesTailwind } from './tailwind-check.mjs';
import { projectStyleText } from './a11y-static.mjs';
import { walkCss, blankComments } from './css-source.mjs';
import { factsFrom, examplesOf, linesOf } from './intent-truth.mjs';
import { noteFired, uncounted } from './check-fires.mjs';
import { codeSnapshotPath } from './names.mjs';
import { steeringTruth } from './steering-check.mjs';

const tick = (x) => `\`${x}\``;
// The steering check's truth with nothing in it: its findings (names, props) are a page's own checks', never these.
const NO_STEERING = Object.assign(steeringTruth({ catalog: {}, api: {}, cssVars: [] }), { codeTags: new Map() });
const COPIED = 'An agent copies an example as it is written.';

// ── What the examples are held to ───────────────────────────────────────────────────────────────────────────────────
// Every class the sheets define, read the way a browser structures them (walkCss: nesting and & resolved). null when
// that cannot be known: a selector built by the preprocessor (#{$x}), a sheet that imports another package's, Tailwind's
// own directives, or no class at all.
export function systemClasses(texts = []) {
  const css = texts.map(String).join('\n');
  if (/#\{/.test(css) || /@(tailwind|apply)\b/.test(css)) return null;
  for (const m of css.matchAll(/@(?:import|use|forward)\s+(?:url\(\s*)?["']?([^"')\s;]+)/g)) if (!/^(\.|\/|https?:)/.test(m[1]) && !/^sass:/.test(m[1])) return null;
  const out = new Set();
  for (const rule of walkCss(blankComments(css))) for (const s of rule.selectors ?? []) for (const m of s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) out.add(m[1]);
  return out.size ? out : null;
}

// The styles a component's own script writes (a Lit css`…`, an Angular styles: [`…`]), for systemClasses.
const scriptStyles = (text) => [...String(text).matchAll(/\bcss`([^`]*)`/g), ...String(text).matchAll(/\bstyles\s*:\s*\[\s*`([^`]*)`/g)].map((m) => m[1]);

// What the examples are held to, from the project: the edit check's own truth (the theme's tokens by value, its sizes,
// Tailwind's theme) and, where they can be known, the classes the system's sheets define.
export function exampleTruth(ROOT, cfg = {}) {
  const t = editTruth(ROOT, cfg);
  let classes = null;
  if (!t.tailwind && !usesTailwind(t.themeText ?? '', ROOT)) {
    let api = {};
    try { api = JSON.parse(readFileSync(resolve(ROOT, codeSnapshotPath(cfg)), 'utf8')).api ?? {}; } catch { /* no capture */ }
    const scripts = Object.values(api).map((a) => a?.file).filter((f) => f && /\.[mc]?[jt]s$/.test(f) && existsSync(resolve(ROOT, f))).flatMap((f) => { try { return scriptStyles(readFileSync(resolve(ROOT, f), 'utf8')); } catch { return []; } });
    try { classes = systemClasses([t.themeText ?? '', projectStyleText(ROOT), ...scripts]); } catch { classes = null; }
  }
  return { ...t, classes };
}

// The same truth from a theme's own text: its colour tokens by value, its sizes, Tailwind's theme when it is one.
export function exampleTruthFrom(theme = '', { classes = null, tailwind = false } = {}) {
  return { tokenByValue: colourTokens(theme), sizes: themeSizes(theme), tailwind: tailwind ? themeValues(theme) : null, themeText: theme, figmaRaw: new Set(), figmaValues: new Set(), classes: classes ? new Set(classes) : null };
}

// ── One example, line by line ───────────────────────────────────────────────────────────────────────────────────────
// An inline style, in each framework's syntax: an attribute (style=, :style=, v-bind:style=, style={{ }}), an Angular
// binding ([style], [style.padding.px], [ngStyle]) or Lit's styleMap().
const INLINE = /(?<![\w.$-])(?:(?::|v-bind:)?style\s*=|\[(?:style(?:\.[\w-]+)*|ngStyle)\]\s*=)|\bstyleMap\s*\(/;
// A literal class attribute: class="…", className="…", className={'…'}. A bound one (:class, [class.x], [ngClass],
// class=${…}, className={x}) is the product's expression, never judged.
const CLASS_ATTR = /(?<![\w.:$[-])(?:class|className)\s*=\s*(?:\{\s*)?(["'])([^"'{}$]*)\1/g;
// A line a page marks as what not to do, in a comment of its own.
export const WRONG_NOTE = /(?:\/\/|\/\*|<!--|#)\s*(?:✗|❌|don'?t\b|do not\b|avoid\b|wrong\b|incorrect\b|bad\b)/i;
// A Storybook decorator's frame around the story (<div style="padding: 3em"><story /></div>): the page around it, never
// what is copied.
const STORY_FRAME = /<story\b|\bstory\(\s*\)|\bStory\s*\(|<Story\b/i;

// What each check of the edit check found, read back into its parts. Only what names the token to write: a value no
// token holds is the edit check's to say to an agent writing it, not an example's.
const BY_HAND_COLOUR = /^(.+?) is written by hand; use var\((--[\w-]+)\)/;
const BY_HAND_SIZE = /^([\w-]+): (\S+) is written by hand; use var\((--[\w-]+)\)/;

// → [{ at (1-based line), text, what, says, truth, fix }]. sheet: the example is a style sheet (a css block). classes:
// whether to judge classes (a usage line in Ask does not: a product's own classes are its own).
export function offSystemLines(code, truth, { sheet = false, classes = true, skip = STORY_FRAME } = {}) {
  const lines = String(code ?? '').split('\n');
  const out = [];
  const seen = new Set();
  const push = (at, x) => { const k = `${at}|${x.says}`; if (!seen.has(k)) { seen.add(k); out.push({ at, text: lines[at - 1].trim(), ...x }); } };
  const judged = lines.map((l, i) => ({ l, at: i + 1 })).filter(({ l }) => l.trim() && !WRONG_NOTE.test(l) && !(skip && skip.test(l)));
  if (!judged.length || !truth) return out;
  // The edit check's own reading of each line, every line taken as added, counted nowhere: it is the examples' check here.
  const found = uncounted(() => editFindings(judged.map((x) => x.l), judged.map((x) => x.l).join('\n'), {
    truth: NO_STEERING, tokenByValue: truth.tokenByValue ?? new Map(), figmaRaw: truth.figmaRaw ?? new Set(), figmaValues: truth.figmaValues ?? new Set(),
    tailwind: truth.tailwind ?? null, sizes: truth.sizes ?? null, themeText: truth.themeText ?? '',
  }, { sheet }));
  for (const f of found) {
    const at = judged[(f.line ?? 0) - 1]?.at;
    if (!at) continue;
    let m;
    if (f.kind === 'size-by-hand' && (m = BY_HAND_SIZE.exec(f.text))) {
      push(at, { what: /radius/i.test(m[1]) ? 'radius' : /font-?size/i.test(m[1]) ? 'font size' : 'spacing', says: tick(`${m[1]}: ${m[2]}`), truth: `The system has ${tick(m[3])} for ${tick(`${m[2]}${/^\d+(\.\d+)?$/.test(m[2]) ? 'px' : ''}`)}, and the example writes the value by hand.`, token: m[3], value: m[2], fix: `Write ${tick(`var(${m[3]})`)} in place of ${tick(m[2])} in the example.` });
    } else if (f.kind === 'colour-by-hand' && (m = BY_HAND_COLOUR.exec(f.text))) {
      push(at, { what: 'colour', says: tick(m[1]), truth: `The system has ${tick(m[2])} for ${tick(m[1])}, and the example writes the colour by hand.`, token: m[2], value: m[1], fix: `Write ${tick(`var(${m[2]})`)} in place of ${tick(m[1])} in the example.` });
    }
  }
  if (truth.tailwind) {
    for (const x of judged) for (const a of arbitraryFindings(x.l, truth.tailwind)) {
      push(x.at, { what: 'arbitrary', says: tick(a.cls), truth: `${tick(a.cls)} writes ${tick(a.value)} in brackets, outside the theme.`, fix: a.fix ? `Write ${tick(a.fix)} in place of ${tick(a.cls)} in the example.` : `Use one of the theme's utilities in place of ${tick(a.cls)}, since ${tick(a.value)} is not a value of the system.` });
    }
  }
  if (!sheet) {
    for (const x of judged) {
      if (INLINE.test(x.l)) push(x.at, { what: 'inline', says: 'an inline style', truth: `The example styles an element in its own markup, which no component, class or token of the system holds.`, fix: 'Take the inline style out of the example, and use the component\'s props or the system\'s classes and tokens.' });
      if (!classes || !truth.classes || truth.tailwind) continue;
      for (const m of x.l.matchAll(CLASS_ATTR)) {
        for (const c of m[2].split(/\s+/).filter(Boolean)) {
          if (!/^-?[_a-zA-Z][\w-]*$/.test(c) || truth.classes.has(c)) continue;
          push(x.at, { what: 'class', says: tick(`.${c}`), truth: `No stylesheet of the system defines ${tick(`.${c}`)}.`, fix: `Use a class the system defines, or the component's props, in place of ${tick(c)} in the example.` });
        }
      }
    }
  }
  return oneALine(out);
}

// One finding a line, whatever it found on it: a person reads one fix a line (an inline style with a value by hand in it
// is one line to change, said once with the token to write). what: the first kind, whats: every kind found on it.
function oneALine(parts) {
  const byLine = new Map();
  for (const x of parts) (byLine.get(x.at) ?? byLine.set(x.at, []).get(x.at)).push(x);
  return [...byLine.entries()].sort(([a], [b]) => a - b).map(([at, found]) => {
    // The inline style first: taking it out is the line's fix, the tokens what to write instead.
    const xs = [...found.filter((x) => x.what === 'inline'), ...found.filter((x) => x.what !== 'inline')];
    if (xs.length === 1) return { ...xs[0], whats: [xs[0].what], truth: `${xs[0].truth} ${COPIED}` };
    const inline = xs.find((x) => x.what === 'inline');
    const tokens = xs.filter((x) => x.token).map((x) => `${tick(`var(${x.token})`)} for ${tick(x.value)}`);
    const rest = xs.filter((x) => x.what !== 'inline' && !x.token);
    const join = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
    const fix = [
      inline ? `Take the inline style out of the example and use the component's props or the system's classes${tokens.length ? `, with ${join(tokens)}` : ''}.` : tokens.length ? `In the example, write ${join(tokens)}.` : '',
      ...rest.map((x) => x.fix),
    ].filter(Boolean).join(' ');
    return { at, text: xs[0].text, what: xs[0].what, whats: xs.map((x) => x.what), says: xs.map((x) => x.says).join(' · '), truth: `${xs.map((x) => x.truth).join(' ')} ${COPIED}`, fix };
  });
}

// ── A page's examples ───────────────────────────────────────────────────────────────────────────────────────────────
// A code block the page shows as what not to do: under a Don't (its section, or a short label line just above it).
export const DONT_TITLE = /^\s*(don['’]?t|do not|avoid|incorrect|wrong|bad|never)\b/i;
const DONT_LABEL = /^\s*(?:[-*]\s*)?(?:\*\*|__|_)?(?:✗|❌)?\s*(don['’]?t|do not|avoid|incorrect|wrong|bad|never)\b[^\n]{0,40}?:?(?:\*\*|__|_)?\s*:?\s*$/i;
// A language that is not markup or a script an agent copies into a screen: a shell, data, plain text.
export const NOT_UI = /^(sh|bash|zsh|shell|console|text|txt|plain|json|jsonc|yaml|yml|toml|diff|md|markdown)$/i;

// The rules a page writes about what an example does, by what the example did: a sentence that tells (use, never,
// only…) and names what it is about. → the sentence, or null.
const TELLS = /\b(use|uses|always|never|only|do not|don't|avoid|must|instead|prefer|no)\b/i;
const ABOUT = {
  spacing: /\b(spacing|space|padding|margin|gap|gutter)s?\b/i,
  radius: /\b(radius|radii|corners?|rounded)\b/i,
  'font size': /\b(font[- ]?sizes?|type scale|text sizes?)\b/i,
  colour: /\bcolou?rs?\b/i,
  inline: /\binline[- ]styles?\b|\bstyle attributes?\b|\bstyle=/i,
  class: /\bclass(es|names?)?\b/i,
  arbitrary: /\barbitrary\b|\bbrackets?\b|\butilit(y|ies)\b/i,
};
const TOKEN_WORD = /\btokens?\b|\bscale\b|\bhard[- ]?cod|\bby hand\b|\braw\b|\bvar\(/i;
function ruleAgainst(e, what) {
  for (const { text } of linesOf(e)) {
    for (const s of String(text).split(/(?<=[.!?])\s+|\n/)) {
      const t = s.trim();
      if (!t || !TELLS.test(t) || !ABOUT[what]?.test(t)) continue;
      if (['spacing', 'radius', 'font size', 'colour'].includes(what) && !TOKEN_WORD.test(t)) continue;
      return t;
    }
  }
  return null;
}

// Each code block of a page with where it is, and whether it is one shown as what not to do.
export function blocksOf(e) {
  const out = [];
  for (const x of e?.sections ?? []) {
    const text = String(x.text ?? '');
    for (const m of text.matchAll(/```([^\n]*)\n([\s\S]*?)```/g)) {
      const before = text.slice(0, m.index).split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? '';
      const dont = DONT_TITLE.test(String(x.title ?? '')) || DONT_LABEL.test(before);
      out.push({ where: x.title ?? null, lang: m[1].trim().split(/\s+/)[0] ?? '', code: m[2], dont });
    }
  }
  return out;
}

// → [finding], kind offsystem: { where, line, says, truth, fix, against? }. One against a rule of its own page first.
export function pageOffSystem(e, truth, { counted = true } = {}) {
  const out = [];
  if (!truth) return out;
  for (const b of blocksOf(e)) {
    if (b.dont || NOT_UI.test(b.lang)) continue;
    const sheet = /^(css|scss|sass|less)$/i.test(b.lang);
    for (const x of offSystemLines(b.code, truth, { sheet })) {
      const against = x.whats.map((w) => ruleAgainst(e, w)).find(Boolean) ?? null;
      out.push({ kind: 'offsystem', where: `${b.where ?? 'The page'}, an example`, line: x.text, says: x.says, truth: against ? `${x.truth} The page itself says: "${against}"` : x.truth, source: 'the theme and the system\'s style sheets', fix: x.fix, ...(against ? { against } : {}) });
    }
  }
  const ranked = [...out.filter((f) => f.against), ...out.filter((f) => !f.against)];
  return counted ? noteFired('example-system.mjs', ranked, { kinds: ['offsystem'] }) : ranked;
}

// ── A story or an example file ──────────────────────────────────────────────────────────────────────────────────────
// file: its path. → [finding], kind offsystem, where file:line.
export function fileOffSystem(file, text, truth, { counted = true } = {}) {
  if (!truth || !text) return [];
  const sheet = /\.(css|scss|sass|less)$/i.test(file);
  const out = offSystemLines(text, truth, { sheet }).map((x) => ({ kind: 'offsystem', where: `${file}:${x.at}`, file, at: x.at, line: x.text, says: x.says, truth: x.truth, source: 'the theme and the system\'s style sheets', fix: x.fix }));
  return counted ? noteFired('example-system.mjs', out, { kinds: ['offsystem'] }) : out;
}

// Every story and example file beside the system's components (storiesOf, as the code's grammar reads them), checked.
// components: { name: { file } } (intent-truth's facts). → Map(file → [finding])
export async function storiesOffSystem(ROOT, components = {}, truth) {
  const { storiesOf } = await import('./code-grammar.mjs');
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
  const out = new Map();
  for (const f of [...new Set(Object.values(components).map((c) => c?.file).filter(Boolean))]) {
    for (const s of storiesOf(ROOT, String(f).replace(/^\.\//, ''), read)) {
      if (out.has(s.file)) continue;
      const found = fileOffSystem(s.file, s.text, truth);
      if (found.length) out.set(s.file, found);
    }
  }
  return out;
}

// ── A usage line to show ────────────────────────────────────────────────────────────────────────────────────────────
// Why a line of real code is not one to show as a component's usage (Ask, --query, the MCP's query): a prop no
// component has, a value its prop does not take (intent-truth.mjs examplesOf, as a page's example is read), a value
// written by hand where a token holds it, an inline style or a value in brackets. Classes are a product's own and are
// not judged here. facts: factsFrom's (the components' props), or null. → [says]
export function usageProblems(line, truth, facts = null) {
  const why = offSystemLines(line, truth, { classes: false, skip: null }).map((x) => x.says);
  if (facts) why.push(...examplesOf({ sections: [{ title: 'usage', text: `\`\`\`\n${line}\n\`\`\`` }] }, facts, null, { counted: false }).map((f) => f.says));
  return why;
}

// What a usage line is held to, from the code's own API: { truth, facts } for usageProblems. api: the code capture's.
export function usageTruth(truth, api = {}) {
  const components = Object.fromEntries(Object.entries(api ?? {}).map(([n, a]) => [n, { file: a?.file ?? null, props: Object.fromEntries(Object.entries(a?.props ?? {}).map(([p, d]) => [p, { type: d?.type ?? null, options: Array.isArray(d?.options) ? d.options.map(String) : null, ...(d?.open ? { open: d.open } : {}), from: 'the code' }])), ...(a?.propList ? { propList: a.propList } : {}) }]));
  return { truth, facts: factsFrom({ components }) };
}
