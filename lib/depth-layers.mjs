// The surfaces a system stacks on a page, read from its own CSS, for Visuals' depth block when its tokens name none by
// component: the page, its cards, bars, panels, menus, toasts and dialogs, whatever each system calls them. Depth is not
// the shadow: a system with none still stacks them, each drawn flat.
//   depthLayers({ css, files, components })  → { page, layers: [{ role, name, background, radius, border, shadow, z }] } back to front
// A role the system has no surface for is left out. Nothing is given a colour, a corner or a shadow its CSS does not say.
import { basename } from 'node:path';
import { publishedStyles } from './published-class.mjs';

// Each role's names, the first that is one of the system's components being the one shown, else the first its CSS has; the usual order of the roles, back to front.
const LEXICON = [
  ['card', ['card', 'tile']],
  ['header', ['header', 'app header', 'page header', 'global header', 'app bar', 'appbar', 'top bar', 'topbar', 'navbar', 'nav bar', 'masthead', 'title bar', 'banner']],
  ['side', ['side nav', 'sidenav', 'sidebar', 'side bar', 'side panel', 'drawer', 'sheet', 'offcanvas', 'navigation rail', 'panel']],
  ['panel', ['action bar', 'bottom bar', 'bottom navigation', 'bottom nav', 'tab bar', 'tabbar', 'footer']],
  ['fab', ['fab', 'floating button', 'floating action button', 'button floating']],
  ['drop', ['popover', 'dropdown menu', 'menu', 'list box menu', 'listbox', 'popup', 'flyout', 'dropdown']],
  ['toast', ['toast', 'toast notification', 'snackbar', 'snack bar', 'notification toast']],
  ['modal', ['modal', 'dialog', 'alert dialog', 'lightbox']],
];
const ROLES = LEXICON.map(([role]) => role);
const PAGE = /^(body|html|page|app|app background|page background)$/;
// The part of a component that is its surface, where the component itself is only what holds it (a dialog's scrim), or the
// status it is drawn in when it has a background in no other way (a toast).
const SURFACE = /^(.+?) (panel|container|content|surface|box|paper|window|inner|root|base|wrapper|success|positive|info)$/;
const BARS = ['header', 'side', 'panel'];

const words = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_\s]+/g, ' ').trim().toLowerCase();

// The rules of a sheet that hold whatever the screen: those inside @media, @container and the like are left out.
function* rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at); if (open < 0) return;
    const head = text.slice(at, open).split(';').pop().replace(/^[\s}]+/, '').trim();
    if (/^@(layer|supports)\b/.test(head)) { at = open + 1; continue; }
    let depth = 1, i = open + 1;
    for (; i < text.length && depth; i++) { if (text[i] === '{') depth++; else if (text[i] === '}') depth--; }
    if (!head.startsWith('@')) yield [head, text.slice(open + 1, i - 1).replace(/[^;{}]*\{[^{}]*\}/g, '')];
    at = i;
  }
}

// A selector that is one component and nothing else: a class (its library's prefix set aside), or an element of its own.
function nameOf(selector) {
  const m = /^(?:\.([A-Za-z][\w-]*)|(body|html)|([a-z][a-z\d]*-[a-z\d-]+))$/.exec(selector.trim());
  if (!m) return null;
  if (m[2]) return m[2];
  const raw = m[1] ?? m[3];
  return words(raw.replace(/^[a-z\d]{1,8}--(?=[a-z])/i, ''));
}
const known = new Set(LEXICON.flatMap(([, names]) => names));
const isKnown = (n) => known.has(n) || PAGE.test(n) || known.has(SURFACE.exec(n)?.[1]);
// The name as it is, else without its first word, a library's prefix written with one dash (acme-modal), and without the
// one letter some put after it for the kind of class (acme-c-modal, a component's).
const inLexicon = (full) => { const n = full.replace(/^(\S+) [a-z] (?=\S)/, '$1 '); return (isKnown(n) ? n : isKnown(n.replace(/^\S+ /, '')) && n.includes(' ') && !/^(sub|inline|mini|no|with|is|has|data) /.test(n) ? n.replace(/^\S+ /, '') : null); };

