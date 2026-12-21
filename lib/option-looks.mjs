// option-looks.mjs - what each option of a component's prop changes in the code, so an option that changes nothing, or
// draws exactly as another option of its prop, can be named.
//
// A prop of options (size: s | m | l, variant: primary | ghost) is a question every use of the component answers. An
// option whose styles are the very ones another option has, or one that sets nothing where the option it starts on
// sets nothing either, is a choice that does nothing: it lengthens the list, and an agent picks it as if it meant
// something. Each option is read where the code says it: a class built from the prop (`button--${size}`, `'button--' +
// size`), a class put on when the prop equals it (`{ 'button--l': size === 'l' }`, `[class.button--l]="size === 'l'"`,
// `size === 'l' && 'button--l'`), or an attribute the styles select (`[size="l"]`, `[data-size="l"]`, `:host([size="l"])`),
// in Vue, React, Angular, Lit and plain Web Components alike. What it sets is every declaration under a selector that
// names it, in every at-rule, its own name taken out so two options compare.
//
// Precise before complete: a prop is left out whenever the code may use it for something its styles do not show (it
// is passed on to another component, shown or hidden a part, or compared anywhere but in choosing a class), and when
// no option of it sets anything at all (it is realised somewhere this cannot read).
//
//   optionLooks({ text, styles, props, root }) → [{ prop, options: [{ option, sets: [..] }], alike: [{ option, like }],
//     still: [{ option, like }] }], one a prop that is read
//     text: the component's file; styles: [{ file, text }]; props: { name: { options, default } }; root: its class
//   optionWords(looks) → "variant ghost draws like secondary · size xl changes nothing, as m"
//
// Pure: nothing is read or written here.
import { walkCss, blankComments } from './css-source.mjs';

const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const esc = (s) => String(s).replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
// A shadow DOM's selectors as the root's own (code-grammar.mjs hostAsRoot), so :host([size="l"]) is the root's.
const hosted = (css, root) => String(css ?? '').replace(/:host-context\(([^()]*)\)/g, '$1 .' + root).replace(/:host\(([^()]*)\)/g, '.' + root + '$1').replace(/:host\b/g, '.' + root);

export function optionLooks({ text = '', styles = [], props = {}, root = 'root' } = {}) {
  const src = String(text ?? '');
  const rules = styles.flatMap((s) => walkCss(blankComments(hosted(s.text, root)), s.file ?? ''));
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
    // A class built from the prop: `button--${size}`, 'button--' + size.
    const prefixes = [
      ...[...src.matchAll(new RegExp(`([\\w-]+)\\$\\{\\s*${P}\\s*\\}`, 'g'))].map((m) => m[1]),
      ...[...src.matchAll(new RegExp(`['"](?:[^'"]*\\s)?([\\w-]+)['"]\\s*\\+\\s*${P}(?![\\w$])`, 'g'))].map((m) => m[1]),
    ];
    for (const pre of prefixes) for (const o of options) classes.get(o).add(pre + o);
    // Passed on to another component (:size="size", size={size}, [size]="size", .size=${this.size}), or showing a part
    // (v-if, *ngIf, @if, {#if} on it): it may change what no style here shows.
    // An attribute of its own element ([attr.data-size], data-size, size reflected) is what its styles select, never passed on.
    const passed = [...src.matchAll(new RegExp(`([:.\\[]?[\\w.-]+)\\]?\\s*=\\s*(?:\\{\\s*${P}\\s*\\}|["']\\s*${P}\\s*["']|\\$\\{\\s*${P}\\s*\\})`, 'g'))]
      .some((m) => !/^[:.[]?(attr\.|data-|v-bind:data-)/.test(m[1]) && !/^[:.[]?(class|className)$/.test(m[1]));
    const shows = new RegExp(`(?:v-if|v-else-if|v-show|\\*ngIf|@if|\\{#if)\\s*=?\\s*["'(]?[^"'>)]*(?<![\\w$.])${P}(?![\\w$])`).test(src);
    if (passed || shows || compares.length > choosing) continue;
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
    const start = options.find((o) => o === String(def?.default ?? '').replace(/^['"]|['"]$/g, '')) ?? options[0];
    const order = [...read].sort((a, b) => (b.option === start) - (a.option === start));
    const alike = [], still = [], kept = [];
    for (const x of order) {
      const key = x.sets.join('\n');
      const like = x.sets.length ? kept.find((k) => k.sets.join('\n') === key) : null;
      if (like) { alike.push({ option: x.option, like: like.option }); continue; }
      // An option that sets nothing draws as the component does with no option on: alike the default only when the
      // default sets nothing either.
      if (!x.sets.length && x.option !== start && !read.find((r) => r.option === start).sets.length) { still.push({ option: x.option, like: start }); continue; }
      kept.push(x);
    }
    out.push({ prop, options: read, alike, still });
  }
  return out;
}

export function optionWords(looks = []) {
  return looks.flatMap((l) => [...l.alike.map((a) => `${l.prop} ${a.option} draws like ${a.like}`), ...l.still.map((s) => `${l.prop} ${s.option} changes nothing, as ${s.like}`)]).join(' · ');
}
