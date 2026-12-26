// option-looks.mjs - what each option of a component's prop changes in the code, so an option that changes nothing, or
// draws exactly as another option of its prop, can be named.
//
// A prop of options (size: s | m | l, variant: primary | ghost) is a question every use of the component answers. An
// option whose styles are the very ones another option has, or one that sets nothing where the option it starts on
// sets nothing either, is a choice that does nothing: it lengthens the list, and an agent picks it as if it meant
// something. Each option is read where the code says it: a class built from the prop (`button--${size}`, `'button--' +
// size`), a class put on when the prop equals it (`{ 'button--l': size === 'l' }`, `[class.button--l]="size === 'l'"`,
// `size === 'l' && 'button--l'`, `classList.toggle('button--l', size === 'l')`), or an attribute the styles select
// (`[size="l"]`, `[data-size="l"]`, `:host([size="l"])`), in Vue, React, Angular, Lit and plain Web Components alike.
// What it sets is every declaration under a selector that names it, in every at-rule, its own name taken out so two
// options compare.
//
// An option nothing answers, where two of its siblings or more have styles of their own and most do, was never finished:
// a danger button that draws an ordinary one. It is named with what choosing it gives (the bare component, or the same
// as choosing nothing) and with what its siblings set and the component itself does not. Where the component has all of
// it, the option may be its plain look, so the words say so. It is left alone when it is plain on purpose: its name says
// it (none, default, the middle size), Figma starts on it or draws it as the bare component, or the prop's description
// does ("quiet is the bare component"), and when the code or the styles may answer it in a way this cannot read.
//
// Precise before complete: a prop is left out whenever the code may use it for something its styles do not show (it
// is passed on to another component, shown or hidden a part, or compared anywhere but in choosing a class), and when
// no option of it sets anything at all (it is realised somewhere this cannot read).
//
//   optionLooks({ text, template, styles, props, root, figma }) → [{ prop, options: [{ option, sets: [..] }],
//     alike: [{ option, like }], still: [{ option, like }], bare: [{ option, asNothing, lacks: [property] }] }], one a
//     prop that is read
//     text: the component's file; template: its markup, where another file holds it; styles: [{ file, text }];
//     props: { name: { options, default, defaultExpression, required, description } }; root: its class;
//     figma: { properties, skeleton } its entry in Figma's props and skeleton snapshots
//   optionWords(looks) → "variant ghost draws like secondary · size xl changes nothing, as m · variant danger has no
//     styles of its own and draws the bare component, without the background its siblings set"
//
// Pure: nothing is read or written here.
import { walkCss, blankComments } from './css-source.mjs';
import { optionParts } from './option-parts.mjs';

const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const esc = (s) => String(s).replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
// A shadow DOM's selectors as the root's own (code-grammar.mjs hostAsRoot), so :host([size="l"]) is the root's.
const hosted = (css, root) => String(css ?? '').replace(/:host-context\(([^()]*)\)/g, '$1 .' + root).replace(/:host\(([^()]*)\)/g, '.' + root + '$1').replace(/:host\b/g, '.' + root);