// A component's own styles said of itself (:host, or a module's .root) are its file's.
const ownStyles = (files) => files.flatMap(({ file, text }) => {
  const name = basename(file).replace(/\.(module|component|styles?|css)\b/g, '').replace(/\.\w+$/, '');
  if (!/^[A-Za-z][\w-]*$/.test(name)) return [];
  // A published component keeps its sheet in its script, as a string.
  const built = /\.m?js$/.test(file) ? publishedStyles(text).map((s) => s.css.replace(/:host(?=\s*\{)/g, `.${name}`)) : [];
  if (built.length) return built;
  if (/:host\b/.test(text)) return (/\.(css|scss)$/.test(file) ? [text] : [...text.matchAll(/`([^`]*:host[^`]*)`/g)].map((m) => m[1])).map((t) => t.replace(/:host(?=\s*\{)/g, `.${name}`));
  return /\.module\.(css|scss)$/.test(file) ? [text.replace(/\.(root|container|wrapper|base)(?=\s*\{)/g, `.${name}`)] : [];
});

const NONE = /^(none|0|0px|transparent|inherit|initial|unset|currentcolor)$/i;
function said(body) {
  const out = {};
  for (const line of body.split(/;(?![^(]*\))/)) {
    const i = line.indexOf(':'); if (i < 0) continue;
    const prop = line.slice(0, i).trim().toLowerCase(), value = line.slice(i + 1).replace(/!important/, '').trim();
    if (prop === 'background-color' || (prop === 'background' && !/url\(|gradient/.test(value))) out.background = value;
    else if (prop === 'border-radius') out.radius = value;
    else if (prop === 'border') out.border = value;
    else if (prop === 'box-shadow') out.shadow = value;
    else if (prop === 'z-index' && /^\d+$/.test(value)) out.z = Number(value);
  }
  return out;
}

export function depthLayers({ css = '', files = [], components = [] } = {}) {
  const by = new Map(), own = components.map(words), isOwn = (n) => own.some((c) => c === n || c.startsWith(`${n} `));
  for (const sheet of [css, ...ownStyles(files)]) for (const [head, body] of rules(sheet)) {
    const of = said(body); if (!Object.keys(of).length) continue;
    for (const selector of head.split(',')) {
      const raw = nameOf(selector), name = raw && inLexicon(raw); if (!name) continue;
      by.set(name, { ...by.get(name), ...of });
    }
  }
  const clean = (v) => (v && !NONE.test(v) ? v : null);
  const surface = (head) => {
    const parts = [...by].filter(([n]) => SURFACE.exec(n)?.[1] === head).map(([, v]) => v), itself = by.get(head);
    const drawn = parts.find((p) => clean(p.background)) ?? (itself && clean(itself.background) ? itself : null);
    if (!drawn) return null;
    const z = Math.max(itself?.z ?? 0, ...parts.map((p) => p.z ?? 0));
    return { background: drawn.background, radius: clean(drawn.radius), border: clean(drawn.border), shadow: clean(drawn.shadow ?? (drawn === itself ? null : itself?.shadow)), z: z >= 10 ? z : null };   // under ten it orders a component's own parts, never the page
  };
  const layers = [];
  for (const [role, names] of LEXICON) for (const name of [...names].sort((a, b) => isOwn(b) - isOwn(a))) {
    const s = surface(name); if (s) { layers.push({ role, name, ...s }); break; }
  }
  // The order the system gives with its z-index, among the roles that have one; the others keep their usual place. The bars
  // share a height, the highest of theirs.
  const bars = layers.filter((l) => BARS.includes(l.role)), barZ = Math.max(0, ...bars.map((l) => l.z ?? 0)) || null;
  const level = (l) => (BARS.includes(l.role) ? 'bars' : l.role), zOf = (l) => (BARS.includes(l.role) ? barZ : l.z);
  const levels = [...new Set(ROLES.map((r) => layers.find((l) => l.role === r)).filter(Boolean).map(level))];
  const first = (v) => layers.find((l) => level(l) === v), ranked = levels.filter((v) => zOf(first(v))).sort((a, b) => zOf(first(a)) - zOf(first(b)));
  const order = levels.map((v) => (zOf(first(v)) ? ranked.shift() : v));
  layers.sort((a, b) => order.indexOf(level(a)) - order.indexOf(level(b)));
  const page = [...by].filter(([n]) => PAGE.test(n)).map(([, v]) => clean(v.background)).find(Boolean) ?? null;
  return { page, layers };
}
