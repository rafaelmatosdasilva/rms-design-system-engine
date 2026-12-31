// dressed-elements.mjs - the plain elements a component is made to be given (a paragraph, a link), read from its own
// styles.
//
// A component of running text or a link in a list is often written round plain elements: the text goes in as <p>, and
// the component's styles dress it. Calling that <p> the page's own is wrong, and there is no other component to use.
// Three things in the component's file say so, and nothing else does:
//   · a style for what sits in its slot, by the element's name: ::slotted(p), :slotted(a), :deep(p), :global(p)
//   · a style for an element by name that the component's own markup never writes: it can only be one it is given
//
//   · a fit for a picture (object-fit) on whatever sits in its slot: only a picture can be cropped, so it is given one
//
//   dressedElements(text) → ['a', 'p', …]
import { blocksOf } from './markup-blocks.mjs';
import { publishedStyles } from './published-class.mjs';

const PLAIN = new Set(['a', 'abbr', 'b', 'blockquote', 'button', 'cite', 'code', 'dd', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's', 'small', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th', 'thead', 'time', 'tr', 'ul']);
// Words inside a paragraph or a link that carry no box of their own: they come with it.
export const WITHIN_TEXT = new Set(['a', 'abbr', 'b', 'br', 'cite', 'code', 'em', 'i', 'kbd', 'mark', 'q', 's', 'small', 'strong', 'sub', 'sup', 'time', 'wbr']);

export function dressedElements(text) {
  const out = new Set(), src = String(text ?? ''), own = blocksOf(src, 'style');
  const css = [...publishedStyles(src).map((s) => s.css), ...own.blocks.map((b) => b.text), ...[...src.matchAll(/\bcss`([^`]*)`/g)].map((m) => m[1])]
    .join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/(?:::?slotted|:deep|:global)\(\s*([a-z][a-z0-9]*)\b/g)) if (PLAIN.has(m[1])) out.add(m[1]);
  if (/(?:::?slotted|:deep)\(\s*\*\s*\)[^{}]*\{[^{}]*object-fit\s*:/.test(css)) out.add('img');
  const markup = own.rest.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/([^{}]+)\{/g)) for (const sel of m[1].split(',')) {
    const last = sel.trim().match(/^\S.*[\s>+~]([a-z][a-z0-9]*)(?:[:[.][^\s>+~]*)?$/)?.[1];
    if (last && PLAIN.has(last) && !sel.trim().startsWith('@') && !new RegExp(`<${last}[\\s>/]`).test(markup)) out.add(last);
  }
  return [...out].sort();
}