const fold = (s) => String(s ?? '').replace(/#[^#]*$/, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// A name that says the plain look itself, or the middle of a scale, which is most often how the component is written.
const PLAIN_NAME = /^(default|none|base|basic|plain|bare|normal|regular|standard|neutral|unstyled|initial|inherit|auto|m|md|medium|mid|0|1|false|off|no)$/i;
// The words a description says it with, in the clause that names the option, and never a denial of them.
const PLAIN_WORDS = /\b(bare|plain|unstyled|base (look|style)|no (extra )?styles?|no look|nothing of its own|as it is)\b/i;
const saidPlain = (words, option) => String(words ?? '').split(/[.,;·\n]+/)
  .some((s) => new RegExp(`(?<![\\w-])${esc(option)}(?![\\w-])`, 'i').test(s) && PLAIN_WORDS.test(s) && !/\b(not|never|isn't)\b/i.test(s));

// Whether the description names an option as the one it starts on: `inline` (default), or inline is the default.
const saidDefault = (words, option) => new RegExp(`(?<![\\w-])${esc(option)}[\`'"*]*\\s*(?:\\((?:the )?default\\b|(?:is|—|-|:) (?:the )?default\\b)`, 'i').test(String(words ?? ''));

// Whether Figma draws an option as the bare component: the property starts on it, it draws just as the option the
// property starts on, or each variable it binds where its siblings differ is one the component's own styles use
// (vars). false too when Figma does not say.
function plainInFigma(figma, prop, options, option, vars) {
  const axes = Object.entries(figma?.properties ?? {}).filter(([, d]) => d?.type === 'VARIANT' && Array.isArray(d.variantOptions));
  const of = new Set(options.map(fold));
  const hit = axes.find(([k]) => fold(k) === fold(prop)) ?? axes.find(([, d]) => d.variantOptions.length === of.size && d.variantOptions.every((o) => of.has(fold(o))));
  if (!hit || !hit[1].variantOptions.some((o) => fold(o) === fold(option))) return false;
  if (hit[1].defaultValue != null && fold(hit[1].defaultValue) === fold(option)) return true;
  const drawn = optionParts(figma.skeleton, figma.properties);
  if (!drawn) return false;
  const here = (x) => fold(x.axis) === fold(hit[0]);
  if (!drawn.options.some((x) => here(x) && fold(x.option) === fold(option) && x.variant)) return false;
  const cells = drawn.cells.filter(here), own = cells.filter((x) => fold(x.option) === fold(option));
  if (!own.length) return cells.length > 0;
  const bound = own.flatMap((x) => x.changes).map((c) => /^\{(.+)\}$/.exec(c.to ?? '')?.[1] ?? null);
  return bound.every((v) => v && vars.some((x) => x.endsWith(fold(v))));
}

// Whether a declared property covers another: background covers background-color, border covers border-color.
const covers = (a, b) => a === b || b.startsWith(a + '-') || a.startsWith(b + '-');

export function optionLooks({ text = '', template = null, styles = [], props = {}, root = 'root', figma = null } = {}) {
  const file = String(text ?? '');
  const src = template && !file.includes(template) ? `${file}\n${template}` : file;
  const rules = styles.flatMap((s) => walkCss(blankComments(hosted(s.text, root)), s.file ?? ''));
  const others = rules.flatMap((r) => r.selectors), sheets = styles.map((s) => blankComments(String(s.text ?? ''))).join('\n');
  // A selector a stylesheet's loop builds (.button--#{$name}, .button--@{name}) may be any option's.
  const loops = /[#@]\{[^{}]*\}[^;{}]*\{/.test(sheets);
  const out = [];
  for (const [prop, def] of Object.entries(props ?? {})) {
    const options = [...new Set((def?.options ?? []).map(String))].filter((o) => /^[\w-]+$/.test(o));
    if (options.length < 2 || !/^[A-Za-z_$][\w$]*$/.test(prop)) continue;
    const P = `(?:this\\.|props\\.|\\$props\\.)?${esc(prop)}(?:\\(\\))?`;
    // Each comparison of the prop with one of its options, and the ones that only choose a class.
    const compares = [...src.matchAll(new RegExp(`(?<![\\w$.])${P}\\s*(?:===|==|!==|!=)\\s*['"]([\\w-]+)['"]|['"]([\\w-]+)['"]\\s*(?:===|==|!==|!=)\\s*${P}(?![\\w$])`, 'g'))];
    const classes = new Map(options.map((o) => [o, new Set()]));
    let choosing = 0;
    // A class put on when the prop equals an option: { 'cls': size === 'l' }, [class.cls]="size === 'l'", size === 'l' && 'cls', size === 'l' ? 'cls'.
    const cmp = `${P}\\s*===?\\s*['"]([\\w-]+)['"]`;
    for (const m of src.matchAll(new RegExp(`['"]?(-?[A-Za-z_][\\w-]*)['"]?\\s*:\\s*${cmp}\\s*(?=[,}])`, 'g'))) { classes.get(m[2])?.add(m[1]); choosing++; }
    for (const m of src.matchAll(new RegExp(`\\[class\\.(-?[A-Za-z_][\\w-]*)\\]\\s*=\\s*["']${cmp}\\s*["']`, 'g'))) { classes.get(m[2])?.add(m[1]); choosing++; }
    for (const m of src.matchAll(new RegExp(`${cmp}\\s*(?:&&|\\?)\\s*['"](-?[A-Za-z_][\\w-]*)['"]`, 'g'))) { classes.get(m[1])?.add(m[2]); choosing++; }
    for (const m of src.matchAll(new RegExp(`classList\\.toggle\\(\\s*['"](-?[A-Za-z_][\\w-]*)['"]\\s*,\\s*${cmp}\\s*\\)`, 'g'))) { classes.get(m[2])?.add(m[1]); choosing++; }
    // Angular's own element: host: { '[class.cls]': "size === 'l'" }.
    for (const m of src.matchAll(new RegExp(`['"]\\[class\\.(-?[A-Za-z_][\\w-]*)\\]['"]\\s*:\\s*["'\`]${cmp}\\s*["'\`]`, 'g'))) { classes.get(m[2])?.add(m[1]); choosing++; }
    // A class built from the prop: `button--${size}`, 'button--' + size.
    const prefixes = [
      ...[...src.matchAll(new RegExp(`([\\w-]+)\\$\\{\\s*${P}\\s*\\}`, 'g'))].map((m) => m[1]),
      ...[...src.matchAll(new RegExp(`['"](?:[^'"]*\\s)?([\\w-]+)['"]\\s*\\+\\s*${P}(?![\\w$])`, 'g'))].map((m) => m[1]),
    ];
    for (const pre of prefixes) for (const o of options) classes.get(o).add(pre + o);
    // Passed on to another component (:size="size", size={size}, [size]="size", .size=${this.size}), or showing a part
    // (v-if, *ngIf, @if, {#if} on it): it may change what no style here shows.
    // An attribute of its own element ([attr.data-size], data-size, size reflected) is what its styles select, never passed on.
    const passed = [...src.matchAll(new RegExp(`([:.\\[]?[\\w.-]+)\\]?\\s*=\\s*(?:\\{\\s*${P}\\s*\\}|["']\\s*${P}\\s*["']|"?\\$\\{\\s*${P}\\s*(?:(?:\\?\\?|\\|\\|)[^{}]*)?\\}"?)`, 'g'))]
      .some((m) => !/^[:.[]?(attr\.|data-|v-bind:data-)/.test(m[1]) && !/^[:.[]?(class|className)$/.test(m[1]));
    const shows = new RegExp(`(?:v-if|v-else-if|v-show|\\*ngIf|@if|\\{#if)\\s*=?\\s*["'(]?[^"'>)]*(?<![\\w$.])${P}(?![\\w$])`).test(src);
    // Handed to the components inside it as an attribute, by its own name or by one it is given first
    // (const look = this.look ?? 'plain'; child.setAttribute('look', look)).
    const names = [P, ...[...src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*${P}\\s*(?:(?:\\?\\?|\\|\\|)[^;,]*)?[;,]`, 'g'))].map((m) => esc(m[1]))];
    const handed = names.some((n) => new RegExp(`\\.setAttribute\\([^()]*,\\s*${n}\\s*\\)`).test(src));
    if (passed || handed || shows || compares.length > choosing) continue;
    const attrs = [prop, kebab(prop), `data-${kebab(prop)}`];
    // What an option sets: every declaration under a selector naming it, that name taken out so options compare.
    const marks = (o) => [...[...classes.get(o)].map((k) => new RegExp(`\\.${esc(k)}(?![\\w-])`, 'g')), ...attrs.map((a) => new RegExp(`\\[${esc(a)}\\s*=\\s*["']?${esc(o)}["']?\\s*\\]`, 'g'))];
    const setsOf = (o) => {
      const sets = new Set();
      for (const r of rules) for (const sel of r.selectors) {
        let named = sel, hit = false;
        for (const re of marks(o)) named = named.replace(re, () => { hit = true; return '§'; });
        if (!hit) continue;
        for (const d of r.decls) sets.add(`${(r.atRules ?? []).join(' ')} ${named.replace(/\s+/g, ' ')} { ${d.prop}: ${String(d.value).trim()} }`.trim());
      }
      return [...sets].sort();
    };
    const read = options.map((o) => ({ option: o, sets: setsOf(o) }));
    if (!read.some((x) => x.sets.length)) continue;
    // The option kept is the default, then each in the order the prop lists them: a later one is named as like it.
    const start = options.find((o) => o === String(def?.default ?? '').replace(/^['"]|['"]$/g, '')) ?? options.find((o) => saidDefault(def?.description, o)) ?? options[0];
    const order = [...read].sort((a, b) => (b.option === start) - (a.option === start));
    const alike = [], still = [], kept = [], bare = [];
    // The options nothing answers though their siblings have styles, held to every way the code may answer them.
    const styled = read.filter((x) => x.sets.length).length;
    const unfinished = new Set();
    if (styled >= 2 && styled > read.length - styled && !usedElsewhere(src, P) && !loops) {
      for (const x of read) {
        if (x.sets.length || x.option === start || PLAIN_NAME.test(x.option)) continue;
        // Its name in a selector (.is-danger), or anywhere as a word of its own (a Sass list, a mixin's argument).
        const word = esc(x.option);
        if (others.some((s) => new RegExp(`(?<!\\w)${word}(?!\\w)`, 'i').test(s)) || new RegExp(`(?<![\\w$@-])${word}(?![\\w-])`, 'i').test(sheets)) continue;
        // Something else than a class of its own chosen for it (role={variant === 'danger' ? 'alert' : …}).
        if (answered(src, x.option, P) || [...classes.get(x.option)].some((k) => !fold(k).includes(fold(x.option)))) continue;
        unfinished.add(x.option);
      }
      // A selector that leaves an option out (:not(.button--primary)) styles every option it does not name.
      if (options.some((o) => marks(o).some((re) => others.some((s) => [...s.matchAll(/:not\(((?:[^()]|\([^()]*\))*)\)/g)].some((n) => n[1].search(re) >= 0))))) unfinished.clear();
    }
    const own = unfinished.size ? bareOf(rules, (s) => options.some((o) => marks(o).some((re) => s.search(re) >= 0))) : null;
    for (const x of order) {
      const key = x.sets.join('\n');
      const like = x.sets.length ? kept.find((k) => k.sets.join('\n') === key) : null;
      if (like) { alike.push({ option: x.option, like: like.option }); continue; }
      // An option that sets nothing draws as the component does with no option on: alike the default only when the
      // default sets nothing either.
      if (!x.sets.length && x.option !== start && !read.find((r) => r.option === start).sets.length) { still.push({ option: x.option, like: start }); continue; }
      if (unfinished.has(x.option) && !saidPlain(def?.description, x.option) && !plainInFigma(figma, prop, options, x.option, own.vars)) {
        const each = read.filter((r) => r.sets.length).map((r) => restProps(rules, marks(r.option)));
        const lacks = [...each[0]].filter((p) => each.every((e) => [...e].some((q) => covers(q, p))) && !own.props.some((q) => covers(q, p)));
        const asNothing = def?.default == null && !def?.defaultExpression && !def?.required;
        bare.push({ option: x.option, asNothing, lacks });
        continue;
      }
      kept.push(x);
    }
    out.push({ prop, options: read, alike, still, bare });
  }
  return out;
}

// Whether the code may use the prop for something beyond choosing a class: looked up in a map (looks[variant]), put
// through a switch or a function, handed on with others (styles({ variant })), or showing a part when it is set.
function usedElsewhere(src, P) {
  const at = `(?<![\\w$.])${P}(?![\\w$])`;
  if (new RegExp(`[\\w$)\\]]\\??\\.?\\[\\s*${at}\\s*\\]|\\bswitch\\s*\\(\\s*${at}|${at}\\s*&&\\s*\\(?\\s*(?:<|html\`)`).test(src)) return true;
  if ([...src.matchAll(new RegExp(`([\\w$]+)\\s*\\(\\s*${at}\\s*[,)]`, 'g'))].some((m) => !/^(String|cx|clsx|classNames|classnames|classMap|if)$/.test(m[1]))) return true;
  return [...src.matchAll(new RegExp(`(\\bfunction\\s*)?(?<![\\w$])([\\w$]+)\\s*\\(\\s*\\{[^{}()]*?${at}\\s*[,}][^()]*\\)\\s*(\\{|=>|:)?`, 'g'))]
    .some((m) => !m[1] && !m[3] && m[2] !== 'function');
}
// Whether the code answers an option by its name: a map's key ({ danger: … }), a switch's case, or something else than
// the prop held to it (kind === 'danger', kind read from the attribute).
const answered = (src, option, P) => new RegExp(`(?<!(?<![\\w$.])${P}\\s*)(?<![=!])[=!]==?\\s*['"]${esc(option)}['"]|(?<![\\w$-])(?:['"]${esc(option)}['"]|${esc(option)})\\s*:(?!:)|\\bcase\\s+['"]${esc(option)}['"]`).test(src.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/g, ' '));

// What the component's own styles set with no option on (every declared property, and each custom property read with a
// fallback), and the custom properties they read, folded. names: whether a selector names an option.
function bareOf(rules, names) {
  const decls = rules.filter((r) => r.selectors.some((s) => !names(s))).flatMap((r) => r.decls);
  const values = decls.map((d) => String(d.value)).join(' ');
  return { props: [...decls.map((d) => d.prop), ...[...values.matchAll(/var\(\s*(--[\w-]+)\s*,/g)].map((m) => m[1])], vars: [...values.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => fold(m[1])) };
}
// The properties an option sets at rest: under its own selector with no state on it.
const restProps = (rules, marks) => new Set(rules.filter((r) => r.selectors.some((s) => marks.some((re) => s.search(re) >= 0) && !/:(?!host|root|is|where)[a-z-]+/.test(s))).flatMap((r) => r.decls.map((d) => d.prop)));

const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const bareWords = (prop, b) => `${prop} ${b.option} has no styles of its own and ${b.asNothing ? 'draws the same as choosing nothing' : 'draws the bare component'}, ${b.lacks.length ? `without the ${list(b.lacks.slice(0, 3))} its siblings set` : 'a fault unless it is plain on purpose'}`;

export function optionWords(looks = []) {
  return looks.flatMap((l) => [...l.alike.map((a) => `${l.prop} ${a.option} draws like ${a.like}`), ...l.still.map((s) => `${l.prop} ${s.option} changes nothing, as ${s.like}`), ...(l.bare ?? []).map((b) => bareWords(l.prop, b))]).join(' · ');
}
